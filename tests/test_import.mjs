// انتقال داده: دیتابیس واقعیِ ساخته‌شده توسط کد پایتون v32 ← export_v32.py ← endpoint واردکردن ← مقایسهٔ کامل
import assert from 'node:assert/strict';
import { readFileSync, rmSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const [pyDb, exportJson] = process.argv.slice(2);
const M = await import('./mock-sdk.mjs');
const path = pyDb + '.js.db'; for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s);
M.openDb(path); M.setApi(async () => ({ ok: true }));
const W = await import('../tgcloud/lib/wallet/core.js');
const mini = (await import('../tgcloud/endpoints/mini.js')).default;
const OWNER = 7535343420; const ctx = { initData: { user: { id: OWNER, first_name: 'o' } } };
execFileSync('python3', ['scripts/export_v32.py', pyDb, exportJson], { stdio: 'pipe' });
const data = JSON.parse(readFileSync(exportJson, 'utf8'));
await assert.rejects(() => mini({ m: 'POST', p: '/api/mini/admin/import', b: { table: 'mk_lots', rows: [] } }, { initData: { user: { id: 5, first_name: 'x' } } }), /فقط مالک/);
await assert.rejects(() => mini({ m: 'POST', p: '/api/mini/admin/import', b: { table: 'users; DROP', rows: [] } }, ctx), /جدول نامعتبر/);
const order = ['mk_settings', 'mk_users', 'mk_lots', 'mk_tx', 'mk_deposits', 'mk_coupons', 'mk_coupon_uses', 'mk_unmatched', 'mk_withdrawals'];
const run = async () => { let ins = 0; for (const t of order) { const rows = data.tables[t]; for (let i = 0; i < rows.length; i += 150) ins += (await mini({ m: 'POST', p: '/api/mini/admin/import', b: { table: t, rows: rows.slice(i, i + 150) } }, ctx)).inserted; } return ins; };
const n1 = await run();
const v = await mini({ m: 'POST', p: '/api/mini/admin/import', b: { verify: true } }, ctx);
for (const t of order) assert.equal(v.counts[t], data.manifest[t], t);
assert.deepEqual(v.sum_remaining, data.manifest.sum_remaining);
console.log(`  ✓ ${n1} ردیف وارد شد؛ تعداد هر جدول و مجموع موجودی (${JSON.stringify(v.sum_remaining)}) با v32 برابر است`);
const n2 = await run(); assert.equal(n2, 0);
console.log('  ✓ اجرای دوباره چیزی تکراری وارد نمی‌کند (تکرارپذیر)');
// موجودی تک‌تک کاربران و پیام‌های حسابداری یکسان باشند
const users = await M.db.all('SELECT user_id FROM mk_users');
for (const { user_id } of users) {
  const b = await W.balances(user_id);
  const py = JSON.parse(execFileSync('python3', ['-I', '-c', `import sys,json,sqlite3;c=sqlite3.connect('file:${pyDb}?mode=ro',uri=True);print(json.dumps({k:c.execute("SELECT COALESCE(SUM(remaining),0) FROM mk_lots WHERE user_id=? AND cur=?",(${user_id},k)).fetchone()[0] for k in ('ton','stars')}))`]).toString());
  assert.deepEqual({ ton: b.ton, stars: b.stars }, py, 'user ' + user_id);
}
console.log(`  ✓ موجودی هر ${users.length} کاربر دقیقاً برابر دیتابیس v32`);
// بعد از واردکردن، کیف پول باید روی داده‌های وارد‌شده درست کار کند
const richest = (await Promise.all(users.map(async u => ({ id: u.user_id, ton: (await W.balances(u.user_id)).ton })))).sort((x, y) => y.ton - x.ton)[0];
const other = users.find(u => u.user_id !== richest.id).user_id;
await W.setSetting('xf_fee_ton', '0'); await W.setSetting('min_xf_ton', '0'); await W.setBanned(other, false);
const sent = Math.min(richest.ton, 3 * W.NANO), tot0 = (await W.totals()).balances.ton;
const r = await W.transfer(richest.id, other, 'ton', sent);
assert.equal(r[0], true, r[1]);
assert.equal((await W.totals()).balances.ton, tot0);
assert.equal((await W.balances(richest.id)).ton, richest.ton - sent);
for (const cur of W.CURS) assert.equal(Number((await M.db.get('SELECT COALESCE(SUM(amount),0) AS s FROM mk_tx WHERE cur=:c', { ':c': cur })).s), Number((await M.db.get('SELECT COALESCE(SUM(remaining),0) AS s FROM mk_lots WHERE cur=:c', { ':c': cur })).s), 'دفتر کل ' + cur);
console.log('  ✓ انتقال واقعی روی داده‌های وارد‌شده درست انجام شد و دفتر کل با لات‌ها برابر است');
