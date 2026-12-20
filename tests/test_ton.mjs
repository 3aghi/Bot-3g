// آزمون واریز TON: تطبیق memo، یک‌بار‌مصرف بودن، بدون‌تطبیق، حداقل، مسدود، جایگزینی ارائه‌دهنده، فاصلهٔ بین بررسی‌ها.
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const M = await import('./mock-sdk.mjs');
const path = '/tmp/claude-0/-home-claude/bd378857-6767-51be-a188-7a68bfe98591/scratchpad/ton.db';
for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s);
M.openDb(path);
let OFF = 0; const BASE = Date.now(); Date.now = () => BASE + OFF * 1000;
M.setApi(async () => ({ ok: true }));
const W = await import('../tgcloud/lib/wallet/core.js');
const T = await import('../tgcloud/lib/mini/ton_poll.js');
const mini = (await import('../tgcloud/endpoints/mini.js')).default;
const OWNER = 7535343420, ADDR = 'UQAJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCYXe';
let pass = 0; const ok = n => { pass++; console.log('  ✓', n); };

assert.equal(T.canonHash('AQIDBA=='), '01020304'); assert.equal(T.canonHash('AQID-A_8'.slice(0, 8)), T.canonHash('AQID+A/8'));
assert.equal(T.canonHash('ABCDEF' + '0'.repeat(58)), ('abcdef' + '0'.repeat(58)));
ok('canonHash: base64/base64url/hex مثل پایتون');

await W.setSetting('usd_mode', '0'); await W.setSetting('ton_address', ADDR); await W.setSetting('min_dep_ton', '0.5'); await W.setSetting('ref_pct', '10');
await W.ensureUser(1); await W.ensureUser(2, 1);
const memo2 = (await W.user(2)).memo, memo1 = (await W.user(1)).memo;
const tx = (h, v, c, src = 'EQsrc') => ({ transaction_id: { hash: h }, utime: 1, in_msg: { value: String(v), source: src, message: c } });
let calls = [], mode = 'v2';
M.setFetch(async url => {
  calls.push(url);
  const json = async () => {
    if (url.includes('/api/v2/') && mode === 'v2') return { ok: true, result: [
      tx('h'.repeat(1) + '1'.repeat(63), 2e9, memo2),            // معتبر
      tx('2'.repeat(64), 1e8, memo2),                            // کمتر از حداقل
      tx('3'.repeat(64), 3e9, 'SBF-ZZZZZZ'),                     // memo ناشناس
      tx('4'.repeat(64), 3e9, 'hello'),                          // کامنت دیگر → نادیده
      tx('5'.repeat(64), 0, memo2), tx('6'.repeat(64), 3e9, memo2, null)  // مبلغ صفر / بدون مبدأ
    ] };
    if (url.includes('/api/v2/')) throw new Error('down');
    return { transactions: [{ hash: '7'.repeat(64), now: 1, in_msg: { value: '4000000000', source: 'EQx', message_content: { decoded: { type: 'text_comment', comment: memo1.toLowerCase() } } } }] };
  };
  if (mode === 'v3' && url.includes('/api/v2/')) return { status: 502, json: async () => ({ error: 'bad gateway' }) };
  return { status: 200, json };
});
// 'h'+'1'*63 معتبر hex نیست → hash عیناً کوچک‌شده/تبدیل می‌شود؛ مهم یکتایی است
const n1 = await T.pollIfDue(20);
assert.equal(n1, 1); assert.equal(await W.balance(2, 'ton'), 2e9); assert.equal(await W.balance(1, 'ton'), 2e8, 'پاداش ۱۰٪ دعوت‌کننده');
assert.equal((await M.db.get('SELECT COUNT(*) AS n FROM mk_unmatched')).n, 3, 'ممو‌ناشناس + کم‌تر از حداقل + واریز بدون ممو');
const owner = M.calls.filter(c => c.m === 'sendMessage' && c.p.chat_id === OWNER);
assert.equal(owner.filter(c => /بدون تطبیق/.test(c.p.text)).length, 2);
ok('واریز معتبر شارژ شد + پاداش دعوت؛ کم‌تر از حداقل و memo ناشناس «بدون تطبیق»؛ کامنت دیگر/مبلغ صفر/بدون مبدأ نادیده');

// فاصلهٔ حداقل
const c0 = calls.length; assert.equal(await T.pollIfDue(20), null); assert.equal(calls.length, c0);
ok('بررسی مجدد زیر ۲۰ ثانیه انجام نمی‌شود (فشار به API ندارد)');
// دوباره بعد از فاصله: هیچ شارژ تکراری و هیچ اعلان تکراری
OFF += 25; M.calls.length = 0;
assert.equal(await T.pollIfDue(20), 0); assert.equal(await W.balance(2, 'ton'), 2e9);
assert.equal(M.calls.filter(c => /بدون تطبیق/.test(c.p?.text || '')).length, 0);
ok('بررسی بعدی: همان تراکنش‌ها دوباره شارژ/اعلان نمی‌شوند');
// جایگزینی ارائه‌دهنده + memo حروف کوچک
mode = 'v3'; OFF += 25; calls = [];
assert.equal(await T.pollIfDue(20), 1); assert.equal(await W.balance(1, 'ton'), 2e8 + 4e9);
assert.ok(calls.some(u => u.includes('/api/v3/')));
assert.equal((await T.pollStatus()).provider, 'toncenter-v3');
ok('اگر toncenter v2 خراب باشد v3 جایگزین می‌شود؛ memo با حروف کوچک هم تطبیق می‌خورد');
// همهٔ ارائه‌دهنده‌ها خراب → خطا ثبت، شارژی نه
M.setFetch(async () => { throw new Error('net'); }); OFF += 25;
assert.equal(await T.pollIfDue(20), null); assert.match((await T.pollStatus()).err, /toncenter-v2/);
ok('قطعی همهٔ ارائه‌دهنده‌ها: خطا برای مالک ثبت می‌شود و بدون شارژ اشتباه');
// هم‌زمانی: ۸ درخواست هم‌زمان → فقط یک بررسی
OFF += 25; let hits = 0; M.setFetch(async () => { hits++; return { status: 200, json: async () => ({ ok: true, result: [] }) }; });
await Promise.all(Array.from({ length: 8 }, () => T.pollIfDue(20)));
assert.equal(hits, 1); ok('۸ بررسی هم‌زمان → فقط یک تماس به API');
// از مسیر مینی‌اپ
OFF += 25;
const r = await mini({ m: 'POST', p: '/api/mini/deposit/check' }, { initData: { user: { id: 2, first_name: 'b' } } });
assert.equal(r.checked, true); assert.equal(r.wallet.balances.ton, 2);
ok('مسیر deposit/check مینی‌اپ کار می‌کند');

// قصد شارژ: کیف پول کامنت نفرستاد → با آدرس فرستنده + مبلغ شارژ می‌شود
{
  const WAL = 'UQAJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCYXe', RAW = '0:' + '09'.repeat(32);
  assert.equal(T.addrKey(WAL), '09'.repeat(32)); assert.equal(T.addrKey(RAW), '09'.repeat(32));
  await W.ensureUser(7); await T.setIntent(7, 1.5e9, WAL); await T.setIntent(8, 1.5e9, 'UQ' + 'x'.repeat(46));
  const b0 = await W.balance(7, 'ton');
  const n = await T.processTxs([{ hash: 'a'.repeat(64), utime: Math.floor(Date.now() / 1000) + 5, value: '1500000000', src: RAW, comment: '' },
    { hash: 'b'.repeat(64), utime: Math.floor(Date.now() / 1000) + 5, value: '1500000000', src: '0:' + '0a'.repeat(32), comment: '' }]);
  assert.equal(n, 1); assert.equal(await W.balance(7, 'ton') - b0, 1.5e9);
  assert.equal(await T.processTxs([{ hash: 'a'.repeat(64), utime: 1, value: '1500000000', src: RAW, comment: '' }]), 0, 'تکراری شارژ نمی‌شود');
  ok('بدون ممو: تطبیق با آدرس فرستنده + مبلغ شارژ می‌کند؛ ناشناس فقط به مالک اطلاع می‌رسد');
}

// بدون ممو و بدون قصد: آدرس ثبت‌شده به‌تنهایی اثبات مالکیت نیست ⇒ شارژ خودکار نمی‌شود (فقط به مالک خبر می‌رسد)
{
  const ADDR = '0:' + '09'.repeat(32);
  await W.ensureUser(9); await W.setWallet(9, ADDR); const b0 = await W.balance(9, 'ton');
  assert.equal(await T.processTxs([{ hash: 'c'.repeat(64), utime: 1, value: '700000000', src: ADDR, comment: '' }]), 0);
  assert.equal(await W.balance(9, 'ton'), b0, 'فقط با آدرس ثبت‌شده شارژ نمی‌شود');
  ok('بدون ممو و بدون قصد شارژ: خودکار شارژ نمی‌شود، فقط به مالک اطلاع می‌رسد');
}
// پنج حساب با یک کیف پول هم‌زمان ۱ تون می‌فرستند: هر مبلغ یکتا فقط به صاحب همان قصد می‌رسد
{
  const ADDR = '0:' + '0a'.repeat(32), us = [21, 22, 23, 24, 25], amts = [];
  for (const u of us) { await W.ensureUser(u); await W.setWallet(u, ADDR); amts.push(await T.setIntent(u, 1e9, ADDR)); }
  assert.equal(new Set(amts).size, 5, 'مبلغ هر قصد یکتاست');
  assert.ok(amts.every(a => Math.abs(a - 1e9) < 2e4), 'اختلاف ناچیز است');
  const b = {}; for (const u of us) b[u] = await W.balance(u, 'ton');
  // کاربر ۲۳ و ۲۱ پرداخت می‌کنند؛ بقیه هنوز نه
  const n = await T.processTxs([{ hash: 'e1'.padEnd(64, '1'), utime: 2e9, value: String(amts[2]), src: ADDR, comment: '' }, { hash: 'e2'.padEnd(64, '2'), utime: 2e9, value: String(amts[0]), src: ADDR, comment: '' }]);
  assert.equal(n, 2);
  assert.equal(await W.balance(23, 'ton') - b[23], amts[2]); assert.equal(await W.balance(21, 'ton') - b[21], amts[0]);
  for (const u of [22, 24, 25]) assert.equal(await W.balance(u, 'ton'), b[u], 'کاربر ' + u + ' بی‌دلیل شارژ نشد');
  // مبلغ گرد (۱ تون دقیق) که با هیچ قصدی نمی‌خواند و چند قصد فعال دارد ⇒ حدس نمی‌زنیم
  assert.equal(await T.processTxs([{ hash: 'e3'.padEnd(64, '3'), utime: 2e9, value: '1000000000', src: ADDR, comment: '' }]), 0);
  for (const u of [22, 24, 25]) assert.equal(await W.balance(u, 'ton'), b[u]);
  ok('۵ حساب با یک کیف پول: مبلغ یکتا هر واریز را به صاحبش می‌رساند؛ مبلغ مبهم شارژ نمی‌شود');
}
console.log(`\n${pass} آزمون TON سبز`);
