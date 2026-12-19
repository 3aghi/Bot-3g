// ربات سخنگو: فعال‌سازی، دستورها، بانک پاسخ، یادگیری دسته‌ای با سقف، تگ، پنل‌ها
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const { openDb, setApi, setAi, calls } = await import('./mock-sdk.mjs');
const S = await import('../bots/talk/tgcloud/schema.js');
const path = '/tmp/claude-0/-home-claude/8d25287e-fb4b-5db6-8b6d-1e75cd7d6eed/scratchpad/talk.db';
for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s);
const conn = openDb(path, Object.values(S).map(t => t.ddl()));
globalThis.__saghiOwnerId = () => 1;
const T = await import('../bots/talk/tgcloud/lib/talk_main.js');
const K = await import('../bots/talk/tgcloud/lib/kit.js');
let admins = { 1: 'creator', 2: 'administrator' };
setApi(async (m, p) => (m === 'getMe' ? { id: 5, username: 'talk_bot' } : m === 'getChatMember' ? { status: admins[p.user_id] || 'member' } : { message_id: 1 }));
const G = -100;
const msg = (uid, text, extra = {}) => ({ message_id: 7, from: { id: uid, first_name: 'U' + uid }, chat: { id: G, type: 'supergroup', title: 'G' }, text, ...extra });
const sent = re => calls.some(c => c.m === 'sendMessage' && re.test(c.p.text));
const cb = async (uid, data) => { calls.length = 0; await T.onCallback({ id: 'q', from: { id: uid, first_name: 'U' }, data, message: { message_id: 1, chat: { id: G } } }); };
let pass = 0; const ok = n => { pass++; console.log('  ✓', n); };
// پیش‌فرض روشن
calls.length = 0; await T.onMessage(msg(9, 'جوک')); assert.ok(sent(/😂/)); ok('بدون فعال‌سازی کار می‌کند');
await T.onMessage(msg(9, 'off')); calls.length = 0; await T.onMessage(msg(9, 'جوک')); assert.ok(sent(/😂/), 'عضو عادی نمی‌تواند خاموش کند');
await T.onMessage(msg(2, 'off')); calls.length = 0; await T.onMessage(msg(9, 'جوک')); assert.equal(calls.filter(c => c.m === 'sendMessage').length, 0);
await T.onMessage(msg(2, 'on')); assert.ok(sent(/فعال شد/)); ok('ادمین دوباره روشن می‌کند');
// دستورها
for (const [w, re] of [['جوک', /😂/], ['داستان', /📖/], ['بیو', /🪪/], ['جرات حقیقت', /جرات یا حقیقت/], ['تاس', /🎲/], ['راهنما', /راهنمای ربات/]]) { calls.length = 0; await T.onMessage(msg(9, w)); assert.ok(sent(re), w); }
ok('جوک/داستان/بیو/بازی/راهنما');
await cb(9, 't:truth'); assert.ok(sent(/حقیقت/)); await cb(9, 't:dare'); assert.ok(sent(/جرات/)); ok('جرات حقیقت');
calls.length = 0; await T.onMessage(msg(9, 'حدس عدد')); const gn = await K.kvGet('gn:' + G); assert.ok(gn.n >= 1);
calls.length = 0; await T.onMessage(msg(9, String(gn.n === 50 ? 51 : 50))); assert.ok(sent(/بالاتر|پایین‌تر/)); calls.length = 0; await T.onMessage(msg(9, String(gn.n))); assert.ok(sent(/درست حدس زد/)); ok('حدس عدد');
// پاسخ به خطاب و سید
calls.length = 0; await T.onMessage(msg(9, 'ربات سلام')); assert.ok(sent(/سلام|درود/)); ok('پاسخ آماده');
// یادگیری: صف ← هوش مصنوعی دسته‌ای ← بانک
await K.run('UPDATE groups SET lvl=0'); // فقط وقتی خطاب شود جواب بدهد
await T.onMessage(msg(9, 'امروز هوا خیلی قشنگه')); await T.onMessage(msg(9, 'فوتبال دیشب عالی بود'));
assert.equal(Number((await K.get('SELECT COUNT(*) AS n FROM pend')).n), 2);
let aiCalls = 0; setAi(async r => { aiCalls++; assert.ok(r.system.includes('نادیده')); return '[{"i":1,"r":"آره واقعاً قشنگه 🌤"},{"i":2,"r":"بازی خوبی بود! ⚽ http://x.ir"}]'; });
await T.aiTick(); assert.equal(aiCalls, 1, 'یک تماس برای کل دسته');
assert.equal(Number((await K.get('SELECT COUNT(*) AS n FROM bank')).n), 1, 'پاسخ دارای لینک رد شد');
assert.equal(Number((await K.get('SELECT COUNT(*) AS n FROM pend')).n), 0); ok('یادگیری دسته‌ای و فیلتر لینک');
calls.length = 0; await T.onMessage(msg(9, 'ربات امروز هوا خیلی قشنگه')); assert.ok(sent(/قشنگه/)); ok('پاسخ از بانک (بدون AI)');
assert.equal(aiCalls, 1);
// سقف: پر شدن بانک ⇒ خاموش
for (let i = 0; i < T.LIMIT - 1; i++) conn.prepare("INSERT INTO bank(key,trig,reply,ts) VALUES(?,?,?,1) ON CONFLICT(key) DO NOTHING").run('k' + i, 'k' + i, 'r');
await T.onMessage(msg(9, 'یک حرف تازه برای صف')); assert.equal(Number((await K.get('SELECT COUNT(*) AS n FROM pend')).n), 0, 'بانک پر ⇒ صف نمی‌گیرد');
await T.aiTick(); assert.equal(await K.getS('ai_on', '1'), '0'); assert.equal(aiCalls, 1); assert.ok(calls.some(c => c.m === 'sendMessage' && c.p.chat_id === 1)); ok('سقف ۱۰۰۰ ⇒ خاموش خودکار + اطلاع مالک');
// پنل گروه و دسترسی
calls.length = 0; await T.onMessage(msg(9, 'پنل')); assert.equal(calls.filter(c => c.m === 'sendMessage').length, 0, 'عضو عادی پنل نمی‌بیند');
await T.onMessage(msg(2, 'پنل')); assert.ok(sent(/راهنمای دکمه‌ها/));
await cb(9, 'g:' + G + ':lv:50'); assert.ok(calls.some(c => c.m === 'answerCallbackQuery' && /ادمین/.test(c.p.text || '')));
await cb(2, 'g:' + G + ':lv:50'); assert.equal((await K.get('SELECT lvl FROM groups')).lvl, 50);
await cb(2, 'g:' + G + ':ao'); assert.equal((await K.get('SELECT adm_ok FROM groups')).adm_ok, 1, 'ادمین نمی‌تواند ادمین‌ها را ببندد');
await cb(1, 'g:' + G + ':ao'); assert.equal((await K.get('SELECT adm_ok FROM groups')).adm_ok, 0);
await cb(2, 'g:' + G + ':lv:10'); assert.equal((await K.get('SELECT lvl FROM groups')).lvl, 50, 'ادمین وقتی ممنوع شد تغییر نمی‌دهد'); ok('پنل گروه و نقش‌ها');
// پنل مالک
await cb(9, 'o:home'); assert.ok(calls.some(c => c.m === 'answerCallbackQuery' && /مالک/.test(c.p.text || '')));
await cb(1, 'o:home'); assert.ok(calls.some(c => c.m === 'editMessageText' && /بانک پاسخ/.test(c.p.text))); await cb(1, 'o:clry'); assert.equal(Number((await K.get('SELECT COUNT(*) AS n FROM bank')).n), 0); ok('پنل مالک');
// تگ
await K.run('UPDATE groups SET tag_h=1,last_tag=0,last_at=:t,enabled=1', { t: Math.floor(Date.now() / 1000) });
conn.prepare("INSERT INTO seen(k,chat_id,user_id,name,last) VALUES('x',?,77,'علی',1)").run(G); conn.prepare('UPDATE seen SET last=? WHERE user_id=77').run(Math.floor(Date.now() / 1000) - 7 * 3600);
const hr = new Date(Date.now() + 12600000).getUTCHours(); calls.length = 0; await T.tagTick();
if (hr >= 1 && hr < 7) console.log('  (ساعت سکوت؛ تست تگ رد شد)'); else { assert.ok(sent(/tg:\/\/user\?id=77/)); ok('تگ دوستانهٔ عضو ساکت'); }
console.log('talk: ' + pass + ' passed');

// پیوی /start دکمهٔ لینک‌دار دارد (callback خالی ممنوع)
calls.length = 0; await T.onMessage({ message_id: 1, from: { id: 3, first_name: 'U' }, chat: { id: 3, type: 'private' }, text: '/start' });
const st = calls.find(c => c.m === 'sendMessage'); assert.ok(st); for (const b of st.p.reply_markup.inline_keyboard.flat()) assert.ok(b.url || b.callback_data, 'دکمه بدون هدف: ' + b.text);
assert.ok(st.p.reply_markup.inline_keyboard.flat().some(b => /startgroup/.test(b.url || ''))); console.log('  ✓ /start پیوی');
