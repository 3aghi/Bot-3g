// Gram 💎 در سلف‌ساز: کیف پول، روزانه، دعوت، انتقال، خرید پلن، شارژ TON با ممو، تنظیمات مالک
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const { openDb, setApi, calls } = await import('./mock-sdk.mjs');
const S = await import('../bots/self/tgcloud/schema.js');
const path = '/tmp/claude-0/-home-claude/cddc1083-9e9d-5810-8f62-09fa3879b9ad/scratchpad/gram.db';
for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s);
const conn = openDb(path, Object.values(S).map(t => t.ddl()));
globalThis.__saghiOwnerId = () => 1;
const G = await import('../bots/self/tgcloud/lib/gram.js');
const K = await import('../bots/self/tgcloud/lib/kit.js');
let pass = 0; const ok = n => { pass++; console.log('  ✓', n); };
setApi(async m => (m === 'getMe' ? { id: 5, username: 'selfmaker_bot' } : { message_id: 1 }));
const msg = (uid, text) => ({ from: { id: uid, first_name: 'U' + uid }, chat: { id: uid }, text });
const say = async (uid, text) => { const st = await K.kvGet(`st:${uid}`); return G.gramMessage(msg(uid, text), st); };
const cb = async (uid, data) => { calls.length = 0; await G.gramCallback({ id: 'q', from: { id: uid, first_name: 'U' }, data, message: { message_id: 1, chat: { id: uid } } }); return calls.slice(); };
const sent = (re, to) => calls.some(c => c.m === 'sendMessage' && re.test(c.p.text) && (!to || c.p.chat_id === to));

// تنظیمات مالک
assert.deepEqual((await cb(2, 'g:cfg')).filter(c => c.m === 'answerCallbackQuery').map(c => c.p.text), ['فقط مالک.']);
await cb(1, 'g:c:gram_daily'); await say(1, '20'); await cb(1, 'g:c:gram_ref'); await say(1, '15'); await cb(1, 'g:c:gram_fee'); await say(1, '10');
await cb(1, 'g:c:gram_per_ton'); await say(1, '1000');
await cb(1, 'g:c:gram_wallet'); await say(1, 'bad'); assert.ok(sent(/معتبر نیست/)); await cb(1, 'g:c:gram_wallet'); const A = 'E'.repeat(48); await say(1, A);
const setP = async (m, t, d, p) => { await cb(1, 'g:cp'); await cb(1, `g:cpm:${m}`); await cb(1, `g:cpt:${m}:${t}`); await cb(1, `g:cpd:${m}:${t}:${d}`); await say(1, String(p)); };
await setP('b', 'pro', 30, 100); await setP('b', 'vip', 30, 300); await setP('b', 'normal', 30, 40); await setP('n', 'pro', 7, 55);
await cb(1, 'g:cp'); await cb(1, 'g:cpm:b'); await cb(1, 'g:cpt:b:pro'); await cb(1, 'g:cpd:b:pro:30'); await say(1, 'abc'); assert.ok(sent(/یک عدد/));
assert.equal(await G.price('pro', 7, 'n'), 55); assert.equal(await G.price('pro', 7, 'b'), 0); assert.equal(await G.price('pro', 30, 'n'), 0);
assert.equal(await G.tonOn(), true); assert.equal(await G.price('pro', 30), 100); ok('تنظیمات و قیمت‌ها');
// روزانه
await G.wallet(1, 'owner'); await G.wallet(2, 'a'); let r = await G.daily(2); assert.equal(r[0], true); assert.equal(await G.bal(2), 20);
r = await G.daily(2); assert.equal(r[0], false); assert.equal(await G.bal(2), 20); ok('روزانه یک‌بار');
// دعوت
assert.equal(await G.referral(3, 2, 'b'), true); assert.equal(await G.bal(2), 35); assert.equal(await G.referral(3, 2, 'b'), false); assert.equal(await G.referral(2, 2), false); assert.equal(await G.referral(4, 99), false); assert.equal(await G.bal(2), 35); ok('دعوت یک‌بار و ضد خود‌دعوتی');
// انتقال با کارمزد
r = await G.transfer(2, 3, 20); assert.equal(r[0], true); assert.equal(await G.bal(2), 13); assert.equal(await G.bal(3), 20); // 20 + کارمزد 2
r = await G.transfer(2, 3, 50); assert.equal(r[0], false); r = await G.transfer(2, 77, 1); assert.equal(r[0], false); ok('انتقال');
// خرید پلن
r = await G.buyPlan(3, 'normal', 30); assert.equal(r[0], false, 'موجودی کم'); await G.adjust(3, 100); // 120
r = await G.buyPlan(3, 'normal', 30); assert.equal(r[0], true); assert.equal(await G.bal(3), 80);
let u = conn.prepare('SELECT allowed,tier,until FROM users WHERE uid=3').get(); assert.equal(u.allowed, 1); assert.equal(u.tier, 'normal'); const un = u.until; assert.ok(Math.abs(un - (Math.floor(Date.now() / 1000) + 30 * 86400)) < 5);
await G.adjust(3, 500); r = await G.buyPlan(3, 'vip', 30); assert.equal(r[0], false, 'VIP قفل'); await K.putS('gram_vip', '1'); r = await G.buyPlan(3, 'pro', 30); assert.equal(r[0], true);
u = conn.prepare('SELECT tier,until FROM users WHERE uid=3').get(); assert.equal(u.tier, 'pro'); assert.ok(u.until >= un + 29 * 86400, 'تمدید روی باقی‌مانده');
assert.equal((await G.buyPlan(3, 'pro', 7))[0], false); const before3 = await G.bal(3); assert.equal(await G.adjust(3, -100000), -before3, 'نمی‌رود زیر صفر'); assert.equal(await G.bal(3), 0); ok('خرید پلن، قفل VIP، تمدید، تعدیل');
// TON: سفارش، کم‌پرداخت، پرداخت، یک‌بارمصرف
await cb(3, 'g:tn:500'); const pay = conn.prepare('SELECT * FROM gpays WHERE uid=3').get(); assert.equal(pay.nano, 500e6); assert.match(pay.ref, /^SELF-[A-Z0-9]{8}-\d{3}$/);
const tx = (hash, value, text) => ({ transaction_id: { hash }, in_msg: { source: 'EQ_x', value: String(value), message: text } });
let applied = await G.tonApply([tx('h0', 100e6, pay.ref), tx('hx', 1e9, 'other')], conn.prepare('SELECT * FROM gpays WHERE status=0').all()); assert.equal(applied, 0); assert.equal(await G.bal(3), 0); assert.ok(sent(/لازم بود/, 3));
applied = await G.tonApply([tx('h1', 500e6, pay.ref)], conn.prepare('SELECT * FROM gpays WHERE status=0').all()); assert.equal(applied, 1); assert.equal(await G.bal(3), 500);
applied = await G.tonApply([tx('h1', 500e6, pay.ref), tx('h2', 500e6, pay.ref)], [{ ...pay, status: 0 }]); assert.equal(applied, 0); assert.equal(await G.bal(3), 500, 'دوباره شارژ نمی‌شود'); ok('TON با ممو');
// فروشگاه برای کاربر عادی
let c = await cb(3, 'g:sh'); assert.match(JSON.stringify(c.find(x => x.m === 'editMessageText').p.reply_markup), /g:b:pro:30/);
console.log(`gram: ${pass} passed`);
