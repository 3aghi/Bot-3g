// آزمون «دستیار» (tgcloud/lib/sb/assist.js): دستور داخل چت، اشاره وسط چت، مدیریت گفتگو، مشورهٔ کانال، پیوی ربات، حافظه.
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const { openDb, setApi, calls } = await import('./mock-sdk.mjs');
const path = '/tmp/claude-0/-home-claude/8d25287e-fb4b-5db6-8b6d-1e75cd7d6eed/scratchpad/sbas.db';
for (const x of ['', '-wal', '-shm']) if (existsSync(path + x)) rmSync(path + x);
const conn = openDb(path);
setApi(async (m, p) => (m === 'getBusinessConnection' ? { id: 'c1', user: { id: 500 }, is_enabled: true, rights: { can_reply: true } }
  : m === 'getChat' ? (p.chat_id === '@mychan' ? { id: -1001, type: 'channel', title: 'کانال من', username: 'mychan', description: 'آموزش پایتون' } : (() => { throw new Error('chat not found'); })())
  : { message_id: 1 }));
let replies = []; globalThis.__sbAiStub = async req => { const r = replies.shift(); if (r === undefined) throw new Error('no stub'); return typeof r === 'function' ? r(req) : r; };
conn.exec("INSERT OR REPLACE INTO mk_settings(key,value) VALUES('ai_on','1'),('ai_self_on','1'),('ai_key','k')");
const E = await import('../tgcloud/lib/sb/engine.js');
const P = await import('../tgcloud/lib/sb/plus.js');
const A = await import('../tgcloud/lib/sb/assist.js');
const USER = 500, FRIEND = 601;
await E.onBusinessConnection({ id: 'c1', user: { id: USER, first_name: 'علی' }, user_chat_id: USER, is_enabled: true, rights: { can_reply: true } });
await E.sbDeliver({ uid: USER, tier: 'pro', days: 30 });
const biz = () => calls.filter(c => c.m === 'sendMessage' && c.p.business_connection_id).map(c => c.p);
const pm = () => calls.filter(c => c.m === 'sendMessage' && c.p.chat_id === USER && !c.p.business_connection_id).map(c => c.p.text);
const inc = (text, id = 10) => P.plusBusinessMessage({ business_connection_id: 'c1', message_id: id, chat: { id: FRIEND, type: 'private', first_name: 'رضا' }, from: { id: FRIEND, first_name: 'رضا' }, text });
const out = (text, id = 77) => P.plusBusinessMessage({ business_connection_id: 'c1', message_id: id, chat: { id: FRIEND, type: 'private' }, from: { id: USER }, text });
const cb = data => P.plusCallback({ id: 'q', from: { id: USER }, data, message: { chat: { id: USER }, message_id: 3 } });

await inc('سلام، پیشنهاد قیمت داری؟', 9);
// خاموش: «دستیار» اثری ندارد
assert.equal(await out('دستیار جواب بده'), false);
await cb('sx:as'); assert.equal(await A.asOn(USER), true);

// ۱) دستور داخل چت: ارسال مستقیم + حذف دستور + گزارش به پیوی
replies = [JSON.stringify({ say: 'باشه', send: { to: 'رضا', text: 'قیمت ۱۰۰ تومنه' }, note: 'رضا مشتری است' })];
assert.equal(await out('دستیار جواب رضا رو بده'), true);
assert.ok(calls.some(c => c.m === 'deleteBusinessMessages'));
assert.match(biz().at(-1).text, /قیمت ۱۰۰ تومنه[\s\S]*پاسخ هوشمند/); assert.equal(biz().at(-1).chat_id, FRIEND);
assert.match(pm().at(-1), /دستیار[\s\S]*باشه[\s\S]*یادم موند/);
assert.equal(conn.prepare('SELECT COUNT(*) n FROM sb_facts').get().n, 1);

// ۲) مشورهٔ کانال: اول می‌پرسد، بعد با لینک
replies = [JSON.stringify({ say: 'کدوم کانال؟', channel: { ref: '' } })];
await out('دستیار به نظرت پست جدید کانالم چی بذارم');
assert.match(pm().at(-1), /کدام کانال/);
conn.exec(`INSERT INTO sb_posts(chat,mid,text,ts) VALUES(-1001,1,'آموزش حلقه‌ها',1)`);
replies = [JSON.stringify({ say: 'الان نگاه می‌کنم', channel: { ref: 'https://t.me/mychan' } }), (req) => { assert.match(req.messages[0].text, /آموزش حلقه‌ها/); return 'ایده: تابع‌ها'; }];
await out('دستیار https://t.me/mychan');
assert.match(pm().at(-1), /کانال من[\s\S]*ایده: تابع‌ها/);
assert.equal(conn.prepare('SELECT COUNT(*) n FROM sb_chans').get().n, 1);

// ۳) مدیریت گفتگو با دستیار
replies = [JSON.stringify({ say: 'شب‌بخیر', manage: { to: 'رضا', hours: 8, text: 'مؤدب باش' } })];
await out('دستیار من میرم بخوابم مدیریت رضا با تو');
const n0 = biz().length; replies = ['فعلاً خوابه، بعداً جواب می‌ده'];
assert.equal(await inc('هستی؟', 20), true);
assert.match(biz().at(-1).text, /فعلاً خوابه[\s\S]*پاسخ هوشمند/); assert.equal(biz().length, n0 + 1);
replies = [JSON.stringify({ say: 'تمام', manage: { to: 'رضا', hours: 0 } })]; await out('دستیار برگشتم، تمومش کن');
assert.equal(await inc('باز هم؟', 21), false);

// ۴) اشاره وسط چت
replies = [JSON.stringify({ addressed: true, reply: 'اینجام!' })];
assert.equal(await out('هوش مصنوعی تو چی فکر می‌کنی؟'), false);
assert.match(biz().at(-1).text, /اینجام![\s\S]*پاسخ هوشمند/);
replies = [JSON.stringify({ addressed: false, reply: '' })]; const n1 = biz().length;
await out('امروز درباره هوش مصنوعی خوندم'); assert.equal(biz().length, n1);

// ۵) پیوی ربات: با کلمهٔ دستیار + پیش‌نویس تأییدی؛ و جلسهٔ /friend
const pmMsg = text => ({ chat: { id: USER, type: 'private' }, from: { id: USER }, text });
replies = [JSON.stringify({ say: 'پیش‌نویس', send: { to: 'رضا', text: 'سلام دوباره' } })];
assert.equal(await P.plusMessage(pmMsg('دستیار به رضا سلام بگو')), true);
assert.ok(calls.filter(c => c.m === 'sendMessage').at(-1).p.reply_markup.inline_keyboard[0][0].callback_data === 's:aiy');
const { aiFriendOn } = await import('../tgcloud/lib/sb/ai_self.js'); await aiFriendOn(USER, true);
replies = [JSON.stringify({ say: 'گپ دوستانه' })]; assert.equal(await P.plusMessage(pmMsg('چطوری؟')), true);
assert.equal(await P.plusMessage(pmMsg('خروج')), true); assert.equal(await P.plusMessage(pmMsg('چطوری؟')), false);

// ۶) حافظه: همهٔ پیام‌ها ثبت و بدون هرس برای مالک
assert.ok(conn.prepare('SELECT COUNT(*) n FROM sb_mem WHERE uid=500').get().n >= 5);
assert.match(await A.memConvo(USER, FRIEND), /او: سلام، پیشنهاد قیمت/);
console.log('test_sb_assist OK');

// ───── نام‌ها و فونت‌ها، یوزرنیم، پنل، وضعیت کنار اسم ─────
{
  assert.equal(A.norm('𝗠𝗮𝗷𝗲𝗱'), 'majed'); assert.equal(A.norm('ᴍᴀᴊᴇᴅ'), 'majed'); assert.equal(A.norm('Ⓜⓐⓙⓔⓓ'), 'majed');
  assert.equal(A.skeleton('ماجد'), A.skeleton('Majed')); assert.equal(A.skeleton('ماجد'), A.skeleton('𝗠𝗮𝗷𝗶𝗱')); assert.equal(A.skeleton('محمد'), A.skeleton('Mohammad'));
  conn.exec(`INSERT INTO sb_peers(k,uid,chat,name,first_ts,last_ts,n) VALUES('500:9000000',500,9000000,'𝗠𝗮𝗷𝗲𝗱',1,${Math.floor(Date.now() / 1000)},3)`);
  assert.equal((await A.findPeer(USER, 'ماجد', 0)).chat, 9000000);
  assert.equal((await A.findPeer(USER, 'majed', 0)).chat, 9000000);
  assert.equal((await A.findPeer(USER, '9000000', 0)).chat, 9000000);
  // یوزرنیم: از دیتابیس (ثبت‌شده هنگام پیام) و از getChat (ناشناخته)
  await P.plusBusinessMessage({ business_connection_id: 'c1', message_id: 40, chat: { id: 90000000001, type: 'private', first_name: 'دفح', username: 'dofh' }, from: { id: 90000000001, first_name: 'دفح', username: 'dofh' }, text: 'سلام' });
  assert.equal((await A.findPeer(USER, '@dofh', 0)).chat, 90000000001);
  assert.equal((await A.findPeer(USER, 'https://t.me/mychan', 0)).kind, 'group');
  // دستور در پیوی ربات: «به ماجد پیام بده» با نام فارسی ← مخاطب با فونت لاتین
  replies = [JSON.stringify({ say: 'ok', send: { to: 'ماجد', text: 'سلام ماجد' } })];
  await P.plusMessage(pmMsg('دستیار به ماجد پیام بده'));
  assert.equal((await (await import('../tgcloud/lib/sb/kit.js')).kvGet(`aipend:${USER}`)).id, 9000000);
  // ارسال مستقیم به @یوزرنیم داخل چت
  replies = [JSON.stringify({ say: 'ok', send: { to: '@dofh', text: 'سلام' } })];
  await out('دستیار به @dofh پیام بده'); assert.equal(biz().at(-1).chat_id, 90000000001);
  // گروه/کانال: صادقانه رد می‌شود
  replies = [JSON.stringify({ say: 'ok', send: { to: '@mychan', text: 'x' } })];
  await out('دستیار به @mychan بنویس'); assert.match(pm().at(-1), /گروه یا کانال/);

  // «پنل» داخل چت اکانت → حذف پیام و باز شدن پنل در پیوی
  const nb = calls.length; assert.equal(await out('پنل'), true);
  assert.ok(calls.slice(nb).some(c => c.m === 'deleteBusinessMessages')); assert.match(biz().at(-1).text, /پنل سلف/); assert.ok(biz().at(-1).reply_markup.inline_keyboard.flat().some(b => b.callback_data === 'sx:t:enabled'));

}

// ── ارسال انبوه با دستور هوش مصنوعی: پیش‌نمایش + تأیید + فقط ۲۴ ساعت اخیر ──
{
  const t = Math.floor(Date.now() / 1000);
  for (let i = 0; i < 4; i++) conn.exec(`INSERT OR REPLACE INTO sb_peers(k,uid,chat,name,first_ts,last_ts,n) VALUES('500:${9100 + i}',500,${9100 + i},'${['علی', 'مریم', 'رضا۲', 'سارا'][i]}',1,${t},1)`);
  conn.exec(`INSERT OR REPLACE INTO sb_peers(k,uid,chat,name,first_ts,last_ts,n) VALUES('500:9199',500,9199,'قدیمی',1,${t - 3 * 86400},1)`);
  replies = [JSON.stringify({ say: 'باشه', broadcast: { who: 'همه', limit: 3, text: 'سلام به همه', post: 'https://t.me/mychan/1' } })];
  await out('دستیار این پست رو برای ۳ نفر بفرست', 120);
  const draft = calls.filter(c => c.m === 'sendMessage' && c.p.chat_id === USER && /ارسال گروهی/.test(c.p.text)).at(-1).p;
  assert.match(draft.text, /۳ نفر/); assert.match(draft.text, /t\.me\/mychan\/1/);
  const nb2 = biz().length; await cb('sx:bc:n'); assert.equal(biz().length, nb2); // لغو: چیزی نرفت
  replies = [JSON.stringify({ say: 'باشه', broadcast: { who: 'پسرها', text: 'سلام', post: null } }), JSON.stringify({ idx: [0, 2] })];
  await out('دستیار به پسرها سلام بگو', 121);
  assert.match(calls.filter(c => c.m === 'sendMessage' && c.p.chat_id === USER && /ارسال گروهی/.test(c.p.text)).at(-1).p.text, /حدس/);
  await cb('sx:bc:y'); const sent = biz().slice(nb2); assert.equal(sent.length, 2); assert.ok(sent.every(m => m.text === 'سلام')); assert.ok(!sent.some(m => m.chat_id === 9199));
  assert.match(pm().at(-1), /ارسال گروهی تمام شد/);
  replies = [JSON.stringify({ say: 'باشه', broadcast: { who: 'همه', text: '', post: 'https://t.me/nochan_zz/55' } })];
  await out('دستیار پست رو بفرست', 122); // پستی پیدا نشد (کانال ناشناس) → مثل لینک خالی عمل نکند
}
console.log('names/panel/status OK');
