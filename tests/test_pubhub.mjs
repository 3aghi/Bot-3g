// سلف‌ساز عمومی: پنل مالک، وضعیت شارژ TON، دروازه (کپچا/شماره/جوین اجباری)
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const { openDb, setApi, calls } = await import('./mock-sdk.mjs');
const S = await import('../bots/self/tgcloud/schema.js');
const path = '/tmp/claude-0/-home-claude/8d25287e-fb4b-5db6-8b6d-1e75cd7d6eed/scratchpad/pubhub.db';
for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s);
openDb(path, Object.values(S).map(t => t.ddl()));
globalThis.__saghiOwnerId = () => 1;
const H = await import('../bots/self/tgcloud/lib/pubhub.js');
const K = await import('../bots/self/tgcloud/lib/kit.js');
let member = false;
setApi(async (m, p) => (m === 'getMe' ? { id: 5, username: 'sm_bot' } : m === 'getChatMember' ? { status: member ? 'member' : 'left' } : m === 'getChat' ? { id: -100, title: 'کانال', username: 'ch1' } : { message_id: 1 }));
const msg = (uid, text, extra = {}) => ({ from: { id: uid, first_name: 'U' }, chat: { id: uid, type: 'private' }, text, ...extra });
const cb = async (uid, data) => { calls.length = 0; const r = await H.pubCallback({ id: 'q', from: { id: uid, first_name: 'U' }, data, message: { message_id: 1, chat: { id: uid } } }); return [r, calls.slice()]; };
const said = re => calls.some(c => (c.m === 'sendMessage' || c.m === 'editMessageText') && re.test(c.p.text));
// خصوصی ⇒ دروازه ندارد
assert.equal(await H.pubMessage(msg(9, 'hi'), null), false);
// پنل مالک: TON خاموش با دلیل
let [r] = await cb(1, 'p:hub'); assert.equal(r, true); assert.ok(said(/شارژ با TON: 🔴/) && said(/نرخ/));
[r] = await cb(2, 'p:hub'); assert.ok(calls.some(c => c.m === 'answerCallbackQuery' && c.p.text === 'فقط مالک.'));
await cb(1, 'p:pub'); assert.ok(said(/عمومی/)); assert.equal(await K.flag('public'), true);
// جوین اجباری
await K.kvSet('st:1', { a: 'pj_add' }); calls.length = 0; assert.equal(await H.pubMessage(msg(1, '@channel1'), { a: 'pj_add' }), true); assert.ok(said(/ثبت شد/));
calls.length = 0; assert.equal(await H.pubMessage(msg(9, 'hi'), null), true); assert.ok(said(/عضویت در کانال/));
member = true; await K.kvDel('gj:9'); calls.length = 0; assert.equal(await H.pubMessage(msg(9, 'hi'), null), false);
// کپچا
await cb(1, 'p:cap'); calls.length = 0; assert.equal(await H.pubMessage(msg(9, 'hi'), null), true); assert.ok(said(/حاصل/));
const ans = Number(await K.kvGet('cap:9')); await cb(9, 'p:cap:' + (ans + 100)); assert.ok(said(/حاصل/), 'اشتباه ⇒ سؤال تازه');
const ans2 = Number(await K.kvGet('cap:9')); await cb(9, 'p:cap:' + ans2); assert.ok(said(/تأیید شد/));
assert.equal(await H.pubMessage(msg(9, 'hi'), null), false);
// شماره
await cb(1, 'p:ph'); calls.length = 0; assert.equal(await H.pubMessage(msg(9, 'hi'), null), true); assert.ok(said(/تأیید شماره/));
calls.length = 0; await H.pubMessage(msg(9, '', { contact: { user_id: 8, phone_number: '1' } }), null); assert.ok(said(/فقط شمارهٔ خودت/));
await H.pubMessage(msg(9, '', { contact: { user_id: 9, phone_number: '989121234567' } }), null);
assert.equal(await H.pubMessage(msg(9, 'hi'), null), false);
// مالک هیچ‌وقت بسته نمی‌شود
assert.equal(await H.pubMessage(msg(1, 'hi'), null), false);
console.log('pubhub OK');
