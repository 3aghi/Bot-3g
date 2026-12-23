// چرخش روزانه (بخش سرگرمی). نتیجه فقط سمت سرور و با random امن انتخاب می‌شود؛ کلاینت فقط انیمیشن نشان می‌دهد.
// جایزه‌های «نمایشی» (NFT، الماس، پرمیوم ۱۲ ماهه) شانس ۰٪ دارند و در رابط صریحاً «نمایشی» برچسب می‌خورند.
import { api } from 'sdk';
import * as W from '../wallet/core.js';
import * as F from '../factory.js';
import { all, get, run, ret, epoch, nowIso, randomChars } from '../wallet/sql.js';
import { MINI_APP_URL } from '../access.js';
import { guard, ownerOnly, err, audit, tell, esc, OWNER } from './guard.js';

const DAY = 86400;
const COUPON_TTL = DAY; // کد تخفیف چرخش ۲۴ ساعت اعتبار دارد
export const cutIso = () => new Date(Date.now() - COUPON_TTL * 1000).toISOString().replace(/\.\d{3}Z$/, '+00:00');
export const PRIZES = [
  { id: 'teddy', emoji: '🧸', label: 'گیفت تدی', pct: 1, real: true },
  { id: 'self1d', emoji: '🤖', label: 'یک روز سلف پرو مکس', pct: 5, real: true },
  { id: 'stars', emoji: '⭐', label: '۰٫۰۰۰۵ استارز', pct: 14, real: true },
  { id: 'ton', emoji: '💎', label: '۰٫۰۰۰۳ گرام', pct: 15, real: true },
  { id: 'coupon', emoji: '🎟', label: 'کد تخفیف ساخت ربات ۰٫۵ گرام', pct: 5, real: true },
  { id: 'nft', emoji: '🖼', label: 'گیفت NFT', pct: 0, real: false },
  { id: 'diamond', emoji: '💠', label: 'گیفت الماس', pct: 0, real: false },
  { id: 'prem', emoji: '👑', label: 'پرمیوم ۱۲ ماهه', pct: 0, real: false },
  { id: 'empty', emoji: '💨', label: 'پوچ', pct: 50, real: true },
  { id: 'again', emoji: '🔁', label: 'چرخش دوباره', pct: 10, real: true }
];
const TON_WIN = 300000;         // ۰٫۰۰۰۳ گرام به نانو
const COUPON_NANO = 500000000;  // ۰٫۵ گرام
const STAR_MICRO = 5;           // ۰٫۰۰۰۵ استارز = ۵ واحد از ۱۰۰۰۰ در هر استارز
const STAR_FULL = 10000;
const SELF_BOT_TIER = 'promax';

const on = async () => (await W.setting('wheel_on', '0')) === '1';
async function cfg() {
  return {
    on: await on(),
    ref: (await W.setting('wheel_ref', '0')) === '1',
    invites: Math.max(0, Math.min(50, Number(await W.setting('wheel_invites', '5')) || 0)),
    share: (await W.setting('wheel_share', '1')) === '1',
    share_n: Math.max(1, Math.min(50, Number(await W.setting('wheel_share_n', '1')) || 1)),
    channel: String(await W.setting('wheel_channel', '')).trim()
  };
}
const chanRef = c => { const r = String(c || '').replace(/^https?:\/\/t\.me\//i, '@').replace(/^t\.me\//i, '@').replace(/\/$/, '').split(/\s+/)[0]; return r.startsWith('@') || /^-?\d+$/.test(r) ? r : ''; };
const chanUrl = c => { const r = chanRef(c); return r.startsWith('@') ? 'https://t.me/' + r.slice(1) : ''; };

async function joined(uid, channel) {
  const ref = chanRef(channel);
  if (!ref) return { ok: true, known: true };
  try {
    const m = await api.getChatMember({ chat_id: /^-?\d+$/.test(ref) ? Number(ref) : ref, user_id: uid });
    const st = typeof m.status === 'object' ? (m.status.value || '') : m.status;
    return { ok: ['creator', 'administrator', 'member'].includes(st) || (st === 'restricted' && !!m.is_member), known: true };
  } catch { return { ok: false, known: false }; }
}
async function state(uid) {
  await run('INSERT OR IGNORE INTO mk_wheel_state(user_id) VALUES(:u)', { u: uid });
  return await get('SELECT * FROM mk_wheel_state WHERE user_id=:u', { u: uid });
}
export function roll() {
  let n = 0;
  try { const b = new Uint32Array(1); for (;;) { globalThis.crypto.getRandomValues(b); if (b[0] < 4294967200) { n = b[0] % 100; break; } } }
  catch { n = Math.floor(Math.random() * 100); }
  let acc = 0;
  for (const p of PRIZES) { acc += p.pct; if (n < acc) return p; }
  return PRIZES.find(p => p.id === 'empty');
}
const itemView = r => ({ id: r.id, kind: r.kind, label: r.label, status: r.status, code: r.code || '', at: r.created_at, exp: r.kind === 'coupon' ? Math.floor(new Date(r.created_at).getTime() / 1000) + COUPON_TTL : 0 });

export async function wheelGet(ctx) {
  const { uid } = await guard(ctx);
  const c = await cfg();
  const s = await state(uid);
  const ref = await W.referralStats(uid);
  await run("UPDATE mk_wheel_items SET status='expired' WHERE kind='coupon' AND status='ready' AND created_at<=:c", { c: cutIso() });
  const items = (await all('SELECT * FROM mk_wheel_items WHERE user_id=:u ORDER BY id DESC LIMIT 60', { u: uid })).map(itemView);
  const j = c.channel ? await joined(uid, c.channel) : { ok: true, known: true };
  const next = Number(s.last_spin) + DAY;
  return {
    enabled: c.on, prizes: PRIZES, items, bonus: Number(s.bonus), star_progress: Number(s.star_micro) / STAR_FULL,
    next_at: next > epoch() ? next : 0, now: epoch(),
    cond: {
      invites: { need: c.ref ? c.invites : 0, have: ref.count, ok: !c.ref || ref.count >= c.invites },
      share: { need: c.share, n: c.share_n, have: Math.min(Number(s.shared), c.share_n), done: Number(s.shared) >= c.share_n, ok: !c.share || Number(s.shared) >= c.share_n },
      channel: { need: !!chanRef(c.channel), url: chanUrl(c.channel), ok: j.ok, unknown: !j.known }
    }
  };
}

export async function wheelShared(ctx) {
  const { uid } = await guard(ctx, true);
  if (!(await on())) err('چرخش روزانه الان خاموش است.');
  await state(uid);
  const c = await cfg();
  const [r] = await ret('UPDATE mk_wheel_state SET shared=shared+1 WHERE user_id=:u RETURNING shared', { u: uid });
  const have = Math.min(Number(r?.shared || 0), c.share_n);
  return { ok: true, have, need: c.share_n, left: Math.max(0, c.share_n - have) };
}

async function grant(uid, p) {
  const at = nowIso();
  const add = (kind, label, status, code = '', meta = 0) => run('INSERT INTO mk_wheel_items(user_id,kind,label,status,code,meta,created_at) VALUES(:u,:k,:l,:s,:c,:m,:at)', { u: uid, k: kind, l: label, s: status, c: code, m: meta, at });
  if (p.id === 'ton') { await W.wideCredit(uid, 'ton', TON_WIN, 'wheel', 'جایزهٔ چرخش روزانه', 'wheel_win'); return { note: '۰٫۰۰۰۳ گرام به کیف پولت اضافه شد.' }; }
  if (p.id === 'stars') {
    const [r] = await ret('UPDATE mk_wheel_state SET star_micro=star_micro+:m WHERE user_id=:u RETURNING star_micro', { m: STAR_MICRO, u: uid });
    const whole = Math.floor(Number(r.star_micro) / STAR_FULL);
    if (whole > 0) {
      const got = await ret('UPDATE mk_wheel_state SET star_micro=star_micro-:d WHERE user_id=:u AND star_micro>=:d RETURNING user_id', { d: whole * STAR_FULL, u: uid });
      if (got.length) try { await W.wideCredit(uid, 'stars', whole, 'wheel', 'جایزهٔ چرخش روزانه', 'wheel_win'); }
      catch (e) { await run('UPDATE mk_wheel_state SET star_micro=star_micro+:d WHERE user_id=:u', { d: whole * STAR_FULL, u: uid }); throw e; }
    }
    const b = await W.balances(uid), tot = b.stars + Number(await get('SELECT star_micro FROM mk_wheel_state WHERE user_id=:u', { u: uid }).then(x => x?.star_micro || 0)) / STAR_FULL;
    return { note: `۰٫۰۰۰۵ استارز به موجودی استارزت اضافه شد؛ موجودی الان ${tot.toFixed(8).replace(/0+$/, '').replace(/\.$/, '')} استارز است (کسری هم در موجودی دیده می‌شود).` };
  }
  if (p.id === 'coupon') {
    const code = 'WHL-' + randomChars('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 8);
    await add('coupon', p.label, 'ready', code, COUPON_NANO);
    return { note: 'کد تخفیف در پروفایلت ذخیره شد و ۲۴ ساعت اعتبار دارد؛ موقع ساخت ربات واردش کن (فقط با پرداخت گرام).', code };
  }
  if (p.id === 'self1d') { await add('self1d', p.label, 'ready'); return { note: 'در پروفایلت ذخیره شد؛ از آنجا «فعال‌سازی» را بزن.' }; }
  if (p.id === 'teddy') {
    await add('teddy', p.label, 'pending');
    await tell(OWNER, `🧸 <b>برندهٔ گیفت تدی</b>\nکاربر: <code>${uid}</code>\nدر مینی‌اپ ← مدیریت ← چرخش بعد از ارسال گیفت «تحویل شد» را بزن.`);
    return { note: 'درخواستت برای مالک رفت؛ گیفت دستی ارسال می‌شود.' };
  }
  if (p.id === 'again') { await run('UPDATE mk_wheel_state SET bonus=bonus+1 WHERE user_id=:u', { u: uid }); return { note: 'یک چرخش دوباره گرفتی!' }; }
  if (p.id === 'empty') return { note: 'این بار پوچ شد؛ فردا دوباره امتحان کن.' };
  return { note: 'این جایزه فقط نمایشی است.' };
}

export async function wheelSpin(ctx) {
  const { uid } = await guard(ctx, true);
  const c = await cfg();
  if (!c.on) err('چرخش روزانه الان خاموش است.');
  const s = await state(uid);
  const useBonus = Number(s.bonus) > 0;
  const now = epoch();
  if (!useBonus) {
    if (Number(s.last_spin) + DAY > now) err('چرخش بعدی هنوز آماده نیست.');
    const ref = await W.referralStats(uid);
    if (c.ref && ref.count < c.invites) err(`برای چرخش باید ${c.invites} نفر را دعوت کنی (الان ${ref.count}).`);
    if (c.channel) { const j = await joined(uid, c.channel); if (!j.known) err('بررسی عضویت کانال ممکن نیست؛ به مالک خبر بده.'); if (!j.ok) err('اول در کانال عضو شو.'); }
    if (c.share && Number(s.shared) < c.share_n) err(`اول بنر را ${c.share_n} بار بفرست (الان ${Number(s.shared)}).`);
  }
  // رزرو اتمیک: فقط یک درخواست می‌تواند چرخش را بردارد
  const claimed = useBonus
    ? await ret('UPDATE mk_wheel_state SET bonus=bonus-1 WHERE user_id=:u AND bonus>0 RETURNING user_id', { u: uid })
    : await ret('UPDATE mk_wheel_state SET last_spin=:n,shared=0 WHERE user_id=:u AND last_spin<=:cut RETURNING user_id', { n: now, u: uid, cut: now - DAY });
  if (!claimed.length) err('چرخش بعدی هنوز آماده نیست.');
  const p = roll();
  let res;
  try { res = await grant(uid, p); }
  catch (e) {
    if (useBonus) await run('UPDATE mk_wheel_state SET bonus=bonus+1 WHERE user_id=:u', { u: uid });
    else await run('UPDATE mk_wheel_state SET last_spin=:l,shared=:sh WHERE user_id=:u', { l: Number(s.last_spin), sh: Number(s.shared), u: uid });
    err('ثبت جایزه ناموفق بود؛ چرخش برگشت داده شد. دوباره تلاش کن.');
  }
  await run('UPDATE mk_wheel_state SET spins=spins+1 WHERE user_id=:u', { u: uid });
  await audit(uid, 'wheel_spin', null, p.id);
  return { ok: true, prize: { id: p.id, emoji: p.emoji, label: p.label }, note: res.note, code: res.code || '' };
}

export async function wheelUse(ctx, _q, d) {
  const { uid } = await guard(ctx, true);
  const id = Number(d.id) || 0;
  const it = await get("SELECT * FROM mk_wheel_items WHERE id=:i AND user_id=:u AND kind='self1d'", { i: id, u: uid });
  if (!it) err('آیتم پیدا نشد.');
  const bot = await get("SELECT id,deploymentRef,status FROM child_bots WHERE kind='selfbot' AND ownerTelegramId=:o LIMIT 1", { o: String(OWNER) });
  if (!bot || !bot.deploymentRef || !F.host()) err('ربات سلف الان در دسترس نیست؛ بعداً دوباره بزن.');
  if (bot.status !== 'running') err('ربات سلف الان خاموش است؛ بعداً دوباره بزن.');
  const got = await ret("UPDATE mk_wheel_items SET status='used' WHERE id=:i AND status='ready' RETURNING id", { i: id });
  if (!got.length) err('این آیتم قبلاً استفاده شده.');
  try { await F.host().deliver(bot.deploymentRef, { uid, tier: SELF_BOT_TIER, days: 1 }); }
  catch (e) { await run("UPDATE mk_wheel_items SET status='ready' WHERE id=:i", { i: id }); err('فعال‌سازی ناموفق بود: ' + String(e?.message || e).slice(0, 120)); }
  await tell(uid, '✅ یک روز سلف پرو مکس فعال شد.');
  return { ok: true };
}

// ───── مالک ─────
async function adminState() {
  const c = await cfg();
  const pending = (await all("SELECT * FROM mk_wheel_items WHERE status='pending' ORDER BY id LIMIT 50")).map(r => ({ ...itemView(r), user_id: r.user_id }));
  const [spins] = await all('SELECT COALESCE(SUM(spins),0) AS n FROM mk_wheel_state');
  return { ...c, pending, spins: Number(spins?.n || 0), prizes: PRIZES };
}
export async function wheelAdminGet(ctx) { const { uid } = await guard(ctx); ownerOnly(uid); return adminState(); }
export async function wheelAdminPost(ctx, _q, b) {
  const { uid } = await guard(ctx, true); ownerOnly(uid);
  const a = String(b.action || '');
  if (a === 'toggle') await W.setSetting('wheel_on', b.on ? '1' : '0');
  else if (a === 'set') {
    const inv = Number(b.invites);
    if (!Number.isInteger(inv) || inv < 0 || inv > 50) err('تعداد دعوت باید بین ۰ تا ۵۰ باشد.');
    const ch = String(b.channel || '').trim();
    if (ch && !chanRef(ch)) err('کانال را مثل @name وارد کن.');
    const sn = Number(b.share_n ?? 1);
    if (!Number.isInteger(sn) || sn < 1 || sn > 50) err('تعداد ارسال بنر باید بین ۱ تا ۵۰ باشد.');
    await W.setSetting('wheel_ref', b.ref ? '1' : '0'); await W.setSetting('wheel_share_n', String(sn));
    await W.setSetting('wheel_invites', String(inv)); await W.setSetting('wheel_share', b.share ? '1' : '0'); await W.setSetting('wheel_channel', ch ? chanRef(ch) : '');
  } else if (a === 'deliver') {
    const r = await ret("UPDATE mk_wheel_items SET status='delivered' WHERE id=:i AND status='pending' RETURNING user_id", { i: Number(b.id) || 0 });
    if (r[0]) await tell(Number(r[0].user_id), '🧸 گیفت تدی جایزه‌ات ارسال شد.');
  } else err('عمل نامعتبر.');
  await audit(uid, 'wheel_' + a, null, '');
  return adminState();
}

/** بنر قابل‌اشتراک: پیام آمادهٔ اینلاین (عکس + دکمهٔ «ورود») تا کاربر در یک دور چند گفتگو را انتخاب کند. */
export async function wheelShareMsg(ctx) {
  const { uid } = await guard(ctx, true);
  if (!(await on())) err('چرخش روزانه الان خاموش است.');
  const me = await api.getMe();
  const link = `https://t.me/${me.username}?start=ref_${uid}`;
  const photo = MINI_APP_URL + 'wheel-banner.jpg';
  let id = '', why = '';
  try {
    const r = await api.savePreparedInlineMessage({
      user_id: uid, allow_user_chats: true, allow_bot_chats: false, allow_group_chats: true, allow_channel_chats: true,
      result: { type: 'photo', id: 'w' + uid, photo_url: photo, thumbnail_url: photo, photo_width: 1280, photo_height: 720, title: 'چرخ شانس',
        caption: '🎡 چرخ شانس ساقی\nهر ۲۴ ساعت یک بار بچرخان و گرام، استارز، کد تخفیف و سلف ببر!',
        reply_markup: { inline_keyboard: [[{ text: '🎡 ورود و چرخش', url: link }]] } }
    });
    id = String(r?.id || '');
  } catch (e) { why = String(e?.message || e).slice(0, 160); }
  return { prepared_id: id, link, why };
}
