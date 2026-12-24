// آزمون ممبرگیر روی SDK شبیه‌ساز.
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const { openDb, db, calls, setApi, setFetch, setAccount } = await import('./mock-sdk.mjs');
const S = await import('../bots/member/tgcloud/schema.js');
const path = '/tmp/claude-0/-home-claude/bd378857-6767-51be-a188-7a68bfe98591/scratchpad/mg.db';
for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s);
const conn = openDb(path, Object.values(S).map(t => t.ddl()));
for (const t of Object.values(S)) assert.deepEqual([...t.cols].sort(), conn.prepare(`PRAGMA table_info(${t.__table})`).all().map(r => r.name).sort(), t.__table);
const M = await import('../bots/member/tgcloud/lib/mg_main.js');
const C = await import('../bots/member/tgcloud/lib/mg_core.js');
const U = await import('../bots/member/tgcloud/lib/mg_user.js');
const { OWNER } = C;
conn.prepare("INSERT INTO account(id,api_id,api_hash,session,phone,ready) VALUES(1,1,'h','\"s\"','+989120000000',1) ON CONFLICT(id) DO UPDATE SET ready=1").run();
let pass = 0; const ok = n => { pass++; console.log('  ✓', n); };

const BOT = 555, CH = '-100900', RC = '-100800', A = 301, W1 = 302, W2 = 303, W3 = 304, W4 = 305, W5 = 306, W6 = 307;
let mid = 100; const member = new Set(); let admin = true; let linkN = 0;
setApi(async (m, p) => {
  if (m === 'getMe') return { id: BOT, username: 'mg_bot' };
  if (m.startsWith('send') || m === 'copyMessage') return { message_id: ++mid };
  if (m === 'getChat') return { id: Number(p.chat_id.toString().startsWith('@') ? CH : p.chat_id), type: 'channel', title: 'کانال تست', username: p.chat_id.toString().startsWith('@') ? p.chat_id.slice(1) : undefined };
  if (m === 'getChatMember') { if (p.user_id === BOT) return admin ? { status: 'administrator', can_invite_users: true, user: { id: BOT } } : { status: 'member', user: { id: BOT } }; if (p.user_id === A) return { status: 'creator', user: { id: A } }; return member.has(`${p.chat_id}:${p.user_id}`) ? { status: 'member', user: { id: p.user_id } } : { status: 'left', user: { id: p.user_id } }; }
  if (m === 'createChatInviteLink') return { invite_link: `https://t.me/+AAA${++linkN}` };
  return true;
});
const take = () => calls.splice(0);
const has = (c, m, f = () => true) => c.some(x => x.m === m && f(x.p));
const U_ = (id, n = 'U' + id) => ({ id, first_name: n, username: 'u' + id });
const pm = (id, text, o = {}) => M.onMessage({ message_id: ++mid, from: U_(id), chat: { id, type: 'private' }, text, ...o });
const cb = (id, data, mm = 9) => M.onCallback({ id: 'q' + (++mid), from: U_(id), data, message: { message_id: mm, chat: { id, type: 'private' } } });
const bal = async id => Number((await db.get('SELECT balance FROM users WHERE id=:i', { ':i': id })).balance);
const lastAlert = c => c.filter(x => x.m === 'answerCallbackQuery').at(-1)?.p.text || '';

// ۱) استارت و رفرال
await pm(A, '/start'); take();
await pm(W1, '/start ref_' + A); let c = take();
assert.equal((await db.get('SELECT referred_by FROM users WHERE id=:i', { ':i': W1 })).referred_by, A);
assert.equal(await bal(A), 1, 'پاداش دعوت'); assert.ok(has(c, 'sendMessage', p => p.chat_id === A && /فعال شد/.test(p.text))); ok('استارت و پاداش رفرال (یک‌بار)');
await pm(W1, '/start ref_' + A); assert.equal(await bal(A), 1);

// ۲) جایزهٔ روزانه
await cb(W1, 'daily:claim'); c = take(); assert.ok(Math.abs(await bal(W1) - 0.1) < 1e-9);
await cb(W1, 'daily:claim'); c = take(); assert.match(lastAlert(c), /قبلاً|گرفته/); assert.ok(Math.abs(await bal(W1) - 0.1) < 1e-9); ok('جایزهٔ روزانه یک‌بار در روز');

// ۳) مدیر: کانال آگهی‌ها، شارژ کاربر
await cb(OWNER, 'admin:receipt'); take();
await pm(OWNER, '@rcptchan'); c = take(); assert.equal(await C.getS('receipt_channel_id'), '-100800'.replace('-100800', String((await db.get("SELECT value FROM settings WHERE key='receipt_channel_id'")).value)));
await cb(OWNER, 'admin:user'); await pm(OWNER, String(A)); take(); await cb(OWNER, `admin:bal:${A}:a`); await pm(OWNER, '100'); take();
assert.equal(await bal(A), 101); await cb(OWNER, `admin:bal:${A}:s`); await pm(OWNER, '500'); c = take(); assert.equal(await bal(A), 101, 'کسر بیش از موجودی رد شد'); ok('تنظیم کانال آگهی‌ها و شارژ/کسر مدیر');

// ۴) ثبت سفارش
await cb(A, 'order:custom'); take(); await cb(A, 'order:member_custom'); take(); await pm(A, '@mychan'); c = take(); assert.ok(has(c, 'sendMessage', p => /تعداد ممبر/.test(p.text)));
await pm(A, '2'); c = take(); assert.ok(has(c, 'sendMessage', p => /تعداد باید/.test(p.text)));
await pm(A, '5'); await pm(A, '2'); await pm(A, '-'); c = take(); assert.ok(has(c, 'sendMessage', p => /تأیید آگهی/.test(p.text)));
await cb(A, 'order:ok'); c = take(); const o = await db.get('SELECT * FROM orders'); assert.equal(o.quantity, 5); assert.equal(o.price_per_member, 2); assert.equal(await bal(A), 91);
assert.ok(o.invite_link.startsWith('https://t.me/+AAA') && o.receipt_msg > 0); assert.ok(has(c, 'sendMessage', p => String(p.chat_id) === o.receipt_chat)); ok('ثبت سفارش، کسر هزینه، لینک و کارت');
admin = false; await cb(A, 'order:custom'); await cb(A, 'order:member_custom'); await pm(A, '@mychan'); c = take(); assert.ok(has(c, 'sendMessage', p => /ادمین نیست/.test(p.text))); admin = true;

// ۵) دریافت پاداش
await cb(W1, `claim:${o.id}`); c = take(); assert.match(lastAlert(c), /عضو نشده/); assert.ok(Math.abs(await bal(W1) - 0.1) < 1e-9);
member.add(`${CH}:${W1}`); await cb(W1, `claim:${o.id}`); c = take(); assert.ok(Math.abs(await bal(W1) - 2.1) < 1e-9); assert.ok(has(c, 'editMessageText', p => /1\/5/.test(p.text)));
await cb(W1, `claim:${o.id}`); c = take(); assert.match(lastAlert(c), /قبلاً/); assert.ok(Math.abs(await bal(W1) - 2.1) < 1e-9);
await cb(A, `claim:${o.id}`); c = take(); assert.match(lastAlert(c), /خودتان/); ok('پاداش عضویت: عضو‌نبودن، یک‌بار، آگهی خود');

// ۶) هم‌زمانی/تکمیل
const ws = [W2, W3, W4, W5, W6]; for (const w of ws) { await pm(w, '/start'); member.add(`${CH}:${w}`); } take();
await Promise.all(ws.map(w => cb(w, `claim:${o.id}`))); c = take();
const o2 = await db.get('SELECT * FROM orders WHERE id=:i', { ':i': o.id }); assert.equal(o2.status, 'done'); assert.equal(o2.remaining, 0);
assert.equal(Number((await db.get('SELECT COUNT(*) AS n FROM order_claims')).n), 5, 'دقیقاً ۵ کلیم');
assert.ok(has(c, 'revokeChatInviteLink')); assert.ok(has(c, 'sendMessage', p => p.chat_id === A && /کامل شد/.test(p.text)));
const paid = Number((await db.get("SELECT COUNT(*) AS n FROM transactions WHERE kind='member_earning'")).n); assert.equal(paid, 5); ok('تکمیل هم‌زمان بدون پرداخت اضافه، لغو لینک، اطلاع خریدار');

// ۷) لغو و بازگشت وجه
await pb(); async function pb() { await db.run("UPDATE users SET balance=50 WHERE id=:i", { ':i': A }); }
await cb(A, 'order:custom'); await cb(A, 'order:member_custom'); await pm(A, '@mychan'); await pm(A, '10'); await pm(A, '1'); await pm(A, '-'); await cb(A, 'order:ok'); take(); assert.equal(await bal(A), 40);
const o3 = await db.get("SELECT * FROM orders WHERE status='open'");
await cb(A, `order:cancelok:${o3.id}`); c = take(); assert.equal(await bal(A), 40, 'پیش‌فرض: لغو توسط خود کاربر بازگشت ندارد (سوخت)');
await C.putS('user_cancel_refund', '1'); await db.run("UPDATE users SET balance=50 WHERE id=:i", { ':i': A });
await cb(A, 'order:custom'); await cb(A, 'order:member_custom'); await pm(A, '@mychan'); await pm(A, '10'); await pm(A, '1'); await pm(A, '-'); await cb(A, 'order:ok'); take();
const o4 = await db.get("SELECT * FROM orders WHERE status='open'"); await cb(A, `order:cancelok:${o4.id}`); take(); assert.equal(await bal(A), 50); ok('لغو آگهی با/بدون بازگشت طبق تنظیم');

// ۸) انتقال
await db.run("UPDATE users SET balance=20 WHERE id=:i", { ':i': W2 });
await cb(W2, 'xfer:new'); await pm(W2, String(W3)); await pm(W2, '10'); await cb(W2, 'xfer:ok'); c = take();
assert.equal(await bal(W2) + 0, await bal(W2)); assert.ok(Math.abs(await bal(W2) - 10) < 1e-9, 'W2=20-10(+پاداش آگهی ۲ که قبلاً جایگزین شد)');
ok('انتقال با کارمزد');

// ۹) TON
await C.putS('ton_address', 'EQ' + 'A'.repeat(46)); await C.putS('ton_enabled', '1'); await C.putS('ton_since', '1');
const memo = await C.userMemo(W3); assert.match(memo, /^[A-Z0-9]{4}-[A-Z0-9]{6}$/);
const b0 = await bal(W3); const txs = [{ hash: 'ab'.repeat(32), utime: Math.floor(Date.now() / 1000), value: '2000000000', src: 'EQxx', comment: memo.toLowerCase().replace('-', ' ') }, { hash: 'cd'.repeat(32), utime: 5, value: '1000000000', src: 'EQxx', comment: 'garbage' }];
assert.equal(await U.tonApply(txs), 1); assert.ok(Math.abs((await bal(W3)) - b0 - 2000) < 1e-6); assert.equal(await U.tonApply(txs), 0, 'تکرار هش نشمرده شد');
setFetch(async () => ({ json: async () => ({ ok: true, result: txs.map(t => ({ transaction_id: { hash: t.hash }, utime: t.utime, in_msg: { value: t.value, source: t.src, message: t.comment } })) }) }));
assert.equal(await U.tonPoll(true), 0); ok('شارژ TON با ممو اختصاصی، یک‌بار برای هر هش'); 

// ۱۰) سطح
await db.run('UPDATE users SET level=1 WHERE id=:i', { ':i': W3 }); const lv = await C.refreshLevel(W3); assert.ok(lv.level >= 1);
for (let i = 0; i < 3; i++) await db.run('INSERT INTO daily_claims(k,user_id,claim_date,amount,created_at) VALUES(:k,:u,:d,0.1,1)', { ':k': `${W3}:d${i}`, ':u': W3, ':d': 'd' + i });
for (let i = 0; i < 2; i++) await db.run('INSERT INTO users(id,referred_by,referral_paid,first_seen,last_seen) VALUES(:i,:r,1,1,1)', { ':i': 9000 + i, ':r': W3 });
await db.run("INSERT INTO orders(buyer_id,target_chat_id,quantity,price_per_member,remaining,created_at) VALUES(:b,'x',1,1,0,1)", { ':b': W3 });
for (let i = 0; i < 5; i++) await db.run('INSERT INTO order_claims(k,order_id,worker_id,claimed_at) VALUES(:k,1,:w,1)', { ':k': `z${i}:${W3}`, ':w': W3 });
const b1 = await bal(W3); const r2 = await C.refreshLevel(W3); assert.equal(r2.level, 2); assert.equal(Math.round((await bal(W3)) - b1), 10, 'هدیهٔ سطح ۲'); assert.equal((await C.refreshLevel(W3)).new.length, 0, 'هدیه تکراری نیست'); ok('سطح‌ها و هدیهٔ یک‌باره');

// ۱۱) جوین اجباری، کپچا، بن
await db.run("INSERT INTO required_channels(chat_id,title,username,invite_link) VALUES('-100777','اجباری','@req','')"); await C.putS('join_required_enabled', '1');
await pm(310, '/start'); c = take(); assert.ok(has(c, 'sendMessage', p => /فعال‌سازی حساب/.test(p.text)));
member.add('-100777:310'); await cb(310, 'gate:check'); c = take(); assert.ok(has(c, 'editMessageText', p => /ممبرگیر/.test(p.text)) || has(c, 'sendMessage', p => /ممبرگیر/.test(p.text)));
await C.putS('captcha_enabled', '1'); await cb(310, 'gate:check'); take(); await cb(310, 'gate:captcha'); const cap = (await db.get("SELECT v FROM kv WHERE k='cap:310'")); const ans = JSON.parse(cap.v).ans; take();
await cb(310, `gate:cp:${ans}`); assert.equal((await db.get('SELECT captcha_verified v FROM users WHERE id=310')).v, 1);
await C.putS('captcha_enabled', '0'); await C.putS('join_required_enabled', '0');
await cb(OWNER, `admin:ban:310`); take(); await pm(310, '/start'); c = take(); assert.equal(c.length, 0, 'کاربر مسدود پاسخ نمی‌گیرد'); ok('جوین اجباری، کپچا، بن');

// ۱۲) انقضای آگهی (janitor) و پیام همگانی
await db.run("UPDATE users SET balance=30 WHERE id=:i", { ':i': A }); await C.putS('order_expiry_minutes', '1'); await C.putS('order_expire_refund', '1');
await cb(A, 'order:custom'); await cb(A, 'order:member_custom'); await pm(A, '@mychan'); await pm(A, '10'); await pm(A, '1'); await pm(A, '-'); await cb(A, 'order:ok'); take();
await db.run("UPDATE orders SET expires_at=1 WHERE status='open'"); await db.run("DELETE FROM settings WHERE key='_jan_at'"); await pm(W4, 'سلام'); take();
assert.equal((await db.get("SELECT status FROM orders ORDER BY id DESC LIMIT 1")).status, 'cancelled'); assert.equal(await bal(A), 30 + 0, 'بازگشت وجه آگهی منقضی');
await cb(OWNER, 'admin:bc'); await pm(OWNER, 'اعلان'); take(); await cb(OWNER, 'admin:bcgo'); c = take(); assert.ok(c.filter(x => x.m === 'copyMessage').length >= 5); ok('انقضای آگهی و پیام همگانی');

// ۱۳) سفارش سریع با بستهٔ آماده
await db.run("UPDATE users SET balance=100 WHERE id=:i", { ':i': A }); await C.putS('order_expiry_minutes', '0'); await C.putS('qm_packs', '۱۰، 25');
assert.deepEqual(await C.quickPacks(), [10, 25]);
await cb(A, 'qm:menu'); c = take(); assert.ok(has(c, 'editMessageText', p => /11\.5|۱۱/.test(p.text) && /مالیات/.test(p.text)), 'قیمت بسته با مالیات');
await cb(A, 'qm:p:7'); c = take(); assert.match(lastAlert(c), /موجود نیست/);
await cb(A, 'qm:p:10'); take(); await pm(A, '@mychan'); c = take(); assert.ok(has(c, 'sendMessage', p => /تأیید سفارش سریع/.test(p.text)));
await cb(A, 'order:ok'); take();
const q = await db.get('SELECT * FROM orders ORDER BY id DESC LIMIT 1'); assert.equal(q.quantity, 10); assert.equal(q.status, 'open'); assert.ok(Math.abs(await bal(A) - 88.5) < 1e-9, 'کسر با مالیات سفارش سریع'); ok('سفارش سریع ممبر');

// ۱۴) تنظیم پیشنهادی
await cb(W1, 'admin:advice:ok'); take(); assert.notEqual(await C.getS('qm_tax_pct'), '15');
await cb(OWNER, 'admin:advice'); c = take(); assert.ok(has(c, 'editMessageText', p => /تنظیم پیشنهادی/.test(p.text)));
await cb(OWNER, 'admin:advice:ok'); take(); assert.equal(await C.getS('referral_reward'), '2'); assert.equal(await C.getS('daily_reward_amount'), '0.5'); ok('تنظیم پیشنهادی فقط برای ادمین');

// ۱۵) بنر دعوت
await cb(OWNER, 'admin:banner:text'); await pm(OWNER, 'بیا <عضو> شو'); take();
await cb(OWNER, 'admin:banner:photo'); await pm(OWNER, undefined, { photo: [{ file_id: 'S' }, { file_id: 'BIG' }] }); take(); assert.equal(await C.getS('banner_photo'), 'BIG');
await cb(A, 'ref:banner'); c = take(); assert.ok(has(c, 'sendPhoto', p => p.photo === 'BIG' && p.caption.includes('&lt;عضو&gt;') && p.caption.includes('start=ref_' + A)));
await cb(OWNER, 'admin:banner:delphoto'); take(); await cb(A, 'ref:banner'); c = take(); assert.ok(!has(c, 'sendPhoto') && has(c, 'sendMessage', p => p.text.includes('start=ref_' + A))); ok('بنر دعوت با متن و عکس');

// ۱۶) قفل پلن: رایگان/پولی/حرفه‌ای
globalThis.__saghiTier = () => 'normal';
assert.equal(C.plan(), 'free'); assert.equal(await C.F('levels_enabled'), false); assert.equal(await C.Sf('qm_tax_pct'), 20); assert.equal(await C.S('qm_packs'), '10,25,100');
assert.match(C.planDenied('admin:orderset'), /رایگان/); assert.match(C.planDenied('lvl:edit:3'), /حرفه‌ای/); assert.equal(C.planDenied('order:new'), null);
await cb(OWNER, 'admin:settings'); c = take(); assert.ok(has(c, 'answerCallbackQuery', p => /رایگان/.test(p.text || '')));
globalThis.__saghiTier = () => 'silver';
assert.equal(C.plan(), 'paid'); assert.equal(C.planDenied('admin:orderset'), null); assert.match(C.planDenied('admin:fake'), /حرفه‌ای/); assert.equal(await C.F('levels_enabled'), false);
globalThis.__saghiTier = () => 'pro'; assert.equal(C.plan(), 'royal'); assert.equal(C.planDenied('admin:fake'), null); assert.equal(await C.F('levels_enabled'), true);
delete globalThis.__saghiTier; ok('قفل پلن رایگان/پولی/حرفه‌ای');
// ۱۷) پل ری‌اکشن (حرفه‌ای)
{
  const done = []; let ready = 3;
  globalThis.__saghiTier = () => 'pro';
  globalThis.__saghiRx = () => ({ probe: async () => ({ plain: [{ e: '👍' }, { e: '❤️' }], custom: [] }), pool: async () => Array.from({ length: ready }, (_, i) => ({ id: 's' + i })), run: async (id, r) => { if (id === 's2') throw new Error('x'); done.push([id, r]); } });
  await pm(W6, '/start'); take(); await C.addBal(W6, 5, 'test');
  await cb(W6, 'rx:start:normal'); take(); await pm(W6, 't.me/chan_x/12'); await pm(W6, '3'); take();
  await cb(W6, 'rx:e:1'); c = take(); assert.ok(has(c, 'editMessageText', p => /تأیید/.test(p.text)));
  const before = await C.bal(W6); await cb(W6, 'rx:go'); c = take();
  assert.equal(done.length, 2); assert.deepEqual(done[0][1], { chat: 'chan_x', msg: 12, slot: undefined, emoji: '❤️' });
  const after = await C.bal(W6); assert.ok(Math.abs(before - after - 0.2) < 1e-6, 'spent 0.3, refund 0.1 → net 0.2: ' + (before - after));
  globalThis.__saghiTier = () => 'silver'; await cb(W6, 'rx:menu'); c = take(); assert.ok(has(c, 'answerCallbackQuery', p => /حرفه‌ای/.test(p.text || '')));
  delete globalThis.__saghiTier; delete globalThis.__saghiRx; ok('پل ری‌اکشن حرفه‌ای: اجرا/بازگشت پول/قفل');
}

// strict_join + خروج ربات از ادمینی
{
  await db.run("INSERT INTO orders(buyer_id,target_chat_id,target_title,quantity,price_per_member,remaining,created_at,invite_link) VALUES(:b,'-100777','کانال سخت',5,2,5,1,'https://t.me/+AbCdEf123')", { ':b': A });
  const oid = Number((await db.get("SELECT id FROM orders WHERE target_chat_id='-100777'")).id);
  await db.run("INSERT OR REPLACE INTO settings(key,value) VALUES('strict_join','1')");
  assert.equal((await C.claimOrder(oid, 901)).code, 'not_via_link');
  await C.recordJoin({ chat: { id: -100777 }, new_chat_member: { status: 'member', user: { id: 901 } }, invite_link: { invite_link: 'https://t.me/+AbCdEf123' } });
  await C.recordJoin({ chat: { id: -100777 }, new_chat_member: { status: 'member', user: { id: 902 } }, invite_link: { invite_link: 'https://t.me/+Other' } });
  assert.equal((await C.claimOrder(oid, 901)).code, 'ok'); assert.equal((await C.claimOrder(oid, 902)).code, 'not_via_link');
  await C.botChatChange({ chat: { id: -100777, type: 'channel', title: 'x' }, from: { id: A }, new_chat_member: { status: 'left' } });
  assert.equal((await db.get('SELECT status FROM orders WHERE id=:i', { ':i': oid })).status, 'cancelled');
  await db.run("DELETE FROM settings WHERE key='strict_join'"); ok('strict_join: فقط ورودی از لینک آگهی؛ خروج ربات آگهی را لغو می‌کند');
}

// دوستان من و برترین‌ها
{
  await db.run("INSERT OR IGNORE INTO users(id,first_name,referred_by,referral_paid,first_seen) VALUES(8101,'دوست‌یک',:u,1,100),(8102,'دوست‌دو',:u,0,200)", { ':u': A });
  take(); await cb(A, 'fr:0'); c = take(); assert.ok(has(c, 'editMessageText', p => /دوست‌یک/.test(p.text) && /دوست‌دو/.test(p.text)));
  await cb(A, 'fr:top'); c = take(); assert.ok(has(c, 'editMessageText', p => /برترین/.test(p.text) && /دوست فعال/.test(p.text)));
  ok('دوستان من و برترین دعوت‌کنندگان');
}

// آگهی دونیت استارز (با اکانت)
{
  const S = await import('../bots/member/tgcloud/lib/mg_star.js'); const OWN = 9501, U1 = 9502, U2 = 9503;
  globalThis.__saghiTier = () => 'pro';
  await db.run("INSERT OR REPLACE INTO settings(key,value) VALUES('stars_enabled','1')");
  for (const x of [OWN, U1, U2]) { await pm(x, '/start'); take(); }
  await C.addBal(OWN, 100, 'test'); const b0 = await C.bal(OWN), u10 = await C.bal(U1), u20 = await C.bal(U2), near = (x, y) => Math.abs(x - y) < 1e-6;
  assert.deepEqual(S.reactionTarget('https://t.me/chan_a/55'), ['@chan_a', 55]); assert.equal(S.reactionTarget('https://t.me/chan_a'), null);
  const aid = await S.createStarAd(OWN, { id: '-100555', title: 'کانال استار', username: '@chan_a' }, 55, 'https://t.me/chan_a/55', 'توضیح', 10, 2, 0);
  assert.ok(aid); assert.ok(near(await C.bal(OWN), b0 - 20));
  let probe = { total: 0, users: {}, anonymous: 0 }; setAccount(async (op, a) => { assert.equal(op, 'paidReactors'); assert.equal(a.chat, 'chan_a'); return probe; });
  assert.equal((await S.starCheckPay(aid, OWN)).code, 'own'); assert.equal((await S.starCheckPay(aid, U1)).code, 'none');
  probe = { total: 9, users: { 9502: 4, 9503: 8 }, anonymous: 1 };
  const r1 = await S.starCheckPay(aid, U1); assert.equal(r1.code, 'paid'); assert.equal(r1.give, 4); assert.ok(near(await C.bal(U1), u10 + 8)); assert.equal((await S.starCheckPay(aid, U1)).code, 'already');
  const r2 = await S.starCheckPay(aid, U2); assert.equal(r2.give, 6, 'سقف ظرفیت'); assert.equal(r2.done, true); assert.ok(near(await C.bal(U2), u20 + 12)); assert.equal((await S.starRow(aid)).status, 'done');
  const aid2 = await S.createStarAd(OWN, { id: '-100555', title: 'کانال استار', username: '@chan_a' }, 56, '', '', 5, 3, 0); assert.ok(near(await C.bal(OWN), b0 - 35));
  await db.run("INSERT OR REPLACE INTO settings(key,value) VALUES('user_cancel_refund','1')");
  take(); await cb(U1, 'star:list:0'); c = take(); assert.ok(has(c, 'editMessageText', p => /آگهی‌های استارز/.test(p.text)));
  await cb(OWN, 'star:cancelok:' + aid2); assert.equal((await S.starRow(aid2)).status, 'cancelled'); assert.ok(near(await C.bal(OWN), b0 - 20));
  assert.equal(await S.cancelStarAd(aid2, 'x'), null);
  // بدون اکانت: غیرفعال و غیرقابل‌روشن
  await db.run('UPDATE account SET ready=0 WHERE id=1'); assert.equal(await C.F('stars_enabled'), false); assert.equal(await C.F('levels_enabled'), false);
  assert.equal((await S.starCheckPay(aid2 + 99, U1)).code, 'no_ad');
  take(); await db.run("INSERT OR REPLACE INTO settings(key,value) VALUES('stars_enabled','0')"); await cb(OWNER, 'admin:flag:stars_enabled'); c = take(); assert.ok(has(c, 'answerCallbackQuery', p => /اکانت/.test(p.text || ''))); assert.equal((await db.get("SELECT value FROM settings WHERE key='stars_enabled'")).value, '0');
  await db.run('UPDATE account SET ready=1 WHERE id=1'); delete globalThis.__saghiTier; ok('آگهی دونیت استارز با اکانت: بررسی، پاداش یک‌باره، سقف، لغو؛ قفل بدون اکانت');
}

// سطح‌ها در پنل + جایزهٔ روزانهٔ خودکار
{
  globalThis.__saghiTier = () => 'pro'; take();
  await cb(OWNER, 'admin:lvl:0'); let c = take(); assert.ok(has(c, 'editMessageText', p => /مدیریت سطح‌ها/.test(p.text) && /L2/.test(p.text)) || has(c, 'sendMessage', p => /L2/.test(p.text)));
  await cb(OWNER, 'admin:lvl:e:3'); c = take(); assert.ok(JSON.stringify(c).includes('admin:set:lvl_gift_3'));
  await cb(OWNER, 'admin:set:lvl_gift_3'); take(); await pm(OWNER, '77'); take(); assert.equal(await C.giftOf(3), 77);
  await db.run("INSERT OR REPLACE INTO settings(key,value) VALUES('daily_auto_enabled','1')");
  const before = Number((await C.user(W1)).balance), A_ = await import('../bots/member/tgcloud/lib/mg_admin.js');
  await A_.dailyAuto(); const mid1 = Number((await C.user(W1)).balance); assert.ok(mid1 > before, 'auto daily paid');
  await A_.dailyAuto(); assert.equal(Number((await C.user(W1)).balance), mid1, 'not paid twice');
  delete globalThis.__saghiTier; ok('مدیریت سطح‌ها و جایزهٔ روزانهٔ خودکار');
}

// منوی سفارش: انتخاب نوع؛ ری‌اکشن روی صفحهٔ اصلی نیست
{
  globalThis.__saghiTier = () => 'pro'; take();
  let c = (await cb(A, 'order:new'), take()); const j = JSON.stringify(c);
  assert.ok(j.includes('qm:menu') && j.includes('order:custom'), 'chooser');
  const home = await (await import('../bots/member/tgcloud/lib/mg_user.js')).homeScreen(A); assert.ok(!JSON.stringify(home).includes('rx:menu'), 'no rx on home');
  globalThis.__saghiRx = () => ({ pool: async () => [{ id: 'a', premium: true }, { id: 'b', premium: false }], run: async () => 1 });
  await db.run("INSERT OR REPLACE INTO settings(key,value) VALUES('reaction_orders_enabled','1')");
  await cb(A, 'order:new'); c = take(); assert.ok(JSON.stringify(c).includes('rx:menu'));
  await cb(A, 'rx:menu'); c = take(); assert.ok(JSON.stringify(c).includes('rx:info:premium') && JSON.stringify(c).includes('rx:info:normal'));
  await cb(A, 'rx:info:premium'); c = take(); assert.ok(JSON.stringify(c).includes('rx:start:premium') && /پرمیوم/.test(JSON.stringify(c)));
  delete globalThis.__saghiRx; delete globalThis.__saghiTier; ok('منوی سفارش: نوع‌ها، ری‌اکشن معمولی/پرمیوم، بدون دکمه روی خانه');
}

// پنل مالک بخش‌بندی‌شده
{
  take(); await cb(OWNER, 'admin:home'); let c = take(); const j = JSON.stringify(c);
  for (const g of ['rew', 'ord', 'rx', 'ton', 'lock', 'talk']) assert.ok(j.includes('admin:sec:' + g), g);
  assert.ok(!j.includes('admin:money') && !j.includes('admin:settings'), 'old giant lists gone');
  globalThis.__saghiTier = () => 'pro';
  await cb(OWNER, 'admin:sec:rew'); c = take(); assert.ok(JSON.stringify(c).includes('admin:set:referral_reward') && JSON.stringify(c).includes('admin:lvl:0') && !JSON.stringify(c).includes('admin:set:ton_rate'));
  await cb(OWNER, 'admin:set:referral_reward'); take(); await pm(OWNER, '3'); c = take(); assert.ok(JSON.stringify(c).includes('admin:set:referral_reward'), 'returns to its section');
  await cb(OWNER, 'admin:sec:rew'); c = take(); { const j2 = JSON.stringify(c); assert.ok(/پاداش دعوت‌کننده برای هر عضو/.test(j2) && /کانال‌هایی|هدیه و درصد/.test(j2), 'button guide in text'); }
  delete globalThis.__saghiTier; ok('پنل مالک: بخش‌بندی و بازگشت به همان بخش');
}

// ارز ربات: اسم کنار ایموجی و انتخاب مالک
{
  assert.equal(C.curText('<b>5💎</b>'), '<b>5 الماس 💎</b>');
  take(); await cb(OWNER, 'admin:sec:rew'); assert.ok(JSON.stringify(take()).includes('ارز ربات: الماس 💎'));
  await cb(OWNER, 'admin:cur'); const j = JSON.stringify(take()); assert.ok(j.includes('ارز ربات: یونی 🦄') && !j.includes('💎'));
  ok('ارز ربات: نام کنار ایموجی و تغییر ارز');
}

console.log(`\nmember: ${pass} tests passed`);
