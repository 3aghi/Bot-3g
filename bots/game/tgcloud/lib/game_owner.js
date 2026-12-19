// پنل مالک ربات بازی (هم‌تراز نسخهٔ پایتون): آمار، اقتصاد، جوین اجباری، پیام همگانی، بن، مدیران، پاک‌سازی.
// هر دکمه در متن بالای خودش توضیح دارد.
import { ownerId, all, get, run, now, esc, btn, kb, panel, tg, send, edit, answer, getS, putS, kvGet, kvSet, kvDel, toEn, isMember } from './kit.js';

const fa = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
const jget = async (k, d) => { try { const v = JSON.parse(await getS(k, '')); return v ?? d; } catch { return d; } };
// کلید → [برچسب، نام در D]
export const ECO = { start: 'هدیهٔ شروع', daily: 'پاداش روزانه', streak: 'افزودهٔ هر روز پشت‌سرهم', streakMax: 'سقف روزهای پشت‌سرهم', msgCd: 'فاصلهٔ امتیاز پیام (ثانیه)', perCoin: 'هر چند امتیاز = ۱ ارز', flipMax: 'سقف شرط شیرخط', flipPay: 'ضریب برد شیرخط (٪؛ ۱۹۰ = ۱٫۹ برابر)',
  duelMax: 'سقف شرط دوئل', duelFee: 'کارمزد دوئل (٪)', duelTtl: 'مهلت قبول دوئل (ثانیه)', raceCd: 'فاصلهٔ مسابقه در هر گروه (ثانیه)', racePrize: 'جایزهٔ مسابقهٔ سریع', lossCap: 'سقف باخت روزانه', giftMax: 'سقف مبلغ هدیه برای هر نفر', giftSlots: 'سقف نفرات هدیه' };
let eco = { t: 0 };
/** مقدارهای اقتصادی ذخیره‌شده را روی D اعمال می‌کند (کش ۱۵ ثانیه) */
export async function loadEco(D) {
  if (Date.now() - eco.t < 15000) return;
  eco.t = Date.now();
  for (const r of await all("SELECT key,value FROM settings WHERE key LIKE 'e\\_%' ESCAPE '\\'")) { const k = r.key.slice(2); if (k in ECO && Number.isFinite(Number(r.value))) D[k] = Number(r.value); }
}
export const isOwner = uid => Number(uid) === ownerId();
export const admins = () => jget('adm', []);
export const isBoss = async uid => isOwner(uid) || (await admins()).includes(Number(uid));
export async function banned(uid, chat) { const u = await jget('ban_u', []), g = await jget('ban_g', []); return u.includes(Number(uid)) || (chat != null && g.includes(Number(chat))); }

const B = (t, d, s = '', u) => btn(t, d, s, u);
const back = (to = 'o:home') => kb([B('🔙 پنل', to)]);

// ── جوین اجباری ──
export const joins = () => jget('joins', []);
/** null = عضو همهٔ کانال‌ها (یا چیزی ثبت نشده)؛ وگرنه [متن، کیبورد] */
export async function joinGate(uid, back_cb = 'm:chk') {
  const J = await joins(); if (!J.length) return null;
  if (await kvGet(`jok:${uid}`)) return null;
  const miss = [];
  for (const j of J) { const r = await isMember(j.chat, uid); if (r === false) miss.push(j); }
  if (!miss.length) { await kvSet(`jok:${uid}`, 1, 120); return null; }
  return [panel('🔒 عضویت لازم است', ['برای استفاده از ربات اول عضو این‌ها شو، بعد «✅ عضو شدم» را بزن:', ...miss.map(j => `• ${esc(j.title)}`)]), kb(...miss.map(j => [B(`📢 ${String(j.title).slice(0, 24)}`, '', 'success', j.url)]), [B('✅ عضو شدم', back_cb)])];
}
async function addJoin(text) {
  let t = String(text).trim().replace(/^https?:\/\/t\.me\//i, '').replace(/^@/, '').split(/[/?]/)[0];
  const chat_id = /^-?\d+$/.test(toEn(t)) ? Number(toEn(t)) : '@' + t, c = await tg('getChat', { chat_id });
  if (!c.ok) return { err: 'چت پیدا نشد یا ربات به آن دسترسی ندارد. ربات را ادمین کن و دوباره بفرست.' };
  const me = await tg('getMe', {}), cm = me.ok ? await tg('getChatMember', { chat_id: c.r.id, user_id: me.r.id }) : { ok: false };
  if (!cm.ok || !['administrator', 'creator'].includes(cm.r.status)) return { err: 'ربات باید در آن کانال/گروه ادمین باشد (برای چک‌کردن عضویت).' };
  let url = c.r.username ? `https://t.me/${c.r.username}` : (c.r.invite_link || ''); if (!url) { const l = await tg('exportChatInviteLink', { chat_id: c.r.id }); url = l.ok ? l.r : ''; }
  if (!url) return { err: 'لینکی برای این چت پیدا نشد؛ نام‌کاربری عمومی بده.' };
  const J = (await joins()).filter(x => x.chat !== c.r.id); J.push({ chat: c.r.id, title: String(c.r.title || t).slice(0, 40), url }); await putS('joins', JSON.stringify(J.slice(0, 5)));
  return { ok: c.r.title };
}

// ── صفحه‌ها ──
async function stats() {
  const n = async (q, p) => Number((await get(q, p)).n || 0), t = now() - 7 * 86400;
  return [panel('📊 آمار', [`👥 کاربران: <b>${fa(await n('SELECT COUNT(*) AS n FROM users'))}</b> (فعال ۷ روز: <b>${fa(await n('SELECT COUNT(DISTINCT uid) AS n FROM gstat WHERE last>:t', { t }))}</b>)`, `🏘 گروه‌ها: <b>${fa(await n('SELECT COUNT(*) AS n FROM groups'))}</b> (روشن: <b>${fa(await n('SELECT COUNT(*) AS n FROM groups WHERE off=0'))}</b>)`,
    `💰 مجموع ارز کاربران: <b>${fa(await n('SELECT COALESCE(SUM(coins),0) AS n FROM users'))}</b>`, `⭐️ مجموع امتیاز فعالیت: <b>${fa(await n('SELECT COALESCE(SUM(pts),0) AS n FROM users'))}</b>`, `🚫 بن‌شده‌ها: ${fa((await jget('ban_u', [])).length)} کاربر، ${fa((await jget('ban_g', [])).length)} گروه`]), back()];
}
async function ecoView(D, note = null) {
  const keys = Object.keys(ECO), rows = [];
  for (let i = 0; i < keys.length; i += 2) rows.push(keys.slice(i, i + 2).map(k => B(ECO[k].slice(0, 22), `o:ee:${k}`)));
  return [panel('💰 اقتصاد', [...(note ? [note, ''] : []), 'روی هر مورد بزن و عدد جدید را بفرست. این تنظیم‌ها روی همهٔ گروه‌ها اثر دارد.', '', ...keys.map(k => `• ${ECO[k]}: <b>${fa(D[k])}</b>`), '', 'ℹ️ ضریب برد شیرخط کمتر از ۲۰۰ بماند تا ربات همیشه به سود ارز داخلی نباشد.']), kb(...rows, [B('🔙 پنل', 'o:home')])];
}
async function joinView(note = null) {
  const J = await joins(), on = (await getS('off_join_groups', '')) !== '1';
  return [panel('🔒 جوین اجباری', [...(note ? [note, ''] : []), `کاربر برای استفاده از ربات (در پیوی، و در گروه‌ها اگر روشن باشد) باید عضو این‌ها باشد:`, ...(J.length ? J.map(j => `• ${esc(j.title)}`) : ['هنوز چیزی ثبت نشده.']), '', `اجرا در گروه‌ها: ${on ? '🟢 روشن' : '🔴 خاموش'}`, '',
    '<b>راهنمای دکمه‌ها</b>', '➕ <b>افزودن</b> — آدرس کانال/گروه (مثل @mychannel) را بفرست؛ ربات باید ادمین آن باشد (تا ۵ مورد).', '🗑 — حذف همان مورد.', '👥 <b>در گروه‌ها</b> — روشن: در گروه هم قبل از اجرای دستور بازی، عضویت چک می‌شود.']),
  kb(...J.map(j => [B(`🗑 ${String(j.title).slice(0, 26)}`, `o:jd:${j.chat}`, 'danger')]), [B('➕ افزودن', 'o:ja', 'success'), B(`👥 در گروه‌ها: ${on ? 'روشن' : 'خاموش'}`, 'o:jg')], [B('🔙 پنل', 'o:home')])];
}
async function banView(note = null) {
  const u = await jget('ban_u', []), g = await jget('ban_g', []);
  return [panel('🚫 بن', [...(note ? [note, ''] : []), 'کاربر یا گروه بن‌شده در بازی نادیده گرفته می‌شود و در رتبه‌ها نیست.', `کاربران: <b>${fa(u.length)}</b> · گروه‌ها: <b>${fa(g.length)}</b>`, '', '<b>راهنمای دکمه‌ها</b>', '🚫 <b>بن</b> — شناسهٔ عددی را بفرست.', '✖️ — آزادسازی همان مورد.']),
  kb([B('🚫 بن کاربر', 'o:bn:u'), B('🚫 بن گروه', 'o:bn:g')], ...u.slice(0, 6).map(x => [B(`✖️ کاربر ${x}`, `o:bu:u:${x}`)]), ...g.slice(0, 6).map(x => [B(`✖️ گروه ${x}`, `o:bu:g:${x}`)]), [B('🔙 پنل', 'o:home')])];
}
async function admView(note = null) {
  const a = await admins();
  return [panel('👥 مدیران ربات', [...(note ? [note, ''] : []), 'مدیر می‌تواند همین پنل را باز کند (به‌جز افزودن/حذف مدیر).', `تعداد: <b>${fa(a.length)}</b>`, '', '<b>راهنمای دکمه‌ها</b>', '➕ <b>افزودن</b> — شناسهٔ عددی تلگرام فرد را بفرست.', '✖️ — حذف همان مدیر.']),
  kb([B('➕ افزودن مدیر', 'o:ada', 'success')], ...a.slice(0, 8).map(x => [B(`✖️ ${x}`, `o:adr:${x}`)]), [B('🔙 پنل', 'o:home')])];
}
async function bcView(note = null) {
  const job = await jget('bc_job', null), n = Number((await get('SELECT COUNT(*) AS n FROM users')).n || 0);
  return [panel('📣 پیام همگانی', [...(note ? [note, ''] : []), ...(job ? [`⏳ در حال ارسال: ${fa(job.sent)} موفق، ${fa(job.fail)} ناموفق از ${fa(job.total)}`, ''] : []), `گیرنده‌ها: <b>${fa(n)}</b> کاربر (کسانی که ربات را باز نکرده‌اند ناموفق حساب می‌شوند).`, '',
    '<b>راهنمای دکمه‌ها</b>', '✍️ <b>نوشتن پیام</b> — متن را بفرست (HTML ساده مجاز)، بعد تأیید کن. ارسال دسته‌ای و آرام است (هر دقیقه حدود ۲۵ پیام).', ...(job ? ['⛔ <b>توقف</b> — بقیهٔ ارسال لغو می‌شود.'] : [])]),
  kb(...(job ? [[B('⛔ توقف ارسال', 'o:bcx', 'danger')]] : [[B('✍️ نوشتن پیام', 'o:bc1', 'success')]]), [B('🔙 پنل', 'o:home')])];
}
export async function bcTick() {
  const job = await jget('bc_job', null); if (!job) return;
  const N = 25, rows = await all('SELECT id FROM users WHERE id>:a ORDER BY id LIMIT :n', { a: job.after, n: N });
  for (const r of rows) { let x = await tg('sendMessage', { chat_id: r.id, text: job.text, parse_mode: 'HTML', disable_web_page_preview: true }); if (!x.ok && /parse|entit/i.test(x.err || '')) x = await tg('sendMessage', { chat_id: r.id, text: job.text }); x.ok ? job.sent++ : job.fail++; job.after = r.id; }
  if (rows.length < N) { await putS('bc_job', ''); await send(ownerId(), `📣 پیام همگانی تمام شد: ✅ ${fa(job.sent)} · ❌ ${fa(job.fail)}`); return; }
  await putS('bc_job', JSON.stringify(job));
}
async function purge() {
  const d = now() - 86400, r = { duels: 0, gifts: 0, stats: 0 };
  r.duels = (await all('DELETE FROM duels WHERE ts<:d RETURNING id', { d })).length;
  r.gifts = (await all('DELETE FROM gifts WHERE remaining<1 AND ts<:d RETURNING id', { d })).length;
  r.stats = (await all('DELETE FROM gstat WHERE last<:d RETURNING k', { d: now() - 30 * 86400 })).length;
  await run('DELETE FROM claims WHERE CAST(substr(k,1,instr(k,\':\')-1) AS INTEGER) NOT IN (SELECT id FROM gifts)');
  return [panel('🧹 پاک‌سازی', [`دوئل‌های قدیمی: ${fa(r.duels)}`, `هدیه‌های تمام‌شده: ${fa(r.gifts)}`, `آمار گروهی بیش از ۳۰ روز: ${fa(r.stats)}`]), back()];
}

// ── ورودی متنی مالک ──
const PROMPT = { ee: 'عدد جدید را بفرست (فقط عدد):', ban: 'شناسهٔ عددی را بفرست:', adm: 'شناسهٔ عددی تلگرام مدیر جدید را بفرست:', join: 'آدرس کانال/گروه را بفرست (مثل @mychannel). ربات باید ادمین آن باشد:', bc: 'متن پیام همگانی را بفرست:' };
export async function ownerInput(m, D) {
  const uid = m.from.id, st = await kvGet(`st:ow:${uid}`); if (!st || !(await isBoss(uid))) return false;
  const text = String(m.text || '').trim(), reply = async v => { const [t, k] = await v; await kvDel(`st:ow:${uid}`); await send(uid, t, k); return true; };
  const num = () => { const n = Number(toEn(text).replace(/[\s,٬]/g, '')); return Number.isSafeInteger(n) ? n : null; };
  if (st.s === 'ee') { const v = num(); if (v === null || v < 0 || v > 1e9) { await send(uid, 'عدد معتبر بفرست (۰ تا ۱٬۰۰۰٬۰۰۰٬۰۰۰).'); return true; } await putS(`e_${st.k}`, String(v)); D[st.k] = v; eco.t = 0; return reply(ecoView(D, `✅ «${ECO[st.k]}» = ${fa(v)}`)); }
  if (st.s === 'ban') { const v = num(); if (v === null || v === 0) { await send(uid, 'شناسهٔ عددی بفرست.'); return true; } if (isOwner(v)) { await send(uid, 'مالک را نمی‌شود بن کرد.'); return true; } const key = st.t === 'u' ? 'ban_u' : 'ban_g', a = await jget(key, []); if (!a.includes(v)) a.push(v); await putS(key, JSON.stringify(a)); return reply(banView('✅ بن شد.')); }
  if (st.s === 'adm') { if (!isOwner(uid)) return true; const v = num(); if (v === null || v <= 0) { await send(uid, 'شناسهٔ عددی مثبت بفرست.'); return true; } const a = await admins(); if (!a.includes(v)) a.push(v); await putS('adm', JSON.stringify(a.slice(0, 20))); return reply(admView('✅ اضافه شد.')); }
  if (st.s === 'join') { const r = await addJoin(text); if (r.err) { await send(uid, '❌ ' + r.err + '\nدوباره بفرست:'); return true; } return reply(joinView(`✅ «${esc(r.ok)}» اضافه شد.`)); }
  if (st.s === 'bc') { await kvSet(`st:ow:${uid}`, { s: 'bcc', text: text.slice(0, 3500) }, 900); const n = Number((await get('SELECT COUNT(*) AS n FROM users')).n || 0); await send(uid, panel('📣 تأیید پیام همگانی', [`گیرنده‌ها: <b>${fa(n)}</b>`, '', text.slice(0, 600)]), kb([B('✅ ارسال', 'o:bcy', 'success'), B('❌ انصراف', 'o:home', 'danger')])); return true; }
  return true;
}
const ask = async (q, st) => { await kvSet(`st:ow:${q.from.id}`, st, 900); await edit(q, PROMPT[st.s] || 'بفرست:', kb([B('❌ انصراف', 'o:home')])); };

/** دکمه‌های o:* غیر از خانه/واژه‌ها/کلیدها؛ true اگر رسیدگی شد */
export async function ownerCb(q, a, b, c, D) {
  const uid = q.from.id, show = async v => { const [t, k] = await v; await edit(q, t, k); return true; };
  switch (a) {
    case 'st': return show(stats());
    case 'eco': return show(ecoView(D));
    case 'ee': if (!(b in ECO)) return true; await ask(q, { s: 'ee', k: b }); return true;
    case 'jn': return show(joinView());
    case 'ja': await ask(q, { s: 'join' }); return true;
    case 'jd': await putS('joins', JSON.stringify((await joins()).filter(x => String(x.chat) !== String(b)))); return show(joinView('🗑 حذف شد.'));
    case 'jg': await putS('off_join_groups', (await getS('off_join_groups', '')) === '1' ? '' : '1'); return show(joinView('✅ ذخیره شد.'));
    case 'bc': return show(bcView());
    case 'bc1': await ask(q, { s: 'bc' }); return true;
    case 'bcy': { const st = await kvGet(`st:ow:${uid}`); if (!st || st.s !== 'bcc') return show(bcView('زمان تأیید گذشته؛ دوباره بنویس.')); if (await jget('bc_job', null)) return show(bcView('یک ارسال دیگر هنوز در جریان است.')); const n = Number((await get('SELECT COUNT(*) AS n FROM users')).n || 0); await putS('bc_job', JSON.stringify({ text: st.text, after: -(2 ** 52), sent: 0, fail: 0, total: n })); await kvDel(`st:ow:${uid}`); return show(bcView('✅ ارسال شروع شد.')); }
    case 'bcx': await putS('bc_job', ''); return show(bcView('⛔ متوقف شد.'));
    case 'ban': return show(banView());
    case 'bn': if (b === 'u' || b === 'g') await ask(q, { s: 'ban', t: b }); return true;
    case 'bu': { const key = b === 'u' ? 'ban_u' : 'ban_g'; await putS(key, JSON.stringify((await jget(key, [])).filter(x => String(x) !== String(c)))); return show(banView('✅ آزاد شد.')); }
    case 'adm': return isOwner(uid) ? show(admView()) : true;
    case 'ada': if (isOwner(uid)) await ask(q, { s: 'adm' }); return true;
    case 'adr': if (isOwner(uid)) { await putS('adm', JSON.stringify((await admins()).filter(x => String(x) !== String(b)))); return show(admView('✅ حذف شد.')); } return true;
    case 'pg': return show(purge());
    default: return false;
  }
}
export const homeGuide = ['', '<b>راهنمای دکمه‌ها</b>', '📊 <b>آمار</b> — کاربران، گروه‌ها، مجموع ارز.', '💰 <b>اقتصاد</b> — پاداش‌ها، سقف‌ها و ضریب‌ها (عددی).', '✏️ <b>دستورها</b> — واژهٔ فعال‌کنندهٔ دستورها، نام و نماد ارز.', '🔒 <b>جوین اجباری</b> — کانال‌هایی که کاربر باید عضوشان باشد.',
  '📣 <b>پیام همگانی</b> — برای همهٔ کاربران ربات.', '🚫 <b>بن</b> — کاربر یا گروه.', '👥 <b>مدیران</b> — (فقط مالک) افرادی که پنل را باز می‌کنند.', '🧹 <b>پاک‌سازی</b> — دوئل/هدیه/آمارِ قدیمی را پاک می‌کند.', '🟢/⚪️ — روشن یا خاموش کردن هر بازی.'];
export const extraRows = () => [[B('📊 آمار', 'o:st'), B('💰 اقتصاد', 'o:eco')], [B('🔒 جوین اجباری', 'o:jn'), B('📣 پیام همگانی', 'o:bc')], [B('🚫 بن', 'o:ban'), B('👥 مدیران', 'o:adm')], [B('🧹 پاک‌سازی', 'o:pg')]];
