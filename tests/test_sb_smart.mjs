// آزمون سلف هوشمند: tgcloud/lib/sb/{smart,store}.js + پنل سریع داخل چت
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const { openDb, setApi, calls } = await import('./mock-sdk.mjs');
const path = '/tmp/claude-0/-home-claude/8d25287e-fb4b-5db6-8b6d-1e75cd7d6eed/scratchpad/sbsm.db';
for (const x of ['', '-wal', '-shm']) if (existsSync(path + x)) rmSync(path + x);
const conn = openDb(path);
setApi(async m => (m === 'getBusinessConnection' ? { id: 'c1', user: { id: 500 }, is_enabled: true, rights: { can_reply: true } } : { message_id: 1 }));
let replies = []; let seen = [];
globalThis.__sbAiStub = async req => { seen.push(req); const r = replies.shift(); if (r === undefined) throw new Error('no stub'); return typeof r === 'function' ? r(req) : r; };
conn.exec("INSERT OR REPLACE INTO mk_settings(key,value) VALUES('ai_on','1'),('ai_self_on','1'),('ai_key','k')");
const E = await import('../tgcloud/lib/sb/engine.js'), P = await import('../tgcloud/lib/sb/plus.js'), SM = await import('../tgcloud/lib/sb/smart.js'), ST = await import('../tgcloud/lib/sb/store.js');
const USER = 500, F = 9000001;
await E.onBusinessConnection({ id: 'c1', user: { id: USER, first_name: 'علی' }, user_chat_id: USER, is_enabled: true, rights: { can_reply: true } });
await E.sbDeliver({ uid: USER, tier: 'pro', days: 30 });
const biz = () => calls.filter(c => c.m === 'sendMessage' && c.p.business_connection_id).map(c => c.p);
const pm = () => calls.filter(c => c.m === 'sendMessage' && c.p.chat_id === USER && !c.p.business_connection_id).map(c => c.p.text);
const inc = (text, id = 10, chat = F) => P.plusBusinessMessage({ business_connection_id: 'c1', message_id: id, chat: { id: chat, type: 'private', first_name: 'رضا' }, from: { id: chat, first_name: 'رضا' }, text });
const out = (text, id = 77, extra = {}) => P.plusBusinessMessage({ business_connection_id: 'c1', message_id: id, chat: { id: F, type: 'private' }, from: { id: USER }, text, ...extra });
const cb = (data, msg = { chat: { id: USER }, message_id: 3 }) => P.plusCallback({ id: 'q', from: { id: USER }, data, message: msg });
const pmMsg = text => ({ chat: { id: USER, type: 'private' }, from: { id: USER }, text });
const setting = (k, v) => conn.exec(`INSERT INTO sb_settings(key,value) VALUES('${k}','${v}') ON CONFLICT(key) DO UPDATE SET value='${v}'`);
const tick = async () => { setting('tick_at', '0'); await SM.dueTick(); };

// ── دسته‌بندی ──
assert.equal(ST.classify('تخفیف ویژه! عضو کانال شو'), 'spam'); assert.equal(ST.classify('خیلی فوری جواب بده'), 'urgent');
assert.equal(ST.classify('قیمت این چنده'), 'biz'); assert.equal(ST.classify('کجایی؟'), 'need'); assert.equal(ST.classify('سلام'), 'other');
assert.equal(SM.detectLang('Ich bin müde, danke'), 'de'); assert.equal(SM.detectLang('سلام چطوری'), 'fa'); assert.equal(SM.detectLang('Hello there'), 'en');
// ── زمان‌یابی ──
const t0 = Date.UTC(2026, 11, 9, 8, 0, 0); // ۱۱:۳۰ تهران
assert.equal(ST.parseWhen('۲ ساعت دیگه', t0), t0 / 1000 + 7200);
assert.equal(ST.parseWhen('فردا ساعت ۱۰', t0), (Date.UTC(2026, 11, 10, 10, 0) - 12600e3) / 1000);
assert.equal(ST.parseWhen('امشب', t0), (Date.UTC(2026, 11, 9, 20, 0) - 12600e3) / 1000);
assert.equal(ST.parseWhen('سلام', t0), null);

// ── صندوق + هشدار فوری + یادداشت مخاطب + مترجم + تحلیل پیشنهاد ──
conn.exec(`UPDATE sb_selfs SET ar_on=0 WHERE uid=500`);
await inc('خیلی فوری بهم زنگ بزن', 11);
assert.match(pm().at(-1), /پیام فوری/); assert.equal(conn.prepare("SELECT cat FROM sb_inbox WHERE k='500:9000001'").get().cat, 'urgent');
assert.equal(conn.prepare("SELECT un FROM sb_inbox WHERE k='500:9000001'").get().un, 1);
replies = [JSON.stringify({ note: 'هفتهٔ آینده سفر می‌رود' })];
await inc('من هفته آینده میرم مسافرت به شیراز', 12);
assert.match(conn.prepare('SELECT text FROM sb_cnotes WHERE uid=500').get().text, /سفر/);
await SM.runSmartCmd(USER, 'یادآورها', 'pm');
setting('tr_on.500', '1'); replies = ['سلام، حالت چطوره؟'];
await inc('Hallo, wie geht es dir heute?', 13); assert.match(pm().at(-1), /آلمانی[\s\S]*سلام، حالت چطوره/);
setting('deal_on.500', '1'); replies = [JSON.stringify({ summary: 'پیشنهاد همکاری', pros: ['درآمد'], cons: ['زمان'], questions: ['بودجه؟'], reply: 'ممنون، جزئیات بیشتر بفرستید' })];
await inc('سلام، یک پیشنهاد همکاری پروژه برای شما دارم با قیمت خوب و قرارداد رسمی', 14);
assert.match(pm().at(-1), /تحلیل پیشنهاد[\s\S]*بودجه/); assert.equal(calls.filter(c => c.m === 'sendMessage').at(-1).p.reply_markup.inline_keyboard[0][0].callback_data, 's:aiy');

// ── حالت‌های پاسخ AI: خودکار / پیشنهاد / منتخب / توقف با دخالت مالک ──
conn.exec(`INSERT INTO sb_settings(key,value) VALUES('ai_on','1') ON CONFLICT(key) DO UPDATE SET value='1'`);
conn.exec(`UPDATE sb_selfs SET ar_on=0 WHERE uid=500`);
const m1 = biz().length; replies = ['جواب هوشمند'];
await P.plusBusinessMessage({ business_connection_id: 'c1', message_id: 20, chat: { id: 7001, type: 'private', first_name: 'سارا' }, from: { id: 7001, first_name: 'سارا' }, text: 'سلام خوبی' });
await E.onBusinessMessage({ business_connection_id: 'c1', message_id: 20, chat: { id: 7001, type: 'private', first_name: 'سارا' }, from: { id: 7001, first_name: 'سارا' }, text: 'سلام خوبی' });
assert.equal(biz().length, m1 + 1); assert.match(biz().at(-1).text, /جواب هوشمند/);
// مالک وارد گفتگو شد → AI ساکت
await P.plusBusinessMessage({ business_connection_id: 'c1', message_id: 21, chat: { id: 7001, type: 'private' }, from: { id: USER }, text: 'خودم هستم' });
replies = ['نباید بیاید']; const m2 = biz().length;
await E.onBusinessMessage({ business_connection_id: 'c1', message_id: 22, chat: { id: 7001, type: 'private', first_name: 'سارا' }, from: { id: 7001, first_name: 'سارا' }, text: 'ببخشید' });
assert.equal(biz().length, m2);
// حالت پیشنهاد: ارسال نمی‌شود، پیش‌نویس به پیوی مالک می‌رسد
setting('ai_mode.500', 'suggest'); setting('ai_pause.500', '0'); await (await import('../tgcloud/lib/sb/kit.js')).kvDel('aipause:500:7001');
replies = ['پیش‌نویس من']; const m3 = biz().length;
const msgS = { business_connection_id: 'c1', message_id: 23, chat: { id: 7001, type: 'private', first_name: 'سارا' }, from: { id: 7001, first_name: 'سارا' }, text: 'کی می‌رسی؟' };
await P.plusBusinessMessage(msgS); await E.onBusinessMessage(msgS);
assert.equal(biz().length, m3); assert.match(pm().at(-1), /پیشنهاد پاسخ[\s\S]*پیش‌نویس من/);
// حالت منتخب: فقط افراد انتخاب‌شده
setting('ai_mode.500', 'selected'); replies = ['فقط منتخب']; const m4 = biz().length;
await E.onBusinessMessage({ ...msgS, message_id: 24 }); assert.equal(biz().length, m4);
await P.plusBusinessMessage({ business_connection_id: 'c1', message_id: 25, chat: { id: 7001, type: 'private' }, from: { id: USER }, text: 'منتخب' });
assert.match(conn.prepare("SELECT value v FROM sb_settings WHERE key='ai_sel.500'").get().v, /7001/);
await (await import('../tgcloud/lib/sb/kit.js')).kvDel('aipause:500:7001');
await E.onBusinessMessage({ ...msgS, message_id: 26 }); assert.match(biz().at(-1).text, /فقط منتخب/);
setting('ai_mode.500', 'auto');

// ── یادآور دستی/خودکار + تحویل + پیگیری ──
await out('یادآوری ۲ ساعت دیگه زنگ بزنم به علی');
assert.match(pm().at(-1), /یادآوری #\d+ ثبت شد/);
setting('rem_auto.500', '1'); await out('فردا جواب می‌دم بهت');
assert.match(pm().at(-1), /یادآوری خودکار/);
conn.exec('UPDATE sb_rem SET due=1'); await tick();
assert.ok(pm().some(x => /یادآوری<\/b>\n.*زنگ بزنم به علی/.test(x)));
setting('fu_on.500', '1'); conn.exec(`UPDATE sb_inbox SET un=1, alerted=0, last_in=${Math.floor(Date.now() / 1000) - 8 * 3600}, cat='need' WHERE k='500:9000001'`);
await tick(); assert.ok(pm().some(x => /گفتگوی بدون پاسخ/.test(x)));
const nfu = pm().length; await tick(); assert.equal(pm().length, nfu); // دوباره هشدار نمی‌دهد

// ── مغز دوم + جستجو + دستیار ──
assert.equal(await P.plusMessage(pmMsg('یادداشت آدرس مغازه: خیابان آزادی پلاک ۱۲')), true); assert.match(pm().at(-1), /مغز دوم ذخیره شد/);
await P.plusMessage(pmMsg('جستجو آدرس مغازه')); assert.match(pm().at(-1), /خیابان آزادی/);
await P.plusMessage(pmMsg('جستجو Hallo')); assert.match(pm().at(-1), /Hallo/);
await cb('sx:as');
replies = [(req) => { assert.match(req.system, /خیابان آزادی/); return JSON.stringify({ say: 'خیابان آزادی پلاک ۱۲' }); }];
await P.plusMessage(pmMsg('دستیار آدرس اون مغازه‌ای که فرستادم چی بود؟')); assert.match(pm().at(-1), /خیابان آزادی پلاک/);
replies = [JSON.stringify({ say: 'ثبت شد', remind: { when: 'فردا ساعت ۹', text: 'جلسه' }, brain: 'رمز وای‌فای دفتر عدد است' })];
await P.plusMessage(pmMsg('دستیار فردا ساعت ۹ جلسه رو یادم بنداز و این رو هم برای مغز دوم ذخیره کن'));
assert.match(pm().at(-1), /یادآوری #\d+[\s\S]*مغز دوم/);
// جستجوی وب (Gemini search)
replies = [(req) => { assert.equal(req.search, true); return 'نتیجهٔ وب'; }];
await P.plusMessage(pmMsg('جستجوی وب قیمت دلار')); assert.match(pm().at(-1), /نتیجهٔ وب/);

// ── مترجم خروجی ──
await out('ترجمه به آلمانی'); assert.match(pm().at(-1), /آلمانی/);
replies = ['Guten Tag']; const ed0 = calls.filter(c => c.m === 'editMessageText').length;
await out('سلام روزت بخیر', 90);
assert.equal(calls.filter(c => c.m === 'editMessageText').at(-1).p.text, 'Guten Tag'); assert.ok(calls.filter(c => c.m === 'editMessageText').length > ed0);
await out('ترجمه خاموش');

// ── گزارش هفتگی ──
replies = ['• پیشنهاد کاری (۲)'];
const rep = await SM.weeklyReport(USER); assert.match(rep, /گزارش ۷ روز اخیر[\s\S]*دریافتی/);
setting('rep_on.500', '1'); setting('rep_at.500', '0'); const nr = pm().length; replies = ['• موضوع']; await tick(); assert.ok(pm().length > nr);

// ── پنل کامل همه‌جا: چت Business، گروه، اینلاین؛ کلیک‌ها با مقصد ویرایش درست ──
const K = await import('../tgcloud/lib/sb/kit.js'), CK = await import('../tgcloud/lib/sb/clock.js');
const nb = biz().length; assert.equal(await out('پنل', 91), true);
const panelMsg = biz().at(-1); assert.ok(biz().length > nb); assert.match(panelMsg.text, /پنل سلف/);
const btns = panelMsg.reply_markup.inline_keyboard.flat().map(b => b.callback_data);
for (const d of ['sx:t:enabled', 'sx:r', 'sx:a', 'sx:d', 'sx:i', 'sx:k', 'sx:tr', 'sx:b', 'sx:s', 'sx:x', 'sx:c:close']) assert.ok(btns.includes(d), d);
// کلیک روی پیام Business → ویرایش همان پیام با business_connection_id، پرسش‌ها به پیوی مالک
const bq = K.normQ({ id: 'q', from: { id: USER }, data: 'sx:t:enabled', message: { chat: { id: F, type: 'private' }, message_id: 55, business_connection_id: 'c1' } });
assert.equal(bq.message.chat.id, USER); assert.equal(bq._o.bc, 'c1');
await P.plusCallback(bq); const ed = calls.filter(c => c.m === 'editMessageText').at(-1).p;
assert.equal(ed.business_connection_id, 'c1'); assert.equal(ed.chat_id, F); assert.equal(ed.message_id, 55);
assert.ok(ed.reply_markup.inline_keyboard.flat().some(b => b.callback_data === 'sx:c:close')); // ردیف «بستن» بعد از ویرایش هم می‌ماند
assert.equal(conn.prepare('SELECT enabled e FROM sb_selfs WHERE uid=500').get().e, 0);
await P.plusCallback(K.normQ({ id: 'q', from: { id: USER }, data: 'sx:t:enabled', message: { chat: { id: F, type: 'private' }, message_id: 55, business_connection_id: 'c1' } }));
assert.equal(conn.prepare('SELECT enabled e FROM sb_selfs WHERE uid=500').get().e, 1);
// گروه (ربات دیگر پنل نمی‌فرستد؛ فقط کلیک اینلاین)
const gq = K.normQ({ id: 'q', from: { id: USER }, data: 'sx:k', message: { chat: { id: -5, type: 'supergroup' }, message_id: 9 } });
assert.equal(gq._o.chat, -5); await P.plusCallback(gq); assert.equal(calls.filter(c => c.m === 'editMessageText').at(-1).p.chat_id, -5);
// اینلاین: نتیجه با کیبورد کامل؛ کلیک روی پیام اینلاین با inline_message_id ویرایش می‌شود
const IQ = (await import('../tgcloud/handlers/inline_query.js')).default; await IQ({ id: 'iq1', from: { id: USER }, query: '' });
const ans = calls.filter(c => c.m === 'answerInlineQuery').at(-1).p; assert.equal(ans.results[0].type, 'article'); assert.ok(ans.results[0].reply_markup.inline_keyboard.flat().some(b => b.callback_data === 'sx:k'));
await IQ({ id: 'iq2', from: { id: 4242 }, query: '' }); assert.equal(calls.filter(c => c.m === 'answerInlineQuery').at(-1).p.results.length, 0);
const iq = K.normQ({ id: 'q', from: { id: USER }, data: 'sx:k', inline_message_id: 'IM1' }); await P.plusCallback(iq);
assert.equal(calls.filter(c => c.m === 'editMessageText').at(-1).p.inline_message_id, 'IM1');
await P.plusCallback(K.normQ({ id: 'q', from: { id: USER }, data: 'sx:c:close', inline_message_id: 'IM1' })); assert.match(calls.filter(c => c.m === 'editMessageText').at(-1).p.text, /بسته شد/);
await P.plusCallback(K.normQ({ id: 'q', from: { id: USER }, data: 'sx:c:close', message: { chat: { id: F, type: 'private' }, message_id: 56, business_connection_id: 'c1' } }));
assert.ok(calls.filter(c => c.m === 'deleteBusinessMessages').at(-1).p.message_ids.includes(56));

// ── ساعت و وضعیت آنلاین: دو قابلیت جدا ──
const names = () => calls.filter(c => c.m === 'setBusinessAccountName').map(c => c.p.last_name);
await cb('sx:k:clk'); assert.match(names().at(-1), /\| \d\d:\d\d$/); assert.ok(!/🟢|🔴/.test(names().at(-1)));
setting('st_upd.500', '0'); await cb('sx:k:onl'); assert.match(names().at(-1), /\| \d\d:\d\d 🟢$/); // هر دو
await cb('sx:k:clk'); assert.match(names().at(-1), /\| 🟢$/); assert.ok(!/\d\d:\d\d/.test(names().at(-1))); // فقط آنلاین
await cb('sx:k:pre'); assert.match(names().at(-1), /\| ✅$/); // پیش‌تنظیم ایموجی دیگر
assert.equal(await P.plusMessage((await (async () => { await K.kvSet('st:500', { a: 'sx_e' }); return pmMsg('😎 😴'); })())), true); assert.match(names().at(-1), /\| 😎$/);
// آفلاین: ۵ دقیقه بی‌فعالیتی؛ ساعت با dueTick تازه می‌شود
setting('st_act.500', '0'); setting('st_upd.500', '0'); await tick(); assert.match(names().at(-1), /\| 😴$/);
await cb('sx:k:clk'); setting('st_act.500', '0'); setting('st_upd.500', '0'); conn.exec("UPDATE sb_selfs SET clock_last='| 00:00 😴' WHERE uid=500"); await tick(); assert.match(names().at(-1), /\| \d\d:\d\d 😴$/);
await cb('sx:k:clk'); await cb('sx:k:onl'); assert.ok(!/\|/.test(names().at(-1))); assert.equal(conn.prepare('SELECT clock_on c FROM sb_selfs WHERE uid=500').get().c, 0);

// ── پنل هوش و پیگیری و دکمهٔ رفیق ──
await cb('sx:a'); await cb('sx:m:mode'); assert.equal(conn.prepare("SELECT value v FROM sb_settings WHERE key='ai_mode.500'").get().v, 'suggest');
await cb('sx:m:aion'); await cb('sx:m:lbl'); await cb('sx:m:inbox'); await cb('sx:m:tone'); await cb('sx:m:tr'); await cb('sx:i'); await cb('sx:tr'); await cb('sx:b'); await cb('sx:s'); await cb('sx:x'); await cb('sx:hlp'); await cb('sx:d'); await cb('sx:r'); await cb('sx:sec'); await cb('sx:wel'); await cb('sx:f');

// ── منشی یکی شده + دکمه‌های کوتاه و رنگی ──
const lastKb = () => calls.filter(c => c.m === 'editMessageText').at(-1).p.reply_markup.inline_keyboard.flat();
const pl = () => conn.prepare('SELECT sched_on o, sched_text t, sched_from f, sched_to e FROM sb_plus WHERE uid=500').get();
conn.exec("UPDATE sb_selfs SET away_on=1, away_text='من نیستم' WHERE uid=500");
await cb('sx:sec'); assert.ok(lastKb().some(b => b.callback_data === 'sx:t:sec'));
await cb('sx:t:sec'); // منشی قدیمی روشن بود ← خاموش
assert.equal(conn.prepare('SELECT away_on a FROM sb_selfs WHERE uid=500').get().a, 0);
await cb('sx:t:sec'); assert.equal(pl().o, 1); assert.equal(pl().t, 'من نیستم');
await cb('sx:hp:night'); assert.deepEqual([pl().f, pl().e], [22, 8]);
await cb('sx:hp:all'); assert.deepEqual([pl().f, pl().e], [0, 0]);
const sk = lastKb(); assert.ok(sk.find(b => b.callback_data === 'sx:t:sec').style === 'success'); // روشن = سبز
await cb('sx:a'); assert.ok(lastKb().filter(b => b.text.length > 20).length === 0, 'نام دکمه‌ها کوتاه');
for (const d of ['sx:r', 'sx:i', 'sx:b', 'sx:s', 'sx:x', 'sx:d', 'sx:tr', 'sx:k']) { await cb(d); assert.ok(lastKb().every(b => [...b.text].length <= 22), d); }
console.log('test_sb_smart OK');
