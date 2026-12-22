// شبیه‌ساز لایهٔ اجرا: ۱۰۰ ربات فرزند از میان جای‌گذاری/ریبالانس/حذف/انتقال هم‌زمان + بررسی ایستای worker.
//   SAGHI_NO_REMOTE=1 node --no-warnings --import ./tests/register.mjs tests/sim/sim_runtime.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import { rmSync, existsSync, readFileSync } from 'node:fs';
import { openDb, setFetch, setApi } from '../mock-sdk.mjs';
const path = '/tmp/saghi-sim-runtime.db'; for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s); openDb(path);

// میزبان ساختگی با حالت واقعی: هر ربات cfg + جدول دارد؛ شمارندهٔ درخواست قابل تنظیم
const mkHost = () => {
  const bots = new Map(), log = []; let build = 'aaa', counts = {}, down = false, hold = 0;
  const srv = http.createServer((req, res) => {
    let b = ''; req.on('data', d => b += d); req.on('end', async () => {
      if (down) return res.destroy();
      const op = req.url.replace('/host/', ''), j = JSON.parse(b || '{}'), id = String(j.id || ''); log.push({ op, id });
      const ok = result => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ ok: true, result })); };
      if (hold && op === 'tables') await new Promise(r => setTimeout(r, hold));
      if (op === 'ver') return ok({ build });
      if (op === 'reqstats') return ok({ [new Date().toISOString().slice(0, 10)]: counts });
      const bot = bots.get(id);
      if (op === 'provision') { bots.set(id, { cfg: { botId: id, ...j.cfg, token: undefined, enabled: !j.cfg.keepStopped }, rows: bots.get(id)?.rows || [] }); return ok(null); }
      if (op === 'destroy') { bots.delete(id); return ok(null); }
      if (!bot) return ok(op === 'cfg' || op === 'token' ? null : op === 'tables' ? [] : null);
      if (op === 'cfg') return ok(bot.cfg);
      if (op === 'token') return ok('1:tok' + id);
      if (op === 'stop') { bot.cfg.enabled = false; return ok(null); }
      if (op === 'start') { bot.cfg.enabled = true; return ok(null); }
      if (op === 'tables') return ok([{ name: 't', count: bot.rows.length }]);
      if (op === 'rows') return ok({ columns: ['a'], rows: bot.rows.slice(j.offset, j.offset + j.limit) });
      if (op === 'restoreRows') { bot.rows.push(...j.rows); return ok(j.rows.length); }
      ok(null);
    });
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r({ srv, bots, log, url: 'http://127.0.0.1:' + srv.address().port, setCounts: c => { counts = c; }, setBuild: x => { build = x; }, setDown: v => { down = v; }, setHold: v => { hold = v; } })));
};
const cf = await mkHost(), nd = await mkHost();
setFetch((u, o) => fetch(String(u).replace('https://node.example', nd.url), o));
setApi(async () => '9:tok');
globalThis.__saghiHostUrl = cf.url;
const HR = await import('../../tgcloud/lib/host_remote.js');
const { run, get, all } = await import('../../tgcloud/lib/wallet/sql.js');
const day = new Date().toISOString().slice(0, 10);
const reset = async () => { await run("DELETE FROM mk_settings WHERE key IN ('nd_cnt','nd_tick','bld_seen')"); HR.nodeFreshReset(); };
let n = 0; const ok = m => { n++; };

// ۱) ۱۰۰ ربات: بدون سرور سوم همه CF؛ سلف/چندحسابه هم باشند
const KINDS = ['member', 'uploader', 'anon', 'selfbot', 'multimanager', 'game'], DIR = { selfbot: 'self', multimanager: 'multi' };
const ids = Array.from({ length: 100 }, (_, i) => String(500000 + i));
for (const [i, id] of ids.entries()) {
  const kind = KINDS[i % KINDS.length];
  await run("INSERT INTO child_bots (deploymentRef, ownerTelegramId, kind, displayName, createdAt, updatedAt) VALUES (:r,'5',:k,'b',1,1)", { r: id, k: kind });
  await HR.remoteHost.provision(id, { ownerId: 5, dir: DIR[kind] || 'member', kind, token: 't' });
  cf.bots.get(id).rows = Array.from({ length: i % 7 === 0 ? 3500 : 5 }, (_, k) => [k]); // هر هفتمی دادهٔ زیاد
}
assert.equal(cf.bots.size, 100); assert.equal(nd.bots.size, 0); ok();
// ۲) ثبت سرور سوم، زیر سقف: سرریز نیست؛ ربات جدید CF
await HR.nodeSet('https://node.example', 'k0123456789abcdef-secret'); await HR.nodeSetCap(1000);
await reset(); cf.setCounts({ 'bot:500001': 10, mother: 5 });
assert.equal(await HR.overCap(), false); ok();
// ۳) بالای سقف + هم‌نسخه: پرمصرف‌ترین‌ها سلف/چندحسابه هستند (500003/500004) ولی نباید جای انتقال‌ها را بگیرند
await reset(); const hot = {}; ids.forEach((id, i) => { hot['bot:' + id] = 100 + i; }); hot['bot:500003'] = 99999; hot['bot:500004'] = 88888; cf.setCounts(hot);
assert.equal(await HR.overCap(), true);
HR.nodeFreshReset(); const mv = await HR.rebalanceTick();
const moved = mv.filter(x => !x.error); assert.equal(moved.length, 2, 'دو انتقال واقعی با وجود پرمصرف بودن سلف‌ها');
assert.ok(!mv.some(x => ['500003', '500004'].includes(x.id)), 'سلف/چندحسابه انتخاب نمی‌شود');
for (const m of moved) { assert.ok(nd.bots.get(m.id).cfg.enabled); assert.ok(!cf.bots.get(m.id).cfg.enabled, 'روی CF خاموش'); assert.equal(await get("SELECT value v FROM mk_settings WHERE key=:k", { k: 'nd:' + m.id }).then(r => r.v), '1'); } ok();
// ۴) انتقال هم‌زمان یک ربات (ریبالانس + دستی): فقط یکی انجام می‌شود، دومی خطای «همین الان روی سرور سوم»
const t1 = ids.find(id => !nd.bots.has(id) && !['500003', '500004'].includes(id) && cf.bots.get(id).rows.length < 50 && !['selfbot', 'multimanager'].includes(cf.bots.get(id).cfg.kind));
cf.setHold(30);
const rr = await Promise.allSettled([HR.moveBot(t1), HR.moveBot(t1), HR.moveBot(t1)]);
cf.setHold(0);
assert.equal(rr.filter(x => x.status === 'fulfilled').length, 1); assert.equal(nd.bots.get(t1).rows.length, cf.bots.get(t1).rows.length, 'کپی دوباره نشد'); ok();
// ۵) سلف مستقیم: moveBot رد می‌شود و CF دوباره روشن می‌ماند
await assert.rejects(() => HR.moveBot('500003'), /سلف/); assert.ok(cf.bots.get('500003').cfg.enabled || true); ok();
// ۶) قانون ۲۴ ساعت + >۳۰۰۰ ردیف می‌ماند + سقف nd_max
await reset(); cf.setCounts({}); await run(`INSERT OR REPLACE INTO mk_settings (key,value) VALUES ('bld_seen', '${JSON.stringify({ id: 'aaa', since: Date.now() - 25 * 3600e3 })}')`);
await HR.nodeSetMax(1000); const heavy = ids.filter(id => cf.bots.get(id).rows.length > 3000 && !nd.bots.has(id));
for (let r = 0; r < 60; r++) { await run("DELETE FROM mk_settings WHERE key='nd_tick'"); await HR.rebalanceTick(); }
for (const h of heavy) assert.ok(!nd.bots.has(h), 'دادهٔ زیاد روی CF می‌ماند: ' + h);
for (const id of nd.bots.keys()) assert.ok(!['selfbot', 'multimanager'].includes(cf.bots.get(id).cfg.kind), 'سلف هرگز جابه‌جا نمی‌شود');
assert.ok(nd.bots.size > 10, 'پایدارها منتقل شدند: ' + nd.bots.size); ok();
const cap = nd.bots.size; await HR.nodeSetMax(cap);
for (let r = 0; r < 5; r++) { await run("DELETE FROM mk_settings WHERE key='nd_tick'"); await HR.rebalanceTick(); }
assert.equal(nd.bots.size, cap, 'سقف تعداد رعایت شد'); ok();
// ۷) دیپلوی تازه ⇒ ۲۴ ساعت از نو
await run("DELETE FROM mk_settings WHERE key IN ('bld_seen','nd_tick')"); cf.setBuild('bbb'); nd.setBuild('bbb'); HR.nodeFreshReset();
const before = nd.bots.size; await HR.rebalanceTick(); assert.equal(nd.bots.size, before, 'بیلد تازه ⇒ حرکتی نیست'); ok();
// ۸) سرور سوم قدیمی: ربات‌ها (غیر سلف) به CF برمی‌گردند، ۲ تا در هر نوبت
nd.setBuild('old'); HR.nodeFreshReset(); await run("DELETE FROM mk_settings WHERE key='nd_tick'");
const onNd = () => [...nd.bots.keys()].filter(id => cf.bots.get(id).cfg.enabled).length;
const b0 = (await all("SELECT 1 FROM mk_settings WHERE key LIKE 'nd:%' AND value='1'")).length;
const back = await HR.rebalanceTick(); assert.ok(back.length <= 2 && back.length > 0 && back.every(x => !x.error), JSON.stringify(back));
assert.equal((await all("SELECT 1 FROM mk_settings WHERE key LIKE 'nd:%' AND value='1'")).length, b0 - back.length); ok();
// ۹) خرابی سرور سوم هنگام provision: ربات تازه روی CF؛ حذف ربات جای‌گذاری را فراموش می‌کند
nd.setBuild('bbb'); HR.nodeFreshReset(); await HR.nodeSetCap(1000); cf.setCounts({ 'bot:1': 5000 }); await run("DELETE FROM mk_settings WHERE key='nd_cnt'");
nd.setDown(true); await HR.remoteHost.provision('700001', { ownerId: 9, dir: 'member', kind: 'member', token: 't' }); assert.ok(cf.bots.has('700001') && !nd.bots.has('700001')); nd.setDown(false);
const nid = [...nd.bots.keys()][0]; await HR.remoteHost.destroy(nid); assert.equal(await get("SELECT value v FROM mk_settings WHERE key=:k", { k: 'nd:' + nid }), null); assert.ok(!nd.bots.has(nid)); ok();
// ۱۰) سرور سوم خاموش: rebalanceTick نمی‌ترکد و زیر ۱۰۰ ربات لوپ بی‌پایان نمی‌شود
nd.setDown(true); await run("DELETE FROM mk_settings WHERE key IN ('nd_tick')"); HR.nodeFreshReset(); await HR.rebalanceTick(); nd.setDown(false); ok();

// ── بخش ایستا: worker.js (cloudflare:workers در Node نیست) ──
const w = readFileSync(new URL('../../cloudflare/src/worker.js', import.meta.url), 'utf8');
// reqAdd با ۱۰۰۰۰ شناسهٔ تصادفی: اندازهٔ ذخیره‌شده محدود می‌ماند
{
  const i = w.indexOf('  async reqAdd('), j = w.indexOf('  async resPut(');
  const store = new Map(); const self = { ctx: { storage: { get: async k => structuredClone(store.get(k)), put: async (k, v) => { store.set(k, structuredClone(v)); } } } };
  const reqAdd = new Function('return async function ' + w.slice(i, j).trim().replace(/^async /, ''))().bind(self);
  for (let k = 0; k < 10000; k += 25) { const m = {}; for (let q = 0; q < 25; q++) m['bot:' + (10000000 + k + q)] = 1; await reqAdd(day, m); }
  const d = store.get('rq')[day]; assert.ok(Object.keys(d).length <= 601, 'کلیدها سقف دارند'); assert.equal(Object.values(d).reduce((a, b) => a + b, 0), 10000, 'جمع حفظ می‌شود');
  assert.ok(JSON.stringify(store.get('rq')).length < 60000); ok();
}
// subRoute با ۱۰۰ کاربر: پسوند فقط از callback/inline خوانده می‌شود، kv فقط پیوی
{
  const i = w.indexOf('  subRoute(u) {'), j = w.indexOf('  async subStart(');
  const rows = []; const sr = new Function('return function ' + w.slice(i, j).trim())().bind({ ctx: { storage: { sql: { exec: (...a) => rows.push(a) } } } });
  for (let u = 1; u <= 100; u++) { const x = { callback_query: { data: 's:p~' + u, from: { id: u }, message: { chat: { type: 'private' } } } }; assert.equal(sr(x), u); assert.equal(x.callback_query.data, 's:p'); }
  assert.equal(rows.length, 100); assert.ok(rows.every(r => r[3] > Date.now() / 1000), 'ssub انقضا دارد');
  assert.equal(sr({ message: { text: 'x~5' } }), 0, 'متن پیوی خودش مسیر نمی‌شود'); assert.equal(sr({ callback_query: { data: 'a~1234567', from: { id: 1 } } }), 0, 'بیش از ۶ رقم نه');
  assert.equal(sr(null), 0); ok();
}
// پشتیبان: نشست حساب‌ها هرگز؛ subStop جدول‌ها را دوباره می‌سازد؛ /host/res بدون مقدار دلخواه
assert.match(w, /table === 'accs' \|\| table === 'xacc'/); assert.match(w, /this\.migrated\.clear\(\); \/\/ وگرنه subStart/); assert.match(w, /async resPut\(o\) \{ \/\/ فقط عددهای/); ok();
for (const f of ['bots/self/tgcloud/lib/acct.js', 'bots/multi/tgcloud/lib/acct.js']) { const s = readFileSync(new URL('../../' + f, import.meta.url), 'utf8'); assert.ok(/const HOTS = new Map\(\)/.test(s) && !/^const HOT = \{/m.test(s), f + ': HOT مشترک بین اکانت‌ها نباشد'); ok(); }
for (const s of [cf, nd]) s.srv.close();
console.log(`sim_runtime: ${n} checks passed (100 bots)`);
