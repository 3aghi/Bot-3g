// کیف پول دلاری: نرخ لحظه‌ای، شارژ استارز/تون/ترون/تتر ← دلار، قفل ۲۱روزه، ارجاع، نرخ نامعلوم
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const M = await import('./mock-sdk.mjs');
const path = '/tmp/saghi-usd.db';
for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s);
M.openDb(path);
const W = await import('../tgcloud/lib/wallet/core.js');
const R = await import('../tgcloud/lib/wallet/rates.js');
let ton = 5, fail = false;
const f = async url => { if (fail) throw new Error('down'); if (url.includes('binance') && url.includes('TONUSDT')) return { price: String(ton) }; if (url.includes('binance') && url.includes('TRXUSDT')) return { price: '0.25' }; throw new Error('x'); };
await W.setSetting('usd_mode', '1'); await W.ensureUser(1); await W.ensureUser(2, 1); await W.setSetting('ref_pct', '10');
// نرخ‌ها
assert.equal(await R.usdPrice('usdt', f), 1); assert.equal(await R.usdPrice('ton', f), 5); assert.equal(await R.usdPrice('trx', f), 0.25);
assert.equal(await R.usdPrice('stars', f), 0.013);
// ۱ TON = ۵ دلار؛ ۲ TON = ۱۰$
assert.equal(await R.toMicroUsd('ton', 2e9, f), 10_000_000);
assert.equal(await R.fromMicroUsd('ton', 5_000_000, f), 1e9);
// کش: قیمت عوض شد ولی تا ۶۰ ثانیه همان نرخ
ton = 6; assert.equal(await R.usdPrice('ton', f), 5);
// شارژ تون
await W.setSetting('ton_to_usd', '1'); let r = await W.depositUsd(2, 'ton', 2e9, 'ton:a', 'm', f); assert.equal(r.usd, 10_000_000);
assert.equal((await W.balances(2)).usd, 10_000_000); assert.equal((await W.balances(2)).raw_ton, 0);
assert.equal(await W.depositUsd(2, 'ton', 2e9, 'ton:a', 'm', f), null, 'dedupe');
assert.equal((await W.balances(2)).usd, 10_000_000);
// ارجاع ۱۰٪ به دلار
assert.equal((await W.balances(1)).usd, 1_000_000);
// استارز: ۱۰۰ ⭐ = $1.30 با قفل
r = await W.depositUsd(1, 'stars', 100, 'st:a', '', f); assert.equal(r.usd, 1_300_000);
assert.ok((await W.starsLock?.(1)) !== undefined);
const lots = await (await import('../tgcloud/lib/wallet/sql.js')).all("SELECT hold_until,cur FROM mk_lots WHERE user_id=1 AND cur='usd' AND hold_until>0");
assert.equal(lots.length, 1, 'stars lock carried to usd lot');
// خرج دلاری: قفل‌شده قابل خرج است (مثل قبل) ولی کمبود رد می‌شود
assert.equal(await W.spend(1, 'usd', 99_000_000, 'x'), null);
const used = await W.spend(1, 'usd', 500_000, 'x'); assert.ok(used);
await W.refund(1, 'usd', used); assert.equal((await W.balances(1)).usd, 1_000_000 + 1_300_000);
// نرخ نامعلوم (کش تازه ندارد): trx بدون منبع
fail = true; await W.setSetting('rate:trx', ''); await assert.rejects(() => W.depositUsd(1, 'trx', 4_000_000, 'tr:x', '', f), /rate_unavailable/);
assert.equal((await W.balances(1)).usd, 2_300_000, 'nothing credited');
// تتر مستقیم ۱:۱
fail = false; r = await W.depositUsd(1, 'usdt', 2_500_000, 'us:1', '', f); assert.equal(r.usd, 2_500_000);
assert.equal(W.fmt('usd', 12_345_000), '$12.35'); assert.equal(R.parseUsd('۱۲٫۵'), 12_500_000);
console.log('usd wallet ok');
// تون واقعی نگه داشته می‌شود؛ تبدیل به دلار با نرخ همان لحظه
{ await W.deposit(2, 'ton', 3e9, 'ton:keep'); assert.equal((await W.balances(2)).ton, 3e9);
  const b0 = (await W.balances(2)).usd; ton = 5; await W.setSetting('rate:ton', ''); const c = await W.convertTon(2, 1e9, f);
  assert.equal(c.usd, 5_000_000); assert.equal((await W.balances(2)).usd, b0 + 5_000_000); assert.equal((await W.balances(2)).ton, 2e9);
  await assert.rejects(() => W.convertTon(2, 9e9, f), /کافی نیست/);
  assert.equal(await W.spend(2, 'ton', 9e9, 'x'), null, 'ton not payable from usd'); console.log('usd ton convert ok'); }
