// چک‌ها در مینی‌اپ (تب درآمد): فهرست فعال‌ها، ساخت، فعال‌سازی، لغو.
import { guard, err, tell, esc, motherUsername, OWNER } from './guard.js';
import * as C from '../checks.js';
import * as W from '../wallet/core.js';
import { HOST_URL } from '../host_remote.js';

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
    return { ok: true, id: Number(check.id), total: C.fmtMoney(check.cur, check.cur === 'ton' ? total / W.NANO : total), link: `https://t.me/${await motherUsername()}?start=chk${check.id}_${uid}` };
  });
}
export async function checkClaim(ctx, _q, d) {
  const { uid, u } = await guard(ctx, true);
  return wrap(async () => {
    const r = await C.claim(uid, d?.id, { ref: d?.ref, dev: d?.dev, a: d?.a });
    if (!r.ok) return r;
    const cv = x => (r.check.cur === 'ton' ? x / W.NANO : x);
    if (r.paid.refUser && r.paid.ref > 0) await tell(r.paid.refUser, `🎁 <b>جایزهٔ دعوت چک #${r.check.id}</b>\n${esc(u.first_name || uid)} با لینک تو چک را فعال کرد؛ <b>${C.fmtMoney(r.check.cur, cv(r.paid.ref))}</b> به کیف پولت اضافه شد.`);
    return { ok: true, id: r.check.id, got: cv(r.paid.act), cur: r.check.cur, ref_paid: r.paid.refUser ? cv(r.paid.ref) : 0 };
  });
}
export async function checkCancel(ctx, _q, d) {
  const { uid } = await guard(ctx, true);
  return wrap(async () => { const r = await C.cancelCheck(uid, d?.id); return { ok: true, back: r.free ? 0 : (r.cur === 'ton' ? r.back / W.NANO : r.back), cur: r.cur }; });
}
