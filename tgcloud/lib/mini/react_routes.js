// ری‌اکشن بازار مینی‌اپ (معادل factory_react.py، حالت «معمولی»). قیمت هر ۱۰۰ ری‌اکشن: تنظیمات rx:<mode>:<ton|stars>.
// ری‌اکشن را اکانت‌های واردشدهٔ ربات‌های سلف می‌زنند (هر اکانت یک‌بار روی هر پست)؛ ظرفیت = تعداد اکانت‌های آماده و روشن‌بودن
// «استخر ری‌اکشن» در همان ربات (رضایت صاحب اکانت). حالت‌های پرمیوم و خودکار هنوز ساخته نشده‌اند.
import * as W from '../wallet/core.js';
import { all, ret, nowIso } from '../wallet/sql.js';
import * as F from '../factory.js';
import { guard, err, audit, tell, esc, OWNER } from './guard.js';

const MODES = [['normal', 'ری‌اکشن معمولی', 'روی یک پست مشخص؛ هر اکانت فقط یک ری‌اکشن می‌زند.', false],
  ['premium', 'ری‌اکشن پرمیوم', 'ری‌اکشن پرمیوم (ایموجی سفارشی) روی یک پست. به‌زودی.', true],
  ['auto', 'ری‌اکشن خودکار', 'روی هر پست جدید کانال خودکار ری‌اکشن می‌زند. به‌زودی.', true]];
const BASIC = ['👍', '❤️', '🔥', '🎉'];
const LINK = /^(?:https?:\/\/)?(?:t\.me|telegram\.me)\/([A-Za-z][A-Za-z0-9_]{3,31})\/(\d+)(?:\?.*)?$/;
const rawPrice = async (mode, cur) => { const v = String(await W.setting(`rx:${mode}:${cur}`, '0')).trim(); return v && v !== '0' ? v : ''; };
const per100 = async (mode, cur) => { const v = await rawPrice(mode, cur); return v ? (W.toUnits(cur, v) || 0) : 0; };
const timeout = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);

/** ربات‌های سلف روشن با اکانت آماده و استخر روشن. */
async function pool() {
  const h = F.host();
  if (!h) return [];
  const bots = await all("SELECT id,deploymentRef FROM child_bots WHERE kind='selfbot' AND status='running' AND deploymentRef IS NOT NULL AND deploymentRef!='' ORDER BY id LIMIT 40");
  const res = await Promise.all(bots.map(b => timeout(h.deliver(b.deploymentRef, { pool: 1 }), 6000).then(r => (r && r.ready && r.share ? b : null)).catch(() => null)));
  return res.filter(Boolean);
}

export async function reactGet(ctx) {
  await guard(ctx);
  const modes = [];
  for (const [id, name, desc, soon] of MODES) {
    const p = { ton: (await per100(id, 'ton')) / W.NANO, stars: await per100(id, 'stars') };
    if (p.ton || p.stars) modes.push({ id, name, desc, per100: p, soon });
  }
  const acc = (await pool()).length;
  return { enabled: modes.length > 0, modes, basic: BASIC, capacity: { accounts: acc }, orders: [],
    note: acc ? '' : 'ری‌اکشن از اکانت‌های واردشدهٔ سلف‌سازها زده می‌شود و هنوز اکانتی به استخر وصل نیست؛ سفارش‌گیری با اولین اکانت شروع می‌شود.' };
}

export async function reactProbe(ctx, _q, b) {
  await guard(ctx, true);
  if (b.mode !== 'normal') err('این حالت هنوز آماده نیست.');
  if (!LINK.test(String(b.target || '').trim())) err('لینک پست درست نیست (مثل https://t.me/mychannel/123).');
  return { plain: BASIC.map(e => ({ e, count: 0 })), custom: [] };
}

/** از trace مبلغ مشخصی را جدا می‌کند (برای بازگشت بخشی از هزینه). */
function takeFrom(used, amt) {
  const out = []; let need = amt;
  for (const u of used) { if (need <= 0) break; const t = Math.min(need, Number(u.taken)); if (t > 0) out.push({ ...u, taken: t }); need -= t; }
  return out;
}

export async function reactOrder(ctx, _q, b) {
  const { uid } = await guard(ctx, true);
  if (b.mode !== 'normal') err('این حالت هنوز آماده نیست.');
  const m = LINK.exec(String(b.target || '').trim());
  if (!m) err('لینک پست درست نیست (مثل https://t.me/mychannel/123).');
  const cur = String(b.cur || ''); if (!W.CURS.includes(cur)) err('ارز نامعتبر است.');
  const emoji = BASIC.includes(b.emoji) ? b.emoji : '';
  if (!emoji) err('اول ری‌اکشن را انتخاب کن.');
  const base = await per100('normal', cur); if (!base) err('این ارز برای ری‌اکشن فعال نیست.');
  const accs = await pool();
  if (!accs.length) err('ظرفیت ری‌اکشن فعلاً صفر است (هنوز اکانتی از سلف‌سازها وصل نشده)؛ هزینه‌ای کم نشد.');
  const count = Math.floor(Number(b.count) || 0);
  if (count < 1) err('تعداد را وارد کن.');
  if (count > accs.length) err(`حداکثر ${accs.length} ری‌اکشن (به تعداد اکانت‌های آماده) برای هر پست ممکن است.`);
  const price = Math.ceil(base * count / 100); if (!(price > 0)) err('مبلغ نامعتبر است.');
  const used = await W.spend(uid, cur, price, `ری‌اکشن ${count}`, 'react');
  if (!used) err(`موجودی کافی نیست؛ ${W.human(cur, price)} لازم است.`);
  let ok = 0;
  const chosen = accs.slice(0, count);
  await Promise.all(chosen.map(a => timeout(F.host().deliver(a.deploymentRef, { react: { chat: m[1], msg: Number(m[2]), emoji } }), 30000).then(() => { ok++; }).catch(() => {})));
  const back = ok >= count ? 0 : Math.floor(price * (count - ok) / count);
  if (back > 0) { try { await W.refund(uid, cur, takeFrom(used, back)); } catch { /* مالک دستی */ } }
  const paid = price - back;
  const status = ok === 0 ? 'refunded' : 'delivered';
  const [order] = await ret("INSERT INTO shop_orders(user_id,bot_id,product_id,title,cur,amount,field,status,result,trace,created_at,done_at) VALUES(:u,0,0,:t,:c,:a,:f,:s,:r,'[]',:at,:at) RETURNING *",
    { u: uid, t: `ری‌اکشن ${emoji} × ${ok}`, c: cur, a: paid, f: `${m[1]}/${m[2]}`, s: status, r: `${ok} از ${count} ری‌اکشن زده شد`, at: nowIso() });
  await audit(uid, 'mini_react_order', 0, `${m[1]}/${m[2]} ${ok}/${count} ${cur} ${paid}`);
  if (ok === 0) err('هیچ ری‌اکشنی زده نشد (پست پیدا نشد یا اکانت‌ها محدودند)؛ کل هزینه برگشت.');
  await tell(OWNER, `❤️ ری‌اکشن #${order.id}: ${ok}/${count} روی ${esc(m[1])}/${m[2]} · ${W.human(cur, paid)}`);
  return { id: order.id, done: ok, count };
}
