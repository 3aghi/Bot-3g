// بازار گیفت: کاربر + مالک (خاموش/روشن هر تب، کارمزدها، قیمت‌گذاری گیفت‌های فروشگاه، همگام‌سازی).
import * as W from '../wallet/core.js';
import * as G from '../gifts.js';
import { all } from '../wallet/sql.js';
import { guard, ownerOnly, err, audit, OWNER } from './guard.js';
import { usdPrice } from '../wallet/rates.js';

const fmtU = x => Number(x) / 1e6;
const amtOf = g => g.list_cur === 'ton' ? g.list_amt / 1e9 : fmtU(g.list_amt);
async function view(uid) {
  await G.ensure(); const f = await G.fees(), shop = await G.shopOn(), coll = await G.collOn();
  const out = { shop_on: shop, coll_on: coll, fees: f, balance: fmtU((await W.balances(uid)).usd), ton_usd: await usdPrice('ton').catch(() => null), vault: !!(await G.vaultConn()), owner: uid === OWNER };
  if (shop) { try { out.catalog = await Promise.all((await G.catalog()).map(async g => ({ ...g, usd: fmtU(await G.shopPrice(g.stars)) }))); } catch (e) { out.catalog = []; out.catalog_err = e.message; } }
  if (coll) {
    out.market = []; for (const g of await G.listUnique()) { let p = null; try { p = fmtU(await G.priceMicro(g)); } catch { /* نرخ نامعلوم */ } out.market.push({ id: g.id, name: g.name, mine: g.owner_uid === uid, store: g.owner_uid === 0, cur: g.list_cur, amt: amtOf(g), usd: p }); }
    out.mine = (await G.mine(uid)).map(g => ({ id: g.id, kind: g.kind, name: g.name, status: g.status, cur: g.list_cur, amt: amtOf(g) }));
  }
  if (uid === OWNER) out.store = (await all("SELECT id,kind,name,status,list_cur,list_amt FROM mk_gifts WHERE owner_uid=0 AND status IN ('held','listed') ORDER BY id DESC LIMIT 200")).map(g => ({ ...g, amt: amtOf(g) }));
  return out;
}
export async function giftsGet(ctx) { const { uid } = await guard(ctx); return view(uid); }
export async function giftsPost(ctx, _q, d) {
  const { uid } = await guard(ctx, true), a = String(d.action || ''), id = Number(d.id);
  const own = uid === OWNER && d.as === 'store';
  try {
    if (a === 'buy_shop') await G.buyShop(uid, d.gift_id, d.to);
    else if (a === 'buy') await G.buyUnique(uid, id);
    else if (a === 'list') await G.listGift(uid, id, String(d.cur), d.price, own);
    else if (a === 'unlist') await G.unlistGift(uid, id, own);
    else if (a === 'withdraw') await G.withdraw(uid, id);
    else if (a === 'convert') await G.convertRegular(uid, id, own);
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
  } else if (a === 'sync') { try { const n = await G.syncVault(); await audit(uid, 'gift_sync', '', { n }); return { ok: true, added: n, ...(await view(uid)) }; } catch (e) { err(e.message); } }
  else err('عمل نامعتبر.');
  return { ok: true, ...(await view(uid)) };
}
