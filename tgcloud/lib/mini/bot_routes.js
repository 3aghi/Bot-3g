// مسیرهای «ربات‌ها / ساخت» مینی‌اپ (همان شکل داده‌ای که رابط v32 انتظار دارد).
import { notice } from '../notices.js';
import * as F from '../factory.js';
import { findBotKind } from '../catalog.js';
import * as W from '../wallet/core.js';
import { catalog, kindsGet } from './build_routes.js';
// بدون میزبان (Telegram Serverless) فقط نمای «صادقانهٔ» خواندنی در دسترس است.
import * as Plain from './bots_plain.js';
import { isAllowed, isExempt } from '../access.js';
import { guard, err, ownerOnly } from './guard.js';

const run = async fn => { try { return await fn(); } catch (e) { if (e instanceof F.FactoryError) err(e.message); throw e; } };
async function builder(ctx, write = true) { const g = await guard(ctx, write); if (!(await isAllowed(g.uid))) err('دسترسی شما به کارخانه فعال نیست.', 403); return g; }

function leftText(r) {
  const at = F.subscription(r).expiresAt; if (!at) return '';
  const d = Math.ceil((at - Date.now() / 1000) / 86400);
  return d > 0 ? `${d} روز` : 'منقضی';
}
const view = r => ({ id: r.id, name: r.displayName, username: r.botUsername || '', kind: r.kind, kind_name: findBotKind(r.kind)?.name || r.kind, status: r.status === 'running' ? 'running' : 'stopped', left: leftText(r), mine: true });
const ORDER = ['member13', 'selfbot', 'gifthunter', 'groupmgr', 'saghipool', 'mediabot', 'anonbot', 'contest', 'storebuilder', 'gamebot', 'ultrabot', 'reactionbot', 'uploader', 'talkbot'];
const mine = async uid => (F.host() ? (await F.listBots(uid)).filter(r => r.deploymentRef) : []); // بدون میزبان، ربات فرزندی وجود ندارد
async function statsOf(row) { try { return (await F.host()?.stats(row.deploymentRef)) || {}; } catch { return {}; } }

export async function overview(ctx, q, d, p) {
  if (!F.host()) return Plain.overview(ctx, q, d, p);
  const { uid } = await guard(ctx);
  const bots = await mine(uid), stats = await Promise.all(bots.slice(0, 20).map(statsOf));
  return { bots: bots.length, running: bots.filter(b => b.status === 'running').length, groups: stats.reduce((a, s) => a + (s.groups || 0), 0), users: stats.reduce((a, s) => a + (s.users || 0), 0) };
}
export async function bots(ctx, q, d, p) {
  if (!F.host()) return Plain.listBots(ctx, q, d, p);
  const { uid } = await guard(ctx); return { bots: (await mine(uid)).map(view) }; }
async function accountFlags(row) {
  const st = await F.accountInfo(row);
  return { api_ok: !!st.creds, acct: st.table ? { creds: !!st.creds, ready: !!st.ready, login: !!st.creds, extra: st.extra || null, extra_max: st.extra_max || 0 } : null };
}
async function upgradeGroups(row) {
  const g = new Map(), shared = !!(await W.sharedApi());
  for (const o of await F.upgradeOptions(row)) {
    if (!g.has(o.tier)) g.set(o.tier, { tier: o.tier, name: F.tierLabel(row.kind, o.tier), info: '', needs_api: W.accountNeed(row.kind, o.tier) && !shared, options: [] });
    g.get(o.tier).options.push({ days: o.days, ton: o.ton / W.NANO, stars: Math.trunc(o.stars) });
  }
  return [...g.values()];
}
export async function botDetail(ctx, q, d, p) {
  if (!F.host()) return Plain.botDetail(ctx, q, d, p);
  const { uid } = await guard(ctx);
  return run(async () => {
    const row = await F.ownedBot(uid, (p.bot_id ?? p.id)), s = await statsOf(row), sub = F.subscription(row);
    const plans = sub.expiresAt ? (await W.planOptions(row.kind, 'normal', true)).map(o => ({ days: o.days, ton: o.ton / W.NANO, stars: Math.trunc(o.stars) })) : [];
    return { ...view(row), status_label: row.status === 'running' ? 'روشن' : 'خاموش', stats: { users: s.users || 0, groups: s.groups || 0, channels: 0, members: 0, activity: s.activity || 0, items: s.items || [], groups_list: [], members_label: 'اعضای چت‌ها' },
      plans, tier: F.tierOf(row), tier_label: F.tierLabel(row.kind, F.tierOf(row)), upgrades: await upgradeGroups(row), ...(await accountFlags(row)), free: !sub.expiresAt || (W.FREE_TIER_KINDS.includes(row.kind) && F.tierOf(row) === 'normal'), free_days: sub.expiresAt ? Math.max(0, Math.ceil((sub.expiresAt - Date.now() / 1000) / 86400)) : 0, left_days: sub.expiresAt ? Math.max(0, Math.ceil((sub.expiresAt - Date.now() / 1000) / 86400)) : 0, expired: Boolean(sub.expiresAt) && sub.expiresAt < Date.now() / 1000, can_delete: true };
  });
}
export async function botRenew(ctx, q, d, p) {
  if (!F.host()) return Plain.botRenew(ctx, q, d, p);
  const { uid } = await builder(ctx); return run(() => F.renewBot(uid, (p.bot_id ?? p.id), d.days, d.cur)); }
export async function botUpgrade(ctx, q, d, p) {
  if (!F.host()) return Plain.botUpgrade(ctx, q, d, p);
  const { uid } = await builder(ctx); return run(() => F.upgradeBot(uid, (p.bot_id ?? p.id), String(d.tier || ''), String(d.cur || ''), Number(d.days || 0), { api_id: d.api_id, api_hash: d.api_hash })); }
export async function botAccount(ctx, q, d, p) {
  if (!F.host()) throw new Error('ورود اکانت فقط روی میزبان فعال است.');
  const { uid } = await builder(ctx);
  return run(() => F.accountLogin(uid, (p.bot_id ?? p.id), { step: d.step, slot: d.slot, phone: d.phone, hash: d.hash, code: d.code, password: d.password }));
}
export async function botAction(ctx, q, d, p) {
  if (!F.host()) return Plain.botAction(ctx, q, d, p);
  const { uid } = await builder(ctx); return run(() => F.botAction(uid, (p.bot_id ?? p.id), String(d.action || ''))); }

export async function kinds(ctx, q, d, p) {
  if (!F.host()) { const r = await kindsGet(ctx, q, d, p); return { ...r, hosted: false, managed: false, kinds: r.kinds.map(k => ({ ...k, ready: false, not_ready_reason: 'برای اجرای ربات فرزند، میزبان Cloudflare باید راه‌اندازی شود.' })) }; }
  const { uid } = await guard(ctx);
  const exempt = await isExempt(uid), list = [];
  for (const id of ORDER) {
    const c = await catalog(Number(uid), id);
    const paid = !c.free_tier && c.tiers.some(t => t.options.length);
    list.push({ ...c, priced: !exempt && (c.free_tier || paid), build: c.free_tier ? { ton: 0, stars: 0 } : c.build, ready: Boolean(F.host()) && Boolean(F.RUNNABLE[id]), auto: exempt || !paid });
  }
  list.sort((a, b) => Number(b.ready) - Number(a.ready));
  return { allowed: Boolean(F.host()) && (await isAllowed(uid)), exempt, managed: Boolean(F.host()) && (await F.canManage()), hosted: Boolean(F.host()), kinds: list, wallet: await walletView(uid) };
}
const walletView = async uid => { const b = await W.balances(Number(uid)); return { ton: b.ton / W.NANO, stars: b.stars }; };
export async function buildToken(ctx, _q, d) { await builder(ctx); return run(async () => { const { bot } = await F.verifyToken(d.token); return { username: bot.username || '', name: bot.first_name || '' }; }); }
export async function buildCreate(ctx, _q, d) {
  if (!F.host()) { await guard(ctx); err('ساخت ربات به زیرساخت provisioning (میزبان Cloudflare) نیاز دارد؛ راهنما: SETUP.fa.md', 501); }
  const { uid } = await builder(ctx);
  return run(async () => {
    const r = await F.createBot(uid, String(d.kind || ''), d.token, { tier: d.tier, days: d.days, cur: d.cur, coupon: d.coupon, api_id: d.api_id, api_hash: d.api_hash });
    return { ok: true, bot_id: r.id, username: r.username, started: true, wallet: await walletView(uid) };
  });
}
export async function buildManaged(ctx, _q, d) { const { uid } = await builder(ctx); return run(() => F.prepareManaged(uid, String(d.kind || ''))); }

// ── ربات‌های Telegram Serverless (فقط مالک کارخانه). توکن فقط به میزبان فرستاده می‌شود و اینجا ذخیره نمی‌شود. ──
async function tg(ctx, write, op, a) {
  const { uid } = await guard(ctx, write); ownerOnly(uid);
  const h = F.host(); if (!h?.tg) err('میزبان کارخانه در دسترس نیست.');
  let out;
  try { out = await h.tg(op, a); } catch (e) {
    await notice('error', 'Telegram Serverless', `${op}${a.kind ? ' ' + a.kind : ''}${a.id ? ' ' + a.id : ''}: ${String(e?.message || e)}`);
    err(String(e?.message || e));
  }
  for (const x of out?.newErrors || []) await notice('error', 'Telegram Serverless ← ' + x.name, x.error);
  return out;
}
export const tgList = ctx => tg(ctx, false, 'list', {});
export const tgAction = (ctx, _q, b) => {
  const op = String(b?.action || '');
  if (!['install', 'update', 'app', 'remove', 'power', 'live'].includes(op)) err('عمل نامعتبر.');
  return tg(ctx, true, op, { token: String(b.token || ''), kind: String(b.kind || ''), id: String(b.id || ''), on: !!b.on });
};
