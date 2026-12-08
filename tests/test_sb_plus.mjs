// آزمون ابزارهای بیشتر سلف کارخانه (tgcloud/lib/sb/plus.js)
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const { openDb, setApi, calls } = await import('./mock-sdk.mjs');
const path = '/tmp/claude-0/-home-claude/8d25287e-fb4b-5db6-8b6d-1e75cd7d6eed/scratchpad/sbp.db';
for (const x of ['', '-wal', '-shm']) if (existsSync(path + x)) rmSync(path + x);
const conn = openDb(path);
setApi(async m => (m === 'getBusinessConnection' ? { id: 'c1', user: { id: 500 }, is_enabled: true, rights: { can_reply: true } } : { message_id: 1 }));
const E = await import('../tgcloud/lib/sb/engine.js');
const P = await import('../tgcloud/lib/sb/plus.js');
const V = await import('../tgcloud/lib/sb/vars.js');
const USER = 500, FRIEND = 601;
await E.onBusinessConnection({ id: 'c1', user: { id: USER, first_name: 'علی' }, user_chat_id: USER, is_enabled: true, rights: { can_reply: true } });
await E.sbDeliver({ uid: USER, tier: 'pro', days: 30 });
const biz = () => calls.filter(c => c.m === 'sendMessage' && c.p.business_connection_id).map(c => c.p.text);
const edits = () => calls.filter(c => c.m === 'editMessageText' && c.p.business_connection_id).map(c => c.p.text);
const pm = () => calls.filter(c => c.m === 'sendMessage' && c.p.chat_id === USER && !c.p.business_connection_id).map(c => c.p.text);
const inc = (text, id = 10, from = FRIEND) => P.plusBusinessMessage({ business_connection_id: 'c1', message_id: id, chat: { id: from, type: 'private', first_name: 'رضا' }, from: { id: from, first_name: 'رضا' }, text });
const out = (text, extra = {}) => P.plusBusinessMessage({ business_connection_id: 'c1', message_id: 77, chat: { id: FRIEND, type: 'private' }, from: { id: USER }, text, ...extra });

// متغیرها و پنجرهٔ ساعت
assert.match(V.fill('سلام {first}', { chat: { type: 'private', first_name: 'رضا' } }), /رضا/);
assert.ok(!V.fill('{time}', {}).includes('{'));
assert.ok(P.inWindow(23, 22, 8) && P.inWindow(3, 22, 8) && !P.inWindow(12, 22, 8) && P.inWindow(9, 8, 17) && !P.inWindow(17, 8, 17));

// دستورهای سریع
assert.equal(await out('سکه'), true); assert.match(edits().at(-1), /شیر|خط/);
assert.equal(await out('عدد ۱'), true); assert.match(edits().at(-1), /۱/);
assert.equal(await out('انتخاب الف | ب'), true); assert.match(edits().at(-1), /الف|ب/);
assert.equal(await out('سلام معمولی'), false); // چیز دیگری مصرف نمی‌شود
// متن آماده
await out('ذخیره متن س سلام {first}!');
await out(';س'); assert.match(edits().at(-1), /سلام/);
await out('لیست متن‌ها'); assert.match(edits().at(-1), /;س/);
await out('حذف متن س'); assert.equal(await out(';س'), false);
// ضدحذف
await P.plusCallback({ id: 'q', from: { id: USER }, data: 'sx:t:anti', message: { chat: { id: USER }, message_id: 3 } });
assert.equal(conn.prepare('SELECT anti FROM sb_plus WHERE uid=500').get().anti, 1);
await inc('پیام اول', 11);
await P.plusEdited({ business_connection_id: 'c1', message_id: 11, chat: { id: FRIEND }, from: { id: FRIEND, first_name: 'رضا' }, text: 'پیام ویرایش‌شده' });
assert.match(pm().at(-1), /ویرایش شد[\s\S]*پیام اول[\s\S]*ویرایش‌شده/);
await P.plusDeleted({ business_connection_id: 'c1', chat: { id: FRIEND }, message_ids: [11] });
assert.match(pm().at(-1), /حذف شد[\s\S]*ویرایش‌شده/);
// هشدار کلمه
await out('هشدار قیمت'); await inc('قیمت چنده', 12);
assert.match(pm().at(-1), /هشدار کلمه/);
// بی‌صدا: پاسخ خودکار نمی‌رود و مصرف می‌شود
conn.exec(`INSERT INTO sb_replies(uid,keyword,answer) VALUES(500,'قیمت','۱۰۰')`);
await out('بی‌صدا', { reply_to_message: { chat: { id: FRIEND }, from: { id: FRIEND, first_name: 'رضا' } } });
assert.equal(await inc('قیمت', 13), true);
await out('صدا', { reply_to_message: { chat: { id: FRIEND }, from: { id: FRIEND } } });
assert.equal(await inc('قیمت', 14), false);
// خوش‌آمد فقط برای اولین پیام یک مخاطب جدید
conn.exec(`UPDATE sb_plus SET welcome_on=1, welcome='خوش اومدی {first}'`);
const before = biz().length;
await inc('hi', 20, 700); assert.equal(biz().length, before + 1); assert.match(biz().at(-1), /خوش اومدی رضا/);
await inc('hi2', 21, 700); assert.equal(biz().length, before + 1);
// منشی زمان‌دار: بازهٔ ۲۴ ساعته → همیشه داخل بازه (from==to)
conn.exec(`UPDATE sb_plus SET welcome_on=0, sched_on=1, sched_from=5, sched_to=5, sched_text='خوابم'`);
const b2 = biz().length; await inc('x', 30, 800); await inc('y', 31, 800);
assert.equal(biz().length, b2 + 1); assert.match(biz().at(-1), /خوابم/);
// پنل و آمار
const [t] = await P.plusHome(USER); assert.match(t, /ابزارهای بیشتر/);
// حالت متنی پنل
await P.plusCallback({ id: 'q', from: { id: USER }, data: 'sx:hours', message: { chat: { id: USER }, message_id: 3 } });
assert.equal(await P.plusMessage({ chat: { id: USER, type: 'private' }, from: { id: USER }, text: '23 7' }), true);
const hh = conn.prepare('SELECT sched_from f,sched_to t FROM sb_plus WHERE uid=500').get(); assert.equal(hh.f, 23); assert.equal(hh.t, 7);
await P.plusCallback({ id: 'q', from: { id: USER }, data: 'sx:stats', message: { chat: { id: USER }, message_id: 3 } });
console.log('test_sb_plus OK');
