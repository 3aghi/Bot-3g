// بازار ربات‌های مالک؛ معادل factory_shop.py نسخهٔ ۳۲.
// تفاوت صادقانه: تحویل خودکار (پلن سلف / فعال‌سازی مدیریت گروه) هنوز نیست؛ همهٔ سفارش‌ها با تأیید مالک تحویل می‌شوند.
import * as W from '../wallet/core.js';
import { all, get, run, ret, nowIso } from '../wallet/sql.js';
import { findBotKind } from '../catalog.js';
import { guard, ownerOnly, err, audit, tell, esc, OWNER } from './guard.js';

const clip = (x, n) => String(x ?? '').trim().slice(0, n);
const human = (cur, units) => (cur === 'ton' ? units / W.NANO : units);
const productView = p => ({ id: p.id, bot_id: p.bot_id, title: p.title, descr: p.descr, prompt: p.prompt, active: p.active, ton: p.ton / W.NANO, stars: p.stars, delivery: 'manual', code: '' });
const orderView = o => ({ id: o.id, user_id: o.user_id, bot_id: o.bot_id, product_id: o.product_id, title: o.title, cur: o.cur, amount: human(o.cur, o.amount), field: o.field, status: o.status, result: o.result, created_at: o.created_at });
const ownerBots = () => all('SELECT id,kind,displayName,botUsername,status FROM child_bots WHERE ownerTelegramId=:o ORDER BY id LIMIT 100', { o: String(OWNER) });
const botView = b => ({ bot_id: b.id, kind: b.kind, name: findBotKind(b.kind)?.name || b.kind, username: b.botUsername || '', status: b.status });
async function ownBot(id) {
  const row = await get('SELECT id FROM child_bots WHERE id=:id AND ownerTelegramId=:o', { id: Number(id) || 0, o: String(OWNER) });
  if (!row) err('فقط ربات‌های خودِ مالک در بازار می‌آیند.', 403);
  return row.id;
}

export async function marketGet(ctx) {
  const { uid } = await guard(ctx);
  const products = await all('SELECT * FROM shop_products WHERE active=1 ORDER BY id LIMIT 500');
  const windows = (await ownerBots()).map(b => ({ ...botView(b), products: products.filter(p => p.bot_id === b.id).map(productView) }));
  const orders = await all('SELECT * FROM shop_orders WHERE user_id=:u ORDER BY id DESC LIMIT 30', { u: uid });
  const bal = await W.balances(uid);
  return { windows, orders: orders.map(orderView), wallet: { ton: bal.ton / W.NANO, stars: bal.stars }, tiers: { order: [], fa: {} }, days: [] };
}

export async function marketBuy(ctx, _q, b) {
  const { u, uid } = await guard(ctx, true);
  const cur = String(b.cur || '');
  if (!W.CURS.includes(cur)) err('ارز نامعتبر است.');
  const p = await get('SELECT * FROM shop_products WHERE id=:id AND active=1', { id: Number(b.product_id) || 0 });
  if (!p) err('این محصول در دسترس نیست.');
  if (!(await get('SELECT id FROM child_bots WHERE id=:id AND ownerTelegramId=:o', { id: p.bot_id, o: String(OWNER) }))) err('این ربات در بازار نیست.');
  const price = Number(cur === 'ton' ? p.ton : p.stars);
  if (!(price > 0)) err('این محصول با این ارز فروخته نمی‌شود.');
  const field = clip(b.field, 300);
  if (p.prompt && !field) err(`«${p.prompt}» را وارد کن.`);
  const used = await W.spend(uid, cur, price, `بازار: ${p.title}`, `shop:${p.id}`);
  if (!used) err(`موجودی کافی نیست؛ ${W.human(cur, price)} لازم است.`);
  let order;
  try {
    [order] = await ret("INSERT INTO shop_orders(user_id,bot_id,product_id,title,cur,amount,field,status,result,trace,created_at) VALUES(:u,:b,:p,:t,:c,:a,:f,'paid','',:tr,:at) RETURNING *",
      { u: uid, b: p.bot_id, p: p.id, t: p.title, c: cur, a: price, f: field, tr: JSON.stringify(used), at: nowIso() });
    if (!order) throw new Error('order not stored');
  } catch (e) {
    await W.refund(uid, cur, used);
    console.error('shop order failed', e?.message || e);
    err('ثبت سفارش ناموفق بود؛ هزینه برگشت.');
  }
  await audit(uid, 'mini_shop_buy', p.bot_id, `${p.title} ${cur} ${price}`);
  await tell(OWNER, `🛒 <b>سفارش جدید #${order.id}</b>\n${esc(p.title)}\n👤 ${esc(u.first_name || '')} (<code>${uid}</code>)${field ? `\n📝 ${esc(field)}` : ''}\n💰 ${W.human(cur, price)}\n\nاز مینی‌اپ ← مدیریت ← بازار تحویل بده.`);
  const bal = await W.balances(uid);
  return { ok: true, order: orderView(order), wallet: { ton: bal.ton / W.NANO, stars: bal.stars } };
}

// ───── مالک ─────
async function adminState() {
  const products = await all('SELECT * FROM shop_products ORDER BY id LIMIT 500');
  const bots = (await ownerBots()).map(b => ({ ...botView(b), products: products.filter(p => p.bot_id === b.id).map(productView) }));
  const orders = await all("SELECT * FROM shop_orders WHERE status='paid' ORDER BY id LIMIT 50");
  return { bots, orders: orders.map(orderView), tiers: [], tier_fa: {}, days: [], gm_days: [] };
}
export async function adminMarketGet(ctx) { const { uid } = await guard(ctx); ownerOnly(uid); return adminState(); }

export async function adminProduct(ctx, _q, b) {
  const { uid } = await guard(ctx, true); ownerOnly(uid);
  const botId = await ownBot(b.bot_id), pid = Number(b.id) || 0;
  if (pid && !(await get('SELECT id FROM shop_products WHERE id=:id AND bot_id=:b', { id: pid, b: botId }))) err('محصول پیدا نشد.');
  if (b.delete) {
    await run('DELETE FROM shop_products WHERE id=:id AND bot_id=:b', { id: pid, b: botId });
  } else {
    const title = clip(b.title, 80);
    if (!title) err('عنوان محصول را بنویس.');
    const units = (cur, raw) => (String(raw ?? '').trim() ? W.toUnits(cur, raw) : 0);
    const ton = units('ton', b.ton), stars = units('stars', b.stars);
    if (ton === null || stars === null || ton > 1e15 || stars > 1e9) err('قیمت نامعتبر است (استارز باید عدد صحیح باشد).');
    if (!ton && !stars) err('حداقل یک قیمت (تون یا استارز) بگذار.');
    const v = { b: botId, t: title, d: clip(b.descr, 400), ton, s: stars, pr: clip(b.prompt, 120), a: b.active === false ? 0 : 1 };
    if (pid) await run('UPDATE shop_products SET title=:t,descr=:d,ton=:ton,stars=:s,prompt=:pr,active=:a WHERE id=:id AND bot_id=:b', { ...v, id: pid });
    else await run('INSERT INTO shop_products(bot_id,title,descr,ton,stars,prompt,active,created_at) VALUES(:b,:t,:d,:ton,:s,:pr,:a,:at)', { ...v, at: nowIso() });
  }
  await audit(uid, b.delete ? 'shop_product_delete' : 'shop_product_save', botId, String(pid));
  return { ok: true, state: await adminState() };
}

export async function adminOrderDecide(ctx, _q, b, params) {
  const { uid } = await guard(ctx, true); ownerOnly(uid);
  const id = Number(params.oid) || 0, done = b.done === true;
  // فقط یک‌بار: شرط status='paid' در خود UPDATE
  const [o] = await ret("UPDATE shop_orders SET status=:s,done_at=:at WHERE id=:id AND status='paid' RETURNING *", { s: done ? 'delivered' : 'refunded', at: nowIso(), id });
  if (!o) err('این سفارش قبلاً تعیین تکلیف شده.');
  if (!done) {
    try { await W.refund(o.user_id, o.cur, JSON.parse(o.trace || '[]')); }
    catch (e) { await run("UPDATE shop_orders SET status='paid',done_at=NULL WHERE id=:id", { id }); throw e; }
  }
  await tell(o.user_id, (done ? '✅ <b>سفارشت تحویل داده شد</b>\n' : '↩️ <b>سفارش رد شد و مبلغ به کیف پولت برگشت</b>\n') + esc(o.title));
  await audit(uid, done ? 'shop_order_done' : 'shop_order_refund', o.bot_id, String(id));
  return { ok: true, state: await adminState() };
}

export async function adminOrders(ctx, query) {
  const { uid } = await guard(ctx); ownerOnly(uid);
  const status = ['paid', 'delivered', 'refunded'].includes(query.status) ? query.status : '';
  const user = /^\d{1,15}$/.test(String(query.user || '')) ? Number(query.user) : 0;
  const rows = await all("SELECT * FROM shop_orders WHERE (:s='' OR status=:s) AND (:u=0 OR user_id=:u) ORDER BY id DESC LIMIT 100", { s: status, u: user });
  return { orders: rows.map(orderView) };
}
