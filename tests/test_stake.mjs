// استیک تون: حداقل ۱۰، درصد مالک، برداشت سود در لحظه، قفل اصل پول، تسویهٔ خودکار در پایان مدت.
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { openDb, setApi } from './mock-sdk.mjs';
const path = '/tmp/saghi-stake.db'; for (const s of ['', '-wal', '-shm']) rmSync(path + s, { force: true }); openDb(path);
setApi(async m => (m === 'getMe' ? { id: 1, username: 'bot' } : { ok: true }));
const W = await import('../tgcloud/lib/wallet/core.js');
const { run, get } = await import('../tgcloud/lib/wallet/sql.js');
const mini = (await import('../tgcloud/endpoints/mini.js')).default;
const OWNER = 7535343420, USER = 555001;
const call = (id, m, p, b) => mini({ m, p, b }, { initData: { user: { id, first_name: 'T' } } });
await W.ensureUser(USER); await W.deposit(USER, 'ton', 100 * W.NANO, 'dep-stake');
const bal = async () => (await W.balance(USER, 'ton')) / W.NANO;
const open = (b) => call(USER, 'POST', '/api/mini/stake/open', b);

await assert.rejects(() => open({ days: 30, amount: '20', pct: 2 }), /بسته/);
await assert.rejects(() => call(USER, 'POST', '/api/mini/admin/stake', { on: true }), /مالک/);
await assert.rejects(() => call(OWNER, 'POST', '/api/mini/admin/stake', { on: true }), /درصد/);
await assert.rejects(() => call(OWNER, 'POST', '/api/mini/admin/stake', { min: '5' }), /۱۰|10/);
await call(OWNER, 'POST', '/api/mini/admin/stake', { pct: { d30: '۲', d90: '0', d180: '0', d365: '60' }, on: true });
await assert.rejects(() => open({ days: 30, amount: '9.9', pct: 2 }), /حداقل/);
await assert.rejects(() => open({ days: 30, amount: '101', pct: 2 }), /کافی/);
await assert.rejects(() => open({ days: 90, amount: '20', pct: 0 }), /فعال نیست/);
await assert.rejects(() => open({ days: 30, amount: '20', pct: 3 }), /تغییر/);
const a = await open({ days: 30, amount: '20', pct: 2 });
const y = await open({ days: 365, amount: '50', pct: 60 });
assert.equal(await bal(), 30); assert.equal(y.state.locked, 70);
await assert.rejects(() => call(USER, 'POST', '/api/mini/stake/claim', { id: a.id }), /نرسیده/);

// نصف سال از پلن ۱۲ ماهه: نصف سود قابل برداشت، اصل پول قفل
const shift = (id, sec) => run('UPDATE mk_stakes SET started_at=started_at-:s,ends_at=ends_at-:s WHERE id=:i', { s: sec, i: id });
await shift(y.id, 365 * 43200);
const c = await call(USER, 'POST', '/api/mini/stake/claim', { id: y.id });
assert.ok(Math.abs(c.profit - 15) < 0.001); assert.equal(c.principal, 0); assert.ok(Math.abs((await bal()) - 45) < 0.001);
// تغییر درصد روی استیک قبلی اثر ندارد
await call(OWNER, 'POST', '/api/mini/admin/stake', { pct: { d365: '1' } });
// کاربر دیگر نمی‌تواند برداشت کند
await assert.rejects(() => call(999, 'POST', '/api/mini/stake/claim', { id: y.id }), /نرسیده/);
// ۵ روز مانده: یک اعلان، فقط یک بار
const warns = async () => (await get("SELECT COUNT(*) AS n FROM admin_notices WHERE source='استیک' AND kind='warn'")).n;
assert.equal(await warns(), 0);
await shift(a.id, 26 * 86400);
await call(OWNER, 'GET', '/api/mini/admin/notices'); await call(OWNER, 'GET', '/api/mini/admin/notices');
assert.equal(await warns(), 1);
// پایان مدت: هنگام باز شدن مینی‌اپ خودکار تسویه می‌شود، فقط یک بار
await shift(y.id, 365 * 86400); await shift(a.id, 5 * 86400);
await call(USER, 'GET', '/api/mini/me'); await call(USER, 'GET', '/api/mini/stake');
assert.ok(Math.abs((await bal()) - (100 + 30 + 0.4)) < 1e-6, String(await bal()));
assert.equal((await get("SELECT COUNT(*) AS n FROM mk_stakes WHERE status='active'")).n, 0);
const inc = await call(USER, 'GET', '/api/mini/income');
assert.ok(Math.abs(inc.by_source.stake_profit.ton - 30.4) < 1e-6);
const adm = await call(OWNER, 'GET', '/api/mini/admin/stake');
assert.equal(adm.totals.count, 0); assert.ok(Math.abs(adm.totals.paid_profit - 30.4) < 1e-6);
console.log('  ✓ استیک: حداقل، درصد مالک، برداشت سود، قفل اصل پول و تسویهٔ خودکار');
