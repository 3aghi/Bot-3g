// اکانت گیفت در حالت «ورود با شماره»: ورود، تطبیق ردیف‌ها بین دو حالت (صاحب حفظ شود)، ورودی خودکار، برداشت، قطعی.
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const M = await import('./mock-sdk.mjs'); const path = '/tmp/saghi-giftphone.db';
for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s);
M.openDb(path); globalThis.__saghiVaultKey = 'k'.repeat(64);
let biz = [], mt = [], netDown = false, transferErr = ''; const ops = [];
M.setApi(async m => (m === 'getBusinessAccountGifts' ? { gifts: biz } : { ok: true }));
M.setFetch(async (url, o) => {
  if (!url.endsWith('/vault')) return { ok: true, status: 200, json: async () => ({ price: '5' }) };
  assert.equal(o.headers.authorization, 'Bearer ' + 'k'.repeat(64));
  const { op, a } = JSON.parse(o.body); ops.push([op, a]);
  if (netDown) throw new Error('timeout');
  let result = {};
  if (op === 'code') result = { need_password: true };
  if (op === 'password') result = { done: true, uid: 900 };
  if (op === 'status') result = { ready: true, uid: 900, phone: '…1234' };
  if (op === 'list') result = { items: mt, complete: true };
  if (op === 'transfer') { if (transferErr) return { json: async () => ({ ok: false, error: transferErr }) }; mt = mt.filter(x => x.ref !== a.ref); }
  return { json: async () => ({ ok: true, result }) };
});
const W = await import('../tgcloud/lib/wallet/core.js'); const G = await import('../tgcloud/lib/gifts.js');
const { OWNER } = await import('../tgcloud/lib/mini/guard.js');
const { all, get } = await import('../tgcloud/lib/wallet/sql.js');
for (const u of [OWNER, 11, 12]) await W.ensureUser(u);
const ctx = (id, username) => ({ initData: { user: { id, username } } });
const admin = d => G.giftsAdmin(ctx(OWNER), {}, d);
await assert.rejects(() => G.giftsAdmin(ctx(11), {}, { action: 'mt_send' }), /مالک/);
await G.ensure(); await W.setSetting('gift_coll_on', '1'); await W.setSetting('vault_uid', '900'); await W.setSetting('vault_conn', 'bc1');
// گیفت کاربر ۱۱ در حالت Business
await G.addGift({ unique_gift: { gift: { name: 'Plush-1', base_name: 'Plush', number: 1 } }, owned_gift_id: 'biz1' }, 11, 11);
biz = [{ type: 'unique', owned_gift_id: 'biz1', gift: { name: 'Plush-1', base_name: 'Plush', number: 1 } }];
// رفتن به حالت شماره و ورود
await admin({ action: 'set_mode', mode: 'phone' }); assert.equal(await G.driver(), null);
assert.equal((await admin({ action: 'mt_send', phone: '+98912', api_id: '1', api_hash: 'a'.repeat(32) })).step, 'code');
assert.equal((await admin({ action: 'mt_code', code: '12345' })).step, 'pass');
const t = Math.floor(Date.now() / 1000);
mt = [{ ref: '5', uniq: true, slug: 'Plush-1', base: 'Plush', number: 1, transfer: 25, from: 11, date: t - 9999 },
  { ref: '6', uniq: true, slug: 'Old-2', base: 'Old', number: 2, transfer: 0, from: 12, date: t - 9999 }];
const st = await admin({ action: 'mt_pass', password: 'p' }); assert.equal(st.step, 'done'); assert.equal(st.mt_ready, true);
let rows = await all('SELECT * FROM mk_gifts ORDER BY id');
assert.equal(rows.length, 2, 'same gift not duplicated ' + JSON.stringify(rows.map(r => [r.owned_id, r.meta, r.status]))); assert.equal(rows[0].owned_id, 'mt:5'); assert.equal(rows[0].owner_uid, 11);
assert.equal(rows[1].owner_uid, 0, 'gifts older than first login go to the store');
// گیفت تازه بعد از ورود ← به نام فرستنده
mt.push({ ref: '7', uniq: true, slug: 'New-3', base: 'New', number: 3, transfer: 0, from: 12, date: t + 5 });
assert.equal(await G.syncVault(), 1); assert.equal((await get("SELECT owner_uid FROM mk_gifts WHERE owned_id='mt:7'")).owner_uid, 12);
// برداشت
await W.wideCredit(11, 'stars', 100, 'test', '', 'test');
const req = async () => (await G.listReqs()).reqs;
await G.withdraw(11, rows[0].id, 'stars', 'ali'); assert.equal((await W.balances(11)).stars, 75);
assert.ok(!ops.some(x => x[0] === 'transfer'), 'server never moves gifts');
let q = (await req())[0]; assert.equal(q.username, 'ali');
await assert.rejects(() => G.decideReq(q.id, true), /هنوز در اکانت/);
mt = mt.filter(x => x.ref !== '5'); await assert.rejects(() => G.decideReq(q.id, false), /دیگر در اکانت نیست/);
await G.decideReq(q.id, true); assert.equal((await get('SELECT status FROM mk_gifts WHERE id=:i', { i: rows[0].id })).status, 'withdrawn');
await assert.rejects(() => G.decideReq(q.id, true), /باز نیست/);
await W.wideCredit(12, 'stars', 100, 'test', '', 'test'); const g7 = (await get("SELECT id FROM mk_gifts WHERE owned_id='mt:7'")).id;
await assert.rejects(() => G.withdraw(12, g7), /یوزرنیم/);
await G.withdraw(12, g7, 'stars', 'bob'); netDown = true; await G.giftTick(); // تیک خودکار چیزی را تعیین تکلیف نمی‌کند
assert.equal((await get('SELECT status FROM mk_gifts WHERE id=:i', { i: g7 })).status, 'out'); netDown = false;
q = (await req())[0]; await G.decideReq(q.id, false); assert.equal((await W.balances(12)).stars, 100, 'refunded');
assert.equal((await get('SELECT status FROM mk_gifts WHERE id=:i', { i: g7 })).status, 'held');
// برگشت به Business: همان گیفت دوباره ثبت نمی‌شود و صاحبش می‌ماند
biz = [{ type: 'unique', owned_gift_id: 'biz3', gift: { name: 'New-3', base_name: 'New', number: 3 } }];
await admin({ action: 'set_mode', mode: 'business' });
const back = await all("SELECT * FROM mk_gifts WHERE meta LIKE '%New-3%'"); assert.equal(back.length, 1); assert.equal(back[0].owned_id, 'biz3'); assert.equal(back[0].owner_uid, 12);
console.log('gift phone mode ok');
