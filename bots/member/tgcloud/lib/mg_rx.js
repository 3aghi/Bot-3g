// پل ری‌اکشن (فقط پلن سلطنتی): سفارش ری‌اکشن با یونی؛ اجرا با اکانت‌های سلف روشن (استخر DO سراسری).
import * as C from './mg_core.js';
const { send, answer, esc, money, B, K, P, spend, addBal, getS, kvGet, kvSet, kvDel, F, S } = C;
const LINK = /^(?:https?:\/\/)?(?:t\.me|telegram\.me)\/([A-Za-z][A-Za-z0-9_]{3,31})\/(\d+)(?:\?.*)?$/;
const EMOJI = ['👍', '❤️', '🔥', '🎉'];
const st = uid => kvGet(`rx:${uid}`), stSet = (uid, v) => kvSet(`rx:${uid}`, v, 1800), stDel = uid => kvDel(`rx:${uid}`);
const rx = () => globalThis.__saghiRx?.() || null;
export const rxClear = uid => stDel(uid);
export const rxOn = async () => C.plan() === 'royal' && (await F('reaction_orders_enabled')) && !!rx();
const price10 = async () => Math.max(0, parseFloat(await S('reaction_price_10')) || 1);
const maxQty = async () => Math.max(1, Math.round(parseFloat(await S('reaction_max_quantity')) || 50));
const taxPct = async () => Math.max(0, parseFloat(await S('reaction_tax_pct')) || 0);
export const costOf = async n => Math.round((n / 10) * (await price10()) * (1 + (await taxPct()) / 100) * 1e6) / 1e6;
const back = K([B('🔙 بازگشت', 'home', 'danger')]);

export async function rxMenu(c) {
  await answer(c.q); const pool = await rx().pool().catch(() => []);
  await kvSet(`rx:${c.uid}`, { s: 'link' }, 1800);
  return C.edit(c.q, P('❤️ سفارش ری‌اکشن', `هر <b>۱۰</b> ری‌اکشن = <b>${money(await price10())}🦄</b>`, `🤖 اکانت آمادهٔ همین لحظه: <b>${pool.length}</b>`, { hint: pool.length ? 'لینک پست کانال عمومی را بفرستید، مثل t.me/channel/12' : 'فعلاً اکانت آماده نیست؛ کمی بعد امتحان کنید.' }), pool.length ? back : back);
}
export async function rxText(c, m) {
  const s = await st(c.uid); if (!s) return false; const text = (m.text || '').trim();
  if (s.s === 'link') {
    const l = text.match(LINK); if (!l) { await send(c.chat, '❌ لینک پست درست نیست. نمونه: t.me/channel/12', back); return true; }
    await stSet(c.uid, { s: 'qty', chat: l[1], msg: Number(l[2]) }); await send(c.chat, P('🔢 تعداد', `بین <b>۱</b> و <b>${await maxQty()}</b> بفرستید.`), back); return true;
  }
  if (s.s === 'qty') {
    const n = /^\d{1,6}$/.test(text) ? Number(text) : 0, mx = await maxQty(); if (n < 1 || n > mx) { await send(c.chat, `❌ عدد بین ۱ و ${mx}.`, back); return true; }
    await stSet(c.uid, { ...s, s: 'emoji', qty: n }); await send(c.chat, P('😀 ری‌اکشن', `هزینه: <b>${money(await costOf(n))}🦄</b>`), K(EMOJI.map(e => B(e, `rx:e:${EMOJI.indexOf(e)}`)), [B('🔙 بازگشت', 'home', 'danger')])); return true;
  }
  return false;
}
export async function rxCb(c) {
  const d = c.q.data; if (!d.startsWith('rx:')) return false;
  if (!(await rxOn())) { await answer(c.q, 'این بخش فقط در نسخهٔ سلطنتی فعال است.', true); return true; }
  if (d === 'rx:menu') { await rxMenu(c); return true; }
  const s = await st(c.uid), a = d.split(':');
  if (a[1] === 'e' && s?.s === 'emoji' && EMOJI[Number(a[2])]) {
    const e = EMOJI[Number(a[2])]; await stSet(c.uid, { ...s, s: 'ok', e }); await answer(c.q);
    return C.edit(c.q, P('🧾 تأیید', `پست: <b>${esc(s.chat)}/${s.msg}</b>`, `${e} × <b>${s.qty}</b>`, `💰 <b>${money(await costOf(s.qty))}🦄</b>`), K([B('🟢 تأیید و اجرا', 'rx:go', 'success'), B('🔴 لغو', 'home', 'danger')]));
  }
  if (d === 'rx:go' && s?.s === 'ok') {
    await stDel(c.uid); const cost = await costOf(s.qty);
    if (!(await spend(c.uid, cost))) { await answer(c.q, '🦄 موجودی کافی نیست.', true); return true; }
    await C.tx(c.uid, -cost, 'reaction', `${s.chat}/${s.msg}`); await answer(c.q, '⏳ در حال اجرا…');
    let ok = 0; try { const pool = await rx().pool(); const r = await Promise.all(pool.slice(0, s.qty).map(p => rx().run(p.id, { chat: s.chat, msg: s.msg, emoji: s.e }).then(() => 1).catch(() => 0))); ok = r.reduce((x, y) => x + y, 0); } catch { /* */ }
    const refund = Math.round(cost * (s.qty - ok) / s.qty * 1e6) / 1e6; if (refund > 0) await addBal(c.uid, refund, 'reaction_refund', `${s.chat}/${s.msg}`);
    return C.edit(c.q, P(ok ? '✅ انجام شد' : '❌ اجرا نشد', `${s.e} زده شد: <b>${ok}</b> از <b>${s.qty}</b>`, refund > 0 ? `💸 برگشت: <b>${money(refund)}🦄</b>` : ''), K([B('🏠 منو', 'home', 'danger')]));
  }
  await answer(c.q); return true;
}
