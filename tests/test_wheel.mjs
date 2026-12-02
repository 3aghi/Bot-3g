// چرخش روزانه: شرط‌ها، ۲۴ ساعت، جایزه‌های واقعی، کد تخفیف ثابت و استارز کسری.
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const { openDb, setApi } = await import('./mock-sdk.mjs');
const path = '/tmp/saghi-wheel.db'; for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s);
openDb(path);
const joinedSet = new Set();
setApi(async (m, p) => {
  if (m === 'getChatMember') { if (p.chat_id === '@bad') throw new Error('chat not found'); return { status: joinedSet.has(p.user_id) ? 'member' : 'left' }; }
  if (m === 'getMe') return { id: 99, username: 'SaghiFactoryBot' };
  if (m === 'savePreparedInlineMessage') { globalThis.__prep = p; return { id: 'prep1' }; }
  return { message_id: 1 };
});
const mini = (await import('../tgcloud/endpoints/mini.js')).default;
const W = await import('../tgcloud/lib/wallet/core.js');
const WH = await import('../tgcloud/lib/mini/wheel_routes.js');
const { run, get } = await import('../tgcloud/lib/wallet/sql.js');
const OWNER = 7535343420, U = 500;
const ctx = id => ({ initData: { user: { id, first_name: 'T' } } }), call = (id, m, p, b) => mini({ m, p, b }, ctx(id));

// درصدها دقیقاً ۱۰۰ و نمایشی‌ها صفرند
assert.equal(WH.PRIZES.reduce((a, p) => a + p.pct, 0), 100);
assert.equal(WH.PRIZES.length, 10);
assert.deepEqual(WH.PRIZES.filter(p => !p.real).map(p => p.id), ['nft', 'diamond', 'prem']);
assert.ok(WH.PRIZES.filter(p => !p.real).every(p => p.pct === 0));
// توزیع: با roll واقعی ۲۰۰۰۰ بار، میانگین نزدیک درصدها
{ const c = {}; for (let i = 0; i < 20000; i++) { const p = WH.roll(); c[p.id] = (c[p.id] || 0) + 1; }
  assert.ok(Math.abs(c.empty / 200 - 50) < 3 && Math.abs(c.ton / 200 - 15) < 2.5 && Math.abs(c.stars / 200 - 14) < 2.5 && !c.nft && !c.diamond && !c.prem); }

await assert.rejects(() => call(U, 'POST', '/api/mini/wheel/spin', {}), /خاموش/);
assert.equal((await call(U, 'GET', '/api/mini/me')).features.wheel, false);
await assert.rejects(() => call(U, 'POST', '/api/mini/admin/wheel', { action: 'toggle', on: true }), /فقط مالک/);
await call(OWNER, 'POST', '/api/mini/admin/wheel', { action: 'toggle', on: true });
await call(OWNER, 'POST', '/api/mini/admin/wheel', { action: 'set', invites: 2, ref: true, share: true, share_n: 1, channel: '@ch' });
assert.equal((await call(U, 'GET', '/api/mini/me')).features.wheel, true);

await W.ensureUser(U);
await assert.rejects(() => call(U, 'POST', '/api/mini/wheel/spin', {}), /2 نفر|۲ نفر|دعوت/);
await W.ensureUser(601, U); await W.ensureUser(602, U);
await assert.rejects(() => call(U, 'POST', '/api/mini/wheel/spin', {}), /عضو شو/);
joinedSet.add(U);
await assert.rejects(() => call(U, 'POST', '/api/mini/wheel/spin', {}), /بنر/);
const sh = await call(U, 'POST', '/api/mini/wheel/share', {});
assert.equal(sh.prepared_id, 'prep1'); assert.match(sh.link, /start=ref_500$/);
assert.equal(globalThis.__prep.result.type, 'photo'); assert.match(globalThis.__prep.result.photo_url, /wheel-banner\.jpg$/);
assert.equal(globalThis.__prep.result.reply_markup.inline_keyboard[0][0].url, sh.link);
await call(U, 'POST', '/api/mini/wheel/shared', {});

const force = n => { Object.defineProperty(globalThis.crypto, 'getRandomValues', { configurable: true, writable: true, value: a => { a.fill(n); return a; } }); };
const realGRV = globalThis.crypto.getRandomValues.bind(globalThis.crypto);
const reset = async () => { await run('UPDATE mk_wheel_state SET last_spin=0 WHERE user_id=:u', { u: U }); await call(U, 'POST', '/api/mini/wheel/shared', {}); };

// تون
force(25); let r = await call(U, 'POST', '/api/mini/wheel/spin', {}); assert.equal(r.prize.id, 'ton');
assert.equal((await W.balances(U)).ton, 300000);
// بدون ریست، ۲۴ ساعت نشده
await assert.rejects(() => call(U, 'POST', '/api/mini/wheel/spin', {}), /آماده نیست|اشتراک/);
let st = await call(U, 'GET', '/api/mini/wheel'); assert.ok(st.next_at > st.now);
// استارز کسری جمع می‌شود
await reset(); force(10); r = await call(U, 'POST', '/api/mini/wheel/spin', {}); assert.equal(r.prize.id, 'stars');
assert.equal((await W.balances(U)).stars, 0);
await run('UPDATE mk_wheel_state SET star_micro=9995 WHERE user_id=:u', { u: U });
await reset(); r = await call(U, 'POST', '/api/mini/wheel/spin', {}); assert.equal((await W.balances(U)).stars, 1);
assert.equal(Number((await get('SELECT star_micro FROM mk_wheel_state WHERE user_id=:u', { u: U })).star_micro), 0);
// پوچ
await reset(); force(60); r = await call(U, 'POST', '/api/mini/wheel/spin', {}); assert.equal(r.prize.id, 'empty');
// چرخش دوباره: بدون شرط و بدون ۲۴ ساعت
await reset(); force(95); r = await call(U, 'POST', '/api/mini/wheel/spin', {}); assert.equal(r.prize.id, 'again');
force(60); r = await call(U, 'POST', '/api/mini/wheel/spin', {}); assert.equal(r.prize.id, 'empty'); // همان چرخش جایزه‌ای
await assert.rejects(() => call(U, 'POST', '/api/mini/wheel/spin', {}), /آماده نیست|اشتراک/);
// تدی: برای مالک ثبت می‌شود
await reset(); force(0); r = await call(U, 'POST', '/api/mini/wheel/spin', {}); assert.equal(r.prize.id, 'teddy');
let ad = await call(OWNER, 'GET', '/api/mini/admin/wheel'); assert.equal(ad.pending.length, 1);
ad = await call(OWNER, 'POST', '/api/mini/admin/wheel', { action: 'deliver', id: ad.pending[0].id }); assert.equal(ad.pending.length, 0);
// سلف یک روزه: آیتم ذخیره می‌شود (فعال‌سازی نیاز به میزبان دارد)
await reset(); force(3); r = await call(U, 'POST', '/api/mini/wheel/spin', {}); assert.equal(r.prize.id, 'self1d');
const sid = (await call(U, 'GET', '/api/mini/wheel')).items.find(i => i.kind === 'self1d').id;
await assert.rejects(() => call(U, 'POST', '/api/mini/wheel/use', { id: sid }), /در دسترس نیست/);
assert.equal((await call(U, 'GET', '/api/mini/wheel')).items.find(i => i.kind === 'self1d').status, 'ready');
// کد تخفیف ثابت
await reset(); force(36); r = await call(U, 'POST', '/api/mini/wheel/spin', {}); assert.equal(r.prize.id, 'coupon'); assert.match(r.code, /^WHL-[A-Z0-9]{8}$/);
Object.defineProperty(globalThis.crypto, 'getRandomValues', { configurable: true, writable: true, value: realGRV });
const code = r.code;
await assert.rejects(() => W.wheelCouponCheck(code, 777), /معتبر نیست/); // کد کاربر دیگر
assert.equal(await W.wheelCouponCheck(code, U), 500000000);
assert.equal(await W.couponUse(code, 777), false);
assert.equal(await W.couponUse(code, U), true);
assert.equal(await W.couponUse(code, U), false);
await W.couponRelease(code, U);
assert.equal(await W.couponUse(code, U), true);
await W.couponRelease(code, U);
// قیمت: ۱ تون ⇒ ۰٫۵ تون؛ استارز بدون تغییر و کد مصرف نمی‌شود
await W.setSetting('build:anonbot:ton', '1'); await W.setSetting('build:anonbot:stars', '100');
const qq = (await call(U, 'POST', '/api/mini/build/quote', { kind: 'anonbot', coupon: code })).quote;
assert.equal(qq.mode, 'paid'); assert.equal(qq.totals.ton.units, 500000000); assert.equal(qq.totals.stars.units, 100); assert.equal(qq.coupon.fixed_ton, 0.5);
await W.setSetting('build:anonbot:ton', '0.2');
assert.equal((await call(U, 'POST', '/api/mini/build/quote', { kind: 'anonbot', coupon: code })).quote.totals.ton.units, 0); // تخفیف از قیمت بیشتر نمی‌شود
// کد تخفیف بعد از ۲۴ ساعت می‌سوزد
await run("UPDATE mk_wheel_items SET created_at='2020-01-01T00:00:00+00:00' WHERE code=:c", { c: code });
await assert.rejects(() => W.wheelCouponCheck(code, U), /۲۴ ساعت|معتبر نیست/);
assert.equal(await W.couponUse(code, U), false);
assert.equal((await call(U, 'GET', '/api/mini/wheel')).items.find(i => i.code === code).status, 'expired');
// استارز کسری در موجودی نمایش داده می‌شود
await run('UPDATE mk_wheel_state SET star_micro=5 WHERE user_id=:u', { u: U });
const mw = (await call(U, 'GET', '/api/mini/me')).wallet; assert.equal(mw.stars, mw.stars_whole + 0.0005);
// خاموش‌شدن
await call(OWNER, 'POST', '/api/mini/admin/wheel', { action: 'toggle', on: false });
await assert.rejects(() => call(U, 'POST', '/api/mini/wheel/spin', {}), /خاموش/);
// ناشناخته‌بودن عضویت ⇒ بسته (نه باز)
await call(OWNER, 'POST', '/api/mini/admin/wheel', { action: 'toggle', on: true });
await call(OWNER, 'POST', '/api/mini/admin/wheel', { action: 'set', invites: 0, share: false, channel: '@bad' });
await run('UPDATE mk_wheel_state SET last_spin=0 WHERE user_id=:u', { u: U });
await assert.rejects(() => call(U, 'POST', '/api/mini/wheel/spin', {}), /ممکن نیست/);
console.log('Wheel OK');
