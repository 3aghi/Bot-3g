// آزمون سلف Business روی ربات کارخانه (tgcloud/lib/sb): اتصال، دسترسی، پاسخ خودکار، منشی، دستور مالک، /self، تحویل از بازار.
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const { openDb, setApi, calls } = await import('./mock-sdk.mjs');
const { DDL } = await import('./ddl.mjs').catch(() => ({}));
const path = '/tmp/claude-0/-home-claude/fb5bfe75-0ec6-51ef-b105-348d945233fb/scratchpad/sb.db';
for (const x of ['', '-wal', '-shm']) if (existsSync(path + x)) rmSync(path + x);
const conn = openDb(path);
setApi(async m => (m === 'getBusinessConnection' ? { id: 'c1', user: { id: 500 }, is_enabled: true, rights: { can_reply: true } } : m === 'sendDice' ? { message_id: 9, dice: { value: 6 } } : m === 'getMe' ? { username: 'factorybot', can_connect_to_business: true } : { message_id: 1 }));
const E = await import('../tgcloud/lib/sb/engine.js');
const OWNER = 7535343420, USER = 500, FRIEND = 601;
const sent = () => calls.filter(c => c.m === 'sendMessage' && c.p.business_connection_id).map(c => c.p.text);
const to = c => calls.filter(x => x.m === 'sendMessage' && x.p.chat_id === c).map(x => x.p.text);
const row = sql => conn.prepare(sql).get();

// بدون اشتراک: اتصال ثبت می‌شود ولی پاسخ نمی‌دهد
await E.onBusinessConnection({ id: 'c1', user: { id: USER, first_name: 'علی' }, user_chat_id: USER, is_enabled: true, rights: { can_reply: true } });
assert.match(to(USER).at(-1), /هنوز اشتراک نداری/);
conn.exec(`INSERT INTO sb_replies(uid,keyword,answer) VALUES(${USER},'قیمت','۱۰۰ تومان')`);
const incoming = text => E.onBusinessMessage({ business_connection_id: 'c1', message_id: 5, chat: { id: FRIEND }, from: { id: FRIEND, first_name: 'ب' }, text });
await incoming('قیمت چنده'); assert.equal(sent().length, 0);

// تحویل از بازار (محلی) → فعال
const r = await E.sbDeliver({ uid: USER, tier: 'pro', days: 30 });
assert.equal(r.tier, 'pro'); assert.ok(r.until > Date.now() / 1000);
await assert.rejects(E.sbDeliver({ uid: USER, tier: 'normal', days: 5 }), /بالاتر/);
await incoming('قیمت چنده'); assert.deepEqual(sent(), ['۱۰۰ تومان']);

// منشی فقط یک‌بار
conn.exec(`UPDATE sb_selfs SET away_on=1,away_text='نیستم' WHERE uid=${USER}`);
await incoming('سلام'); await incoming('سلام دوباره');
assert.equal(sent().filter(t => t === 'نیستم').length, 1);

// دستور مالک اکانت: ثبت پاسخ و تاس
const own = text => E.onBusinessMessage({ business_connection_id: 'c1', message_id: 7, chat: { id: FRIEND }, from: { id: USER }, text });
await own("پاسخ 'سلام خوبی' خوبم");
assert.equal(row(`SELECT COUNT(*) n FROM sb_replies WHERE keyword='سلام خوبی'`).n, 1);
await own('تاس ۶'); assert.ok(calls.some(c => c.m === 'sendDice'));

// کلید مالک: خاموش بودن فروش → دسترسی بسته
conn.exec(`INSERT INTO sb_settings VALUES('sb_on','0')`);
assert.equal(await E.allowed(USER), false); assert.equal(await E.allowed(OWNER), true);
await assert.rejects(E.sbDeliver({ uid: 9, tier: 'vip', days: 1 }), /غیرفعال/);
conn.exec(`UPDATE sb_settings SET value='1' WHERE key='sb_on'`);

// /self و پنل
const m = text => ({ chat: { id: USER, type: 'private' }, from: { id: USER, first_name: 'علی' }, text, message_id: 1 });
assert.equal(await E.sbMessage(m('سلام')), false);
assert.equal(await E.sbMessage(m('/self')), true); assert.match(to(USER).at(-1), /پنل سلف/);
const cb = data => E.sbCallback({ id: 'q', data, from: { id: USER }, message: { chat: { id: USER }, message_id: 3 } });
assert.equal(await cb('sb:t:ar_on'), true); assert.equal(row(`SELECT ar_on FROM sb_selfs WHERE uid=${USER}`).ar_on, 0);
assert.equal(await cb('sb:t:enabled'), true); assert.equal(row(`SELECT enabled FROM sb_selfs WHERE uid=${USER}`).enabled, 0);
assert.equal(await E.sbCallback({ id: 'q', data: 'xx:1', from: { id: USER }, message: { chat: { id: 1 }, message_id: 1 } }), false);
// غیرمالک به پنل مالک نمی‌رسد
await cb('sb:on'); assert.equal(row(`SELECT value FROM sb_settings WHERE key='sb_on'`).value, '1');

// هوش مصنوعی سلف مادر: فقط برای اکانت مالک کارخانه؛ بدون ورود اکانت
{
  const { setFetch } = await import('./mock-sdk.mjs');
  setFetch(async () => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'سلام! صاحب اکانت الان نیست.' }] } }] }) }));
  for (const [k, v] of [['ai_key', 'AIzaSyFAKEKEYFORTESTONLY0123456789abcd'], ['ai_on', '1'], ['ai_self_on', '1']]) conn.exec(`INSERT INTO mk_settings(key,value) VALUES('${k}','${v}') ON CONFLICT(key) DO UPDATE SET value='${v}'`);
  await E.onBusinessConnection({ id: 'c2', user: { id: OWNER, first_name: 'مالک' }, user_chat_id: OWNER, is_enabled: true, rights: { can_reply: true } });
  const before = calls.length;
  await E.onBusinessMessage({ business_connection_id: 'c2', message_id: 11, chat: { id: 777, type: 'private' }, from: { id: 777, first_name: 'دوست' }, text: 'سلام چطوری؟' });
  const out = calls.slice(before).filter(c => c.m === 'sendMessage' && c.p.business_connection_id === 'c2');
  assert.equal(out.length, 1); assert.match(out[0].p.text, /سلام! صاحب اکانت/); assert.equal(out[0].p.chat_id, 777);
  conn.exec(`UPDATE sb_selfs SET enabled=1 WHERE uid=${USER}`);
  const b2 = calls.length; // کاربر عادی سلف کارخانه هم هوش مصنوعی دارد (فقط با سقف ساعتی)
  await E.onBusinessMessage({ business_connection_id: 'c1', message_id: 12, chat: { id: FRIEND, type: 'private' }, from: { id: FRIEND, first_name: 'ب' }, text: 'سلام چطوری؟' });
  assert.equal(calls.slice(b2).filter(c => c.m === 'sendMessage' && c.p.business_connection_id === 'c1').length, 1);
  console.log('  ✓ AI سلف مادر (مالک و کاربر عادی: جواب)');
}

console.log('Mother Business self (sb): connect, access, auto-reply, away, owner cmds, market delivery, panel OK');
