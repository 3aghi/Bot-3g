import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
import { openDb, setApi, calls } from './mock-sdk.mjs';
const path = '/tmp/saghi-ld.db'; for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s); openDb(path);
const W = await import('../tgcloud/lib/wallet/core.js');
const mini = (await import('../tgcloud/endpoints/mini.js')).default;
const OWNER = 7535343420, U = 556001;
const call = (id, m, p, b) => mini({ m, p, b }, { initData: { user: { id, first_name: 'T' } } });
let gateJoined = false, userAdmin = true, botAdmin = true, photo = true, sendFail = false, premiumReject = false, mid = 0;
setApi(async (m, p) => {
  if (m === 'getMe') return { id: 555, username: 'mother_bot' };
  if (m === 'getChat') {
    if (String(p.chat_id) === '@lib_channel' || p.chat_id === -1009) return { id: -1009, type: 'supergroup', title: 'Linkdoni' };
    if (p.chat_id === '@gate_ch') return { id: -1020, type: 'channel', title: 'Gate', username: 'gate_ch' };
    if (p.chat_id === '@plain_ch') return { id: -1030, type: 'channel', title: 'Plain' };
    if (p.chat_id === '@mygroup') return { id: -1001, type: 'supergroup', title: 'گروه من', username: 'mygroup', description: 'درباره گروه', ...(photo ? { photo: { big_file_id: 'BIG' } } : {}) };
    if (p.chat_id === '@mygroup2') return { id: -1003, type: 'supergroup', title: 'گروه دو', username: 'mygroup2' };
    if (String(p.chat_id) === '-100200002') return { id: -100200002, type: 'supergroup', title: 'خصوصی' };
    throw new Error('chat not found');
  }
  if (m === 'getChatMember') { if (['-1020', '-1030'].includes(String(p.chat_id))) return { status: p.user_id === 555 ? 'administrator' : (String(p.chat_id) === '-1030' ? 'administrator' : (gateJoined ? 'member' : 'left')) }; if (p.user_id === 555 || p.user_id === U || p.user_id === 700002) return { status: (p.user_id === U || p.user_id === 700002) ? (userAdmin ? 'administrator' : 'member') : (botAdmin || p.chat_id === -1009 ? 'administrator' : 'member') }; return { status: 'member' }; }
  if (m === 'getChatMemberCount') return 1234;
  if (m === 'createChatInviteLink') return { invite_link: 'https://t.me/+abc' };
  if (m === 'getStickerSet') return { stickers: [{ emoji: '🌟', custom_emoji_id: '111' }, { emoji: '👥', custom_emoji_id: '222' }, { emoji: '🔗', custom_emoji_id: '333' }, { emoji: '❤️', custom_emoji_id: '444' }] };
  if (m === 'my_chat_member_unused') return {};
  if (m === 'sendPhoto' || m === 'sendMessage') {
    if (sendFail) throw new Error('forbidden');
    if (premiumReject && (p.caption_entities || p.entities)) throw new Error('custom emoji not allowed');
    return { message_id: ++mid };
  }
  return {};
});
await W.deposit(U, 'stars', 100, 'seed');
// قبل از تنظیم مالک: غیرفعال
await assert.rejects(() => call(U, 'POST', '/api/mini/linkdoni/register', { ref: '@mygroup', cur: 'stars' }), /فعال نیست/);
await assert.rejects(() => call(U, 'POST', '/api/mini/admin/linkdoni', { on: true }), /فقط مالک/);
await assert.rejects(() => call(OWNER, 'POST', '/api/mini/admin/linkdoni', { on: true }), /کانال/);
let c = await call(OWNER, 'POST', '/api/mini/admin/linkdoni', { add: '@lib_channel', theme: 'm', ton: '0', stars: '10' });
assert.equal(c.theme, 'm'); assert.equal(c.chat, '-1009'); assert.equal(c.targets.length, 1); assert.equal(c.targets[0].id, '-1009');
await assert.rejects(() => call(OWNER, 'POST', '/api/mini/admin/linkdoni', { add: '@lib_channel' }), /قبلاً/); await call(OWNER, 'POST', '/api/mini/admin/linkdoni', { on: true });
assert.equal((await call(U, 'GET', '/api/mini/linkdoni')).ready, true);
// ربات ادمین نیست
botAdmin = false; await assert.rejects(() => call(U, 'POST', '/api/mini/linkdoni/register', { ref: '@mygroup', cur: 'stars' }), /ادمین کن/); botAdmin = true;
await assert.rejects(() => call(U, 'POST', '/api/mini/linkdoni/register', { ref: 't.me/+secret', cur: 'stars' }), /فهرست/);
userAdmin = false; await assert.rejects(() => call(U, 'POST', '/api/mini/linkdoni/register', { ref: '@mygroup', cur: 'stars' }), /فقط مالک یا ادمین/); userAdmin = true;
// شکست ارسال ⇒ برگشت پول
sendFail = true; await assert.rejects(() => call(U, 'POST', '/api/mini/linkdoni/register', { ref: '@mygroup', cur: 'stars' }), /برگشت/); sendFail = false;
assert.equal((await call(U, 'GET', '/api/mini/market')).wallet.stars, 100);
// موفق + ایموجی پرمیوم، عکس، دکمه‌ها
calls.length = 0;
const r = await call(U, 'POST', '/api/mini/linkdoni/register', { ref: 'https://t.me/mygroup', cur: 'stars' });
assert.equal(r.members, 1234); assert.equal((await call(U, 'GET', '/api/mini/market')).wallet.stars, 90);
const ph0 = calls.find(x => x.m === 'sendMessage' && String(x.p.chat_id) === '-1009').p; const ph = { ...ph0, caption: ph0.text, caption_entities: ph0.entities, photo: 'BIG' };
assert.equal(ph0.link_preview_options.url, 'https://t.me/mygroup'); assert.equal(ph0.link_preview_options.prefer_large_media, true);
assert.equal(String(ph.chat_id), '-1009'); assert.equal(ph.photo, 'BIG');
assert.ok(ph.caption.includes('𝗡𝗔𝗠𝗘  ► گروه من') && ph.caption.includes('𝗠𝗘𝗠𝗕𝗘𝗥  ► 1234') && ph.caption.includes('𝗟𝗜𝗡𝗞  ► https://t.me/mygroup') && ph.caption.includes('Linkdoni') && ph.caption.trim().endsWith('https://t.me/+abc'));
assert.ok(ph.caption_entities.filter(e => e.type === 'custom_emoji').length >= 3);
const e0 = ph.caption_entities.find(e => e.type === 'custom_emoji'); assert.equal(ph.caption.substr(e0.offset, e0.length), '🌟');
assert.equal(ph.reply_markup.inline_keyboard[0][0].url, 'https://t.me/mygroup'); assert.equal(ph.reply_markup.inline_keyboard[1][0].text, 'ثبت لینک'); assert.ok(ph.reply_markup.inline_keyboard[1][0].url.includes('mother_bot?start=ld'));
// تکراری
await call(U, 'POST', '/api/mini/linkdoni/register', { ref: '@mygroup', cur: 'stars' }); // ثبت چندباره مجاز است
assert.equal((await call(U, 'GET', '/api/mini/linkdoni')).mine.length, 2);
// تلگرام ایموجی پرمیوم را نپذیرد ⇒ نسخهٔ ساده، بدون عکس هم کار می‌کند
photo = false; premiumReject = true; calls.length = 0;
await call(U, 'POST', '/api/mini/linkdoni/register', { ref: '@mygroup2', cur: 'stars' });
const sent = calls.filter(x => x.m === 'sendMessage' && String(x.p.chat_id) === '-1009');
assert.equal(sent.length, 2); assert.ok(sent[0].p.entities && !sent[1].p.entities && sent[1].p.text.includes('گروه دو') && sent[1].p.text.includes('💎'));
const r3 = await call(U, 'POST', '/api/mini/linkdoni/register', { ref: -100200002, cur: 'stars' }); assert.equal(r3.title, 'خصوصی');
assert.ok(calls.some(x => x.m === 'createChatInviteLink'));
// چند مقصد: پست در هر مقصد با نام پررنگ و لینک خودش
c = await call(OWNER, 'POST', '/api/mini/admin/linkdoni', { add: '@mygroup2' });
assert.equal(c.targets.length, 2); calls.length = 0;
await call(U, 'POST', '/api/mini/linkdoni/register', { ref: '@mygroup', cur: 'stars' });
const multi = calls.filter(x => x.m === 'sendMessage' && ['-1009', '-1003'].includes(String(x.p.chat_id)));
assert.ok(multi.some(x => String(x.p.chat_id) === '-1009') && multi.some(x => String(x.p.chat_id) === '-1003'));
const g2 = multi.filter(x => String(x.p.chat_id) === '-1003').pop().p;
assert.ok(g2.text.includes('گروه دو') && g2.text.trim().endsWith('https://t.me/mygroup2'));
c = await call(OWNER, 'POST', '/api/mini/admin/linkdoni', { settheme: { id: '-1003', theme: 'm' } });
assert.equal(c.targets.find(t => t.id === '-1003').theme, 'm'); assert.equal(c.targets.find(t => t.id === '-1009').theme, c.theme);
c = await call(OWNER, 'POST', '/api/mini/admin/linkdoni', { remove: '-1003' }); assert.equal(c.targets.length, 1);
console.log('Linkdoni OK');
// پنل کاربران مالک
await assert.rejects(() => call(U, 'POST', '/api/mini/admin/user/find', { q: String(U) }), /فقط مالک/);
let uu = await call(OWNER, 'POST', '/api/mini/admin/user/find', { q: String(U) }); assert.equal(uu.id, U);
const before = uu.stars; await call(OWNER, 'POST', '/api/mini/admin/user/adjust', { q: String(U), cur: 'stars', amount: '25' });
assert.equal((await call(OWNER, 'POST', '/api/mini/admin/user/find', { q: String(U) })).stars, before + 25);
await call(OWNER, 'POST', '/api/mini/admin/user/adjust', { q: String(U), cur: 'stars', amount: '-5' });
await assert.rejects(() => call(OWNER, 'POST', '/api/mini/admin/user/adjust', { q: String(U), cur: 'stars', amount: '-99999' }), /کافی نیست/);
const me = await call(OWNER, 'POST', '/api/mini/admin/user/adjust', { q: 'me', cur: 'ton', amount: '3' }); assert.equal(me.user.ton, 3);
await assert.rejects(() => call(OWNER, 'POST', '/api/mini/admin/user/find', { q: '999999999' }), /استارت/);
console.log('User admin OK');

// گروه خصوصی: فهرست از my_chat_member، سفارش در «خریدهای من»
const { noteChat } = await import('../tgcloud/lib/linkdoni.js');
await noteChat({ chat: { id: -100200003, type: 'supergroup', title: 'خصوصی من' }, from: { id: U }, new_chat_member: { status: 'administrator' } });
assert.deepEqual((await call(U, 'GET', '/api/mini/linkdoni')).chats.map(x => x.title), ['خصوصی من']);
assert.ok((await call(OWNER, 'GET', '/api/mini/admin/linkdoni')).last_err !== undefined);
// ── مسیر PM ربات (بدون مینی‌اپ) ──
const { ldMessage, ldCallback } = await import('../tgcloud/lib/linkdoni.js');
const lastMsg = () => [...calls].reverse().find(x => x.m === 'sendMessage')?.p;
const btns = p => p.reply_markup.inline_keyboard.flat();
const msg = text => ({ from: { id: U }, chat: { id: U, type: 'private' }, text });
const cbq = data => ({ id: 'q', from: { id: U }, message: { chat: { id: U } }, data });
await W.deposit(U, 'stars', 100, 'seed2');
assert.equal(await ldMessage(msg('/start ld')), true);
let m = lastMsg(); assert.match(m.text, /ثبت در/); assert.ok(btns(m).some(b => b.callback_data === 'ld:t'));
assert.ok(btns(m).some(b => /خصوصی من/.test(b.text)), 'known chats listed');
assert.equal(await ldMessage(msg('سلام')), false, 'text ignored when not waiting');
await ldCallback(cbq('ld:t'));
assert.equal(await ldMessage(msg('123456789:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA')), false, 'bot token not swallowed');
assert.equal(await ldMessage(msg('@nonexistent')), true); assert.match(lastMsg().text, /پیدا نشد|❗️/);
await ldCallback(cbq('ld:t')); await ldMessage(msg('@mygroup2'));
m = lastMsg(); assert.match(m.text, /گروه دو/); const buy = btns(m).find(b => /ld:b:stars/.test(b.callback_data)); assert.ok(buy, 'stars button');
const bef2 = Number((await W.balances(U)).stars);
await ldCallback(cbq('ld:b:stars')); assert.match(lastMsg().text, /ثبت شد/);
assert.equal(Number((await W.balances(U)).stars), bef2 - 10);
await ldCallback(cbq('ld:b:stars')); assert.match(lastMsg().text, /ثبت در/, 'double confirm returns to menu');
assert.equal(Number((await W.balances(U)).stars), bef2 - 10, 'no double charge');
await ldCallback(cbq('ld:mine')); assert.match(lastMsg().text, /گروه دو/);
// موجودی استارز کم ← فاکتور مستقیم؛ بعد از پرداخت ثبت خودکار
await W.spend(U, 'stars', Number((await W.balances(U)).stars) - 4, 'drain', 'x');
await ldCallback(cbq('ld:t')); await ldMessage(msg('@mygroup'));
const nb = calls.length; await ldCallback(cbq('ld:b:stars'));
const inv = calls.slice(nb).find(c => c.m === 'sendInvoice'); assert.ok(inv, 'invoice sent'); assert.equal(inv.p.currency, 'XTR'); assert.equal(inv.p.prices[0].amount, 6);
const { handleSuccessfulPayment } = await import('../tgcloud/lib/mini/payments.js');
await handleSuccessfulPayment({ from: { id: U }, chat: { id: U }, successful_payment: { currency: 'XTR', total_amount: 6, invoice_payload: `dep:${U}:6`, telegram_payment_charge_id: 'chg1' } });
assert.ok(calls.some(c => c.m === 'sendMessage' && /ثبت شد/.test(c.p.text || '') && /گروه من/.test(c.p.text || '')), 'auto registered after pay');
console.log('Linkdoni private OK');

// ── ایموجی تم و فهرست کانال‌ها ──
{
  const LDm = await import('../tgcloud/lib/linkdoni.js');
  const info = { title: 'T', members: 5, link: 'https://t.me/x1', description: 'd', type: 'channel' };
  const f = LDm.caption({ name: 'ل', link: '' }, info, [], { title: 'T', link: 'https://t.me/x1' }, 'f');
  const m = LDm.caption({ name: 'ل', link: '' }, info, [], { title: 'T', link: 'https://t.me/x1' }, 'm');
  if (!f.plain.includes('🎀') || f.plain.includes('📛')) throw new Error('تم دخترانه');
  if (!m.plain.includes('💎') || !m.plain.includes('🗞️')) throw new Error('تم پسرانه');
  // پرمیوم دست‌نخورده: entity با آیدی بسته
  const p = LDm.caption({ name: 'ل', link: '' }, info, [{ e: '🌟', id: '999' }], { title: 'T', link: 'https://t.me/x1' }, 'f');
  if (!p.entities.some(x => x.type === 'custom_emoji' && x.custom_emoji_id === '999')) throw new Error('پرمیوم خراب شد');
  const w = LDm.whereList({ chats: [{ id: 1, link: 'https://t.me/a_chan' }, { id: 2, title: 'پ', link: 'https://t.me/+abc' }] });
  if (!w.includes('1. @a_chan') || !w.includes('2. <a href') || w.includes('expandable')) throw new Error('فهرست کانال‌ها');
  const w5 = LDm.whereList({ chats: [1, 2, 3, 4].map(i => ({ id: i, link: 'https://t.me/ch' + i + 'xx' })) });
  if (!w5.includes('<blockquote expandable>')) throw new Error('جمع‌شونده');
  console.log('linkdoni theme emoji + list OK');
}

// ── جوین اجباری جدا + دعوت + 3G + ایموجی ساده کانال ──
{
  const LDm = await import('../tgcloud/lib/linkdoni.js');
  const { ldMessage, ldCallback } = LDm;
  const { run } = await import('../tgcloud/lib/wallet/sql.js');
  await run('CREATE TABLE IF NOT EXISTS g3_bal(user_id INTEGER PRIMARY KEY, bal REAL NOT NULL DEFAULT 0, earned REAL NOT NULL DEFAULT 0)', {});
  let a = await call(OWNER, 'POST', '/api/mini/admin/linkdoni', { addgate: '@gate_ch', g3: '5', inv: '3' });
  assert.equal(a.gate.length, 1); assert.equal(a.g3, 5); assert.equal(a.inv, 3);
  const INV = U, NEW = 700002;
  const msg = (id, text) => ({ from: { id, first_name: 'x' }, chat: { id, type: 'private' }, text });
  calls.length = 0;
  assert.ok(await ldMessage(msg(NEW, '/start ldr' + INV)));
  assert.ok(calls.some(x => x.m === 'sendMessage' && x.p.chat_id === NEW && JSON.stringify(x.p.reply_markup).includes('ld:chk')));
  gateJoined = true; calls.length = 0;
  await ldCallback({ id: 'q', from: { id: NEW }, message: { chat: { id: NEW } }, data: 'ld:chk' });
  assert.equal(await LDm.g3Bal(INV), 3);
  await ldCallback({ id: 'q', from: { id: NEW }, message: { chat: { id: NEW } }, data: 'ld:chk' });
  assert.equal(await LDm.g3Bal(INV), 3); // یک بار
  await ldMessage(msg(NEW, '/start ldr' + INV)); assert.equal(await LDm.g3Bal(INV), 3);
  await ldMessage(msg(INV, '/start ldr' + INV)); // خوددعوتی
  assert.equal(await LDm.g3Bal(INV), 3);
  // پرداخت با 3G: موجودی کم ⇒ خطا؛ بعد از شارژ ⇒ کم می‌شود
  await assert.rejects(() => call(INV, 'POST', '/api/mini/linkdoni/register', { ref: '@mygroup', cur: 'g3' }), /3G کافی نیست/);
  await run('UPDATE g3_cents SET bal=bal+1000 WHERE user_id=:u', { u: INV });
  await call(INV, 'POST', '/api/mini/linkdoni/register', { ref: '@mygroup', cur: 'g3' }).catch(e => { throw e; });
  assert.equal(await LDm.g3Bal(INV), 8);
  // کانال: بدون ایموجی پرمیوم، با ایموجی ساده
  await call(OWNER, 'POST', '/api/mini/admin/linkdoni', { remove: '-1009', add: '@plain_ch', theme: 'f' });
  calls.length = 0;
  await call(INV, 'POST', '/api/mini/linkdoni/register', { ref: '@mygroup', cur: 'g3' });
  const pm = calls.find(x => x.m === 'sendMessage' && String(x.p.chat_id) === '-1030').p;
  assert.ok(!(pm.entities || []).some(e => e.type === 'custom_emoji') && pm.text.includes('🌺') && pm.text.includes('🍫'));
  // سهم ۱۰٪ دعوت‌کننده از پرداخت استارزی دعوت‌شده
  await W.deposit(NEW, 'stars', 100, 'ld-comm-1'); await call(OWNER, 'POST', '/api/mini/admin/linkdoni', { stars: '50' });
  const b0 = Number((await W.balances(INV)).stars);
  await call(NEW, 'POST', '/api/mini/linkdoni/register', { ref: '@mygroup', cur: 'stars' });
  assert.equal(Number((await W.balances(INV)).stars) - b0, 5);
  console.log('linkdoni invite/3G/channel emoji OK');
}
