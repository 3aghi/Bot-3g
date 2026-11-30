// «ممبر گسترده» در مینی‌اپ (منطق مشترک: lib/wide.js).
import { guard, err } from './guard.js';
import * as W from '../wallet/core.js';
import * as D from '../wide.js';

const wrap = async fn => { try { return await fn(); } catch (e) { if (e instanceof D.WideError) err(e.message); throw e; } };

export async function wideGet(ctx) {
  const { uid } = await guard(ctx);
  if (!(await D.enabled())) return { enabled: false, stats: { total: 0, active: 0, claimable: 0, paid: 0 }, packs: [], campaigns: [] };
  const packs = [];
  for (const n of D.PACKS) {
    const ton = (await D.orderPrice(n, 'ton')) / W.NANO, stars = await D.orderPrice(n, 'stars');
    if (ton || stars) packs.push({ n, ton, stars });
  }
  return { enabled: true, rate: await D.rate(), unit: await D.unit(), hold: await D.hold(), stats: await D.stats(uid), packs,
    campaigns: (await D.myCampaigns(uid)).map(c => ({ id: c.id, title: c.title, status: c.status, target: c.target, delivered: c.delivered })) };
}
export async function wideLink(ctx) {
  const { uid } = await guard(ctx, true);
  return wrap(async () => ({ link: (await D.personalLink(uid)).url }));
}
export async function wideClaim(ctx) {
  const { uid } = await guard(ctx, true);
  return wrap(async () => { const r = await D.claim(uid); return { members: r.members, ton: r.units / W.NANO }; });
}
export async function wideOrder(ctx, _q, b) {
  const { uid } = await guard(ctx, true);
  return wrap(async () => ({ id: await D.createOrder(uid, await D.resolveChat(null, String(b.chat || '')), b.n, String(b.cur || '')) }));
}
