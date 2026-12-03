// خرید خودکار گیفت (NFT ریسیل) با Stars اکانت واردشده: سفارش = سقف قیمت + تعداد + مهلت. هر خرید با قیمت فرم تأیید می‌شود.
import { ownerId, all, get, run, now, btn, kb, panel, send, answer, edit, kvGet, kvSet, kvDel, esc } from './kit.js';
import { useAccount, loggedIn } from './account.js';

export const MAX_ORDERS = 3, MAX_PRICE = 5000, MAX_QTY = 10, SCAN_GAP = 20;
const FA = t => String(t).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
const left = o => Math.max(0, o.until - now());
const hrs = o => { const h = Math.ceil(left(o) / 3600); return h > 48 ? Math.ceil(h / 24) + ' روز' : h + ' ساعت'; };

export async function gfMenu() {
  const os = await all('SELECT * FROM gorders ORDER BY id', {});
  const rows = os.map(o => [btn(`${o.enabled && left(o) > 0 && o.bought < o.qty ? '🟢' : '⚪️'} تا ${o.max_stars}⭐ · ${o.bought}/${o.qty} · ${left(o) > 0 ? hrs(o) : 'پایان'}`, `s:gfo:${o.id}`, '')]);
  if (os.length < MAX_ORDERS) rows.push([btn('➕ سفارش جدید', 's:gfn', 'success')]);
  rows.push([btn('بازگشت', 's:acc', '')]);
  return [panel('🎁 خرید خودکار گیفت', ['گیفت‌های ریسیل (NFT) که قیمتشان زیر سقف تو باشد با ⭐ Stars همین اکانت خریداری می‌شود، تا تعداد و مهلتی که تعیین می‌کنی.', 'موجودی Stars اکانت خودت مصرف می‌شود؛ هر خرید با قیمت واقعی فرم دوباره چک می‌شود و هرگز بالاتر از سقف نمی‌خرد.', os.length ? '' : 'هنوز سفارشی نداری.'].filter(Boolean)), kb(...rows)];
}
export async function gfOrder(id) {
  const o = await get('SELECT * FROM gorders WHERE id=:i', { i: Number(id) }); if (!o) return gfMenu();
  return [panel('🎁 سفارش گیفت', [`سقف قیمت: ${o.max_stars}⭐`, `خریداری‌شده: ${o.bought} از ${o.qty} (جمعاً ${o.spent}⭐)`, `مهلت: ${left(o) > 0 ? hrs(o) + ' مانده' : 'تمام شده'}`, `وضعیت: ${o.enabled ? '🟢 روشن' : '⚪️ خاموش'}`]),
    kb([btn(o.enabled ? '⏸ خاموش' : '▶️ روشن', `s:gfg:${o.id}`, ''), btn('🗑 حذف', `s:gfd:${o.id}`, 'danger')], [btn('بازگشت', 's:gf', '')])];
}
async function scan(maxPrice) { const cur = (await kvGet('gf_cur')) || 0; const r = await useAccount('giftScan', { max: maxPrice, cursor: cur }); if (r.ok) await kvSet('gf_cur', r.r.cursor || 0, 86400); return r.ok ? r.r.items || [] : []; }
/** از tick؛ 'fast' = سفارش فعال هست */
export async function gfTick() {
  const os = (await all('SELECT * FROM gorders WHERE enabled=1', {})).filter(o => left(o) > 0 && o.bought < o.qty);
  if (!os.length || !await loggedIn()) return false;
  if (await kvGet('gf_wait')) return 'fast'; // سرعت اسکن
  await kvSet('gf_wait', 1, SCAN_GAP);
  const maxP = Math.max(...os.map(o => o.max_stars));
  const items = (await scan(maxP)).sort((a, b) => a.stars - b.stars);
  for (const it of items) {
    if (await kvGet(`gf_try:${it.slug}`)) continue;
    const o = os.find(x => x.bought < x.qty && it.stars <= x.max_stars); if (!o) continue;
    await kvSet(`gf_try:${it.slug}`, 1, 3600);
    const r = await useAccount('giftBuy', { slug: it.slug, max: o.max_stars });
    if (r.ok && r.r.bought) {
      o.bought++; await run('UPDATE gorders SET bought=bought+1,spent=spent+:p WHERE id=:i', { p: r.r.price, i: o.id });
      await send(ownerId(), `🎁 خریداری شد: <b>${esc(it.title)} #${it.num}</b> با ${r.r.price}⭐\nhttps://t.me/nft/${esc(it.slug)}`);
    } else if (!r.ok && /BALANCE|STARS_|NOT_ENOUGH/.test(String(r.error))) { await send(ownerId(), '⚠️ موجودی Stars اکانت برای خرید کافی نیست؛ سفارش‌ها متوقف شد.'); await run('UPDATE gorders SET enabled=0'); return false; }
  }
  return 'fast';
}
export async function gfCallback(q, deps) {
  const [, act, arg] = String(q.data || '').split(':');
  if (!['gf', 'gfo', 'gfn', 'gfg', 'gfd'].includes(act)) return false;
  if (q.from.id !== ownerId()) { await answer(q, 'فقط سازندهٔ ربات.', true); return true; }
  if (!['vip'].includes(await deps.tierOf(q.from.id))) { await answer(q, 'خرید خودکار گیفت فقط در سلف VIP / سلف‌ساز طلایی است.', true); return true; }
  if (!await loggedIn()) { await answer(q, 'اول اکانت را وصل کن.', true); return true; }
  const show = async v => { const [t, k] = await v; await edit(q, t, k); };
  await answer(q);
  if (act === 'gf') await show(gfMenu());
  else if (act === 'gfo') await show(gfOrder(arg));
  else if (act === 'gfn') { await kvSet(`st:${q.from.id}`, { a: 'gfmax' }); await send(q.message.chat.id, `حداکثر قیمت هر گیفت را به ⭐ بفرست (۱ تا ${MAX_PRICE}).`); }
  else if (act === 'gfg') { await run('UPDATE gorders SET enabled=1-enabled WHERE id=:i', { i: Number(arg) }); await show(gfOrder(arg)); }
  else if (act === 'gfd') { await run('DELETE FROM gorders WHERE id=:i', { i: Number(arg) }); await show(gfMenu()); }
  return true;
}
export async function gfMessage(m, state) {
  if (!state?.a || !String(state.a).startsWith('gf') || m.from.id !== ownerId()) return false;
  const n = Number(FA(String(m.text || '').trim())); const bad = async t => { await send(m.chat.id, t); return true; };
  if (state.a === 'gfmax') { if (!Number.isInteger(n) || n < 1 || n > MAX_PRICE) return bad(`عدد بین ۱ تا ${MAX_PRICE} بفرست.`); await kvSet(`st:${m.from.id}`, { a: 'gfqty', max: n }); return bad(`چند گیفت بخرم؟ (۱ تا ${MAX_QTY})`); }
  if (state.a === 'gfqty') { if (!Number.isInteger(n) || n < 1 || n > MAX_QTY) return bad(`عدد بین ۱ تا ${MAX_QTY} بفرست.`); await kvSet(`st:${m.from.id}`, { a: 'gfhrs', max: state.max, qty: n }); return bad('تا چند ساعت دنبال گیفت بگردم؟ (۱ تا ۷۲۰)'); }
  if (state.a === 'gfhrs') {
    if (!Number.isInteger(n) || n < 1 || n > 720) return bad('عدد بین ۱ تا ۷۲۰ بفرست.');
    if ((await get('SELECT COUNT(*) AS c FROM gorders', {})).c >= MAX_ORDERS) { await kvDel(`st:${m.from.id}`); return bad(`حداکثر ${MAX_ORDERS} سفارش.`); }
    await run('INSERT INTO gorders(max_stars,qty,until) VALUES(:m,:q,:u)', { m: state.max, q: state.qty, u: now() + n * 3600 });
    await kvDel(`st:${m.from.id}`); const [t, k] = await gfMenu(); await send(m.chat.id, t, k); return true;
  }
  return false;
}
