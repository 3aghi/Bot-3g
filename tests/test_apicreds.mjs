// دریافت API از my.telegram.org با سرور شبیه‌سازی‌شده + مسیرهای مادر (محدودیت، خاموشی، بدون ذخیرهٔ شماره/کد).
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
import { openDb } from './mock-sdk.mjs';
const AC = await import('../cloudflare/src/apicreds.js');
const html = (id, h) => `<label>App api_id:</label><div><strong>${id}</strong></div><label>App api_hash:</label><div><span class="form-control">${h}</span></div>`;
const H = 'ABCDEF0123456789abcdef0123456789';
function portal({ hasApp, codeOk = true, noForm = false, strict = false } = {}) {
  let created = hasApp; const log = [];
  const f = async (url, o = {}) => {
    const path = url.replace('https://my.telegram.org', ''), body = new URLSearchParams(o.body || '');
    log.push([path, Object.fromEntries(body), o.headers?.cookie]);
    const R = (t, cookie) => ({ text: async () => t, headers: { getSetCookie: () => (cookie ? [`stel_token=tok123; path=/`] : []), get: () => '' } });
    if (path === '/auth/send_password') { const r = R(body.get('phone') === '+989121234567' ? '{"random_hash":"rh1"}' : 'nope'); r.headers.getSetCookie = () => ['stel_ssid=ss1; path=/; HttpOnly']; return r; }
    if (path === '/auth/login') return o.headers.cookie !== 'stel_ssid=ss1' ? R('Session expired') : codeOk && body.get('password') === 'aB3dE9' && body.get('random_hash') === 'rh1' ? R('true', true) : R('false');
    if (path === '/apps') return R(created ? html(12345678, H) : noForm ? '<html>busy</html>' : '<input type="hidden" name="hash" value="fh9">');
    if (path === '/apps/create') { if (strict && body.get('app_title') === 'My Bots') return R('ERROR'); assert.equal(o.headers.cookie, 'stel_ssid=ss1; stel_token=tok123'); created = true; return R('ok'); }
    throw new Error('unexpected ' + path);
  };
  return { f, log };
}
// شماره‌ها
assert.equal(AC.normPhone('۰۹۱۲۱۲۳۴۵۶۷'.replace('۰۹', '۹۸9')), '+989121234567'); assert.equal(AC.normPhone('00989121234567'), '+989121234567');
assert.throws(() => AC.normPhone('12'), /نامعتبر/);
// ارسال کد
let p = portal(); assert.deepEqual(await AC.sendCode('+98 912 123 4567', p.f), { hash: 'rh1', phone: '+989121234567', jar: 'stel_ssid=ss1' });
await assert.rejects(AC.sendCode('+989000000000', p.f), /نپذیرفت/);
// کد غلط / درست؛ برنامهٔ موجود
await assert.rejects(AC.verify({ phone: '+989121234567', hash: 'rh1', jar: 'stel_ssid=ss1', code: 'zzzzzz' }, p.f), /نپذیرفت/);
await assert.rejects(AC.verify({ phone: '+989121234567', hash: 'rh1', jar: 'stel_ssid=ss1', code: 'a b' }, p.f), /حروف و عدد/);
p = portal({ hasApp: true }); let r = await AC.verify({ phone: '+989121234567', hash: 'rh1', jar: 'stel_ssid=ss1', code: 'aB3dE9' }, p.f, async () => {});
assert.deepEqual(r, { api_id: 12345678, api_hash: H.toLowerCase(), created: false }); assert.ok(!p.log.some(x => x[0] === '/apps/create'));
// ساخت برنامهٔ جدید
p = portal(); r = await AC.verify({ phone: '+989121234567', hash: 'rh1', jar: 'stel_ssid=ss1', code: 'aB3dE9' }, p.f, async () => {});
assert.equal(r.created, true); assert.equal(r.api_id, 12345678); assert.equal(p.log.find(x => x[0] === '/apps/create')[1].hash, 'fh9');
// بدون کوکی ارسال، پیام تشخیصی واقعی سایت دیده می‌شود
await assert.rejects(AC.verify({ phone: '+989121234567', hash: 'rh1', code: 'aB3dE9' }, portal().f, async () => {}), /غیرمنتظره داد: Session expired/);
// سایت شلوغ
r = await AC.verify({ phone: '+989121234567', hash: 'rh1', jar: 'stel_ssid=ss1', code: 'aB3dE9' }, portal({ noForm: true }).f, async () => {});
assert.equal(r.need_app, true); assert.match(r.debug, /no form hash/);
// ساخت خودکار رد شد → فرم نام؛ کاربر نام می‌دهد و با نشست همان ورود ساخته می‌شود
const sp = portal({ strict: true }); r = await AC.verify({ phone: '+989121234567', hash: 'rh1', jar: 'stel_ssid=ss1', code: 'aB3dE9' }, sp.f, async () => {});
assert.equal(r.need_app, true); assert.match(r.jar, /stel_token=tok123/); assert.equal(r.title, 'My Bots');
await assert.rejects(AC.createApp({ jar: r.jar, title: 'x', short: 'abcde' }, sp.f), /نام برنامه/); await assert.rejects(AC.createApp({ jar: r.jar, title: 'Foo', short: '1bad' }, sp.f), /نام کوتاه/);
r = await AC.createApp({ jar: r.jar, title: 'Foo', short: 'foobar1' }, sp.f, async () => {}); assert.deepEqual([r.created, r.api_id], [true, 12345678]);
await assert.rejects(AC.createApp({ jar: 'x=1', title: 'Foo', short: 'foobar1' }, sp.f), /نشست/);

// ── مسیرهای مادر
const path = '/tmp/claude-0/-home-claude/fb5bfe75-0ec6-51ef-b105-348d945233fb/scratchpad/apicreds.db';
for (const x of ['', '-wal', '-shm']) if (existsSync(path + x)) rmSync(path + x);
openDb(path);
const { run, get } = await import('../tgcloud/lib/wallet/sql.js');
const mini = (await import('../tgcloud/endpoints/mini.js')).default;
const call = (id, p2, b) => mini({ m: 'POST', p: p2, b }, { initData: { user: { id, first_name: 'T' } } });
const pf = portal({ hasApp: true });
globalThis.__saghiHost = () => ({ apiBase: 'https://api.telegram.org', apiCreds: async a => (a.step === 'send' ? AC.sendCode(a.phone, pf.f) : AC.verify(a, pf.f, async () => {})) });
const U = 777001;
const s1 = await call(U, '/api/mini/apicreds/send', { phone: '+989121234567' }); assert.equal(s1.hash, 'rh1');
const v1 = await call(U, '/api/mini/apicreds/verify', { phone: s1.phone, hash: s1.hash, jar: s1.jar, code: 'aB3dE9' });
assert.equal(v1.api_id, 12345678); assert.equal(v1.api_hash, H.toLowerCase());
// چیزی از شماره/کد/نتیجه ذخیره نشده
const dump = JSON.stringify(await run('SELECT key,value FROM mk_settings').then(() => get("SELECT group_concat(key||'='||value) AS x FROM mk_settings")));
assert.ok(!dump.includes('989121234567') && !dump.includes('aB3dE9') && !dump.includes(H.toLowerCase()));
// محدودیت ۳ ارسال در ساعت
await call(U, '/api/mini/apicreds/send', { phone: '+989121234567' }); await call(U, '/api/mini/apicreds/send', { phone: '+989121234567' });
await assert.rejects(call(U, '/api/mini/apicreds/send', { phone: '+989121234567' }), /زیاد بود/);
// خطای portal به کاربر می‌رسد، خاموشی، نبود میزبان
await assert.rejects(call(888002, '/api/mini/apicreds/verify', { phone: '+989121234567', hash: 'rh1', jar: 'stel_ssid=ss1', code: 'bad999' }), /نپذیرفت/);
await run("INSERT INTO mk_settings(key,value) VALUES('apicreds_on','0') ON CONFLICT(key) DO UPDATE SET value='0'");
await assert.rejects(call(888003, '/api/mini/apicreds/send', { phone: '+989121234567' }), /خاموش/);
await run("UPDATE mk_settings SET value='1' WHERE key='apicreds_on'"); globalThis.__saghiHost = () => null; process.env.SAGHI_NO_REMOTE = '1';
await assert.rejects(call(888004, '/api/mini/apicreds/send', { phone: '+989121234567' }), /میزبان/);
// API مشترک مالک
const OWN = 7535343420, W = await import('../tgcloud/lib/wallet/core.js');
const adm = (id, b, m = 'POST') => mini({ m, p: '/api/mini/admin/apicreds', b }, { initData: { user: { id, first_name: 'O' } } });
await assert.rejects(adm(U, { api_id: '12345678', api_hash: H }), /مالک/);
await assert.rejects(adm(OWN, { api_id: 'x', api_hash: 'y' }), /۳۲/);
const sv = await adm(OWN, { api_id: '12345678', api_hash: H }); assert.deepEqual([sv.set, sv.api_id, sv.hash_tail], [true, '12345678', H.slice(-4).toLowerCase()]);
assert.deepEqual(await W.sharedApi(), { apiId: 12345678, apiHash: H.toLowerCase() });
const needs = async () => JSON.stringify(await mini({ m: 'GET', p: '/api/mini/build/kinds' }, { initData: { user: { id: U, first_name: 'T' } } })).includes('"needs_api":true');
assert.equal(await needs(), false, 'با API مشترک نباید از کاربر خواسته شود');
assert.equal((await adm(OWN, { clear: 1 })).set, false); assert.equal(await needs(), true, 'بدون API مشترک خواسته می‌شود'); assert.equal(await W.sharedApi(), null);
console.log('API creds (my.telegram.org): phone→code→id/hash, create-or-read app, limits, no storage OK');
