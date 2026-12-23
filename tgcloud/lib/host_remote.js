// میزبان راه‌دور: ربات مادر (روی Telegram Serverless) برای ساخت/روشن/خاموش/حذف ربات‌های فرزند
// به میزبان Cloudflare دستور می‌دهد. (Serverless فقط وب‌هوک ربات خودش را می‌پذیرد؛ فرزندها باید جای دیگر اجرا شوند.)
// مخزن عمومی است: کلید داخل مخزن نیست؛ CI آن را از Secret می‌سازد و فقط در کد مستقرشده می‌گذارد.
import { fetch, api } from 'sdk';
import { all, get, run } from './wallet/sql.js';
import { FACTORY_OWNER_ID } from './access.js';

export const HOST_URL = (typeof globalThis !== 'undefined' && globalThis.__saghiHostUrl) || 'https://saghi-bot-factory.soroshsamad.workers.dev';
export const HOST_KEY = '__HOST_KEY__'; // هنگام استقرار با sha256(MASTER_KEY+':host2') جایگزین می‌شود؛ هرگز مقدار واقعی را اینجا ننویس.

// در آزمون‌های آفلاین قدیمی (بدون میزبان) با SAGHI_NO_REMOTE=1 خاموش می‌شود؛ روی Serverless هرگز تنظیم نیست.
export const remoteEnabled = () => !(typeof process !== 'undefined' && process.env && process.env.SAGHI_NO_REMOTE);

// ── چند میزبان: Cloudflare (پیش‌فرض) و «سرور سوم» (Node + workerd روی fadehost). آدرس و کلید سرور سوم در تنظیمات مادر
// (nd_url / nd_key؛ با /node set) نگه داشته می‌شود، نه در مخزن. هر ربات یک بار جا می‌گیرد: nd:<id> = 1 یعنی روی سرور سوم.
const CF = { url: HOST_URL, key: HOST_KEY };
const S = {
  get: async k => { try { return (await get('SELECT value FROM mk_settings WHERE key=:k', { k }))?.value ?? ''; } catch { return ''; } },
  set: async (k, v) => { await run('INSERT INTO mk_settings(key,value) VALUES(:k,:v) ON CONFLICT(key) DO UPDATE SET value=excluded.value', { k, v: String(v) }); },
  del: async k => { await run('DELETE FROM mk_settings WHERE key=:k', { k }); }
};
const placed = new Map();
let nodeCache = { t: 0, v: null };
export async function nodeCfg() {
  if (Date.now() - nodeCache.t < 20000) return nodeCache.v;
  const url = (await S.get('nd_url')).replace(/\/+$/, ''), key = await S.get('nd_key');
  nodeCache = { t: Date.now(), v: /^https:\/\//.test(url) && key ? { url, key, node: true } : null };
  return nodeCache.v;
}
export const nodeReset = () => { nodeCache = { t: 0, v: null }; placed.clear(); };
export async function onNode(id) {
  id = String(id); if (placed.has(id)) return placed.get(id);
  const v = (await S.get('nd:' + id)) === '1'; placed.set(id, v); return v;
}
async function target(id) {
  if (id === undefined || id === null || !(await onNode(id))) return CF;
  const c = await nodeCfg(); if (!c) throw new Error('سرور سوم تنظیم نشده است.');
  return c;
}
async function call(op, body, t) {
  t = t || await target(body && body.id);
  let res, j;
  try {
    res = await fetch(t.url + '/host/' + op, { method: 'POST', headers: { authorization: 'Bearer ' + t.key, 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });
    j = await res.json();
  } catch (e) { throw new Error(t.node ? 'ارتباط با سرور سوم برقرار نشد؛ شاید خوابیده است. کمی بعد دوباره تلاش کن.' : 'ارتباط با میزبان ربات‌ها برقرار نشد؛ کمی بعد دوباره تلاش کن.'); }
  if (!j || !j.ok) { const e = new Error((j && j.error) || 'خطای میزبان ربات‌ها'); if (j && j.debug) e.debug = j.debug; throw e; }
  return j.result;
}
// تنظیمات سراسری (جوین اجباری، گسترده، هوش مصنوعی) روی هر دو میزبان نوشته می‌شود؛ خطای سرور سوم مانع نمی‌شود.
async function both(op, body) {
  const r = await call(op, body, CF);
  const n = await nodeCfg(); if (n) { try { await call(op, body, n); } catch (e) { console.error('node ' + op, e?.message || e); } }
  return r;
}
// شمارندهٔ امروزِ Cloudflare (هر ۵ دقیقه یک بار تازه می‌شود) برای تصمیم «سرریز به سرور سوم» (پیش‌فرض ۸۰ هزار)
export async function cfToday() {
  const day = new Date().toISOString().slice(0, 10);
  try {
    const st = JSON.parse((await S.get('nd_cnt')) || '{}');
    if (st.day === day && Date.now() - st.at < 300000) return st;
    const raw = (await call('reqstats', {}, CF)) || {}, d = raw[day] || {};
    const n = Object.values(d).reduce((a, b) => a + (Number(b) || 0), 0);
    const out = { day, at: Date.now(), n, bots: Object.fromEntries(Object.entries(d).filter(([k]) => /^bot:\d+$/.test(k)).map(([k, v]) => [k.slice(4), v])) };
    await S.set('nd_cnt', JSON.stringify(out)); return out;
  } catch { return { day, at: 0, n: 0, bots: {} }; }
}
// سرور سوم فقط «کمکی» است: وقتی نسخهٔ کدش با Cloudflare یکی نیست (مثلاً فیدهاست سقف دیپلوی دارد) ربات‌ها روی Cloudflare می‌مانند
let fresh = { at: 0, v: false };
export const nodeFreshReset = () => { fresh = { at: 0, v: false }; };
export async function nodeFresh() {
  if (Date.now() - fresh.at < 120000) return fresh.v;
  let v = false;
  try { const n = await nodeCfg(); if (n) { const [a, b] = await Promise.all([call('ver', {}, CF), call('ver', {}, n)]); v = Boolean(a?.build && a.build === b?.build); await buildSeen(a?.build); } } catch { v = false; }
  fresh = { at: Date.now(), v }; return v;
}
/** از کِی نسخهٔ کد Cloudflare عوض نشده؟ (برای قانون ۲۴ ساعت ثابت) */
async function buildSeen(id) {
  if (!id) return;
  let o = {}; try { o = JSON.parse((await S.get('bld_seen')) || '{}'); } catch { /* */ }
  if (o.id !== id) await S.set('bld_seen', JSON.stringify({ id, since: Date.now() }));
}
export const STABLE_MS = 24 * 3600 * 1000;
export async function stableSince() { try { const o = JSON.parse((await S.get('bld_seen')) || '{}'); return Number(o.since) || 0; } catch { return 0; } }
export const nodeMax = async () => Number(await S.get('nd_max')) || 30;
export const nodeSetMax = async n => { await S.set('nd_max', Math.max(1, Math.floor(Number(n) || 30))); };
export const nodeCap = async () => Number(await S.get('nd_cap')) || 80000;
export const overCap = async () => (await cfToday()).n >= await nodeCap();

const chains = new Map();
const lock = async (key, fn) => {
  const prev = chains.get(key) || Promise.resolve();
  const next = prev.catch(() => {}).then(fn);
  chains.set(key, next);
  try { return await next; } finally { if (chains.get(key) === next) chains.delete(key); }
};

export const remoteHost = {
  apiBase: 'https://api.telegram.org',
  lock,
  // ربات جدید: همیشه Cloudflare؛ فقط وقتی امروز به سقف (۸۰ هزار) رسید و سرور سوم هم هم‌نسخه و در دسترس بود → سرور سوم.
  provision: async (id, cfg) => {
    id = String(id);
    if (await onNode(id)) return call('provision', { id, cfg });
    const n = await nodeCfg();
    if (n && await overCap() && await nodeFresh()) {
      try { const r = await call('provision', { id, cfg }, n); await S.set('nd:' + id, '1'); placed.set(id, true); return r; }
      catch (e) { console.error('provision on node failed, using Cloudflare', e?.message || e); }
    }
    return call('provision', { id, cfg }, CF);
  },
  start: id => call('start', { id }),
  stop: id => call('stop', { id }),
  // پس از حذف، جای ربات فراموش می‌شود؛ وگرنه رباتی تازه با همان شناسه (حذف + توکن جدید) به سرور سومِ قدیمی می‌رفت و استارت نمی‌شد.
  destroy: async id => { const r = await call('destroy', { id }); try { await S.del('nd:' + String(id)); } catch { /* */ } placed.delete(String(id)); return r; },
  forget: async id => { try { await S.del('nd:' + String(id)); } catch { /* */ } placed.delete(String(id)); },
  stats: id => call('stats', { id }),
  setExpiry: (id, at) => call('setExpiry', { id, at }),
  tables: id => call('tables', { id }),
  rows: (id, table, offset, limit) => call('rows', { id, table, offset, limit }),
  cfg: id => call('cfg', { id }),
  token: id => call('token', { id }), // توکن رمزشدهٔ خود میزبان (ربات‌هایی که توکنشان دستی داده شده)
  restoreCfg: (id, cfg) => call('restoreCfg', { id, cfg }),
  restoreRows: (id, table, columns, rows) => call('restoreRows', { id, table, columns, rows }),
  deliver: (id, payload) => call('deliver', { id, payload }),
  setGlobalJoin: cfg => both('gj', { cfg }),
  setWide: cfg => both('wd', { cfg }),
  setAi: cfg => both('ai', { cfg }),
  aiChat: b => call('aichat', b, CF),
  setTier: (id, tier) => call('setTier', { id, tier }),
  setAccount: (id, creds) => call('setAccount', { id, creds }),
  accountState: id => call('accountState', { id }),
  accountLogin: (id, a) => call('accountLogin', { id, a }),
  reqStats: () => call('reqstats', {}, CF),
  tg: (op, a) => call('tg', { op, a }, CF),
  apiCreds: a => call('apicreds', { a }, CF),
  ipClaim: (task, uid) => call('ipclaim', { task, uid }, CF),
  ipRelease: (task, uid) => call('iprelease', { task, uid }, CF)
};

/** انتقال یک ربات (غیر سلف) از Cloudflare به سرور سوم: خاموش روی CF ← ساخت روی سرور سوم ← کپی جدول‌ها ← روشن. دادهٔ CF پاک نمی‌شود. */
async function relocate(id, from, to) {
  const toNode = Boolean(to.node);
  const cfg0 = await call('cfg', { id }, from); if (!cfg0) throw new Error('ربات روی میزبان مبدأ پیدا نشد.');
  if (['self', 'multi'].includes(cfg0.dir)) throw new Error('ربات سلف (نشست اکانت) فعلاً جابه‌جا نمی‌شود.');
  let token = null;
  try { token = await call('token', { id }, from); } catch { /* */ }
  if (!token) token = await api.getManagedBotToken({ user_id: Number(id) });
  await call('stop', { id }, from); // وب‌هوک برداشته می‌شود؛ تلگرام پیام‌ها را تا ۲۴ ساعت نگه می‌دارد
  try {
    await call('provision', { id, cfg: { token, kind: cfg0.kind, dir: cfg0.dir, ownerId: cfg0.ownerId, username: cfg0.username, expiresAt: cfg0.expiresAt, tier: cfg0.tier, keepStopped: true } }, to);
    let rows = 0;
    for (const t of (await call('tables', { id }, from)) || []) {
      for (let off = 0; ; off += 150) {
        const r = await call('rows', { id, table: t.name, offset: off, limit: 150 }, from);
        if (!r?.rows?.length) break;
        rows += await call('restoreRows', { id, table: t.name, columns: r.columns, rows: r.rows }, to) || 0;
        if (r.rows.length < 150) break;
      }
    }
    if (cfg0.enabled !== false) await call('start', { id }, to);
    if (toNode) await S.set('nd:' + id, '1'); else await S.del('nd:' + id);
    placed.set(id, toNode);
    return { id, rows };
  } catch (e) {
    if (cfg0.enabled !== false) { try { await call('start', { id }, from); } catch { /* */ } }
    throw e;
  }
}
export const moveBot = id => lock('move:' + String(id), () => moveBotNow(id)); // دو انتقال هم‌زمان یک ربات (ریبالانس + دستی) نباید تداخل کنند
export const moveBack = id => lock('move:' + String(id), () => moveBackNow(id));
async function moveBotNow(id) {
  id = String(id);
  if (await onNode(id)) throw new Error('این ربات همین الان روی سرور سوم است.');
  const n = await nodeCfg(); if (!n) throw new Error('سرور سوم تنظیم نشده است. /node set آدرس کلید');
  if (!(await nodeFresh())) throw new Error('کد سرور سوم با Cloudflare هم‌نسخه نیست؛ اول سرور سوم را آپدیت (redeploy) کن.');
  return relocate(id, CF, n);
}
/** برگرداندن ربات از سرور سوم به Cloudflare (داده هم کپی می‌شود؛ داده روی سرور سوم پاک نمی‌شود). */
async function moveBackNow(id) {
  id = String(id);
  if (!(await onNode(id))) throw new Error('این ربات روی Cloudflare است.');
  const n = await nodeCfg(); if (!n) throw new Error('سرور سوم تنظیم نشده است؛ /node set آدرس کلید');
  return relocate(id, n, CF);
}

/** با فعالیت ربات مادر هر ≥۱۰ دقیقه: اگر Cloudflare به سقف رسیده، حداکثر ۲ ربات پرمصرف (غیر سلف) را به سرور سوم می‌برد. */
export async function rebalanceTick() {
  const n = await nodeCfg(); if (!n) return [];
  const last = Number(await S.get('nd_tick')) || 0; if (Date.now() - last < 120000) return [];
  await S.set('nd_tick', Date.now());
  if (!(await nodeFresh())) { // سرور سوم قدیمی است ⇒ ربات‌های روی آن (غیر سلف) به Cloudflare برمی‌گردند تا کد آپدیت‌شده کار کند
    const out = [];
    for (const b of await all("SELECT deploymentRef AS id, kind FROM child_bots b JOIN mk_settings s ON s.key='nd:'||b.deploymentRef WHERE s.value='1' AND b.kind NOT IN ('selfbot','multimanager') LIMIT 2")) {
      try { out.push(await moveBack(b.id)); } catch (e) { out.push({ id: b.id, error: String(e?.message || e).slice(0, 100) }); }
    }
    return out;
  }
  if (!(await overCap())) return stableMove();
  const st = await cfToday(), out = [];
  // سلف/چندحسابه جابه‌جا نمی‌شوند؛ اگر پرمصرف‌ترین‌ها آن‌ها باشند نباید جای انتقال‌های ممکن را بگیرند
  const fixed = new Set((await all("SELECT deploymentRef AS id FROM child_bots WHERE kind IN ('selfbot','multimanager')")).map(r => String(r.id)));
  const ids = Object.entries(st.bots || {}).sort((a, b) => b[1] - a[1]).map(([id]) => id).filter(id => !fixed.has(id));
  let tries = 0;
  for (const id of ids) {
    if (out.filter(x => !x.error).length >= 2 || tries >= 6) break; if (await onNode(id)) continue;
    tries++;
    try { out.push(await moveBot(id)); } catch (e) { out.push({ id, error: String(e?.message || e).slice(0, 100) }); }
  }
  return out;
}
/** ربات‌هایی که ≥۲۴ ساعت کدشان عوض نشده (بدون دیپلوی) از Cloudflare به سرور سوم می‌روند؛ حداکثر ۲ تا در هر نوبت و تا سقف تعداد nd_max. */
async function stableMove() {
  const since = await stableSince(); if (!since || Date.now() - since < STABLE_MS) return [];
  const on = Number((await get("SELECT COUNT(*) AS c FROM child_bots b JOIN mk_settings s ON s.key='nd:'||b.deploymentRef WHERE s.value='1'"))?.c || 0);
  const room = (await nodeMax()) - on; if (room <= 0) return [];
  const out = [];
  for (const b of await all("SELECT deploymentRef AS id FROM child_bots b WHERE deploymentRef IS NOT NULL AND deploymentRef!='' AND kind NOT IN ('selfbot','multimanager') AND NOT EXISTS (SELECT 1 FROM mk_settings s WHERE s.key='nd:'||b.deploymentRef AND s.value='1') ORDER BY b.rowid LIMIT 12")) {
    if (out.length >= Math.min(2, room)) break;
    if (!/^\d{5,15}$/.test(String(b.id))) continue;
    try {
      const tb = (await call('tables', { id: b.id }, CF)) || [];
      if (tb.reduce((a, t) => a + (Number(t.rows ?? t.count) || 0), 0) > 3000) continue; // دادهٔ زیاد: روی Cloudflare بماند
      out.push(await moveBot(b.id));
    } catch (e) { out.push({ id: b.id, error: String(e?.message || e).slice(0, 100) }); }
  }
  return out;
}
export async function nodeStatus() {
  const n = await nodeCfg(); const st = await cfToday();
  let up = null, res = null, nodeToday = 0; if (n) { try { const rq = (await call('reqstats', {}, n)) || {}; up = true; nodeToday = Object.values(rq[new Date().toISOString().slice(0, 10)] || {}).reduce((a, b) => a + (Number(b) || 0), 0); res = await call('res', {}, n).catch(() => null); } catch { up = false; } }
  const tot = Number((await get("SELECT COUNT(*) AS c FROM child_bots WHERE deploymentRef IS NOT NULL AND deploymentRef!=''"))?.c || 0);
  const cnt = Number((await get("SELECT COUNT(*) AS c FROM child_bots b JOIN mk_settings s ON s.key='nd:'||b.deploymentRef WHERE s.value='1'"))?.c || 0);
  return { configured: Boolean(n), url: n?.url || '', up, fresh: n ? await nodeFresh() : false, bots: cnt, total: tot, cf: Math.max(0, tot - cnt), cfToday: st.n, nodeToday, res, cap: await nodeCap(), max: await nodeMax(), stableH: Math.floor(((await stableSince()) ? Date.now() - (await stableSince()) : 0) / 3600000) };
}
export async function nodeSet(url, key) { if (!/^https:\/\/[^\s]+$/.test(url) || String(key || '').length < 16) throw new Error('فرمت: /node set https://آدرس کلید'); await S.set('nd_url', url); await S.set('nd_key', key); nodeReset(); }
export async function nodeOff() { await S.del('nd_url'); await S.del('nd_key'); nodeReset(); }
export const nodeSetCap = async n => { await S.set('nd_cap', Math.max(1000, Math.floor(Number(n) || 80000))); };
