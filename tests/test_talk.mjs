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

// ── پنل مالک گسترده ──
{
  const pm = (uid, text) => ({ message_id: 1, from: { id: uid, first_name: 'U' + uid }, chat: { id: uid, type: 'private' }, text });
  const edited = re => calls.some(c => c.m === 'editMessageText' && re.test(c.p.text));
  const ocb = async (uid, data) => { calls.length = 0; await T.onCallback({ id: 'q', from: { id: uid, first_name: 'U' }, data, message: { message_id: 1, chat: { id: uid } } }); };
  // همهٔ صفحه‌ها باز می‌شوند و هر دکمه هدف دارد
  for (const d of ['o:home', 'o:st', 'o:gl:0', 'o:bk:0', 'o:ct', 'o:ck:joke', 'o:df', 'o:qh', 'o:bl', 'o:tx', 'o:ad', 'o:bc', 'o:aip']) {
    await ocb(1, d); const e = calls.find(c => c.m === 'editMessageText'); assert.ok(e, d);
    for (const b of (e.p.reply_markup?.inline_keyboard || []).flat()) assert.ok(b.url || b.callback_data, d + ' ' + b.text);
  }
  await ocb(9, 'o:st'); assert.ok(calls.some(c => c.m === 'answerCallbackQuery' && /مالک/.test(c.p.text || ''))); console.log('  ✓ صفحه‌های پنل و دسترسی'); 
  // بانک: افزودن دستی
  await ocb(1, 'o:ba'); await T.onMessage(pm(1, 'سلام خوبی')); calls.length = 0; await T.onMessage(pm(1, 'مرسی عالیم'));
  assert.equal(Number((await K.get("SELECT COUNT(*) AS n FROM bank WHERE reply='مرسی عالیم'")).n), 1); console.log('  ✓ افزودن دستی بانک');
  // محتوای دلخواه در جوک
  await ocb(1, 'o:ca:joke'); await T.onMessage(pm(1, 'جوک اختصاصی من\nجوک دوم من'));
  assert.equal(Number((await K.get("SELECT COUNT(*) AS n FROM custom WHERE kind='joke'")).n), 2);
  let seen = false; for (let i = 0; i < 200 && !seen; i++) { calls.length = 0; await T.onMessage(msg(9, 'جوک')); seen = sent(/اختصاصی|دوم من/); } assert.ok(seen); console.log('  ✓ محتوای دلخواه');
  // پیش‌فرض گروه جدید
  await ocb(1, 'o:dfs:lvl:50'); await ocb(1, 'o:dfs:jk'); await T.onMessage({ ...msg(9, 'سلام'), chat: { id: -555, type: 'supergroup', title: 'New' } });
  const ng = await K.get('SELECT lvl,jokes FROM groups WHERE chat_id=-555'); assert.equal(ng.lvl, 50); assert.equal(ng.jokes, 0);
  await ocb(1, 'o:dfa'); assert.equal((await K.get('SELECT lvl FROM groups WHERE chat_id=:c', { c: G })).lvl, 50); console.log('  ✓ پیش‌فرض گروه‌ها');
  // بلاک
  await ocb(1, 'o:bla:u'); await T.onMessage(pm(1, '9'));
  await ocb(1, 'o:bl'); assert.ok(edited(/کاربران بلاک‌شده: <b>۱/));
  console.log('  ✓ بلاک ثبت');
  // پیام همگانی
  await K.run("INSERT INTO pusers(user_id,name,ts) VALUES(41,'a',1),(42,'b',1)"); await K.run('UPDATE groups SET enabled=1');
  await ocb(1, 'o:bc1:a'); await T.onMessage(pm(1, 'سلام به همه')); await ocb(1, 'o:bcy'); assert.ok(await K.getS('bc_job', ''));
  calls.length = 0; for (let i = 0; i < 5 && await K.getS('bc_job', ''); i++) await T.tick();
  assert.ok(sent(/سلام به همه/)); assert.equal(await K.getS('bc_job', ''), ''); assert.ok(calls.some(c => c.m === 'sendMessage' && c.p.chat_id === 41)); assert.ok(calls.some(c => c.m === 'sendMessage' && /پیام همگانی تمام شد/.test(c.p.text))); console.log('  ✓ پیام همگانی');
  // مدیر
  await ocb(1, 'o:ada'); await T.onMessage(pm(1, '77'));
  await ocb(77, 'o:home'); assert.ok(calls.some(c => c.m === 'editMessageText' && /پنل مالک/.test(c.p.text))); await ocb(77, 'o:ad'); assert.ok(!calls.some(c => c.m === 'editMessageText'), 'مدیر نمی‌تواند مدیر اضافه کند');
  console.log('  ✓ مدیرها');
}

// ── بازی/خوشامد/جوین اجباری/اسم ربات/فحش/پنل مالک گروه ──
{
  const gm = (uid, text, extra = {}) => ({ message_id: 9, from: { id: uid, first_name: 'U' + uid }, chat: { id: G, type: 'supergroup', title: 'G' }, text, ...extra });
  await K.run('UPDATE groups SET enabled=1,games=1,jokes=1,lvl=0,learn=0');
  // چهار دکمهٔ جرات حقیقت (دو ردیف)
  calls.length = 0; await T.onMessage(gm(12, 'جرات حقیقت')); const td = calls.find(c => c.m === 'sendMessage' && /جرات یا حقیقت/.test(c.p.text)); const rows = td.p.reply_markup.inline_keyboard;
  assert.equal(rows.length, 2); assert.equal(rows[0].length, 2); assert.equal(rows[1].length, 2); assert.ok(/۱۸/.test(rows[1][0].text)); console.log('  ✓ چهار دکمه');
  // ۱۸+ خاموش بود → هشدار؛ روشن → سؤال
  await cb(12, 't:truth18'); assert.ok(calls.some(c => c.m === 'answerCallbackQuery' && /۱۸\+ در این گروه خاموش/.test(c.p.text || '')));
  await cb(1, 'g:' + G + ':xa'); await cb(12, 't:dare18'); assert.ok(sent(/جرات ۱۸\+/)); console.log('  ✓ ۱۸+ با اجازهٔ مالک گروه');
  // بازی‌های جدید
  for (const [w, re] of [['سنگ کاغذ قیچی', /انتخاب کن/], ['شیر یا خط', /🪙/], ['فال', /🔮/], ['معما', /معما/], ['ترجیح میدی', /ترجیح/], ['چند درصد خوشگلم', /٪/]]) { calls.length = 0; await T.onMessage(gm(12, w)); assert.ok(sent(re), w); }
  const rd = await K.kvGet('rd:' + G); calls.length = 0; await T.onMessage(gm(12, rd.a)); assert.ok(sent(/درست گفت/)); await cb(12, 't:rps:r'); assert.ok(sent(/سنگ/)); console.log('  ✓ بازی‌های جدید');
  // تگ با جمله
  conn.prepare("INSERT OR IGNORE INTO seen(k,chat_id,user_id,name,last) VALUES('y',?,88,'سارا',1)").run(G);
  let tagged = false; for (let i = 0; i < 30 && !tagged; i++) { calls.length = 0; await T.onMessage(gm(12, 'یکی رو تگ کن')); tagged = sent(/tg:\/\/user\?id=\d+.*[آ-ی]{3}/s); } assert.ok(tagged); console.log('  ✓ تگ با جمله');
  // پنل تگ گروهی
  calls.length = 0; await T.onMessage(gm(12, 'تگ')); const tp = calls.find(c => c.m === 'sendMessage' && /تگ گروهی/.test(c.p.text)); assert.deepEqual(tp.p.reply_markup.inline_keyboard[0].map(b => b.style), ['success', 'success', 'primary', 'danger']);
  for (let i = 0; i < 60; i++) conn.prepare("INSERT OR IGNORE INTO seen(k,chat_id,user_id,name,last) VALUES(?,?,?,?,?)").run('m' + i, G, 1000 + i, 'ع' + i, 100 + i);
  await cb(12, 't:mt:50'); assert.ok(calls.some(c => c.m === 'answerCallbackQuery' && /فقط ادمین/.test(c.p.text || '')));
  await cb(1, 't:mt:50'); const tm = calls.filter(c => c.m === 'sendMessage'); assert.ok(tm.length >= 1 && (tm.map(c => c.p.text).join('').match(/tg:\/\/user\?id=/g) || []).length === 50); await cb(1, 't:mt:10'); assert.ok(calls.some(c => c.m === 'answerCallbackQuery' && /صبر/.test(c.p.text || ''))); console.log('  ✓ پنل تگ گروهی');
  // تگ خودکار هر چند دقیقه
  await K.run('UPDATE groups SET last_at=:t,last_tag=0,enabled=1', { t: Math.floor(Date.now() / 1000) }); await K.putS('g' + G + ':tagm', '15'); await K.putS('q_from', '-'); calls.length = 0; { const D = Date.now; const noon = D() - ((new Date(D() + 12600000).getUTCHours() - 12) * 3600000); Date.now = () => noon; try { await T.tagTick(); } finally { Date.now = D; } } assert.ok(sent(/tg:\/\/user\?id=\d+/)); await K.putS('q_from', '1'); console.log('  ✓ تگ خودکار دقیقه‌ای');
  // خوشامد عضو تازه + دکمهٔ کانال مالک
  await K.putS('jb_name', '📢 کانال من'); await K.putS('jb_url', 'https://t.me/mych');
  calls.length = 0; await T.onMessage({ message_id: 1, from: { id: 5 }, chat: { id: G, type: 'supergroup', title: 'G' }, new_chat_members: [{ id: 50, first_name: 'نو' }] });
  const w = calls.find(c => c.m === 'sendMessage'); assert.ok(w && /tg:\/\/user\?id=50/.test(w.p.text)); assert.ok(JSON.stringify(w.p.reply_markup).includes('mych')); console.log('  ✓ خوشامد با دکمهٔ مالک');
  // متن سفارشی خوشامد (حالت انتظار)
  await cb(1, 'g:' + G + ':xwt'); calls.length = 0; await T.onMessage(gm(1, 'سلام {name} به {group} خوش اومدی')); calls.length = 0;
  await T.onMessage({ message_id: 1, from: { id: 5 }, chat: { id: G, type: 'supergroup', title: 'گپ' }, new_chat_members: [{ id: 51, first_name: 'نو' }] }); assert.ok(sent(/به گپ خوش اومدی/)); console.log('  ✓ متن خوشامد سفارشی');
  // مدیر ربات با ریپلای
  calls.length = 0; await T.onMessage(gm(1, 'افزودن مدیر', { reply_to_message: { from: { id: 66, first_name: 'مدیر' } } })); assert.ok(sent(/مدیر ربات/));
  await cb(66, 'g:' + G + ':jk'); assert.equal((await K.get('SELECT jokes FROM groups WHERE chat_id=:c', { c: G })).jokes, 0, 'مدیر ربات می‌تواند تنظیم کند');
  await cb(66, 'g:' + G + ':jk'); console.log('  ✓ مدیر ربات در گروه');
  // جوین اجباری گروه
  const prev = admins; setApi(async (mm, p) => (mm === 'getMe' ? { id: 5, username: 'talk_bot', first_name: 'لارا | 3aghi' } : mm === 'getChat' ? { id: -900, title: 'کانال', username: 'ch1' } : mm === 'getChatMember' ? (p.chat_id === -900 ? { status: p.user_id === 5 ? 'administrator' : (p.user_id === 70 ? 'member' : 'left') } : { status: admins[p.user_id] || 'member' }) : { message_id: 1 }));
  await cb(1, 'g:' + G + ':xf'); await T.onMessage(gm(1, '@ch1')); assert.ok(JSON.parse(await K.getS('g' + G + ':fj')).id === -900);
  calls.length = 0; await T.onMessage(gm(71, 'سلام')); assert.ok(calls.some(c => c.m === 'deleteMessage')); assert.ok(sent(/باید عضو/));
  calls.length = 0; await T.onMessage(gm(70, 'جوک')); assert.ok(sent(/😂/)); console.log('  ✓ جوین اجباری گروه');
  // جوین اجباری پیوی
  await ocbTest();
  // اسم ربات (لارا) و فحش
  await K.putS('bn', ''); calls.length = 0; setAi(async () => 'لارا'); await T.onMessage(gm(70, 'لارا سلام')); assert.ok(sent(/سلام|درود/)); 
  calls.length = 0; await T.onMessage(gm(70, 'سلام به همه، لارا تو چقدر باحالی')); assert.ok(calls.some(c => c.m === 'sendMessage')); 
  calls.length = 0; await T.onMessage(gm(70, 'لارا تو خنگی')); assert.ok(sent(/😒/)); console.log('  ✓ اسم ربات و پاسخ تند');
  calls.length = 0; await K.kvDel('rt:' + G); await T.onMessage(gm(70, 'کیرم تو این گروه')); assert.ok(sent(/😒/)); console.log('  ✓ فحش سنگین');
  setApi(async (m2, p) => (m2 === 'getMe' ? { id: 5, username: 'talk_bot' } : m2 === 'getChatMember' ? { status: admins[p.user_id] || 'member' } : { message_id: 1 }));
  async function ocbTest() {
    setApi(async (mm, p) => (mm === 'getMe' ? { id: 5, username: 'talk_bot' } : mm === 'getChat' ? { id: -901, title: 'کانال مالک', username: 'own' } : mm === 'getChatMember' ? { status: p.chat_id === -901 ? (p.user_id === 5 ? 'administrator' : 'left') : (admins[p.user_id] || 'member') } : { message_id: 1 }));
    calls.length = 0; await T.onCallback({ id: 'q', from: { id: 1 }, data: 'o:fe:pv', message: { message_id: 1, chat: { id: 1 } } }); await T.onMessage({ message_id: 1, from: { id: 1, first_name: 'M' }, chat: { id: 1, type: 'private' }, text: '@own' });
    assert.ok(JSON.parse(await K.getS('pv_gate')).id === -901);
    calls.length = 0; await T.onMessage({ message_id: 1, from: { id: 300, first_name: 'X' }, chat: { id: 300, type: 'private' }, text: '/start' }); assert.ok(sent(/عضویت لازم است/)); 
    calls.length = 0; await T.onMessage({ message_id: 1, from: { id: 1, first_name: 'M' }, chat: { id: 1, type: 'private' }, text: '/start' }); assert.ok(!sent(/عضویت لازم است/)); console.log('  ✓ جوین اجباری پیوی');
  }
}
