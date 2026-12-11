// رفرال و لول، کیف پول و خرید ♥️ با استارز و TON خودکار با ممو (پورت بخش‌های main.py + tonpay.py).
import { fetch } from 'sdk';
import { all, get, run, now, esc, B, K, HOME_BTN, COIN, show, tell, answer, tg, user, setst, S, Si, Sf, setS, on, bal, add, isAdmin, sendBanner, refLink, ownerId } from './core.js';
import { randomChars } from './kit.js';

// ── رفرال ──
export const lvl = async inv => 1 + Math.floor(inv / Math.max(1, await Si('lvl_step')));
export async function creditRef(ref, newuid) {
  if ((await S('on_ref')) !== '1' || !(await user(ref))) return;
  const t = now();
  await run('INSERT OR IGNORE INTO refs(new_,ref,ts) VALUES(:n,:r,:t)', { n: newuid, r: ref, t });
  if (Number((await get('SELECT COUNT(*) AS n FROM refs WHERE ref=:r AND ts>:t', { r: ref, t: t - 86400 })).n) > Math.max(1, await Si('ref_cap'))) return; // ضدتقلب
  await run('UPDATE users SET invites=invites+1 WHERE id=:r', { r: ref });
  const inv = (await user(ref)).invites, bonus = await Si('refbonus');
  await add(ref, bonus);
  let txt = `🎉 یک نفر با لینک دعوتت وارد شد! +${bonus} ${COIN}`;
  const step = Math.max(1, await Si('lvl_step'));
  if (inv % step === 0) {
    txt += `\n🚀 <b>لول‌آپ!</b> الان لول <b>${await lvl(inv)}</b> هستی`;
    const lb = await Si('lvl_bonus');
    if (lb > 0) { await add(ref, lb); txt += ` و ${lb} ${COIN} هدیه گرفتی.`; }
  }
  await tell(ref, txt);
}
export async function refScreen(c) {
  if ((await S('on_ref')) !== '1') return show(c, '⛔ سیستم دعوت دوستان فعلاً غیرفعال است.', K([B('🔙 کیف پول', 's:h')]));
  const r = await user(c.uid), inv = r.invites, step = Math.max(1, await Si('lvl_step')), link = await refLink(c.uid);
  return show(c, `👥 <b>دعوت دوستان — ${COIN} رایگان</b>\n\nهر دوستی که با لینکت وارد بشه <b>${await Si('refbonus')}</b> ${COIN} می‌گیری.\nهر <b>${step}</b> دعوت = یک لول‌آپ با <b>${await Si('lvl_bonus')}</b> ${COIN} هدیه 🚀\n\n📊 دعوت‌ها: <b>${inv}</b> · لول: <b>${await lvl(inv)}</b> · تا لول بعدی: <b>${step - inv % step}</b> دعوت\n\n🔗 لینک تو:\n<code>${link}</code>`,
    K([B('🖼 دریافت بنر', 's:bn')], [B('📤 اشتراک‌گذاری لینک', null, 'primary', `https://t.me/share/url?url=${encodeURIComponent(link)}`)], [B('🔙 کیف پول', 's:h')]));
}

// ── کیف پول و خرید ──
export async function sizes() {
  const out = new Set();
  for (const s of (await S('buy_sizes')).replace(/،/g, ',').replace(/ /g, ',').split(',')) if (/^\d+$/.test(s.trim()) && +s > 0 && +s <= 1e6) out.add(+s);
  return [...out].sort((a, b) => a - b).slice(0, 8);
}
export const starsFor = async n => Math.max(1, Math.ceil(n * await Sf('rate_star')));
export const nanoFor = async n => Math.max(1, Math.round(n * await Sf('rate_ton') * 1e9));
export const tstr = nano => (nano / 1e9).toFixed(9).replace(/0+$/, '').replace(/\.$/, '');
export const starOn = async () => (await Sf('rate_star')) > 0;
export const tonOn = async () => (await Sf('rate_ton')) > 0 && !!(await S('ton'));

export async function shopHome(c) {
  const rows = [];
  if ((await starOn()) || (await tonOn())) {
    for (const n of await sizes()) {
      const row = [];
      if (await starOn()) row.push(B(`${n} ${COIN} · ⭐ ${await starsFor(n)}`, `s:st:${n}`, 'success'));
      if (await tonOn()) row.push(B(`${n} ${COIN} · 💎 ${tstr(await nanoFor(n))}`, `s:t:${n}`));
      rows.push(row);
    }
    rows.push([B('✏️ مقدار دلخواه', 's:c')]);
  }
  if ((await S('on_ref')) === '1') rows.push([B(`🎁 ${COIN} رایگان (دعوت دوستان)`, 's:ref', 'success')]);
  rows.push([HOME_BTN()]);
  const sell = (await starOn()) || (await tonOn()) ? 'یک بسته انتخاب کن 👇' : 'فروش فعلاً غیرفعال است.';
  return show(c, `${COIN} <b>کیف پول</b>\n\nموجودی: <b>${await bal(c.uid)}</b> ${COIN}\nلول: <b>${await lvl((await user(c.uid)).invites)}</b>\n\n${sell}`, K(...rows));
}
export async function buyStars(c, n) {
  if (!(await starOn()) || !(n > 0 && n <= 1e6)) return show(c, '⛔ خرید با استارز فعال نیست.', K([B('🔙 کیف پول', 's:h')]));
  return tg('sendInvoice', { chat_id: c.uid, title: `خرید ${n} ${COIN}`, description: `${n} ${COIN} برای استفاده در ربات`, payload: `h:${n}`, currency: 'XTR', prices: [{ label: `${n} ${COIN}`, amount: await starsFor(n) }] });
}
export async function buyTon(c, n) {
  if (!(await tonOn()) || !(n > 0 && n <= 1e6)) return show(c, '⛔ خرید با TON فعال نیست.', K([B('🔙 کیف پول', 's:h')]));
  const t = now();
  if (Number((await get("SELECT COUNT(*) AS n FROM pays WHERE uid=:u AND kind='ton' AND status=0 AND ts>:t", { u: c.uid, t: t - 172800 })).n) >= 5)
    return show(c, '⚠️ چند سفارش باز داری؛ اول اونا رو پرداخت کن یا چند ساعت صبر کن.', K([B('🔙 کیف پول', 's:h')]));
  const nano = await nanoFor(n), memo = 'H' + randomChars('0123456789ABCDEF', 8);
  const ins = await all("INSERT INTO pays(uid,kind,amount,coins,ref,ts,status) VALUES(:u,'ton',:a,:n,:m,:t,0) RETURNING id", { u: c.uid, a: nano / 1e9, n, m: memo, t });
  const pid = ins[0].id, addr = await S('ton');
  return show(c, `💎 <b>پرداخت با TON</b> — ${n} ${COIN}\n\n1️⃣ آدرس:\n<code>${esc(addr)}</code>\n2️⃣ مبلغ (دقیق):\n<code>${tstr(nano)}</code> TON\n3️⃣ ممو / کامنت (<b>حتماً</b> وارد کن):\n<code>${memo}</code>\n\nبعد از واریز، ربات خودکار تراکنش رو با ممو پیدا می‌کنه و ${COIN} رو شارژ می‌کنه (معمولاً کمتر از ۲ دقیقه).\n⚠️ بدون ممو یا با مبلغ کمتر، شارژ انجام نمی‌شه. ممو فقط برای همین سفارشه.`,
    K([B('💳 پرداخت با Tonkeeper', null, 'primary', `https://app.tonkeeper.com/transfer/${addr}?amount=${nano}&text=${memo}`)], [B('🔄 بررسی پرداخت', `s:ck:${pid}`, 'success')], [B('🔙 کیف پول', 's:h')]));
}
export async function shopCb(c, r, parts) {
  const uid = c.uid, act = parts[1];
  if (act === 'h') { await pollIfDue(); return shopHome(c); }
  if (act === 'ref') return refScreen(c);
  if (act === 'bn') return (await S('on_ref')) !== '1' ? refScreen(c) : sendBanner(uid);
  if ((act === 'st' || act === 't') && /^\d+$/.test(parts[2] || '')) {
    const n = +parts[2];
    if (!(await sizes()).includes(n)) return answer(c.q, 'این بسته دیگر موجود نیست.', true);
    return act === 'st' ? buyStars(c, n) : buyTon(c, n);
  }
  if (act === 'c') {
    const rows = [];
    if (await starOn()) rows.push([B('⭐ استارز', 's:cm:st', 'success')]);
    if (await tonOn()) rows.push([B('💎 TON', 's:cm:t')]);
    rows.push([B('🔙 کیف پول', 's:h')]);
    return show(c, '✏️ با چه روشی می‌خوای بخری؟', K(...rows));
  }
  if (act === 'cm' && ['st', 't'].includes(parts[2])) { await setst(uid, 'buy:' + parts[2]); return show(c, `✏️ چند تا ${COIN} می‌خوای؟ یک عدد بین ۱ تا ۱۰۰۰۰۰ بفرست:`, K([B('❌ انصراف', 'st:x')])); }
  if (act === 'ck' && /^\d+$/.test(parts[2] || '')) {
    let p = await get('SELECT * FROM pays WHERE id=:i AND uid=:u', { i: +parts[2], u: uid });
    if (!p) return answer(c.q, 'سفارش پیدا نشد.', true);
    if (p.status === 0) { await pollIfDue(0); p = await get('SELECT * FROM pays WHERE id=:i', { i: p.id }); }
    if (p.status === 1) return show(c, `✅ پرداخت تایید شد! <b>${p.coins}</b> ${COIN} اضافه شد.\nموجودی: <b>${await bal(uid)}</b> ${COIN}`, K([HOME_BTN()]));
    if (p.status === 3) return answer(c.q, '⌛ این سفارش منقضی شده است.', true);
    return answer(c.q, 'هنوز تراکنشی با این ممو و مبلغ دیده نشد. چند دقیقه بعد دوباره بزن.', true);
  }
}
export async function buyAmount(c, r, m) {
  const t = String(m.text || '').trim();
  if (!/^\d+$/.test(t) || !(+t > 0 && +t <= 1e6)) return tell(c.chat, '⚠️ یک عدد بین ۱ تا ۱۰۰۰۰۰ بفرست.');
  await setst(c.uid);
  return r.state.slice(4) === 'st' ? buyStars(c, +t) : buyTon(c, +t);
}
export async function onPreCheckout(q) {
  const p = String(q.invoice_payload || '');
  const ok = p.startsWith('h:') && /^\d+$/.test(p.slice(2)) && +p.slice(2) > 0 && +p.slice(2) <= 1e6 && (await starOn());
  return tg('answerPreCheckoutQuery', { pre_checkout_query_id: q.id, ok, ...(ok ? {} : { error_message: 'این روش فعلاً در دسترس نیست.' }) });
}
export async function onPaid(m) {
  const sp = m.successful_payment, uid = m.from.id;
  if (!String(sp.invoice_payload).startsWith('h:')) return;
  const n = +String(sp.invoice_payload).slice(2);
  const got = await all("INSERT OR IGNORE INTO pays(uid,kind,amount,coins,ref,ts,status) VALUES(:u,'stars',:a,:n,:r,:t,1) RETURNING id", { u: uid, a: sp.total_amount, n, r: sp.telegram_payment_charge_id, t: now() });
  if (got.length) { await add(uid, n); await tell(m.chat.id, `✅ پرداخت موفق! <b>${n}</b> ${COIN} اضافه شد.\nموجودی: <b>${await bal(uid)}</b> ${COIN}`, K([HOME_BTN()])); }
}

// ── شارژ خودکار TON با ممو ──
const TOL = 1000;
const commentOf = m => { let msg = (m && m.message) || ''; if (!msg) { try { msg = new TextDecoder().decode(Uint8Array.from(atob(((m || {}).msg_data || {}).text || ''), ch => ch.charCodeAt(0))); } catch { msg = ''; } } return msg.trim(); };
export function classify(txs, orders) {
  const byMemo = new Map(orders.map(o => [o.ref, o])), paid = [], under = [], stray = [], seen = new Set();
  for (const tx of txs) {
    const m = tx.in_msg || {};
    if (!m.source) continue;
    const value = Number(m.value || 0); if (value <= 0) continue;
    const h = (tx.transaction_id || {}).hash || ''; if (seen.has(h)) continue; seen.add(h);
    const cm = commentOf(m), o = byMemo.get(cm);
    if (!o) { stray.push([h, value, cm.slice(0, 80)]); continue; }
    if (value >= Math.round(Number(o.amount) * 1e9) - TOL) { paid.push([o, h, value]); byMemo.delete(cm); } else under.push([o, h, value]);
  }
  return { paid, under, stray };
}
export async function tonFetch(addr) {
  const key = await S('toncenter_key');
  const r = await fetch(`https://toncenter.com/api/v2/getTransactions?address=${encodeURIComponent(addr)}&limit=100`, key ? { headers: { 'X-API-Key': key } } : undefined);
  const j = await r.json();
  return j.ok ? (j.result || []) : [];
}
export async function tonApply(txs, pend) {
  const { paid, under, stray } = classify(txs, pend);
  let done = 0;
  for (const [o, h] of paid) {
    if (h && !(await all('INSERT OR IGNORE INTO txs(hash) VALUES(:h) RETURNING hash', { h })).length) continue;
    if (!(await all('UPDATE pays SET status=1 WHERE id=:i AND status=0 RETURNING id', { i: o.id })).length) continue;
    await add(o.uid, o.coins); done++;
    await tell(o.uid, `✅ پرداخت TON شناسایی شد! <b>${o.coins}</b> ${COIN} اضافه شد.\nموجودی: <b>${await bal(o.uid)}</b> ${COIN}`, K([HOME_BTN()]));
  }
  const t = now();
  for (const [o, h, value] of under) {
    if ((await all("INSERT OR IGNORE INTO unmatched(hash,value,comment,kind,ts) VALUES(:h,:v,:c,'under',:t) RETURNING hash", { h, v: value, c: o.ref, t })).length) {
      const need = tstr(Math.round(o.amount * 1e9));
      await tell(o.uid, `⚠️ واریز ${tstr(value)} TON با ممو <code>${o.ref}</code> دیده شد ولی مبلغ لازم <b>${need}</b> TON بود؛ شارژ انجام نشد.\nمابقی را با <b>همان ممو</b> و مبلغ کامل دوباره نفرست؛ به پشتیبانی پیام بده تا مالک بررسی کند.`);
      if (ownerId()) await tell(ownerId(), `⚠️ کم‌پرداخت TON: کاربر <code>${o.uid}</code> · ممو <code>${o.ref}</code> · دریافتی ${tstr(value)} · لازم ${need}`);
    }
  }
  for (const [h, value, cm] of stray) {
    if (await get('SELECT 1 AS x FROM txs WHERE hash=:h', { h })) continue;
    await run("INSERT OR IGNORE INTO unmatched(hash,value,comment,kind,ts) VALUES(:h,:v,:c,'stray',:t)", { h, v: value, c: cm, t });
  }
  return done;
}
/** بدون cron: روی تعامل‌های کیف پول و دکمهٔ «بررسی پرداخت» اجرا می‌شود؛ حداقل فاصله minGap ثانیه، یک پولر در هر لحظه. */
export async function pollIfDue(minGap = 20) {
  const addr = await S('ton'); if (!addr) return 0;
  const pend = await all("SELECT * FROM pays WHERE kind='ton' AND status=0 AND ts>:t", { t: now() - 172800 });
  if (!pend.length) return 0;
  const t = now(), last = Number(await S('_ton_poll_at')) || 0;
  if (t - last < minGap) return 0;
  const claim = await all("INSERT INTO settings(key,value) VALUES('_ton_poll_at',:t) ON CONFLICT(key) DO UPDATE SET value=:t WHERE CAST(settings.value AS INTEGER)=:last RETURNING key", { t: String(t), last });
  if (!claim.length) return 0;
  try { return await tonApply(await tonFetch(addr), pend); } catch { return 0; }
}
