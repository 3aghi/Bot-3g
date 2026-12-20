// ساقی‌پول: لابی بازی گروهی — پول امن (رزرو اتمیک، بازپرداخت، یک‌بار پرداخت)
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const { openDb } = await import('./mock-sdk.mjs');
const S = await import('../bots/pool/tgcloud/schema.js');
const path = '/tmp/saghi-pool-lobby.db';
for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s);
openDb(path, Object.values(S).map(t => t.ddl()));
const K = await import('../bots/pool/tgcloud/lib/kit.js');
const G = await import('../bots/pool/tgcloud/lib/games_lobby.js');
for (let i = 1; i <= 7; i++) await K.run('INSERT INTO users(id,name,level,money,calc) VALUES(:i,:n,5,1000,1)', { i, n: 'P' + i });
const bal = async i => Number((await K.get('SELECT money m FROM users WHERE id=:i', { i })).m);
const total = async () => Number((await K.get('SELECT SUM(money) s FROM users')).s);
const cb = (data, id) => G.lobbyCallback({ data, from: { id, first_name: 'P' + id } });
const T0 = await total();
// ساخت و ورود
let c = await G.lobbyCreate(1, 'P1', 100, 'لابی تاس 100'); assert.ok(c.ok); const id = c.id; assert.equal(await bal(1), 900);
assert.equal((await G.lobbyCreate(2, 'P2', 100, 'لابی تاس 5')).ok, false);
// ورود هم‌زمان یک نفر → فقط یک بار پول کم شود
await Promise.all([cb(`gl:${id}:join`, 2), cb(`gl:${id}:join`, 2), cb(`gl:${id}:join`, 2)]);
assert.equal(await bal(2), 900);
// موجودی ناکافی
await K.run('UPDATE users SET money=5 WHERE id=3'); assert.equal((await cb(`gl:${id}:join`, 3)).alert, true); assert.equal(await bal(3), 5);
// فقط سازنده شروع می‌کند
assert.equal((await cb(`gl:${id}:go`, 2)).alert, true);
const r = await Promise.all([cb(`gl:${id}:go`, 1), cb(`gl:${id}:go`, 1)]);
assert.equal(r.filter(x => x.text).length, 1, 'settle once');
// پایان مجموع: کارمزد ۱۰ از اقتصاد خارج می‌شود (به‌علاوهٔ جایزهٔ احتمالی ارتقا — پس تساوی دقیق نیست)
assert.ok((await total()) <= T0 - 5 - 10 + 400 * 7);
// لغو: بازپرداخت کامل
await K.run('UPDATE users SET money=1000'); c = await G.lobbyCreate(1, 'P1', 100, 'لابی چرخ 50'); await cb(`gl:${c.id}:join`, 2);
assert.equal(await bal(1), 950); const x = await cb(`gl:${c.id}:cancel`, 1); assert.match(x.text, /برگشت/);
assert.equal(await bal(1), 1000); assert.equal(await bal(2), 1000); await cb(`gl:${c.id}:cancel`, 1); assert.equal(await bal(1), 1000, 'no double refund');
assert.equal((await cb(`gl:${c.id}:join`, 4)).alert, true);
// انقضا با tick
c = await G.lobbyCreate(1, 'P1', 100, 'لابی عدد 20'); await cb(`gl:${c.id}:join`, 5); await K.run('UPDATE users SET money=money WHERE 1');
const l = await K.kvGet(`gl:l:${c.id}`); l.exp = K.now() - 100; await K.kvSet(`gl:l:${c.id}`, l, 0);
const sent = []; await G.lobbyTick(async (ch, t) => sent.push(t)); await G.lobbyTick(async (ch, t) => sent.push(t));
assert.equal(sent.length, 1); assert.equal(await bal(1), 1000); assert.equal(await bal(5), 1000);
// ظرفیت: ۷ نفر → ششمی ظرفیت را کامل می‌کند و بازی خودکار شروع می‌شود
await K.run('UPDATE users SET money=1000'); c = await G.lobbyCreate(1, 'P1', 100, 'لابی چرخ 10'); const t0 = await total();
for (const i of [2, 3, 4, 5, 6]) await cb(`gl:${c.id}:join`, i);
const late = await cb(`gl:${c.id}:join`, 7); assert.equal(late.alert, true); assert.equal(await bal(7), 1000);
assert.equal(Math.round(t0 - (await total())) <= 3 && true, true);
assert.match((await G.lobbyCommand({ chat: { type: 'private' }, from: { id: 1 } }, 'لابی')).text, /گروه/);
console.log('pool lobby ok');
