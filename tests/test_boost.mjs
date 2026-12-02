// بازار بوست: امانت، کمیسیون، تأیید با تلگرام، پرداخت بعد از قرارداد، شکستن قرارداد، لغو.
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const { openDb, setApi } = await import('./mock-sdk.mjs');
const path = '/tmp/saghi-boost.db'; for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s);
openDb(path);
const boosts = new Map(); // uid → [{boost_id, add_date, expiration_date}]
const now = () => Math.floor(Date.now() / 1000);
setApi(async (m, p) => {
  if (m === 'getChat') { if (p.chat_id === '@nochan') throw new Error('x'); return { id: -1001, title: 'کانال من' }; }
  if (m === 'getMe') return { id: 99 };
  if (m === 'getChatMember') return { status: p.user_id === 99 ? (globalThis.__botAdmin === false ? 'member' : 'administrator') : (p.user_id === 600 ? 'administrator' : 'member') };
  if (m === 'getUserChatBoosts') return { boosts: boosts.get(p.user_id) || [] };
  return { message_id: 1 };
});
const mini = (await import('../tgcloud/endpoints/mini.js')).default;
const W = await import('../tgcloud/lib/wallet/core.js');
const B = await import('../tgcloud/lib/boost.js');
const { run, get } = await import('../tgcloud/lib/wallet/sql.js');
const OWNER = 7535343420, BUYER = 600;
const call = (id, m, p, b) => mini({ m, p, b }, { initData: { user: { id, first_name: 'T' } } });
const ton = async u => (await W.balances(u)).ton / 1e9;
const give = (uid, id, days, addOff = 5) => boosts.set(uid, [...(boosts.get(uid) || []), { boost_id: id, add_date: now() + addOff, expiration_date: now() + days * 86400 }]);

await W.ensureUser(BUYER); await W.deposit(BUYER, 'ton', 10e9, 'b1'); await W.deposit(BUYER, 'stars', 100, 'b2');
await assert.rejects(() => call(BUYER, 'POST', '/api/mini/boost/order', { chat: '@mychan', days: 7, qty: 10, cur: 'ton' }), /خاموش/);
await assert.rejects(() => call(BUYER, 'POST', '/api/mini/admin/boost', { action: 'toggle', on: true }), /فقط مالک/);
await call(OWNER, 'POST', '/api/mini/admin/boost', { action: 'toggle', on: true });
await assert.rejects(() => call(OWNER, 'POST', '/api/mini/admin/boost', { action: 'set', comm: 10, folders: [{ days: 1, stars_price: '2.5' }] }), /نامعتبر/);
let a = await call(OWNER, 'POST', '/api/mini/admin/boost', { action: 'set', comm: 10, folders: [
  { days: 7, ton_price: '0.5', ton_tax: 0, stars_price: '', stars_tax: 0 }, { days: 1, ton_price: '', ton_tax: 0, stars_price: '10', stars_tax: 10 }] });
assert.equal(a.folders.find(f => f.days === 7).ton.price, 0.5); assert.equal(a.folders.find(f => f.days === 1).stars.tax, 10);

await assert.rejects(() => call(BUYER, 'POST', '/api/mini/boost/order', { chat: '@mychan', days: 15, qty: 1, cur: 'ton' }), /قیمت ندارد/);
await assert.rejects(() => call(BUYER, 'POST', '/api/mini/boost/order', { chat: '@nochan', days: 7, qty: 1, cur: 'ton' }), /پیدا نشد/);
await assert.rejects(() => call(701, 'POST', '/api/mini/boost/order', { chat: '@mychan', days: 7, qty: 1, cur: 'ton' }), /ادمین کانال/);
globalThis.__botAdmin = false; await assert.rejects(() => call(BUYER, 'POST', '/api/mini/boost/order', { chat: '@mychan', days: 7, qty: 1, cur: 'ton' }), /ادمین کانال کن/); globalThis.__botAdmin = true;
await W.ensureUser(701); await W.deposit(701, 'ton', 1e9, 'x');
// ۱۰ بوست ۷ روزه = ۵ تون؛ پول همان لحظه کم می‌شود
await call(BUYER, 'POST', '/api/mini/boost/order', { chat: 'https://t.me/mychan', days: 7, qty: 10, cur: 'ton' });
assert.equal(await ton(BUYER), 5);
// مالیات استارز: ۲ بوست یک‌روزه = ۲۰ + ۱۰٪ = ۲۲
await call(BUYER, 'POST', '/api/mini/boost/order', { chat: '@mychan', days: 1, qty: 2, cur: 'stars' });
assert.equal((await W.balances(BUYER)).stars, 78);
await assert.rejects(() => call(BUYER, 'POST', '/api/mini/boost/order', { chat: '@mychan', days: 7, qty: 100, cur: 'ton' }), /موجودی/);
let g = await call(702, 'GET', '/api/mini/boost'); const oid = g.open.find(o => o.days === 7).id;
assert.equal(g.open.length, 2); assert.equal(g.open.find(o => o.days === 7).payout, 0.45);
assert.equal((await call(BUYER, 'GET', '/api/mini/boost')).open.length, 0, 'سفارش خودش در بازار بوست‌گیر نیست');
await assert.rejects(() => call(BUYER, 'POST', '/api/mini/boost/claim', { id: oid }), /خودت/);
await assert.rejects(() => call(702, 'POST', '/api/mini/boost/claim', { id: oid }), /پیدا نشد/);
give(702, 'old', 3); await assert.rejects(() => call(702, 'POST', '/api/mini/boost/claim', { id: oid }), /تا پایان قرارداد/);
boosts.set(702, []); give(702, 'b702', 30);
await call(702, 'POST', '/api/mini/boost/claim', { id: oid });
await assert.rejects(() => call(702, 'POST', '/api/mini/boost/claim', { id: oid }), /قبلاً/);
give(703, 'b702', 30); // همان شناسهٔ بوست دوباره استفاده نمی‌شود
await assert.rejects(() => call(703, 'POST', '/api/mini/boost/claim', { id: oid }), /پیدا نشد|تا پایان/);
// قبل از پایان قرارداد پولی نمی‌آید
await call(702, 'GET', '/api/mini/boost'); assert.equal(await ton(702), 0);
// پایان قرارداد ⇒ پرداخت ۰٫۴۵ (کمیسیون ۱۰٪)
await run('UPDATE mk_boost_slots SET ends=:e WHERE user_id=702', { e: now() - 5 });
await call(702, 'GET', '/api/mini/boost'); assert.equal(await ton(702), 0.45);
await call(702, 'GET', '/api/mini/boost'); assert.equal(await ton(702), 0.45, 'دوبار پرداخت نمی‌شود');
// شکستن با برداشتن زودهنگام (نتیجهٔ بررسی تلگرام)
give(704, 'b704', 30); await call(704, 'POST', '/api/mini/boost/claim', { id: oid });
let o = await get('SELECT filled FROM mk_boost_orders WHERE id=:i', { i: oid }); assert.equal(Number(o.filled), 2);
boosts.set(704, []); await call(704, 'GET', '/api/mini/boost');
o = await get('SELECT filled FROM mk_boost_orders WHERE id=:i', { i: oid }); assert.equal(Number(o.filled), 1, 'جا دوباره باز شد');
assert.equal(await ton(704), 0);
// رویداد removed_chat_boost: زودتر ⇒ شکسته؛ بعد از پایان ⇒ پرداخت
give(705, 'b705', 30); await call(705, 'POST', '/api/mini/boost/claim', { id: oid });
await B.onRemovedBoost({ boost_id: 'b705', chat: { id: -1001 }, remove_date: now() + 10 });
o = await get('SELECT filled FROM mk_boost_orders WHERE id=:i', { i: oid }); assert.equal(Number(o.filled), 1);
give(706, 'b706', 30); await call(706, 'POST', '/api/mini/boost/claim', { id: oid });
await run('UPDATE mk_boost_slots SET ends=:e WHERE user_id=706', { e: now() - 5 });
boosts.set(706, []); await B.onRemovedBoost({ boost_id: 'b706', chat: { id: -1001 }, remove_date: now() });
assert.equal(await ton(706), 0.45);
// لغو: باقی‌ماندهٔ پرنشده برمی‌گردد: ۱۰ − ۲ پر = ۸ جا × ۰٫۵ = ۴ تون
const before = await ton(BUYER);
const c = await call(BUYER, 'POST', '/api/mini/boost/cancel', { id: oid });
assert.equal(c.refunded, 4); assert.equal(await ton(BUYER), before + 4);
await assert.rejects(() => call(BUYER, 'POST', '/api/mini/boost/cancel', { id: oid }), /بسته/);
assert.equal((await call(702, 'GET', '/api/mini/boost')).open.some(x => x.id === oid), false);
// انقضای خودکار سفارش استارز
await run('UPDATE mk_boost_orders SET expire_at=1 WHERE cur=\'stars\'');
await call(BUYER, 'GET', '/api/mini/boost'); assert.equal((await W.balances(BUYER)).stars, 100);
console.log('Boost OK');
