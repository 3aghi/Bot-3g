// مسیرهای قفل ورود در مینی‌اپ: وضعیت، کپچا، پاسخ. اعمال روی تب‌ها در router.js (tabOf + scopeNeed).
import { guard, err, tell, esc, motherUsername, OWNER } from './guard.js';
import { restrictOf, RESTRICT_MSG, ticketAdd } from '../gate.js';
import { notice } from '../notices.js';
import * as C from '../checks.js';
import * as W from '../wallet/core.js';
import { HOST_URL } from '../host_remote.js';
import { miniStatus, newCaptcha, passCaptcha, scopeNeed } from '../gate.js';

// مسیر API ← تب. مسیرهایی که اینجا نیستند (me/overview/bots/admin/gate/...) بدون قفل‌اند تا مینی‌اپ بالا بیاید.
const MAP = [
  [/^\/api\/mini\/(build|apicreds)(\/|$)/, 'build'], [/^\/api\/mini\/bots\/[^/]+/, 'build'],
  [/^\/api\/mini\/market(\/|$)/, 'market'],
  [/^\/api\/mini\/(fun|pvp|wheel)(\/|$)/, 'fun'],
  [/^\/api\/mini\/(income|checks|stake|wide|react|boost|tasks|linkdoni|billboards)(\/|$)/, 'earn'],
  [/^\/api\/mini\/(wallet|deposit|withdraw|transfer|support)(\/|$)/, 'home']
];
export const tabOf = path => { for (const [re, t] of MAP) if (re.test(path)) return t; return ''; };

/** از dispatch: اگر قفل ورود برای این تب فعال است و کاربر کامل نکرده، خطای GATE می‌دهد. */
export async function enforce(ctx, path) {
  const tab = tabOf(path); if (!tab) return;
  const u = ctx?.initData?.user; if (!u?.id) return; // احراز هویت را خود guard رد می‌کند
  if (tab === 'earn' && Number(u.id) !== OWNER && (await restrictOf(u.id)).earn) err(RESTRICT_MSG, 403);
  const need = await scopeNeed(tab, u);
  if (need.length) err('GATE:' + tab, 403);
}
export async function gateStatus(ctx, q) { const { u } = await guard(ctx); return miniStatus(u, { dev: q?.dev, force: q?.force === '1' }); }
export async function gateCaptcha(ctx) { const { uid } = await guard(ctx); return newCaptcha(uid); }
export async function gateAnswer(ctx, _q, b) {
  const { u } = await guard(ctx, true);
  const r = await passCaptcha(u, b?.a, b?.dev);
  if (!r.ok) { const c = await newCaptcha(u.id); return { ok: false, error: r.error, captcha: c }; }
  return { ok: true };
}

// ───── چک‌ها (تب درآمد) ─────
// چک‌ها در مینی‌اپ (تب درآمد): فهرست فعال‌ها، ساخت، فعال‌سازی، لغو.

const wrap = async fn => { try { return await fn(); } catch (e) { if (e instanceof C.CkErr) err(e.message); throw e; } };

export async function checksGet(ctx) {
  const { uid } = await guard(ctx);
  const mu = await motherUsername();
  return { active: await C.listActive(uid), mine: await C.listMine(uid), bot: mu, ip_url: HOST_URL + '/ipcheck', max_ch: C.MAX_CH, max_n: C.MAX_N, balance: await W.balances(uid), is_owner: Number(uid) === OWNER };
}
export async function checkCreate(ctx, _q, d) {
  const { uid } = await guard(ctx, true);
  return wrap(async () => {
    const { check, total } = await C.createCheck(uid, d || {});
    return { ok: true, id: Number(check.id), total: C.fmtMoney(check.cur, check.cur === 'ton' ? total / W.NANO : total), link: await C.refLink(check.id, uid) };
  });
}
export async function checkClaim(ctx, _q, d) {
  const { uid, u } = await guard(ctx, true);
  return wrap(async () => {
    const r = await C.claim(uid, d?.id, { a: d?.a });
    if (!r.ok) return r;
    const cv = x => (r.check.cur === 'ton' ? x / W.NANO : x);
    if (r.paid.refUser && r.paid.ref > 0) await tell(r.paid.refUser, `🎁 <b>جایزهٔ دعوت چک</b>\n${esc(u.first_name || uid)} با لینک تو چک را فعال کرد؛ <b>${C.fmtMoney(r.check.cur, cv(r.paid.ref))}</b> به کیف پولت اضافه شد.\n<blockquote>${r.check.cur === 'usd' ? '💡 موجودی دلاری برای خرید محصولات دلاری است؛ قابل برداشت نیست.' : '💡 این پول واقعی است؛ برای برداشت به مینی‌اپ برو.'}</blockquote>`);
    return { ok: true, id: r.check.id, got: cv(r.paid.act), cur: r.check.cur, ref_paid: r.paid.refUser ? cv(r.paid.ref) : 0 };
  });
}
export async function checkCancel(ctx, _q, d) {
  const { uid } = await guard(ctx, true);
  return wrap(async () => { const r = await C.cancelCheck(uid, d?.id); return { ok: true, back: r.free ? 0 : (r.cur === 'ton' ? r.back / W.NANO : r.back), cur: r.cur }; });
}
export async function checkVerify(ctx, _q, d) {
  const { uid } = await guard(ctx, true);
  return wrap(() => C.verifyNet(uid, d?.id, d?.dev));
}
export async function checkLink(ctx, _q, d) {
  const { uid } = await guard(ctx);
  return wrap(async () => ({ ok: true, link: await C.refLink(Number(d?.id), uid) }));
}
export async function checkTicket(ctx) { const { uid } = await guard(ctx); return { ticket: await C.ipTicket(uid) }; }
export async function checkPending(ctx) { const { uid } = await guard(ctx); return { id: await C.pendingVerify(uid) }; }
// پیام به مدیر (حتی برای کاربر مسدود): فقط هویت تلگرام بررسی می‌شود.
export async function ticketSend(ctx, _q, d) {
  const u = ctx?.initData?.user; if (!u?.id) err('احراز هویت تلگرام معتبر نیست؛ مینی‌اپ را دوباره باز کن.', 401);
  let t; try { t = await ticketAdd(u.id, d?.text); } catch (e) { err(e.message); }
  await notice('info', `پیام کاربر`, `${u.first_name || ''} (${u.id}): ${t.text}`.slice(0, 480));
  await tell(OWNER, `📨 <b>پیام کاربر</b>\n${esc(u.first_name || '')} <code>${u.id}</code>${u.username ? ' @' + esc(u.username) : ''}\n\n${esc(t.text)}`, { inline_keyboard: [[{ text: '✉️ پاسخ', callback_data: `tk:r:${t.id}`, style: 'success' }, { text: '🗑 بستن', callback_data: `tk:c:${t.id}` }], [{ text: '🛡 پنل کاربر', callback_data: `fd:u:${u.id}`, style: 'danger' }, { text: '✅ رفع محدودیت', callback_data: `fd:free:${u.id}` }]] });
  return { ok: true, id: t.id };
}
