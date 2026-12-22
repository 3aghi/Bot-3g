/**
 * بازار گیفت (استارز و تون). دو بخش که مالک جدا خاموش/روشن می‌کند (پیش‌فرض خاموش):
 *  ۱) shop: گیفت‌های استارزی تلگرام؛ کاربر با ⭐ یا 💎 می‌خرد و ربات با استارز خودش sendGift می‌زند.
 *     قیمت ⭐ = star_count × (۱+markup٪)؛ قیمت 💎 از همان مقدار با نرخ لحظه‌ای. شکست ارسال ← بازگشت کامل.
 *  ۲) coll: گیفت‌های یکتا در اکانت Business (vault). لیست با قیمت ⭐ یا 💎، خرید، برداشت (کارمزد ⭐ یا 💎)،
 *     گیفت معمولی ← تبدیل به ⭐ (با قفل). کارمزد معامله از فروشنده کم و به مالک می‌رسد.
 * امنیت: خرید گیفت با استارز فقط با استارز آزاد (قفل ۲۱روزه دور زده نشود)؛ هر تغییر وضعیت اتمیک؛ بازیابی در giftTick.
 */
import * as W from './wallet/core.js';
import { usdPrice } from './wallet/rates.js';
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
  await run('CREATE TABLE IF NOT EXISTS mk_gift_log (id INTEGER PRIMARY KEY AUTOINCREMENT, gid INTEGER NOT NULL DEFAULT 0, ev TEXT NOT NULL, uid INTEGER NOT NULL DEFAULT 0, data TEXT NOT NULL DEFAULT \'\', at INTEGER NOT NULL)');
  await run("UPDATE mk_gifts SET status='held',list_cur='',list_amt=0 WHERE status='listed' AND list_cur='usd'"); // قیمت‌های دلاری قدیمی: از فروش خارج تا صاحبش دوباره قیمت بگذارد
  ready = true;
}
const num = async (k, d) => { const v = Number(await W.setting(k, String(d))); return Number.isFinite(v) && v >= 0 ? v : d; };
export const shopOn = async () => (await W.setting('gift_shop_on', '0')) === '1';
export const collOn = async () => (await W.setting('gift_coll_on', '0')) === '1';
export const fees = async () => ({ buy_pct: await num('gift_buy_fee', 5), wd_stars: Math.floor(await num('gift_wd_fee_stars', 25)), wd_ton: await num('gift_wd_fee_ton', 0.1), markup_pct: await num('gift_shop_markup', 10), min_list_stars: Math.floor(await num('gift_min_list_stars', 10)), min_list_ton: await num('gift_min_list_ton', 0.1) });
export const vaultConn = () => W.setting('vault_conn', '');
export async function glog(gid, ev, uid = 0, data = '') { try { await run('INSERT INTO mk_gift_log(gid,ev,uid,data,at) VALUES(:g,:e,:u,:d,:t)', { g: gid, e: ev, u: uid, d: typeof data === 'string' ? data.slice(0, 300) : JSON.stringify(data).slice(0, 300), t: epoch() }); } catch { /* لاگ نباید عملیات را بشکند */ } }
const j = s => { try { return JSON.parse(s || '{}'); } catch { return {}; } };
const CUR = c => { c = String(c || 'stars'); if (!W.CURS.includes(c)) throw new Error('ارز: stars یا ton'); return c; };
const FREE = ' (استارزِ تازه‌شارژشده تا پایان قفل برای خرید گیفت قابل استفاده نیست)';
const need = (cur, amt) => `موجودی کافی نیست (لازم: ${W.human(cur, amt)}).` + (cur === 'stars' ? FREE : '');

// ───────── اتصال اکانت مالک (Telegram Business) ─────────
export const vaultUid = async () => Number(await W.setting('vault_uid', '0')) || 0;
// هر رویداد اتصال Business: شناسهٔ اتصال هر اکانت ذخیره می‌شود (bcid:<uid>)؛ اگر اکانت همان vault_uid ثبت‌شدهٔ مالک بود به بازار گیفت وصل می‌شود.
// برگشت false = اکانت دیگری است (مثلاً سلف) و به موتور سلف می‌رسد؛ اکانت گیفت هم‌زمان می‌تواند سلف هم باشد.
export async function onVaultConnection(bc) {
  const id = Number(bc?.user?.id || 0); if (!id) return false;
  await W.setSetting('bcid:' + id, bc.is_enabled ? bc.id : '');
  if (id !== await vaultUid()) return false;
  return applyVault(bc, bc.user_chat_id || OWNER);
}
async function applyVault(bc, chat) {
  if (!bc.is_enabled) { await W.setSetting('vault_conn', ''); await notice('warn', 'اکانت گیفت', 'اتصال Business اکانت گیفت قطع شد؛ خرید/برداشت گیفت کلکسیونی تا اتصال دوباره متوقف است.'); return false; }
  await W.setSetting('vault_conn', bc.id); await W.setSetting('vault_rights', JSON.stringify(bc.rights || {}));
  const ok = bc.rights?.can_view_gifts_and_stars && bc.rights?.can_transfer_and_upgrade_gifts;
  await send(chat, `🎁 <b>اکانت گیفت وصل شد</b>\n${ok ? 'دسترسی‌ها کامل است.' : '⚠️ برای کار کامل در تنظیمات Business مجوزهای «دیدن گیفت‌ها» و «انتقال/ارتقای گیفت» را روشن کن.'}`).catch(() => {});
  return false;
}
// مالک آیدی عددی اکانت گیفت را ثبت می‌کند؛ اگر اتصالش قبلاً دیده شده بود همان لحظه فعال می‌شود (با تأیید از خود تلگرام).
export async function setVault(uidNum) {
  const id = Math.floor(Number(uidNum)); if (!(id > 0)) throw new Error('آیدی عددی نامعتبر است.');
  const prev = await vaultUid(); await W.setSetting('vault_uid', String(id));
  if (prev !== id) { await W.setSetting('vault_conn', ''); await W.setSetting('vault_rights', ''); }
  const cid = await W.setting('bcid:' + id, '');
  if (!cid) return { linked: false };
  const r = await tg('getBusinessConnection', { business_connection_id: cid });
  if (!r.ok || !r.r?.is_enabled || Number(r.r.user?.id) !== id) { await W.setSetting('vault_conn', ''); return { linked: false }; }
  await applyVault(r.r, OWNER); return { linked: true, rights: r.r.rights || {} };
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
  if (r.length) { await glog(r[0].id, 'in', ownerUid, { src, owned }); return { id: r[0].id, name, uniq }; }
  // همان گیفت قبلاً از اکانت رفته/گم‌شده بود و دوباره آمد ← زنده‌سازی (حق فرستندهٔ جدید ضایع نشود)
  const rv = await all("UPDATE mk_gifts SET owner_uid=:u,status='held',list_cur='',list_amt=0,buyer=0,src_uid=:s WHERE owned_id=:o AND status IN ('withdrawn','missing','converted') RETURNING id", { u: ownerUid, s: src || 0, o: owned });
  if (rv.length) { await glog(rv[0].id, 'revive', ownerUid, { src }); return { id: rv[0].id, name, uniq }; }
  return null;
}
/** آیا گیفت هنوز در اکانت هست؟ true/false؛ null = نامعلوم (خطا/ناقص) */
async function inAccount(conn, owned) {
  let off = '';
  for (let i = 0; i < 30; i++) {
    const r = await tg('getBusinessAccountGifts', { business_connection_id: conn, limit: 100, ...(off ? { offset: off } : {}) });
    if (!r.ok) return null;
    if ((r.r?.gifts || []).some(g => String(g.owned_gift_id) === String(owned))) return true;
    off = r.r?.next_offset; if (!off) return false;
  }
  return null;
}
export async function onVaultMessage(msg) {
  const conn = await vaultConn(); if (!conn || msg.business_connection_id !== conn) return false;
  const g = msg.unique_gift || msg.gift; if (!g) return false;
  const from = Number(msg.from?.id || 0), vu = await vaultUid();
  if (!from || from === vu || Number(msg.chat?.id) !== from) return true; // پیام خروجی خود اکانت/گروه ← گیفتِ ورودی نیست
  const known = from !== OWNER ? await get('SELECT 1 AS x FROM mk_users WHERE user_id=:u', { u: from }) : null;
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
  let c = j(await W.setting('gift_catalog', ''));
  if (!(c.t && epoch() - c.t < 600 && c.items?.length)) {
    const r = await tg('getAvailableGifts', {}); if (!r.ok) { if (c.items?.length) return c.items; throw new Error('فهرست گیفت‌ها در دسترس نیست.'); }
    const live = (r.r?.gifts || []).filter(g => !g.is_unlimited_hidden).map(g => ({ id: g.id, stars: g.star_count, emoji: g.sticker?.emoji || '🎁', left: g.remaining_count ?? null }));
    // تاریخچهٔ همهٔ گیفت‌هایی که تاکنون دیده شده؛ آنچه الان در فهرست نیست یا تمام شده ← «ناموجود» (مثل مارکت تلگرام)
    const seen = j(await W.setting('gift_seen', '')), now = new Set(live.map(g => String(g.id)));
    for (const g of live) seen[g.id] = { id: g.id, stars: g.stars, emoji: g.emoji };
    const items = [...live.map(g => ({ ...g, na: g.left === 0 })), ...Object.values(seen).filter(g => !now.has(String(g.id))).map(g => ({ ...g, left: 0, na: true }))].sort((a, b) => (a.na - b.na) || a.stars - b.stars);
    await W.setSetting('gift_seen', JSON.stringify(seen)); await W.setSetting('gift_catalog', JSON.stringify({ t: epoch(), items })); return items;
  }
  return c.items;
}
export async function shopPrice(stars) { const f = await fees(); return Math.ceil(stars * (1 + f.markup_pct / 100) - 1e-6); }
/** معادل تونِ قیمت استارزی به نرخ لحظه؛ null = نرخ نامعلوم (پرداخت تون بسته) */
export async function shopPriceTon(stars) {
  const t = await usdPrice('ton').catch(() => null), su = Number(await W.setting('stars_usd', '0.013'));
  return t > 0 && su > 0 ? Math.ceil(await shopPrice(stars) * su / t * 1000 - 1e-6) * 1_000_000 : null; // گرد به ۰٫۰۰۱ تون
}
export async function buyShop(uid, giftId, to, cur = 'stars') {
  if (!(await shopOn())) throw new Error('این بخش فعلاً غیرفعال است.'); cur = CUR(cur);
  const g = (await catalog()).find(x => String(x.id) === String(giftId)); if (!g) throw new Error('گیفت پیدا نشد.');
  if (g.na) throw new Error('این گیفت فعلاً ناموجود است.');
  to = Number(to) || uid; if (!Number.isInteger(to) || to <= 0) throw new Error('آیدی گیرنده نامعتبر است.');
  const price = cur === 'ton' ? await shopPriceTon(g.stars) : await shopPrice(g.stars); if (price == null) throw new Error('نرخ لحظه‌ای TON در دسترس نیست؛ با استارز بخر یا کمی بعد تلاش کن.');
  const ref = `gshop:${uid}:${epoch()}:${g.id}`;
  const used = await W.spend(uid, cur, price, `gift ${g.stars}⭐`, ref, true); if (!used) throw new Error(need(cur, price));
  const r = await tg('sendGift', { user_id: to, gift_id: g.id, text: 'از ساقی' });
  if (!r.ok) { await W.refund(uid, cur, used); await notice('error', 'خرید گیفت', `sendGift ناموفق: ${r.err}`.slice(0, 300)); throw new Error('ارسال گیفت ناموفق بود؛ پولت برگشت. (' + String(r.err).slice(0, 80) + ')'); }
  return { price, cur, to };
}
// ───────── تب ۲: کلکسیونی ─────────
export async function listUnique() {
  await ensure(); return (await all("SELECT id,owner_uid,name,meta,list_cur,list_amt FROM mk_gifts WHERE kind='unique' AND status='listed' ORDER BY id DESC LIMIT 100")).map(r => ({ ...r, meta: j(r.meta) }));
}
export async function mine(uid) { await ensure(); return (await all("SELECT id,kind,name,meta,status,list_cur,list_amt FROM mk_gifts WHERE owner_uid=:u AND status IN ('held','listed') ORDER BY id DESC LIMIT 200", { u: uid })).map(r => ({ ...r, meta: j(r.meta) })); }
export function parseListPrice(cur, raw) {
  cur = CUR(cur);
  const s = String(raw ?? '').trim().replace(/[۰-۹]/g, c => '۰۱۲۳۴۵۶۷۸۹'.indexOf(c)).replace('٫', '.');
  if (!(cur === 'ton' ? /^\d+(\.\d{1,9})?$/ : /^\d+$/).test(s)) throw new Error(cur === 'ton' ? 'قیمت تون نامعتبر است.' : 'قیمت استارز باید عدد صحیح باشد.');
  const n = Number(s); if (!(n > 0) || n > (cur === 'ton' ? 1e6 : 1e8)) throw new Error('قیمت نامعتبر است.');
  return W.toUnits(cur, s);
}
export async function listGift(uid, id, cur, raw, asOwner = false) {
  if (!(await collOn())) throw new Error('این بخش فعلاً غیرفعال است.'); await ensure();
  if (!(await vaultConn())) throw new Error('اکانت گیفت وصل نیست؛ فعلاً امکان لیست‌کردن نیست.');
  cur = CUR(cur); const amt = parseListPrice(cur, raw), f = await fees(), min = W.toUnits(cur, cur === 'ton' ? f.min_list_ton : f.min_list_stars);
  if (amt < min) throw new Error(`حداقل قیمت ${W.human(cur, min)} است.`);
  const r = await all("UPDATE mk_gifts SET status='listed',list_cur=:c,list_amt=:a,at=:t WHERE id=:i AND owner_uid=:u AND kind='unique' AND status='held' RETURNING id", { c: cur, a: amt, t: epoch(), i: id, u: asOwner ? 0 : uid });
  if (!r.length) throw new Error('این گیفت قابل لیست‌شدن نیست.'); return true;
}
export async function unlistGift(uid, id, asOwner = false) {
  const r = await all("UPDATE mk_gifts SET status='held',list_cur='',list_amt=0 WHERE id=:i AND owner_uid=:u AND status='listed' RETURNING id", { i: id, u: asOwner ? 0 : uid }); if (!r.length) throw new Error('لیست پیدا نشد.'); return true;
}
export async function buyUnique(uid, id) {
  if (!(await collOn())) throw new Error('این بخش فعلاً غیرفعال است.'); await ensure();
  if (!(await vaultConn())) throw new Error('اکانت گیفت وصل نیست؛ فعلاً خرید ممکن نیست.');
  const g0 = await get("SELECT * FROM mk_gifts WHERE id=:i AND status='listed' AND kind='unique'", { i: id }); if (!g0) throw new Error('این گیفت دیگر برای فروش نیست.');
  if (Number(g0.owner_uid) === uid) throw new Error('گیفت خودت را نمی‌توانی بخری.');
  const cur = CUR(g0.list_cur), price = Number(g0.list_amt), claimAt = epoch();
  const c = await all("UPDATE mk_gifts SET status='sale',buyer=:b,paid=0,seller_paid=0,at=:t WHERE id=:i AND status='listed' AND list_amt=:a AND list_cur=:c RETURNING id,owner_uid", { b: uid, i: id, a: g0.list_amt, c: cur, t: claimAt });
  if (!c.length) throw new Error('این گیفت همین الان فروخته شد یا قیمتش عوض شد.');
  const seller = Number(c[0].owner_uid) || OWNER, fee = Math.floor(price * (await fees()).buy_pct / 100);
  let ok = false;
  try { ok = await W.payMany(uid, cur, [[seller, price - fee], [OWNER, fee]], `gift #${id}`, `gcoll:${id}:${claimAt}`, true); } catch (e) { ok = false; }
  if (!ok) { await run("UPDATE mk_gifts SET status='listed',buyer=0 WHERE id=:i AND status='sale' AND paid=0", { i: id }); throw new Error(need(cur, price)); }
  await run("UPDATE mk_gifts SET paid=1,seller_paid=1 WHERE id=:i", { i: id }); await glog(id, 'sold', uid, { seller, price, fee });
  await run("UPDATE mk_gifts SET owner_uid=:b,status='held',list_cur='',list_amt=0,buyer=0,paid=0,seller_paid=0 WHERE id=:i AND status='sale'", { b: uid, i: id });
  if (seller !== OWNER) await send(seller, `💰 گیفت <b>${g0.name}</b> فروخته شد: +${W.human(cur, price - fee)} (کارمزد ${W.human(cur, fee)})`);
  return { price, cur, name: g0.name };
}
export async function withdraw(uid, id, cur = 'stars') {
  cur = CUR(cur);
  await ensure(); const conn = await vaultConn(); if (!conn) throw new Error('برداشت فعلاً ممکن نیست (اکانت گیفت وصل نیست).');
  const g = await get("SELECT * FROM mk_gifts WHERE id=:i AND owner_uid=:u AND status='held' AND kind='unique'", { i: id, u: uid }); if (!g) throw new Error('این گیفت قابل برداشت نیست.');
  const f = await fees(), fee = W.toUnits(cur, cur === 'ton' ? f.wd_ton : f.wd_stars) || 0;
  const c = await all("UPDATE mk_gifts SET status='out',at=:t WHERE id=:i AND owner_uid=:u AND status='held' RETURNING id", { i: id, u: uid, t: epoch() }); if (!c.length) throw new Error('این گیفت قابل برداشت نیست.');
  let used = null;
  if (fee > 0) {
    used = await W.spend(uid, cur, fee, `gift withdraw #${id}`, `gwd:${id}`, true);
    if (!used) { await run("UPDATE mk_gifts SET status='held' WHERE id=:i AND status='out'", { i: id }); throw new Error('برای هزینهٔ برداشت، ' + need(cur, fee)); }
    await W.setSetting('gwdu:' + id, JSON.stringify({ cur, used }));
  }
  await glog(id, 'wd_start', uid, { fee });
  const meta = j(g.meta);
  const r = await tg('transferGift', { business_connection_id: conn, owned_gift_id: g.owned_id, new_owner_chat_id: uid, ...(meta.transfer ? { star_count: meta.transfer } : {}) });
  if (r.ok) { await run("UPDATE mk_gifts SET status='withdrawn' WHERE id=:i AND status='out'", { i: id }); await glog(id, 'wd_ok', uid); return { fee }; }
  // خطا: اول مطمئن شو گیفت واقعاً هنوز در اکانت است (ممکن است انتقال انجام شده و فقط پاسخ گم شده باشد)
  const st = await settleOut(g, conn);
  if (st === 'back') throw new Error('انتقال گیفت ناموفق بود؛ هزینه برگشت. (' + String(r.err).slice(0, 80) + ')');
  if (st === 'done') return { fee };
  throw new Error('وضعیت انتقال هنوز مشخص نیست؛ گیفت و هزینه نگه داشته شد و مالک بررسی می‌کند. هیچ حقی ضایع نمی‌شود.');
}
/** تکلیف یک برداشت نیمه‌کاره: done = گیفت رفته؛ back = هنوز در اکانت بود، برگشت+بازپرداخت؛ pending = نامعلوم (دست نمی‌زنیم، مالک خبر می‌شود) */
async function settleOut(g, conn) {
  const here = await inAccount(conn, g.owned_id);
  if (here === true) {
    const r = await all("UPDATE mk_gifts SET status='held' WHERE id=:i AND status='out' RETURNING id", { i: g.id });
    if (r.length) {
      const u = j(await W.setting('gwdu:' + g.id, '')); if (u.used) { await W.refund(g.owner_uid, u.cur, u.used); await W.setSetting('gwdu:' + g.id, ''); }
      await glog(g.id, 'wd_back', g.owner_uid); await notice('warn', 'برداشت گیفت', `انتقال ${g.name} انجام نشد؛ گیفت و هزینه به کاربر برگشت.`);
    }
    return 'back';
  }
  if (here === false) { await run("UPDATE mk_gifts SET status='withdrawn' WHERE id=:i AND status='out'", { i: g.id }); await W.setSetting('gwdu:' + g.id, ''); await glog(g.id, 'wd_ok2', g.owner_uid); return 'done'; }
  await glog(g.id, 'wd_pending', g.owner_uid); await notice('error', 'برداشت گیفت نامشخص', `${g.name} (#${g.id}) — نتیجهٔ انتقال معلوم نیست. گیفت و هزینه قفل است؛ بعد از اتصال دوباره خودکار تعیین تکلیف می‌شود.`);
  return 'pending';
}
export async function convertRegular(uid, id, asOwner = false) {
  await ensure(); const conn = await vaultConn(); if (!conn) throw new Error('اکانت گیفت وصل نیست.');
  const owner = asOwner ? 0 : uid;
  const c = await all("UPDATE mk_gifts SET status='conv',at=:t WHERE id=:i AND owner_uid=:u AND kind='regular' AND status='held' RETURNING owned_id,meta", { i: id, u: owner, t: epoch() }); if (!c.length) throw new Error('این گیفت قابل تبدیل نیست.');
  const r = await tg('convertGiftToStars', { business_connection_id: conn, owned_gift_id: c[0].owned_id });
  if (!r.ok) {
    const here = await inAccount(conn, c[0].owned_id);
    if (here === true) { await run("UPDATE mk_gifts SET status='held' WHERE id=:i AND status='conv'", { i: id }); throw new Error('تبدیل ناموفق بود: ' + String(r.err).slice(0, 80)); }
    if (here === null) throw new Error('نتیجهٔ تبدیل هنوز مشخص نیست؛ گیفت نگه داشته شد و خودکار تعیین تکلیف می‌شود.');
  }
  return finishConv(id, asOwner ? OWNER : uid);
}
async function finishConv(id, to) {
  const g = await get('SELECT meta FROM mk_gifts WHERE id=:i', { i: id });
  const ok = await all("UPDATE mk_gifts SET status='converted' WHERE id=:i AND status='conv' RETURNING id", { i: id }); if (!ok.length) return { stars: 0 };
  const stars = Math.floor(j(g.meta).convert || 0);
  if (stars > 0) await W.wideCredit(to, 'stars', stars, 'gift', `convert #${id}`, 'gift_convert', true); // با قفل ۲۱روزه
  await glog(id, 'converted', to, { stars }); return { stars };
}
/** بازیابی خریدهای نیمه‌کاره (قطع در میانهٔ خرید) */
export async function giftTick() {
  await ensure(); const t = epoch();
  for (const g of await all("SELECT id,paid,at,buyer FROM mk_gifts WHERE status='sale' AND at<:t LIMIT 20", { t: t - 180 })) {
    const charged = g.paid || await get("SELECT 1 AS x FROM mk_tx WHERE ref=:r AND user_id=:u AND kind='purchase' AND amount<0 LIMIT 1", { r: `gcoll:${g.id}:${g.at}`, u: g.buyer });
    if (charged) await run("UPDATE mk_gifts SET owner_uid=buyer,status='held',list_cur='',list_amt=0,buyer=0,paid=0 WHERE id=:i AND status='sale' AND paid=1", { i: g.id });
    else await run("UPDATE mk_gifts SET status='listed',buyer=0 WHERE id=:i AND status='sale' AND paid=0", { i: g.id });
  }
  const conn = await vaultConn(); if (!conn) return;
  for (const g of await all("SELECT * FROM mk_gifts WHERE status='out' AND at<:t LIMIT 10", { t: t - 300 })) await settleOut(g, conn);
  for (const g of await all("SELECT id,owned_id,owner_uid FROM mk_gifts WHERE status='conv' AND at<:t LIMIT 10", { t: t - 300 })) {
    const here = await inAccount(conn, g.owned_id);
    if (here === false) await finishConv(g.id, g.owner_uid || OWNER); else if (here === true) await run("UPDATE mk_gifts SET status='held' WHERE id=:i AND status='conv'", { i: g.id });
  }
  if (t - Number(await W.setting('gift_recon_at', '0')) > 1800) { await W.setSetting('gift_recon_at', String(t)); await reconcile(conn).catch(e => console.error('gift recon', e?.message || e)); }
}
/** تطبیق دوره‌ای: گیفتی که در دیتابیس «داریم» ولی در اکانت نیست ← علامت «missing» + خارج از فهرست فروش + خبر به مالک. اگر تقریباً همه گم بودند (احتمال قطع مجوز) دست نمی‌زنیم. */
export async function reconcile(conn) {
  const seen = new Set(); let off = '';
  for (let i = 0; i < 30; i++) {
    const r = await tg('getBusinessAccountGifts', { business_connection_id: conn, limit: 100, ...(off ? { offset: off } : {}) });
    if (!r.ok) return { skipped: true };
    for (const g of r.r?.gifts || []) seen.add(String(g.owned_gift_id));
    off = r.r?.next_offset; if (!off) break; if (i === 29) return { skipped: true };
  }
  const rows = await all("SELECT id,owned_id,name,owner_uid FROM mk_gifts WHERE status IN ('held','listed')");
  const gone = rows.filter(g => !seen.has(String(g.owned_id)));
  if (!gone.length) return { missing: 0 };
  if (rows.length >= 4 && gone.length > rows.length / 2) { await notice('error', 'تطبیق گیفت', `${gone.length} از ${rows.length} گیفت در اکانت دیده نشد؛ احتمالاً مجوز/اتصال مشکل دارد. چیزی تغییر نکرد.`); return { suspicious: true }; }
  for (const g of gone) { const r = await all("UPDATE mk_gifts SET status='missing',list_cur='',list_amt=0 WHERE id=:i AND status IN ('held','listed') RETURNING id", { i: g.id }); if (r.length) await glog(g.id, 'missing', g.owner_uid); }
  await notice('error', 'گیفت گم‌شده', `${gone.length} گیفت در اکانت پیدا نشد (${gone.slice(0, 5).map(g => g.name).join('، ')}). از فهرست فروش خارج شدند؛ بررسی کن.`);
  return { missing: gone.length };
}

// ───────── مسیرهای مینی‌اپ (ادغام‌شده از gift_routes.js) ─────────
const amtOf = g => g.list_cur === 'ton' ? g.list_amt / 1e9 : g.list_amt;
async function view(uid) {
  await ensure(); const f = await fees(), shop = await shopOn(), coll = await collOn(), b = await W.balances(uid);
  const out = { shop_on: shop, coll_on: coll, fees: f, balance: { ton: b.ton / W.NANO, stars: b.stars }, vault: !!(await vaultConn()), owner: uid === OWNER };
  if (uid === OWNER) { out.vault_uid = await vaultUid(); out.vault_seen = !!(await W.setting('bcid:' + out.vault_uid, '')); }
  if (shop) { try { out.catalog = await Promise.all((await catalog()).map(async g => { const t = await shopPriceTon(g.stars); return { ...g, price: await shopPrice(g.stars), ton: t == null ? null : t / W.NANO }; })); } catch (e) { out.catalog = []; out.catalog_err = e.message; } }
  if (coll) {
    out.market = (await listUnique()).map(g => ({ id: g.id, name: g.name, mine: g.owner_uid === uid, store: g.owner_uid === 0, cur: g.list_cur, amt: amtOf(g) }));
    out.mine = (await mine(uid)).map(g => ({ id: g.id, kind: g.kind, name: g.name, status: g.status, cur: g.list_cur, amt: amtOf(g) }));
  }
  if (coll) out.sold = await all("SELECT g.name,l.at FROM mk_gift_log l JOIN mk_gifts g ON g.id=l.gid WHERE l.ev='sold' ORDER BY l.id DESC LIMIT 8");
  if (uid === OWNER) out.store = (await sqlAll("SELECT id,kind,name,status,list_cur,list_amt FROM mk_gifts WHERE owner_uid=0 AND status IN ('held','listed') ORDER BY id DESC LIMIT 200")).map(g => ({ ...g, amt: amtOf(g) }));
  return out;
}
export async function giftsGet(ctx) { const { uid } = await guard(ctx); return view(uid); }
export async function giftsPost(ctx, _q, d) {
  const { uid } = await guard(ctx, true), a = String(d.action || ''), id = Number(d.id);
  const own = uid === OWNER && d.as === 'store';
  try {
    if (a === 'buy_shop') await buyShop(uid, d.gift_id, d.to, d.cur);
    else if (a === 'buy') await buyUnique(uid, id);
    else if (a === 'list') await listGift(uid, id, String(d.cur), d.price, own);
    else if (a === 'unlist') await unlistGift(uid, id, own);
    else if (a === 'withdraw') await withdraw(uid, id, d.cur);
    else if (a === 'convert') await convertRegular(uid, id, own);
    else err('عمل نامعتبر.');
  } catch (e) { err(e.message); }
  return { ok: true, ...(await view(uid)) };
}
export async function giftsAdmin(ctx, _q, d) {
  const { uid } = await guard(ctx, true); ownerOnly(uid); const a = String(d.action || '');
  if (a === 'set_vault') { const r = await setVault(d.vault_uid); await audit(uid, 'gift_vault', '', { id: d.vault_uid, linked: r.linked }); return { ok: true, linked: r.linked, ...(await view(uid)) }; }
  else if (a === 'reassign') {
    const id = Number(d.id), to = Number(d.to); if (!(to > 0)) err('آیدی کاربر نامعتبر است.');
    if (!(await get('SELECT 1 AS x FROM mk_users WHERE user_id=:u', { u: to }))) err('این کاربر ربات را استارت نکرده است.');
    const r = await all("UPDATE mk_gifts SET owner_uid=:to,list_cur='',list_amt=0 WHERE id=:i AND owner_uid=0 AND status='held'  RETURNING id,name", { to, i: id }); if (!r.length) err('فقط گیفتِ نگه‌داشته‌شدهٔ فروشگاه قابل واگذاری است.');
    await glog(id, 'reassign', to, { by: uid }); await audit(uid, 'gift_reassign', String(to), { id }); await send(to, `🎁 گیفت <b>${r[0].name}</b> به موجودی‌ات اضافه شد.`).catch(() => {});
  } else if (a === 'log') { return { ok: true, log: await all('SELECT gid,ev,uid,data,at FROM mk_gift_log ORDER BY id DESC LIMIT 50') }; }
  else if (a === 'toggle') { const k = d.tab === 'shop' ? 'gift_shop_on' : d.tab === 'coll' ? 'gift_coll_on' : err('تب نامعتبر'); await W.setSetting(k, d.on ? '1' : '0'); await audit(uid, 'gift_toggle', k, { on: !!d.on }); }
  else if (a === 'fees') {
    for (const [k, key, max] of [['buy_pct', 'gift_buy_fee', 50], ['wd_stars', 'gift_wd_fee_stars', 100000], ['wd_ton', 'gift_wd_fee_ton', 1000], ['markup_pct', 'gift_shop_markup', 500], ['min_list_stars', 'gift_min_list_stars', 1000000], ['min_list_ton', 'gift_min_list_ton', 10000]]) {
      if (d[k] === undefined || d[k] === '') continue; const v = Number(d[k]); if (!(v >= 0) || v > max) err(`مقدار ${k} نامعتبر است.`); await W.setSetting(key, String(v));
    }
    await audit(uid, 'gift_fees', '', d);
  } else if (a === 'sync') { try { const n = await syncVault(); await audit(uid, 'gift_sync', '', { n }); return { ok: true, added: n, ...(await view(uid)) }; } catch (e) { err(e.message); } }
  else err('عمل نامعتبر.');
  return { ok: true, ...(await view(uid)) };
}
