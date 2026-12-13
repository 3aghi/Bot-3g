// آزمون چک: بلوکه/تسویه/برگشت، دعوت، شرط‌ها (جوین، کپچا، شماره، دستگاه)، لغو، چک مالک، مینی‌اپ و پیوی.
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const { openDb, setApi, setFetch, calls } = await import('./mock-sdk.mjs');
const path = '/tmp/claude-0/-home-claude/8d25287e-fb4b-5db6-8b6d-1e75cd7d6eed/scratchpad/dcheck.db';
for (const x of ['', '-wal', '-shm']) if (existsSync(path + x)) rmSync(path + x);
openDb(path);
let member = false;
setApi(async (m, p) => {
  if (m === 'getMe') return { id: 999, username: 'mother_bot' };
  if (m === 'getChat') return { id: -1001, title: 'کانال تست', username: 'testchan' };
  if (m === 'getChatMember') return { status: p.user_id === 999 ? 'administrator' : (member ? 'member' : 'left') };
  return { message_id: 1 };
});
const W = await import('../tgcloud/lib/wallet/core.js'), C = await import('../tgcloud/lib/checks.js'), G = await import('../tgcloud/lib/gate.js');
const CC = C;
const mini = (await import('../tgcloud/endpoints/mini.js')).default;
const { run } = await import('../tgcloud/lib/wallet/sql.js');
const OWNER = 7535343420, A = 701, B = 702, Cc = 703, D = 704, E = 705;
const N = W.NANO;
for (const u of [A, B, Cc, D, E]) await W.ensureUser(u);
await W.adminAdjust(A, 'ton', 20 * N, 1);
const ipSeen = {}; globalThis.__saghiHost = () => ({ ipClaim: async (k, u) => { const n = ipSeen[k] ??= {}; if (n.owner && n.owner !== u) return { dup: true }; n.owner = u; return { ok: true }; }, ipRelease: async (k, u) => { if ((ipSeen[k] || {}).owner === u) delete ipSeen[k].owner; } });
const bal = async u => (await W.balance(u, 'ton')) / N;
const rejects = async (p, re) => { try { await p; } catch (e) { assert.ok(e instanceof C.CkErr, 'CkErr expected: ' + e); if (re) assert.match(e.message, re); return; } assert.fail('should reject'); };

// ۱) ساخت: n=4 ، فعال‌سازی ۱ ، دعوت ۳ ← ۱۶ تون بلوکه
await rejects(C.createCheck(A, { cur: 'ton', n: 4, act: 0, ref: 0 }), /بیشتر از صفر/);
await rejects(C.createCheck(A, { cur: 'ton', n: 100, act: 1, ref: 3 }), /موجودی کافی نیست/);
const { check, total } = await C.createCheck(A, { cur: 'ton', n: 4, act: '1', ref: '3' });
assert.equal(total, 16 * N); assert.equal(await bal(A), 4);
const id = Number(check.id);
// ۲) B با دعوتِ C فعال می‌کند ← B:1 ، C:3
let r = await C.claim(B, id, { ref: Cc }); assert.ok(r.ok); assert.equal(await bal(B), 1); assert.equal(await bal(Cc), 3);
// ۳) D بدون دعوت ← D:1 و ۳ به سازنده برمی‌گردد
r = await C.claim(D, id, {}); assert.ok(r.ok); assert.equal(await bal(D), 1); assert.equal(await bal(A), 7);
await rejects(C.claim(B, id, { ref: Cc }), /قبلاً/);
await rejects(C.claim(A, id, {}), /خودت/);
// دعوت‌کنندهٔ خود فعال‌کننده نادیده گرفته می‌شود (سهم برمی‌گردد)
r = await C.claim(E, id, { ref: E }); assert.ok(r.ok); assert.equal(await bal(E), 1); assert.equal(await bal(A), 10);
// ۴) لغو: ۳ از ۴ مصرف شد ← ۴ برمی‌گردد؛ مجموع پول ثابت می‌ماند
const cn = await C.cancelCheck(A, id); assert.equal(cn.back, 4 * N); assert.equal(await bal(A), 14);
assert.equal((await bal(A)) + (await bal(B)) + (await bal(Cc)) + (await bal(D)) + (await bal(E)), 20);
await rejects(C.claim(Cc, id, {}), /لغو/);
await rejects(C.cancelCheck(A, id), /فعال نیست|لغو/);
await rejects(C.cancelCheck(B, id), /مال تو نیست|فعال نیست/);

// ۵) فقط جایزهٔ فعال‌سازی (دعوت ۰) و تکمیل ظرفیت
const c2 = Number((await C.createCheck(A, { cur: 'ton', n: 1, act: 2, ref: 0 })).check.id); assert.equal(await bal(A), 12);
assert.ok((await C.claim(B, c2, { ref: Cc })).ok); assert.equal(await bal(Cc), 3); assert.equal(await bal(B), 3);
await rejects(C.claim(D, c2, {}), /تکمیل/);
// فقط جایزهٔ دعوت (فعال‌سازی ۰)
const c3 = Number((await C.createCheck(A, { cur: 'ton', n: 2, act: 0, ref: 1 })).check.id);
assert.ok((await C.claim(Cc, c3, { ref: B })).ok); assert.equal(await bal(B), 4); assert.equal(await bal(Cc), 3);

// ۶) شرط‌ها (تیک‌دار): جوین + شماره + دستگاه + کپچا؛ ترتیب: شماره ← جوین ← مینی‌اپ ← کپچا
const c4 = Number((await C.createCheck(A, { cur: 'ton', n: 5, act: 1, ref: 0, channels: ['@testchan'], cap: true, phone: true, dev: true })).check.id);
r = await C.claim(D, c4, {}); assert.equal(r.ok, false);
assert.deepEqual(r.items.map(n => [n.k, n.ok]), [['phone', false], ['join', false], ['dev', false], ['captcha', false]]);
assert.equal(r.items.find(n => n.k === 'captcha').q, undefined); // کپچا تا انجام بقیه قفل است
await rejects(C.verifyNet(D, c4, ''), /دستگاه/); // بدون شناسهٔ دستگاه
member = true; await G.setPhone(D, '989120000000');
await C.verifyNet(D, c4, 'devAAAA1111');
r = await C.claim(D, c4, {}); assert.equal(r.ok, false); assert.ok(r.items.filter(n => n.k !== 'captcha').every(n => n.ok)); assert.ok(r.items.find(n => n.k === 'captcha').q);
r = await C.claim(D, c4, { a: 99999 }); assert.equal(r.ok, false); assert.match(r.error, /جواب/);
const ans = String(await W.setting(`gcap:${D}`)).split(':')[0];
const before = await bal(D);
r = await C.claim(D, c4, { a: ans }); assert.ok(r.ok); assert.equal(await bal(D), before + 1);
// همان دستگاه برای کاربر دیگر ممنوع
await G.setPhone(E, '989121111111');
await rejects(C.verifyNet(E, c4, 'devAAAA1111'), /^شما قبلاً این چک را فعال کرده‌ای/); // پیام عمداً «دستگاه» نمی‌گوید
assert.ok(calls.some(c => c.m === 'sendMessage' && c.p.chat_id === OWNER && /شک به تقلب/.test(c.p.text) && c.p.text.includes(String(E)))); // مالک خبردار شد
member = false; await C.verifyNet(E, c4, 'devBBBB2222'); r = await C.claim(E, c4, {}); assert.ok(r.items.find(n => n.k === 'join' && !n.ok));
// کانال نامعتبر
await rejects(C.createCheck(A, { cur: 'ton', n: 1, act: 1, ref: 0, channels: ['not a channel!'] }), /معتبر نیست/);
await rejects(C.createCheck(A, { cur: 'ton', n: 1, act: 1, ref: 0, channels: Array.from({ length: 11 }, (_, i) => '@chan' + i + 'abc') }), /حداکثر/);

// IP: یک شبکه = یک حساب (دو حساب با یک IP روی یک چک)
const c6 = Number((await C.createCheck(A, { cur: 'ton', n: 3, act: 1, ref: 0, ipc: true })).check.id);
r = await C.claim(E, c6, {}); assert.equal(r.ok, false); assert.ok(r.items.some(n => n.k === 'ip' && !n.ok && n.miniOnly));
await C.verifyNet(B, c6, ''); assert.ok((await C.claim(B, c6, {})).ok);
ipSeen['c' + c6].owner = B; // همان شبکه
await rejects(C.verifyNet(D, c6, ''), /^شما قبلاً این چک را فعال کرده‌ای/); assert.equal(await C.hasClaimed(c6, D), false);

// ۷) چک مالک: رایگان، موجودی کم نمی‌شود، لغو چیزی برنمی‌گرداند
const ob = await bal(OWNER);
const oc = Number((await C.createCheck(OWNER, { cur: 'ton', n: 3, act: 5, ref: 5 })).check.id); assert.equal(await bal(OWNER), ob);
assert.ok((await C.claim(E, oc, {})).ok); assert.equal(await bal(E), 6); assert.equal(await bal(OWNER), ob); // سهم دعوتِ بدون دعوت‌کننده سوخت
const oc2 = await C.cancelCheck(OWNER, oc); assert.equal(oc2.free, true); assert.equal(await bal(OWNER), ob);

// ۸) استارز: عدد اعشاری رد می‌شود
await rejects(C.createCheck(A, { cur: 'stars', n: 1, act: '0.5', ref: 0 }), /نامعتبر/);

await W.adminAdjust(A, 'ton', 20 * N, 1);
// ۹) مینی‌اپ
const user = id => ({ id, first_name: 'کاربر' });
const call = (id, m, p, b) => mini({ m, p, b }, { initData: { user: user(id) } });
let g = await call(B, 'GET', '/api/mini/checks'); assert.ok(Array.isArray(g.active) && g.bot === 'mother_bot');
const cr = await call(A, 'POST', '/api/mini/checks/create', { cur: 'ton', n: 2, act: 0.5, ref: 0.5, channels: [], cap: false, pub: true, title: 'تست' }); assert.ok(cr.ok && /start=c[a-z2-9]{10}$/.test(cr.link) && !cr.link.includes('701'));
g = await call(B, 'GET', '/api/mini/checks'); assert.ok(g.active.some(c => c.id === cr.id && c.title === 'تست'));
const cl = await call(E, 'POST', '/api/mini/checks/claim', { id: cr.id, ref: B }); assert.ok(cl.ok && cl.got === 0.5);
await assert.rejects(call(E, 'POST', '/api/mini/checks/claim', { id: cr.id }), /قبلاً/);
const cx = await call(A, 'POST', '/api/mini/checks/cancel', { id: cr.id }); assert.ok(cx.ok);
const tk = await call(B, 'POST', '/api/mini/checks/ticket', {}); assert.match(tk.ticket, /^702\.\d{10}\.[0-9a-f]{64}$/);
// قفل ورود روی تب درآمد برای این مسیرها هم اعمال می‌شود
const GR = await import('../tgcloud/lib/mini/gate_routes.js'); assert.equal(GR.tabOf('/api/mini/checks/claim'), 'earn');

// ۱۰) لینک کدی: بدون آیدی عددی، مخصوص هر چک، فقط بعد از فعال‌کردن
const c5 = Number((await C.createCheck(A, { cur: 'ton', n: 3, act: 1, ref: 1 })).check.id);
await rejects(C.refCode(c5, B), /اول خودت/);            // فعال‌نکرده لینک نمی‌گیرد
const codeA = await C.refCode(c5, A);                    // سازنده لینک اشتراک می‌گیرد
assert.match(codeA, /^[a-z2-9]{10}$/); assert.equal(await C.refCode(c5, A), codeA);
assert.ok((await C.claim(B, c5, {})).ok);
const codeB = await C.refCode(c5, B); assert.notEqual(codeB, codeA);
const link = await C.refLink(c5, B); assert.match(link, /^https:\/\/t\.me\/mother_bot\?start=c[a-z2-9]{10}$/); assert.ok(!link.includes('701') && !link.includes('702'));
const c7 = Number((await C.createCheck(A, { cur: 'ton', n: 3, act: 1, ref: 1 })).check.id);
assert.ok((await C.claim(B, c7, {})).ok); assert.notEqual(await C.refCode(c7, B), codeB); // هر چک، لینک جدا
assert.deepEqual(await C.resolveCode(codeB), { id: c5, uid: B });

// ۱۱) پیوی: لینک /start c<code>، کارت تیک‌دار، پول واقعی، بدون ref_ ربات
const sent = () => calls.filter(c => c.m === 'sendMessage' || c.m === 'editMessageText').map(c => c.p);
const newcomer = 790;
let nb = sent().length;
assert.equal(await CC.ckMessage({ from: user(newcomer), chat: { id: newcomer, type: 'private' }, text: `/start c${codeB}` }), true);
assert.equal((await W.user(newcomer)).ref_by, null); // با لینک چک آمد؛ زیرمجموعهٔ ref_ ربات نیست
const card = sent().slice(nb).pop(); assert.match(card.text, new RegExp('چک #' + c5));
assert.ok(card.reply_markup.inline_keyboard.flat().some(b => b.callback_data === `ck:c:${c5}`));
nb = sent().length; const b0 = await bal(B);
const cq = (uid, data) => ({ id: 'q' + Math.random(), from: user(uid), data, message: { chat: { id: uid, type: 'private' }, message_id: 5 } });
assert.equal(await CC.ckCallback(cq(newcomer, `ck:c:${c5}`)), true);
assert.equal(await bal(B), b0 + 1); assert.equal(await bal(newcomer), 1); // دعوت‌کننده از کد پیدا شد
assert.ok(sent().slice(nb).some(p => /فعال شد/.test(p.text) && /<blockquote>/.test(p.text) && /واقعی/.test(p.text)));
assert.ok(calls.some(c => c.m === 'sendMessage' && c.p.chat_id === B && /جایزهٔ دعوت/.test(c.p.text)));
// کارت تیک‌دار برای چک با شرط
const c8 = Number((await C.createCheck(A, { cur: 'ton', n: 2, act: 1, ref: 0, phone: true, cap: true, ipc: true })).check.id);
nb = sent().length; await CC.ckCallback(cq(791, `ck:c:${c8}`));
const t8 = sent().slice(nb).find(p => /فعال‌سازی چک/.test(p.text)).text; assert.match(t8, /⬜ 📱/); assert.match(t8, /⬜ 🌐/);
assert.ok(sent().slice(nb).some(p => JSON.stringify(p.reply_markup || '').includes('web_app')));
// منوی چک‌ها و ساخت مرحله‌ای
nb = sent().length; await CC.ckCallback(cq(A, 'ck:menu')); assert.ok(sent().slice(nb).some(p => /چک‌ها/.test(p.text)));
await CC.ckCallback(cq(A, 'ck:nc:ton'));
assert.equal(await CC.ckMessage({ from: user(A), chat: { id: A, type: 'private' }, text: '۵ 0.1 0.2' }), true);
nb = sent().length; await CC.ckCallback(cq(A, 'ck:t:cap'));
assert.ok(sent().slice(nb).some(p => /کپچا: روشن/.test(p.text)));
const a0 = await bal(A); await CC.ckCallback(cq(A, 'ck:go'));
assert.ok(Math.abs(a0 - (await bal(A)) - 1.5) < 1e-9);

// ۱۲) تنبیه متقلب: ممنوعیت چک (با دستگاه)، قفل تب درآمد، مسدودی همهٔ اکانت‌ها، رفع، پیام به مدیر
await W.adminAdjust(A, 'ton', 40 * N, 1);
const OG = await import('../tgcloud/lib/owner_gate.js');
const c9 = Number((await C.createCheck(A, { cur: 'ton', n: 5, act: 1, ref: 0, dev: true })).check.id);
await C.verifyNet(791, c9, 'devCHEAT0001'); assert.ok((await C.claim(791, c9, {})).ok);   // 791 با این دستگاه فعال کرد
await G.blockChecks(791, 'test');
const cPlain = Number((await C.createCheck(A, { cur: 'ton', n: 5, act: 1, ref: 0 })).check.id);
await rejects(C.claim(791, cPlain, {}), /محدود/);                                                 // خود 791 دیگر نمی‌تواند چک دیگری بگیرد
const c10 = Number((await C.createCheck(A, { cur: 'ton', n: 5, act: 1, ref: 0, dev: true })).check.id);
await rejects(C.verifyNet(791, c10, 'devOTHER0002'), /محدود/);
await W.ensureUser(793); await rejects(C.verifyNet(793, c10, 'devCHEAT0001'), /محدود/);       // اکانت جدید روی همان دستگاه هم بسته است
await G.freeUser(791); await C.verifyNet(793, c10, 'devCHEAT0001');                           // بعد از رفع، آزاد
// قفل تب درآمد
await G.setRestrict(794, { earn: true }); await W.ensureUser(794);
await assert.rejects(call(794, 'GET', '/api/mini/checks'), /محدود/);
await G.setRestrict(794, { earn: false }); await call(794, 'GET', '/api/mini/checks');
// مسدودی همهٔ اکانت‌های هم‌دستگاه (795 و 796 یک دستگاه)
for (const u of [795, 796]) await W.ensureUser(u);
const c11 = Number((await C.createCheck(A, { cur: 'ton', n: 5, act: 1, ref: 0, dev: true })).check.id);
await C.verifyNet(795, c11, 'devFAMILY0001'); await C.claim(795, c11, {});
await run("INSERT OR IGNORE INTO mk_gate_dev(dev,uid,ts) VALUES('devFAMILY0001',796,1)"); // 796 هم با همان دستگاه دیده شده
assert.deepEqual(await G.linkedAccounts(795), [796]);
const banned = await G.banCluster(795, 'x'); assert.deepEqual(banned.sort(), [795, 796]);
assert.equal((await W.user(796)).banned, 1); assert.equal((await W.user(795)).banned, 1);
// پیام به مدیر (حتی کاربر مسدود) + پاسخ مالک
const tkr = await call(795, 'POST', '/api/mini/ticket', { text: 'لطفاً محدودیت را رفع کنید' }); assert.ok(tkr.ok);
assert.ok(calls.some(c => c.m === 'sendMessage' && c.p.chat_id === OWNER && /پیام کاربر/.test(c.p.text) && JSON.stringify(c.p.reply_markup).includes(`tk:r:${tkr.id}`)));
const ocq = data => ({ id: 'o' + Math.random(), from: { id: OWNER }, data, message: { chat: { id: OWNER, type: 'private' }, message_id: 9 } });
assert.equal(await OG.gateCallback(ocq(`tk:r:${tkr.id}`)), true);
assert.equal(await OG.gateMessage({ from: { id: OWNER }, chat: { id: OWNER, type: 'private' }, text: 'بررسی شد، آزاد شدی' }), true);
assert.ok(calls.some(c => c.m === 'sendMessage' && c.p.chat_id === 795 && /پاسخ مدیر/.test(c.p.text)));
assert.equal(await OG.gateCallback(ocq('fd:free:795')), true); assert.equal((await W.user(795)).banned, 0);
assert.equal(await OG.gateCallback({ ...ocq('fd:ban:795'), from: { id: 123 } }), true); assert.equal((await W.user(795)).banned, 0); // غیرمالک اثری ندارد
// ۱۳) تشخیص شارژ تون (دکمهٔ مالک) حتی بدون آدرس/شبکه خطا نمی‌دهد
const TP = await import('../tgcloud/lib/mini/ton_poll.js');
// محیط Serverless URLSearchParams ندارد (باگ واقعی شارژ): بدون آن هم باید کار کند
const U0 = globalThis.URLSearchParams, F0 = globalThis.fetch; let seenUrl = '';
globalThis.URLSearchParams = undefined; setFetch(async u => { seenUrl = String(u); return { status: 200, json: async () => ({ ok: true, result: [], transactions: [], events: [] }) }; });
await W.setSetting('ton_address', 'UQBToBbK0pGv_qvTh4bvXpYWWIC2FJYVIc2XtfhLfkQ5eAAA');
const dg = await TP.diagnose(); globalThis.URLSearchParams = U0; setFetch(async () => { throw new Error('fetch not mocked'); });
assert.ok(!/URLSearchParams/.test(dg) && /✅ toncenter-v2/.test(dg), dg); assert.match(seenUrl, /^https:\/\//);
const dg0 = dg; assert.match(dg0, /آدرس دریافت/); assert.match(dg0, /قصد شارژ ثبت‌شده/);
assert.equal(await OG.gateCallback({ ...ocq('td:run') }), true);
assert.ok(calls.some(c => c.m === 'sendMessage' && c.p.chat_id === OWNER && /تشخیص شارژ تون/.test(c.p.text)));
console.log('test_checks OK');
