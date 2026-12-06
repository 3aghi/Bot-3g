// Gram 💎 — ارز درون‌ربات سلف‌ساز (جدا از مینی‌اپ مادر). کیف پول، روزانه، دعوت، انتقال، شارژ TON با ممو، خرید پلن.
// بدون قمار و بدون ربات‌حریف. همهٔ تغییر موجودی اتمیک و idempotent است (ledger با ref یکتا).
import { ownerId, all, get, run, now, esc, btn, kb, panel, edit, answer, send, getS, putS, flag, kvGet, kvSet, kvDel, botUsername, toEn, posInt, tehranDay, randomChars } from './kit.js';

export const COIN = '💎 Gram';
const TIERS = ['normal', 'pro', 'promax', 'vip'];
const NAME = { normal: '🥉 Normal', pro: '🥈 Pro', promax: '🥇 Pro Max', vip: '👑 VIP' };
export const PRICE_DAYS = [1, 3, 7, 15, 30, 90];
const DAYS = PRICE_DAYS;
// دو مدل سلف: 'n' = با ورود شماره (کامل) · 'b' = بدون ورود (Business، قابلیت کمتر)
export const MODELS = { n: '📱 سلف با شماره', b: '🧩 سلف بدون ورود' };
export { NAME as TIER_LABEL };
const DAY = 86400, TOL = 1000;
export const CFG = [['gram_daily', '🎁 Gram روزانه', 'int'], ['gram_ref', '👥 پاداش دعوت', 'int'], ['gram_fee', '🔁 کارمزد انتقال ٪', 'int'], ['gram_per_ton', '💎 Gram برای هر ۱ TON', 'int'], ['gram_wallet', '👛 آدرس کیف TON', 'text']];
const cfgInt = async k => Math.max(0, Number(toEn(await getS(k, '0'))) || 0);
const isOwner = uid => uid === ownerId();
export const tstr = nano => (nano / 1e9).toFixed(9).replace(/0+$/, '').replace(/\.$/, '');

export const validAddr = a => /^[A-Za-z0-9_-]{48}$/.test(String(a || '').trim()) || /^-?\d:[0-9a-fA-F]{64}$/.test(String(a || '').trim());
export const tonOn = async () => (await cfgInt('gram_per_ton')) > 0 && validAddr(await getS('gram_wallet', ''));
export const price = async (tier, days, model = 'b') => {
  if (model === 'n') { const v = await cfgInt(`gram_nprice_${tier}_${days}`); if (v) return v; }
  return model === 'n' ? 0 : cfgInt(`gram_price_${tier}_${days}`);
};
export async function pricedTiers(model) { const out = []; for (const t of TIERS) for (const d of DAYS) if (await price(t, d, model)) { out.push(t); break; } return out; }
export const vipOn = () => flag('gram_vip', '0');

export async function wallet(uid, name = '') {
  await run('INSERT OR IGNORE INTO gwallet(uid,memo,name) VALUES(:u,:m,:n)', { u: uid, m: randomChars('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 8), n: String(name || '').slice(0, 60) });
  if (name) await run('UPDATE gwallet SET name=:n WHERE uid=:u', { n: String(name).slice(0, 60), u: uid });
  return get('SELECT * FROM gwallet WHERE uid=:u', { u: uid });
}
export const bal = async uid => Number((await get('SELECT bal FROM gwallet WHERE uid=:u', { u: uid }))?.bal || 0);
/** افزودن موجودی؛ با ref تکراری false. delta>0. */
export async function credit(uid, n, kind, ref) {
  if (!(n > 0)) return false;
  await wallet(uid);
  if (!(await all('INSERT OR IGNORE INTO gledger(uid,delta,kind,ref,ts) VALUES(:u,:d,:k,:r,:t) RETURNING id', { u: uid, d: n, k: kind, r: `${kind}:${ref}`, t: now() })).length) return false;
  await run('UPDATE gwallet SET bal=bal+:n WHERE uid=:u', { n, u: uid }); return true;
}
/** کسر اتمیک؛ null اگر موجودی کافی نیست. */
export async function debit(uid, n, kind, ref) {
  if (!(n > 0)) return null;
  const r = await all('UPDATE gwallet SET bal=bal-:n WHERE uid=:u AND bal>=:n RETURNING bal', { n, u: uid });
  if (!r.length) return null;
  await run('INSERT INTO gledger(uid,delta,kind,ref,ts) VALUES(:u,:d,:k,:r,:t)', { u: uid, d: -n, k: kind, r: `${kind}:${ref}:${now()}`, t: now() });
  return Number(r[0].bal);
}
/** تعدیل مالک (±). مقدار واقعی اعمال‌شده را برمی‌گرداند. */
export async function adjust(uid, n) {
  await wallet(uid);
  if (n >= 0) { await run('INSERT INTO gledger(uid,delta,kind,ref,ts) VALUES(:u,:d,\'owner\',:r,:t)', { u: uid, d: n, r: `owner:${uid}:${now()}:${Math.random()}`, t: now() }); await run('UPDATE gwallet SET bal=bal+:n WHERE uid=:u', { n, u: uid }); return n; }
  const cur = await bal(uid), take = Math.min(cur, -n); if (take > 0) await debit(uid, take, 'owner', 'adj'); return -take;
}
export async function daily(uid) {
  const d = await cfgInt('gram_daily'); if (!d) return [false, 'روزانه فعلاً غیرفعال است.'];
  const day = tehranDay();
  const r = await all('UPDATE gwallet SET last_daily=:d WHERE uid=:u AND last_daily<:d RETURNING uid', { d: day, u: uid });
  if (!r.length) return [false, 'امروز گرفتی؛ فردا دوباره بیا.'];
  await credit(uid, d, 'daily', `${uid}:${day}`); return [true, `+${d} ${COIN} گرفتی 🎁`];
}
/** ثبت دعوت (یک‌بار برای هر کاربر تازه) و پاداش دعوت‌کننده. */
export async function referral(uid, by, name = '') {
  if (!by || by === uid) return false;
  if (await get('SELECT 1 AS x FROM gwallet WHERE uid=:u', { u: uid })) { await wallet(uid, name); return false; }
  if (!(await get('SELECT 1 AS x FROM gwallet WHERE uid=:u', { u: by }))) { await wallet(uid, name); return false; }
  await run('INSERT OR IGNORE INTO gwallet(uid,ref_by,memo,name) VALUES(:u,:b,:m,:n)', { u: uid, b: by, m: randomChars('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 8), n: String(name).slice(0, 60) });
  const rw = await cfgInt('gram_ref'); if (!rw) return false;
  if (await credit(by, rw, 'ref', String(uid))) { await run('UPDATE gwallet SET invited=invited+1 WHERE uid=:u', { u: by }); await send(by, `🎉 یک نفر با لینک تو آمد؛ <b>${rw}</b> ${COIN} گرفتی.`); return true; }
  return false;
}
export async function transfer(from, to, amt) {
  if (from === to || !(amt > 0)) return [false, 'گیرنده یا مقدار نامعتبر است.'];
  if (!(await get('SELECT 1 AS x FROM gwallet WHERE uid=:u', { u: to }))) return [false, 'گیرنده هنوز ربات را استارت نکرده.'];
  const fee = Math.floor(amt * Math.min(50, await cfgInt('gram_fee')) / 100);
  if (await debit(from, amt + fee, 'xfer_out', `${to}`) === null) return [false, `موجودی کافی نیست؛ لازم: ${amt + fee}`];
  await credit(to, amt, 'xfer_in', `${from}:${now()}:${Math.random()}`);
  await send(to, `💎 <code>${from}</code> برایت <b>${amt}</b> ${COIN} فرستاد.`);
  return [true, `✅ ${amt} ${COIN} فرستاده شد${fee ? ` (کارمزد ${fee})` : ''}.`];
};
/** خرید پلن: Gram کسر و دسترسی کاربر اضافه/تمدید می‌شود. */
export async function buyPlan(uid, tier, days) {
  if (!TIERS.includes(tier) || !DAYS.includes(days)) return [false, 'پلن نامعتبر.'];
  if (tier === 'vip' && !(await vipOn())) return [false, 'خرید VIP فقط با تأیید مالک ممکن است.'];
  const p = await price(tier, days); if (!p) return [false, 'این پلن فروشی نیست.'];
  if (await debit(uid, p, 'plan', `${tier}:${days}`) === null) return [false, `موجودی کافی نیست؛ لازم: ${p} ${COIN}`];
  const u = await get('SELECT until,allowed,tier FROM users WHERE uid=:u', { u: uid }), base = Math.max(u?.allowed && u.until ? u.until : 0, now());
  await run('INSERT INTO users(uid,allowed,until,ts,tier) VALUES(:u,1,:n,:t,:tr) ON CONFLICT(uid) DO UPDATE SET allowed=1,until=:n,ts=:t,tier=:tr', { u: uid, n: base + days * DAY, t: now(), tr: tier });
  return [true, `✅ پلن ${NAME[tier]} برای ${days} روز فعال شد.`];
}

// ── شارژ TON با ممو (هر کاربر ممو اختصاصی؛ بدون cron: هنگام باز کردن کیف پول/دکمهٔ بررسی) ──
const commentOf = m => { let msg = (m && m.message) || ''; if (!msg) { try { msg = new TextDecoder().decode(Uint8Array.from(atob(((m || {}).msg_data || {}).text || ''), ch => ch.charCodeAt(0))); } catch { msg = ''; } } return String(msg).trim(); };
export function classify(txs, pend) {
  const by = new Map(pend.map(o => [o.ref, o])), paid = [], under = [], seen = new Set();
  for (const tx of txs) {
    const m = tx.in_msg || {}; if (!m.source) continue;
    const v = Number(m.value || 0); if (v <= 0) continue;
    const h = (tx.transaction_id || {}).hash || ''; if (seen.has(h)) continue; seen.add(h);
    const o = by.get(commentOf(m)); if (!o) continue;
    if (v >= Number(o.nano) - TOL) { paid.push([o, h]); by.delete(o.ref); } else under.push([o, h, v]);
  }
  return { paid, under };
}
export async function tonFetch(addr) {
  const r = await fetch(`https://toncenter.com/api/v2/getTransactions?address=${encodeURIComponent(addr)}&limit=100`);
  const j = await r.json(); return j.ok ? (j.result || []) : [];
}
export async function tonApply(txs, pend) {
  const { paid, under } = classify(txs, pend); let done = 0;
  for (const [o, h] of paid) {
    if (h && !(await all('INSERT OR IGNORE INTO gtx(hash) VALUES(:h) RETURNING hash', { h })).length) continue;
    if (!(await all('UPDATE gpays SET status=1 WHERE id=:i AND status=0 RETURNING id', { i: o.id })).length) continue;
    await credit(o.uid, o.grams, 'ton', String(o.id)); done++;
    await send(o.uid, `✅ پرداخت TON شناسایی شد؛ <b>${o.grams}</b> ${COIN} اضافه شد.\nموجودی: <b>${await bal(o.uid)}</b>`);
  }
  for (const [o, , v] of under) {
    const k = `gun:${o.id}`; if (await kvGet(k)) continue; await kvSet(k, 1, 86400);
    await send(o.uid, `⚠️ واریز ${tstr(v)} TON دیده شد ولی لازم بود ${tstr(Number(o.nano))} TON؛ شارژ نشد. مابقی را با همان ممو بفرست.`);
  }
  return done;
}
export async function pollIfDue(minGap = 20) {
  const addr = await getS('gram_wallet', ''); if (!addr || !validAddr(addr)) return 0;
  const pend = await all('SELECT * FROM gpays WHERE status=0 AND ts>:t', { t: now() - 2 * DAY }); if (!pend.length) return 0;
  const t = now(), last = Number(await getS('_gram_poll', '0')) || 0; if (t - last < minGap) return 0;
  if (!(await all("INSERT INTO settings(key,value) VALUES('_gram_poll',:t) ON CONFLICT(key) DO UPDATE SET value=:t WHERE CAST(settings.value AS INTEGER)=:l RETURNING key", { t: String(t), l: last })).length) return 0;
  try { return await tonApply(await tonFetch(addr), pend); } catch { return 0; }
}
async function newTonOrder(uid, grams) {
  const per = await cfgInt('gram_per_ton'), nano = Math.max(1, Math.floor(grams * 1e9 / per));
  if (Number((await get('SELECT COUNT(*) AS n FROM gpays WHERE uid=:u AND status=0 AND ts>:t', { u: uid, t: now() - 2 * DAY })).n) >= 5) return null;
  const w = await wallet(uid), ref = `${(await botUsername() || 'B').slice(0, 4).toUpperCase()}-${w.memo}-${randomChars('0123456789', 3)}`;
  const r = await all('INSERT INTO gpays(uid,nano,grams,ref,ts) VALUES(:u,:n,:g,:r,:t) RETURNING id', { u: uid, n: nano, g: grams, r: ref, t: now() });
  return { id: r[0].id, nano, ref };
}

// ── نماها ──
export async function walletView(uid, name = '', note = null) {
  const w = await wallet(uid, name), me = await botUsername();
  return [panel(`${COIN} — کیف پول`, [...(note ? [note, ''] : []), `موجودی: <b>${w.bal}</b> ${COIN}`, `👥 دعوت‌شده: <b>${w.invited}</b>`,
    `🔗 لینک دعوت: <code>https://t.me/${esc(me)}?start=g${uid}</code>`]),
  kb([btn('🎁 روزانه', 'g:d'), btn('🛒 خرید پلن', 'g:sh', 'success')], [btn('💎 شارژ با TON', 'g:t'), btn('🔁 انتقال', 'g:x')], [btn('🔙 خانه', 's:home', 'danger')])];
}
export async function shopView() {
  const rows = []; const vip = await vipOn();
  for (const t of TIERS) { if (t === 'vip' && !vip) continue; let r = []; for (const d of DAYS) { const p = await price(t, d); if (p) { r.push(btn(`${NAME[t]} ${d} روز · ${p}💎`, `g:b:${t}:${d}`)); if (r.length === 2) { rows.push(r); r = []; } } } if (r.length) rows.push(r); }
  return [panel('🛒 خرید پلن با Gram', rows.length ? ['یک پلن انتخاب کن؛ Gram همان لحظه کسر و پلن فعال می‌شود.', ...(vip ? [] : ['👑 VIP فقط با تأیید مالک.'])] : ['فعلاً قیمتی ثبت نشده؛ از مالک بخواه.']), kb(...rows, [btn('💎 کیف پول', 'g:w', 'danger')])];
}
export async function cfgView(note = null) {
  const lines = [...(note ? [note, ''] : [])];
  for (const [k, l] of CFG) lines.push(`${l}: <b>${esc(await getS(k, '') || '—')}</b>`);
  lines.push(`👑 فروش VIP: <b>${(await vipOn()) ? 'روشن' : 'خاموش'}</b>`, '', 'قیمت پلن‌ها (Gram):');
  for (const m of ['n', 'b']) { lines.push('', `<b>${MODELS[m]}</b>`); for (const t of TIERS) lines.push(`${NAME[t]}: ${(await Promise.all(DAYS.map(async d => `${d}=${(await price(t, d, m)) || '—'}`))).join(' · ')}`); }
  return [panel(`⚙️ ${COIN} — تنظیمات مالک`, lines, 'تنظیم قیمت: دکمهٔ «قیمت پلن»، آدرس کیف و نرخ: دکمهٔ مربوط. «تعدیل» برای دادن/گرفتن Gram.'),
    kb(CFG.slice(0, 2).map(([k, l]) => btn(l, `g:c:${k}`)), CFG.slice(2).map(([k, l]) => btn(l, `g:c:${k}`)), [btn('💰 قیمت پلن', 'g:cp'), btn('➕➖ تعدیل', 'g:ca')], [btn((await vipOn()) ? '👑 فروش VIP: روشن' : '👑 فروش VIP: خاموش', 'g:cv'), btn('📊 آمار', 'g:cs')], [btn('🔙 پنل', 's:own', 'danger')])];
}
async function statsText() {
  const n = async q => Number((await get(q)).n || 0);
  return panel('📊 آمار Gram', [`کیف‌ها: ${await n('SELECT COUNT(*) AS n FROM gwallet')}`, `مجموع موجودی: ${await n('SELECT COALESCE(SUM(bal),0) AS n FROM gwallet')}`, `شارژ TON موفق: ${await n('SELECT COUNT(*) AS n FROM gpays WHERE status=1')} · در انتظار: ${await n('SELECT COUNT(*) AS n FROM gpays WHERE status=0')}`, `پلن‌های فروخته‌شده: ${await n("SELECT COUNT(*) AS n FROM gledger WHERE kind='plan'")}`]);
}

/** callbackها (g:*). true اگر مربوط بود. */
export async function gramCallback(q) {
  const [p, act, a1, a2] = String(q.data || '').split(':'); if (p !== 'g') return false;
  const uid = q.from.id, name = q.from.first_name || '', show = async v => { const [t, k] = await v; await edit(q, t, k); };
  if (['cfg', 'c', 'cp', 'cpm', 'cpt', 'cpd', 'ca', 'cv', 'cs'].includes(act) && !isOwner(uid)) { await answer(q, 'فقط مالک.', true); return true; }
  if (act === 'cfg') { await answer(q); return await show(cfgView()), true; }
  if (act === 'w') { await answer(q); await pollIfDue(); return await show(walletView(uid, name)), true; }
  if (act === 'd') { const [ok, msg] = await daily(uid); await answer(q, msg, !ok); return await show(walletView(uid, name, msg)), true; }
  if (act === 'sh') { await answer(q); return await show(shopView()), true; }
  if (act === 'b') { const [ok, msg] = await buyPlan(uid, a1, Number(a2)); await answer(q, msg, true); if (ok) return await show(walletView(uid, name, msg)), true; return true; }
  if (act === 't') {
    await answer(q);
    if (!(await tonOn())) return await edit(q, '⛔ شارژ با TON فعال نیست.', kb([btn('🔙', 'g:w', 'danger')])), true;
    const per = await cfgInt('gram_per_ton'), opts = [100, 500, 1000, 5000].filter(x => x >= 1);
    return await edit(q, panel('💎 شارژ با TON', [`نرخ: هر ۱ TON = <b>${per}</b> ${COIN}`, 'مقدار را انتخاب کن یا عدد دلخواه را با «✏️» بفرست.']), kb(opts.map(x => btn(`${x}💎`, `g:tn:${x}`)), [btn('✏️ مقدار دلخواه', 'g:te')], [btn('🔙', 'g:w', 'danger')])), true;
  }
  if (act === 'te') { await answer(q); await kvSet(`st:${uid}`, { a: 'gten' }); await send(q.message.chat.id, 'چند Gram می‌خواهی؟ یک عدد بفرست.'); return true; }
  if (act === 'tn' || act === 'ck') {
    if (act === 'ck') { await answer(q, '🔍 در حال بررسی…'); const n = await pollIfDue(5); if (!n) await answer(q, 'هنوز پرداختی دیده نشد؛ چند دقیقه بعد دوباره بزن.', true); return await show(walletView(uid, name)), true; }
    await answer(q); return await sendOrder(q.message.chat.id, uid, Number(a1)), true;
  }
  if (act === 'x') { await answer(q); await kvSet(`st:${uid}`, { a: 'gtr' }); await send(q.message.chat.id, 'آیدی عددی گیرنده و مقدار را بفرست؛ مثل <code>123456 50</code>'); return true; }
  if (act === 'c') { await answer(q); const it = CFG.find(x => x[0] === a1); if (!it) return true; await kvSet(`st:${uid}`, { a: 'gcfg', k: a1 }); await send(q.message.chat.id, `${it[1]} را بفرست${it[2] === 'int' ? ' (عدد؛ ۰ = خاموش)' : ''}:`); return true; }
  if (act === 'cp') { await answer(q); return await edit(q, panel('💰 قیمت پلن‌ها', ['برای کدام مدل سلف قیمت می‌گذاری؟', `${MODELS.n}: با ورود شماره، همهٔ قابلیت‌ها`, `${MODELS.b}: بدون ورود (Business)، قابلیت کمتر`]), kb([btn(MODELS.n, 'g:cpm:n'), btn(MODELS.b, 'g:cpm:b')], [btn('🔙', 'g:cfg', 'danger')])), true; }
  if (act === 'cpm' && ['n', 'b'].includes(a1)) { await answer(q); const rows = []; for (const t of TIERS) rows.push(btn(NAME[t], `g:cpt:${a1}:${t}`)); return await edit(q, panel(`💰 قیمت ${MODELS[a1]}`, ['پلن را انتخاب کن:']), kb(rows.slice(0, 2), rows.slice(2), [btn('🔙', 'g:cp', 'danger')])), true; }
  if (act === 'cpt' && ['n', 'b'].includes(a1) && TIERS.includes(a2)) {
    await answer(q); const ds = []; for (const d of DAYS) ds.push(btn(`${d} روز: ${(await price(a2, d, a1)) || '—'}`, `g:cpd:${a1}:${a2}:${d}`));
    return await edit(q, panel(`💰 ${MODELS[a1]} — ${NAME[a2]}`, ['مدت را انتخاب کن، بعد قیمت (Gram) را بفرست. ۰ = حذف قیمت (فروشی نیست).']), kb(ds.slice(0, 2), ds.slice(2, 4), ds.slice(4), [btn('🔙', `g:cpm:${a1}`, 'danger')])), true;
  }
  if (act === 'cpd') { const [, , , , d] = String(q.data).split(':'); await answer(q); await kvSet(`st:${uid}`, { a: 'gprice2', m: a1, t: a2, d: Number(d) }); await send(q.message.chat.id, `قیمت ${MODELS[a1]} · ${NAME[a2]} · ${d} روز را به Gram بفرست (۰ = حذف):`); return true; }
  if (act === 'ca') { await answer(q); await kvSet(`st:${uid}`, { a: 'gadj' }); await send(q.message.chat.id, 'آیدی و مقدار (±): <code>123456 +200</code> یا <code>123456 -50</code>'); return true; }
  if (act === 'cv') { await putS('gram_vip', (await vipOn()) ? '0' : '1'); await answer(q); return await show(cfgView()), true; }
  if (act === 'cs') { await answer(q); await send(q.message.chat.id, await statsText()); return true; }
  return true;
}
async function sendOrder(chat, uid, grams) {
  if (!(grams > 0 && grams <= 1e7)) return void await send(chat, '❌ مقدار نامعتبر.');
  const o = await newTonOrder(uid, grams); if (!o) return void await send(chat, '⚠️ چند سفارش باز داری؛ اول آن‌ها را پرداخت کن یا چند ساعت صبر کن.');
  const addr = await getS('gram_wallet', '');
  await send(chat, panel('💎 پرداخت با TON', [`${grams} ${COIN}`, `1️⃣ آدرس:\n<code>${esc(addr)}</code>`, `2️⃣ مبلغ (دقیق):\n<code>${tstr(o.nano)}</code> TON`, `3️⃣ ممو/کامنت (<b>حتماً</b>):\n<code>${esc(o.ref)}</code>`], 'بعد از واریز دکمهٔ «بررسی پرداخت» را بزن. مبلغ یا ممو اشتباه باشد شارژ نمی‌شود.'),
    kb([btn('💳 Tonkeeper', null, 'primary', `https://app.tonkeeper.com/transfer/${addr}?amount=${o.nano}&text=${encodeURIComponent(o.ref)}`)], [btn('🔄 بررسی پرداخت', `g:ck:${o.id}`, 'success')], [btn('🔙 کیف پول', 'g:w', 'danger')]));
}
/** پیام‌های متنی FSM. true اگر مصرف شد. */
export async function gramMessage(m, st) {
  if (!st?.a || !String(st.a).startsWith('g')) return false;
  const uid = m.from.id, text = toEn(String(m.text || '')).trim(), chat = m.chat.id;
  if (st.a === 'gten') { await kvDel(`st:${uid}`); await sendOrder(chat, uid, posInt(text) || 0); return true; }
  if (st.a === 'gtr') {
    await kvDel(`st:${uid}`); const [a, b] = text.split(/\s+/), [ok, msg] = await transfer(uid, posInt(a) || 0, posInt(b) || 0); await send(chat, msg); return true;
  }
  if (!isOwner(uid)) return false;
  if (st.a === 'gcfg') {
    const it = CFG.find(x => x[0] === st.k); if (!it) return true;
    if (it[2] === 'text' && text && !validAddr(text)) { await send(chat, '❌ آدرس TON معتبر نیست (۴۸ نویسه).'); return true; }
    if (it[2] === 'int' && !/^\d{1,9}$/.test(text)) { await send(chat, '❌ یک عدد بفرست.'); return true; }
    if (st.k === 'gram_fee' && Number(text) > 50) { await send(chat, '❌ کارمزد حداکثر ۵۰٪.'); return true; }
    await kvDel(`st:${uid}`); await putS(st.k, it[2] === 'text' && !text ? '' : text); const [t, k] = await cfgView('✅ ذخیره شد.'); await send(chat, t, k); return true;
  }
  if (st.a === 'gprice2') {
    if (!/^\d{1,9}$/.test(text)) { await send(chat, '❌ یک عدد بفرست (۰ = حذف).'); return true; }
    if (!['n', 'b'].includes(st.m) || !TIERS.includes(st.t) || !DAYS.includes(Number(st.d))) { await kvDel(`st:${uid}`); return true; }
    await kvDel(`st:${uid}`); await putS(`${st.m === 'n' ? 'gram_nprice' : 'gram_price'}_${st.t}_${st.d}`, String(Number(text)));
    const [t, k] = await cfgView(`✅ ${MODELS[st.m]} · ${NAME[st.t]} · ${st.d} روز = ${Number(text) || 'حذف'}`); await send(chat, t, k); return true;
  }
  if (st.a === 'gprice') {
    const [t0, d, p] = text.toLowerCase().split(/\s+/); if (!TIERS.includes(t0) || !DAYS.includes(Number(d)) || !/^\d{1,9}$/.test(p || '')) { await send(chat, '❌ قالب: <code>pro 30 500</code>'); return true; }
    await kvDel(`st:${uid}`); await putS(`gram_price_${t0}_${d}`, p); const [t, k] = await cfgView('✅ قیمت ثبت شد.'); await send(chat, t, k); return true;
  }
  if (st.a === 'gadj') {
    const [a, b] = text.split(/\s+/), id = posInt(a), n = Number((b || '').replace('+', ''));
    if (!id || !Number.isInteger(n) || !n || Math.abs(n) > 1e9) { await send(chat, '❌ قالب: <code>123456 +200</code>'); return true; }
    await kvDel(`st:${uid}`); const got = await adjust(id, n); await send(chat, `✅ ${got > 0 ? '+' : ''}${got} ${COIN} برای <code>${id}</code> (موجودی ${await bal(id)})`);
    if (got) await send(id, `💎 مالک موجودی‌ات را ${got > 0 ? 'افزایش' : 'کاهش'} داد: ${got > 0 ? '+' : ''}${got} ${COIN}`); return true;
  }
  return false;
}
