// نجوا (اینلاین) برای گروه/سوپرگروه/کانال (پورت whisper.py).
// تفاوت با v32: در Serverless حافظهٔ RAM بین درخواست‌ها پایدار نیست؛ نجواها در جدول whispers (حداکثر ۳ روز، سپس پاک) نگه داشته می‌شوند.
import { all, get, run, now, esc, B, K, COIN, tg, tell, answer, user, S, Si, on, charge, isAdmin, missing, botUsername } from './core.js';

const MAXLEN = 1000, TTL = 3 * 86400;
const TARGET = /^[-–—\s]*([\s\S]*?)\s*[-–—]?\s*(@[A-Za-z0-9_]{4,32}|\d{5,15})\s*$/;
export function parse(raw) {
  raw = String(raw || '').trim();
  const m = TARGET.exec(raw);
  if (m && m[1].trim()) { const t = m[2]; return [m[1].trim(), t.startsWith('@') ? ['un', t.slice(1).toLowerCase()] : ['id', Number(t)]]; }
  return [raw.replace(/^[-–—\s]+/, '').trim(), null];
}
function hash(s) {
  let a = 0x811c9dc5, b = 0x01000193 ^ s.length;
  for (let i = 0; i < s.length; i++) { a = Math.imul(a ^ s.charCodeAt(i), 16777619) >>> 0; b = Math.imul(b + s.charCodeAt(i) * 31 + i, 2246822519) >>> 0; }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0').slice(0, 4);
}
const hint = async (title, desc) => ({ type: 'article', id: 'h' + hash(title + desc).slice(0, 6), title, description: desc,
  input_message_content: { message_text: '🤫 برای ارسال نجوا بنویس:\n@' + (await botUsername()) + ' - متن پیام @یوزرنیم', parse_mode: 'HTML' } });

async function result(sender, text, tid, tun, label) {
  const t = now(), tok = hash(`${sender}|${tid}|${tun}|${text}`);
  // نتیجه‌های نیمه‌تمام همین تایپ (پیشوند/پسوند) حذف می‌شوند
  await run('DELETE FROM whispers WHERE s=:s AND state=0 AND tok!=:k AND ts>=:t8 AND (instr(:x,t)=1 OR instr(t,:x)=1)', { s: sender, k: tok, t8: t - 8, x: text });
  await run('INSERT INTO whispers(tok,s,tid,tun,t,label,state,seen,ch,ts) VALUES(:k,:s,:i,:u,:x,:l,0,0,0,:t) ON CONFLICT(tok) DO UPDATE SET ts=:t WHERE whispers.state=0', { k: tok, s: sender, i: tid, u: tun, x: text, l: label, t });
  return { type: 'article', id: tok, title: `🤫 نجوا برای ${label}`, description: text.length > 60 ? text.slice(0, 60) + '…' : text,
    input_message_content: { message_text: `🔒 <b>نجوا</b> برای <b>${esc(label)}</b>\nفقط خودش می‌تونه ببینه 👇\nروی «نمایش» بزن تا متن روی صفحه‌ات باز شه.`, parse_mode: 'HTML' },
    reply_markup: K([B('👁 نمایش', `w:${tok}`)]) };
}
const ansIq = (iq, results, button) => tg('answerInlineQuery', { inline_query_id: iq.id, results, cache_time: 0, is_personal: true, ...(button ? { button } : {}) });

export async function onInline(iq) {
  const uid = iq.from.id;
  if (!(await on('whisper'))) return ansIq(iq, [], { text: '⛔ بخش نجوا فعلاً غیرفعال است', start_parameter: 'x' });
  const r = await user(uid);
  if (!r || r.banned) return ansIq(iq, [], { text: '▶️ اول ربات رو استارت کن', start_parameter: 'x' });
  if ((await missing(uid)).length) return ansIq(iq, [], { text: '📢 اول در کانال اجباری عضو شو', start_parameter: 'x' });
  const pr = await Si('pr_whis');
  if (pr > 0 && !(await isAdmin(uid)) && r.bal < pr) return ansIq(iq, [], { text: `❌ ${COIN} کافی نیست — خرید`, start_parameter: 'buy' });
  let [text, tgt] = parse(iq.query);
  if (!text) return ansIq(iq, [await hint('🤫 نجوا بفرست', 'بنویس: - متن پیام @یوزرنیم')]);
  text = text.slice(0, MAXLEN);
  if (tgt) return ansIq(iq, [tgt[0] === 'id' ? await result(uid, text, tgt[1], '', `کاربر ${tgt[1]}`) : await result(uid, text, 0, tgt[1], '@' + tgt[1])]);
  const rows = await all('SELECT key,label FROM wcontacts WHERE owner=:o ORDER BY ts DESC LIMIT 12', { o: uid });
  if (!rows.length) return ansIq(iq, [await hint('🤫 گیرنده رو هم بنویس', 'آخر متن، @یوزرنیم یا آیدی عددی گیرنده')]);
  const out = [];
  for (const c of rows) out.push(c.key.startsWith('@') ? await result(uid, text, 0, c.key.slice(1).toLowerCase(), c.label) : await result(uid, text, Number(c.key), '', c.label));
  return ansIq(iq, out);
}
/** نجوا با ریپلای در گروه: «نجوا متن» (یا /whisper متن) روی پیام شخص. گیرنده = صاحب پیامِ ریپلای‌شده؛ پیام اصلی پاک می‌شود. (اینلاین نمی‌تواند ریپلای را ببیند، پس این راه جداست؛ برای دیدن همهٔ پیام‌های گروه ربات باید ادمین باشد یا از /whisper استفاده شود.) */
export async function fromReply(m) {
  const uid = m.from.id, rep = m.reply_to_message, to = rep && rep.from;
  const say = t => tg('sendMessage', { chat_id: m.chat.id, text: t, reply_to_message_id: m.message_id, allow_sending_without_reply: true });
  if (!to || to.is_bot || to.id === uid) return;
  if (!(await on('whisper'))) return say('⛔ بخش نجوا فعلاً غیرفعال است.');
  const r = await user(uid);
  if (!r || r.banned) return say('▶️ اول ربات رو در پیوی استارت کن.');
  if ((await missing(uid)).length) return say('📢 اول در کانال اجباری عضو شو.');
  const pr = await Si('pr_whis');
  if (pr > 0 && !(await isAdmin(uid)) && r.bal < pr) return say(`❌ ${COIN} کافی نیست.`);
  const text = String(m.text || '').replace(/^\/?(نجوا|whisper)(@\w+)?\s+/i, '').trim().slice(0, MAXLEN);
  if (!text) return;
  const label = to.username ? '@' + to.username : String(to.first_name || 'کاربر').slice(0, 40);
  const tok = hash(`${uid}|${to.id}|${m.message_id}|${m.chat.id}|${text}`), t = now();
  await run('INSERT INTO whispers(tok,s,tid,tun,t,label,state,seen,ch,ts) VALUES(:k,:s,:i,:u,:x,:l,1,0,0,:t) ON CONFLICT(tok) DO NOTHING', { k: tok, s: uid, i: to.id, u: String(to.username || '').toLowerCase(), x: text, l: label, t });
  await run('INSERT INTO wcontacts(k,owner,key,label,ts) VALUES(:k,:o,:key,:l,:t) ON CONFLICT(k) DO UPDATE SET label=:l,ts=:t', { k: `${uid}:${to.id}`, o: uid, key: String(to.id), l: label, t });
  await tg('deleteMessage', { chat_id: m.chat.id, message_id: m.message_id });
  return tg('sendMessage', { chat_id: m.chat.id, reply_to_message_id: rep.message_id, allow_sending_without_reply: true, parse_mode: 'HTML',
    text: `🔒 <b>نجوا</b> برای <b>${esc(label)}</b>\nفقط خودش می‌تونه ببینه 👇`, reply_markup: K([B('👁 نمایش', `w:${tok}`)]) });
}
async function promote(tok, charged) {
  const got = await all('UPDATE whispers SET state=1,ts=:t,ch=:c WHERE tok=:k AND state=0 RETURNING *', { t: now(), c: charged ? 1 : 0, k: tok });
  if (!got.length) return null;
  const w = got[0], key = w.tun ? `@${w.tun}` : String(w.tid);
  await run('INSERT INTO wcontacts(k,owner,key,label,ts) VALUES(:k,:o,:key,:l,:t) ON CONFLICT(k) DO UPDATE SET label=:l,ts=:t', { k: `${w.s}:${key}`, o: w.s, key, l: w.label, t: now() });
  if (charged) await charge(w.s, 'pr_whis');
  return w;
}
/** chosen_inline_result (اگر inline feedback در BotFather روشن باشد). */
export async function onChosen(cr) { await promote(cr.result_id, true); }

export async function purge() {
  await run('DELETE FROM whispers WHERE (state=1 AND ts<:a) OR (state=0 AND ts<:b)', { a: now() - TTL, b: now() - 6 * 3600 });
}
/** کلیک روی «👁 نمایش» (می‌تواند از پیام اینلاین باشد: بدون message). */
export async function view(q) {
  const tok = String(q.data).slice(2);
  let w = await get('SELECT * FROM whispers WHERE tok=:k', { k: tok });
  if (w && w.state === 0) { await promote(tok, false); w = await get('SELECT * FROM whispers WHERE tok=:k', { k: tok }); }
  if (!w) return answer(q, '⌛ این نجوا منقضی شده است.', true);
  const u = q.from;
  let ok = u.id === w.s || (w.tid && u.id === w.tid) || (w.tun && String(u.username || '').toLowerCase() === w.tun);
  // یوزرنیم گیرنده ممکن است «یوزرنیم دوم/NFT (Fragment)» باشد؛ در آپدیت فقط یوزرنیم اصلی می‌آید ← با getChat همهٔ یوزرنیم‌های فعال را می‌سنجیم
  if (!ok && w.tun) {
    const names = new Set();
    const me = await tg('getChat', { chat_id: u.id });
    if (me.ok && me.r) { for (const n of me.r.active_usernames || []) names.add(String(n).toLowerCase()); if (me.r.username) names.add(String(me.r.username).toLowerCase()); }
    ok = names.has(w.tun);
    if (!ok) { const tc = await tg('getChat', { chat_id: '@' + w.tun }); ok = Boolean(tc.ok && tc.r && tc.r.type === 'private' && Number(tc.r.id) === u.id); }
  }
  if (ok && !w.tid && u.id !== w.s) await run('UPDATE whispers SET tid=:i WHERE tok=:k', { i: u.id, k: tok }); // بعد از اولین تأیید به آیدی عددی گره می‌خورد
  if (!ok) return answer(q, '🚫 این نجوا برای شما نیست.', true);
  if (u.id !== w.s && !w.seen) {
    const first = await all('UPDATE whispers SET seen=1 WHERE tok=:k AND seen=0 RETURNING ch', { k: tok });
    if (first.length) {
      if (!first[0].ch) { await run('UPDATE whispers SET ch=1 WHERE tok=:k', { k: tok }); await charge(w.s, 'pr_whis'); }
      if (q.inline_message_id) await tg('editMessageText', { inline_message_id: q.inline_message_id, text: '✅ <b>نجوا دیده شد</b>', parse_mode: 'HTML', reply_markup: K([B('👁 مشاهده دوباره', `w:${tok}`)]) });
      await tell(w.s, '👁 نجوات توسط گیرنده دیده شد.');
    }
  }
  if (w.t.length <= 190) return answer(q, w.t, true);
  const r = await tg('sendMessage', { chat_id: u.id, text: '🤫 <b>نجوا:</b>\n\n' + esc(w.t), parse_mode: 'HTML' });
  return r.ok ? answer(q, '📩 متن بلند بود؛ کامل در پیوی‌ات ارسال شد.\n\n' + w.t.slice(0, 120) + '…', true) : answer(q, w.t.slice(0, 190) + '…\n(برای دیدن کامل، ربات رو استارت کن)', true);
}
