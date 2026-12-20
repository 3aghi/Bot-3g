// آزمون ربات آپلودر روی SDK شبیه‌ساز (کل جریان: ساخت لینک، جوین اجباری، کپچا، ارسال، حذف خودکار، مجوزها).
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const { openDb, db, calls, setApi } = await import('./mock-sdk.mjs');
const ddl = [
  `CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  `CREATE TABLE invites(invitee INTEGER PRIMARY KEY, inviter INTEGER NOT NULL, code TEXT NOT NULL, ts INTEGER NOT NULL)`,
  `CREATE TABLE kv(k TEXT PRIMARY KEY, v TEXT NOT NULL, until INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE admins(user_id INTEGER PRIMARY KEY, perms TEXT NOT NULL DEFAULT '', added_at INTEGER NOT NULL)`,
  `CREATE TABLE links(code TEXT PRIMARY KEY, creator_id INTEGER NOT NULL, created_at INTEGER NOT NULL, opens INTEGER NOT NULL DEFAULT 0, title TEXT NOT NULL DEFAULT '', paused INTEGER NOT NULL DEFAULT 0, pass TEXT NOT NULL DEFAULT '', expires_at INTEGER NOT NULL DEFAULT 0, max_opens INTEGER NOT NULL DEFAULT 0, protect INTEGER NOT NULL DEFAULT -1, autodel INTEGER NOT NULL DEFAULT -1, invites INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE opens_day(day TEXT PRIMARY KEY, n INTEGER NOT NULL DEFAULT 0, users INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE items(id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT NOT NULL, pos INTEGER NOT NULL, kind TEXT NOT NULL, file_id TEXT, body TEXT NOT NULL DEFAULT '', ents TEXT NOT NULL DEFAULT '[]')`,
  `CREATE TABLE draft_items(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, mid INTEGER NOT NULL, kind TEXT NOT NULL, file_id TEXT, body TEXT NOT NULL DEFAULT '', ents TEXT NOT NULL DEFAULT '[]', ts INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE users(user_id INTEGER PRIMARY KEY, first_seen INTEGER NOT NULL, captcha_ok INTEGER NOT NULL DEFAULT 0, deliveries INTEGER NOT NULL DEFAULT 0, banned INTEGER NOT NULL DEFAULT 0, last_seen INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE del_queue(id INTEGER PRIMARY KEY AUTOINCREMENT, chat_id INTEGER NOT NULL, message_id INTEGER NOT NULL, at INTEGER NOT NULL)`
];
const path = '/tmp/claude-0/-home-claude/bd378857-6767-51be-a188-7a68bfe98591/scratchpad/up.db';
for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s);
const conn = openDb(path, ddl);
// schema.js ↔ DDL
const S = await import('../bots/uploader/tgcloud/schema.js');
for (const t of Object.values(S)) assert.deepEqual([...t.cols].sort(), conn.prepare(`PRAGMA table_info(${t.__table})`).all().map(r => r.name).sort(), t.__table);
const U = await import('../bots/uploader/tgcloud/lib/up.js');
const { OWNER } = await import('../bots/uploader/tgcloud/lib/kit.js');
assert.equal(OWNER, 7535343420);
let pass = 0; const ok = n => { pass++; console.log('  ✓', n); };

let mid = 100, members = {}, failSend = false;
setApi(async (m, p) => {
  if (m === 'getMe') return { id: 555, username: 'up_bot' };
  if (m === 'getChatMember') { const s = members[`${p.chat_id}:${p.user_id}`]; if (s === undefined && p.user_id === 555) return { status: 'administrator' }; return { status: s || 'left' }; }
  if (m === 'getChat') return { id: -100123, title: 'کانال تست', username: 'chan' };
  if (m.startsWith('send')) { if (failSend) throw new Error('blocked'); return { message_id: ++mid }; }
  return true;
});
const take = () => calls.splice(0);
const msg = (uid, o) => ({ message_id: ++mid, from: { id: uid }, chat: { id: uid, type: 'private' }, ...o });
const cb = (uid, data) => ({ id: 'q' + (++mid), from: { id: uid }, data, message: { message_id: 7, chat: { id: uid } } });
const OWN = OWNER, USER = 42;

// ۱) پنل مالک
await U.onMessage(msg(OWN, { text: '/start' }));
let c = take(); assert.match(c.find(x => x.m === 'sendMessage').p.text, /پنل آپلودر/);
ok('/start مالک پنل را نشان می‌دهد');
// ۲) پیش‌نویس: ۳ پیام (آلبوم شبیه‌سازی) و ساخت لینک
await U.onMessage(msg(OWN, { video: { file_id: 'VID1' }, caption: 'سلام **تست**', caption_entities: [{ type: 'bold', offset: 5, length: 4 }] }));
await U.onMessage(msg(OWN, { text: 'متن دوم' }));
await U.onMessage(msg(OWN, { sticker: { file_id: 'STK' } }));
await U.onMessage(msg(OWN, { location: {} }));
c = take(); assert.ok(c.some(x => x.m === 'sendMessage' && /پشتیبانی نمی/.test(x.p.text)));
assert.equal((await db.get('SELECT COUNT(*) n FROM draft_items')).n, 3);
assert.ok(c.some(x => x.m === 'editMessageText' && /<b>3<\/b>/.test(x.p.text)), 'وضعیت پیش‌نویس ویرایش شد');
await U.onCallback(cb(OWN, 'mk'));
c = take(); const done = c.find(x => x.m === 'editMessageText'); assert.match(done.p.text, /t\.me\/up_bot\?start=([A-Za-z0-9]{8})/);
const code = /start=([A-Za-z0-9]{8})/.exec(done.p.text)[1];
assert.equal((await db.get('SELECT COUNT(*) n FROM items WHERE code=:c', { ':c': code })).n, 3);
assert.equal((await db.get('SELECT COUNT(*) n FROM draft_items')).n, 0);
ok('ساخت لینک با ۳ آیتم، پیش‌نویس پاک شد');
// ۳) کاربر عادی لینک را می‌گیرد؛ entities و protect درست می‌رود
await U.onMessage(msg(USER, { text: '/start ' + code }));
c = take();
const vid = c.find(x => x.m === 'sendVideo'); assert.equal(vid.p.video, 'VID1'); assert.deepEqual(vid.p.caption_entities, [{ type: 'bold', offset: 5, length: 4 }]);
assert.ok(c.some(x => x.m === 'sendSticker') && c.some(x => x.m === 'sendMessage' && x.p.text === 'متن دوم'));
assert.equal((await db.get('SELECT opens FROM links WHERE code=:c', { ':c': code })).opens, 1);
ok('دریافت لینک: ترتیب/کپشن/entities درست و شمارندهٔ بازدید');
// ۴) جوین اجباری + کپچا + protect + autodel
await U.onCallback(cb(OWN, 'cf:t:captcha')); await U.onCallback(cb(OWN, 'cf:t:protect')); await U.onCallback(cb(OWN, 'cf:ad:30'));
await U.onMessage(msg(OWN, { forward_origin: { chat: { id: -100123, title: 'کانال تست', username: 'chan' } }, text: 'x' })); // بدون حالت ورودی: متن عادی → پیش‌نویس
await db.run('DELETE FROM draft_items'); take();
await U.onCallback(cb(OWN, 'cf:in:fj')); take();
await U.onMessage(msg(OWN, { text: '@chan' })); c = take();
assert.ok(c.some(x => x.m === 'sendMessage' && /کانال اضافه شد/.test(x.p.text)));
await U.onMessage(msg(USER, { text: '/start ' + code })); c = take();
assert.ok(c.find(x => x.m === 'sendMessage').p.text.includes('عضویت لازم است'));
members['-100123:42'] = 'member';
await U.onCallback(cb(USER, 'chk:' + code)); c = take();
const capMsg = c.find(x => x.m === 'editMessageText'); assert.match(capMsg.p.text, /تأیید انسان/);
const [, a, b] = /(\d+) \+ (\d+)/.exec(capMsg.p.text);
const wrong = capMsg.p.reply_markup.inline_keyboard[0].find(x => +x.text !== +a + +b);
await U.onCallback(cb(USER, wrong.callback_data)); c = take(); assert.ok(c.some(x => x.m === 'answerCallbackQuery' && x.p.show_alert));
// پاسخ غلط پاسخ را سوزاند و کپچای جدید ساخت
const cap2 = c.find(x => x.m === 'editMessageText'); const [, a2, b2] = /(\d+) \+ (\d+)/.exec(cap2.p.text);
await U.onCallback(cb(USER, `cap:${code}:${+a2 + +b2}`)); c = take();
const v = c.find(x => x.m === 'sendVideo'); assert.equal(v.p.protect_content, true);
assert.ok(c.some(x => x.m === 'sendMessage' && /پس از <b>30 ثانیه.*فور بزن برای دوستانت/.test(x.p.text)));
assert.equal((await db.get('SELECT COUNT(*) n FROM del_queue')).n, 4);
ok('جوین اجباری ← کپچا (غلط/درست) ← ارسال با protect و ثبت صف حذف');
// ۵) حذف خودکار با sweep
await db.run('UPDATE settings SET value=0 WHERE key=:k', { ':k': '_sweep_at' });
await db.run('UPDATE del_queue SET at=1');
await U.onMessage(msg(USER, { text: 'hi' })); c = take();
assert.equal(c.filter(x => x.m === 'deleteMessage').length, 4);
assert.equal((await db.get('SELECT COUNT(*) n FROM del_queue')).n, 0);
ok('حذف خودکار: ۴ پیام با تعامل بعدی پاک شد');
// ۶) مجوزها: کاربر عادی/ادمین
await U.onCallback(cb(USER, 'cf')); c = take(); assert.ok(c.some(x => x.m === 'answerCallbackQuery' && /دسترسی/.test(x.p.text)));
await U.onCallback(cb(OWN, 'am:add')); await U.onMessage(msg(OWN, { text: '900' })); take();
const ap = await U.adminPerms(900); assert.deepEqual([...ap].sort(), ['links', 'up']);
await U.onCallback(cb(OWN, 'am:p:900:cfg')); assert.ok((await U.adminPerms(900)).has('cfg'));
await U.onCallback(cb(900, 'st')); c = take(); assert.ok(c.some(x => x.m === 'answerCallbackQuery' && /دسترسی/.test(x.p.text)));
await U.onCallback(cb(900, 'cf:t:captcha')); assert.equal((await db.get("SELECT value FROM settings WHERE key='captcha'")).value, '0');
await U.onCallback(cb(OWN, 'am:rm:900')); assert.equal(await U.adminPerms(900), null);
ok('ادمین: افزودن، تغییر مجوز، رد دسترسی بی‌مجوز، حذف');
// ۷) فهرست و حذف لینک، آمار
await U.onCallback(cb(OWN, 'ln:0')); c = take(); assert.match(c[c.length - 1].p.text, new RegExp(code));
await U.onCallback(cb(OWN, 'ld:' + code)); take();
assert.equal((await db.get('SELECT COUNT(*) n FROM items')).n, 0);
await U.onMessage(msg(USER, { text: '/start ' + code })); c = take(); assert.ok(c.some(x => /معتبر نیست/.test(x.p.text || '')));
await U.onCallback(cb(OWN, 'st')); c = take(); assert.match(c[c.length - 1].p.text, /کاربران/);
ok('فهرست/حذف لینک، لینک حذف‌شده پیام خطا می‌دهد، آمار');
// ۸) ربات مسدودکننده: ارسال شکست‌خورده نباید کرش کند
failSend = true; await U.onMessage(msg(OWN, { text: '/start' })); failSend = false; take();
ok('خطای ارسال تلگرام باعث کرش نمی‌شود');
// ۹) امکانات جدید لینک: رمز، سقف، انقضا، توقف، مسدودی، افزودن آیتم، ارسال همگانی
{
  await db.run("DELETE FROM settings WHERE key IN ('captcha','fj','autodel','protect')");
  await db.run("INSERT INTO links(code,creator_id,created_at) VALUES('XTRA0001',:o,1)", { ':o': OWN });
  await db.run("INSERT INTO items(code,pos,kind,body) VALUES('XTRA0001',0,'text','سلام لینک ویژه')");
  const open_ = async uid => { take(); await U.onMessage(msg(uid, { text: '/start XTRA0001' })); return take(); };
  const got = c => c.some(x => x.m === 'sendMessage' && x.p.text === 'سلام لینک ویژه');
  assert.ok(got(await open_(61)));
  await U.onCallback(cb(OWN, 'lp:XTRA0001')); assert.ok(!got(await open_(62))); // متوقف
  await U.onCallback(cb(OWN, 'lp:XTRA0001'));
  await U.onCallback(cb(OWN, 'lm:XTRA0001:10')); await db.run("UPDATE links SET opens=10 WHERE code='XTRA0001'"); assert.ok(!got(await open_(63)));
  await U.onCallback(cb(OWN, 'lm:XTRA0001:0'));
  await db.run("UPDATE links SET expires_at=1 WHERE code='XTRA0001'"); assert.ok(!got(await open_(64)));
  await U.onCallback(cb(OWN, 'le:XTRA0001:0')); assert.ok(got(await open_(65)));
  await U.onCallback(cb(OWN, 'lw:XTRA0001')); await U.onMessage(msg(OWN, { text: 'sesame' })); take();
  let c2 = await open_(66); assert.ok(!got(c2) && c2.some(x => /رمز/.test(x.p.text || '')));
  await U.onMessage(msg(66, { text: 'bad' })); c2 = take(); assert.ok(c2.some(x => /اشتباه/.test(x.p.text || '')));
  await U.onMessage(msg(66, { text: 'sesame' })); assert.ok(got(take()));
  await U.onMessage(msg(OWN, { text: '/ban 67' })); take(); assert.ok(!got(await open_(67)));
  await U.onMessage(msg(OWN, { text: '/unban 67' })); take();
  await U.onCallback(cb(OWN, 'lx:XTRA0001')); await U.onMessage(msg(OWN, { text: 'آیتم دوم' })); await U.onCallback(cb(OWN, 'mk')); take();
  assert.equal((await db.get("SELECT COUNT(*) n FROM items WHERE code='XTRA0001'")).n, 2);
  await U.onCallback(cb(OWN, 'cf:in:bcast')); await U.onMessage(msg(OWN, { text: 'اطلاعیه' })); c2 = take();
  assert.ok(c2.some(x => x.m === 'copyMessage') && c2.some(x => /ارسال همگانی تمام شد/.test(x.p.text || '')));
  ok('لینک: رمز، سقف، انقضا، توقف، مسدودی، افزودن آیتم و ارسال همگانی');
}
// ۱۰) جوین اجباری و تبلیغ مادر (آپلودر رایگان) کنار جوین اجباری خود مالک
{
  await db.run("UPDATE links SET pass='' WHERE code='XTRA0001'");
  globalThis.__saghiGj = async uid => (uid === 71 ? [{ title: 'کانال مادر', url: 'https://t.me/mother' }] : []);
  globalThis.__saghiAd = async () => ({ text: 'تبلیغ مادر', btn: 'برو', url: 'https://t.me/ad' });
  take(); await U.onMessage(msg(71, { text: '/start XTRA0001' })); let c3 = take();
  assert.ok(c3.some(x => x.m === 'sendMessage' && JSON.stringify(x.p.reply_markup || '').includes('https://t.me/mother')), 'جوین مادر');
  assert.ok(!c3.some(x => x.p?.text === 'سلام لینک ویژه'));
  await U.onMessage(msg(72, { text: '/start XTRA0001' })); c3 = take();
  assert.ok(c3.some(x => x.p?.text === 'سلام لینک ویژه') && c3.some(x => x.p?.text === 'تبلیغ مادر'), 'تحویل + تبلیغ مادر');
  delete globalThis.__saghiGj; delete globalThis.__saghiAd; ok('جوین/تبلیغ مادر روی آپلودر رایگان');
}
{
  // کانال منبع + متن تایمر
  await db.run("INSERT OR REPLACE INTO settings(key,value) VALUES('autodel','30')");
  await U.onCallback(cb(OWN, 'cf:in:src_ch')); take(); await U.onMessage(msg(OWN, { text: 'bad' })); assert.ok(take().some(x => /@username/.test(x.p.text || '')));
  await U.onMessage(msg(OWN, { text: '@chan' })); assert.ok(take().some(x => /کانال منبع ثبت شد/.test(x.p.text || '')));
  await U.onCallback(cb(OWN, 'cf:in:timer_txt')); take(); await U.onMessage(msg(OWN, { text: 'بفرست برای رفیقت' })); take();
  await db.run("INSERT INTO links(code,creator_id,created_at,autodel) VALUES('SRC00001',:o,1,-1)", { ':o': OWN });
  await db.run("INSERT INTO items(code,pos,kind,file_id,body) VALUES('SRC00001',0,'video','V9','کپشن')");
  await db.run("INSERT INTO items(code,pos,kind,file_id,body) VALUES('SRC00001',1,'sticker','S9','')");
  await U.onMessage(msg(73, { text: '/start SRC00001' })); const c4 = take();
  assert.equal(c4.find(x => x.m === 'sendVideo').p.caption, 'کپشن\n\nمنبع: @chan');
  assert.ok(c4.some(x => x.m === 'sendMessage' && /بفرست برای رفیقت/.test(x.p.text)));
  console.log('ok source+timer');
}
{
  // شرط دعوت
  await db.run("INSERT INTO links(code,creator_id,created_at,invites) VALUES('INV00001',:o,1,2)", { ':o': OWN });
  await db.run("INSERT INTO items(code,pos,kind,file_id,body) VALUES('INV00001',0,'video','V7','x')");
  take(); await U.onMessage(msg(181, { text: '/start INV00001' })); let c5 = take();
  assert.ok(c5.some(x => x.m === 'sendMessage' && /0\/2/.test(x.p.text)) && !c5.some(x => x.m === 'sendVideo'), 'بدون دعوت فایل داده نمی‌شود');
  await U.onMessage(msg(182, { text: '/start r181_INV00001' })); c5 = take();
  assert.ok(c5.some(x => x.m === 'sendMessage' && String(x.p.chat_id) === '181' && /1\/2/.test(x.p.text)), 'خبر دعوت به دعوت‌کننده');
  await U.onMessage(msg(182, { text: '/start r181_INV00001' })); take(); // دوباره: حساب نمی‌شود
  await U.onMessage(msg(181, { text: '/start r181_INV00001' })); take(); // خودش: حساب نمی‌شود
  await U.onMessage(msg(183, { text: '/start r181_INV00001' })); c5 = take();
  assert.ok(c5.some(x => String(x.p.chat_id) === '181' && /کامل شد/.test(x.p.text || '')));
  await U.onMessage(msg(181, { text: '/start INV00001' })); c5 = take();
  assert.ok(c5.some(x => x.m === 'sendVideo'), 'بعد از ۲ دعوت فایل می‌آید');
  // کسی که قبلاً استارت زده شمرده نمی‌شود
  await db.run("INSERT INTO links(code,creator_id,created_at,invites) VALUES('INV00002',:o,1,1)", { ':o': OWN });
  await db.run("INSERT INTO items(code,pos,kind,file_id,body) VALUES('INV00002',0,'video','V8','x')");
  await U.onMessage(msg(182, { text: '/start r184_INV00002' })); take();
  assert.equal((await db.get("SELECT COUNT(*) n FROM invites WHERE inviter=184")).n, 0);
  console.log('ok invite gate');
}
console.log(`\n${pass} آزمون آپلودر سبز`);
