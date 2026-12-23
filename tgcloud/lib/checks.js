// چک: کمپین جایزهٔ فعال‌سازی/دعوت با شرط‌های جوین (تا ۱۰ کانال)، کپچا، شمارهٔ تأییدشده و «یک‌بار برای هر دستگاه».
// پول چک هنگام ساخت از سازنده بلوکه می‌شود (n × (فعال‌سازی + دعوت)) و با هر فعال‌سازی تسویه می‌شود:
//   فعال‌کننده A می‌گیرد؛ اگر با لینک دعوت آمده باشد دعوت‌کننده R می‌گیرد، وگرنه R به سازنده برمی‌گردد.
// لغو چک ← باقی‌ماندهٔ (n − used) × (A + R) به سازنده برمی‌گردد. چک مالک کارخانه رایگان است (موجودی کم نمی‌شود و چیزی برنمی‌گردد).
import { api } from 'sdk';
import * as W from './wallet/core.js';
import { all, get, run, ret, epoch, randomChars } from './wallet/sql.js';
import { newCaptcha, checkCaptcha, phoneOf, setPhone, restrictOf, devBlocked, reportFraud, RESTRICT_MSG } from './gate.js';
import { MINI_APP_URL } from './access.js';
import { esc, motherUsername } from './mini/guard.js';
import { FACTORY_OWNER_ID } from './access.js';
import { host } from './factory.js';
import { HOST_KEY } from './host_remote.js';

export class CkErr extends Error {}
const bad = m => { throw new CkErr(m); };
export const MAX_CH = 10, MAX_N = 100000;
/** سقف‌های قابل‌تنظیم مالک (مینی‌اپ ← مدیریت ← درآمد ← تنظیمات)؛ هرگز از سقف سخت بالاتر نمی‌رود. */
const lim = async (k, hard) => { const v = Math.trunc(Number(await W.setting(k, String(hard)))); return v >= 1 && v <= hard ? v : hard; };
export const chLimit = () => lim('ck:max_ch', MAX_CH), nLimit = () => lim('ck:max_n', MAX_N);
const isOwnerId = id => String(id) === String(FACTORY_OWNER_ID);
const cleanDev = d => (/^[A-Za-z0-9_-]{8,64}$/.test(String(d || '')) ? String(d) : '');

let ready = false;
async function ensure() {
  if (ready) return;
  await run(`CREATE TABLE IF NOT EXISTS mk_checks(id INTEGER PRIMARY KEY AUTOINCREMENT, creator INTEGER NOT NULL, cur TEXT NOT NULL, n INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0,
    act INTEGER NOT NULL DEFAULT 0, ref INTEGER NOT NULL DEFAULT 0, free INTEGER NOT NULL DEFAULT 0, title TEXT NOT NULL DEFAULT '', channels TEXT NOT NULL DEFAULT '[]',
    cap INTEGER NOT NULL DEFAULT 0, phone INTEGER NOT NULL DEFAULT 0, dev INTEGER NOT NULL DEFAULT 0, ipc INTEGER NOT NULL DEFAULT 0, pub INTEGER NOT NULL DEFAULT 1, status TEXT NOT NULL DEFAULT 'active', created INTEGER NOT NULL DEFAULT 0)`);
  await run('CREATE TABLE IF NOT EXISTS mk_check_claims(check_id INTEGER NOT NULL, user_id INTEGER NOT NULL, ref_by INTEGER NOT NULL DEFAULT 0, dev TEXT NOT NULL DEFAULT \'\', ts INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(check_id,user_id))');
  await run('CREATE TABLE IF NOT EXISTS mk_check_dev(check_id INTEGER NOT NULL, dev TEXT NOT NULL, user_id INTEGER NOT NULL, PRIMARY KEY(check_id,dev))');
  await run('CREATE TABLE IF NOT EXISTS mk_check_refs(code TEXT PRIMARY KEY, check_id INTEGER NOT NULL, user_id INTEGER NOT NULL, UNIQUE(check_id,user_id))');
  ready = true;
}

const parseCh = s => { try { const a = JSON.parse(s || '[]'); return Array.isArray(a) ? a : []; } catch { return []; } };
/** ردیف DB ← شیء قابل‌نمایش (واحدهای کاربر: گرام اعشاری / استارز صحیح / دلار میکرو). */
export function view(r, uid = 0) {
  const cv = x => (r.cur === 'ton' ? Number(x) / W.NANO : Number(x));
  return { id: Number(r.id), cur: r.cur, n: Number(r.n), used: Number(r.used), left: Math.max(0, Number(r.n) - Number(r.used)), act: cv(r.act), ref: cv(r.ref), free: !!r.free,
    title: r.title || '', cap: !!r.cap, phone: !!r.phone, dev: !!r.dev, ipc: !!r.ipc, pub: !!r.pub, status: r.status, mine: Number(r.creator) === Number(uid),
    channels: parseCh(r.channels).map(c => ({ title: c.title, url: c.url })) };
}
export async function getCheck(id) { await ensure(); return await get('SELECT * FROM mk_checks WHERE id=:i', { i: Number(id) || 0 }); }

// ───── ساخت ─────
const chanRef = c => { const r = String(c || '').trim().replace(/^https?:\/\/t\.me\//i, '@').replace(/^t\.me\//i, '@').replace(/\/$/, '').split(/\s+/)[0]; return r.startsWith('@') && /^@[A-Za-z0-9_]{4,64}$/.test(r) ? r : (/^-100\d{5,}$/.test(r) ? r : ''); };
/** کانال‌ها را می‌سنجد (ربات باید در کانال ادمین باشد تا عضویت قابل بررسی باشد). */
async function resolveChannels(list) {
  const out = [], seen = new Set(), maxCh = await chLimit();
  for (const raw of list.slice(0, 40)) {
    const ref = chanRef(raw); if (!ref) bad(`کانال «${String(raw).slice(0, 40)}» معتبر نیست (@نام یا لینک t.me).`);
    if (seen.has(ref.toLowerCase())) continue; seen.add(ref.toLowerCase());
    if (out.length >= maxCh) bad(`حداکثر ${maxCh} کانال.`);
    let chat; try { chat = await api.getChat({ chat_id: /^-/.test(ref) ? Number(ref) : ref }); } catch { bad(`کانال ${ref} پیدا نشد.`); }
    try {
      const me = await api.getMe(), m = await api.getChatMember({ chat_id: chat.id, user_id: me.id });
      const st = typeof m.status === 'object' ? (m.status.value || '') : m.status;
      if (!['administrator', 'creator'].includes(st)) bad(`ربات باید در ${ref} ادمین باشد تا عضویت را بررسی کند.`);
    } catch (e) { if (e instanceof CkErr) throw e; bad(`ربات به ${ref} دسترسی ندارد؛ آن را ادمین کانال کن.`); }
    out.push({ chat_id: chat.id, title: String(chat.title || ref).slice(0, 60), url: chat.username ? `https://t.me/${chat.username}` : (ref.startsWith('@') ? `https://t.me/${ref.slice(1)}` : '') });
  }
  return out;
}
/** d: { cur, n, act, ref, channels[], cap, phone, dev, pub, title } با مقادیر «واحد کاربر». */
export async function createCheck(uid, d) {
  await ensure(); uid = Number(uid);
  const cur = d.cur; if (!W.CUR_OK.includes(cur)) bad('ارز نامعتبر است.') /* دلار فقط برای چک باز است */;
  if (!isOwnerId(uid) && (await W.setting('ck:on', '1')) !== '1') bad('ساخت چک فعلاً توسط مدیریت غیرفعال است.');
  const maxN = await nLimit(), n = Math.trunc(Number(d.n)); if (!(n >= 1 && n <= maxN)) bad(`تعداد نفرات باید بین ۱ تا ${maxN} باشد.`);
  const toU = (x, what) => { const v = (x === '' || x == null) ? 0 : W.toUnits(cur, x); if (v === null) bad(`${what} نامعتبر است.${cur === 'stars' ? ' (استارز باید عدد صحیح باشد)' : ''}`); return v; };
  const act = toU(d.act, 'جایزهٔ فعال‌سازی'), ref = toU(d.ref, 'جایزهٔ دعوت');
  if (!(act + ref > 0)) bad('حداقل یکی از دو جایزه (فعال‌سازی یا دعوت) باید بیشتر از صفر باشد.');
  const total = n * (act + ref); if (!Number.isSafeInteger(total)) bad('مبلغ کل خیلی بزرگ است.');
  const channels = await resolveChannels(Array.isArray(d.channels) ? d.channels : String(d.channels || '').split(/[\n,\s]+/).filter(Boolean));
  const free = isOwnerId(uid) ? 1 : 0;
  await W.ensureUser(uid);
  if (!await W.checkFund(uid, cur, total, !!free)) bad(`موجودی کافی نیست؛ برای ${n} نفر ${W.human(cur, total)} لازم است (استارزِ قفل‌شده حساب نمی‌شود).`);
  const [r] = await ret(`INSERT INTO mk_checks(creator,cur,n,act,ref,free,title,channels,cap,phone,dev,ipc,pub,created) VALUES(:c,:cur,:n,:a,:r,:f,:t,:ch,:cap,:ph,:dv,:ipc,:pub,:ts) RETURNING *`,
    { c: uid, cur, n, a: act, r: ref, f: free, t: String(d.title || '').trim().slice(0, 60), ch: JSON.stringify(channels), cap: d.cap ? 1 : 0, ph: d.phone ? 1 : 0, dv: d.dev ? 1 : 0, ipc: d.ipc ? 1 : 0, pub: d.pub === false || d.pub === 0 ? 0 : 1, ts: epoch() });
  return { check: r, total };
}

// ───── فهرست ─────
export async function listActive(uid, limit = 30) {
  await ensure();
  const rows = await all("SELECT * FROM mk_checks WHERE status='active' AND pub=1 AND used<n ORDER BY free DESC, id DESC LIMIT :l", { l: limit });
  const done = new Set((await all('SELECT check_id FROM mk_check_claims WHERE user_id=:u', { u: Number(uid) })).map(r => Number(r.check_id)));
  return rows.map(r => ({ ...view(r, uid), claimed: done.has(Number(r.id)) }));
}
export async function listMine(uid, limit = 30) {
  await ensure();
  return (await all('SELECT * FROM mk_checks WHERE creator=:u ORDER BY id DESC LIMIT :l', { u: Number(uid), l: limit })).map(r => view(r, uid));
}
export async function hasClaimed(id, uid) { await ensure(); return !!(await get('SELECT 1 AS x FROM mk_check_claims WHERE check_id=:i AND user_id=:u', { i: Number(id), u: Number(uid) })); }

// ───── لغو ─────
export async function cancelCheck(uid, id) {
  await ensure();
  const r = await getCheck(id); if (!r) bad('چک پیدا نشد.');
  if (Number(r.creator) !== Number(uid) && !isOwnerId(uid)) bad('این چک مال تو نیست.');
  const [row] = await ret("UPDATE mk_checks SET status='cancelled' WHERE id=:i AND status='active' RETURNING used", { i: r.id });
  if (!row) bad('این چک دیگر فعال نیست.');
  const back = Math.max(0, Number(r.n) - Number(row.used)) * (Number(r.act) + Number(r.ref));
  await W.checkReturn(r.creator, !!r.free, r.cur, back, r.id);
  return { back, cur: r.cur, free: !!r.free };
}

// ───── وضعیت‌های تأییدشده (تیک‌ها): در mk_settings با انقضای ۳۰ دقیقه ─────
const fk = (id, uid, k) => `ck:${id}:${uid}:${k}`;
const flagSet = (id, uid, k, v = '1', ttl = 1800) => W.setSetting(fk(id, uid, k), `${v}|${epoch() + ttl}`);
async function flagGet(id, uid, k) { const [v, e] = String(await W.setting(fk(id, uid, k), '')).split('|'); return v && Number(e) >= epoch() ? v : ''; }
const flagClear = (id, uid) => Promise.all(['cap', 'ip', 'dev'].map(k => W.setSetting(fk(id, uid, k), '')));

// ───── لینک دعوتِ کدی (بدون آیدی عددی؛ برای هر (چک، کاربر) یک کد) ─────
/** لینک فقط برای سازندهٔ چک یا کسی که همین چک را خودش فعال کرده. */
export async function refCode(id, uid) {
  await ensure(); uid = Number(uid);
  const r = await getCheck(id); if (!r) bad('چک پیدا نشد.');
  if (Number(r.creator) !== uid && !(await hasClaimed(r.id, uid))) bad('اول خودت این چک را فعال کن؛ بعد لینک دعوتِ مخصوص همین چک را می‌گیری.');
  const have = await get('SELECT code FROM mk_check_refs WHERE check_id=:i AND user_id=:u', { i: r.id, u: uid }); if (have) return have.code;
  for (let i = 0; i < 8; i++) {
    const code = randomChars('abcdefghjkmnpqrstuvwxyz23456789', 10);
    const ins = await ret('INSERT OR IGNORE INTO mk_check_refs(code,check_id,user_id) VALUES(:c,:i,:u) RETURNING code', { c: code, i: r.id, u: uid });
    if (ins.length) return code;
    const again = await get('SELECT code FROM mk_check_refs WHERE check_id=:i AND user_id=:u', { i: r.id, u: uid }); if (again) return again.code;
  }
  bad('ساخت لینک ممکن نشد؛ دوباره تلاش کن.');
}
export async function refLink(id, uid) { return `https://t.me/${await motherUsername()}?start=c${await refCode(id, uid)}`; }
export async function resolveCode(code) { await ensure(); const r = await get('SELECT check_id,user_id FROM mk_check_refs WHERE code=:c', { c: String(code || '') }); return r ? { id: Number(r.check_id), uid: Number(r.user_id) } : null; }
/** کاربر با لینک دعوتِ کسی آمده؛ اولین دعوت‌کننده برای همین چک ثبت می‌ماند. */
export async function noteRef(uid, id, refUid) { if (refUid && Number(refUid) !== Number(uid) && !(await W.setting(`ckref:${uid}:${id}`, ''))) await W.setSetting(`ckref:${uid}:${id}`, String(refUid)); }

// ───── فعال‌سازی ─────
async function isMember(ch, uid) {
  try {
    const m = await api.getChatMember({ chat_id: ch.chat_id, user_id: Number(uid) });
    const st = typeof m.status === 'object' ? (m.status.value || '') : m.status;
    return ['creator', 'administrator', 'member'].includes(st) || (st === 'restricted' && !!m.is_member);
  } catch { return false; }
}
/** فهرست شرط‌ها با تیک، به ترتیب: شماره ← جوین ← IP/دستگاه (مینی‌اپ) ← کپچا. هر مورد { k, ok, ... } */
export async function checklist(r, uid) {
  const items = [], chs = parseCh(r.channels);
  if (r.phone) items.push({ k: 'phone', ok: !!(await phoneOf(uid)) });
  if (chs.length) { const js = []; for (const c of chs) js.push({ title: c.title, url: c.url, joined: await isMember(c, uid) }); items.push({ k: 'join', ok: js.every(c => c.joined), channels: js }); }
  if (r.ipc) items.push({ k: 'ip', ok: !!(await flagGet(r.id, uid, 'ip')), miniOnly: true });
  if (r.dev) items.push({ k: 'dev', ok: !!(await flagGet(r.id, uid, 'dev')), miniOnly: true });
  if (r.cap) items.push({ k: 'captcha', ok: !!(await flagGet(r.id, uid, 'cap')) });
  return items;
}
async function openCheck(id, uid) {
  await ensure(); uid = Number(uid);
  const r = await getCheck(id); if (!r) bad('چک پیدا نشد.');
  if (r.status !== 'active') bad(r.status === 'done' ? 'ظرفیت این چک تکمیل شد.' : 'این چک لغو شده است.');
  if (Number(r.used) >= Number(r.n)) bad('ظرفیت این چک تکمیل شد.');
  if (Number(r.creator) === uid) bad('چک خودت را نمی‌توانی فعال کنی.');
  if (await hasClaimed(id, uid)) bad('قبلاً این چک را فعال کرده‌ای.');
  await W.ensureUser(uid);
  if (await W.isBanned(uid)) bad('حساب شما مسدود است.');
  if ((await restrictOf(uid)).chk) bad(RESTRICT_MSG);
  return r;
}
/** تأیید IP و دستگاه (فقط از مینی‌اپ): قبلش کلاینت /ipcheck را زده. تیک‌ها ذخیره می‌شوند. */
export async function verifyNet(uid, id, dev) {
  uid = Number(uid); const r = await openCheck(id, uid);
  if (r.dev) {
    const d = cleanDev(dev); if (!d) bad('شناسهٔ دستگاه نامعتبر است؛ مینی‌اپ را ببند و دوباره باز کن.');
    if (await devBlocked(d)) bad(RESTRICT_MSG);
    const prev = await get('SELECT user_id FROM mk_check_dev WHERE check_id=:i AND dev=:d', { i: r.id, d });
    if (prev) { await reportFraud(uid, prev.user_id, 'dev', r.id); bad('شما قبلاً این چک را فعال کرده‌ای.'); } // عمداً نمی‌گوییم «این دستگاه»
    await flagSet(r.id, uid, 'dev', d);
  }
  if (r.ipc) {
    let x; try { const h = host(); if (!h?.ipClaim) throw new Error('میزبان در دسترس نیست'); x = await h.ipClaim(`c${r.id}`, uid); }
    catch (e) { bad(`بررسی شبکه ممکن نشد (${String(e?.message || e).slice(0, 90)}). کمی بعد دوباره تلاش کن.`); }
    if (x?.unknown) bad('شبکهٔ تو هنوز ثبت نشده؛ دوباره دکمه را بزن (اگر بازهم نشد فیلترشکن را روشن کن).');
    if (x?.dup) { await reportFraud(uid, 0, 'ip', r.id); bad('شما قبلاً این چک را فعال کرده‌ای.'); }
    await flagSet(r.id, uid, 'ip');
  }
  await W.setSetting(`ckpend:${uid}`, '');
  return { ok: true, items: await checklist(r, uid), check: view(r, uid) };
}
/** نتیجه: { ok:true, paid, check } یا { ok:false, items, error?, check } — خطای قطعی با CkErr. a = جواب کپچا. */
export async function claim(uid, id, { ref = 0, a = null } = {}) {
  uid = Number(uid); const r = await openCheck(id, uid);
  let items = await checklist(r, uid), error = '';
  const cap = items.find(i => i.k === 'captcha');
  if (cap && !cap.ok && a != null && a !== '' && items.filter(i => i !== cap).every(i => i.ok)) {
    if (await checkCaptcha(uid, a)) { await flagSet(r.id, uid, 'cap'); cap.ok = true; } else error = 'جواب درست نبود؛ سؤال تازه آمد.';
  }
  if (cap && !cap.ok && items.filter(i => i !== cap).every(i => i.ok)) { const c = await newCaptcha(uid); cap.q = c.q; cap.opts = c.opts; }
  if (items.some(i => !i.ok)) return { ok: false, items, error, check: view(r, uid) };
  const dv = r.dev ? cleanDev(await flagGet(r.id, uid, 'dev')) : '';
  const ipKey = r.ipc ? `c${r.id}` : '';
  const relIp = async () => { if (ipKey) { try { await host().ipRelease(ipKey, uid); } catch { /* بی‌اثر */ } } };
  // دعوت‌کننده: کاربر موجود، غیر از خودش و غیر از سازنده
  let refUser = Number(ref) || Number(await W.setting(`ckref:${uid}:${r.id}`, '')) || 0;
  if (refUser === uid || refUser === Number(r.creator) || !(refUser && await W.user(refUser))) refUser = 0;
  const ins = await ret('INSERT OR IGNORE INTO mk_check_claims(check_id,user_id,ref_by,dev,ts) VALUES(:i,:u,:r,:d,:t) RETURNING user_id', { i: r.id, u: uid, r: refUser, d: dv, t: epoch() });
  if (!ins.length) bad('قبلاً این چک را فعال کرده‌ای.');
  const undoClaim = () => run('DELETE FROM mk_check_claims WHERE check_id=:i AND user_id=:u', { i: r.id, u: uid });
  if (dv) {
    const d = await ret('INSERT OR IGNORE INTO mk_check_dev(check_id,dev,user_id) VALUES(:i,:d,:u) RETURNING dev', { i: r.id, d: dv, u: uid });
    if (!d.length) { await undoClaim(); await reportFraud(uid, 0, 'dev', r.id); bad('شما قبلاً این چک را فعال کرده‌ای.'); }
  }
  const undoAll = async () => { await undoClaim(); if (dv) await run('DELETE FROM mk_check_dev WHERE check_id=:i AND dev=:d AND user_id=:u', { i: r.id, d: dv, u: uid }); };
  const [slot] = await ret("UPDATE mk_checks SET used=used+1, status=CASE WHEN used+1>=n THEN 'done' ELSE status END WHERE id=:i AND status='active' AND used<n RETURNING used", { i: r.id });
  if (!slot) { await undoAll(); await relIp(); bad('ظرفیت این چک تکمیل شد.'); }
  try { await W.checkPay(r.creator, !!r.free, r.cur, uid, r.act, refUser, r.ref, r.id); }
  catch (e) { await run("UPDATE mk_checks SET used=used-1, status='active' WHERE id=:i AND status IN ('active','done')", { i: r.id }); await undoAll(); await relIp(); throw new CkErr('خطای موقت در پرداخت جایزه؛ دوباره تلاش کن.'); }
  await flagClear(r.id, uid);
  return { ok: true, check: view({ ...r, used: slot.used }, uid), paid: { act: Number(r.act), ref: Number(r.ref), refUser }, creator: Number(r.creator) };
}
export const fmtMoney = (cur, v) => (cur === 'usd' ? W.fmt('usd', Number(v)) : cur === 'ton' ? `${Number(v).toFixed(3).replace(/\.?0+$/, '')} 💎` : `${v} ⭐`);
/** فقط اعتبارسنجی کانال‌ها (برای پیوی، قبل از ذخیرهٔ پیش‌نویس). */
export const checkChannels = list => resolveChannels(list);

// ═════════ پیوی ═════════
// چک‌ها در پیوی ربات (دکمه‌ای): فهرست، فعال‌سازی، ساخت مرحله‌ای، لغو. لینک: /start chk<id>_<دعوت‌کننده>
// حالت گفت‌وگوی چک در mk_settings (SQL خام)؛ مستقل از حالت‌های دیگر ربات.
const setState = (u, state, data, ttl = 1800) => W.setSetting(`ckst:${u}`, JSON.stringify({ state, data, exp: epoch() + ttl }));
const clearState = u => W.setSetting(`ckst:${u}`, '');
async function getState(u) { try { const v = JSON.parse(await W.setting(`ckst:${u}`, '') || 'null'); return v && v.exp >= epoch() ? v : null; } catch { return null; } }

const kb = rows => ({ inline_keyboard: rows });
const B = (text, data, style) => ({ text, callback_data: data, ...(style ? { style } : {}) });
const html = (chat_id, text, reply_markup) => api.sendMessage({ chat_id, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, ...(reply_markup ? { reply_markup } : {}) });
async function show(q, text, reply_markup) {
  const m = q?.message;
  if (m?.chat?.id && m?.message_id) { try { await api.editMessageText({ chat_id: m.chat.id, message_id: m.message_id, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, ...(reply_markup ? { reply_markup } : {}) }); return; } catch { /* پیام عوض نشده/قدیمی */ } }
  await html(m?.chat?.id || q.from.id, text, reply_markup);
}
const money = (cur, v) => fmtMoney(cur, v);
const parseStart = t => { const m = /^\/start(?:@\w+)?\s+c([a-z0-9]{10})$/.exec(String(t || '').trim()); return m ? m[1] : null; };
// پارامتر در query می‌گذاریم، چون تلگرام hash آدرس را با داده‌های خودش جایگزین می‌کند.
const miniUrl = id => (MINI_APP_URL ? String(MINI_APP_URL).split('#')[0] + (String(MINI_APP_URL).includes('?') ? '&' : '?') + 'ck=' + id : '');
const REAL = '💡 این پول واقعی است؛ حتی اگر رایگان به دست آمده باشد ارزش واقعی دارد. برای برداشت به مینی‌اپ برو.';
const REAL_USD = '💡 این موجودی دلاری برای خرید محصولات دلاری است؛ قابل برداشت یا تبدیل نیست.';
const realNote = cur => (cur === 'usd' ? REAL_USD : REAL);

function condLine(c) {
  const p = [];
  if (c.channels.length) p.push(`📢 عضویت در ${c.channels.length} کانال`);
  if (c.cap) p.push('🧮 کپچا');
  if (c.phone) p.push('📱 تأیید شماره');
  if (c.dev) p.push('📟 یک‌بار برای هر دستگاه (داخل مینی‌اپ)');
  if (c.ipc) p.push('🌐 کپچای IP (یک شبکه = یک حساب؛ داخل مینی‌اپ)');
  return p.length ? p.join(' · ') : 'بدون شرط';
}
function cardText(c) {
  return [`🧾 <b>چک</b>${c.title ? ' — ' + esc(c.title) : ''}${c.free ? ' · رسمی' : ''}`, '━━━━━━━━━━━━━━━━',
    c.act ? `🎁 جایزهٔ فعال‌سازی: <b>${money(c.cur, c.act)}</b>` : '', c.ref ? `👥 جایزهٔ دعوت (به دعوت‌کننده): <b>${money(c.cur, c.ref)}</b>` : '',
    `📊 ظرفیت: ${c.used} از ${c.n} (${c.left} باقی)`, `✅ شرط‌ها: ${condLine(c)}`, c.status !== 'active' ? `⛔️ وضعیت: ${c.status === 'done' ? 'تکمیل' : 'لغو شده'}` : ''].filter(Boolean).join('\n');
}
async function showCheck(q, id, uid) {
  const r = await getCheck(id);
  if (!r) return show(q, '❗️ چک پیدا نشد.', kb([[B('⬅️ چک‌ها', 'ck:menu')]]));
  const c = view(r, uid), rows = [], got = await hasClaimed(id, uid);
  if (c.status === 'active' && c.left > 0 && !c.mine) rows.push([B(got ? '✅ فعال کرده‌ای' : '🎁 فعال‌سازی', `ck:c:${id}`, 'success')]);
  if (c.status === 'active' && (c.mine || got)) rows.push([B('🔗 لینک دعوت من (مخصوص این چک)', `ck:l:${id}`)]);
  if (c.mine && c.status === 'active') rows.push([B('🗑 لغو و برگشت باقی‌مانده', `ck:x:${id}`, 'danger')]);
  rows.push([B('⬅️ چک‌ها', 'ck:menu')]);
  return show(q, cardText(c), kb(rows));
}
async function menu(q, uid) {
  const list = await listActive(uid, 10);
  const rows = list.map(c => [B(`🧾 ${c.title?c.title+' · ':''}${c.act ? money(c.cur, c.act) : ''}${c.ref ? ' +' + money(c.cur, c.ref) : ''} · ${c.left} باقی${c.claimed ? ' ✅' : ''}`, `ck:v:${c.id}`)]);
  rows.push([B('➕ ساخت چک', 'ck:new', 'success'), B('📋 چک‌های من', 'ck:mine')], [B('⬅️ خانه', 'home')]);
  return show(q, `🧾 <b>چک‌ها</b>\nبا فعال‌سازی چک‌های زیر جایزه بگیر، یا چک خودت را بساز.\n${list.length ? '' : '\nهنوز چک فعالی نیست.'}`, kb(rows));
}
async function mine(q, uid) {
  const list = await listMine(uid, 12);
  const rows = list.map(c => [B(`🧾 ${c.title?c.title+' · ':''}${c.used}/${c.n} · ${c.status === 'active' ? 'فعال' : c.status === 'done' ? 'تکمیل' : 'لغو'}`, `ck:v:${c.id}`)]);
  rows.push([B('⬅️ چک‌ها', 'ck:menu')]);
  return show(q, `📋 <b>چک‌های من</b>${list.length ? '' : '\nهنوز چکی نساخته‌ای.'}`, kb(rows));
}

// ───── فعال‌سازی (کارت تیک‌دار) ─────
const ITEM_LABEL = { phone: '📱 تأیید شماره', ip: '🌐 تأیید IP (داخل مینی‌اپ)', dev: '📟 تأیید دستگاه (داخل مینی‌اپ)', captcha: '🧮 سؤال ریاضی' };
/** اجرای فعال‌سازی و نمایش نتیجه یا کارت شرط‌ها. target: { q } (ویرایش) یا { chat } (پیام تازه). */
async function claimCard(uid, id, { a = null, q = null, chat = null } = {}) {
  const out = (text, kbd) => (q ? show(q, text, kbd) : html(chat || uid, text, kbd));
  const ans = (text, alert) => q && api.answerCallbackQuery({ callback_query_id: q.id, ...(text ? { text, show_alert: !!alert } : {}) });
  let r;
  try { r = await claim(uid, id, { a }); } catch (e) { if (e instanceof CkErr) { await ans(e.message, true); if (!q) await html(chat || uid, '❗️ ' + esc(e.message)); return; } throw e; }
  if (r.ok) {
    const c = r.check, cv = x => (c.cur === 'ton' ? x / W.NANO : x);
    await ans(`🎉 ${money(c.cur, cv(r.paid.act))} به کیف پولت اضافه شد`);
    if (r.paid.refUser && r.paid.ref > 0) { try { await html(r.paid.refUser, `🎁 <b>جایزهٔ دعوت چک</b>\nیک نفر با لینک تو چک را فعال کرد؛ <b>${money(c.cur, cv(r.paid.ref))}</b> به کیف پولت اضافه شد.\n<blockquote>${realNote(c.cur)}</blockquote>`); } catch { /* بلاک */ } }
    return out(`🎉 <b>چک فعال شد</b>\n${r.paid.act ? `${money(c.cur, cv(r.paid.act))} به کیف پولت اضافه شد.` : ''}\n<blockquote>${realNote(c.cur)}</blockquote>`, kb([[B('🔗 لینک دعوت من (جایزهٔ دعوت)', `ck:l:${c.id}`)], [B('⬅️ چک‌ها', 'ck:menu')]]));
  }
  await ans(r.error || '', !!r.error);
  const rows = [], lines = [`🧾 <b>فعال‌سازی چک</b>`, 'شرط‌ها به ترتیب؛ هر کدام که انجام شد ✅ می‌خورد:', '━━━━━━━━━━━━━━━━'];
  let needMini = false, askPhone = false;
  for (const n of r.items) {
    if (n.k === 'join') { for (const ch of n.channels) { lines.push(`${ch.joined ? '✅' : '⬜'} 📢 عضویت در «${esc(ch.title)}»`); if (!ch.joined && ch.url) rows.push([{ text: `📢 ${String(ch.title).slice(0, 26)}`, url: ch.url, style: 'primary' }]); } }
    else if (n.k === 'captcha') {
      lines.push(`${n.ok ? '✅' : '⬜'} ${ITEM_LABEL.captcha}${n.q ? `: <b>${esc(n.q)}</b>` : (n.ok ? '' : ' (بعد از شرط‌های بالا)')}`);
      if (n.q) rows.push(n.opts.map(o => B(String(o), `ck:a:${id}:${o}`, 'primary')));
    } else { lines.push(`${n.ok ? '✅' : '⬜'} ${ITEM_LABEL[n.k]}`); if (!n.ok && n.k === 'phone') askPhone = true; if (!n.ok && n.miniOnly) needMini = true; }
  }
  if (needMini) await W.setSetting(`ckpend:${uid}`, `${id}|${epoch() + 900}`);
  if (needMini && miniUrl(id)) rows.unshift([{ text: '🌐 باز کردن مینی‌اپ و تأیید', web_app: { url: miniUrl(id) }, style: 'primary' }]);
  if (needMini) lines.push('', 'داخل مینی‌اپ دکمهٔ «تأیید» را بزن، بعد برگرد و «بررسی دوباره» را بزن (حداکثر ۱۰ دقیقه بعد).');
  rows.push([B('🔄 بررسی دوباره', `ck:c:${id}`, 'success')], [B('⬅️ چک', `ck:v:${id}`)]);
  if (askPhone) { await setState(uid, 'ck_phone', { id }, 900); await api.sendMessage({ chat_id: chat || uid, text: '📱 برای تأیید شماره روی دکمهٔ پایین بزن:', reply_markup: { keyboard: [[{ text: '📱 ارسال شماره', request_contact: true }]], resize_keyboard: true, one_time_keyboard: true } }); }
  return out(lines.join('\n'), kb(rows));
}

// ───── ساخت مرحله‌ای ─────
const draftText = async (d, uid) => {
  const cur = d.cur, n = d.n, A = W.toUnits(cur, d.act) || 0, R = W.toUnits(cur, d.ref) || 0, total = n * (A + R), owner = String(uid) === String(FACTORY_OWNER_ID);
  const bal = await W.balance(uid, cur), disp = x => (cur === 'ton' ? x / W.NANO : x);
  return [`🧾 <b>چک جدید</b> (${W.NAME[cur]})`, '━━━━━━━━━━━━━━━━', `👥 تعداد نفرات: <b>${n}</b>`, `🎁 جایزهٔ فعال‌سازی: <b>${money(cur, disp(A))}</b>`, `👥 جایزهٔ دعوت: <b>${money(cur, disp(R))}</b>${Number(d.ref) ? '' : ' (بدون دعوت)'}`,
    `📢 کانال‌ها: ${d.channels.length ? d.channels.length + ' مورد' : 'ندارد'}`, `🧮 کپچا: ${d.cap ? 'روشن' : 'خاموش'} · 📱 شماره: ${d.phone ? 'روشن' : 'خاموش'} · 📟 دستگاه: ${d.dev ? 'روشن' : 'خاموش'} · 🌐 IP: ${d.ipc ? 'روشن' : 'خاموش'} · 👁 نمایش عمومی: ${d.pub ? 'بله' : 'خیر'}`,
    '', owner ? '💰 چک مالک رایگان است (از موجودی کم نمی‌شود).' : `💰 مبلغ بلوکه‌شده: <b>${money(cur, disp(total))}</b> (موجودی آزاد: ${money(cur, disp(bal))})`,
    'اگر کسی دعوت نشده باشد سهم دعوت به خودت برمی‌گردد؛ با لغو چک باقی‌مانده هم برمی‌گردد.'].join('\n');
};
const draftKb = d => kb([[B(`🧮 کپچا ${d.cap ? '✅' : '▫️'}`, 'ck:t:cap'), B(`📱 شماره ${d.phone ? '✅' : '▫️'}`, 'ck:t:phone')], [B(`📟 دستگاه ${d.dev ? '✅' : '▫️'}`, 'ck:t:dev'), B(`🌐 IP ${d.ipc ? '✅' : '▫️'}`, 'ck:t:ipc')], [B(`👁 عمومی ${d.pub ? '✅' : '▫️'}`, 'ck:t:pub')],
  [B('📢 افزودن کانال‌ها', 'ck:ch'), B('🧹 پاک کردن کانال‌ها', 'ck:chx')], [B('✅ ساخت چک', 'ck:go', 'success')], [B('❌ انصراف', 'ck:menu')]]);
async function loadDraft(uid) { const s = await getState(uid); return s && s.state === 'ck_draft' ? s.data : null; }
async function showDraft(q, uid, d) { await setState(uid, 'ck_draft', d, 1800); return show(q, await draftText(d, uid), draftKb(d)); }

export async function ckCallback(q) {
  const data = String(q.data || ''); if (!data.startsWith('ck:')) return false;
  const uid = q.from.id, p = data.split(':');
  const ans = (text, alert) => api.answerCallbackQuery({ callback_query_id: q.id, ...(text ? { text, show_alert: !!alert } : {}) });
  try {
    switch (p[1]) {
      case 'menu': await clearState(uid); await ans(); await menu(q, uid); return true;
      case 'mine': await ans(); await mine(q, uid); return true;
      case 'v': await ans(); await showCheck(q, Number(p[2]), uid); return true;
      case 'c': await claimCard(uid, Number(p[2]), { q }); return true;
      case 'a': await claimCard(uid, Number(p[2]), { q, a: p[3] }); return true;
      case 'l': { try { const link = await refLink(Number(p[2]), uid); await ans(); await html(uid, `🔗 <b>لینک دعوت تو برای چک</b>\nهر کسی با این لینک چک را فعال کند، جایزهٔ دعوت به تو می‌رسد (این لینک فقط مخصوص همین چک است):\n${link}`); } catch (e) { if (!(e instanceof CkErr)) throw e; await ans(e.message, true); } return true; }
      case 'x': await ans(); await show(q, `🗑 چک لغو شود؟ باقی‌ماندهٔ پول به کیف پولت برمی‌گردد.`, kb([[B('✅ بله، لغو', `ck:xy:${p[2]}`, 'danger'), B('نه', `ck:v:${p[2]}`)]])); return true;
      case 'xy': { try { const r = await cancelCheck(uid, Number(p[2])); await ans('لغو شد'); await show(q, `🗑 چک لغو شد.${r.free ? '' : '\nبرگشت به کیف پول: ' + money(r.cur, r.cur === 'ton' ? r.back / W.NANO : r.back)}`, kb([[B('⬅️ چک‌ها', 'ck:menu')]])); } catch (e) { if (!(e instanceof CkErr)) throw e; await ans(e.message, true); } return true; }
      case 'new': await ans(); await show(q, '🧾 <b>ساخت چک</b>\nپول چک از کیف پول تو بلوکه می‌شود. ارز را انتخاب کن:', kb([[B('💎 گرام', 'ck:nc:ton'), B('⭐ استارز', 'ck:nc:stars'), B('💵 دلار', 'ck:nc:usd')], [B('⬅️ چک‌ها', 'ck:menu')]])); return true;
      case 'nc': { const cur = W.CUR_OK.includes(p[2]) ? p[2] : 'ton'; await setState(uid, 'ck_nums', { cur }, 1800); await ans(); await show(q, `🧾 سه عدد را در یک پیام بفرست (با فاصله):\n<b>تعداد نفرات ⎵ جایزهٔ فعال‌سازی ⎵ جایزهٔ دعوت</b>\n\nمثال: <code>${cur === 'ton' ? '100 0.01 0.03' : cur === 'usd' ? '100 0.1 0.5' : '100 1 3'}</code>\nجایزهٔ دعوت را ۰ بگذار تا فقط فعال‌سازی داشته باشد.`, kb([[B('❌ انصراف', 'ck:menu')]])); return true; }
      case 't': { const d = await loadDraft(uid); if (!d) { await ans('زمان ساخت تمام شد؛ دوباره شروع کن.', true); return true; } d[p[2]] = !d[p[2]]; await ans(); await showDraft(q, uid, d); return true; }
      case 'ch': { const d = await loadDraft(uid); if (!d) { await ans('زمان ساخت تمام شد.', true); return true; } await setState(uid, 'ck_chan', d, 1800); await ans(); await show(q, `📢 کانال‌ها را بفرست (هر کدام در یک خط، حداکثر ${MAX_CH}): @نام یا لینک t.me\nربات باید در همهٔ آن‌ها <b>ادمین</b> باشد.`, kb([[B('⬅️ بازگشت', 'ck:back')]])); return true; }
      case 'chx': { const d = await loadDraft(uid); if (!d) { await ans('زمان ساخت تمام شد.', true); return true; } d.channels = []; await ans('پاک شد'); await showDraft(q, uid, d); return true; }
      case 'back': { const s = await getState(uid); const d = s && (s.state === 'ck_draft' || s.state === 'ck_chan') ? s.data : null; await ans(); if (d) await showDraft(q, uid, d); else await menu(q, uid); return true; }
      case 'go': {
        const d = await loadDraft(uid); if (!d) { await ans('زمان ساخت تمام شد؛ دوباره شروع کن.', true); return true; }
        try {
          const { check, total } = await createCheck(uid, d); await clearState(uid); await ans('✅ ساخته شد');
          await show(q, `✅ <b>چک ساخته شد</b>\nمبلغ بلوکه‌شده: ${money(check.cur, check.cur === 'ton' ? total / W.NANO : total)}\n\nلینک چک (برای اشتراک):\n${await refLink(check.id, uid)}`, kb([[B('📋 چک‌های من', 'ck:mine')], [B('⬅️ چک‌ها', 'ck:menu')]]));
        } catch (e) { if (!(e instanceof CkErr)) throw e; await ans(e.message.slice(0, 190), true); }
        return true;
      }
      default: await ans(); return true;
    }
  } catch (e) { console.error('ck cb', e?.message || e); try { await ans('خطای موقت؛ دوباره تلاش کن.', true); } catch { /* */ } return true; }
}

/** پیام‌های پیوی: لینک /start chk…، عددهای ساخت، فهرست کانال‌ها، شمارهٔ تماس. true = مصرف شد. */
export async function ckMessage(message) {
  const from = message.from, chat = message.chat?.id;
  if (!from || message.chat?.type !== 'private') return false;
  const sp = parseStart(message.text);
  if (sp) {
    await W.ensureUser(from.id); // با لینک چک آمده؛ هرگز زیرمجموعهٔ «ref_» ربات نمی‌شود
    const hit = await resolveCode(sp);
    const r = hit && await getCheck(hit.id);
    if (!r) { await html(chat, '❗️ این لینک معتبر نیست.'); return true; }
    await noteRef(from.id, hit.id, hit.uid);
    const c = view(r, from.id), rows = [];
    if (c.status === 'active' && c.left > 0 && !c.mine) rows.push([B(await hasClaimed(hit.id, from.id) ? '✅ فعال کرده‌ای' : '🎁 فعال‌سازی', `ck:c:${hit.id}`, 'success')]);
    rows.push([B('🧾 همهٔ چک‌ها', 'ck:menu')]);
    await html(chat, cardText(c), kb(rows)); return true;
  }
  const text = String(message.text || '').trim();
  if (message.contact) {
    const s = await getState(from.id); if (!s || s.state !== 'ck_phone') return false;
    if (Number(message.contact.user_id) !== Number(from.id)) { await html(chat, '❗️ فقط شمارهٔ خودت را بفرست (دکمهٔ «ارسال شماره»).'); return true; }
    await setPhone(from.id, message.contact.phone_number); await clearState(from.id);
    await api.sendMessage({ chat_id: chat, text: '✅ شمارهٔ تو تأیید شد.', reply_markup: { remove_keyboard: true } });
    await claimCard(from.id, Number(s.data.id), { chat }); return true;
  }
  if (!text || text.startsWith('/')) return false;
  const s = await getState(from.id); if (!s) return false;
  if (s.state === 'ck_nums') {
    const cur = s.data.cur, parts = text.split(/\s+/);
    const n = W.toUnits('stars', parts[0]), act = W.toUnits(cur, parts[1]), ref = W.toUnits(cur, parts[2] ?? '0');
    if (parts.length < 2 || !n || n > MAX_N || act === null || ref === null || act + ref <= 0) { await html(chat, `❗️ فرمت درست نیست. مثال: <code>${cur === 'ton' ? '100 0.01 0.03' : cur === 'usd' ? '100 0.1 0.5' : '100 1 3'}</code>\n(تعداد حداکثر ${MAX_N}؛ جایزهٔ فعال‌سازی و دعوت نباید هر دو صفر باشند.)`); return true; }
    const d = { cur, n, act: parts[1], ref: parts[2] ?? '0', cap: false, phone: false, dev: false, ipc: false, pub: true, channels: [] };
    await setState(from.id, 'ck_draft', d, 1800); await html(chat, await draftText(d, from.id), draftKb(d)); return true;
  }
  if (s.state === 'ck_chan') {
    const d = s.data; const list = text.split(/[\n,]+/).map(x => x.trim()).filter(Boolean);
    try { await checkChannels(list); } catch (e) { if (!(e instanceof CkErr)) throw e; await html(chat, '❗️ ' + esc(e.message)); return true; }
    d.channels = [...new Set([...(d.channels || []), ...list])].slice(0, MAX_CH);
    await setState(from.id, 'ck_draft', d, 1800); await html(chat, await draftText(d, from.id), draftKb(d)); return true;
  }
  return false;
}

/** بلیت کوتاه‌عمر برای ثبت شبکه روی میزبان Cloudflare (امضا با کلید میزبان؛ initData مادر آنجا قابل تأیید نیست). */
export async function ipTicket(uid) {
  const exp = epoch() + 600, data = `ip:${Number(uid)}:${exp}`, enc = new TextEncoder();
  const key = await globalThis.crypto.subtle.importKey('raw', enc.encode(HOST_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = [...new Uint8Array(await globalThis.crypto.subtle.sign('HMAC', key, enc.encode(data)))].map(x => x.toString(16).padStart(2, '0')).join('');
  return `${Number(uid)}.${exp}.${sig}`;
}

/** چکی که کاربر از پیوی برای تأیید IP/دستگاه به مینی‌اپ فرستاده شده (۱۵ دقیقه معتبر)؛ مینی‌اپ بدون نیاز به پیدا کردن چک تأیید را خودکار انجام می‌دهد. */
export async function pendingVerify(uid) { const [id, e] = String(await W.setting(`ckpend:${uid}`, '')).split('|'); return id && Number(e) >= epoch() ? Number(id) : 0; }
