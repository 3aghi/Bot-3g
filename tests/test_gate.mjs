// آزمون قفل ورود (gate.js / gate_cfg.js / owner_gate.js / gate_routes.js): تگ، جوین، کپچا، شماره، دستگاه؛ پیوی، تب‌های مینی‌اپ، پنل مالک، فرمان به فرزندها.
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const { openDb, setApi, calls } = await import('./mock-sdk.mjs');
const path = '/tmp/claude-0/-home-claude/8d25287e-fb4b-5db6-8b6d-1e75cd7d6eed/scratchpad/dgate.db';
for (const x of ['', '-wal', '-shm']) if (existsSync(path + x)) rmSync(path + x);
const conn = openDb(path);
let joined = false, pushed = [];
setApi(async (m, p) => (m === 'getChatMember' ? { status: joined ? 'member' : 'left' } : { message_id: 1 }));
globalThis.__saghiHost = () => ({ setGlobalJoin: async c => { pushed.push(c); return true; } });
const OWNER = 7535343420, U = 701;
conn.exec(`INSERT OR REPLACE INTO factory_settings(key,value,updatedAt) VALUES('global_join','{"on":true,"ch":[{"chat_id":-1001,"title":"کانال اصلی","url":"https://t.me/chan"}]}',1)`);
const G = await import('../tgcloud/lib/gate.js'), C = await import('../tgcloud/lib/gate_cfg.js'), OG = await import('../tgcloud/lib/owner_gate.js');
const mini = (await import('../tgcloud/endpoints/mini.js')).default;
const user = (id, name = 'علی') => ({ id, first_name: name, last_name: '' });
const call = (id, m, p, b, q) => mini({ m, p, b, q }, { initData: { user: user(id) } });
const sent = () => calls.filter(c => c.m === 'sendMessage' || c.m === 'editMessageText').map(c => c.p);

// ۰) پیش‌فرض خاموش: هیچ‌چیز بسته نیست
assert.equal((await G.scopeNeed('pm', user(U))).length, 0);

// ۱) پیوی: همه شرط‌ها روشن
await C.saveCfg({ on: true, tag: { on: true, text: '@Saghi' }, join: { on: true }, captcha: { on: true }, phone: { on: true, ir: true }, device: { on: true, max: 1 }, scope: { pm: true, child: true, tabs: { fun: true, earn: true } } });
let need = await G.scopeNeed('pm', user(U)); assert.deepEqual(need.map(n => n.k), ['tag', 'join', 'captcha', 'phone']); // device فقط مینی‌اپ
assert.equal((await G.scopeNeed('pm', user(OWNER))).length, 0); // مالک معاف
let nb = sent().length;
assert.equal(await G.gatePm({ from: user(U), chat: { id: U, type: 'private' }, text: '/start' }), true);
const card = sent().slice(nb).find(p => /شرط‌ها/.test(p.text)); assert.ok(card);
const flat = card.reply_markup.inline_keyboard.flat(); assert.ok(flat.some(b => b.url === 'https://t.me/chan')); assert.ok(flat.some(b => /^gu:a:\d+$/.test(b.callback_data)));
assert.ok(sent().slice(nb).some(p => p.reply_markup?.keyboard?.[0]?.[0]?.request_contact)); // دکمهٔ ارسال شماره
assert.equal(await G.gatePm({ from: user(OWNER), chat: { id: OWNER, type: 'private' }, text: '/start' }), false);
assert.equal(await G.gatePm({ from: user(U), chat: { id: U, type: 'private' }, successful_payment: {} }), false); // پرداخت بسته نمی‌شود

// ۲) رفع شرط‌ها
joined = true; need = await G.scopeNeed('pm', user(U, 'علی @Saghi'), { force: true }); assert.deepEqual(need.map(n => n.k), ['captcha', 'phone']);
const cap = await G.newCaptcha(U); const [a, op, b] = cap.q.replace(' = ?', '').split(' '); const ans = op === '+' ? +a + +b : +a * +b;
assert.equal((await G.passCaptcha(user(U), ans + 100)).ok, false);
await G.newCaptcha(U); assert.equal((await G.passCaptcha(user(U), 12345)).ok, false); // سؤال یک‌بارمصرف
const c2 = await G.newCaptcha(U); const [a2, o2, b2] = c2.q.replace(' = ?', '').split(' '); assert.equal((await G.passCaptcha(user(U), o2 === '+' ? +a2 + +b2 : +a2 * +b2)).ok, true);
assert.equal(await G.gatePm({ from: user(U), chat: { id: U }, contact: { user_id: 999, phone_number: '98912' } }), true); // شمارهٔ دیگران رد
assert.deepEqual((await G.scopeNeed('pm', user(U, '@Saghi'))).map(n => n.k), ['phone']);
await G.gatePm({ from: user(U, '@Saghi'), chat: { id: U }, contact: { user_id: U, phone_number: '+1 555 000 1111' } });
assert.deepEqual((await G.scopeNeed('pm', user(U, '@Saghi'))).map(n => n.k), ['phone']); // فقط +98
await G.gatePm({ from: user(U, '@Saghi'), chat: { id: U }, contact: { user_id: U, phone_number: '+98 912 000 1111' } });
assert.equal((await G.scopeNeed('pm', user(U, '@Saghi'))).length, 0);

// ۳) مینی‌اپ: تب‌های روشن بسته، بقیه و مسیرهای پایه باز
await assert.rejects(() => call(702, 'GET', '/api/mini/income'), /GATE:earn/);
await assert.rejects(() => call(702, 'GET', '/api/mini/fun/state'), /GATE:fun/);
await call(702, 'GET', '/api/mini/me'); // مسیر پایه آزاد
let st = await call(702, 'GET', '/api/mini/gate', undefined, { dev: 'devAAAAAAAA' });
assert.equal(st.tabs.earn.ok, false); assert.equal(st.tabs.build.on, false); assert.ok(st.need.some(n => n.k === 'device'));
assert.equal((await call(OWNER, 'GET', '/api/mini/gate')).on, false); // مالک معاف
// کپچا + دستگاه: سقف ۱ حساب برای هر دستگاه
const solve = async id => { const q = await call(id, 'GET', '/api/mini/gate/captcha'); const [x, o, y] = q.q.replace(' = ?', '').split(' '); return call(id, 'POST', '/api/mini/gate/answer', { a: o === '+' ? +x + +y : +x * +y, dev: 'devAAAAAAAA' }); };
assert.equal((await solve(U)).ok, true);
const r2 = await solve(702); assert.equal(r2.ok, false); assert.match(r2.error, /سقف/);
// فرزندها: payload
const P = C.childPayload(await C.loadCfg()); assert.deepEqual(P, { tag: '@Saghi', cap: true, ph: true, phir: true, jn: true });

// ۴) پنل مالک: روشن/خاموش و ارسال به میزبان
const q = d => ({ id: 'q', from: { id: OWNER }, data: d, message: { chat: { id: OWNER }, message_id: 5 } });
pushed = []; assert.equal(await OG.gateCallback(q('gt:on')), true); assert.equal((await C.loadCfg()).on, false); assert.equal(pushed.at(-1).g, null);
await OG.gateCallback(q('gt:on')); assert.equal((await C.loadCfg()).on, true); assert.equal(pushed.at(-1).g.tag, '@Saghi');
await OG.gateCallback(q('gt:s:child')); assert.equal(pushed.at(-1).g, null);
await OG.gateCallback(q('gt:all')); assert.ok(Object.values((await C.loadCfg()).scope.tabs).every(Boolean));
await OG.gateCallback(q('gt:tabs')); await OG.gateCallback(q('gt:max')); assert.equal((await C.loadCfg()).device.max, 2);
assert.equal(await OG.gateCallback({ ...q('gt:on'), from: { id: U } }), true); // غیرمالک: فقط هشدار، تغییری نمی‌کند
assert.equal((await C.loadCfg()).on, true);
console.log('test_gate OK');
