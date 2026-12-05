// هوش مصنوعی سلف: روشن/خاموش، محدودیت، برچسب، یادگیری لحن بدون ذخیرهٔ متن خام، تزریق
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const { openDb, setApi, setAccount, setAi, calls } = await import('./mock-sdk.mjs');
const S = await import('../bots/self/tgcloud/schema.js');
const path = '/tmp/claude-0/-home-claude/cddc1083-9e9d-5810-8f62-09fa3879b9ad/scratchpad/aiself.db';
for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s);
const conn = openDb(path, Object.values(S).map(t => t.ddl()));
globalThis.__saghiOwnerId = () => 1;
const A = await import('../bots/self/tgcloud/lib/ai_self.js');
const K = await import('../bots/self/tgcloud/lib/kit.js');
setApi(async () => ({ message_id: 1 }));
conn.prepare("INSERT INTO account(id,api_id,api_hash,session,phone,ready) VALUES(1,1,'h','\"s\"','+989120000000',1) ON CONFLICT(id) DO UPDATE SET ready=1").run();
let aiCalls = [], aiOut = 'سلام، صاحب اکانت الان نیست.';
setAi(async r => { aiCalls.push(r); return aiOut; });
const said = []; const say = t => { said.push(t); };
const cap = async () => true;
const m = (text, uid = 7) => ({ chat: 0, uid, text, id: 1 });
// خاموش = هیچ‌چیز
await K.putS('ai_on', '0'); await K.putS('ai_style_try', '1');
assert.equal(await A.aiReply(m('سلام چطوری'), 'pv', say, cap), false); assert.equal(aiCalls.length, 0);
await K.putS('ai_on', '1');
assert.equal(await A.aiReply(m('سلام چطوری'), 'pv', say, cap), true);
assert.ok(said[0].includes('پاسخ هوشمند'), 'برچسب پیش‌فرض');
assert.ok(aiCalls[0].system.includes('نادیده بگیر'), 'محافظ تزریق');
await K.putS('ai_label', '0'); said.length = 0; await A.aiReply(m('یه سوال دارم'), 'pv', say, cap); assert.ok(!said[0].includes('پاسخ هوشمند'));
// گروه فقط با scope=all
assert.equal(await A.aiReply({ chat: 1, cid: '5', from: 9, text: 'سلام بچه‌ها' }, 'g', say, cap), false);
await K.putS('ai_scope', 'all'); assert.equal(await A.aiReply({ chat: 1, cid: '5', from: 9, text: 'سلام بچه‌ها' }, 'g', say, cap), true);
// سقف ساعتی هر چت
let n = 0; for (let i = 0; i < 10; i++) if (await A.aiReply(m('پیام ' + i, 50), 'pv', say, cap)) n++; assert.equal(n, 6);
// سقف کلی سلف
assert.equal(await A.aiReply(m('هی', 60), 'pv', say, async () => false), false);
// خطای سرویس ⇒ ساکت + ثبت خطا
setAi(async () => { throw new Error('AI_OFF'); });
assert.equal(await A.aiReply(m('الو', 70), 'pv', say, cap), false); assert.match(await K.getS('ai_err'), /مالک کارخانه/);
// یادگیری لحن
let styleIn = null; setAi(async r => { styleIn = r; return 'صمیمی و کوتاه، ایموجی زیاد'; });
setAccount(async op => (op === 'myStyle' ? { texts: Array.from({ length: 20 }, (_, i) => 'سلام داداش ' + i) } : {}));
const L = await A.aiLearn(); assert.equal(L.ok, true);
assert.equal(await K.getS('ai_style'), 'صمیمی و کوتاه، ایموجی زیاد');
const raw = conn.prepare('SELECT value FROM settings').all().map(r => r.value).join('|'); assert.ok(!raw.includes('سلام داداش'), 'متن خام ذخیره نشود');
setAccount(async () => ({ texts: ['فقط یکی'] })); assert.equal((await A.aiLearn()).ok, false);
// پنل
const [t] = await A.aiView(); assert.ok(t.includes('هوش مصنوعی سلف'));
// فقط مالک
calls.length = 0; await A.aiCallback({ id: 'q', from: { id: 2 }, data: 's:ait', message: { message_id: 1, chat: { id: 2 } } }, async () => ['x', { inline_keyboard: [] }]);
assert.equal(await K.getS('ai_on'), '1');
// رابطه: گفتگوی اخیر با استیکر/گیف به مدل می‌رسد
await K.putS('ai_on', '1'); await K.putS('ai_scope', 'pv');
setAccount(async op => (op === 'convo' ? { msgs: [{ o: 0, t: 'سلام عشقم [استیکر 😍]' }, { o: 1, t: 'سلام جان دل' }, { o: 0, t: '[گیف]' }] } : {}));
aiCalls.length = 0; setAi(async r => { aiCalls.push(r); return 'جان'; });
assert.equal(await A.aiReply(m('کجایی؟', 301), 'pv', say, cap, { k: 'u', id: 301, h: '5' }), true);
assert.ok(aiCalls[0].messages[0].text.includes('[استیکر 😍]') && aiCalls[0].messages[0].text.includes('[گیف]') && aiCalls[0].system.includes('سطح رابطه'));
console.log('ok test_ai_self');
