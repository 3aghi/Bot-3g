// بازار ربات‌های مالک؛ معادل factory_shop.py نسخهٔ ۳۲.
// تحویل: «selfbot» (اشتراک سلف، خودکار داخل ربات سلفِ مالک)، «coin» (ارز ♥️ ربات ناشناس، خودکار) و «manual» (با تأیید مالک؛ مثل مدیریت گروه و ممبر).
// تفاوت صادقانه با v32: اکانت سلف فعلاً «خودِ کاربر تلگرام» (Business) است نه اکانت با شمارهٔ ورود؛ فعال‌سازی خودکار مدیریت گروه هنوز نیست (دستی).
import { notice } from '../notices.js';
import { api } from 'sdk';
import * as W from '../wallet/core.js';
import { all, get, run, ret, nowIso } from '../wallet/sql.js';
import { findBotKind } from '../catalog.js';
import * as F from '../factory.js';
import { guard, ownerOnly, err, audit, tell, esc, OWNER, motherUsername } from './guard.js';
import { sbDeliver } from '../sb/engine.js';
import { getS as sbGet, putS as sbSet } from '../sb/kit.js';

export const TIERS = ['normal', 'pro', 'promax', 'vip'];
export const TIER_FA = { normal: 'معمولی', pro: 'پرو', promax: 'پرو مکس', vip: 'VIP' };
export const DAYS = [1, 3, 7, 15, 30, 90];
export const GM_DAYS = [10, 30, 60, 120, 365];
const clip = (x, n) => String(x ?? '').trim().slice(0, n);
const human = (cur, units) => (cur === 'ton' ? units / W.NANO : units);
const productView = p => {
  const delivery = p.delivery || 'manual', code = p.code || '', parts = code.split(':');
  const v = { id: p.id, bot_id: p.bot_id, title: p.title, descr: p.descr, prompt: p.prompt, active: p.active, ton: p.ton / W.NANO, stars: p.stars, delivery, code };
  if ((delivery === 'selfbot' || delivery === 'mselfbot') && parts.length === 3) { v.tier = parts[1]; v.days = Number(parts[2]); }
  if (delivery === 'sticker_order' && parts.length === 2) v.days = Number(parts[1]);
  if (delivery === 'coin') v.coin = Number(parts[1]) || 0;
  return v;
};
const stickerQuantity = field => { try { const x = JSON.parse(field || '{}'); return Math.max(1, Number(x.quantity) || 1); } catch { return 1; } };
const orderField = o => { if (o.delivery !== 'sticker_order') return o.field; try { const x = JSON.parse(o.field || '{}'); return 'تعداد حساب: ' + stickerQuantity(o.field) + '\nگروه: ' + String(x.group || '') + '\nپک: ' + String(x.pack || ''); } catch { return o.field; } };
const orderView = o => ({ id: o.id, user_id: o.user_id, bot_id: o.bot_id, product_id: o.product_id, title: o.title, cur: o.cur, amount: human(o.cur, o.amount), quantity: o.delivery === 'sticker_order' ? stickerQuantity(o.field) : 1, field: orderField(o), delivery: o.delivery || '', status: o.status, result: o.result, created_at: o.created_at });
async function factoryStickerDeliver(payload) {
  const host = F.host(); if (!host) throw new Error('میزبان سلف‌ساز در دسترس نیست.');
  const bots = (await ownerBots()).filter(b => b.kind === 'selfbot' && b.status === 'running' && b.deploymentRef);
  let last = null;
  for (const bot of bots) {
    try {
      const result = await host.deliver(bot.deploymentRef, payload);
      if (result && result.error) throw new Error(String(result.error));
      return result;
    } catch (e) { last = e; }
  }
  throw last || new Error('سلف‌ساز مالک روشن یا در دسترس نیست.');
}
const motherStickerCapacity = async () => {
  try {
    const r = await factoryStickerDeliver({ stickerCapacity: true });
    for (const id of (r.expired_order_ids || [])) await run("UPDATE shop_orders SET status='expired',result='مدت سفارش تمام شد',done_at=:at WHERE id=:id AND status='delivered'", { id: Number(id), at: nowIso() });
    for (const id of (r.failed_order_ids || [])) await run("UPDATE shop_orders SET status='failed',result='تمام حساب‌های سفارش از دسترس خارج شدند',done_at=:at WHERE id=:id AND status='delivered'", { id: Number(id), at: nowIso() });
    for (const item of (r.active_order_counts || [])) await run("UPDATE shop_orders SET field=json_set(field,'$.active_quantity',:q) WHERE id=:id AND status='delivered'", { id: Number(item.order_id), q: Math.max(0, Number(item.active) || 0) });
    const pending = await get("SELECT COALESCE(SUM(CASE WHEN json_valid(o.field) THEN COALESCE(CAST(json_extract(o.field,'$.quantity') AS INTEGER),1) ELSE 1 END),0) AS n FROM shop_orders o JOIN shop_products sp ON sp.id=o.product_id WHERE sp.delivery='sticker_order' AND o.status='paid'");
    const total = Number(r.total) || 0, active = Number(r.active) || 0, pendingCount = Number(pending?.n || 0);
    return { total, active, available: Math.max(0, Math.min(Number(r.available) || 0, total - active - pendingCount)) };
  } catch { return { total: 0, active: 0, available: 0 }; }
};
const ownerBots = () => all('SELECT id,kind,displayName,botUsername,status,deploymentRef,configJson FROM child_bots WHERE ownerTelegramId=:o ORDER BY id LIMIT 100', { o: String(OWNER) });
const botView = b => ({ bot_id: b.id, kind: b.kind, name: findBotKind(b.kind)?.name || b.kind, username: b.botUsername || '', status: b.status });
async function ownBot(id) {
  const row = await get('SELECT id FROM child_bots WHERE id=:id AND ownerTelegramId=:o', { id: Number(id) || 0, o: String(OWNER) });
  if (!row) err('فقط ربات‌های خودِ مالک در بازار می‌آیند.', 403);
  return row.id;
}

export async function marketGet(ctx) {
  const { uid } = await guard(ctx);
  await ensureMotherSelf();
  const products = await all('SELECT * FROM shop_products WHERE active=1 ORDER BY id LIMIT 500');
  const stickerCapacity = await motherStickerCapacity();
  const sbOn = (await sbGet('sb_on', '1')) === '1', mu = await motherUsername().catch(() => '');
  const windows = [];
  // سلف هوشمند (Business) مستقیم روی خود ربات مادر؛ بدون نیاز به ربات سلف‌ساز (محصولات با bot_id=0)
  const motherBiz = products.filter(p => p.bot_id === 0 && p.delivery === 'mselfbot');
  if (sbOn && motherBiz.length) windows.push({ bot_id: '0m', kind: 'selfbot', model: 'biz', name: 'سلف هوشمند (بدون ورود اکانت)', username: mu, status: 'running', products: motherBiz.map(productView) });
  const stickerProducts = products.filter(p => Number(p.bot_id) === 0 && p.delivery === 'sticker_order');
  let stickerUsd = {}; try { stickerUsd = JSON.parse(await sbGet('sticker_usd_grid', '{}') || '{}') || {}; } catch { stickerUsd = {}; }
  if (stickerProducts.length) windows.push({ bot_id: 'sticker', kind: 'sticker_order', model: 'sticker', name: 'کمپین استیکر گروه', descr: 'ظرفیت آزاد فعلی: ' + stickerCapacity.available + ' حساب', status: stickerCapacity.available > 0 ? 'running' : 'capacity_full', capacity: stickerCapacity.available, products: stickerProducts.map(p => ({ ...productView(p), usd: Math.round(Number(stickerUsd[String(Number(String(p.code || '').split(':')[1]))] || 0) * 1000000) })) });
  for (const b of await ownerBots()) {
    const mine = products.filter(p => p.bot_id === b.id);
    windows.push({ ...botView(b), products: mine.filter(p => p.delivery !== 'mselfbot').map(productView),
      ...(b.kind === 'selfbot' ? { model: 'acct', name: 'سلف کامل (با ورود اکانت)', accounts: [{ id: uid, username: '', phone: 'اکانت تلگرام من', tier: 'normal', active: false, days_left: 0 }], vip_allowed: true } : {}) });
    // مدل «ساده»: خودِ ربات کارخانه سلف Business است (بدون ورود اکانت، روی سرور تلگرام)
    const biz = mine.filter(p => p.delivery === 'mselfbot');
    if (b.kind === 'selfbot' && sbOn && biz.length && !motherBiz.length) windows.push({ ...botView(b), bot_id: `${b.id}m`, model: 'biz', name: 'سلف هوشمند (بدون ورود اکانت)', username: mu, status: 'running', products: biz.map(productView) });
  }
  const shown = [];
  for (const w of windows) { const cfgId = w.bot_id === 'sticker' ? -1 : (parseInt(w.bot_id, 10) || 0); const c = await winCfg(cfgId); if (c.hide) continue; if (c.title) w.name = c.title; if (c.descr) w.descr = c.descr; shown.push(w); }
  const orders = await all('SELECT shop_orders.*,shop_products.delivery AS delivery FROM shop_orders LEFT JOIN shop_products ON shop_products.id=shop_orders.product_id WHERE shop_orders.user_id=:u ORDER BY shop_orders.id DESC LIMIT 30', { u: uid });
  const bal = await W.balances(uid);
  return { windows: shown, orders: orders.map(orderView), wallet: { ton: bal.ton / W.NANO, stars: bal.stars, usd: bal.usd / 1000000 }, tiers: { order: TIERS, fa: TIER_FA }, days: DAYS, sticker_capacity: stickerCapacity };
}

const daysFromStickerCode = code => Number(String(code || '').split(':')[1]) || 1;

export async function marketBuy(ctx, _q, b) {
  const { u, uid } = await guard(ctx, true);
  const cur = String(b.cur || '');
  if (!W.CUR_OK.includes(cur)) err('ارز نامعتبر است.');
  const p = await get('SELECT * FROM shop_products WHERE id=:id AND active=1', { id: Number(b.product_id) || 0 });
  if (!p) err('این محصول در دسترس نیست.');
  const local = p.delivery === 'mselfbot';
  const stickerOrder = p.delivery === 'sticker_order' && Number(p.bot_id) === 0;
  const bot = ((local || stickerOrder) && Number(p.bot_id) === 0) ? { id: 0, kind: 'mother', status: 'running' } : await get('SELECT id,kind,deploymentRef,status FROM child_bots WHERE id=:id AND ownerTelegramId=:o', { id: p.bot_id, o: String(OWNER) });
  if (!bot) err('این ربات در بازار نیست.');
  const auto = p.delivery === 'selfbot' || p.delivery === 'coin' || p.delivery === 'groupmgr';
  const parts = String(p.code || '').split(':');
  if (local && (await sbGet('sb_on', '1')) !== '1') err('این سلف الان فروخته نمی‌شود.');
  if (local && !TIERS.includes(parts[1])) err('محصول نامعتبر است.');
  if (auto) {
    if (!F.host() || !bot.deploymentRef) err('این محصول تحویل خودکار دارد و ربات مقصد الان روی میزبان در دسترس نیست؛ کمی بعد دوباره تلاش کن.');
    if (bot.status !== 'running') err('ربات مقصد الان خاموش است؛ مالک باید روشنش کند.');
    if (p.delivery === 'selfbot' && !TIERS.includes(parts[1])) err('محصول نامعتبر است.');
  }
  let unitPrice = Number(cur === 'ton' ? p.ton : cur === 'stars' ? p.stars : 0);
  if (stickerOrder && cur === 'usd') {
    let usdGrid = {}; try { usdGrid = JSON.parse(await sbGet('sticker_usd_grid', '{}') || '{}') || {}; } catch { usdGrid = {}; }
    unitPrice = Math.round(Number(usdGrid[String(daysFromStickerCode(p.code))] || 0) * 1000000);
  }
  if (!(unitPrice > 0)) err('این محصول با این ارز فروخته نمی‌شود یا قیمت آن ثبت نشده است.');
  const quantity = stickerOrder ? (b.quantity === undefined || b.quantity === null || b.quantity === '' ? 1 : Number(b.quantity)) : 1;
  if (stickerOrder && (!Number.isSafeInteger(quantity) || quantity < 1)) err('تعداد باید یک عدد صحیح مثبت باشد.');
  const price = unitPrice * quantity;
  if (!Number.isSafeInteger(price) || price <= 0 || price > 1e15) err('مبلغ کل سفارش از محدودهٔ مجاز خارج است.');
  let field = clip(b.field, stickerOrder ? 1000 : 600);
  let stickerInput = null;
  if (stickerOrder) {
    const partsField = field.includes('|') ? field.split('|') : field.split(/\r?\n/);
    const group = clip(partsField[0], 300), pack = clip(partsField[1], 300);
    if (!group || !pack || (!/^(?:https?:\/\/)?(?:t\.me|telegram\.me)\/(?:\+[A-Za-z0-9_-]+|joinchat\/[A-Za-z0-9_-]+|[A-Za-z][A-Za-z0-9_]{3,31}\/?)$/i.test(group) && !/^@[A-Za-z][A-Za-z0-9_]{3,31}$/.test(group))) err('لینک گروه معتبر نیست.');
    if (!/^(?:https?:\/\/)?(?:t\.me|telegram\.me)\/(?:addstickers|addemoji)\/[A-Za-z0-9_]{4,64}$/i.test(pack)) err('لینک پک استیکر معتبر نیست.');
    stickerInput = { group, pack, quantity }; field = JSON.stringify(stickerInput);
  }
  if (p.prompt && !field) err(`«${p.prompt}» را وارد کن.`);
  let stickerCap = null;
  if (stickerOrder) {
    stickerCap = await motherStickerCapacity();
    if (!stickerCap.total || quantity > stickerCap.available) err('ظرفیت آزاد فعلی فقط ' + Number(stickerCap.available || 0) + ' حساب است؛ تعداد را کاهش بده.');
  }
  const used = await W.spend(uid, cur, price, `بازار: ${p.title}`, `shop:${p.id}`);
  if (!used) err(`موجودی کافی نیست؛ ${W.human(cur, price)} لازم است.`);
  let order;
  try {
    if (stickerOrder) {
      [order] = await ret("INSERT INTO shop_orders(user_id,bot_id,product_id,title,cur,amount,field,status,result,trace,created_at) SELECT :u,:b,:p,:t,:c,:a,:f,'paid','',:tr,:at WHERE COALESCE((SELECT SUM(CASE WHEN json_valid(o.field) THEN CASE WHEN o.status='paid' THEN COALESCE(CAST(json_extract(o.field,'$.quantity') AS INTEGER),1) ELSE COALESCE(CAST(json_extract(o.field,'$.active_quantity') AS INTEGER),CAST(json_extract(o.field,'$.quantity') AS INTEGER),1) END ELSE 1 END FROM shop_orders o JOIN shop_products sp ON sp.id=o.product_id WHERE sp.delivery='sticker_order' AND o.status IN ('paid','delivered')),0) + :qty <= :cap RETURNING *",
        { u: uid, b: p.bot_id, p: p.id, t: p.title, c: cur, a: price, f: field, tr: JSON.stringify(used), at: nowIso(), cap: stickerCap.total, qty: quantity });
    } else {
      [order] = await ret("INSERT INTO shop_orders(user_id,bot_id,product_id,title,cur,amount,field,status,result,trace,created_at) VALUES(:u,:b,:p,:t,:c,:a,:f,'paid','',:tr,:at) RETURNING *",
        { u: uid, b: p.bot_id, p: p.id, t: p.title, c: cur, a: price, f: field, tr: JSON.stringify(used), at: nowIso() });
    }
    if (!order) throw new Error('order not stored');
  } catch (e) {
    await W.refund(uid, cur, used);
    console.error('shop order failed', e?.message || e);
    await notice('error', 'سفارش فروشگاه', `ثبت سفارش «${p.title}» ناموفق بود (هزینه برگشت): ${String(e?.message || e).slice(0, 150)}`);
    err('ثبت سفارش ناموفق بود؛ هزینه برگشت.');
  }
  await audit(uid, 'mini_shop_buy', p.bot_id, `${p.title} ${cur} ${price} ${stickerOrder ? 'qty=' + quantity : ''}`);
  if (auto || local) {
    try {
      const payload = (p.delivery === 'selfbot' || local) ? { uid, tier: parts[1], days: Number(parts[2]) } : p.delivery === 'groupmgr' ? { uid, days: Number(parts[1]), ref: field } : { uid, amount: Number(parts[1]) };
      if (local) await sbDeliver(payload); else await F.host().deliver(bot.deploymentRef, payload);
      [order] = await ret("UPDATE shop_orders SET status='delivered',result=:r,done_at=:at WHERE id=:id RETURNING *", { r: 'تحویل خودکار', at: nowIso(), id: order.id });
    } catch (e) {
      let rf = true; try { await W.refund(uid, cur, used); } catch { rf = false; }
      await notice(rf ? 'warn' : 'error', 'تحویل سفارش', `«${p.title}» برای ${uid}: ${String(e?.message || e).slice(0, 150)}${rf ? ' (هزینه برگشت)' : ' — ⚠ بازگشت پول انجام نشد، دستی برگردان!'}`);
      await run("UPDATE shop_orders SET status='refunded',result=:r,done_at=:at WHERE id=:id", { r: String(e?.message || e).slice(0, 200), at: nowIso(), id: order.id });
      { const m = String(e?.message || ''); err((/[\u0600-\u06FF]/.test(m) ? m : 'تحویل ناموفق بود') + ' — هزینه به کیف پولت برگشت.'); }
    }
    await tell(uid, `✅ <b>خرید انجام شد</b>\n${esc(p.title)}`);
    await tell(OWNER, `🛒 فروش خودکار: ${esc(p.title)} · ${W.human(cur, price)} · <code>${uid}</code>`);
    const bal0 = await W.balances(uid);
    return { ok: true, order: orderView(order), wallet: { ton: bal0.ton / W.NANO, stars: bal0.stars, usd: bal0.usd / 1000000 } };
  }
  if (stickerOrder) {
    await tell(OWNER, `🎨 <b>درخواست کمپین استیکر گروه</b> #${order.id}\n👤 <code>${uid}</code> · ${daysFromStickerCode(p.code)} روز · <b>${quantity} حساب</b>\nمبلغ: ${W.human(cur, price)}\nگروه: ${esc(stickerInput.group)}\nپک: ${esc(stickerInput.pack)}\n⚠️ پک را از نظر محتوای نامناسب بررسی کن؛ فقط در صورت تأیید، سفارش را تأیید کن.`);
  } else {
    await tell(OWNER, `🛒 <b>سفارش جدید</b>\n${esc(p.title)}\n👤 ${esc(u.first_name || '')} (<code>${uid}</code>)${field ? `\n📝 ${esc(field)}` : ''}\n💰 ${W.human(cur, price)}\n\nاز مینی‌اپ ← مدیریت ← بازار تحویل بده.`);
  }
  const bal = await W.balances(uid);
  return { ok: true, order: orderView(order), wallet: { ton: bal.ton / W.NANO, stars: bal.stars, usd: bal.usd / 1000000 } };
}

// ───── مالک ─────
const uploaderTier = b => { try { return JSON.parse(b.configJson || '{}').tier || 'normal'; } catch { return 'normal'; } };
async function uploaderConfig() {
  let fj = []; try { fj = JSON.parse(await W.setting('up:fj', '[]')) || []; } catch { fj = []; }
  return { managed: (await W.setting('up:managed', '0')) === '1', ad_text: await W.setting('up:ad_text', ''), ad_btn: await W.setting('up:ad_btn', ''), ad_url: await W.setting('up:ad_url', ''), fj: Array.isArray(fj) ? fj : [] };
}
async function pushUploaderConfig(cfg) {
  if (!cfg.managed) return { applied: 0, failed: [] };
  const host = F.host(); if (!host) return { applied: 0, failed: ['HOST_UNAVAILABLE'] };
  const free = (await ownerBots()).filter(b => b.kind === 'uploader' && uploaderTier(b) === 'normal' && b.status === 'running' && b.deploymentRef);
  const results = await Promise.all(free.map(async b => {
    try { await host.deliver(b.deploymentRef, { adminGlobalConfig: cfg }); return { ok: true, id: b.id }; }
    catch (e) { return { ok: false, id: b.id, error: String(e?.message || e).slice(0, 100) }; }
  }));
  return { applied: results.filter(x => x.ok).length, failed: results.filter(x => !x.ok) };
}
async function adminState() {
  const products = await all('SELECT * FROM shop_products ORDER BY id LIMIT 800');
  const mine0 = products.filter(p => p.bot_id === 0 && p.delivery === 'mselfbot'), grid0 = {}, stickerGrid = {};
  let stickerUsd = {}; try { stickerUsd = JSON.parse(await sbGet('sticker_usd_grid', '{}') || '{}') || {}; } catch { stickerUsd = {}; }
  for (const p of products.filter(x => Number(x.bot_id) === 0 && x.delivery === 'sticker_order')) { const d = Number(String(p.code || '').split(':')[1]); if (d) stickerGrid[d] = { ton: p.ton / W.NANO, stars: p.stars, usd: Number(stickerUsd[String(d)] || 0) }; }
  for (const p of mine0) { const c = String(p.code || '').split(':'); if (c.length === 3) grid0[c[1] + ':' + c[2]] = { ton: p.ton / W.NANO, stars: p.stars }; }
  const mother = { bot_id: 0, kind: 'selfbot', name: 'سلف هوشمند (ربات مادر)', username: '', status: 'running', products: [], grid: grid0, mgrid: grid0, sticker_grid: stickerGrid, snow: {}, vip_allowed: true, mother: true };
  const owned = await ownerBots();
  const bots = [...owned.map(b => {
    const mine = products.filter(p => p.bot_id === b.id), grid = {}, mgrid = {}, gm = {};
    for (const p of mine) {
      const c = String(p.code || '').split(':');
      if (p.delivery === 'selfbot' && c.length === 3) grid[c[1] + ':' + c[2]] = { ton: p.ton / W.NANO, stars: p.stars };
      if (p.delivery === 'mselfbot' && c.length === 3) mgrid[c[1] + ':' + c[2]] = { ton: p.ton / W.NANO, stars: p.stars };
      if (String(p.code || '').startsWith('gm:')) gm['d' + c[1]] = { ton: p.ton / W.NANO, stars: p.stars };
    }
    return { ...botView(b), products: mine.filter(p => p.delivery !== 'selfbot' && !String(p.code || '').startsWith('gm:')).map(productView), ...(b.kind === 'selfbot' ? { grid, mgrid, snow: {}, vip_allowed: true } : {}), ...(b.kind === 'groupmgr' ? { gm: gm } : {}) };
  }), mother];
  const host = F.host();
  const upCfg = await uploaderConfig();
  const uploaderSync = await pushUploaderConfig(upCfg);
  const uploaders = await Promise.all(owned.filter(b => b.kind === 'uploader').map(async b => {
    let wide_on = false;
    try { if (host && b.deploymentRef && b.status === 'running') wide_on = !!(await host.deliver(b.deploymentRef, { adminWideState: 1 })).wide_on; } catch { /* ربات خاموش یا میزبان در دسترس نیست */ }
    return { bot_id: b.id, name: b.displayName || 'آپلودر', username: b.botUsername || '', status: b.status, wide_on, free: uploaderTier(b) === 'normal', tier: uploaderTier(b) };
  }));
  const orders = await all("SELECT shop_orders.*,shop_products.delivery AS delivery,shop_products.code AS code FROM shop_orders LEFT JOIN shop_products ON shop_products.id=shop_orders.product_id WHERE shop_orders.status='paid' ORDER BY shop_orders.id LIMIT 50");
  for (const b of bots) b.win = await winCfg(b.bot_id);
  const stickerCapacity = await motherStickerCapacity();
  return { sb_on: (await sbGet('sb_on', '1')) === '1', bots, uploaders, upCfg, uploaderSync, orders: orders.map(orderView), tiers: TIERS, tier_fa: TIER_FA, days: DAYS, gm_days: GM_DAYS, sticker_capacity: stickerCapacity };
}
export async function adminMarketGet(ctx) { const { uid } = await guard(ctx); ownerOnly(uid); return adminState(); }

export async function adminUploaderWide(ctx, _q, b) {
  const { uid } = await guard(ctx, true); ownerOnly(uid);
  const bot = await get("SELECT id,deploymentRef,status,configJson FROM child_bots WHERE id=:id AND ownerTelegramId=:o AND kind='uploader'", { id: Number(b.bot_id) || 0, o: String(OWNER) });
  if (!bot) err('آپلودر متعلق به مالک پیدا نشد.');
  if (uploaderTier(bot) !== 'normal') err('مدیریت شبکهٔ آپلودر رایگان فقط روی نسخهٔ رایگان اعمال می‌شود.');
  if (!bot.deploymentRef || !F.host()) err('میزبان آپلودر در دسترس نیست.');
  if (bot.status !== 'running') err('اول آپلودر را روشن کن.');
  try { await F.host().deliver(bot.deploymentRef, { adminWideSet: b.on === true }); }
  catch (e) { err('تنظیم آپلودر ذخیره نشد: ' + String(e?.message || e).slice(0, 100)); }
  await audit(uid, 'market_uploader_wide', bot.id, b.on ? 'on' : 'off');
  return { state: await adminState() };
}

export async function adminUploaderConfig(ctx, _q, b) {
  const { uid } = await guard(ctx, true); ownerOnly(uid);
  const action = String(b.action || '');
  let cfg = await uploaderConfig();
  if (action === 'save') {
    cfg.ad_text = clip(b.ad_text, 500);
    cfg.ad_btn = clip(b.ad_btn, 40);
    cfg.ad_url = clip(b.ad_url, 300);
    if (!!cfg.ad_btn !== !!cfg.ad_url) err('متن دکمه و لینک باید هر دو وارد شوند یا هر دو خالی باشند.');
    if (cfg.ad_url && !/^https?:\/\//i.test(cfg.ad_url)) err('لینک دکمه باید با http:// یا https:// شروع شود.');
    await W.setSetting('up:managed', '1');
    await W.setSetting('up:ad_text', cfg.ad_text);
    await W.setSetting('up:ad_btn', cfg.ad_btn);
    await W.setSetting('up:ad_url', cfg.ad_url);
  } else if (action === 'fj_add') {
    const raw = clip(b.ref, 160);
    const ref = /^-?\d{5,16}$/.test(raw) ? Number(raw) : /^@?[A-Za-z]\w{4,31}$/.test(raw) ? '@' + raw.replace(/^@/, '') : /^https?:\/\/t\.me\/[A-Za-z]\w{4,31}\/?$/i.test(raw) ? '@' + raw.split('/').filter(Boolean).pop() : null;
    if (ref === null) err('@username، لینک عمومی t.me/نام یا آیدی عددی کانال را وارد کن.');
    if (cfg.fj.length >= 5) err('حداکثر ۵ کانال جوین اجباری.');
    let info, url;
    try {
      info = await api.getChat({ chat_id: ref });
      const me = await api.getMe(), member = await api.getChatMember({ chat_id: info.id, user_id: me.id });
      const status = typeof member.status === 'object' ? (member.status.value || '') : member.status;
      if (!['administrator', 'creator'].includes(status)) err('ربات مادر باید در کانال ادمین باشد.');
      url = info.username ? `https://t.me/${info.username}` : info.invite_link || (await api.createChatInviteLink({ chat_id: info.id, name: 'factory-uploader-fj' })).invite_link;
    } catch (e) { if (e?.status || String(e?.message || '').includes('ادمین')) throw e; err('کانال پیدا نشد یا ربات مادر دسترسی لازم ندارد.'); }
    if (cfg.fj.some(x => String(x.chat_id) === String(info.id))) err('این کانال قبلاً اضافه شده.');
    cfg.fj.push({ chat_id: info.id, title: info.title || String(info.id), url });
    await W.setSetting('up:managed', '1');
    await W.setSetting('up:fj', JSON.stringify(cfg.fj));
  } else if (action === 'fj_del') {
    cfg.fj = cfg.fj.filter(x => String(x.chat_id) !== String(b.chat_id));
    await W.setSetting('up:managed', '1');
    await W.setSetting('up:fj', JSON.stringify(cfg.fj));
  } else err('عملیات تنظیمات آپلودر نامعتبر است.');
  cfg = await uploaderConfig();
  const pushed = await pushUploaderConfig(cfg);
  await audit(uid, 'market_uploader_config', 0, { action, applied: pushed.applied, failed: pushed.failed.length });
  return { state: await adminState(), applied: pushed.applied, failed: pushed.failed };
}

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
    if (!ton && !stars) err('حداقل یک قیمت (گرام یا استارز) بگذار.');
    const coin = Number(String(b.coin ?? '').replace(/[^\d]/g, '')) || 0;
    if (coin && (coin > 1_000_000 || !(await get("SELECT id FROM child_bots WHERE id=:id AND kind='anonbot'", { id: botId })))) err('تحویل خودکار ارز فقط برای ربات چت ناشناس است (حداکثر ۱٬۰۰۰٬۰۰۰).');
    const v = { b: botId, t: title, d: clip(b.descr, 400), ton, s: stars, pr: coin ? '' : clip(b.prompt, 120), a: b.active === false ? 0 : 1, dl: coin ? 'coin' : 'manual', cd: coin ? 'coin:' + coin : '' };
    if (pid) await run('UPDATE shop_products SET title=:t,descr=:d,ton=:ton,stars=:s,prompt=:pr,active=:a,delivery=:dl,code=:cd WHERE id=:id AND bot_id=:b AND delivery IN (\'manual\',\'coin\')', { ...v, id: pid });
    else await run('INSERT INTO shop_products(bot_id,title,descr,ton,stars,prompt,active,created_at,delivery,code) VALUES(:b,:t,:d,:ton,:s,:pr,:a,:at,:dl,:cd)', { ...v, at: nowIso() });
  }
  await audit(uid, b.delete ? 'shop_product_delete' : 'shop_product_save', botId, String(pid));
  return { ok: true, state: await adminState() };
}

export async function adminOrderDecide(ctx, _q, b, params) {
  const { uid } = await guard(ctx, true); ownerOnly(uid);
  const id = Number(params.oid) || 0, done = b.done === true;
  const o = await get("SELECT shop_orders.*,shop_products.delivery AS delivery,shop_products.code AS code FROM shop_orders LEFT JOIN shop_products ON shop_products.id=shop_orders.product_id WHERE shop_orders.id=:id AND shop_orders.status='paid'", { id });
  if (!o) err('این سفارش قبلاً تعیین تکلیف شده.');
  if (o.delivery === 'sticker_order' && done) {
    let details; try { details = JSON.parse(o.field || '{}'); } catch { details = null; }
    if (!details || !details.group || !details.pack) err('اطلاعات گروه یا پک سفارش ناقص است.');
    const days = daysFromStickerCode(o.code);
    let started = null, startError = null;
    try {
      started = await factoryStickerDeliver({ stickerApprove: { order_id: id, uid: o.user_id, days, quantity: stickerQuantity(o.field), group: details.group, pack: details.pack } });
      const [updatedSticker] = await ret("UPDATE shop_orders SET status='delivered',result=:r,done_at=:at WHERE id=:id AND status='paid' RETURNING *", { r: 'فعال شد: ' + stickerQuantity(o.field) + ' حساب تا ' + new Date(started.expires_at * 1000).toISOString(), at: nowIso(), id });
      if (!updatedSticker) {
        const current = await get("SELECT status FROM shop_orders WHERE id=:id", { id });
        if (current?.status !== 'delivered') throw new Error('ORDER_STATE_CHANGED');
      }
    } catch (e) { startError = e; }
    if (startError) {
      if (started) {
        try { await factoryStickerDeliver({ stickerCancel: { order_id: id } }); }
        catch (ce) { await notice('error', 'لغو کمپین استیکر', 'سفارش #' + id + ' فعال شد اما لغو جبرانی ناموفق بود: ' + String(ce?.message || ce)); }
      }
      // ادعای اتمیک: فقط یک مسیر (رد/لغو هم‌زمان یا همین مسیر) حق بازگشت وجه دارد؛ جلوگیری از بازگشت دوباره.
      const [claimed] = await ret("UPDATE shop_orders SET status='refunded',result=:r,done_at=:at WHERE id=:id AND status='paid' RETURNING id", { r: String(startError?.message || startError).slice(0, 200), at: nowIso(), id });
      if (!claimed) return { ok: true, state: await adminState() };
      try { await W.refund(o.user_id, o.cur, JSON.parse(o.trace || '[]')); }
      catch (rf) {
        await run("UPDATE shop_orders SET status='paid',done_at=NULL WHERE id=:id AND status='refunded'", { id });
        await notice('error', 'بازگشت وجه کمپین استیکر', 'سفارش #' + id + ' فعال نشد و بازگشت وجه انجام نشد؛ سفارش برای بررسی دوباره باز ماند: ' + String(rf?.message || rf));
        throw rf;
      }
      await tell(o.user_id, '↩️ پک یا گروه تأیید نشد/قابل استفاده نبود؛ مبلغ سفارش به کیف پولت برگشت.');
      return { ok: true, state: await adminState() };
    }
    await tell(o.user_id, '✅ <b>کمپین استیکر گروه فعال شد</b>\n' + esc(o.title) + '\nتعداد حساب: ' + stickerQuantity(o.field) + '\nمدت: ' + days + ' روز\nپایان: ' + new Date(started.expires_at * 1000).toISOString().slice(0, 10) + '\nتوجه: اگر اکانت از گروه حذف شود، ارسال آن سفارش متوقف می‌شود.');
    await audit(uid, 'shop_sticker_order_start', o.bot_id, String(id));
    return { ok: true, state: await adminState() };
  }
  const [updated] = await ret("UPDATE shop_orders SET status=:s,done_at=:at WHERE id=:id AND status='paid' RETURNING *", { s: done ? 'delivered' : 'refunded', at: nowIso(), id });
  if (!updated) err('این سفارش قبلاً تعیین تکلیف شده.');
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
  const status = ['paid', 'delivered', 'refunded', 'expired', 'failed'].includes(query.status) ? query.status : '';
  const user = /^\d{1,15}$/.test(String(query.user || '')) ? Number(query.user) : 0;
  const rows = await all("SELECT shop_orders.*,shop_products.delivery AS delivery FROM shop_orders LEFT JOIN shop_products ON shop_products.id=shop_orders.product_id WHERE (:s='' OR shop_orders.status=:s) AND (:u=0 OR shop_orders.user_id=:u) ORDER BY shop_orders.id DESC LIMIT 100", { s: status, u: user });
  return { orders: rows.map(orderView) };
}

/** مبلغ هر خانهٔ جدول (خالی = فروخته نمی‌شود) → [ton, stars] یا خطا. */
function cell(g) {
  const units = (cur, raw) => (String(raw ?? '').trim() ? W.toUnits(cur, raw) : 0);
  const ton = units('ton', g?.ton), stars = units('stars', g?.stars);
  if (ton === null || stars === null || ton < 0 || stars < 0 || ton > 1e15 || stars > 1e9) err('قیمت نامعتبر است (استارز باید عدد صحیح باشد).');
  return [ton, stars];
}
async function upsertCoded(botId, code, delivery, title, descr, prompt, ton, stars) {
  const ex = await get('SELECT id FROM shop_products WHERE bot_id=:b AND code=:c', { b: botId, c: code });
  if (!ton && !stars) { if (ex) await run('DELETE FROM shop_products WHERE id=:id', { id: ex.id }); return; }
  if (ex) await run('UPDATE shop_products SET title=:t,descr=:d,prompt=:p,ton=:ton,stars=:s,active=1,delivery=:dl WHERE id=:id', { dl: delivery, t: title, d: descr, p: prompt, ton, s: stars, id: ex.id });
  else await run('INSERT INTO shop_products(bot_id,title,descr,prompt,ton,stars,active,created_at,code,delivery) VALUES(:b,:t,:d,:p,:ton,:s,1,:at,:c,:dl)', { b: botId, t: title, d: descr, p: prompt, ton, s: stars, at: nowIso(), c: code, dl: delivery });
}
/** جدول قیمت اشتراک سلف: grid = { "tier:days": {ton, stars} } */
export async function adminSelfOn(ctx, _q, b) {
  const { uid } = await guard(ctx, true); ownerOnly(uid);
  await sbSet('sb_on', b.on === false ? '0' : '1'); await audit(uid, 'shop_self_on', 0, b.on === false ? '0' : '1'); return { ok: true, state: await adminState() };
}
export async function adminSelfGrid(ctx, _q, b) {
  const { uid } = await guard(ctx, true); ownerOnly(uid);
  if (Number(b.bot_id) === 0) {
    for (const t of TIERS) for (const d of DAYS) {
      const [ton, stars] = cell(((b.mgrid || b.grid) || {})[t + ':' + d]);
      await upsertCoded(0, `mself:${t}:${d}`, 'mselfbot', `سلف هوشمند ${TIER_FA[t]} · ${d} روز`, 'بدون ورود اکانت: ربات کارخانه را در تنظیمات تلگرام (Chat Automation) وصل می‌کنی؛ فعال‌سازی خودکار و تمدید با خرید دوباره.', '', ton, stars);
    }
    await audit(uid, 'shop_self_grid', 0, ''); return { ok: true, state: await adminState() };
  }
  const botId = await ownBot(b.bot_id);
  if (!(await get("SELECT id FROM child_bots WHERE id=:id AND kind='selfbot'", { id: botId }))) err('این ربات سلف‌ساز نیست.');
  for (const t of TIERS) for (const d of DAYS) {
    const [ton, stars] = cell((b.grid || {})[t + ':' + d]);
    await upsertCoded(botId, `self:${t}:${d}`, 'selfbot', `اشتراک سلف ${TIER_FA[t]} · ${d} روز`, 'فعال‌سازی خودکار؛ خرید دوباره مدت را اضافه می‌کند.', '', ton, stars);
  }
  if (b.mgrid) for (const t of TIERS) for (const d of DAYS) {
    const [ton, stars] = cell(b.mgrid[t + ':' + d]);
    await upsertCoded(botId, `mself:${t}:${d}`, 'mselfbot', `سلف هوشمند ${TIER_FA[t]} · ${d} روز`, 'بدون ورود اکانت: ربات کارخانه را در تنظیمات تلگرام (Chat Automation) وصل می‌کنی؛ فعال‌سازی فوری.', '', ton, stars);
  }
  await audit(uid, 'shop_self_grid', botId, '');
  return { ok: true, state: await adminState() };
}
/** قیمت واحد هر حساب در چهار مدت کمپین استیکر گروه روی ربات مادر. */
export async function adminStickerGrid(ctx, _q, b) {
  const { uid } = await guard(ctx, true); ownerOnly(uid);
  const grid = b.grid || {}, usdGrid = {};
  for (const d of [1, 7, 15, 30]) {
    const item = grid[String(d)] || {};
    const [ton, stars] = cell(item);
    const usd = String(item.usd ?? '').trim() ? Number(item.usd) : 0;
    if (!Number.isFinite(usd) || usd < 0 || usd > 1000000) err('قیمت دلاری نامعتبر است.');
    if (!ton && !stars && usd) err('برای فروش آنلاین باید قیمت TON یا Stars هم تعیین شود؛ دلار فعلاً فقط نرخ اعلامی است.');
    if (usd) usdGrid[String(d)] = Math.round(usd * 10000) / 10000;
    await upsertCoded(0, 'sticker:' + d, 'sticker_order', 'کمپین استیکر گروه · ' + d + ' روز',
      'قیمت درج‌شده برای هر حساب است. تعداد حساب را خود مشتری انتخاب می‌کند؛ حساب‌های سفارش با هم وارد گروه می‌شوند و پس از پایان مدت خارج می‌شوند. فقط گروهی را ثبت کن که اجازهٔ مدیر برای ارسال در آن داری. پک پیش از شروع توسط مالک بررسی می‌شود.',
      'لینک گروهی که اجازهٔ ارسال در آن داری | لینک پک استیکر (با علامت | جدا کن)', ton, stars);
  }
  await sbSet('sticker_usd_grid', JSON.stringify(usdGrid));
  await audit(uid, 'shop_sticker_grid', 0, '');
  return { ok: true, state: await adminState() };
}

/** جدول مدت‌های اشتراک ربات مدیریت گروه (تحویل خودکار): grid = { days: {ton, stars} } */
export async function adminDaysGrid(ctx, _q, b) {
  const { uid } = await guard(ctx, true); ownerOnly(uid);
  const botId = await ownBot(b.bot_id);
  if (!(await get("SELECT id FROM child_bots WHERE id=:id AND kind='groupmgr'", { id: botId }))) err('این ربات مدیریت گروه نیست.');
  // ردیف‌های آزاد: هر مدت (روز) با قیمت دلخواه مالک؛ مدتی که نیاید حذف می‌شود.
  const rows = Array.isArray(b.rows) ? b.rows : Object.entries(b.grid || {}).map(([d, g]) => ({ days: d, ...g }));
  const seen = new Set();
  for (const r of rows) {
    const d = Number(String(r.days ?? '').replace(/[^\d]/g, '')) || 0;
    if (!String(r.days ?? '').trim() && !String(r.ton ?? '').trim() && !String(r.stars ?? '').trim()) continue;
    if (d < 1 || d > 3650) err('مدت باید بین ۱ تا ۳۶۵۰ روز باشد.');
    if (seen.has(d)) err('مدت ' + d + ' روز دوبار آمده است.');
    seen.add(d);
    const [ton, stars] = cell(r);
    if (!ton && !stars) err('برای ' + d + ' روز یک قیمت (گرام یا استارز) بگذار یا ردیف را پاک کن.');
    await upsertCoded(botId, `gm:${d}`, 'groupmgr', `اشتراک ${d} روزهٔ مدیریت گروه`, 'اول ربات را در گروهت ادمین کن، بعد بخر؛ اشتراک همان لحظه و خودکار برای همان گروه فعال می‌شود.', 'یوزرنیم یا آیدی گروه', ton, stars);
  }
  for (const p of await all("SELECT id,code FROM shop_products WHERE bot_id=:b AND code LIKE 'gm:%'", { b: botId })) if (!seen.has(Number(String(p.code).split(':')[1]))) await run('DELETE FROM shop_products WHERE id=:id', { id: p.id });
  await audit(uid, 'shop_days_grid', botId, '');
  return { ok: true, state: await adminState() };
}
/** عنوان/توضیح/نمایش هر بخش بازار (برای ربات مادر: bot_id=0) */
const winKey = id => 'mkw_' + (Number(id) || 0);
async function winCfg(id) { try { return JSON.parse((await sbGet(winKey(id), '')) || '{}') || {}; } catch { return {}; } }
export async function adminWindow(ctx, _q, b) {
  const { uid } = await guard(ctx, true); ownerOnly(uid);
  const id = Number(b.bot_id) || 0;
  if (id) await ownBot(id);
  await sbSet(winKey(id), JSON.stringify({ title: clip(b.title, 60), descr: clip(b.descr, 600), hide: b.hide === true }));
  await audit(uid, 'shop_window', id, '');
  return { ok: true, state: await adminState() };
}

/** پر کردن بازار با قیمت پیشنهادی (فقط خانه‌های خالی؛ قیمت‌های تعیین‌شدهٔ مالک دست نمی‌خورد). بعداً از همان جدول‌ها قابل ویرایش است. */
const SELF_DAY = { normal: 3, pro: 6, promax: 10, vip: 15 }; // استارز در روز
const DISC = { 1: 1, 3: 0.95, 7: 0.9, 15: 0.85, 30: 0.8, 90: 0.7 };
const COIN_PACKS = [[50, 25], [100, 45], [250, 100], [500, 190], [1000, 350]]; // [♥️، استارز]
const tonOf = stars => Math.round(stars * 0.01 * 1000) / 1000;

/** سلف هوشمند روی ربات مادر (bot_id=0): فقط خانه‌های خالی با قیمت پیشنهادی پر می‌شود؛ قیمت‌های مالک دست نمی‌خورد. */
async function seedMotherSelf() {
  let n = 0;
  for (const t of TIERS) for (const d of DAYS) {
    const code = `mself:${t}:${d}`;
    if (await get('SELECT id FROM shop_products WHERE bot_id=0 AND code=:c', { c: code })) continue;
    const stars = Math.max(1, Math.round(SELF_DAY[t] * d * DISC[d] * 0.6)), [ton, st] = cell({ ton: String(tonOf(stars)), stars: String(stars) });
    await upsertCoded(0, code, 'mselfbot', `سلف هوشمند ${TIER_FA[t]} · ${d} روز`, 'بدون ورود اکانت: ربات کارخانه را در تنظیمات تلگرام (Chat Automation) وصل می‌کنی؛ فعال‌سازی خودکار و تمدید با خرید دوباره.', '', ton, st); n++;
  }
  return n;
}
async function ensureMotherSelf() { if ((await sbGet('sb_seeded', '0')) === '1') return; await seedMotherSelf(); await sbSet('sb_seeded', '1'); }
export async function adminSeed(ctx) {
  const { uid } = await guard(ctx, true); ownerOnly(uid);
  const bots = await ownerBots(); let added = 0;
  const put = async (botId, code, dl, title, descr, prompt, stars) => {
    if (await get('SELECT id FROM shop_products WHERE bot_id=:b AND code=:c', { b: botId, c: code })) return;
    const [ton, st] = cell({ ton: String(tonOf(stars)), stars: String(stars) });
    await upsertCoded(botId, code, dl, title, descr, prompt, ton, st); added++;
  };
  added += await seedMotherSelf();
  for (const b of bots) {
    if (b.kind === 'selfbot') for (const t of TIERS) for (const d of DAYS) await put(b.id, `self:${t}:${d}`, 'selfbot', `اشتراک سلف ${TIER_FA[t]} · ${d} روز`, 'فعال‌سازی خودکار؛ خرید دوباره مدت را اضافه می‌کند.', '', Math.max(1, Math.round(SELF_DAY[t] * d * DISC[d])));
    else if (b.kind === 'groupmgr') for (const d of GM_DAYS) await put(b.id, `gm:${d}`, 'groupmgr', `اشتراک ${d} روزهٔ مدیریت گروه`, 'اول ربات را در گروهت ادمین کن، بعد بخر؛ اشتراک همان لحظه و خودکار برای همان گروه فعال می‌شود.', 'یوزرنیم یا آیدی گروه', Math.max(1, Math.round(d * 1.5 * (d >= 120 ? 0.6 : d >= 60 ? 0.75 : 1))));
    else if (b.kind === 'anonbot') for (const [n, stars] of COIN_PACKS) await put(b.id, `coin:${n}`, 'coin', `${n} ♥️ ارز چت ناشناس`, 'تحویل خودکار؛ اول ربات چت ناشناس را استارت کن.', '', stars);
  }
  await audit(uid, 'shop_seed', 0, String(added));
  return { ok: true, added, missing: ['selfbot', 'groupmgr', 'anonbot'].filter(k => !bots.some(b => b.kind === k)), state: await adminState() };
}
