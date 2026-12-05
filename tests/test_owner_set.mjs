// آزمون تنظیمات/آمار پنل مالک سلف‌ساز.
import assert from 'node:assert/strict';
const { openDb, setApi, setAccount, calls } = await import('./mock-sdk.mjs');
const ddl = [
  `CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  `CREATE TABLE kv(k TEXT PRIMARY KEY, v TEXT NOT NULL, until INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE users(uid INTEGER PRIMARY KEY, name TEXT NOT NULL DEFAULT '', allowed INTEGER NOT NULL DEFAULT 0, until INTEGER NOT NULL DEFAULT 0, ts INTEGER NOT NULL DEFAULT 0, tier TEXT NOT NULL DEFAULT 'normal')`,
  `CREATE TABLE selfs(uid INTEGER PRIMARY KEY, conn TEXT NOT NULL DEFAULT '', ar_on INTEGER NOT NULL DEFAULT 0, clock_on INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE account(id INTEGER PRIMARY KEY, api_id INTEGER NOT NULL DEFAULT 0, api_hash TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', session TEXT NOT NULL DEFAULT '', ready INTEGER NOT NULL DEFAULT 0)`,
];
import { rmSync, existsSync } from 'node:fs';
const path = '/tmp/claude-0/-home-claude/fb5bfe75-0ec6-51ef-b105-348d945233fb/scratchpad/oset.db';
for (const x of ['', '-wal', '-shm']) if (existsSync(path + x)) rmSync(path + x);
const conn = openDb(path, ddl);
setApi(async () => ({ message_id: 1 }));
const O = await import('../bots/self/tgcloud/lib/owner_set.js');
const { OWNER } = await import('../bots/self/tgcloud/lib/kit.js');
const cb = (id, data) => O.setCallback({ id: 'q', from: { id }, data, message: { message_id: 1, chat: { id } } });
let n = 0; const ok = t => { n++; console.log('  ✓', t); };
assert.equal(await cb(5, 's:set'), true); assert.ok(calls.splice(0).some(c => c.m === 'answerCallbackQuery' && /مالک/.test(c.p.text))); ok('غیرمالک رد می‌شود');
await cb(OWNER, 's:set'); assert.ok(calls.splice(0).some(c => c.m === 'editMessageText' && /تنظیمات/.test(c.p.text)));
await O.setMessage({ from: { id: OWNER }, chat: { id: OWNER }, text: '123456' }, { a: 'adm_add' }); assert.equal(await O.isAdminUid(123456), true); calls.splice(0); ok('افزودن ادمین');
await cb(OWNER, 's:admdel:123456'); assert.equal(await O.isAdminUid(123456), false); calls.splice(0); ok('حذف ادمین');
await O.setMessage({ from: { id: OWNER }, chat: { id: OWNER }, text: 'bad' }, { a: 'sup_set' }); assert.ok(calls.splice(0).some(c => /@mychannel/.test(c.p.text || '')));
await O.setMessage({ from: { id: OWNER }, chat: { id: OWNER }, text: '@mysupport' }, { a: 'sup_set' }); assert.ok(calls.splice(0).some(c => /@mysupport/.test(c.p.text || ''))); ok('پشتیبانی');
conn.exec(`INSERT INTO users(uid,allowed,until,tier) VALUES(1,1,0,'pro'),(2,1,1,'vip')`);
await cb(OWNER, 's:stats'); assert.ok(calls.splice(0).some(c => c.m === 'editMessageText' && /pro=1/.test(c.p.text))); ok('آمار');
console.log(`\nowner_set: ${n} tests passed`);
