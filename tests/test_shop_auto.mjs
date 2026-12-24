import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
import { openDb, setApi } from './mock-sdk.mjs';
const path = '/tmp/saghi-shop-auto.db'; for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s); openDb(path);
const W = await import('../tgcloud/lib/wallet/core.js');
const { run, get } = await import('../tgcloud/lib/wallet/sql.js');
const mini = (await import('../tgcloud/endpoints/mini.js')).default;
const OWNER = 7535343420, BUYER = 555001;
const call = (id, m, p, b) => mini({ m, p, b }, { initData: { user: { id, first_name: 'T' } } });
const ins = (kind, un, ref) => run('INSERT INTO child_bots(ownerTelegramId,kind,displayName,botUsername,deploymentRef,status,configJson,createdAt,updatedAt) VALUES(:u,:k,:n,:un,:d,:s,:c,:ca,:ua)', { u: String(OWNER), k: kind, n: un, un, d: ref, s: 'running', c: '{}', ca: 1, ua: 1 });
await ins('selfbot', 'self_t_bot', '800000001'); await ins('anonbot', 'anon_t_bot', '800000002'); await ins('groupmgr', 'gm_t_bot', '800000003');
const self = await get("SELECT id FROM child_bots WHERE kind='selfbot'"), anon = await get("SELECT id FROM child_bots WHERE kind='anonbot'"), gm = await get("SELECT id FROM child_bots WHERE kind='groupmgr'");
const delivered = []; let fail = null; let poolState = {}, reactFail = false; const reacted = [];
globalThis.__saghiHost = () => ({ apiBase: 'https://api.telegram.org', lock: (k, f) => f(), deliver: async (id, payload) => { if (payload.pool) return poolState; if (payload.probe) return { plain: [{ e: '👍', count: 3 }, { e: '🔥', count: 1 }], custom: [{ id: '5368324170671202286', count: 2 }] }; if (payload.react) { if (reactFail) throw new Error('x'); reacted.push(payload.react); return { ok: true }; } if (fail) throw new Error(fail); delivered.push([id, payload]); return {}; } });
await W.deposit(BUYER, 'stars', 500, 'seed-s'); await W.deposit(BUYER, 'ton', 5 * W.NANO, 'seed-t');
// مالک جدول سلف را می‌گذارد
const grid = {}; grid['pro:30'] = { ton: '1.5', stars: '300' }; grid['normal:7'] = { stars: '50' };
await assert.rejects(() => call(BUYER, 'POST', '/api/mini/admin/market/selfgrid', { bot_id: self.id, grid }), /فقط مالک/);
const st = (await call(OWNER, 'POST', '/api/mini/admin/market/selfgrid', { bot_id: self.id, grid })).state;
const sb = st.bots.find(b => b.bot_id === self.id); assert.deepEqual(Object.keys(sb.grid).sort(), ['normal:7', 'pro:30']); assert.equal(sb.grid['pro:30'].ton, 1.5);
await assert.rejects(() => call(OWNER, 'POST', '/api/mini/admin/market/selfgrid', { bot_id: gm.id, grid }), /سلف‌ساز نیست/);
// بازار برای کاربر: سلف با چهار پلن
let m = await call(BUYER, 'GET', '/api/mini/market'); const w = m.windows.find(x => x.bot_id === self.id);
assert.equal(w.products.length, 2); assert.equal(m.tiers.order.length, 4); assert.ok(w.accounts.length === 1);
const pro = w.products.find(p => p.tier === 'pro');
// خرید خودکار با استارز → تحویل به ربات سلف با آیدی خریدار
let r = await call(BUYER, 'POST', '/api/mini/market/buy', { product_id: pro.id, cur: 'stars', account_id: BUYER });
assert.equal(r.order.status, 'delivered'); assert.deepEqual(delivered.at(-1), ['800000001', { uid: BUYER, tier: 'pro', days: 30 }]); assert.equal(r.wallet.stars, 200);
// شکست تحویل → برگشت پول
await W.deposit(BUYER, 'stars', 400, 'seed-s2'); fail = 'اشتراک فعلی بالاتر است'; await assert.rejects(() => call(BUYER, 'POST', '/api/mini/market/buy', { product_id: pro.id, cur: 'stars' }), /بالاتر است.*برگشت/); fail = null;
assert.equal((await call(BUYER, 'GET', '/api/mini/market')).wallet.stars, 600);
// ارز ناشناس: خودکار با تون
await assert.rejects(() => call(OWNER, 'POST', '/api/mini/admin/market/product', { bot_id: self.id, title: 'x', ton: '1', coin: '10' }), /چت ناشناس/);
await call(OWNER, 'POST', '/api/mini/admin/market/product', { bot_id: anon.id, title: '۵۰ ♥️', ton: '0.5', coin: '50' });
m = await call(BUYER, 'GET', '/api/mini/market'); const coin = m.windows.find(x => x.bot_id === anon.id).products[0]; assert.equal(coin.coin, 50);
r = await call(BUYER, 'POST', '/api/mini/market/buy', { product_id: coin.id, cur: 'ton' }); assert.equal(r.order.status, 'delivered'); assert.deepEqual(delivered.at(-1), ['800000002', { uid: BUYER, amount: 50 }]);
// مدیریت گروه: دستی با تأیید مالک
const g = (await call(OWNER, 'POST', '/api/mini/admin/market/daysgrid', { bot_id: gm.id, grid: { 30: { ton: '2' } } })).state.bots.find(b => b.bot_id === gm.id); assert.equal(g.gm.d30.ton, 2);
const gp = (await call(BUYER, 'GET', '/api/mini/market')).windows.find(x => x.bot_id === gm.id).products[0];
await assert.rejects(() => call(BUYER, 'POST', '/api/mini/market/buy', { product_id: gp.id, cur: 'ton' }), /را وارد کن/);
r = await call(BUYER, 'POST', '/api/mini/market/buy', { product_id: gp.id, cur: 'ton', field: '@mygroup' }); assert.equal(r.order.status, 'delivered'); assert.deepEqual(delivered.at(-1), ['800000003', { uid: BUYER, days: 30, ref: '@mygroup' }]);
// مالک مدت‌ها را آزاد می‌نویسد (هر تعداد/هر روز) و عنوان/توضیح بخش را عوض می‌کند
let rw = (await call(OWNER, 'POST', '/api/mini/admin/market/daysgrid', { bot_id: gm.id, rows: [{ days: 30, ton: '2' }, { days: 45, stars: '77' }, { days: 200, ton: '9', stars: '500' }] })).state.bots.find(b => b.bot_id === gm.id);
assert.deepEqual(Object.keys(rw.gm).sort(), ['d200', 'd30', 'd45']); assert.equal(rw.gm.d45.stars, 77);
await assert.rejects(() => call(OWNER, 'POST', '/api/mini/admin/market/daysgrid', { bot_id: gm.id, rows: [{ days: 5 }] }), /قیمت/);
await call(OWNER, 'POST', '/api/mini/admin/market/window', { bot_id: gm.id, title: 'مدیریت گروه ویژه', descr: 'توضیح من' });
let w2 = (await call(BUYER, 'GET', '/api/mini/market')).windows.find(x => x.bot_id === gm.id); assert.equal(w2.name, 'مدیریت گروه ویژه'); assert.equal(w2.descr, 'توضیح من'); assert.equal(w2.products.length, 3);
rw = (await call(OWNER, 'POST', '/api/mini/admin/market/daysgrid', { bot_id: gm.id, rows: [{ days: 30, ton: '2' }] })).state.bots.find(b => b.bot_id === gm.id); assert.deepEqual(Object.keys(rw.gm), ['d30']);
await call(OWNER, 'POST', '/api/mini/admin/market/window', { bot_id: gm.id, hide: true });
assert.ok(!(await call(BUYER, 'GET', '/api/mini/market')).windows.some(x => x.bot_id === gm.id));
await call(OWNER, 'POST', '/api/mini/admin/market/window', { bot_id: gm.id, title: '', descr: '', hide: false });
fail = 'اول ربات را ادمین کن'; await assert.rejects(() => call(BUYER, 'POST', '/api/mini/market/buy', { product_id: gp.id, cur: 'ton', field: '@x_group' }), /ادمین.*برگشت/); fail = null;
// مدل «ساده»: ربات کارخانه خودش سلف Business است → تحویل محلی (بدون میزبان)
const st2 = (await call(OWNER, 'POST', '/api/mini/admin/market/selfgrid', { bot_id: self.id, grid, mgrid: { 'vip:7': { stars: '100' } } })).state;
assert.deepEqual(Object.keys(st2.bots.find(b => b.bot_id === self.id).mgrid), ['vip:7']);
const mw = (await call(BUYER, 'GET', '/api/mini/market')).windows; const biz = mw.find(x => x.model === 'biz'); assert.ok(biz && biz.bot_id === '0m' && biz.products.length === 24 && mw.find(x => x.bot_id === self.id).products.length === 2, 'سلف هوشمند روی مادر مستقل از سلف‌ساز');
const nBefore = delivered.length; await W.deposit(BUYER, 'stars', 100, 'seed-m');
r = await call(BUYER, 'POST', '/api/mini/market/buy', { product_id: biz.products.find(p => p.tier === 'vip' && p.days === 7).id, cur: 'stars' });
assert.equal(r.order.status, 'delivered'); assert.equal(delivered.length, nBefore); assert.equal((await get('SELECT tier FROM sb_users WHERE uid=:u', { u: BUYER })).tier, 'vip');
// میزبان نبود → خرید خودکار رد و پولی کم نمی‌شود
globalThis.__saghiHost = () => null; process.env.SAGHI_NO_REMOTE = '1';
const bal = (await call(BUYER, 'GET', '/api/mini/market')).wallet; await assert.rejects(() => call(BUYER, 'POST', '/api/mini/market/buy', { product_id: pro.id, cur: 'stars' }), /میزبان|دسترس/);
assert.deepEqual((await call(BUYER, 'GET', '/api/mini/market')).wallet, bal);
const { applyShopPrice } = await import('../tgcloud/lib/owner_fin.js');
assert.equal(await applyShopPrice(`sp:${coin.id}:ton`, '0.75'), null); assert.equal((await get('SELECT ton FROM shop_products WHERE id=:i', { i: coin.id })).ton, 0.75 * W.NANO);
assert.match(await applyShopPrice(`sp:${coin.id}:ton`, '0'), /حداقل یک قیمت/);
assert.match(await applyShopPrice(`sp:${coin.id}:stars`, '1.5'), /نامعتبر/); assert.match(await applyShopPrice('sp:abc:ton', '1'), /نامعتبر/);
console.log('Market auto-delivery: self plans (4 tiers), anon coin, group auto, refunds on failure OK');
// پر کردن بازار با قیمت پیشنهادی (بدون دست‌زدن به قیمت مالک)
const before = (await get("SELECT ton FROM shop_products WHERE code='self:pro:30'")).ton;
const sd = await call(OWNER, 'POST', '/api/mini/admin/market/seed', {}); assert.ok(sd.added > 25); assert.deepEqual(sd.missing, []);
assert.equal((await get("SELECT ton FROM shop_products WHERE code='self:pro:30'")).ton, before);
assert.equal((await get("SELECT COUNT(*) n FROM shop_products WHERE code LIKE 'self:%'")).n, 24); assert.ok(await get("SELECT id FROM shop_products WHERE code='coin:1000'"));
assert.equal((await call(OWNER, 'POST', '/api/mini/admin/market/seed', {})).added, 0);
await assert.rejects(() => call(BUYER, 'POST', '/api/mini/admin/market/seed', {}), /فقط مالک/);
console.log('Market seed OK');
// ری‌اکشن: بدون قیمت غیرفعال؛ با قیمت فعال ولی بدون ظرفیت سفارش رد می‌شود و پولی کم نمی‌شود
let rx = await call(BUYER, 'GET', '/api/mini/react'); assert.equal(rx.enabled, false);
await W.setSetting('rx:normal:stars', '40'); rx = await call(BUYER, 'GET', '/api/mini/react');
assert.equal(rx.enabled, true); assert.equal(rx.modes[0].per100.stars, 40); assert.equal(rx.capacity.accounts, 0);
const bal2 = (await call(BUYER, 'GET', '/api/mini/market')).wallet;
await assert.rejects(() => call(BUYER, 'POST', '/api/mini/react/order', { mode: 'normal', target: 'https://t.me/x_chan/5', count: 100, cur: 'stars', emoji: '👍' }), /ظرفیت/);
assert.deepEqual((await call(BUYER, 'GET', '/api/mini/market')).wallet, bal2);
console.log('React tab OK');

// ری‌اکشن با استخر اکانت: یک اکانت آماده → حداکثر ۱ ری‌اکشن؛ شکست ⇒ برگشت کامل
globalThis.__saghiHost = () => ({ apiBase: 'https://api.telegram.org', lock: (k, f) => f(), deliver: async (id, payload) => { if (payload.pool) return poolState; if (payload.probe) return { plain: [{ e: '👍', count: 3 }], custom: [{ id: '5368324170671202286', count: 2 }] }; if (payload.react) { if (reactFail) throw new Error('x'); reacted.push(payload.react); return { ok: true }; } return {}; } });
delete process.env.SAGHI_NO_REMOTE;
await W.setSetting('rx:normal:stars', '100'); poolState = { ready: true, share: true };
rx = await call(BUYER, 'GET', '/api/mini/react'); assert.equal(rx.capacity.accounts, 1);
await W.deposit(BUYER, 'stars', 300, 'seed-rx');
const rbal = (await call(BUYER, 'GET', '/api/mini/market')).wallet.stars;
await assert.rejects(() => call(BUYER, 'POST', '/api/mini/react/order', { mode: 'normal', target: 'https://t.me/x_chan/5', count: 2, cur: 'stars', emoji: '👍' }), /حداکثر 1/);
reactFail = true; await assert.rejects(() => call(BUYER, 'POST', '/api/mini/react/order', { mode: 'normal', target: 'https://t.me/x_chan/5', count: 1, cur: 'stars', emoji: '👍' }), /برگشت/); reactFail = false;
assert.equal((await call(BUYER, 'GET', '/api/mini/market')).wallet.stars, rbal);
const ro = await call(BUYER, 'POST', '/api/mini/react/order', { mode: 'normal', target: 'https://t.me/x_chan/5', count: 1, cur: 'stars', emoji: '👍' });
assert.equal(ro.done, 1); assert.deepEqual(reacted.at(-1), { chat: 'x_chan', msg: 5, emoji: '👍', slot: 'main' }); assert.equal((await call(BUYER, 'GET', '/api/mini/market')).wallet.stars, rbal - 1);
console.log('React pool order OK');

// پرمیوم: probe و سفارش؛ فقط با اکانت پرمیوم
await W.setSetting('rx:premium:stars', '200'); await W.setSetting('rx:auto:stars', '100');
poolState = { ready: true, share: true };
const pr = await call(BUYER, 'POST', '/api/mini/react/probe', { mode: 'premium', target: 'https://t.me/x_chan/5' });
assert.equal(pr.custom[0].id, '5368324170671202286'); assert.equal(pr.premium_accounts, 1); assert.equal(pr.plain[0].e, '👍');
const pbal = (await call(BUYER, 'GET', '/api/mini/market')).wallet.stars;
const po = await call(BUYER, 'POST', '/api/mini/react/order', { mode: 'premium', target: 'https://t.me/x_chan/5', count: 1, cur: 'stars', emoji: '5368324170671202286' });
assert.equal(po.done, 1); assert.deepEqual(reacted.at(-1), { chat: 'x_chan', msg: 5, custom: '5368324170671202286', slot: 'main' }); assert.equal((await call(BUYER, 'GET', '/api/mini/market')).wallet.stars, pbal - 2);
// خودکار: ربات ادمین کانال باشد؛ هر پست جدید ری‌اکشن می‌گیرد؛ پایان ⇒ done
let adm = false;
setApi(async (m, p) => { if (m === 'getMe') return { id: 555 }; if (m === 'getChat') return { id: -1007000000001, type: 'channel', username: 'x_chan' }; if (m === 'getChatMember') return { status: adm ? 'administrator' : 'member' }; return {}; });
await assert.rejects(() => call(BUYER, 'POST', '/api/mini/react/order', { mode: 'auto', target: '@x_chan', count: 1, posts: 2, cur: 'stars', emoji: '🔥' }), /ادمین کن/);
adm = true; const abal = (await call(BUYER, 'GET', '/api/mini/market')).wallet.stars;
const ao = await call(BUYER, 'POST', '/api/mini/react/order', { mode: 'auto', target: '@x_chan', count: 1, posts: 2, cur: 'stars', emoji: '🔥' });
assert.equal(ao.posts, 2); assert.equal((await call(BUYER, 'GET', '/api/mini/market')).wallet.stars, abal - 2);
const { onChannelPost } = await import('../tgcloud/lib/mini/react_routes.js');
await onChannelPost({ chat: { id: -1007000000001 }, message_id: 77 });
assert.deepEqual(reacted.at(-1), { chat: 'x_chan', msg: 77, emoji: '🔥', slot: 'main' });
reactFail = true; await onChannelPost({ chat: { id: -1007000000001 }, message_id: 78 }); reactFail = false;
assert.equal((await call(BUYER, 'GET', '/api/mini/market')).wallet.stars, abal - 1);
const done = await get("SELECT status,posts_left,refunded FROM rx_auto"); assert.equal(done.status, 'done'); assert.equal(done.posts_left, 0); assert.equal(done.refunded, 1);
await onChannelPost({ chat: { id: -1007000000001 }, message_id: 79 }); assert.equal(reacted.filter(x => x.msg === 79).length, 0);
console.log('React premium+auto OK');
