// شبیه‌ساز بزرگ کارخانه/مینی‌اپ/کیف پول: ~۱۰۰ کاربر، RNG قطعی (SIM_SEED)، هم‌زمانی، ورودی خراب، و بررسی ناوردا.
// اجرا: SAGHI_NO_REMOTE=1 SIM_SEED=1 SIM_ROUNDS=400 node --no-warnings --import ./tests/register.mjs tests/sim/sim_factory.mjs
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
const M = await import('../mock-sdk.mjs');
const SEED = Number(process.env.SIM_SEED || 1337), ROUNDS = Number(process.env.SIM_ROUNDS || 300), NUSERS = Number(process.env.SIM_USERS || 100);
const path = (process.env.SIM_DB || tmpdir() + '/sim_factory_' + SEED + '.db');
for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s);
M.openDb(path);
let s = SEED >>> 0;
const rnd = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1)), pick = a => a[ri(0, a.length - 1)];

const OWNER = 7535343420;
const docs = [];
let tokSeq = 0;
M.setApi(async (m, p) => {
  if (m === 'getMe') return { id: 1, username: 'SaghiFactoryBot', can_manage_bots: true };
  if (m === 'createInvoiceLink') return 'https://t.me/$inv';
  if (m === 'sendDocument') { docs.push({ ...p, document: { name: p.document?.filename || p.document?.name, content: p.document?.data ? new TextDecoder().decode(p.document.data) : (p.document?.content || '') } }); return { message_id: 1 }; }
  if (m === 'getManagedBotToken') return { token: `${p.user_id}:SECRETTOKEN_${'x'.repeat(30)}` };
  if (m === 'getChat') return { id: -1001, title: 'c' };
  if (m === 'getChatMember') return { status: 'administrator' };
  return { message_id: 1, ok: true };
});
M.setFetch(async url => {
  const m = /bot(\d+):/.exec(String(url));
  return { json: async () => (m ? { ok: true, result: { id: Number(m[1]), is_bot: true, username: 'b' + m[1] + '_bot', first_name: 'Bot' + m[1] } } : { ok: false }) };
});

// شبیه‌ساز حداقلی DSL جدول برای factory.js (mock-sdk فقط SQL خام دارد).
{
  const D = M.db, cn = c => c?.c?.__colname;
  const where = c => (c ? { sql: ' WHERE ' + cn(c) + '=:w', p: { w: c.v } } : { sql: '', p: {} });
  D.select = () => { let t, w = { sql: '', p: {} }, lim = ''; const q = { from: x => { t = x; return q; }, where: c => { w = where(c); return q; }, limit: n => { lim = ' LIMIT ' + Number(n); return q; }, all: async () => D.all('SELECT * FROM ' + t.__table + w.sql + lim, w.p) }; return q; };
  D.update = t => { let v, w = { sql: '', p: {} }; const q = { set: x => { v = x; return q; }, where: c => { w = where(c); return q; }, run: async () => { const ks = Object.keys(v); await D.run('UPDATE ' + t.__table + ' SET ' + ks.map((k, i) => k + '=:v' + i).join(',') + w.sql, { ...Object.fromEntries(ks.map((k, i) => ['v' + i, v[k]])), ...w.p }); } }; return q; };
  D.delete = t => { let w = { sql: '', p: {} }; const q = { where: c => { w = where(c); return q; }, run: async () => D.run('DELETE FROM ' + t.__table + w.sql, w.p) }; return q; };
  const auditIns = D.insert;
  D.insert = t => { let v, upd = null; const q = { values: x => { v = x; return q; }, onConflictDoUpdate: o => { upd = o; return q; }, run: async () => { if (t.__table === 'audit_log') return auditIns(t).values(v).run(); const ks = Object.keys(v); const pr = Object.fromEntries(ks.map((k, i) => ['v' + i, v[k]])); let sql = 'INSERT INTO ' + t.__table + '(' + ks.join(',') + ') VALUES(' + ks.map((k, i) => ':v' + i).join(',') + ')'; if (upd) { const us = Object.keys(upd.set); sql += ' ON CONFLICT(' + cn({ c: upd.target }) + ') DO UPDATE SET ' + us.map(k => k + '=excluded.' + k).join(','); } await D.run(sql, pr); } }; return q; };
}
const hostBots = new Map(); const ipSeen = {};
globalThis.__saghiHost = () => ({
  apiBase: 'https://api.telegram.org', lock: (_k, fn) => fn(),
  provision: async (ref, cfg) => { hostBots.set(ref, cfg); }, destroy: async ref => { hostBots.delete(ref); },
  start: async () => {}, stop: async () => {}, setExpiry: async () => {}, setTier: async () => {}, setAccount: async () => {}, forget: async () => {},
  stats: async () => ({}), deliver: async () => ({}), accountState: async () => ({ table: false }), ipClaim: async (k, u) => { const n = ipSeen[k] ??= {}; if (n.owner && n.owner !== u && rnd() < 0.2) return { dup: true }; n.owner = u; return { ok: true }; }, ipRelease: async () => {}
});
const W = await import('../../tgcloud/lib/wallet/core.js');
const { all, get, run } = await import('../../tgcloud/lib/wallet/sql.js');
const mini = (await import('../../tgcloud/endpoints/mini.js')).default;
const F = await import('../../tgcloud/lib/factory.js');
const { KINDS } = W;
const NANO = W.NANO;
const ctx = (id, first = 'u' + id) => ({ initData: { user: { id, first_name: first, username: 'user' + id } } });
const stats = { calls: 0, errors: {}, ok: 0, okBy: {} };
const violations = [];
const bad = (what, extra) => { violations.push(what + (extra ? ' :: ' + extra : '')); };
const FA = /[\u0600-\u06FF]/;
// همهٔ تماس‌ها از این‌جا می‌گذرند: خطا باید فارسی باشد.
async function call(id, m, p, b, q) {
  stats.calls++;
  try { const r = await mini({ m, p, b, q }, ctx(id)); stats.ok++; const k = m + ' ' + p.replace(/\d+/g, 'N'); stats.okBy[k] = (stats.okBy[k] || 0) + 1; return r; }
  catch (e) {
    const msg = String(e?.message || e); stats.errors[msg.slice(0, 50)] = (stats.errors[msg.slice(0, 50)] || 0) + 1;
    if (!FA.test(msg)) bad('خطای غیرفارسی به کاربر', `${m} ${p}: ${msg}`);
    if (/at \w+|\.js:\d|undefined|\[object|SQLITE|TypeError|ReferenceError|Cannot read/.test(msg)) bad('نشت خطای فنی', `${p}: ${msg}`);
    return { __err: msg };
  }
}
const NASTY = ['', ' ', '0', '-1', '-0', '1e308', '1e400', 'NaN', 'Infinity', '٣', '۱۲۳', '١٢٣', '۱٫۵', '1,5', '0x10', '9'.repeat(400), '9007199254740993', '0.0000000001', '1e-9', '😀', '<b>x</b>', "'; DROP TABLE mk_lots;--", '\u0000', '\u202e5', {}, [], [1], null, undefined, true, false, 1.5, -5, 2 ** 53, 1e21, 'ton', '١٢.٥'];
const amountOf = () => (rnd() < 0.5 ? String(ri(1, 20)) : (rnd() < 0.5 ? (ri(1, 300) / 100).toFixed(2) : pick(NASTY)));
const users = Array.from({ length: NUSERS }, (_, i) => 8000000 + i);
const ADDR = n => 'UQ' + String(n).padStart(2, '0').repeat(23);
const t0 = Date.now();

// ───── آماده‌سازی: تنظیمات، قیمت‌ها، استیک، وظیفه، کوپن ─────
for (const k of KINDS) { await W.setSetting(`build:${k}:stars`, ri(0, 1) ? '20' : '0'); }
for (const d of [1, 7, 30]) { await W.setSetting(`plan:${d}:stars`, String(d * 3)); await W.setSetting(`plan:${d}:ton`, String(d / 10)); }
await W.setSetting('xf_fee_ton', '5'); await W.setSetting('xf_fee_stars', '5'); await W.setSetting('wd_fee_ton', '2');
await W.setSetting('min_wd_ton', '1'); await W.setSetting('min_wd_stars', '10'); await W.setSetting('stars_hold_days', '3');
await call(OWNER, 'POST', '/api/mini/admin/stake', { on: true, pct: { d30: 5, d90: 12 }, min: 10 });
for (const c of [{ cur: 'ton', amount: '0.5' }, { cur: 'stars', amount: '7' }]) await call(OWNER, 'POST', '/api/mini/admin/tasks', { action: 'save', title: 'T' + c.cur, url: 'https://t.me/x', cap: 15, mode: 'auto', ...c });
await W.setSetting('wheel_share', '0'); await W.setSetting('wheel_ref', '0');
for (const k of KINDS) { if (W.FREE_TIER_KINDS.includes(k)) { if (k !== 'member13') continue; } for (const t of W.tiersOf(k)) { if (t === 'normal' && W.FREE_TIER_KINDS.includes(k)) continue; await W.setTierPlans(k, t, [{ days: 30, ton: '0.5', stars: '40' }, { days: 7, ton: '0.2', stars: '15' }]); } }
await W.setSharedApi({ api_id: '123456', api_hash: 'a'.repeat(32) });
await call(OWNER, 'POST', '/api/mini/admin/coupon', { code: 'SIM20', pct: 20, max_uses: 5 });
await call(OWNER, 'POST', '/api/mini/admin/coupon', { code: 'ONCE', pct: 100, max_uses: 1 });
await call(OWNER, 'POST', '/api/mini/admin/wheel', { action: 'toggle', on: true });
await call(OWNER, 'POST', '/api/mini/admin/boost', { action: 'toggle', on: true });
for (const u of users) await call(u, 'GET', '/api/mini/me');
// کاربران با دعوت‌کننده
for (let i = 1; i < 40; i++) { try { await W.ensureUser(8100000 + i, users[ri(0, i - 1)]); users.push(8100000 + i); } catch (e) { bad('ensureUser', e.message); } }
for (const u of users) { await W.adminAdjust(u, 'ton', ri(0, 40) * NANO, 1); await W.adminAdjust(u, 'stars', ri(0, 400), 1).catch(() => {}); if (rnd() < 0.7) await call(u, 'POST', '/api/mini/wallet/address', { address: ADDR(u % 100) }); }

// ───── سناریوهای مشخص (هم‌زمانی) ─────
const bal = async (u, c) => W.balance(u, c);
const settle = ps => Promise.all(ps);
{ // ۱) شارژ تکراری هم‌زمان با یک ref ← فقط یک‌بار
  const u = users[0]; const before = await bal(u, 'ton');
  const rs = await settle(Array.from({ length: 8 }, () => W.deposit(u, 'ton', 5 * NANO, 'DUP-1').catch(e => ({ err: e.message }))));
  const wins = rs.filter(r => r && !r.err).length;
  if (wins !== 1) bad('شارژ تکراری هم‌زمان', 'wins=' + wins);
  if ((await bal(u, 'ton')) - before !== 5 * NANO + (await get('SELECT 0 AS z')).z && (await bal(u, 'ton')) - before !== 5 * NANO) bad('مبلغ شارژ تکراری', String((await bal(u, 'ton')) - before));
}
{ // ۲) خرج هم‌زمان: موجودی ۱۰۰ استارز، ۱۰ خرج ۲۵ تایی ← حداکثر ۴
  const u = users[1]; await W.adminAdjust(u, 'stars', 100, 1);
  const base = await bal(u, 'stars');
  const rs = await settle(Array.from({ length: 10 }, () => W.spend(u, 'stars', 25, 'sim').catch(e => null)));
  const ok = rs.filter(Boolean).length; if (ok > Math.floor(base / 25)) bad('خرج دوبل', `ok=${ok} base=${base}`);
  if ((await bal(u, 'stars')) < 0) bad('موجودی منفی');
}
{ // ۳) انتقال هم‌زمان از یک کاربر به چند نفر
  const u = users[2]; await W.adminAdjust(u, 'ton', 10 * NANO, 1);
  await settle(users.slice(3, 15).map(t => call(u, 'POST', '/api/mini/transfer', { cur: 'ton', amount: '3', to: String(t) })));
  if ((await bal(u, 'ton')) < 0) bad('انتقال هم‌زمان منفی');
}
{ // ۴) برداشت هم‌زمان + تصمیم دوبل مالک
  const u = users[20]; await W.adminAdjust(u, 'ton', 10 * NANO, 1); await call(u, 'POST', '/api/mini/wallet/address', { address: ADDR(7) });
  const rs = await settle(Array.from({ length: 6 }, () => call(u, 'POST', '/api/mini/withdraw', { cur: 'ton', amount: '4' })));
  const okw = rs.filter(r => r.ok); if (okw.length > Math.floor((await bal(u, 'ton') + okw.length * 4 * NANO) / (4 * NANO))) bad('برداشت‌های هم‌زمان بیش از موجودی', String(okw.length));
  for (const w of okw) { const d = await settle([call(OWNER, 'POST', `/api/mini/admin/withdraw/${w.id}`, { approve: false }), call(OWNER, 'POST', `/api/mini/admin/withdraw/${w.id}`, { approve: false }), call(OWNER, 'POST', `/api/mini/admin/withdraw/${w.id}`, { approve: true })]); if (d.filter(x => x.ok).length !== 1) bad('تصمیم دوبل برداشت', JSON.stringify(d.map(x => !!x.ok))); }
}
{ // ۵) استیک هم‌زمان
  const u = users[21]; await W.adminAdjust(u, 'ton', 25 * NANO, 1);
  const rs = await settle(Array.from({ length: 5 }, () => call(u, 'POST', '/api/mini/stake/open', { days: 30, pct: 5, amount: '10' })));
  if (rs.filter(r => r.ok).length > Math.floor((await bal(u, 'ton') + rs.filter(r => r.ok).length * 10 * NANO) / (10 * NANO))) bad('استیک بیش از موجودی', String(rs.filter(r => r.ok).length));
}
{ // ۶) کوپن یک‌بارمصرف هم‌زمان در ساخت ربات
  const kind = 'anonbot'; await W.setTierPlans(kind, 'normal', [{ days: 30, ton: '1', stars: '50' }]);
  const us = users.slice(30, 36); for (const u of us) await W.adminAdjust(u, 'stars', 500, 1);
  const rs = await settle(us.map((u, i) => call(u, 'POST', '/api/mini/build/create', { kind, token: `${600000 + i}:${'A'.repeat(35)}`, days: 30, cur: 'stars', coupon: 'ONCE' })));
  const free = us.filter((u, i) => rs[i].ok && 0).length; void free;
  const used = Number((await get("SELECT used FROM mk_coupons WHERE code='ONCE'")).used);
  if (used > 1) bad('کوپن یک‌بارمصرف بیش از یک‌بار', String(used));
}
{ // ۷) سقف تعداد ربات با ساخت هم‌زمان رایگان (ممبرگیر رایگان)
  const u = users[40]; await W.setSetting('free_days:member13', '30');
  const rs = await settle(Array.from({ length: 8 }, (_, i) => call(u, 'POST', '/api/mini/build/create', { kind: 'member13', token: `${700000 + i}:${'B'.repeat(35)}` })));
  const n = (await F.listBots(u)).length; if (n > 3) bad('عبور از سقف ربات برای کاربر (ساخت هم‌زمان)', `bots=${n}`);
}
{ // ۸) وظیفه: ادعای هم‌زمان یک کاربر
  const tasks = await all('SELECT id FROM mk_tasks'); const u = users[41];
  for (const t of tasks) { await call(u, 'POST', '/api/mini/tasks/open', { id: t.id }); await settle(Array.from({ length: 5 }, () => call(u, 'POST', '/api/mini/tasks/claim', { id: t.id }))); }
}
{ // ۹) چرخش هم‌زمان
  const u = users[42]; await settle(Array.from({ length: 6 }, () => call(u, 'POST', '/api/mini/wheel/spin', {})));
}
{ // ۱۰) چک هم‌زمان: یک چک n=3، ۱۰ ادعاکننده
  const u = users[43]; await W.adminAdjust(u, 'stars', 100, 1);
  const c = await call(u, 'POST', '/api/mini/checks/create', { cur: 'stars', n: 3, act: '5', ref: '0', pub: true });
  if (c.ok) await settle(users.slice(50, 60).map(x => call(x, 'POST', '/api/mini/checks/claim', { id: c.id })));
}

{ // ۱۱) ساخت پولی، تمدید هم‌زمان، ارتقا، حذف
  const u = users[44]; await W.adminAdjust(u, 'stars', 1000, 1); await W.adminAdjust(u, 'ton', 20 * NANO, 1);
  const mk = async (kind, i, extra = {}) => call(u, 'POST', '/api/mini/build/create', { kind, token: `${810000 + i}:${'K'.repeat(35)}`, days: 30, cur: 'stars', ...extra });
  const b1 = await mk('groupmgr', 1); if (!b1.ok) bad('ساخت پولی ناموفق', JSON.stringify(b1));
  else {
    const before = await bal(u, 'stars');
    const rs = await settle(Array.from({ length: 4 }, () => call(u, 'POST', `/api/mini/bots/${b1.bot_id}/renew`, { days: 30, cur: 'stars' })));
    const n = rs.filter(r => r.ok).length, spent = before - (await bal(u, 'stars'));
    if (spent !== n * 40) bad('تمدید هم‌زمان: هزینه ≠ تعداد موفق', `n=${n} spent=${spent}`);
    const sub = F.subscription(await F.ownedBot(u, b1.bot_id)); const days = (sub.expiresAt - Math.floor(Date.now() / 1000)) / 86400;
    if (Math.abs(days - (30 + 30 * n)) > 1) bad('تمدید: مدت اشتباه', `days=${days} n=${n}`);
    const del = await settle([call(u, 'POST', `/api/mini/bots/${b1.bot_id}/action`, { action: 'delete' }), call(u, 'POST', `/api/mini/bots/${b1.bot_id}/action`, { action: 'delete' })]);
    void del;
  }
  const b2 = await mk('selfbot', 2); if (b2.ok) { const b0 = await bal(u, 'stars'); const ups = await settle([call(u, 'POST', `/api/mini/bots/${b2.bot_id}/upgrade`, { tier: 'silver', cur: 'stars', days: 30 }), call(u, 'POST', `/api/mini/bots/${b2.bot_id}/upgrade`, { tier: 'silver', cur: 'stars', days: 30 })]); void b0; void ups; }
}
{ // ۱۲) بازار: خرید هم‌زمان یک کاربر
  const ob = await F.createBot(OWNER, 'anonbot', `${820001}:${'M'.repeat(35)}`, {}).catch(() => null);
  if (ob) {
    const pr = await call(OWNER, 'POST', '/api/mini/admin/market/product', { bot_id: ob.id, title: 'محصول تست', stars: '30', ton: '1', prompt: '' });
    const pid = (await get("SELECT id FROM shop_products WHERE title='محصول تست'"))?.id;
    if (!pr.ok || !pid) bad('ساخت محصول بازار', JSON.stringify(pr));
    else {
      const u = users[45]; await W.adminAdjust(u, 'stars', 100, 1); const b0 = await bal(u, 'stars');
      const rs = await settle(Array.from({ length: 10 }, () => call(u, 'POST', '/api/mini/market/buy', { cur: 'stars', product_id: pid })));
      const n = rs.filter(r => r.ok).length, no = Number((await get('SELECT COUNT(*) n FROM shop_orders WHERE user_id=:u', { u })).n);
      if (n * 30 > b0 || no !== n || b0 - (await bal(u, 'stars')) !== n * 30) bad('خرید هم‌زمان بازار', `n=${n} orders=${no} spent=${b0 - (await bal(u, 'stars'))}`);
    }
  }
}
// ───── دورهای تصادفی ─────
const ROUTES = [
  ['GET', '/api/mini/me'], ['GET', '/api/mini/wallet'], ['GET', '/api/mini/bots'], ['GET', '/api/mini/overview'], ['GET', '/api/mini/income'], ['GET', '/api/mini/stake'], ['GET', '/api/mini/tasks'], ['GET', '/api/mini/wheel'], ['GET', '/api/mini/market'],
  ['GET', '/api/mini/checks'], ['GET', '/api/mini/boost'], ['GET', '/api/mini/build/kinds'], ['GET', '/api/mini/billboards'], ['GET', '/api/mini/wide'], ['GET', '/api/mini/react'], ['GET', '/api/mini/linkdoni'], ['GET', '/api/mini/pvp/lobby']
];
const OWNER_ROUTES = ['/api/mini/admin', '/api/mini/admin/report', '/api/mini/admin/finance', '/api/mini/admin/stake', '/api/mini/admin/tasks', '/api/mini/admin/wheel', '/api/mini/admin/market', '/api/mini/admin/orders', '/api/mini/admin/settings', '/api/mini/admin/pricing', '/api/mini/admin/coupons', '/api/mini/admin/boost', '/api/mini/admin/notices', '/api/mini/admin/pvp', '/api/mini/admin/fun', '/api/mini/admin/node', '/api/mini/admin/gate', '/api/mini/admin/ai', '/api/mini/admin/linkdoni', '/api/mini/admin/billboards'];
const myBots = new Map();
const rtoken = () => `${ri(900000, 900400)}:${pick(['C', 'D', 'e', '_', '-'])}${'z'.repeat(ri(28, 40))}`;
const actions = [
  async u => { const r = pick(ROUTES); await call(u, r[0], r[1]); },
  async u => call(u, 'POST', '/api/mini/transfer', { cur: pick(['ton', 'stars', 'xx', undefined]), amount: amountOf(), to: pick([String(pick(users)), String(pick(users)), '۸۰۰۰۰۰۱', 'SBF-ZZZZZZ', '', '1'.repeat(16), String(u), null]) }),
  async u => { const c = pick(['ton', 'stars']); await W.deposit(u, c, c === 'ton' ? ri(1, 5) * NANO : ri(1, 80), 'R' + ri(1, 40)).catch(() => {}); },
  async u => call(u, 'POST', '/api/mini/withdraw', { cur: pick(['ton', 'stars']), amount: amountOf() }),
  async () => { const w = await get("SELECT id FROM mk_withdrawals WHERE status='pending' ORDER BY RANDOM() LIMIT 1"); if (w) await call(OWNER, 'POST', `/api/mini/admin/withdraw/${w.id}`, { approve: rnd() < 0.6 }); },
  async u => call(u, 'POST', '/api/mini/stake/open', { days: pick([30, 90, 7, '30', '٣٠']), pct: pick([5, 12, 3]), amount: amountOf() }),
  async u => call(u, 'POST', '/api/mini/stake/claim', { id: pick([0, ri(1, 20), 'x']) }),
  async u => { const t = await get('SELECT id FROM mk_tasks ORDER BY RANDOM() LIMIT 1'); if (t) { await call(u, 'POST', '/api/mini/tasks/open', { id: t.id }); await run('UPDATE mk_task_claims SET opened_at=1 WHERE user_id=:u AND status=\'opened\'', { u }); await Promise.all([call(u, 'POST', '/api/mini/tasks/claim', { id: t.id }), call(u, 'POST', '/api/mini/tasks/claim', { id: t.id })]); } },
  async u => { if (rnd() < 0.5) await run('UPDATE mk_wheel_state SET last_spin=0 WHERE user_id=:u', { u }); await Promise.all([call(u, 'POST', '/api/mini/wheel/spin', {}), call(u, 'POST', '/api/mini/wheel/spin', {})]); },
  async u => call(u, 'POST', '/api/mini/wheel/use', { id: ri(0, 10) }),
  async u => { const kind = pick(KINDS); const r = await call(u, 'POST', '/api/mini/build/quote', { kind, tier: pick(['normal', 'silver', 'pro', 'x']), days: pick([30, 7, '٣٠', -1, 99999, null]), coupon: pick(['SIM20', 'sim 20', 'ONCE', '', 'bad', '😀']) }); void r; },
  async u => { const kind = pick(KINDS); const r = await call(u, 'POST', '/api/mini/build/create', { kind, token: rtoken(), tier: pick(['normal', 'silver', 'pro']), days: pick([30, 7, 1, 3]), cur: pick(['ton', 'stars', 'zz']), coupon: pick(['', 'SIM20', 'BAD']), api_id: pick([undefined, '123456']), api_hash: pick([undefined, 'a'.repeat(32), 'short']) }); if (r.ok) myBots.set(r.bot_id, u); },
  async u => { const id = pick([...myBots.keys(), 99999]); await Promise.all([call(u, 'POST', `/api/mini/bots/${id}/renew`, { days: 30, cur: pick(['ton', 'stars']) }), call(u, 'POST', `/api/mini/bots/${id}/renew`, { days: 30, cur: 'stars' })]); },
  async u => { const id = pick([...myBots.keys(), 1]); await call(u, 'POST', `/api/mini/bots/${id}/upgrade`, { tier: pick(['silver', 'pro', 'x']), cur: pick(['ton', 'stars']), days: pick([0, 30]) }); },
  async u => { const id = pick([...myBots.keys(), 2]); const a = pick(['start', 'stop', 'restart', 'delete', 'hax']); const r = await call(u, 'POST', `/api/mini/bots/${id}/action`, { action: a }); if (r.deleted) myBots.delete(id); },
  async u => call(u, 'GET', `/api/mini/bots/${pick([...myBots.keys(), 0, 'abc', '1e3'])}`),
  async u => call(u, 'POST', '/api/mini/checks/create', { cur: pick(['ton', 'stars']), n: pick([1, 2, 5, '٣', 0, 1e9]), act: amountOf(), ref: pick(['0', '1', '']), pub: true }),
  async u => { const c = await get('SELECT id FROM mk_checks ORDER BY RANDOM() LIMIT 1'); if (c) await Promise.all([call(u, 'POST', '/api/mini/checks/claim', { id: c.id }), call(u, 'POST', '/api/mini/checks/claim', { id: c.id })]); },
  async u => { const c = await get("SELECT id,creator FROM mk_checks WHERE status='active' ORDER BY RANDOM() LIMIT 1"); if (c) await Promise.all([call(Number(c.creator), 'POST', '/api/mini/checks/cancel', { id: c.id }), call(Number(c.creator), 'POST', '/api/mini/checks/cancel', { id: c.id })]); },
  async u => call(u, 'POST', '/api/mini/boost/order', { days: pick([1, 7, 30]), qty: pick([1, 5, 0, 1000, 'x']), cur: pick(['ton', 'stars']), chat: pick(['@chan', 'x', '']) }),
  async u => call(u, 'POST', '/api/mini/market/buy', { cur: pick(['ton', 'stars']), product_id: ri(0, 5), field: pick(['x', '']) }),
  async u => call(u, 'POST', '/api/mini/deposit/stars', { amount: amountOf() }),
  async u => call(u, 'POST', '/api/mini/deposit/intent', { amount: amountOf(), wallet: pick(['', ADDR(1), 'zz']) }),
  async u => call(u, 'POST', '/api/mini/wallet/address', { address: pick([ADDR(ri(0, 99)), '', 'bad', ' '.repeat(5), 'x'.repeat(2000)]) }),
  async u => call(u, 'POST', '/api/mini/lang', { lang: pick(['fa', 'en', 'xx']) }),
  async u => call(u, 'POST', '/api/mini/ticket', { text: pick(['سلام', '', 'x'.repeat(5000), '<script>']) }),
  async u => call(u, pick(['GET', 'POST', 'DELETE']), pick(['/api/mini/nope', '/api/mini/admin/hold', '/api/mini/../x', '/api/mini/bots/%FF']), pick([{}, null, [], 'str'])),
  async u => call(u, 'POST', pick(['/api/mini/admin/user/adjust', '/api/mini/admin/hold', '/api/mini/admin/reset', '/api/mini/admin/keys', '/api/mini/admin/restore', '/api/mini/admin/node', '/api/mini/admin/import', '/api/mini/admin/coupon', '/api/mini/admin/theme']), { confirm: true, days: 5 }), // غیرمالک: باید همه رد شوند
  async () => { const r = await call(OWNER, 'GET', pick(OWNER_ROUTES)); void r; },
  async () => call(OWNER, 'POST', '/api/mini/admin/user/adjust', { user_id: pick(users), cur: pick(['ton', 'stars']), delta: pick(['5', '-3', '-9999', amountOf()]), amount: pick(['5', '-3']) }),
  async () => { const u = pick(users); await W.setBanned(u, rnd() < 0.5); },
  async u => call(u, 'POST', '/api/mini/gate/answer', { a: pick(['1', 'x', '']) }),
  async u => call(u, 'POST', '/api/mini/support', { text: pick(['سلام', '', 'x'.repeat(4000)]) })
];
const NO_OWNER_ACTIONS = new Set();
for (let r = 0; r < ROUNDS; r++) {
  const batch = Array.from({ length: ri(1, 6) }, () => { const u = pick(users), a = pick(actions); return a(u).catch(e => bad('استثنای کنترل‌نشده در سناریو', String(e?.stack || e).slice(0, 200))); });
  // هم‌زمانی: گاهی همان کاربر چند عمل را هم‌زمان می‌زند
  if (rnd() < 0.3) { const u = pick(users); for (let i = 0; i < 3; i++) batch.push(pick(actions)(u).catch(e => bad('استثنا (هم‌کاربر)', String(e?.stack || e).slice(0, 200)))); }
  await Promise.all(batch);
  if (r % 50 === 49) { await W.setBanned; }
  if (r % 100 === 99) await checkInvariants('round ' + r);
}
// آزاد کردن بن‌ها و گرفتن همه ← نتیجهٔ نهایی
for (const u of users) { try { await run('UPDATE mk_users SET banned=0 WHERE user_id=:u', { u }); } catch {} }

// ───── ناورداها ─────
async function checkInvariants(tag) {
  const neg = await all('SELECT id,user_id,cur,remaining FROM mk_lots WHERE remaining<0'); if (neg.length) bad(tag + ': لات منفی', JSON.stringify(neg[0]));
  const big = await all('SELECT id FROM mk_lots WHERE remaining>amount'); if (big.length) bad(tag + ': remaining>amount', String(big[0].id));
  for (const cur of ['ton', 'stars']) {
    const lots = Number((await get('SELECT COALESCE(SUM(remaining),0) s FROM mk_lots WHERE cur=:c', { c: cur })).s), tx = Number((await get('SELECT COALESCE(SUM(amount),0) s FROM mk_tx WHERE cur=:c', { c: cur })).s);
    if (lots !== tx) bad(`${tag}: دفتر کل ≠ لات‌ها (${cur})`, `lots=${lots} tx=${tx}`);
    const per = await all('SELECT l.user_id u, SUM(l.remaining) a, (SELECT COALESCE(SUM(amount),0) FROM mk_tx t WHERE t.user_id=l.user_id AND t.cur=:c) b FROM mk_lots l WHERE l.cur=:c GROUP BY l.user_id HAVING a!=b', { c: cur });
    if (per.length) bad(`${tag}: دفتر کل کاربر ≠ لات (${cur})`, JSON.stringify(per[0]));
    const nb = await all('SELECT user_id,SUM(amount) s FROM mk_tx WHERE cur=:c GROUP BY user_id HAVING s<0', { c: cur }); if (nb.length) bad(`${tag}: جمع دفتر منفی`, JSON.stringify(nb[0]));
  }
  const dep = Number((await get("SELECT COUNT(*) n FROM mk_tx WHERE kind='deposit'")).n), depn = Number((await get('SELECT COUNT(*) n FROM mk_deposits')).n); if (dep !== depn) bad(tag + ': تعداد تراکنش شارژ ≠ جدول شارژ', `${dep} vs ${depn}`);
  const dupDep = await all("SELECT ref,user_id,COUNT(*) n FROM mk_tx WHERE kind='deposit' GROUP BY ref HAVING n>1"); if (dupDep.length) bad(tag + ': شارژ دوبل', JSON.stringify(dupDep[0]));
  const open = await all("SELECT * FROM mk_ops WHERE state='open'"); if (open.length) bad(tag + ': عملیات نیمه‌تمام', JSON.stringify(open[0]));
  const rej = await all("SELECT w.id,(SELECT COUNT(*) FROM mk_tx t WHERE t.kind='withdraw_reject' AND t.ref=CAST(w.id AS TEXT) AND t.amount>0) n FROM mk_withdrawals w WHERE w.status='rejected'");
  for (const r of rej) if (Number(r.n) !== 1) bad(tag + ': رد برداشت ≠ یک بازگشت', JSON.stringify(r));
  const pend = await all("SELECT w.id FROM mk_withdrawals w WHERE w.status!='rejected' AND EXISTS(SELECT 1 FROM mk_tx t WHERE t.kind='withdraw_reject' AND t.ref=CAST(w.id AS TEXT))"); if (pend.length) bad(tag + ': بازگشت برای برداشت رد‌نشده', String(pend[0].id));
  const sd = await all("SELECT s.id,(SELECT COUNT(*) FROM mk_tx t WHERE t.kind='stake_return' AND t.ref='stake'||s.id) n FROM mk_stakes s WHERE s.status='done'"); for (const r of sd) if (Number(r.n) !== 1) bad(tag + ': بازگشت اصل استیک', JSON.stringify(r));
  const tp = await all("SELECT task_id,user_id,COUNT(*) n FROM mk_task_claims WHERE status='paid' GROUP BY task_id,user_id HAVING n>1"); if (tp.length) bad(tag + ': جایزهٔ وظیفهٔ دوبل', JSON.stringify(tp[0]));
  const paidN = Number((await get("SELECT COUNT(*) n FROM mk_task_claims WHERE status='paid'")).n), rewN = Number((await get("SELECT COUNT(*) n FROM mk_tx WHERE kind='task_reward'")).n); if (paidN !== rewN) bad(tag + ': وظیفه پرداخت‌شده ≠ تراکنش جایزه', `${paidN} vs ${rewN}`);
  const over = await all('SELECT id,cap,paid_n FROM mk_tasks WHERE cap>0 AND paid_n>cap'); if (over.length) bad(tag + ': ظرفیت وظیفه رد شد', JSON.stringify(over[0]));
  const cu = await all('SELECT code,used,max_uses FROM mk_coupons WHERE max_uses>0 AND used>max_uses'); if (cu.length) bad(tag + ': کوپن بیش از سقف', JSON.stringify(cu[0]));
  const bq = await all("SELECT ownerTelegramId o,COUNT(*) n FROM child_bots WHERE deploymentRef IS NOT NULL GROUP BY o HAVING n>3 AND o!=:o", { o: String(OWNER) }); if (bq.length) bad(tag + ': بیش از سقف ربات', JSON.stringify(bq[0]));
  const dupRef = await all("SELECT deploymentRef,COUNT(*) n FROM child_bots WHERE deploymentRef IS NOT NULL GROUP BY deploymentRef HAVING n>1"); if (dupRef.length) bad(tag + ': ربات تکراری', JSON.stringify(dupRef[0]));
  const ghost = await all("SELECT id,deploymentRef FROM child_bots WHERE deploymentRef IS NOT NULL"); for (const b of ghost) if (!hostBots.has(String(b.deploymentRef))) bad(tag + ': ربات بدون استقرار', String(b.id));
  for (const ref of hostBots.keys()) if (!ghost.some(b => String(b.deploymentRef) === ref)) bad(tag + ': استقرار یتیم (ردیف ندارد)', ref);
  const ck = await all("SELECT id,n,used FROM mk_checks WHERE used>n"); if (ck.length) bad(tag + ': چک بیش از ظرفیت', JSON.stringify(ck[0]));
  const ckd = await all('SELECT check_id,user_id,COUNT(*) n FROM mk_check_claims GROUP BY check_id,user_id HAVING n>1'); if (ckd.length) bad(tag + ': ادعای دوبل چک', JSON.stringify(ckd[0]));
}
await checkInvariants('final');

// ───── آزمون مسیرهای مالک: keysExport و wipeAll ─────
const U1 = 8999001, U2 = 8999002;
await call(U1, 'GET', '/api/mini/me');
for (const p of ['/api/mini/admin/keys', '/api/mini/admin/reset']) { const r = await call(U1, 'POST', p, { confirm: true }); if (!r.__err || !/مالک/.test(r.__err)) bad('مسیر مالک برای غیرمالک باز است', p); }
await W.setSetting('toncenter_key', 'TONKEY_SECRET_VALUE_123'); await W.setSetting('ai_key_gemini', 'AIKEY_SECRET_999');
await W.setSetting('mother_username', 'SaghiFactoryBot');
docs.length = 0;
const ownerBotsBefore = (await all('SELECT id FROM child_bots WHERE ownerTelegramId=:o', { o: String(OWNER) })).length;
const owned = await F.createBot(OWNER, 'anonbot', `${555001}:${'Q'.repeat(35)}`, {}).catch(e => ({ err: e.message }));
const kr = await call(OWNER, 'POST', '/api/mini/admin/keys', {});
const krs = JSON.stringify(kr);
if (/TONKEY_SECRET|AIKEY_SECRET|SECRETTOKEN|:[A-Za-z0-9_-]{30,}/.test(krs)) bad('keysExport: راز در پاسخ HTTP');
if (!kr.ok) bad('keysExport کار نکرد', krs);
if (!docs.every(d => d.chat_id === OWNER)) bad('keysExport: فایل به غیرمالک رفت');
if (!docs.some(d => /TONKEY_SECRET/.test(d.document.content))) bad('keysExport: فایل کلیدها خالی از کلید');
const e1 = await call(OWNER, 'POST', '/api/mini/admin/reset', {}); if (!e1.__err) bad('wipeAll بدون تأیید اجرا شد');
const e2 = await call(OWNER, 'POST', '/api/mini/admin/reset', { confirm: 'true' }); if (!e2.__err) bad('wipeAll با confirm رشته‌ای اجرا شد');
const settingsBefore = JSON.stringify(await all('SELECT key,value FROM mk_settings WHERE key NOT IN (\'bk_day\',\'bk_lock\') AND key NOT LIKE \'pvp_carry%\' ORDER BY key'));
const fsBefore = JSON.stringify(await all('SELECT key,value FROM factory_settings ORDER BY key'));
const ownerBotsIds = JSON.stringify(await all('SELECT id,deploymentRef FROM child_bots WHERE ownerTelegramId=:o ORDER BY id', { o: String(OWNER) }));
const w = await call(OWNER, 'POST', '/api/mini/admin/reset', { confirm: true });
if (!w.ok) bad('wipeAll ناموفق', JSON.stringify(w));
if (JSON.stringify(await all('SELECT id,deploymentRef FROM child_bots WHERE ownerTelegramId=:o ORDER BY id', { o: String(OWNER) })) !== ownerBotsIds) bad('wipeAll: ربات‌های مالک تغییر کرد');
if ((await all('SELECT id FROM child_bots WHERE ownerTelegramId!=:o', { o: String(OWNER) })).length) bad('wipeAll: ربات دیگران ماند');
if (hostBots.size !== (await all("SELECT id FROM child_bots WHERE deploymentRef IS NOT NULL")).length) bad('wipeAll: استقرار یتیم/ناهمگام', `host=${hostBots.size}`);
const settingsAfter = JSON.stringify(await all('SELECT key,value FROM mk_settings WHERE key NOT IN (\'bk_day\',\'bk_lock\') AND key NOT LIKE \'pvp_carry%\' ORDER BY key')); if (settingsBefore !== settingsAfter) bad('wipeAll: mk_settings تغییر کرد');
if (fsBefore !== JSON.stringify(await all('SELECT key,value FROM factory_settings ORDER BY key'))) bad('wipeAll: factory_settings تغییر کرد');
if ((await get('SELECT COUNT(*) n FROM mk_users WHERE user_id!=:o', { o: OWNER })).n) bad('wipeAll: کاربران ماندند');
if ((await get('SELECT COUNT(*) n FROM mk_lots')).n || (await get('SELECT COUNT(*) n FROM mk_tx')).n) bad('wipeAll: دفتر مالی پاک نشد');
if (!docs.some(d => /mother_backup/.test(d.document?.name || ''))) bad('wipeAll: پشتیبان قبل از پاک‌سازی نرفت');
await checkInvariants('after-wipe');
// پس از پاک‌سازی سیستم هنوز کار می‌کند
const post = await call(U2, 'GET', '/api/mini/me'); if (post.__err) bad('پس از wipe مینی‌اپ خراب شد', post.__err);
const dep2 = await W.deposit(U2, 'ton', NANO, 'POST-WIPE'); if (!dep2) bad('پس از wipe شارژ کار نکرد');
void owned; void ownerBotsBefore; void NO_OWNER_ACTIONS; void tokSeq;

console.log(`sim_factory seed=${SEED} users=${users.length} rounds=${ROUNDS} calls=${stats.calls} ok=${stats.ok} ${(Date.now() - t0) / 1000}s`);
if (process.env.SIM_VERBOSE) console.log('ok by route:', JSON.stringify(stats.okBy));
if (process.env.SIM_VERBOSE) console.log('errors:', JSON.stringify(Object.entries(stats.errors).sort((a, b) => b[1] - a[1]).slice(0, 40), null, 1));
if (violations.length) { const u = [...new Set(violations)]; console.log('VIOLATIONS (' + u.length + '):'); for (const v of u.slice(0, 60)) console.log(' ✗', v); process.exit(1); }
console.log('sim_factory: همهٔ ناورداها سالم');
