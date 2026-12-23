// آزمون‌های JS-only: برگشت جبرانی هنگام خطا، قفل در درخواست‌های همزمان، و پایستگی مجموع پول.
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const { openDb, db } = await import('./mock-sdk.mjs');
const W = await import('../tgcloud/lib/wallet/core.js');
const path = '/tmp/claude-0/-home-claude/bd378857-6767-51be-a188-7a68bfe98591/scratchpad/atom.db';
for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s);
openDb(path);
const total = async cur => Number((await db.get('SELECT COALESCE(SUM(remaining),0) AS s FROM mk_lots WHERE cur=:c', { ':c': cur })).s);
let pass = 0; const ok = (name) => { pass++; console.log('  ✓', name); };

await W.setSetting('ref_pct', '0');
for (const u of [1, 2, 3]) await W.ensureUser(u);
await W.deposit(1, 'ton', 10 * W.NANO, 'seed1');
await W.deposit(1, 'stars', 1000, 'seed2');

// ۱) خطا وسط انتقال: بعد از بدهکارکردن، اعتبار گیرنده خطا بدهد ← همه‌چیز باید برگردد
{
  const before = { a: await W.balances(1), b: await W.balances(2) };
  const realAll = db.run; let n = 0;
  db.run = async (sql, p) => { if (/INSERT INTO mk_lots/.test(sql) && ++n === 1) throw new Error('boom'); return realAll.call(db, sql, p); };
  await assert.rejects(() => W.transfer(1, 2, 'ton', 3 * W.NANO), /boom/);
  db.run = realAll;
  assert.deepEqual(await W.balances(1), before.a); assert.deepEqual(await W.balances(2), before.b);
  assert.equal((await db.get("SELECT COUNT(*) AS n FROM mk_locks")).n, 0, 'قفل باید آزاد شود');
  assert.equal((await db.get("SELECT COUNT(*) AS n FROM mk_ops WHERE state='rolled_back'")).n, 1);
  ok('خطا وسط انتقال: موجودی‌ها برگشت، قفل آزاد، عملیات rolled_back ثبت شد');
}
// ۲) خطا وسط برداشت (بعد از کسر، هنگام ثبت درخواست)
{
  await W.setSetting('min_wd_ton', '0');
  const before = await W.balances(1); const realAll = db.run;
  db.run = async (sql, p) => { if (/INSERT INTO mk_withdrawals/.test(sql)) throw new Error('boom2'); return realAll.call(db, sql, p); };
  await assert.rejects(() => W.requestWithdraw(1, 'ton', 2 * W.NANO, 'UQx'), /boom2/);
  db.run = realAll;
  assert.deepEqual(await W.balances(1), before);
  ok('خطا هنگام ثبت برداشت: مبلغ کسرشده برگشت');
}
// ۳) همزمانی: ۴۰ انتقال هم‌زمان؛ نباید موجودی منفی یا پول از هیچ ساخته شود
{
  const t0 = await total('ton');
  const jobs = [];
  for (let i = 0; i < 40; i++) jobs.push(W.transfer(1, 2 + (i % 2), 'ton', 1 * W.NANO));
  const res = await Promise.all(jobs);
  const okN = res.filter(r => r[0]).length;
  const b = [await W.balance(1, 'ton'), await W.balance(2, 'ton'), await W.balance(3, 'ton')];
  assert.equal(b.reduce((a, x) => a + x, 0), t0, 'مجموع باید ثابت بماند');
  assert.ok(b.every(x => x >= 0));
  assert.equal(b[0], t0 - okN * W.NANO);
  assert.equal(okN, 10, 'کاربر ۱ دقیقاً ۱۰ گرام داشت');
  ok(`۴۰ انتقال هم‌زمان: ${okN} موفق، مجموع ثابت (${t0}), بدون موجودی منفی`);
}
// ۴) برداشت‌های هم‌زمان از یک موجودی: فقط به اندازهٔ موجودی بپذیرد
{
  await W.deposit(2, 'ton', 5 * W.NANO, 'seed3'); // برای اطمینان از موجودی مشخص
  const before = await W.balance(2, 'ton');
  const n = Math.floor(before / (2 * W.NANO));
  const res = await Promise.all(Array.from({ length: n + 6 }, () => W.requestWithdraw(2, 'ton', 2 * W.NANO, 'UQx')));
  assert.equal(res.filter(r => r[0]).length, n);
  assert.equal(await W.balance(2, 'ton'), before - n * 2 * W.NANO);
  ok(`برداشت هم‌زمان: دقیقاً ${n} از ${n + 6} درخواست پذیرفته شد`);
}
// ۵) واریز تکراری هم‌زمان (همان refId) فقط یک‌بار اثر کند
{
  const before = await W.balance(3, 'ton');
  const res = await Promise.all(Array.from({ length: 10 }, () => W.deposit(3, 'ton', W.NANO, 'dup-ref')));
  assert.equal(res.filter(r => r !== null).length, 1);
  assert.equal(await W.balance(3, 'ton'), before + W.NANO);
  ok('۱۰ واریز هم‌زمان با یک شناسه: فقط یک‌بار شارژ شد');
}
// ۶) مصرف هم‌زمان کد تخفیف با ظرفیت ۱ و تأیید/رد هم‌زمان یک برداشت
{
  await W.deposit(1, 'ton', 3 * W.NANO, 'seed4');
  await W.couponSave('ONE1', 10, 1);
  const r = await Promise.all([1, 2, 3].map(u => W.couponUse('ONE1', u)));
  assert.equal(r.filter(Boolean).length, 1);
  const [ok1, , wid] = await W.requestWithdraw(1, 'ton', W.NANO, 'UQ1');
  assert.ok(ok1);
  const before = await W.balance(1, 'ton');
  const d = await Promise.all([W.decideWithdraw(wid, false), W.decideWithdraw(wid, false), W.decideWithdraw(wid, true)]);
  assert.equal(d.filter(Boolean).length, 1);
  const w = await W.withdrawal(wid);
  assert.equal(await W.balance(1, 'ton'), w.status === 'rejected' ? before + W.NANO : before);
  ok('ظرفیت کد تخفیف و تصمیم‌گیری هم‌زمان برداشت: فقط یک‌بار اثر کرد');
}
// ۷) قفل مرده (پردازش وسط کار مرده) بعد از TTL آزاد می‌شود
{
  await db.run("INSERT OR REPLACE INTO mk_locks(key,token,until) VALUES('wallet','dead',:u)", { ':u': Math.floor(Date.now() / 1000) - 1 });
  assert.equal(await W.deposit(3, 'stars', 5, 'after-dead-lock') !== null, true);
  ok('قفل منقضی‌شده آزاد شد و عملیات بعدی انجام شد');
}
// ۸) پایستگی کلی: مجموع تراکنش‌ها = مجموع باقی‌مانده لات‌ها
{
  for (const cur of W.CURS) {
    const tx = Number((await db.get('SELECT COALESCE(SUM(amount),0) AS s FROM mk_tx WHERE cur=:c', { ':c': cur })).s);
    const wd = Number((await db.get("SELECT COALESCE(SUM(amount),0) AS s FROM mk_withdrawals WHERE cur=:c AND status='pending'", { ':c': cur })).s);
    // برداشت‌های در انتظار از لات‌ها کسر شده‌اند و در mk_tx با amount منفی (withdraw_hold) ثبت شده‌اند
    assert.equal(tx, await total(cur), `ledger ${cur}`);
    void wd;
  }
  assert.equal((await W.openOps(0)).length, 0);
  ok('دفتر کل (mk_tx) با مجموع لات‌ها برابر است و عملیات نیمه‌تمام وجود ندارد');
}
console.log(`\n${pass} آزمون اتمیک‌بودن سبز`);
