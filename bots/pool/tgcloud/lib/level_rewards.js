/**
 * جایزهٔ ارتقای سطح، پیام ارتقا، نقشهٔ سطح‌ها و پنل «اقتصاد» ساقی‌پول
 * (مرجع Python: core.get_level_up_reward_bundle، retention.level_up_message، economy_live.py، saqi.py).
 *
 * اصل‌ها:
 * - جایزه به «سطحِ پرداخت‌شده» گره خورده است نه به مسیر ارتقا: کلید kv `lvlpaid:<uid>` بالاترین سطحی را نگه می‌دارد که جایزه‌اش
 *   داده شده. هر مسیری که سطح را بالا ببرد (recordActivity، مأموریت، دستور مالک) با settleLevelRewards بازه (قبلی، فعلی] را
 *   با یک compare-and-set بر می‌دارد؛ فقط یک درخواست برنده می‌شود ⇒ پاداش دقیقاً یک‌بار. اگر پرداخت شکست بخورد نشانه برمی‌گردد.
 * - کاربری که هنوز نشانه ندارد «سطح فعلی» را می‌گیرد (پاداش عقب‌افتاده به حساب‌های قدیمی داده نمی‌شود تا تورم ناگهانی نشود).
 * - callback: lv:<uid>:<act>[:x[:y]] — فقط صاحب پنل؛ بخش‌های مالک فقط برای مالک/مدیر.
 */
import { all, get, run, now, tehranDay, esc, btn, kb, panel, send, ownerId } from './kit.js';
import { grantBundle } from './economy.js';
import {
  MAX_LEVEL, LEVEL_XP, FEATURE_REGISTRY, FEATURE_LABELS, FEATURE_GUIDE, PET_CAPS, levelRewardBundle, levelRewardFor, newlyUnlocked, nextUnlocks, scaledLevelXp,
  getLevelOverrides, XP_DAILY_CAP_DEFAULT
} from './progression_rules.js';
import {
  econ, PARAMS, DEFAULTS, setParam, stepParam, resetEconomy, setFeatureLevel, rewardFactor, xpToday, dayKey, dailyUsed, bankRate, bankInterestPure,
  economyFlow, moneySupply, simulateAll, anomalyScan, ensureLedgerIndex, resetFactorCache
} from './economy_live.js';

const fa = n => Number(n || 0).toLocaleString('en-US');
const markerKey = uid => `lvlpaid:${Number(uid)}`;

// ── گزارش خطا به مالک (هر روز هر نوع خطا فقط یک‌بار) ──
async function reportOnce(tag, err) {
  try {
    const k = `econ:err:${tag}:${tehranDay()}`;
    const r = await all("INSERT INTO kv(k,v,until) VALUES(:k,'1',:u) ON CONFLICT(k) DO NOTHING RETURNING k", { k, u: now() + 259200 });
    if (r.length && ownerId()) await send(ownerId(), `⚠️ خطای سیستم سطح/اقتصاد (${esc(tag)}): <code>${esc(String(err?.message || err)).slice(0, 300)}</code>`);
  } catch { /* گزارش هم شکست خورد؛ چیزی برای انجام نیست */ }
}

// ── نشانهٔ سطح پرداخت‌شده + تسویهٔ اتمیک ──
export async function ensureLevelMarker(uid) {
  await run('INSERT INTO kv(k,v,until) SELECT :k,CAST(level AS TEXT),0 FROM users WHERE id=:i ON CONFLICT(k) DO NOTHING', { k: markerKey(uid), i: Number(uid) });
}
let _notifier = null;
/** pool_main یک‌بار ثبت می‌کند: setLevelUpNotifier(sendLevelUpNotice). فراخوانی بعد از هر ارتقای تسویه‌شده. */
export const setLevelUpNotifier = fn => { _notifier = typeof fn === 'function' ? fn : null; };

export async function settleLevelRewards(uid, { level = null, notify = true } = {}) {
  uid = Number(uid); if (!Number.isSafeInteger(uid) || uid <= 0) return null;
  const m = await get('SELECT v FROM kv WHERE k=:k', { k: markerKey(uid) });
  if (!m) { await ensureLevelMarker(uid); return null; }
  const paid = Math.max(1, Math.trunc(Number(m.v)) || 1);
  let to = level == null ? null : Math.trunc(Number(level));
  if (to == null || !(to > paid)) { if (to != null && to <= paid) return null; const u = await get('SELECT level FROM users WHERE id=:i', { i: uid }); if (!u) return null; to = Math.trunc(Number(u.level)) || 1; }
  to = Math.min(MAX_LEVEL, to); if (to <= paid) return null;
  // claim یکتا: فقط یک درخواست می‌تواند نشانه را از paid به to ببرد
  const claim = await all('UPDATE kv SET v=:n WHERE k=:k AND CAST(v AS INTEGER)=:o RETURNING k', { n: String(to), k: markerKey(uid), o: paid });
  if (!claim.length) return null;
  let cfg, bundle = { money: 0, diamonds: 0, tickets: 0, chests: 0 }, applied = false;
  try {
    cfg = await econ();
    if (cfg.level_rewards_on) {
      const mult = cfg.level_money_mult * await rewardFactor();
      bundle = levelRewardBundle(paid, to, { moneyMult: mult, milestones: !!cfg.level_milestones_on });
      const g = await grantBundle(uid, bundle, `level_reward:${paid}-${to}`);
      if (!g.ok && g.code === 'missing') bundle = { money: 0, diamonds: 0, tickets: 0, chests: 0 };
      else applied = true;
    }
    if (bundle.diamonds) await run("INSERT INTO kv(k,v,until) VALUES(:k,:n,0) ON CONFLICT(k) DO UPDATE SET v=CAST(CAST(kv.v AS INTEGER)+:n AS TEXT)", { k: `activity:${uid}:diamonds_earned`, n: String(bundle.diamonds) });
    await run("INSERT INTO kv(k,v,until) VALUES(:k,:n,:u) ON CONFLICT(k) DO UPDATE SET v=CAST(CAST(kv.v AS INTEGER)+:g AS TEXT)", { k: dayKey('lvlg', uid), n: String(to - paid), g: to - paid, u: now() + 259200 });
  } catch (e) {
    // پرداخت ناقص: نشانه را برگردان تا تسویهٔ بعدی دوباره تلاش کند (قبل از هر ledger/UPDATE موفق خطا داده است یا grant اتمیک بوده)
    if (!applied) await run('UPDATE kv SET v=:o WHERE k=:k AND CAST(v AS INTEGER)=:n', { o: String(paid), k: markerKey(uid), n: to });
    await reportOnce('level_reward', e); return null;
  }
  const res = { uid, from: paid, to, bundle, applied, unlocked: newlyUnlocked(paid, to) };
  if (notify && _notifier) { try { await _notifier(uid, res); } catch (e) { await reportOnce('level_notice', e); } }
  return res;
}

// ── پیام ارتقا ──
const rewardLine = b => [b.money ? `💰 +${fa(b.money)} پول` : '', b.diamonds ? `💎 +${b.diamonds} الماس` : '', b.tickets ? `🎟 +${b.tickets} بلیت` : '', b.chests ? `📦 +${b.chests} صندوق` : ''].filter(Boolean).join(' · ');
export async function levelUpNotice(uid, res) {
  const u = await get('SELECT name,level FROM users WHERE id=:i', { i: Number(uid) });
  const name = esc(u?.name || 'رفیق'), { from, to, bundle } = res;
  const lines = [`🎉 <b>تبریک ${name}!</b>`, '', `⭐ از سطح <code>${from}</code> به <b>سطح ${to}</b> رسیدی!`];
  const rl = rewardLine(bundle);
  if (rl) lines.push('', `🎁 <b>پاداش ارتقا:</b> ${rl}`);
  else if (!res.applied) lines.push('', 'ℹ️ پاداش ارتقا فعلاً توسط مدیریت خاموش است.');
  const un = res.unlocked || [], pets = Object.entries(PET_CAPS).filter(([r]) => from < Number(r) && Number(r) <= to);
  if (un.length || pets.length) {
    lines.push('', '🔓 <b>قابلیت‌های تازه بازشده:</b>');
    for (const x of un.slice(0, 8)) {
      const g = FEATURE_GUIDE[x.key] || {};
      lines.push('', `🎁 <b>سطح ${x.level} — ${esc(FEATURE_LABELS[x.key] || x.key)}</b>`, `  🎮 دستور: <code>${esc(g.command || 'از منو')}</code> · 📍 ${esc(g.location || 'منوی اصلی')}`, `  💡 ${esc(g.description || 'این قابلیت از حالا فعال است.')}`);
    }
    if (un.length > 8) lines.push('', `… و ${un.length - 8} قابلیت دیگر (جزئیات: «سطوح»)`);
    for (const [r, label] of pets.slice(0, 4)) lines.push('', `🐾 <b>سطح ${r}</b> — ${esc(label)}`);
  } else {
    const nx = nextUnlocks({ level: to }, 1)[0];
    if (nx) lines.push('', `🎯 <b>قابلیت بعدی:</b> سطح ${nx.level} — ${esc(nx.label)}`);
  }
  const page = Math.floor((to - 1) / 10);
  return { text: lines.join('\n'), keyboard: kb([btn('⭐ پیشرفت من', `lv:${uid}:prog`, 'success'), btn('🗺 نقشهٔ سطح‌ها', `lv:${uid}:map:${page}`)], [btn('🏠 منو', `q:${uid}:menu`, '')]) };
}
/** ارسال پیام ارتقا به پیوی بازیکن (خطای تلگرام قورت داده نمی‌شود: نتیجه برگردانده می‌شود). */
export async function sendLevelUpNotice(uid, res) {
  const n = await levelUpNotice(uid, res); return send(Number(uid), n.text, n.keyboard);
}

// ── نمایش‌ها ──
const bar = pct => '🟩'.repeat(Math.round(pct / 10)) + '⬜'.repeat(10 - Math.round(pct / 10));
const back = uid => [btn('⭐ پیشرفت', `lv:${uid}:prog`), btn('🏠 منو', `q:${uid}:menu`, '')];
const isAdminUid = async uid => {
  if (Number(uid) === Number(ownerId())) return true;
  try { const r = await get('SELECT value FROM settings WHERE key=:k', { k: 'pool_owner:admins' }); const x = JSON.parse(r?.value || '[]'); return Array.isArray(x) && x.map(Number).includes(Number(uid)); } catch { return false; }
};
const rewardText = r => [`💰 ${fa(r.money)}`, r.diamonds ? `💎 ${r.diamonds}` : '', r.tickets ? `🎟 ${r.tickets}` : '', r.chests ? `📦 ${r.chests}` : ''].filter(Boolean).join(' ');

/** نقشهٔ سطح‌ها: ۱۰ سطح در هر صفحه با XP لازم، جایزه و قابلیت‌های بازشونده. */
export async function levelMapView(uid, page = 0) {
  const cfg = await econ(), curve = scaledLevelXp(cfg.level_xp_scale);
  const u = await get('SELECT level,xp FROM users WHERE id=:i', { i: Number(uid) }), level = Math.max(1, Number(u?.level) || 1);
  const pg = Math.max(0, Math.min(9, Math.trunc(Number(page)) || 0)), a = pg * 10 + 1, b = a + 9;
  const lines = [`🏅 سطح تو: <b>${level}</b> · هر سطح با XP کل باز می‌شود. جایزه‌ها یک‌بار و خودکار پرداخت می‌شوند.`, ''];
  for (let L = a; L <= b; L++) {
    const r = levelRewardFor(L), us = newlyUnlocked(L - 1, L).map(x => FEATURE_LABELS[x.key] || x.key);
    const mark = L < level ? '✅' : L === level ? '📍' : '🔒';
    lines.push(`${mark} <b>سطح ${L}</b> — ${fa(curve[L - 1])} XP`, `   🎁 ${rewardText(cfg.level_rewards_on ? { ...r, money: Math.round(r.money * cfg.level_money_mult), ...(cfg.level_milestones_on ? {} : { tickets: 0, chests: 0 }) } : { money: 0 })}${us.length ? `\n   🔓 ${us.join('، ')}` : ''}`);
  }
  const nav = [];
  if (pg > 0) nav.push(btn('◀️ قبلی', `lv:${uid}:map:${pg - 1}`));
  nav.push(btn(`${a}–${b}`, `lv:${uid}:map:${pg}`, ''));
  if (pg < 9) nav.push(btn('بعدی ▶️', `lv:${uid}:map:${pg + 1}`));
  return [panel('🗺 نقشهٔ سطح‌ها', lines, 'دکمه‌های پایین فقط صفحه را عوض می‌کنند؛ چیزی خرج نمی‌شود.'), kb(nav, [btn('📍 سطح من', `lv:${uid}:map:${Math.floor((level - 1) / 10)}`), ...back(uid)])];
}

/** پنل اقتصاد: شفاف برای بازیکن؛ دکمهٔ تنظیمات فقط برای مالک/مدیر در پیوی. */
export async function economyView(uid, name = 'بازیکن', { admin = false } = {}) {
  const [cfg, rate] = [await econ(), await bankRate()];
  const u = await get('SELECT money,bank,diamonds,tickets,level FROM users WHERE id=:i', { i: Number(uid) });
  if (!u) return [panel('📈 اقتصاد', ['هنوز پروفایلی ساخته نشده است.']), kb([btn('🏠 منو', `q:${uid}:menu`, '')])];
  const xpUsed = await xpToday(uid), mDia = await dailyUsed(dayKey('mdia', uid)), mTk = await dailyUsed(dayKey('mtk', uid));
  const perDay = bankInterestPure(u.bank, 1, rate, cfg.bank_interest_cap);
  const L = [
    `💵 کیف: <b>${fa(u.money)}</b> · 🏦 بانک: <b>${fa(u.bank)}</b> · 💎 ${fa(u.diamonds)} · 🎟 ${fa(u.tickets)}`, '',
    `⭐ XP امروز: <b>${fa(xpUsed)}${cfg.xp_daily_cap ? ' / ' + fa(cfg.xp_daily_cap) : ''}</b>${cfg.xp_daily_cap ? '' : ' (بدون سقف)'}`,
    `🎯 الماس مأموریت امروز: ${mDia}/${cfg.mission_diamond_cap} · بلیت: ${mTk}/${cfg.mission_ticket_cap}`, '',
    `🏦 سود بانک: روزانه ${(rate * 100).toFixed(2)}٪${cfg.bank_interest_cap ? ` فقط روی ${fa(cfg.bank_interest_cap)} اول سپرده (بیشینهٔ سود روز ≈ ${fa(bankInterestPure(cfg.bank_interest_cap, 1, rate, cfg.bank_interest_cap))})` : ''}`,
    `   سود تقریبی امروز تو: ${fa(perDay)}${cfg.bank_deposit_cap ? ` · سقف سپرده: ${fa(cfg.bank_deposit_cap)}` : ''}`, '',
    '🧱 قوانین: XP هر روز و هر منبع سقف دارد؛ جایزهٔ هر سطح فقط یک‌بار پرداخت می‌شود؛ انتقال بین بازیکن‌ها XP نمی‌دهد جز تا سقف کوچک روزانه.',
    cfg.inflation_guard ? `🛡 محافظ تورم فعال است (ضریب فعلی پاداش‌های تازه: ×${await rewardFactor()}).` : ''
  ];
  const rows = [[btn('🗺 نقشهٔ سطح‌ها', `lv:${uid}:map:${Math.floor((u.level - 1) / 10)}`), btn('⭐ پیشرفت', `lv:${uid}:prog`)]];
  if (admin) rows.push([btn('⚙️ تنظیمات اقتصاد (مالک)', `lv:${uid}:set:0`, 'primary')]);
  rows.push([btn('🏠 منو', `q:${uid}:menu`, '')]);
  return [panel(`📈 اقتصاد ${esc(name)}`, L, 'این صفحه فقط نمایش است و چیزی تغییر نمی‌دهد.'), kb(...rows)];
}

const PAGE = 6, KEYS = Object.keys(PARAMS);
async function settingsView(uid, page = 0) {
  const cfg = await econ(true), pg = Math.max(0, Math.min(Math.ceil(KEYS.length / PAGE) - 1, Math.trunc(Number(page)) || 0));
  const ks = KEYS.slice(pg * PAGE, pg * PAGE + PAGE);
  const lines = ks.map(k => `${PARAMS[k][4]}\n   ← <b>${cfg[k]}</b>${cfg[k] !== DEFAULTS[k] ? ` (پیش‌فرض ${DEFAULTS[k]})` : ''}`);
  const rows = ks.map(k => [btn(`➖ ${PARAMS[k][4].replace(/^\S+\s/, '').slice(0, 18)}`, `lv:${uid}:st:${k}:d:${pg}`, 'danger'), btn('➕', `lv:${uid}:st:${k}:u:${pg}`, 'success')]);
  const nav = [];
  if (pg > 0) nav.push(btn('◀️', `lv:${uid}:set:${pg - 1}`)); nav.push(btn(`${pg + 1}/${Math.ceil(KEYS.length / PAGE)}`, `lv:${uid}:set:${pg}`, ''));
  if ((pg + 1) * PAGE < KEYS.length) nav.push(btn('▶️', `lv:${uid}:set:${pg + 1}`));
  return [panel('⚙️ تنظیمات اقتصاد', lines, 'هر ➖/➕ مقدار همان خط را یک گام عوض می‌کند و فوراً ذخیره می‌شود. تغییر تنظیمات موجودی هیچ بازیکنی را عوض نمی‌کند.'),
    kb(...rows, nav, [btn('📊 آمار و شبیه‌ساز', `lv:${uid}:flow`), btn('🔐 قفل سطح قابلیت‌ها', `lv:${uid}:lks:0`)], [btn('♻️ بازگشت به پیش‌فرض', `lv:${uid}:rst`, 'danger'), btn('↩️ اقتصاد', `lv:${uid}:eco`, '')])];
}
async function flowView(uid) {
  const cfg = await econ(true); let flow = null, sup = null;
  try { flow = await economyFlow(86400); sup = await moneySupply(); } catch { /* آمار در دسترس نیست */ }
  const L = [];
  if (flow && sup) L.push(`💰 پول در گردش: ${fa(sup.money)} · 🏦 بانک: ${fa(sup.bank)} · 💎 ${fa(sup.diamonds)} · 👥 ${fa(sup.users)} کاربر`,
    `📥 منبع پول ۲۴ساعته: <b>${fa(flow.faucet)}</b> · 📤 مصرف: <b>${fa(flow.sink)}</b> · خالص: ${flow.net >= 0 ? '+' : ''}${fa(flow.net)} (نسبت ${flow.ratio.toFixed(1)})`,
    ...flow.top.slice(0, 5).map(x => `   • ${esc(x.reason)}: +${fa(x.faucet)} / −${fa(x.sink)}`));
  const sims = simulateAll(cfg, 30), ratef = await bankRate();
  L.push('', '🧪 شبیهسازی ۳۰ روزه با تنظیمات فعلی (فرض‌های ثابت؛ پیش‌بینی نیست):');
  for (const s of Object.values(sims)) L.push(`   ${s.label}: سطح ${s.level} · دارایی ${fa(s.net_worth)} · درآمد کل ${fa(s.earned)} · سود بانک ${fa(s.interest)} · الماس ${s.diamonds}`);
  L.push(`   (نرخ بانک ${(ratef * 100).toFixed(2)}٪)`);
  return [panel('📊 آمار اقتصاد', L), kb([btn('↩️ تنظیمات', `lv:${uid}:set:0`, '')])];
}
async function locksView(uid, page = 0) {
  const cfg = await econ(true), keys = Object.keys(FEATURE_REGISTRY), PG = 8, pg = Math.max(0, Math.min(Math.ceil(keys.length / PG) - 1, Math.trunc(Number(page)) || 0));
  const ov = getLevelOverrides(), ks = keys.slice(pg * PG, pg * PG + PG);
  const lines = ks.map(k => `${FEATURE_LABELS[k] || k}: سطح <b>${cfg.locks[k] ?? FEATURE_REGISTRY[k].level}</b>${cfg.locks[k] ? ` (پیش‌فرض ${FEATURE_REGISTRY[k].level})` : ''}`);
  const rows = ks.map(k => [btn(`➖ ${(FEATURE_LABELS[k] || k).slice(0, 16)}`, `lv:${uid}:lkm:${k}:${pg}`, 'danger'), btn('➕', `lv:${uid}:lkp:${k}:${pg}`, 'success'), btn('↺', `lv:${uid}:lkr:${k}:${pg}`, '')]);
  const nav = []; if (pg > 0) nav.push(btn('◀️', `lv:${uid}:lks:${pg - 1}`)); if ((pg + 1) * PG < keys.length) nav.push(btn('▶️', `lv:${uid}:lks:${pg + 1}`));
  void ov;
  return [panel('🔐 قفل سطح قابلیت‌ها', lines, '➖/➕ حداقل سطح آن قابلیت را عوض می‌کند و ↺ به پیش‌فرض برمی‌گرداند. روی همهٔ بخش‌هایی که از featureGate استفاده می‌کنند اثر دارد (تا ۲۰ ثانیه تأخیر). این‌جا قفل روشن/خاموش بخش‌ها نیست؛ آن در «قفل قابلیت‌ها»ی پنل مالک است.'),
    kb(...rows, nav, [btn('↩️ تنظیمات', `lv:${uid}:set:0`, '')])];
}

// ── رابط ماژول ──
export const levelsWords = ['اقتصاد', 'سطوح', 'نقشه سطح', 'نقشهٔ سطح', 'پاداش سطح'];
export const levelsMatch = (word, w) => levelsWords.includes(word) || /^قفل سطح\s/.test(word) || w === 'اقتصاد';
export async function levelsCommand({ uid, name = 'بازیکن', chatType = 'private', word = '' } = {}) {
  const priv = chatType === 'private';
  if (/^قفل سطح\s/.test(word)) {
    if (!(await isAdminUid(uid)) || !priv) return [panel('🔒 دسترسی', ['این دستور فقط برای مالک و فقط در پیوی است.']), null];
    const [, , key, val] = word.split(/\s+/);
    try {
      if (!FEATURE_REGISTRY[key]) throw new Error('کلید قابلیت نامعتبر است. نمونه: قفل سطح bank 5');
      if (val === 'پاک' || val === 'reset') await setFeatureLevel(key, FEATURE_REGISTRY[key].level); else await setFeatureLevel(key, Number(val));
      return [panel('🔐 قفل سطح', [`${FEATURE_LABELS[key]}: سطح ${(await econ(true)).locks[key] ?? FEATURE_REGISTRY[key].level}`]), null];
    } catch (e) { return [panel('🔐 قفل سطح', [esc(e.message || e), `کلیدها: ${Object.keys(FEATURE_REGISTRY).join('، ')}`]), null]; }
  }
  if (word === 'اقتصاد') return economyView(uid, name, { admin: priv && await isAdminUid(uid) });
  const u = await get('SELECT level FROM users WHERE id=:i', { i: Number(uid) });
  return levelMapView(uid, Math.floor(((Number(u?.level) || 1) - 1) / 10));
}
export async function levelsCallback(q) {
  const [kind, owner, act, x, y, z] = String(q.data || '').split(':'); if (kind !== 'lv') return { handled: false };
  const uid = q.from.id; if (Number(owner) !== uid) return { handled: true, message: 'این پنل برای تو نیست.', alert: true };
  const ownerSection = ['set', 'st', 'rst', 'rsty', 'flow', 'lks', 'lkm', 'lkp', 'lkr'].includes(act);
  if (ownerSection && !(await isAdminUid(uid))) return { handled: true, message: 'این بخش فقط برای مالک است.', alert: true };
  const out = (v, message = '') => ({ handled: true, message, text: v[0], keyboard: v[1] });
  try {
    switch (act) {
      case 'prog': return out(await (_progressView || fallbackProgress)(uid, q.from.first_name || 'بازیکن'));
      case 'map': return out(await levelMapView(uid, Number(x)));
      case 'eco': return out(await economyView(uid, q.from.first_name || 'بازیکن', { admin: await isAdminUid(uid) && q.message?.chat?.type === 'private' }));
      case 'set': return out(await settingsView(uid, Number(x)));
      case 'st': { if (!(x in PARAMS)) return { handled: true, message: 'پارامتر نامعتبر است.', alert: true }; const v = await stepParam(x, y === 'u' ? 1 : -1); resetFactorCache(); return out(await settingsView(uid, Number(z)), `ذخیره شد: ${v}`); }
      case 'flow': return out(await flowView(uid));
      case 'rst': return out([panel('♻️ بازگشت به پیش‌فرض', ['همهٔ تنظیمات اقتصاد و سطح قابلیت‌ها به پیش‌فرض برمی‌گردد. موجودی بازیکن‌ها تغییر نمی‌کند.', 'مطمئنی؟']), kb([btn('✅ بله، برگردان', `lv:${uid}:rsty`, 'danger'), btn('❌ نه', `lv:${uid}:set:0`, '')])]);
      case 'rsty': await resetEconomy(); resetFactorCache(); return out(await settingsView(uid, 0), 'برگشت به پیش‌فرض.');
      case 'lks': return out(await locksView(uid, Number(x)));
      case 'lkm': case 'lkp': case 'lkr': {
        if (!FEATURE_REGISTRY[x]) return { handled: true, message: 'قابلیت نامعتبر است.', alert: true };
        const cur = (await econ(true)).locks[x] ?? FEATURE_REGISTRY[x].level;
        await setFeatureLevel(x, act === 'lkr' ? FEATURE_REGISTRY[x].level : Math.max(1, Math.min(MAX_LEVEL, cur + (act === 'lkp' ? 1 : -1))));
        return out(await locksView(uid, Number(y)), 'ذخیره شد.');
      }
      default: return { handled: false };
    }
  } catch (e) { await reportOnce('levels_cb', e); return { handled: true, message: 'خطا؛ دوباره امتحان کن.', alert: true }; }
}
// progression.js این ماژول را import می‌کند؛ برای پرهیز از چرخهٔ import، progressView را همان‌جا ثبت می‌کند.
let _progressView = null;
export const registerProgressView = fn => { _progressView = fn; };
const fallbackProgress = async uid => [panel('⭐ پیشرفت', ['در دسترس نیست.']), kb([btn('🏠 منو', `q:${uid}:menu`, '')])];

// ── تیک دقیقه‌ای: هشدار ناهنجاری و سنجش تورم (هر ۱۰ دقیقه) ──
export async function levelsTick(sendFn = send) {
  try {
    await econ(); // سطح‌های تغییر‌یافتهٔ مالک در این isolate هم اعمال شود
    const slot = Math.floor(now() / 600);
    const got = await all("INSERT INTO kv(k,v,until) VALUES(:k,'1',:u) ON CONFLICT(k) DO NOTHING RETURNING k", { k: `econ:tick:${slot}`, u: now() + 1800 });
    if (!got.length) return;
    await ensureLedgerIndex();
    const alerts = await anomalyScan();
    for (const a of alerts) if (ownerId()) await sendFn(ownerId(), a);
  } catch (e) { await reportOnce('tick', e); }
}
