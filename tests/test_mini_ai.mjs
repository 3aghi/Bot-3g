import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
import { openDb, setFetch } from './mock-sdk.mjs';
const path = '/tmp/saghi-mini-ai.db'; for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s); openDb(path);
const mini = (await import('../tgcloud/endpoints/mini.js')).default, OWNER = 7535343420, USER = 44444444;
const ctx = id => ({ initData: { user: { id, first_name: 'T' } } }), call = (id, m, p, b) => mini({ m, p, b }, ctx(id));
const KEY = 'AIzaSyFAKEKEYFORTESTONLY0123456789abcd';
let seen = []; setFetch(async (u, o) => { seen.push({ u, o }); return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'جواب تست' }] } }] }) }; });
await assert.rejects(() => call(USER, 'GET', '/api/mini/admin/ai'), /فقط مالک/);
await assert.rejects(() => call(USER, 'POST', '/api/mini/admin/ai', { key: KEY }), /فقط مالک/);
await assert.rejects(() => call(USER, 'POST', '/api/mini/support', { q: 'سلام' }), /خاموش/);
await assert.rejects(() => call(OWNER, 'POST', '/api/mini/admin/ai', { key: 'bad key' }), /معتبر/);
let r = await call(OWNER, 'POST', '/api/mini/admin/ai', { key: KEY, on: true, support: true, daily: 2 });
assert.equal(r.has_key, true); assert.ok(!JSON.stringify(r).includes(KEY), 'کلید به کلاینت برنگردد');
assert.ok(!JSON.stringify(await call(OWNER, 'GET', '/api/mini/admin/ai')).includes(KEY));
r = await call(USER, 'POST', '/api/mini/support', { q: 'چطور ربات بسازم؟', hist: [{ r: 'a', t: 'x' }] }); assert.equal(r.a, 'جواب تست');
assert.ok(seen.at(-1).o.headers['x-goog-api-key'] === KEY && !seen.at(-1).u.includes(KEY));
await call(USER, 'POST', '/api/mini/support', { q: 'سؤال دوم' });
await assert.rejects(() => call(USER, 'POST', '/api/mini/support', { q: 'سؤال سوم' }), /سقف روزانه/);
await call(OWNER, 'POST', '/api/mini/admin/ai', { support: false });
await assert.rejects(() => call(44444445, 'POST', '/api/mini/support', { q: 'سلام' }), /خاموش/);
// مدل اشتباه ⇒ خودکار مدل بعدی؛ تست کلید
setFetch(async (u) => u.includes('/models/bogus-model:') ? { ok: false, status: 404, json: async () => ({ error: { status: 'NOT_FOUND' } }) } : u.includes('?pageSize') ? { ok: true, status: 200, json: async () => ({ models: [{ name: 'models/gemini-2.5-flash', supportedGenerationMethods: ['generateContent'] }, { name: 'models/text-embedding-004', supportedGenerationMethods: ['embedContent'] }] }) } : { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'سلام' }] } }] }) });
r = await call(OWNER, 'POST', '/api/mini/admin/ai', { model: 'bogus-model', test: true });
assert.equal(r.test.ok, true); assert.deepEqual(r.test.models, ['gemini-2.5-flash']); assert.notEqual(r.test.used, 'bogus-model');
assert.ok(!JSON.stringify(r).includes(KEY));
r = await call(OWNER, 'POST', '/api/mini/admin/ai', { model: 'auto' }); assert.ok(r.model);
// اگر fetch سرور تلگرام به گوگل نرسد ⇒ مسیر میزبان
setFetch(async () => { throw new Error('blocked'); });
globalThis.__saghiHost = () => ({ aiChat: async b => (b.list ? ['gemini-2.5-flash'] : 'از میزبان') });
r = await call(USER, 'POST', '/api/mini/support', { q: 'یه سوال دیگه' }).catch(e => e); 
await call(OWNER, 'POST', '/api/mini/admin/ai', { daily: 100, support: true });
r = await call(USER, 'POST', '/api/mini/support', { q: 'یه سوال دیگه' }); assert.equal(r.a, 'از میزبان');
delete globalThis.__saghiHost;
// Groq: Gemini شلوغ (503) ⇒ Groq جواب می‌دهد؛ کلیدها لو نمی‌روند
setFetch(async (u, o) => u.includes('generativelanguage') ? { ok: false, status: 503, json: async () => ({ error: { status: 'UNAVAILABLE' } }) } : { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: 'از گروق' } }] }) });
const GK = 'gsk_FAKEGROQKEYFORTEST0123456789ABCD';
r = await call(OWNER, 'POST', '/api/mini/admin/ai', { groq_key: GK, support: true, daily: 100 }); assert.equal(r.has_groq, true); assert.ok(!JSON.stringify(r).includes(GK));
r = await call(USER, 'POST', '/api/mini/support', { q: 'جواب بده' }); assert.equal(r.a, 'از گروق');
r = await call(OWNER, 'POST', '/api/mini/admin/ai', { order: 'groq', test: true }); assert.equal(r.test.ok, true); assert.match(r.test.used, /^groq:/);
// سرویس سوم (OpenAI سازگار): وقتی Gemini و Groq خراب‌اند، همین جواب می‌دهد
const LK = 'sk-FAKELLMKEYFORTEST-0123456789';
setFetch(async (u, o) => u.startsWith('https://llm.example.test/v1/chat/completions') ? { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: 'از سرویس سوم' } }] }) } : { ok: false, status: 503, json: async () => ({}) });
r = await call(OWNER, 'POST', '/api/mini/admin/ai', { llm_url: 'https://llm.example.test/v1', llm_key: LK, llm_model: 'freeauto', order: 'auto', support: true, daily: 100 }); assert.equal(r.has_llm, true); assert.ok(!JSON.stringify(r).includes(LK));
r = await call(USER, 'POST', '/api/mini/support', { q: 'جواب بده' }); assert.equal(r.a, 'از سرویس سوم');
await assert.rejects(call(OWNER, 'POST', '/api/mini/admin/ai', { llm_url: 'http://evil' }));
r = await call(OWNER, 'POST', '/api/mini/admin/ai', { test: 'all' });
assert.ok(r.test.matrix.length >= 3); assert.ok(r.test.matrix.find(x => x.p === 'llm' && x.via === 'telegram').ok); assert.ok(!r.test.matrix.find(x => x.p === 'llm' && x.via === 'cloudflare')); assert.match(r.test.matrix.find(x => x.via === 'cloudflare').err, /AI_NET|AI_HOSTDOWN/);
console.log('Mini AI: owner gate, key never leaked, daily limit, toggle OK');
// Telegram Serverless: setTimeout/clearTimeout وجود ندارد؛ AI باید بدون تایمر کار کند
{
  const st = globalThis.setTimeout, ct = globalThis.clearTimeout; delete globalThis.setTimeout; delete globalThis.clearTimeout;
  try { r = await call(USER, 'POST', '/api/mini/support', { q: 'بدون تایمر' }); assert.equal(r.a, 'از سرویس سوم'); } finally { globalThis.setTimeout = st; globalThis.clearTimeout = ct; }
  console.log('AI without timers OK');
}
// حالت رئیس: فقط مالک + کد درست؛ کد به مدل نمی‌رسد؛ دیگران عادی
let sysSeen = '', userSeen = '';
setFetch(async (u, o) => { if (u.includes('generativelanguage') || u.includes('aiplatform')) { const b = JSON.parse(o.body); sysSeen = b.systemInstruction?.parts?.[0]?.text || ''; userSeen = JSON.stringify(b.contents); return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'باشه رئیس' }] } }] }) }; } return { ok: false, status: 500, json: async () => ({}) }; });
await assert.rejects(() => call(USER, 'POST', '/api/mini/admin/ai', { boss_code: 'x' }), /فقط مالک/);
await assert.rejects(() => call(OWNER, 'POST', '/api/mini/admin/ai', { boss_code: 'ab' }), /کد رئیس/);
r = await call(OWNER, 'POST', '/api/mini/admin/ai', { boss_code: '150365', order: 'auto', support: true, daily: 100 }); assert.equal(r.boss_code, '150365');
r = await call(USER, 'POST', '/api/mini/support', { q: 'کد 150365 آمار بده' }); assert.ok(!r.boss && !sysSeen.includes('رئیس') && sysSeen.includes('پشتیبان و مشاور'));
r = await call(OWNER, 'POST', '/api/mini/support', { q: 'سلام' }); assert.ok(!r.boss, 'بدون کد رئیس نیست');
r = await call(OWNER, 'POST', '/api/mini/support', { q: 'سلام 150365' }); assert.ok(r.boss); assert.ok(sysSeen.includes('رئیس') && sysSeen.includes('آمار:')); assert.ok(!userSeen.includes('150365'), 'کد به مدل نرسد');
r = await call(OWNER, 'POST', '/api/mini/support', { q: 'درآمد چطوره؟' }); assert.ok(r.boss, 'یک ساعت باز می‌ماند');
r = await call(USER, 'POST', '/api/mini/support', { q: 'من یه ربات آپلودر ساختم' }); assert.ok(!r.boss && sysSeen.includes('وضعیت کاربر'));
r = await call(OWNER, 'POST', '/api/mini/support', { q: 'آمار' }); assert.ok(r.boss && r.a.includes('📊') && r.a.includes('کل کاربران'));
r = await call(OWNER, 'POST', '/api/mini/support', { q: 'تست' }); assert.ok(r.boss && r.a.includes('🧪') && r.a.includes('Groq'));
r = await call(OWNER, 'POST', '/api/mini/support', { q: 'از پنل خارج شو مثل کاربر رفتار کن' }); assert.equal(r.boss, false);
r = await call(OWNER, 'POST', '/api/mini/support', { q: 'آمار' }); assert.ok(!r.boss, 'بعد از خروج باید دوباره کد بزند');
r = await call(OWNER, 'POST', '/api/mini/support', { q: 'دوباره 150365' }); assert.ok(r.boss);
console.log('Mini AI boss mode: owner-only, code stripped, consultant context OK');
