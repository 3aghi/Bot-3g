// آزمون ربات چت ناشناس روی SDK شبیه‌ساز: لینک ناشناس، رفرال، دوست‌یابی، بنفیت، نجوا، خرید استارز/TON، پنل.
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const { openDb, db, calls, setApi, setFetch } = await import('./mock-sdk.mjs');
const ddl = [
  `CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  `CREATE TABLE kv(k TEXT PRIMARY KEY, v TEXT NOT NULL, until INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE users(id INTEGER PRIMARY KEY, name TEXT, code TEXT UNIQUE, bal INTEGER NOT NULL DEFAULT 0, banned INTEGER NOT NULL DEFAULT 0, state TEXT NOT NULL DEFAULT '', sd TEXT NOT NULL DEFAULT '', ref INTEGER NOT NULL DEFAULT 0, cur INTEGER NOT NULL DEFAULT 0, joined INTEGER, seen INTEGER, invites INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE admins(id INTEGER PRIMARY KEY)`,
  `CREATE TABLE profiles(uid INTEGER PRIMARY KEY, fname TEXT NOT NULL DEFAULT '', lname TEXT NOT NULL DEFAULT '', gender INTEGER NOT NULL DEFAULT 0, age INTEGER NOT NULL DEFAULT 0, city TEXT NOT NULL DEFAULT '', ptype TEXT NOT NULL DEFAULT '', seek INTEGER NOT NULL DEFAULT -1, amin INTEGER NOT NULL DEFAULT 18, amax INTEGER NOT NULL DEFAULT 99, ori INTEGER NOT NULL DEFAULT 0, intr INTEGER NOT NULL DEFAULT 0, fant TEXT NOT NULL DEFAULT '', bseek INTEGER NOT NULL DEFAULT -1, singer TEXT NOT NULL DEFAULT '', movie TEXT NOT NULL DEFAULT '', hobby TEXT NOT NULL DEFAULT '', dating INTEGER NOT NULL DEFAULT 0, dpaid INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE anon(id INTEGER PRIMARY KEY AUTOINCREMENT, k TEXT NOT NULL UNIQUE, owner INTEGER NOT NULL, visitor INTEGER NOT NULL)`,
  `CREATE TABLE blocks(id INTEGER PRIMARY KEY AUTOINCREMENT, k TEXT NOT NULL UNIQUE, owner INTEGER NOT NULL, target INTEGER NOT NULL)`,
  `CREATE TABLE sessions(uid INTEGER PRIMARY KEY, peer INTEGER NOT NULL, kind TEXT NOT NULL, ts INTEGER)`,
  `CREATE TABLE bqueue(uid INTEGER PRIMARY KEY, ts INTEGER NOT NULL)`,
  `CREATE TABLE dreq(id INTEGER PRIMARY KEY AUTOINCREMENT, k TEXT NOT NULL UNIQUE, frm INTEGER NOT NULL, dst INTEGER NOT NULL, ts INTEGER)`,
  `CREATE TABLE wcontacts(id INTEGER PRIMARY KEY AUTOINCREMENT, k TEXT NOT NULL UNIQUE, owner INTEGER NOT NULL, key TEXT NOT NULL, label TEXT, ts INTEGER)`,
  `CREATE TABLE txs(hash TEXT PRIMARY KEY)`,
  `CREATE TABLE pays(id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER, kind TEXT, amount REAL, coins INTEGER, ref TEXT UNIQUE, ts INTEGER, status INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE reports(id INTEGER PRIMARY KEY AUTOINCREMENT, frm INTEGER, target INTEGER, kind TEXT, ts INTEGER)`,
  `CREATE TABLE fjoin(chat TEXT PRIMARY KEY, title TEXT, link TEXT)`,
  `CREATE TABLE unmatched(hash TEXT PRIMARY KEY, value INTEGER, comment TEXT, kind TEXT, ts INTEGER)`,
  `CREATE TABLE refs(new_ INTEGER PRIMARY KEY, ref INTEGER, ts INTEGER)`,
  `CREATE TABLE whispers(tok TEXT PRIMARY KEY, s INTEGER NOT NULL, tid INTEGER NOT NULL DEFAULT 0, tun TEXT NOT NULL DEFAULT '', t TEXT NOT NULL, label TEXT NOT NULL DEFAULT '', state INTEGER NOT NULL DEFAULT 0, seen INTEGER NOT NULL DEFAULT 0, ch INTEGER NOT NULL DEFAULT 0, ts INTEGER NOT NULL)`
];
const path = '/tmp/claude-0/-home-claude/bd378857-6767-51be-a188-7a68bfe98591/scratchpad/anon.db';
for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s);
const conn = openDb(path, ddl);
const S = await import('../bots/anon/tgcloud/schema.js');
for (const t of Object.values(S)) assert.deepEqual([...t.cols].sort(), conn.prepare(`PRAGMA table_info(${t.__table})`).all().map(r => r.name).sort(), t.__table);
const M = await import('../bots/anon/tgcloud/lib/main.js');
const SH = await import('../bots/anon/tgcloud/lib/shop.js');
const { OWNER } = await import('../bots/anon/tgcloud/lib/kit.js');
let pass = 0; const ok = n => { pass++; console.log('  ✓', n); };

let mid = 1000;
setApi(async (m, p) => {
  if (m === 'getMe') return { id: 555, username: 'anon_bot' };
  if (m === 'copyMessage' || m.startsWith('send')) return { message_id: ++mid };
  if (m === 'getChatMember') return { status: 'member' };
  return true;
});
const core = await import('../bots/anon/tgcloud/lib/core.js');
const take = () => calls.splice(0);
const msg = (uid, o = {}) => ({ message_id: ++mid, from: { id: uid, first_name: 'U' + uid, username: 'u' + uid }, chat: { id: uid, type: 'private' }, ...o });
const cbq = (uid, data) => ({ id: 'q' + (++mid), from: { id: uid, first_name: 'U' + uid, username: 'u' + uid }, data, message: { message_id: 7, chat: { id: uid } } });
const text = (uid, t) => M.onMessage(msg(uid, { text: t }));
const click = (uid, d) => M.onCallback(cbq(uid, d));
const last = (c, m) => [...c].reverse().find(x => x.m === m);
const u = id => db.get('SELECT * FROM users WHERE id=:i', { ':i': id });
const A = 101, Bb = 102, Cc = 103, D = 104;

// ۱) استارت و لینک ناشناس
await text(A, '/start'); take();
const ua = await u(A); assert.equal(ua.bal, 10, 'هدیه ورود');
await text(Bb, '/start l_' + ua.code); let c = take();
assert.match(last(c, 'sendMessage').p.text, /پیامت رو بنویس/);
await text(Bb, 'سلام ناشناس'); c = take();
const cp = last(c, 'copyMessage'); assert.equal(cp.p.chat_id, A); assert.equal(cp.p.from_chat_id, Bb);
assert.ok(cp.p.reply_markup.inline_keyboard[0][0].callback_data.startsWith('r:'));
assert.ok(c.some(x => x.m === 'setMessageReaction'));
const pid = cp.p.reply_markup.inline_keyboard[0][0].callback_data.split(':')[1];
await click(A, 'r:' + pid); take(); await text(A, 'پاسخ'); c = take();
assert.equal(last(c, 'copyMessage').p.chat_id, Bb);
await click(A, 'x:' + pid); take();
await text(Bb, 'دوباره'); c = take(); assert.ok(!c.some(x => x.m === 'copyMessage'), 'بلاک شد');
ok('لینک ناشناس: ارسال، پاسخ دوطرفه، بلاک');

// ۲) رفرال و لول
await db.run("UPDATE users SET bal=0 WHERE id=:i", { ':i': A });
for (let i = 0; i < 5; i++) await text(200 + i, '/start ref_' + A);
const ua2 = await u(A); assert.equal(ua2.invites, 5); assert.equal(ua2.bal, 5 * 5 + 10, 'پاداش ۵×۵ + هدیه لول‌آپ ۱۰');
await text(200, '/start ref_' + A); // دوباره، کاربر قدیمی: نباید شمرده شود
assert.equal((await u(A)).invites, 5);
ok('رفرال: ۵ دعوت = ۲۵ + لول‌آپ ۱۰؛ دعوت تکراری شمرده نشد');

// ۳) پروفایل و دوست‌یابی برای B و C (مرد/زن)
async function fill(uid, gender, age, seek) {
  await click(uid, 'd:reg'); take();
  const steps = ['fname', 'lname', 'gender', 'age', 'city', 'ptype', 'seek', 'arange', 'quiz', 'intr', 'singer', 'movie', 'hobby', 'fant'];
  for (const st of steps) {
    const d = JSON.parse((await u(uid)).sd); assert.equal(d.s[d.i], st);
    if (st === 'fname') await text(uid, 'علی'); else if (st === 'lname') await text(uid, 'رضایی');
    else if (st === 'gender') await click(uid, 'st:g:' + gender); else if (st === 'age') await text(uid, String(age));
    else if (st === 'city') await click(uid, 'st:c:0'); else if (st === 'ptype') await text(uid, 'مهربون');
    else if (st === 'seek') await click(uid, 'st:k:' + seek); else if (st === 'arange') await click(uid, 'st:r:d');
    else if (st === 'quiz') { for (let i = 0; i < 6; i++) await click(uid, 'st:q:0'); await click(uid, 'st:nx'); }
    else if (st === 'intr') { await click(uid, 'st:t:0'); await click(uid, 'st:ok'); }
    else await click(uid, 'st:sk');
  }
  take();
}
await text(Bb, '/start'); await text(Cc, '/start'); take();
await fill(Bb, 1, 25, 2); await fill(Cc, 2, 24, 1);
const pb = await db.get('SELECT * FROM profiles WHERE uid=:i', { ':i': Bb }); assert.ok(pb.ori > 0 && pb.intr === 1 && pb.age === 25 && pb.city === 'تهران');
await text(Bb, '/start'); // خارج از state جاری
await click(Bb, 'd:act'); await click(Cc, 'd:act'); take();
await click(Bb, 'd:s'); c = take(); assert.match(last(c, 'editMessageText').p.text, /علی ر\./);
await click(Bb, 'd:rq:' + Cc); c = take();
const req = c.find(x => x.m === 'sendMessage' && x.p.chat_id === Cc); assert.match(req.p.text, /درخواست چت/);
const rid = req.p.reply_markup.inline_keyboard[0][0].callback_data.split(':')[2];
await click(Cc, 'd:ac:' + rid); c = take();
assert.ok(c.filter(x => x.m === 'sendMessage' && x.p.reply_markup?.keyboard).length === 2, 'هر دو کیبورد چت گرفتند');
assert.equal((await db.get('SELECT COUNT(*) n FROM sessions')).n, 2);
await text(Bb, 'سلام همدم'); c = take(); const rl = last(c, 'copyMessage'); assert.equal(rl.p.chat_id, Cc); assert.equal(rl.p.protect_content, true);
await text(Cc, '🛑 پایان چت'); c = take();
assert.equal((await db.get('SELECT COUNT(*) n FROM sessions')).n, 0);
assert.ok(c.some(x => x.m === 'sendMessage' && x.p.chat_id === Bb && /طرف مقابل چت رو تموم/.test(x.p.text)));
ok('پروفایل ۱۴ مرحله‌ای، فعال‌سازی، جستجو، درخواست/قبول، رله ناشناس، پایان چت');

// ۴) بنفیت: C و D در صف، B وصل می‌شود
await text(D, '/start'); take();
await click(D, 'b:set'); take();
for (const st of ['gender', 'age', 'quiz', 'intr', 'singer', 'movie', 'hobby', 'fant', 'bseek']) {
  const d = JSON.parse((await u(D)).sd); if (d.s[d.i] !== st) throw new Error(`مرحله ${d.s[d.i]} انتظار ${st}`);
  if (st === 'gender') await click(D, 'st:g:2'); else if (st === 'age') await text(D, '30');
  else if (st === 'quiz') { for (let i = 0; i < 6; i++) await click(D, 'st:q:0'); await click(D, 'st:nx'); }
  else if (st === 'intr') await click(D, 'st:ok'); else if (st === 'bseek') await click(D, 'st:k:0'); else await click(D, 'st:sk');
}
take(); await click(D, 'b:go'); c = take();
assert.equal((await db.get('SELECT COUNT(*) n FROM bqueue')).n, 1, 'D در صف');
await click(Cc, 'b:set'); take();
const steps2 = JSON.parse((await u(Cc)).sd).s; assert.ok(steps2.includes('bseek'));
await click(Cc, 'st:k:0'); take(); // پاسخ بی‌ربط به مرحله فعلی نباید کرش کند
await db.run('UPDATE profiles SET bseek=0 WHERE uid=:i', { ':i': Cc }); await setStateClear(Cc);
async function setStateClear(id) { await db.run("UPDATE users SET state='',sd='' WHERE id=:i", { ':i': id }); }
await click(Cc, 'b:go'); c = take();
assert.equal((await db.get('SELECT COUNT(*) n FROM sessions')).n, 2, 'C و D وصل شدند');
assert.equal((await db.get('SELECT COUNT(*) n FROM bqueue')).n, 0);
assert.ok(c.some(x => x.m === 'sendMessage' && /همدم پیدا شد/.test(x.p.text)));
await text(Cc, '🚩 گزارش'); take();
assert.equal((await db.get('SELECT COUNT(*) n FROM reports')).n, 1);
assert.equal((await db.get('SELECT COUNT(*) n FROM sessions')).n, 0);
ok('بنفیت: صف، تطبیق گرایش مشترک، چت، گزارش و بستن جلسه');

// ۵) نجوا
let iq = { id: 'iq1', from: { id: A, username: 'u101' }, query: '- راز بزرگ @u102' };
await M.onInline(iq); c = take();
const res = last(c, 'answerInlineQuery').p.results[0]; assert.match(res.title, /@u102/);
const tok = res.reply_markup.inline_keyboard[0][0].callback_data;
await M.onCallback({ id: 'w1', from: { id: 999, username: 'other' }, data: tok, inline_message_id: 'IM1' }); c = take();
assert.ok(c.some(x => x.m === 'answerCallbackQuery' && /برای شما نیست/.test(x.p.text)));
await M.onCallback({ id: 'w2', from: { id: Bb, username: 'U102' }, data: tok, inline_message_id: 'IM1' }); c = take();
assert.ok(c.some(x => x.m === 'answerCallbackQuery' && x.p.text === 'راز بزرگ' && x.p.show_alert));
assert.ok(c.some(x => x.m === 'editMessageText' && x.p.inline_message_id === 'IM1'));
assert.ok(c.some(x => x.m === 'sendMessage' && x.p.chat_id === A && /دیده شد/.test(x.p.text)));
await M.onInline({ id: 'iq2', from: { id: A, username: 'u101' }, query: 'متن دوم' }); c = take();
assert.match(last(c, 'answerInlineQuery').p.results[1].title, /@u102/, 'منوی مخاطبین قبلی');
ok('نجوا: ساخت نتیجه، رد غیرگیرنده، نمایش به گیرنده (با username)، اعلان دیده‌شدن، منوی مخاطبین');

// نجوا به یوزرنیم NFT/دوم: گیرنده با یوزرنیم اصلی دیگری کلیک می‌کند ولی getChat یوزرنیم فعال را نشان می‌دهد
await M.onInline({ id: 'iq3', from: { id: A, username: 'u101' }, query: '- راز NFT @nft_name' }); c = take();
const tok3 = last(c, 'answerInlineQuery').p.results[0].reply_markup.inline_keyboard[0][0].callback_data;
const baseApi = async (m, p) => { if (m === 'getMe') return { id: 555, username: 'anon_bot' }; if (m === 'copyMessage' || m.startsWith('send')) return { message_id: ++mid }; if (m === 'getChatMember') return { status: 'member' }; return true; };
setApi(async (m, p) => (m === 'getChat' && p.chat_id === Bb) ? { id: Bb, type: 'private', username: 'main_name', active_usernames: ['main_name', 'NFT_Name'] } : baseApi(m, p));
await M.onCallback({ id: 'w3', from: { id: Bb, username: 'main_name' }, data: tok3, inline_message_id: 'IM3' }); c = take();
assert.ok(c.some(x => x.m === 'answerCallbackQuery' && x.p.text === 'راز NFT'), 'گیرندهٔ یوزرنیم NFT باید بتواند باز کند');
setApi(baseApi);
ok('نجوا: یوزرنیم NFT/دوم تشخیص داده می‌شود');

// نجوا با ریپلای در گروه
await M.onMessage({ message_id: 77, from: { id: A, username: 'u101' }, chat: { id: -100500, type: 'supergroup' }, text: 'نجوا راز ریپلای', reply_to_message: { message_id: 70, from: { id: Bb, username: 'U102' } } }); c = take();
assert.ok(c.some(x => x.m === 'deleteMessage' && x.p.message_id === 77), 'پیام اصلی پاک می‌شود');
const wm = last(c, 'sendMessage'); assert.equal(wm.p.reply_to_message_id, 70); const tokR = wm.p.reply_markup.inline_keyboard[0][0].callback_data;
await M.onCallback({ id: 'w9', from: { id: 999, username: 'other' }, data: tokR }); c = take();
assert.ok(c.some(x => x.m === 'answerCallbackQuery' && /برای شما نیست/.test(x.p.text)));
await M.onCallback({ id: 'w10', from: { id: Bb, username: 'U102' }, data: tokR }); c = take();
assert.ok(c.some(x => x.m === 'answerCallbackQuery' && x.p.text === 'راز ریپلای'));
ok('نجوا با ریپلای در گروه');

// «ارسال با ریپلای» از اینلاین: نتیجهٔ اول، بعد گره‌خوردن به صاحب پیامِ ریپلای‌شده
await M.onInline({ id: 'iq4', from: { id: A, username: 'u101' }, query: '- راز ریپلایی' }); c = take();
const rr = last(c, 'answerInlineQuery').p.results[0]; assert.ok(/ارسال با ریپلای/.test(rr.title));
const tokP = rr.reply_markup.inline_keyboard[0][0].callback_data;
await M.onMessage({ message_id: 90, via_bot: { id: 555, username: 'anon_bot' }, from: { id: A, username: 'u101' }, chat: { id: -100500, type: 'supergroup' }, reply_markup: { inline_keyboard: [[{ text: '👁', callback_data: tokP }]] }, reply_to_message: { message_id: 80, from: { id: Bb, username: 'U102' } } }); take();
await M.onCallback({ id: 'w11', from: { id: 999, username: 'x' }, data: tokP }); c = take();
assert.ok(c.some(x => x.m === 'answerCallbackQuery' && /برای شما نیست/.test(x.p.text)));
await M.onCallback({ id: 'w12', from: { id: Bb, username: 'U102' }, data: tokP }); c = take();
assert.ok(c.some(x => x.m === 'answerCallbackQuery' && x.p.text === 'راز ریپلایی'));
ok('نجوا: ارسال با ریپلای (اینلاین)');
const WP = (await import('../bots/anon/tgcloud/lib/whisper.js')).parse;
assert.deepEqual(WP('- سلام دنیا 123456'), ['سلام دنیا', ['id', 123456]]); assert.deepEqual(WP('فقط متن'), ['فقط متن', null]);
ok('پارس فرمت نجوا');

// ۶) خرید: استارز و TON
await db.run("UPDATE users SET bal=0 WHERE id=:i", { ':i': Cc });
await click(Cc, 's:st:50'); c = take(); const inv = last(c, 'sendInvoice'); assert.equal(inv.p.prices[0].amount, 100); assert.equal(inv.p.currency, 'XTR');
await M.onPreCheckout({ id: 'pc1', invoice_payload: 'h:50' }); assert.equal(last(take(), 'answerPreCheckoutQuery').p.ok, true);
const paidMsg = msg(Cc, { successful_payment: { invoice_payload: 'h:50', total_amount: 100, telegram_payment_charge_id: 'CH1' } });
await M.onMessage(paidMsg); await M.onMessage(paidMsg); take();
assert.equal((await u(Cc)).bal, 50, 'پرداخت تکراری یک‌بار اثر کرد');
await text(OWNER, '/start'); take();
await click(OWNER, 'p:pk:w'); await text(OWNER, 'UQTESTADDR'); take();
await click(Cc, 's:t:10'); c = take(); const tonMsg = last(c, 'editMessageText').p.text;
const memo = /<code>(H[0-9A-F]{8})<\/code>/.exec(tonMsg)[1]; const amt = /<code>([0-9.]+)<\/code> TON/.exec(tonMsg)[1];
const pay = await db.get('SELECT * FROM pays WHERE ref=:r', { ':r': memo }); assert.equal(pay.coins, 10);
setFetch(async () => ({ json: async () => ({ ok: true, result: [
  { transaction_id: { hash: 'h-under' }, in_msg: { source: 'EQ1', value: '1000', message: memo } },
  { transaction_id: { hash: 'h-stray' }, in_msg: { source: 'EQ2', value: '5000000', message: 'nomemo' } },
  { transaction_id: { hash: 'h-ok' }, in_msg: { source: 'EQ3', value: String(Math.round(parseFloat(amt) * 1e9)), message: memo } }] }) }));
await db.run("DELETE FROM settings WHERE key='_ton_poll_at'");
await click(Cc, 's:ck:' + pay.id); c = take();
assert.equal((await u(Cc)).bal, 60); assert.equal((await db.get('SELECT status FROM pays WHERE id=:i', { ':i': pay.id })).status, 1);
assert.equal((await db.get('SELECT COUNT(*) n FROM unmatched')).n, 2, 'کم‌پرداخت + بی‌ممو ثبت شد');
await db.run("DELETE FROM settings WHERE key='_ton_poll_at'"); await click(Cc, 's:ck:' + pay.id); take();
assert.equal((await u(Cc)).bal, 60, 'شارژ دوباره انجام نشد');
ok('خرید: فاکتور استارز، تأیید، idempotent؛ TON با ممو/کم‌پرداخت/بی‌ممو و بدون شارژ مضاعف');

// ۷) قیمت‌گذاری و کسر هزینه
await click(OWNER, 'p:pr:e:pr_link'); await text(OWNER, '3'); take();
assert.equal(await (await import('../bots/anon/tgcloud/lib/core.js')).Si('pr_link'), 3);
await db.run("UPDATE users SET bal=2 WHERE id=:i", { ':i': Cc });
const uD = await u(D); await text(Cc, '/start l_' + uD.code); take(); await text(Cc, 'hi'); c = take();
assert.ok(c.some(x => x.m === 'sendMessage' && /موجودی ♥️ کافی نیست/.test(x.p.text)) && !c.some(x => x.m === 'copyMessage'));
await db.run("UPDATE users SET bal=5 WHERE id=:i", { ':i': Cc }); await text(Cc, 'hi'); take(); await text(Cc, 'hi2'); take();
assert.equal((await u(Cc)).bal, 2, 'فقط یک‌بار ۳ کسر شد');
ok('قیمت‌گذاری پنل، ممانعت با موجودی کم، کسر یک‌بارهٔ هزینه');

// ۸) پنل: بن، همگانی، ادمین
await click(OWNER, 'p:us:b:' + Cc); take(); assert.equal((await u(Cc)).banned, 1);
await text(Cc, '/start'); c = take(); assert.equal(c.length, 0, 'کاربر بن‌شده پاسخی نمی‌گیرد');
await click(OWNER, 'p:us:u:' + Cc); take();
await click(OWNER, 'p:bc'); await M.onMessage(msg(OWNER, { text: 'اطلاعیه' })); c = take();
const go = last(c, 'sendMessage').p.reply_markup.inline_keyboard[0][0].callback_data; await click(OWNER, go); c = take();
assert.ok(c.filter(x => x.m === 'copyMessage').length >= 5); assert.ok(c.some(x => x.m === 'sendMessage' && /ارسال همگانی تمام شد/.test(x.p.text)));
await click(OWNER, 'p:ad:a'); await text(OWNER, '777'); assert.ok(await db.get('SELECT 1 FROM admins WHERE id=777')); take();
await click(777, 'p:st'); c = take(); assert.match(last(c, 'editMessageText').p.text, /آمار ربات/);
await click(A, 'p:st'); c = take(); assert.ok(!c.some(x => x.m === 'editMessageText'), 'کاربر عادی به پنل دسترسی ندارد');
ok('پنل: بن/رفع بن، پیام همگانی، افزودن ادمین، آمار، رد دسترسی کاربر عادی');
// متن خوشامد لینک و مدیریت بلاک‌ها
{
  const G = 7781, V = 9301; await text(G, '/start'); await text(V, '/start'); take(); const uG = await u(G);
  await click(G, 'm:gr'); take(); await text(G, 'سلام! بی‌پروا بنویس'); take();
  await text(V, '/start l_' + uG.code); c = take(); assert.ok(c.some(x => /بی‌پروا بنویس/.test(x.p.text || '')), 'خوشامد لینک نمایش داده شد');
  await core.run('INSERT INTO blocks(k,owner,target) VALUES(:k,:o,:t)', { k: `${G}:${V}`, o: G, t: V });
  await click(G, 'm:ub'); c = take(); const kb_ = JSON.stringify(last(c, 'editMessageText').p.reply_markup); assert.match(kb_, /m:uu:/);
  await click(G, 'm:ua'); take(); assert.equal(Number((await core.get('SELECT COUNT(*) AS n FROM blocks WHERE owner=:o', { o: G })).n), 0);
  ok('متن خوشامد لینک؛ لیست و آزادسازی بلاک‌ها');
}
console.log(`\n${pass} آزمون چت ناشناس سبز`);
