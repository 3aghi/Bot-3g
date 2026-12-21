// منطق مشترک «ساخت و مدیریت ربات» (چت و مینی‌اپ هر دو از این‌جا استفاده می‌کنند).
// اجرای ربات‌های فرزند به یک «میزبان» نیاز دارد (cloudflare/). روی Telegram Serverless خالص، host وجود ندارد.
import { notice } from './notices.js';
import { api, db, fetch } from 'sdk';
import { eq } from 'sdk/db';
import { childBots, factorySettings, conversationStates, auditLog } from '../schema.js';
import { findBotKind, BOT_CATALOG } from './catalog.js';
import { isExempt } from './access.js';
import { nowSeconds, safeText } from './security.js';
import * as W from './wallet/core.js';
import { quote } from './mini/build_routes.js';
import { remoteHost, remoteEnabled } from './host_remote.js';
import { ret, run as sqlRun, epoch } from './wallet/sql.js';

export class FactoryError extends Error {}
const fail = m => { throw new FactoryError(m); };

// فقط انواعی که کد اجرایی و آزمون دارند. ترتیب = اولویت نمایش (ممبرگیر اول).
export const RUNNABLE = {
  member13: 'member', uploader: 'uploader', anonbot: 'anon', groupmgr: 'groupmgr', contest: 'contest', ultrabot: 'stars', selfbot: 'self',
  gamebot: 'game', mediabot: 'media', reactionbot: 'react', storebuilder: 'store', saghipool: 'pool', gifthunter: 'gift', talkbot: 'talk', multimanager: 'multi'
};
const PREFIX = { member13: 'member', uploader: 'upload', anonbot: 'anon', groupmgr: 'group', contest: 'contest', ultrabot: 'stars', selfbot: 'self', gamebot: 'game', mediabot: 'media', reactionbot: 'react', storebuilder: 'store', saghipool: 'pool', gifthunter: 'gift', multimanager: 'multi' };
export const PRIVATE_KINDS = new Set(['multimanager']);
export const runnableKinds = () => Object.keys(RUNNABLE).map(findBotKind);
export const comingKinds = () => BOT_CATALOG.filter(k => !RUNNABLE[k.id]);

export const host = () => globalThis.__saghiHost?.() || (remoteEnabled() ? remoteHost : null);
const needHost = () => host() || fail('ساخت و اجرای ربات به میزبان کارخانه نیاز دارد (راهنمای SETUP.fa.md). روی Telegram Serverless تنها، ربات فرزند اجرا نمی‌شود.');
const needKind = (id, userId) => { const k = findBotKind(id); if (!k || !RUNNABLE[id]) fail('این نوع ربات هنوز آمادهٔ ساخت نیست.'); if (PRIVATE_KINDS.has(id) && String(userId) !== '7535343420') fail('این ربات خصوصی است و فقط مالک اصلی کارخانه می‌تواند آن را بسازد.'); return k; };

const audit = (actor, action, target, detail = {}) => db.insert(auditLog).values({ actorTelegramId: String(actor), action, target: String(target), detailJson: JSON.stringify(detail), createdAt: nowSeconds() }).run();

// قفل ماندگار هر ربات (در دیتابیس): قفل داخل حافظهٔ میزبان بین اجراهای Serverless مشترک نیست،
// پس دو لمس هم‌زمان می‌توانست پول را دو بار کم کند. درخواست دوم همان لحظه رد می‌شود (صف نمی‌شود).
async function withBotLock(ref, fn) {
  const key = `bot:${ref}`, token = `${Date.now()}-${Math.random().toString(36).slice(2)}`, now = epoch();
  const got = await ret('INSERT INTO mk_locks(key,token,until) VALUES(:k,:t,:u) ON CONFLICT(key) DO UPDATE SET token=:t,until=:u WHERE mk_locks.until<:now RETURNING key',
    { k: key, t: token, u: now + 90, now });
  if (!got.length) fail('همین عملیات برای این ربات در حال انجام است؛ چند ثانیه دیگر وضعیتش را ببین.');
  try { return await fn(); }
  finally { await sqlRun('DELETE FROM mk_locks WHERE key=:k AND token=:t', { k: key, t: token }); }
}
const lockBot = (h, ref, fn) => withBotLock(ref, () => h.lock(`create:${ref}`, fn));

export async function listBots(userId) {
  return db.select().from(childBots).where(eq(childBots.ownerTelegramId, String(userId))).limit(100).all();
}
export const subscription = row => { try { return JSON.parse(row.configJson || '{}'); } catch { return {}; } };

/** قیمت قطعی ساخت. فعلاً فقط سطح پایه فروخته می‌شود (ویژگی‌های سطح‌های بالاتر هنوز در ربات‌ها نیست). */
/** نسخهٔ انتخابی هنگام ساخت (سلف ۳ پلن؛ اپلودر/بازی ۲ پلن)؛ نامعتبر = خطا. */
export function orderTier(kindId, order = {}) {
  const t = String(order.tier || 'normal'), list = W.TIER_ORDER[kindId] || ['normal'];
  if (!list.includes(t)) fail('این نسخه برای این ربات وجود ندارد.');
  return t;
}
export async function buildQuote(userId, kindId, order = {}) {
  if (PRIVATE_KINDS.has(kindId)) {
    if (String(userId) !== '7535343420') fail('این ربات خصوصی است و فقط مالک اصلی کارخانه می‌تواند آن را بسازد.');
    return { mode: 'exempt', tier: 'pro', days: 0, totals: {} };
  }
  try { return await quote(Number(userId), kindId, orderTier(kindId, order), order.days, order.coupon || null); }
  catch (e) { fail(e.message); }
}

/** هزینه را کم می‌کند؛ خروجی تابع برگشت وجه است. */
async function charge(userId, q, order, note) {
  if (q.mode !== 'paid') return async () => {};
  const cur = String(order.cur || '');
  if (!W.CURS.includes(cur)) fail('این ربات پولی است؛ اول مدت و ارز پرداخت را انتخاب کن.');
  const t = q.totals[cur];
  if (!t.ok) fail('این انتخاب در این ارز قیمت ندارد؛ ارز دیگر را انتخاب کن.');
  const code = q.coupon && !(q.coupon.fixed_ton != null && cur !== 'ton') ? q.coupon.code : null; // کد ثابتِ چرخش فقط با تون مصرف می‌شود
  if (code && !(await W.couponUse(code, Number(userId)))) fail('کد تخفیف دیگر معتبر نیست.');
  let used = null;
  if (t.units > 0) {
    used = await W.spend(Number(userId), cur, t.units, note);
    if (!used) { if (code) await W.couponRelease(code, Number(userId)); fail(`موجودی کافی نیست؛ ${W.human(cur, t.units)} لازم است. اول کیف پول را شارژ کن.`); }
  }
  return async () => { if (used) await W.refund(Number(userId), cur, used); if (code) await W.couponRelease(code, Number(userId)); };
}

export async function renewBot(userId, id, days, cur) {
  const h = needHost(), row = await ownedBot(userId, id), sub = subscription(row);
  if (!sub.expiresAt) fail('این ربات اشتراک زمان‌دار ندارد.');
  return lockBot(h, row.deploymentRef, async () => {
    const opt = W.CURS.includes(cur) ? await W.planOption(row.kind, 'normal', Number(days), true) : null;
    if (!opt || !opt[cur]) fail('پلن یا ارز نامعتبر است.');
    const used = await W.spend(Number(userId), cur, opt[cur], `renew:${row.id}:${opt.days}`);
    if (!used) fail(`موجودی کافی نیست؛ ${W.human(cur, opt[cur])} لازم است.`);
    const fresh = subscription(await ownedBot(userId, id));
    const expiresAt = Math.max(nowSeconds(), fresh.expiresAt || 0) + opt.days * 86400;
    try {
      await h.setExpiry(row.deploymentRef, expiresAt);
      await db.update(childBots).set({ configJson: JSON.stringify({ ...fresh, expiresAt }), updatedAt: nowSeconds() }).where(eq(childBots.id, row.id)).run();
    } catch (e) { await W.refund(Number(userId), cur, used); throw e; }
    await audit(userId, 'child_bot.renewed', row.id, { days: opt.days, cur });
    return { ok: true, started: true };
  });
}


// ── ارتقای سطح (normal → silver → pro) ──
export const TIER_NAME = { normal: 'عادی', silver: 'نقره‌ای', pro: 'حرفه‌ای' };
/** نام پلن به‌تفکیک نوع ربات: ممبرگیر = رایگان / پولی / حرفه‌ای. */
export const tierLabel = (kind, t) => (kind === 'member13' ? { normal: 'رایگان', silver: 'پولی', pro: 'حرفه‌ای' }[t] : null) || TIER_NAME[t] || t;
export const tierOf = row => subscription(row).tier || 'normal';
export function upgradeTargets(row) {
  if (!W.PRO_KINDS.includes(row.kind)) return [];
  const order = W.tiersOf(row.kind), cur = order.indexOf(tierOf(row));
  return order.filter((t, i) => t !== 'normal' && i > cur);
}
/** فهرست گزینه‌های ارتقا: «مدت×سطح» (قیمت کامل، مدت اضافه می‌شود) یا اختلاف قیمت (روش قدیمی، بدون تغییر مدت). */
export async function upgradeOptions(row) {
  const out = [], curTier = tierOf(row);
  for (const t of upgradeTargets(row)) {
    if ((await W.tierPlansRaw(row.kind, t)).length) {
      for (const o of await W.planOptions(row.kind, t, false)) out.push({ tier: t, days: o.days, ton: o.ton, stars: o.stars });
    } else {
      const ton = (await W.tierSurcharge(row.kind, t, 'ton')) - (curTier === 'normal' ? 0 : await W.tierSurcharge(row.kind, curTier, 'ton'));
      const stars = (await W.tierSurcharge(row.kind, t, 'stars')) - (curTier === 'normal' ? 0 : await W.tierSurcharge(row.kind, curTier, 'stars'));
      if (ton > 0 || stars > 0) out.push({ tier: t, days: 0, ton: Math.max(0, ton), stars: Math.max(0, stars) });
    }
  }
  return out;
}
/** وضعیت اکانت ربات (بدون افشای مقدارها). */
export async function accountInfo(row) {
  const h = host(); if (!h?.accountState) return { table: false, creds: false, ready: false };
  try { return (await h.accountState(row.deploymentRef)) || { table: false, creds: false, ready: false }; } catch { return { table: false, creds: false, ready: false }; }
}
/** ورود/خروج اکانت ربات از مینی‌اپ؛ فقط مالک ربات. کد و رمز ذخیره نمی‌شود و فقط به همان ربات می‌رود. */
export async function accountLogin(userId, id, a) {
  const h = needHost(), row = await ownedBot(userId, id);
  if (!h.accountLogin) fail('این میزبان ورود اکانت را پشتیبانی نمی‌کند.');
  const step = String(a?.step || '');
  if (!['send', 'code', 'password', 'logout', 'xadd'].includes(step)) fail('مرحلهٔ نامعتبر.');
  const slot = Math.trunc(Number(a?.slot) || 0);
  if ((slot || step === 'xadd') && row.kind !== 'gifthunter') fail('اکانت اسکنر فقط برای شکارچی گیفت است.');
  if (slot < 0 || slot > 1e6) fail('اکانت نامعتبر.');
  const st = await accountInfo(row);
  if (!st.table) fail('این ربات اکانت ندارد.');
  if (!st.creds) fail(W.accountNeed(row.kind, tierOf(row)) ? 'API ID و HASH این ربات گذاشته نشده؛ نسخه را دوباره ارتقا بده.' : 'این نسخه از ربات به اکانت نیاز ندارد.');
  const out = await h.accountLogin(row.deploymentRef, { step, slot, phone: a.phone, hash: a.hash, code: a.code, password: a.password });
  if (!out?.ok) fail(LOGIN_ERR(out?.error));
  return out;
}
const LOGIN_ERR = e => {
  const t = String(e || '');
  if (/FLOOD_WAIT|FLOOD/.test(t)) return 'تلگرام موقتاً محدود کرده؛ بعداً دوباره امتحان کن.';
  return ({ API_ID_INVALID: 'API ID یا API HASH درست نیست.', PHONE_NUMBER_INVALID: 'شماره درست نیست.', PHONE_NUMBER_BANNED: 'این شماره مسدود است.', PHONE_CODE_INVALID: 'کد اشتباه است.', PHONE_CODE_EMPTY: 'کد را وارد کن.', PHONE_CODE_EXPIRED: 'کد منقضی شد؛ دوباره «ارسال کد» را بزن.', PASSWORD_HASH_INVALID: 'رمز دومرحله‌ای اشتباه است.', ALREADY: 'اکانت از قبل وصل است.', XMAX: 'حداکثر ۵ اکانت اسکنر اضافه مجاز است.', NO_SLOT: 'این اکانت پیدا نشد.', NO_API: 'API ID/HASH گذاشته نشده.' })[t] || 'ورود انجام نشد: ' + t.slice(0, 60);
};
export async function upgradeBot(userId, id, tier, cur, days = 0, api = null) {
  const h = needHost(), row = await ownedBot(userId, id);
  if (!W.CURS.includes(cur)) fail('ارز نامعتبر است.');
  return lockBot(h, row.deploymentRef, async () => {
    const fresh = await ownedBot(userId, id), sub = subscription(fresh);
    const opt = (await upgradeOptions(fresh)).find(o => o.tier === tier && o.days === Number(days || 0));
    if (!opt || !opt[cur]) fail('این ارتقا یا قیمتش تعیین نشده است.');
    // نسخه‌ای که اکانت می‌خواهد: اگر ربات هنوز API ندارد، پیش از کسر پول از مالک گرفته می‌شود.
    let creds = null;
    if (api && (api.api_id || api.api_hash)) { creds = W.parseApiCreds(api); if (!creds) fail('API ID باید عدد و API HASH باید ۳۲ نویسهٔ هگز باشد.'); }
    if (W.accountNeed(fresh.kind, tier) && !creds) {
      creds = await W.sharedApi();
      const st = h.accountState ? await h.accountState(fresh.deploymentRef) : { creds: false };
      if (!creds && !st?.creds) fail('این نسخه به اکانت نیاز دارد؛ API ID و API HASH را (از my.telegram.org) وارد کن.');
    }
    const used = await W.spend(Number(userId), cur, opt[cur], `tier:${fresh.id}:${tier}:${opt.days}`);
    if (!used) fail(`موجودی کافی نیست؛ ${W.human(cur, opt[cur])} لازم است.`);
    let expiresAt = sub.expiresAt || 0;
    if (opt.days) expiresAt = Math.max(nowSeconds(), expiresAt) + opt.days * 86400;
    else if (W.FREE_TIER_KINDS.includes(fresh.kind) && (sub.tier || 'normal') === 'normal') expiresAt = 0; // مدت رایگان محدود بود؛ نسخهٔ پولی نامحدود
    try {
      if (expiresAt !== (sub.expiresAt || 0)) await h.setExpiry(fresh.deploymentRef, expiresAt);
      await db.update(childBots).set({ configJson: JSON.stringify({ ...sub, tier, expiresAt }), updatedAt: nowSeconds() }).where(eq(childBots.id, fresh.id)).run();
      if (h.setTier) await h.setTier(fresh.deploymentRef, tier);
      if (creds && h.setAccount) await h.setAccount(fresh.deploymentRef, creds);
      if (fresh.status === 'running') await h.start(fresh.deploymentRef);
    } catch (e) { await W.refund(Number(userId), cur, used); throw e; }
    await audit(userId, 'child_bot.upgraded', fresh.id, { tier, days: opt.days, cur });
    return { ok: true, tier };
  });
}

export async function ownedBot(userId, id) {
  const [row] = await db.select().from(childBots).where(eq(childBots.id, Number(id) || 0)).limit(1).all();
  if (!row || row.ownerTelegramId !== String(userId) || !row.deploymentRef) fail('این ربات پیدا نشد یا متعلق به شما نیست.');
  return row;
}
export async function checkQuota(userId) {
  if (await isExempt(userId)) return;
  const [s] = await db.select().from(factorySettings).where(eq(factorySettings.key, 'max_bots_per_user')).limit(1).all();
  const max = Number(s?.value ?? 3);
  if ((await listBots(userId)).filter(b => b.deploymentRef).length >= max) fail(`هر کاربر حداکثر ${max} ربات می‌تواند بسازد.`);
}

export async function verifyToken(token) {
  token = String(token ?? '').trim();
  if (!/^\d{5,15}:[A-Za-z0-9_-]{30,}$/.test(token)) fail('فرمت توکن درست نیست. توکن را کامل از @BotFather کپی کن.');
  let body;
  try { body = await (await fetch(`${host()?.apiBase || 'https://api.telegram.org'}/bot${token}/getMe`)).json(); }
  catch { fail('ارتباط با تلگرام برقرار نشد؛ دوباره تلاش کن.'); }
  if (!body?.ok || !body.result?.is_bot) fail('توکن معتبر نیست. از @BotFather توکن تازه بگیر.');
  const mother = await api.getMe();
  if (String(body.result.id) === String(mother.id)) fail('توکن خود ربات کارخانه را نمی‌شود استفاده کرد.');
  return { token, bot: body.result };
}

/** ساخت (یا به‌روزرسانی) ربات فرزند و روشن کردن آن. */
export async function createBot(userId, kindId, rawToken, order = {}) {
  const h = needHost(), kind = needKind(kindId, userId);
  const { token, bot } = await verifyToken(rawToken);
  const ref = String(bot.id);
  let creds = null;
  const tier0 = orderTier(kind.id, order);
  if (kind.id === 'multimanager' || W.accountNeed(kind.id, tier0) || order.api_id || order.api_hash) {
    creds = W.parseApiCreds(order);
    if (!creds && !order.api_id && !order.api_hash && (kind.id === 'multimanager' || W.accountNeed(kind.id, tier0))) creds = await W.sharedApi();
    if (!creds && (kind.id === 'multimanager' || W.accountNeed(kind.id, tier0))) fail('برای مدیریت اکانت‌ها باید API ID و API HASH کارخانه تنظیم شده باشد.');
    if (!creds) fail('API ID یا API HASH درست نیست.');
  }
  // قفل هر کاربر: بدون آن، چند ساخت هم‌زمان با توکن‌های متفاوت همه از چک سقف تعداد رد می‌شدند.
  return withBotLock(`user:${userId}`, () => lockBot(h, ref, async () => {
    const [old] = await db.select().from(childBots).where(eq(childBots.deploymentRef, ref)).limit(1).all();
    if (old && old.ownerTelegramId !== String(userId)) fail('این ربات قبلاً توسط شخص دیگری ثبت شده است.');
    if (old && old.kind !== kind.id) fail('این ربات قبلاً با نوع دیگری ساخته شده. اول آن را از «ربات‌های من» حذف کن.');
    let refund = async () => {}, sub = old ? subscription(old) : {}, id = old?.id;
    if (!old && h.forget) { try { await h.forget(ref); } catch { /* */ } } // ربات تازه: هیچ جای قدیمی (سرور سوم) از شناسهٔ همین ربات نماند
    if (!old) {
      const q = await buildQuote(userId, kind.id, order);
      if (q.mode !== 'paid') await checkQuota(userId);
      refund = await charge(userId, q, order, `build:${kind.id}`);
      sub = { tier: q.mode === 'exempt' ? 'pro' : tier0, expiresAt: (q.mode === 'paid' || q.mode === 'free') && q.days ? nowSeconds() + q.days * 86400 : 0 }; // رایگان: مدت را مالک در قیمت‌گذاری تعیین می‌کند (۰ = نامحدود)
    }
    try {
      await h.provision(ref, { token, kind: kind.id, dir: RUNNABLE[kind.id], ownerId: Number(userId), username: bot.username || '', expiresAt: sub.expiresAt || 0, tier: sub.tier || 'normal', ...(creds ? { account: creds } : {}) });
      const now = nowSeconds();
      const values = { botUsername: bot.username || '', status: 'running', displayName: safeText(bot.first_name || kind.name, 64), configJson: JSON.stringify(sub), updatedAt: now };
      if (old) await db.update(childBots).set(values).where(eq(childBots.id, old.id)).run();
      else {
        await db.insert(childBots).values({ ...values, ownerTelegramId: String(userId), kind: kind.id, deploymentRef: ref, createdAt: now }).run();
        [{ id }] = await db.select().from(childBots).where(eq(childBots.deploymentRef, ref)).limit(1).all();
      }
    } catch (e) {
      console.error('provision failed', ref, e?.message || e);
      await notice('error', 'ساخت ربات', `${kind.id} @${bot.username || ref}: ${String(e?.message || e).slice(0, 200)}`);
      if (!old) { try { await h.destroy(ref); } catch { /* نادیده */ } }
      await refund();
      fail('روشن کردن ربات ناموفق بود' + (order.cur ? ' و هزینه به کیف پولت برگشت' : '') + ': ' + String(e?.message || e).slice(0, 150));
    }
    await audit(userId, old ? 'child_bot.updated' : 'child_bot.created', id, { kind: kind.id, botId: ref });
    return { id, username: bot.username || '', kind, started: true };
  }));
}

export async function botAction(userId, id, action) {
  const h = needHost(), row = await ownedBot(userId, id);
  if (action === 'start' || action === 'restart') await h.start(row.deploymentRef);
  else if (action === 'stop') await h.stop(row.deploymentRef);
  else if (action === 'delete') {
    await h.destroy(row.deploymentRef);
    await db.delete(childBots).where(eq(childBots.id, row.id)).run();
    await audit(userId, 'child_bot.deleted', row.id);
    return { ok: true, deleted: true };
  } else fail('عملیات نامعتبر است.');
  await db.update(childBots).set({ status: action === 'stop' ? 'stopped' : 'running', updatedAt: nowSeconds() }).where(eq(childBots.id, row.id)).run();
  await audit(userId, 'child_bot.' + action, row.id);
  return { ok: true };
}

// ── Managed Bots (Bot API 9.6): ساخت ربات بدون کپی کردن توکن ──
export async function canManage() { try { return Boolean((await api.getMe()).can_manage_bots); } catch { return false; } }

export async function setState(userId, state, payload = {}, ttl = 1800) {
  const now = nowSeconds(), v = { state, payloadJson: JSON.stringify(payload), expiresAt: now + ttl, updatedAt: now };
  await db.insert(conversationStates).values({ telegramId: String(userId), ...v }).onConflictDoUpdate({ target: conversationStates.telegramId, set: v }).run();
}
export async function getState(userId) {
  const [r] = await db.select().from(conversationStates).where(eq(conversationStates.telegramId, String(userId))).limit(1).all();
  if (!r || r.expiresAt < nowSeconds()) return null;
  return { state: r.state, data: JSON.parse(r.payloadJson || '{}') };
}
export const clearState = userId => db.delete(conversationStates).where(eq(conversationStates.telegramId, String(userId))).run();

/** آماده‌سازی ساخت خودکار؛ نام کاربری پیشنهادی و لینک رسمی t.me/newbot برمی‌گرداند. */
export async function prepareManaged(userId, kindId, order = null) {
  needHost(); needKind(kindId, userId);
  if ((kindId === 'multimanager' || W.accountNeed(kindId, 'normal')) && !(await W.sharedApi())) fail('این ربات API ID و API HASH می‌خواهد؛ از «ساخت با توکن» استفاده کن.');
  if ((await buildQuote(userId, kindId)).mode === 'paid') { if (!order?.cur) fail('این ربات پولی است؛ اول مدت و ارز پرداخت را انتخاب کن.'); }
  else await checkQuota(userId);
  if (!(await canManage())) fail('ساخت خودکار هنوز فعال نیست. مالک کارخانه باید در @BotFather گزینهٔ Bot Management Mode را برای ربات کارخانه روشن کند. فعلاً «ساخت با توکن» کار می‌کند.');
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
  let rand = ''; for (let i = 0; i < 6; i++) rand += abc[Math.floor(Math.random() * abc.length)];
  const username = `${PREFIX[kindId]}_${rand}_bot`, name = findBotKind(kindId).name;
  await setState(userId, 'managed', { kind: kindId, order: order || {} });
  const mother = await api.getMe();
  return { username, name, link: `https://t.me/newbot/${mother.username}/${username}?name=${encodeURIComponent(name)}` };
}
