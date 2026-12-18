// خرید خودکار گیفت NFT (ریسیل) با ⭐ همین اکانت — پورت پایتون (self_gifts + r_gift…): انتخاب مجموعه‌ها، بازهٔ قیمت، مدت،
// سرعت ۱۰–۱۰۰٪، بودجه، «خرید فوری»، مدیریت سفارش و گزارش. شکار در یک عملیات واحد (giftHunt) انجام می‌شود تا هزینهٔ نوشتن کم بماند.
import { ownerId, all, get, run, now, btn, kb, panel, send, answer, edit, kvGet, kvSet, kvDel, getS, putS, esc } from './kit.js';
import { useAccount, loggedIn } from './account.js';

export const MAX_ORDERS = 5, MIN_STARS = 125, QUICK_QTY = 100000, QUICK_HOURS = 24 * 365 * 5, DURATIONS = [1, 2, 3, 6, 12, 24], PER = 16;
export const SPEED_LEVELS = [[10, 400], [20, 300], [30, 220], [40, 160], [50, 120], [60, 90], [70, 70], [80, 55], [90, 45], [100, 30]];
const FA = t => String(t).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
const POOL = ['🎁', '🧸', '🌹', '🎂', '🚀', '💎', '🏆', '🍀', '🕯', '🎩', '🔮', '🦄', '🍾', '💍', '👑', '🐸'];
const emoji = n => POOL[[...String(n)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % POOL.length];
const short = (t, n) => { t = String(t || ''); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
const bar = pct => { const n = Math.max(1, Math.min(10, Math.round(pct / 10))); return '▰'.repeat(n) + '▱'.repeat(10 - n) + ` ${pct}٪`; };
const isQuick = o => o.qty >= QUICK_QTY;
const live = o => o.status === 'active' && o.enabled && o.until > now() && o.bought < o.qty;
const leftTxt = o => { const m = Math.max(0, Math.ceil((o.until - now()) / 60)); return m >= 120 ? `${Math.ceil(m / 60)} ساعت` : `${m} دقیقه`; };
const names = o => { try { return JSON.parse(o.names || '["*"]'); } catch { return ['*']; } };
const HOT = { last: 0, note: '', err: '', flood: 0, cheap: null, cursor: 0 };
const gapOf = async () => { const pct = Number(await getS('gf_pct', '60')) || 60; return SPEED_LEVELS.find(l => l[0] === pct) || SPEED_LEVELS[5]; };
const back = to => [btn('🔙 بازگشت', to, '')];

async function catalog(force) {
  const c = await kvGet('gf_cat'); if (c && !force) return c;
  const r = await useAccount('giftCatalog', {}); if (!r.ok) throw new Error(r.error || 'CATALOG');
  const items = (r.r.items || []).sort((a, b) => a.t.localeCompare(b.t)); await kvSet('gf_cat', items, 1800); return items;
}
async function budgetInfo() {
  const budget = Number(await getS('gf_budget', '0')) || 0, since = Number(await getS('gf_since', '0')) || 0;
  const r = await get("SELECT COALESCE(SUM(price),0) AS s, SUM(status='bought') AS b, SUM(status='failed') AS f FROM glog WHERE ts>=:t AND status IN ('bought','failed')", { t: since });
  const sp = await get("SELECT COALESCE(SUM(price),0) AS s FROM glog WHERE ts>=:t AND status='bought'", { t: since });
  return { budget, spent: sp.s, bought: r.b || 0, failed: r.f || 0 };
}

export async function gfMenu() {
  const os = await all('SELECT * FROM gorders ORDER BY id DESC', {}), lv = os.filter(live), q = lv.find(isQuick), g = await gapOf(), b = await budgetInfo();
  const bal = await getS('gf_bal', ''), ago = HOT.last ? `${Math.max(0, Math.round((Date.now() - HOT.last) / 1000))} ثانیه پیش` : 'هنوز';
  const lines = ['فقط گیفت‌های NFT (آپگرید‌شده) از بازار دست‌دوم با ⭐ استارز.', '',
    q ? `⚡ <b>خرید فوری: 🟢 روشن</b> — هر گیفتی از ${MIN_STARS} تا <b>${q.max_stars} ⭐</b> در همهٔ مجموعه‌ها به‌محض دیده‌شدن خریده می‌شود.` : '⚡ خرید فوری: ⚪ خاموش',
    `📋 سفارش‌های فعال: <b>${lv.length}</b> از ${MAX_ORDERS}`, `🚀 سرعت: <code>${bar(g[0])}</code>`,
    `💰 بودجه: ${b.budget ? `${b.budget} ⭐ (مصرف‌شده ${b.spent})` : 'نامحدود'}`, `🧾 خرید موفق: ${b.bought} | ناموفق: ${b.failed}`,
    `🔎 آخرین بررسی: ${ago}${HOT.note ? ` (${esc(HOT.note)})` : ''}`, `⭐ موجودی: ${bal || 'نامشخص'}`];
  if (HOT.cheap) lines.push(`📡 ارزان‌ترین آگهی دیده‌شده: ${esc(HOT.cheap.title)} ${HOT.cheap.stars}⭐`);
  if (HOT.flood) lines.push(`⏱ محدودیت سرعت تلگرام (FloodWait): ${HOT.flood} ثانیه`);
  if (HOT.err) lines.push(`⚠️ آخرین خطا: ${esc(short(HOT.err, 90))}`);
  lines.push('\n💡 هر گیفتِ هم‌بازه: همان لحظه با ⭐ خود اکانت خریده می‌شود و لینکش برایت می‌آید.');
  return [panel('🎁 خرید خودکار گیفت NFT', lines), kb(
    [btn(q ? '⚡ خرید فوری: خاموش کردن' : '⚡ خرید فوری (همهٔ مجموعه‌ها)', 's:gfq', q ? 'danger' : 'success')],
    [btn('➕ سفارش جدید', 's:gfn', 'success'), btn(`📋 سفارش‌ها (${lv.length})`, 's:gfs', '')],
    [btn('🚀 سرعت', 's:gfsp', ''), btn('💰 بودجه', 's:gfbud', '')],
    [btn('🧾 گزارش خریدها', 's:gfl', ''), btn('🔄 تازه‌سازی', 's:gf', '')], back('s:acc'))];
}
async function speedView() {
  const cur = (await gapOf())[0], rows = []; let row = [];
  for (const [pct] of SPEED_LEVELS) { row.push(btn((pct === cur ? '✅ ' : '') + `${pct}٪`, `s:gfp:${pct}`, '')); if (row.length === 5) { rows.push(row); row = []; } }
  rows.push(back('s:gf'));
  return [panel('🚀 سرعت خرید خودکار گیفت', [`سرعت فعلی: <code>${bar(cur)}</code>`, '', '• <b>۱۰۰٪</b> = بیشترین سرعت؛ برای خریدن گیفتِ هم‌بازه زودتر از رقیب.', '• ۲۰٪ و ۱۰٪ هم سریع‌اند ولی فشار کمتری می‌آورند.', '• اگر تلگرام «محدودیت سرعت» (FloodWait) داد، خودکار کندتر می‌شود و برمی‌گردد.', '', '💡 پیشنهاد: ۶۰٪ تا ۸۰٪ روزمره، ۱۰۰٪ برای گیفت‌های خیلی داغ.']), kb(...rows)];
}
async function ordersView() {
  const os = (await all('SELECT * FROM gorders ORDER BY id DESC', {})).slice(0, 15), ic = { done: '✅', expired: '⏳', stopped: '⏹' };
  const rows = os.map(o => [btn(short(`${live(o) ? '🟢' : ic[o.status === 'active' ? 'expired' : o.status] || '⏳'} #${o.id} ${isQuick(o) ? '⚡ فوری' : short(names(o).join('،'), 14)} | ${o.min_price}–${o.max_stars}⭐${live(o) ? ' | ' + leftTxt(o) : ''}`, 56), `s:gfo:${o.id}`, '')]);
  rows.push([btn('➕ سفارش جدید', 's:gfn', 'success')], back('s:gf'));
  return [panel('📋 سفارش‌های گیفت', ['🟢 فعال | ⏳ تمام‌شدهٔ مدت | ✅ کامل | ⏹ متوقف', ...(os.length ? [] : ['', 'هنوز سفارشی نیست.'])]), kb(...rows)];
}
async function orderView(id) {
  const o = await get('SELECT * FROM gorders WHERE id=:i', { i: Number(id) }); if (!o) return ordersView();
  const st = o.status === 'done' ? '✅ کامل شد' : o.status === 'stopped' || !o.enabled ? '⏹ متوقف' : live(o) ? '🟢 فعال' : '⏳ مدتش تمام شد', ns = names(o);
  const lines = [`📦 <b>سفارش #${o.id}</b> — ${st}`, ...ns.map(n => n === '*' ? '• 🌐 همهٔ مجموعه‌ها' : `• ${emoji(n)} ${esc(n)}`), '',
    `💰 بازه: <b>${o.min_price}–${o.max_stars} ⭐</b>`, `🔢 خرید: <b>${o.bought}/${isQuick(o) ? '∞' : o.qty}</b> (جمعاً ${o.spent}⭐)`];
  if (live(o) && !isQuick(o)) lines.push(`⏳ زمان باقی‌مانده: <b>${leftTxt(o)}</b>`);
  return [lines.join('\n'), kb([btn(live(o) ? '⏹ توقف' : '▶️ فعال‌سازی (۳ ساعت)', `s:gfg:${o.id}`, '')],
    [...[1, 2, 3, 5, 10].map(n => btn(`${n}${n === o.qty ? '✔' : ''}`, `s:gfa:${o.id}:${n}`, '')), btn('✏️', `s:gfc:${o.id}`, '')],
    [1, 3, 6].map(h => btn(`⏱ +${h}س`, `s:gfe:${o.id}:${h}`, '')), [btn('🗑 حذف', `s:gfd:${o.id}`, 'danger')], back('s:gfs'))];
}
async function logView() {
  const rows = await all('SELECT * FROM glog ORDER BY id DESC LIMIT 12', {}), ic = { bought: '✅', failed: '❌', skipped: '⏭', error: '⚠️', nobalance: '⭐', found: '👀' };
  const fd = ts => new Date(ts * 1000).toLocaleString('fa-IR', { timeZone: 'Asia/Tehran', hour12: false });
  const lines = rows.length ? rows.flatMap(r => [`${ic[r.status] || '•'} ${esc(r.title || '-')} #${r.num || '-'} | ${r.price || 0}⭐ | ${fd(r.ts)}`, `   <i>${esc(short(r.detail, 60))}</i>`]) : ['هنوز چیزی ثبت نشده.'];
  return [panel('🧾 گزارش خریدها', lines), kb([btn('🔄 تازه‌سازی', 's:gfl', '')], back('s:gf'))];
}
const draft = async () => (await kvGet('gf_draft')) || null;
async function pickView(page = 0) {
  const d = await draft(); if (!d) return gfMenu();
  const pages = Math.max(1, Math.ceil(d.list.length / PER)); page = Math.max(0, Math.min(page, pages - 1));
  const rows = []; let row = [];
  d.list.slice(page * PER, (page + 1) * PER).forEach((c, k) => { const i = page * PER + k; row.push(btn((d.sel.includes(i) ? '✅ ' : '') + `${emoji(c.t)} ${short(c.t, 16)}`, `s:gft:${i}:${page}`, '')); if (row.length === 2) { rows.push(row); row = []; } });
  if (row.length) rows.push(row);
  const nav = []; if (page > 0) nav.push(btn('◀️', `s:gfpg:${page - 1}`, '')); nav.push(btn(`${page + 1}/${pages}`, 's:gfx0', '')); if (page + 1 < pages) nav.push(btn('▶️', `s:gfpg:${page + 1}`, ''));
  rows.push(nav, [btn(d.sel.length === d.list.length ? '☑️ برداشتن همه تیک‌ها' : '☑️ تیک همهٔ مجموعه‌ها', `s:gfal:${page}`, '')], [btn(`✔️ تأیید (${d.sel.length})`, 's:gfok', 'success'), btn('❌ انصراف', 's:gfcx', 'danger')]);
  return [panel('🎁 سفارش جدید — مجموعه‌ها', ['روی اسم هر مجموعه بزن تا ✅ بخورد (چند تا می‌شود)، بعد «تأیید».', `انتخاب‌شده: <b>${d.sel.length}</b> از ${d.list.length}`]), kb(...rows)];
}
const selNames = d => d.sel.slice().sort((a, b) => a - b).map(i => d.list[i].t);
const namesTxt = (ns, n = 3) => ns.slice(0, n).map(esc).join('، ') + (ns.length > n ? ` و ${ns.length - n} مجموعهٔ دیگر` : '');

async function createOrder(names_, ids, min, max, qty, hours) {
  const open = (await all('SELECT * FROM gorders', {})).filter(live);
  if (open.length >= MAX_ORDERS) return `حداکثر ${MAX_ORDERS} سفارش فعال می‌شود؛ اول یکی را حذف یا متوقف کن.`;
  await run('INSERT INTO gorders(max_stars,min_price,qty,until,enabled,status,names) VALUES(:m,:n,:q,:u,1,\'active\',:ns)', { m: max, n: min, q: qty, u: now() + hours * 3600, ns: JSON.stringify(names_) });
  if (ids) await kvSet(`gf_ids:${(await get('SELECT MAX(id) AS i FROM gorders', {})).i}`, ids, 31536000);
  return '';
}

/** از tick: 'fast' = سفارش فعال هست */
export async function gfTick() {
  const os = (await all("SELECT * FROM gorders WHERE status='active' AND enabled=1", {}));
  for (const o of os) if (o.until <= now() || o.bought >= o.qty) await run('UPDATE gorders SET status=:s WHERE id=:i', { s: o.bought >= o.qty ? 'done' : 'expired', i: o.id });
  const lv = os.filter(live); if (!lv.length || !await loggedIn()) return false;
  const w = await kvGet('gf_wait'); if (w) return 'fast';
  const g = await gapOf(), b = await budgetInfo(); if (b.budget && b.spent >= b.budget) { HOT.note = 'بودجه تمام شد'; return false; }
  const orders = []; for (const o of lv) { const ids = names(o).includes('*') ? null : (await kvGet(`gf_ids:${o.id}`)) || null; orders.push({ id: o.id, ids, min: o.min_price, max: o.max_stars, left: Math.min(o.qty - o.bought, 20) }); }
  const r = await useAccount('giftHunt', { orders, budget: b.budget ? b.budget - b.spent : 0, gapMs: g[1], secs: 25, cursor: HOT.cursor });
  HOT.last = Date.now();
  if (!r.ok) { HOT.err = String(r.error || ''); const f = /FLOOD_WAIT_(\d+)/.exec(HOT.err); if (f) { HOT.flood = Number(f[1]); await kvSet('gf_wait', 1, Math.min(Number(f[1]), 600)); } return 'fast'; }
  const h = r.r; HOT.cursor = h.cursor || 0; HOT.cheap = h.cheapest; HOT.err = h.err || ''; HOT.flood = h.flood || 0; HOT.note = `${h.scanned} بررسی`;
  if (h.flood) await kvSet('gf_wait', 1, Math.min(h.flood, 600));
  if (h.balance !== null && h.balance !== undefined) await putS('gf_bal', String(h.balance));
  for (const x of h.bought || []) {
    await run('UPDATE gorders SET bought=bought+1,spent=spent+:p WHERE id=:i', { p: x.price, i: x.order });
    await run("INSERT INTO glog(ts,status,title,num,price,detail) VALUES(:t,'bought',:ti,:n,:p,:d)", { t: now(), ti: x.title, n: x.num, p: x.price, d: `سفارش #${x.order}` });
    await send(ownerId(), `🎁 خریداری شد: <b>${esc(x.title)} #${x.num}</b> با ${x.price}⭐\nhttps://t.me/nft/${esc(x.slug)}`);
  }
  for (const x of (h.failed || []).slice(0, 3)) await run("INSERT INTO glog(ts,status,title,num,price,detail) VALUES(:t,'failed',:ti,:n,:p,:d)", { t: now(), ti: x.title, n: x.num, p: x.price, d: x.why });
  if (h.nobalance) { await run("INSERT INTO glog(ts,status,title,detail) VALUES(:t,'nobalance','','موجودی ⭐ کافی نیست')", { t: now() }); await run("UPDATE gorders SET enabled=0 WHERE status='active'", {}); await send(ownerId(), '⚠️ موجودی ⭐ اکانت برای خرید کافی نیست؛ سفارش‌ها متوقف شد. بعد از شارژ، از «📋 سفارش‌ها» دوباره فعال کن.'); }
  return 'fast';
}

export async function gfCallback(q, deps) {
  const [, act, a1, a2] = String(q.data || '').split(':');
  if (!/^gf/.test(act || '')) return false;
  if (q.from.id !== ownerId()) { await answer(q, 'فقط سازندهٔ ربات.', true); return true; }
  if (!['vip'].includes(await deps.tierOf(q.from.id))) { await answer(q, 'خرید خودکار گیفت فقط در سلف VIP / سلف‌ساز طلایی است.', true); return true; }
  if (!await loggedIn()) { await answer(q, 'اول اکانت را وصل کن.', true); return true; }
  const show = async v => { const [t, k] = await v; await edit(q, t, k); }, ask = async (st, text) => { await kvSet(`st:${q.from.id}`, st, 180); await send(q.message.chat.id, text, kb([btn('❌ انصراف', 's:gfcx', 'danger')])); };
  const id = Number(a1);
  if (act === 'gf') { await answer(q); return await show(gfMenu()), true; }
  if (act === 'gfx0') { await answer(q); return true; }
  if (act === 'gfsp') await show(speedView());
  else if (act === 'gfp') { await putS('gf_pct', String(Number(a1))); await answer(q, `سرعت ${a1}٪`); return await show(speedView()), true; }
  else if (act === 'gfs') await show(ordersView());
  else if (act === 'gfl') await show(logView());
  else if (act === 'gfo') await show(orderView(a1));
  else if (act === 'gfbud') { await answer(q); return await ask({ a: 'gfbud' }, '💰 <b>بودجهٔ کل</b> را به ⭐ بفرست (عدد). نامحدود = <code>0</code>.\nمصرف از همین لحظه شمرده می‌شود.'), true; }
  else if (act === 'gfq') {
    const qo = (await all('SELECT * FROM gorders', {})).find(o => isQuick(o) && live(o));
    if (qo) { await run("UPDATE gorders SET status='stopped',enabled=0 WHERE id=:i", { i: qo.id }); await answer(q, 'خرید فوری خاموش شد'); return await show(gfMenu()), true; }
    await answer(q); return await ask({ a: 'gfqmax' }, '⚡ <b>خرید فوری — نهایت خرید</b>\nحداکثر قیمتی که حاضری برای یک گیفت بدهی را به ⭐ بفرست (مثلاً <code>380</code>).\nسلف هر گیفتی از ۱۲۵ تا آن قیمت را در همهٔ مجموعه‌ها می‌خرد.'), true;
  } else if (act === 'gfn') {
    let list; try { list = await catalog(); } catch (e) { await answer(q, 'فهرست مجموعه‌ها در دسترس نیست؛ کمی بعد دوباره بزن.', true); return true; }
    if (!list.length) { await answer(q, 'الان مجموعه‌ای در بازار نیست.', true); return true; }
    await kvSet('gf_draft', { list, sel: [], min: 0, max: 0 }, 1800); await answer(q); return await show(pickView(0)), true;
  } else if (act === 'gfpg') await show(pickView(Number(a1)));
  else if (act === 'gft' || act === 'gfal') {
    const d = await draft(); if (!d) { await answer(q, 'منقضی شد؛ دوباره «سفارش جدید» را بزن.', true); return true; }
    if (act === 'gft') d.sel = d.sel.includes(id) ? d.sel.filter(x => x !== id) : [...d.sel, id]; else d.sel = d.sel.length === d.list.length ? [] : d.list.map((_, i) => i);
    await kvSet('gf_draft', d, 1800); await answer(q); return await show(pickView(Number(act === 'gft' ? a2 : a1))), true;
  } else if (act === 'gfok') {
    const d = await draft(); if (!d?.sel.length) { await answer(q, 'حداقل یک مجموعه را تیک بزن.', true); return true; }
    await answer(q); return await ask({ a: 'gfmin' }, `🎁 ${namesTxt(selNames(d), 5)}\n\n💰 <b>حداقل قیمت</b> را به ⭐ بفرست (عدد). اگر حداقلی نمی‌خواهی <code>0</code> بفرست.`), true;
  } else if (act === 'gfdu') {
    const d = await draft(); if (!d?.max) { await answer(q, 'منقضی شد؛ از اول شروع کن.', true); return true; }
    const sel = d.sel.map(i => d.list[i]), err = await createOrder(sel.map(c => c.t), sel.map(c => c.id), Math.max(MIN_STARS, d.min), d.max, 1, Number(a1));
    await kvDel('gf_draft'); await answer(q, err || 'سفارش ساخته شد ✅', !!err); return await show(err ? gfMenu() : ordersView()), true;
  } else if (act === 'gfcx') { await kvDel('gf_draft'); await kvDel(`st:${q.from.id}`); await answer(q, 'لغو شد'); return await show(gfMenu()), true; }
  else if (act === 'gfg') {
    const o = await get('SELECT * FROM gorders WHERE id=:i', { i: id });
    if (o) { if (live(o)) await run("UPDATE gorders SET status='stopped',enabled=0 WHERE id=:i", { i: id }); else await run("UPDATE gorders SET status='active',enabled=1,until=:u,bought=CASE WHEN bought>=qty THEN 0 ELSE bought END WHERE id=:i", { u: now() + 3 * 3600, i: id }); }
    await answer(q); return await show(orderView(a1)), true;
  } else if (act === 'gfa') { await run('UPDATE gorders SET qty=:n,status=CASE WHEN bought>=:n THEN \'done\' ELSE \'active\' END WHERE id=:i', { n: Number(a2), i: id }); await answer(q); return await show(orderView(a1)), true; }
  else if (act === 'gfc') { await answer(q); return await ask({ a: 'gfqty', id }, '🔢 تعداد کل گیفت برای این سفارش را بفرست (۱ تا ۱۰۰۰).'), true; }
  else if (act === 'gfe') { await run('UPDATE gorders SET until=MAX(until,:n)+:h,status=\'active\' WHERE id=:i', { n: now(), h: Number(a2) * 3600, i: id }); await answer(q, `+${a2} ساعت`); return await show(orderView(a1)), true; }
  else if (act === 'gfd') { await run('DELETE FROM gorders WHERE id=:i', { i: id }); await kvDel(`gf_ids:${id}`); await answer(q, 'حذف شد'); return await show(ordersView()), true; }
  else return false;
  await answer(q); return true;
}

export async function gfMessage(m, state) {
  if (!state?.a || !String(state.a).startsWith('gf') || m.from.id !== ownerId()) return false;
  const t = FA(String(m.text || '').trim()), n = Number(t.replace(/[,\s]/g, ''));
  const cancel = /^(لغو|cancel)$/i.test(t), done = async () => kvDel(`st:${m.from.id}`), say = async (x, k) => { await send(m.chat.id, x, k); return true; };
  if (cancel) { await done(); await kvDel('gf_draft'); const [tt, k] = await gfMenu(); return say(tt, k); }
  const bad = txt => say(txt), ok = Number.isFinite(n) && n >= 0 && Number.isInteger(n);
  if (state.a === 'gfbud') { if (!ok) return bad('یک عدد بفرست (۰ = نامحدود).'); await putS('gf_budget', String(n)); await putS('gf_since', String(now())); await done(); const [tt, k] = await gfMenu(); return say(tt, k); }
  if (state.a === 'gfqty') { if (!ok || n < 1 || n > 1000) return bad('عدد بین ۱ تا ۱۰۰۰ بفرست.'); await run("UPDATE gorders SET qty=:n,status=CASE WHEN bought>=:n THEN 'done' ELSE 'active' END WHERE id=:i", { n, i: state.id }); await done(); const [tt, k] = await orderView(state.id); return say(tt, k); }
  if (state.a === 'gfqmax') {
    if (!ok || n < MIN_STARS) return bad(`حداقل ${MIN_STARS} ⭐ (کف قیمت بازار). عدد بزرگ‌تر بفرست.`);
    const err = await createOrder(['*'], null, MIN_STARS, n, QUICK_QTY, QUICK_HOURS); await done();
    if (err) return say(err); const [tt, k] = await gfMenu(); return say(tt, k);
  }
  const d = await draft(); if (!d) { await done(); return bad('این سفارش منقضی شد؛ دوباره از «سفارش جدید» شروع کن.'); }
  if (state.a === 'gfmin') { if (!ok) return bad('یک عدد بفرست (۰ = بدون حداقل).'); d.min = n; await kvSet('gf_draft', d, 1800); await kvSet(`st:${m.from.id}`, { a: 'gfmax' }, 180); return bad(`🎁 ${namesTxt(selNames(d), 5)}\n💰 حداقل: ${Math.max(MIN_STARS, d.min)} ⭐\n\n💰 <b>نهایت خرید</b> را به ⭐ بفرست (مثلاً <code>380</code>). حداقل همیشه ${MIN_STARS}⭐ است.`); }
  if (state.a === 'gfmax') {
    const lo = Math.max(MIN_STARS, d.min); if (!ok || n < lo) return bad(`عدد باید از ${lo} بزرگ‌تر یا برابر باشد.`);
    d.max = n; await kvSet('gf_draft', d, 1800); await done();
    return say(`⏱ <b>مدت سفارش</b>\n${namesTxt(selNames(d), 6)}\n💰 بازه: <b>${lo}–${n} ⭐</b>\n\nسفارش چند ساعت فعال بماند؟ بعد از آن خودکار بسته می‌شود.`,
      kb(DURATIONS.slice(0, 3).map(h => btn(`${h} ساعت`, `s:gfdu:${h}`, '')), DURATIONS.slice(3).map(h => btn(`${h} ساعت`, `s:gfdu:${h}`, '')), [btn('❌ انصراف', 's:gfcx', 'danger')]));
  }
  return false;
}
