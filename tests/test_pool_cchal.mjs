// ساقی‌پول: چالش فعالیت چت گروه (امانت جایزه، شمارش پیام، تسویه، بازپرداخت).
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
if (process.env.POOL_SERVERLESS) globalThis.__saghiServerless = true;
const { openDb, calls, setApi } = await import('./mock-sdk.mjs');
const S = await import('../bots/pool/tgcloud/schema.js');
const path = '/tmp/saghi-pool-cchal.db';
for (const x of ['', '-wal', '-shm']) if (existsSync(path + x)) rmSync(path + x);
openDb(path, Object.values(S).map(t => t.ddl()));
setApi(async (m, p) => {
  if (m === 'getChatMember') return { status: p.user_id === 10 ? 'administrator' : 'member' };
  if (m === 'getChatAdministrators') return [{ user: { id: 10 } }];
  return { message_id: 1 };
});
const K = await import('../bots/pool/tgcloud/lib/kit.js');
const C = await import('../bots/pool/tgcloud/lib/cchal.js');
await K.run('CREATE TABLE IF NOT EXISTS pool_cc_tally(chat_id INTEGER NOT NULL,user_id INTEGER NOT NULL,n INTEGER NOT NULL DEFAULT 0,name TEXT NOT NULL DEFAULT \'\',PRIMARY KEY(chat_id,user_id))');
globalThis.__saghiOwnerId = () => 1;
const t = Math.floor(Date.now() / 1000);
for (const [i, m] of [[10, 100], [21, 0], [22, 0], [23, 0]]) await K.run('INSERT INTO users(id,name,money,calc,created_at) VALUES(:i,:n,:m,:t,:t)', { i, n: 'u' + i, m, t });
const G = { id: -100, type: 'supergroup' }, msg = (uid, text) => ({ chat: G, from: { id: uid, first_name: 'u' + uid }, text, message_id: 1 });
const cb = (uid, data) => ({ id: 'q', data, from: { id: uid }, message: { message_id: 1, chat: G } });
assert.match((await C.ccCommand(msg(21, 'چالش چت'))).text, /فقط ادمین/);
let r = await C.ccCommand(msg(10, 'چالش چت')); assert.match(r.text, /چالش فعالیت چت/);
r = await C.ccCallback(cb(10, 'cc:x:start')); assert.equal(r.alert, true, 'بدون مقدار جایزه');
await C.ccCallback(cb(10, 'cc:x:cycle:winners')); // ۳ برنده
await C.ccCallback(cb(10, 'cc:x:amount'));
assert.equal(await C.ccInput(msg(10, '100')), true);
r = await C.ccCallback(cb(10, 'cc:x:start')); assert.equal(r.alert, true, 'پول کافی نیست'); assert.match(r.message, /300/);
await K.run('UPDATE users SET money=1000 WHERE id=10');
r = await C.ccCallback(cb(10, 'cc:x:start')); assert.match(r.text, /شروع شد/);
assert.equal((await K.get('SELECT money FROM users WHERE id=10')).money, 700, 'امانت ۳×۱۰۰');
await C.ccTally(msg(21, 'a')); await C.ccTally(msg(21, 'b')); await C.ccTally(msg(22, 'c')); await C.ccTally(msg(10, 'admin'));
assert.equal((await K.get('SELECT n FROM pool_cc_tally WHERE user_id=21')).n, 2);
// پایان: ادمین کنار می‌رود، فقط ۲ شرکت‌کننده ⇒ ۲ برنده، ۱۰۰ از امانت برمی‌گردد
await K.run("UPDATE kv SET v=REPLACE(v,'\"ends\":','\"ends\":1,\"x\":') WHERE k='cc:-100'");
calls.length = 0; assert.equal(await C.settleDue(-100), true); assert.equal(await C.settleDue(-100), false, 'تسویه دوباره نمی‌شود');
assert.equal((await K.get('SELECT money FROM users WHERE id=21')).money, 100); assert.equal((await K.get('SELECT money FROM users WHERE id=22')).money, 100);
assert.equal((await K.get('SELECT money FROM users WHERE id=10')).money, 800, 'بازپرداخت امانت باقی‌مانده');
assert.ok(calls.some(c => c.m === 'sendMessage' && /چالش فعالیت چت تمام شد/.test(c.p.text)));
console.log('Saghipool chat challenge OK');
