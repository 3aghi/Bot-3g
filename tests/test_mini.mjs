// آزمون انتها‌به‌انتهای endpoint مینی‌اپ (mini) با SDK شبیه‌سازی‌شده: پروفایل، انتقال، برداشت، تصمیم مالک، شارژ استارز.
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const M = await import('./mock-sdk.mjs');
const path = '/tmp/claude-0/-home-claude/bd378857-6767-51be-a188-7a68bfe98591/scratchpad/mini.db';
for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s);
M.openDb(path);
M.setApi(async (m, p) => (m === 'getMe' ? { id: 1, username: 'SaghiFactoryBot' } : m === 'createInvoiceLink' ? 'https://t.me/$inv' : { ok: true }));
const W = await import('../tgcloud/lib/wallet/core.js');
await W.setSetting('usd_mode', '0');
const mini = (await import('../tgcloud/endpoints/mini.js')).default;
const { handleSuccessfulPayment } = await import('../tgcloud/lib/mini/payments.js');
const OWNER = 7535343420;
const ctx = (id, first = 'u' + id) => ({ initData: { user: { id, first_name: first, username: 'user' + id } } });
const call = (id, m, p, b, q) => mini({ m, p, b, q }, ctx(id));
const rejects = async (f, re) => assert.rejects(f, e => re.test(e.message));
let pass = 0; const ok = n => { pass++; console.log('  ✓', n); };

// پروفایل + لینک دعوت + کد کیف پول
const me = await call(101, 'GET', '/api/mini/me');
assert.equal(me.id, 101); assert.equal(me.is_factory_owner, false); assert.match(me.memo, /^SBF-[A-Z2-9]{6}$/);
assert.equal(me.ref_link, 'https://t.me/SaghiFactoryBot?start=ref_101');
assert.equal((await call(OWNER, 'GET', '/api/mini/me')).is_factory_owner, true);
ok('me: هویت، کد کیف پول، لینک دعوت، تشخیص مالک');

// بدون initData → رد
await rejects(() => mini({ m: 'GET', p: '/api/mini/me' }, {}), /احراز هویت/);
ok('بدون initData تأییدشده رد می‌شود');

// شارژ + انتقال با کمیسیون
await call(102, 'GET', '/api/mini/me');
await W.setSetting('xf_fee_ton', '10'); await W.setSetting('min_xf_ton', '0.1');
await W.deposit(101, 'ton', 5 * W.NANO, 'dep-a');
const t = await call(101, 'POST', '/api/mini/transfer', { cur: 'ton', amount: '2', to: '102' });
assert.deepEqual([t.ok, t.net, t.fee], [true, 1.8, 0.2]);
assert.equal(t.wallet.ton, 3);
assert.equal(await W.balance(OWNER, 'ton'), 0.2 * W.NANO);
assert.ok(M.calls.some(c => c.m === 'sendMessage' && c.p.chat_id === 102 && /دریافت انتقال/.test(c.p.text)));
ok('انتقال: ۱۰٪ کمیسیون به مالک، اعلان به گیرنده، موجودی‌ها درست');
// انتقال با کد کیف پول (memo) و خطاها
const m102 = (await call(102, 'GET', '/api/mini/me')).memo;
const t2 = await call(101, 'POST', '/api/mini/transfer', { cur: 'ton', amount: '1', to: m102 });
assert.equal(t2.ok, true);
await rejects(() => call(101, 'POST', '/api/mini/transfer', { cur: 'ton', amount: '999', to: '102' }), /موجودی کافی نیست/);
await rejects(() => call(101, 'POST', '/api/mini/transfer', { cur: 'ton', amount: '1', to: '99999999' }), /گیرنده/);
await rejects(() => call(101, 'POST', '/api/mini/transfer', { cur: 'ton', amount: '1', to: '101' }), /خودتان/);
await rejects(() => call(101, 'POST', '/api/mini/transfer', { cur: 'xx', amount: '1', to: '102' }), /ارز/);
ok('انتقال با کد کیف پول + خطاهای موجودی/گیرنده/خود/ارز');

// برداشت تون: نیاز به آدرس، بعد ثبت + اعلان مالک با دکمه‌ها
await W.setSetting('min_wd_ton', '1');
await rejects(() => call(101, 'POST', '/api/mini/withdraw', { cur: 'ton', amount: '1' }), /کیف پول تون/);
await rejects(() => call(101, 'POST', '/api/mini/wallet/address', { address: 'bad' }), /معتبر نیست/);
const ADDR = 'UQAJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCYXe';
await call(101, 'POST', '/api/mini/wallet/address', { address: ADDR });
M.calls.length = 0;
const w = await call(101, 'POST', '/api/mini/withdraw', { cur: 'ton', amount: '1.5' });
assert.equal(w.ok, true);
const note = M.calls.find(c => c.m === 'sendMessage' && c.p.chat_id === OWNER);
assert.ok(note && /درخواست برداشت/.test(note.p.text) && note.p.reply_markup.inline_keyboard[0].length === 2);
ok('برداشت: ثبت، کسر فوری، اعلان به مالک با دکمه‌های تأیید/رد');

// پنل مالک: فقط مالک، لیست، رد برداشت ← بازگشت پول با همان منشأ
await rejects(() => call(101, 'GET', '/api/mini/admin'), /فقط مالک/);
const adm = await call(OWNER, 'GET', '/api/mini/admin');
assert.equal(adm.pending.length, 1); assert.equal(adm.pending[0].amount, 1.5); assert.ok(adm.pending[0].trace[0].includes('شارژ مستقیم'));
const before = (await call(101, 'GET', '/api/mini/wallet')).balances.ton;
await call(OWNER, 'POST', `/api/mini/admin/withdraw/${w.id}`, { approve: false });
assert.equal((await call(101, 'GET', '/api/mini/wallet')).balances.ton, before + 1.5);
await rejects(() => call(OWNER, 'POST', `/api/mini/admin/withdraw/${w.id}`, { approve: true }), /قبلاً تعیین تکلیف/);
ok('پنل مالک: ردّ منشأ، رد برداشت پول را برمی‌گرداند، تصمیم دوم رد می‌شود');
await call(OWNER, 'POST', '/api/mini/admin/hold', { days: 5 });
assert.equal((await call(OWNER, 'GET', '/api/mini/admin')).hold_days, 5);
await rejects(() => call(OWNER, 'POST', '/api/mini/admin/hold', { days: 99 }), /۰ تا ۹۰/);
ok('تنظیم قفل استارز (فقط مالک، ۰–۹۰)');

// شارژ استارز: ساخت فاکتور + پرداخت موفق (یک‌بار) + پاداش دعوت
const inv = await call(101, 'POST', '/api/mini/deposit/stars', { amount: '50' });
assert.equal(inv.link, 'https://t.me/$inv');
assert.ok(M.calls.some(c => c.m === 'createInvoiceLink' && c.p.currency === 'XTR' && c.p.prices[0].amount === 50 && c.p.payload === 'dep:101:50'));
await rejects(() => call(101, 'POST', '/api/mini/deposit/stars', { amount: '0' }), /عدد صحیح/);
const msg = { from: { id: 101 }, chat: { id: 101 }, successful_payment: { currency: 'XTR', total_amount: 50, invoice_payload: 'dep:101:50', telegram_payment_charge_id: 'CH1' } };
const s0 = await W.balance(101, 'stars');
await handleSuccessfulPayment(msg); await handleSuccessfulPayment(msg);
assert.equal(await W.balance(101, 'stars'), s0 + 50, 'ارسال مجدد تلگرام نباید دوباره شارژ کند');
ok('شارژ استارز: فاکتور XTR، پرداخت موفق فقط یک‌بار شارژ می‌کند');

// مسیر منتقل‌نشده صریح اعلام می‌شود
assert.equal((await call(101, 'GET', '/api/mini/wide')).enabled, false);
await rejects(() => mini({ m: 'GET', p: '/etc/passwd' }, ctx(101)), /مسیر نامعتبر/);
ok('بخش‌های منتقل‌نشده صریح «منتقل نشده» می‌دهند، مسیر نامعتبر رد می‌شود');

// محدودیت نرخ: >۴۰ نوشتن در دقیقه
let limited = 0;
for (let i = 0; i < 45; i++) { try { await call(103, 'POST', '/api/mini/wallet/address', { address: '' }); } catch (e) { if (/زیاد/.test(e.message)) limited++; } }
assert.ok(limited >= 4); ok(`محدودیت نرخ: ${limited} درخواست اضافه رد شد`);

// کاربر مسدود
await W.setBanned(104, true);
await rejects(() => call(104, 'GET', '/api/mini/me'), /مسدود/);
ok('کاربر مسدود وارد مینی‌اپ نمی‌شود');
console.log(`\n${pass} آزمون مینی‌اپ سبز`);
