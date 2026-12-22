/**
 * نرخ لحظه‌ای ارزها نسبت به تتر (دلار). TON/TRX از API عمومی (Binance ← OKX ← CoinGecko)، USDT = ۱،
 * استارز = نرخ ثابتِ قابل‌تنظیم مالک (`stars_usd`، پیش‌فرض ۰٫۰۱۳$). کش ۶۰ ثانیه؛ اگر همهٔ منابع خراب بودند آخرین نرخ
 * ذخیره‌شده تا ۶ ساعت معتبر است و بعد از آن تبدیل «رد» می‌شود (هرگز نرخ حدسی نمی‌دهیم).
 * واحد داخلی دلار: میکرو‌دلار (۱$ = ۱٬۰۰۰٬۰۰۰).
 */
import * as W from './core.js';
import { setting, setSetting, NANO } from './core.js';
import { get, run, all, ret, epoch } from './sql.js';
import { fetch } from 'sdk';
export const MICRO = 1_000_000;
const TTL = 20, STALE = 6 * 3600;
const nowS = () => Math.floor(Date.now() / 1000);
// چند منبع هم‌زمان؛ «میانه» ملاک است تا یک منبع خراب/کهنه نرخ را خراب نکند. (فقط خروجی ≥۲ منبع هم‌خوان «معتبر» است.)
const pair = { ton: ['TONUSDT', 'TON-USDT', 'TON_USDT', 'the-open-network'], trx: ['TRXUSDT', 'TRX-USDT', 'TRX_USDT', 'tron'] };
const SRC = Object.fromEntries(Object.entries(pair).map(([c, [a, b, g, cg]]) => [c, [
  ['binance', async f => Number((await f(`https://api.binance.com/api/v3/ticker/price?symbol=${a}`)).price)],
  ['okx', async f => Number((await f(`https://www.okx.com/api/v5/market/ticker?instId=${b}`)).data[0].last)],
  ['bybit', async f => Number((await f(`https://api.bybit.com/v5/market/tickers?category=spot&symbol=${a}`)).result.list[0].lastPrice)],
  ['kucoin', async f => Number((await f(`https://api.kucoin.com/api/v1/market/orderbook/level1?symbol=${b}`)).data.price)],
  ['gate', async f => Number((await f(`https://api.gateio.ws/api/v4/spot/tickers?currency_pair=${g}`))[0].last)],
  ['mexc', async f => Number((await f(`https://api.mexc.com/api/v3/ticker/price?symbol=${a}`)).price)],
  ['coingecko', async f => Number((await f(`https://api.coingecko.com/api/v3/simple/price?ids=${cg}&vs_currencies=usd`))[cg].usd)]]]));
const median = a => { const v = [...a].sort((x, y) => x - y), m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
export async function rateInfo(cur) { try { return JSON.parse(await setting(`rate_info:${cur}`, '[]')); } catch { return []; } }
const CACHE = {};
export const cachedPrice = cur => cur === 'usdt' || cur === 'usd' ? 1 : (CACHE[cur] ?? null);
/** قیمت یک واحد کامل (۱ TON / ۱ TRX / ۱ USDT / ۱ استارز) به دلار. null = نامعلوم. */
export async function usdPrice(cur, fetcher = getJson) {
  if (cur === 'usd' || cur === 'usdt') return 1;
  if (cur === 'stars') { const v = Number(await setting('stars_usd', '0.013')); return v > 0 && v < 1 ? v : null; }
  const srcs = SRC[cur]; if (!srcs) return null;
  let c = null; try { c = JSON.parse(await setting(`rate:${cur}`, '')); } catch { /* */ }
  if (c && nowS() - c.t < TTL) { CACHE[cur] = c.p; return c.p; }
  const res = await Promise.allSettled(srcs.map(async ([name, fn]) => ({ name, p: await fn(fetcher) })));
  const ok = res.filter(r => r.status === 'fulfilled' && r.value.p > 0 && Number.isFinite(r.value.p)).map(r => r.value);
  if (ok.length) {
    let p = median(ok.map(x => x.p));
    const good = ok.filter(x => Math.abs(x.p - p) / p <= 0.03); if (good.length >= 2) p = median(good.map(x => x.p)); // دورافتاده‌ها حذف
    CACHE[cur] = p; await setSetting(`rate:${cur}`, JSON.stringify({ p, t: nowS() })); await setSetting(`rate_info:${cur}`, JSON.stringify(ok.map(x => ({ s: x.name, p: x.p })))); return p;
  }
  return c && nowS() - c.t < STALE ? c.p : null;
}
/** مقدار داخلی ارز (نانوتون / استارز / میکروتتر‌ترون…) ← میکرو‌دلار؛ null اگر نرخ نامعلوم. */
export async function toMicroUsd(cur, units, fetcher) {
  const p = await usdPrice(cur, fetcher); if (p == null) return null;
  const whole = cur === 'ton' ? Number(units) / NANO : cur === 'trx' ? Number(units) / MICRO : cur === 'usdt' ? Number(units) / MICRO : Number(units);
  return Math.floor(whole * p * MICRO);
}
/** برعکس: چند واحد داخلی از ارز با این میکرو‌دلار (گرد به بالا برای مشتری‌پرداخت). */
export async function fromMicroUsd(cur, micro, fetcher) {
  const p = await usdPrice(cur, fetcher); if (p == null) return null;
  const whole = micro / MICRO / p; const mult = cur === 'ton' ? NANO : cur === 'stars' ? 1 : MICRO;
  return Math.ceil(whole * mult);
}
export const usd = m => '$' + (Math.trunc(m) / MICRO).toFixed(Math.abs(m) >= MICRO ? 2 : 4).replace(/(\.\d*?[1-9])0+$|\.0+$/, '$1').replace(/^(\$-?\d+)$/, '$1.00');
export const parseUsd = x => { const s = String(x ?? '').replace(/[۰-۹]/g, c => '۰۱۲۳۴۵۶۷۸۹'.indexOf(c)).replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/[$,\s]/g, '').replace('٫', '.'); if (!/^\d+(\.\d{1,6})?$/.test(s)) return null; return Math.round(Number(s) * MICRO); };

// ───── (ادغام‌شده از http.js) ─────
export async function getJson(url, init, ms = 8000) {
  let timer; const timeout = typeof setTimeout === 'function' ? new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('timeout')), ms); }) : new Promise(() => {});
  let r; try { r = await Promise.race([fetch(url, init), timeout]); } finally { if (typeof clearTimeout === 'function') clearTimeout(timer); }
  if (r.status >= 400) throw new Error('http ' + r.status);
  return await r.json();
}

// ───── (ادغام‌شده از chain.js) ─────
export const USDT_BSC = '0x55d398326f99059ff775485246999027b3197955';
const TRANSFER = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const RPCS = ['https://bsc-dataseed.binance.org', 'https://bsc-dataseed1.defibit.io', 'https://rpc.ankr.com/bsc'];
export const CHAIN_TTL = 3 * 3600;
export const NETS = { trx: { label: 'TRX (TRON)', addrKey: 'trx_address', re: /^T[1-9A-HJ-NP-Za-km-z]{33}$/ }, usdt: { label: 'USDT (BEP20)', addrKey: 'bsc_address', re: /^0x[0-9a-fA-F]{40}$/ },
  usdt_ton: { label: 'USDT (شبکه TON)', addrKey: 'ton_address', re: /^(EQ|UQ|kQ|0Q)[A-Za-z0-9_-]{46}$/ } };
export const USDT_TON_MASTER = 'EQCxE6mUtQJKFnGfaROTKOt1lZbDiiX1kCixRv7Nw2Id_sDs';
const isUsdt = c => String(c).startsWith('usdt');
const json = getJson;
export const chainAddress = async cur => { const a = (await W.setting(NETS[cur]?.addrKey || '', '')).trim(); return NETS[cur]?.re.test(a) ? a : ''; };
export const minDepUsd = async () => Math.max(0, Number(await W.setting('min_dep_usd', '1')) || 0);

/** ساخت قصد شارژ: مبلغ دقیقی که کاربر باید بفرستد (۶ رقم اعشار، یکتا). */
export async function makeIntent(uid, cur, amount) {
  if ((await W.setting('usd_deposit_on', '0')) !== '1') throw new Error('شارژ دلاری فعلاً غیرفعال است.');
  if (!NETS[cur]) throw new Error('ارز نامعتبر است.');
  const addr = await chainAddress(cur); if (!addr) throw new Error('شارژ با این ارز فعلاً فعال نیست (آدرس مالک ثبت نشده).');
  const a = Number(amount); if (!(a > 0) || a > 1e6) throw new Error('مبلغ نامعتبر است.');
  const p = isUsdt(cur) ? 1 : null;
  const price = p ?? await usdPrice('trx'); if (!price) throw new Error('نرخ لحظه‌ای در دسترس نیست؛ کمی بعد تلاش کن.');
  if (a * price < await minDepUsd()) throw new Error(`حداقل شارژ ${usd(Math.round((await minDepUsd()) * 1e6))} است.`);
  // لغو قصدهای قبلی همین کاربر برای همین ارز
  for (const r of await all("SELECT key FROM mk_settings WHERE key LIKE :k", { k: `ci:${cur}:%` })) { try { const v = JSON.parse((await W.setting(r.key)) || '{}'); if (v.uid === uid || v.exp < epoch()) await run('DELETE FROM mk_settings WHERE key=:k', { k: r.key }); } catch { /* */ } }
  const base = Math.round(a * 1e6);
  for (let i = 0; i < 30; i++) {
    const units = base + Math.floor(Math.random() * 9999) + 1, key = `ci:${cur}:${units}`;
    const ok = await ret("INSERT INTO mk_settings(key,value) VALUES(:k,:v) ON CONFLICT(key) DO NOTHING RETURNING key", { k: key, v: JSON.stringify({ uid, exp: epoch() + CHAIN_TTL }) });
    if (ok.length) return { cur, units, amount: (units / 1e6).toFixed(6), address: addr, network: NETS[cur].label, expires: epoch() + CHAIN_TTL };
  }
  throw new Error('تولید مبلغ یکتا ناموفق بود؛ دوباره تلاش کن.');
}
export const hasOpenIntent = async () => !!(await get("SELECT 1 AS x FROM mk_settings WHERE key LIKE 'ci:%' LIMIT 1"));

async function credit(cur, units, ref, tell, ts = 0) {
  const row = await get('SELECT value FROM mk_settings WHERE key=:k', { k: `ci:${cur}:${units}` });
  let it = null; try { it = row && JSON.parse(row.value); } catch { /* */ }
  if (!it || it.exp < epoch() - 600) return tell?.unmatched?.(cur, units, ref, ts && epoch() - ts / 1000 > 86400) ?? 0;
  const claim = await ret('DELETE FROM mk_settings WHERE key=:k RETURNING key', { k: `ci:${cur}:${units}` }); if (!claim.length) return 0;
  let res; try { res = await W.depositUsd(it.uid, isUsdt(cur) ? 'usdt' : cur, units, ref, 'chain'); }
  catch (e) { await run('INSERT OR IGNORE INTO mk_settings(key,value) VALUES(:k,:v)', { k: `ci:${cur}:${units}`, v: row.value }); return 0; } // نرخ نامعلوم: قصد برمی‌گردد، نوبت بعد
  if (res === null) return 0;
  await tell?.ok?.(it.uid, cur, units, res); return 1;
}
async function pollTrx(addr, tell) {
  const j = await json(`https://api.trongrid.io/v1/accounts/${addr}/transactions?only_to=true&only_confirmed=true&limit=50`);
  let n = 0;
  for (const tx of j.data || []) {
    const c = tx.raw_data?.contract?.[0]; if (c?.type !== 'TransferContract' || tx.ret?.[0]?.contractRet !== 'SUCCESS') continue;
    n += await credit('trx', Number(c.parameter.value.amount), 'trx:' + tx.txID, tell, tx.block_timestamp);
  }
  return n;
}
async function rpc(method, params) { let last; for (const u of RPCS) { try { const r = await json(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }); if (r.error) throw new Error(r.error.message); return r.result; } catch (e) { last = e; } } throw last; }
async function pollBsc(addr, tell) {
  const latest = parseInt(await rpc('eth_blockNumber', []), 16);
  let from = Number(await W.setting('bsc_last', '0')) + 1; if (from <= 1 || latest - from > 4000) from = latest - 1200;
  const to = Math.min(latest, from + 3000); let n = 0;
  const logs = await rpc('eth_getLogs', [{ fromBlock: '0x' + from.toString(16), toBlock: '0x' + to.toString(16), address: USDT_BSC, topics: [TRANSFER, null, '0x' + '0'.repeat(24) + addr.slice(2).toLowerCase()] }]);
  for (const l of logs || []) n += await credit('usdt', Number(BigInt(l.data) / 10n ** 12n), `bsc:${l.transactionHash}:${parseInt(l.logIndex, 16)}`, tell);
  await W.setSetting('bsc_last', String(to)); return n;
}
async function pollTonUsdt(addr, tell) {
  const key = await W.setting('toncenter_key', '');
  const j = await json(`https://toncenter.com/api/v3/jetton/transfers?owner_address=${encodeURIComponent(addr)}&direction=in&jetton_master=${USDT_TON_MASTER}&limit=50&sort=desc${key ? '&api_key=' + encodeURIComponent(key) : ''}`);
  let n = 0;
  for (const t of j.jetton_transfers || []) { if (t.transaction_aborted) continue; n += await credit('usdt_ton', Number(t.amount), 'tonusdt:' + t.transaction_hash, tell, Number(t.transaction_now || 0) * 1000); }
  return n;
}
/** هر ≥ minGap ثانیه یک‌بار (قفل اتمیک). خروجی: تعداد واریز جدید یا null. */
export async function pollChainIfDue(minGap = 20, tell = {}) {
  const now = epoch();
  const c = await ret("INSERT INTO mk_settings(key,value) VALUES('chain_poll_at',:n) ON CONFLICT(key) DO UPDATE SET value=:n WHERE CAST(mk_settings.value AS INTEGER)<:cut RETURNING key", { n: String(now), cut: now - minGap });
  if (!c.length) return null; let n = 0;
  for (const [cur, fn] of [['trx', pollTrx], ['usdt', pollBsc], ['usdt_ton', pollTonUsdt]]) { const a = await chainAddress(cur); if (!a) continue; try { n += await fn(a, tell); } catch (e) { await tell?.error?.(cur, String(e?.message || e)); } }
  await run("DELETE FROM mk_settings WHERE key LIKE 'ci:%' AND CAST(json_extract(value,'$.exp') AS INTEGER)<:c", { c: now - 7200 });
  return n;
}
