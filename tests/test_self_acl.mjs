// آزمون شنود پیام‌های اکانت واردشده در ربات سلف: خوشامد یک‌بار، پاسخ کلیدواژه‌ای، منشی، سقف ساعتی، پیام خروجی/بات نادیده.
import assert from 'node:assert/strict';
const { openDb, setApi, setAccount, calls } = await import('./mock-sdk.mjs');
const ddl = [
  `CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  `CREATE TABLE kv(k TEXT PRIMARY KEY, v TEXT NOT NULL, until INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE users(uid INTEGER PRIMARY KEY, name TEXT NOT NULL DEFAULT '', allowed INTEGER NOT NULL DEFAULT 0, until INTEGER NOT NULL DEFAULT 0, ts INTEGER NOT NULL DEFAULT 0, tier TEXT NOT NULL DEFAULT 'normal')`,
  `CREATE TABLE selfs(uid INTEGER PRIMARY KEY, conn TEXT NOT NULL DEFAULT '', rights TEXT NOT NULL DEFAULT '{}', first_name TEXT NOT NULL DEFAULT '', last_name TEXT NOT NULL DEFAULT '', enabled INTEGER NOT NULL DEFAULT 1, ar_on INTEGER NOT NULL DEFAULT 1, away_on INTEGER NOT NULL DEFAULT 0, away_text TEXT NOT NULL DEFAULT '', clock_on INTEGER NOT NULL DEFAULT 0, clock_last TEXT NOT NULL DEFAULT '', style TEXT NOT NULL DEFAULT '', hour INTEGER NOT NULL DEFAULT 0, sent INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE replies(id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER NOT NULL, keyword TEXT NOT NULL, answer TEXT NOT NULL, exact INTEGER NOT NULL DEFAULT 0, mode TEXT NOT NULL DEFAULT '', loc TEXT NOT NULL DEFAULT 'all', loc_chat TEXT NOT NULL DEFAULT '')`,
  `CREATE TABLE away_seen(k TEXT PRIMARY KEY, ts INTEGER NOT NULL)`,
  `CREATE TABLE account(id INTEGER PRIMARY KEY, api_id INTEGER NOT NULL DEFAULT 0, api_hash TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', session TEXT NOT NULL DEFAULT '', ready INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE acfx(id INTEGER PRIMARY KEY, name_on INTEGER NOT NULL DEFAULT 0, bio_on INTEGER NOT NULL DEFAULT 0, first_name TEXT NOT NULL DEFAULT '', last_name TEXT NOT NULL DEFAULT '', about TEXT NOT NULL DEFAULT '', last TEXT NOT NULL DEFAULT '')`,
  `CREATE TABLE tjobs(id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, name TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '', src TEXT NOT NULL DEFAULT '', interval_min INTEGER NOT NULL DEFAULT 60, enabled INTEGER NOT NULL DEFAULT 0, last_run INTEGER NOT NULL DEFAULT 0, last_msg INTEGER NOT NULL DEFAULT 0, cursor INTEGER NOT NULL DEFAULT 0, src_msg INTEGER NOT NULL DEFAULT 0, prev TEXT NOT NULL DEFAULT '')`,
  `CREATE TABLE ttargets(id INTEGER PRIMARY KEY AUTOINCREMENT, job_id INTEGER NOT NULL, k TEXT NOT NULL, cid TEXT NOT NULL, h TEXT NOT NULL DEFAULT '0', title TEXT NOT NULL DEFAULT '')`,
  `CREATE TABLE wgroups(id INTEGER PRIMARY KEY AUTOINCREMENT, k TEXT NOT NULL, cid TEXT NOT NULL, h TEXT NOT NULL DEFAULT '0', title TEXT NOT NULL DEFAULT '', pts INTEGER NOT NULL DEFAULT 0, welcome_on INTEGER NOT NULL DEFAULT 0, welcome_text TEXT NOT NULL DEFAULT '')`,
  `CREATE TABLE areact(target INTEGER PRIMARY KEY, emoji TEXT NOT NULL)`,
  `CREATE TABLE gorders(id INTEGER PRIMARY KEY AUTOINCREMENT, max_stars INTEGER NOT NULL, qty INTEGER NOT NULL DEFAULT 1, bought INTEGER NOT NULL DEFAULT 0, spent INTEGER NOT NULL DEFAULT 0, until INTEGER NOT NULL DEFAULT 0, enabled INTEGER NOT NULL DEFAULT 1, names TEXT NOT NULL DEFAULT '["*"]', min_price INTEGER NOT NULL DEFAULT 125, status TEXT NOT NULL DEFAULT 'active')`,
  `CREATE TABLE glog(id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT '', title TEXT NOT NULL DEFAULT '', num INTEGER NOT NULL DEFAULT 0, price INTEGER NOT NULL DEFAULT 0, detail TEXT NOT NULL DEFAULT '')`,
  `CREATE TABLE pvx(uid INTEGER PRIMARY KEY)`,
  `CREATE TABLE rels(id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER NOT NULL, target INTEGER NOT NULL, rel TEXT NOT NULL, gender TEXT NOT NULL DEFAULT 'male', name TEXT NOT NULL DEFAULT '')`
];
import { rmSync, existsSync } from 'node:fs';
const path = '/tmp/claude-0/-home-claude/fb5bfe75-0ec6-51ef-b105-348d945233fb/scratchpad/acl.db';
for (const x of ['', '-wal', '-shm']) if (existsSync(path + x)) rmSync(path + x);
const conn = openDb(path, ddl);
const get2 = async sql => conn.prepare(sql).get();
setApi(async m => (m === 'getMe' ? { id: 1, username: 'selfbot', is_bot: true } : {}));
const S = await import('../bots/self/tgcloud/lib/self_main.js');
const { OWNER } = await import('../bots/self/tgcloud/lib/kit.js');
conn.exec(`INSERT INTO account(id,api_id,api_hash,phone,session,ready) VALUES(1,1,'h','+98912','"S"',1)`);
conn.exec(`INSERT INTO settings VALUES('acl_on','1'),('acl_welcome','سلام! به‌زودی جواب می‌دم')`);
conn.exec(`INSERT INTO selfs(uid,ar_on,away_on,away_text) VALUES(${OWNER},1,1,'الان نیستم')`);
conn.exec(`INSERT INTO replies(uid,keyword,answer,exact) VALUES(${OWNER},'قیمت','قیمت‌ها در کانال است',0)`);

const bannerOps = []; let buys = [], queue = [], sent = [], posts = [], fwds = [], says = [], reacts = [], dels = [], gq = [];
let inl = [], failInline = false;
setAccount(async (op, a) => {
  if (op === 'me') return { id: 555, first: 'ب', last: '', premium: false };
  if (op === 'inline') { inl.push(a); if (failInline) throw new Error('BOT_INLINE_DISABLED'); return {}; }
  if (op === 'diff') { const r = a.state ? { state: '{"pts":2}', msgs: queue, users: [{ id: 11, hash: '99', bot: false, name: 'علی' }, { id: 12, hash: '98', bot: true, name: 'ب' }, { id: 13, hash: '97', bot: false, name: 'ج' }] } : { state: '{"pts":1}', msgs: [], users: [] }; queue = []; return { ...r, session: undefined }; }
  if (op === 'send') { sent.push(a); return {}; }
  if (op === 'say') { says.push(a); if (a.k === 'u') sent.push({ uid: Number(a.id), hash: a.h, text: a.text }); return {}; }
  if (op === 'reactIn') { reacts.push(a); return {}; }
  if (op === 'del') { dels.push(a); return {}; }
  if (op === 'member') return { member: a.uid === 11 };
  if (op === 'who') return { from: 77, name: 'رضا', bot: false, hash: '5' };
  if (op === 'gpoll') { const r = { chans: [{ id: '601', pts: 9, msgs: gq, users: [{ id: 77, hash: '5', bot: false, name: 'رضا' }] }] }; gq = []; return r; }
  if (op === 'dialogs') return { chats: [{ k: 'g', id: '501', h: '7', t: 'گروه الف' }, { k: 'ch', id: '502', h: '8', t: 'کانال ب' }] };
  if (op === 'post') { posts.push(a); return {}; }
  if (op === 'resolve') return { k: 'ch', id: '900', h: '5', t: 'منبع' };
  if (op === 'history') return { last: 20, ids: a.min ? [21, 22] : [] };
  if (op === 'pvs') return { chats: [{ k: 'u', id: '801', h: '1', t: 'پ۱' }, { k: 'u', id: '802', h: '2', t: 'پ۲' }] };
  if (op === 'analyze') return { total: 100, days: 3, top: [{ id: 1, n: 40, last: Math.floor(Date.now() / 1000), name: 'علی', username: 'ali' }] };
  if (op === 'bannerCopy') { bannerOps.push(a); return { id: 777, kind: '🖼 عکس', text: 'نمونه' }; }
  if (op === 'giftCatalog') return { items: [{ id: '1', t: 'گربه', min: 100 }, { id: '2', t: 'سگ', min: 200 }] };
  if (op === 'giftHunt') { buys.push(a); return { bought: [{ slug: 'Cat-1', title: 'گربه', num: 7, price: 150, order: a.orders[0].id }], failed: [], scanned: 2, cursor: 2, cheapest: { stars: 150, title: 'گربه' }, balance: 900 }; }
  if (op === 'fwd') { fwds.push(a); return {}; }
  return {};
});
// اولین نظرسنجی فقط وضعیت را می‌گیرد
assert.equal(await S.tick(), 'relax'); assert.equal(sent.length, 0);
queue = [{ id: 1, chat: 0, uid: 11, from: 11, out: false, text: 'قیمت چنده؟', date: 1 }, { id: 2, chat: 0, uid: 12, from: 12, out: false, text: 'سلام', date: 1 }, { id: 3, chat: 0, uid: 11, out: true, text: 'خودم', date: 1 }];
assert.equal(await S.tick(), 'turbo');
assert.deepEqual(sent.map(x => x.text), ['سلام! به‌زودی جواب می‌دم', 'قیمت‌ها در کانال است']); // بات و پیام خروجی نادیده
assert.equal(sent[0].uid, 11); assert.equal(sent[0].hash, '99');
sent.length = 0;
queue = [{ id: 4, chat: 0, uid: 11, from: 11, out: false, text: 'سلام', date: 2 }];
await S.tick();
assert.deepEqual(sent.map(x => x.text), ['الان نیستم']); // خوشامد دوباره نمی‌رود؛ منشی تازه
// خاموش
conn.exec(`UPDATE settings SET value='0' WHERE key='acl_on'`);
queue = [{ id: 5, chat: 0, uid: 11, from: 11, out: false, text: 'قیمت', date: 3 }]; sent.length = 0;
assert.notEqual(await S.tick(), 'fast'); assert.equal(sent.length, 0);
// ── موتور زنده: دستورهای مالک، گروه تحت نظر، ری‌اکشن، خوشامد، جوین اجباری ──
conn.exec(`UPDATE settings SET value='1' WHERE key='acl_on'`); conn.exec(`DELETE FROM replies`); conn.exec(`DELETE FROM away_seen`); conn.exec(`UPDATE selfs SET away_on=0`);
conn.exec(`DELETE FROM settings WHERE key='acl_welcome'`);
conn.exec(`INSERT INTO wgroups(k,cid,h,title,welcome_on,welcome_text) VALUES('g','601','9','گ',1,'خوش اومدی {نام_کاربر}')`);
queue = [{ id: 10, chat: 0, uid: 5, out: true, from: 0, text: "پاسخ 'سلام' علیک", date: 1 }]; await S.tick();
assert.equal((await get2('SELECT answer FROM replies')).answer, 'علیک'); assert.equal(dels.length, 1); // دستور پاک شد
// اکانت دوم: هویتِ اکانت (555) با مالک ربات فرق دارد؛ پیام ورودی‌ای که از خودِ اکانت (۵۵۵) باشد پاسخ نمی‌گیرد، ولی مالک ربات (یک کاربر عادی برای این اکانت) پاسخ می‌گیرد
sent.length = 0; queue = [{ id: 40, chat: 0, uid: 555, from: 555, out: false, text: 'قیمت', date: 9 }]; await S.tick(); assert.equal(sent.length, 0, 'پیام ذخیره‌شدهٔ خودِ اکانت');
calls.length = 0; queue = [{ id: 11, chat: 0, uid: 5, out: true, from: 0, text: 'پنل', date: 1 }]; await S.tick();
assert.equal(inl.length, 1); assert.equal(inl[0].bot, 'selfbot'); assert.ok(!calls.some(c => c.m === 'sendMessage' && /Auto AD/.test(c.p.text || '')), 'inline باز شد؛ پیوی لازم نیست');
queue = [{ id: 11, chat: 0, uid: 5, out: true, from: 0, text: 'پنل', date: 1 }]; await S.tick(); assert.equal(inl.length, 1, 'یک پیام از دو مسیر، یک بار اجرا');
queue = [{ id: 21, chat: 1, k: 'g', cid: '777', h: '5', out: true, from: 0, text: 'پنل', scan: true, date: 1 }]; await S.tick(); assert.equal(inl.length, 2); assert.equal(inl[1].k, 'g'); assert.equal(inl[1].h, '5'); assert.deepEqual(inl[1].delIds, [21]);
queue = [{ id: 22, chat: 0, uid: 555, from: 555, out: false, text: 'پنل', date: 1 }]; await S.tick(); assert.equal(inl.length, 3, 'پنل در پیام‌های ذخیره‌شده (بدون پرچم out)'); assert.equal(inl[2].id, '555');
failInline = true; calls.length = 0; queue = [{ id: 12, chat: 0, uid: 5, out: true, from: 0, text: 'پنل', date: 1 }]; await S.tick(); failInline = false;
assert.ok(calls.some(c => c.m === 'sendMessage' && c.p.chat_id === OWNER && /پنل سلف/.test(c.p.text) && /Auto AD/.test(JSON.stringify(c.p.reply_markup))), 'inline خاموش ← پنل در پیوی');
// inline_query مالک → یک نتیجه با پنل؛ دیگران خالی؛ callback inline با inline_message_id ویرایش می‌شود
calls.length = 0; await S.onInlineQuery({ id: 'i1', from: { id: OWNER }, query: 'panel' });
const ia = calls.find(c => c.m === 'answerInlineQuery'); assert.equal(ia.p.results.length, 1); assert.match(ia.p.results[0].input_message_content.message_text, /پنل سلف/); assert.ok(ia.p.results[0].reply_markup.inline_keyboard.length);
calls.length = 0; await S.onInlineQuery({ id: 'i2', from: { id: 999 }, query: 'panel' }); assert.equal(calls.find(c => c.m === 'answerInlineQuery').p.results.length, 0);
calls.length = 0; await S.onCallback({ id: 'q', from: { id: OWNER }, data: 's:chat', inline_message_id: 'IM1' });
assert.ok(calls.some(c => c.m === 'editMessageText' && c.p.inline_message_id === 'IM1' && /Auto chat/.test(c.p.text)));
gq = [{ id: 30, chat: 1, k: 'g', cid: '601', from: 77, out: false, text: 'سلام بچه‌ها', date: 5 }, { id: 31, chat: 1, k: 'g', cid: '601', from: 77, out: false, text: '', date: 5, join: [77] }];
conn.exec(`INSERT INTO areact(target,emoji) VALUES(77,'🔥')`); await S.tick();
assert.ok(reacts.some(r => r.msg === 30 && r.emoji === '🔥')); assert.ok(says.some(x => x.text === 'علیک' && x.reply === 30)); assert.ok(says.some(x => x.text === 'خوش اومدی رضا'));
assert.equal((await get2('SELECT pts FROM wgroups')).pts, 9);
// جوین اجباری PV: غیرعضو پاک می‌شود و پیام می‌گیرد؛ عضو (uid 11) عبور می‌کند
conn.exec(`INSERT INTO settings VALUES('pv_on','1'),('pv_chan','mych')`); says.length = 0; dels.length = 0;
queue = [{ id: 40, chat: 0, uid: 13, from: 13, out: false, text: 'سلام', date: 6 }]; await S.tick();
assert.equal(dels.length, 1); assert.ok(says[0].text.includes('mych'));
says.length = 0; dels.length = 0; queue = [{ id: 41, chat: 0, uid: 11, from: 11, out: false, text: 'سلام', date: 7 }]; await S.tick();
assert.equal(dels.length, 0); assert.ok(says.some(x => x.text === 'علیک'));
conn.exec(`UPDATE settings SET value='0' WHERE key='pv_on'`); conn.exec(`UPDATE settings SET value='0' WHERE key='acl_on'`);
// ── تبچی ──
const T = await import('../bots/self/tgcloud/lib/tabchi.js');
const { kvSet } = await import('../bots/self/tgcloud/lib/kit.js');
const msg = (text) => ({ from: { id: OWNER }, chat: { id: OWNER }, text, message_id: 1 });
const cb = data => ({ id: 'q', data, from: { id: OWNER }, message: { chat: { id: OWNER }, message_id: 5 } });
await T.tbCallback(cb('s:tbn:ad'));
let jobs = await T.jobsOf(); assert.ok(await T.tbMessage(msg('تبلیغ ما'), { a: 'tbebody', id: jobs[0].id }));
jobs = await T.jobsOf(); assert.equal(jobs.length, 1); assert.equal(jobs[0].enabled, 0);
await T.tbCallback(cb(`s:tbg:${jobs[0].id}`)); assert.equal((await T.jobsOf())[0].enabled, 0); // بدون مقصد روشن نمی‌شود
await T.tbCallback(cb(`s:tbt:${jobs[0].id}:0`));
await T.tbCallback(cb(`s:tbx:${jobs[0].id}:0`)); await T.tbCallback(cb(`s:tbx:${jobs[0].id}:1`));
await T.tbCallback(cb(`s:tbg:${jobs[0].id}`)); assert.equal((await T.jobsOf())[0].enabled, 1);
conn.exec(`UPDATE settings SET value='0' WHERE key='acl_on'`);
assert.equal(await S.tick(), 'fast');
assert.deepEqual(posts.map(p => p.id), ['501', '502']); assert.equal(posts[0].text, 'تبلیغ ما');
posts.length = 0; assert.equal(await S.tick(), 'fast'); assert.equal(posts.length, 0); // هنوز موعد نشده
// فاصلهٔ کمتر از حداقل رد می‌شود
assert.ok(await T.tbMessage(msg('0'), { a: 'tbeint', id: jobs[0].id })); assert.equal((await T.jobsOf())[0].interval_min, 60);
// فوروارد: اولین بار فقط نقطهٔ شروع؛ بار بعد پست‌های تازه فوروارد می‌شوند
await T.tbCallback(cb('s:tbn:fwd'));
const fj = (await T.jobsOf()).find(j => j.kind === 'fwd'); assert.ok(await T.tbMessage(msg('@srcchan'), { a: 'tbsrc', id: fj.id }));
conn.exec(`INSERT INTO ttargets(job_id,k,cid,h,title) VALUES(${fj.id},'g','501','7','گروه الف')`);
conn.exec(`UPDATE tjobs SET enabled=1 WHERE id=${fj.id}`);
await S.tick(); assert.equal(fwds.length, 0); assert.equal((await T.jobsOf()).find(j => j.kind === 'fwd').last_msg, 20);
conn.exec(`UPDATE tjobs SET last_run=0 WHERE id=${fj.id}`);
await S.tick(); assert.equal(fwds.length, 1); assert.deepEqual(fwds[0].ids, [21, 22]);
// حالت «همهٔ گروه‌ها + پیوی‌ها» در تبچی
conn.exec(`DELETE FROM tjobs`); conn.exec(`DELETE FROM ttargets`);
await kvSet('tb_dlg', [{ k: 'g', id: '501', h: '7', t: 'گروه الف' }, { k: 'ch', id: '502', h: '8', t: 'کانال ب' }], 600);
conn.exec(`INSERT INTO tjobs(kind,name,body,enabled,interval_min) VALUES('ad','x','بنر همه',1,60)`);
const aj = conn.prepare('SELECT id FROM tjobs').get();
await T.tbCallback(cb(`s:tbm:${aj.id}:both`)); // انتخاب مستقیم «گروه‌ها + پیوی‌ها»
posts.length = 0; await S.tick();
assert.deepEqual(posts.map(p => p.k + p.id), ['g501', 'u801', 'u802']); // کانال نه
// بنر هر نوع پیام: در خود اکانت گرفته و در Saved ذخیره می‌شود
const AC = await import('../bots/self/tgcloud/lib/acct.js');
conn.exec(`INSERT INTO tjobs(kind,name) VALUES('ad','تبلیغ جدید')`); const bj = conn.prepare("SELECT id FROM tjobs WHERE name='تبلیغ جدید'").get();
await kvSet('tb_pend', { job: bj.id, until: Math.floor(Date.now() / 1000) + 100 });
assert.ok(await AC.captureBanner({ id: 60, chat: 0, uid: 11, out: true, text: '', reply: 0 }, { k: 'u', id: '11', h: '1' }));
const bjr = conn.prepare('SELECT src_msg,prev FROM tjobs WHERE id=?').get(bj.id); assert.equal(bjr.src_msg, 777); assert.ok(bjr.prev.includes('عکس')); assert.equal(bannerOps[0].self, false);
// آنالیز گروه
const UI = await import('../bots/self/tgcloud/lib/acct_ui.js');
const [at] = await UI.analysisRun(0); assert.ok(at.includes('علی') && at.includes('40'));
const [ah, akb] = await UI.analysisHome(); assert.ok(ah.includes('سندر و آنالیز') && JSON.stringify(akb).includes('s:anask') && JSON.stringify(akb).includes('s:anx:0'));
{ const [, rk] = await UI.analysisRun('saved'); const j = JSON.stringify(rk); for (const n of [10, 30, 50, 100, 1000]) assert.ok(j.includes(`s:ann:${n}`), n); assert.ok(j.includes('خطر از دست رفتن اکانت'));
  const edits = []; const dq = d => ({ id: 'q', data: d, from: { id: OWNER }, message: { chat: { id: OWNER }, message_id: 9 } });
  assert.ok(await UI.acctCallback(dq('s:ann:1000'), { tierOf: async () => 'vip' })); assert.equal((await (await import('../bots/self/tgcloud/lib/kit.js')).kvGet('analysis:last')).selected, 30); // بدون تأیید انتخاب نمی‌شود
  assert.ok(await UI.acctCallback(dq('s:ann:1000:y'), { tierOf: async () => 'vip' })); assert.equal((await (await import('../bots/self/tgcloud/lib/kit.js')).kvGet('analysis:last')).selected, 1000);
  assert.ok(await UI.acctCallback(dq('s:ann:10'), { tierOf: async () => 'vip' })); }
const [at2] = await UI.analysisRun('saved'); assert.ok(at2.includes('علی'));
sent.length = 0; assert.ok(await UI.acctMessage({ from: { id: OWNER }, chat: { id: OWNER }, text: '@somegroup' }, { a: 'ac_anref' }));
// خرید خودکار گیفت: فقط زیر سقف
conn.exec(`UPDATE tjobs SET enabled=0`);
const G = await import('../bots/self/tgcloud/lib/gifts.js');
const cbq = data => ({ id: 'x', from: { id: OWNER }, data, message: { message_id: 5, chat: { id: OWNER } } });
assert.ok(await G.gfCallback(cbq('s:gfn'), { tierOf: async () => 'vip' }));
assert.ok(await G.gfCallback(cbq('s:gft:0:0'), { tierOf: async () => 'vip' })); assert.ok(await G.gfCallback(cbq('s:gfok'), { tierOf: async () => 'vip' }));
assert.ok(await G.gfMessage(msg('100'), { a: 'gfmin' })); assert.ok(await G.gfMessage(msg('200'), { a: 'gfmax' }));
assert.ok(await G.gfCallback(cbq('s:gfdu:24'), { tierOf: async () => 'vip' }));
const ord = conn.prepare('SELECT * FROM gorders').get(); assert.equal(ord.min_price, 125 > 100 ? 125 : 100); assert.equal(ord.max_stars, 200); assert.equal(JSON.parse(ord.names)[0], 'سگ');
assert.equal(await G.gfTick(), 'fast');
assert.equal(buys[0].orders[0].ids[0], '2'); assert.equal(conn.prepare('SELECT bought FROM gorders').get().bought, 1);
assert.equal(conn.prepare("SELECT COUNT(*) n FROM glog WHERE status='bought'").get().n, 1);
for (const d of ['s:gf', 's:gfs', 's:gfl', 's:gfsp', 's:gfp:80', `s:gfo:${ord.id}`, `s:gfg:${ord.id}`, `s:gfe:${ord.id}:3`]) assert.ok(await G.gfCallback(cbq(d), { tierOf: async () => 'vip' }), d);
assert.ok(await G.gfCallback(cbq('s:gfq'), { tierOf: async () => 'vip' })); assert.ok(await G.gfMessage(msg('380'), { a: 'gfqmax' }));
assert.equal(conn.prepare('SELECT COUNT(*) n FROM gorders WHERE qty>=100000').get().n, 1);
// پنل شروع: اکانت واردشده → داشبورد کامل؛ بدون ورود ولی با API → صفحهٔ ورود (نه راهنمای Business)
calls.length = 0;
await S.onMessage({ message_id: 1, from: { id: OWNER, first_name: 'م' }, chat: { id: OWNER, type: 'private' }, text: '/start' });
const dash = calls.filter(c => c.m === 'sendMessage').at(-1);
// /start مالک = پنل کنترل ربات (نه پنل اکانت)؛ پنل اکانت جدا از «🎛 پنل اکانت اصلی»
assert.match(dash.p.text, /پنل مالک سلف‌ساز/); assert.ok(!/Auto AD/.test(dash.p.text));
for (const d of ['s:ol:0', 's:oa', 's:ou', 's:op', 's:stats', 's:set', 's:otl', 's:acc']) assert.ok(JSON.stringify(dash.p.reply_markup).includes(d), d);
calls.length = 0; await S.onCallback({ id: 'q', from: { id: OWNER }, data: 's:acc', message: { message_id: 5, chat: { id: OWNER } } });
const accv = calls.filter(c => c.m === 'editMessageText').pop().p; dash.p = { text: accv.text, reply_markup: accv.reply_markup };
assert.match(dash.p.text, /پنل سلف/); assert.match(dash.p.text, /Auto AD/); assert.match(dash.p.text, /پلن/);
const datas = JSON.stringify(dash.p.reply_markup).match(/[sg]:[a-z:0-9_]+/g);
for (const d of ['s:tabchi', 's:gf', 's:chat', 's:clk', 's:tools', 's:help']) assert.ok(datas.includes(d), d);
for (const d of ['s:ai', 'g:w', 's:acp', 's:aci', 's:own', 's:acl']) assert.ok(!datas.includes(d), 'نباید در پنل اکانت باشد: ' + d);
assert.match(dash.p.text, /Self panel/); assert.match(dash.p.text, /On off/); assert.match(dash.p.text, /Time/);
calls.length = 0; await S.onCallback({ id: 'q', from: { id: OWNER }, data: 's:tabchi', message: { message_id: 5, chat: { id: OWNER } } });
const tabv = calls.filter(c => c.m === 'editMessageText').pop().p; assert.ok(JSON.stringify(tabv.reply_markup).includes('s:ads') && JSON.stringify(tabv.reply_markup).includes('s:fwds'), 'تبلیغات و فوروارد دو دکمهٔ جدا');
for (const t of ['Auto AD | تبچی', 'Auto Nft | خرید', 'Auto chat | چت', 'Story | وضعیت', 'ابزار ها | Tools', 'Halp | راهنما']) assert.ok(JSON.stringify(dash.p.reply_markup).includes(t), t);
conn.exec(`UPDATE account SET ready=0, session=''`); conn.exec(`UPDATE account SET api_id=123456, api_hash='${'a'.repeat(32)}'`);
calls.length = 0;
await S.onMessage({ message_id: 2, from: { id: OWNER, first_name: 'م' }, chat: { id: OWNER, type: 'private' }, text: '/start' });
const login0 = calls.filter(c => c.m === 'sendMessage').at(-1);
assert.match(login0.p.text, /پنل مالک سلف‌ساز/);
// بدون ورود، «پنل اکانت اصلی» صفحهٔ ورود را نشان می‌دهد
calls.length = 0; await S.onCallback({ id: 'q', from: { id: OWNER }, data: 's:acc', message: { message_id: 5, chat: { id: OWNER } } });
const login = { p: calls.filter(c => c.m === 'editMessageText').pop().p };
assert.match(login.p.text, /ورود اکانت/); assert.doesNotMatch(login.p.text, /Chat Automation/); assert.ok(JSON.stringify(login.p.reply_markup).includes('ac:start'));
// حتی اگر API ID/HASH هم هنوز ثبت نشده باشد، مالک باید داشبورد کامل مدیریت را ببیند.
conn.exec(`UPDATE account SET ready=0, session='', api_id=0, api_hash=''`);
calls.length = 0;
await S.onMessage({ message_id: 3, from: { id: OWNER, first_name: 'م' }, chat: { id: OWNER, type: 'private' }, text: '/start' });
const bare = calls.filter(c => c.m === 'sendMessage').at(-1);
assert.match(bare.p.text, /پنل مالک سلف‌ساز/);
assert.ok(JSON.stringify(bare.p.reply_markup).includes('s:ol:0'));
conn.exec(`UPDATE account SET ready=1, session='"S"', api_id=123456, api_hash='${'a'.repeat(32)}'`);
console.log('Self dashboard OK');
// پنل مالک به سبک پایتون
conn.exec(`INSERT INTO users(uid,name,allowed,until,tier) VALUES(901,'علی',1,0,'normal'),(902,'رضا',0,${Math.floor(Date.now() / 1000) + 5 * 86400},'pro')`);
const oc = async data => { calls.length = 0; await S.onCallback({ id: 'q', from: { id: OWNER }, data, message: { message_id: 5, chat: { id: OWNER } } }); return calls.filter(c => c.m === 'editMessageText').at(-1)?.p; };
let v = await oc('s:own'); assert.match(v.text, /پنل مالک سلف‌ساز/); assert.ok(JSON.stringify(v.reply_markup).includes('s:ol:0'));
v = await oc('s:ol:0'); assert.match(JSON.stringify(v.reply_markup), /s:oc:901/); assert.match(JSON.stringify(v.reply_markup), /🔴/);
v = await oc('s:oc:902'); assert.match(v.text, /Pro/);
await oc('s:oct:902'); assert.equal(conn.prepare('SELECT allowed FROM users WHERE uid=902').get().allowed, 1);
const u0 = conn.prepare('SELECT until FROM users WHERE uid=902').get().until; await oc('s:ocd:902:30'); assert.equal(conn.prepare('SELECT until FROM users WHERE uid=902').get().until, u0 + 30 * 86400);
await oc('s:ocd:902:-7'); assert.equal(conn.prepare('SELECT until FROM users WHERE uid=902').get().until, u0 + 23 * 86400);
await oc('s:ocp:902:vip'); assert.equal(conn.prepare('SELECT tier FROM users WHERE uid=902').get().tier, 'vip');
await oc('s:ocxy:902'); assert.deepEqual({ ...conn.prepare('SELECT allowed,until,tier FROM users WHERE uid=902').get() }, { allowed: 0, until: 0, tier: 'normal' });
// پنل به‌سبک پایتون: زیرصفحه‌ها
v = await oc('s:chat'); assert.match(v.text, /Auto chat/); assert.ok(JSON.stringify(v.reply_markup).includes('s:prel')); assert.ok(JSON.stringify(v.reply_markup).includes('s:ai'), 'AI کنار پاسخ خودکار');
v = await oc('s:tabchi'); assert.match(v.text, /Auto AD/); assert.ok(JSON.stringify(v.reply_markup).includes('s:an:0'));
v = await oc('s:tools'); assert.match(v.text, /Tools/); assert.match(v.text, /پنل/);
v = await oc('s:clk'); assert.match(v.text, /Story/); assert.ok(JSON.stringify(v.reply_markup).includes('s:pfx:name_on'));
v = await oc('s:prel'); assert.match(v.text, /عشق/); v = await oc('s:prx'); assert.match(v.text, /ری‌اکشن خودکار/);
v = await oc('s:acc'); assert.match(v.text, /Auto AD/);
v = await oc('s:op:pro'); assert.match(v.text, /Pro/);
console.log('Self owner panel OK');
console.log('Self account listener OK');
