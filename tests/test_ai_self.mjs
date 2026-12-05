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
let n = 0; for (let i = 0; i < 10; i++) if (await A.aiReply(m('پیام ' + i, 50), 'pv', say, cap)) n++; assert.equal(n, 10, 'مالک بدون سقف');
// سقف کلی سلف
assert.equal(await A.aiReply(m('هی', 60), 'pv', say, async () => false), true, 'سقف کلی برای مالک اعمال نمی‌شود');
// خطای سرویس ⇒ ساکت + ثبت خطا
setAi(async () => { throw new Error('AI_NOT_ALLOWED'); });
assert.equal(await A.aiReply(m('الو', 70), 'pv', say, cap), false);
assert.match(await K.getS('ai_err'), /مالک کارخانه/); assert.equal(await K.getS('ai_denied'), '1'); await K.putS('ai_denied', '0');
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
// Business: هر کاربر جدا، بدون ورود اکانت؛ حافظهٔ گفتگو با استیکر/گیف؛ خاموشیِ یک کاربر روی دیگری اثر ندارد
{
  const sent = []; let capHits = 0;
  const s1 = { uid: 777 }, s2 = { uid: 888 };
  const mk = (uid, chatId, o) => ({ from: { id: o ? uid : 5000 + chatId }, chat: { id: chatId, type: 'private' }, ...o });
  await A.aiBizNote(s1, { from: { id: 9 }, chat: { id: 50 }, text: 'سلام عشقم', sticker: { emoji: '😍' } });
  await A.aiBizNote(s1, { from: { id: 777 }, chat: { id: 50 }, text: 'سلام جان دل' });
  await A.aiBizNote(s1, { from: { id: 9 }, chat: { id: 50 }, animation: {} });
  aiCalls.length = 0; setAi(async r => { aiCalls.push(r); return 'جان'; });
  const ok1 = await A.aiBizReply(s1, { from: { id: 9 }, chat: { id: 50 }, text: 'کجایی؟' }, t => sent.push(t), async () => { capHits++; return true; });
  assert.equal(ok1, true); assert.ok(sent[0].includes('پاسخ هوشمند') && capHits === 1);
  assert.ok(aiCalls[0].messages[0].text.includes('[استیکر 😍]') && aiCalls[0].messages[0].text.includes('[گیف]') && aiCalls[0].messages[0].text.includes('من: سلام جان دل'));
  // خاموش‌کردن کاربر ۷۷۷ فقط برای خودش
  const R = await A.aiCallback({ id: 'q', from: { id: 777 }, data: 's:ait', message: { message_id: 1, chat: { id: 777 } } }, async () => ['x', { inline_keyboard: [] }], async () => true);
  assert.equal(R, true);
  assert.equal(await A.aiBizReply(s1, { from: { id: 9 }, chat: { id: 50 }, text: 'سلام' }, t => sent.push(t), async () => true), false);
  assert.equal(await A.aiBizReply(s2, { from: { id: 9 }, chat: { id: 51 }, text: 'سلام' }, t => sent.push(t), async () => true), true);
  // کاربر غیرمجاز نمی‌تواند تنظیم کند
  await A.aiCallback({ id: 'q', from: { id: 999 }, data: 's:ait', message: { message_id: 1, chat: { id: 999 } } }, async () => ['x', {}], async () => false);
  assert.equal(await K.getS('ai_on.999', 'none'), 'none');
}
// رفیق: دستور دائمی، دستور ویژه، پیش‌نویس با تأیید
{
  const sent = []; setApi(async (m, p) => { sent.push([m, p]); return { message_id: 1 }; });
  conn.prepare("CREATE TABLE IF NOT EXISTS selfs_tmp(x)").run();
  const s1 = { uid: 700 };
  await A.aiBizNote(s1, { from: { id: 61 }, chat: { id: 61, first_name: 'علی' }, text: 'پول داری؟' });
  await A.aiBizNote(s1, { from: { id: 62 }, chat: { id: 62, first_name: 'سارا' }, text: 'سلام' });
  let outJ = '{"say":"باشه رفیق","rule":"اگر کسی پول خواست بگو ندارم","send":{"to":"علی","text":"فردا میبینمت"},"directive":{"to":"سارا","text":"گرم و صمیمی باش"}}';
  setAi(async r => { aiCalls.push(r); return outJ; });
  await A.aiPendingCb({ id: 'q', from: { id: 700 }, data: 's:aif', message: { message_id: 1, chat: { id: 700 } } }, async () => true);
  assert.equal(await A.aiFriendActive(700), true);
  assert.equal(await A.aiFriend({ from: { id: 700 }, chat: { id: 700 }, text: 'اگه کسی پول خواست بگو ندارم؛ به علی بگو فردا میبینمش؛ با سارا گرم باش' }), true);
  assert.ok(String(await K.getS('ai_rules.700')).includes('ندارم')); assert.ok(String(await K.getS('ai_dirs.700')).includes('گرم'));
  assert.ok(sent.some(([m, p]) => m === 'sendMessage' && String(p.text).includes('پیش‌نویس') && String(p.text).includes('فردا میبینمت')), 'پیش‌نویس به مالک نشان داده شود');
  assert.ok(!sent.some(([m, p]) => m === 'sendMessage' && Number(p.chat_id) === 61), 'بدون تأیید چیزی به علی نرود');
  // دستور ویژه در پاسخ به سارا + برچسب همیشگی
  outJ = 'تو جواب'; aiCalls.length = 0; const o2 = []; await K.putS('ai_label.700', '0');
  assert.equal(await A.aiBizReply(s1, { from: { id: 62 }, chat: { id: 62 }, text: 'چطوری؟' }, t => o2.push(t), async () => true), true);
  assert.ok(aiCalls.at(-1).system.includes('ندارم') && aiCalls.at(-1).system.includes('گرم و صمیمی') && o2[0].includes('پاسخ هوشمند'));
  // خروج
  assert.equal(await A.aiFriend({ from: { id: 700 }, chat: { id: 700 }, text: 'خروج' }), true); assert.equal(await A.aiFriendActive(700), false);
  assert.equal(await A.aiFriend({ from: { id: 700 }, chat: { id: 700 }, text: 'سلام' }), false);
}
console.log('ok test_ai_self');

// حالت اکانت: ثبت پیام‌های پیوی برای رفیق + ارسال پیش‌نویس با خود اکانت
await A.aiAcctNote({ chat: 0, uid: 555, text: 'سلام علی' }, { k: 'u', id: 555, h: '9' }, 'رضا');
await A.aiAcctNote({ chat: 0, uid: 555, out: 1, text: 'سلام رضا جان' }, { k: 'u', id: 555, h: '9' }, 'رضا');
assert.equal(((await K.kvGet('aicon:1')) || {})['555'].n, 'رضا'); assert.equal((await K.kvGet('aicx:1:555')).length, 2);
console.log('ok self AI account notes');
