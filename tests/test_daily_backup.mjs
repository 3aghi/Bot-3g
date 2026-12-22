// آزمون پشتیبان روزانه (daily_backup.js): یک‌بار در روز، فایل JSON به پیوی مالک، خطا → تلاش بعدی، بدون تکرار.
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const { openDb, setApi, calls } = await import('./mock-sdk.mjs');
const path = '/tmp/claude-0/-home-claude/8d25287e-fb4b-5db6-8b6d-1e75cd7d6eed/scratchpad/dbk.db';
for (const x of ['', '-wal', '-shm']) if (existsSync(path + x)) rmSync(path + x);
const conn = openDb(path);
let fail = false;
setApi(async (m, p) => { if (m === 'sendDocument' && fail) throw new Error('boom'); return { message_id: 1 }; });
globalThis.__noDailyBackup = false;
const B = await import('../tgcloud/lib/daily_backup.js');
conn.exec("INSERT OR REPLACE INTO mk_settings(key,value) VALUES('ton_address','UQabc')");
assert.equal(await B.dailyBackupTick(), true);
const docs = () => calls.filter(c => c.m === 'sendDocument');
assert.equal(docs().length, 1);
const d = docs()[0].p; assert.match(d.document.filename, /^mother_backup_\d{4}-\d\d-\d\d\.json$/);
const j = JSON.parse(new TextDecoder().decode(d.document.data)); assert.equal(j.kind, 'mother'); assert.ok(j.tables.mk_settings.rows.some(r => r.includes('UQabc')));
assert.equal(await B.dailyBackupTick(), false); assert.equal(docs().length, 1); // همان روز دوباره نمی‌فرستد
conn.exec("DELETE FROM mk_settings WHERE key='bk_day'"); fail = true;
assert.equal(await B.dailyBackupTick(), false); // خطا → قفل نیم‌ساعته
fail = false; assert.equal(await B.dailyBackupTick(), false); // هنوز قفل است
conn.exec("DELETE FROM mk_settings WHERE key='bk_lock'"); assert.equal(await B.dailyBackupTick(), true);
console.log('test_daily_backup OK');
