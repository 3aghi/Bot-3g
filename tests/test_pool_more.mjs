// ساقی‌پول: جوین اجباری (اصلی/بخشی) و اخبار خودکار.
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const { openDb, calls, setApi } = await import('./mock-sdk.mjs');
const S = await import('../bots/pool/tgcloud/schema.js');
const path = '/tmp/saghi-pool-more.db';
for (const x of ['', '-wal', '-shm']) if (existsSync(path + x)) rmSync(path + x);
openDb(path, Object.values(S).map(t => t.ddl()));
const members = {};
setApi(async (m, p) => {
  if (m === 'getMe') return { id: 9, username: 'botx' };
  if (m === 'getChatMember') { if (p.user_id === 9) return { status: 'administrator' }; return { status: members[p.user_id] ? 'member' : 'left' }; }
  return { message_id: 1 };
});
const K = await import('../bots/pool/tgcloud/lib/kit.js');
const O = await import('../bots/pool/tgcloud/lib/owner.js');
const X = await import('../bots/pool/tgcloud/lib/owner_ext.js');
const M = await import('../bots/pool/tgcloud/lib/owner_more.js');
const owner = 7535343420; globalThis.__saghiOwnerId = () => owner;
const cb = d => ({ id: 'q', data: d, from: { id: owner }, message: { message_id: 1, chat: { id: owner } } });
const pm = text => ({ chat: { id: owner, type: 'private' }, from: { id: owner }, text });
let r = await O.ownerCallback(cb(`o:${owner}:fj`)); assert.match(r.text, /جوین اجباری/);
await O.ownerCallback(cb(`o:${owner}:fji:global`)); assert.equal(await X.input(pm('bad')), true);
await O.ownerCallback(cb(`o:${owner}:fji:global`)); assert.equal(await X.input(pm('@mychan')), true);
await O.ownerCallback(cb(`o:${owner}:fji:city`)); await X.input(pm('@citychan'));
assert.equal(M.joinSectionOfWord('شهر من'), 'city'); assert.equal(M.joinSectionOfWord('تاس 10'), 'lobby');
let g = await M.joinGate(42, 'city'); assert.ok(g); assert.match(g.text, /mychan/); assert.match(g.text, /citychan/);
members[42] = true; await K.run('DELETE FROM kv'); g = await M.joinGate(42, 'city'); assert.equal(g, null);
g = await M.joinGate(42, 'saqi'); assert.equal(g, null);
// اخبار
await O.ownerCallback(cb(`o:${owner}:nwi:text`)); await X.input(pm('خبر مهم'));
await O.ownerCallback(cb(`o:${owner}:nwt:on`));
for (const i of [1, 2]) await K.run('INSERT INTO users(id,name,calc,created_at) VALUES(:i,:n,1,1)', { i: 100 + i, n: 'u' });
await K.run("INSERT INTO pool_groups(chat_id,title,owner_id,created_at,updated_at) VALUES(-5,'g',1,1,1)").catch(() => {});
calls.length = 0;
const real = Date.prototype.getUTCHours; Date.prototype.getUTCHours = () => 12; // ساعت مجاز
const fired = await M.newsTick(); Date.prototype.getUTCHours = real;
assert.equal(fired, true);
assert.equal(calls.filter(c => c.m === 'sendMessage' && c.p.text === 'خبر مهم').length >= 2, true);
assert.equal(await M.newsTick(), false, 'فاصلهٔ زمانی');
console.log('Saghipool join/news OK');
