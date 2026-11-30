// بازارچهٔ چندفروشنده (هستهٔ store_builder نسخهٔ ۳۲): فروشگاه، محصول، تحویل خودکار/دستی، امانت (escrow)، اختلاف، برداشت دستی.
// کالا دیجیتال است، پس شارژ فقط با Telegram Stars. منتقل نشده: TON، کارت‌به‌کارت، سبد، کد تخفیف، ویژگی کالا، بازار گروه/کانال/گیفت، تیکت.
import { ownerId, all, get, run, now, esc, btn, kb, panel, tg, send, edit, answer, getS, putS, kvGet, kvSet, kvDel, posInt } from './kit.js';

const HOLD = 3 * 86400, MIN_WITHDRAW = 50;
const fee = async () => Math.min(50, Math.max(0, Number(await getS('fee', '5')) || 0));
const isOwner = id => id === ownerId();
const ST = { paid: '⏳ در انتظار تحویل', delivered: '📦 تحویل شد، در انتظار تأیید', done: '✅ تمام‌شده', refunded: '↩️ برگشت وجه', dispute: '⚠️ اختلاف' };
const user = from => run('INSERT INTO users(id,name) VALUES(:i,:n) ON CONFLICT(id) DO UPDATE SET name=:n', { i: from.id, n: String(from.first_name || '').slice(0, 60) });
const me = uid => get('SELECT * FROM users WHERE id=:i', { i: uid });

/** گذار اتمی وضعیت سفارش؛ فقط یک بار موفق می‌شود، پس پول دوبار جابه‌جا نمی‌شود. */
async function move(id, from, to) {
  const [o] = await all(`UPDATE orders SET status=:t,ts=:n WHERE id=:i AND status IN (${from.map(s => `'${s}'`).join(',')}) RETURNING *`, { i: id, t: to, n: now() });
  if (!o) return null;
  if (to === 'done') await run('UPDATE users SET earn=earn+:a WHERE id=:i', { i: o.seller, a: o.price - Math.floor(o.price * await fee() / 100) });
  if (to === 'refunded') await run('UPDATE users SET bal=bal+:a WHERE id=:i', { i: o.buyer, a: o.price });
  return o;
}
export async function tick() {
  for (const o of await all("SELECT id,status,buyer,seller FROM orders WHERE status IN ('paid','delivered') AND ts<:c LIMIT 20", { c: now() - HOLD })) {
    const r = await move(o.id, [o.status], o.status === 'delivered' ? 'done' : 'refunded');
    if (r) for (const id of [o.buyer, o.seller]) await send(id, `سفارش #${o.id}: ${ST[r.status]} (پایان مهلت)`);
  }
  return !!(await get("SELECT id FROM orders WHERE status IN ('paid','delivered') LIMIT 1"));
}

async function homeView(uid) {
  const u = await me(uid), rows = await all('SELECT id,name FROM stores WHERE suspended=0 ORDER BY id DESC LIMIT 30');
  return [panel(await getS('title', '🛒 بازارچه'), [`💳 اعتبار خرید: ${u.bal} 🛒`, u.earn ? `💰 درآمد فروش: ${u.earn} 🛒` : null, rows.length ? 'یک فروشگاه را انتخاب کن:' : 'هنوز فروشگاهی ساخته نشده.']),
    kb(...rows.map(r => [btn(`🏪 ${r.name}`.slice(0, 60), `s:${r.id}`)]), [btn('⭐️ شارژ', 'top', 'success'), btn('🧾 سفارش‌هایم', 'orders:buyer')], [btn('🏪 فروشگاه من', 'mine')], isOwner(uid) ? [btn('👑 مدیریت', 'own', 'success')] : null)];
}
async function storeView(sid) {
  const s = await get('SELECT * FROM stores WHERE id=:i AND suspended=0', { i: sid });
  if (!s) return ['فروشگاه در دسترس نیست.', kb([btn('خانه', 'home')])];
  const ps = await all('SELECT id,title,price FROM products WHERE store=:s AND off=0 ORDER BY id DESC LIMIT 30', { s: sid });
  return [panel(`🏪 ${esc(s.name)}`, ps.length ? [] : ['محصولی ندارد.']), kb(...ps.map(p => [btn(`${p.title} — ${p.price} 🛒`.slice(0, 60), `p:${p.id}`)]), [btn('خانه', 'home')])];
}
const productRow = pid => get('SELECT p.*,s.owner,s.name AS sname,s.suspended FROM products p JOIN stores s ON s.id=p.store WHERE p.id=:i', { i: pid });
const left = async pid => (await get('SELECT COUNT(*) AS n FROM stock WHERE product=:p AND used=0', { p: pid })).n;
async function productView(uid, pid) {
  const p = await productRow(pid);
  if (!p || (p.owner !== uid && (p.off || p.suspended))) return ['محصول در دسترس نیست.', kb([btn('خانه', 'home')])];
  const mine = p.owner === uid;
  return [panel(`📦 ${esc(p.title)}`, [`قیمت: ${p.price} 🛒`, p.auto ? `تحویل خودکار · موجودی: ${await left(pid)}` : 'تحویل دستی توسط فروشنده', `فروشگاه: ${esc(p.sname)}`, mine && p.off ? '⚪️ پنهان' : null]),
    mine ? kb(p.auto ? [btn('➕ افزودن موجودی', `stock:${pid}`, 'success')] : null, [btn(p.off ? 'نمایش' : 'پنهان کردن', `off:${pid}`)], [btn('فروشگاه من', 'mine')]) : kb([btn(`خرید — ${p.price} 🛒`, `buy:${pid}`, 'success')], [btn('بازگشت', `s:${p.store}`)])];
}
async function buy(q, pid) {
  const uid = q.from.id, p = await productRow(pid);
  if (!p || p.off || p.suspended || p.owner === uid) return void await answer(q, 'قابل خرید نیست.', true);
  if (p.auto && !await left(pid)) return void await answer(q, 'موجودی تمام شده.', true);
  if (!(await all('UPDATE users SET bal=bal-:a WHERE id=:i AND bal>=:a RETURNING id', { i: uid, a: p.price })).length) return void await answer(q, 'اعتبار کافی نیست؛ اول شارژ کن.', true);
  let item = null;
  if (p.auto) {
    [item] = await all('UPDATE stock SET used=1 WHERE id=(SELECT id FROM stock WHERE product=:p AND used=0 ORDER BY id LIMIT 1) RETURNING *', { p: pid });
    if (!item) { await run('UPDATE users SET bal=bal+:a WHERE id=:i', { i: uid, a: p.price }); return void await answer(q, 'موجودی تمام شد؛ پول برگشت.', true); }
  }
  const [o] = await all('INSERT INTO orders(buyer,seller,product,title,price,status,ts) VALUES(:b,:s,:p,:t,:a,:st,:n) RETURNING id', { b: uid, s: p.owner, p: pid, t: p.title, a: p.price, st: p.auto ? 'delivered' : 'paid', n: now() });
  await answer(q, 'خرید ثبت شد ✅');
  if (item) {
    const r = item.kind === 'file' ? await tg('sendDocument', { chat_id: uid, document: item.payload, caption: `سفارش #${o.id}` }) : await send(uid, `📦 سفارش #${o.id}:\n<code>${esc(item.payload)}</code>`);
    if (!r.ok) { await move(o.id, ['delivered'], 'refunded'); return void await send(uid, 'تحویل ناموفق بود؛ پول برگشت.'); }
  }
  const [t, k] = await orderView(uid, o.id); await send(uid, t, k);
  await send(p.owner, `🔔 سفارش تازه #${o.id}: ${esc(p.title)}`, kb([btn('دیدن سفارش', `o:${o.id}`)]));
}
async function orderView(uid, id) {
  const o = await get('SELECT * FROM orders WHERE id=:i', { i: id });
  if (!o || (o.buyer !== uid && o.seller !== uid && !isOwner(uid))) return ['سفارش پیدا نشد.', kb([btn('خانه', 'home')])];
  const open = ['paid', 'delivered'].includes(o.status), rows = [];
  if (o.buyer === uid && open) rows.push([btn('✅ دریافت کردم', `ok:${id}`, 'success'), btn('⚠️ اختلاف', `disp:${id}`, 'danger')]);
  if (o.seller === uid && o.status === 'paid') rows.push([btn('📤 تحویل دادم', `ship:${id}`, 'success')]);
  if (o.seller === uid && (open || o.status === 'dispute')) rows.push([btn('↩️ لغو و برگشت وجه', `ref:${id}`, 'danger')]);
  if (isOwner(uid) && o.status === 'dispute') rows.push([btn('حکم: پول به فروشنده', `rel:${id}`, 'success'), btn('حکم: برگشت به خریدار', `back:${id}`, 'danger')]);
  return [panel(`🧾 سفارش #${o.id}`, [esc(o.title), `مبلغ: ${o.price} 🛒`, ST[o.status]], open ? 'اگر تا ۳ روز کاری نشود: تحویل‌شده به نفع فروشنده بسته می‌شود و تحویل‌نشده برگشت می‌خورد.' : null), kb(...rows, [btn('خانه', 'home')])];
}
async function mineView(uid) {
  const s = await get('SELECT * FROM stores WHERE owner=:o', { o: uid }), u = await me(uid);
  if (!s) return [panel('🏪 فروشگاه من', ['هنوز فروشگاه نداری.']), kb([btn('➕ ساخت فروشگاه', 'newstore', 'success')], u.earn >= MIN_WITHDRAW ? [btn('💸 برداشت', 'wd')] : null, [btn('خانه', 'home')])];
  const ps = await all('SELECT id,title,price,off FROM products WHERE store=:s ORDER BY id DESC LIMIT 30', { s: s.id });
  return [panel(`🏪 ${esc(s.name)}`, [s.suspended ? '⛔️ معلق شده' : null, `درآمد قابل برداشت: ${u.earn} 🛒`, `کارمزد بازارچه: ${await fee()}٪`]),
    kb(...ps.map(p => [btn(`${p.off ? '⚪️ ' : ''}${p.title} — ${p.price}`.slice(0, 60), `p:${p.id}`)]), [btn('➕ محصول خودکار', 'add:1', 'success'), btn('➕ محصول دستی', 'add:0')], [btn('🧾 سفارش‌های فروش', 'orders:seller'), btn('💸 برداشت', 'wd')], [btn('خانه', 'home')])];
}
async function ownerView() {
  const c = async sql => (await get(sql)).n;
  const ws = await all("SELECT * FROM withdraws WHERE status='pending' ORDER BY id LIMIT 10"), ds = await all("SELECT id FROM orders WHERE status='dispute' ORDER BY id LIMIT 10"), ss = await all('SELECT id,name,suspended FROM stores ORDER BY id DESC LIMIT 10');
  return [panel('👑 مدیریت بازارچه', [`کاربران: ${await c('SELECT COUNT(*) AS n FROM users')} · فروشگاه‌ها: ${await c('SELECT COUNT(*) AS n FROM stores')}`, `Stars دریافتی: ${await c('SELECT COALESCE(SUM(amount),0) AS n FROM pays')}`, `کارمزد: ${await fee()}٪`, ...ws.map(w => `برداشت #${w.id}: ${w.amount} 🛒 ← <code>${esc(w.dest)}</code> (کاربر <code>${w.uid}</code>)`)], 'پرداخت برداشت را خودت دستی انجام بده و بعد «پرداخت شد» را بزن.'),
    kb(...ws.map(w => [btn(`✅ #${w.id} پرداخت شد`, `wok:${w.id}`, 'success'), btn(`✖️ رد #${w.id}`, `wno:${w.id}`, 'danger')]), ...ds.map(d => [btn(`⚠️ اختلاف سفارش #${d.id}`, `o:${d.id}`)]), ...ss.map(s => [btn(`${s.suspended ? '▶️ رفع تعلیق' : '⛔️ تعلیق'}: ${s.name}`.slice(0, 60), `sus:${s.id}`)]), [btn('کارمزد', 'fee'), btn('خانه', 'home')])];
}

export async function onPreCheckout(p) {
  const m = /^top:(\d+):(\d+)$/.exec(p.invoice_payload || '');
  const ok = !!m && Number(m[1]) === p.from.id && p.currency === 'XTR' && p.total_amount === Number(m[2]);
  await tg('answerPreCheckoutQuery', { pre_checkout_query_id: p.id, ok, ...(ok ? {} : { error_message: 'فاکتور نامعتبر است.' }) });
}
async function paid(msg) {
  const p = msg.successful_payment, uid = msg.from.id;
  if (p.currency !== 'XTR' || !/^top:/.test(p.invoice_payload)) return;
  const first = await all('INSERT INTO pays(charge,uid,amount,ts) VALUES(:c,:u,:a,:t) ON CONFLICT(charge) DO NOTHING RETURNING charge', { c: p.telegram_payment_charge_id, u: uid, a: p.total_amount, t: now() });
  if (!first.length) return;
  await run('UPDATE users SET bal=bal+:a WHERE id=:i', { i: uid, a: p.total_amount });
  await send(uid, `✅ ${p.total_amount} 🛒 به اعتبارت اضافه شد.`, kb([btn('خانه', 'home')]));
}

export async function onMessage(m) {
  if (m.chat?.type !== 'private' || !m.from) return;
  const uid = m.from.id, text = String(m.text || '').trim();
  await user(m.from);
  if (m.successful_payment) return paid(m);
  if (text.startsWith('/')) {
    await kvDel(`st:${uid}`);
    if (text.startsWith('/paysupport')) return void await send(uid, 'برای پیگیری پرداخت با مدیر بازارچه تماس بگیر.');
    const [t, k] = await homeView(uid); return void await send(uid, t, k);
  }
  const st = await kvGet(`st:${uid}`);
  if (!st) { const [t, k] = await homeView(uid); return void await send(uid, t, k); }
  const done = async view => { await kvDel(`st:${uid}`); const [t, k] = await view; await send(uid, t, k); };
  if (st.a === 'stock') {
    const p = await productRow(st.pid);
    if (!p || p.owner !== uid) return void await kvDel(`st:${uid}`);
    const items = m.document ? [['file', m.document.file_id]] : text.split('\n').map(x => x.trim()).filter(Boolean).slice(0, 100).map(x => ['text', x.slice(0, 1000)]);
    if (!items.length) return void await send(uid, 'هر خط یک کد/متن بفرست، یا یک فایل.');
    for (const [kind, payload] of items) await run('INSERT INTO stock(product,kind,payload) VALUES(:p,:k,:v)', { p: st.pid, k: kind, v: payload });
    return done(productView(uid, st.pid));
  }
  if (!text) return void await send(uid, 'متن بفرست.');
  if (st.a === 'newstore') { await run('INSERT INTO stores(owner,name) VALUES(:o,:n) ON CONFLICT(owner) DO NOTHING', { o: uid, n: text.slice(0, 40) }); return done(mineView(uid)); }
  if (st.a === 'title') return void await (kvSet(`st:${uid}`, { a: 'price', auto: st.auto, title: text.slice(0, 80) }).then(() => send(uid, 'قیمت به 🛒 (عدد؛ هر 🛒 = یک Star):')));
  if (st.a === 'price') {
    const price = posInt(text), s = await get('SELECT id FROM stores WHERE owner=:o', { o: uid });
    if (!price || price > 100000 || !s) return void await send(uid, 'قیمت بین ۱ تا ۱۰۰۰۰۰.');
    const [p] = await all('INSERT INTO products(store,title,price,auto) VALUES(:s,:t,:p,:a) RETURNING id', { s: s.id, t: st.title, p: price, a: st.auto });
    return done(productView(uid, p.id));
  }
  if (st.a === 'top') {
    const n = posInt(text);
    if (!n || n > 10000) return void await send(uid, 'عدد بین ۱ تا ۱۰۰۰۰.');
    await kvDel(`st:${uid}`);
    return void await tg('sendInvoice', { chat_id: uid, title: 'شارژ اعتبار', description: `${n} 🛒 اعتبار خرید`, payload: `top:${uid}:${n}`, currency: 'XTR', prices: [{ label: 'شارژ', amount: n }] });
  }
  if (st.a === 'wd') {
    const u = await me(uid), dest = text.slice(0, 200);
    if (u.earn < MIN_WITHDRAW || !(await all('UPDATE users SET earn=earn-:a WHERE id=:i AND earn>=:a RETURNING id', { i: uid, a: u.earn })).length) return done(mineView(uid));
    await run('INSERT INTO withdraws(uid,amount,dest,ts) VALUES(:u,:a,:d,:t)', { u: uid, a: u.earn, d: dest, t: now() });
    await send(ownerId(), `💸 درخواست برداشت تازه: ${u.earn} 🛒`, kb([btn('مدیریت', 'own')]));
    return done(mineView(uid));
  }
  if (st.a === 'fee' && isOwner(uid)) { const n = text === '0' || text === '۰' ? 0 : posInt(text); if (n === null || n > 50) return void await send(uid, 'عدد ۰ تا ۵۰.'); await putS('fee', n); return done(ownerView()); }
}

export async function onCallback(q) {
  const uid = q.from.id, [act, a] = String(q.data || '').split(':'), id = Number(a);
  await user(q.from);
  const show = async v => { await answer(q); const [t, k] = await v; await edit(q, t, k); };
  const ask = async (state, text) => { await kvSet(`st:${uid}`, state); await answer(q); await send(uid, text); };
  if (act === 'home') return show(homeView(uid));
  if (act === 's') return show(storeView(id));
  if (act === 'p') return show(productView(uid, id));
  if (act === 'buy') return buy(q, id);
  if (act === 'mine') return show(mineView(uid));
  if (act === 'o') return show(orderView(uid, id));
  if (act === 'orders') {
    const col = a === 'seller' ? 'seller' : 'buyer';
    const rows = await all(`SELECT id,title,status FROM orders WHERE ${col}=:u ORDER BY id DESC LIMIT 15`, { u: uid });
    await answer(q); return void await edit(q, panel('🧾 سفارش‌ها', rows.length ? [] : ['سفارشی نیست.']), kb(...rows.map(r => [btn(`#${r.id} ${r.title} — ${ST[r.status]}`.slice(0, 60), `o:${r.id}`)]), [btn('خانه', 'home')]));
  }
  if (act === 'top') return ask({ a: 'top' }, 'چند Star شارژ کنی؟ (عدد)');
  if (act === 'newstore') return ask({ a: 'newstore' }, 'اسم فروشگاه را بفرست.');
  if (act === 'add') { if (!await get('SELECT id FROM stores WHERE owner=:o', { o: uid })) return void await answer(q, 'اول فروشگاه بساز.', true); return ask({ a: 'title', auto: a === '1' ? 1 : 0 }, 'عنوان محصول را بفرست.'); }
  if (act === 'wd') { const u = await me(uid); if (u.earn < MIN_WITHDRAW) return void await answer(q, `حداقل برداشت ${MIN_WITHDRAW} 🛒 درآمد فروش است.`, true); return ask({ a: 'wd' }, 'مقصد پرداخت را بفرست (مثلاً آدرس کیف TON یا یوزرنیم). مالک دستی پرداخت می‌کند.'); }
  if (act === 'stock' || act === 'off') {
    const p = await productRow(id);
    if (!p || p.owner !== uid) return void await answer(q, 'دسترسی نداری.', true);
    if (act === 'stock') return ask({ a: 'stock', pid: id }, 'هر خط یک کد/متن بفرست، یا یک فایل.');
    await run('UPDATE products SET off=1-off WHERE id=:i', { i: id }); return show(productView(uid, id));
  }
  if (['ok', 'disp', 'ship', 'ref', 'rel', 'back'].includes(act)) {
    const o = await get('SELECT * FROM orders WHERE id=:i', { i: id });
    const who = { ok: o?.buyer, disp: o?.buyer, ship: o?.seller, ref: o?.seller, rel: ownerId(), back: ownerId() }[act];
    if (!o || who !== uid) return void await answer(q, 'دسترسی نداری.', true);
    const [from, to] = { ok: [['paid', 'delivered'], 'done'], disp: [['paid', 'delivered'], 'dispute'], ship: [['paid'], 'delivered'], ref: [['paid', 'delivered', 'dispute'], 'refunded'], rel: [['dispute'], 'done'], back: [['dispute'], 'refunded'] }[act];
    if (!await move(id, from, to)) return void await answer(q, 'وضعیت سفارش تغییر کرده.', true);
    for (const other of new Set([o.buyer, o.seller, ...(to === 'dispute' ? [ownerId()] : [])])) if (other !== uid) await send(other, `سفارش #${id}: ${ST[to]}`, kb([btn('دیدن', `o:${id}`)]));
    return show(orderView(uid, id));
  }
  if (!isOwner(uid)) return void await answer(q, 'فقط مالک.', true);
  if (act === 'own') return show(ownerView());
  if (act === 'fee') return ask({ a: 'fee' }, 'کارمزد درصدی تازه (۰ تا ۵۰):');
  if (act === 'sus') { await run('UPDATE stores SET suspended=1-suspended WHERE id=:i', { i: id }); return show(ownerView()); }
  if (act === 'wok' || act === 'wno') {
    const [w] = await all("UPDATE withdraws SET status=:s WHERE id=:i AND status='pending' RETURNING *", { i: id, s: act === 'wok' ? 'paid' : 'rejected' });
    if (w) { if (act === 'wno') await run('UPDATE users SET earn=earn+:a WHERE id=:i', { i: w.uid, a: w.amount }); await send(w.uid, act === 'wok' ? `✅ برداشت ${w.amount} 🛒 پرداخت شد.` : `✖️ برداشت رد شد و ${w.amount} 🛒 برگشت.`); }
    return show(ownerView());
  }
  await answer(q);
}
