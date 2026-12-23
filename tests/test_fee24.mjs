// کمیسیون ۲۴٪: برداشت/تبدیل استارز، قفل ۲۱ روزه، گیفت فروشگاه در موجودی و برداشت بدون خرج استارز ربات
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const M = await import('./mock-sdk.mjs'); const path = '/tmp/saghi-fee24.db';
for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s);
M.openDb(path); const calls = [];
M.setApi(async m => { calls.push(m); return m === 'getAvailableGifts' ? { gifts: [{ id: 'g1', star_count: 100, sticker: { emoji: '🧸' } }] } : { ok: true }; });
M.setFetch(async () => ({ ok: true, status: 200, json: async () => ({ price: '5' }) }));
const W = await import('../tgcloud/lib/wallet/core.js'); const G = await import('../tgcloud/lib/gifts.js');
const { OWNER } = await import('../tgcloud/lib/mini/guard.js');
for (const u of [OWNER, 11]) await W.ensureUser(u);
await W.applyFee24(); await W.setSetting('gift_shop_on', '1');
await W.wideCredit(11, 'stars', 1000, 'test', '', 'test'); await W.deposit(11, 'stars', 500, 'st:x'); // ۵۰۰ قفل
await assert.rejects(() => W.convertStars(11, 1200, 'ton'), /آزاد/);
const r = await W.convertStars(11, 100, 'ton'); assert.equal(r.fee, 24); assert.equal(r.out, Math.floor(76 * 0.013 / 5 * 1e9));
const u = await W.convertStars(11, 100, 'usd'); assert.equal(u.out, 988000);
await assert.rejects(() => W.convertStars(11, 10, 'usd'), /حداقل/);
const [ok, , wid] = await W.requestWithdraw(11, 'stars', 100, '@a'); assert.ok(ok); assert.equal((await W.withdrawal(wid)).net, 76);
assert.equal(await G.shopPrice(100), 124);
const b = await G.buyShop(11, 'g1', 11); let mine = await G.mine(11); assert.equal(mine[0].kind, 'shop');
await G.withdraw(11, b.id, 'stars', 'a'); const q = (await G.listReqs()).reqs[0]; assert.equal(q.kind, 'wdv'); await G.decideReq(q.id, true);
assert.ok(!calls.includes('sendGift'), 'bot stars never spent');
const b2 = await G.buyShop(11, 'g1', 11); const s0 = (await W.balances(11)).stars;
assert.equal((await G.convertRegular(11, b2.id)).stars, 100); assert.equal((await W.balances(11)).stars, s0 + 100);
await assert.rejects(() => G.convertRegular(11, b2.id), /./);
assert.equal((await G.listReqs()).income.shop_stars, 248);
console.log('fee24 ok');
