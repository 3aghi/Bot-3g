// آزمون شنود پیام‌های اکانت واردشده در ربات سلف: خوشامد یک‌بار، پاسخ کلیدواژه‌ای، منشی، سقف ساعتی، پیام خروجی/بات نادیده.
import assert from 'node:assert/strict';
const { openDb, setApi, setAccount, calls } = await import('./mock-sdk.mjs');
const ddl = [
  `CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  `CREATE TABLE kv(k TEXT PRIMARY KEY, v TEXT NOT NULL, until INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE users(uid INTEGER PRIMARY KEY, name TEXT NOT NULL DEFAULT '', allowed INTEGER NOT NULL DEFAULT 0, until INTEGER NOT NULL DEFAULT 0, ts INTEGER NOT NULL DEFAULT 0, tier TEXT NOT NULL DEFAULT 'normal')`,
  `CREATE TABLE selfs(uid INTEGER PRIMARY KEY, conn TEXT NOT NULL DEFAULT '', rights TEXT NOT NULL DEFAULT '{}', first_name TEXT NOT NULL DEFAULT '', last_name TEXT NOT NULL DEFAULT '', enabled INTEGER NOT NULL DEFAULT 1, ar_on INTEGER NOT NULL DEFAULT 1, away_on INTEGER NOT NULL DEFAULT 0, away_text TEXT NOT NULL DEFAULT '', clock_on INTEGER NOT NULL DEFAULT 0, clock_last TEXT NOT NULL DEFAULT '', style TEXT NOT NULL DEFAULT '', hour INTEGER NOT NULL DEFAULT 0, sent INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE replies(id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER NOT NULL, keyword TEXT NOT NULL, answer TEXT NOT NULL, exact INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE away_seen(k TEXT PRIMARY KEY, ts INTEGER NOT NULL)`,
  `CREATE TABLE account(id INTEGER PRIMARY KEY, api_id INTEGER NOT NULL DEFAULT 0, api_hash TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', session TEXT NOT NULL DEFAULT '', ready INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE acfx(id INTEGER PRIMARY KEY, name_on INTEGER NOT NULL DEFAULT 0, bio_on INTEGER NOT NULL DEFAULT 0, first_name TEXT NOT NULL DEFAULT '', last_name TEXT NOT NULL DEFAULT '', about TEXT NOT NULL DEFAULT '', last TEXT NOT NULL DEFAULT '')`,
  `CREATE TABLE rels(id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER NOT NULL, target INTEGER NOT NULL, rel TEXT NOT NULL, gender TEXT NOT NULL DEFAULT 'male', name TEXT NOT NULL DEFAULT '')`
];
const conn = openDb('/tmp/claude-0/-home-claude/fb5bfe75-0ec6-51ef-b105-348d945233fb/scratchpad/acl.db', ddl);
setApi(async () => ({}));
const S = await import('../bots/self/tgcloud/lib/self_main.js');
const { OWNER } = await import('../bots/self/tgcloud/lib/kit.js');
conn.exec(`INSERT INTO account(id,api_id,api_hash,phone,session,ready) VALUES(1,1,'h','+98912','"S"',1)`);
conn.exec(`INSERT INTO settings VALUES('acl_on','1'),('acl_welcome','سلام! به‌زودی جواب می‌دم')`);
conn.exec(`INSERT INTO selfs(uid,ar_on,away_on,away_text) VALUES(${OWNER},1,1,'الان نیستم')`);
conn.exec(`INSERT INTO replies(uid,keyword,answer,exact) VALUES(${OWNER},'قیمت','قیمت‌ها در کانال است',0)`);

let queue = [], sent = [];
setAccount(async (op, a) => {
  if (op === 'diff') { const r = a.state ? { state: '{"pts":2}', msgs: queue, users: [{ id: 11, hash: '99', bot: false, name: 'علی' }, { id: 12, hash: '98', bot: true, name: 'ب' }] } : { state: '{"pts":1}', msgs: [], users: [] }; queue = []; return { ...r, session: undefined }; }
  if (op === 'send') { sent.push(a); return {}; }
  return {};
});
// اولین نظرسنجی فقط وضعیت را می‌گیرد
assert.equal(await S.tick(), 'fast'); assert.equal(sent.length, 0);
queue = [{ id: 1, uid: 11, out: false, text: 'قیمت چنده؟', date: 1 }, { id: 2, uid: 12, out: false, text: 'سلام', date: 1 }, { id: 3, uid: 11, out: true, text: 'خودم', date: 1 }];
assert.equal(await S.tick(), 'fast');
assert.deepEqual(sent.map(x => x.text), ['سلام! به‌زودی جواب می‌دم', 'قیمت‌ها در کانال است']); // بات و پیام خروجی نادیده
assert.equal(sent[0].uid, 11); assert.equal(sent[0].hash, '99');
sent.length = 0;
queue = [{ id: 4, uid: 11, out: false, text: 'سلام', date: 2 }];
await S.tick();
assert.deepEqual(sent.map(x => x.text), ['الان نیستم']); // خوشامد دوباره نمی‌رود؛ منشی تازه
// خاموش
conn.exec(`UPDATE settings SET value='0' WHERE key='acl_on'`);
queue = [{ id: 5, uid: 11, out: false, text: 'قیمت', date: 3 }]; sent.length = 0;
assert.notEqual(await S.tick(), 'fast'); assert.equal(sent.length, 0);
console.log('Self account listener OK');
