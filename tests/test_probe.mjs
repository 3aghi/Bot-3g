// خود پروب هم باید روی شبیه‌ساز بدون خطای برنامه‌نویسی اجرا شود (نتیجهٔ شبکه‌ای‌اش مهم نیست).
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const M = await import('./mock-sdk.mjs');
const path = '/tmp/claude-0/-home-claude/bd378857-6767-51be-a188-7a68bfe98591/scratchpad/probe.db';
for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s);
M.openDb(path);
M.setApi(async m => (m === 'getMe' ? { username: 'T' } : {}));
M.setFetch(async () => ({ status: 200, json: async () => ({ ok: true, result: { username: 'child', url: '' } }) }));
const { runProbe } = await import('../tgcloud/lib/probe.js');
const out = await runProbe({ token: '1:x' });
console.log(out);
assert.ok(!/❌/.test(out), 'پروب روی شبیه‌ساز نباید ❌ بدهد');
assert.equal((await M.db.get("SELECT COUNT(*) AS n FROM mk_users WHERE user_id>=9000000001")).n, 0, 'داده آزمایشی پاک شود');
assert.equal((await M.db.get("SELECT COUNT(*) AS n FROM mk_lots")).n, 0);
console.log('✓ پروب بدون خطا اجرا و تمیز می‌شود');
