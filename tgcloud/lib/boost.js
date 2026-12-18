// بازار بوست: خریدار پول را همان لحظه می‌دهد (امانت)، کاربر پرمیوم بوست می‌زند، پس از پایان مدت قرارداد (و فقط اگر بوست مانده باشد) پول می‌گیرد.
// تأیید بوست با getUserChatBoosts (ربات مادر باید ادمین کانال باشد) و رویداد removed_chat_boost انجام می‌شود.
import { notice } from './notices.js';
import { api } from 'sdk';
import * as W from './wallet/core.js';
import { all, get, run, ret, epoch, nowIso } from './wallet/sql.js';

export const FOLDERS = [1, 7, 15, 30];
export const ORDER_TTL = 7 * 86400; // سفارشِ پر‌نشده بعد از ۷ روز بسته و باقی‌ماندهٔ پول برگردانده می‌شود
const sec = x => (typeof x === 'number' ? x : x ? Math.floor(new Date(x).getTime() / 1000) : 0);

export const on = async () => (await W.setting('boost_on', '0')) === '1';
export const commission = async () => Math.max(0, Math.min(90, Number(await W.setting('boost_comm', '10')) || 0));
/** قیمت یک بوست و درصد مالیات برای پوشه/ارز؛ null یعنی در دسترس نیست. */
export async function priceOf(days, cur) {
  const p = W.toUnits(cur, await W.setting(`boost:${days}:${cur}:price`, ''));
  if (!(p > 0)) return null;
  return { price: p, tax: Math.max(0, Math.min(100, Number(await W.setting(`boost:${days}:${cur}:tax`, '0')) || 0)) };
}
export const payoutOf = (price, comm) => price - Math.floor((price * comm) / 100);
export function totalOf(price, tax, qty, cur) {
  const base = price * qty, t = tax > 0 ? (cur === 'stars' ? Math.ceil((base * tax) / 100) : Math.round((base * tax) / 100)) : 0;
  return { base, tax: t, total: base + t };
}

async function boostsOf(chat, uid) {
  const r = await api.getUserChatBoosts({ chat_id: chat, user_id: uid });
  return (r?.boosts || []).map(b => ({ id: String(b.boost_id), add: sec(b.add_date), exp: sec(b.expiration_date) }));
}

async function payOut(slot, o) {
  const got = await ret("UPDATE mk_boost_slots SET status='paid' WHERE id=:i AND status='active' RETURNING id", { i: slot.id });
  if (!got.length) return false;
  try { await W.wideCredit(Number(slot.user_id), o.cur, Number(o.payout), 'boost', `بوست ${o.chat_user}`, 'boost_pay'); }
  catch (e) { await run("UPDATE mk_boost_slots SET status='active' WHERE id=:i", { i: slot.id }); await notice('error', 'بوست', `پرداخت پاداش قرارداد #${slot.id} انجام نشد: ${String(e?.message || e).slice(0, 150)}`); return false; }
  try { await api.sendMessage({ chat_id: Number(slot.user_id), text: `✅ قرارداد بوست ${o.chat_user} تمام شد و ${W.human(o.cur, Number(o.payout))} به کیف پولت اضافه شد.` }); } catch { /* بی‌اثر */ }
  return true;
}
const breakSlot = async (slot, o) => {
  const g = await ret("UPDATE mk_boost_slots SET status='broken' WHERE id=:i AND status='active' RETURNING id", { i: slot.id });
  if (!g.length) return;
  await run('UPDATE mk_boost_orders SET filled=MAX(filled-1,0) WHERE id=:o', { o: o.id }); // جا دوباره باز می‌شود
  const ord = await get('SELECT * FROM mk_boost_orders WHERE id=:o', { o: o.id });
  if (ord && ord.status !== 'open') { // سفارش قبلاً بسته شده: سهم همین جا به خریدار برمی‌گردد
    await run('UPDATE mk_boost_orders SET refunded=refunded+1 WHERE id=:o', { o: o.id });
    const amt = Math.floor(Number(ord.paid) / Number(ord.qty));
    if (amt > 0) await W.wideCredit(Number(ord.user_id), ord.cur, amt, 'boost', 'بازگشت وجه بوست برداشته‌شده', 'boost_refund', true);
  }
};

/** بررسی چند قرارداد فعال (قدیمی‌ترین بررسی‌نشده‌ها). اجرا هنگام بازکردن بخش بوست؛ کرون نداریم. */
export async function sweep(limit = 6) {
  const now = epoch();
  const rows = await all("SELECT s.*,o.chat_id,o.chat_user,o.cur,o.payout,o.id AS oid FROM mk_boost_slots s JOIN mk_boost_orders o ON o.id=s.order_id WHERE s.status='active' ORDER BY s.chk LIMIT :l", { l: limit });
  for (const s of rows) {
    const o = { id: s.oid, chat_user: s.chat_user, cur: s.cur, payout: s.payout };
    await run('UPDATE mk_boost_slots SET chk=:n WHERE id=:i', { n: now, i: s.id });
    let list;
    try { list = await boostsOf(s.chat_id, Number(s.user_id)); } catch (e) { await notice('warn', 'بوست', `بررسی بوست‌های ${s.chat_id} ناموفق: ${String(e?.message || e).slice(0, 120)}`); continue; }
    const present = list.some(b => b.id === String(s.boost_id));
    if (present) { if (Number(s.ends) <= now) await payOut(s, o); continue; }
    // بوست دیده نمی‌شود
    if (Number(s.removed_at) > 0 && Number(s.removed_at) < Number(s.ends)) await breakSlot(s, o);
    else if (Number(s.ends) <= now) await payOut(s, o);   // بعد از پایان قرارداد برداشته یا منقضی شده ⇒ تمام است
    else await breakSlot(s, o);                             // قبل از پایان قرارداد برداشته شده ⇒ بدون پرداخت، جا باز می‌شود
  }
}

/** رویداد removed_chat_boost از تلگرام. */
export async function onRemovedBoost(u) {
  const id = String(u?.boost_id || ''), chat = u?.chat?.id;
  if (!id || !chat) return;
  const s = await get("SELECT s.*,o.chat_id,o.chat_user,o.cur,o.payout,o.id AS oid FROM mk_boost_slots s JOIN mk_boost_orders o ON o.id=s.order_id WHERE s.boost_id=:b AND s.status='active' AND o.chat_id=:c", { b: id, c: String(chat) });
  if (!s) return;
  const at = sec(u.remove_date) || epoch();
  await run('UPDATE mk_boost_slots SET removed_at=:a WHERE id=:i', { a: at, i: s.id });
  const o = { id: s.oid, chat_user: s.chat_user, cur: s.cur, payout: s.payout };
  if (at < Number(s.ends)) await breakSlot(s, o);
  else await payOut(s, o);
}

/** برگشت پول بخش پرنشدهٔ سفارش (لغو خریدار یا انقضا). */
export async function refundOpen(order) {
  const o = await get('SELECT * FROM mk_boost_orders WHERE id=:i', { i: order });
  if (!o || o.status !== 'open') return 0;
  const open = Number(o.qty) - Number(o.filled) - Number(o.refunded);
  if (open <= 0) { await run("UPDATE mk_boost_orders SET status='closed' WHERE id=:i AND status='open'", { i: o.id }); return 0; }
  const got = await ret("UPDATE mk_boost_orders SET refunded=refunded+:n,status='closed' WHERE id=:i AND status='open' AND filled=:f AND refunded=:r RETURNING id", { n: open, i: o.id, f: Number(o.filled), r: Number(o.refunded) });
  if (!got.length) return 0;
  const amt = Math.floor((Number(o.paid) * open) / Number(o.qty));
  if (amt > 0) await W.wideCredit(Number(o.user_id), o.cur, amt, 'boost', 'بازگشت وجه بوست پرنشده', 'boost_refund', true);
  return amt;
}
export const expireOrders = async uid => {
  const rows = await all("SELECT id FROM mk_boost_orders WHERE status='open' AND expire_at<=:n AND (:u=0 OR user_id=:u) LIMIT 10", { n: epoch(), u: uid || 0 });
  for (const r of rows) await refundOpen(r.id);
};
export { boostsOf };
