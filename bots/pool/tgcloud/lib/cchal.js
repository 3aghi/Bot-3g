/**
 * چالش فعالیت چت گروه (پورت chat_challenge.py): ادمین گروه «چالش چت» می‌نویسد، مدت/تعداد برنده/روش/نوع و مقدار جایزه را تنظیم و شروع می‌کند؛
 * در پایان از بین کسانی که در گروه چت داده‌اند برنده (رندوم یا پرچت‌ترین) انتخاب می‌شود.
 * جایزه از کیف سازنده امانت گرفته می‌شود (مالک/مدیر ربات رایگان)؛ باقی‌ماندهٔ امانت برمی‌گردد. تسویه با tick یا اولین پیام بعد از پایان.
 */
import { all, get, run, now, esc, btn, kb, panel, tg, send, edit, answer, kvGet, kvSet, kvDel, ownerId, toEn } from './kit.js';
import { auditLedger } from './economy.js';
import { isAdmin } from './owner.js';

export const CUR = { money: ['💰', 'پول', 'money'], diamonds: ['💎', 'الماس', 'diamonds'], dog: ['🐕', 'کوین سگ', 'pet_dog_coin'], cat: ['🐈', 'کوین پیشی', 'pet_cat_coin'], pigeon: ['🕊', 'کوین کفتر', 'pet_pigeon_coin'], frog: ['🐸', 'کوین قورباغه', 'pet_frog_coin'], level: ['👑', 'سطح', 'level'] };
const HOURS = [1, 3, 5, 8, 24], WIN = [1, 3, 5, 10];
const nxt = (a, v) => a[(a.indexOf(v) + 1) % a.length];
const fresh = () => ({ hours: 5, mode: 'random', winners: 1, admins: false, cur: 'money', amount: 0 });
const draftText = d => panel('🗣 چالش فعالیت چت گروه', ['برنده از بین کسانی که در همین گروه چت می‌دهند انتخاب می‌شود.', '', `⏱ مدت: <b>${d.hours} ساعت</b>`, `🎯 روش: <b>${d.mode === 'random' ? 'رندوم بین شرکت‌کننده‌ها' : 'پرچت‌ترین‌ها'}</b>`, `🏆 تعداد برنده: <b>${d.winners}</b>`, `👮 ادمین‌های گروه هم شرکت کنند: <b>${d.admins ? 'بله' : 'نه'}</b>`, `🎁 جایزهٔ هر برنده: <b>${Number(d.amount).toLocaleString('en-US')} ${CUR[d.cur][1]}</b>`], 'با دکمه‌ها تنظیم کن و «✅ شروع چالش» را بزن.');
const draftKb = (d, root) => kb(
  [btn(`⏱ مدت: ${d.hours} ساعت`, 'cc:x:cycle:hours'), btn(`🏆 برنده: ${d.winners}`, 'cc:x:cycle:winners')],
  [btn(d.mode === 'random' ? '🎲 رندوم' : '🔥 پرچت‌ترین', 'cc:x:cycle:mode'), btn(`👮 ادمین‌ها: ${d.admins ? 'بله' : 'نه'}`, 'cc:x:admins')],
  [btn(`${CUR[d.cur][0]} جایزه: ${CUR[d.cur][1]}`, 'cc:x:cycle:cur'), btn('✏️ مقدار جایزه', 'cc:x:amount')],
  [btn('✅ شروع چالش', 'cc:x:start', 'success'), btn('❌ لغو', 'cc:x:cancel', 'danger')]);
const curOrder = root => Object.keys(CUR).filter(k => root || k !== 'level');

async function isGroupAdmin(chat, uid) {
  if (await isAdmin(uid)) return true;
  const r = await tg('getChatMember', { chat_id: chat, user_id: uid });
  return r.ok && ['administrator', 'creator'].includes(r.r?.status);
}
const group = m => m.chat?.type === 'group' || m.chat?.type === 'supergroup';

export async function ccTally(m) {
  if (!group(m) || !m.from || m.from.is_bot) return;
  await settleDue(m.chat.id);
  const c = await kvGet(`cc:${m.chat.id}`); if (!c || now() >= c.ends) return;
  await run('INSERT INTO pool_cc_tally(chat_id,user_id,n,name) VALUES(:c,:u,1,:nm) ON CONFLICT(chat_id,user_id) DO UPDATE SET n=n+1,name=:nm', { c: m.chat.id, u: m.from.id, nm: String(m.from.first_name || m.from.username || m.from.id).slice(0, 40) });
}
export async function ccCommand(m) {
  const chat = m.chat.id, uid = m.from.id;
  if (!group(m)) return { text: '🗣 چالش فعالیت چت فقط داخل گروه ساخته می‌شود.' };
  if (!(await isGroupAdmin(chat, uid))) return { text: '⛔ فقط ادمین‌های گروه یا مالک ربات می‌توانند این چالش را بسازند.' };
  if (await kvGet(`cc:${chat}`)) return { text: '⚠️ یک چالش چت در این گروه فعال است؛ باید تمام شود.' };
  const d = fresh(); await kvSet(`ccd:${chat}`, d, 1800);
  return { text: draftText(d), keyboard: draftKb(d) };
}
/** ورودی «مقدار جایزه» (پیام بعدی همان کاربر در گروه). true = مصرف شد */
export async function ccInput(m) {
  if (!group(m)) return false;
  const w = await kvGet(`ccw:${m.chat.id}:${m.from.id}`); if (!w) return false;
  const t = toEn(String(m.text || '').trim()); await kvDel(`ccw:${m.chat.id}:${m.from.id}`);
  const d = await kvGet(`ccd:${m.chat.id}`); if (!d) return true;
  if (!/^\d{1,9}$/.test(t) || Number(t) <= 0) { await send(m.chat.id, '❌ یک عدد مثبت بفرست.'); return true; }
  d.amount = Number(t); await kvSet(`ccd:${m.chat.id}`, d, 1800);
  await send(m.chat.id, draftText(d), draftKb(d)); return true;
}
export async function ccCallback(q) {
  const [, , act, f] = String(q.data).split(':'), chat = q.message?.chat?.id, uid = q.from.id;
  if (!chat || !(await isGroupAdmin(chat, uid))) return { handled: true, message: '⛔ فقط ادمین گروه یا مالک.', alert: true };
  const root = await isAdmin(uid), d = (await kvGet(`ccd:${chat}`));
  if (!d) return { handled: true, message: 'پنل منقضی شده؛ دوباره «چالش چت» بنویس.', alert: true };
  const view = () => ({ handled: true, text: draftText(d), keyboard: draftKb(d, root) });
  if (act === 'cycle') { if (f === 'hours') d.hours = nxt(HOURS, d.hours); else if (f === 'winners') d.winners = nxt(WIN, d.winners); else if (f === 'mode') d.mode = d.mode === 'random' ? 'top' : 'random'; else if (f === 'cur') d.cur = nxt(curOrder(root), d.cur); }
  else if (act === 'admins') d.admins = !d.admins;
  else if (act === 'amount') { await kvSet(`ccw:${chat}:${uid}`, 1, 600); return { handled: true, message: 'مقدار جایزه را در همین گروه بفرست.', alert: true }; }
  else if (act === 'cancel') { await kvDel(`ccd:${chat}`); return { handled: true, message: 'لغو شد', text: '❌ چالش لغو شد.', keyboard: kb() }; }
  else if (act === 'start') {
    if (d.amount <= 0) return { handled: true, message: '❌ اول مقدار جایزه را تعیین کن.', alert: true };
    if (await kvGet(`cc:${chat}`)) return { handled: true, message: 'یک چالش فعال است.', alert: true };
    const total = d.amount * d.winners; let funded = 0;
    if (d.cur !== 'level' && !(await isAdmin(uid))) {
      const col = CUR[d.cur][2], rows = await all(`UPDATE users SET ${col}=${col}-:t WHERE id=:i AND ${col}>=:t RETURNING id`, { t: total, i: uid });
      if (!rows.length) return { handled: true, message: `❌ برای شروع باید کل جایزه (${total.toLocaleString('en-US')} ${CUR[d.cur][1]}) را داشته باشی؛ تا پایان چالش امانت می‌ماند.`, alert: true };
      await auditLedger(uid, col, -total, 'chat_challenge_reserve'); funded = total;
    }
    await run('DELETE FROM pool_cc_tally WHERE chat_id=:c', { c: chat });
    await kvSet(`cc:${chat}`, { ends: now() + d.hours * 3600, mode: d.mode, winners: d.winners, admins: d.admins, cur: d.cur, amount: d.amount, by: uid, funded, at: now() }, d.hours * 3600 + 86400);
    await kvDel(`ccd:${chat}`);
    return { handled: true, message: '✅ چالش شروع شد!', text: panel('🗣 چالش فعالیت چت شروع شد!', [`⏱ تا <b>${d.hours} ساعت</b> دیگر`, `🎯 روش: <b>${d.mode === 'random' ? 'رندوم' : 'پرچت‌ترین‌ها'}</b> — <b>${d.winners}</b> برنده`, `🎁 جایزهٔ هر برنده: <b>${d.amount.toLocaleString('en-US')} ${CUR[d.cur][1]}</b>`], 'هرچی بیشتر تو گروه چت بدی، شانست بیشتره!'), keyboard: kb() };
  }
  await kvSet(`ccd:${chat}`, d, 1800); return view();
}

async function pay(uid, cur, amount, why) {
  if (cur === 'level') { await run('UPDATE users SET level=level+:a WHERE id=:i', { a: amount, i: uid }); return; }
  const col = CUR[cur][2]; await run(`UPDATE users SET ${col}=${col}+:a WHERE id=:i`, { a: amount, i: uid }); await auditLedger(uid, col, amount, why);
}
export async function settle(chat) {
  const taken = await all('DELETE FROM kv WHERE k=:k RETURNING v', { k: `cc:${chat}` }); // فقط یک تسویه‌کننده برنده می‌شود
  if (!taken.length) return false;
  const c = JSON.parse(taken[0].v);
  let pool = await all('SELECT user_id,n,name FROM pool_cc_tally WHERE chat_id=:c', { c: chat });
  await run('DELETE FROM pool_cc_tally WHERE chat_id=:c', { c: chat });
  if (!c.admins) { const a = await tg('getChatAdministrators', { chat_id: chat }); if (a.ok) { const ids = new Set((a.r || []).map(x => x.user.id)); pool = pool.filter(p => !ids.has(Number(p.user_id))); } }
  const refund = async paid => { const left = c.funded - c.amount * paid; if (c.funded && left > 0) await pay(c.by, c.cur, left, 'chat_challenge_refund'); };
  if (!pool.length) { await refund(0); await send(chat, panel('🗣 چالش فعالیت چت تمام شد', ['متأسفانه کسی که شرایط برنده شدن را داشته باشد پیدا نشد.'])); return true; }
  const n = Math.min(c.winners, pool.length);
  const win = c.mode === 'top' ? [...pool].sort((a, b) => b.n - a.n).slice(0, n) : [...pool].sort(() => Math.random() - 0.5).slice(0, n);
  const lines = [];
  for (const w of win) { await pay(Number(w.user_id), c.cur, c.amount, 'chat_challenge_prize'); lines.push(`🏆 <a href="tg://user?id=${w.user_id}">${esc(w.name)}</a> — <b>${c.amount.toLocaleString('en-US')} ${CUR[c.cur][1]}</b> (پیام‌ها: ${w.n})`); }
  await refund(win.length);
  await send(chat, panel('🏁 چالش فعالیت چت تمام شد!', lines));
  return true;
}
export async function settleDue(chat) { const c = await kvGet(`cc:${chat}`); if (c && now() >= c.ends) return settle(chat); return false; }
export async function ccTick() {
  for (const r of await all("SELECT k FROM kv WHERE k LIKE 'cc:%' AND k NOT LIKE 'cc:x%'")) { const chat = Number(r.k.slice(3)); if (Number.isFinite(chat)) await settleDue(chat); }
}
