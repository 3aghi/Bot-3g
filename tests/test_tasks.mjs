// مأموریت‌های عضویت: ثبت مالک، یک‌بار برای هر کاربر، سقف، حالت تأیید مالک، کنترل شبکه.
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const { openDb, setApi } = await import('./mock-sdk.mjs');
const path = '/tmp/saghi-tasks.db'; for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s);
openDb(path);
setApi(async () => ({ message_id: 1 }));
const net = new Map(); // task → Map(hash→uid)؛ شبکهٔ هر کاربر
const where = { 1: 'A', 2: 'A', 3: 'B', 4: 'C', 5: 'C' };
let hostDown = false;
globalThis.__saghiHost = () => ({
  ipClaim: async (task, uid) => { if (hostDown) throw new Error('down'); const h = where[uid % 10]; if (!h) return { unknown: true }; const m = net.get(task) || new Map(); net.set(task, m); const o = m.get(h); if (o && o !== uid) return { dup: true }; m.set(h, uid); return { ok: true }; },
  ipRelease: async (task, uid) => { const m = net.get(task); if (m) for (const [h, u] of m) if (u === uid) m.delete(h); }
});
const mini = (await import('../tgcloud/endpoints/mini.js')).default;
const W = await import('../tgcloud/lib/wallet/core.js');
const { run } = await import('../tgcloud/lib/wallet/sql.js');
const OWNER = 7535343420;
const U = n => 1000 + n; // uid%10 = n
const call = (id, m, p, b) => mini({ m, p, b }, { initData: { user: { id, first_name: 'T' } } });
const waitDone = async uid => { await run('UPDATE mk_task_claims SET opened_at=opened_at-100 WHERE user_id=:u', { u: uid }); };

await assert.rejects(() => call(U(1), 'POST', '/api/mini/admin/tasks', { action: 'save' }), /فقط مالک/);
await assert.rejects(() => call(OWNER, 'POST', '/api/mini/admin/tasks', { action: 'save', title: 'X', url: 'http://evil', cur: 'ton', amount: '0.0005' }), /t\.me/);
await assert.rejects(() => call(OWNER, 'POST', '/api/mini/admin/tasks', { action: 'save', title: 'X', url: 'https://t.me/x', cur: 'stars', amount: '0.5' }), /صحیح/);
let a = await call(OWNER, 'POST', '/api/mini/admin/tasks', { action: 'save', title: 'ربات الف', url: 'https://t.me/a_bot?start=ref1', cur: 'ton', amount: '0.0005', mode: 'auto', cap: 2 });
assert.equal(a.items.length, 1);
const tid = a.items[0].id;
let L = await call(U(1), 'GET', '/api/mini/tasks');
assert.equal(L.items[0].descr.length > 10, true, 'متن پیش‌فرض'); assert.equal(L.items[0].amount, 0.0005); assert.match(L.ip_url, /\/ipcheck$/);
// باید اول باز کند و صبر کند
await assert.rejects(() => call(U(1), 'POST', '/api/mini/tasks/claim', { id: tid }), /باز کردن/);
await call(U(1), 'POST', '/api/mini/tasks/open', { id: tid });
await assert.rejects(() => call(U(1), 'POST', '/api/mini/tasks/claim', { id: tid }), /صبر/);
await waitDone(U(1));
hostDown = true; await assert.rejects(() => call(U(1), 'POST', '/api/mini/tasks/claim', { id: tid }), /بررسی شبکه/); hostDown = false;
assert.equal((await W.balances(U(1))).ton, 0);
let r = await call(U(1), 'POST', '/api/mini/tasks/claim', { id: tid }); assert.equal(r.status, 'paid');
assert.equal((await W.balances(U(1))).ton, 500000);
await assert.rejects(() => call(U(1), 'POST', '/api/mini/tasks/claim', { id: tid }), /قبلاً/); // یک بار
// کاربر دوم با همان شبکه: رد، مالک می‌تواند تأیید کند
await call(U(2), 'POST', '/api/mini/tasks/open', { id: tid }); await waitDone(U(2));
await assert.rejects(() => call(U(2), 'POST', '/api/mini/tasks/claim', { id: tid }), /همین شبکه/);
assert.equal((await W.balances(U(2))).ton, 0);
a = await call(OWNER, 'GET', '/api/mini/admin/tasks'); assert.equal(a.pending.length, 1); assert.equal(a.pending[0].status, 'ipblock');
// کاربر سوم شبکهٔ دیگر: می‌گیرد و سقف ۲ پر می‌شود
await call(U(3), 'POST', '/api/mini/tasks/open', { id: tid }); await waitDone(U(3));
assert.equal((await call(U(3), 'POST', '/api/mini/tasks/claim', { id: tid })).status, 'paid');
// سقف پر: تأیید دستی نیز ظرفیت ندارد و وضعیت برمی‌گردد
await assert.rejects(() => call(OWNER, 'POST', '/api/mini/admin/tasks', { action: 'approve', key: a.pending[0].key }), /ظرفیت/);
assert.equal((await call(OWNER, 'GET', '/api/mini/admin/tasks')).pending.length, 1);
await call(OWNER, 'POST', '/api/mini/admin/tasks', { action: 'save', id: tid, title: 'ربات الف', url: 'https://t.me/a_bot', cur: 'ton', amount: '0.0005', mode: 'auto', cap: 5 });
a = await call(OWNER, 'POST', '/api/mini/admin/tasks', { action: 'approve', key: a.pending[0].key });
assert.equal(a.pending.length, 0); assert.equal((await W.balances(U(2))).ton, 500000);
// استارز + حالت تأیید مالک
a = await call(OWNER, 'POST', '/api/mini/admin/tasks', { action: 'save', title: 'مینی‌اپ ب', descr: 'توضیح من', url: 'https://t.me/b_bot/app', cur: 'stars', amount: '2', mode: 'review', cap: 0 });
const t2 = a.items.find(x => x.title === 'مینی‌اپ ب').id;
assert.equal((await call(U(4), 'GET', '/api/mini/tasks')).items.find(x => x.id === t2).descr, 'توضیح من');
await call(U(4), 'POST', '/api/mini/tasks/open', { id: t2 }); await waitDone(U(4));
assert.equal((await call(U(4), 'POST', '/api/mini/tasks/claim', { id: t2 })).status, 'pending');
assert.equal((await W.balances(U(4))).stars, 0);
await assert.rejects(() => call(U(4), 'POST', '/api/mini/tasks/claim', { id: t2 }), /تأیید مالک/);
a = await call(OWNER, 'GET', '/api/mini/admin/tasks');
a = await call(OWNER, 'POST', '/api/mini/admin/tasks', { action: 'approve', key: a.pending[0].key }); assert.equal((await W.balances(U(4))).stars, 2);
// رد
await call(U(5), 'POST', '/api/mini/tasks/open', { id: t2 }); await waitDone(U(5));
await assert.rejects(() => call(U(5), 'POST', '/api/mini/tasks/claim', { id: t2 }), /همین شبکه/); // هم‌شبکه با U(4)
a = await call(OWNER, 'GET', '/api/mini/admin/tasks');
a = await call(OWNER, 'POST', '/api/mini/admin/tasks', { action: 'reject', key: a.pending[0].key });
await assert.rejects(() => call(U(5), 'POST', '/api/mini/tasks/claim', { id: t2 }), /رد شده/);
// غیرفعال
await call(OWNER, 'POST', '/api/mini/admin/tasks', { action: 'toggle', id: t2 });
assert.equal((await call(U(6), 'GET', '/api/mini/tasks')).items.some(x => x.id === t2), false);
console.log('Tasks OK');
