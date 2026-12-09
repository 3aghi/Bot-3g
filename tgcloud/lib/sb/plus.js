// ابزارهای بیشتر سلف کارخانه (دست‌نویس؛ توسط مولد تولید نمی‌شود).
// روی همان مدل Business بدون ورود به اکانت: ضدحذف/ضدویرایش، خوش‌آمد اولین پیام، منشی زمان‌دار،
// متن‌های آماده، بی‌صدا کردن مخاطب، هشدار کلمه، آمار، و دستورهای سریع داخل چت (ساعت/تاریخ/سکه/عدد/انتخاب).
// محدودیت صادقانه: سرور تلگرام تایمر ندارد → ساعت زنده در نام اکانت ممکن نیست؛ واکنش (ریکشن) هم از Business API ممکن نیست.
import { all, get, run, now, esc, btn, kb, panel, tg, send, edit, answer, kvGet, kvSet, kvDel, toEn, getS, putS, withClose } from './kit.js';
import { allowed, tierOf, sbMessage, sbHome } from './engine.js';
import { touchStatus, anyOn, clockCallback, setEmojis } from './clock.js';
import { clockView } from './clock.js';
import { hasPrefix, asOn, asToggle, assistBusiness, managedReply, assistPm, memAdd } from './assist.js';
import { aiFriendActive, aiFriendOn } from './ai_self.js';
import { smartCallback, ownerSmart, ownerPassive, onIncoming, pmSmart, isSmartCmd } from './smart.js';
import { inboxOut } from './store.js';
import { ownerId } from './kit.js';
import { fill, tehran, clockStr, dateStr, faNum, DAY_NAMES } from './vars.js';

const LIM = {
  log: { normal: 100, pro: 300, promax: 1000, vip: 3000 },
  snip: { normal: 5, pro: 15, promax: 40, vip: 100 },
  alert: { normal: 3, pro: 8, promax: 20, vip: 50 },
};
const CAP = { normal: 30, pro: 50, promax: 200, vip: 1e9 };
const GAP = 6 * 3600;
const lim = async (k, uid) => LIM[k][await tierOf(uid)] || LIM[k].normal;
const bySelf = conn => get('SELECT * FROM sb_selfs WHERE conn=:c', { c: conn });
const rightsOf = s => { try { return JSON.parse(s.rights || '{}'); } catch { return {}; } };
const getP = async uid => (await get('SELECT * FROM sb_plus WHERE uid=:u', { u: uid })) || { uid, anti: 0, welcome_on: 0, welcome: '', sched_on: 0, sched_from: 22, sched_to: 8, sched_text: '', alerts: '[]' };
async function setP(uid, col, v) { // col فقط از ثابت‌های همین فایل
  await run('INSERT OR IGNORE INTO sb_plus(uid) VALUES(:u)', { u: uid });
  await run(`UPDATE sb_plus SET ${col}=:v WHERE uid=:u`, { v, u: uid });
}
const alertsOf = p => { try { const a = JSON.parse(p.alerts || '[]'); return Array.isArray(a) ? a.map(String) : []; } catch { return []; } };
const hourNow = () => tehran().getUTCHours();
export const inWindow = (h, from, to) => (from === to ? true : from < to ? h >= from && h < to : h >= from || h < to);
const dayKey = () => Math.floor((now() + 12600) / 86400);

// سقف پاسخ ساعتی مثل موتور (همان ستون‌ها)
async function cap(s) {
  const h = Math.floor(now() / 3600);
  if (s.hour !== h) { await run('UPDATE sb_selfs SET hour=:h,sent=1 WHERE uid=:u', { h, u: s.uid }); return true; }
  const r = await all('UPDATE sb_selfs SET sent=sent+1 WHERE uid=:u AND sent<:cap RETURNING sent', { u: s.uid, cap: CAP[await tierOf(s.uid)] || 30 });
  return r.length === 1;
}
const reply = (s, msg, text) => tg('sendMessage', { business_connection_id: s.conn, chat_id: msg.chat.id, text: fill(text, msg), reply_parameters: { message_id: msg.message_id } });
const nameOf = m => [m?.from?.first_name, m?.from?.last_name].filter(Boolean).join(' ') || String(m?.from?.id || '');

// ───── ثبت پیام‌های دریافتی: لاگ ضدحذف، آمار، مخاطب ─────
async function track(s, p, msg) {
  const chat = msg.chat.id, t = now();
  const k = `${s.uid}:${chat}`;
  const row = await all('INSERT INTO sb_peers(k,uid,chat,name,first_ts,last_ts,n) VALUES(:k,:u,:c,:nm,:t,:t,1) ON CONFLICT(k) DO UPDATE SET last_ts=:t,n=n+1,name=:nm RETURNING n,mute', { k, u: s.uid, c: chat, nm: nameOf(msg).slice(0, 80), t });
  const un = msg.chat.username || msg.from.username;
  if (un && (!row[0] || row[0].n <= 3 || row[0].n % 25 === 0)) await run('INSERT INTO sb_pu(k,uname,ts) VALUES(:k,:u,:t) ON CONFLICT(k) DO UPDATE SET uname=:u,ts=:t', { k, u: un, t });
  await run('INSERT INTO sb_stat(k,n) VALUES(:k,1) ON CONFLICT(k) DO UPDATE SET n=n+1', { k: `${s.uid}:${dayKey()}` });
  if (p.anti) {
    const text = String(msg.text || msg.caption || '').slice(0, 1500) || (msg.photo ? '[عکس]' : msg.voice ? '[ویس]' : msg.video ? '[ویدیو]' : msg.sticker ? '[استیکر]' : msg.document ? '[فایل]' : '[پیام]');
    await run('INSERT INTO sb_log(uid,chat,mid,who,name,text,ts) VALUES(:u,:c,:m,:w,:nm,:tx,:t)', { u: s.uid, c: chat, m: msg.message_id, w: msg.from.id, nm: nameOf(msg).slice(0, 80), tx: text, t });
    if (Math.random() < 0.1) { // هرس کم‌هزینه: فقط قدیمی‌های بیش از سقف پلن
      const keep = await lim('log', s.uid);
      await run('DELETE FROM sb_log WHERE uid=:u AND id<=COALESCE((SELECT id FROM sb_log WHERE uid=:u ORDER BY id DESC LIMIT 1 OFFSET :k),0)', { u: s.uid, k: keep });
    }
  }
  return row[0] || { n: 1, mute: 0 };
}

const kindTxt = m => String(m.text || m.caption || '').trim() || (m.sticker ? `[استیکر ${m.sticker.emoji || ''}]` : m.animation ? '[گیف]' : m.photo ? '[عکس]' : m.voice ? '[ویس]' : m.video ? '[ویدیو]' : m.video_note ? '[ویدیوپیام]' : m.document ? '[فایل]' : '');
const openPanel = uid => sbMessage({ chat: { id: uid, type: 'private' }, from: { id: uid }, text: '/self' });
/** «پنل» داخل گروهی که ربات در آن هست (Privacy Mode خاموش، یا /self@ربات): پنل کامل همان‌جا؛ فقط صاحب سلف می‌تواند کلیک کند. */
export async function plusGroupPanel(m) {
  const t = String(m?.text || '').trim();
  if (!m?.from || !/^(پنل|panel|\/self(@\w+)?|\/panel(@\w+)?)$/i.test(t)) return false;
  if (!await get('SELECT uid FROM sb_selfs WHERE uid=:u', { u: m.from.id }) || !await allowed(m.from.id)) return false;
  const [pt, pk] = await sbHome(m.from.id);
  await tg('sendMessage', { chat_id: m.chat.id, text: pt, parse_mode: 'HTML', disable_web_page_preview: true, reply_markup: withClose(pk), reply_parameters: { message_id: m.message_id } });
  return true;
}

export async function plusBusinessMessage(msg) {
  if (!msg?.business_connection_id || !msg.from) return false;
  const s = await bySelf(msg.business_connection_id);
  if (!s || !await allowed(s.uid)) return false;
  if (msg.sender_business_bot) { try { await memAdd(s.uid, msg.chat.id, 1, kindTxt(msg)); await inboxOut(s.uid, msg.chat.id); } catch {} return false; } // پاسخ‌های خود ربات هم در حافظه (به‌عنوان «من»)
  const rights = rightsOf(s);
  try { await memAdd(s.uid, msg.chat.id, msg.from.id === s.uid, kindTxt(msg)); } catch {}
  if (msg.from.id === s.uid) {
    const tx = String(msg.text || '').trim();
    if (tx === 'پنل' || tx === 'panel') { // «پنل» در هر چت اکانت → پنل کامل سلف همان‌جا (با دکمهٔ بستن)؛ اگر تلگرام نپذیرفت در پیوی ربات
      await tg('deleteBusinessMessages', { business_connection_id: s.conn, message_ids: [msg.message_id] });
      const [pt, pk] = await sbHome(s.uid);
      const r = await tg('sendMessage', { business_connection_id: s.conn, chat_id: msg.chat.id, text: pt, parse_mode: 'HTML', disable_web_page_preview: true, reply_markup: withClose(pk) });
      if (!r.ok) await openPanel(s.uid);
      return true;
    }
    try { await touchStatus(s, true); } catch {}
    if (!s.enabled) return false;
    if (await asOn(s.uid) && await assistBusiness(s, msg)) return true;
    try { if (await ownerSmart(s, msg)) return true; } catch (e) { console.error('sb smart cmd', e?.message || e); }
    if (rights.can_reply && await ownerCmd(s, msg)) return true;
    try { await ownerPassive(s, msg); } catch (e) { console.error('sb passive', e?.message || e); }
    return false;
  }
  if (msg.from.is_bot || !s.enabled) return false;
  const p = await getP(s.uid), peer = await track(s, p, msg);
  try { await touchStatus(s, false); } catch {}
  try { await onIncoming(s, msg); } catch (e) { console.error('sb incoming', e?.message || e); }
  const body = String(msg.text || msg.caption || '').toLowerCase();
  const hits = body ? alertsOf(p).filter(w => body.includes(w.toLowerCase())) : [];
  if (hits.length) await send(s.uid, `🔔 <b>هشدار کلمه</b>\n👤 ${esc(nameOf(msg))}\n🔎 ${esc(hits.join('، '))}\n💬 ${esc(String(msg.text || msg.caption).slice(0, 400))}`);
  if (peer.mute) return true; // بی‌صدا: هیچ پاسخ خودکاری برای این مخاطب
  if (!rights.can_reply || msg.chat.type !== 'private') return false;
  if (await asOn(s.uid) && await managedReply(s, msg)) return true; // مالک مدیریت این گفتگو را به دستیار سپرده
  if (peer.n === 1 && p.welcome_on && p.welcome && await cap(s)) { await reply(s, msg, p.welcome); return false; }
  if (p.sched_on && p.sched_text && inWindow(hourNow(), p.sched_from, p.sched_to)) {
    const k = `sx:${s.uid}:${msg.chat.id}`;
    const hit = await all('INSERT INTO sb_away(k,ts) VALUES(:k,:t) ON CONFLICT(k) DO UPDATE SET ts=:t WHERE sb_away.ts<:cut RETURNING k', { k, t: now(), cut: now() - GAP });
    if (hit.length && await cap(s)) await reply(s, msg, p.sched_text);
  }
  return false;
}

// ───── ضدویرایش / ضدحذف ─────
export async function plusEdited(msg) {
  if (!msg?.business_connection_id || !msg.from || msg.sender_business_bot) return;
  const s = await bySelf(msg.business_connection_id);
  if (!s || msg.from.id === s.uid || !await allowed(s.uid)) return;
  const p = await getP(s.uid); if (!p.anti) return;
  const text = String(msg.text || msg.caption || '').slice(0, 1500);
  const old = await get('SELECT id,text FROM sb_log WHERE uid=:u AND chat=:c AND mid=:m ORDER BY id DESC LIMIT 1', { u: s.uid, c: msg.chat.id, m: msg.message_id });
  if (old && old.text !== text) {
    await send(s.uid, `✏️ <b>پیام ویرایش شد</b>\n👤 ${esc(nameOf(msg))}\n❌ قبل: ${esc(old.text.slice(0, 600))}\n✅ بعد: ${esc(text.slice(0, 600))}`);
    await run('UPDATE sb_log SET text=:t WHERE id=:i', { t: text, i: old.id });
  } else if (!old) await run('INSERT INTO sb_log(uid,chat,mid,who,name,text,ts) VALUES(:u,:c,:m,:w,:nm,:tx,:t)', { u: s.uid, c: msg.chat.id, m: msg.message_id, w: msg.from.id, nm: nameOf(msg).slice(0, 80), tx: text, t: now() });
}
export async function plusDeleted(upd) {
  if (!upd?.business_connection_id || !Array.isArray(upd.message_ids)) return;
  const s = await bySelf(upd.business_connection_id);
  if (!s || !await allowed(s.uid)) return;
  const p = await getP(s.uid); if (!p.anti) return;
  const lines = [];
  for (const m of upd.message_ids.slice(0, 20)) {
    const r = await get('SELECT name,text FROM sb_log WHERE uid=:u AND chat=:c AND mid=:m ORDER BY id DESC LIMIT 1', { u: s.uid, c: upd.chat?.id, m });
    if (r) lines.push(`👤 ${esc(r.name)}: ${esc(r.text.slice(0, 500))}`);
  }
  if (lines.length) await send(s.uid, `🗑 <b>پیام حذف شد</b>\n${lines.join('\n')}`);
}

// ───── دستورهای مالک داخل چت‌ها (ویرایش پیام خودش) ─────
const editTo = (s, msg, text) => tg('editMessageText', { business_connection_id: s.conn, chat_id: msg.chat.id, message_id: msg.message_id, text: String(text).slice(0, 4000) });
const RE_SAVE = /^ذخیره\s+متن\s+(\S{1,20})\s+([\s\S]+)$/, RE_DELSNIP = /^حذف\s+متن\s+(\S{1,20})\s*$/;
const RE_ALERT = /^هشدار\s+(\S[\s\S]{0,38})$/, RE_DELALERT = /^حذف\s+هشدار\s+(\S[\s\S]{0,38})$/;
const RE_NUM = /^عدد\s+([\d۰-۹]{1,9})$/, RE_PICK = /^انتخاب\s+(.+\|.+)$/s;
async function ownerCmd(s, msg) {
  const t = String(msg.text || '').trim();
  if (!t || msg.entities?.length) return false;
  const uid = s.uid;
  if (t === 'ساعت') { await editTo(s, msg, `🕒 ${faNum(clockStr(tehran()))}`); return true; }
  if (t === 'تاریخ') { const d = tehran(); await editTo(s, msg, `📅 ${dayName(d)} ${dateStr(d)}`); return true; }
  if (t === 'سکه') { await editTo(s, msg, Math.random() < 0.5 ? '🪙 شیر' : '🪙 خط'); return true; }
  let m = RE_NUM.exec(t);
  if (m) { const n = Number(toEn(m[1])); if (n >= 1) { await editTo(s, msg, `🎲 ${faNum(1 + Math.floor(Math.random() * n))} (از ${faNum(n)})`); return true; } }
  m = RE_PICK.exec(t);
  if (m) { const opts = m[1].split('|').map(x => x.trim()).filter(Boolean); if (opts.length > 1) { await editTo(s, msg, `🎯 ${opts[Math.floor(Math.random() * opts.length)]}`); return true; } }
  if (t.startsWith(';') && /^;\S{1,20}$/.test(t)) {
    const r = await get('SELECT body FROM sb_snips WHERE k=:k', { k: `${uid}:${t.slice(1)}` });
    if (r) { await editTo(s, msg, fill(r.body, msg.reply_to_message ? { chat: msg.reply_to_message.chat, from: msg.reply_to_message.from } : msg)); return true; }
    return false;
  }
  m = RE_SAVE.exec(t);
  if (m) {
    const k = `${uid}:${m[1]}`, have = await get('SELECT 1 AS x FROM sb_snips WHERE k=:k', { k });
    const n = (await get('SELECT COUNT(*) AS n FROM sb_snips WHERE uid=:u', { u: uid })).n;
    if (!have && n >= await lim('snip', uid)) { await editTo(s, msg, `⚠️ سقف متن‌های آماده پر است (${faNum(n)}).`); return true; }
    await run('INSERT INTO sb_snips(k,uid,name,body) VALUES(:k,:u,:n,:b) ON CONFLICT(k) DO UPDATE SET body=:b', { k, u: uid, n: m[1], b: m[2].slice(0, 1500) });
    await editTo(s, msg, `✅ متن «;${m[1]}» ذخیره شد.`); return true;
  }
  m = RE_DELSNIP.exec(t);
  if (m) { await run('DELETE FROM sb_snips WHERE k=:k', { k: `${uid}:${m[1]}` }); await editTo(s, msg, `🗑 متن «;${m[1]}» حذف شد.`); return true; }
  if (t === 'لیست متن‌ها' || t === 'لیست متن ها') {
    const rows = await all('SELECT name FROM sb_snips WHERE uid=:u ORDER BY name LIMIT 100', { u: uid });
    await editTo(s, msg, rows.length ? '🧩 متن‌های آماده:\n' + rows.map(r => `;${r.name}`).join('\n') : 'هنوز متنی ذخیره نشده: «ذخیره متن سلام سلام {name}!»'); return true;
  }
  const rep = msg.reply_to_message;
  if ((t === 'بی‌صدا' || t === 'بی صدا' || t === 'صدا') && rep?.from && rep.from.id !== uid) {
    const mute = t === 'صدا' ? 0 : 1;
    await run('INSERT INTO sb_peers(k,uid,chat,name,first_ts,last_ts,n,mute) VALUES(:k,:u,:c,:nm,:t,:t,0,:m) ON CONFLICT(k) DO UPDATE SET mute=:m', { k: `${uid}:${msg.chat.id}`, u: uid, c: msg.chat.id, nm: nameOf(rep).slice(0, 80), t: now(), m: mute });
    await editTo(s, msg, mute ? '🔕 این چت بی‌صدا شد؛ پاسخ خودکار نمی‌رود.' : '🔔 این چت دوباره فعال شد.'); return true;
  }
  m = RE_ALERT.exec(t);
  if (m) {
    const p = await getP(uid), a = alertsOf(p), w = m[1].trim();
    if (!a.includes(w)) { if (a.length >= await lim('alert', uid)) { await editTo(s, msg, '⚠️ سقف کلمه‌های هشدار پر است.'); return true; } a.push(w); await setP(uid, 'alerts', JSON.stringify(a)); }
    await editTo(s, msg, `🔔 هشدار برای «${w}» فعال شد (در پیوی ربات خبر می‌دهم).`); return true;
  }
  m = RE_DELALERT.exec(t);
  if (m) { const p = await getP(uid); await setP(uid, 'alerts', JSON.stringify(alertsOf(p).filter(x => x !== m[1].trim()))); await editTo(s, msg, '🗑 هشدار حذف شد.'); return true; }
  return false;
}
const dayName = d => DAY_NAMES[d.getUTCDay()];

// ───── پنل «ابزارهای بیشتر» (callback: sx:*) ─────
const on = v => (v ? '🟢' : '⚪️');
async function statsView(uid) {
  const k = dayKey();
  const days = await all('SELECT k,n FROM sb_stat WHERE k>=:a AND k<=:b ORDER BY k DESC', { a: `${uid}:${k - 6}`, b: `${uid}:${k}` });
  const sum = days.reduce((a, r) => a + r.n, 0), today = days.find(r => r.k === `${uid}:${k}`)?.n || 0;
  const peers = (await get('SELECT COUNT(*) AS n FROM sb_peers WHERE uid=:u', { u: uid })).n;
  const top = await all('SELECT name,n FROM sb_peers WHERE uid=:u AND n>0 ORDER BY n DESC LIMIT 5', { u: uid });
  return [panel('📊 آمار', [`📥 پیام دریافتی امروز: ${faNum(today)}`, `📅 ۷ روز اخیر: ${faNum(sum)}`, `👥 مخاطب‌ها: ${faNum(peers)}`, ...(top.length ? ['', '🏆 فعال‌ترین‌ها:', ...top.map((r, i) => `${faNum(i + 1)}. ${esc(r.name || '—')} (${faNum(r.n)})`)] : [])]), kb([btn('⬅️ برگشت', 'sx:home', null)])];
}
async function home(uid) {
  const p = await getP(uid), a = alertsOf(p);
  const sn = (await get('SELECT COUNT(*) AS n FROM sb_snips WHERE uid=:u', { u: uid })).n;
  const mu = (await get('SELECT COUNT(*) AS n FROM sb_peers WHERE uid=:u AND mute=1', { u: uid })).n;
  const text = panel('🧰 ابزارهای بیشتر', [
    `${on(p.anti)} ضدحذف/ضدویرایش (پیام حذف‌شده یا ویرایش‌شدهٔ مخاطب را در همین پیوی نشان می‌دهم)`,
    `${on(p.welcome_on)} خوش‌آمد به اولین پیام هر مخاطب`,
    `${on(p.sched_on)} منشی زمان‌دار (${faNum(p.sched_from)}:۰۰ تا ${faNum(p.sched_to)}:۰۰ تهران)`,
    `${on(await asOn(uid))} دستیار: با نوشتن «دستیار …» (اول پیام) در هر چت یا پیوی ربات دستور بده`,
    `🧩 متن‌های آماده: ${faNum(sn)} · 🔔 هشدار کلمه: ${faNum(a.length)} · 🔕 بی‌صدا: ${faNum(mu)}`,
  ], [
    'دستورها داخل هر چت اکانتت (پیامت به نتیجه تبدیل می‌شود):',
    'ساعت · تاریخ · سکه · «عدد ۶» · «انتخاب الف | ب | ج»',
    '«ذخیره متن سلام سلام {name}!» ← بعد فقط بنویس ;سلام',
    '«هشدار قیمت» · «حذف هشدار قیمت» · «لیست متن‌ها»',
    'روی پیام کسی ریپلای کن و بنویس «بی‌صدا» یا «صدا».',
    'دستیار: «دستیار به نظرت برای کانال فلان چی بذارم» · «دستیار جواب علی رو بده» · «دستیار من میرم بخوابم مدیریت رضا با تو» (در پیوی ربات هم کار می‌کند). گروه‌ها از راه Business قابل‌دسترس نیستند.',
    'متغیرها در همهٔ پاسخ‌ها: {name} {first} {time} {date} {day}',
    'وضعیت کنار اسم: «| 🟢 14:32» (🟢 = تا ۵ دقیقهٔ پیش فعال بودی). چون سرور تلگرام تایمر ندارد، فقط وقتی پیامی بیاید/بفرستی تازه می‌شود؛ بین پیام‌ها ممکن است کهنه باشد.',
    '«پنل» را در هر چت اکانت یا پیوی ربات بنویس تا پنل تنظیمات باز شود (در گروه فقط اگر ربات آنجا باشد و Privacy Mode خاموش باشد، یا با /self@ربات).',
  ].join('\n'));
  return [text, kb(
    [btn(`${p.anti ? '🟢' : '⚪️'} ضدحذف`, 'sx:t:anti', p.anti ? 'success' : 'primary'), btn(`${p.welcome_on ? '🟢' : '⚪️'} خوش‌آمد`, 'sx:t:welcome_on', p.welcome_on ? 'success' : 'primary')],
    [btn('📝 متن خوش‌آمد', 'sx:wtext', null), btn(`${p.sched_on ? '🟢' : '⚪️'} منشی زمان‌دار`, 'sx:t:sched_on', p.sched_on ? 'success' : 'primary')],
    [btn('📝 متن منشی', 'sx:stext', null), btn('🕒 ساعت‌ها', 'sx:hours', null)],
    [btn(`${await asOn(uid) ? '🟢' : '⚪️'} دستیار (دستور با کلمهٔ «دستیار»)`, 'sx:as', 'primary')],
    [btn(`${await anyOn(uid) ? '🟢' : '⚪️'} ساعت و وضعیت آنلاین کنار اسم`, 'sx:k', 'primary')],
    [btn('🧠 هوش و پیگیری (حالت پاسخ، دسته‌بندی، مترجم، یادآور، مغز دوم…)', 'sx:sm', 'success')],
    [btn('📊 آمار', 'sx:stats', null), btn('🧹 پاک‌کردن لاگ', 'sx:clr', 'danger')],
    [btn('⬅️ پنل سلف', 'sb:home', null)])];
}
// ───── بستن پنلی که بیرون از پیوی ربات باز شده (sx:c:close) ─────
async function closePanel(q) {
  const o = q._o || {};
  await answer(q);
  if (o.inline) return void await tg('editMessageText', { inline_message_id: o.inline, text: '🧩 پنل بسته شد.' });
  if (o.bc) return void await tg('deleteBusinessMessages', { business_connection_id: o.bc, message_ids: [o.mid] });
  const r = await tg('deleteMessage', { chat_id: o.chat || q.message.chat.id, message_id: o.mid || q.message.message_id });
  if (!r.ok) await tg('editMessageText', { chat_id: o.chat || q.message.chat.id, message_id: o.mid || q.message.message_id, text: '🧩 پنل بسته شد.' });
}
const aiKey = uid => (Number(uid) === ownerId() ? 'ai_on' : `ai_on.${uid}`);
export async function plusCallback(q) {
  if (!String(q.data || '').startsWith('sx:') || !q.message) return false;
  const uid = q.from.id, [, act, arg] = String(q.data).split(':');
  if (!await allowed(uid)) { await answer(q, 'دسترسی نداری.', true); return true; }
  const s = await get('SELECT uid FROM sb_selfs WHERE uid=:u', { u: uid });
  if (!s) { await answer(q, 'اول سلف را به اکانتت وصل کن.', true); return true; }
  const show = async v => { const [t, k] = await v; await edit(q, t, k); };
  if (act === 'sm' || act === 'm') return smartCallback(q, act, arg);
  if (act === 'c') { if (arg === 'close') { await closePanel(q); return true; } }
  if (act === 'k') { if (arg) return clockCallback(q, arg); await answer(q); const [t, k] = await clockView(uid); await edit(q, t, k); return true; }
  if (act === 'ai') return smartCallback(q, 'sm');
  if (act === 'f') { await aiFriendOn(uid, true); await answer(q, 'چت رفیق روشن شد'); await send(q.message.chat.id, '🤝 چت رفیق روشن شد؛ همین‌جا هر دستوری بدهی انجام می‌دهم (چت، پاسخ به مخاطب، یادآور، یادداشت…). برای خروج بنویس «خروج».'); return true; }
  const p = await getP(uid);
  if (act === 'home') { await answer(q); await show(home(uid)); return true; }
  if (act === 'as') { const v = await asToggle(uid); await answer(q, v ? 'دستیار روشن شد' : 'دستیار خاموش شد'); await show(home(uid)); return true; }
  if (act === 'stats') { await answer(q); await show(statsView(uid)); return true; }
  if (act === 't' && ['anti', 'welcome_on', 'sched_on'].includes(arg)) {
    if (arg === 'welcome_on' && !p.welcome_on && !p.welcome) { await answer(q, 'اول «متن خوش‌آمد» را بنویس.', true); return true; }
    if (arg === 'sched_on' && !p.sched_on && !p.sched_text) { await answer(q, 'اول «متن منشی» را بنویس.', true); return true; }
    await setP(uid, arg, p[arg] ? 0 : 1); await answer(q); await show(home(uid)); return true;
  }
  if (act === 'wtext' || act === 'stext') { await kvSet(`st:${uid}`, { a: act === 'wtext' ? 'sx_w' : 'sx_s' }); await answer(q); await send(q.message.chat.id, 'متن را بفرست (می‌تونی از {name} {first} {time} {date} {day} استفاده کنی).'); return true; }
  if (act === 'hours') { await kvSet(`st:${uid}`, { a: 'sx_h' }); await answer(q); await send(q.message.chat.id, 'بازهٔ ساعت منشی (به وقت تهران) را به شکل «از تا» بفرست، مثل <code>22 8</code> یعنی از ۲۲ شب تا ۸ صبح.'); return true; }
  if (act === 'clr') { await run('DELETE FROM sb_log WHERE uid=:u', { u: uid }); await answer(q, 'لاگ پاک شد.', true); return true; }
  await answer(q); return true;
}

/** پیام‌های متنی پیوی ربات برای حالت‌های sx_*؛ true یعنی مصرف شد. */
export async function plusMessage(m) {
  if (m.chat?.type !== 'private' || !m.from || !m.text || m.text.startsWith('/')) return false;
  const uid = m.from.id, st = await kvGet(`st:${uid}`);
  if (!st) {
    const fr = await aiFriendActive(uid);
    if (!fr && !hasPrefix(m.text) && !isSmartCmd(m.text)) return false;
    if (!await allowed(uid)) return false;
    if (fr && /^(خروج|برگرد|بس است|تمام)$/.test(m.text.trim())) { await aiFriendOn(uid, false); await send(m.chat.id, '👋 از چت رفیق بیرون آمدی.'); return true; }
    if (!hasPrefix(m.text) && await pmSmart(m)) return true;
    return assistPm(m, fr);
  }
  if (!String(st.a).startsWith('sx_') || !await allowed(uid)) return false;
  const text = m.text.trim();
  if (st.a === 'sx_e') {
    if (!await setEmojis(uid, text)) { await send(m.chat.id, 'دو ایموجی با فاصله بفرست؛ مثل <code>😎 😴</code>'); return true; }
    await kvDel(`st:${uid}`); const [ct, ck] = await clockView(uid); await send(m.chat.id, ct, ck); return true;
  }
  if (st.a === 'sx_h') {
    const [f, t] = toEn(text).split(/[\s,\-:–]+/).map(Number);
    if (![f, t].every(x => Number.isInteger(x) && x >= 0 && x <= 23)) { await send(m.chat.id, 'دو عدد بین ۰ تا ۲۳ بفرست؛ مثل <code>22 8</code>.'); return true; }
    await setP(uid, 'sched_from', f); await setP(uid, 'sched_to', t);
  } else await setP(uid, st.a === 'sx_w' ? 'welcome' : 'sched_text', text.slice(0, 1000));
  await kvDel(`st:${uid}`);
  const [t, k] = await home(uid); await send(m.chat.id, t, k); return true;
}
export const plusHome = home;
