// پاداش گیفت/لول دعوت‌شده‌ها (ممبرگیر حرفه‌ای)
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const { openDb, db, calls, setApi, setAccount } = await import('./mock-sdk.mjs');
const S = await import('../bots/member/tgcloud/schema.js');
const path = '/tmp/claude-0/-home-claude/cddc1083-9e9d-5810-8f62-09fa3879b9ad/scratchpad/tr.db';
for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s);
const conn = openDb(path, Object.values(S).map(t => t.ddl()));
for (const t of Object.values(S)) assert.deepEqual([...t.cols].sort(), conn.prepare(`PRAGMA table_info(${t.__table})`).all().map(r => r.name).sort(), t.__table);
const C = await import('../bots/member/tgcloud/lib/mg_core.js');
const T = await import('../bots/member/tgcloud/lib/mg_traits.js');
const U = await import('../bots/member/tgcloud/lib/mg_user.js');
let pass = 0; const ok = n => { pass++; console.log('  ✓', n); };
setApi(async m => (m.startsWith('send') ? { message_id: 1 } : m === 'getMe' ? { id: 5, username: 'b' } : true));
const take = () => calls.splice(0);
const bal = async id => Number((await db.get('SELECT balance FROM users WHERE id=:i', { ':i': id })).balance);
const t0 = Math.floor(Date.now() / 1000);
const mk = async (id, ref, un) => C.run('INSERT INTO users(id,username,first_name,referred_by,referral_paid,first_seen) VALUES(:i,:u,:f,:r,1,:t)', { i: id, u: un, f: 'U' + id, r: ref, t: t0 });
await mk(1, null, 'a'); await mk(2, 1, 'friend'); await mk(3, 1, null); await mk(4, 1, 'poor');
globalThis.__saghiTier = () => 'pro';
let traits = { friend: { nft: 3, gift: 12, level: 6 }, poor: { nft: 0, gift: 0, level: 1 } }, accCalls = 0;
setAccount(async (op, a) => { accCalls++; if (op !== 'userTraits') return {}; const t = traits[a.username]; if (!t) throw new Error('USER_NOT_FOUND'); return t; });

// قوانین
assert.equal(await T.addRule('nft', 5, 2, 1), null); assert.equal(await T.addRule('x', 1, 0, 1), null); assert.equal(await T.addRule('gift', 1, 0, 0), null);
await T.addRule('nft', 1, 0, 3); await T.addRule('nft', 3, 0, 5); await T.addRule('gift', 10, 20, 2); await T.addRule('level', 5, 0, 4);
assert.deepEqual((await T.matchRules({ nft: 3, gift: 12, level: 6 })).map(x => x[1]), [5, 2, 4], 'بهترین قانون هر دسته');
assert.deepEqual(await T.matchRules({ nft: 0, gift: 25, level: null }), []);
assert.equal(await T.settle(2), 0, 'خاموش'); await C.run("INSERT INTO settings(key,value) VALUES('ref_traits_enabled','1')");
assert.equal(await T.settle(2), 0, 'اکانت واردنشده'); ok('قوانین و تطبیق');
await C.run('INSERT INTO account(id,api_id,api_hash,phone,session,ready) VALUES(1,123456,:h,:p,:s,1)', { h: 'a'.repeat(32), p: '+1', s: '"x"' });
const before = await bal(1); take();
assert.equal(await T.settle(2), 11); assert.equal(await bal(1), before + 11);
assert.ok(calls.some(x => x.m === 'sendMessage' && x.p.chat_id === 1 && /ویژگی/.test(x.p.text))); take();
const n = accCalls; assert.equal(await T.settle(2), 0); assert.equal(await bal(1), before + 11); assert.equal(accCalls, n, 'یک‌بار'); ok('پرداخت یک‌بارهٔ NFT+گیفت+لول');
// بدون ویژگی: پرداختی نیست ولی تمام می‌شود
assert.equal(await T.settle(4), 0); assert.equal((await db.get('SELECT paid FROM traits WHERE user_id=4')).paid, 1);
// بدون یوزرنیم: تلاش تکرار تا سقف، بعد بسته
for (let i = 1; i <= T.MAX_TRIES; i++) { await T.settle(3); await C.run('UPDATE traits SET try_at=0 WHERE user_id=3'); }
assert.equal((await db.get('SELECT paid FROM traits WHERE user_id=3')).paid, 1); assert.equal(await bal(1), before + 11); ok('بدون یوزرنیم: تلاش محدود و بسته');
// قدیمی‌ها (قبل از روشن شدن) سنجیده نمی‌شوند
await mk(5, 1, 'friend'); await C.putS('ref_traits_since', t0 + 1000); assert.equal(await T.settle(5), 0); assert.ok(!(await db.get('SELECT 1 FROM traits WHERE user_id=5'))); ok('فقط دعوت‌شده‌های بعد از روشن‌شدن');
// پلن غیرحرفه‌ای
await C.putS('ref_traits_since', '0'); globalThis.__saghiTier = () => 'silver'; assert.equal(await T.enabled(), false); assert.equal(await T.settle(5), 0); globalThis.__saghiTier = () => 'pro'; ok('فقط پلن حرفه‌ای');
// پنل
const [txt] = await T.rulesView(); assert.match(txt, /گیفت NFT/); await T.rulesCb({ uid: 1 }, ['admin', 'rules', 'del', '1'], async () => {});
assert.equal((await T.rules('nft')).length, 1); ok('پنل مالک');
// sweep و مسیر ثبت‌نام
await C.run('UPDATE traits SET paid=0 WHERE user_id=2'); await C.run('UPDATE traits SET try_at=0 WHERE user_id=2'); await T.sweep(1); assert.equal((await db.get('SELECT paid FROM traits WHERE user_id=2')).paid, 1); ok('sweep');
console.log(`traits: ${pass} passed`);
