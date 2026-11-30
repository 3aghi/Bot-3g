// پشتیبان داده‌ی فرزندها در دیتابیس Serverless: نسخه‌گذاری، اتمیک‌بودن، بازگردانی
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
import { openDb, setApi } from './mock-sdk.mjs';
const path = '/tmp/saghi-backup.db'; for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s);
openDb(path); setApi(async () => ({ ok: true }));
const data = { users: { columns: ['id', 'name'], rows: Array.from({ length: 400 }, (_, i) => [i + 1, 'u' + i]) }, groups: { columns: ['id'], rows: [[1], [2]] } };
const calls = []; let failAt = null;
globalThis.__saghiHost = () => ({
  tables: async () => Object.entries(data).map(([name, d]) => ({ name, count: d.rows.length })),
  rows: async (id, t, off, lim) => { if (failAt === t) throw new Error('boom'); return { columns: data[t].columns, rows: data[t].rows.slice(off, off + lim) }; },
  cfg: async () => ({ botId: '555000111', dir: 'member', token: 'sealed', enabled: true }),
  restoreCfg: async (id, cfg) => calls.push(['cfg', id, cfg.dir]),
  restoreRows: async (id, t, cols, rows) => { calls.push(['rows', t, rows.length]); return rows.length; }
});
const B = await import('../tgcloud/lib/child_backup.js');
const { all } = await import('../tgcloud/lib/wallet/sql.js');
let r = await B.backupBot('555000111');
assert.deepEqual(r, { bot_id: '555000111', tables: 2, rows: 402 });
assert.equal((await all('SELECT * FROM child_backup_chunks')).length, 4); // 400 → 3 تکه (150,150,100)... + groups
data.users.rows.push([999, 'new']);
r = await B.backupBot('555000111'); assert.equal(r.rows, 403);
assert.equal((await all('SELECT DISTINCT ver FROM child_backup_chunks')).length, 1, 'نسخهٔ قدیمی پاک شود');
failAt = 'groups';
await assert.rejects(() => B.backupBot('555000111'), /boom/);
assert.equal((await all('SELECT DISTINCT ver FROM child_backup_chunks')).length, 1, 'شکست وسط کار نسخهٔ سالم قبلی را خراب نکند');
failAt = null;
const st = await B.backupStatus(); assert.equal(st[0].rows, 403);
const res = await B.backupAll(['555000111', '777']); assert.ok(res[0].ok);
calls.length = 0; const rr = await B.restoreBot('555000111');
assert.equal(rr.rows, 403); assert.deepEqual(calls[0], ['cfg', '555000111', 'member']);
assert.equal(calls.filter(c => c[0] === 'rows' && c[1] === 'users').reduce((a, c) => a + c[2], 0), 401);
await assert.rejects(() => B.restoreBot('999999'), /ذخیره نشده/);
console.log('Child backup: versioned copy, rollback safety, restore OK');
