// آزمون ربات مدیریت گروه روی SDK شبیه‌ساز.
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const { openDb, db, calls, setApi } = await import('./mock-sdk.mjs');
const S = await import('../bots/groupmgr/tgcloud/schema.js');
const ddl = Object.values(S).map(t => t.ddl());
const path = '/tmp/claude-0/-home-claude/bd378857-6767-51be-a188-7a68bfe98591/scratchpad/gm.db';
for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s);
const conn = openDb(path, ddl);
for (const t of Object.values(S)) assert.deepEqual([...t.cols].sort(), conn.prepare(`PRAGMA table_info(${t.__table})`).all().map(r => r.name).sort(), t.__table);
const M = await import('../bots/groupmgr/tgcloud/lib/gm_main.js');
const { OWNER } = await import('../bots/groupmgr/tgcloud/lib/kit.js');
let pass = 0; const ok = n => { pass++; console.log('  ✓', n); };

const G = -100123, ADM = 201, USR = 202, USR2 = 203, NEW = 204, BOT = 555;
let mid = 1000; const roles = { [ADM]: 'administrator', [OWNER]: 'creator', [USR]: 'member', [USR2]: 'member', [NEW]: 'member', [BOT]: 'administrator' };
const RIGHTS = { can_restrict_members: true, can_delete_messages: true, can_change_info: true, can_invite_users: true };
setApi(async (m, p) => {
  if (m === 'getMe') return { id: BOT, username: 'gm_bot' };
  if (m.startsWith('send') || m === 'copyMessage') return { message_id: ++mid };
  if (m === 'getChatMember') { const st = roles[p.user_id] || 'member'; return st === 'administrator' ? { status: st, user: { id: p.user_id }, ...RIGHTS } : { status: st, user: { id: p.user_id } }; }
  if (m === 'getChat') return { id: -100999, title: 'Chan', username: 'chan' };
  return true;
});
const take = () => calls.splice(0);
const chatO = { id: G, type: 'supergroup', title: 'گروه تست' };
const U = (id, n = 'U' + id) => ({ id, first_name: n, username: 'u' + id });
const gmsg = (uid, text, o = {}) => ({ message_id: ++mid, from: U(uid), chat: chatO, text, ...o });
const say = (uid, t, o) => M.onMessage(gmsg(uid, t, o));
const cb = (uid, data, mm = 77) => M.onCallback({ id: 'q' + (++mid), from: U(uid), data, message: { message_id: mm, chat: chatO } });
const has = (c, m, f = () => true) => c.some(x => x.m === m && f(x.p));
const gs = () => db.get('SELECT * FROM gs WHERE chat_id=:c', { ':c': G });

// ۱) گروه غیرفعال: دستور نادیده؛ فعال‌سازی توسط مالک
await say(ADM, 'بن', { reply_to_message: gmsg(USR, 'x') }); let c = take();
assert.ok(!has(c, 'banChatMember'));
await say(OWNER, 'اشتراک فعال 30'); c = take();
assert.equal((await db.get('SELECT state FROM groups WHERE chat_id=:c', { ':c': G })).state, 'ACTIVE'); ok('فعال‌سازی اشتراک توسط مالک');

// ۲) بن/سکوت/مدت/دلیل/دسترسی
await say(USR2, 'بن', { reply_to_message: gmsg(USR, 'x') }); c = take();
assert.ok(!has(c, 'banChatMember'), 'کاربر عادی نباید بن کند');
await say(ADM, 'سکوت 50\nتبلیغ', { reply_to_message: gmsg(USR, 'x') }); c = take();
const mu = c.find(x => x.m === 'restrictChatMember'); assert.ok(mu); assert.ok(Math.abs(mu.p.until_date - (Math.floor(Date.now() / 1000) + 3000)) < 10);
assert.equal((await db.get("SELECT reason FROM restr WHERE kind='mute' AND active=1")).reason, 'تبلیغ');
await say(ADM, 'حذف سکوت', { reply_to_message: gmsg(USR, 'x') }); c = take(); assert.ok(has(c, 'restrictChatMember'));
await say(ADM, 'بن', { reply_to_message: gmsg(USR, 'x') }); c = take(); assert.ok(has(c, 'banChatMember', p => p.user_id === USR));
await say(ADM, 'بن', { reply_to_message: gmsg(OWNER, 'x') }); c = take(); assert.ok(!has(c, 'banChatMember'), 'مالک ربات محافظت شده'); ok('بن/سکوت/مدت/دلیل/دسترسی');

// ۳) اخطار تا سقف
for (let i = 0; i < 3; i++) await say(ADM, 'اخطار', { reply_to_message: gmsg(USR2, 'x') });
c = take(); assert.ok(has(c, 'restrictChatMember', p => p.user_id === USR2), 'سکوت خودکار در ۳ اخطار');
await say(ADM, 'حذف اخطار', { reply_to_message: gmsg(USR2, 'x') }); await say(ADM, 'اخطارها', { reply_to_message: gmsg(USR2, 'x') }); c = take();
assert.match(c.filter(x => x.m === 'sendMessage').at(-1).p.text, /۲/); ok('اخطار و سقف و حذف اخطار');

// ۴) قفل لینک و ضد لینک
await say(ADM, 'قفل لینک'); take();
await say(USR2, 'ببین http://spam.ir', { message_id: 5000 }); c = take(); assert.ok(has(c, 'deleteMessage', p => p.message_id === 5000), 'لینک حذف شد');
await say(ADM, 'بازکردن لینک'); take();
await say(USR2, 'ببین http://spam.ir', { message_id: 5001 }); c = take(); assert.ok(!has(c, 'deleteMessage', p => p.message_id === 5001)); ok('قفل لینک');

// ۵) کلمه ممنوع
await say(ADM, 'کلمه ممنوع قمار'); take();
await say(USR2, 'بیا قمار کنیم', { message_id: 5002 }); c = take(); assert.ok(has(c, 'deleteMessage', p => p.message_id === 5002));
await say(ADM, 'حذف کلمه قمار'); take(); await say(USR2, 'بیا قمار کنیم', { message_id: 5003 }); c = take(); assert.ok(!has(c, 'deleteMessage', p => p.message_id === 5003)); ok('کلمه ممنوع');
await say(ADM, 'لینک مجاز good.com'); assert.ok(await db.get("SELECT 1 x FROM sec_lists WHERE list_name='link_whitelist' AND value='good.com'")); take();

// ۶) پنل: کلیک و دسترسی
await say(ADM, 'پنل'); c = take(); assert.ok(has(c, 'sendMessage', p => /پنل مدیریت/.test(p.text)));
await cb(USR2, 'g:t:maintenance_mode'); c = take(); assert.equal((await gs()).maintenance_mode, 0, 'عادی دسترسی ندارد');
await cb(ADM, 'g:t:admins_exempt'); assert.equal((await gs()).admins_exempt, 0); await cb(ADM, 'g:t:admins_exempt'); assert.equal((await gs()).admins_exempt, 1);
await cb(ADM, 'g:u:wm'); assert.notEqual((await gs()).warn_mute_threshold, 3); ok('پنل و دسترسی کلیک');

// ۷) کپچا و خوشامد
await say(ADM, 'تنظیم خوشامد سلام {name}'); await cb(ADM, 'g:j:cp'); take();
await M.onMessage({ message_id: ++mid, from: U(ADM), chat: chatO, new_chat_members: [U(NEW)] }); c = take();
assert.ok(has(c, 'restrictChatMember', p => p.user_id === NEW), 'تازه‌وارد موقت سکوت');
const cap = c.find(x => x.m === 'sendMessage' && x.p.reply_markup); const row = await db.get('SELECT * FROM captcha_pending WHERE user_id=:u', { ':u': NEW });
assert.ok(cap && row);
await cb(NEW, `g:cp:${NEW}:${row.answer + 100}`); assert.ok(await db.get('SELECT 1 x FROM captcha_pending WHERE user_id=:u', { ':u': NEW }), 'پاسخ غلط');
take(); await cb(NEW, `g:cp:${NEW}:${row.answer}`); c = take();
assert.ok(has(c, 'restrictChatMember', p => p.user_id === NEW) && has(c, 'sendMessage', p => /سلام/.test(p.text)), 'تأیید کپچا ⇒ آزاد + خوشامد'); ok('کپچا + خوشامد');

// ۸) انقضای کپچا (بدون cron)
await M.onMessage({ message_id: ++mid, from: U(ADM), chat: chatO, new_chat_members: [U(NEW + 1)] }); take();
await db.run('UPDATE captcha_pending SET until=1'); await db.run("DELETE FROM kv WHERE k LIKE 'cps:%'");
await say(USR2, 'سلام'); c = take(); assert.ok(has(c, 'banChatMember', p => p.user_id === NEW + 1)); ok('اخراج پس از مهلت کپچا'); await cb(ADM, 'g:j:cp'); take();

// ۹) جوین اجباری
await say(ADM, 'افزودن کانال @chan'); c = take(); assert.equal((await gs()).force_join_enabled, 1);
roles[USR2] = 'left'; await say(USR2, 'سلام', { message_id: 6000 }); c = take(); assert.ok(has(c, 'deleteMessage', p => p.message_id === 6000)); assert.ok(has(c, 'sendMessage', p => /عضو/.test(p.text)));
roles[USR2] = 'member'; await cb(USR2, `g:fj:${USR2}`); take(); await say(USR2, 'سلام', { message_id: 6001 }); c = take(); assert.ok(!has(c, 'deleteMessage', p => p.message_id === 6001)); ok('جوین اجباری'); await cb(ADM, 'g:j:fj'); take();

// ۱۰) تأیید قبل از بن + حالت تعمیر
await cb(ADM, 'g:u:cf'); take();
await say(ADM, 'بن', { reply_to_message: gmsg(USR2, 'x') }); c = take(); assert.ok(!has(c, 'banChatMember')); const conf = c.find(x => x.m === 'sendMessage' && x.p.reply_markup);
const tok = conf.p.reply_markup.inline_keyboard[0][0].callback_data; await cb(ADM, tok); c = take(); assert.ok(has(c, 'banChatMember', p => p.user_id === USR2)); ok('تأیید قبل از بن'); await cb(ADM, 'g:u:cf'); take();
await say(ADM, 'حالت تعمیر روشن'); take(); await say(USR, 'سلام', { message_id: 7000 }); await say(ADM, 'حالت تعمیر خاموش'); take(); ok('حالت تعمیر');

// ۱۱) پاکسازی/تگ/قوانین
await say(ADM, 'تنظیم قوانین رعایت احترام'); await say(USR, 'قوانین'); c = take(); assert.ok(has(c, 'sendMessage', p => /رعایت احترام/.test(p.text)));
await say(ADM, 'پاکسازی 5'); c = take(); assert.ok(has(c, 'deleteMessages')); ok('قوانین و پاکسازی');

// ۱۲) پنل مالک خصوصی + تریال + همگانی
const pm = (uid, text) => M.onMessage({ message_id: ++mid, from: U(uid), chat: { id: uid, type: 'private' }, text });
const pcb = (uid, data) => M.onCallback({ id: 'q' + (++mid), from: U(uid), data, message: { message_id: 9, chat: { id: uid, type: 'private' } } });
await pm(OWNER, '/start'); c = take(); assert.ok(has(c, 'sendMessage', p => /پنل مالک/.test(p.text)));
await pcb(OWNER, 'o:tr'); assert.equal(await db.get("SELECT value FROM settings WHERE key='trial_days'").then(r => r.value), '3');
await pcb(OWNER, 'o:g:0'); c = take(); assert.ok(has(c, 'editMessageText', p => /گروه‌ها/.test(p.text)));
await pm(USR, '/start'); c = take(); assert.ok(has(c, 'sendMessage', p => /مدیریت گروه/.test(p.text) && !/پنل مالک/.test(p.text)));
// تریال: گروه جدید خودکار فعال
const G2 = -100777; await M.onMessage({ message_id: ++mid, from: U(ADM), chat: { id: G2, type: 'supergroup', title: 'دو' }, text: 'سلام' });
assert.equal((await db.get('SELECT state FROM groups WHERE chat_id=:c', { ':c': G2 })).state, 'ACTIVE');
await pcb(OWNER, 'o:bc'); await pm(OWNER, 'اعلان'); take(); await pcb(OWNER, 'o:bcnx'); c = take();
assert.ok(c.filter(x => x.m === 'copyMessage').length >= 2); ok('پنل مالک، تریال، پیام همگانی');

// ۱۳) صف حذف خودکار
await db.run('INSERT INTO del_queue(chat_id,message_id,at) VALUES(:c,:m,1)', { ':c': G, ':m': 8888 }); await db.run("DELETE FROM settings WHERE key='_sweep_at'");
await say(USR, 'سلام'); c = take(); assert.ok(has(c, 'deleteMessage', p => p.message_id === 8888)); ok('صف حذف خودکار');

console.log(`\ngroupmgr: ${pass} tests passed`);
