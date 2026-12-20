/**
 * نرخ لحظه‌ای ارزها نسبت به تتر (دلار). TON/TRX از API عمومی (Binance ← OKX ← CoinGecko)، USDT = ۱،
 * استارز = نرخ ثابتِ قابل‌تنظیم مالک (`stars_usd`، پیش‌فرض ۰٫۰۱۳$). کش ۶۰ ثانیه؛ اگر همهٔ منابع خراب بودند آخرین نرخ
 * ذخیره‌شده تا ۶ ساعت معتبر است و بعد از آن تبدیل «رد» می‌شود (هرگز نرخ حدسی نمی‌دهیم).
 * واحد داخلی دلار: میکرو‌دلار (۱$ = ۱٬۰۰۰٬۰۰۰).
 */
import { setting, setSetting, NANO } from './core.js';
export const MICRO = 1_000_000;
const TTL = 60, STALE = 6 * 3600;
const nowS = () => Math.floor(Date.now() / 1000);
const SRC = {
  ton: [
    async f => Number((await f('https://api.binance.com/api/v3/ticker/price?symbol=TONUSDT')).price),
    async f => Number((await f('https://www.okx.com/api/v5/market/ticker?instId=TON-USDT')).data[0].last),
    async f => Number((await f('https://api.coingecko.com/api/v3/simple/price?ids=the-open-network&vs_currencies=usd'))['the-open-network'].usd)],
  trx: [
    async f => Number((await f('https://api.binance.com/api/v3/ticker/price?symbol=TRXUSDT')).price),
    async f => Number((await f('https://www.okx.com/api/v5/market/ticker?instId=TRX-USDT')).data[0].last),
    async f => Number((await f('https://api.coingecko.com/api/v3/simple/price?ids=tron&vs_currencies=usd')).tron.usd)],
};
const getJson = async url => { const c = new AbortController(), t = setTimeout(() => c.abort(), 6000); try { const r = await fetch(url, { signal: c.signal }); if (!r.ok) throw new Error('http ' + r.status); return await r.json(); } finally { clearTimeout(t); } };
/** قیمت یک واحد کامل (۱ TON / ۱ TRX / ۱ USDT / ۱ استارز) به دلار. null = نامعلوم. */
export async function usdPrice(cur, fetcher = getJson) {
  if (cur === 'usd' || cur === 'usdt') return 1;
  if (cur === 'stars') { const v = Number(await setting('stars_usd', '0.013')); return v > 0 && v < 1 ? v : null; }
  const srcs = SRC[cur]; if (!srcs) return null;
  let c = null; try { c = JSON.parse(await setting(`rate:${cur}`, '')); } catch { /* */ }
  if (c && nowS() - c.t < TTL) return c.p;
  for (const s of srcs) { try { const p = await s(fetcher); if (p > 0 && Number.isFinite(p)) { await setSetting(`rate:${cur}`, JSON.stringify({ p, t: nowS() })); return p; } } catch { /* منبع بعدی */ } }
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
