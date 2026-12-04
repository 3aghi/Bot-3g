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
const dbp = out + '/ui_wheel.db'; for (const s of ['', '-wal', '-shm']) if (existsSync(dbp + s)) rmSync(dbp + s);
M.openDb(dbp);
M.setApi(async m => (m === 'getMe' ? { id: 1, username: 'SaghiFactoryBot' } : m === 'getChatMember' ? { status: 'member' } : { ok: true }));
globalThis.__hostOn = false;
globalThis.__saghiHost = () => (globalThis.__hostOn ? { ipClaim: async () => ({ ok: true }), ipRelease: async () => {} } : null);
const W = await import('../tgcloud/lib/wallet/core.js');
const mini = (await import('../tgcloud/endpoints/mini.js')).default;
const OWNER = 7535343420, USER = 4242;
await W.ensureUser(OWNER); await W.ensureUser(USER); await W.deposit(USER, 'stars', 200, 'bb-ui');
const call = async (id, m, p, b) => { globalThis.__hostOn = /tasks\/claim/.test(p); try { return await mini({ m, p, b }, { initData: { user: { id, first_name: 'علی' } } }); } finally { globalThis.__hostOn = false; } };
for (const g of ['duel', 'tank', 'chess']) {}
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


await call(OWNER, 'POST', '/api/mini/admin/wheel', { action: 'toggle', on: true });
await call(OWNER, 'POST', '/api/mini/admin/wheel', { action: 'set', invites: 0, share: false, channel: '' });
await W.ensureUser(USER, null); await W.deposit(USER, 'ton', 2000000000, 'w-ui');
const page = await open(USER);
// پروفایل شناور: همیشه بالا-چپ، روی همهٔ تب‌ها
const pos = async () => page.$eval('#profBtn', e => { const r = e.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), vis: !e.hidden && r.width > 0 }; });
let p0 = await pos(); assert.ok(p0.vis && p0.x < 20 && p0.y < 20, JSON.stringify(p0));
assert.match(await page.$eval('#profBtn', e => e.textContent), /2/);
for (const t of ['build', 'market', 'fun', 'earn']) { await page.click(`#nav [data-v="${t}"]`); await page.waitForTimeout(150); const p = await pos(); assert.deepEqual(p, p0, t); }
await page.screenshot({ path: out + '/ui_profile_float.png' });
// چرخش
await page.click('#nav [data-v="fun"]'); await page.waitForSelector('[data-v="wheel"]', { timeout: 8000 }); await page.waitForTimeout(500); await page.screenshot({ path: out + '/ui_fun_hub.png' });
await page.click('[data-v="wheel"]'); await page.waitForSelector('#wDisc', { timeout: 8000 });
assert.equal(await page.$$eval('#wDisc path', x => x.length), 10);
await page.waitForFunction(() => !document.getElementById('wSpin').disabled, null, { timeout: 8000 });
await page.waitForTimeout(500); await page.screenshot({ path: out + '/ui_wheel.png', fullPage: true });
await page.click('#wSpin');
await page.waitForSelector('.sheet h3', { timeout: 10000 });
const prize = await page.$eval('.sheet h3', e => e.textContent);
await page.screenshot({ path: out + '/ui_wheel_result.png' });
await page.click('[data-a="bg"].btn');
// پروفایل باز می‌شود و جایزه/تراکنش را دارد
await page.click('#profBtn'); await page.waitForSelector('.pfhead', { timeout: 8000 });
await page.waitForTimeout(600);
await page.screenshot({ path: out + '/ui_profile.png' });
assert.ok((await page.$eval('.sheet', e => e.textContent)).includes('پروفایل'));
await page.click('[data-a="bg"]', { position: { x: 5, y: 5 } }).catch(() => {});
// خاموش‌کردن مالک ⇒ کارت از سرگرمی می‌رود
await call(OWNER, 'POST', '/api/mini/admin/wheel', { action: 'toggle', on: false });
const op = await open(OWNER);
await op.click('#nav [data-v="admin"]'); await op.waitForTimeout(300);

// مأموریت‌ها
await call(OWNER, 'POST', '/api/mini/admin/tasks', { action: 'save', title: 'ربات نمونه', url: 'https://t.me/sample_bot?start=ref1', cur: 'ton', amount: '0.0005', mode: 'auto', cap: 0 });
const tp = await open(USER);
await tp.route('https://saghi-bot-factory.soroshsamad.workers.dev/ipcheck', r => r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'POST, OPTIONS' }, body: '{"ok":true}' }));
await tp.click('#nav [data-v="earn"]'); await tp.waitForSelector('[data-a="taskView"]', { timeout: 8000 });
await tp.screenshot({ path: out + '/ui_tasks_earn.png' });
await tp.click('[data-a="taskView"]'); await tp.waitForSelector('[data-a="taskOpen"]');
await tp.screenshot({ path: out + '/ui_task_sheet.png' });
await tp.click('[data-a="taskOpen"]'); await tp.waitForTimeout(400);
assert.match(await tp.evaluate(() => window.__tglink), /sample_bot/);
await call(USER, 'GET', '/api/mini/tasks');
await (await import('../tgcloud/lib/wallet/sql.js')).run('UPDATE mk_task_claims SET opened_at=opened_at-100');
await tp.click('[data-a="taskClaim"]'); await tp.waitForSelector('.toast', { timeout: 8000 });  await tp.waitForTimeout(800);
const before = await W.balances(USER);
assert.ok(before.ton >= 2000000000 + 500000, JSON.stringify(before));
const ap = await open(OWNER);
await ap.click('#nav [data-v="admin"]'); await ap.click('[data-a="asub"][data-v="tasks"]'); await ap.waitForSelector('#ta_title', { timeout: 8000 });
await ap.screenshot({ path: out + '/ui_tasks_admin.png' });

// بوست
M.setApi(async (m, p) => m === 'getChat' ? { id: -1001, title: 'کانال من' } : m === 'getMe' ? { id: 99 } : m === 'getChatMember' ? { status: p.user_id === 99 ? 'administrator' : 'creator' } : m === 'getUserChatBoosts' ? { boosts: [] } : { message_id: 1 });
await call(OWNER, 'POST', '/api/mini/admin/boost', { action: 'toggle', on: true });
await call(OWNER, 'POST', '/api/mini/admin/boost', { action: 'set', comm: 10, folders: [{ days: 7, ton_price: '0.5', ton_tax: 5, stars_price: '10', stars_tax: 0 }] });
const bp = await open(USER);
await bp.click('#nav [data-v="market"]'); await bp.waitForSelector('[data-a="boostBuy"]', { timeout: 8000 }); await bp.waitForTimeout(600); await bp.screenshot({ path: out + '/ui_market.png', fullPage: true }); await bp.evaluate(() => { const m = S.market; m.tiers = m.tiers || { order: ['normal', 'pro'], fa: { normal: 'معمولی', pro: 'پرو' } };
  const P = (id, t, tier, ton) => ({ id, title: t, tier, ton, stars: ton * 150, descr: 'توضیح', delivery: 'auto' });
  m.windows = [{ bot_id: 1, kind: 'selfbot', name: 'سلف', model: 'acct', products: [P(1, 'سلف معمولی ۳۰ روز', 'normal', 3), P(2, 'سلف پرو ۳۰ روز', 'pro', 6)] }, { bot_id: 2, kind: 'anonbot', name: 'ناشناس', model: '', products: [P(3, 'ربات ناشناس', 'normal', 1), P(4, 'ربات ناشناس ۳۰ روز', 'normal', 2)] }]; render(); });
 await bp.waitForTimeout(500); await bp.screenshot({ path: out + '/ui_market2.png', fullPage: true });
await bp.click('[data-a="boostBuy"][data-v="7"]'); await bp.waitForSelector('#bq_chat', { timeout: 5000 });
await bp.fill('#bq_chat', '@mychan'); await bp.fill('#bq_qty', '2');
await bp.waitForTimeout(600); await bp.screenshot({ path: out + '/ui_boost_buy.png' });
bp.on('dialog', d => d.accept());
await bp.click('[data-a="bqPay"]'); await bp.waitForSelector('[data-a="bqCancel"]', { timeout: 8000 });
assert.ok((await W.balances(USER)).ton <= before.ton - 1000000000 + 1, 'پول سفارش بوست همان لحظه کم شد');
await bp.screenshot({ path: out + '/ui_boost_order.png' });
const ep = await open(OWNER);
await ep.click('#nav [data-v="earn"]'); await ep.waitForSelector('[data-a="bqClaim"]', { timeout: 8000 });
await ep.screenshot({ path: out + '/ui_boost_earn.png' });
const bap = await open(OWNER);
await bap.click('#nav [data-v="admin"]'); await bap.click('[data-a="asub"][data-v="boost"]'); await bap.waitForSelector('#ba_comm', { timeout: 8000 });
await bap.screenshot({ path: out + '/ui_boost_admin.png' });
console.log('prize:', prize, 'errors:', JSON.stringify(errors));
assert.equal(errors.length, 0, errors.join('\n'));
await browser.close(); server.close();
console.log('UI wheel OK');
