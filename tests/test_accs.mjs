// آزمون افزودن اکانت (پلن ← مدت ← شماره ← کد)، دو قالب کد، فهرست و کد ورود.
import assert from 'node:assert/strict';
const { openDb, setApi, setAccount, calls } = await import('./mock-sdk.mjs');
const ddl = [
  `CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  `CREATE TABLE kv(k TEXT PRIMARY KEY, v TEXT NOT NULL, until INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE users(uid INTEGER PRIMARY KEY, name TEXT NOT NULL DEFAULT '', allowed INTEGER NOT NULL DEFAULT 0, until INTEGER NOT NULL DEFAULT 0, ts INTEGER NOT NULL DEFAULT 0, tier TEXT NOT NULL DEFAULT 'normal')`,
  `CREATE TABLE account(id INTEGER PRIMARY KEY, api_id INTEGER NOT NULL DEFAULT 0, api_hash TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', session TEXT NOT NULL DEFAULT '', ready INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE accs(aid INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER NOT NULL DEFAULT 0, phone TEXT NOT NULL DEFAULT '', session TEXT NOT NULL DEFAULT '', ready INTEGER NOT NULL DEFAULT 0, tier TEXT NOT NULL DEFAULT 'normal', until INTEGER NOT NULL DEFAULT 0, by_owner INTEGER NOT NULL DEFAULT 0, ts INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE gwallet(uid INTEGER PRIMARY KEY, bal INTEGER NOT NULL DEFAULT 0, last_daily INTEGER NOT NULL DEFAULT 0, ref_by INTEGER NOT NULL DEFAULT 0, invited INTEGER NOT NULL DEFAULT 0, memo TEXT NOT NULL DEFAULT '', name TEXT NOT NULL DEFAULT '')`,
  `CREATE TABLE gledger(id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER NOT NULL, delta INTEGER NOT NULL, kind TEXT NOT NULL, ref TEXT NOT NULL DEFAULT '', ts INTEGER NOT NULL DEFAULT 0, UNIQUE(ref))`,
];
import { rmSync, existsSync } from 'node:fs';
const path = '/tmp/claude-0/-home-claude/fb5bfe75-0ec6-51ef-b105-348d945233fb/scratchpad/accs.db';
for (const x of ['', '-wal', '-shm']) if (existsSync(path + x)) rmSync(path + x);
const conn = openDb(path, ddl);
conn.exec(`INSERT INTO account(id,api_id,api_hash) VALUES(1,123,'${'a'.repeat(32)}')`);
setApi(async () => ({ message_id: 1 }));
globalThis.__saghiFactory = () => true;
const A = await import('../bots/self/tgcloud/lib/accs.js');
const { OWNER, kvSet, kvDel } = await import('../bots/self/tgcloud/lib/kit.js');
const cb = (id, data) => A.accsCallback({ id: 'q', from: { id }, data, message: { message_id: 1, chat: { id } } });
const msg = (id, text) => A.accsMessage({ from: { id }, chat: { id, type: 'private' }, message_id: 9, text });
const said = re => calls.splice(0).some(c => c.p && re.test(String(c.p.text || '')));
let n = 0; const ok = t => { n++; console.log('  ✓', t); };

for (const [i, o] of [['5 5 2 7 5', '55275'], ['73837', '73837'], ['۶۲۶۵۵', '62655'], ['5-5-6-2-6', '55626'], ['5 5–6 2 6', '55626']]) assert.equal(A.normCode(i), o);
for (const bad of ['abc', '1234', '1234567', '12 ab 45', '']) assert.equal(A.normCode(bad), null);
ok('قالب‌های کد');

let session = null, bad = false;
setAccount(async (op, a) => {
  if (op === 'sendCode') return { hash: 'H', session: { s: 'S1' } };
  if (op === 'signIn') { if (a.code !== '55275') throw new Error('PHONE_CODE_INVALID'); return { session: { s: 'S2' } }; }
  if (op === 'lastcode') return { code: '73837', date: Math.floor(Date.now() / 1000) - 5 };
  if (op === 'logout') return {};
  return {};
});
await cb(OWNER, 's:oa'); assert.ok(said(/پلن/)); ok('مرحلهٔ پلن');
await cb(OWNER, 's:aap:pro'); assert.ok(said(/مدت/)); ok('مرحلهٔ مدت');
await cb(OWNER, 's:aad:pro:30'); assert.ok(said(/شمارهٔ اکانت/));
await msg(OWNER, '+989121112233'); assert.ok(said(/فاصله یا خط تیره/)); ok('شماره ← هشدار قالب کد');
await msg(OWNER, '1 1 1 1 1'); assert.ok(said(/از اول شروع شد/)); assert.equal(Number((conn.prepare('SELECT COUNT(*) n FROM accs').get()).n), 0); ok('کد غلط ← شروع از اول');
await cb(OWNER, 's:aap:pro'); await cb(OWNER, 's:aad:pro:30'); await msg(OWNER, '+989121112233'); calls.splice(0);
const started = [], delivered = [];
globalThis.__saghiSubApi = () => ({ start: async (aid, cfg) => { started.push({ aid, cfg }); return { ok: true }; }, stop: async () => ({}), deliver: async (aid, p) => { delivered.push({ aid, p }); return { ok: true, r: { code: '11111', date: Math.floor(Date.now() / 1000) } }; } });
await msg(OWNER, '5 5 2 7 5'); assert.ok(said(/وصل و سلف/));
const row = conn.prepare('SELECT * FROM accs').get(); assert.equal(row.tier, 'pro'); assert.equal(row.ready, 1); assert.equal(row.by_owner, 1);
assert.equal(started.length, 1); assert.equal(started[0].aid, row.aid); assert.equal(started[0].cfg.holder, OWNER); assert.equal(started[0].cfg.tier, 'pro');
assert.equal(conn.prepare('SELECT ready FROM account WHERE id=1').get().ready, 0, 'اکانت اصلی دست نخورد'); ok('کد درست ← فعال، رایگان، موتور مستقل خود اکانت');
await kvDel(`subon:${row.aid}`);
await kvDel(`subon:${row.aid}`); started.length = 0; await (await import('../bots/self/tgcloud/lib/accs.js')).ensureSubs(); assert.equal(started.length, 1); ok('ensureSubs موتور اکانت‌های موجود را بالا می‌آورد'); await kvDel(`subon:${row.aid}`);
await cb(OWNER, 's:ol:0'); assert.ok(calls.splice(0).some(c => c.m === 'editMessageText' && /\(1\)/.test(c.p.text))); ok('فهرست همهٔ اکانت‌ها');
await cb(OWNER, `s:acode:${row.aid}`); assert.ok(said(/73837/)); ok('کد ورود برای مالک');
globalThis.__saghiFactory = () => false;
await cb(OWNER, `s:acode:${row.aid}`); assert.ok(said(/اصلی/)); ok('در سلف‌سازهای دیگر غیرفعال');
globalThis.__saghiFactory = () => true;
await kvSet(`subon:${row.aid}`, 1, 3600); await cb(OWNER, `s:acode:${row.aid}`); assert.ok(delivered.some(d => d.p.acct?.op === 'lastcode') && said(/11111/)); ok('کد ورود از موتور خود اکانت');
// کاربر عادی: پول لازم؛ قیمت ندارد → فروشی نیست
await cb(77, 's:aap:pro'); assert.ok(said(/فروشی نیست/));
conn.exec(`INSERT INTO settings(key,value) VALUES('gram_price_pro_30','100')`); // قیمت مدل «بدون ورود» نباید مدل شماره را فروشی کند
await cb(77, 's:aap:pro'); assert.ok(said(/فروشی نیست/)); ok('قیمت دو مدل جداست');
conn.exec(`INSERT INTO settings(key,value) VALUES('gram_nprice_pro_30','100')`);
await cb(77, 's:aap:pro'); await cb(77, 's:aad:pro:30'); assert.ok(said(/موجودی کافی نیست/));
conn.exec(`INSERT INTO gwallet(uid,bal) VALUES(77,150)`);
await cb(77, 's:aad:pro:30'); await msg(77, '+989123334455'); calls.splice(0); await msg(77, '55275');
assert.equal(conn.prepare('SELECT bal FROM gwallet WHERE uid=77').get().bal, 50); assert.equal(Number(conn.prepare('SELECT COUNT(*) n FROM accs WHERE uid=77 AND ready=1').get().n), 1); assert.ok(!conn.prepare('SELECT allowed FROM users WHERE uid=77').get()?.allowed, 'مدل شماره، اشتراک بدون‌ورود نمی‌دهد'); ok('کاربر عادی: کسر Gram و فعال‌سازی');
console.log(`\naccs: ${n} tests passed`);
