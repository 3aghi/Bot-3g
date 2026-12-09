// ساعت و وضعیت آنلاین کنار نام اکانت (دو قابلیت جدا). دست‌نویس؛ فقط به kit/vars وابسته است.
//  • ساعت: «| 14:32» (به وقت تهران) — با هر فعالیتِ ربات (هر کاربر/مینی‌اپ) و هر پیام مالک تازه می‌شود؛ سرور تلگرام تایمر ندارد.
//  • وضعیت آنلاین: ایموجی «آنلاین/آفلاین» انتخابی؛ آنلاین = مالک در ۵ دقیقهٔ اخیر پیام داده/فعالیت داشته (تلگرام وضعیت واقعی را به ربات نمی‌دهد).
// اگر سلف با ورود اکانت هم ساعت کنار نام دارد، یکی را خاموش کن (هر دو یک نام را عوض می‌کنند).
import { all, get, run, now, btn, kb, panel, tg, send, edit, answer, kvSet, getS, putS } from './kit.js';
import { tehran, clockStr } from './vars.js';

const ONLINE_SEC = 300;
export const PRESETS = [['🟢', '🔴'], ['✅', '💤'], ['🔵', '⚫'], ['😎', '😴'], ['🟢', '⚪️']];
const g = (uid, k, d) => getS(`${k}.${uid}`, d), p = (uid, k, v) => putS(`${k}.${uid}`, String(v));
export const clkOn = async uid => (await g(uid, 'clk_on', '0')) === '1';
export const onlOn = async uid => (await g(uid, 'onl_on', '0')) === '1';
export const anyOn = async uid => (await clkOn(uid)) || (await onlOn(uid));
const emo = async uid => [await g(uid, 'onl_yes', '🟢'), await g(uid, 'onl_no', '🔴')];
export async function suffixOf(uid, online) {
  const parts = [];
  if (await clkOn(uid)) parts.push(clockStr(tehran()));
  if (await onlOn(uid)) parts.push((await emo(uid))[online ? 0 : 1]);
  return parts.length ? '| ' + parts.join(' ') : '';
}
async function setName(s, text) {
  const first = s.first_name || '‌', last = text ? `${s.last_name ? s.last_name + ' ' : ''}${text}` : s.last_name;
  return tg('setBusinessAccountName', { business_connection_id: s.conn, first_name: first.slice(0, 64), last_name: String(last || '').slice(-64) });
}
export async function touchStatus(s, ownerActive) {
  if (!s?.conn || !await anyOn(s.uid)) return;
  if (ownerActive) await p(s.uid, 'st_act', now());
  const act = Number(await g(s.uid, 'st_act', '0')) || 0, last = Number(await g(s.uid, 'st_upd', '0')) || 0;
  const text = await suffixOf(s.uid, now() - act <= ONLINE_SEC);
  if (text === s.clock_last) return;
  if (now() - last < ((await clkOn(s.uid)) ? 55 : 15)) return; // فاصلهٔ حداقلی؛ فشار به محدودیت تلگرام نیاید
  const r = await setName(s, text);
  if (r.ok) { await p(s.uid, 'st_upd', now()); await run('UPDATE sb_selfs SET clock_last=:t WHERE uid=:u', { t: text, u: s.uid }); s.clock_last = text; return; }
  if (/too many|retry|flood|429/i.test(r.err || '')) { await p(s.uid, 'st_upd', now() + 120); return; } // کمی صبر
  await p(s.uid, 'clk_on', 0); await p(s.uid, 'onl_on', 0);
  await send(s.uid, '⚠️ تلگرام تغییر نام را نپذیرفت (مجوز «تغییر نام» در اتصال Business روشن نیست؟)؛ ساعت و وضعیت کنار نام خاموش شد.');
}
/** با اولین فعالیت ربات صدا زده می‌شود (dueTick): ساعت همهٔ اکانت‌های روشن را تازه می‌کند (حداکثر ۴۰ اکانت در هر دور). */
export async function tickClocks() {
  const rows = await all("SELECT key FROM sb_settings WHERE (key LIKE 'clk_on.%' OR key LIKE 'onl_on.%') AND value='1' LIMIT 80");
  for (const uid of [...new Set(rows.map(r => Number(r.key.split('.')[1])))].slice(0, 40)) {
    const s = await get('SELECT * FROM sb_selfs WHERE uid=:u', { u: uid });
    if (s?.conn) { try { await touchStatus(s, false); } catch { /* نادیده */ } }
  }
}
async function afterChange(uid) {
  const s = await get('SELECT * FROM sb_selfs WHERE uid=:u', { u: uid }); if (!s?.conn) return;
  if (!await anyOn(uid)) { if (s.clock_last) await setName(s, ''); await run("UPDATE sb_selfs SET clock_on=0,clock_last='' WHERE uid=:u", { u: uid }); return; }
  await run('UPDATE sb_selfs SET clock_on=1 WHERE uid=:u', { u: uid }); // clock_on نام پایه را از بازنویسی در اتصال مجدد حفظ می‌کند
  await p(uid, 'st_upd', 0); await p(uid, 'st_act', now()); await touchStatus({ ...s, clock_on: 1 }, false);
}
export async function clockView(uid) {
  const on = v => (v ? '🟢' : '⚪️'), [y, n] = await emo(uid), c = await clkOn(uid), o = await onlOn(uid);
  const s = await get('SELECT first_name,last_name,clock_last FROM sb_selfs WHERE uid=:u', { u: uid });
  const text = panel('🕒 ساعت و وضعیت آنلاین کنار نام', [
    `${on(c)} <b>ساعت</b>: ${c ? 'روشن' : 'خاموش'} — مثل «| ${clockStr(tehran())}» (وقت تهران)`,
    `${on(o)} <b>وضعیت آنلاین</b>: ${o ? 'روشن' : 'خاموش'} — آنلاین ${y} · آفلاین ${n}`,
    s?.clock_last ? `📛 الان کنار نامت: ${s.clock_last}` : '',
  ].filter(Boolean), [
    'این دو قابلیت جدا هستند؛ هر کدام را مستقل روشن کن.',
    '🔸 ساعت با هر پیام تو/مخاطب و هر فعالیت ربات تازه می‌شود؛ چون سرور تلگرام تایمر ندارد، لحظه‌به‌لحظه نیست و شب‌ها که ربات ساکت است ممکن است عقب بماند.',
    '🔸 «آنلاین» یعنی در ۵ دقیقهٔ اخیر پیام داده‌ای (تلگرام وضعیت واقعی را به ربات نمی‌دهد).',
    '🔸 مجوز «تغییر نام» باید در اتصال Business روشن باشد. اگر سلف با ورود اکانت هم ساعت کنار نام می‌گذارد، یکی را خاموش کن.',
  ].join('\n'));
  return [text, kb([btn(`${on(c)} ساعت`, 'sx:k:clk', c ? 'success' : 'primary'), btn(`${on(o)} وضعیت آنلاین`, 'sx:k:onl', o ? 'success' : 'primary')],
    [btn(`🎨 ایموجی‌ها: ${y} / ${n} (تعویض)`, 'sx:k:pre', ''), btn('✍️ ایموجی دلخواه', 'sx:k:cus', '')], [btn('⬅️ پنل سلف', 'sb:home', '')])];
}
/** true = مصرف شد. cus نیازمند حالت متنی است که در plus.js پردازش می‌شود. */
export async function clockCallback(q, arg) {
  const uid = q.from.id;
  if (arg === 'clk' || arg === 'onl') { await p(uid, arg === 'clk' ? 'clk_on' : 'onl_on', (arg === 'clk' ? await clkOn(uid) : await onlOn(uid)) ? '0' : '1'); await afterChange(uid); }
  else if (arg === 'pre') { const [y] = await emo(uid), i = PRESETS.findIndex(x => x[0] === y); const [a, b] = PRESETS[(i + 1) % PRESETS.length]; await p(uid, 'onl_yes', a); await p(uid, 'onl_no', b); await p(uid, 'st_upd', 0); await afterChange(uid); }
  else if (arg === 'cus') { await kvSet(`st:${uid}`, { a: 'sx_e' }); await answer(q); await send(q.message.chat.id, 'دو ایموجی بفرست: اول «آنلاین» بعد «آفلاین»، با فاصله. مثل: <code>😎 😴</code>'); return true; }
  await answer(q); const [t, k] = await clockView(uid); await edit(q, t, k); return true;
}
export async function setEmojis(uid, text) {
  const parts = String(text).trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2 || parts.some(x => x.length > 12)) return false;
  await p(uid, 'onl_yes', parts[0]); await p(uid, 'onl_no', parts[1]); await p(uid, 'st_upd', 0); await afterChange(uid); return true;
}
