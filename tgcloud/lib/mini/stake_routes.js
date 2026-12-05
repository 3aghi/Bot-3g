// استیک تون: کاربر تون کیف پول را ۱/۳/۶/۱۲ ماه قفل می‌کند؛ درصد کل هر مدت را مالک تعیین می‌کند.
// سود لحظه‌ای جمع می‌شود و هر وقت بخواهد برداشت می‌شود؛ اصل پول تا پایان مدت قفل است.
// Serverless زمان‌بند ندارد: استیک تمام‌شده هنگام باز شدن مینی‌اپ (خود کاربر، یا هر بازدید تب استیک) خودکار تسویه می‌شود.
import * as W from '../wallet/core.js';
import { all, get, ret, epoch } from '../wallet/sql.js';
import { guard, ownerOnly, err, audit, tell, OWNER } from './guard.js';
import { notice } from '../notices.js';

export const PLANS = [{ days: 30, label: 'یک‌ماهه' }, { days: 90, label: 'سه‌ماهه' }, { days: 180, label: 'شش‌ماهه' }, { days: 365, label: 'دوازده‌ماهه' }];
const FLOOR_MIN = 10, MAX_PCT = 1000, MAX_ACTIVE = 50, MIN_CLAIM = 1_000_000; // ۰٫۰۰۱ تون
const DEFAULT_TEXT = 'تون‌هایی که استیک می‌کنی برای کمک به مردم، توسعهٔ فناوری‌های ربات، کمک به کارخانهٔ ربات‌سازی و تیم آن خرج می‌شود. تیم با این پول کار می‌کند، دوباره آن را درمی‌آورد و پول با سود خودکار به حساب تو واریز می‌شود.';

const bpOf = async days => { const n = Math.round(Number(await W.setting(`stake_pct_${days}`, '0')) * 100); return Number.isFinite(n) && n > 0 ? Math.min(n, MAX_PCT * 100) : 0; };
const minTon = async () => Math.max(FLOOR_MIN, Number(await W.setting('stake_min', String(FLOOR_MIN))) || FLOOR_MIN);
const isOn = async () => (await W.setting('stake_on', '0')) === '1';
const text = async () => (await W.setting('stake_text', '')) || DEFAULT_TEXT;
const ton = n => n / W.NANO;
const plans = async () => { const out = []; for (const p of PLANS) out.push({ ...p, pct: (await bpOf(p.days)) / 100 }); return out; };

async function settle(rows) {
  for (const s of rows) {
    try {
      const r = await W.stakeCollect(s.user_id, s.id);
      if (r.principal) await tell(s.user_id, `✅ استیک #${s.id} تمام شد.\nاصل پول: <b>${W.human('ton', r.principal)}</b>\nسود باقی‌مانده: <b>${W.human('ton', r.profit)}</b>\nهر دو به کیف پول داخل ربات واریز شد.`);
    } catch (e) { await notice('error', 'استیک', `تسویهٔ #${s.id}: ${String(e?.message || e).slice(0, 150)}`); }
  }
}
const WARN_DAYS = 5;
/** ۵ روز مانده به پایان هر استیک: یک‌بار در تب «اعلان‌ها» و پیام به مالک. */
async function warnOwner() {
  const now = epoch();
  const rows = await all("SELECT * FROM mk_stakes s WHERE status='active' AND ends_at<=:soon AND NOT EXISTS(SELECT 1 FROM mk_settings m WHERE m.key='stake_warn_'||s.id) ORDER BY ends_at LIMIT 10", { soon: now + WARN_DAYS * 86400 });
  for (const s of rows) {
    const claim = await ret('INSERT OR IGNORE INTO mk_settings(key,value) VALUES(:k,:v) RETURNING key', { k: `stake_warn_${s.id}`, v: String(now) });
    if (!claim.length) continue;
    const left = Math.max(0, Math.ceil((s.ends_at - now) / 86400));
    const msg = `استیک #${s.id} کاربر ${s.user_id}: ${left ? left + ' روز دیگر' : 'همین حالا'} تمام می‌شود. اصل ${W.human('ton', s.principal)} + سود باقی‌مانده ${W.human('ton', W.stakeTotal(s) - s.claimed)} = ${W.human('ton', s.principal + W.stakeTotal(s) - s.claimed)}؛ این مقدار تون را در ولت آماده کن.`;
    await notice('warn', 'استیک', msg);
    await tell(OWNER, '⏰ ' + msg);
  }
}
/** استیک‌های سررسیدشدهٔ این کاربر، و چند مورد از بقیه. */
export async function settleDue(uid, others = 5) {
  await warnOwner();
  const now = epoch();
  await settle(await all("SELECT id,user_id FROM mk_stakes WHERE status='active' AND ends_at<=:n AND user_id=:u LIMIT 20", { n: now, u: uid }));
  if (others) await settle(await all("SELECT id,user_id FROM mk_stakes WHERE status='active' AND ends_at<=:n AND user_id!=:u ORDER BY ends_at LIMIT :l", { n: now, u: uid, l: others }));
}

async function state(uid) {
  const now = epoch();
  const rows = await all("SELECT * FROM mk_stakes WHERE user_id=:u ORDER BY CASE status WHEN 'active' THEN 0 ELSE 1 END, id DESC LIMIT 80", { u: uid });
  const items = rows.map(s => ({ id: s.id, amount: ton(s.principal), days: s.days, pct: s.pct_bp / 100, started_at: s.started_at, ends_at: s.ends_at, status: s.status,
    total_profit: ton(W.stakeTotal(s)), claimed: ton(s.claimed), claimable: s.status === 'active' ? ton(Math.max(0, W.stakeEarned(s, now) - s.claimed)) : 0 }));
  const act = rows.filter(s => s.status === 'active');
  return { on: await isOn(), min: await minTon(), min_claim: ton(MIN_CLAIM), plans: await plans(), about: await text(), balance: ton(await W.balance(uid, 'ton')), now,
    locked: ton(act.reduce((a, s) => a + s.principal, 0)), claimable: ton(act.reduce((a, s) => a + Math.max(0, W.stakeEarned(s, now) - s.claimed), 0)), items };
}

export async function stakeGet(ctx) { const { uid } = await guard(ctx); await settleDue(uid); return state(uid); }

export async function stakeOpen(ctx, _q, b) {
  const { uid } = await guard(ctx, true);
  if (!(await isOn())) err('استیک فعلاً بسته است.');
  const days = Number(b.days); if (!PLANS.some(p => p.days === days)) err('مدت نامعتبر است.');
  const bp = await bpOf(days); if (!bp) err('این مدت فعلاً فعال نیست.');
  if (Math.round(Number(b.pct) * 100) !== bp) err('درصد این پلن تغییر کرده؛ صفحه را تازه کن و دوباره تأیید کن.');
  const amt = W.toUnits('ton', b.amount); if (!amt || !Number.isSafeInteger(amt)) err('مقدار تون را درست وارد کن.');
  const min = await minTon(); if (amt < min * W.NANO) err(`حداقل استیک ${min} تون است.`);
  const n = await get("SELECT COUNT(*) AS n FROM mk_stakes WHERE user_id=:u AND status='active'", { u: uid });
  if (Number(n.n) >= MAX_ACTIVE) err(`حداکثر ${MAX_ACTIVE} استیک فعال هم‌زمان.`);
  const id = await W.stakeOpen(uid, amt, days, bp);
  if (!id) err('موجودی تون کیف پول کافی نیست.');
  await audit(uid, 'stake_open', id, `${ton(amt)} ton ${days}d ${bp / 100}%`);
  if (uid !== OWNER) await tell(OWNER, `🔒 استیک تازه #${id}: <b>${W.human('ton', amt)}</b> · ${days} روز · ${bp / 100}٪ · کاربر <code>${uid}</code>`);
  return { ok: true, id, state: await state(uid) };
}

export async function stakeClaim(ctx, _q, b) {
  const { uid } = await guard(ctx, true);
  const id = Number(b.id) || 0;
  const rows = await all("SELECT id FROM mk_stakes WHERE user_id=:u AND status='active'" + (id ? ' AND id=:i' : '') + ' ORDER BY id', id ? { u: uid, i: id } : { u: uid });
  let profit = 0, principal = 0;
  for (const s of rows) { const r = await W.stakeCollect(uid, s.id, MIN_CLAIM); profit += r.profit; principal += r.principal; }
  if (!profit && !principal) err(`هنوز سود قابل برداشت به ${ton(MIN_CLAIM)} تون نرسیده.`);
  return { ok: true, profit: ton(profit), principal: ton(principal), state: await state(uid) };
}

async function adminState() {
  const act = await all("SELECT * FROM mk_stakes WHERE status='active'");
  const users = await get('SELECT COALESCE(SUM(remaining),0) AS s FROM mk_lots WHERE cur=\'ton\'');
  return { on: await isOn(), min: await minTon(), plans: await plans(), about: await text(), max_pct: MAX_PCT,
    totals: { count: act.length, users: new Set(act.map(s => s.user_id)).size, principal: ton(act.reduce((a, s) => a + s.principal, 0)),
      profit_due: ton(act.reduce((a, s) => a + W.stakeTotal(s) - s.claimed, 0)), wallets: ton(Number(users.s)),
      paid_profit: ton(Number((await get('SELECT COALESCE(SUM(claimed),0) AS s FROM mk_stakes')).s)) } };
}
export async function stakeAdminGet(ctx) { const { uid } = await guard(ctx); ownerOnly(uid); await settleDue(uid, 30); return adminState(); }
export async function stakeAdminPost(ctx, _q, b) {
  const { uid } = await guard(ctx, true); ownerOnly(uid);
  const writes = [];
  const num = x => { const u = W.toUnits('ton', x === '' ? '0' : x); return u === null ? NaN : u / W.NANO; };
  for (const p of PLANS) {
    const raw = b.pct?.['d' + p.days]; if (raw === undefined) continue;
    const n = num(raw); if (!(n >= 0 && n <= MAX_PCT)) err(`درصد ${p.label} باید بین ۰ تا ${MAX_PCT} باشد.`);
    writes.push([`stake_pct_${p.days}`, Math.round(n * 100) / 100]);
  }
  if (b.min !== undefined) { const n = num(b.min); if (!(n >= FLOOR_MIN && n <= 1e6)) err(`حداقل استیک نمی‌تواند کمتر از ${FLOOR_MIN} تون باشد.`); writes.push(['stake_min', n]); }
  if (b.about !== undefined) writes.push(['stake_text', String(b.about).trim().slice(0, 1500)]);
  if (b.on !== undefined) writes.push(['stake_on', b.on ? '1' : '0']);
  for (const [k, v] of writes) await W.setSetting(k, v);
  if (b.on && !(await plans()).some(p => p.pct > 0)) { await W.setSetting('stake_on', '0'); err('اول برای حداقل یک مدت درصد بگذار.'); }
  await audit(uid, 'stake_admin', null, writes.map(w => w[0]).join(','));
  return adminState();
}
