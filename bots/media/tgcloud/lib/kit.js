// کیت مشترک ربات‌های فرزند (Telegram Serverless). هر ربات فرزند پروژهٔ مستقل و دیتابیس مستقل دارد.
// این فایل توسط scripts/build_bots.mjs داخل tgcloud/lib/ هر ربات کپی می‌شود.
import { api, db } from 'sdk';
import { OWNER_ID } from '../config.js';

export const OWNER = Number(OWNER_ID) || 0;
// میزبان چندرباتی (Cloudflare) مالک هر ربات را در هر درخواست تعیین می‌کند؛ روی Serverless همان مقدار config است.
export const planTier = () => String(globalThis.__saghiTier?.() || '');
export const ownerId = () => Number(globalThis.__saghiOwnerId?.() || OWNER) || 0;
export const LINE = '━━━━━━━━━━━━━━━━';
const P = p => Object.fromEntries(Object.entries(p || {}).map(([k, v]) => [':' + k, v]));
// Serverless: db.all/db.get فقط SELECT؛ نوشتن (حتی با RETURNING) با db.run و ردیف‌ها در .rows
const isWrite = q => /^\s*(INSERT|UPDATE|DELETE|REPLACE)\b/i.test(String(q));
const viaRun = async (q, p) => { const r = await db.run(q, P(p)); return (r && r.rows) || []; };
export const all = async (sql, p) => (isWrite(sql) ? await viaRun(sql, p) : (await db.all(sql, P(p))) || []);
export const get = async (sql, p) => (isWrite(sql) ? ((await viaRun(sql, p))[0] || null) : (await db.get(sql, P(p))) || null);
export const run = async (sql, p) => { await db.run(sql, P(p)); };
export const now = () => Math.floor(Date.now() / 1000);
export const esc = s => String(s ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
export const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
export function randomChars(alphabet, n) {
  let out = '';
  try { const b = new Uint8Array(n); globalThis.crypto.getRandomValues(b); for (const x of b) out += alphabet[x % alphabet.length]; }
  catch { for (let i = 0; i < n; i++) out += alphabet[rnd(0, alphabet.length - 1)]; }
  return out;
}

// ── UI ──
export const btn = (text, data, style = 'primary', url) => ({ text, ...(url ? { url } : { callback_data: data }), ...(style ? { style } : {}) });
export const kb = (...rows) => ({ inline_keyboard: rows.filter(r => r && r.length) });
export const panel = (title, lines = [], hint = null) => [`<b>${title}</b>`, LINE, ...lines.filter(x => x != null), ...(hint ? [LINE, hint] : [])].join('\n');

// ── Telegram (خطا را قورت می‌دهد و { ok, r, err } برمی‌گرداند) ──
// موتور مستقلِ یک اکانت: دکمه‌های پنل با «~aid» برچسب می‌خورند تا ربات اصلی کلیک را به همان اکانت برساند
const tagKb = (m, aid) => (m && m.inline_keyboard ? { ...m, inline_keyboard: m.inline_keyboard.map(r => r.map(b => (b.callback_data && !/~\d+$/.test(b.callback_data) && b.callback_data.length + String(aid).length + 1 <= 64 ? { ...b, callback_data: `${b.callback_data}~${aid}` } : b))) } : m);
// هر ربات می‌تواند متن‌های خروجی را پیش از ارسال تغییر دهد (مثلاً نام ارز). هر ربات نسخهٔ جدا از این فایل دارد.
let textFix = null;
export const setTextFix = f => { textFix = f; };
export async function tg(method, params) {
  if (textFix && params) params = await textFix(params);
  const aid = globalThis.__saghiSub?.() || 0;
  if (aid && params) {
    params = { ...params };
    if (params.reply_markup) params.reply_markup = tagKb(params.reply_markup, aid);
    if (Array.isArray(params.results)) params.results = params.results.map(r => (r.reply_markup ? { ...r, reply_markup: tagKb(r.reply_markup, aid) } : r));
  }
  try { return { ok: true, r: await api[method](params) }; }
  catch (e) { return { ok: false, r: null, err: String(e?.message || e) }; }
}
export const send = (chat_id, text, reply_markup, extra = {}) =>
  tg('sendMessage', { chat_id, text, parse_mode: 'HTML', disable_web_page_preview: true, ...(reply_markup ? { reply_markup } : {}), ...extra });
// پیام inline (پنلِ باز‌شده در چت) با inline_message_id و پیام Business با business_connection_id ویرایش می‌شود
export const edit = (q, text, reply_markup) =>
  tg('editMessageText', { ...(q.message?.inline ? { inline_message_id: q.message.inline } : { chat_id: q.message.chat.id, message_id: q.message.message_id }),
    ...(q.message?.business_connection_id ? { business_connection_id: q.message.business_connection_id } : {}), text, parse_mode: 'HTML', disable_web_page_preview: true, ...(reply_markup ? { reply_markup } : {}) });
export const answer = (q, text = '', alert = false) => tg('answerCallbackQuery', { callback_query_id: q.id, ...(text ? { text, show_alert: alert } : {}) });

// ── تنظیمات و حافظهٔ موقت (kv با TTL) ──
export async function getS(k, def = '') { const r = await get('SELECT value FROM settings WHERE key=:k', { k }); return r ? r.value : def; }
export async function putS(k, v) { const cur = await get('SELECT value FROM settings WHERE key=:k', { k }); if (cur && cur.value === String(v)) return; /* بدون نوشتن زائد (سقف نوشتن DO) */ await run('INSERT INTO settings(key,value) VALUES(:k,:v) ON CONFLICT(key) DO UPDATE SET value=:v', { k, v: String(v) }); }
export async function flag(k, def = '0') { return (await getS(k, def)) === '1'; }
export async function toggle(k, def = '0') { const v = (await flag(k, def)) ? '0' : '1'; await putS(k, v); return v === '1'; }
export async function kvGet(k) {
  const r = await get('SELECT v,until FROM kv WHERE k=:k', { k });
  if (!r) return null;
  if (r.until && r.until < now()) { await run('DELETE FROM kv WHERE k=:k', { k }); return null; }
  try { return JSON.parse(r.v); } catch { return null; }
}
export async function kvSet(k, v, ttl = 1800) { await run('INSERT INTO kv(k,v,until) VALUES(:k,:v,:u) ON CONFLICT(k) DO UPDATE SET v=:v,until=:u', { k, v: JSON.stringify(v), u: ttl ? now() + ttl : 0 }); }
export async function kvDel(k) { await run('DELETE FROM kv WHERE k=:k', { k }); }
export async function gc() { await run('DELETE FROM kv WHERE until>0 AND until<:n', { n: now() }); }

// ── نام کاربری ربات (برای ساخت لینک‌های t.me) ──
export async function botUsername() {
  let u = await getS('_username', '');
  if (!u) { const r = await tg('getMe', {}); u = r.ok ? (r.r.username || '') : ''; if (u) await putS('_username', u); }
  return u;
}

// ── عضویت در چت ──
export async function isMember(chat_id, uid) {
  const r = await tg('getChatMember', { chat_id, user_id: uid });
  if (!r.ok) { const t = (r.err || '').toLowerCase(); return (t.includes('participant_id_invalid') || t.includes('user not found')) ? false : null; }
  const s = r.r?.status;
  return ['member', 'administrator', 'creator'].includes(s) || (s === 'restricted' && r.r.is_member !== false);
}
export const fmtSec = s => (s < 60 ? `${s} ثانیه` : `${Math.floor(s / 60)} دقیقه`);

// ── عدد فارسی/عربی → عدد ──
export const toEn = s => String(s ?? '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
export const posInt = s => { const t = toEn(s).trim(); return /^\d{1,12}$/.test(t) && Number(t) > 0 ? Number(t) : null; };
export const tehranDay = () => Math.floor((Math.floor(Date.now() / 1000) + 12600) / 86400);
