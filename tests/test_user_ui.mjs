// آزمون پنل کاربر در پیوی سلف‌ساز: خصوصی/عمومی، دو مدل سلف، قیمت جدا، قفل قابلیت‌های «بدون ورود» با پلن.
import assert from 'node:assert/strict';
const { openDb, setApi, calls } = await import('./mock-sdk.mjs');
const ddl = [
  `CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  `CREATE TABLE kv(k TEXT PRIMARY KEY, v TEXT NOT NULL, until INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE users(uid INTEGER PRIMARY KEY, name TEXT NOT NULL DEFAULT '', allowed INTEGER NOT NULL DEFAULT 0, until INTEGER NOT NULL DEFAULT 0, ts INTEGER NOT NULL DEFAULT 0, tier TEXT NOT NULL DEFAULT 'normal')`,
  `CREATE TABLE account(id INTEGER PRIMARY KEY, api_id INTEGER NOT NULL DEFAULT 0, api_hash TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', session TEXT NOT NULL DEFAULT '', ready INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE accs(aid INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER NOT NULL DEFAULT 0, phone TEXT NOT NULL DEFAULT '', session TEXT NOT NULL DEFAULT '', ready INTEGER NOT NULL DEFAULT 0, tier TEXT NOT NULL DEFAULT 'normal', until INTEGER NOT NULL DEFAULT 0, by_owner INTEGER NOT NULL DEFAULT 0, ts INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE gwallet(uid INTEGER PRIMARY KEY, bal INTEGER NOT NULL DEFAULT 0, last_daily INTEGER NOT NULL DEFAULT 0, ref_by INTEGER NOT NULL DEFAULT 0, invited INTEGER NOT NULL DEFAULT 0, memo TEXT NOT NULL DEFAULT '', name TEXT NOT NULL DEFAULT '')`,
  `CREATE TABLE gledger(id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER NOT NULL, delta INTEGER NOT NULL, kind TEXT NOT NULL, ref TEXT NOT NULL DEFAULT '', ts INTEGER NOT NULL DEFAULT 0, UNIQUE(ref))`,
  `CREATE TABLE selfs(uid INTEGER PRIMARY KEY, conn TEXT NOT NULL DEFAULT '', rights TEXT NOT NULL DEFAULT '{}', first_name TEXT NOT NULL DEFAULT '', last_name TEXT NOT NULL DEFAULT '', enabled INTEGER NOT NULL DEFAULT 1, ar_on INTEGER NOT NULL DEFAULT 1, away_on INTEGER NOT NULL DEFAULT 0, away_text TEXT NOT NULL DEFAULT '', clock_on INTEGER NOT NULL DEFAULT 0, clock_last TEXT NOT NULL DEFAULT '', style TEXT NOT NULL DEFAULT '', hour INTEGER NOT NULL DEFAULT 0, sent INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE replies(id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER NOT NULL, keyword TEXT NOT NULL, answer TEXT NOT NULL, exact INTEGER NOT NULL DEFAULT 0)`,
];
import { rmSync, existsSync } from 'node:fs';
const path = '/tmp/claude-0/-home-claude/fb5bfe75-0ec6-51ef-b105-348d945233fb/scratchpad/userui.db';
for (const x of ['', '-wal', '-shm']) if (existsSync(path + x)) rmSync(path + x);
const conn = openDb(path, ddl);
conn.exec(`INSERT INTO account(id,api_id,api_hash) VALUES(1,123,'${'a'.repeat(32)}')`);
setApi(async () => ({ message_id: 1 }));
globalThis.__saghiFactory = () => true;
const S = await import('../bots/self/tgcloud/lib/self_main.js');
const { OWNER, putS } = await import('../bots/self/tgcloud/lib/kit.js');
const U = 555;
const start = async uid => { calls.length = 0; await S.onMessage({ message_id: 1, from: { id: uid, first_name: 'علی' }, chat: { id: uid, type: 'private' }, text: '/start' }); return calls.filter(c => c.m === 'sendMessage').at(-1)?.p; };
const cb = async (uid, data) => { calls.length = 0; await S.onCallback({ id: 'q', from: { id: uid, first_name: 'علی' }, data, message: { message_id: 5, chat: { id: uid } } }); return { edit: calls.filter(c => c.m === 'editMessageText').at(-1)?.p, ans: calls.filter(c => c.m === 'answerCallbackQuery').at(-1)?.p }; };
let n = 0; const ok = t => { n++; console.log('  ✓', t); };
const J = x => JSON.stringify(x?.reply_markup || {});

let v = await start(U); assert.match(v.text, /خصوصی/); assert.ok(!/Chat Automation/.test(v.text)); ok('خصوصی: کاربر غیرمجاز فقط پیام خصوصی می‌بیند');
conn.exec(`INSERT INTO settings(key,value) VALUES('public','1')`);
v = await start(U); assert.match(v.text, /پنل سلف‌ساز/); assert.ok(!/Chat Automation|Telegram Business/.test(v.text), 'راهنمای Business نیست');
for (const d of ['s:aa', 's:ubiz', 'g:w', 's:uhelp']) assert.ok(J(v).includes(d), d); assert.ok(!J(v).includes('s:own')); ok('عمومی: پنل کاربر با دو مدل سلف و کیف پول');
v = (await cb(U, 's:ubiz')).edit; assert.match(v.text, /بدون ورود/); assert.match(v.text, /Pro Max/); ok('مدل بدون ورود: توضیح ۴ پلن');
conn.exec(`INSERT INTO settings(key,value) VALUES('gram_price_pro_30','100'),('gram_price_normal_7','20')`);
v = (await cb(U, 's:ubiz')).edit; assert.ok(J(v).includes('g:b:pro:30') && J(v).includes('g:b:normal:7')); ok('قیمت هر پلن و مدت جدا');
conn.exec(`INSERT OR IGNORE INTO gwallet(uid,bal) VALUES(${U},0)`); conn.exec(`UPDATE gwallet SET bal=500 WHERE uid=${U}`);
await cb(U, 'g:b:normal:7'); assert.equal(conn.prepare('SELECT tier FROM users WHERE uid=?').get(U).tier, 'normal');
conn.exec(`INSERT INTO selfs(uid,conn,rights,enabled) VALUES(${U},'c1','{"can_reply":true,"can_edit_name":true}',1)`);
v = (await cb(U, 's:biz')).edit; assert.match(J(v), /🔒/); ok('Normal: قابلیت‌های بالاتر قفل');
let r = await cb(U, 's:clock'); assert.match(String(r.ans?.text), /Pro Max/); r = await cb(U, 's:t:away_on'); assert.match(String(r.ans?.text), /Pro/); r = await cb(U, 's:ai'); assert.match(String(r.ans?.text), /VIP/); ok('Normal: ساعت/منشی/AI رد می‌شود');
conn.exec(`UPDATE users SET tier='promax' WHERE uid=${U}`); r = await cb(U, 's:clock'); assert.ok(!/🔒/.test(String(r.ans?.text))); ok('Pro Max: ساعت باز');
v = await start(OWNER); assert.match(v.text, /پنل مالک سلف‌ساز/); ok('مالک: پنل مالک');
console.log(`\nuser_ui: ${n} tests passed`);
