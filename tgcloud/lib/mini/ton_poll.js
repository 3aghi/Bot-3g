// دریافت واریز TON — پورت factory_ton.py + process_txs/poll_once از factory_market.py (v32).
// Serverless کرون/حلقهٔ پس‌زمینه ندارد؛ بررسی «به‌درخواست» انجام می‌شود (باز شدن کیف پول، بعد از ارسال تراکنش) با فاصلهٔ حداقل چند ثانیه و فقط یک بررسی‌کنندهٔ هم‌زمان.
import { fetch } from 'sdk';
import * as W from '../wallet/core.js';
import { ret, get, all, run, epoch } from '../wallet/sql.js';
import { OWNER, tell, esc, validAddress } from './guard.js';
import { notice } from '../notices.js';

const API_V2 = 'https://toncenter.com/api/v2/getTransactions';
const API_V3 = 'https://toncenter.com/api/v3/transactions';
const API_TONAPI = 'https://tonapi.io/v2/blockchain/accounts/{addr}/transactions';
const TIMEOUT_MS = 8000;

export function canonHash(h) {
  h = String(h || '').trim();
  if (/^[0-9a-fA-F]{64}$/.test(h)) return h.toLowerCase();
  try {
    const b = atob((h + '='.repeat((4 - (h.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
    return [...b].map(c => c.charCodeAt(0).toString(16).padStart(2, '0')).join('');
  } catch { return h; }
}
const b64Text = t => {
  try {
    const b = atob(t + '='.repeat((4 - (t.length % 4)) % 4)), bytes = Uint8Array.from(b, c => c.charCodeAt(0));
    try { return new TextDecoder().decode(bytes); } catch { try { return decodeURIComponent(escape(b)); } catch { return b; } } // TextDecoder در همهٔ محیط‌ها نیست
  } catch { return ''; }
};

async function getJson(url, params, headers) {
  const qs = params ? '?' + Object.entries(params).map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(String(v))).join('&') : '';
  let timer;
  const timeout = typeof setTimeout === 'function' ? new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('timeout')), TIMEOUT_MS); }) : new Promise(() => {});
  let r;
  try { r = await Promise.race([fetch(url + qs, headers ? { headers } : undefined), timeout]); } finally { if (typeof clearTimeout === "function") clearTimeout(timer); }
  let data;
  try { data = await r.json(); } catch { throw new Error(`HTTP ${r.status} پاسخ نامعتبر`); }
  if (r.status >= 400) throw new Error(`HTTP ${r.status}: ${String(data?.error || JSON.stringify(data)).slice(0, 80)}`);
  return data;
}
async function v2(address, limit, key) {
  const params = { address, limit: String(limit), archival: 'false' }; if (key) params.api_key = key;
  const data = await getJson(API_V2, params);
  if (!data.ok) throw new Error(String(data.error || 'toncenter').slice(0, 80));
  return (data.result || []).map(tx => {
    const inm = tx.in_msg || {}; let comment = inm.message || '';
    if (!comment) { const md = inm.msg_data || {}; if (md['@type'] === 'msg.dataText') comment = b64Text(md.text || ''); }
    return { hash: (tx.transaction_id || {}).hash, utime: Number(tx.utime || 0), value: inm.value, src: inm.source, comment: typeof comment === 'string' ? comment : '' };
  });
}
async function v3(address, limit, key) {
  const data = await getJson(API_V3, { account: address, limit: String(limit), sort: 'desc' }, key ? { 'X-API-Key': key } : null);
  return (data.transactions || []).map(tx => {
    const inm = tx.in_msg || {}, mc = inm.message_content || {}, dec = mc.decoded || {};
    let comment = dec.type === 'text_comment' ? dec.comment : '';
    if (!comment && mc.body == null && inm.comment) comment = inm.comment;
    return { hash: tx.hash, utime: Number(tx.now || 0), value: inm.value, src: inm.source, comment: comment || '' };
  });
}
async function tonapi(address, limit) {
  const data = await getJson(API_TONAPI.replace('{addr}', address), { limit: String(limit) });
  return (data.transactions || []).map(tx => {
    const inm = tx.in_msg || {}; const src = inm.source && typeof inm.source === 'object' ? inm.source.address : inm.source;
    return { hash: tx.hash, utime: Number(tx.utime || 0), value: inm.value, src, comment: (inm.decoded_body || {}).text || '' };
  });
}
export async function fetchTxs(address, limit = 60, key = '') {
  const errs = [];
  for (const [name, fn] of [['toncenter-v2', v2], ['toncenter-v3', v3], ['tonapi', tonapi]]) {
    try { const res = await fn(address, limit, key); await W.setSetting('ton_poll_provider', name); await W.setSetting('ton_poll_err', ''); return res; }
    catch (e) { errs.push(`${name}: ${String(e.message || e).slice(0, 60)}`); }
  }
  await W.setSetting('ton_poll_err', errs.join(' | '));
  throw new Error(errs.join(' | '));
}
/** [hash, nanoton, comment, utime] فقط برای واریز ورودی با مبلغ مثبت. */
export function parseIncoming(tx) {
  const value = Number.parseInt(tx?.value || 0, 10);
  if (!Number.isFinite(value) || value <= 0 || !tx.src || !tx.hash) return null;
  return [canonHash(tx.hash), value, String(tx.comment || '').trim(), Number(tx.utime || 0)];
}

/** کلید یکتای آدرس (hex بخش hash) برای مقایسهٔ raw / EQ / UQ؛ خالی اگر نامعتبر. */
export function addrKey(a) {
  a = String(a || '').trim();
  const m = a.match(/^-?\d:([0-9a-fA-F]{64})$/); if (m) return m[1].toLowerCase();
  if (!/^[A-Za-z0-9_+/-]{48}$/.test(a)) return '';
  try { const raw = Uint8Array.from(atob(a.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)); return [...raw.subarray(2, 34)].map(x => x.toString(16).padStart(2, '0')).join(''); } catch { return ''; }
}
export const INTENT_KEY = uid => `dep_intent:${uid}`;
/** کاربر قبل از پرداخت از کیف پول متصل «قصد شارژ» ثبت کرده (مبلغ + آدرس فرستنده). برای وقتی که کیف پول کامنت را نمی‌فرستد. */
/** هر قصد شارژ یک مبلغ یکتا می‌گیرد (چند نانوتون اضافه، کمتر از ۰٫۰۰۰۰۱ تون) تا حتی اگر چند حساب یک کیف پول داشته باشند و هم‌زمان همان مبلغ را بفرستند، واریز دقیقاً به همان حساب برسد. مبلغ نهایی برگردانده می‌شود و مینی‌اپ همان را می‌فرستد. */
export async function setIntent(uid, amtNano, wallet) {
  const taken = new Set();
  for (const r of await all("SELECT key,value FROM mk_settings WHERE key LIKE 'dep_intent:%'")) {
    if (Number(String(r.key).split(':')[1]) === Number(uid)) continue;
    try { const it = JSON.parse(r.value); if (epoch() - it.ts <= 7200) taken.add(Number(it.amt)); } catch { /* */ }
  }
  const base = Math.max(1, Math.round(Number(amtNano) / 1e4)) * 1e4;
  let amt = base + 1 + Math.floor(Math.random() * 9998);
  for (let i = 0; i < 200 && taken.has(amt); i++) amt = base + 1 + Math.floor(Math.random() * 9998);
  await W.setSetting(INTENT_KEY(uid), JSON.stringify({ amt, wallet: String(wallet || ''), ts: epoch() }));
  return amt;
}
async function matchIntent(tx, value, hsh) {
  const key = addrKey(tx.src); if (!key) return null;
  const rows = await all("SELECT key,value FROM mk_settings WHERE key LIKE 'dep_intent:%'");
  const cands = [];
  for (const r of rows) {
    let it; try { it = JSON.parse(r.value); } catch { continue; }
    const uid = Number(String(r.key).split(':')[1]); if (!uid || !it?.amt || epoch() - it.ts > 7200) continue;
    if (addrKey(it.wallet) !== key) continue;
    if (Number(tx.utime || 0) && Number(tx.utime) < it.ts - 300) continue;
    cands.push({ uid, amt: Number(it.amt), ts: it.ts });
  }
  // ۱) مبلغ دقیقِ یکتا: هر قصد مبلغ مخصوص خودش را دارد؛ حتی با کیف پول مشترک اشتباه نمی‌شود.
  const exact = cands.filter(c => c.amt === value);
  if (exact.length === 1) return exact[0].uid;
  if (exact.length > 1) return null;
  // ۲) مبلغ کمی فرق دارد (کیف پول گرد کرده): فقط اگر روی این کیف پول دقیقاً یک قصد فعال هست
  if (cands.length === 1 && Math.abs(value - cands[0].amt) <= cands[0].amt * 0.02 + 1e6) return cands[0].uid;
  return null;
}
/** هیچ شارژ بدون ممو و بدون قصدِ ثبت‌شده خودکار به حساب نمی‌رود (آدرس کیف پول ثبت‌شده به‌تنهایی اثبات مالکیت نیست). فقط تشخیص می‌دهیم که آدرس فرستنده به حساب‌هایی وصل است تا مالک بداند. */
async function matchLinked(tx) {
  const key = addrKey(tx.src); if (!key) return null;
  const rows = await all("SELECT user_id,ton_wallet FROM mk_users WHERE ton_wallet<>'' AND banned=0");
  const hit = rows.filter(r => addrKey(r.ton_wallet) === key).map(r => Number(r.user_id));
  return hit.length ? { shared: hit } : null;
}
export async function afterDeposit(uid, cur, amt, res) {
  if (res?.bonus) { const [rid, b] = res.bonus; const bc = res.usd ? 'usd' : cur; await tell(rid, `🎁 <b>پاداش زیرمجموعه</b>\nیکی از دوستانت کیف پولش را شارژ کرد.\n➕ <b>${W.human(bc, b)}</b> به حساب تو اضافه شد.`); }
  await tell(OWNER, `💰 شارژ: کاربر <code>${uid}</code> — ${W.human(cur, amt)}`);
}

export async function processTxs(txs) {
  const prefix = ((await W.setting('memo_prefix')) || 'SBF').toUpperCase() + '-';
  const minTon = W.toUnits('ton', await W.setting('min_dep_ton')) || 0;
  let n = 0, quiet = 0, said = 0;
  // واریزِ ناشناس قدیمی (تاریخچهٔ قبل از اتصال/رفع باگ) یا زیاد: بی‌صدا ثبت می‌شود تا PM مالک پر از اعلان نشود؛ فقط خلاصه می‌آید
  const loud = (utime) => (!utime || epoch() - utime <= 86400) && said < 3 && ++said;
  for (const tx of txs) {
    const p = parseIncoming(tx); if (!p) continue;
    const [hsh, value, comment, utime] = p;
    const memo = comment.trim().toUpperCase();
    if (await W.depositSeen('ton:' + hsh)) continue;
    let u = memo.startsWith(prefix) ? await W.userByMemo(memo) : null, via = 'memo';
    if (!u && !memo.startsWith(prefix) && value >= minTon) { // بدون ممو: با آدرس فرستنده + مبلغ قصد شارژ
      const iu = await matchIntent(tx, value, hsh); if (iu) { u = await W.user(iu); via = 'intent'; } else { const ml = await matchLinked(tx); if (ml) { if (await W.unmatched('ton:' + hsh, value, comment)) await tell(OWNER, `⚠️ واریز <b>${W.tonStr(value)}</b> تون بدون ممو و بدون «قصد شارژ» مطابق آمد؛ فرستنده به ${ml.shared.length > 1 ? 'چند حساب (' + ml.shared.join('، ') + ')' : 'حساب ' + ml.shared[0]} وصل است ولی خودکار شارژ نشد (احتمالاً مبلغ دقیق مینی‌اپ تغییر کرده یا از بیرون مینی‌اپ پرداخت شده). اگر درست است دستی تخصیص بده.\nهش: <code>${hsh}</code>`); continue; } }
    }
    if (!u && !memo.startsWith(prefix)) {
      if (value >= minTon && (await W.unmatched('ton:' + hsh, value, comment))) {
        if (loud(utime)) await tell(OWNER, `💎 واریز بدون ممو: <b>${W.tonStr(value)}</b> تون${utime ? ' — ' + new Date(utime * 1000).toLocaleString('fa-IR', { timeZone: 'Asia/Tehran' }) : ''}\nفرستنده: <code>${esc(String(tx.src || ''))}</code>\nبه کاربری نسبت داده نشد (اگر مال کاربری است، از «مدیریت کاربر» دستی شارژ کن).`); else quiet++;
      }
      continue;
    }
    if (!u || u.banned || value < minTon) {
      if (await W.unmatched('ton:' + hsh, value, comment))
        await tell(OWNER, `💎 واریز بدون تطبیق/کمتر از حداقل: <b>${W.tonStr(value)}</b> تون\nکامنت: <code>${esc(comment.slice(0, 60)) || '-'}</code>\nهش: <code>${hsh.slice(0, 20)}…</code>\nدر صورت نیاز از «مدیریت کاربر» دستی شارژ کنید.`);
      continue;
    }
    const dmemo = via === 'intent' ? 'intent' : memo;
    let res;
    if (await W.usdMode() && (await W.setting('ton_to_usd', '0')) === '1') { try { res = await W.depositUsd(u.user_id, 'ton', value, 'ton:' + hsh, dmemo); } catch (e) { if (String(e?.message) === 'rate_unavailable') { await notice('error', 'نرخ تون', 'نرخ لحظه‌ای TON در دسترس نیست؛ واریز در نوبت بعدی ثبت می‌شود.'); continue; } throw e; } }
    else res = await W.deposit(u.user_id, 'ton', value, 'ton:' + hsh, dmemo);
    if (res !== null && via === 'intent') await run("DELETE FROM mk_settings WHERE key=:k", { k: INTENT_KEY(u.user_id) });
    if (res === null) continue;
    n++;
    await tell(u.user_id, `💎 <b>شارژ موفق</b>\nواریز: <b>${W.tonStr(value)}</b> تون${res.usd ? ` ≈ <b>${W.fmt('usd', res.usd)}</b> (نرخ ${res.rate}$)` : ''}\nموجودی: ${await W.header(u.user_id)}`);
    await afterDeposit(u.user_id, 'ton', value, res);
  }
  if (quiet) await tell(OWNER, `ℹ️ ${quiet} واریز ناشناس دیگر (قدیمی یا بدون ممو) ثبت شد (بدون اعلان جدا).`);
  return n;
}

/** فقط اگر از آخرین بررسی ≥ minGap ثانیه گذشته و کسی هم‌زمان بررسی نمی‌کند. خروجی: تعداد واریز جدید یا null (بررسی نشد). */
export async function pollIfDue(minGap = 20) {
  const addr = (await W.setting('ton_address')).trim();
  if (!validAddress(addr)) { await W.setSetting('ton_poll_err', 'آدرس دریافت شارژ (ton_address) خالی یا نامعتبر است'); return null; }
  const now = epoch();
  const claim = await ret(
    "INSERT INTO mk_settings(key,value) VALUES('ton_poll_at',:n) ON CONFLICT(key) DO UPDATE SET value=:n WHERE CAST(mk_settings.value AS INTEGER)<:cut RETURNING key",
    { n: String(now), cut: now - minGap });
  if (!claim.length) return null;
  try { return await processTxs(await fetchTxs(addr, 60, await W.setting('toncenter_key'))); }
  catch (e) { await notice('error', 'بررسی واریز تون', String(e?.message || e).slice(0, 300)); return null; }
}
export async function pollStatus() {
  const g = async k => (await get('SELECT value FROM mk_settings WHERE key=:k', { k }))?.value || '';
  return { at: Number(await g('ton_poll_at')) || 0, provider: await g('ton_poll_provider'), err: await g('ton_poll_err') };
}

/** آیا قصد شارژ تازه‌ای (≤۲ ساعت) ثبت شده؟ برای اینکه فعالیت عادی ربات هم بررسی واریز را جلو بیندازد (کاربر مینی‌اپ را بسته باشد). */
export async function hasRecentIntent() {
  const rows = await all("SELECT value FROM mk_settings WHERE key LIKE 'dep_intent:%'");
  return rows.some(r => { try { return epoch() - Number(JSON.parse(r.value).ts) < 7200; } catch { return false; } });
}

const short = x => { x = String(x || ''); return x.length > 14 ? x.slice(0, 6) + '…' + x.slice(-5) : x; };
/** تشخیص کامل شارژ تون برای مالک: آدرس، هر سه سرویس، آخرین واریزها، قصدهای شارژ و تطبیق. */
export async function diagnose() {
  const L = [], addr = (await W.setting('ton_address')).trim();
  L.push(`📍 آدرس دریافت: ${addr ? '<code>' + esc(short(addr)) + '</code>' : '❌ خالی'} — ${validAddress(addr) ? '✅ معتبر' : '❌ نامعتبر'}`);
  L.push(`🔑 کلید toncenter: ${(await W.setting('toncenter_key')) ? 'دارد' : 'ندارد (محدودیت ۱ درخواست در ثانیه)'}`);
  const st = await pollStatus(); L.push(`⏱ آخرین بررسی: ${st.at ? Math.max(0, epoch() - st.at) + ' ثانیه پیش' : 'هرگز'} · سرویس: ${st.provider || '-'}\nخطای ثبت‌شده: ${esc(st.err || '-')}`);
  let all1 = [];
  if (validAddress(addr)) {
    for (const [name, fn] of [['toncenter-v2', v2], ['toncenter-v3', v3], ['tonapi', tonapi]]) {
      try { const r = await fn(addr, 15, await W.setting('toncenter_key')); L.push(`✅ ${name}: ${r.length} تراکنش`); if (!all1.length) all1 = r; }
      catch (e) { L.push(`❌ ${name}: ${esc(String(e?.message || e).slice(0, 90))}`); }
    }
    const inc = all1.map(parseIncoming).filter(Boolean).slice(0, 4);
    L.push(inc.length ? '📥 آخرین واریزهای ورودی:' : '📥 واریز ورودی دیده نشد.');
    for (const [h, v, c, t] of inc) { const seen = await W.depositSeen('ton:' + h); L.push(`• ${W.tonStr(v)} تون · ${Math.max(0, epoch() - t)} ث پیش · کامنت: ${esc(c.slice(0, 20)) || '-'} · ${seen ? '✅ ثبت‌شده' : '⏳ ثبت‌نشده'}`); }
  }
  const rows = await all("SELECT key,value FROM mk_settings WHERE key LIKE 'dep_intent:%'");
  L.push(`🧾 قصد شارژ ثبت‌شده: ${rows.length}`);
  for (const r of rows.slice(-3)) { try { const it = JSON.parse(r.value); L.push(`• کاربر ${String(r.key).split(':')[1]} · ${W.tonStr(it.amt)} تون · کیف پول ${esc(short(it.wallet)) || '❌ خالی'} · ${Math.max(0, epoch() - it.ts)} ث پیش`); } catch { /* */ } }
  const linked = await all("SELECT COUNT(*) AS n FROM mk_users WHERE ton_wallet<>''"); L.push(`👛 کاربران با کیف پول متصل: ${linked[0]?.n || 0}`);
  return L.join('\n');
}
