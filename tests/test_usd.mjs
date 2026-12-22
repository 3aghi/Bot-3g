// دلار = فقط ارز سوم: تون/استارز مثل قبل؛ $ فقط با ترون/تتر یا شارژ مالک؛ با تون/استارز قاطی نمی‌شود
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const M = await import('./mock-sdk.mjs');
const path = '/tmp/saghi-usd.db';
for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s);
M.openDb(path);
const W = await import('../tgcloud/lib/wallet/core.js');
const R = await import('../tgcloud/lib/wallet/rates.js');
let fail = false;
const f = async url => { if (fail) throw new Error('down'); if (url.includes('binance') && url.includes('TONUSDT')) return { price: '5' }; if (url.includes('binance') && url.includes('TRXUSDT')) return { price: '0.25' }; throw new Error('x'); };
await W.ensureUser(1); await W.ensureUser(2, 1); await W.setSetting('ref_pct', '10');
assert.equal(await R.usdPrice('ton', f), 5); assert.equal(await R.usdPrice('trx', f), 0.25);
// استارز و تون خودشان می‌مانند
await W.deposit(2, 'stars', 100, 'st:a'); await W.deposit(2, 'ton', 2e9, 'ton:a');
let b = await W.balances(2); assert.deepEqual([b.stars, b.ton, b.usd], [100, 2e9, 0]);
assert.equal((await W.starsLock(2)).locked, 100);
// دلار از ترون/تتر
let r = await W.depositUsd(2, 'trx', 4_000_000, 'tr:a', '', f); assert.equal(r.usd, 1_000_000);
assert.equal(await W.depositUsd(2, 'trx', 4_000_000, 'tr:a', '', f), null, 'dedupe');
r = await W.depositUsd(2, 'usdt', 2_500_000, 'us:1', '', f); assert.equal(r.usd, 2_500_000);
// دلار جای استارز/تون خرج نمی‌شود
assert.equal(await W.spend(2, 'stars', 101, 'x'), null); assert.equal(await W.spend(2, 'ton', 3e9, 'x'), null);
assert.ok(await W.spend(2, 'usd', 500_000, 'x'));
b = await W.balances(2); assert.deepEqual([b.stars, b.ton, b.usd], [100, 2e9, 3_000_000]);
// فقط استارزِ آزاد برای freeOnly
assert.equal(await W.spend(2, 'stars', 1, 'gift', '', true), null);
fail = true; await W.setSetting('rate:trx', ''); await assert.rejects(() => W.depositUsd(1, 'trx', 4_000_000, 'tr:x', '', f), /rate_unavailable/);
assert.equal(W.fmt('usd', 12_345_000), '$12.35'); assert.match(await W.header(2), /⭐100 💎2\.000 💵3\.00/);
console.log('usd third currency ok');
