// آزمون مرورگر: رابط واقعی v32 (static/index.html) ← Telegram.WebApp.Serverless.call ← endpoint واقعی mini ← کیف پول (SDK شبیه‌سازی‌شده)
import http from 'node:http';
import { readFileSync, rmSync, existsSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const M = await import('./mock-sdk.mjs');
const out = process.argv[2] || '/tmp';
mkdirSync(out, { recursive: true });
const dbp = out + '/ui.db'; for (const s of ['', '-wal', '-shm']) if (existsSync(dbp + s)) rmSync(dbp + s);
M.openDb(dbp);
M.setApi(async m => (m === 'getMe' ? { id: 1, username: 'SaghiFactoryBot' } : m === 'createInvoiceLink' ? 'https://t.me/$inv' : { ok: true }));
const W = await import('../tgcloud/lib/wallet/core.js');
const mini = (await import('../tgcloud/endpoints/mini.js')).default;
const UID = 4242;
await W.ensureUser(UID); await W.deposit(UID, 'ton', 7.5 * W.NANO, 'ui-d1'); await W.deposit(UID, 'stars', 120, 'ui-d2');
await W.ensureUser(5151);
const html = readFileSync(new URL('../static/index.html', import.meta.url), 'utf8');
const server = http.createServer(async (req, res) => {
  if (req.url === '/' || req.url.startsWith('/?')) { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(html); }
  if (req.url === '/call' && req.method === 'POST') {
    let b = ''; for await (const c of req) b += c;
    const { name, input, uid } = JSON.parse(b);
    try { const r = await mini(input, { initData: { user: { id: uid, first_name: 'علی', username: 'ali' } } }); res.end(JSON.stringify({ ok: true, r })); }
    catch (e) { res.end(JSON.stringify({ ok: false, e: e.message })); }
    return;
  }
  res.writeHead(404); res.end();
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'fa-IR' });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error' && !/unpkg|ERR_|Failed to load resource|telegram\.org/.test(m.text())) errors.push('console: ' + m.text()); });
const stub = `window.Telegram={WebApp:{initData:'stub',initDataUnsafe:{user:{id:${UID}}},themeParams:{},colorScheme:'dark',platform:'web',version:'9.0',ready(){},expand(){},close(){},setHeaderColor(){},setBackgroundColor(){},setBottomBarColor(){},onEvent(){},offEvent(){},
 BackButton:{show(){},hide(){},onClick(){}},HapticFeedback:{impactOccurred(){},notificationOccurred(){}},showConfirm(m,cb){cb(true)},openInvoice(u,cb){window.__invoice=u;cb('paid')},openTelegramLink(u){window.__tglink=u},
 Serverless:{call(name,input,cb){fetch('/call',{method:'POST',body:JSON.stringify({name,input,uid:${UID}})}).then(r=>r.json()).then(j=>j.ok?cb(null,j.r):cb(new Error(j.e))).catch(e=>cb(e))}}}};`;
await page.route('https://telegram.org/**', r => r.fulfill({ contentType: 'application/javascript', body: stub }));
await page.route('https://unpkg.com/**', r => r.abort());
await page.route('https://toncenter.com/**', r => r.abort());
await page.goto(`http://127.0.0.1:${port}/`);
await page.waitForFunction(() => document.querySelector('#app') && !document.querySelector('#app').dataset.loading, null, { timeout: 15000 });
await page.waitForTimeout(1500); await page.screenshot({ path: out + '/ui_home.png' });
const nav = await page.$$eval('#nav button', bs => bs.map(b => ({ a: b.dataset.a, v: b.dataset.v, t: b.textContent.trim() })));
console.log('nav:', JSON.stringify(nav));
const results = {};
results.homeText = (await page.textContent('#app')).replace(/\s+/g, ' ').slice(0, 300);
// رفتن به تب کیف پول
const walletBtn = nav.find(n => /کیف|wallet/i.test(n.t + n.v));
if (walletBtn) { await page.click(`#nav button[data-v="${walletBtn.v}"]`); await page.waitForTimeout(800); results.walletText = (await page.textContent('#app')).replace(/\s+/g, ' ').slice(0, 400); }
// صفحهٔ واردکردن (startapp=import) برای مالک
const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 } }); const p2 = await ctx2.newPage();
await p2.route('https://telegram.org/**', r => r.fulfill({ contentType: 'application/javascript', body: stub.replace("initDataUnsafe:{", "initDataUnsafe:{start_param:'import',").replace(`id:${UID}`, 'id:7535343420') .replace("uid:${UID}", 'uid:7535343420') }));
await p2.route('https://unpkg.com/**', r => r.abort());
await p2.goto(`http://127.0.0.1:${port}/`); await p2.waitForTimeout(2500);
results.importPage = (await p2.textContent('#app')).replace(/\s+/g, ' ').slice(0, 120);
if (!/واردکردن داده‌های v32/.test(results.importPage)) errors.push('importer page not shown: ' + results.importPage);
console.log(JSON.stringify(results, null, 1));
console.log('errors:', JSON.stringify(errors));
await browser.close(); server.close();
if (errors.length) process.exit(1);
