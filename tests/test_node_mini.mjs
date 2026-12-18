// مینی‌اپ ← مدیریت ← سایر ← سرور سوم: فقط مالک؛ کلید هرگز برنمی‌گردد.
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
import { openDb } from './mock-sdk.mjs';
import { run } from '../tgcloud/lib/wallet/sql.js';
const path = '/tmp/saghi-nodemini.db'; for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s); openDb(path);
const mini = (await import('../tgcloud/endpoints/mini.js')).default, OWNER = 7535343420, USER = 44444444;
const call = (id, m, p, b) => mini({ m, p, q: {}, b }, { initData: { user: { id, first_name: 'T' } } });
await assert.rejects(() => call(USER, 'GET', '/api/mini/admin/node'), /فقط مالک/);
await assert.rejects(() => call(USER, 'POST', '/api/mini/admin/node', { a: 'off' }), /فقط مالک/);
let n = await call(OWNER, 'GET', '/api/mini/admin/node');
assert.equal(n.configured, false); assert.equal(n.cap, 80000);
await assert.rejects(() => call(OWNER, 'POST', '/api/mini/admin/node', { a: 'set', url: 'http://x', key: 'k' }), /فرمت/);
n = await call(OWNER, 'POST', '/api/mini/admin/node', { a: 'set', url: 'https://node.example', key: 'k0123456789abcdef-secret' });
assert.equal(n.configured, true); assert.equal(n.url, 'https://node.example'); assert.ok(!JSON.stringify(n).includes('secret'), 'کلید نباید برگردد');
n = await call(OWNER, 'POST', '/api/mini/admin/node', { a: 'cap', n: 50000 }); assert.equal(n.cap, 50000);
n = await call(OWNER, 'POST', '/api/mini/admin/node', { a: 'off' }); assert.equal(n.configured, false);
console.log('node mini OK');
