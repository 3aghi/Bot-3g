/**
 * اقتصاد زندهٔ ساقی‌پول (مرجع Python: economy_live.py + economy_config.py + بخش اقتصاد upgrade_systems.py).
 *
 * - پارامترهای قابل‌تنظیم مالک در جدول settings با پیشوند `pool_econ:` (هر پارامتر حد مجاز دارد؛ مقدار بد هیچ‌وقت کار را خراب نمی‌کند).
 * - بودجهٔ روزانهٔ اتمیک (XP، الماس و بلیت مأموریت): یک دستور UPSERT شرطی؛ دو کلیک هم‌زمان نمی‌توانند از سقف رد شوند.
 * - سود بانک با سقف پایه، شبیه‌ساز ۳۰ روزه، آمار منبع/مصرف پول (از pool_ledger) و هشدار ناهنجاری.
 * - «محافظ تورم» پیش‌فرض خاموش است؛ روشن شود، ضریب پاداش‌های تازه‌ساز را وقتی منبع/مصرف از حد بگذرد کم می‌کند.
 *
 * این ماژول هیچ موجودی بازیکنی را تغییر نمی‌دهد (جز اینکه بودجه‌ها در kv ثبت می‌شوند).
 */
import { all, get, run, now, tehranDay } from './kit.js';
import { scaledLevelXp, setLevelOverrides, FEATURE_REGISTRY, XP_DAILY_CAP_DEFAULT, xpEventCap, levelRewardBundle } from './progression_rules.js';

const PFX = 'pool_econ:';
// [نوع, کمینه, بیشینه, پیش‌فرض, برچسب]
export const PARAMS = Object.freeze({
  xp_daily_cap:        ['int', 0, 100000, XP_DAILY_CAP_DEFAULT, '⭐ سقف XP روزانهٔ هر بازیکن (۰ = بدون سقف)'],
  xp_mult:             ['float', 0.1, 5, 1, '✖️ ضریب XP همهٔ فعالیت‌ها'],
  level_xp_scale:      ['float', 0.25, 10, 1, '📈 ضریب منحنی XP سطح‌ها (بیشتر = کندتر)'],
  level_rewards_on:    ['int', 0, 1, 1, '🎁 پاداش ارتقای سطح روشن (۱) / خاموش (۰)'],
  level_milestones_on: ['int', 0, 1, 1, '🏆 بلیت/صندوق/الماس ویژهٔ سطح‌های ۵/۱۰/۲۵/۵۰/۱۰۰'],
  level_money_mult:    ['float', 0, 5, 1, '💰 ضریب پولِ پاداش ارتقای سطح'],
  mission_diamond_cap: ['int', 0, 1000, 10, '💎 سقف الماس مأموریت‌ها در روز'],
  mission_ticket_cap:  ['int', 0, 1000, 10, '🎟️ سقف بلیت مأموریت‌ها در روز'],
  work_reward_mult:    ['float', 0.1, 5, 1, '💼 ضریب درآمد «کار» (برای pool_main)'],
  work_cooldown:       ['int', 60, 86400, 1800, '⏱ فاصلهٔ «کار» (ثانیه) (برای pool_main)'],
  bank_interest_cap:   ['int', 0, 1000000000000, 50000, '🏦 سودِ بانک فقط روی این مقدار از سپرده حساب می‌شود (۰ = بدون سقف)'],
  bank_deposit_cap:    ['int', 0, 1000000000000, 0, '🏦 سقف سپردهٔ هر نفر (۰ = بدون سقف)'],
  anomaly_user_daily:  ['int', 0, 1000000000000, 25000, '🚨 هشدار: درآمد پولی یک نفر در ۲۴ ساعت بیشتر از این (۰ = خاموش)'],
  anomaly_level_jump:  ['int', 0, 100, 6, '🚨 هشدار: ارتقای این‌قدر سطح در یک روز (۰ = خاموش)'],
  inflation_guard:     ['int', 0, 1, 0, '🛡 محافظ تورم خودکار (۰ = فقط هشدار)'],
  inflation_ratio:     ['float', 1.2, 50, 4, '🛡 حد نسبت منبع/مصرف پول در ۲۴ ساعت'],
  inflation_min_volume:['int', 0, 1000000000000, 20000, '🛡 کمینهٔ حجم منبع پول برای سنجش تورم']
});
export const DEFAULTS = Object.freeze(Object.fromEntries(Object.entries(PARAMS).map(([k, v]) => [k, v[3]])));
export const STEPS = Object.freeze({ xp_daily_cap: 50, xp_mult: 0.1, level_xp_scale: 0.1, level_rewards_on: 1, level_milestones_on: 1, level_money_mult: 0.25,
  mission_diamond_cap: 1, mission_ticket_cap: 1, work_reward_mult: 0.1, work_cooldown: 300, bank_interest_cap: 10000, bank_deposit_cap: 50000,
  anomaly_user_daily: 5000, anomaly_level_jump: 1, inflation_guard: 1, inflation_ratio: 0.5, inflation_min_volume: 5000 });

export function coerce(key, value) {
  const p = PARAMS[key]; if (!p) throw new Error(`unknown param ${key}`);
  if (typeof value === 'boolean') throw new Error(`${key}: invalid`);
  let n = Number(value); if (!Number.isFinite(n)) throw new Error(`${key}: not a number`);
  n = p[0] === 'int' ? Math.round(n) : Math.round(n * 1000) / 1000;
  if (n < p[1] || n > p[2]) throw new Error(`${key} must be between ${p[1]} and ${p[2]}`);
  return n;
}

// ── خواندن با کش کوتاه (یک SELECT برای همهٔ تنظیمات) ──
let _cache = null, _at = 0;
const TTL = 20;
export function invalidateEconomy() { _cache = null; _at = 0; }
export async function econ(force = false) {
  const t = now();
  if (!force && _cache && t - _at < TTL) return _cache;
  const rows = await all('SELECT key,value FROM settings WHERE key LIKE :p', { p: PFX + '%' });
  const cfg = { ...DEFAULTS }, locks = {};
  for (const r of rows) {
    const k = String(r.key).slice(PFX.length);
    if (k.startsWith('lock:')) { const n = Math.trunc(Number(r.value)); if (n >= 1 && n <= 100) locks[k.slice(5)] = n; continue; }
    if (PARAMS[k]) { try { cfg[k] = coerce(k, r.value); } catch { /* مقدار خراب → پیش‌فرض */ } }
  }
  cfg.locks = locks;
  setLevelOverrides(locks); // featureGate همگام در همهٔ ماژول‌ها همین سطح‌ها را می‌بیند
  _cache = cfg; _at = t;
  return cfg;
}
const upsert = (k, v) => run('INSERT INTO settings(key,value) VALUES(:k,:v) ON CONFLICT(key) DO UPDATE SET value=:v', { k: PFX + k, v: String(v) });
export async function setParam(key, value) {
  const v = coerce(key, value); await upsert(key, v); invalidateEconomy(); return v;
}
export async function stepParam(key, dir) {
  const cur = (await econ(true))[key], step = STEPS[key] || 1;
  const p = PARAMS[key]; const next = Math.max(p[1], Math.min(p[2], Math.round((cur + (dir > 0 ? step : -step)) * 1000) / 1000));
  return setParam(key, next);
}
export async function resetEconomy() {
  await run('DELETE FROM settings WHERE key LIKE :p', { p: PFX + '%' }); invalidateEconomy(); return econ(true);
}
export async function setFeatureLevel(feature, level) {
  if (!FEATURE_REGISTRY[feature]) throw new Error('unknown feature');
  const n = Math.trunc(Number(level)); if (!(n >= 1 && n <= 100)) throw new Error('level must be 1..100');
  if (n === FEATURE_REGISTRY[feature].level) await run('DELETE FROM settings WHERE key=:k', { k: `${PFX}lock:${feature}` });
  else await upsert(`lock:${feature}`, n);
  invalidateEconomy();
}
export async function levelCurve() { return scaledLevelXp((await econ()).level_xp_scale); }

// ── بودجهٔ روزانهٔ اتمیک ──
// رشتهٔ کلید فقط حروف امن. cap<0 = نامحدود (چیزی ثبت نمی‌شود).
const safe = s => String(s).replace(/[^a-zA-Z0-9_.-]/g, '_').slice(0, 48);
export const dayKey = (prefix, uid, extra = '') => `${prefix}:${Number(uid)}:${tehranDay()}${extra ? ':' + safe(extra) : ''}`;
/** تا x واحد از بودجهٔ k برمی‌دارد؛ مقدار واقعاً برداشته‌شده (۰..x) را برمی‌گرداند. هیچ‌وقت از cap رد نمی‌شود. */
export async function takeDaily(k, x, cap, ttl = 172800) {
  x = Math.max(0, Math.trunc(Number(x) || 0)); if (x <= 0) return 0;
  if (cap < 0) return x;
  let want = Math.min(x, Math.max(0, Math.trunc(cap))); if (want <= 0) return 0;
  const sql = `INSERT INTO kv(k,v,until) VALUES(:k,CAST(:x AS TEXT),:u)
    ON CONFLICT(k) DO UPDATE SET v=CAST(CAST(kv.v AS INTEGER)+:x AS TEXT) WHERE CAST(kv.v AS INTEGER)+:x<=:cap RETURNING v`;
  for (let attempt = 0; attempt < 8 && want > 0; attempt++) {
    const r = await all(sql, { k, x: want, u: now() + ttl, cap: Math.trunc(cap) });
    if (r.length) return want;
    const cur = await get('SELECT v FROM kv WHERE k=:k', { k });
    const left = Math.trunc(cap) - (Number(cur?.v) || 0);
    if (left <= 0) return 0;
    want = Math.min(want, left);
  }
  return 0;
}
export async function refundDaily(k, x) {
  x = Math.max(0, Math.trunc(Number(x) || 0)); if (!x) return;
  await run('UPDATE kv SET v=CAST(MAX(0,CAST(v AS INTEGER)-:x) AS TEXT) WHERE k=:k', { k, x });
}
export async function dailyUsed(k) { const r = await get('SELECT v FROM kv WHERE k=:k', { k }); return Math.max(0, Number(r?.v) || 0); }

export const xpKeys = (uid, event) => ({ ev: dayKey('xpe', uid, event), tot: dayKey('xpd', uid) });
/** XP خام → XP مجاز (ضریب + سقف منبع + سقف کل). مقدار برگشتی همان است که باید به کاربر داده شود. */
export async function takeXp(uid, event, xp, cfg) {
  cfg = cfg || await econ();
  let g = Math.trunc(Number(xp) || 0); if (g <= 0) return 0;
  g = Math.max(1, Math.round(g * cfg.xp_mult));
  const total = cfg.xp_daily_cap; if (!total) return g;
  const { ev, tot } = xpKeys(uid, event), evCap = xpEventCap(event, total);
  const g1 = evCap ? await takeDaily(ev, g, evCap) : g;
  if (!g1) return 0;
  const g2 = await takeDaily(tot, g1, total);
  if (g2 < g1 && evCap) await refundDaily(ev, g1 - g2);
  return g2;
}
export async function refundXp(uid, event, granted, cfg) {
  cfg = cfg || await econ(); if (!granted || !cfg.xp_daily_cap) return;
  const { ev, tot } = xpKeys(uid, event); await refundDaily(tot, granted); if (xpEventCap(event, cfg.xp_daily_cap)) await refundDaily(ev, granted);
}
export async function xpToday(uid) { return dailyUsed(dayKey('xpd', uid)); }

// ── بانک ──
// سود روی حداکثر bank_interest_cap از سپرده حساب می‌شود (جلوگیری از رشد نمایی بی‌پایان). نرخ را همان تنظیم مالک (pool_owner:bank_rate) می‌دهد.
export async function bankRate() {
  const r = await get('SELECT value FROM settings WHERE key=:k', { k: 'pool_owner:bank_rate' });
  if (!r) return 0.005; const n = Number(r.value); return Number.isFinite(n) ? Math.max(0, Math.min(0.05, n)) : 0.005;
}
export function bankInterestPure(bank, days, rate, cap) {
  const b = Math.max(0, Math.trunc(Number(bank) || 0)), d = Math.max(0, Math.min(30, Math.trunc(Number(days) || 0)));
  if (!b || !d || !(rate > 0)) return 0;
  const base = cap > 0 ? Math.min(b, cap) : b;
  return Math.max(0, Math.trunc(base * ((1 + rate) ** d - 1)));
}
/** سود قابل‌پرداخت برای d روز (حداکثر ۳۰). pool_main باید به‌جای فرمول بدون سقف از این استفاده کند. */
export async function bankInterest(bank, days) {
  const [cfg, rate] = [await econ(), await bankRate()];
  return bankInterestPure(bank, days, rate, cfg.bank_interest_cap);
}

// ── آمار منبع/مصرف پول از دفتر کل ──
// خنثی: انتقال بین بازیکنان (counterparty≠۰) و جابه‌جایی کیف↔بانک. بقیه: مثبت = منبع (faucet)، منفی = مصرف (sink).
const NEUTRAL = "(counterparty<>0 OR reason LIKE 'bank\\_%' ESCAPE '\\')";
let _indexed = false;
export async function ensureLedgerIndex() {
  if (_indexed || globalThis.__saghiServerless) return; _indexed = true;
  try { await run('CREATE INDEX IF NOT EXISTS pool_ledger_time ON pool_ledger(created_at)'); } catch { _indexed = false; }
}
export async function economyFlow(sinceSec = 86400) {
  const rows = await all(`SELECT reason,SUM(CASE WHEN delta>0 THEN delta ELSE 0 END) pos,SUM(CASE WHEN delta<0 THEN -delta ELSE 0 END) neg
    FROM pool_ledger WHERE currency='money' AND created_at>=:t AND NOT ${NEUTRAL} GROUP BY reason`, { t: now() - sinceSec });
  let faucet = 0, sink = 0; const by = [];
  for (const r of rows) { const p = Number(r.pos) || 0, n = Number(r.neg) || 0; faucet += p; sink += n; by.push({ reason: String(r.reason), faucet: p, sink: n }); }
  by.sort((a, b) => (b.faucet + b.sink) - (a.faucet + a.sink));
  return { faucet, sink, net: faucet - sink, ratio: faucet / Math.max(1, sink), top: by.slice(0, 8) };
}
export async function moneySupply() {
  const r = await get('SELECT COUNT(*) n,COALESCE(SUM(money),0) m,COALESCE(SUM(bank),0) b,COALESCE(SUM(diamonds),0) d FROM users');
  return { users: Number(r?.n) || 0, money: Number(r?.m) || 0, bank: Number(r?.b) || 0, diamonds: Number(r?.d) || 0 };
}
let _factor = { v: 1, at: 0 };
/** ضریب ۰٫۲۵..۱ برای پاداش‌های پولیِ تازه‌ساز. فقط وقتی «محافظ تورم» روشن و حد رد شده باشد کمتر از ۱ است. */
export async function rewardFactor() {
  const cfg = await econ(); if (!cfg.inflation_guard) return 1;
  if (now() - _factor.at < 300) return _factor.v;
  let v = 1;
  try { const f = await economyFlow(86400); if (f.faucet >= cfg.inflation_min_volume && f.ratio > cfg.inflation_ratio) v = Math.max(0.25, Math.round(cfg.inflation_ratio / f.ratio * 100) / 100); } catch { v = 1; }
  _factor = { v, at: now() }; return v;
}
export const resetFactorCache = () => { _factor = { v: 1, at: 0 }; };

// ── هشدار ناهنجاری ──
const claimOnce = async (k, ttl) => (await all("INSERT INTO kv(k,v,until) VALUES(:k,'1',:u) ON CONFLICT(k) DO NOTHING RETURNING k", { k, u: now() + ttl })).length === 1;
/** فهرست هشدارهای تازه (هر مورد در روز فقط یک‌بار). خروجی: آرایهٔ رشته. */
export async function anomalyScan() {
  const cfg = await econ(), out = [], day = tehranDay();
  if (cfg.anomaly_user_daily > 0) {
    const rows = await all(`SELECT user_id,SUM(delta) pos FROM pool_ledger WHERE currency='money' AND delta>0 AND NOT ${NEUTRAL} AND created_at>=:t
      GROUP BY user_id HAVING SUM(delta)>:lim ORDER BY pos DESC LIMIT 10`, { t: now() - 86400, lim: cfg.anomaly_user_daily });
    for (const r of rows) if (await claimOnce(`econ:alert:money:${day}:${r.user_id}`, 259200))
      out.push(`🚨 درآمد غیرعادی: کاربر <code>${r.user_id}</code> در ۲۴ ساعت گذشته ${Number(r.pos).toLocaleString('en-US')} پول از منبع‌های بازی گرفته (حد: ${cfg.anomaly_user_daily.toLocaleString('en-US')}).`);
  }
  if (cfg.anomaly_level_jump > 0) {
    const rows = await all("SELECT k,v FROM kv WHERE k LIKE 'lvlg:%' AND k LIKE :s", { s: `%:${day}` });
    for (const r of rows) {
      const uid = String(r.k).split(':')[1];
      if (Number(r.v) >= cfg.anomaly_level_jump && await claimOnce(`econ:alert:level:${day}:${uid}`, 259200))
        out.push(`🚨 جهش سطح: کاربر <code>${uid}</code> امروز ${r.v} سطح بالا رفته (حد: ${cfg.anomaly_level_jump}).`);
    }
  }
  try {
    const f = await economyFlow(86400);
    if (f.faucet >= cfg.inflation_min_volume && f.ratio > cfg.inflation_ratio && await claimOnce(`econ:alert:ratio:${day}`, 259200))
      out.push(`📈 نسبت منبع/مصرف پول در ۲۴ ساعت ${f.ratio.toFixed(1)} است (منبع ${f.faucet.toLocaleString('en-US')} · مصرف ${f.sink.toLocaleString('en-US')}؛ حد ${cfg.inflation_ratio}).${cfg.inflation_guard ? ' محافظ تورم فعال است.' : ' محافظ تورم خاموش است.'}`);
  } catch { /* آمار در دسترس نیست */ }
  return out;
}

// ── شبیه‌ساز (فرمول‌های همین بازی) ──
// فرض‌ها صریح و قابل‌ویرایش‌اند؛ پیش‌بینی نیست، فقط نشان می‌دهد بیشینهٔ پولِ ساخته‌شده منطقی و محدود است.
export const PROFILES = Object.freeze({
  lazy:   { label: 'کم‌فعال', activeFrac: 0.35, works: 4,  games: 3,  missions: 4,  saqi: 150 },
  normal: { label: 'عادی',    activeFrac: 0.70, works: 12, games: 10, missions: 10, saqi: 400 },
  active: { label: 'فعال',    activeFrac: 0.95, works: 24, games: 25, missions: 25, saqi: 900 }
});
/**
 * شبیه‌سازی روز‌به‌روز: XP با سقف‌های روزانه و منحنی واقعی، پاداش سطح، مأموریت (با سقف الماس)، «کار» (۱۵..۴۰ + قدرت)،
 * پاداش روزانه، سود بانک با سقف. مصرف (sink) = ۳۰٪ درآمد فعالیتی (ارتقا/غذا/ساخت) به‌عنوان فرض ثابت.
 */
export function simulate(profile, cfg = DEFAULTS, days = 30, rate = 0.005) {
  const p = typeof profile === 'string' ? PROFILES[profile] : profile;
  const curve = scaledLevelXp(cfg.level_xp_scale);
  const capTot = cfg.xp_daily_cap;
  let xp = 0, level = 1, wallet = 20, bank = 0, earned = 0, spent = 0, diamonds = 0, levelMoney = 0, interest = 0, power = 1;
  const perDayMax = { money: 0, xp: 0 };
  for (let day = 1; day <= days; day++) {
    const active = Math.floor(day * p.activeFrac) > Math.floor((day - 1) * p.activeFrac); // روز غیرفعال: فقط سود بانک
    if (day > 1) { const i = bankInterestPure(bank, 1, rate, cfg.bank_interest_cap); bank += i; interest += i; }
    if (!active) continue;
    let dayMoney = 0, dayXp = 0;
    const works = Math.min(p.works, Math.floor(86400 / cfg.work_cooldown));
    for (let i = 0; i < works; i++) { dayMoney += Math.round((27.5 + 2 * power) * cfg.work_reward_mult); dayXp += 3; }
    dayMoney += 20 + Math.min(6, day % 7) * 2; dayXp += 5;              // روزانه
    const ms = Math.min(30, p.missions);
    dayMoney += 20 * ms; dayXp += 5 * ms; diamonds += Math.min(ms, cfg.mission_diamond_cap);
    dayXp += p.games * 2; dayMoney += p.games * 4;                        // نتیجهٔ بازی (برد/باخت ≈ خنثی + جایزهٔ کوچک)
    dayMoney += p.saqi * (1 + 0.05 * (power - 1));                        // درآمد غیرفعال ساقی
    // XP با سقف روزانه
    let gained = Math.round(dayXp * cfg.xp_mult); if (capTot) gained = Math.min(gained, capTot);
    xp += gained; perDayMax.xp = Math.max(perDayMax.xp, gained);
    // سطح و پاداش
    const before = level; while (level < 100 && xp >= curve[level]) level++;
    if (level > before) { const r = cfgBundle(before, level, cfg); dayMoney += r.money; diamonds += r.diamonds; levelMoney += r.money; }
    perDayMax.money = Math.max(perDayMax.money, dayMoney);
    earned += dayMoney; const sink = Math.round(dayMoney * 0.3); spent += sink; wallet += dayMoney - sink;
    if (power < 15 && day % 4 === 0) power++;
    // سپردن نیمی از کیف به بانک (رفتار محتاط)
    const dep = Math.floor(wallet * 0.5); wallet -= dep; bank += dep;
  }
  return { label: p.label, days, level, xp, money: wallet, bank, net_worth: wallet + bank, earned, spent, diamonds, level_money: levelMoney, interest, max_day_money: perDayMax.money, max_day_xp: perDayMax.xp };
}
function cfgBundle(a, b, cfg) { return cfg.level_rewards_on ? levelRewardBundle(a, b, { moneyMult: cfg.level_money_mult, milestones: !!cfg.level_milestones_on }) : { money: 0, diamonds: 0, tickets: 0, chests: 0 }; }
export const simulateAll = (cfg = DEFAULTS, days = 30) => Object.fromEntries(Object.keys(PROFILES).map(k => [k, simulate(k, cfg, days)]));
