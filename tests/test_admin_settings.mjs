import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
import { openDb } from './mock-sdk.mjs';
const path = '/tmp/saghi-admin-set.db'; for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s); openDb(path);
const W = await import('../tgcloud/lib/wallet/core.js');
const mini = (await import('../tgcloud/endpoints/mini.js')).default;
const OWNER = 7535343420, USER = 555002;
const call = (id, m, p, b, q) => mini({ m, p, b, q }, { initData: { user: { id, first_name: 'T' } } });
// تنظیمات درآمد
await assert.rejects(() => call(USER, 'GET', '/api/mini/admin/settings', undefined, { group: 'earn' }), /مالک/);
const g = await call(OWNER, 'GET', '/api/mini/admin/settings', undefined, { group: 'earn' });
assert.ok(g.fields.some(f => f.key === 'ref_pct') && g.fields.some(f => f.key === 'ck:max_n'));
assert.equal((await call(OWNER, 'POST', '/api/mini/admin/settings', { group: 'earn', key: 'ref_pct', value: '15' })).value, '15');
assert.equal(await W.setting('ref_pct', '10'), '15');
await assert.rejects(() => call(OWNER, 'POST', '/api/mini/admin/settings', { group: 'earn', key: 'ref_pct', value: '150' }), /۱۰۰/);
await assert.rejects(() => call(OWNER, 'POST', '/api/mini/admin/settings', { group: 'earn', key: 'nope', value: '1' }), /نامعتبر/);
await call(OWNER, 'POST', '/api/mini/admin/settings', { group: 'earn', key: 'ck:max_n', value: '50' });
const ck = await import('../tgcloud/lib/checks.js'); assert.equal(await ck.nLimit(), 50);
// سلف هوشمند روشن/خاموش
const s = await call(OWNER, 'POST', '/api/mini/admin/market/selfon', { on: false }); assert.equal(s.state.sb_on, false);
// شروط ورود
const gt = await call(OWNER, 'GET', '/api/mini/admin/gate'); assert.ok(gt.tabs.market);
const cfg = { on: true, captcha: { on: true }, scope: { pm: true, tabs: { market: true } } };
const r = await call(OWNER, 'POST', '/api/mini/admin/gate', { cfg }); assert.equal(r.cfg.captcha.on, true); assert.equal(r.cfg.scope.tabs.market, true);
await assert.rejects(() => call(USER, 'POST', '/api/mini/admin/gate', { cfg }), /مالک/);
await assert.rejects(() => call(OWNER, 'POST', '/api/mini/admin/gate/channel', { action: 'add', ref: '???' }), /@username/);
console.log('admin settings OK');
