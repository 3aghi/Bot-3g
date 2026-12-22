// هستهٔ کیف پول ربات مادر — پورت وفادار factory_wallet.py (نسخهٔ ۳۲) به Telegram Serverless.
// موجودی TON (نانوتون، عدد صحیح) و استارز با «لات» نگه‌داری می‌شود و ردّ منشأ (FIFO) حفظ می‌شود.
// تفاوت معماری: به‌جای BEGIN IMMEDIATE از withTx (قفل CAS + گارد UPDATE + برگشت جبرانی) استفاده شده؛ جزئیات در sql.js.
import { toMicroUsd, usdPrice, cachedPrice } from './rates.js';
import { all, get, run, ret, nowIso, epoch, randomChars, withTx } from './sql.js';

export const NANO = 1_000_000_000;
export const CURS = ['ton', 'stars'];
export const CUR_OK = ['ton', 'stars', 'usd']; // usd = میکرو‌دلار (۱$ = ۱٬۰۰۰٬۰۰۰)؛ فقط در دفتر لات‌ها
export const ICON = { ton: '💎', stars: '⭐', usd: '$' };
export const NAME = { ton: 'تون', stars: 'استارز', usd: 'دلار' };
export const SOURCE_LABEL = {
  deposit: 'شارژ مستقیم', referral: 'پاداش زیرمجموعه', transfer_in: 'انتقال از کاربر', refund: 'بازگشت وجه',
  admin: 'شارژ مدیر', restore: 'بازگشت برداشت ردشده', duel: 'برد دوئل بمب', game: 'برد بازی', wheel: 'جایزهٔ چرخش', stake_profit: 'سود استیک', check: 'جایزهٔ چک'
};
export const PLAN_DAYS = [1, 3, 7, 15, 30, 90, 120, 365];
export const KINDS = ['selfbot', 'gifthunter', 'groupmgr', 'saghipool', 'mediabot', 'anonbot', 'contest', 'storebuilder', 'gamebot', 'ultrabot', 'reactionbot', 'member13', 'uploader', 'talkbot'];
export const PRO_KINDS = ['selfbot', 'member13', 'uploader', 'gamebot'];
export const FREE_TIER_KINDS = ['member13', 'uploader', 'gamebot'];
const FREE_DAYS_DEFAULT = { member13: '30' };
export const TIER_ORDER = { selfbot: ['normal', 'silver', 'pro'], member13: ['normal', 'silver', 'pro'], uploader: ['normal', 'pro'], gamebot: ['normal', 'pro'] };
export const MAX_PLAN_DAYS = 3650;

export const DEFAULTS = {
  public_mode: '1', ton_address: '', memo_prefix: 'SBF', toncenter_key: '', ref_pct: '10',
  wd_fee_ton: '0', wd_fee_stars: '0', xf_fee_ton: '0', xf_fee_stars: '0',
  min_wd_ton: '1', min_wd_stars: '50', min_xf_ton: '0.1', min_xf_stars: '1', min_dep_ton: '0.05', min_dep_stars: '1',
  stars_hold_days: '21'
};
for (const k of KINDS) { DEFAULTS[`build:${k}:ton`] = '0'; DEFAULTS[`build:${k}:stars`] = '0'; }
for (const k of PRO_KINDS) { DEFAULTS[`pro:${k}:ton`] = '0'; DEFAULTS[`pro:${k}:stars`] = '0'; }
DEFAULTS['pro:selfbot_s:ton'] = '0'; DEFAULTS['pro:selfbot_s:stars'] = '0';
DEFAULTS['pro:member13_s:ton'] = '0'; DEFAULTS['pro:member13_s:stars'] = '0';
for (const k of FREE_TIER_KINDS) DEFAULTS[`free_days:${k}`] = FREE_DAYS_DEFAULT[k] ?? '0';
for (const d of PLAN_DAYS) { DEFAULTS[`plan:${d}:ton`] = '0'; DEFAULTS[`plan:${d}:stars`] = '0'; }

// مالک کارخانه (از BUILTIN_OWNER_ID نسخهٔ ۳۲)؛ دریافت‌کنندهٔ کمیسیون انتقال.
export const OWNER_ID = 7535343420;

const clip = (s, n) => Array.from(String(s ?? '')).slice(0, n).join('');
const toInt = x => Math.trunc(Number(x));

// ───────────────────────── واحدها ─────────────────────────
function pyRound(x) { // round() پایتون = نزدیک‌ترین زوج در حالت دقیقاً نصف
  const f = Math.floor(x), d = x - f;
  if (d < 0.5) return f;
  if (d > 0.5) return f + 1;
  return f % 2 === 0 ? f : f + 1;
}
const DIGITS = { '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4', '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9' };
const NUM_RE = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i;

/** عدد کاربر (TON اعشاری / استارز صحیح) ← واحد داخلی. نامعتبر = null. */
export function toUnits(cur, x) {
  const s = String(x ?? '').replace(/[۰-۹٠-٩]/g, ch => DIGITS[ch]).replace(',', '.').trim();
  if (!NUM_RE.test(s)) return null;
  const v = Number(s);
  if (!Number.isFinite(v) || v < 0) return null;
  if (cur === 'ton') return pyRound(v * NANO);
  if (cur === 'usd') return Math.round(v * 1_000_000);
  return Number.isInteger(v) ? v : null;
}

function fixed(x, digits) { // قالب‌بندی «.3f» پایتون (نصفِ دقیق → زوج)
  const scale = 10 ** digits;
  const y = x * 2 ** 4;
  if (digits === 3 && Number.isInteger(y) && Math.abs(y) % 2 === 1) {
    const m = x * scale, f = Math.floor(m);
    return ((f % 2 === 0 ? f : f + 1) / scale).toFixed(digits);
  }
  return x.toFixed(digits);
}
export const tonStr = u => fixed(u / NANO, 3);
const usdStr = u => (Math.trunc(u) / 1_000_000).toFixed(Math.abs(u) >= 1_000_000 ? 2 : 4);
const dollar = (cur, u) => cur === 'usd' ? u : cur === 'stars' ? u * STAR_MICRO : Math.floor(u / NANO * (cachedPrice('ton') || 0) * 1e6);
export const fmt = (cur, u, icon = true) => { if (cur === 'usd' || (usdFlag && cur !== 'ton') || (usdFlag && cachedPrice('ton'))) return '$' + usdStr(dollar(cur, u)); const s = cur === 'ton' ? tonStr(u) : String(Math.trunc(u)); return icon ? ICON[cur] + s : s; };
export const human = (cur, u) => cur === 'usd' || (usdFlag && (cur !== 'ton' || cachedPrice('ton'))) ? '$' + usdStr(dollar(cur, u)) : `${cur === 'ton' ? tonStr(u) : Math.trunc(u)} ${ICON[cur]}`;
export async function header(uid) { const b = await balances(uid); return usdFlag ? `💵 ${fmt('usd', b.usd)}` : `⭐${b.stars} 💎${tonStr(b.ton)}`; }

// ───────────────────────── تنظیمات ─────────────────────────
export async function setting(k, def = '') {
  const r = await get('SELECT value FROM mk_settings WHERE key=:k', { k });
  return r ? r.value : (k in DEFAULTS ? DEFAULTS[k] : def);
}
export let usdFlag = !globalThis.__legacyWallet; // حالت دلاری (هم‌گام با تنظیم usd_mode)
export const STAR_MICRO = 10_000; // در حالت دلاری هر «واحد استارز» داخلی = ۱ سنت
export async function setSetting(k, v) {
  if (k === 'usd_mode') usdFlag = String(v) !== '0';
  await run('INSERT INTO mk_settings(key,value) VALUES(:k,:v) ON CONFLICT(key) DO UPDATE SET value=excluded.value', { k, v: String(v) });
}
export async function holdDays() {
  const n = Number(await setting('stars_hold_days', '21'));
  return Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : 21;
}
export async function price(key, cur) { if (usdFlag && cur === 'ton') return 0; return toUnits(cur, await setting(`${key}:${cur}`, '0')) || 0; }
export async function planPrices(kind, days) {
  if (kind) {
    const t = await price(`plan:${kind}:${days}`, 'ton'), s = await price(`plan:${kind}:${days}`, 'stars');
    if (t || s) return { ton: t, stars: s };
  }
  return { ton: await price(`plan:${days}`, 'ton'), stars: await price(`plan:${days}`, 'stars') };
}
export const planPrice = async (kind, days, cur) => (await planPrices(kind, days))[cur];
export async function planDaysFor(kind = null) {
  const out = [];
  for (const d of PLAN_DAYS) { const p = await planPrices(kind, d); if (p.ton || p.stars) out.push(d); }
  return out;
}

// ───────────────────────── پلن‌های هر ربات × هر سطح ─────────────────────────
export const tiersOf = kind => TIER_ORDER[kind] || ['normal'];
// نیاز به اکانت (API ID/HASH را ربات مادر می‌گیرد؛ ورود با شماره را مالک در ربات انجام می‌دهد).
// سلف و شکارچی همیشه؛ ممبرگیر فقط از سطح حرفه‌ای به بالا (مشاهدهٔ سطح و خدمات با اکانت)؛ بقیه هرگز.
export const ACCOUNT_MIN_TIER = { selfbot: 'normal', gifthunter: 'normal', member13: 'pro' };
const TIER_RANK = ['normal', 'silver', 'pro'];
export const accountNeed = (kind, tier = 'normal') => { const min = ACCOUNT_MIN_TIER[kind]; return !!min && TIER_RANK.indexOf(tier) >= TIER_RANK.indexOf(min); };
export const parseApiCreds = d => {
  const id = String(d?.api_id ?? '').trim(), hash = String(d?.api_hash ?? '').trim();
  if (!/^\d{3,12}$/.test(id) || !/^[0-9a-fA-F]{32}$/.test(hash)) return null;
  return { apiId: Number(id), apiHash: hash.toLowerCase() };
};
/** API ID/HASH مشترکِ مالک: اگر گذاشته شده باشد از کاربران خواسته نمی‌شود و ربات‌های نیازمند اکانت با همین ساخته می‌شوند. */
export async function sharedApi() {
  return parseApiCreds({ api_id: await setting('api_shared_id', ''), api_hash: await setting('api_shared_hash', '') });
}
export async function setSharedApi(d) {
  if (!d || (!d.api_id && !d.api_hash)) { await setSetting('api_shared_id', ''); await setSetting('api_shared_hash', ''); return null; }
  const c = parseApiCreds(d); if (!c) return false;
  await setSetting('api_shared_id', String(c.apiId)); await setSetting('api_shared_hash', c.apiHash); return c;
}
export function tierPkey(kind, tier) {
  if (tier === 'normal' || !PRO_KINDS.includes(kind)) return null;
  return tier === 'silver' ? `pro:${kind}_s` : `pro:${kind}`;
}
export async function tierSurcharge(kind, tier, cur) { const k = tierPkey(kind, tier); return k ? price(k, cur) : 0; }
export async function freeDays(kind) {
  const n = Number(await setting(`free_days:${kind}`, '0') || 0);
  return Number.isFinite(n) ? Math.max(0, Math.min(MAX_PLAN_DAYS, Math.trunc(n))) : 0;
}
export async function tierPlansRaw(kind, tier) {
  let data;
  try { data = JSON.parse((await setting(`tpl:${kind}:${tier}`, '')) || '[]'); } catch { return []; }
  const out = [];
  for (const it of Array.isArray(data) ? data : []) {
    const d = Number.parseInt(it?.d, 10);
    if (!Number.isInteger(d)) continue;
    const t = usdFlag ? 0 : toUnits('ton', it.ton || 0) || 0, st = toUnits('stars', it.stars || 0) || 0;
    if (d >= 1 && d <= MAX_PLAN_DAYS && (t || st)) out.push({ days: d, ton: t, stars: st });
  }
  return out.sort((a, b) => a.days - b.days);
}
export function normPrice(cur, raw) {
  const s = String(raw ?? '').trim().replace(',', '.');
  if (!s) return '0';
  if (usdFlag) { // قیمت‌ها دلاری‌اند: ورودی دلار (حداکثر ۲ رقم اعشار) ← سنت (واحد داخلی)
    if (cur === 'ton') return '0';
    const d = s.replace(/[$\s]/g, '').replace(/[۰-۹]/g, c => '۰۱۲۳۴۵۶۷۸۹'.indexOf(c)); if (!/^\d+(\.\d{1,2})?$/.test(d)) throw new Error('قیمت دلاری نامعتبر است (مثال: 5 یا 2.5)');
    const c = Math.round(Number(d) * 100); if (c > 100_000_00) throw new Error('قیمت بیش از حد بزرگ است'); return String(c);
  }
  const u = toUnits(cur, s);
  if (u === null) throw new Error('قیمت نامعتبر است' + (cur === 'stars' ? ' (استارز باید عدد صحیح باشد)' : ''));
  if (cur === 'ton') {
    if (u > 1_000_000 * NANO) throw new Error('قیمت بیش از حد بزرگ است');
    return (u / NANO).toFixed(9).replace(/0+$/, '').replace(/\.$/, '') || '0';
  }
  if (u > 100_000_000) throw new Error('قیمت بیش از حد بزرگ است');
  return String(Math.trunc(u));
}
export async function setTierPlans(kind, tier, items) {
  if (!KINDS.includes(kind) || !tiersOf(kind).includes(tier)) throw new Error('نوع ربات یا سطح نامعتبر است');
  if (!Array.isArray(items) || items.length > 24) throw new Error('حداکثر ۲۴ مدت برای هر پلن');
  const seen = new Set(), out = [];
  for (const it of items) {
    const raw = String((it || {}).days ?? '').trim();
    if (!/^[+-]?\d+$/.test(raw)) throw new Error('مدت باید عدد صحیح (روز) باشد');
    const d = parseInt(raw, 10);
    if (!(d >= 1 && d <= MAX_PLAN_DAYS)) throw new Error(`مدت باید بین ۱ و ${MAX_PLAN_DAYS} روز باشد`);
    if (seen.has(d)) throw new Error(`مدت ${d} روزه تکراری است`);
    seen.add(d);
    const row = { d };
    for (const cur of CURS) row[cur] = normPrice(cur, (it || {})[cur] ?? '');
    if (row.ton === '0' && row.stars === '0') throw new Error(`برای ${d} روز حداقل یک قیمت (تون یا استارز) بگذار`);
    out.push(row);
  }
  out.sort((a, b) => a.d - b.d);
  await setSetting(`tpl:${kind}:${tier}`, JSON.stringify(out));
}
export async function planOptions(kind, tier, renew = false) {
  if (FREE_TIER_KINDS.includes(kind) && tier === 'normal') return [];
  const raw = await tierPlansRaw(kind, tier);
  if (raw.length) return raw;
  const out = [];
  for (const d of PLAN_DAYS) {
    const p = await planPrices(kind, d);
    if (!p.ton && !p.stars) continue;
    let t = p.ton, s = p.stars;
    if (!renew && PRO_KINDS.includes(kind) && tier !== 'normal') { t += await tierSurcharge(kind, tier, 'ton'); s += await tierSurcharge(kind, tier, 'stars'); }
    out.push({ days: d, ton: t, stars: s });
  }
  return out;
}
export async function planOption(kind, tier, days, renew = false) {
  return (await planOptions(kind, tier, renew)).find(o => o.days === toInt(days)) || null;
}
export async function quote(kind, tier, days) {
  const out = {};
  const opts = await planOptions(kind, tier);
  for (const cur of CURS) {
    let tot = await price(`build:${kind}`, cur), ok = true;
    if (FREE_TIER_KINDS.includes(kind) && tier === 'normal') { out[cur] = [0, true]; continue; }
    if (opts.length) {
      const o = days ? await planOption(kind, tier, days) : null;
      const v = o ? o[cur] : 0;
      tot = v; ok = v > 0;
    } else if (PRO_KINDS.includes(kind) && tier !== 'normal') {
      const v = await tierSurcharge(kind, tier, cur);
      tot += v; ok = v > 0;
    }
    out[cur] = [tot, ok];
  }
  return out;
}
export async function pct(key) {
  const n = Number(await setting(key, '0'));
  return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : 0;
}
export const feeOf = (amount, percent) => Math.trunc((amount * percent) / 100.0);

// ───────────────────────── کاربران ─────────────────────────
async function newMemo() {
  const prefix = ((await setting('memo_prefix', 'SBF')) || 'SBF').trim();
  for (let i = 0; i < 20; i++) {
    const memo = `${prefix}-${randomChars('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 6)}`;
    if (!(await get('SELECT 1 AS x FROM mk_users WHERE memo=:m', { m: memo }))) return memo;
  }
  throw new Error('memo generation failed');
}
const userExists = async uid => !!(await get('SELECT 1 AS x FROM mk_users WHERE user_id=:u', { u: uid }));

/** True = کاربر تازه ساخته شد. دعوت‌کننده فقط هنگام ساخت و فقط اگر خودش کاربر باشد ثبت می‌شود. */
export async function ensureUser(uid, ref = null) {
  uid = toInt(uid);
  if (await userExists(uid)) return false;
  ref = ref ? toInt(ref) : null;
  if (ref && (ref === uid || !(await userExists(ref)))) ref = null;
  for (let i = 0; i < 5; i++) {
    const rows = await ret('INSERT OR IGNORE INTO mk_users(user_id,ref_by,memo,created_at) VALUES(:u,:r,:m,:c) RETURNING user_id',
      { u: uid, r: ref, m: await newMemo(), c: nowIso() });
    if (rows.length) return true;
    if (await userExists(uid)) return false; // رقیب همزمان ساخت
  }
  throw new Error('ensureUser failed');
}
export async function user(uid) { return await get('SELECT * FROM mk_users WHERE user_id=:u', { u: toInt(uid) }); }
export async function isBanned(uid) { const u = await user(uid); return !!(u && u.banned); }
export async function setBanned(uid, v) { await ensureUser(uid); await run('UPDATE mk_users SET banned=:b WHERE user_id=:u', { b: v ? 1 : 0, u: toInt(uid) }); }
export async function setWallet(uid, addr) { await ensureUser(uid); await run('UPDATE mk_users SET ton_wallet=:a WHERE user_id=:u', { a: String(addr || '').trim(), u: toInt(uid) }); }
export async function userByMemo(memo) { return await get('SELECT * FROM mk_users WHERE memo=:m', { m: String(memo || '').trim().toUpperCase() }); }

// ───────────────────────── موجودی و لات‌ها ─────────────────────────
/** در حالت دلاری، موجودی «قابل‌خرج» ton/stars = لات‌های قدیمی + معادل دلاری (به نرخ همان لحظه). */
export async function balance(uid, cur) {
  const own = await balanceRaw(uid, cur);
  if (cur === 'stars' && (await usdMode())) {
    const m = await balanceRaw(uid, 'usd'); if (m > 0) { if (cur === 'stars') return own + Math.floor(m / STAR_MICRO); const p = await usdPrice(cur); if (p) return own + Math.floor(m / 1e6 / p * NANO); }
  }
  return own;
}
export async function balanceRaw(uid, cur) {
  const r = await get('SELECT COALESCE(SUM(remaining),0) AS s FROM mk_lots WHERE user_id=:u AND cur=:c', { u: toInt(uid), c: cur });
  return Number(r.s);
}
export async function balances(uid) { return { ton: await balance(uid, 'ton'), stars: await balance(uid, 'stars'), usd: await balanceRaw(uid, 'usd'), raw_ton: await balanceRaw(uid, 'ton'), raw_stars: await balanceRaw(uid, 'stars') }; }

async function insertLot(t, uid, cur, amount, source, srcUser, note, hold) {
  const [lot] = await ret('INSERT INTO mk_lots(user_id,cur,amount,remaining,source,src_user,note,created_at,hold_until) VALUES(:u,:c,:a,:a,:s,:su,:n,:ca,:h) RETURNING id',
    { u: toInt(uid), c: cur, a: amount, s: source, su: toInt(srcUser), n: note, ca: nowIso(), h: toInt(hold) });
  t.undo(() => run('DELETE FROM mk_lots WHERE id=:id', { id: lot.id }));
}
async function insertTx(t, uid, cur, amount, kind, ref, note) {
  const [row] = await ret('INSERT INTO mk_tx(user_id,cur,amount,kind,ref,note,created_at) VALUES(:u,:c,:a,:k,:r,:n,:ca) RETURNING id',
    { u: toInt(uid), c: cur, a: amount, k: kind, r: String(ref), n: note, ca: nowIso() });
  t.undo(() => run('DELETE FROM mk_tx WHERE id=:id', { id: row.id }));
}

async function credit(t, uid, cur, amt, source, srcUser = 0, note = '', ref = '', kind = null, hold = 0) {
  if (!CUR_OK.includes(cur) || !(amt > 0)) throw new Error('bad credit');
  note = clip(note, 200);
  await insertLot(t, uid, cur, amt, source, srcUser, note, hold);
  await insertTx(t, uid, cur, amt, kind || source, ref, note);
}

/** از لات‌ها کم می‌کند (ابتدا استارزِ قفل‌شده، بعد قدیمی‌ترین). خروجی: ردّ مصرف، یا null اگر موجودی کم است. */
async function debit(t, uid, cur, amt, kind, note = '', ref = '', freeOnly = false) {
  if (!CUR_OK.includes(cur) || !(amt > 0)) throw new Error('bad debit');
  uid = toInt(uid);
  // حالت دلاری: خرید با ton/stars اول از لات‌های قدیمی همان ارز، باقی‌مانده از دلار به نرخ لحظه (گرد به بالا).
  if (cur === 'stars' && !freeOnly && (await usdMode())) {
    const own = await balanceRaw(uid, cur), part = Math.min(own, amt), rest = amt - part;
    let micro = 0, p = 0;
    if (rest > 0) { // اول همه‌چیز را بسنج؛ چیزی کم نشده «null» برگردان (تا بخش ناقص کسر‌شده نماند)
      p = cur === 'stars' ? 1 : await usdPrice(cur); if (!p) return null;
      micro = Math.ceil((cur === 'ton' ? rest / NANO : rest) * p * 1e6);
      if ((await balanceRaw(uid, 'usd')) < micro) return null;
    }
    let used = [];
    if (part > 0) { const u1 = await debitLots(t, uid, cur, part, kind, note, ref, false); if (!u1) throw new Error('debit mismatch'); used = u1; }
    if (rest > 0) {
      const u2 = await debitLots(t, uid, 'usd', micro, kind, note ? `${note} (${human(cur, rest)} @ $${p})` : '', ref, false);
      if (!u2) throw new Error('debit mismatch'); used = used.concat(u2.map(x => ({ ...x, cur: 'usd' })));
    }
    return used;
  }
  return debitLots(t, uid, cur, amt, kind, note, ref, freeOnly);
}
async function debitLots(t, uid, cur, amt, kind, note = '', ref = '', freeOnly = false) {
  uid = toInt(uid);
  const now = epoch();
  const cond = freeOnly ? ` AND hold_until<=${now}` : '';
  const have = Number((await get(`SELECT COALESCE(SUM(remaining),0) AS s FROM mk_lots WHERE user_id=:u AND cur=:c${cond}`, { u: uid, c: cur })).s);
  if (have < amt) return null;
  let need = amt;
  const used = [];
  const lots = await all(`SELECT * FROM mk_lots WHERE user_id=:u AND cur=:c AND remaining>0${cond} ORDER BY CASE WHEN hold_until>${now} THEN 0 ELSE 1 END, hold_until DESC, id`, { u: uid, c: cur });
  for (const lot of lots) {
    if (need <= 0) break;
    const take = Math.min(need, Number(lot.remaining));
    const ok = await ret('UPDATE mk_lots SET remaining=remaining-:take WHERE id=:id AND remaining>=:take RETURNING id', { take, id: lot.id });
    if (!ok.length) throw new Error('lot changed concurrently');
    t.undo(() => run('UPDATE mk_lots SET remaining=remaining+:take WHERE id=:id', { take, id: lot.id }));
    used.push({ source: lot.source, src_user: Number(lot.src_user), note: lot.note, taken: take, hold: Number(lot.hold_until) });
    need -= take;
  }
  await insertTx(t, uid, cur, -amt, kind, ref, clip(note, 200));
  return used;
}

/** لات‌های مصرف‌شده را با همان منشأ برمی‌گرداند (رد برداشت / شکست ساخت). */
async function restore(t, uid, cur, used, kind = 'restore', ref = '') {
  const tot = {};
  for (const u of used) { const c = u.cur || cur; await insertLot(t, uid, c, u.taken, u.source, u.src_user, u.note || '', u.hold || 0); tot[c] = (tot[c] || 0) + u.taken; }
  for (const [c, v] of Object.entries(tot)) if (v) await insertTx(t, uid, c, v, kind, ref, '');
  return Object.values(tot).reduce((a, b) => a + b, 0);
}

/** net را به نسبت «قفل» ورودی‌ها پخش می‌کند تا برد/انتقال قفل ۲۱ روزهٔ استارز را پاک نکند. */
async function creditSplit(t, uid, cur, net, parts, source, srcUser = 0, note = '', ref = '', kind = null) {
  const groups = new Map();
  for (const [h, a] of parts) if (a > 0) groups.set(toInt(h), (groups.get(toInt(h)) || 0) + toInt(a));
  const total = [...groups.values()].reduce((a, b) => a + b, 0);
  if (cur !== 'stars' || total <= 0 || ![...groups.keys()].some(h => h > 0)) return credit(t, uid, cur, net, source, srcUser, note, ref, kind);
  let left = net;
  const items = [...groups.entries()].sort((a, b) => a[0] - b[0]);
  for (let i = 0; i < items.length; i++) {
    const [h, a] = items[i];
    let share = i === items.length - 1 ? left : Math.floor((net * a) / total);
    share = Math.min(share, left);
    if (share > 0) { await credit(t, uid, cur, share, source, srcUser, note, ref, kind, h); left -= share; }
  }
}
export const partsOf = used => (used || []).map(u => [u.hold || 0, u.taken]);

export async function starsLock(uid) {
  const now = epoch();
  const r = await get(`SELECT COALESCE(SUM(CASE WHEN hold_until>:n THEN remaining ELSE 0 END),0) AS l, COALESCE(SUM(remaining),0) AS t,
    MIN(CASE WHEN hold_until>:n AND remaining>0 THEN hold_until END) AS n FROM mk_lots WHERE user_id=:u AND cur='stars'`, { n: now, u: toInt(uid) });
  return { free: Number(r.t) - Number(r.l), locked: Number(r.l), next_unlock: Number(r.n || 0), days: await holdDays() };
}
export function traceLines(used, cur) {
  const agg = new Map();
  for (const u of used) { const k = `${u.source}\u0000${toInt(u.src_user)}`; agg.set(k, (agg.get(k) || 0) + toInt(u.taken)); }
  const out = [];
  for (const [k, amt] of agg) {
    const [src, who] = k.split('\u0000');
    const extra = Number(who) ? ` (کاربر <code>${who}</code>)` : '';
    out.push(`• ${human(cur, amt)} — ${SOURCE_LABEL[src] || src}${extra}`);
  }
  return out;
}

// ───────────────────────── واریز (یک‌بار برای هر شناسه) ─────────────────────────
/** خروجی: null اگر قبلاً ثبت شده؛ وگرنه { bonus: [refUserId, amount] | null }. */
export async function deposit(uid, cur, amt, refId, memo = '') {
  uid = toInt(uid); amt = toInt(amt);
  await ensureUser(uid);
  return withTx('deposit', async t => {
    const ins = await ret('INSERT OR IGNORE INTO mk_deposits(ref_id,user_id,cur,amount,memo,created_at) VALUES(:r,:u,:c,:a,:m,:ca) RETURNING ref_id',
      { r: String(refId), u: uid, c: cur, a: amt, m: memo, ca: nowIso() });
    if (ins.length !== 1) return null;
    t.undo(() => run('DELETE FROM mk_deposits WHERE ref_id=:r', { r: String(refId) }));
    const hd = cur === 'stars' ? await holdDays() : 0;
    const hold = hd ? epoch() + hd * 86400 : 0;
    await credit(t, uid, cur, amt, 'deposit', 0, '', refId, 'deposit', hold);
    let bonus = null;
    const u = await get('SELECT ref_by FROM mk_users WHERE user_id=:u', { u: uid });
    const p = await pct('ref_pct');
    if (u && u.ref_by && p > 0) {
      const b = feeOf(amt, p);
      if (b > 0) {
        await credit(t, u.ref_by, cur, b, 'referral', uid, `شارژ ${human(cur, amt)} توسط او`, refId, 'referral', hold);
        bonus = [Number(u.ref_by), b];
      }
    }
    return { bonus };
  }, `deposit ${uid} ${cur} ${amt} ${refId}`);
}
/**
 * شارژ دلاری: واریز با هر ارز (stars/ton/trx/usdt) در همان لحظه به نرخ روز به دلار تبدیل و به‌صورت لات `usd` ثبت می‌شود.
 * dedupe با mk_deposits(ref_id)؛ استارز قفل ۲۱روزه را به لات دلاری هم منتقل می‌کند. نرخ نامعلوم ← خطا (چیزی ثبت نمی‌شود).
 */
export async function depositUsd(uid, cur, amt, refId, memo = '', fetcher) {
  uid = toInt(uid); amt = toInt(amt);
  await ensureUser(uid);
  const micro = await toMicroUsd(cur, amt, fetcher);
  if (micro == null) throw new Error('rate_unavailable');
  if (!(micro > 0)) throw new Error('amount_too_small');
  const price = await usdPrice(cur, fetcher);
  return withTx('deposit_usd', async t => {
    const ins = await ret('INSERT OR IGNORE INTO mk_deposits(ref_id,user_id,cur,amount,memo,created_at) VALUES(:r,:u,:c,:a,:m,:ca) RETURNING ref_id',
      { r: String(refId), u: uid, c: cur, a: amt, m: memo, ca: nowIso() });
    if (ins.length !== 1) return null;
    t.undo(() => run('DELETE FROM mk_deposits WHERE ref_id=:r', { r: String(refId) }));
    const hd = cur === 'stars' ? await holdDays() : 0;
    const hold = hd ? epoch() + hd * 86400 : 0;
    const note = `${cur === 'usd' ? '' : human(cur, amt) + ' @ $' + price}`;
    await credit(t, uid, 'usd', micro, 'deposit', 0, note, refId, 'deposit', hold);
    let bonus = null;
    const u = await get('SELECT ref_by FROM mk_users WHERE user_id=:u', { u: uid });
    const p = await pct('ref_pct');
    if (u && u.ref_by && p > 0) {
      const b = feeOf(micro, p);
      if (b > 0) { await credit(t, u.ref_by, 'usd', b, 'referral', uid, `شارژ ${fmt('usd', micro)} توسط او`, refId, 'referral', hold); bonus = [Number(u.ref_by), b]; }
    }
    return { bonus, usd: micro, rate: price };
  }, `deposit_usd ${uid} ${cur} ${amt} ${refId}`);
}
export const usdMode = async () => (usdFlag = (await setting('usd_mode', globalThis.__legacyWallet ? '0' : '1')) !== '0');
export async function unmatched(refId, amt, comment) {
  const r = await ret('INSERT OR IGNORE INTO mk_unmatched(ref_id,amount,comment,created_at) VALUES(:r,:a,:c,:ca) RETURNING ref_id',
    { r: String(refId), a: toInt(amt), c: clip(comment || '', 80), ca: nowIso() });
  return r.length === 1;
}
export async function depositSeen(refId) { return !!(await get('SELECT 1 AS x FROM mk_deposits WHERE ref_id=:r', { r: String(refId) })); }

// ───────────────────────── خرج، انتقال، تنظیم دستی ─────────────────────────
/** کسر برای خرید. خروجی: ردّ مصرف (برای بازگرداندن در صورت شکست) یا null اگر موجودی کم است. */
export async function spend(uid, cur, amt, note = '', ref = '') {
  return withTx('spend', t => debit(t, toInt(uid), cur, toInt(amt), 'purchase', note, ref), `spend ${uid} ${cur} ${amt}`);
}

/** خرید مستقیم از کیف پول کاربر به کیف پول مالک؛ همه‌یا‌هیچ و بدون کمیسیون انتقال. */
export async function marketPay(uid, owner, cur, amt, note = '') {
  uid = toInt(uid); owner = toInt(owner); amt = toInt(amt);
  if (uid === owner || !CUR_OK.includes(cur) || !(amt > 0)) throw new Error('پرداخت بازار نامعتبر است.');
  return withTx('market_purchase', async t => {
    const used = await debit(t, uid, cur, amt, 'purchase', note, 'market');
    if (used === null) return false;
    await credit(t, owner, cur, amt, 'purchase', uid, note, 'market');
    return true;
  }, `market ${uid}->${owner} ${cur} ${amt}`);
}
/** پرداخت اتمیک یک خریدار به چند نفر در یک تراکنش: parts=[[uid, amt], …]؛ false اگر موجودی کم باشد. */
export async function payMany(uid, cur, parts, note = '', ref = '') {
  uid = toInt(uid); parts = parts.map(([u, a]) => [toInt(u), toInt(a)]).filter(([, a]) => a > 0);
  const total = parts.reduce((x, [, a]) => x + a, 0); if (!CUR_OK.includes(cur) || !(total > 0)) throw new Error('پرداخت نامعتبر است.');
  for (const [u] of parts) await ensureUser(u);
  return withTx('market_purchase', async t => {
    const used = await debit(t, uid, cur, total, 'purchase', note, ref); if (used === null) return false;
    for (const [u, a] of parts) await credit(t, u, cur, a, 'purchase', uid, note, ref);
    return true;
  }, `paymany ${uid} ${cur} ${total} ${ref}`);
}
/** واریز درآمد/برگشتِ «ممبر گسترده». */
/** lock=true: برای بازگشت وجه سفارش‌ها؛ استارز دوباره با همان قفل واریز (۲۱ روز) برمی‌گردد تا قفل دور زده نشود. */
export async function wideCredit(uid, cur, amt, source, note, kind, lock = false) { await ensureUser(uid); const hd = lock && cur === 'stars' ? await holdDays() : 0; return withTx(kind, async t => { await credit(t, toInt(uid), cur, toInt(amt), source, 0, note, 'wide', kind, hd ? epoch() + hd * 86400 : 0); return true; }); }
export async function refund(uid, cur, used) { return withTx('refund', t => restore(t, toInt(uid), cur, used, 'refund'), `refund ${uid} ${cur}`); }

/** انتقال با کمیسیون مالک. خروجی: [ok, پیام, net, fee]. */
export async function transfer(frm, to, cur, amt) {
  frm = toInt(frm); to = toInt(to); amt = toInt(amt);
  if (frm === to) return [false, 'نمی‌توانید به خودتان انتقال بدهید.', 0, 0];
  if (!(await user(to))) return [false, 'گیرنده هنوز ربات را استارت نکرده است.', 0, 0];
  if (await isBanned(to)) return [false, 'حساب گیرنده مسدود است.', 0, 0];
  const mn = toUnits(cur, await setting(`min_xf_${cur}`, '0')) || 0;
  if (amt < Math.max(mn, 1)) return [false, `حداقل انتقال ${human(cur, Math.max(mn, 1))} است.`, 0, 0];
  const fee = feeOf(amt, await pct(`xf_fee_${cur}`));
  const net = amt - fee;
  if (net <= 0) return [false, 'مبلغ بعد از کمیسیون صفر می‌شود.', 0, 0];
  return withTx('transfer', async t => {
    const used = await debit(t, frm, cur, amt, 'transfer_out', `به ${to}`, to);
    if (used === null) return [false, 'موجودی کافی نیست.', 0, 0];
    const origin = traceLines(used, cur).map(l => l.replaceAll('<code>', '').replaceAll('</code>', '').replace(/^•\s*/, '')).join('؛ ');
    await creditSplit(t, to, cur, net, partsOf(used), 'transfer_in', frm, `از ${frm}: ${origin}`, frm, 'transfer_in');
    if (fee > 0 && OWNER_ID) await credit(t, OWNER_ID, cur, fee, 'deposit', 0, `کمیسیون انتقال ${frm}→${to}`, `xf${frm}`, 'commission');
    return [true, 'انجام شد.', net, fee];
  }, `transfer ${frm}->${to} ${cur} ${amt}`);
}

/** delta مثبت = شارژ مدیر، منفی = کسر. */
/** پاک‌کردن همهٔ لات‌های قدیمی ton/stars (تصمیم مالک: ربات زنده بود ولی موجودی‌ها مهم نبود). */
export async function wipeLegacy() {
  const n = Number((await get("SELECT COUNT(*) AS n FROM mk_lots WHERE cur IN ('ton','stars') AND remaining>0")).n);
  await run("UPDATE mk_lots SET remaining=0 WHERE cur IN ('ton','stars') AND remaining>0");
  return n;
}
/** تبدیل موجودی TON کاربر به دلار به نرخ لحظهٔ همان ثانیه (اتمیک؛ نرخ نامعلوم ← رد). */
export async function convertTon(uid, nano, fetcher) {
  uid = toInt(uid); nano = toInt(nano); if (!(nano > 0)) throw new Error('مقدار نامعتبر است.');
  const micro = await toMicroUsd('ton', nano, fetcher); if (micro == null) throw new Error('نرخ لحظه‌ای TON در دسترس نیست؛ کمی بعد تلاش کن.');
  const micro2 = Math.floor(micro / 10000) * 10000; if (micro2 <= 0) throw new Error('مقدار خیلی کوچک است.');
  const price = await usdPrice('ton', fetcher);
  const ok = await withTx('convert_ton', async t => {
    const used = await debit(t, uid, 'ton', nano, 'convert', `→ ${fmt('usd', micro2)} @ $${price}`, ''); if (used === null) return false;
    await credit(t, uid, 'usd', micro2, 'convert', 0, `از ${tonStr(nano)} TON @ $${price}`, '', 'convert', 0); return true;
  }, `convert_ton ${uid} ${nano} ${epoch()}`);
  if (!ok) throw new Error('موجودی TON کافی نیست.'); return { usd: micro2, rate: price };
}
export async function adminAdjust(uid, cur, delta, by = 0) {
  uid = toInt(uid); delta = toInt(delta);
  await ensureUser(uid);
  return withTx('admin_adjust', async t => {
    if (delta > 0) { await credit(t, uid, cur, delta, 'admin', toInt(by), '', '', 'admin_add'); return true; }
    if (delta < 0) return (await debit(t, uid, cur, -delta, 'admin_sub', '', '')) !== null;
    return false;
  }, `adjust ${uid} ${cur} ${delta}`);
}

// ───────────────────────── استیک تون ─────────────────────────
// اصل پول از لات‌های کیف پول کم می‌شود و ردّ منشأ نگه داشته می‌شود؛ سود خطی با زمان جمع می‌شود.
export const stakeTotal = s => Number((BigInt(s.principal) * BigInt(s.pct_bp)) / 10000n);
export function stakeEarned(s, now = epoch()) {
  const dur = s.ends_at - s.started_at, passed = Math.max(0, Math.min(now - s.started_at, dur));
  return Number((BigInt(stakeTotal(s)) * BigInt(passed)) / BigInt(dur));
}
export async function stakeOpen(uid, amt, days, bp) {
  uid = toInt(uid); amt = toInt(amt);
  return withTx('stake_open', async t => {
    const used = await debit(t, uid, 'ton', amt, 'stake_lock', `استیک ${days} روزه`, 'stake');
    if (used === null) return null;
    const now = epoch();
    const [row] = await ret("INSERT INTO mk_stakes(user_id,principal,days,pct_bp,started_at,ends_at,claimed,status,trace,done_at) VALUES(:u,:p,:d,:b,:s,:e,0,'active',:t,0) RETURNING id",
      { u: uid, p: amt, d: days, b: bp, s: now, e: now + days * 86400, t: JSON.stringify(used) });
    t.undo(() => run('DELETE FROM mk_stakes WHERE id=:i', { i: row.id }));
    return Number(row.id);
  }, `stake ${uid} ${amt} ${days}`);
}
/** برداشت سود جمع‌شده؛ اگر مدت تمام شده باشد اصل پول و باقی سود هم آزاد می‌شود. خروجی: { profit, principal } */
export async function stakeCollect(uid, id, minProfit = 1) {
  uid = toInt(uid); id = toInt(id);
  return withTx('stake_collect', async t => {
    const s = await get('SELECT * FROM mk_stakes WHERE id=:i AND user_id=:u', { i: id, u: uid });
    const none = { profit: 0, principal: 0 };
    if (!s || s.status !== 'active') return none;
    const now = epoch(), matured = now >= s.ends_at;
    const profit = stakeEarned(s, now) - s.claimed;
    if (!matured && profit < minProfit) return none;
    const ok = await ret("UPDATE mk_stakes SET claimed=claimed+:p,status=:st,done_at=:d WHERE id=:i AND status='active' AND claimed=:old RETURNING id",
      { p: profit, st: matured ? 'done' : 'active', d: matured ? now : 0, i: id, old: s.claimed });
    if (!ok.length) return none;
    t.undo(() => run("UPDATE mk_stakes SET claimed=:old,status='active',done_at=0 WHERE id=:i", { old: s.claimed, i: id }));
    if (profit > 0) await credit(t, uid, 'ton', profit, 'stake_profit', 0, `سود استیک`, `stake${id}`, 'stake_profit');
    if (matured) await restore(t, uid, 'ton', JSON.parse(s.trace || '[]'), 'stake_return', `stake${id}`);
    return { profit, principal: matured ? s.principal : 0 };
  }, `stake_collect ${uid} ${id}`);
}

// ───────────────────────── برداشت ─────────────────────────
/** خروجی: [ok, پیام, withdrawalId]. مبلغ همان لحظه کم می‌شود و ردّ منشأ ذخیره می‌شود. */
export async function requestWithdraw(uid, cur, amt, address = '') {
  uid = toInt(uid); amt = toInt(amt);
  const mn = toUnits(cur, await setting(`min_wd_${cur}`, '0')) || 0;
  if (amt < Math.max(mn, 1)) return [false, `حداقل برداشت ${human(cur, Math.max(mn, 1))} است.`, 0];
  if (cur === 'ton' && !address) return [false, 'اول آدرس کیف پول TON خودتان را ثبت کنید.', 0];
  const fee = feeOf(amt, await pct(`wd_fee_${cur}`));
  const net = amt - fee;
  if (net <= 0) return [false, 'مبلغ بعد از کمیسیون صفر می‌شود.', 0];
  return withTx('withdraw', async t => {
    const used = await debit(t, uid, cur, amt, 'withdraw_hold', '', '', cur === 'stars');
    if (used === null) {
      if (cur === 'stars') {
        const lk = await starsLock(uid);
        if (lk.locked > 0 && (await balance(uid, cur)) >= amt) {
          const left = Math.max(1, Math.ceil((lk.next_unlock - epoch()) / 86400));
          return [false, `استارزِ واریزی تا ${lk.days} روز بعد از شارژ قابل برداشت نیست. قابل برداشت الان: ${lk.free}، قفل‌شده: ${lk.locked} ` +
            `(اولین بخش حدود ${left} روز دیگر آزاد می‌شود). در این مدت می‌توانی بازی کنی، ربات بسازی یا انتقال بدهی.`, 0];
        }
      }
      return [false, 'موجودی کافی نیست.', 0];
    }
    const [w] = await ret('INSERT INTO mk_withdrawals(user_id,cur,amount,fee,net,address,trace,created_at) VALUES(:u,:c,:a,:f,:n,:ad,:tr,:ca) RETURNING id',
      { u: uid, c: cur, a: amt, f: fee, n: net, ad: address, tr: JSON.stringify(used), ca: nowIso() });
    t.undo(() => run('DELETE FROM mk_withdrawals WHERE id=:id', { id: w.id }));
    return [true, 'ثبت شد.', Number(w.id)];
  }, `withdraw ${uid} ${cur} ${amt}`);
}
export async function withdrawal(wid) {
  const r = await get('SELECT * FROM mk_withdrawals WHERE id=:i', { i: toInt(wid) });
  if (!r) return null;
  return { ...r, trace: JSON.parse(r.trace || '[]') };
}
export async function pendingWithdrawals(limit = 30) { return await all("SELECT * FROM mk_withdrawals WHERE status='pending' ORDER BY id LIMIT :l", { l: limit }); }
/** تأیید (پرداخت شد) یا رد (پول با همان منشأ برمی‌گردد). فقط یک‌بار. خروجی: رکورد یا null. */
export async function decideWithdraw(wid, approve) {
  wid = toInt(wid);
  const done = await withTx('withdraw_decide', async t => {
    const r = await get('SELECT * FROM mk_withdrawals WHERE id=:i', { i: wid });
    if (!r || r.status !== 'pending') return false;
    if (approve) {
      await run("UPDATE mk_withdrawals SET status='paid',decided_at=:d WHERE id=:i", { d: nowIso(), i: wid });
    } else {
      await restore(t, r.user_id, r.cur, JSON.parse(r.trace || '[]'), 'withdraw_reject', wid);
      await run("UPDATE mk_withdrawals SET status='rejected',decided_at=:d WHERE id=:i", { d: nowIso(), i: wid });
    }
    return true;
  }, `decide ${wid} ${approve}`);
  return done ? withdrawal(wid) : null;
}

// ───────────────────────── گزارش‌ها ─────────────────────────
/** PVP settlement helper: preserves held-Star lots, fractional tax carry and atomic payout. */
/** Idempotent PVP settlement; a durable journal prevents duplicate prize/tax after retries. */
export async function pvpSettle(winner, loser, cur, pot, used, game, mid, pct, taxKey='q') {
  winner=toInt(winner);loser=toInt(loser);pot=toInt(pot);
  if(!CURS.includes(cur)||pot<=0)throw new Error('bad pvp pot');
  const id=`${mid}:win:${cur}`;
  const prior=await get('SELECT payload FROM pvp_settlements WHERE id=:id',{id});
  if(prior)return JSON.parse(prior.payload);
  return withTx('pvp_settle',async t=>{
    const again=await get('SELECT payload FROM pvp_settlements WHERE id=:id',{id});
    if(again)return JSON.parse(again.payload);
    const key=`pvp_carry_${taxKey==='link'?'link':game}_${cur}`;
    const old=await get('SELECT value FROM mk_settings WHERE key=:k',{k:key});
    const carry=Math.max(0,Math.trunc(Number(old?.value||0)));
    const pct100=Math.max(0,Math.round(Number(pct||0)*100));
    const total=carry+pot*pct100;
    const tax=Math.min(Math.floor(total/10000),Math.max(pot-1,0));
    const next=total-tax*10000,prize=pot-tax,result={tax,prize,carry:next};
    t.undo(()=>run('DELETE FROM pvp_settlements WHERE id=:id',{id}));
    await run('INSERT INTO pvp_settlements(id,payload,created_at) VALUES(:id,:p,:n)',{id,p:JSON.stringify(result),n:epoch()});
    t.undo(()=>old?setSetting(key,old.value):run('DELETE FROM mk_settings WHERE key=:k',{k:key}));
    await setSetting(key,String(next));
    await creditSplit(t,winner,cur,prize,partsOf(used),'game',loser,`برد بازی ${game} (جایزهٔ دو ورودی)`,`pvp${mid}`,'game_win');
    if(tax>0&&OWNER_ID)await credit(t,OWNER_ID,cur,tax,'deposit',0,`مالیات بازی ${game}${taxKey==='link'?' (لینک)':''}`,`pvp${mid}`,'commission');
    return result;
  },`pvp settle ${mid} ${cur}`);
}
export async function pvpRefund(mid,uid,cur,used) {
  uid=toInt(uid);const id=`${mid}:refund:${uid}`;
  const prior=await get('SELECT payload FROM pvp_settlements WHERE id=:id',{id});
  if(prior)return JSON.parse(prior.payload);
  return withTx('pvp_refund',async t=>{
    const again=await get('SELECT payload FROM pvp_settlements WHERE id=:id',{id});
    if(again)return JSON.parse(again.payload);
    const amount=(used||[]).reduce((a,x)=>a+toInt(x.taken),0),result={amount};
    t.undo(()=>run('DELETE FROM pvp_settlements WHERE id=:id',{id}));
    await run('INSERT INTO pvp_settlements(id,payload,created_at) VALUES(:id,:p,:n)',{id,p:JSON.stringify(result),n:epoch()});
    await restore(t,uid,cur,used||[],'refund',`pvp${mid}`);
    return result;
  },`pvp refund ${mid} ${uid}`);
}
export async function pvpAiPnl(cur,delta) {
  if(!CURS.includes(cur)||!Number.isSafeInteger(Number(delta))||!Number(delta))return;
  return withTx('pvp_ai_pnl',async t=>{
    const key=`pvp_ai_pnl_${cur}`,old=await get('SELECT value FROM mk_settings WHERE key=:k',{k:key});
    const next=Math.trunc(Number(old?.value||0))+Math.trunc(Number(delta));
    t.undo(()=>old?setSetting(key,old.value):run('DELETE FROM mk_settings WHERE key=:k',{k:key}));
    await setSetting(key,String(next));return next;
  },`pvp AI PnL ${cur}`);
}
/** Per-match AI PnL journal: safe when payout succeeded but final match-row update must retry. */
export async function pvpAiPnlOnce(mid,cur,delta) {
  mid=toInt(mid);delta=Number(delta);
  if(!mid||!CURS.includes(cur)||!Number.isSafeInteger(delta)||!delta)return;
  const id=`${mid}:ai_pnl:${cur}`;
  const prior=await get('SELECT payload FROM pvp_settlements WHERE id=:id',{id});
  if(prior)return JSON.parse(prior.payload);
  return withTx('pvp_ai_pnl_once',async t=>{
    const again=await get('SELECT payload FROM pvp_settlements WHERE id=:id',{id});
    if(again)return JSON.parse(again.payload);
    const key=`pvp_ai_pnl_${cur}`,old=await get('SELECT value FROM mk_settings WHERE key=:k',{k:key});
    const next=Math.trunc(Number(old?.value||0))+delta;
    t.undo(()=>run('DELETE FROM pvp_settlements WHERE id=:id',{id}));
    await run('INSERT INTO pvp_settlements(id,payload,created_at) VALUES(:id,:p,:n)',{id,p:JSON.stringify(next),n:epoch()});
    t.undo(()=>old?setSetting(key,old.value):run('DELETE FROM mk_settings WHERE key=:k',{k:key}));
    await setSetting(key,String(next));return next;
  },`pvp AI PnL once ${mid} ${cur}`);
}
/** Debit the owner's real wallet and claim the queued PVP row as one compensating transaction. */
export async function pvpAiReserve(mid,botUid,ownerUid,cur,stake) {
  mid=toInt(mid);botUid=toInt(botUid);ownerUid=toInt(ownerUid);stake=toInt(stake);
  if(!mid||botUid>=0||!ownerUid||!CURS.includes(cur)||stake<=0)throw new Error('bad AI reservation');
  return withTx('pvp_ai_reserve',async t=>{
    const used=await debit(t,ownerUid,cur,stake,'purchase','ورودی حریف هوشمند','pvp_ai');
    if(used===null)return null;
    const rows=await ret("UPDATE pvp_matches SET status='active',p2=:b,cur2=cur1,stake2=stake1,used2=:used WHERE id=:id AND status='queued' AND p2 IS NULL AND p1<>:o RETURNING id",{b:botUid,used:JSON.stringify(used),id:mid,o:ownerUid});
    if(!rows.length)throw new Error('AI queue claim lost');
    t.undo(()=>run("UPDATE pvp_matches SET status='queued',p2=NULL,cur2=NULL,stake2=0,used2='[]' WHERE id=:id AND status='active' AND p2=:b",{id:mid,b:botUid}));
    return used;
  },`PVP AI reserve ${mid}`);
}
/** Debit a player's entry and create its queued row as one compensating operation. */
export async function pvpJoinReserve(uid,game,cur,stake) {
  uid=toInt(uid);stake=toInt(stake);
  if(uid<=0||!String(game||'')||!CURS.includes(cur)||stake<=0)throw new Error('bad PVP entry');
  return withTx('pvp_join_reserve',async t=>{
    const used=await debit(t,uid,cur,stake,'purchase','ورودی بازی','pvp');
    if(used===null)return null;
    const rows=await ret("INSERT INTO pvp_matches(game,status,p1,cur1,stake1,used1,created_at) VALUES(:g,'queued',:u,:c,:s,:used,:n) RETURNING id",{g:game,u:uid,c:cur,s:stake,used:JSON.stringify(used),n:epoch()});
    if(!rows.length)throw new Error('PVP queue insert failed');
    const id=Number(rows[0].id);
    t.undo(()=>run("DELETE FROM pvp_matches WHERE id=:id AND status='queued' AND p1=:u",{id,u:uid}));
    return {id,used};
  },`PVP queue reserve ${uid}`);
}
/** Debit the joining player and attach them to a live queued row as one compensating operation. */
export async function pvpJoinMatch(mid,uid,cur,stake) {
  mid=toInt(mid);uid=toInt(uid);stake=toInt(stake);
  if(!mid||uid<=0||!CURS.includes(cur)||stake<=0)throw new Error('bad PVP match entry');
  return withTx('pvp_join_match',async t=>{
    const used=await debit(t,uid,cur,stake,'purchase','ورودی بازی','pvp');
    if(used===null)return null;
    const rows=await ret("UPDATE pvp_matches SET status='active',p2=:u,cur2=:c,stake2=:s,used2=:used WHERE id=:id AND status='queued' AND link IS NULL AND p1<>:u RETURNING id",{u:uid,c:cur,s:stake,used:JSON.stringify(used),id:mid});
    if(!rows.length)throw new Error('PVP queue match claim lost');
    t.undo(()=>run("UPDATE pvp_matches SET status='queued',p2=NULL,cur2=NULL,stake2=0,used2='[]' WHERE id=:id AND status='active' AND p2=:u",{id:mid,u:uid}));
    return used;
  },`PVP join match ${mid}`);
}
/** Reserve the creator's stake and publish a challenge-link row atomically. */
export async function pvpLinkReserve(uid,game,cur,stake,code,tax) {
  uid=toInt(uid);stake=toInt(stake);tax=toInt(tax);
  if(uid<=0||!String(game||'')||!CURS.includes(cur)||stake<=0||!String(code||''))throw new Error('bad PVP link entry');
  return withTx('pvp_link_reserve',async t=>{
    const used=await debit(t,uid,cur,stake,'purchase','ورودی بازی با لینک','pvp_link');
    if(used===null)return null;
    const rows=await ret("INSERT INTO pvp_matches(game,status,p1,cur1,stake1,used1,created_at,link,taxpct) VALUES(:g,'queued',:u,:c,:s,:used,:n,:l,:tax) RETURNING id",{g:game,u:uid,c:cur,s:stake,used:JSON.stringify(used),n:epoch(),l:String(code),tax});
    if(!rows.length)throw new Error('PVP link insert failed');
    const id=Number(rows[0].id);
    t.undo(()=>run("DELETE FROM pvp_matches WHERE id=:id AND status='queued' AND p1=:u",{id,u:uid}));
    return {id,used};
  },`PVP link reserve ${uid}`);
}
/** Reserve the invitee's stake and claim a challenge link atomically. */
export async function pvpLinkMatch(mid,uid,cur,stake,code) {
  mid=toInt(mid);uid=toInt(uid);stake=toInt(stake);
  if(!mid||uid<=0||!CURS.includes(cur)||stake<=0||!String(code||''))throw new Error('bad PVP link match');
  return withTx('pvp_link_match',async t=>{
    const used=await debit(t,uid,cur,stake,'purchase','ورودی بازی با لینک','pvp_link');
    if(used===null)return null;
    const rows=await ret("UPDATE pvp_matches SET status='active',p2=:u,cur2=:c,stake2=:s,used2=:used WHERE id=:id AND status='queued' AND link=:l AND p1<>:u RETURNING id",{u:uid,c:cur,s:stake,used:JSON.stringify(used),id:mid,l:String(code)});
    if(!rows.length)throw new Error('PVP link claim lost');
    t.undo(()=>run("UPDATE pvp_matches SET status='queued',p2=NULL,cur2=NULL,stake2=0,used2='[]' WHERE id=:id AND status='active' AND p2=:u",{id:mid,u:uid}));
    return used;
  },`PVP link match ${mid}`);
}
export async function history(uid, limit = 10) { return await all('SELECT * FROM mk_tx WHERE user_id=:u ORDER BY id DESC LIMIT :l', { u: toInt(uid), l: limit }); }
export async function referralStats(uid) {
  const n = Number((await get('SELECT COUNT(*) AS n FROM mk_users WHERE ref_by=:u', { u: toInt(uid) })).n);
  const earned = {};
  for (const cur of CURS) earned[cur] = Number((await get("SELECT COALESCE(SUM(amount),0) AS s FROM mk_lots WHERE user_id=:u AND cur=:c AND source='referral'", { u: toInt(uid), c: cur })).s);
  return { count: n, earned };
}
export async function totals() {
  const balances_ = {}, dep = {};
  for (const cur of CURS) {
    balances_[cur] = Number((await get('SELECT COALESCE(SUM(remaining),0) AS s FROM mk_lots WHERE cur=:c', { c: cur })).s);
    dep[cur] = Number((await get('SELECT COALESCE(SUM(amount),0) AS s FROM mk_deposits WHERE cur=:c', { c: cur })).s);
  }
  return {
    balances: balances_, users: Number((await get('SELECT COUNT(*) AS n FROM mk_users')).n),
    pending: Number((await get("SELECT COUNT(*) AS n FROM mk_withdrawals WHERE status='pending'")).n), deposits: dep
  };
}
/** عملیات مالی نیمه‌تمام (پردازشی که وسط کار قطع شده) — برای پنل مالک. */
export async function openOps(olderThanSec = 60) {
  return (await all("SELECT * FROM mk_ops WHERE state='open' ORDER BY id DESC LIMIT 50"))
    .filter(o => Date.now() - Date.parse(o.created_at) > olderThanSec * 1000);
}

// ───────────────────────── کد تخفیف ─────────────────────────
const CODE_RE = /^[A-Z0-9_-]{3,24}$/;
export function normCode(x) { const c = String(x ?? '').trim().toUpperCase().replaceAll(' ', ''); return CODE_RE.test(c) ? c : ''; }
async function couponProblem(r, uid) {
  if (!r || !r.active) return 'کد تخفیف نامعتبر است.';
  if (r.expires_at && r.expires_at < nowIso()) return 'این کد تخفیف منقضی شده است.';
  if (r.max_uses && r.used >= r.max_uses) return 'ظرفیت این کد تخفیف تمام شده است.';
  if (await get('SELECT 1 AS x FROM mk_coupon_uses WHERE code=:c AND user_id=:u', { c: r.code, u: toInt(uid) })) return 'این کد را قبلاً استفاده کرده‌ای.';
  return '';
}
/** درصد تخفیف؛ در غیر این صورت Error با متن فارسی. */
export async function couponCheck(code, uid) {
  code = normCode(code);
  if (!code) throw new Error('کد تخفیف نامعتبر است.');
  const r = await get('SELECT * FROM mk_coupons WHERE code=:c', { c: code });
  const bad = await couponProblem(r, uid);
  if (bad) throw new Error(bad);
  return Number(r.pct);
}
export const isWheelCode = c => /^WHL-[A-Z0-9]{8}$/.test(String(c || ''));
/** کد تخفیف ثابتِ جایزهٔ چرخش: مبلغ تخفیف به نانو‌تون (فقط مالکِ همان کد). */
export async function wheelCouponCheck(code, uid) {
  code = normCode(code);
  const cut = new Date(Date.now() - 86400000).toISOString().replace(/\.\d{3}Z$/, '+00:00');
  const r = await get("SELECT meta FROM mk_wheel_items WHERE kind='coupon' AND code=:c AND user_id=:u AND status='ready' AND created_at>:t", { c: code, u: toInt(uid), t: cut });
  if (!r) throw new Error('این کد تخفیف برای حساب تو معتبر نیست، استفاده شده یا ۲۴ ساعتش تمام شده.');
  return Number(r.meta);
}
export async function couponUse(code, uid) {
  code = normCode(code);
  if (isWheelCode(code)) return (await ret("UPDATE mk_wheel_items SET status='used' WHERE kind='coupon' AND code=:c AND user_id=:u AND status='ready' AND created_at>:t RETURNING id", { c: code, u: toInt(uid), t: new Date(Date.now() - 86400000).toISOString().replace(/\.\d{3}Z$/, '+00:00') })).length > 0;
  return withTx('coupon_use', async t => {
    const r = await get('SELECT * FROM mk_coupons WHERE code=:c', { c: code });
    if (await couponProblem(r, uid)) return false;
    await run('INSERT INTO mk_coupon_uses(code,user_id,ts) VALUES(:c,:u,:t)', { c: code, u: toInt(uid), t: nowIso() });
    t.undo(() => run('DELETE FROM mk_coupon_uses WHERE code=:c AND user_id=:u', { c: code, u: toInt(uid) }));
    await run('UPDATE mk_coupons SET used=used+1 WHERE code=:c', { c: code });
    return true;
  }, `coupon_use ${code} ${uid}`);
}
export async function couponRelease(code, uid) {
  code = normCode(code);
  if (isWheelCode(code)) { await run("UPDATE mk_wheel_items SET status='ready' WHERE kind='coupon' AND code=:c AND user_id=:u AND status='used'", { c: code, u: toInt(uid) }); return; }
  return withTx('coupon_release', async () => {
    const d = await ret('DELETE FROM mk_coupon_uses WHERE code=:c AND user_id=:u RETURNING code', { c: code, u: toInt(uid) });
    if (d.length) await run('UPDATE mk_coupons SET used=MAX(used-1,0) WHERE code=:c', { c: code });
  }, `coupon_release ${code} ${uid}`);
}
export function applyPct(units, p) { units = toInt(units); p = Math.max(0, Math.min(100, toInt(p))); return units - Math.floor((units * p) / 100); }
export async function couponList() { return await all('SELECT * FROM mk_coupons ORDER BY created_at DESC LIMIT 200'); }
export async function couponSave(code, p, maxUses = 0, expiresAt = '', active = true) {
  code = normCode(code);
  if (!code) throw new Error('کد باید ۳ تا ۲۴ حرف انگلیسی/عدد (می‌تواند - و _ داشته باشد) باشد.');
  p = Number(p); maxUses = Number(maxUses || 0);
  if (!Number.isInteger(p) || !Number.isInteger(maxUses)) throw new Error('درصد و تعداد باید عدد باشند.');
  if (!(p >= 1 && p <= 100)) throw new Error('درصد تخفیف باید بین ۱ تا ۱۰۰ باشد.');
  if (maxUses < 0 || maxUses > 10 ** 6) throw new Error('تعداد مجاز نامعتبر است.');
  await withTx('coupon_save', async () => {
    const old = await get('SELECT used,created_at FROM mk_coupons WHERE code=:c', { c: code });
    await run('INSERT OR REPLACE INTO mk_coupons(code,pct,max_uses,used,expires_at,active,created_at) VALUES(:c,:p,:m,:u,:e,:a,:ca)',
      { c: code, p, m: maxUses, u: old ? old.used : 0, e: String(expiresAt || ''), a: active ? 1 : 0, ca: old ? old.created_at : nowIso() });
  }, `coupon_save ${code}`);
  return code;
}
export async function couponDelete(code) {
  const c = normCode(code);
  await withTx('coupon_delete', async () => {
    await run('DELETE FROM mk_coupons WHERE code=:c', { c });
    await run('DELETE FROM mk_coupon_uses WHERE code=:c', { c });
  }, `coupon_delete ${c}`);
}

// ───────────────────────── چک (کمپین جایزه) ─────────────────────────
/** بلوکهٔ پول چک از موجودی «آزاد» سازنده (استارز قفل‌شده مصرف نمی‌شود). مالک رایگان است. true = موفق. */
export async function checkFund(uid, cur, amt, free = false) {
  amt = toInt(amt);
  if (free) return true;
  return withTx('check_fund', async t => (await debit(t, toInt(uid), cur, amt, 'check_fund', 'ساخت چک', 'check', true)) !== null, `check_fund ${uid} ${cur} ${amt}`);
}
/** تسویهٔ یک فعال‌سازی: A به فعال‌کننده، R به دعوت‌کننده (اگر نبود به سازنده برمی‌گردد؛ مالک: سوخت/بدون بازگشت). */
export async function checkPay(creator, free, cur, user, act, refUser, refAmt, checkId) {
  act = toInt(act); refAmt = toInt(refAmt);
  await ensureUser(user);
  return withTx('check_pay', async t => {
    if (act > 0) await credit(t, toInt(user), cur, act, 'check', toInt(creator), `جایزهٔ فعال‌سازی چک`, `check:${checkId}`, 'check');
    if (refAmt > 0) {
      if (refUser) await credit(t, toInt(refUser), cur, refAmt, 'check', toInt(creator), `جایزهٔ دعوت چک`, `check:${checkId}`, 'check');
      else if (!free) await credit(t, toInt(creator), cur, refAmt, 'refund', 0, `برگشت سهم دعوت چک`, `check:${checkId}`, 'check_back');
    }
    return true;
  }, `check_pay`);
}
/** برگشت باقی‌ماندهٔ چک به سازنده (لغو). مالک: چیزی برنمی‌گردد. */
export async function checkReturn(creator, free, cur, amt, checkId) {
  amt = toInt(amt);
  if (free || !(amt > 0)) return true;
  return withTx('check_back', async t => { await credit(t, toInt(creator), cur, amt, 'refund', 0, `برگشت چک`, `check:${checkId}`, 'check_back'); return true; }, `check_back`);
}
