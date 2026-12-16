// پل ری‌اکشن (فقط پلن سلطنتی): سفارش ری‌اکشن با یونی؛ اجرا با اکانت‌های سلف روشن (استخر DO سراسری).
import * as C from './mg_core.js';
const { send, answer, esc, money, B, K, P, spend, addBal, getS, kvGet, kvSet, kvDel, F, S } = C;
const LINK = /^(?:https?:\/\/)?(?:t\.me|telegram\.me)\/([A-Za-z][A-Za-z0-9_]{3,31})\/(\d+)(?:\?.*)?$/;
const EMOJI = ['👍', '❤️', '🔥', '🎉'];
const st = uid => kvGet(`rx:${uid}`), stSet = (uid, v) => kvSet(`rx:${uid}`, v, 1800), stDel = uid => kvDel(`rx:${uid}`);
const rx = () => globalThis.__saghiRx?.() || null;
export const rxClear = uid => stDel(uid);
export const rxOn = async () => C.plan() === 'royal' && (await F('reaction_orders_enabled')) && !!rx();
const price10 = async t => t === 'premium' ? Math.max(0, parseFloat(await S('reaction_premium_price_10')) || 3) : Math.max(0, parseFloat(await S('reaction_price_10')) || 1);
const maxQty = async () => Math.max(1, Math.round(parseFloat(await S('reaction_max_quantity')) || 50));
const taxPct = async () => Math.max(0, parseFloat(await S('reaction_tax_pct')) || 0);
export const costOf = async (n, t) => Math.round((n / 10) * (await price10(t)) * (1 + (await taxPct()) / 100) * 1e6) / 1e6;
const back = K([B('🔙 بازگشت', 'home', 'danger')]);

/** «خرید ری‌اکشن»: انتخاب نوع (معمولی / پرمیوم / استارز)؛ هر کدام صفحهٔ شرایط خودش را دارد. */
export async function rxTypeMenu(c) {
  await answer(c.q); const on = await rxOn(), stars = await F('stars_enabled');
  if (!on && !stars) return answer(c.q, 'خرید ری‌اکشن فعلاً غیرفعال است.', true);
  const lines = ['نوع ری‌اکشن را انتخاب کن:', ''], rows = [];
  if (on) { lines.push(`👍 <b>ری‌اکشن معمولی</b> — هر ۱۰ تا <b>${money(await price10('normal'))}🦄</b>`, `👑 <b>ری‌اکشن پرمیوم</b> — هر ۱۰ تا <b>${money(await price10('premium'))}🦄</b>`); rows.push([B('👍 ری‌اکشن معمولی', 'rx:info:normal', 'primary'), B('👑 ری‌اکشن پرمیوم', 'rx:info:premium', 'success')]); }
  if (stars) { lines.push('⭐ <b>ری‌اکشن استارز (دونیت)</b> — پاداش هر ⭐ را خودت تعیین می‌کنی'); rows.push([B('⭐ ری‌اکشن استارز', 'star:info', 'danger')]); }
  rows.push([B('🔙 بازگشت', 'order:new', 'danger')]);
  return C.edit(c.q, P('🛍 خرید ری‌اکشن', ...lines, { hint: 'روی هر کدام بزن تا شرایط، قیمت و قوانینش را ببینی.' }), K(...rows));
}
async function poolOf(t) { const pool = await rx().pool().catch(() => []); return t === 'premium' ? pool.filter(p => p.premium) : pool; }
export async function rxInfo(c, t) {
  await answer(c.q); const n = (await poolOf(t)).length, prem = t === 'premium';
  return C.edit(c.q, P(prem ? '👑 ری‌اکشن پرمیوم' : '👍 ری‌اکشن معمولی', `هر <b>۱۰</b> ری‌اکشن = <b>${money(await price10(t))}🦄</b>`, `🟢 حساب‌های آنلاین${prem ? ' (پرمیوم)' : ''}: <b>${n}</b>`, '', '<b>📋 شرایط و قوانین</b>',
    '• ری‌اکشن‌ها را حساب‌های واقعی خودکار می‌زنند؛ لازم نیست کاری بکنی.', '• هر حساب روی هر پست فقط یک ری‌اکشن می‌زند؛ پس بیشترین تعداد هر سفارش برابر تعداد حساب‌های آنلاین است.', '• پست باید در کانال/گروه <b>عمومی</b> باشد؛ لینک مستقیم پست را می‌فرستی (مثل <code>https://t.me/channelname/123</code>).', ...(prem ? ['• فقط با حساب‌هایی اجرا می‌شود که تلگرام پرمیوم دارند.'] : []),
    '• هزینه موقع تأیید کم می‌شود؛ ری‌اکشن‌های ناموفق خودکار برمی‌گردد.'), K([B('✅ ادامه و ثبت سفارش', `rx:start:${t}`, 'success')], [B('🔙 بازگشت', 'rx:menu', 'danger')]));
}
async function rxMenu(c, t) {
  await answer(c.q); const n = (await poolOf(t)).length;
  if (!n) return answer(c.q, 'فعلاً حساب آماده‌ای برای این نوع نیست؛ کمی بعد تلاش کن.', true);
  await kvSet(`rx:${c.uid}`, { s: 'link', t }, 1800);
  return C.edit(c.q, P(t === 'premium' ? '👑 ری‌اکشن پرمیوم' : '👍 ری‌اکشن معمولی', `هر <b>۱۰</b> ری‌اکشن = <b>${money(await price10(t))}🦄</b>`, `🤖 حساب آمادهٔ همین لحظه: <b>${n}</b>`, { hint: 'لینک پست کانال عمومی را بفرستید، مثل t.me/channel/12' }), K([B('🔙 بازگشت', `rx:info:${t}`, 'danger')]));
}
export async function rxText(c, m) {
  const s = await st(c.uid); if (!s) return false; const text = (m.text || '').trim();
  if (s.s === 'link') {
    const l = text.match(LINK); if (!l) { await send(c.chat, '❌ لینک پست درست نیست. نمونه: t.me/channel/12', back); return true; }
    await stSet(c.uid, { s: 'qty', chat: l[1], msg: Number(l[2]) }); await send(c.chat, P('🔢 تعداد', `بین <b>۱</b> و <b>${await maxQty()}</b> بفرستید.`), back); return true;
  }
  if (s.s === 'qty') {
    const n = /^\d{1,6}$/.test(text) ? Number(text) : 0, mx = await maxQty(); if (n < 1 || n > mx) { await send(c.chat, `❌ عدد بین ۱ و ${mx}.`, back); return true; }
    await stSet(c.uid, { ...s, s: 'emoji', qty: n, cost: await costOf(n, s.t) }); await send(c.chat, P('😀 ری‌اکشن', `هزینه: <b>${money(await costOf(n, s.t))}🦄</b>`), K(EMOJI.map(e => B(e, `rx:e:${EMOJI.indexOf(e)}`)), [B('🔙 بازگشت', 'order:new', 'danger')])); return true;
  }
  return false;
}
export async function rxCb(c) {
  const d = c.q.data; if (!d.startsWith('rx:')) return false;
  if (d === 'rx:menu') { await rxTypeMenu(c); return true; }
  if (!(await rxOn())) { await answer(c.q, 'این بخش فقط در نسخهٔ سلطنتی فعال است.', true); return true; }
  { const m = /^rx:(info|start):(normal|premium)$/.exec(d); if (m) { await (m[1] === 'info' ? rxInfo(c, m[2]) : rxMenu(c, m[2])); return true; } }
  const s = await st(c.uid), a = d.split(':');
  if (a[1] === 'e' && s?.s === 'emoji' && EMOJI[Number(a[2])]) {
    const e = EMOJI[Number(a[2])]; await stSet(c.uid, { ...s, s: 'ok', e }); await answer(c.q);
    return C.edit(c.q, P('🧾 تأیید', `پست: <b>${esc(s.chat)}/${s.msg}</b>`, `${e} × <b>${s.qty}</b>`, `💰 <b>${money(await costOf(s.qty, s.t))}🦄</b>`), K([B('🟢 تأیید و اجرا', 'rx:go', 'success'), B('🔴 لغو', 'home', 'danger')]));
  }
  if (d === 'rx:go' && s?.s === 'ok') {
    await stDel(c.uid); const cost = await costOf(s.qty, s.t);
    if (!(await spend(c.uid, cost))) { await answer(c.q, '🦄 موجودی کافی نیست.', true); return true; }
    await C.tx(c.uid, -cost, 'reaction', `${s.chat}/${s.msg}`); await answer(c.q, '⏳ در حال اجرا…');
    let ok = 0; try { const pool = await poolOf(s.t); const r = await Promise.all(pool.slice(0, s.qty).map(p => rx().run(p.id, { chat: s.chat, msg: s.msg, emoji: s.e }).then(() => 1).catch(() => 0))); ok = r.reduce((x, y) => x + y, 0); } catch { /* */ }
    const refund = Math.round(cost * (s.qty - ok) / s.qty * 1e6) / 1e6; if (refund > 0) await addBal(c.uid, refund, 'reaction_refund', `${s.chat}/${s.msg}`);
    return C.edit(c.q, P(ok ? '✅ انجام شد' : '❌ اجرا نشد', `${s.e} زده شد: <b>${ok}</b> از <b>${s.qty}</b>`, refund > 0 ? `💸 برگشت: <b>${money(refund)}🦄</b>` : ''), K([B('🏠 منو', 'home', 'danger')]));
  }
  await answer(c.q); return true;
}
