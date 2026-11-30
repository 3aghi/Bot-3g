// آزمون استارز گیر روی SDK شبیه‌ساز.
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const { openDb, calls, setApi } = await import('./mock-sdk.mjs');
const S = await import('../bots/stars/tgcloud/schema.js');
const path = '/tmp/claude-0/-home-claude/bd378857-6767-51be-a188-7a68bfe98591/scratchpad/sg.db';
for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s);
const conn = openDb(path, Object.values(S).map(t => t.ddl()));
for (const t of Object.values(S)) assert.deepEqual([...t.cols].sort(), conn.prepare(`PRAGMA table_info(${t.__table})`).all().map(r => r.name).sort(), t.__table);
const C = await import('../bots/stars/tgcloud/lib/sg_core.js');
const M = await import('../bots/stars/tgcloud/lib/sg_main.js');
const { OWNER } = await import('../bots/stars/tgcloud/lib/kit.js');
let pass = 0; const ok = n => { pass++; console.log('  ✓', n); };
let mid = 1000, joined = true, giftOk = true;
setApi(async (m, p) => {
  if (m === 'getMe') return { id: 555, username: 'sg_bot' };
  if (m.startsWith('send') && m !== 'sendGift') return { message_id: ++mid };
  if (m === 'getChatMember') return p.user_id === 555 ? { status: 'administrator', can_invite_users: true } : { status: joined ? 'member' : 'left' };
  if (m === 'getChat') return { id: -100500, title: 'Orders', username: 'ord', rating: { level: 2 } };
  if (m === 'sendGift' || m === 'giftPremiumSubscription') { if (!giftOk) throw new Error('BALANCE_TOO_LOW'); return true; }
  if (m === 'getChatMemberCount') return 10;
  if (m === 'createChatInviteLink') return { invite_link: 'https://t.me/+abc' };
  if (m === 'getUserGifts') return { total_count: 1, gifts: [{}] };
  if (m === 'getAvailableGifts') return { gifts: [{ id: 'g1', star_count: 15, sticker: { emoji: '🎁' } }] };
  return true;
});
const take = () => calls.splice(0), U = (id, n = 'U' + id) => ({ id, first_name: n, username: 'u' + id });
const pm = (id, text, o = {}) => M.onMessage({ message_id: ++mid, from: U(id), chat: { id, type: 'private' }, text, ...o });
const cb = (id, data) => M.onCallback({ id: 'q' + ++mid, from: U(id), data, message: { message_id: 7, chat: { id, type: 'private' } } });
const sent = () => take().map(c => c.p?.text || '').join('\n');
const pass_ = async id => { await pm(id, '/start'); const cap = await C.kvGet('cap:' + id); if (cap !== null) await cb(id, 'cap:' + cap); };

// ورود + کپچا
await pm(1, '/start'); assert.match(sent(), /سؤال ساده/); await pass_(1); assert.ok((await C.user(1)).captcha_ok); ok('کپچا');
// رفرال
await pm(2, '/start ref_1'); const cap2 = await C.kvGet('cap:2'); await cb(2, 'cap:' + cap2);
const r1 = await C.balance(1); assert.ok(r1 >= 1, 'reward credited: ' + r1);
await pm(2, '/start'); await cb(2, 'recheck'); assert.equal(await C.balance(1), r1); ok('رفرال یک‌بار پاداش می‌دهد');
// خودرفرال
await pm(3, '/start ref_3'); assert.equal((await C.getReferral(3)), null); ok('خودرفرال');
// جوین اجباری
await C.run("INSERT INTO join_channels(chat_id,title,username,created_at) VALUES('-100777','کانال','kan',1)"); joined = false; await C.setField(4, 'captcha_ok', 0);
await pm(4, '/start'); await cb(4, 'cap:' + await C.kvGet('cap:4')); assert.match(sent(), /عضو شو/); joined = true; await cb(4, 'recheck'); assert.match(sent(), /همهٔ شرایط تأیید شد/); ok('جوین اجباری');
// فروشگاه + سفارش
await C.run('UPDATE users SET points=100 WHERE user_id=1'); const pid = await C.addProduct('premium', 'Premium ۳ ماه', 40, '', { month_count: 3 });
await C.putS('orders_channel', '-100500'); take();
await cb(1, 'shop:premium:0'); assert.match(sent(), /Premium/); await cb(1, `buy:${pid}`); await cb(1, `buyok:${pid}`);
const o = await C.get('SELECT * FROM orders WHERE user_id=1'); assert.ok(o && o.cost === 40); assert.equal(await C.balance(1), 60);
assert.equal(o.status, 'pending'); ok('ثبت سفارش و کسر امتیاز');
// ثبت همزمان با موجودی ۱۰۰: ۵ سفارش ۴۰تایی همزمان → حداکثر ۲ (۱ قبلاً شده + ۱)
const bal0 = await C.balance(1), maxN = Math.floor(bal0 / 40);
const res = await Promise.all(Array.from({ length: 5 }, (_, i) => C.createOrder(1, { id: pid, name: 'x', price: 40 }, 'k' + i, 'x', 40))); assert.equal(res.filter(x => x !== null).length, maxN); assert.ok((await C.balance(1)) >= 0); ok('کسر همزمان بدون منفی‌شدن');
assert.equal(await C.createOrder(1, { id: pid, name: 'x', price: 1 }, 'k0', 'x', 1), null); ok('کلید تکراری');
// رد سفارش → بازگشت امتیاز
const before = await C.balance(1); await M.onCallback({ id: 'o1', from: U(OWNER), data: `or:${o.id}`, message: { message_id: 1, chat: { id: OWNER, type: 'private' } } }); await pm(OWNER, 'موجود نیست');
assert.equal(await C.balance(1), before + 40); assert.equal((await C.getOrder(o.id)).status, 'rejected'); ok('رد سفارش و بازگشت امتیاز');
// تحویل خودکار
await C.putS('delivery_premium', 'auto'); take(); await C.run('UPDATE users SET points=500 WHERE user_id=1'); await cb(1, `buyok:${pid}`);
const o2 = await C.get("SELECT * FROM orders WHERE user_id=1 AND status='paid_auto'"); assert.ok(o2); giftOk = false; await cb(1, `buyok:${pid}`);
assert.ok(await C.get("SELECT 1 AS x FROM orders WHERE user_id=1 AND status='pending' AND id>:i", { i: o2.id })); ok('تحویل خودکار + بازگشت به صف دستی');
// NFT تک‌نسخه‌ای
const nid = await C.addProduct('nft', 'NFT', 10, '', { single: 1 }); await C.run('UPDATE users SET points=500 WHERE user_id=1'); const rr = await Promise.all([1, 2, 3].map(i => C.createOrder(1, { id: nid, name: 'n', price: 10 }, 'n' + i, 'n', 10))); assert.equal(rr.filter(x => x !== null).length, 1); ok('محصول تک‌نسخه‌ای فقط یک‌بار');
// Ultra
await C.ensureCoins(); await C.run("UPDATE coins SET rate='0.5' WHERE code='ton'"); await C.run('UPDATE users SET points=100 WHERE user_id=1'); take(); await cb(1, 'ultra:ton'); await cb(1, 'ultrapts:ton:10'); await cb(1, 'ultraok:ton:10');
const uo = await C.get("SELECT * FROM orders WHERE product_name LIKE '5 Ton'"); assert.ok(uo && uo.cost === 10); ok('Ultra');
// اسپانسر
await pm(1, '', { text: undefined }); await cb(1, 'sp:new'); await pm(1, 'https://t.me/nft/Pepe-1'); await cb(1, 'sp:price:50'); await cb(1, 'sp:mem:100');
await pm(1, '', { text: undefined, chat_shared: { request_id: 3, chat_id: -100888 } }); assert.ok(await C.get("SELECT * FROM sponsors WHERE user_id=1 AND status='pending'")); ok('درخواست اسپانسر');
// تأیید اسپانسر، فعال‌سازی، پایان تنبل
const sp = await C.get("SELECT * FROM sponsors WHERE user_id=1"); const [aok] = await C.approveSponsor(sp.id); assert.ok(aok);
const camp = await C.get('SELECT * FROM sponsor_campaigns WHERE sponsor_id=:s', { s: sp.id }); assert.equal(camp.status, 'active'); assert.equal((await C.missingChannels()).length >= 2, true);
await C.run('UPDATE sponsor_campaigns SET start_count=-1000 WHERE id=:i', { i: camp.id }); await C.run("DELETE FROM settings WHERE key='_jan_at'"); await pm(1, 'x');
assert.equal((await C.get('SELECT status FROM sponsor_campaigns WHERE id=:i', { i: camp.id })).status, 'done');
const sprod = await C.product((await C.sponsor(sp.id)).product_id); assert.equal(sprod.active, 0); await C.activateSponsor(sp.id, 'own1'); const sp2 = await C.product(sprod.id); assert.equal(sp2.active, 1); assert.equal(sp2.kind, 'nft'); ok('اسپانسر: تأیید، پایان تنبل، فعال‌سازی گیفت');
// افزودن محصول از کاتالوگ
take(); await cb(OWNER, 'o:pa:gift'); await cb(OWNER, 'o:pg:gift:0'); await pm(OWNER, '30'); assert.ok(await C.get("SELECT 1 AS x FROM products WHERE kind='gift' AND price=30")); ok('افزودن گیفت از کاتالوگ');
// پنل مالک
take(); await pm(OWNER, '/panel'); assert.match(sent(), /پنل مالک/); await cb(OWNER, 'o:gates'); await cb(OWNER, 'o:t:gate_phone'); assert.equal(await C.S('gate_phone'), '1'); await cb(OWNER, 'o:t:gate_phone');
await cb(OWNER, 'o:num'); await cb(OWNER, 'o:n:reward_general'); await pm(OWNER, '3'); assert.equal(await C.S('reward_general'), '3'); ok('پنل مالک');
await cb(1, 'o:home'); assert.equal(await C.S('reward_general'), '3'); ok('غیرمالک به پنل دسترسی ندارد');
console.log(`\n${pass} passed`);
