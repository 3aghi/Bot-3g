/**
 * بازار گیفت (استارز و تون). دو بخش که مالک جدا خاموش/روشن می‌کند (پیش‌فرض خاموش):
 *  ۱) shop: گیفت‌های استارزی تلگرام؛ کاربر با ⭐ یا 💎 می‌خرد و ربات با استارز خودش sendGift می‌زند.
 *     قیمت ⭐ = star_count × (۱+markup٪)؛ قیمت 💎 از همان مقدار با نرخ لحظه‌ای. شکست ارسال ← بازگشت کامل.
 *  ۲) coll: گیفت‌های یکتا در اکانت Business (vault). لیست با قیمت ⭐ یا 💎، خرید، برداشت (کارمزد ⭐ یا 💎)،
 *     گیفت معمولی ← تبدیل به ⭐ (بدون قفل). کارمزد معامله از فروشنده کم و به مالک می‌رسد.
 * امنیت: خرید گیفت با استارز فقط با استارز آزاد (قفل ۲۱روزه دور زده نشود)؛ هر تغییر وضعیت اتمیک؛ بازیابی در giftTick.
 * تصمیم مالک: هر چیزی که از اکانت گیفت یا استارز ربات خارج می‌شود (خرید فروشگاه، برداشت، تبدیل) «درخواست» می‌شود و
 * فقط با دکمهٔ تأیید مالک (مدیریت ← برداشت‌ها) انجام می‌شود. سرور خودش هیچ گیفتی را منتقل یا تبدیل نمی‌کند.
 */
import * as W from './wallet/core.js';
import { fetch } from 'sdk';
import { HOST_URL } from './host_remote.js';
import { usdPrice } from './wallet/rates.js';
import { all, get, run, epoch, randomChars } from './wallet/sql.js';
import { tg, send } from './sb/kit.js';
import { notice } from './notices.js';
import { OWNER, guard, ownerOnly, err, audit } from './mini/guard.js';
import { all as sqlAll } from './wallet/sql.js';

let ready = false;
export async function ensure() {
  if (ready) return; await run(`CREATE TABLE IF NOT EXISTS mk_gifts (
    id INTEGER PRIMARY KEY AUTOINCREMENT, owned_id TEXT NOT NULL UNIQUE, owner_uid INTEGER NOT NULL DEFAULT 0, kind TEXT NOT NULL DEFAULT 'unique',
    name TEXT NOT NULL DEFAULT '', meta TEXT NOT NULL DEFAULT '{}', status TEXT NOT NULL DEFAULT 'held', list_cur TEXT NOT NULL DEFAULT '', list_amt INTEGER NOT NULL DEFAULT 0,
    buyer INTEGER NOT NULL DEFAULT 0, paid INTEGER NOT NULL DEFAULT 0, seller_paid INTEGER NOT NULL DEFAULT 0, src_uid INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL)`);
  await run('CREATE TABLE IF NOT EXISTS mk_gift_log (id INTEGER PRIMARY KEY AUTOINCREMENT, gid INTEGER NOT NULL DEFAULT 0, ev TEXT NOT NULL, uid INTEGER NOT NULL DEFAULT 0, data TEXT NOT NULL DEFAULT \'\', at INTEGER NOT NULL)');
  await run("CREATE TABLE IF NOT EXISTS mk_gift_req (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, uid INTEGER NOT NULL, gid INTEGER NOT NULL DEFAULT 0, to_uid INTEGER NOT NULL DEFAULT 0, gift_id TEXT NOT NULL DEFAULT '', label TEXT NOT NULL DEFAULT '', username TEXT NOT NULL DEFAULT '', cur TEXT NOT NULL DEFAULT '', price INTEGER NOT NULL DEFAULT 0, used TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'pending', at INTEGER NOT NULL, done_at INTEGER NOT NULL DEFAULT 0)");
  // برداشت/تبدیل‌های نیمه‌کارهٔ نسخهٔ قبل هم وارد صف تأیید دستی می‌شوند
  await run("INSERT INTO mk_gift_req(kind,uid,gid,to_uid,label,used,at) SELECT CASE g.status WHEN 'out' THEN 'wd' ELSE 'conv' END,g.owner_uid,g.id,g.owner_uid,g.name,COALESCE((SELECT value FROM mk_settings WHERE key='gwdu:'||g.id),''),g.at FROM mk_gifts g WHERE g.status IN ('out','conv') AND NOT EXISTS(SELECT 1 FROM mk_gift_req r WHERE r.gid=g.id AND r.status IN ('pending','work'))");
  await run("UPDATE mk_gifts SET status='held',list_cur='',list_amt=0 WHERE status='listed' AND list_cur='usd'"); // قیمت‌های دلاری قدیمی: از فروش خارج تا صاحبش دوباره قیمت بگذارد
  ready = true;
}
const num = async (k, d) => { const v = Number(await W.setting(k, String(d))); return Number.isFinite(v) && v >= 0 ? v : d; };
export const shopOn = async () => (await W.setting('gift_shop_on', '0')) === '1';
export const collOn = async () => (await W.setting('gift_coll_on', '0')) === '1';
export const fees = async () => ({ buy_pct: await num('gift_buy_fee', 5), wd_stars: Math.floor(await num('gift_wd_fee_stars', 25)), wd_ton: await num('gift_wd_fee_ton', 0.1), markup_pct: await num('gift_shop_markup', 10), min_list_stars: Math.floor(await num('gift_min_list_stars', 10)), min_list_ton: await num('gift_min_list_ton', 0.1) });
export const vaultConn = () => W.setting('vault_conn', '');
export async function glog(gid, ev, uid = 0, data = '') { try { await run('INSERT INTO mk_gift_log(gid,ev,uid,data,at) VALUES(:g,:e,:u,:d,:t)', { g: gid, e: ev, u: uid, d: typeof data === 'string' ? data.slice(0, 300) : JSON.stringify(data).slice(0, 300), t: epoch() }); } catch { /* لاگ نباید عملیات را بشکند */ } }
const j = s => { try { return JSON.parse(s || '{}'); } catch { return {}; } };
const CUR = c => { c = String(c || 'stars'); if (!W.CURS.includes(c)) throw new Error('ارز: stars یا ton'); return c; };
const FREE = ' (استارزِ تازه‌شارژشده تا پایان قفل برای خرید گیفت قابل استفاده نیست)';
const need = (cur, amt) => `موجودی کافی نیست (لازم: ${W.human(cur, amt)}).` + (cur === 'stars' ? FREE : '');

// ───────── دو حالت اتصال اکانت نگهدارنده: business (پیش‌فرض) یا phone (ورود با شماره، روی Cloudflare) ─────────
const VAULT_KEY = '__VAULT_KEY__'; // هنگام استقرار با sha256(MASTER_KEY+':vault') جایگزین می‌شود؛ در مخزن مقدار ندارد.
const vaultKey = () => globalThis.__saghiVaultKey || VAULT_KEY;
export const vaultMode = async () => ((await W.setting('vault_mode', 'business')) === 'phone' ? 'phone' : 'business');
const MT_FA = { RECIPIENT_UNKNOWN: 'اکانت گیفت تو را نمی‌شناسد؛ یوزرنیم بگذار یا یک پیام به اکانت گیفت بفرست و دوباره بزن.', NOT_LOGGED_IN: 'اکانت گیفت وارد نشده است.', BALANCE_TOO_LOW: 'استارزِ اکانت گیفت برای کارمزد انتقال کافی نیست.', PHONE_CODE_INVALID: 'کد اشتباه است.', PHONE_CODE_EXPIRED: 'کد منقضی شد؛ دوباره کد بگیر.', PASSWORD_HASH_INVALID: 'رمز دومرحله‌ای اشتباه است.', PHONE_NUMBER_INVALID: 'شماره درست نیست.', API_ID_INVALID: 'API ID / API HASH درست نیست.', ALREADY: 'اکانت از قبل وارد شده است.', NO_PENDING: 'اول کد بگیر.' };
/** { ok, r, err, unknown } ؛ unknown = معلوم نیست عملیات انجام شده یا نه (قطعی/تایم‌اوت). */
export async function mtCall(op, a = {}) {
  const key = vaultKey(); if (key.length !== 64) return { ok: false, err: 'کلید اکانت گیفت در استقرار تنظیم نشده است.' };
  let body;
  try { const res = await fetch(HOST_URL + '/vault', { method: 'POST', headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' }, body: JSON.stringify({ op, a }) }); body = await res.json(); }
  catch (e) { return { ok: false, unknown: true, err: 'ارتباط با میزبان برقرار نشد.' }; }
  if (body?.ok) return { ok: true, r: body.result || {} };
  const code = String(body?.error || 'خطا');
  return { ok: false, unknown: code === 'TIMEOUT', err: MT_FA[code] || code };
}
/** راننده: همهٔ کارهای گیفت روی اکانت از این‌جا می‌گذرد. null = وصل نیست. شناسهٔ گیفت در حالت شماره «mt:<id>» است. */
export async function driver() {
  if (await vaultMode() === 'phone') {
    if ((await W.setting('vault_mt_ready', '0')) !== '1') return null;
    return {
      mode: 'phone', mine: id => String(id).startsWith('mt:'),
      async list() {
        const r = await mtCall('list'); if (!r.ok) return { ok: false, err: r.err };
        return { ok: true, complete: r.r.complete !== false, items: (r.r.items || []).map(x => ({ ...x, owned: 'mt:' + x.ref })) };
      }
    };
  }
  const conn = await vaultConn(); if (!conn) return null;
  return {
    mode: 'business', mine: id => !String(id).startsWith('mt:'),
    async list() {
      const items = []; let off = '';
      for (let i = 0; i < 30; i++) {
        const r = await tg('getBusinessAccountGifts', { business_connection_id: conn, limit: 100, ...(off ? { offset: off } : {}) });
        if (!r.ok) return { ok: false, err: r.err };
        for (const og of r.r?.gifts || []) {
          const u = og.type === 'unique', gi = og.gift || {};
          items.push({ owned: String(og.owned_gift_id), uniq: u, slug: u ? gi.name : '', base: gi.base_name, number: gi.number, transfer: og.transfer_star_count || 0, stars: gi.star_count || 0, convert: og.convert_star_count || 0, emoji: gi.sticker?.emoji || '🎁', from: 0, date: 0 });
        }
        off = r.r?.next_offset; if (!off) return { ok: true, complete: true, items };
      }
      return { ok: true, complete: false, items };
    }
  };
}

// ───────── اتصال اکانت مالک (Telegram Business) ─────────
export const vaultUid = async () => Number(await W.setting('vault_uid', '0')) || 0;
// هر رویداد اتصال Business: شناسهٔ اتصال هر اکانت ذخیره می‌شود (bcid:<uid>)؛ اگر اکانت همان vault_uid ثبت‌شدهٔ مالک بود به بازار گیفت وصل می‌شود.
// برگشت false = اکانت دیگری است (مثلاً سلف) و به موتور سلف می‌رسد؛ اکانت گیفت هم‌زمان می‌تواند سلف هم باشد.
export async function onVaultConnection(bc) {
  const id = Number(bc?.user?.id || 0); if (!id) return false;
  await W.setSetting('bcid:' + id, bc.is_enabled ? bc.id : '');
  if (id !== await vaultUid()) return false;
  return applyVault(bc, bc.user_chat_id || OWNER);
}
async function applyVault(bc, chat) {
  if (!bc.is_enabled) { await W.setSetting('vault_conn', ''); await notice('warn', 'اکانت گیفت', 'اتصال Business اکانت گیفت قطع شد؛ خرید/برداشت گیفت کلکسیونی تا اتصال دوباره متوقف است.'); return false; }
  await W.setSetting('vault_conn', bc.id); await W.setSetting('vault_rights', JSON.stringify(bc.rights || {}));
  const ok = bc.rights?.can_view_gifts_and_stars;
  await send(chat, `🎁 <b>اکانت گیفت وصل شد</b>\n${ok ? 'دسترسی‌ها کامل است.' : '⚠️ برای کار کامل در تنظیمات Business مجوز «دیدن گیفت‌ها» را روشن کن (مجوز انتقال لازم نیست).'}`).catch(() => {});
  return false;
}
// مالک آیدی عددی اکانت گیفت را ثبت می‌کند؛ اگر اتصالش قبلاً دیده شده بود همان لحظه فعال می‌شود (با تأیید از خود تلگرام).
export async function setVault(uidNum) {
  const id = Math.floor(Number(uidNum)); if (!(id > 0)) throw new Error('آیدی عددی نامعتبر است.');
  const prev = await vaultUid(); await W.setSetting('vault_uid', String(id));
  if (prev !== id) { await W.setSetting('vault_conn', ''); await W.setSetting('vault_rights', ''); }
  const cid = await W.setting('bcid:' + id, '');
  if (!cid) return { linked: false };
  const r = await tg('getBusinessConnection', { business_connection_id: cid });
  if (!r.ok || !r.r?.is_enabled || Number(r.r.user?.id) !== id) { await W.setSetting('vault_conn', ''); return { linked: false }; }
  await applyVault(r.r, OWNER); return { linked: true, rights: r.r.rights || {} };
}
// ───────── ثبت گیفت ورودی ─────────
export async function addGift(g, ownerUid, src) {
  await ensure(); const gi = g.unique_gift || g.gift; if (!gi) return null;
  const owned = String(g.owned_gift_id || gi.owned_gift_id || ''); if (!owned) return null;
  const uniq = !!g.unique_gift || gi.base_name !== undefined || g.gift?.base_name !== undefined;
  const raw = g.unique_gift?.gift || g.gift?.gift || g.gift;
  const meta = uniq ? { name: raw?.name, base: raw?.base_name, number: raw?.number, transfer: g.transfer_star_count || 0 } : { stars: raw?.star_count || 0, convert: g.convert_star_count || 0, emoji: raw?.sticker?.emoji || '🎁' };
  const name = uniq ? `${raw?.base_name || 'گیفت'} #${raw?.number ?? ''}` : `${meta.emoji} گیفت ${meta.stars}⭐`;
  if (await adopt(owned, uniq, meta, src)) return null;
  const r = await all('INSERT INTO mk_gifts(owned_id,owner_uid,kind,name,meta,status,src_uid,created_at) VALUES(:o,:u,:k,:n,:m,\'held\',:s,:c) ON CONFLICT(owned_id) DO NOTHING RETURNING id', { o: owned, u: ownerUid, k: uniq ? 'unique' : 'regular', n: name, m: JSON.stringify(meta), s: src || 0, c: epoch() });
  if (r.length) { await glog(r[0].id, 'in', ownerUid, { src, owned }); return { id: r[0].id, name, uniq }; }
  // همان گیفت قبلاً از اکانت رفته/گم‌شده بود و دوباره آمد ← زنده‌سازی (حق فرستندهٔ جدید ضایع نشود)
  const rv = await all("UPDATE mk_gifts SET owner_uid=:u,status='held',list_cur='',list_amt=0,buyer=0,src_uid=:s WHERE owned_id=:o AND status IN ('withdrawn','missing','converted') RETURNING id", { u: ownerUid, s: src || 0, o: owned });
  if (rv.length) { await glog(rv[0].id, 'revive', ownerUid, { src }); return { id: rv[0].id, name, uniq }; }
  return null;
}
/**
 * همان گیفت با شناسهٔ دیگر (تغییر حالت Business↔شماره): ردیف قبلی (با همان صاحب) شناسهٔ تازه می‌گیرد و دوباره ثبت نمی‌شود.
 * یکتا با slug؛ معمولی فقط بین دو حالت و با همان ارزش استارزی.
 */
async function adopt(owned, uniq, meta, src) {
  if (await get('SELECT 1 AS x FROM mk_gifts WHERE owned_id=:o', { o: owned })) return false;
  const mt = owned.startsWith('mt:');
  const rows = await all("SELECT id,owned_id,meta,status,src_uid FROM mk_gifts WHERE kind=:k AND status IN ('held','listed','sale','out','conv','missing') ORDER BY id", { k: uniq ? 'unique' : 'regular' });
  const other = r => r.owned_id.startsWith('mt:') !== mt;
  let hit;
  if (uniq) hit = rows.find(r => meta.name && j(r.meta).name === meta.name && (r.status !== 'missing' || other(r)));
  else {
    const same = rows.filter(r => other(r) && j(r.meta).stars === meta.stars);
    hit = same.find(r => Number(r.src_uid) === Number(src || 0) && src) || same.find(r => !r.src_uid || !src);
  }
  if (!hit) return false;
  await run("UPDATE mk_gifts SET owned_id=:n,meta=:m,status=CASE WHEN status='missing' THEN 'held' ELSE status END WHERE id=:i", { n: owned, m: JSON.stringify({ ...j(hit.meta), ...meta }), i: hit.id });
  await glog(hit.id, 'relink', 0, { from: hit.owned_id, to: owned });
  return true;
}
/** آیا گیفت هنوز در اکانت هست؟ true/false؛ null = نامعلوم (خطا/ناقص) */
async function inAccount(drv, owned) {
  if (!drv.mine(owned)) return null;
  const r = await drv.list(); if (!r.ok) return null;
  if (r.items.some(x => x.owned === String(owned))) return true;
  return r.complete ? false : null;
}
export async function onVaultMessage(msg) {
  const conn = await vaultConn(); if (!conn || msg.business_connection_id !== conn) return false;
  const g = msg.unique_gift || msg.gift; if (!g) return false;
  if (await vaultMode() === 'phone') return true; // ثبت از همگام‌سازی اکانت (جلوگیری از دوبار ثبت)
  const from = Number(msg.from?.id || 0), vu = await vaultUid();
  if (!from || from === vu || Number(msg.chat?.id) !== from) return true; // پیام خروجی خود اکانت/گروه ← گیفتِ ورودی نیست
  const known = from !== OWNER ? await get('SELECT 1 AS x FROM mk_users WHERE user_id=:u', { u: from }) : null;
  const owner = known ? from : 0; // ناشناس/خود مالک/استارت‌نکرده ← برای خود اکانت (فروشگاه)
  const r = await addGift(msg.unique_gift ? { ...msg.unique_gift, unique_gift: msg.unique_gift } : { ...msg.gift, gift: msg.gift }, owner, from);
  if (r) { if (owner) await send(owner, `🎁 گیفت <b>${r.name}</b> به موجودی‌ات اضافه شد.\nاز مینی‌اپ ← بازار ← گیفت کلکسیونی می‌توانی لیست کنی یا برداشت کنی.`); else await notice('info', 'گیفت ورودی', `${r.name} (فرستنده ${from || 'نامشخص'}) به موجودی اکانت اضافه شد.`); }
  return true;
}
/**
 * همگام‌سازی: گیفت‌های ثبت‌نشدهٔ اکانت ثبت می‌شوند. در حالت شماره، گیفتی که بعد از اولین ورود رسیده و فرستنده‌اش
 * کاربر ربات است به نام او ثبت می‌شود؛ بقیه (قدیمی‌ترها، ناشناس‌ها) به فروشگاه مالک.
 */
export async function syncVault() {
  await ensure(); const drv = await driver(); if (!drv) throw new Error('اکانت گیفت وصل نیست.');
  const list = await drv.list(); if (!list.ok) throw new Error('خواندن گیفت‌های اکانت ناموفق: ' + list.err);
  const since = Number(await W.setting('vault_since', '0')), vu = await vaultUid(); let added = 0;
  for (const x of list.items) {
    const from = Number(x.from || 0);
    const known = from && from !== OWNER && from !== vu && since && x.date >= since ? await get('SELECT 1 AS x FROM mk_users WHERE user_id=:u', { u: from }) : null;
    const owner = known ? from : 0;
    const raw = x.uniq ? { name: x.slug, base_name: x.base, number: x.number } : { star_count: x.stars, sticker: { emoji: x.emoji } };
    const g = x.uniq ? { unique_gift: { ...raw, gift: raw }, owned_gift_id: x.owned, transfer_star_count: x.transfer } : { gift: { ...raw, gift: raw }, owned_gift_id: x.owned, convert_star_count: x.convert };
    const r = await addGift(g, owner, from);
    if (r) { added++; if (owner) await send(owner, `🎁 گیفت <b>${r.name}</b> به موجودی‌ات اضافه شد.`); else if (drv.mode === 'phone' && x.date >= since) await notice('info', 'گیفت ورودی', `${r.name} (فرستنده ${from || 'نامشخص'}) به فروشگاه اضافه شد.`); }
    else if (x.uniq && x.transfer !== undefined) await run("UPDATE mk_gifts SET meta=:m WHERE owned_id=:o AND meta!=:m", { o: x.owned, m: JSON.stringify({ name: x.slug, base: x.base, number: x.number, transfer: x.transfer || 0 }) });
  }
  await W.setSetting('vault_need_sync', '');
  return added;
}
/** حالت شماره رویداد ندارد؛ حداکثر هر every ثانیه یک‌بار همگام می‌شود. */
export async function phoneSync(every = 60) {
  if (await vaultMode() !== 'phone' || (await W.setting('vault_mt_ready', '0')) !== '1') return 0;
  const t = epoch(); if (t - Number(await W.setting('vault_sync_at', '0')) < every) return 0;
  await W.setSetting('vault_sync_at', String(t));
  try { return await syncVault(); } catch (e) { console.error('phone sync', e?.message || e); return 0; }
}

// ───────── تب ۱: خرید گیفت استارزی ─────────
export async function catalog() {
  let c = j(await W.setting('gift_catalog', ''));
  if (!(c.t && epoch() - c.t < 600 && c.items?.length)) {
    const r = await tg('getAvailableGifts', {}); if (!r.ok) { if (c.items?.length) return c.items; throw new Error('فهرست گیفت‌ها در دسترس نیست.'); }
    const live = (r.r?.gifts || []).filter(g => !g.is_unlimited_hidden).map(g => ({ id: g.id, stars: g.star_count, emoji: g.sticker?.emoji || '🎁', left: g.remaining_count ?? null }));
    // تاریخچهٔ همهٔ گیفت‌هایی که تاکنون دیده شده؛ آنچه الان در فهرست نیست یا تمام شده ← «ناموجود» (مثل مارکت تلگرام)
    const seen = j(await W.setting('gift_seen', '')), now = new Set(live.map(g => String(g.id)));
    for (const g of live) seen[g.id] = { id: g.id, stars: g.stars, emoji: g.emoji };
    const items = [...live.map(g => ({ ...g, na: g.left === 0 })), ...Object.values(seen).filter(g => !now.has(String(g.id))).map(g => ({ ...g, left: 0, na: true }))].sort((a, b) => (a.na - b.na) || a.stars - b.stars);
    await W.setSetting('gift_seen', JSON.stringify(seen)); await W.setSetting('gift_catalog', JSON.stringify({ t: epoch(), items })); return items;
  }
  return c.items;
}
export async function shopPrice(stars) { const f = await fees(); return Math.ceil(stars * (1 + f.markup_pct / 100) - 1e-6); }
/** معادل تونِ قیمت استارزی به نرخ لحظه؛ null = نرخ نامعلوم (پرداخت تون بسته) */
export async function shopPriceTon(stars) {
  const t = await usdPrice('ton').catch(() => null), su = Number(await W.setting('stars_usd', '0.013'));
  return t > 0 && su > 0 ? Math.ceil(await shopPrice(stars) * su / t * 1000 - 1e-6) * 1_000_000 : null; // گرد به ۰٫۰۰۱ گرام
}
export async function buyShop(uid, giftId, to, cur = 'stars') {
  if (!(await shopOn())) throw new Error('این بخش فعلاً غیرفعال است.'); cur = CUR(cur); await ensure();
  const g = (await catalog()).find(x => String(x.id) === String(giftId)); if (!g) throw new Error('گیفت پیدا نشد.');
  if (g.na) throw new Error('این گیفت فعلاً ناموجود است.');
  to = Number(to) || uid; if (!Number.isInteger(to) || to <= 0) throw new Error('آیدی گیرنده نامعتبر است.');
  if (to !== uid && !(await W.user(to))) throw new Error('گیرنده باید ربات را استارت کرده باشد.');
  const price = cur === 'ton' ? await shopPriceTon(g.stars) : await shopPrice(g.stars); if (price == null) throw new Error('نرخ لحظه‌ای GRAM در دسترس نیست؛ با استارز بخر یا کمی بعد تلاش کن.');
  const ref = `gshop:${uid}:${epoch()}:${g.id}`;
  const used = await W.spend(uid, cur, price, `gift ${g.stars}⭐`, ref, true); if (!used) throw new Error(need(cur, price));
  let row;
  try { [row] = await all("INSERT INTO mk_gifts(owned_id,owner_uid,kind,name,meta,status,src_uid,created_at) VALUES(:o,:u,'shop',:n,:m,'held',:s,:c) RETURNING id", { o: `v:${uid}:${epoch()}:${randomChars('abcdefghjkmnpqrstuvwxyz23456789', 8)}`, u: to, n: `${g.emoji} گیفت ${g.stars}⭐`, m: JSON.stringify({ gift_id: String(g.id), stars: g.stars, emoji: g.emoji }), s: uid, c: epoch() }); }
  catch (e) { await W.refund(uid, cur, used); throw new Error('ثبت گیفت ناموفق بود؛ پولت برگشت.'); }
  await glog(row.id, 'shop_buy', uid, { price, cur, to });
  if (to !== uid) await send(to, `🎁 یک گیفت ${g.emoji} به گیفت‌هایت اضافه شد.`).catch(() => {});
  return { price, cur, to, id: row.id };
}
/** گیفت فروشگاهیِ داخل موجودی: برداشت = درخواست برای مالک (از اکانت خودش می‌فرستد؛ از استارز ربات کم نمی‌شود). */
async function withdrawShop(uid, g, username) {
  if (!username) throw new Error('برای برداشت اول در تلگرام یوزرنیم بگذار تا گیفت برایت فرستاده شود.');
  const c = await all("UPDATE mk_gifts SET status='out',at=:t WHERE id=:i AND owner_uid=:u AND status='held' RETURNING id", { i: g.id, u: uid, t: epoch() }); if (!c.length) throw new Error('این گیفت قابل برداشت نیست.');
  try { await addReq({ kind: 'wdv', uid, gid: g.id, label: g.name, username: String(username) }); }
  catch (e) { await run("UPDATE mk_gifts SET status='held' WHERE id=:i AND status='out'", { i: g.id }); throw new Error('ثبت درخواست ناموفق بود.'); }
  return { fee: 0, pending: true };
}
/** تبدیل به استارز ربات: چیزی از اکانت خارج نمی‌شود، پس فوری است؛ استارز حاصل قفل نمی‌شود (دستور مالک). */
async function convertShop(uid, g) {
  const stars = Math.floor(j(g.meta).stars || 0);
  const c = await all("UPDATE mk_gifts SET status='converted' WHERE id=:i AND owner_uid=:u AND status='held' RETURNING id", { i: g.id, u: uid }); if (!c.length || !(stars > 0)) throw new Error('این گیفت قابل تبدیل نیست.');
  try { await W.wideCredit(uid, 'stars', stars, 'gift', `convert #${g.id}`, 'gift_convert'); }
  catch (e) { await run("UPDATE mk_gifts SET status='held' WHERE id=:i AND status='converted'", { i: g.id }); throw new Error('تبدیل ناموفق بود؛ دوباره تلاش کن.'); }
  await glog(g.id, 'converted', uid, { stars }); return { stars };
}
const shopGift = (uid, id) => get("SELECT * FROM mk_gifts WHERE id=:i AND owner_uid=:u AND status='held' AND kind='shop'", { i: id, u: uid });

// ───────── صف تأیید دستی مالک ─────────
async function addReq(r) {
  const [row] = await all('INSERT INTO mk_gift_req(kind,uid,gid,to_uid,gift_id,label,username,cur,price,used,at) VALUES(:k,:u,:g,:to,:gi,:l,:un,:c,:p,:us,:t) RETURNING id',
    { k: r.kind, u: r.uid, g: r.gid || 0, to: r.to || r.uid, gi: String(r.giftId || ''), l: r.label, un: r.username || '', c: r.cur || '', p: r.price || 0, us: r.used ? JSON.stringify({ cur: r.cur, used: r.used }) : '', t: epoch() });
  const what = { wdv: 'برداشت گیفت استارزی (از اکانت خودت بفرست)', shop: 'خرید گیفت استارزی', wd: 'برداشت گیفت', conv: 'تبدیل گیفت به استارز' }[r.kind];
  await send(OWNER, `🎁 <b>درخواست تازه #${row.id}</b>: ${what}\n${r.label}\nکاربر: <code>${r.uid}</code>\nاز مینی‌اپ ← مدیریت ← برداشت‌ها تأیید یا رد کن.`).catch(() => {});
  return row.id;
}
export async function listReqs() {
  await ensure();
  const open = (await all("SELECT * FROM mk_gift_req WHERE status IN ('pending','work') ORDER BY id LIMIT 100")).map(r => ({ id: r.id, kind: r.kind, uid: r.uid, to: r.to_uid, username: r.username, label: r.label, cur: r.cur, amt: r.price ? (r.cur === 'ton' ? r.price / 1e9 : r.price) : 0, stuck: r.status === 'work', at: r.at }));
  const inc = { shop_stars: 0, shop_ton: 0, wd_stars: 0, wd_ton: 0, fee_stars: 0, fee_ton: 0 };
  for (const r of await all("SELECT kind,cur,SUM(price) s FROM mk_gift_req WHERE status='done' AND kind='wd' AND price>0 GROUP BY kind,cur")) { const k = `${r.kind}_${r.cur}`; if (k in inc) inc[k] += Number(r.s) || 0; }
  for (const r of await all("SELECT data FROM mk_gift_log WHERE ev='shop_buy' ORDER BY id DESC LIMIT 5000")) { const d = j(r.data), k = `shop_${d.cur}`; if (k in inc) inc[k] += Number(d.price) || 0; }
  for (const r of await all("SELECT data FROM mk_gift_log WHERE ev='sold' ORDER BY id DESC LIMIT 5000")) { const d = j(r.data), k = `fee_${d.cur}`; if (k in inc) inc[k] += Number(d.fee) || 0; }
  for (const k of Object.keys(inc)) if (k.endsWith('_ton')) inc[k] /= 1e9;
  return { reqs: open, income: inc };
}
/** فقط مالک. ok=true: کار انجام شد (برداشت/تبدیل را مالک قبلاً دستی در تلگرام زده؛ خرید فروشگاه با همین دکمه ارسال می‌شود). ok=false: رد و برگشت پول/گیفت. */
export async function decideReq(rid, ok) {
  await ensure();
  const claim = await all("UPDATE mk_gift_req SET status='work',done_at=:t WHERE id=:i AND (status='pending' OR (status='work' AND done_at<:old)) RETURNING *", { i: Number(rid), t: epoch(), old: epoch() - 300 });
  if (!claim.length) throw new Error('این درخواست باز نیست یا همین الان در حال انجام است.');
  const q = claim[0], back = () => run("UPDATE mk_gift_req SET status='pending' WHERE id=:i AND status='work'", { i: q.id });
  const close = st => run('UPDATE mk_gift_req SET status=:s,done_at=:t WHERE id=:i', { s: st, t: epoch(), i: q.id });
  const g = q.gid ? await get('SELECT * FROM mk_gifts WHERE id=:i', { i: q.gid }) : null;
  const from = q.kind === 'conv' ? 'conv' : 'out';
  if (q.kind !== 'shop' && (!g || g.status !== from)) { await back(); throw new Error('وضعیت گیفت تغییر کرده است؛ گزارش گیفت را ببین.'); }
  let here = null;
  if (g && g.kind !== 'shop') { try { const drv = await driver(); if (drv) here = await inAccount(drv, g.owned_id); } catch { here = null; } }
  if (ok) {
    if (q.kind === 'shop') await close('done'); // درخواست‌های قدیمی: مالک از اکانت خودش می‌فرستد
    else {
      if (here === true) { await back(); throw new Error('این گیفت هنوز در اکانت است؛ اول دستی در تلگرام انجام بده، بعد تأیید را بزن.'); }
      if (q.kind === 'conv') await finishConv(g.id, g.owner_uid || OWNER);
      else { await run("UPDATE mk_gifts SET status='withdrawn' WHERE id=:i AND status='out'", { i: g.id }); await glog(g.id, 'wd_ok', q.uid); }
      await close('done');
    }
    await send(q.uid, `✅ درخواست گیفت تو انجام شد: <b>${q.label}</b>`).catch(() => {});
  } else {
    if (q.kind !== 'shop') {
      if (here === false) { await back(); throw new Error('این گیفت دیگر در اکانت نیست؛ رد کردن یعنی کاربر دو بار سود می‌برد. تأیید را بزن.'); }
      await run("UPDATE mk_gifts SET status='held' WHERE id=:i AND status=:s", { i: g.id, s: from }); await glog(g.id, 'req_rejected', q.uid);
    }
    await close('rejected');
    const u = j(q.used); if (u.used) await W.refund(q.uid, u.cur, u.used);
    await send(q.uid, `❌ درخواست گیفت تو رد شد: <b>${q.label}</b>${u.used ? '\nپولت برگشت.' : ''}`).catch(() => {});
  }
  return true;
}

// ───────── تب ۲: کلکسیونی ─────────
export async function listUnique() {
  await ensure(); return (await all("SELECT id,owner_uid,name,meta,list_cur,list_amt FROM mk_gifts WHERE kind='unique' AND status='listed' ORDER BY id DESC LIMIT 100")).map(r => ({ ...r, meta: j(r.meta) }));
}
export async function mine(uid) { await ensure(); return (await all("SELECT id,kind,name,meta,status,list_cur,list_amt FROM mk_gifts WHERE owner_uid=:u AND status IN ('held','listed','out','conv') ORDER BY id DESC LIMIT 200", { u: uid })).map(r => ({ ...r, meta: j(r.meta) })); }
export function parseListPrice(cur, raw) {
  cur = CUR(cur);
  const s = String(raw ?? '').trim().replace(/[۰-۹]/g, c => '۰۱۲۳۴۵۶۷۸۹'.indexOf(c)).replace('٫', '.');
  if (!(cur === 'ton' ? /^\d+(\.\d{1,9})?$/ : /^\d+$/).test(s)) throw new Error(cur === 'ton' ? 'قیمت گرام نامعتبر است.' : 'قیمت استارز باید عدد صحیح باشد.');
  const n = Number(s); if (!(n > 0) || n > (cur === 'ton' ? 1e6 : 1e8)) throw new Error('قیمت نامعتبر است.');
  return W.toUnits(cur, s);
}
export async function listGift(uid, id, cur, raw, asOwner = false) {
  if (!(await collOn())) throw new Error('این بخش فعلاً غیرفعال است.'); await ensure();
  if (!(await driver())) throw new Error('اکانت گیفت وصل نیست؛ فعلاً امکان لیست‌کردن نیست.');
  cur = CUR(cur); const amt = parseListPrice(cur, raw), f = await fees(), min = W.toUnits(cur, cur === 'ton' ? f.min_list_ton : f.min_list_stars);
  if (amt < min) throw new Error(`حداقل قیمت ${W.human(cur, min)} است.`);
  const r = await all("UPDATE mk_gifts SET status='listed',list_cur=:c,list_amt=:a,at=:t WHERE id=:i AND owner_uid=:u AND kind='unique' AND status='held' RETURNING id", { c: cur, a: amt, t: epoch(), i: id, u: asOwner ? 0 : uid });
  if (!r.length) throw new Error('این گیفت قابل لیست‌شدن نیست.'); return true;
}
export async function unlistGift(uid, id, asOwner = false) {
  const r = await all("UPDATE mk_gifts SET status='held',list_cur='',list_amt=0 WHERE id=:i AND owner_uid=:u AND status='listed' RETURNING id", { i: id, u: asOwner ? 0 : uid }); if (!r.length) throw new Error('لیست پیدا نشد.'); return true;
}
export async function buyUnique(uid, id) {
  if (!(await collOn())) throw new Error('این بخش فعلاً غیرفعال است.'); await ensure();
  if (!(await driver())) throw new Error('اکانت گیفت وصل نیست؛ فعلاً خرید ممکن نیست.');
  const g0 = await get("SELECT * FROM mk_gifts WHERE id=:i AND status='listed' AND kind='unique'", { i: id }); if (!g0) throw new Error('این گیفت دیگر برای فروش نیست.');
  if (Number(g0.owner_uid) === uid) throw new Error('گیفت خودت را نمی‌توانی بخری.');
  const cur = CUR(g0.list_cur), price = Number(g0.list_amt), claimAt = epoch();
  const c = await all("UPDATE mk_gifts SET status='sale',buyer=:b,paid=0,seller_paid=0,at=:t WHERE id=:i AND status='listed' AND list_amt=:a AND list_cur=:c RETURNING id,owner_uid", { b: uid, i: id, a: g0.list_amt, c: cur, t: claimAt });
  if (!c.length) throw new Error('این گیفت همین الان فروخته شد یا قیمتش عوض شد.');
  const seller = Number(c[0].owner_uid) || OWNER, fee = Math.floor(price * (await fees()).buy_pct / 100);
  let ok = false;
  try { ok = await W.payMany(uid, cur, [[seller, price - fee], [OWNER, fee]], `gift #${id}`, `gcoll:${id}:${claimAt}`, true); } catch (e) { ok = false; }
  if (!ok) { await run("UPDATE mk_gifts SET status='listed',buyer=0 WHERE id=:i AND status='sale' AND paid=0", { i: id }); throw new Error(need(cur, price)); }
  await run("UPDATE mk_gifts SET paid=1,seller_paid=1 WHERE id=:i", { i: id }); await glog(id, 'sold', uid, { seller, price, fee, cur });
  await run("UPDATE mk_gifts SET owner_uid=:b,status='held',list_cur='',list_amt=0,buyer=0,paid=0,seller_paid=0 WHERE id=:i AND status='sale'", { b: uid, i: id });
  if (seller !== OWNER) await send(seller, `💰 گیفت <b>${g0.name}</b> فروخته شد: +${W.human(cur, price - fee)} (کارمزد ${W.human(cur, fee)})`);
  return { price, cur, name: g0.name };
}
export async function withdraw(uid, id, cur = 'stars', username = '') {
  cur = CUR(cur);
  await ensure(); const own = await shopGift(uid, id); if (own) return withdrawShop(uid, own, username);
  if (!(await driver())) throw new Error('برداشت فعلاً ممکن نیست (اکانت گیفت وصل نیست).');
  if (!username) throw new Error('برای برداشت اول در تلگرام یوزرنیم بگذار تا گیفت دستی برایت فرستاده شود.');
  const g = await get("SELECT * FROM mk_gifts WHERE id=:i AND owner_uid=:u AND status='held' AND kind='unique'", { i: id, u: uid }); if (!g) throw new Error('این گیفت قابل برداشت نیست.');
  const f = await fees(), fee = W.toUnits(cur, cur === 'ton' ? f.wd_ton : f.wd_stars) || 0;
  const c = await all("UPDATE mk_gifts SET status='out',at=:t WHERE id=:i AND owner_uid=:u AND status='held' RETURNING id", { i: id, u: uid, t: epoch() }); if (!c.length) throw new Error('این گیفت قابل برداشت نیست.');
  const undo = () => run("UPDATE mk_gifts SET status='held' WHERE id=:i AND status='out'", { i: id });
  let used = null;
  if (fee > 0) {
    used = await W.spend(uid, cur, fee, `gift withdraw #${id}`, `gwd:${id}`, true);
    if (!used) { await undo(); throw new Error('برای هزینهٔ برداشت، ' + need(cur, fee)); }
  }
  const slug = j(g.meta).name;
  try { await addReq({ kind: 'wd', uid, gid: id, label: g.name + (slug ? ` (t.me/nft/${slug})` : ''), username: String(username), cur, price: fee, used }); }
  catch (e) { if (used) await W.refund(uid, cur, used); await undo(); throw new Error('ثبت درخواست ناموفق بود؛ چیزی کم نشد.'); }
  await glog(id, 'wd_req', uid, { fee });
  return { fee, pending: true };
}
export async function convertRegular(uid, id, asOwner = false) {
  await ensure(); const own = asOwner ? null : await shopGift(uid, id); if (own) return convertShop(uid, own);
  if (!(await driver())) throw new Error('اکانت گیفت وصل نیست.');
  const owner = asOwner ? 0 : uid;
  const c = await all("UPDATE mk_gifts SET status='conv',at=:t WHERE id=:i AND owner_uid=:u AND kind='regular' AND status='held' RETURNING name", { i: id, u: owner, t: epoch() }); if (!c.length) throw new Error('این گیفت قابل تبدیل نیست.');
  try { await addReq({ kind: 'conv', uid: asOwner ? OWNER : uid, gid: id, label: c[0].name }); }
  catch (e) { await run("UPDATE mk_gifts SET status='held' WHERE id=:i AND status='conv'", { i: id }); throw new Error('ثبت درخواست ناموفق بود.'); }
  return { pending: true };
}
async function finishConv(id, to) {
  const g = await get('SELECT meta FROM mk_gifts WHERE id=:i', { i: id });
  const ok = await all("UPDATE mk_gifts SET status='converted' WHERE id=:i AND status='conv' RETURNING id", { i: id }); if (!ok.length) return { stars: 0 };
  const stars = Math.floor(j(g.meta).convert || 0);
  if (stars > 0) await W.wideCredit(to, 'stars', stars, 'gift', `convert #${id}`, 'gift_convert'); // دستور مالک: بدون قفل
  await glog(id, 'converted', to, { stars }); return { stars };
}
/** بازیابی خریدهای نیمه‌کاره (قطع در میانهٔ خرید) */
export async function giftTick() {
  await ensure(); const t = epoch();
  for (const g of await all("SELECT id,paid,at,buyer FROM mk_gifts WHERE status='sale' AND at<:t LIMIT 20", { t: t - 180 })) {
    const charged = g.paid || await get("SELECT 1 AS x FROM mk_tx WHERE ref=:r AND user_id=:u AND kind='purchase' AND amount<0 LIMIT 1", { r: `gcoll:${g.id}:${g.at}`, u: g.buyer });
    if (charged) await run("UPDATE mk_gifts SET owner_uid=buyer,status='held',list_cur='',list_amt=0,buyer=0,paid=0 WHERE id=:i AND status='sale' AND paid=1", { i: g.id });
    else await run("UPDATE mk_gifts SET status='listed',buyer=0 WHERE id=:i AND status='sale' AND paid=0", { i: g.id });
  }
  await phoneSync(60);
  const drv = await driver(); if (!drv) return;
  if (t - Number(await W.setting('gift_recon_at', '0')) > 1800) { await W.setSetting('gift_recon_at', String(t)); await reconcile(drv).catch(e => console.error('gift recon', e?.message || e)); }
}
/** تطبیق دوره‌ای: گیفتی که در دیتابیس «داریم» ولی در اکانت نیست ← علامت «missing» + خارج از فهرست فروش + خبر به مالک. اگر تقریباً همه گم بودند (احتمال قطع مجوز) دست نمی‌زنیم. */
export async function reconcile(drv) {
  if (!drv?.list) drv = await driver(); if (!drv || await W.setting('vault_need_sync', '')) return { skipped: true };
  const list = await drv.list(); if (!list.ok || !list.complete) return { skipped: true };
  const seen = new Set(list.items.map(x => x.owned));
  const rows = (await all("SELECT id,owned_id,name,owner_uid FROM mk_gifts WHERE status IN ('held','listed') AND kind!='shop'")).filter(g => drv.mine(g.owned_id));
  const gone = rows.filter(g => !seen.has(String(g.owned_id)));
  if (!gone.length) return { missing: 0 };
  if (rows.length >= 4 && gone.length > rows.length / 2) { await notice('error', 'تطبیق گیفت', `${gone.length} از ${rows.length} گیفت در اکانت دیده نشد؛ احتمالاً مجوز/اتصال مشکل دارد. چیزی تغییر نکرد.`); return { suspicious: true }; }
  for (const g of gone) { const r = await all("UPDATE mk_gifts SET status='missing',list_cur='',list_amt=0 WHERE id=:i AND status IN ('held','listed') RETURNING id", { i: g.id }); if (r.length) await glog(g.id, 'missing', g.owner_uid); }
  await notice('error', 'گیفت گم‌شده', `${gone.length} گیفت در اکانت پیدا نشد (${gone.slice(0, 5).map(g => g.name).join('، ')}). از فهرست فروش خارج شدند؛ بررسی کن.`);
  return { missing: gone.length };
}

// ───────── مسیرهای مینی‌اپ (ادغام‌شده از gift_routes.js) ─────────
const amtOf = g => g.list_cur === 'ton' ? g.list_amt / 1e9 : g.list_amt;
async function view(uid) {
  await tmo(ensure(), 4000, 0);
  const sf = async (fn, d) => { try { return await fn(); } catch (e) { console.error('gifts view', e?.message || e); return d; } };
  const f = await sf(fees, {}), shop = await sf(shopOn, false), coll = await sf(collOn, false), b = await sf(() => W.balances(uid), { ton: 0, stars: 0 });
  const out = { shop_on: shop, coll_on: coll, fees: f, balance: { ton: b.ton / W.NANO, stars: b.stars }, vault: !!(await driver()), owner: uid === OWNER };
  if (uid === OWNER) { out.mode = await vaultMode(); out.mt_ready = (await W.setting('vault_mt_ready', '0')) === '1'; out.mt_phone = await W.setting('vault_mt_phone', ''); out.has_api = !!(await W.setting('api_shared_id', '')); out.vault_uid = await vaultUid(); out.vault_seen = !!(await W.setting('bcid:' + out.vault_uid, '')); }
  if (shop) { try { out.catalog = await tmo(Promise.all((await tmo(catalog(), 6000, [])).map(async g => { const t = await shopPriceTon(g.stars); return { ...g, price: await shopPrice(g.stars), ton: t == null ? null : t / W.NANO }; })), 8000, []); } catch (e) { out.catalog = []; out.catalog_err = e.message; } }
  try { out.mine = (await mine(uid)).map(g => ({ id: g.id, kind: g.kind, name: g.name, status: g.status, cur: g.list_cur, amt: amtOf(g) })); } catch (e) { out.mine = []; }
  if (coll) {
    try {
      out.market = (await listUnique()).map(g => ({ id: g.id, name: g.name, mine: g.owner_uid === uid, store: g.owner_uid === 0, cur: g.list_cur, amt: amtOf(g) }));
    } catch (e) { console.error('gifts list', e?.message || e); out.market = out.market || []; out.mine = out.mine || []; out.warn = 'خواندن لیست گیفت‌ها ناموفق بود'; }
  }
  try { out.pending = await all("SELECT label,kind FROM mk_gift_req WHERE uid=:u AND status IN ('pending','work') ORDER BY id DESC LIMIT 20", { u: uid }); } catch (e) { out.pending = []; }
  if (coll) { try { out.sold = await all("SELECT g.name,l.at FROM mk_gift_log l JOIN mk_gifts g ON g.id=l.gid WHERE l.ev='sold' ORDER BY l.id DESC LIMIT 8"); } catch (e) { out.sold = []; } }
  if (uid === OWNER) { try { out.store = (await sqlAll("SELECT id,kind,name,status,list_cur,list_amt FROM mk_gifts WHERE owner_uid=0 AND status IN ('held','listed') ORDER BY id DESC LIMIT 200")).map(g => ({ ...g, amt: amtOf(g) })); } catch (e) { out.store = []; } }
  return out;
}
/** هر مرحلهٔ کند (شبکه/اکانت) حداکثر چند ثانیه؛ تا کل صفحه به‌خاطر یکی نماند. */
const tmo = (p, ms, d) => Promise.race([Promise.resolve(p).catch(e => { console.error('gifts step', e?.message || e); return d; }), new Promise(r => setTimeout(() => r(d), ms))]);
export async function giftsGet(ctx) { const { uid } = await guard(ctx); try { await W.applyFee24(); } catch (e) { console.error('applyFee24', e?.message || e); } if (await collOn() || uid === OWNER) { await tmo((async () => { await ensure(); await phoneSync(30); })(), 4000, 0); }
  try { return await view(uid); } catch (e) { try { await notice('error', 'گیفت', String(e?.message || e).slice(0, 300)); } catch { /* اختیاری */ } throw e; } }
export async function giftsPost(ctx, _q, d) {
  const { uid, u } = await guard(ctx, true), a = String(d.action || ''), id = Number(d.id);
  const own = uid === OWNER && d.as === 'store';
  await W.applyFee24();
  try {
    if (a === 'buy_shop') await buyShop(uid, d.gift_id, d.to, d.cur);
    else if (a === 'buy') await buyUnique(uid, id);
    else if (a === 'list') await listGift(uid, id, String(d.cur), d.price, own);
    else if (a === 'unlist') await unlistGift(uid, id, own);
    else if (a === 'withdraw') await withdraw(uid, id, d.cur, u.username);
    else if (a === 'convert') await convertRegular(uid, id, own);
    else err('عمل نامعتبر.');
  } catch (e) { err(e.message); }
  return { ok: true, ...(await view(uid)) };
}
export async function giftsAdmin(ctx, _q, d) {
  const { uid } = await guard(ctx, true); ownerOnly(uid); const a = String(d.action || '');
  if (a === 'reqs') return { ok: true, ...(await listReqs()) };
  else if (a === 'decide') { try { await decideReq(d.id, d.ok === true); } catch (e) { err(e.message); } await audit(uid, 'gift_decide', String(d.id), { ok: d.ok === true }); return { ok: true, ...(await listReqs()) }; }
  else if (a === 'set_vault') { const r = await setVault(d.vault_uid); await audit(uid, 'gift_vault', '', { id: d.vault_uid, linked: r.linked }); return { ok: true, linked: r.linked, ...(await view(uid)) }; }
  else if (a === 'set_mode') {
    const m = d.mode === 'phone' ? 'phone' : 'business';
    if (m !== await vaultMode()) { await W.setSetting('vault_mode', m); await W.setSetting('vault_need_sync', '1'); await W.setSetting('vault_sync_at', '0'); await audit(uid, 'gift_mode', '', { m }); }
    if (await driver()) { try { await syncVault(); } catch (e) { err(e.message); } }
  } else if (a.startsWith('mt_')) { await ensure(); const extra = await mtLogin(uid, a.slice(3), d); return { ok: true, ...extra, ...(await view(uid)) }; }
  else if (a === 'reassign') {
    const id = Number(d.id), to = Number(d.to); if (!(to > 0)) err('آیدی کاربر نامعتبر است.');
    if (!(await get('SELECT 1 AS x FROM mk_users WHERE user_id=:u', { u: to }))) err('این کاربر ربات را استارت نکرده است.');
    const r = await all("UPDATE mk_gifts SET owner_uid=:to,list_cur='',list_amt=0 WHERE id=:i AND owner_uid=0 AND status='held'  RETURNING id,name", { to, i: id }); if (!r.length) err('فقط گیفتِ نگه‌داشته‌شدهٔ فروشگاه قابل واگذاری است.');
    await glog(id, 'reassign', to, { by: uid }); await audit(uid, 'gift_reassign', String(to), { id }); await send(to, `🎁 گیفت <b>${r[0].name}</b> به موجودی‌ات اضافه شد.`).catch(() => {});
  } else if (a === 'log') { return { ok: true, log: await all('SELECT gid,ev,uid,data,at FROM mk_gift_log ORDER BY id DESC LIMIT 50') }; }
  else if (a === 'toggle') { const k = d.tab === 'shop' ? 'gift_shop_on' : d.tab === 'coll' ? 'gift_coll_on' : err('تب نامعتبر'); await W.setSetting(k, d.on ? '1' : '0'); await audit(uid, 'gift_toggle', k, { on: !!d.on }); }
  else if (a === 'fees') {
    for (const [k, key, max] of [['buy_pct', 'gift_buy_fee', 50], ['wd_stars', 'gift_wd_fee_stars', 100000], ['wd_ton', 'gift_wd_fee_ton', 1000], ['markup_pct', 'gift_shop_markup', 500], ['min_list_stars', 'gift_min_list_stars', 1000000], ['min_list_ton', 'gift_min_list_ton', 10000]]) {
      if (d[k] === undefined || d[k] === '') continue; const v = Number(d[k]); if (!(v >= 0) || v > max) err(`مقدار ${k} نامعتبر است.`); await W.setSetting(key, String(v));
    }
    await audit(uid, 'gift_fees', '', d);
  } else if (a === 'sync') { try { const n = await syncVault(); await audit(uid, 'gift_sync', '', { n }); return { ok: true, added: n, ...(await view(uid)) }; } catch (e) { err(e.message); } }
  else err('عمل نامعتبر.');
  return { ok: true, ...(await view(uid)) };
}

/** ورود/خروج اکانت گیفت با شماره (فقط مالک). کد و رمز ذخیره و لاگ نمی‌شوند؛ نشست فقط رمزشده روی Cloudflare است. */
async function mtLogin(uid, step, d) {
  const fail = r => { if (!r.ok) err(r.err); return r.r; };
  if (step === 'send') {
    let apiId = String(d.api_id || '').trim(), apiHash = String(d.api_hash || '').trim();
    if (!apiId && !apiHash) { apiId = await W.setting('api_shared_id', ''); apiHash = await W.setting('api_shared_hash', ''); }
    if (!apiId || !apiHash) err('API ID و API HASH را وارد کن (از my.telegram.org).');
    fail(await mtCall('send', { phone: d.phone, apiId, apiHash })); return { step: 'code' };
  }
  if (step === 'logout') { fail(await mtCall('logout')); await W.setSetting('vault_mt_ready', ''); await W.setSetting('vault_mt_phone', ''); await audit(uid, 'gift_mt_logout', '', {}); return {}; }
  if (step !== 'code' && step !== 'pass') err('عمل نامعتبر.');
  const r = fail(await mtCall(step === 'code' ? 'code' : 'password', step === 'code' ? { code: d.code } : { password: String(d.password || '') }));
  if (r.need_password) return { step: 'pass' };
  const prev = await vaultUid();
  if (prev && prev !== Number(r.uid)) {
    // اکانت دیگری است: اگر گیفتِ امانت داریم قبول نکن (وگرنه همه «گم‌شده» می‌شوند)
    if (await get("SELECT 1 AS x FROM mk_gifts WHERE status IN ('held','listed','sale','out','conv') AND kind!='shop' AND owner_uid!=0 LIMIT 1")) { await mtCall('logout'); err(`این اکانت (${r.uid}) با اکانت ثبت‌شده (${prev}) فرق دارد و گیفت امانتیِ کاربران داری؛ با همان اکانت وارد شو.`); }
    await W.setSetting('vault_conn', '');
  }
  await W.setSetting('vault_uid', String(r.uid)); await W.setSetting('vault_mt_ready', '1');
  const st = await mtCall('status'); await W.setSetting('vault_mt_phone', st.r?.phone || '');
  if (!Number(await W.setting('vault_since', '0'))) await W.setSetting('vault_since', String(epoch()));
  await audit(uid, 'gift_mt_login', String(r.uid), {});
  try { await syncVault(); } catch (e) { console.error('mt first sync', e?.message || e); }
  return { step: 'done' };
}
