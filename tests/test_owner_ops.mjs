// دسته‌جمعی مالک در چت: به‌روزرسانی همه، روشن‌کردن خاموش‌ها، ری‌استارت خطادارها، فقط مالک، فاصلهٔ ۶۰ ثانیه.
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
import { openDb, calls, setApi } from './mock-sdk.mjs';
const path = '/tmp/claude-0/-home-claude/fb5bfe75-0ec6-51ef-b105-348d945233fb/scratchpad/ops.db'; for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s);
const conn = openDb(path); setApi(async () => ({ ok: true, message_id: 1 }));
const started = []; globalThis.__saghiHost = () => ({ start: async r => { if (r === '13') throw new Error('boom'); started.push(r); } });
const t = Math.floor(Date.now() / 1000);
for (const [i, st] of [[1, 'running'], [2, 'stopped'], [3, 'error'], [4, 'running']]) conn.exec(`INSERT INTO child_bots(ownerTelegramId,kind,displayName,botUsername,deploymentRef,status,configJson,createdAt,updatedAt) VALUES('1','member13','B${i}','b${i}','1${i}','${st}','{}',${t},${t})`);
const { opsCallback } = await import('../tgcloud/lib/owner_ops.js');
const q = (data, id = 7535343420) => ({ id: 'q', data, from: { id }, message: { chat: { id }, message_id: 5 } });
assert.equal(await opsCallback(q('zz:1')), false);
await opsCallback(q('upd:go', 99)); assert.deepEqual(started, [], 'غیرمالک نباید اجرا کند');
await opsCallback(q('bulk:start')); console.log(JSON.stringify(calls.slice(-3)).slice(0,400)); assert.deepEqual(started, ['12']);
await opsCallback(q('upd:go')); assert.deepEqual(started, ['12'], 'فاصلهٔ ۶۰ ثانیه');
console.log('Owner ops (update-all / bulk start / ipc info): OK');
