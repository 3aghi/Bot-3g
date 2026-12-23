// هستهٔ ممبرگیر (پورت member13_db/core/levels): کاربر، 💎، سطح، شرایط ورود، آگهی و پاداش.
import { all, get, run, now, esc, btn, kb, panel as kpanel, send, edit, answer, tg, setTextFix, getS, putS, flag as kflag, kvGet, kvSet, kvDel, botUsername, ownerId, randomChars, planTier } from './kit.js';
import { GJ_URL, GJ_SECRET, FACTORY_BOT_ID } from '../config.js';
import { fetch } from 'sdk';
import { loggedIn } from './account.js';
export { all, get, run, now, esc, send, edit, answer, tg, getS, putS, kvGet, kvSet, kvDel, botUsername, ownerId };

export const EPS = 1e-9;

// ── ارز ربات (مثل پایتون: مالک انتخاب می‌کند)؛ متن‌ها با 💎 نوشته شده‌اند و موقع ارسال «نام + ایموجی» می‌شوند ──
export const CURRENCIES = [['💎', 'الماس'], ['🦄', 'یونی'], ['🪙', 'سکه'], ['⚡', 'انرژی'], ['💵', 'دلار']];
export const currency = async () => { const v = await getS('currency', '💎'); return CURRENCIES.find(c => c[0] === v) || CURRENCIES[0]; };
export function curText(s, [ic, nm] = CURRENCIES[0]) {
  if (typeof s !== 'string' || !/💎|الماس/.test(s)) return s;
  const I = '\u0001'; // جای ایموجی تا دوباره پردازش نشود
  let out = s
    // «💎 موجودی: <b>۵</b>» ← نام ارز بعد از عدد
    .replace(/^((?:<b>)?)💎 ((?:(?!الماس)[^\n<\d]){0,30}<b>[+\-]?\d[\d.,]*)(<\/b>)(?!\s*(?:💎|الماس))/gm, (_, b, mid, end) => `${b}${I} ${mid}${end} ${nm}`)
    .replace(/(?:الماس[ \u00a0]*)?💎(?:[ \u00a0]*الماس)?/g, (m, at, all) => {
      const before = all.slice(0, at), after = all.slice(at + m.length);
      // ایموجیِ سرِ تیتر یا دکمه فقط آیکون می‌ماند
      if (m === '💎' && /(^|\n)(<b>)?$/.test(before) && /^ (?!<b>[+\-]?\d|\d|چیست|پول )/.test(after)) return I;
      return `${/[\d>)]$/.test(before) && !/(^|\n)<b>$/.test(before) ? ' ' : ''}${nm} ${I}`;
    });
  if (nm !== 'الماس') out = out.replace(/الماس/g, nm);
  return out.replaceAll(I, ic);
}
setTextFix(async p => {
  const texts = [p.text, p.caption, ...(p.reply_markup?.inline_keyboard || []).flat().map(b => b.text)];
  if (!texts.some(t => typeof t === 'string' && /💎|الماس/.test(t))) return p;
  const cur = await currency(), out = { ...p };
  if (p.text !== undefined) out.text = curText(p.text, cur);
  if (p.caption !== undefined) out.caption = curText(p.caption, cur);
  if (p.reply_markup?.inline_keyboard) out.reply_markup = { ...p.reply_markup, inline_keyboard: p.reply_markup.inline_keyboard.map(r => r.map(b => ({ ...b, text: curText(b.text, cur) }))) };
  return out;
});
export const money = x => { const s = Number(x).toFixed(4).replace(/0+$/, '').replace(/\.$/, ''); return s || '0'; };
export const B = (t, d, s = 'primary', url) => btn(t, d, s, url);
export const K = kb;
export const P = (title, ...lines) => { const l = lines[lines.length - 1]; const hint = l && typeof l === 'object' ? (lines.pop(), l.hint || null) : null; return kpanel(title, lines, hint); };
export const HOME = () => B('🏠 منو', 'home', 'danger');
export const BACKB = (d = 'home', t = '🔙 بازگشت') => K([B(t, d, 'danger')]);
export const bar = (d, t, w = 10) => { t = Math.max(+t, 1); const n = Math.round(w * Math.min(d, t) / t); return '▰'.repeat(n) + '▱'.repeat(w - n) + ` ${Math.floor(100 * Math.min(d, t) / t)}%`; };

// ── تنظیمات ──
export const DEF = {
  referral_reward: '1', referral_premium_bonus: '0', first_login_reward: '0', daily_reward_enabled: '1', daily_reward_amount: '0.1', level_bonus_mult: '1', levels_enabled: '1',
  transfer_enabled: '1', transfer_fee_pct: '10', transfer_min: '1', member_min_price: '0.1', member_max_price: '100', member_min_qty: '5', member_max_qty: '100000',
  tax_pct: '0', user_cancel_refund: '0', ton_enabled: '0', ton_rate: '1000', ton_min: '0.01', order_expiry_minutes: '10080', order_expire_refund: '1',
  join_required_enabled: '0', captcha_enabled: '0', phone_enabled: '0',
  reaction_orders_enabled: '1', reaction_price_10: '1', reaction_premium_price_10: '3', reaction_max_quantity: '50', reaction_tax_pct: '0',
  strict_join: '0', stars_enabled: '0', stars_min_reward: '1', stars_min_qty: '1', stars_max_qty: '1000', stars_claim_minutes: '15', qm_price: '1', qm_tax_pct: '15', qm_packs: '10,25,100', banner_text: '', banner_photo: ''
};
// ── پلن (معادل member13_db.py): normal=رایگان، silver=پولی، pro/خالی=حرفه‌ای (ربات‌های قدیمی). میزبان tier را می‌دهد.
export const tier = () => planTier() || 'pro';
export const plan = () => ({ normal: 'free', silver: 'paid' })[tier()] || 'royal';
export const FREE_TAX_PCT = 20, PRO_ONLY_FLAGS = new Set(['stars_enabled', 'reaction_orders_enabled', 'ref_traits_enabled', 'daily_auto_enabled', 'levels_enabled', 'fake_enabled']);
export const S = async k => (k === 'qm_packs' && tier() === 'normal' ? '10,25,100' : getS(k, DEF[k] ?? ''));
export const Sf = async k => { if (k === 'qm_tax_pct' && tier() === 'normal') return FREE_TAX_PCT; const v = parseFloat(await S(k)); return Number.isFinite(v) ? v : parseFloat(DEF[k] ?? '0') || 0; };
export const ACCT_FLAGS = new Set(['stars_enabled', 'levels_enabled', 'ref_traits_enabled']); // بدون اکانت واردشده کار نمی‌کنند
export const F = async k => (PRO_ONLY_FLAGS.has(k) && tier() !== 'pro' ? false : ACCT_FLAGS.has(k) && !(await loggedIn()) ? false : (await S(k)) === '1');
const ROYAL_ONLY = /^(qr:|qs:|rx:|star:|fk:|order:rx$|acct:|admin:(fake|sec:rx|lvl:|set:lvl_|set:reaction_|flag:reaction_|rules|os:(rx|rxp|stars))|lvl:edit|rule:)/;
const FREE_DENY = /^(order:(custom|member)|admin:(orderset|advice|settings|sec:(lock|ton|talk|xfer)|gates|join|joindel|joinadd|fin|admins|adminadd|admindel|expiry|broadcast|blocks|blockadd|unblock|blockchat)|fin:|gt:|support:|expiry:|flag:(strict|daily|ref)|money:daily|money:set:(level|daily|referral_premium))/;
/** پیام «در این پلن نیست» برای دکمه‌ای که پلن فعلی اجازه نمی‌دهد؛ null = آزاد. */
export const planDenied = data => {
  const pl = plan(); if (pl === 'royal') return null;
  if (ROYAL_ONLY.test(data)) return '👑 این امکان فقط در پلن «حرفه‌ای» فعال است.';
  if (pl === 'free' && FREE_DENY.test(data)) return '🆓 این بخش در پلن «رایگان» فعال نیست؛ برای دسترسی کامل ربات را «پولی» یا «حرفه‌ای» کنید.';
  return null;
};
export const isAdmin = async uid => uid === ownerId() || !!(await get('SELECT 1 AS x FROM admins WHERE user_id=:u', { u: uid }));
export const audit = (actor, action, details = '') => run('INSERT INTO audit(actor_id,action,details,created_at) VALUES(:a,:b,:d,:t)', { a: actor, b: action, d: String(details).slice(0, 500), t: now() });

// ── کاربر ──
export const user = id => get('SELECT * FROM users WHERE id=:i', { i: id });
export async function upsert(u, ref = null) {
  const t = now(), prem = u.is_premium ? 1 : 0;
  if (await user(u.id)) { await run('UPDATE users SET username=:n,first_name=:f,last_seen=:t,active=1,is_premium=:p WHERE id=:i', { n: u.username || null, f: u.first_name || '', t, p: prem, i: u.id }); return false; }
  if (ref === u.id) ref = null;
  const ins = await all('INSERT OR IGNORE INTO users(id,username,first_name,referred_by,first_seen,last_seen,is_premium) VALUES(:i,:n,:f,:r,:t,:t,:p) RETURNING id', { i: u.id, n: u.username || null, f: u.first_name || '', r: ref, t, p: prem });
  return ins.length === 1;
}
export const bal = async uid => Number((await user(uid))?.balance || 0);
export const tx = (uid, amount, kind, ref = '') => run('INSERT INTO transactions(user_id,amount,kind,ref,created_at) VALUES(:u,:a,:k,:r,:t)', { u: uid, a: amount, k: kind, r: String(ref), t: now() });
export async function addBal(uid, amt, kind, ref = '') { await run('UPDATE users SET balance=balance+:a WHERE id=:u', { a: amt, u: uid }); await tx(uid, amt, kind, ref); }
export const spend = async (uid, amt) => (await all('UPDATE users SET balance=balance-:a WHERE id=:u AND balance>=:m RETURNING id', { a: amt, u: uid, m: amt - EPS })).length === 1;
export async function adjust(uid, delta, kind, ref = '') { // مدیر؛ منفی نمی‌شود
  if (!(await user(uid))) return null;
  if (delta < 0) { if (!(await spend(uid, -delta))) return false; await tx(uid, delta, kind, ref); return true; }
  await addBal(uid, delta, kind, ref); return true;
}
export const isBanned = async uid => !!(await user(uid))?.banned;
export async function findUser(ref) {
  ref = String(ref || '').trim();
  if (/^-?\d+$/.test(ref)) return user(Number(ref));
  if (ref.startsWith('@')) return get('SELECT * FROM users WHERE LOWER(username)=:n', { n: ref.slice(1).toLowerCase() });
  return null;
}

// ── سطح‌ها (member13_levels) ──
export const MAX_LEVEL = 30, METRICS = ['daily', 'refs', 'joins', 'orders', 'ton', 'premium'];
export const LABELS = { daily: '🎁 دریافت جایزهٔ روزانه', refs: '👥 دعوت دوست (عادی)', joins: '📢 شرکت در آگهی‌ها', orders: '🛒 ثبت سفارش', ton: '👛 شارژ با TON', premium: '⭐ دعوت کاربر پرمیوم' };
export const UNITS = { daily: 'بار', refs: 'نفر', joins: 'آگهی', orders: 'سفارش', ton: 'TON', premium: 'نفر' };
const FIXED = { 2: [3, 2, 5, 1, 0, 0], 3: [5, 3, 12, 2, 0, 0], 4: [11, 10, 50, 8, 0, 0], 5: [20, 50, 101, 51, 1, 10] };
const GROWTH = { daily: 1.12, refs: 1.16, joins: 1.16, orders: 1.16, ton: 1.13, premium: 1.16 };
const nice = x => { x = Math.ceil(x); return x >= 1000 ? Math.round(x / 50) * 50 : x >= 200 ? Math.round(x / 10) * 10 : x >= 50 ? Math.round(x / 5) * 5 : x; };
export const REQ = (() => {
  const t = { 1: Object.fromEntries(METRICS.map(m => [m, 0])) };
  for (let n = 2; n <= MAX_LEVEL; n++) {
    if (FIXED[n]) { t[n] = Object.fromEntries(METRICS.map((m, i) => [m, FIXED[n][i]])); continue; }
    const row = {}; for (const [i, m] of METRICS.entries()) { const v = FIXED[5][i] * GROWTH[m] ** (n - 5); row[m] = Math.max(m === 'ton' ? Math.round(v * 10) / 10 : nice(v), t[n - 1][m]); }
    t[n] = row;
  }
  return t;
})();
const GIFT = { 2: 10, 3: 30, 4: 50, 5: 60 }, PCT = { 2: 0.05, 3: 0.12, 4: 0.24, 5: 0.30 };
export const defGift = n => (n <= 1 ? 0 : GIFT[n] ?? 60 + 10 * (n - 5));
export const defPct = n => (n <= 1 ? 0 : PCT[n] ?? Math.round((0.30 + 0.05 * (n - 5)) * 100) / 100);
export const met = (st, n) => METRICS.every(m => Number(st[m] || 0) + EPS >= REQ[n][m]);
export const levelFor = st => { let l = 1; for (let n = 2; n <= MAX_LEVEL; n++) { if (met(st, n)) l = n; else break; } return l; };
export const progress = (st, n) => METRICS.filter(m => REQ[n][m]).map(m => [m, Number(st[m] || 0), REQ[n][m], Number(st[m] || 0) + EPS >= REQ[n][m]]);
export async function giftOf(n) { const r = await getS(`lvl_gift_${n}`, ''); const v = parseFloat(r); return r !== '' && Number.isFinite(v) ? v : defGift(n); }
export async function pctOf(n) { const r = await getS(`lvl_pct_${n}`, ''); const v = parseFloat(r); return r !== '' && Number.isFinite(v) ? v : defPct(n); }
export async function pctEff(n) { return n > 1 && (await F('levels_enabled')) ? Math.max(0, (await pctOf(n)) * (await Sf('level_bonus_mult'))) : 0; }
export async function levelStats(uid) {
  const n = async (q, p) => Number((await get(q, p)).n || 0);
  return {
    daily: await n('SELECT COUNT(*) AS n FROM daily_claims WHERE user_id=:u', { u: uid }), refs: await n('SELECT COUNT(*) AS n FROM users WHERE referred_by=:u AND referral_paid=1', { u: uid }),
    joins: await n('SELECT COUNT(*) AS n FROM order_claims WHERE worker_id=:u', { u: uid }),
    orders: await n("SELECT COUNT(*) AS n FROM orders WHERE buyer_id=:u AND (status!='cancelled' OR (close_reason='expired' AND remaining<quantity))", { u: uid }),
    ton: await n("SELECT COALESCE(SUM(ton),0) AS n FROM ton_tx WHERE user_id=:u AND status='paid'", { u: uid }), premium: await n('SELECT COUNT(*) AS n FROM users WHERE referred_by=:u AND referral_paid=1 AND is_premium=1', { u: uid })
  };
}
/** سطح را می‌سنجد؛ هدیهٔ هر سطح فقط یک‌بار (کلید یکتا). */
export async function refreshLevel(uid) {
  const u = await user(uid); if (!u) return { level: 1, old: 1, new: [] };
  const old = u.level || 1, st = await levelStats(uid);
  if (!(await F('levels_enabled'))) return { level: old, old, new: [], stats: st };
  const target = Math.max(old, levelFor(st)), gained = [];
  for (let n = 2; n <= target; n++) {
    const gift = await giftOf(n);
    const ins = await all('INSERT OR IGNORE INTO level_rewards(k,user_id,level,amount,created_at) VALUES(:k,:u,:l,:a,:t) RETURNING k', { k: `${uid}:${n}`, u: uid, l: n, a: gift, t: now() });
    if (!ins.length) continue;
    if (gift > 0) await addBal(uid, gift, 'level_gift', `level:${n}`);
    gained.push([n, gift]);
  }
  if (target !== old) await run('UPDATE users SET level=:l WHERE id=:u', { l: target, u: uid });
  return { level: target, old, new: gained, stats: st };
}
export async function announceLevel(uid) {
  let res; try { res = await refreshLevel(uid); } catch { return null; }
  if (res.new.length) {
    const total = res.new.reduce((a, [, g]) => a + g, 0), pct = await pctEff(res.level), lines = [`🏅 تبریک! به <b>سطح ${res.level}</b> رسیدید.`];
    if (total > 0) lines.push(`🎁 هدیهٔ سطح: <b>${money(total)}💎</b> به موجودی شما اضافه شد.`);
    if (pct > 0) lines.push(`✨ از حالا روی هر 💎 رایگان <b>${money(pct)}٪</b> بونوس می‌گیرید.`);
    await send(uid, P('🏅 ارتقای سطح', ...lines), K([B('🏅 سطح من', 'lvl:me', 'success')], [HOME()]));
  }
  return res;
}
/** بونوس سطح روی درآمد رایگان. */
export async function applyBonus(uid, amount, ref) {
  if (amount <= 0) return 0;
  const lvl = (await user(uid))?.level || 1, pct = await pctEff(lvl);
  if (pct <= 0) return 0;
  const b = Math.round(amount * pct / 100 * 1e6) / 1e6; if (b <= 0) return 0;
  await addBal(uid, b, 'level_bonus', ref); return b;
}

// ── جایزه روزانه / رفرال ──
export const tehranDay = () => new Date(Date.now() + 12600e3).toISOString().slice(0, 10);
export async function claimDaily(uid) {
  if (!(await F('daily_reward_enabled'))) return { status: 'disabled' };
  if (!(await user(uid))) return { status: 'no_user' };
  const day = tehranDay(), amount = Math.max(0.1, Math.round((await Sf('daily_reward_amount')) * 100) / 100);
  const ins = await all('INSERT OR IGNORE INTO daily_claims(k,user_id,claim_date,amount,created_at) VALUES(:k,:u,:d,:a,:t) RETURNING k', { k: `${uid}:${day}`, u: uid, d: day, a: amount, t: now() });
  if (!ins.length) return { status: 'claimed' };
  await addBal(uid, amount, 'daily_reward', day);
  return { status: 'ok', amount, bonus: await applyBonus(uid, amount, `daily:${day}`) };
}
export const dailyDone = async uid => !!(await get('SELECT 1 AS x FROM daily_claims WHERE k=:k', { k: `${uid}:${tehranDay()}` }));
export async function payReferral(uid) {
  const u = await user(uid); if (!u || !u.referred_by || u.referred_by === uid) return null;
  if (!(await all('UPDATE users SET referral_paid=1 WHERE id=:i AND referral_paid=0 RETURNING id', { i: uid })).length) return null;
  const ref = u.referred_by; if (!(await user(ref))) return null;
  const reward = await Sf('referral_reward'), prem = u.is_premium ? await Sf('referral_premium_bonus') : 0; let lb = 0;
  if (reward > 0) { await addBal(ref, reward, 'referral', uid); lb += await applyBonus(ref, reward, `referral:${uid}`); }
  if (prem > 0) { await addBal(ref, prem, 'referral_premium', uid); lb += await applyBonus(ref, prem, `referral_premium:${uid}`); }
  return [ref, Math.round((reward + prem + lb) * 1e6) / 1e6, { premium_bonus: prem, level_bonus: lb }];
}
export async function summary(uid) {
  const n = async (q, p = { u: uid }) => Number((await get(q, p)).n || 0);
  return {
    earned: await n("SELECT COALESCE(SUM(amount),0) AS n FROM transactions WHERE user_id=:u AND kind IN ('member_earning','referral','referral_premium','first_login','daily_reward','level_bonus','level_gift')"),
    joined: await n('SELECT COUNT(*) AS n FROM order_claims WHERE worker_id=:u'), refs: await n('SELECT COUNT(*) AS n FROM users WHERE referred_by=:u AND referral_paid=1'),
    refs_all: await n('SELECT COUNT(*) AS n FROM users WHERE referred_by=:u'), refs_premium: await n('SELECT COUNT(*) AS n FROM users WHERE referred_by=:u AND referral_paid=1 AND is_premium=1'),
    orders_open: await n("SELECT COUNT(*) AS n FROM orders WHERE buyer_id=:u AND status='open'")
  };
}
export async function transfer(src, dst, amount, feePct) {
  amount = Math.round(amount * 1e6) / 1e6; const fee = Math.round(amount * feePct / 100 * 1e6) / 1e6, net = Math.round((amount - fee) * 1e6) / 1e6;
  if (src === dst) return { ok: false, code: 'self' };
  const d = await user(dst); if (!d) return { ok: false, code: 'no_user' }; if (d.banned) return { ok: false, code: 'banned' };
  if (!(await spend(src, amount))) return { ok: false, code: 'balance' };
  await addBal(dst, net, 'transfer_in', src); await tx(src, -amount, 'transfer_out', `${dst}|fee=${fee}`);
  return { ok: true, sent: amount, fee, received: net };
}

// ── ممو TON اختصاصی ──
const MEMO_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export async function memoPrefix() { let p = await getS('memo_prefix', ''); if (!p) { await all("INSERT OR IGNORE INTO settings(key,value) VALUES('memo_prefix',:v) RETURNING key", { v: randomChars(MEMO_ABC, 4) }); p = await getS('memo_prefix', ''); } return p; }
export const normMemo = t => { t = String(t || '').replace(/[\s‌‏‎]/g, '').toUpperCase(); if (/^[A-Z0-9]{10}$/.test(t)) t = t.slice(0, 4) + '-' + t.slice(4); return /^[A-Z0-9]{4}-[A-Z0-9]{6}$/.test(t) ? t : ''; };
export async function userMemo(uid) {
  const u = await user(uid); if (!u) return null; if (u.memo) return u.memo;
  const pre = await memoPrefix();
  for (let i = 0; i < 20; i++) { const m = `${pre}-${randomChars(MEMO_ABC, 6)}`; try { await run('UPDATE users SET memo=:m WHERE id=:u AND memo IS NULL', { m, u: uid }); } catch { continue; } const r = await user(uid); if (r.memo) return r.memo; }
  return null;
}

// ── عضویت / ادمین بودن ──
const MEMBER = new Set(['member', 'administrator', 'creator', 'restricted']);
/** true/false؛ null اگر استعلام ممکن نبود. */
export async function isJoined(chat, uid) {
  const r = await tg('getChatMember', { chat_id: chat, user_id: uid });
  if (!r.ok) return /participant_id_invalid|user not found/i.test(r.err || '') ? false : null;
  return MEMBER.has(r.r.status) && !(r.r.status === 'restricted' && r.r.is_member === false);
}
// بدون کش سراسری: چند ربات ممکن است در یک isolate باشند (میزبان getMe را برای هر ربات کش می‌کند).
export const me = async () => (await tg('getMe', {})).r;
export async function botAdminState(chat) {
  const r = await tg('getChatMember', { chat_id: chat, user_id: (await me()).id });
  if (!r.ok) return [false, 'ربات در این چت عضو نیست.'];
  const m = r.r; if (m.status === 'creator') return [true, ''];
  if (m.status !== 'administrator') return [false, MEMBER.has(m.status) ? 'ربات فقط عضو است و ادمین نیست.' : 'ربات در این چت نیست.'];
  if (m.can_invite_users === false) return [false, 'ربات ادمین است اما دسترسی «دعوت کاربران» ندارد.'];
  return [true, ''];
}
export async function userIsChatAdmin(chat, uid) { const r = await tg('getChatMember', { chat_id: chat, user_id: uid }); return r.ok && (r.r.status === 'creator' || r.r.status === 'administrator'); }
export const chatInfo = ch => ({ id: String(ch.id), title: ch.title || (ch.username ? '@' + ch.username : String(ch.id)), username: ch.username ? '@' + ch.username : '', type: ch.type === 'channel' ? 'channel' : 'group' });
export function parseRef(text) {
  const s = String(text || '').trim();
  if (/^@\w{3,}$/.test(s) || /^-?\d{5,}$/.test(s)) return ['ref', s];
  const m = s.replace(/^https?:\/\//i, '').match(/^(?:t\.me|telegram\.me)\/(.+)$/i);
  if (m) { const tail = m[1].split('?')[0].replace(/\/+$/, ''); if (tail.startsWith('+') || tail.startsWith('joinchat')) return ['invite', s]; if (tail.startsWith('c/')) { const p = tail.split('/'); if (/^\d+$/.test(p[1] || '')) return ['ref', '-100' + p[1]]; } if (tail && !tail.includes('/')) return ['ref', '@' + tail]; }
  return ['unknown', s];
}
export async function resolveTarget(m) {
  const o = m.forward_origin, ch = (o && (o.chat || o.sender_chat)) || m.forward_from_chat || null;
  if (ch) return [chatInfo(ch), null];
  const [kind, val] = parseRef(m.text);
  if (kind === 'invite') return [null, 'لینک خصوصی (+...) آیدی چت را نمی‌دهد. یک پیام از آن کانال/گروه را اینجا فوروارد کنید یا آیدی عددی‌اش را بفرستید.'];
  if (kind !== 'ref') return [null, 'ورودی نامعتبر است. @username، لینک عمومی، آیدی عددی یا یک پیام فورواردشده بفرستید.'];
  const r = await tg('getChat', { chat_id: val });
  if (!r.ok) return [null, 'چتی با این مشخصات پیدا نشد. اگر خصوصی است، ربات را ادمین کنید و یک پیام از آن فوروارد کنید.'];
  if (!['channel', 'supergroup', 'group'].includes(r.r.type)) return [null, 'فقط کانال یا گروه قابل قبول است.'];
  return [chatInfo(r.r), null];
}
export const isBlockedChat = async id => !!(await get('SELECT 1 AS x FROM blocked_chats WHERE chat_id=:c', { c: String(id) }));

// ── جوین اجباری همگانی مادر ──
export async function globalMissing(uid) {
  const host = globalThis.__saghiGj; // روی میزبان Cloudflare
  if (host) { try { return (await host(uid)) || []; } catch { return []; } }
  if (!(GJ_URL && GJ_SECRET)) return [];
  try { const r = await fetch(`${GJ_URL}/gj/check?${new URLSearchParams({ uid: String(uid), bot: FACTORY_BOT_ID || '' })}`, { headers: { 'X-GJ': GJ_SECRET } }); if (r.status !== 200) return []; return (await r.json()).missing || []; } catch { return []; }
}
// ── شرایط ورود ──
export async function missingGates(uid) {
  if (await isAdmin(uid)) return [];
  const miss = [];
  if ((await globalMissing(uid)).length) miss.push('join');
  if (!miss.length && (await F('join_required_enabled'))) for (const ch of await all('SELECT * FROM required_channels')) if ((await isJoined(ch.chat_id, uid)) === false) { miss.push('join'); break; }
  const u = await user(uid); if (!u) return miss.length ? ['join'] : [];
  if ((await F('captcha_enabled')) && !u.captcha_verified) miss.push('captcha');
  if ((await F('phone_enabled')) && !u.phone_verified) miss.push('phone');
  return miss;
}
export async function gatePrompt(uid, miss) {
  const rows = [], lines = [];
  if (miss.includes('join')) {
    lines.push('🟢 عضویت در کانال‌های زیر');
    for (const ch of await globalMissing(uid)) if (ch.url) rows.push([B('🟢 عضویت در ' + (ch.title || 'کانال'), null, 'success', ch.url)]);
    if (await F('join_required_enabled')) for (const ch of await all('SELECT * FROM required_channels')) { const url = ch.invite_link || (ch.username ? 'https://t.me/' + ch.username.slice(1) : ''); if (url) rows.push([B('🟢 عضویت در ' + (ch.title || 'کانال'), null, 'success', url)]); }
  }
  if (miss.includes('captcha')) { lines.push('🧩 حل کپچا'); rows.push([B('🧩 حل کپچا', 'gate:captcha')]); }
  if (miss.includes('phone')) { lines.push('📱 تأیید شماره'); rows.push([B('📱 تأیید شماره', 'gate:phone')]); }
  rows.push([B('🔄 بررسی مجدد', 'gate:check', 'success')]);
  return [P('🔒 فعال‌سازی حساب', 'برای استفاده از ربات این موارد را کامل کنید:', ...lines.map(l => '• ' + l), { hint: 'بعد از انجام، «بررسی مجدد» را بزنید.' }), K(...rows)];
}

// ── آگهی‌ها ──
export const orderRow = id => get('SELECT * FROM orders WHERE id=:i', { i: id });
export const filled = o => o.quantity - o.remaining;
const STATUS = { open: '🟢 <b>فعال</b>', done: '✅ <b>تکمیل شد</b> — لینک این آگهی غیرفعال شد', cancelled: '⛔ <b>بسته شد</b> — لینک این آگهی غیرفعال شد' };
export function orderText(o, steps = true) {
  const f = filled(o), lines = [`🎯 ${o.target_type === 'channel' ? 'کانال' : 'گروه'}: <b>${esc(o.target_title)}</b>`, `💎 پاداش هر عضو: <b>${money(o.price_per_member)}💎</b>`, `👥 پیشرفت: <b>${f}/${o.quantity}</b>`, bar(f, o.quantity)];
  if (o.description) lines.push(`📝 ${esc(o.description)}`);
  lines.push(STATUS[o.status] || o.status);
  return P(`📢 آگهی عضویت #${o.id}`, ...lines, steps && o.status === 'open' ? { hint: '① روی «عضویت» بزنید و جوین شوید\n② برگردید و «دریافت پاداش» را بزنید' } : {});
}
export function orderKb(o, uname, inBot = false, back = null) {
  const rows = [];
  if (o.status === 'open') {
    const top = []; if (o.invite_link) top.push(B('🟢 عضویت در ' + (o.target_type === 'channel' ? 'کانال' : 'گروه'), null, 'success', o.invite_link)); top.push(B('💎 دریافت پاداش', `claim:${o.id}`));
    rows.push(top); const sec = [];
    if (!inBot && uname) { sec.push(B('🤖 ورود به ربات', null, 'primary', `https://t.me/${uname}?start=ad_${o.id}`)); sec.push(B('🚩 گزارش', null, 'danger', `https://t.me/${uname}?start=rep_${o.id}`)); }
    if (inBot) { sec.push(B('🚩 گزارش', `ad:report:${o.id}`, 'danger')); if (back) sec.push(B('🔙 بازگشت', back, 'danger')); }
    rows.push(sec);
  } else if (!inBot && uname) rows.push([B('🤖 ورود به ربات', null, 'primary', `https://t.me/${uname}`)]);
  else if (inBot && back) rows.push([B('🔙 بازگشت', back, 'danger')]);
  return K(...rows);
}
/** بسته‌های سفارش سریع (حداکثر ۴ عدد؛ تنظیم مالک). */
export async function quickPacks() {
  const raw = String((await S('qm_packs')) || DEF.qm_packs).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/،/g, ',');
  const out = [...new Set(raw.split(',').map(x => x.trim()).filter(x => /^\d{1,7}$/.test(x) && Number(x) > 0).map(Number))].slice(0, 4);
  return out.length ? out : DEF.qm_packs.split(',').map(Number);
}
export const withTax = (pool, pct) => Math.round(pool * (1 + Math.max(0, pct) / 100) * 1e6) / 1e6;
export async function createOrder(buyer, t, desc, qty, price, taxOverride = null) {
  const pool = Math.round(qty * price * 1e6) / 1e6, taxPct = Math.max(0, taxOverride ?? (await Sf('tax_pct'))), tax = Math.round(pool * taxPct / 100 * 1e6) / 1e6, total = Math.round((pool + tax) * 1e6) / 1e6;
  if (!(await spend(buyer, total))) return null;
  const mins = await Sf('order_expiry_minutes'), exp = mins > 0 ? now() + Math.round(mins * 60) : 0;
  const ins = await all('INSERT INTO orders(buyer_id,target_chat_id,target_title,target_username,target_type,description,quantity,price_per_member,remaining,created_at,expires_at,expire_refund) VALUES(:b,:c,:t,:u,:y,:d,:q,:p,:q,:n,:e,:r) RETURNING id',
    { b: buyer, c: String(t.id), t: t.title, u: t.username, y: t.type, d: desc, q: qty, p: price, n: now(), e: exp, r: (await F('order_expire_refund')) ? 1 : 0 });
  const oid = ins[0].id;
  await tx(buyer, -pool, 'order_hold', oid); if (tax > EPS) await tx(buyer, -tax, 'tax_burn', `order:${oid}`);
  return oid;
}
export async function closeOrder(oid, status, reason = '', refundAllowed = true) {
  const r = await all("UPDATE orders SET status=:s,closed_at=:t,close_reason=:r,remaining=CASE WHEN :s='done' THEN 0 ELSE remaining END WHERE id=:i AND status='open' RETURNING *", { s: status, t: now(), r: reason, i: oid });
  if (!r.length) return null;
  const o = r[0]; let refund = status === 'done' ? 0 : Math.round(o.remaining * o.price_per_member * 1e6) / 1e6, burned = 0;
  if (!refundAllowed && refund > 0) { burned = refund; refund = 0; await tx(o.buyer_id, 0, 'order_burn', `${oid}:${burned}`); }
  if (refund > EPS) await addBal(o.buyer_id, refund, 'order_refund', oid);
  return { order: o, refund, burned };
}
export async function claimOrder(oid, uid) {
  const o = await orderRow(oid); if (!o) return { code: 'no_order' };
  if (o.status !== 'open' || o.remaining <= 0) return { code: 'closed', order: o };
  if (o.buyer_id === uid) return { code: 'own', order: o };
  if (o.invite_link && (await F('strict_join')) && !(await get('SELECT 1 AS x FROM order_joins WHERE k=:k', { k: `${oid}:${uid}` })) && !(await get('SELECT 1 AS x FROM order_claims WHERE k=:k', { k: `${oid}:${uid}` }))) return { code: 'not_via_link', order: o };
  const c = await all('INSERT OR IGNORE INTO order_claims(k,order_id,worker_id,claimed_at) VALUES(:k,:o,:w,:t) RETURNING id', { k: `${oid}:${uid}`, o: oid, w: uid, t: now() });
  if (!c.length) return { code: 'already', order: o };
  const u = await all("UPDATE orders SET remaining=remaining-1,status=CASE WHEN remaining-1<=0 THEN 'done' ELSE status END,closed_at=CASE WHEN remaining-1<=0 THEN :t ELSE closed_at END WHERE id=:o AND status='open' AND remaining>0 RETURNING remaining", { t: now(), o: oid });
  if (!u.length) { await run('DELETE FROM order_claims WHERE id=:i', { i: c[0].id }); return { code: 'closed', order: o }; }
  await addBal(uid, o.price_per_member, 'member_earning', oid);
  const bonus = await applyBonus(uid, o.price_per_member, `order:${oid}`);
  return { code: 'ok', reward: o.price_per_member, bonus, balance: await bal(uid), done: u[0].remaining <= 0, order: await orderRow(oid) };
}
export async function postReceipt(oid) {
  const rc = await getS('receipt_channel_id', ''); if (!rc) return false;
  const o = await orderRow(oid), r = await send(rc, orderText(o), orderKb(o, (await me()).username));
  if (!r.ok) return false;
  await run('UPDATE orders SET receipt_chat=:c,receipt_msg=:m WHERE id=:i', { c: rc, m: r.r.message_id, i: oid }); return true;
}
export async function pushCard(oid) {
  const o = await orderRow(oid); if (!o || !o.receipt_msg) return;
  await tg('editMessageText', { chat_id: o.receipt_chat, message_id: o.receipt_msg, text: orderText(o), parse_mode: 'HTML', reply_markup: orderKb(o, (await me()).username) });
}
export async function finishOrder(oid, extra = '') {
  const o = await orderRow(oid); if (!o) return;
  if (o.invite_link) await tg('revokeChatInviteLink', { chat_id: o.target_chat_id, invite_link: o.invite_link });
  await pushCard(oid);
  await send(o.buyer_id, o.status === 'done' ? `✅ آگهی <b>#${oid}</b> برای «${esc(o.target_title)}» کامل شد (${o.quantity}/${o.quantity}) و لینکش غیرفعال شد.` : `⛔ آگهی <b>#${oid}</b> برای «${esc(o.target_title)}» بسته شد.` + (extra ? '\n' + extra : ''));
}
export async function cancelOrder(oid, reason, extra = '', refundAllowed = true) {
  const r = await closeOrder(oid, 'cancelled', reason, refundAllowed); if (!r) return null;
  let note = r.refund > 0 ? `💸 ${money(r.refund)}💎 به موجودی شما برگشت.` : ''; if (r.burned > 0) note += `🔥 ${money(r.burned)}💎 باقی‌مانده طبق قوانین سوخت و برنگشت.`;
  await finishOrder(oid, (note + (extra ? '\n' + extra : '')).trim()); return r.refund;
}
export async function blockChatAndClose(chat, title = '') {
  await run('INSERT INTO blocked_chats(chat_id,title,created_at) VALUES(:c,:t,:n) ON CONFLICT(chat_id) DO UPDATE SET title=:t', { c: String(chat), t: title, n: now() });
  let n = 0; for (const o of await all("SELECT id FROM orders WHERE target_chat_id=:c AND status='open'", { c: String(chat) })) if ((await cancelOrder(o.id, 'chat_blocked', 'این کانال/گروه توسط مدیریت مسدود شد.')) !== null) n++;
  try { await (await import('./mg_star.js')).closeStarForChat(chat, 'chat_blocked', 'این کانال توسط مدیریت مسدود شد.'); } catch {}
  return n;
}
export const cancelNotice = async () => ((await F('user_cancel_refund')) ? '💸 اگر خودتان آگهی را لغو کنید، 💎 باقی‌ماندهٔ آگهی به موجودی‌تان برمی‌گردد.' : '🔥 اگر خودتان آگهی را لغو کنید، 💎 باقی‌مانده <b>برنمی‌گردد</b>.');
export const cancelRefundOk = async (actor, owner) => (actor !== owner ? true : await F('user_cancel_refund'));
export { OWNER } from './kit.js'; // مقدار ثابت config؛ در کد از ownerId() استفاده شود

const linkKey = l => String(l || '').replace(/^https?:\/\//, '').replace(/^t\.me\/\+?/, '').replace(/\.{3}$/, '');
const linkMatch = (a, b2) => { a = linkKey(a); b2 = linkKey(b2); return !!a && !!b2 && (a === b2 || a.startsWith(b2) || b2.startsWith(a)); };
/** ورود عضو با لینک اختصاصی آگهی را ثبت می‌کند (chat_member). */
export async function recordJoin(u) {
  const st = u.new_chat_member?.status; if (!['member', 'administrator', 'creator', 'restricted'].includes(st) || !u.invite_link?.invite_link) return;
  for (const o of await all("SELECT id,invite_link FROM orders WHERE target_chat_id=:c AND status='open'", { c: String(u.chat.id) })) {
    if (linkMatch(o.invite_link, u.invite_link.invite_link)) { await run('INSERT OR IGNORE INTO order_joins(k,order_id,user_id,at) VALUES(:k,:o,:u,:t)', { k: `${o.id}:${u.new_chat_member.user.id}`, o: o.id, u: u.new_chat_member.user.id, t: now() }); break; }
  }
}
/** ربات از ادمینی کانال/گروه خارج شد ⇒ آگهی‌های باز آن لغو و وجه باقی‌مانده برمی‌گردد. */
export async function botChatChange(u) {
  const chat = u.chat; if (chat.type === 'private') { if (u.new_chat_member?.status === 'kicked') await run('UPDATE users SET active=0 WHERE id=:i', { i: chat.id }); return; }
  if (u.new_chat_member?.status === 'administrator') { await send(u.from.id, `✅ ربات در «${esc(chat.title || '')}» ادمین شد. حالا می‌توانید برایش آگهی ثبت کنید.`); return; }
  for (const o of await all("SELECT id FROM orders WHERE target_chat_id=:c AND status='open'", { c: String(chat.id) })) await cancelOrder(o.id, 'bot_removed', 'ربات از ادمینی این چت خارج شد؛ آگهی‌های باز لغو و وجه باقی‌مانده برگشت.');
  try { await (await import('./mg_star.js')).closeStarForChat(chat.id, 'bot_removed', 'ربات از ادمینی این کانال خارج شد؛ آگهی باز لغو و وجه باقی‌مانده برگشت.'); } catch {}
}
