/**
 * شارژ با ترون (TRX، شبکهٔ TRON) و تتر (USDT، شبکهٔ BEP20) — تشخیص خودکار بدون ممو:
 * کاربر مبلغ می‌زند؛ مبلغ یکتا (چند میکرو اضافه) می‌سازیم؛ واریز با همان مبلغ دقیق به آدرس مالک ← تبدیل به دلار.
 * منابع: TronGrid (بدون کلید)، RPC عمومی BSC (eth_getLogs روی Transfer توکن USDT). آدرس‌ها: تنظیمات trx_address / bsc_address.
 * هر واریز با ref یکتا (`trx:<txid>` / `bsc:<tx>:<idx>`) فقط یک‌بار ثبت می‌شود. نامطابق ← اعلان به مالک.
 */
import * as W from './core.js';
import { get, run, all, ret, epoch } from './sql.js';
import { usd, usdPrice } from './rates.js';
import { getJson } from './http.js';
export const USDT_BSC = '0x55d398326f99059ff775485246999027b3197955';
const TRANSFER = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const RPCS = ['https://bsc-dataseed.binance.org', 'https://bsc-dataseed1.defibit.io', 'https://rpc.ankr.com/bsc'];
export const TTL = 3 * 3600;
export const NETS = { trx: { label: 'TRX (TRON)', addrKey: 'trx_address', re: /^T[1-9A-HJ-NP-Za-km-z]{33}$/ }, usdt: { label: 'USDT (BEP20)', addrKey: 'bsc_address', re: /^0x[0-9a-fA-F]{40}$/ } };
const json = getJson;
export const chainAddress = async cur => { const a = (await W.setting(NETS[cur]?.addrKey || '', '')).trim(); return NETS[cur]?.re.test(a) ? a : ''; };
export const minDepUsd = async () => Math.max(0, Number(await W.setting('min_dep_usd', '1')) || 0);

/** ساخت قصد شارژ: مبلغ دقیقی که کاربر باید بفرستد (۶ رقم اعشار، یکتا). */
export async function makeIntent(uid, cur, amount) {
  if (!NETS[cur]) throw new Error('ارز نامعتبر است.');
  const addr = await chainAddress(cur); if (!addr) throw new Error('شارژ با این ارز فعلاً فعال نیست (آدرس مالک ثبت نشده).');
  const a = Number(amount); if (!(a > 0) || a > 1e6) throw new Error('مبلغ نامعتبر است.');
  const p = cur === 'usdt' ? 1 : null;
  const price = p ?? await usdPrice('trx'); if (!price) throw new Error('نرخ لحظه‌ای در دسترس نیست؛ کمی بعد تلاش کن.');
  if (a * price < await minDepUsd()) throw new Error(`حداقل شارژ ${usd(Math.round((await minDepUsd()) * 1e6))} است.`);
  // لغو قصدهای قبلی همین کاربر برای همین ارز
  for (const r of await all("SELECT key FROM mk_settings WHERE key LIKE :k", { k: `ci:${cur}:%` })) { try { const v = JSON.parse((await W.setting(r.key)) || '{}'); if (v.uid === uid || v.exp < epoch()) await run('DELETE FROM mk_settings WHERE key=:k', { k: r.key }); } catch { /* */ } }
  const base = Math.round(a * 1e6);
  for (let i = 0; i < 30; i++) {
    const units = base + Math.floor(Math.random() * 9999) + 1, key = `ci:${cur}:${units}`;
    const ok = await ret("INSERT INTO mk_settings(key,value) VALUES(:k,:v) ON CONFLICT(key) DO NOTHING RETURNING key", { k: key, v: JSON.stringify({ uid, exp: epoch() + TTL }) });
    if (ok.length) return { cur, units, amount: (units / 1e6).toFixed(6), address: addr, network: NETS[cur].label, expires: epoch() + TTL };
  }
  throw new Error('تولید مبلغ یکتا ناموفق بود؛ دوباره تلاش کن.');
}
export const hasOpenIntent = async () => !!(await get("SELECT 1 AS x FROM mk_settings WHERE key LIKE 'ci:%' LIMIT 1"));

async function credit(cur, units, ref, tell, ts = 0) {
  const row = await get('SELECT value FROM mk_settings WHERE key=:k', { k: `ci:${cur}:${units}` });
  let it = null; try { it = row && JSON.parse(row.value); } catch { /* */ }
  if (!it || it.exp < epoch() - 600) return tell?.unmatched?.(cur, units, ref, ts && epoch() - ts / 1000 > 86400) ?? 0;
  const claim = await ret('DELETE FROM mk_settings WHERE key=:k RETURNING key', { k: `ci:${cur}:${units}` }); if (!claim.length) return 0;
  let res; try { res = await W.depositUsd(it.uid, cur, units, ref, 'chain'); }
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
/** هر ≥ minGap ثانیه یک‌بار (قفل اتمیک). خروجی: تعداد واریز جدید یا null. */
export async function pollChainIfDue(minGap = 20, tell = {}) {
  const now = epoch();
  const c = await ret("INSERT INTO mk_settings(key,value) VALUES('chain_poll_at',:n) ON CONFLICT(key) DO UPDATE SET value=:n WHERE CAST(mk_settings.value AS INTEGER)<:cut RETURNING key", { n: String(now), cut: now - minGap });
  if (!c.length) return null; let n = 0;
  for (const [cur, fn] of [['trx', pollTrx], ['usdt', pollBsc]]) { const a = await chainAddress(cur); if (!a) continue; try { n += await fn(a, tell); } catch (e) { await tell?.error?.(cur, String(e?.message || e)); } }
  await run("DELETE FROM mk_settings WHERE key LIKE 'ci:%' AND CAST(json_extract(value,'$.exp') AS INTEGER)<:c", { c: now - 7200 });
  return n;
}
