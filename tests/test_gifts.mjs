// بازار گیفت دلاری: خاموش پیش‌فرض، ثبت گیفت ورودی، لیست/خرید اتمیک، کارمزد، برداشت و بازگشت، فروشگاه استارزی
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const M = await import('./mock-sdk.mjs'); const path = '/tmp/saghi-gifts.db';
for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s);
M.openDb(path);
const calls = []; let failNext = null;
M.setApi(async (m, p) => { calls.push([m, p]); if (failNext === m) { failNext = null; throw new Error('BOT_ERR'); }
  if (m === 'getAvailableGifts') return { gifts: [{ id: 'g1', star_count: 100, sticker: { emoji: '🧸' } }, { id: 'g2', star_count: 50, sticker: { emoji: '🌹' } }] };
  return { ok: true }; });
M.setFetch(async url => ({ ok: true, status: 200, json: async () => url.includes('TONUSDT') ? { price: '5' } : { price: '1' } }));
const W = await import('../tgcloud/lib/wallet/core.js'); const G = await import('../tgcloud/lib/gifts.js');
const { OWNER } = await import('../tgcloud/lib/mini/guard.js');
await W.setSetting('usd_mode', '1');
for (const u of [OWNER, 11, 12]) await W.ensureUser(u);
const bal = async u => (await W.balances(u)).usd;
await W.wideCredit(12, 'usd', 50_000_000, 'test', '', 'test'); await W.wideCredit(11, 'usd', 3_000_000, 'test', '', 'test');
// خاموش
await assert.rejects(() => G.buyShop(12, 'g1', 12), /غیرفعال/); await assert.rejects(() => G.buyUnique(12, 1), /غیرفعال/);
// فروشگاه استارزی: ۱۰۰⭐ × ۰٫۰۱۳ × ۱٫۱ = ۱٫۴۳$
await W.setSetting('gift_shop_on', '1'); assert.equal(await G.shopPrice(100), 1_430_000);
await G.buyShop(12, 'g1', 777); assert.equal(await bal(12), 50_000_000 - 1_430_000); assert.ok(calls.some(c => c[0] === 'sendGift' && c[1].user_id === 777));
failNext = 'sendGift'; await assert.rejects(() => G.buyShop(12, 'g1', 777), /پولت برگشت/); assert.equal(await bal(12), 50_000_000 - 1_430_000, 'refunded');
await W.ensureUser(13); await assert.rejects(() => G.buyShop(13, 'g1', 13), /موجودی/);
// گیفت ورودی: کاربر شناخته ← به نام او؛ ناشناس ← فروشگاه
await W.setSetting('vault_conn', 'bc1'); await W.setSetting('gift_coll_on', '1');
const mk = (n, from) => ({ business_connection_id: 'bc1', from: { id: from }, unique_gift: { gift: { base_name: 'Plush', number: n }, owned_gift_id: 'og' + n, transfer_star_count: 25 } });
assert.equal(await G.onVaultMessage(mk(1, 11)), true); assert.equal(await G.onVaultMessage(mk(1, 11)), true); // تکراری: یک‌بار
await G.onVaultMessage(mk(2, 999)); // ناشناس
assert.equal(await G.onVaultMessage({ business_connection_id: 'other', from: { id: 11 }, unique_gift: {} }), false);
let mine = await G.mine(11); assert.equal(mine.length, 1); const gid = mine[0].id;
const store = (await G.mine(0)); assert.equal(store.length, 1);
// لیست: ۱ TON (=۵$)
await assert.rejects(() => G.listGift(12, gid, 'usd', '5'), /قابل لیست/);
await G.listGift(11, gid, 'ton', '1'); assert.equal((await G.listUnique()).length, 1);
await assert.rejects(() => G.buyUnique(11, gid), /خودت/);
// خرید هم‌زمان دو نفر: فقط یکی
await W.wideCredit(11, 'usd', 100_000_000, 'test', '', 'test');
const rs = await Promise.allSettled([G.buyUnique(12, gid), G.buyUnique(OWNER, gid)]); assert.equal(rs.filter(r => r.status === 'fulfilled').length, 1);
const buyer = rs[0].status === 'fulfilled' ? 12 : OWNER; assert.equal((await G.mine(buyer)).length >= 1, true);
// پول: خریدار ۵$ داد؛ فروشنده ۹۵٪ و مالک ۵٪
const sellerGain = (await bal(11)) - (3_000_000 + 100_000_000); assert.equal(sellerGain, 4_750_000);
// موجودی ناکافی ← گیفت دوباره قابل خرید می‌ماند
await W.setSetting('gift_wd_fee_usd', '0.5');
const myG = (await G.mine(buyer)).find(x => x.kind === 'unique'); await G.listGift(buyer, myG.id, 'usd', '9999'); await assert.rejects(() => G.buyUnique(11, myG.id), /موجودی/); assert.equal((await G.listUnique()).length, 1);
await G.unlistGift(buyer, myG.id);
// برداشت: کارمزد ۰٫۵$ و انتقال؛ شکست ← بازگشت
const b0 = await bal(buyer); failNext = 'transferGift'; await assert.rejects(() => G.withdraw(buyer, myG.id), /برگشت/); assert.equal(await bal(buyer), b0); assert.equal((await G.mine(buyer)).some(x => x.id === myG.id), true);
const w = await G.withdraw(buyer, myG.id); assert.equal(w.fee, 500_000); assert.equal(await bal(buyer), b0 - 500_000);
assert.ok(calls.some(c => c[0] === 'transferGift' && c[1].owned_gift_id && c[1].new_owner_chat_id === buyer));
await assert.rejects(() => G.withdraw(buyer, myG.id), /قابل برداشت/);
// بازیابی خرید نیمه‌کاره
await G.giftTick();
console.log('gifts ok');
