// سرویس کمپین/قرعه (پورت app/service.py): شرکت، رفرال ضدتقلب، امتیاز، قرعهٔ commit–reveal، برنده/جایگزین، گزارش.
import { all, get, run, now, esc, getS, putS, ownerId } from './kit.js';
export { all, get, run, now, esc, getS, putS, ownerId };

export class AppErr extends Error { constructor(m) { super(m); this.fa = m; } }
export const PERMS = { create: 'ساخت و مدیریت کمپین', review: 'بررسی شرکت‌کنندگان', report: 'مشاهدهٔ گزارش', draw: 'انتخاب برنده' };
export const KINDS = { raffle: '🎟 قرعه‌کشی', skill: '🧠 مسابقهٔ مهارتی', answer: '✍️ چالش ارسال پاسخ', referral: '👥 کمپین معرفی دوستان', chat_active: '💬 چالش فعال‌ترین‌ها (چت گروه)', chat_lucky: '🍀 قرعهٔ خوش‌شانس (چت گروه)' };
export const CHAT_KINDS = ['chat_active', 'chat_lucky'], RANKED = ['referral', 'chat_active'];
export const STATUS_FA = { draft: 'پیش‌نویس', scheduled: 'زمان‌بندی‌شده', running: 'در جریان', paused: 'متوقف', ended: 'پایان‌یافته', cancelled: 'لغوشده' };
export const DEFS = {
  welcome: '🎉 به ربات مسابقه و قرعه‌کشی خوش آمدید!\nکمپین‌های فعال را ببینید و با پذیرش قوانین شرکت کنید.',
  default_rules: '۱) هر نفر فقط یک‌بار می‌تواند شرکت کند.\n۲) اطلاعات نادرست یا تقلب باعث حذف می‌شود.\n۳) تصمیم نهایی با برگزارکننده است.',
  result_template: '🏁 <b>نتیجهٔ {title}</b>\n\n{winners}\n\n👥 شرکت‌کنندهٔ واجد شرایط: {count}', join_button: '✅ شرکت در کمپین', auto_draw: '1', retention_days: '180', ref_cap_hour: '30'
};
export const clip = (s, n) => String(s ?? '').slice(0, n);
export const norm = s => String(s || '').trim().toLowerCase().replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/‌/g, ' ').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).split(/\s+/).filter(Boolean).join(' ');
export const csvSafe = v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return s.replace(/,/g, '،').replace(/\n/g, ' '); };

// ── SHA-256 خالص (برای commit–reveal؛ بدون وابستگی به crypto پلتفرم) ──
const K256 = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
export function sha256(str) {
  const bytes = []; for (const ch of unescape(encodeURIComponent(str))) bytes.push(ch.charCodeAt(0));
  const l = bytes.length; bytes.push(0x80); while (bytes.length % 64 !== 56) bytes.push(0);
  const hi = Math.floor(l * 8 / 0x100000000), lo = (l * 8) >>> 0; for (const v of [hi, lo]) bytes.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255);
  const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19], rr = (x, n) => (x >>> n) | (x << (32 - n));
  for (let i = 0; i < bytes.length; i += 64) {
    const w = new Array(64); for (let j = 0; j < 16; j++) w[j] = (bytes[i + 4 * j] << 24) | (bytes[i + 4 * j + 1] << 16) | (bytes[i + 4 * j + 2] << 8) | bytes[i + 4 * j + 3];
    for (let j = 16; j < 64; j++) { const s0 = rr(w[j - 15], 7) ^ rr(w[j - 15], 18) ^ (w[j - 15] >>> 3), s1 = rr(w[j - 2], 17) ^ rr(w[j - 2], 19) ^ (w[j - 2] >>> 10); w[j] = (w[j - 16] + s0 + w[j - 7] + s1) | 0; }
    let [a, b, c, d, e, f, g, h] = H;
    for (let j = 0; j < 64; j++) { const S1 = rr(e, 6) ^ rr(e, 11) ^ rr(e, 25), ch = (e & f) ^ (~e & g), t1 = (h + S1 + ch + K256[j] + w[j]) | 0, S0 = rr(a, 2) ^ rr(a, 13) ^ rr(a, 22), mj = (a & b) ^ (a & c) ^ (b & c), t2 = (S0 + mj) | 0; h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0; }
    H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0; H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
  }
  return H.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
}
export function randHex(n = 16) {
  const a = new Uint8Array(n); try { globalThis.crypto.getRandomValues(a); } catch { for (let i = 0; i < n; i++) a[i] = Math.floor(Math.random() * 256); }
  return [...a].map(x => x.toString(16).padStart(2, '0')).join('');
}
/** انتخاب قطعی و قابل بازتولید: seed=SHA256(secret|snapshot_hash)؛ کلید −ln(U)/w؛ کمترین‌ها برنده. */
export function fairPick(secret, snapHash, rows, n, weighted) {
  const seed = sha256(`${secret}|${snapHash}`), keyed = rows.map(r => { const u = (parseInt(sha256(`${seed}|${r.uid}`).slice(0, 13), 16) + 1) / (16 ** 13 + 1), w = weighted ? Math.max(1, r.tix) : 1; return [-Math.log(u) / w, r.uid, r]; });
  keyed.sort((a, b) => a[0] - b[0] || a[1] - b[1]); return keyed.slice(0, n).map(t => t[2]);
}

// ── تنظیمات / مجوز ──
export const G = async k => { const r = await get('SELECT value AS v FROM settings WHERE key=:k', { k }); return r ? r.v : DEFS[k] ?? ''; };
export async function setG(k, v, actor = 0) { if (!(k in DEFS)) throw new AppErr('تنظیم نامعتبر'); await run('INSERT INTO settings(key,value) VALUES(:k,:v) ON CONFLICT(key) DO UPDATE SET value=:v', { k, v: String(v) }); await audit(actor, 'setting', k, clip(v, 60)); }
export const audit = (actor, action, target = '', detail = '') => run('INSERT INTO audit(ts,actor,action,target,detail) VALUES(:t,:a,:b,:g,:d)', { t: now(), a: actor, b: action, g: String(target), d: clip(detail, 400) });
export async function perms(uid) { if (uid === ownerId()) return new Set([...Object.keys(PERMS), 'owner']); const r = await get('SELECT perms FROM admins WHERE uid=:u', { u: uid }); return new Set(r ? r.perms.split(',').filter(Boolean) : []); }
export const isStaff = async uid => (await perms(uid)).size > 0;
export async function need(uid, p) { if (!(await perms(uid)).has(p)) { await audit(uid, 'denied', p); throw new AppErr('⛔ دسترسی لازم را ندارید.'); } }
export async function adminSet(actor, uid, ps) { if (!(await perms(actor)).has('owner')) throw new AppErr('فقط مالک می‌تواند مدیر تعیین کند.'); if (uid === ownerId()) throw new AppErr('مالک را نمی‌توان تغییر داد.'); for (const p of ps) if (!(p in PERMS)) throw new AppErr('مجوز نامعتبر'); await run('INSERT INTO admins(uid,perms,added) VALUES(:u,:p,:t) ON CONFLICT(uid) DO UPDATE SET perms=:p', { u: uid, p: [...ps].sort().join(','), t: now() }); await audit(actor, 'admin_set', uid, [...ps].join(',')); }
export async function adminDel(actor, uid) { if (!(await perms(actor)).has('owner')) throw new AppErr('فقط مالک می‌تواند مدیر حذف کند.'); await run('DELETE FROM admins WHERE uid=:u', { u: uid }); await audit(actor, 'admin_del', uid); }

// ── چت‌ها ──
export const chatSeen = (id, title, type, username, botAdmin) => run('INSERT INTO chats(id,title,type,username,bot_admin,ts) VALUES(:i,:t,:y,:u,:b,:n) ON CONFLICT(id) DO UPDATE SET title=:t,type=:y,username=:u,bot_admin=:b,ts=:n', { i: id, t: clip(title, 80), y: type, u: username || '', b: botAdmin ? 1 : 0, n: now() });
export async function chatLink(actor, cid, on) { await need(actor, 'create'); const r = await get('SELECT * FROM chats WHERE id=:i', { i: cid }); if (!r) throw new AppErr('چت پیدا نشد؛ ربات را ابتدا به آن اضافه کنید.'); if (on && !r.bot_admin) throw new AppErr('ربات باید در آن چت ادمین باشد.'); await run('UPDATE chats SET linked=:l WHERE id=:i', { l: on ? 1 : 0, i: cid }); await audit(actor, 'chat_link', cid, String(on)); }
export const chats = (linkedOnly = false) => all(`SELECT * FROM chats ${linkedOnly ? 'WHERE linked=1 ' : ''}ORDER BY title`);

// ── کمپین ──
export async function campaign(id) { const r = await get('SELECT * FROM campaigns WHERE id=:i', { i: id }); if (!r) throw new AppErr('کمپین پیدا نشد.'); return r; }
export const campaigns = (statuses, limit = 50, offset = 0) => statuses ? all(`SELECT * FROM campaigns WHERE status IN (${statuses.map(s => `'${s}'`).join(',')}) ORDER BY id DESC LIMIT :l OFFSET :o`, { l: limit, o: offset }) : all('SELECT * FROM campaigns ORDER BY id DESC LIMIT :l OFFSET :o', { l: limit, o: offset });
export async function campaignCreate(actor, o) {
  await need(actor, 'create'); const title = clip((o.title || '').trim(), 100), kind = o.kind, t = now(), starts = o.starts || 0, ends = o.ends || 0, wn = o.winners_n ?? 1, cap = o.capacity || 0, rp = o.ref_points ?? 1;
  if (!title || !(kind in KINDS)) throw new AppErr('عنوان یا نوع کمپین نامعتبر است.');
  if (ends && ends <= Math.max(t, starts)) throw new AppErr('زمان پایان باید بعد از شروع/اکنون باشد.');
  if (!(wn >= 1 && wn <= 100) || !(cap >= 0 && cap <= 1e7) || !(rp >= 0 && rp <= 1000)) throw new AppErr('تعداد برنده/ظرفیت/امتیاز نامعتبر است.');
  if (kind === 'skill' && !((o.question || '').trim() && (o.answer_key || '').trim())) throw new AppErr('برای مسابقهٔ مهارتی سؤال و پاسخ درست لازم است.');
  if (CHAT_KINDS.includes(kind) && !o.chat_id) throw new AppErr('برای چالش چت، گروه را وصل کنید.');
  const rules = (o.rules || '').trim() || (await G('default_rules')), secret = randHex(16);
  const r = await all('INSERT INTO campaigns(title,descr,image,rules,kind,chat_id,req_chats,starts,ends,capacity,winners_n,prize,ref_points,question,answer_key,mode,include_admins,created_by,created,fair_secret,fair_commit) VALUES(:t,:d,:im,:ru,:k,:c,:rq,:s,:e,:cap,:w,:p,:rp,:q,:ak,:m,:ia,:cb,:cr,:fs,:fc) RETURNING id',
    { t: title, d: clip(o.descr, 2000), im: o.image || '', ru: clip(rules, 3000), k: kind, c: o.chat_id || 0, rq: (o.req_chats || []).map(Number).join(','), s: starts, e: ends, cap, w: wn, p: clip(o.prize, 500), rp, q: clip(o.question, 500), ak: norm(o.answer_key), m: o.mode || 'random', ia: o.include_admins ? 1 : 0, cb: actor, cr: t, fs: secret, fc: sha256(secret) });
  await audit(actor, 'campaign_create', r[0].id, `${kind}:${title}`); return r[0].id;
}
const EDITABLE = { title: 100, descr: 2000, image: 200, rules: 3000, prize: 500, question: 500 };
export async function campaignEdit(actor, cid, field, value) {
  await need(actor, 'create'); const c = await campaign(cid); if (['ended', 'cancelled'].includes(c.status)) throw new AppErr('کمپین پایان یافته و قابل ویرایش نیست.'); if (!(field in EDITABLE)) throw new AppErr('فیلد نامعتبر');
  value = clip(String(value).trim(), EDITABLE[field]); if (field === 'title' && !value) throw new AppErr('عنوان خالی نباشد.');
  await run(`UPDATE campaigns SET ${field}=:v WHERE id=:i`, { v: value, i: cid }); if (field === 'rules' && value !== c.rules) await run('UPDATE campaigns SET rules_ver=rules_ver+1 WHERE id=:i', { i: cid }); await audit(actor, 'campaign_edit', cid, field);
}
export async function setTimes(actor, cid, o) {
  await need(actor, 'create'); const c = await campaign(cid); if (['ended', 'cancelled'].includes(c.status)) throw new AppErr('کمپین پایان یافته و قابل ویرایش نیست.');
  const st = o.starts ?? c.starts, en = o.ends ?? c.ends, wn = o.winners_n ?? c.winners_n, cap = o.capacity ?? c.capacity;
  if (en && en <= Math.max(now(), st)) throw new AppErr('زمان پایان باید بعد از شروع/اکنون باشد.'); if (!(wn >= 1 && wn <= 100) || !(cap >= 0 && cap <= 1e7)) throw new AppErr('تعداد برنده/ظرفیت نامعتبر است.');
  await run('UPDATE campaigns SET starts=:s,ends=:e,winners_n=:w,capacity=:c WHERE id=:i', { s: st, e: en, w: wn, c: cap, i: cid }); await audit(actor, 'campaign_times', cid, `${st}-${en} w=${wn} cap=${cap}`);
}
const COND = ['need_premium', 'need_phone', 'need_captcha', 'ticket_mode'];
export async function setCond(actor, cid, field, v) { await need(actor, 'create'); const c = await campaign(cid); if (!COND.includes(field)) throw new AppErr('فیلد نامعتبر است.'); if (!['draft', 'scheduled'].includes(c.status)) throw new AppErr('شرط‌ها فقط پیش از شروع کمپین قابل تغییرند (برای منصفانه‌ماندن).'); await run(`UPDATE campaigns SET ${field}=:v WHERE id=:i`, { v: v ? 1 : 0, i: cid }); await audit(actor, 'set_cond', cid, `${field}=${v ? 1 : 0}`); }
export async function clone(actor, cid) {
  await need(actor, 'create'); const c = await campaign(cid);
  const n = await campaignCreate(actor, { title: clip(c.title + ' (کپی)', 100), kind: c.kind, descr: c.descr, rules: c.rules, image: c.image, chat_id: c.chat_id, req_chats: c.req_chats.split(',').filter(Boolean), capacity: c.capacity, winners_n: c.winners_n, prize: c.prize, ref_points: c.ref_points, question: c.question, answer_key: c.answer_key, mode: c.mode, include_admins: c.include_admins });
  await run('UPDATE campaigns SET need_premium=:a,need_phone=:b,need_captcha=:c,ticket_mode=:d WHERE id=:i', { a: c.need_premium, b: c.need_phone, c: c.need_captcha, d: c.ticket_mode, i: n }); await audit(actor, 'clone', cid, `new=${n}`); return n;
}
async function transition(actor, cid, allowed, status, action) {
  await need(actor, 'create'); const c = await campaign(cid); if (!allowed.includes(c.status)) throw new AppErr(`از وضعیت «${STATUS_FA[c.status]}» این کار ممکن نیست.`);
  const ended = ['ended', 'cancelled'].includes(status);
  if (!(await all(`UPDATE campaigns SET status=:s${ended ? ',ended_at=:t' : ''} WHERE id=:i AND status=:o RETURNING id`, { s: status, i: cid, o: c.status, ...(ended ? { t: now() } : {}) })).length) throw new AppErr('وضعیت همزمان تغییر کرد؛ دوباره تلاش کنید.');
  await audit(actor, action, cid, `${c.status}→${status}`);
}
export async function start(actor, cid) { const c = await campaign(cid), s = c.starts > now() ? 'scheduled' : 'running'; await transition(actor, cid, ['draft', 'paused'], s, 'campaign_start'); return s; }
export const pause = (a, id) => transition(a, id, ['running', 'scheduled'], 'paused', 'campaign_pause');
export const end = (a, id) => transition(a, id, ['running', 'paused', 'scheduled'], 'ended', 'campaign_end');
export const cancel = (a, id) => transition(a, id, ['draft', 'scheduled', 'running', 'paused'], 'cancelled', 'campaign_cancel');
/** زمان‌بندی (بدون cron: روی هر تعامل) → [['started'|'ended', cid]] */
export async function tick() {
  const t = now(), out = [];
  for (const r of await all("SELECT id FROM campaigns WHERE status='scheduled' AND starts<=:t", { t })) if ((await all("UPDATE campaigns SET status='running' WHERE id=:i AND status='scheduled' RETURNING id", { i: r.id })).length) { out.push(['started', r.id]); await audit(0, 'auto_start', r.id); }
  for (const r of await all("SELECT id FROM campaigns WHERE status='running' AND ends>0 AND ends<=:t", { t })) if ((await all("UPDATE campaigns SET status='ended',ended_at=:t WHERE id=:i AND status='running' RETURNING id", { t, i: r.id })).length) { out.push(['ended', r.id]); await audit(0, 'auto_end', r.id); }
  return out;
}
export const autodrawMark = async cid => (await all("INSERT OR IGNORE INTO settings(key,value) VALUES(:k,'1') RETURNING key", { k: `autodraw:${cid}` })).length === 1;
export const pendingAutoDraw = () => all("SELECT id FROM campaigns WHERE status='ended' AND kind<>'answer' AND ended_at>:c AND NOT EXISTS(SELECT 1 FROM draws d WHERE d.cid=campaigns.id AND d.active=1) AND NOT EXISTS(SELECT 1 FROM settings m WHERE m.key='autodraw:'||campaigns.id)", { c: now() - 7 * 86400 }).then(r => r.map(x => x.id));

// ── شرط‌های ورود ──
export async function phoneOk(uid) { const r = await get('SELECT phone_ok FROM vrf WHERE uid=:u', { u: uid }); return !!(r && r.phone_ok); }
export const setPhone = uid => run('INSERT INTO vrf(uid,phone_ok) VALUES(:u,1) ON CONFLICT(uid) DO UPDATE SET phone_ok=1', { u: uid });
export async function captchaOk(uid) { const r = await get('SELECT captcha_ts FROM vrf WHERE uid=:u', { u: uid }); return !!(r && now() - r.captcha_ts < 7 * 86400); }
export const setCaptcha = uid => run('INSERT INTO vrf(uid,captcha_ts) VALUES(:u,:t) ON CONFLICT(uid) DO UPDATE SET captcha_ts=:t', { u: uid, t: now() });

// ── مشارکت ──
export const runningChatCampaign = chat => get("SELECT * FROM campaigns WHERE chat_id=:c AND kind IN ('chat_active','chat_lucky') AND status='running' ORDER BY id DESC LIMIT 1", { c: chat });
/** ok | dup | full | closed | not_member | no_rules | not_started */
export async function join(cid, uid, name, { memberOk, rulesAck, inviter = 0 }) {
  const c = await campaign(cid), t = now();
  if (c.status === 'scheduled') return 'not_started'; if (c.status !== 'running' || (c.ends && t > c.ends)) return 'closed'; if (!rulesAck) return 'no_rules'; if (c.req_chats && memberOk !== true) return 'not_member';
  if (await get('SELECT 1 AS x FROM participants WHERE k=:k', { k: `${cid}:${uid}` })) return 'dup';
  // ظرفیت و یکتایی هر دو اتمیک: درج فقط اگر هنوز جا هست
  const ins = await all('INSERT INTO participants(k,cid,uid,name,joined,rules_ver) SELECT :k,:c,:u,:n,:t,:v WHERE (:cap=0 OR (SELECT COUNT(*) FROM participants WHERE cid=:c)<:cap) ON CONFLICT(k) DO NOTHING RETURNING k', { k: `${cid}:${uid}`, c: cid, u: uid, n: clip(name, 40), t, v: c.rules_ver, cap: c.capacity });
  if (!ins.length) return (await get('SELECT 1 AS x FROM participants WHERE k=:k', { k: `${cid}:${uid}` })) ? 'dup' : 'full';
  if (inviter && c.kind === 'referral') await referral(c, inviter, uid);
  return 'ok';
}
async function referral(c, inviter, invitee) {
  const cid = c.id, t = now(); if (inviter === invitee) return 'self';
  if (!(await get('SELECT 1 AS x FROM participants WHERE k=:k', { k: `${cid}:${inviter}` }))) return 'inviter_not_in';
  if (await get('SELECT 1 AS x FROM referrals WHERE k=:k', { k: `${cid}:${invitee}` })) return 'dup';
  let valid = 1, reason = '';
  if (await get('SELECT 1 AS x FROM referrals WHERE k=:k AND inviter=:i', { k: `${cid}:${inviter}`, i: invitee })) { valid = 0; reason = 'loop'; }
  else if (Number((await get('SELECT COUNT(*) AS n FROM referrals WHERE cid=:c AND inviter=:i AND ts>:t', { c: cid, i: inviter, t: t - 3600 })).n) >= (Number(await G('ref_cap_hour')) || 30)) { valid = 0; reason = 'rate'; }
  if (!(await all('INSERT OR IGNORE INTO referrals(k,cid,invitee,inviter,ts,valid,reason) VALUES(:k,:c,:e,:i,:t,:v,:r) RETURNING k', { k: `${cid}:${invitee}`, c: cid, e: invitee, i: inviter, t, v: valid, r: reason })).length) return 'dup';
  if (valid && c.ref_points) await addPoints(cid, inviter, c.ref_points, `referral:${invitee}`);
  if (valid && c.ticket_mode) await run('UPDATE participants SET tix=MIN(tix+1,1000) WHERE k=:k', { k: `${cid}:${inviter}` });
  return valid ? 'ok' : reason;
}
export async function addPoints(cid, uid, delta, reason, by = 0) {
  const t = now(); if ((await all('UPDATE participants SET points=points+:d,last_pt=:t WHERE k=:k RETURNING k', { d: delta, t, k: `${cid}:${uid}` })).length) await run('INSERT INTO point_log(cid,uid,delta,reason,by,ts) VALUES(:c,:u,:d,:r,:b,:t)', { c: cid, u: uid, d: delta, r: clip(reason, 120), b: by, t });
}
export async function adjustPoints(actor, cid, uid, delta, reason) { await need(actor, 'review'); if (!reason.trim()) throw new AppErr('دلیل تغییر امتیاز الزامی است.'); if (!(await get('SELECT 1 AS x FROM participants WHERE k=:k', { k: `${cid}:${uid}` }))) throw new AppErr('شرکت‌کننده پیدا نشد.'); await addPoints(cid, uid, delta, 'manual:' + reason, actor); await audit(actor, 'points_adjust', `${cid}:${uid}`, `${delta} ${reason}`); }
export async function flag(actor, cid, uid, on, reason = '') { await need(actor, 'review'); if (!(await all('UPDATE participants SET flag=:f WHERE k=:k RETURNING k', { f: on ? 1 : 0, k: `${cid}:${uid}` })).length) throw new AppErr('شرکت‌کننده پیدا نشد.'); await audit(actor, on ? 'flag' : 'unflag', `${cid}:${uid}`, reason); }
export async function setReferralValid(actor, cid, invitee, valid) {
  await need(actor, 'review'); const r = await get('SELECT * FROM referrals WHERE k=:k', { k: `${cid}:${invitee}` }); if (!r) throw new AppErr('دعوت پیدا نشد.'); if (!!r.valid === valid) return;
  await run("UPDATE referrals SET valid=:v,reason='manual' WHERE k=:k", { v: valid ? 1 : 0, k: `${cid}:${invitee}` }); const pts = (await campaign(cid)).ref_points; if (pts) await addPoints(cid, r.inviter, valid ? pts : -pts, `referral_review:${invitee}`, actor); await audit(actor, 'referral_review', `${cid}:${invitee}`, String(valid));
}
export async function submitAnswer(cid, uid, text) {
  const c = await campaign(cid); if (c.status !== 'running' || (c.ends && now() > c.ends)) return 'closed';
  const p = await get('SELECT * FROM participants WHERE k=:k', { k: `${cid}:${uid}` }); if (!p) return 'not_joined'; if (p.tries >= 1) return 'already'; const t = now();
  if (c.kind === 'skill') { const ok = norm(text) === c.answer_key; await run('UPDATE participants SET tries=1,ans=:a,ans_ts=:t,ans_ok=:o WHERE k=:k AND tries=0', { a: clip(text, 200), t, o: ok ? 1 : 0, k: `${cid}:${uid}` }); return ok ? 'correct' : 'wrong'; }
  if (c.kind === 'answer') { await run('UPDATE participants SET tries=1,ans=:a,ans_ts=:t WHERE k=:k AND tries=0', { a: clip(text, 500), t, k: `${cid}:${uid}` }); return 'saved'; }
  return 'unsupported';
}
export async function review(actor, cid, uid, ok) { await need(actor, 'review'); if (!(await all("UPDATE participants SET review=:r WHERE k=:k AND ans<>'' RETURNING k", { r: ok ? 1 : 2, k: `${cid}:${uid}` })).length) throw new AppErr('پاسخی برای بررسی نیست.'); await audit(actor, 'answer_review', `${cid}:${uid}`, String(ok)); }
export const pendingReviews = (cid, limit = 10) => all("SELECT uid,name,ans FROM participants WHERE cid=:c AND ans<>'' AND review=0 ORDER BY ans_ts LIMIT :l", { c: cid, l: limit });
/** شمارش پیام چالش گروه؛ یک UPDATE اتمیک با کول‌داون ۳ ثانیه (بدون RAM). */
export async function chatMessage(chat, uid, name, isAdminUser) {
  const c = await runningChatCampaign(chat), t = now(); if (!c || (c.ends && t > c.ends) || (isAdminUser && !c.include_admins)) return false;
  await run('INSERT OR IGNORE INTO participants(k,cid,uid,name,joined,rules_ver,last_pt) VALUES(:k,:c,:u,:n,:t,:v,0)', { k: `${c.id}:${uid}`, c: c.id, u: uid, n: clip(name, 40), t, v: c.rules_ver });
  return (await all('UPDATE participants SET points=points+1,last_pt=:t,name=:n WHERE k=:k AND last_pt<=:cd RETURNING k', { t, n: clip(name, 40), k: `${c.id}:${uid}`, cd: t - 3 })).length === 1;
}

// ── رتبه / واجدین / قرعه ──
export const leaderboard = (cid, limit = 15) => all('SELECT uid,name,points FROM participants WHERE cid=:c AND flag=0 ORDER BY points DESC,last_pt ASC,uid LIMIT :l', { c: cid, l: limit });
async function eligible(c, exclude = []) {
  let q = 'SELECT * FROM participants WHERE cid=:c AND flag=0'; if (c.kind === 'skill') q += ' AND ans_ok=1'; else if (c.kind === 'answer') q += ' AND review=1'; else if (['referral', 'chat_active', 'chat_lucky'].includes(c.kind)) q += ' AND points>0';
  const ex = new Set(exclude); return (await all(q + ' ORDER BY uid', { c: c.id })).filter(r => !ex.has(r.uid));
}
function order(c, rows) {
  if (RANKED.includes(c.kind)) return [...rows].sort((a, b) => b.points - a.points || a.last_pt - b.last_pt || a.uid - b.uid);
  if (c.kind === 'skill' && c.mode === 'fast') return [...rows].sort((a, b) => a.ans_ts - b.ans_ts || a.uid - b.uid);
  return null;
}
export async function draw(actor, cid, exclude = []) {
  await need(actor, 'draw'); let c = await campaign(cid);
  if (c.status === 'running') { if (!(await perms(actor)).has('create')) throw new AppErr('ابتدا کمپین باید پایان یابد.'); await end(actor, cid); c = await campaign(cid); }
  if (c.status !== 'ended') throw new AppErr('قرعه‌کشی فقط برای کمپین پایان‌یافته ممکن است.');
  if (await get('SELECT 1 AS x FROM draws WHERE cid=:c AND active=1', { c: cid })) throw new AppErr('برای این کمپین قبلاً برنده انتخاب شده است؛ برای تغییر از «جایگزین» استفاده کنید.');
  const rows = await eligible(c, exclude), ord = order(c, rows), n = Math.min(c.winners_n, rows.length), snapshot = rows.map(r => r.uid).join(','), shash = sha256(`${cid}|${c.rules_ver}|${snapshot}`);
  const chosen = ord ? ord.slice(0, n) : fairPick(c.fair_secret, shash, rows, n, !!c.ticket_mode), method = ord ? (c.kind === 'skill' ? 'fastest' : 'rank') : 'commit-reveal(SHA-256)', t = now();
  const d = await all('INSERT INTO draws(cid,ts,by,method,rules_ver,eligible,snapshot,snapshot_hash) SELECT :c,:t,:b,:m,:v,:e,:s,:h WHERE NOT EXISTS(SELECT 1 FROM draws WHERE cid=:c AND active=1) RETURNING id', { c: cid, t, b: actor, m: method, v: c.rules_ver, e: rows.length, s: snapshot, h: shash });
  if (!d.length) throw new AppErr('قبلاً انتخاب شده است.');
  for (const [i, r] of chosen.entries()) await run('INSERT INTO winners(draw_id,cid,uid,name,rank,ts) VALUES(:d,:c,:u,:n,:r,:t)', { d: d[0].id, c: cid, u: r.uid, n: r.name, r: i + 1, t });
  await audit(actor, 'draw', cid, `draw=${d[0].id} eligible=${rows.length} hash=${shash.slice(0, 12)}`);
  return { draw_id: d[0].id, winners: chosen.map((r, i) => ({ uid: r.uid, name: r.name, rank: i + 1 })), eligible: rows.length, snapshot_hash: shash, method };
}
export const winners = (cid, hist = false) => all(`SELECT w.* FROM winners w JOIN draws d ON d.id=w.draw_id WHERE w.cid=:c AND d.active=1 ${hist ? '' : "AND w.status='winner' "}ORDER BY w.rank,w.id`, { c: cid });
export async function replaceWinner(actor, cid, uid, reason) {
  await need(actor, 'draw'); if (!reason.trim()) throw new AppErr('دلیل جایگزینی الزامی است.');
  const d = await get('SELECT * FROM draws WHERE cid=:c AND active=1', { c: cid }), w = d && await get("SELECT * FROM winners WHERE draw_id=:d AND uid=:u AND status='winner'", { d: d.id, u: uid }); if (!w) throw new AppErr('این کاربر برندهٔ فعال نیست.');
  const c = await campaign(cid), used = new Set((await all('SELECT uid FROM winners WHERE draw_id=:d', { d: d.id })).map(r => r.uid)), rows = (await eligible(c)).filter(r => !used.has(r.uid));
  await run("UPDATE winners SET status='replaced',reason=:r WHERE id=:i", { r: clip(reason, 200), i: w.id });
  if (!rows.length) { await audit(actor, 'winner_replace', `${cid}:${uid}`, 'no replacement: ' + reason); return { replaced: uid, new: null }; }
  const ord = order(c, rows), nw = ord ? ord[0] : fairPick(c.fair_secret, sha256(`${d.snapshot_hash}|replace|${uid}|${used.size}`), rows, 1, !!c.ticket_mode)[0];
  await run('INSERT INTO winners(draw_id,cid,uid,name,rank,ts,reason) VALUES(:d,:c,:u,:n,:r,:t,:x)', { d: d.id, c: cid, u: nw.uid, n: nw.name, r: w.rank, t: now(), x: 'جایگزین ' + uid });
  await audit(actor, 'winner_replace', `${cid}:${uid}`, `new=${nw.uid} ${reason}`); return { replaced: uid, new: { uid: nw.uid, name: nw.name, rank: w.rank } };
}
export function fairText(c, d) {
  if (!c.fair_commit) return 'این کمپین قبل از فعال‌شدن قرعهٔ قابل راستی‌آزمایی ساخته شده است.';
  const lines = [`🔐 تعهد (commit) قبل از شروع: <code>${c.fair_commit}</code>`];
  if (d && d.method.startsWith('commit-reveal')) lines.push(`🔓 راز (reveal): <code>${c.fair_secret}</code>`, `📸 snapshot_hash: <code>${d.snapshot_hash}</code>`, 'بازبینی: ۱) SHA-256(راز) باید با تعهد برابر باشد. ۲) seed = SHA-256(«راز|snapshot_hash»). ۳) برای هر شرکت‌کننده U = (۱۳ رقم هگز اول SHA-256(«seed|uid») + 1) ÷ (16^13 + 1)؛ کلید = −ln(U) ÷ تعداد بلیت‌ها (بدون بلیت = ۱). ۴) کمترین کلیدها برنده‌اند (تساوی: uid کوچک‌تر).', '⚠️ این روش ثابت می‌کند راز پیش از قرعه ثابت بوده و انتخاب بعد از آن قابل بازتولید است؛ چون راز نزد برگزارکننده بوده، منبع تصادفی بیرونی نیست.');
  else lines.push('راز پس از انجام قرعه فاش می‌شود.');
  return lines.join('\n');
}
export async function report(actor, cid) {
  await need(actor, 'report'); const c = await campaign(cid), n = async (q, p = { c: cid }) => Number((await get(q, p)).n || 0);
  return { campaign: c, participants: await n('SELECT COUNT(*) AS n FROM participants WHERE cid=:c'), flagged: await n('SELECT COUNT(*) AS n FROM participants WHERE cid=:c AND flag=1'), valid_refs: await n('SELECT COUNT(*) AS n FROM referrals WHERE cid=:c AND valid=1'), invalid_refs: await n('SELECT COUNT(*) AS n FROM referrals WHERE cid=:c AND valid=0'),
    pending_answers: c.kind === 'answer' ? await n("SELECT COUNT(*) AS n FROM participants WHERE cid=:c AND ans<>'' AND review=0") : 0, eligible: (await eligible(c)).length, draws: await n('SELECT COUNT(*) AS n FROM draws WHERE cid=:c') };
}
export async function referralStats(actor, cid, limit = 10) { await need(actor, 'report'); return [await all('SELECT inviter,SUM(valid) AS ok,COUNT(*)-SUM(valid) AS bad FROM referrals WHERE cid=:c GROUP BY inviter ORDER BY ok DESC LIMIT :l', { c: cid, l: limit }), await all('SELECT invitee,inviter,reason FROM referrals WHERE cid=:c AND valid=0 ORDER BY ts DESC LIMIT 10', { c: cid })]; }
export async function exportCsv(actor, cid) { await need(actor, 'report'); await campaign(cid); const rows = await all('SELECT uid,name,joined,points,flag,ans_ok,review FROM participants WHERE cid=:c ORDER BY points DESC,uid', { c: cid }); await audit(actor, 'csv_export', cid, `${rows.length} rows`); return ['uid,name,joined,points,flagged,answer_ok,review', ...rows.map(r => [r.uid, r.name, r.joined, r.points, r.flag, r.ans_ok, r.review].map(csvSafe).join(','))].join('\n'); }
export async function drawAuditText(actor, cid) { await need(actor, 'report'); const d = await get('SELECT * FROM draws WHERE cid=:c AND active=1', { c: cid }); if (!d) throw new AppErr('برای این کمپین قرعه‌کشی انجام نشده.'); return `کمپین ${cid} | زمان (epoch): ${d.ts} | روش: ${d.method} | نسخهٔ قوانین: ${d.rules_ver}\nتعداد واجد شرایط: ${d.eligible}\nsnapshot_hash(SHA-256 از «cid|rules_ver|فهرست uid مرتب»): ${d.snapshot_hash}\nبازبینی: فهرست uidهای snapshot را مرتب‌شده با کاما بنویسید و hash را دوباره حساب کنید.`; }
export async function snapshotOk(cid) { const d = await get('SELECT * FROM draws WHERE cid=:c AND active=1', { c: cid }); return !!d && sha256(`${cid}|${d.rules_ver}|${d.snapshot}`) === d.snapshot_hash; }
export async function deleteUserData(uid) {
  const n = async q => { const r = await all(q + ' RETURNING 1 AS x', { u: uid }); return r.length; };
  const r = { participants: await n('DELETE FROM participants WHERE uid=:u'), referrals: await n('DELETE FROM referrals WHERE invitee=:u OR inviter=:u'), points: await n('DELETE FROM point_log WHERE uid=:u'), verify: await n('DELETE FROM vrf WHERE uid=:u'), winners: await n("UPDATE winners SET name='' WHERE uid=:u") };
  await audit(uid, 'user_data_deleted', uid); return r;
}
export async function purgeOld() {
  const days = Number(await G('retention_days')) || 180, cut = now() - days * 86400;
  const ids = (await all("SELECT id FROM campaigns WHERE status IN ('ended','cancelled') AND ended_at>0 AND ended_at<:c", { c: cut })).map(r => r.id);
  for (const id of ids) { for (const t of ['participants', 'referrals', 'point_log']) await run(`DELETE FROM ${t} WHERE cid=:c`, { c: id }); await run("UPDATE draws SET snapshot='' WHERE cid=:c", { c: id }); }
  await run('DELETE FROM audit WHERE ts<:t', { t: now() - 2 * days * 86400 }); return ids.length;
}
