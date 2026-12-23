// مسیرهای کیف پول مینی‌اپ — پورت وفادار بخش «profile / wallet» و «owner panel (withdraw)» از factory_miniapp.py (v32).
import { api } from 'sdk';
import * as W from '../wallet/core.js';
import { all, get } from '../wallet/sql.js';
// نمایش: استارز کسری جایزهٔ چرخش (۰٫۰۰۰۵…) کنار استارز کامل دیده می‌شود؛ خرج‌کردن فقط با مقدار صحیح است.
const fracStars = async uid => Number((await get('SELECT star_micro FROM mk_wheel_state WHERE user_id=:u', { u: uid }))?.star_micro || 0) / 10000;
import { pollIfDue, pollStatus, setIntent } from './ton_poll.js';
import { pollChainIfDue, makeIntent, chainAddress, hasOpenIntent, minDepUsd } from '../wallet/rates.js';
import { notice } from '../notices.js';
import { usdPrice, rateInfo } from '../wallet/rates.js';
const chainTell = { ok: async (uid, cur, u, r) => { await tell(uid, `✅ <b>شارژ موفق</b>\n+${W.fmt('usd', r.usd)} (${(u / 1e6).toFixed(6)} ${cur.toUpperCase()} @ ${r.rate}$)`); if (r.bonus) await tell(r.bonus[0], `🎁 پاداش زیرمجموعه: +${W.fmt('usd', r.bonus[1])}`); await tell(OWNER, `💰 شارژ ${cur}: کاربر <code>${uid}</code> — ${W.fmt('usd', r.usd)}`); }, unmatched: async (cur, u, ref, quiet) => { try { if ((await W.unmatched(ref, 0, cur + ' ' + u / 1e6)) && !quiet) await tell(OWNER, `⚠️ واریز ${cur.toUpperCase()} بدون قصد شارژ مطابق: <b>${u / 1e6}</b>\nref: <code>${String(ref).slice(0, 70)}</code>\nبا /charge دستی اعتبار بده.`); } catch { /* */ } return 0; }, error: async (cur, m) => notice('error', 'بررسی واریز ' + cur, m.slice(0, 200)) };
export const chainPoll = (g = 20) => pollChainIfDue(g, chainTell);
import { settleDue } from './stake_routes.js';
import { pushSharedThrottled } from './apicreds_routes.js';
import { applySetting } from '../wallet/owner_settings.js';
import { importChunk, importVerify } from './import_v32.js';
import { guard, ownerOnly, err, tell, esc, audit, motherUsername, validAddress, OWNER } from './guard.js';

const NANO = W.NANO;
const conv = (cur, v) => (cur === 'ton' ? v / NANO : v);
const fmtTx = r => ({ id: r.id, cur: r.cur, amount: r.amount, kind: r.kind, note: r.note, created_at: r.created_at });

const usdAddr = async cur => (await W.setting('usd_deposit_on', '0')) === '1' ? chainAddress(cur) : '';
export async function walletState(uid) {
  await W.applyFee24();
  const u = (await W.user(uid)) || {};
  const b = await W.balances(uid);
  const history = (await W.history(uid, 40)).map(fmtTx);
  const wds = (await all('SELECT * FROM mk_withdrawals WHERE user_id=:u ORDER BY id DESC LIMIT 20', { u: uid }))
    .map(r => ({ id: r.id, cur: r.cur, amount: r.amount, fee: r.fee, net: r.net, address: r.address, status: r.status, created_at: r.created_at }));
  const addr = (await W.setting('ton_address')).trim();
  return {
    usd: b.usd / 1e6,
    balances: { ton: b.ton / NANO, stars: b.stars + (await fracStars(uid)), stars_whole: b.stars },
    memo: u.memo || '', ton_wallet: u.ton_wallet || '', lock: await W.starsLock(uid),
    history, withdrawals: wds,
    deposit: { chain: { trx: await usdAddr('trx'), usdt: await usdAddr('usdt'), usdt_ton: await usdAddr('usdt_ton'), min_usd: await minDepUsd(), trx_usd: await usdPrice('trx').catch(() => null), stars_usd: Number(await W.setting('stars_usd', '0.013')) }, ton_address: validAddress(addr) ? addr : '', min_ton: await W.setting('min_dep_ton'), min_stars: await W.setting('min_dep_stars') },
    limits: {
      xf_fee_ton: await W.pct('xf_fee_ton'), xf_fee_stars: await W.pct('xf_fee_stars'), wd_fee_ton: await W.pct('wd_fee_ton'), wd_fee_stars: await W.pct('wd_fee_stars'),
      min_xf_ton: await W.setting('min_xf_ton'), min_xf_stars: await W.setting('min_xf_stars'), min_wd_ton: await W.setting('min_wd_ton'), min_wd_stars: await W.setting('min_wd_stars'), conv_fee_stars: Number(await W.setting('conv_fee_stars', '24'))
    }
  };
}

export async function me(ctx) {
  const { u, uid } = await guard(ctx);
  await pollIfDue(20); if (await hasOpenIntent()) await chainPoll(20).catch(() => {});
  try { await settleDue(uid, 2); } catch { /* استیک نباید باز شدن مینی‌اپ را خراب کند */ }
  if (OWNER === uid) await pushSharedThrottled();
  const st = await walletState(uid);
  const ref = await W.referralStats(uid);
  const mu = await motherUsername();
  return {
    theme: await W.setting('ui_theme', 'default'), lang: String(await W.setting('lang:' + uid, '') || ''),
    id: uid, features: { market: true, wheel: (await W.setting('wheel_on', '0')) === '1' }, first_name: u.first_name || '', username: u.username || '', mother_username: mu,
    is_factory_owner: OWNER === uid, wallet: { g3: Number((await get('SELECT bal FROM g3_bal WHERE user_id=:u', { u: uid }).catch(() => null))?.bal || 0), usd: st.usd, ton: st.balances.ton, stars: st.balances.stars, stars_whole: st.balances.stars_whole, history: st.history.slice(0, 8) },
    memo: st.memo, ton_wallet: st.ton_wallet,
    ref_link: mu ? `https://t.me/${mu}?start=ref_${uid}` : '', ref_count: ref.count,
    ref_earned: { ton: ref.earned.ton / NANO, stars: ref.earned.stars }, ref_pct: await W.pct('ref_pct')
  };
}
export async function walletGet(ctx) { const { uid } = await guard(ctx); await pollIfDue(20); return walletState(uid); }
export async function depositCheck(ctx) { const { uid } = await guard(ctx, true); const n0 = await pollIfDue(5), n1 = await chainPoll(5); const n = n0 === null && n1 === null ? null : (n0 || 0) + (n1 || 0); return { checked: n !== null, found: n || 0, wallet: await walletState(uid) }; }

export async function depositIntent(ctx, _q, d) {
  const { uid } = await guard(ctx, true); const u = await W.user(uid) || {}; const a = Number(d.amount);
  if (!(a > 0) || a > 1e6) err('مبلغ نامعتبر است.');
  const nano = await setIntent(uid, Math.round(a * NANO), String(d.wallet || u.ton_wallet || '')); return { ok: true, nano, amount: nano / NANO };
}
export async function chainIntent(ctx, _q, d) {
  const { uid } = await guard(ctx, true);
  try { return { ok: true, ...(await makeIntent(uid, String(d.cur), Number(d.amount))) }; } catch (e) { err(e.message); }
}
export async function walletAddress(ctx, _q, d) {
  const { uid } = await guard(ctx, true);
  const a = String(d.address ?? '').trim();
  if (a && !validAddress(a)) err('آدرس کیف پول گرام معتبر نیست.');
  await W.setWallet(uid, a);
  return { ok: true, ton_wallet: a };
}

export async function transfer(ctx, _q, d) {
  const { u, uid } = await guard(ctx, true);
  const cur = d.cur;
  if (!W.CURS.includes(cur)) err('ارز نامعتبر است.');
  const amt = W.toUnits(cur, d.amount ?? '');
  if (!amt) err('مبلغ نامعتبر است.' + (cur === 'stars' ? ' (استارز باید عدد صحیح باشد)' : ''));
  const toRaw = String(d.to ?? '').replace(/[۰-۹]/g, c => String(c.charCodeAt(0) - 0x06F0)).replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 0x0660)).trim();
  let to;
  if (/^\d{1,15}$/.test(toRaw)) to = parseInt(toRaw, 10);
  else { const tu = await W.userByMemo(toRaw); to = tu ? Number(tu.user_id) : 0; }
  if (!to) err('گیرنده پیدا نشد. آیدی عددی تلگرام یا «کد کیف پول» او را وارد کن.');
  const [ok, msg, net, fee] = await W.transfer(uid, to, cur, amt);
  if (!ok) err(msg);
  await audit(uid, 'mini_transfer', null, `${cur} ${amt} -> ${to}`);
  await tell(to, `📥 <b>دریافت انتقال</b>\n${esc(u.first_name || uid)} برایت <b>${W.human(cur, net)}</b> فرستاد.`);
  return { ok: true, net: conv(cur, net), fee: conv(cur, fee), wallet: (await walletState(uid)).balances };
}

export async function depositStars(ctx, _q, d) {
  const { uid } = await guard(ctx, true);
  const n = W.toUnits('stars', d.amount ?? '');
  const mn = W.toUnits('stars', await W.setting('min_dep_stars')) || 1;
  if (!n || n < mn || n > 100000) err(`یک عدد صحیح بین ${mn} تا 100000 وارد کن.`);
  let link;
  try {
    link = await api.createInvoiceLink({ title: 'شارژ کیف پول', description: `شارژ ${n} ⭐ در کیف پول ربات مادر`, payload: `dep:${uid}:${n}`,
      currency: 'XTR', prices: [{ label: 'شارژ', amount: n }], provider_token: '' });
  } catch (e) { err('ساخت فاکتور ناموفق بود: ' + String(e?.description || e?.message || e).slice(0, 80)); }
  return { link };
}

export async function withdraw(ctx, _q, d) {
  const { u, uid } = await guard(ctx, true);
  const cur = d.cur;
  if (!W.CURS.includes(cur)) err('ارز نامعتبر است.');
  const amt = W.toUnits(cur, d.amount ?? '');
  if (!amt) err('مبلغ نامعتبر است.');
  const usr = (await W.user(uid)) || {};
  if (cur === 'stars' && !u.username) err('برای برداشت استارز اول در تلگرام یوزرنیم بگذار (استارز با فرگمنت به یوزرنیم فرستاده می‌شود).');
  await W.applyFee24();
  const addr = cur === 'ton' ? (usr.ton_wallet || '') : '@' + u.username;
  if (cur === 'ton' && !validAddress(addr)) err('اول کیف پول گرام خودت را به مینی‌اپ وصل کن.');
  const [ok, msg, wid] = await W.requestWithdraw(uid, cur, amt, addr);
  if (!ok) err(msg);
  const w = await W.withdrawal(wid);
  const lines = [`💸 <b>درخواست برداشت</b> (مینی‌اپ)`, `👤 کاربر: <code>${uid}</code> ${esc(u.first_name || '')}`,
    `💰 ${W.human(cur, w.amount)} | کمیسیون ${W.human(cur, w.fee)} | <b>پرداخت: ${W.human(cur, w.net)}</b>`];
  lines.push(cur === 'ton' ? `👛 آدرس: <code>${esc(w.address)}</code>` : `⭐ با فرگمنت به <b>${esc(w.address)}</b> بفرست، بعد «پرداخت شد» را بزن.`);
  lines.push('', '🔎 <b>منشأ این مبلغ:</b>', ...W.traceLines(w.trace, cur));
  await tell(OWNER, lines.join('\n'), { inline_keyboard: [[{ text: '✅ پرداخت شد', callback_data: `mk:wdok:${wid}`, style: 'success' }, { text: '❌ رد و بازگشت', callback_data: `mk:wdno:${wid}`, style: 'danger' }]] });
  await audit(uid, 'mini_withdraw', null, `${cur} ${amt}`);
  return { ok: true, id: wid, wallet: await walletState(uid) };
}

export async function convert(ctx, _q, d) {
  const { uid } = await guard(ctx, true);
  await W.applyFee24();
  const amt = W.toUnits('stars', d.amount ?? '');
  if (!amt) err('مبلغ استارز باید عدد صحیح باشد.');
  let r; try { r = await W.convertStars(uid, amt, String(d.to || '')); } catch (e) { err(e.message); }
  await audit(uid, 'mini_convert', null, `${amt} ${d.to}`);
  return { ok: true, got: W.human(r.to, r.out), fee: r.fee, wallet: await walletState(uid) };
}

// ───── owner: پنل برداشت‌ها ─────
export async function adminGet(ctx) {
  const { uid } = await guard(ctx); ownerOnly(uid);
  const t = await W.totals();
  const pend = [];
  for (const w of await W.pendingWithdrawals(50)) {
    const full = await W.withdrawal(w.id);
    pend.push({ id: w.id, user_id: w.user_id, cur: w.cur, amount: conv(w.cur, w.amount), fee: conv(w.cur, w.fee), net: conv(w.cur, w.net), address: w.address, created_at: w.created_at,
      trace: W.traceLines(full.trace, w.cur).map(l => l.replace(/<[^>]+>/g, '')) });
  }
  return { totals: { ton: t.balances.ton / NANO, stars: t.balances.stars, users: t.users, pending: t.pending, dep_ton: t.deposits.ton / NANO, dep_stars: t.deposits.stars }, pending: pend, hold_days: await W.holdDays(), wallet_cfg: { ton_address: (await W.setting('ton_address')).trim(), memo_prefix: await W.setting('memo_prefix'), has_key: !!(await W.setting('toncenter_key')) }, ton_poll: await pollStatus(), open_ops: (await W.openOps()).length };
}
export async function adminHold(ctx, _q, d) {
  const { uid } = await guard(ctx, true); ownerOnly(uid);
  const x = Number(d.days);
  if (!Number.isFinite(x)) err('عدد نامعتبر است.');
  const n = Math.trunc(x);
  if (!(n >= 0 && n <= 90)) err('بین ۰ تا ۹۰ روز.');
  await W.setSetting('stars_hold_days', String(n));
  return { ok: true, hold_days: n };
}
export async function decideWithdrawal(uid, wid, approve) {
  const w = await W.decideWithdraw(wid, approve);
  if (!w) return null;
  await tell(w.user_id, (approve ? '✅ <b>برداشت پرداخت شد</b>\n' : '❌ <b>برداشت رد شد</b>\n') +
    `درخواست — ${W.human(w.cur, approve ? w.net : w.amount)}` + (approve ? '' : '\nمبلغ به کیف پولت برگشت.'));
  await audit(uid, approve ? 'mini_wd_ok' : 'mini_wd_no', null, String(wid));
  return w;
}
export async function adminDecide(ctx, _q, d, params) {
  const { uid } = await guard(ctx, true); ownerOnly(uid);
  const wid = parseInt(params.wid, 10);
  if (!Number.isInteger(wid)) err('شناسه نامعتبر');
  if (!(await decideWithdrawal(uid, wid, !!d.approve))) err('این درخواست قبلاً تعیین تکلیف شده.');
  return { ok: true };
}

export async function adminImport(ctx, _q, d) {
  const { uid } = await guard(ctx, true, false); ownerOnly(uid); // بدون ساخت خودکار حساب: memo مالک باید همان v32 بماند
  if (d.verify) return importVerify();
  const r = await importChunk(uid, d);
  await audit(uid, 'import_v32', d.table, `${r.inserted}/${(d.rows || []).length}`);
  return r;
}

/** مالک: ثبت آدرس ولت دریافت شارژ، پیشوند ممو و کلید toncenter (معادل «⚙️ ولت و کمیسیون» پایتون). */
export async function adminWalletCfg(ctx, _q, d) {
  const { uid } = await guard(ctx, true); ownerOnly(uid);
  const out = {};
  for (const key of ['ton_address', 'memo_prefix', 'toncenter_key', 'trx_address', 'bsc_address', 'min_dep_usd', 'stars_usd', 'usd_deposit_on']) {
    if (d[key] === undefined || d[key] === null || String(d[key]).trim() === '') continue;
    const e = await applySetting(key, d[key]);
    if (e) err(e);
    out[key] = 1;
  }
  if (!Object.keys(out).length) err('چیزی برای ذخیره نیست.');
  await audit(uid, 'mini_wallet_cfg', null, Object.keys(out).join(','));
  return { ok: true, saved: Object.keys(out) };
}

/** نرخ‌های لحظه‌ای (منبع‌ها فقط برای مالک) */
export async function rates(ctx) {
  const { uid } = await guard(ctx);
  const out = { ton_usd: await usdPrice('ton').catch(() => null), trx_usd: await usdPrice('trx').catch(() => null), stars_usd: await usdPrice('stars'), at: Math.floor(Date.now() / 1000) };
  if (uid === OWNER) out.sources = { ton: await rateInfo('ton'), trx: await rateInfo('trx') };
  return out;
}
