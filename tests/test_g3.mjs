// تسک‌های 3G: ریزش اولیه، شرط‌ها، یک‌بارمصرف/روزانه، سقف، خاموش/روشن بخش، دسترسی مالک.
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const { openDb, setApi } = await import('./mock-sdk.mjs');
const path = '/tmp/saghi-g3.db'; for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s);
openDb(path); setApi(async () => ({ message_id: 1 }));
const mini = (await import('../tgcloud/endpoints/mini.js')).default;
const { run, get } = await import('../tgcloud/lib/wallet/sql.js');
const OWNER = 7535343420, U = 4242;
const call = (id, m, p, b) => mini({ m, p, b }, { initData: { user: { id, first_name: 'T' } } });
let g = await call(U, 'GET', '/api/mini/g3');
assert.equal(g.on, true); assert.ok(g.items.length >= 6); assert.equal(g.bal, 0);
const by = k => g.items.find(i => i.kind === k);
assert.equal(by('first_deposit').ready, false); assert.equal(by('daily_login').ready, true);
await assert.rejects(() => call(U, 'POST', '/api/mini/g3/claim', { id: by('first_deposit').id }), /شرط/);
// روزانه: یک بار در روز
let r = await call(U, 'POST', '/api/mini/g3/claim', { id: by('daily_login').id }); assert.equal(r.reward, by('daily_login').reward); assert.equal(r.bal, r.reward);
await assert.rejects(() => call(U, 'POST', '/api/mini/g3/claim', { id: by('daily_login').id }), /قبلاً/);
// شرط واریز
await run("INSERT INTO mk_deposits(ref_id,user_id,cur,amount,memo,created_at) VALUES('d1',:u,'ton',1,'', 'x')", { u: U });
g = await call(U, 'GET', '/api/mini/g3'); assert.equal(by('first_deposit').ready, true);
r = await call(U, 'POST', '/api/mini/g3/claim', { id: by('first_deposit').id });
await assert.rejects(() => call(U, 'POST', '/api/mini/g3/claim', { id: by('first_deposit').id }), /قبلاً/);
g = await call(U, 'GET', '/api/mini/g3'); assert.equal(by('first_deposit').done, true); assert.equal(g.bal, by('daily_login').reward + by('first_deposit').reward);
// مالک: فقط مالک
await assert.rejects(() => call(U, 'POST', '/api/mini/admin/g3', { action: 'section', on: false }), /فقط مالک/);
await assert.rejects(() => call(OWNER, 'POST', '/api/mini/admin/g3', { action: 'save', title: 'x', kind: 'bad', reward: 5 }), /نوع/);
let a = await call(OWNER, 'POST', '/api/mini/admin/g3', { action: 'save', title: 'سقف‌دار', kind: 'daily_login', reward: 7, period: 'once', cap: 1 });
const cap = a.items.find(i => i.title === 'سقف‌دار');
await call(U, 'POST', '/api/mini/g3/claim', { id: cap.id });
await assert.rejects(() => call(U + 1, 'POST', '/api/mini/g3/claim', { id: cap.id }), /ظرفیت/);
// خاموش کردن تسک و کل بخش
await call(OWNER, 'POST', '/api/mini/admin/g3', { action: 'toggle', id: cap.id });
assert.equal((await call(U, 'GET', '/api/mini/g3')).items.some(i => i.id === cap.id), false);
await call(OWNER, 'POST', '/api/mini/admin/g3', { action: 'section', on: false });
assert.equal((await call(U, 'GET', '/api/mini/g3')).on, false);
await assert.rejects(() => call(U, 'POST', '/api/mini/g3/claim', { id: by('free_spin').id }), /خاموش/);
await call(OWNER, 'POST', '/api/mini/admin/g3', { action: 'section', on: true });
// اعطای دستی
a = await call(OWNER, 'POST', '/api/mini/admin/g3', { action: 'grant', user: U, amount: 100 }); assert.ok(a.total >= 100);
// هم‌زمانی: دو کلیک هم‌زمان فقط یک بار پرداخت
const p = by('free_spin'); await run('INSERT OR IGNORE INTO mk_wheel_state(user_id) VALUES(:u)', { u: U + 5 }); await run('UPDATE mk_wheel_state SET spins=2 WHERE user_id=:u', { u: U + 5 });
const res = await Promise.allSettled([1, 2, 3].map(() => call(U + 5, 'POST', '/api/mini/g3/claim', { id: p.id })));
assert.equal(res.filter(x => x.status === 'fulfilled').length, 1);
assert.equal((await get('SELECT bal FROM g3_cents WHERE user_id=:u', { u: U + 5 })).bal, p.reward * 100);
console.log('3G tasks OK');
