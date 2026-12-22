// شارژ ترون/تتر با مبلغ یکتا: قصد، تطبیق، یک‌بار، نامطابق
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const M = await import('./mock-sdk.mjs'); const path = '/tmp/saghi-chain.db';
for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s);
M.openDb(path); M.setApi(async () => ({ ok: true }));
const W = await import('../tgcloud/lib/wallet/core.js');
const C = await import('../tgcloud/lib/wallet/rates.js');
const TR = 'T' + 'A'.repeat(33), BS = '0x' + 'ab'.repeat(20);
await W.ensureUser(1); await W.ensureUser(2);
await assert.rejects(() => C.makeIntent(1, 'trx', 20), /غیرفعال/); await W.setSetting('usd_deposit_on', '1');
await assert.rejects(() => C.makeIntent(1, 'trx', 10), /فعال نیست/);
await W.setSetting('trx_address', TR); await W.setSetting('bsc_address', BS);
let jt = []; let trxTx = []; let logs = [];
M.setFetch(async (url, init) => {
  const j = async () => {
    if (url.includes('trongrid')) return { data: trxTx };
    if (url.includes('toncenter.com')) return { jetton_transfers: jt };
    if (url.includes('binance.com/api')) return { price: url.includes('TRX') ? '0.25' : '5' };
    if (init?.body) { const b = JSON.parse(init.body); if (b.method === 'eth_blockNumber') return { result: '0x2710' }; return { result: logs }; }
    throw new Error('x');
  };
  return { ok: true, status: 200, json: j };
});
await assert.rejects(() => C.makeIntent(1, 'trx', 1), /حداقل/); // ۱ TRX = 0.25$ < 1$
const it = await C.makeIntent(1, 'trx', 20); assert.equal(it.address, TR); assert.ok(Number(it.amount) > 20 && Number(it.amount) < 20.01);
const units = it.units;
trxTx = [{ txID: 'tx1', ret: [{ contractRet: 'SUCCESS' }], block_timestamp: Date.now(), raw_data: { contract: [{ type: 'TransferContract', parameter: { value: { amount: units } } }] } },
  { txID: 'tx2', ret: [{ contractRet: 'SUCCESS' }], block_timestamp: Date.now(), raw_data: { contract: [{ type: 'TransferContract', parameter: { value: { amount: 12345678 } } }] } }];
const un = []; const tell = { ok: async () => {}, unmatched: async (c, u, r) => { un.push(r); return 0; } };
assert.equal(await C.pollChainIfDue(-1, tell), 1);
const bal = (await W.balances(1)).usd; assert.ok(bal >= 4_999_000 && bal <= 5_010_000, 'TRX 20 ≈ $5: ' + bal);
assert.equal(await C.pollChainIfDue(-1, tell), 0, 'no double credit'); assert.equal((await W.balances(1)).usd, bal);
assert.ok(un.includes('trx:tx2'));
// USDT
const u2 = await C.makeIntent(2, 'usdt', 15); const hex = '0x' + (BigInt(u2.units) * 10n ** 12n).toString(16).padStart(64, '0');
logs = [{ data: hex, transactionHash: '0xaa', logIndex: '0x1' }];
await C.pollChainIfDue(-1, tell); assert.equal((await W.balances(2)).usd, u2.units);
await C.pollChainIfDue(-1, tell); assert.equal((await W.balances(2)).usd, u2.units);
// USDT روی شبکهٔ TON (جتون): با آدرس ton_address، مبلغ یکتا، دوبار پردازش نمی‌شود
const TA = 'UQBToB_NANfsLLNZ1phy1aWjfvbWEf1vzkRGxcF-FZ5ehoFL';
await assert.rejects(() => C.makeIntent(3, 'usdt_ton', 10), /فعال نیست/);
await W.setSetting('ton_address', TA);
const u3 = await C.makeIntent(3, 'usdt_ton', 12); assert.equal(u3.address, TA);
jt = [{ amount: String(u3.units), transaction_hash: 'hh1', transaction_now: Math.floor(Date.now() / 1000), transaction_aborted: false }];
await C.pollChainIfDue(-1, tell); assert.equal((await W.balances(3)).usd, u3.units);
await C.pollChainIfDue(-1, tell); assert.equal((await W.balances(3)).usd, u3.units);
console.log('chain ok');
