// چک: کمپین جایزهٔ فعال‌سازی/دعوت با شرط‌های جوین (تا ۱۰ کانال)، کپچا، شمارهٔ تأییدشده و «یک‌بار برای هر دستگاه».
// پول چک هنگام ساخت از سازنده بلوکه می‌شود (n × (فعال‌سازی + دعوت)) و با هر فعال‌سازی تسویه می‌شود:
//   فعال‌کننده A می‌گیرد؛ اگر با لینک دعوت آمده باشد دعوت‌کننده R می‌گیرد، وگرنه R به سازنده برمی‌گردد.
// لغو چک ← باقی‌ماندهٔ (n − used) × (A + R) به سازنده برمی‌گردد. چک مالک کارخانه رایگان است (موجودی کم نمی‌شود و چیزی برنمی‌گردد).
import { api } from 'sdk';
import * as W from './wallet/core.js';
import { all, get, run, ret, epoch } from './wallet/sql.js';
import { newCaptcha, checkCaptcha, phoneOf } from './gate.js';
import { FACTORY_OWNER_ID } from './access.js';
import { host } from './factory.js';

export class CkErr extends Error {}
const bad = m => { throw new CkErr(m); };
export const MAX_CH = 10, MAX_N = 100000;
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
  ready = true;
}

const parseCh = s => { try { const a = JSON.parse(s || '[]'); return Array.isArray(a) ? a : []; } catch { return []; } };
/** ردیف DB ← شیء قابل‌نمایش (واحدهای کاربر: تون اعشاری / استارز صحیح). */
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
  const out = [], seen = new Set();
  for (const raw of list.slice(0, 40)) {
    const ref = chanRef(raw); if (!ref) bad(`کانال «${String(raw).slice(0, 40)}» معتبر نیست (@نام یا لینک t.me).`);
    if (seen.has(ref.toLowerCase())) continue; seen.add(ref.toLowerCase());
    if (out.length >= MAX_CH) bad(`حداکثر ${MAX_CH} کانال.`);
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
  const cur = d.cur; if (!W.CURS.includes(cur)) bad('ارز نامعتبر است.');
  const n = Math.trunc(Number(d.n)); if (!(n >= 1 && n <= MAX_N)) bad(`تعداد نفرات باید بین ۱ تا ${MAX_N} باشد.`);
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

// ───── فعال‌سازی ─────
async function isMember(ch, uid) {
  try {
    const m = await api.getChatMember({ chat_id: ch.chat_id, user_id: Number(uid) });
    const st = typeof m.status === 'object' ? (m.status.value || '') : m.status;
    return ['creator', 'administrator', 'member'].includes(st) || (st === 'restricted' && !!m.is_member);
  } catch { return false; }
}
/** شرط‌های برآورده‌نشده. خروجی: [{k:'join',channels}|{k:'phone'}|{k:'device'}] */
export async function needs(r, uid, dev) {
  const need = [];
  const chs = parseCh(r.channels);
  if (chs.length) { const js = []; for (const c of chs) js.push({ title: c.title, url: c.url, joined: await isMember(c, uid) }); if (js.some(c => !c.joined)) need.push({ k: 'join', channels: js }); }
  if (r.phone && !(await phoneOf(uid))) need.push({ k: 'phone' });
  if (r.dev) { if (!cleanDev(dev)) need.push({ k: 'device' }); else if (await get('SELECT 1 AS x FROM mk_check_dev WHERE check_id=:i AND dev=:d', { i: r.id, d: cleanDev(dev) })) need.push({ k: 'device_used' }); }
  return need;
}
/** نتیجه: { ok:true, paid:{act,refPaid,refUser}, check } یا { ok:false, need:[...], error?, captcha? } — خطای قطعی با CkErr. */
export async function claim(uid, id, { ref = 0, dev = '', a = null, viaPm = false } = {}) {
  await ensure(); uid = Number(uid);
  const r = await getCheck(id); if (!r) bad('چک پیدا نشد.');
  if (r.status !== 'active') bad(r.status === 'done' ? 'ظرفیت این چک تکمیل شد.' : 'این چک لغو شده است.');
  if (Number(r.used) >= Number(r.n)) bad('ظرفیت این چک تکمیل شد.');
  if (Number(r.creator) === uid) bad('چک خودت را نمی‌توانی فعال کنی.');
  if (await hasClaimed(id, uid)) bad('قبلاً این چک را فعال کرده‌ای.');
  await W.ensureUser(uid);
  if (await W.isBanned(uid)) bad('حساب شما مسدود است.');
  let need = await needs(r, uid, dev);
  if (need.some(n => n.k === 'device_used')) bad('این دستگاه قبلاً این چک را فعال کرده است.');
  const dv = cleanDev(dev);
  if (r.dev && !dv && viaPm) need = need.filter(n => n.k !== 'device').concat([{ k: 'device', miniOnly: true }]);
  if (r.ipc && viaPm) need.push({ k: 'ip', miniOnly: true });
  let error = '';
  if (r.cap) {
    const answered = !need.length && a != null && a !== '';
    if (answered && await checkCaptcha(uid, a)) { /* درست */ }
    else { if (answered) error = 'جواب درست نبود؛ سؤال تازه آمد.'; const c = await newCaptcha(uid); need.push({ k: 'captcha', q: c.q, opts: c.opts }); }
  }
  if (need.length) return { ok: false, need, error, check: view(r, uid) };
  // «کپچای IP»: یک شبکه فقط یک حساب برای هر چک (ثبت شبکه روی میزبان Cloudflare؛ مینی‌اپ قبلش /ipcheck را می‌زند)
  let ipKey = '';
  if (r.ipc) {
    let h; try { h = host(); if (!h?.ipClaim) throw new Error('no host'); const x = await h.ipClaim(`c${r.id}`, uid); ipKey = `c${r.id}`;
      if (x?.unknown) { ipKey = ''; bad('شبکهٔ تو ثبت نشد؛ دوباره دکمه را بزن.'); }
      if (x?.dup) { ipKey = ''; bad('از همین شبکه قبلاً حساب دیگری این چک را فعال کرده است.'); } }
    catch (e) { if (e instanceof CkErr) throw e; bad('بررسی شبکه ممکن نشد؛ کمی بعد دوباره تلاش کن.'); }
  }
  const relIp = async () => { if (ipKey) { try { await host().ipRelease(ipKey, uid); } catch { /* بی‌اثر */ } } };
  // دعوت‌کننده: کاربر موجود، غیر از خودش و غیر از سازنده
  let refUser = Number(ref) || 0;
  if (refUser === uid || refUser === Number(r.creator) || !(refUser && await W.user(refUser))) refUser = 0;
  const ins = await ret('INSERT OR IGNORE INTO mk_check_claims(check_id,user_id,ref_by,dev,ts) VALUES(:i,:u,:r,:d,:t) RETURNING user_id', { i: r.id, u: uid, r: refUser, d: dv, t: epoch() });
  if (!ins.length) { await relIp(); bad('قبلاً این چک را فعال کرده‌ای.'); }
  const undoClaim = () => run('DELETE FROM mk_check_claims WHERE check_id=:i AND user_id=:u', { i: r.id, u: uid });
  if (dv) {
    const d = await ret('INSERT OR IGNORE INTO mk_check_dev(check_id,dev,user_id) VALUES(:i,:d,:u) RETURNING dev', { i: r.id, d: dv, u: uid });
    if (!d.length) { await undoClaim(); await relIp(); bad('این دستگاه قبلاً این چک را فعال کرده است.'); }
  }
  const undoAll = async () => { await undoClaim(); if (dv) await run('DELETE FROM mk_check_dev WHERE check_id=:i AND dev=:d AND user_id=:u', { i: r.id, d: dv, u: uid }); };
  const [slot] = await ret("UPDATE mk_checks SET used=used+1, status=CASE WHEN used+1>=n THEN 'done' ELSE status END WHERE id=:i AND status='active' AND used<n RETURNING used", { i: r.id });
  if (!slot) { await undoAll(); await relIp(); bad('ظرفیت این چک تکمیل شد.'); }
  try { await W.checkPay(r.creator, !!r.free, r.cur, uid, r.act, refUser, r.ref, r.id); }
  catch (e) { await run("UPDATE mk_checks SET used=used-1, status='active' WHERE id=:i AND status IN ('active','done')", { i: r.id }); await undoAll(); await relIp(); throw new CkErr('خطای موقت در پرداخت جایزه؛ دوباره تلاش کن.'); }
  return { ok: true, check: view({ ...r, used: slot.used }, uid), paid: { act: Number(r.act), ref: Number(r.ref), refUser }, creator: Number(r.creator) };
}
export const fmtMoney = (cur, v) => (cur === 'ton' ? `${Number(v).toFixed(3).replace(/\.?0+$/, '')} 💎` : `${v} ⭐`);
/** فقط اعتبارسنجی کانال‌ها (برای پیوی، قبل از ذخیرهٔ پیش‌نویس). */
export const checkChannels = list => resolveChannels(list);
