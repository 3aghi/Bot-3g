// پنل مالک ساقی‌پول: کاربران، افزودن/کسر با تأیید، بن، قفل قابلیت، گروه‌ها، تراکنش، پیام همگانی.
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const { openDb, calls } = await import('./mock-sdk.mjs');
const S = await import('../bots/pool/tgcloud/schema.js');
const path = '/tmp/saghi-pool-owner-ext.db';
for (const x of ['', '-wal', '-shm']) if (existsSync(path + x)) rmSync(path + x);
openDb(path, Object.values(S).map(t => t.ddl()));
const K = await import('../bots/pool/tgcloud/lib/kit.js');
const O = await import('../bots/pool/tgcloud/lib/owner.js');
const X = await import('../bots/pool/tgcloud/lib/owner_ext.js');
const owner = Number(K.OWNER) || 7535343420; globalThis.__saghiOwnerId = () => owner;
const t0 = Math.floor(Date.now() / 1000);
for (const [i, n, m] of [[501, 'علی', 300], [502, 'سارا', 900000], [503, 'رضا', 50]]) await K.run('INSERT INTO users(id,name,money,calc,created_at) VALUES(:i,:n,:m,:t,:t)', { i, n, m, t: t0 });
const { auditLedger } = await import('../bots/pool/tgcloud/lib/economy.js');
await auditLedger(502, 'money', 800000, 'test_big'); await auditLedger(501, 'money', 5, 'daily');
const cb = (data, uid = owner) => ({ id: 'q', data, from: { id: uid }, message: { message_id: 1, chat: { id: uid } } });
const view = async d => O.ownerCallback(cb(d));
const [main] = await O.ownerView(owner); assert.match(main, /کاربران/); assert.match(main, /قفل قابلیت‌ها/);
let r = await view(`o:${owner}:usr`); assert.match(r.text, /کل: <b>3/);
r = await view(`o:${owner}:ul:rich`); assert.match(r.text, /سارا/);
r = await view(`o:${owner}:up:501`); assert.match(r.text, /علی/); assert.ok(JSON.stringify(r.keyboard).includes('um:501'));
// افزودن پول: ورودی متنی ← تأیید ← ledger
await view(`o:${owner}:um:501`);
calls.length = 0;
assert.equal(await X.input({ chat: { id: owner, type: 'private' }, from: { id: owner }, text: '+250' }), true);
assert.ok(calls.some(c => /تأیید/.test(c.p?.text || '')));
r = await view(`o:${owner}:ok`); assert.equal((await K.get('SELECT money FROM users WHERE id=501')).money, 550);
assert.ok(await K.get("SELECT 1 x FROM pool_ledger WHERE user_id=501 AND reason='owner_adjust' AND delta=250"));
// کسر بیش از موجودی رد می‌شود
await view(`o:${owner}:um:503`); await X.input({ chat: { id: owner, type: 'private' }, from: { id: owner }, text: '-999' });
await view(`o:${owner}:ok`); assert.equal((await K.get('SELECT money FROM users WHERE id=503')).money, 50);
// مدیر (غیر مالک) نمی‌تواند پول را عوض کند ولی بن می‌تواند
await O.ownerCommand(owner, 'ادمین +7777');
r = await O.ownerCallback(cb(`o:7777:um:501`, 7777)); assert.equal(r.alert, true);
r = await O.ownerCallback(cb(`o:7777:ub:503`, 7777)); assert.equal(await X.isBanned(503), true);
r = await O.ownerCallback(cb(`o:7777:ub:503`, 7777)); assert.equal(await X.isBanned(503), false);
// مالک را نمی‌شود بن کرد
r = await view(`o:${owner}:ub:${owner}`); assert.equal(await X.isBanned(owner), false);
// بخش‌های گزارش
for (const s of ['tx:0', 'an', 'obs', 'ret', 'hl', 'bn', 'gd', 'gr', 'tl:502']) { r = await view(`o:${owner}:${s}`); assert.ok(r.text, s); }
r = await view(`o:${owner}:an`); assert.match(r.text, /502/);
// قفل قابلیت
assert.equal(await X.featureOff('farm'), false); await view(`o:${owner}:lkt:farm`); assert.equal(await X.featureOff('farm'), true);
assert.equal(X.featureOfWord('مزرعه'), 'farm'); assert.equal(X.featureOfCallback('q', 'dep'), 'bank'); assert.equal(X.featureOfCallback('f', 'x'), 'farm');
r = await O.ownerCallback(cb(`o:7777:lkt:farm`, 7777)); assert.equal(r.alert, true);
await view(`o:${owner}:lkt:farm`);
// پیام همگانی دسته‌ای
await view(`o:${owner}:bt:all`);
assert.equal(await X.input({ chat: { id: owner, type: 'private' }, from: { id: owner }, text: 'سلام همه' }), true);
calls.length = 0; r = await view(`o:${owner}:bg`);
assert.equal(calls.filter(c => c.m === 'sendMessage' && c.p.text === 'سلام همه').length, 3);
assert.match(r.text, /ارسال تمام شد/);
// کاربر عادی ورودی را مصرف نمی‌کند
assert.equal(await X.input({ chat: { id: 5, type: 'private' }, from: { id: 5 }, text: 'x' }), false);
console.log('Saghipool owner ext OK');
