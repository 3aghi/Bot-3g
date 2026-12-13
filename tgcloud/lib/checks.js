// چک: کمپین جایزهٔ فعال‌سازی/دعوت با شرط‌های جوین (تا ۱۰ کانال)، کپچا، شمارهٔ تأییدشده و «یک‌بار برای هر دستگاه».
// پول چک هنگام ساخت از سازنده بلوکه می‌شود (n × (فعال‌سازی + دعوت)) و با هر فعال‌سازی تسویه می‌شود:
//   فعال‌کننده A می‌گیرد؛ اگر با لینک دعوت آمده باشد دعوت‌کننده R می‌گیرد، وگرنه R به سازنده برمی‌گردد.
// لغو چک ← باقی‌ماندهٔ (n − used) × (A + R) به سازنده برمی‌گردد. چک مالک کارخانه رایگان است (موجودی کم نمی‌شود و چیزی برنمی‌گردد).
import { api } from 'sdk';
import * as W from './wallet/core.js';
import { all, get, run, ret, epoch } from './wallet/sql.js';
import { newCaptcha, checkCaptcha, phoneOf, setPhone } from './gate.js';
import { MINI_APP_URL } from './app.js';
import { esc } from './mini/guard.js';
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
const botLink = async (id, uid) => `https://t.me/${(await api.getMe()).username}?start=chk${id}_${uid}`;
const parseStart = t => { const m = /^\/start(?:@\w+)?\s+chk(\d{1,12})(?:_(\d{1,15}))?$/.exec(String(t || '').trim()); return m ? { id: Number(m[1]), ref: Number(m[2] || 0) } : null; };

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
  return [`🧾 <b>چک #${c.id}</b>${c.title ? ' — ' + esc(c.title) : ''}${c.free ? ' · رسمی' : ''}`, '━━━━━━━━━━━━━━━━',
    c.act ? `🎁 جایزهٔ فعال‌سازی: <b>${money(c.cur, c.act)}</b>` : '', c.ref ? `👥 جایزهٔ دعوت (به دعوت‌کننده): <b>${money(c.cur, c.ref)}</b>` : '',
    `📊 ظرفیت: ${c.used} از ${c.n} (${c.left} باقی)`, `✅ شرط‌ها: ${condLine(c)}`, c.status !== 'active' ? `⛔️ وضعیت: ${c.status === 'done' ? 'تکمیل' : 'لغو شده'}` : ''].filter(Boolean).join('\n');
}
async function showCheck(q, id, ref, uid) {
  const r = await getCheck(id);
  if (!r) return show(q, '❗️ چک پیدا نشد.', kb([[B('⬅️ چک‌ها', 'ck:menu')]]));
  const c = view(r, uid), rows = [];
  if (c.status === 'active' && c.left > 0 && !c.mine) rows.push([B(await hasClaimed(id, uid) ? '✅ فعال کرده‌ای' : '🎁 فعال‌سازی', `ck:c:${id}:${ref || 0}`, 'success')]);
  if (c.status === 'active') rows.push([B('🔗 لینک دعوت من', `ck:l:${id}`)]);
  if ((c.dev || c.ipc) && MINI_APP_URL) rows.push([{ text: '📟 باز کردن مینی‌اپ', web_app: { url: MINI_APP_URL } }]);
  if (c.mine && c.status === 'active') rows.push([B('🗑 لغو و برگشت باقی‌مانده', `ck:x:${id}`, 'danger')]);
  rows.push([B('⬅️ چک‌ها', 'ck:menu')]);
  return show(q, cardText(c), kb(rows));
}
async function menu(q, uid) {
  const list = await listActive(uid, 10);
  const rows = list.map(c => [B(`🧾 #${c.id} · ${c.act ? money(c.cur, c.act) : ''}${c.ref ? ' +' + money(c.cur, c.ref) : ''} · ${c.left} باقی${c.claimed ? ' ✅' : ''}`, `ck:v:${c.id}`)]);
  rows.push([B('➕ ساخت چک', 'ck:new', 'success'), B('📋 چک‌های من', 'ck:mine')], [B('⬅️ خانه', 'home')]);
  return show(q, `🧾 <b>چک‌ها</b>\nبا فعال‌سازی چک‌های زیر جایزه بگیر، یا چک خودت را بساز.\n${list.length ? '' : '\nهنوز چک فعالی نیست.'}`, kb(rows));
}
async function mine(q, uid) {
  const list = await listMine(uid, 12);
  const rows = list.map(c => [B(`#${c.id} · ${c.used}/${c.n} · ${c.status === 'active' ? 'فعال' : c.status === 'done' ? 'تکمیل' : 'لغو'}`, `ck:v:${c.id}`)]);
  rows.push([B('⬅️ چک‌ها', 'ck:menu')]);
  return show(q, `📋 <b>چک‌های من</b>${list.length ? '' : '\nهنوز چکی نساخته‌ای.'}`, kb(rows));
}

// ───── فعال‌سازی ─────
async function doClaim(q, id, ref, a) {
  const uid = q.from.id;
  let r;
  try { r = await claim(uid, id, { ref, a, viaPm: true }); } catch (e) { if (e instanceof CkErr) return api.answerCallbackQuery({ callback_query_id: q.id, text: e.message, show_alert: true }); throw e; }
  if (r.ok) {
    const c = r.check, cv = x => (c.cur === 'ton' ? x / W.NANO : x);
    await api.answerCallbackQuery({ callback_query_id: q.id, text: `🎉 ${money(c.cur, cv(r.paid.act))} به کیف پولت اضافه شد` });
    if (r.paid.refUser && r.paid.ref > 0) { try { await html(r.paid.refUser, `🎁 <b>جایزهٔ دعوت چک #${c.id}</b>\nیک نفر با لینک تو چک را فعال کرد؛ <b>${money(c.cur, cv(r.paid.ref))}</b> به کیف پولت اضافه شد.`); } catch { /* بلاک */ } }
    return show(q, `🎉 <b>چک #${c.id} فعال شد</b>\n${r.paid.act ? `${money(c.cur, cv(r.paid.act))} به کیف پولت اضافه شد.` : ''}`, kb([[B('🔗 لینک دعوت من (جایزهٔ دعوت)', `ck:l:${c.id}`)], [B('⬅️ چک‌ها', 'ck:menu')]]));
  }
  await api.answerCallbackQuery({ callback_query_id: q.id, ...(r.error ? { text: r.error, show_alert: true } : {}) });
  const rows = [], lines = [`🧾 <b>برای فعال‌سازی چک #${r.check.id}</b> این شرط‌ها را کامل کن:`, '━━━━━━━━━━━━━━━━'];
  for (const n of r.need) {
    if (n.k === 'join') { lines.push('📢 عضو کانال‌ها شو و «بررسی دوباره» را بزن.'); for (const ch of n.channels.filter(x => !x.joined)) if (ch.url) rows.push([{ text: `📢 ${String(ch.title).slice(0, 26)}`, url: ch.url, style: 'primary' }]); }
    else if (n.k === 'phone') { lines.push('📱 شمارهٔ خودت را با دکمهٔ «ارسال شماره» بفرست.'); await setState(uid, 'ck_phone', { id }, 900); await api.sendMessage({ chat_id: q.from.id, text: '📱 برای تأیید شماره روی دکمهٔ پایین بزن:', reply_markup: { keyboard: [[{ text: '📱 ارسال شماره', request_contact: true }]], resize_keyboard: true, one_time_keyboard: true } }); }
    else if (n.k === 'ip') { lines.push('🌐 این چک «کپچای IP» دارد (یک شبکه = یک حساب)؛ از داخل مینی‌اپ فعالش کن.'); if (MINI_APP_URL) rows.push([{ text: '📟 باز کردن مینی‌اپ', web_app: { url: MINI_APP_URL } }]); }
    else if (n.k === 'device') { lines.push('📟 این چک «یک‌بار برای هر دستگاه» است؛ از داخل مینی‌اپ فعالش کن.'); if (MINI_APP_URL) rows.push([{ text: '📟 باز کردن مینی‌اپ', web_app: { url: MINI_APP_URL } }]); }
    else if (n.k === 'captcha') { lines.push(`🧮 سؤال: <b>${esc(n.q)}</b>`); rows.push(n.opts.map(o => B(String(o), `ck:a:${id}:${ref || 0}:${o}`, 'primary'))); }
  }
  rows.push([B('🔄 بررسی دوباره', `ck:c:${id}:${ref || 0}`, 'success')], [B('⬅️ چک', `ck:v:${id}:${ref || 0}`)]);
  return show(q, lines.join('\n'), kb(rows));
}

// ───── ساخت مرحله‌ای ─────
const draftText = async (d, uid) => {
  const cur = d.cur, n = d.n, A = W.toUnits(cur, d.act) || 0, R = W.toUnits(cur, d.ref) || 0, total = n * (A + R), owner = String(uid) === String(FACTORY_OWNER_ID);
  const bal = await W.balance(uid, cur), disp = x => (cur === 'ton' ? x / W.NANO : x);
  return [`🧾 <b>چک جدید</b> (${cur === 'ton' ? 'تون' : 'استارز'})`, '━━━━━━━━━━━━━━━━', `👥 تعداد نفرات: <b>${n}</b>`, `🎁 جایزهٔ فعال‌سازی: <b>${money(cur, d.act)}</b>`, `👥 جایزهٔ دعوت: <b>${money(cur, d.ref)}</b>${Number(d.ref) ? '' : ' (بدون دعوت)'}`,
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
      case 'v': await ans(); await showCheck(q, Number(p[2]), Number(p[3] || 0), uid); return true;
      case 'c': await doClaim(q, Number(p[2]), Number(p[3] || 0), null); return true;
      case 'a': await doClaim(q, Number(p[2]), Number(p[3] || 0), p[4]); return true;
      case 'l': { await ans(); await html(uid, `🔗 <b>لینک دعوت تو برای چک #${p[2]}</b>\nهر کسی با این لینک چک را فعال کند، جایزهٔ دعوت به تو می‌رسد:\n${await botLink(p[2], uid)}`); return true; }
      case 'x': await ans(); await show(q, `🗑 چک #${p[2]} لغو شود؟ باقی‌ماندهٔ پول به کیف پولت برمی‌گردد.`, kb([[B('✅ بله، لغو', `ck:xy:${p[2]}`, 'danger'), B('نه', `ck:v:${p[2]}`)]])); return true;
      case 'xy': { try { const r = await cancelCheck(uid, Number(p[2])); await ans('لغو شد'); await show(q, `🗑 چک #${p[2]} لغو شد.${r.free ? '' : '\nبرگشت به کیف پول: ' + money(r.cur, r.cur === 'ton' ? r.back / W.NANO : r.back)}`, kb([[B('⬅️ چک‌ها', 'ck:menu')]])); } catch (e) { if (!(e instanceof CkErr)) throw e; await ans(e.message, true); } return true; }
      case 'new': await ans(); await show(q, '🧾 <b>ساخت چک</b>\nپول چک از کیف پول تو بلوکه می‌شود. ارز را انتخاب کن:', kb([[B('💎 تون', 'ck:nc:ton'), B('⭐ استارز', 'ck:nc:stars')], [B('⬅️ چک‌ها', 'ck:menu')]])); return true;
      case 'nc': { const cur = p[2] === 'stars' ? 'stars' : 'ton'; await setState(uid, 'ck_nums', { cur }, 1800); await ans(); await show(q, `🧾 سه عدد را در یک پیام بفرست (با فاصله):\n<b>تعداد نفرات ⎵ جایزهٔ فعال‌سازی ⎵ جایزهٔ دعوت</b>\n\nمثال: <code>${cur === 'ton' ? '100 0.01 0.03' : '100 1 3'}</code>\nجایزهٔ دعوت را ۰ بگذار تا فقط فعال‌سازی داشته باشد.`, kb([[B('❌ انصراف', 'ck:menu')]])); return true; }
      case 't': { const d = await loadDraft(uid); if (!d) { await ans('زمان ساخت تمام شد؛ دوباره شروع کن.', true); return true; } d[p[2]] = !d[p[2]]; await ans(); await showDraft(q, uid, d); return true; }
      case 'ch': { const d = await loadDraft(uid); if (!d) { await ans('زمان ساخت تمام شد.', true); return true; } await setState(uid, 'ck_chan', d, 1800); await ans(); await show(q, `📢 کانال‌ها را بفرست (هر کدام در یک خط، حداکثر ${MAX_CH}): @نام یا لینک t.me\nربات باید در همهٔ آن‌ها <b>ادمین</b> باشد.`, kb([[B('⬅️ بازگشت', 'ck:back')]])); return true; }
      case 'chx': { const d = await loadDraft(uid); if (!d) { await ans('زمان ساخت تمام شد.', true); return true; } d.channels = []; await ans('پاک شد'); await showDraft(q, uid, d); return true; }
      case 'back': { const s = await getState(uid); const d = s && (s.state === 'ck_draft' || s.state === 'ck_chan') ? s.data : null; await ans(); if (d) await showDraft(q, uid, d); else await menu(q, uid); return true; }
      case 'go': {
        const d = await loadDraft(uid); if (!d) { await ans('زمان ساخت تمام شد؛ دوباره شروع کن.', true); return true; }
        try {
          const { check, total } = await createCheck(uid, d); await clearState(uid); await ans('✅ ساخته شد');
          await show(q, `✅ <b>چک #${check.id} ساخته شد</b>\nمبلغ بلوکه‌شده: ${money(check.cur, check.cur === 'ton' ? total / W.NANO : total)}\n\nلینک چک (برای اشتراک):\n${await botLink(check.id, uid)}`, kb([[B('📋 چک‌های من', 'ck:mine')], [B('⬅️ چک‌ها', 'ck:menu')]]));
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
    const r = await getCheck(sp.id);
    if (!r) { await html(chat, '❗️ چک پیدا نشد.'); return true; }
    const c = view(r, from.id), rows = [];
    if (c.status === 'active' && c.left > 0 && !c.mine) rows.push([B(await hasClaimed(sp.id, from.id) ? '✅ فعال کرده‌ای' : '🎁 فعال‌سازی', `ck:c:${sp.id}:${sp.ref}`, 'success')]);
    rows.push([B('🧾 همهٔ چک‌ها', 'ck:menu')]);
    await html(chat, cardText(c), kb(rows)); return true;
  }
  const text = String(message.text || '').trim();
  if (message.contact) {
    const s = await getState(from.id); if (!s || s.state !== 'ck_phone') return false;
    if (Number(message.contact.user_id) !== Number(from.id)) { await html(chat, '❗️ فقط شمارهٔ خودت را بفرست (دکمهٔ «ارسال شماره»).'); return true; }
    await setPhone(from.id, message.contact.phone_number); await clearState(from.id);
    await api.sendMessage({ chat_id: chat, text: '✅ شمارهٔ تو ثبت شد؛ حالا دوباره دکمهٔ «فعال‌سازی» چک را بزن.', reply_markup: { remove_keyboard: true } }); return true;
  }
  if (!text || text.startsWith('/')) return false;
  const s = await getState(from.id); if (!s) return false;
  if (s.state === 'ck_nums') {
    const cur = s.data.cur, parts = text.split(/\s+/);
    const n = W.toUnits('stars', parts[0]), act = W.toUnits(cur, parts[1]), ref = W.toUnits(cur, parts[2] ?? '0');
    if (parts.length < 2 || !n || n > MAX_N || act === null || ref === null || act + ref <= 0) { await html(chat, `❗️ فرمت درست نیست. مثال: <code>${cur === 'ton' ? '100 0.01 0.03' : '100 1 3'}</code>\n(تعداد حداکثر ${MAX_N}؛ جایزهٔ فعال‌سازی و دعوت نباید هر دو صفر باشند.)`); return true; }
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
