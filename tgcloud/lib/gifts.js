/**
 * بازار گیفت (دلاری). دو تب مستقل که مالک جدا خاموش/روشن می‌کند (پیش‌فرض خاموش):
 *  ۱) «خرید گیفت» (shop): گیفت‌های استارزی تلگرام (getAvailableGifts) را کاربر با دلار می‌خرد؛ ربات با استارز خودش sendGift می‌زند.
 *     قیمت = star_count × stars_usd × (۱+markup٪). شکست ارسال ← بازگشت کامل پول.
 *  ۲) «گیفت کلکسیونی» (coll): گیفت‌های یکتا در اکانت Business مالک (vault). کاربر گیفت به اکانت می‌فرستد ← business_message
 *     (gift/unique_gift) ← به نام فرستنده ثبت (اگر فرستنده کاربر ربات نبود/خود مالک بود ← موجودی مالک/فروشگاه).
 *     موجودی کاربر: لیست‌کردن (قیمت به $ یا TON؛ TON در لحظهٔ فروش با نرخ روز به $ تبدیل می‌شود)، خرید، برداشت (کارمزد $)،
 *     گیفت معمولی: تبدیل به $ (convertGiftToStars). کارمزد معامله از فروشنده کم و به مالک می‌رسد.
 * امنیت: هر انتقال وضعیت با UPDATE … WHERE status=… RETURNING (اتمیک)؛ خرید با payMany در یک تراکنش دفتر؛ بازیابی نیمه‌کاره در giftTick.
 */
import * as W from './wallet/core.js';
import { toMicroUsd, usdPrice, MICRO } from './wallet/rates.js';
import { all, get, run, epoch } from './wallet/sql.js';
import { tg, send } from './sb/kit.js';
import { notice } from './notices.js';
import { OWNER, guard, ownerOnly, err, audit } from './mini/guard.js';
import { all as sqlAll } from './wallet/sql.js';

let ready = false;
export async function ensure() {
  if (ready) return; await run(`CREATE TABLE IF NOT EXISTS mk_gifts (
    id INTEGER PRIMARY KEY AUTOINCREMENT, owned_id TEXT NOT NULL UNIQUE, owner_uid INTEGER NOT NULL DEFAULT 0, kind TEXT NOT NULL DEFAULT 'unique',
    name TEXT NOT NULL DEFAULT '', meta TEXT NOT NULL DEFAULT '{}', status TEXT NOT NULL DEFAULT 'held', list_cur TEXT NOT NULL DEFAULT '', list_amt INTEGER NOT NULL DEFAULT 0,
    buyer INTEGER NOT NULL DEFAULT 0, paid INTEGER NOT NULL DEFAULT 0, seller_paid INTEGER NOT NULL DEFAULT 0, src_uid INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL)`);
  ready = true;
}
const num = async (k, d) => { const v = Number(await W.setting(k, String(d))); return Number.isFinite(v) && v >= 0 ? v : d; };
export const shopOn = async () => (await W.setting('gift_shop_on', '0')) === '1';
export const collOn = async () => (await W.setting('gift_coll_on', '0')) === '1';
export const fees = async () => ({ buy_pct: await num('gift_buy_fee', 5), wd_usd: await num('gift_wd_fee_usd', 0.5), markup_pct: await num('gift_shop_markup', 10), min_list_usd: await num('gift_min_list_usd', 0.5) });
export const vaultConn = () => W.setting('vault_conn', '');
const j = s => { try { return JSON.parse(s || '{}'); } catch { return {}; } };
const usdOf = m => Math.round(m) / MICRO;

// ───────── اتصال اکانت مالک (Telegram Business) ─────────
export async function onVaultConnection(bc) {
  if (Number(bc?.user?.id) !== OWNER) return false;
  if (!bc.is_enabled) { await W.setSetting('vault_conn', ''); await notice('warn', 'اکانت گیفت', 'اتصال Business اکانت مالک قطع شد.'); return true; }
  await W.setSetting('vault_conn', bc.id); await W.setSetting('vault_rights', JSON.stringify(bc.rights || {}));
  const ok = bc.rights?.can_view_gifts_and_stars && bc.rights?.can_transfer_and_upgrade_gifts;
  await send(bc.user_chat_id || OWNER, `🎁 <b>اکانت گیفت وصل شد</b>\n${ok ? 'دسترسی‌ها کامل است.' : '⚠️ برای کار کامل در تنظیمات Business این مجوزها را روشن کن: «دیدن گیفت‌ها و استارز» و «انتقال و ارتقای گیفت‌ها».'}\nبرای همگام‌سازی گیفت‌های فعلی: مینی‌اپ ← تنظیمات گیفت ← همگام‌سازی.`);
  return true;
}
// ───────── ثبت گیفت ورودی ─────────
export async function addGift(g, ownerUid, src) {
  await ensure(); const gi = g.unique_gift || g.gift; if (!gi) return null;
  const owned = String(g.owned_gift_id || gi.owned_gift_id || ''); if (!owned) return null;
  const uniq = !!g.unique_gift || gi.base_name !== undefined || g.gift?.base_name !== undefined;
  const raw = g.unique_gift?.gift || g.gift?.gift || g.gift;
  const meta = uniq ? { name: raw?.name, base: raw?.base_name, number: raw?.number, transfer: g.transfer_star_count || 0 } : { stars: raw?.star_count || 0, convert: g.convert_star_count || 0, emoji: raw?.sticker?.emoji || '🎁' };
  const name = uniq ? `${raw?.base_name || 'گیفت'} #${raw?.number ?? ''}` : `${meta.emoji} گیفت ${meta.stars}⭐`;
  const r = await all('INSERT INTO mk_gifts(owned_id,owner_uid,kind,name,meta,status,src_uid,created_at) VALUES(:o,:u,:k,:n,:m,\'held\',:s,:c) ON CONFLICT(owned_id) DO NOTHING RETURNING id', { o: owned, u: ownerUid, k: uniq ? 'unique' : 'regular', n: name, m: JSON.stringify(meta), s: src || 0, c: epoch() });
  return r.length ? { id: r[0].id, name, uniq } : null;
}
export async function onVaultMessage(msg) {
  const conn = await vaultConn(); if (!conn || msg.business_connection_id !== conn) return false;
  const g = msg.unique_gift || msg.gift; if (!g) return false;
  const from = Number(msg.from?.id || 0);
  const known = from && from !== OWNER ? await get('SELECT 1 AS x FROM mk_users WHERE user_id=:u', { u: from }) : null;
  const owner = known ? from : 0; // ناشناس/خود مالک/استارت‌نکرده ← برای خود اکانت (فروشگاه)
  const r = await addGift(msg.unique_gift ? { ...msg.unique_gift, unique_gift: msg.unique_gift } : { ...msg.gift, gift: msg.gift }, owner, from);
  if (r) { if (owner) await send(owner, `🎁 گیفت <b>${r.name}</b> به موجودی‌ات اضافه شد.\nاز مینی‌اپ ← بازار ← گیفت کلکسیونی می‌توانی لیست کنی یا برداشت کنی.`); else await notice('info', 'گیفت ورودی', `${r.name} (فرستنده ${from || 'نامشخص'}) به موجودی اکانت اضافه شد.`); }
  return true;
}
/** همگام‌سازی کامل: گیفت‌های موجود در اکانت که ثبت نشده‌اند به نام فروشگاه (مالک) ثبت می‌شوند. */
export async function syncVault() {
  await ensure(); const conn = await vaultConn(); if (!conn) throw new Error('اکانت Business وصل نیست.');
  let off = '', added = 0;
  for (let i = 0; i < 20; i++) {
    const r = await tg('getBusinessAccountGifts', { business_connection_id: conn, limit: 100, ...(off ? { offset: off } : {}) });
    if (!r.ok) throw new Error('getBusinessAccountGifts: ' + r.err);
    for (const og of r.r?.gifts || []) { const x = og.type === 'unique' ? { unique_gift: og.gift, owned_gift_id: og.owned_gift_id, transfer_star_count: og.transfer_star_count } : { gift: og.gift, owned_gift_id: og.owned_gift_id, convert_star_count: og.convert_star_count }; if (await addGift(x, 0, 0)) added++; }
    off = r.r?.next_offset; if (!off) break;
  }
  return added;
}
// ───────── تب ۱: خرید گیفت استارزی ─────────
export async function catalog() {
  let c = j(await W.setting('gift_catalog', '')); if (c.t && epoch() - c.t < 600 && c.items?.length) return c.items;
  const r = await tg('getAvailableGifts', {}); if (!r.ok) throw new Error('فهرست گیفت‌ها در دسترس نیست.');
  const items = (r.r?.gifts || []).filter(g => !g.is_unlimited_hidden).map(g => ({ id: g.id, stars: g.star_count, emoji: g.sticker?.emoji || '🎁', left: g.remaining_count ?? null })).sort((a, b) => a.stars - b.stars);
  await W.setSetting('gift_catalog', JSON.stringify({ t: epoch(), items })); return items;
}
export async function shopPrice(stars) { const f = await fees(), su = Number(await W.setting('stars_usd', '0.013')); return Math.ceil(stars * su * (1 + f.markup_pct / 100) * 100 - 1e-6) * 10000; } // گرد به سنت
export async function buyShop(uid, giftId, to) {
  if (!(await shopOn())) throw new Error('این بخش فعلاً غیرفعال است.');
  const g = (await catalog()).find(x => String(x.id) === String(giftId)); if (!g) throw new Error('گیفت پیدا نشد.');
  to = Number(to) || uid; if (!Number.isInteger(to) || to <= 0) throw new Error('آیدی گیرنده نامعتبر است.');
  const price = await shopPrice(g.stars); const ref = `gshop:${uid}:${epoch()}:${g.id}`;
  const used = await W.spend(uid, 'usd', price, `gift ${g.stars}⭐`, ref); if (!used) throw new Error(`موجودی کافی نیست (لازم: ${W.fmt('usd', price)}).`);
  const r = await tg('sendGift', { user_id: to, gift_id: g.id, text: 'از ساقی' });
  if (!r.ok) { await W.refund(uid, 'usd', used); await notice('error', 'خرید گیفت', `sendGift ناموفق: ${r.err}`.slice(0, 300)); throw new Error('ارسال گیفت ناموفق بود؛ پولت برگشت. (' + String(r.err).slice(0, 80) + ')'); }
 
  return { price, to };
}
// ───────── تب ۲: کلکسیونی ─────────
export async function listUnique() {
  await ensure(); return (await all("SELECT id,owner_uid,name,meta,list_cur,list_amt FROM mk_gifts WHERE kind='unique' AND status='listed' ORDER BY id DESC LIMIT 100")).map(r => ({ ...r, meta: j(r.meta) }));
}
export async function mine(uid) { await ensure(); return (await all("SELECT id,kind,name,meta,status,list_cur,list_amt FROM mk_gifts WHERE owner_uid=:u AND status IN ('held','listed') ORDER BY id DESC LIMIT 200", { u: uid })).map(r => ({ ...r, meta: j(r.meta) })); }
export async function priceMicro(g) { if (g.list_cur === 'usd') return g.list_amt; const m = await toMicroUsd('ton', g.list_amt); if (m == null) throw new Error('نرخ لحظه‌ای TON در دسترس نیست.'); return Math.ceil(m / 10000 - 1e-6) * 10000; }
export function parseListPrice(cur, raw) {
  const s = String(raw ?? '').trim().replace(/[۰-۹]/g, c => '۰۱۲۳۴۵۶۷۸۹'.indexOf(c)).replace('٫', '.');
  if (!/^\d+(\.\d{1,9})?$/.test(s)) throw new Error('قیمت نامعتبر است.'); const n = Number(s); if (!(n > 0) || n > 1e7) throw new Error('قیمت نامعتبر است.');
  if (cur === 'ton') return Math.round(n * 1e9); if (cur === 'usd') return Math.round(n * 100) * 10000; throw new Error('واحد قیمت: usd یا ton');
}
export async function listGift(uid, id, cur, raw, asOwner = false) {
  if (!(await collOn())) throw new Error('این بخش فعلاً غیرفعال است.'); await ensure();
  const amt = parseListPrice(cur, raw), f = await fees();
  const approx = cur === 'usd' ? amt : await toMicroUsd('ton', amt); if (approx == null) throw new Error('نرخ TON در دسترس نیست.');
  if (approx < f.min_list_usd * MICRO) throw new Error(`حداقل قیمت ${f.min_list_usd}$ است.`);
  const r = await all("UPDATE mk_gifts SET status='listed',list_cur=:c,list_amt=:a,at=:t WHERE id=:i AND owner_uid=:u AND kind='unique' AND status='held' RETURNING id", { c: cur, a: amt, t: epoch(), i: id, u: asOwner ? 0 : uid });
  if (!r.length) throw new Error('این گیفت قابل لیست‌شدن نیست.'); return true;
}
export async function unlistGift(uid, id, asOwner = false) {
  const r = await all("UPDATE mk_gifts SET status='held',list_cur='',list_amt=0 WHERE id=:i AND owner_uid=:u AND status='listed' RETURNING id", { i: id, u: asOwner ? 0 : uid }); if (!r.length) throw new Error('لیست پیدا نشد.'); return true;
}
export async function buyUnique(uid, id) {
  if (!(await collOn())) throw new Error('این بخش فعلاً غیرفعال است.'); await ensure();
  const g0 = await get("SELECT * FROM mk_gifts WHERE id=:i AND status='listed' AND kind='unique'", { i: id }); if (!g0) throw new Error('این گیفت دیگر برای فروش نیست.');
  if (Number(g0.owner_uid) === uid) throw new Error('گیفت خودت را نمی‌توانی بخری.');
  const price = await priceMicro(g0), claimAt = epoch();
  const c = await all("UPDATE mk_gifts SET status='sale',buyer=:b,paid=0,seller_paid=0,at=:t WHERE id=:i AND status='listed' AND list_amt=:a RETURNING id,owner_uid", { b: uid, i: id, a: g0.list_amt, t: claimAt });
  if (!c.length) throw new Error('این گیفت همین الان فروخته شد یا قیمتش عوض شد.');
  const seller = Number(c[0].owner_uid) || OWNER, fee = Math.floor(price * (await fees()).buy_pct / 100);
  let ok = false;
  try { ok = await W.payMany(uid, 'usd', [[seller, price - fee], [OWNER, fee]], `gift #${id}`, `gcoll:${id}:${claimAt}`); } catch (e) { ok = false; }
  if (!ok) { await run("UPDATE mk_gifts SET status='listed',buyer=0 WHERE id=:i AND status='sale' AND paid=0", { i: id }); throw new Error(`موجودی کافی نیست (لازم: ${W.fmt('usd', price)}).`); }
  await run("UPDATE mk_gifts SET paid=1,seller_paid=1 WHERE id=:i", { i: id });
  await run("UPDATE mk_gifts SET owner_uid=:b,status='held',list_cur='',list_amt=0,buyer=0,paid=0,seller_paid=0 WHERE id=:i AND status='sale'", { b: uid, i: id });
  if (seller !== OWNER) await send(seller, `💰 گیفت <b>${g0.name}</b> فروخته شد: +${W.fmt('usd', price - fee)} (کارمزد ${W.fmt('usd', fee)})`);
  return { price, name: g0.name };
}
export async function withdraw(uid, id) {
  await ensure(); const conn = await vaultConn(); if (!conn) throw new Error('برداشت فعلاً ممکن نیست (اکانت گیفت وصل نیست).');
  const g = await get("SELECT * FROM mk_gifts WHERE id=:i AND owner_uid=:u AND status='held' AND kind='unique'", { i: id, u: uid }); if (!g) throw new Error('این گیفت قابل برداشت نیست.');
  const f = (await fees()).wd_usd, fee = Math.round(f * 100) * 10000;
  const c = await all("UPDATE mk_gifts SET status='out' WHERE id=:i AND owner_uid=:u AND status='held' RETURNING id", { i: id, u: uid }); if (!c.length) throw new Error('این گیفت قابل برداشت نیست.');
  let used = null; if (fee > 0) { used = await W.spend(uid, 'usd', fee, `gift withdraw #${id}`, `gwd:${id}`); if (!used) { await run("UPDATE mk_gifts SET status='held' WHERE id=:i", { i: id }); throw new Error(`برای هزینهٔ برداشت ${W.fmt('usd', fee)} موجودی لازم است.`); } }
  const meta = j(g.meta);
  const r = await tg('transferGift', { business_connection_id: conn, owned_gift_id: g.owned_id, new_owner_chat_id: uid, ...(meta.transfer ? { star_count: meta.transfer } : {}) });
  if (!r.ok) { if (used) await W.refund(uid, 'usd', used); await run("UPDATE mk_gifts SET status='held' WHERE id=:i", { i: id }); await notice('error', 'برداشت گیفت', `transferGift: ${r.err}`.slice(0, 300)); throw new Error('انتقال گیفت ناموفق بود؛ هزینه برگشت. (' + String(r.err).slice(0, 80) + ')'); }
  await run("UPDATE mk_gifts SET status='withdrawn' WHERE id=:i", { i: id }); return { fee };
}
export async function convertRegular(uid, id, asOwner = false) {
  await ensure(); const conn = await vaultConn(); if (!conn) throw new Error('اکانت گیفت وصل نیست.');
  const owner = asOwner ? 0 : uid;
  const c = await all("UPDATE mk_gifts SET status='conv' WHERE id=:i AND owner_uid=:u AND kind='regular' AND status='held' RETURNING owned_id,meta", { i: id, u: owner }); if (!c.length) throw new Error('این گیفت قابل تبدیل نیست.');
  const r = await tg('convertGiftToStars', { business_connection_id: conn, owned_gift_id: c[0].owned_id });
  if (!r.ok) { await run("UPDATE mk_gifts SET status='held' WHERE id=:i", { i: id }); throw new Error('تبدیل ناموفق بود: ' + String(r.err).slice(0, 80)); }
  const stars = j(c[0].meta).convert || 0, micro = Math.floor(stars * Number(await W.setting('stars_usd', '0.013')) * 100) * 10000;
  await run("UPDATE mk_gifts SET status='converted' WHERE id=:i", { i: id });
  if (micro > 0) await W.wideCredit(asOwner ? OWNER : uid, 'usd', micro, 'gift', `convert #${id}`, 'gift_convert');
  return { micro };
}
/** بازیابی خریدهای نیمه‌کاره (قطع در میانهٔ خرید) */
export async function giftTick() {
  await ensure(); const t = epoch();
  for (const g of await all("SELECT id,paid,at,buyer FROM mk_gifts WHERE status='sale' AND at<:t LIMIT 20", { t: t - 180 })) {
    const charged = g.paid || await get("SELECT 1 AS x FROM mk_tx WHERE ref=:r AND user_id=:u AND kind='purchase' AND amount<0 LIMIT 1", { r: `gcoll:${g.id}:${g.at}`, u: g.buyer });
    if (charged) await run("UPDATE mk_gifts SET owner_uid=buyer,status='held',list_cur='',list_amt=0,buyer=0,paid=0 WHERE id=:i AND status='sale' AND paid=1", { i: g.id });
    else await run("UPDATE mk_gifts SET status='listed',buyer=0 WHERE id=:i AND status='sale' AND paid=0", { i: g.id });
  }
}

// ───────── مسیرهای مینی‌اپ (ادغام‌شده از gift_routes.js) ─────────
const fmtU = x => Number(x) / 1e6;
const amtOf = g => g.list_cur === 'ton' ? g.list_amt / 1e9 : fmtU(g.list_amt);
async function view(uid) {
  await ensure(); const f = await fees(), shop = await shopOn(), coll = await collOn();
  const out = { shop_on: shop, coll_on: coll, fees: f, balance: fmtU((await W.balances(uid)).usd), ton_usd: await usdPrice('ton').catch(() => null), vault: !!(await vaultConn()), owner: uid === OWNER };
  if (shop) { try { out.catalog = await Promise.all((await catalog()).map(async g => ({ ...g, usd: fmtU(await shopPrice(g.stars)) }))); } catch (e) { out.catalog = []; out.catalog_err = e.message; } }
  if (coll) {
    out.market = []; for (const g of await listUnique()) { let p = null; try { p = fmtU(await priceMicro(g)); } catch { /* نرخ نامعلوم */ } out.market.push({ id: g.id, name: g.name, mine: g.owner_uid === uid, store: g.owner_uid === 0, cur: g.list_cur, amt: amtOf(g), usd: p }); }
    out.mine = (await mine(uid)).map(g => ({ id: g.id, kind: g.kind, name: g.name, status: g.status, cur: g.list_cur, amt: amtOf(g) }));
  }
  if (uid === OWNER) out.store = (await sqlAll("SELECT id,kind,name,status,list_cur,list_amt FROM mk_gifts WHERE owner_uid=0 AND status IN ('held','listed') ORDER BY id DESC LIMIT 200")).map(g => ({ ...g, amt: amtOf(g) }));
  return out;
}
export async function giftsGet(ctx) { const { uid } = await guard(ctx); return view(uid); }
export async function giftsPost(ctx, _q, d) {
  const { uid } = await guard(ctx, true), a = String(d.action || ''), id = Number(d.id);
  const own = uid === OWNER && d.as === 'store';
  try {
    if (a === 'buy_shop') await buyShop(uid, d.gift_id, d.to);
    else if (a === 'buy') await buyUnique(uid, id);
    else if (a === 'list') await listGift(uid, id, String(d.cur), d.price, own);
    else if (a === 'unlist') await unlistGift(uid, id, own);
    else if (a === 'withdraw') await withdraw(uid, id);
    else if (a === 'convert') await convertRegular(uid, id, own);
    else err('عمل نامعتبر.');
  } catch (e) { err(e.message); }
  return { ok: true, ...(await view(uid)) };
}
export async function giftsAdmin(ctx, _q, d) {
  const { uid } = await guard(ctx, true); ownerOnly(uid); const a = String(d.action || '');
  if (a === 'toggle') { const k = d.tab === 'shop' ? 'gift_shop_on' : d.tab === 'coll' ? 'gift_coll_on' : err('تب نامعتبر'); await W.setSetting(k, d.on ? '1' : '0'); await audit(uid, 'gift_toggle', k, { on: !!d.on }); }
  else if (a === 'fees') {
    for (const [k, key, max] of [['buy_pct', 'gift_buy_fee', 50], ['wd_usd', 'gift_wd_fee_usd', 1000], ['markup_pct', 'gift_shop_markup', 500], ['min_list_usd', 'gift_min_list_usd', 1000]]) {
      if (d[k] === undefined || d[k] === '') continue; const v = Number(d[k]); if (!(v >= 0) || v > max) err(`مقدار ${k} نامعتبر است.`); await W.setSetting(key, String(v));
    }
    await audit(uid, 'gift_fees', '', d);
  } else if (a === 'sync') { try { const n = await syncVault(); await audit(uid, 'gift_sync', '', { n }); return { ok: true, added: n, ...(await view(uid)) }; } catch (e) { err(e.message); } }
  else err('عمل نامعتبر.');
  return { ok: true, ...(await view(uid)) };
}
