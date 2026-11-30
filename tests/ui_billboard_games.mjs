// آزمون مرورگر: تب سرگرمی با ۴ تصویر بازی + بیلبورد صفحهٔ اصلی + اجارهٔ بیلبورد + مدیریت بیلبورد
import http from 'node:http';
import { readFileSync, rmSync, existsSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const M = await import('./mock-sdk.mjs');
const out = process.argv[2] || '/tmp';
mkdirSync(out, { recursive: true });
const dbp = out + '/ui_bb.db'; for (const s of ['', '-wal', '-shm']) if (existsSync(dbp + s)) rmSync(dbp + s);
M.openDb(dbp);
M.setApi(async m => (m === 'getMe' ? { id: 1, username: 'SaghiFactoryBot' } : m === 'getChatMember' ? { status: 'member' } : { ok: true }));
const W = await import('../tgcloud/lib/wallet/core.js');
const mini = (await import('../tgcloud/endpoints/mini.js')).default;
const OWNER = 7535343420, USER = 4242;
await W.ensureUser(OWNER); await W.ensureUser(USER); await W.deposit(USER, 'stars', 200, 'bb-ui');
const call = (id, m, p, b) => mini({ m, p, b }, { initData: { user: { id, first_name: 'علی' } } });
for (const g of ['duel', 'tank', 'chess']) await call(OWNER, 'POST', '/api/mini/admin/pvp', { game: g, action: 'toggle', on: true });
await call(OWNER, 'POST', '/api/mini/admin/fun', { action: 'toggle', on: true });
await call(OWNER, 'POST', '/api/mini/admin/billboards', { action: 'prices', prices: { 1: { stars: '5', ton: '0' }, 7: { stars: '20', ton: '0' }, 30: { stars: '50', ton: '0' }, 90: { stars: '100', ton: '0' } } });
await call(OWNER, 'POST', '/api/mini/admin/billboards', { action: 'save', title: 'بنر مالک', image_url: 'https://cdn.example.com/owner.jpg', target_url: 'https://t.me/demo' });

const root = new URL('../static/', import.meta.url);
const html = readFileSync(new URL('index.html', root), 'utf8');
const server = http.createServer(async (req, res) => {
  if (req.url === '/' || req.url.startsWith('/?')) { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(html); }
  const g = /^\/games\/(tank|chess|crash|bomb)\.jpg$/.exec(req.url);
  if (g) { res.writeHead(200, { 'content-type': 'image/jpeg' }); return res.end(readFileSync(new URL('games/' + g[1] + '.jpg', root))); }
  if (req.url === '/call' && req.method === 'POST') {
    let b = ''; for await (const c of req) b += c;
    const { input, uid } = JSON.parse(b);
    try { res.end(JSON.stringify({ ok: true, r: await call(uid, input.m, input.p, input.b) })); } catch (e) { res.end(JSON.stringify({ ok: false, e: e.message })); }
    return;
  }
  res.writeHead(404); res.end();
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const browser = await chromium.launch();
const errors = [];
async function open(uid) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'fa-IR' });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  const stub = `window.Telegram={WebApp:{initData:'stub',initDataUnsafe:{user:{id:${uid}}},themeParams:{},colorScheme:'dark',platform:'web',version:'9.0',ready(){},expand(){},close(){},setHeaderColor(){},setBackgroundColor(){},
   BackButton:{show(){},hide(){},onClick(){}},HapticFeedback:{impactOccurred(){},notificationOccurred(){}},showConfirm(m,cb){cb(true)},openTelegramLink(u){window.__tglink=u},openLink(u){window.__link=u},
   Serverless:{call(name,input,cb){fetch('/call',{method:'POST',body:JSON.stringify({name,input,uid:${uid}})}).then(r=>r.json()).then(j=>j.ok?cb(null,j.r):cb(new Error(j.e))).catch(e=>cb(e))}}}};`;
  await page.route('https://telegram.org/**', r => r.fulfill({ contentType: 'application/javascript', body: stub }));
  for (const h of ['unpkg.com', 'toncenter.com']) await page.route(`https://${h}/**`, r => r.abort());
  const jpg = readFileSync(new URL('games/tank.jpg', root));
  await page.route('https://cdn.example.com/**', r => r.fulfill({ contentType: 'image/jpeg', body: jpg }));
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => document.querySelector('#app') && !document.querySelector('#app').dataset.loading, null, { timeout: 15000 });
  return page;
}

// ۱) کاربر عادی: بیلبورد روی خانه + اجارهٔ بنر
const page = await open(USER);
try { await page.waitForSelector('#bbRail .bbitem', { timeout: 8000 }); } catch (e) { console.log('ERRS', JSON.stringify(errors), (await page.evaluate(() => document.body.innerText)).slice(0, 500)); throw e; }
assert.equal(await page.$$eval('#bbRail .bbitem', x => x.length), 1);
await page.click('#bbRail .bbitem'); await page.waitForTimeout(200);
assert.equal(await page.evaluate(() => window.__tglink), 'https://t.me/demo');
await page.click('#nav [data-v="market"]'); await page.click('[data-a="bbRent"]');
await page.fill('#bb_title', 'تبلیغ من'); await page.setInputFiles('.bbfile', new URL('../static/games/tank.jpg', import.meta.url).pathname); await page.waitForFunction(() => document.getElementById('bb_img').value.startsWith('data:image/jpeg'), null, { timeout: 8000 }); await page.fill('#bb_url', 'https://t.me/mychannel');
await page.selectOption('#bb_days', '1'); await page.selectOption('#bb_cur', 'stars');
await page.click('[data-a="bbRentGo"]');
await page.waitForFunction(() => document.querySelectorAll('#bbRail .bbitem').length === 2, null, { timeout: 8000 });
assert.equal(await W.balance(USER, 'stars'), 195);
await page.screenshot({ path: out + '/ui_billboard_home.png' });

// ۲) تب سرگرمی: چهار تصویر
await page.click('#nav [data-v="fun"]'); await page.waitForSelector('.gcard .cover-img img', { timeout: 8000 });
await page.waitForFunction(() => [...document.querySelectorAll('.gcard .cover-img img')].every(i => i.complete && i.naturalWidth > 0), null, { timeout: 8000 });
const srcs = (await page.$$eval('.gcard .cover-img img', is => is.map(i => i.getAttribute('src')))).sort();
assert.deepEqual(srcs, ['/games/bomb.jpg', '/games/chess.jpg', '/games/crash.jpg', '/games/tank.jpg']);
await page.locator('[data-v="crash"]').scrollIntoViewIfNeeded(); await page.waitForTimeout(500);
await page.locator('[data-v="crash"]').screenshot({ path: out + '/ui_fun_crash.png' });
await page.context().close();

// ۳) مالک: تب مدیریت ← بیلبورد
const op = await open(OWNER);
await op.click('#nav [data-v="admin"]'); await op.click('[data-a="asub"][data-v="bb"]');
await op.waitForSelector('#bbp_7_s', { timeout: 8000 });
assert.equal(await op.inputValue('#bbp_7_s'), '20');
await op.fill('#bba_title', 'بنر دوم'); await op.setInputFiles('#bba_img ~ label .bbfile, .bbfile', new URL('../static/games/chess.jpg', import.meta.url).pathname); await op.waitForFunction(() => document.getElementById('bba_img').value.startsWith('data:image/jpeg'), null, { timeout: 8000 }); await op.fill('#bba_url', 'https://t.me/two');
await op.click('[data-a="bbSave"]');
await op.waitForFunction(() => document.body.textContent.includes('بنر دوم'), null, { timeout: 8000 });
const pub = await call(USER, 'GET', '/api/mini/billboards');
assert.equal(pub.items.length, 3);
await browser.close(); server.close();
console.log('UI: 4 game covers, billboard rail + rent + owner admin OK; errors:', JSON.stringify(errors));
if (errors.length) process.exit(1);
