// بازار گیفت (استارز/تون): خاموش پیش‌فرض، ثبت گیفت ورودی، لیست/خرید اتمیک، کارمزد، برداشت و بازگشت، فروشگاه استارزی
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const M = await import('./mock-sdk.mjs'); const path = '/tmp/saghi-gifts.db';
for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s);
M.openDb(path);
const gone = new Set(); const calls = []; let failNext = null;
M.setApi(async (m, p) => { calls.push([m, p]); if (failNext === m) { failNext = null; throw new Error('BOT_ERR'); }
  if (m === 'getAvailableGifts') return { gifts: [{ id: 'g1', star_count: 100, sticker: { emoji: '🧸' } }, { id: 'g2', star_count: 50, sticker: { emoji: '🌹' } }] };
  if (m === 'getBusinessAccountGifts') { const { all } = await import('../tgcloud/lib/wallet/sql.js'); const rows = await all("SELECT owned_id FROM mk_gifts WHERE status IN ('held','listed','out','conv','missing')"); return { gifts: rows.filter(r => !gone.has(r.owned_id)).map(r => ({ type: 'unique', owned_gift_id: r.owned_id, gift: {} })) }; }
  return { ok: true }; });
M.setFetch(async url => ({ ok: true, status: 200, json: async () => url.includes('TONUSDT') ? { price: '5' } : { price: '1' } }));
const W = await import('../tgcloud/lib/wallet/core.js'); const G = await import('../tgcloud/lib/gifts.js');
const { OWNER } = await import('../tgcloud/lib/mini/guard.js');
for (const u of [OWNER, 11, 12]) await W.ensureUser(u);
const bal = async (u, c = 'stars') => (await W.balances(u))[c];
await W.wideCredit(12, 'stars', 1000, 'test', '', 'test'); await W.wideCredit(12, 'ton', 5e9, 'test', '', 'test'); await W.wideCredit(11, 'stars', 100, 'test', '', 'test');
// خاموش
await assert.rejects(() => G.buyShop(12, 'g1', 12), /غیرفعال/); await assert.rejects(() => G.buyUnique(12, 1), /غیرفعال/);
// فروشگاه: ۱۰۰⭐ + ۱۰٪ = ۱۱۰⭐ ؛ به تون: ۱۱۰×۰٫۰۱۳÷۵ = ۰٫۲۸۶
await W.setSetting('gift_shop_on', '1'); assert.equal(await G.shopPrice(100), 110); assert.equal(await G.shopPriceTon(100), 286_000_000);
await G.buyShop(12, 'g1', 777); assert.equal(await bal(12), 890); assert.ok(calls.some(c => c[0] === 'sendGift' && c[1].user_id === 777));
await G.buyShop(12, 'g1', 777, 'ton'); assert.equal(await bal(12, 'ton'), 5e9 - 286_000_000);
failNext = 'sendGift'; await assert.rejects(() => G.buyShop(12, 'g1', 777), /پولت برگشت/); assert.equal(await bal(12), 890, 'refunded');
await W.ensureUser(13); await assert.rejects(() => G.buyShop(13, 'g1', 13), /موجودی/);
await W.deposit(13, 'stars', 500, 'st:lock'); await assert.rejects(() => G.buyShop(13, 'g1', 13), /قفل/, 'locked stars cannot buy gifts');
// گیفت ورودی: کاربر شناخته ← به نام او؛ ناشناس ← فروشگاه
await W.setSetting('vault_conn', 'bc1'); await W.setSetting('gift_coll_on', '1');
const mk = (n, from) => ({ business_connection_id: 'bc1', from: { id: from }, chat: { id: from }, unique_gift: { gift: { base_name: 'Plush', number: n }, owned_gift_id: 'og' + n, transfer_star_count: 25 } });
assert.equal(await G.onVaultMessage(mk(1, 11)), true); assert.equal(await G.onVaultMessage(mk(1, 11)), true); // تکراری: یک‌بار
await G.onVaultMessage(mk(2, 999)); // ناشناس
assert.equal(await G.onVaultMessage({ business_connection_id: 'other', from: { id: 11 }, unique_gift: {} }), false);
let mine = await G.mine(11); assert.equal(mine.length, 1); const gid = mine[0].id;
const store = (await G.mine(0)); assert.equal(store.length, 1);
// لیست با استارز
await assert.rejects(() => G.listGift(12, gid, 'stars', '500'), /قابل لیست/);
await assert.rejects(() => G.listGift(11, gid, 'usd', '5'), /stars یا ton/);
await assert.rejects(() => G.listGift(11, gid, 'stars', '2.5'), /صحیح/);
await G.listGift(11, gid, 'stars', '200'); assert.equal((await G.listUnique()).length, 1);
await assert.rejects(() => G.buyUnique(11, gid), /خودت/);
await W.wideCredit(OWNER, 'stars', 1000, 'test', '', 'test');
const own0 = await bal(OWNER), s0 = await bal(11);
const rs = await Promise.allSettled([G.buyUnique(12, gid), G.buyUnique(OWNER, gid)]); assert.equal(rs.filter(x => x.status === 'fulfilled').length, 1);
const buyer = rs[0].status === 'fulfilled' ? 12 : OWNER; assert.ok((await G.mine(buyer)).length >= 1);
assert.equal(await bal(11) - s0, 190, 'seller gets 95%');
assert.equal(await bal(OWNER) - own0, buyer === OWNER ? -190 : 10, 'owner fee');
await W.wideCredit(buyer, 'stars', 100, 'test', '', 'test');
const myG = (await G.mine(buyer)).find(x => x.kind === 'unique'); await G.listGift(buyer, myG.id, 'ton', '999'); await assert.rejects(() => G.buyUnique(11, myG.id), /موجودی/); assert.equal((await G.listUnique()).length, 1);
await G.unlistGift(buyer, myG.id);
// برداشت: کارمزد ۲۵⭐؛ شکست ← بازگشت
const b0 = await bal(buyer); failNext = 'transferGift'; await assert.rejects(() => G.withdraw(buyer, myG.id), /برگشت/); assert.equal(await bal(buyer), b0); assert.ok((await G.mine(buyer)).some(x => x.id === myG.id));
const w = await G.withdraw(buyer, myG.id); assert.equal(w.fee, 25); assert.equal(await bal(buyer), b0 - 25);
assert.ok(calls.some(c => c[0] === 'transferGift' && c[1].owned_gift_id && c[1].new_owner_chat_id === buyer));
await assert.rejects(() => G.withdraw(buyer, myG.id), /قابل برداشت/);
// ── امنیت: خطای مبهم انتقال (گیفت واقعاً رفته) ← نه بازپرداخت نه برگشت؛ دوباره‌خرج جلوگیری
const { all: sq, run: sr } = await import('../tgcloud/lib/wallet/sql.js');
const ids = async () => (await sq("SELECT id,owned_id FROM mk_gifts WHERE kind='unique' AND status='held' AND owner_uid=:u", { u: buyer }));
await G.addGift({ unique_gift: { base_name: 'X', number: 9, name: 'x9' }, owned_gift_id: 'own-amb', transfer_star_count: 0 }, buyer, buyer);
const amb = (await ids()).find(x => x.owned_id === 'own-amb'); const bA = await bal(buyer);
failNext = 'transferGift'; gone.add('own-amb'); await G.withdraw(buyer, amb.id); assert.equal(await bal(buyer), bA - 25, 'fee kept when gift left');
assert.equal((await sq('SELECT status FROM mk_gifts WHERE id=:i', { i: amb.id }))[0].status, 'withdrawn');
// ── گم‌شدن در اکانت ← تطبیق دوره‌ای علامت missing می‌زند و از فروش خارج می‌کند
await G.addGift({ unique_gift: { base_name: 'Y', number: 1, name: 'y1' }, owned_gift_id: 'own-miss', transfer_star_count: 0 }, 0, 0);
await G.addGift({ unique_gift: { base_name: 'Y', number: 2, name: 'y2' }, owned_gift_id: 'own-ok', transfer_star_count: 0 }, 0, 0);
await G.addGift({ unique_gift: { base_name: 'Y', number: 3, name: 'y3' }, owned_gift_id: 'own-ok2', transfer_star_count: 0 }, 0, 0);
await G.addGift({ unique_gift: { base_name: 'Y', number: 4, name: 'y4' }, owned_gift_id: 'own-ok3', transfer_star_count: 0 }, 0, 0);
gone.add('own-miss'); const rc = await G.reconcile('bc1'); assert.equal(rc.missing, 1);
assert.equal((await sq("SELECT status FROM mk_gifts WHERE owned_id='own-miss'"))[0].status, 'missing');
// بازگشت دوبارهٔ همان گیفت ← زنده می‌شود
gone.delete('own-miss'); await G.addGift({ unique_gift: { base_name: 'Y', number: 1, name: 'y1' }, owned_gift_id: 'own-miss' }, buyer, buyer);
assert.equal((await sq("SELECT status,owner_uid FROM mk_gifts WHERE owned_id='own-miss'"))[0].owner_uid, buyer);
// ── ثبت دستی آیدی اکانت گیفت: فقط همان اکانت وصل می‌شود، اکانت دیگر (سلف) دست‌نخورده
await W.setSetting('vault_conn', ''); await G.setVault(555);
await G.onVaultConnection({ id: 'self-conn', is_enabled: true, user: { id: 999 }, rights: {} }); assert.equal(await G.vaultConn(), '');
await G.onVaultConnection({ id: 'vault-conn', is_enabled: true, user: { id: 555 }, rights: { can_view_gifts_and_stars: true } }); assert.equal(await G.vaultConn(), 'vault-conn');
await G.onVaultConnection({ id: 'vault-conn', is_enabled: false, user: { id: 555 } }); assert.equal(await G.vaultConn(), '');
await W.setSetting('vault_conn', 'bc1');
// بازیابی خرید نیمه‌کاره
await G.giftTick();
console.log('gifts ok');
