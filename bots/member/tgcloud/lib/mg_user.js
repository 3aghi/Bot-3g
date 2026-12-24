// بخش کاربر ممبرگیر: منو، شرایط ورود، 💎 رایگان، کیف پول، رفرال، آگهی (ثبت/پاداش/لغو)، انتقال، TON، سطح.
import * as T from './mg_traits.js';
import * as C from './mg_core.js';
import { rxOn, rxText, rxCb, rxClear } from './mg_rx.js';
import { fetch } from 'sdk';
// import نام‌دار (نه destructure) تا حلقهٔ import در بستهٔ Serverless مشکلی نسازد
import { all, get, run, now, esc, send, edit, answer, tg, getS, putS, kvGet, kvSet, kvDel, botUsername, ownerId, money, B, K, P, HOME, BACKB, S, Sf, F, user, bal, isAdmin, filled } from './mg_core.js';

// ── FSM ──
export const stGet = async uid => (await kvGet(`st:${uid}`)) || { s: null, d: {} };
export const stSet = (uid, s, d = {}) => kvSet(`st:${uid}`, { s, d }, 7200);
export const stClear = uid => { rxClear(uid).catch(() => {}); return kvDel(`st:${uid}`); };
export async function show(c, text, markup) {
  if (c.q && c.q.message) { const r = await edit(c.q, text, markup); if (r.ok || /not modified/i.test(r.err || '')) return r; await tg('deleteMessage', { chat_id: c.q.message.chat.id, message_id: c.q.message.message_id }); }
  return send(c.chat, text, markup);
}
const fnum = t => { const v = Number(String(t || '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[,٬]/g, '').trim()); return Number.isFinite(v) && String(t).trim() !== '' ? v : null; };
const fint = t => { const v = fnum(t); return v !== null && Number.isInteger(v) ? v : null; };

// ── منو ──
async function supportBtn() {
  const raw = ((await getS('support_target', '')) || '').trim(); let url = '';
  if (/^\d{5,15}$/.test(raw)) url = `tg://user?id=${raw}`; else if (/^https?:|^tg:/.test(raw)) url = raw; else { const u = raw.replace(/^(?:https?:\/\/)?(?:t\.me|telegram\.me)\//i, '').replace(/^@/, ''); if (/^\w{4,32}$/.test(u)) url = `https://t.me/${u}`; }
  return url ? B('🆘 پشتیبانی', null, 'danger', url) : B('🆘 پشتیبانی', 'support', 'danger');
}
export async function homeScreen(uid) {
  const u = await user(uid), s = await C.summary(uid), b = u.balance;
  const next = s.orders_open ? '📊 سفارش فعال داری؛ پیشرفتش را از «حساب من ← سفارش‌ها» ببین.' : b <= 0 ? '👉 قدم اول: دکمهٔ «🎁 💎 بگیر» را بزن و چند 💎 رایگان جمع کن.' : '👉 قدم بعدی: با 💎 خودت «🚀 سفارش» را بزن و ممبر بگیر.';
  const rows = [[B('🚀 سفارش', 'order:new', 'success'), B('🎁 💎 بگیر', 'free:menu', 'success')], [await supportBtn(), B('📘 راهنما', 'help')], [B('👤 حساب من', 'acct')]];
  if (await isAdmin(uid)) rows[rows.length - 1].push(B('⚙️ پنل مدیریت', 'admin:home'));
  return [P('💎 ممبرگیر', `👋 سلام <b>${esc(u.first_name || 'دوست من')}</b>`, `💎 تو: <b>${money(b)}</b>   🏅 سطح <b>${u.level}</b>`, '', next, '', 'ساده است: <b>💎 بگیر</b> ← <b>💎 خرج کن</b> ← کانالت رشد می‌کند 🚀', { hint: '🤔 گیج شدی؟ «📘 راهنما» را بزن.' }), K(...rows)];
}
export async function home(c) { await stClear(c.uid); const [t, k] = await homeScreen(c.uid); return show(c, t, k); }
async function requireGate(c) {
  const miss = await C.missingGates(c.uid); if (!miss.length) return true;
  const [t, k] = await C.gatePrompt(c.uid, miss); await show(c, t, k); return false;
}

// ── استارت ──
export async function start(c, m) {
  await stClear(c.uid);
  const arg = ((m.text || '').split(/\s+/)[1] || '').trim(); let ref = null; const rm = arg.match(/^ref_(\d+)$/); if (rm) ref = Number(rm[1]);
  if (await C.isBanned(c.uid)) return;
  const isNew = await C.upsert(m.from, ref);
  if (isNew) {
    const rw = await Sf('first_login_reward'); if (rw > 0) await C.addBal(c.uid, rw, 'first_login');
    await send(c.chat, `🎉 <b>خوش اومدی به ممبرگیر!</b>\n${rw > 0 ? `🎁 هدیهٔ ورود: <b>+${money(rw)}💎</b>\n` : ''}با <b>💎</b> کانالت را رشد بده؛ 💎 هم رایگان می‌گیری. بزن بریم 👇`);
  }
  const miss = await C.missingGates(c.uid);
  if (miss.length) { const [t, k] = await C.gatePrompt(c.uid, miss); return send(c.chat, t, k); }
  await settleReferral(c.uid);
  const rep = arg.match(/^rep_(\d+)$/);
  if (rep) { await stSet(c.uid, 'report', { oid: Number(rep[1]) }); return send(c.chat, P('🚩 گزارش آگهی', `آگهی <b>#${rep[1]}</b>`, { hint: 'دلیل گزارش را بنویسید:' }), BACKB('home', '❌ انصراف')); }
  const sad = arg.match(/^sad_(\d+)$/);
  if (sad) { const S = await import('./mg_star.js'); const a = await S.starRow(Number(sad[1])); if (a && a.status === 'open' && (await F('stars_enabled'))) return send(c.chat, S.starText(a), await S.starKb(a, true)); }
  const ad = arg.match(/^ad_(\d+)$/);
  if (ad) { const o = await C.orderRow(Number(ad[1])); if (o && o.status === 'open') return send(c.chat, C.orderText(o), C.orderKb(o, (await C.me()).username, true, 'home')); const url = await getS('receipt_channel_url', ''); return send(c.chat, P('✅ شرایط ورود کامل شد', 'حالا به کانال آگهی‌ها برگردید و دکمهٔ همان آگهی را بزنید.'), K(...(url ? [[B('📣 کانال آگهی‌ها', null, 'primary', url)]] : []), [HOME()])); }
  const [t, k] = await homeScreen(c.uid); return send(c.chat, t, k);
}
export async function settleReferral(uid) {
  if ((await C.missingGates(uid)).length) return;
  const r = await C.payReferral(uid); if (!r) return;
  if (r[1] > 0) {
    const u = await user(uid), lines = [`🎉 دوستتان <a href="tg://user?id=${uid}">${esc(u.first_name || uid)}</a> فعال شد و <b>${money(r[1])}💎</b> به موجودی شما اضافه شد.`];
    if (r[2].premium_bonus > 0) lines.push(`⭐ دوستتان کاربر پرمیوم است؛ <b>${money(r[2].premium_bonus)}💎</b> بونوس پرمیوم هم گرفتید.`);
    if (r[2].level_bonus > 0) lines.push(`🏅 بونوس سطح: <b>+${money(r[2].level_bonus)}💎</b>`);
    await send(r[0], lines.join('\n'));
  }
  await C.announceLevel(r[0]);
  try { await T.settle(uid); } catch { /* بهترین‌تلاش */ }
}

// ── گیت‌ها ──
const cap = () => { const a = C.now() % 7 + 3, b = (C.now() >> 3) % 6 + 2; return [a, b]; };
export async function gateCb(c, a) {
  if (a === 'check') { const miss = await C.missingGates(c.uid); if (miss.length) { const [t, k] = await C.gatePrompt(c.uid, miss); await show(c, t, k); return answer(c.q, 'هنوز موارد ناقص است.', true); } await settleReferral(c.uid); await answer(c.q, '✅ تأیید شد'); return home(c); }
  if (a === 'captcha') { const x = Math.floor(Math.random() * 8) + 2, y = Math.floor(Math.random() * 8) + 2, ans = x + y, opts = new Set([ans]); while (opts.size < 4) opts.add(ans + Math.floor(Math.random() * 7) - 3 || ans + 5); await kvSet(`cap:${c.uid}`, { ans, tries: 0 }, 600); await answer(c.q); return show(c, P('🧩 کپچا', `حاصل <b>${x} + ${y}</b> چند می‌شود؟`), K([...[...opts].sort(() => Math.random() - 0.5)].map(v => B(String(v), `gate:cp:${v}`)), [B('🔙', 'gate:check', 'danger')])); }
  if (a.startsWith('cp:')) { const st = await kvGet(`cap:${c.uid}`); if (!st) return answer(c.q, 'منقضی شد؛ دوباره کپچا را بزنید.', true); if (Number(a.slice(3)) === st.ans) { await run('UPDATE users SET captcha_verified=1 WHERE id=:u', { u: c.uid }); await kvDel(`cap:${c.uid}`); await answer(c.q, '✅ درست بود'); return gateCb(c, 'check'); } st.tries++; if (st.tries >= 3) { await kvDel(`cap:${c.uid}`); await answer(c.q, '❌ سه بار اشتباه؛ دوباره کپچا را بزنید.', true); return gateCb(c, 'check'); } await kvSet(`cap:${c.uid}`, st, 600); return answer(c.q, '❌ اشتباه بود', true); }
  if (a === 'phone') { await answer(c.q); return send(c.chat, '📱 برای تأیید، دکمهٔ زیر را بزنید تا شمارهٔ خودتان ارسال شود:', { keyboard: [[{ text: '📱 ارسال شماره من', request_contact: true }]], resize_keyboard: true, one_time_keyboard: true }); }
  return answer(c.q);
}
export async function onContact(c, m) {
  if (!m.contact || m.contact.user_id !== c.uid) return send(c.chat, '❌ فقط شمارهٔ خودتان پذیرفته می‌شود.');
  await run('UPDATE users SET phone_verified=1 WHERE id=:u', { u: c.uid });
  await send(c.chat, '✅ شماره تأیید شد.', { remove_keyboard: true }); await settleReferral(c.uid); const [t, k] = await homeScreen(c.uid); return send(c.chat, t, k);
}

// ── 💎 رایگان ──
async function freeHub(c, notice = null) {
  const u = await user(c.uid), s = await C.summary(c.uid), pct = await C.pctEff(u.level), pb = await Sf('referral_premium_bonus'), daily = await F('daily_reward_enabled'), url = await getS('receipt_channel_url', '');
  const lines = [...(notice ? [notice, ''] : []), `💎 موجودی شما: <b>${money(u.balance)}💎</b>`, '', 'با 💎 رایگان می‌توانی برای کانال یا گروهت ممبر سفارش بدهی. راه‌های گرفتنش:', '',
    '📣 <b>آگهی‌ها</b> — در یک آگهی عضو شو و «دریافت پاداش» را بزن',
    `👥 <b>دعوت دوستان</b> — هر دوست فعال <b>${money(await Sf('referral_reward'))}💎</b>` + (pb > 0 ? ` (دوست پرمیوم: <b>+${money(pb)}💎</b> بیشتر)` : '')];
  if (daily) lines.push('🎁 <b>💎 روزانه</b> — هر روز یک بار بزن و 💎 بگیر');
  if (pct > 0) lines.push('', `🏅 سطح شما <b>${u.level}</b> است: روی همهٔ این راه‌ها <b>${money(pct)}٪</b> بونوس می‌گیرید.`);
  const done = await C.dailyDone(c.uid), rows = [[B('📣 آگهی‌ها در ربات', 'ads:0', 'primary'), ...(url ? [B('📢 کانال آگهی‌ها', null, 'primary', url)] : [])], ...((await F('stars_enabled')) ? [[B('⭐ آگهی‌های استارز (دونیت و پاداش)', 'star:list:0', 'success')]] : []), [B('👥 دعوت دوستان', 'ref:menu', 'success'), ...(daily ? [B(done ? '✅ امروز گرفتی' : '🎁 💎 روزانه', 'daily:claim', done ? 'primary' : 'success')] : [])], [HOME()]];
  void s; return show(c, P('🎁 💎 رایگان', ...lines, { hint: '💡 💎 فقط برای ثبت سفارش خرج می‌شود و قابل برداشت نیست.' }), K(...rows));
}
async function dailyClaim(c) {
  await C.upsert(c.q.from);
  const r = await C.claimDaily(c.uid);
  if (r.status === 'claimed') return answer(c.q, 'امروز جایزه‌ات را گرفته‌ای؛ فردا دوباره بیا. 🎁', true);
  if (r.status === 'disabled') return answer(c.q, 'جایزهٔ روزانه فعلاً غیرفعال است.', true);
  if (r.status !== 'ok') return answer(c.q, 'حساب پیدا نشد؛ یک بار /start بزن.', true);
  const total = r.amount + (r.bonus || 0);
  await freeHub(c, `🎉 جایزهٔ امروز: <b>+${money(total)}💎</b> به موجودی‌ات اضافه شد.`); await answer(c.q, `🎉 +${money(total)}💎 اضافه شد`); return C.announceLevel(c.uid);
}
async function adsList(c, page) {
  const per = 5, cond = "status='open' AND remaining>0 AND buyer_id!=:u AND id NOT IN (SELECT order_id FROM order_claims WHERE worker_id=:u)";
  const rows = await all(`SELECT * FROM orders WHERE ${cond} ORDER BY id DESC LIMIT :l OFFSET :o`, { u: c.uid, l: per, o: page * per }), total = Number((await get(`SELECT COUNT(*) AS n FROM orders WHERE ${cond}`, { u: c.uid })).n);
  const nav = [page > 0 ? B('◀️', `ads:${page - 1}`) : null, (page + 1) * per < total ? B('▶️', `ads:${page + 1}`) : null].filter(Boolean);
  return show(c, P('📣 آگهی‌های باز', total ? `${total} آگهی برای شما موجود است. یکی را انتخاب کنید:` : 'فعلاً آگهی بازی نیست؛ بعداً سر بزنید.'), K(...rows.map(o => [B(`💎 ${money(o.price_per_member)} · ${o.target_title.slice(0, 22)} · ${filled(o)}/${o.quantity}`, `ad:${o.id}`)]), nav, [B('🔙 بازگشت', 'free:menu', 'danger')]));
}
async function adView(c, oid) { const o = await C.orderRow(oid); if (!o) return answer(c.q, 'آگهی پیدا نشد.', true); await answer(c.q); return show(c, C.orderText(o), C.orderKb(o, (await C.me()).username, true, 'ads:0')); }

// ── دریافت پاداش ──
async function claim(c) {
  const oid = Number(c.q.data.split(':')[1]), uid = c.uid, o = await C.orderRow(oid);
  if (!o) return answer(c.q, 'آگهی پیدا نشد.', true);
  await C.upsert(c.q.from);
  if (await C.isBanned(uid)) return answer(c.q, '⛔ حساب شما مسدود است.', true);
  if ((await C.missingGates(uid)).length) return tg('answerCallbackQuery', { callback_query_id: c.q.id, url: `https://t.me/${(await C.me()).username}?start=ad_${oid}` });
  if (o.status !== 'open') return answer(c.q, '⛔ این آگهی بسته شده است.', true);
  if (o.buyer_id === uid) return answer(c.q, 'این آگهی خودتان است.', true);
  if (await get('SELECT 1 AS x FROM order_claims WHERE k=:k', { k: `${oid}:${uid}` })) return answer(c.q, '✅ پاداش این آگهی را قبلاً گرفته‌اید.', true);
  const j = await C.isJoined(o.target_chat_id, uid);
  if (j === null) return answer(c.q, '⚠️ فعلاً امکان بررسی عضویت نیست؛ کمی بعد دوباره تلاش کنید.', true);
  if (!j) return answer(c.q, '❌ هنوز عضو نشده‌اید.\nاول دکمهٔ «عضویت» را بزنید و جوین شوید، بعد «دریافت پاداش».', true);
  const r = await C.claimOrder(oid, uid);
  if (r.code === 'not_via_link') return answer(c.q, '⏳ عضویت شما از طریق لینک این آگهی ثبت نشده.\nاگر همین حالا جوین شدید چند ثانیه بعد دوباره بزنید. اگر از قبل عضو بوده‌اید پاداشی تعلق نمی‌گیرد.', true);
  if (r.code === 'closed') return answer(c.q, '⛔ ظرفیت این آگهی تکمیل شد.', true);
  if (r.code === 'already') return answer(c.q, '✅ پاداش این آگهی را قبلاً گرفته‌اید.', true);
  if (r.code !== 'ok') return answer(c.q, 'خطا در ثبت؛ دوباره تلاش کنید.', true);
  const o2 = r.order;
  await answer(c.q, `✅ عضویت تأیید شد\n💎 ${money(r.reward)}💎 به موجودی شما اضافه شد${r.bonus > 0 ? `\n✨ بونوس سطح: +${money(r.bonus)}💎` : ''}\n💳 موجودی: ${money(r.balance)}💎\n📊 آگهی #${oid}: ${filled(o2)}/${o2.quantity}`, true);
  await send(uid, P('✅ پاداش دریافت شد', `💎 <b>+${money(r.reward)}💎</b> برای عضویت در «${esc(o2.target_title)}»`, `💳 موجودی شما: <b>${money(r.balance)}💎</b>`), BACKB('home', '🏠 منو'));
  if (r.done) await C.finishOrder(oid); else await C.pushCard(oid);
  return C.announceLevel(uid);
}

// ── کیف پول ──
const KIND = { member_earning: '🟢 عضویت در آگهی', referral: '👥 پاداش دعوت', first_login: '🎁 هدیه ورود', order_hold: '🛒 ثبت آگهی', tax_burn: '🏛 مالیات (سوخت)', order_refund: '↩️ بازگشت وجه آگهی', admin_add: '➕ شارژ مدیر', admin_sub: '➖ کسر مدیر', transfer_out: '📤 انتقال به کاربر', transfer_in: '📥 دریافت انتقال', ton_topup: '💎 شارژ با TON', daily_reward: '🎁 جایزهٔ روزانه', referral_premium: '⭐ بونوس دعوت پرمیوم', level_gift: '🏅 هدیهٔ سطح', level_bonus: '✨ بونوس سطح', order_burn: '🔥 سوخت آگهی' };
const fdate = t => new Date((t + 12600) * 1000).toISOString().slice(5, 10);
async function wallet(c) {
  await stClear(c.uid); const u = await user(c.uid), s = await C.summary(c.uid), txs = await all('SELECT * FROM transactions WHERE user_id=:u ORDER BY id DESC LIMIT 8', { u: c.uid });
  const lines = [`💎 موجودی: <b>${money(u.balance)}💎</b>`, `📈 درآمد کل: <b>${money(s.earned)}💎</b>`, '', '<b>آخرین تراکنش‌ها</b>', ...(txs.length ? txs.map(t => `${KIND[t.kind] || t.kind}: <b>${t.amount >= 0 ? '+' : '−'}${money(Math.abs(t.amount))}💎</b>  <code>${fdate(t.created_at)}</code>`) : ['هنوز تراکنشی ندارید.'])];
  await answer(c.q); return show(c, P('💰 دارایی‌ها', ...lines, { hint: '➕ افزایش: شارژ با TON، 💎 رایگان، دریافت انتقال\n➖ مصرف: ثبت سفارش و انتقال\n💎 قابل برداشت نیست.' }), K([B('➕ افزایش دارایی', 'wallet:inc', 'success'), B('➖ مصرف دارایی', 'wallet:use')], [B('🔙 بازگشت', 'acct', 'danger')]));
}
async function walletInc(c) {
  const rows = [], lines = [];
  if (await tonOn()) { lines.push(`💎 <b>شارژ با TON</b> — هر 1 TON = <b>${money(await Sf('ton_rate'))}💎</b>`); rows.push([B('💎 شارژ با TON', 'ton:info', 'success')]); }
  lines.push('🎁 <b>💎 رایگان</b> — جایزهٔ روزانه، دعوت دوستان، عضویت در آگهی‌ها'); rows.push([B('🎁 کسب 💎 رایگان', 'free:menu', 'success')]);
  if (await F('transfer_enabled')) lines.push(`📥 <b>دریافت انتقال</b> — آیدی عددی شما: <code>${c.uid}</code>`);
  rows.push([B('🔙 بازگشت', 'wallet', 'danger')]); await answer(c.q); return show(c, P('➕ افزایش دارایی', ...lines), K(...rows));
}
async function walletUse(c) {
  const rows = [[B('🚀 ثبت سفارش', 'order:new', 'success')]]; if (await F('transfer_enabled')) rows.push([B('🔄 انتقال به دوست', 'xfer:new')]); rows.push([B('🔙 بازگشت', 'wallet', 'danger')]);
  await answer(c.q); return show(c, P('➖ مصرف دارایی', '🚀 ثبت سفارش ممبر برای کانال/گروه' + ((await F('transfer_enabled')) ? '\n🔄 انتقال 💎 به دوستان' : '')), K(...rows));
}
async function acct(c) {
  await stClear(c.uid); const u = await user(c.uid), s = await C.summary(c.uid);
  await answer(c.q); return show(c, P('👤 حساب من', `🆔 <code>${c.uid}</code>`, `💎 موجودی: <b>${money(u.balance)}💎</b>   🏅 سطح <b>${u.level}</b>`, `📢 عضویت‌ها: <b>${s.joined}</b>   👥 دوستان فعال: <b>${s.refs}</b>`, `📦 آگهی باز: <b>${s.orders_open}</b>`),
    K([B('💰 دارایی‌ها', 'wallet', 'success'), ...(globalThis.__saghiNoAccount ? [] : [B('🏅 سطح من', 'lvl:me')])], [B('📦 آگهی‌های من', 'order:mine'), B('🔄 انتقال', 'xfer:new')], ...((await F('stars_enabled')) ? [[B('⭐ آگهی‌های استارز من', 'star:mine')]] : []), [HOME()]));
}

// ── رفرال ──
async function refMenu(c) {
  await stClear(c.uid); await C.upsert(c.q.from); const s = await C.summary(c.uid), link = `https://t.me/${(await C.me()).username}?start=ref_${c.uid}`, pb = await Sf('referral_premium_bonus');
  await answer(c.q); await T.sweep(c.uid); const rt = (await T.enabled()) ? await T.rulesText() : '';
  return show(c, P('👥 دعوت دوستان', `🎁 پاداش هر دوست فعال: <b>${money(await Sf('referral_reward'))}💎</b>`, pb > 0 ? `⭐ پاداش اضافهٔ دعوتِ کاربر پرمیوم: <b>+${money(pb)}💎</b>` : null, `✅ دوستان فعال: <b>${s.refs}</b> از <b>${s.refs_all}</b> دعوت‌شده`, rt ? `\n🎁 <b>پاداش ویژه</b> برای دوست دارای گیفت/لول:\n${rt}` : null, '', '🔗 لینک اختصاصی شما:', `<code>${link}</code>`, { hint: 'لینک را برای دوستانت بفرست؛ وقتی شرایط ورود را کامل کردند پاداش می‌گیری.' }), K([B('🖼 دریافت بنر آماده', 'ref:banner', 'success')], [B('👥 دوستان من', 'fr:0'), B('🏆 برترین دعوت‌کنندگان', 'fr:top')], [B('🔙 بازگشت', 'free:menu', 'danger')]));
}
/** فهرست دوستان دعوت‌شده (صفحه‌ای) و جدول برترین‌ها. */
async function friends(c, page) {
  await answer(c.q); const PP = 8, tot = Number((await get('SELECT COUNT(*) AS n FROM users WHERE referred_by=:u', { u: c.uid })).n);
  const rows = await all('SELECT id,username,first_name,referral_paid,first_seen,active FROM users WHERE referred_by=:u ORDER BY first_seen DESC LIMIT :l OFFSET :o', { u: c.uid, l: PP, o: page * PP });
  const lines = rows.map(r => `${r.referral_paid ? '✅' : '⏳'} ${esc(r.first_name || '—')}${r.username ? ' @' + esc(r.username) : ''}${r.active ? '' : ' 🚫'} — ${new Date((r.first_seen + 12600) * 1000).toISOString().slice(0, 10)}`);
  const nav = [page > 0 ? B('◀️', `fr:${page - 1}`) : null, (page + 1) * PP < tot ? B('▶️', `fr:${page + 1}`) : null].filter(Boolean);
  return show(c, P(`👥 دوستان من (${tot})`, lines.length ? lines.join('\n') : 'هنوز کسی با لینک شما وارد نشده.', { hint: '✅ پاداش گرفته‌اید · ⏳ هنوز شرایط ورود را کامل نکرده' }), K(...(nav.length ? [nav] : []), [B('🔙 بازگشت', 'ref:menu', 'danger')]));
}
async function topInviters(c) {
  await answer(c.q);
  const rows = await all('SELECT u.id,u.first_name,u.username,COUNT(*) AS n FROM users f JOIN users u ON u.id=f.referred_by WHERE f.referral_paid=1 GROUP BY u.id ORDER BY n DESC LIMIT 10');
  const lines = rows.map((r, i) => `${['🥇', '🥈', '🥉'][i] || `${i + 1}.`} ${esc(r.first_name || '—')}${r.username ? ' @' + esc(r.username) : ''} — <b>${r.n}</b> دوست فعال${r.id === c.uid ? ' ← شما' : ''}`);
  return show(c, P('🏆 برترین دعوت‌کنندگان', lines.length ? lines.join('\n') : 'هنوز کسی دعوت فعالی ندارد.'), K([B('🔙 بازگشت', 'ref:menu', 'danger')]));
}
export async function sendBanner(chat, uid) {
  const link = `https://t.me/${(await C.me()).username}?start=ref_${uid}`;
  const custom = ((await S('banner_text')) || '').trim();
  const text = `${custom ? esc(custom) : '💎 <b>ربات ممبرگیر</b>\n\n✅ با عضویت در کانال‌ها و دعوت دوستان <b>💎 رایگان</b> بگیر\n✅ با 💎 برای کانال یا گروهت <b>ممبر</b> بگیر\n\nهمین الان شروع کن 👇'}\n\n🔗 ${link}`;
  const markup = K([B('🚀 ورود به ربات', null, 'success', link)]), photo = await S('banner_photo');
  if (photo) { const r = await tg('sendPhoto', { chat_id: chat, photo, caption: text, parse_mode: 'HTML', reply_markup: markup }); if (r.ok) return r; }
  return send(chat, text, markup);
}
async function refBanner(c) {
  await answer(c.q); await sendBanner(c.chat, c.uid);
  return send(c.chat, '👆 این بنر آمادهٔ شماست؛ آن را برای دوستانتان <b>فوروارد</b> کنید.', K([B('🔙 بازگشت', 'ref:menu', 'danger')]));
}

// ── ثبت سفارش ──
/** «🚀 سفارش»: انتخاب نوع؛ هر دکمه صفحهٔ خودش را دارد (مثل نسخهٔ پایتون). */
async function orderType(c) {
  if (!(await requireGate(c))) return answer(c.q);
  await stClear(c.uid); await answer(c.q);
  const rxOk = (await rxOn()) || (await F('stars_enabled')), paid = C.plan() !== 'free';
  const lines = ['👥 <b>خرید ممبر</b> — بسته‌های آماده (۱۰ / ۲۵ / ۱۰۰)؛ فقط آیدی کانالت را بده'];
  if (rxOk) lines.push('❤️ <b>خرید ری‌اکشن</b> — معمولی، پرمیوم یا دونیت استارز');
  if (paid) lines.push('✍️ <b>ثبت آگهی دلخواه</b> — تعداد و قیمت را خودت تعیین کن');
  return show(c, P('🚀 سفارش', 'چه چیزی می‌خواهی؟', '', ...lines, { hint: 'بسته‌های آماده کم‌دکمه‌ترین راه‌اند.' }),
    K([B('👥 خرید ممبر', 'qm:menu', 'success'), ...(rxOk ? [B('❤️ خرید ری‌اکشن', 'rx:menu', 'success')] : [])], ...(paid ? [[B('✍️ دلخواه', 'order:custom', 'primary')]] : []), [B('🔙 بازگشت', 'home', 'danger')]));
}
async function orderStart(c) {
  if (!(await requireGate(c))) return;
  await answer(c.q);
  const rxOk = await rxOn();
  return show(c, P('✍️ خرید دلخواه', 'چه خدمتی می‌خواهی سفارش بدهی؟', '',
    '👥 <b>ممبر دلخواه</b> — تعداد و پاداش هر عضو را خودت تعیین می‌کنی.',
    ...(rxOk ? ['❤️ <b>ری‌اکشن</b> — معمولی یا پرمیوم؛ از اکانت‌های متصل به سلف‌سازها.'] : [])),
    K([B('👥 ممبر دلخواه', 'order:member_custom', 'success'), ...(rxOk ? [B('❤️ خرید ری‌اکشن', 'rx:menu', 'success')] : [])],
      [B('🔙 بازگشت', 'order:new', 'danger')]));
}
async function memberCustomStart(c) {
  if (!(await requireGate(c))) return;
  await stSet(c.uid, 'order_target');
  await answer(c.q);
  return show(c, P('👥 ممبر دلخواه', 'کانال یا گروهی که می‌خواهید ممبر بگیرد را بفرستید:', '• <code>@username</code> یا لینک عمومی', '• آیدی عددی (مثل <code>-1001234567890</code>)', '• یا یک پیام از کانالتان را همین‌جا <b>فوروارد</b> کنید', '',
    '<b>📋 سیستم چطور کار می‌کند؟</b>', '1️⃣ ربات باید <b>ادمین</b> آن کانال/گروه باشد (دسترسی «دعوت کاربران») و شما هم ادمین آن باشید.', '2️⃣ تعداد ممبر و پاداش هر عضو را تعیین می‌کنید؛ هزینهٔ کل همان لحظه کم می‌شود.', '3️⃣ آگهی با لینک اختصاصی در کانال آگهی‌ها و ربات نمایش داده می‌شود.', '4️⃣ با تکمیل ظرفیت، آگهی و لینکش بسته می‌شود.'),
    K([B('⚡ سفارش سریع با بستهٔ آماده', 'qm:menu', 'success')], ...((await F('stars_enabled')) ? [[B('⭐ ثبت آگهی دونیت استارز', 'star:info', 'primary')]] : []), [B('🔙 بازگشت', 'order:custom', 'danger')]));
}
// ── سفارش سریع ممبر (بستهٔ آماده) ──
async function quickMenu(c) {
  if (!(await requireGate(c))) return answer(c.q);
  await stClear(c.uid);
  const packs = await C.quickPacks(), price = await Sf('qm_price'), tax = await Sf('qm_tax_pct'), u = await user(c.uid);
  await answer(c.q);
  return show(c, P('⚡ سفارش سریع ممبر', `💎 موجودی شما: <b>${money(u.balance)}💎</b>`, '', ...packs.map(n => `👥 <b>${n}</b> ممبر ← <b>${money(C.withTax(n * price, tax))}💎</b>`), tax > 0 ? `🏛 شامل مالیات <b>${money(tax)}٪</b> (سوخت می‌شود)` : null,
    { hint: 'تعداد را بزنید؛ بعد فقط کانال یا گروهتان را می‌فرستید.' }), K(packs.map(n => B(String(n), `qm:p:${n}`, 'success')), [B('🔙 بازگشت', 'order:new', 'danger')]));
}
async function quickPick(c, n) {
  if (!(await C.quickPacks()).includes(n)) return answer(c.q, 'این بسته دیگر موجود نیست.', true);
  if (!(await requireGate(c))) return answer(c.q);
  const need = C.withTax(n * (await Sf('qm_price')), await Sf('qm_tax_pct')), u = await user(c.uid);
  if (u.balance + 1e-9 < need) return answer(c.q, `❌ موجودی کافی نیست؛ ${money(need - u.balance)}💎 کم دارید.`, true);
  await stSet(c.uid, 'order_target', { quick: n }); const un = (await C.me()).username;
  await answer(c.q);
  return show(c, P(`🎯 مقصد برای ${n} ممبر`, 'آیدی کانال یا گروهتان را بفرستید (مثلاً <code>@mychannel</code>) یا یک پیام از آن فوروارد کنید.', '⚠️ ربات و خود شما باید در آن <b>ادمین</b> باشید.'),
    K([B('➕ افزودن به کانال', null, 'success', `https://t.me/${un}?startchannel=true&admin=invite_users+post_messages`), B('➕ افزودن به گروه', null, 'success', `https://t.me/${un}?startgroup=true&admin=invite_users`)], [B('🔙 بازگشت', 'qm:menu', 'danger')]));
}
async function proceedTarget(c, info, quick = null) {
  const un = (await C.me()).username, add = extra => K([B('➕ افزودن به کانال', null, 'success', `https://t.me/${un}?startchannel=true&admin=invite_users+post_messages`), B('➕ افزودن به گروه', null, 'success', `https://t.me/${un}?startgroup=true&admin=invite_users`)], ...extra);
  await stSet(c.uid, 'order_target', { target: info, quick });
  if (await C.isBlockedChat(info.id)) return send(c.chat, '🚫 این کانال/گروه توسط مدیریت مسدود شده و امکان ثبت آگهی برایش وجود ندارد.', BACKB());
  if (!(await C.userIsChatAdmin(info.id, c.uid))) return send(c.chat, `❌ شما ادمین «${esc(info.title)}» نیستید؛ فقط صاحب/ادمین می‌تواند برایش آگهی ثبت کند.`, BACKB());
  const [ok, why] = await C.botAdminState(info.id);
  if (!ok) return send(c.chat, P('🤖 ربات ادمین نیست', `مقصد: <b>${esc(info.title)}</b>`, `❌ ${why}`, { hint: 'ربات را در این کانال/گروه <b>ادمین</b> کنید (دسترسی «دعوت کاربران» لازم است)، سپس «بررسی مجدد» را بزنید.' }), add([[B('🔄 بررسی مجدد', 'order:recheck', 'success')], [B('❌ انصراف', 'home', 'danger')]]));
  if (quick) {
    const price = await Sf('qm_price'), tax = await Sf('qm_tax_pct'), total = C.withTax(quick * price, tax), u = await user(c.uid), enough = u.balance + 1e-9 >= total;
    await stSet(c.uid, 'order_confirm', { target: info, qty: quick, price, tax, desc: '', quick });
    return send(c.chat, P('🧾 تأیید سفارش سریع', `🎯 مقصد: <b>${esc(info.title)}</b>`, `🔢 تعداد: <b>${quick}</b>`, `💎 پاداش هر عضو: <b>${money(price)}💎</b>`, `🧾 هزینهٔ کل: <b>${money(total)}💎</b>`, `💎 موجودی شما: <b>${money(u.balance)}💎</b>`, await C.cancelNotice(), { hint: enough ? 'با تأیید، هزینه کم می‌شود و آگهی منتشر می‌شود.' : '❌ موجودی کافی نیست.' }),
      enough ? K([B('🟢 تأیید و انتشار', 'order:ok', 'success'), B('🔴 لغو', 'home', 'danger')]) : K([B('❌ انصراف', 'home', 'danger')]));
  }
  await stSet(c.uid, 'order_qty', { target: info }); const u = await user(c.uid);
  return send(c.chat, P('🔢 تعداد ممبر', `🎯 مقصد: <b>${esc(info.title)}</b>`, `💎 موجودی شما: <b>${money(u.balance)}💎</b>`, `حداقل: <b>${await S('member_min_qty')}</b> | حداکثر: <b>${await S('member_max_qty')}</b>`, { hint: 'چند ممبر می‌خواهید؟ (عدد بفرستید)' }), BACKB('home', '❌ انصراف'));
}
async function orderRecheck(c) {
  const st = await stGet(c.uid); if (!st.d.target) return answer(c.q, 'جلسه منقضی شده؛ از اول شروع کنید.', true);
  const [ok, why] = await C.botAdminState(st.d.target.id); if (!ok) return answer(c.q, '❌ ' + why + '\nربات را ادمین کنید و دوباره بزنید.', true);
  await answer(c.q, '✅ ربات ادمین است'); return proceedTarget(c, st.d.target, st.d.quick || null);
}
async function orderConfirm(c) {
  const st = await stGet(c.uid), d = st.d; if (!d.target || d.desc === undefined) return answer(c.q, 'جلسه منقضی شده؛ از اول شروع کنید.', true);
  const t = d.target; if (await C.isBlockedChat(t.id)) return answer(c.q, '🚫 این کانال/گروه مسدود شده است.', true);
  const [ok, why] = await C.botAdminState(t.id); if (!ok) return answer(c.q, '❌ ' + why, true);
  const oid = await C.createOrder(c.uid, t, d.desc, d.qty, d.price, d.quick ? d.tax : null); if (oid === null) return answer(c.q, '❌ موجودی کافی نیست.', true);
  await stClear(c.uid);
  const l = await tg('createChatInviteLink', { chat_id: t.id, name: `Ad #${oid}` });
  if (!l.ok) { await C.closeOrder(oid, 'cancelled', 'no_link'); return show(c, P('❌ ساخت لینک ناموفق بود', 'هزینه به موجودی شما برگشت.', { hint: `ربات باید دسترسی «دعوت کاربران» داشته باشد.\n<code>${esc((l.err || '').slice(0, 120))}</code>` }), BACKB()); }
  await run('UPDATE orders SET invite_link=:l WHERE id=:i', { l: l.r.invite_link, i: oid });
  const posted = await C.postReceipt(oid); await C.audit(c.uid, 'order_create', `${oid}:${t.id}:${d.qty}x${d.price}`);
  await answer(c.q, '✅ آگهی منتشر شد');
  await show(c, P('✅ آگهی ثبت شد', `شمارهٔ آگهی: <b>#${oid}</b>`, `🧾 ${money((await C.orderRow(oid)).quantity * d.price)}💎 از موجودی کسر شد`, posted ? '📢 در کانال آگهی‌ها منتشر شد' : '⚠️ کانال آگهی‌ها هنوز تنظیم نشده؛ آگهی فقط داخل ربات (بخش آگهی‌ها) دیده می‌شود', await C.cancelNotice(), { hint: 'با تکمیل ظرفیت، لینک آگهی خودکار غیرفعال می‌شود.' }), K([B('📦 مشاهدهٔ آگهی', `order:view:${oid}`)], [HOME()]));
  return C.announceLevel(c.uid);
}
const ICON = { open: '🟢', done: '✅', cancelled: '⛔' };
async function orderMine(c) {
  await stClear(c.uid); const rows = await all('SELECT * FROM orders WHERE buyer_id=:u ORDER BY id DESC LIMIT 15', { u: c.uid }); await answer(c.q);
  if (!rows.length) return show(c, P('📦 آگهی‌های من', 'هنوز آگهی فعالی ندارید.'), K([B('🛒 ثبت سفارش', 'order:new', 'success')], [B('🔙 بازگشت', 'acct', 'danger')]));
  return show(c, P('📦 آگهی‌های من', 'برای مدیریت روی یک آگهی بزنید:'), K(...rows.map(o => [B(`${ICON[o.status] || '•'} #${o.id} · ${filled(o)}/${o.quantity} · ${o.target_title.slice(0, 14)}`, `order:view:${o.id}`)]), [B('🔙 بازگشت', 'acct', 'danger')]));
}
const canManage = async (o, uid) => o.buyer_id === uid || (await isAdmin(uid));
async function orderView(c) {
  const o = await C.orderRow(Number(c.q.data.split(':')[2])); if (!o || !(await canManage(o, c.uid))) return answer(c.q, 'آگهی پیدا نشد.', true);
  const refOk = await C.cancelRefundOk(c.uid, o.buyer_id), left = money(o.remaining * o.price_per_member);
  const extra = o.status === 'open' ? `\n💎 باقی‌ماندهٔ آگهی: <b>${left}💎</b> — ${refOk ? 'برمی‌گردد در صورت لغو' : '🔥 در صورت لغو برنمی‌گردد'}` : '';
  const rows = []; if (o.status === 'open') rows.push([B('❌ لغو آگهی', `order:cancel:${o.id}`, 'danger')]);
  if (await isAdmin(c.uid)) rows.push([B('🚫 بلاک این کانال/گروه', `admin:blockchat:${o.id}`, 'danger')]);
  rows.push([B('🔙 بازگشت', o.buyer_id === c.uid ? 'order:mine' : 'admin:orders', 'danger')]); await answer(c.q); return show(c, C.orderText(o, false) + extra, K(...rows));
}
async function orderCancelAsk(c) {
  const oid = Number(c.q.data.split(':')[2]), o = await C.orderRow(oid); if (!o || !(await canManage(o, c.uid)) || o.status !== 'open') return answer(c.q, 'این آگهی قابل لغو نیست.', true);
  const left = money(o.remaining * o.price_per_member); await answer(c.q);
  return show(c, P('❌ لغو آگهی', `آگهی <b>#${oid}</b> بسته می‌شود و لینکش غیرفعال می‌شود.`, (await C.cancelRefundOk(c.uid, o.buyer_id)) ? `💸 بازگشت به موجودی: <b>${left}💎</b>` : `🔥 <b>${left}💎</b> برنمی‌گردد و می‌سوزد`, { hint: 'مطمئنید؟' }), K([B('🟢 بله، لغو شود', `order:cancelok:${oid}`, 'danger'), B('🔙 نه', `order:view:${oid}`)]));
}
async function orderCancel(c) {
  const oid = Number(c.q.data.split(':')[2]), o = await C.orderRow(oid); if (!o || !(await canManage(o, c.uid))) return answer(c.q, 'آگهی پیدا نشد.', true);
  const refund = await C.cancelOrder(oid, `cancel_by_${c.uid}`, '', await C.cancelRefundOk(c.uid, o.buyer_id)); if (refund === null) return answer(c.q, 'این آگهی قبلاً بسته شده است.', true);
  await C.audit(c.uid, 'order_cancel', `${oid} refund=${refund}`); await answer(c.q, '✅ انجام شد');
  return show(c, P('⛔ آگهی بسته شد', refund > 0 ? `💸 <b>${money(refund)}💎</b> به موجودی صاحب آگهی برگشت.` : '🔥 💎 باقی‌مانده برنگشت.', 'لینک آگهی غیرفعال شد.'), BACKB(o.buyer_id === c.uid ? 'order:mine' : 'admin:orders'));
}

// ── انتقال ──
async function xferNew(c) {
  if (!(await F('transfer_enabled'))) return answer(c.q, 'انتقال موجودی غیرفعال است.', true); if (!(await requireGate(c))) return;
  const fee = await Sf('transfer_fee_pct'), mn = await Sf('transfer_min'), u = await user(c.uid);
  if (u.balance + 1e-9 < mn) return answer(c.q, `برای انتقال حداقل ${money(mn)}💎 موجودی لازم است.`, true);
  await stSet(c.uid, 'xfer_to'); await answer(c.q);
  return show(c, P('🔄 انتقال موجودی', `💎 موجودی شما: <b>${money(u.balance)}💎</b>`, `💸 کارمزد: <b>${money(fee)}٪</b>`, { hint: 'آیدی عددی یا @username گیرنده را بفرستید (گیرنده باید ربات را استارت کرده باشد):' }), BACKB('acct', '❌ انصراف'));
}
async function xferOk(c) {
  const st = await stGet(c.uid), d = st.d; if (!d.to || !d.amount) return answer(c.q, 'جلسه منقضی شده؛ از اول شروع کنید.', true);
  await stClear(c.uid); if (!(await F('transfer_enabled'))) return answer(c.q, 'انتقال موجودی غیرفعال است.', true);
  const r = await C.transfer(c.uid, d.to, d.amount, await Sf('transfer_fee_pct'));
  if (!r.ok) return answer(c.q, { balance: '❌ موجودی کافی نیست.', no_user: '❌ گیرنده پیدا نشد.', banned: '❌ این کاربر قابل دریافت نیست.', self: '❌ نمی‌توانید به خودتان انتقال دهید.' }[r.code] || '❌ خطا', true);
  await C.audit(c.uid, 'transfer', `${c.uid}->${d.to} ${r.sent} fee=${r.fee}`); await answer(c.q, '✅ انجام شد');
  await show(c, P('✅ انتقال انجام شد', `📤 ${money(r.sent)}💎 از حساب شما کم شد`, `📥 ${money(r.received)}💎 به گیرنده رسید (کارمزد ${money(r.fee)}💎)`), K([B('👤 حساب من', 'acct')], [HOME()]));
  return send(d.to, P('📥 دریافت انتقال', `<b>${money(r.received)}💎</b> از طرف کاربر <a href="tg://user?id=${c.uid}">${esc(c.q.from.first_name || c.uid)}</a> (<code>${c.uid}</code>) به موجودی شما اضافه شد.`), BACKB('home', '🏠 منو'));
}

// ── TON ──
const ADDR = /^[A-Za-z0-9_\-]{48}$|^-?\d:[0-9a-fA-F]{64}$/;
export const tonOn = async () => (await F('ton_enabled')) && ADDR.test(((await getS('ton_address', '')) || '').trim());
const canonHash = h => { h = String(h || '').trim(); if (/^[0-9a-fA-F]{64}$/.test(h)) return h.toLowerCase(); try { return Buffer.from(h.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('hex') || h; } catch { return h; } };
export async function tonFetch(addr) {
  const key = await getS('toncenter_key', ''); const errs = [];
  try { const r = await fetch(`https://toncenter.com/api/v2/getTransactions?${new URLSearchParams({ address: addr, limit: '60', archival: 'false', ...(key ? { api_key: key } : {}) })}`); const d = await r.json(); if (!d.ok) throw new Error(d.error || 'toncenter');
    return d.result.map(t => { const m = t.in_msg || {}; let cm = m.message || ''; if (!cm && m.msg_data && m.msg_data['@type'] === 'msg.dataText') { try { cm = Buffer.from(m.msg_data.text, 'base64').toString('utf8'); } catch {} } return { hash: (t.transaction_id || {}).hash, utime: Number(t.utime || 0), value: m.value, src: m.source, comment: typeof cm === 'string' ? cm : '' }; }); } catch (e) { errs.push(String(e).slice(0, 60)); }
  try { const r = await fetch(`https://toncenter.com/api/v3/transactions?${new URLSearchParams({ account: addr, limit: '60', sort: 'desc' })}`, key ? { headers: { 'X-API-Key': key } } : {}); const d = await r.json();
    return (d.transactions || []).map(t => { const m = t.in_msg || {}, mc = m.message_content || {}, dec = mc.decoded || {}; return { hash: t.hash, utime: Number(t.now || 0), value: m.value, src: m.source, comment: (dec.type === 'text_comment' ? dec.comment : '') || m.comment || '' }; }); } catch (e) { errs.push(String(e).slice(0, 60)); }
  throw new Error(errs.join(' | '));
}
export async function tonApply(txs) {
  const rate = await Sf('ton_rate'), minTon = await Sf('ton_min'), since = await Sf('ton_since'); let n = 0;
  for (const t of txs) {
    const value = Number(t.value || 0); if (!(value > 0) || !t.src || !t.hash) continue;
    const h = canonHash(t.hash), utime = Number(t.utime || 0); if (utime && utime < since) continue;
    const norm = C.normMemo(t.comment); if (!norm || !norm.startsWith((await C.memoPrefix()) + '-')) continue;
    if (await get('SELECT 1 AS x FROM ton_tx WHERE hash=:h', { h })) continue;
    const ton = value / 1e9, u = await get('SELECT * FROM users WHERE memo=:m', { m: norm });
    if (!u || u.banned || ton + 1e-12 < minTon) {
      if ((await all("INSERT OR IGNORE INTO ton_tx(hash,user_id,ton,usd,memo,status,created_at) VALUES(:h,NULL,:t,0,:m,'unmatched',:n) RETURNING hash", { h, t: ton, m: norm, n: C.now() })).length && ownerId()) await send(ownerId(), `💎 واریز TON <b>بدون تطبیق</b> (${!u ? 'ممو شناخته‌نشده' : u.banned ? 'کاربر مسدود' : 'کمتر از حداقل'})\nمبلغ: <b>${ton} TON</b>\nکامنت: <code>${esc(norm)}</code>\nدر صورت نیاز از پنل مدیریت دستی شارژ کنید.`);
      continue;
    }
    const usd = Math.round(ton * rate * 1e6) / 1e6;
    if (!(await all("INSERT OR IGNORE INTO ton_tx(hash,user_id,ton,usd,memo,status,created_at) VALUES(:h,:u,:t,:d,:m,'paid',:n) RETURNING hash", { h, u: u.id, t: ton, d: usd, m: norm, n: C.now() })).length) continue;
    await C.addBal(u.id, usd, 'ton_topup', h.slice(0, 16)); n++;
    await send(u.id, P('💎 شارژ موفق', `واریز: <b>${ton} TON</b>`, `➕ <b>${money(usd)}💎</b> به موجودی شما اضافه شد.`), K([B('🛒 ثبت سفارش', 'order:new', 'success')], [HOME()]));
    if (ownerId()) await send(ownerId(), `💎 شارژ TON: کاربر <code>${u.id}</code> — ${ton} TON ← ${money(usd)}💎`);
    await C.announceLevel(u.id);
  }
  return n;
}
/** هر ۲۰ ثانیه حداکثر یک‌بار (CAS)؛ بدون cron: روی باز کردن صفحه/دکمهٔ بررسی. */
export async function tonPoll(force = false) {
  if (!(await tonOn())) return 0;
  const t = C.now(), last = Number(await getS('_ton_poll_at', '0')) || 0; if (!force && t - last < 20) return null;
  if (!(await all("INSERT INTO settings(key,value) VALUES('_ton_poll_at',:t) ON CONFLICT(key) DO UPDATE SET value=:t WHERE CAST(settings.value AS INTEGER)=:l RETURNING key", { t: String(t), l: last })).length) return null;
  return tonApply(await tonFetch(((await getS('ton_address', '')) || '').trim()));
}
async function tonInfo(c) {
  if (!(await tonOn())) return answer(c.q, 'شارژ با TON فعلاً غیرفعال است.', true); if (!(await requireGate(c))) return;
  await C.upsert(c.q.from); const memo = await C.userMemo(c.uid), addr = ((await getS('ton_address', '')) || '').trim();
  await answer(c.q);
  return show(c, P('💎 شارژ با TON', `💱 نرخ: هر <b>1 TON = ${money(await Sf('ton_rate'))}💎</b>`, `📉 حداقل واریز: <b>${money(await Sf('ton_min'))} TON</b> (سقف ندارد)`, '', '۱) آدرس مقصد:', `<code>${esc(addr)}</code>`, '', '۲) در قسمت کامنت (Memo) دقیقاً این <b>ممو اختصاصیِ شما</b> را بنویسید:', `<code>${memo}</code>`, { hint: '⚠️ فقط با همین ممو واریز شناسایی می‌شود. بعد از واریز (۱ تا ۲ دقیقه) موجودی خودکار اضافه می‌شود؛ یا «بررسی پرداخت» را بزنید.' }),
    K([B('✅ واریز کردم', 'ton:check', 'success'), B('📜 تراکنش‌های واریز', 'dep:hist')], [B('🔙 بازگشت', 'wallet:inc', 'danger')]));
}
async function tonCheck(c) {
  if (!(await tonOn())) return answer(c.q, 'شارژ با TON غیرفعال است.', true); await C.upsert(c.q.from);
  const before = await bal(c.uid); let r; try { r = await tonPoll(true); } catch { return answer(c.q, '⚠️ اتصال به شبکهٔ TON موقتاً برقرار نشد؛ چند ثانیه بعد دوباره بزنید.', true); }
  const after = await bal(c.uid); if (after > before + 1e-9) return answer(c.q, `✅ ${money(after - before)}💎 به موجودی شما اضافه شد`, true);
  return answer(c.q, 'هنوز واریزی با ممو اختصاصی شما دیده نشد.\nمطمئن شوید آدرس و ممو درست است؛ بعد از تأیید شبکه (۱ تا ۲ دقیقه) خودکار ثبت می‌شود.', true);
}
async function depHist(c) {
  const rows = (await all("SELECT * FROM transactions WHERE user_id=:u AND kind IN ('ton_topup','admin_add','transfer_in') ORDER BY id DESC LIMIT 15", { u: c.uid })).map(t => `${KIND[t.kind] || t.kind}: <b>+${money(t.amount)}💎</b>  <code>${new Date((t.created_at + 12600) * 1000).toISOString().slice(0, 16).replace('T', ' ')}</code>`);
  await answer(c.q); return show(c, P('📜 تراکنش‌های واریز', ...(rows.length ? rows : ['هنوز واریزی ثبت نشده.'])), K([B('🔙 بازگشت', 'wallet:inc', 'danger')]));
}

// ── سطح‌ها ──
async function lvlMe(c) {
  const u = await user(c.uid), res = await C.refreshLevel(c.uid), lv = res.level, st = res.stats || (await C.levelStats(c.uid)), pct = await C.pctEff(lv), lines = [`🏅 سطح شما: <b>${lv}</b> از ${C.MAX_LEVEL}`, pct > 0 ? `✨ بونوس شما: <b>${money(pct)}٪</b> روی هر 💎 رایگان` : 'بونوس فعلی: ندارید'];
  if (lv < C.MAX_LEVEL) { lines.push('', `<b>شرایط سطح ${lv + 1}:</b>`); for (const [m, have, need, ok] of C.progress(st, lv + 1)) lines.push(`${ok ? '✅' : '▫️'} ${C.LABELS[m]}: <b>${money(have)}</b> / ${money(need)} ${C.UNITS[m]}`); lines.push(`🎁 هدیهٔ سطح ${lv + 1}: <b>${money(await C.giftOf(lv + 1))}💎</b>`); } else lines.push('', '👑 به بالاترین سطح رسیده‌اید!');
  void u; await answer(c.q); return show(c, P('🏅 سطح من', ...lines), K([B('📋 همهٔ سطح‌ها', 'lvl:list'), B('🔙 بازگشت', 'acct', 'danger')]));
}
async function lvlList(c) {
  const rows = []; for (let n = 2; n <= C.MAX_LEVEL; n++) rows.push(`<b>سطح ${n}</b> — 🎁 ${money(await C.giftOf(n))}💎 · ✨ ${money((await C.pctOf(n)) * (await Sf('level_bonus_mult')))}٪`);
  await answer(c.q); return show(c, P('📋 سطح‌ها', ...rows), K([B('🔙 بازگشت', 'lvl:me', 'danger')]));
}

const HELP = [
  ['💎 چیست؟', '💎 پول داخل ربات است. 💎 رایگان می‌گیری و با آن برای کانال/گروهت ممبر واقعی می‌خری. قابل برداشت نیست.'],
  ['🎁 چطور 💎 بگیرم؟', '• 💎 روزانه\n• دعوت دوستان با لینک اختصاصی\n• عضو شدن در آگهی‌ها و زدن «دریافت پاداش»\n• شارژ با TON (اگر فعال باشد)'],
  ['🚀 چطور سفارش بدهم؟', 'ربات را ادمین کانال/گروهت کن، «سفارش» را بزن، مقصد، تعداد و پاداش هر عضو را بده و تأیید کن. آگهی تا تکمیل ظرفیت در کانال آگهی‌ها می‌ماند.'],
  ['🏅 سطح و بونوس', 'با فعالیت بیشتر سطحت بالا می‌رود، هدیه می‌گیری و روی هر 💎 رایگان بونوس اضافه می‌گیری.']
];
async function help(c, i) { i = Math.max(0, Math.min(HELP.length - 1, i)); await answer(c.q); return show(c, P(HELP[i][0], HELP[i][1]), K([...(i > 0 ? [B('◀️', `help:${i - 1}`)] : []), ...(i < HELP.length - 1 ? [B('▶️', `help:${i + 1}`)] : [])], [HOME()])); }

// ── متن آزاد (FSM) ──
export async function onText(c, m) {
  const st = await stGet(c.uid), text = (m.text || '').trim();
  if (!st.s && (await rxText(c, m))) return true;
  if (st.s === 'order_target') { const [info, err] = await C.resolveTarget(m); if (!info) return send(c.chat, '❌ ' + err, BACKB('home', '❌ انصراف')); return proceedTarget(c, info, st.d.quick || null); }
  if (st.s === 'order_qty') { const q = fint(text), mn = Math.round(await Sf('member_min_qty')), mx = Math.round(await Sf('member_max_qty')); if (q === null || q < mn || q > mx) return send(c.chat, `❌ تعداد باید عدد صحیح بین ${mn} و ${mx} باشد.`);
    await stSet(c.uid, 'order_price', { ...st.d, qty: q }); return send(c.chat, P('💎 قیمت هر عضو', `بین <b>${money(await Sf('member_min_price'))}💎</b> و <b>${money(await Sf('member_max_price'))}💎</b>`, await C.cancelNotice(), { hint: 'هر کاربر برای عضو شدن چند 💎 بگیرد؟ (عدد بفرستید)' }), BACKB('home', '❌ انصراف')); }
  if (st.s === 'order_price') { const p = fnum(text), mn = await Sf('member_min_price'), mx = await Sf('member_max_price'); if (p === null || p < mn - 1e-9 || p > mx + 1e-9) return send(c.chat, `❌ قیمت باید بین ${money(mn)}💎 و ${money(mx)}💎 باشد.`);
    await stSet(c.uid, 'order_desc', { ...st.d, price: p }); return send(c.chat, P('📝 توضیحات', { hint: 'یک توضیح کوتاه برای آگهی بنویسید، یا «-» بفرستید تا بدون توضیح ثبت شود.' }), BACKB('home', '❌ انصراف')); }
  if (st.s === 'order_desc') {
    const d = { ...st.d, desc: text === '-' ? '' : text.slice(0, 200) }; await stSet(c.uid, 'order_confirm', d);
    const pool = d.qty * d.price, tax = pool * Math.max(0, await Sf('tax_pct')) / 100, total = Math.round((pool + tax) * 1e6) / 1e6, u = await user(c.uid), enough = u.balance + 1e-9 >= total;
    const lines = [`🎯 مقصد: <b>${esc(d.target.title)}</b>`, `🔢 تعداد: <b>${d.qty}</b>`, `💎 هر عضو: <b>${money(d.price)}💎</b>`, `🧾 هزینهٔ کل: <b>${money(total)}💎</b>${tax > 0 ? ` (شامل مالیات ${money(tax)}💎)` : ''}`, `💎 موجودی شما: <b>${money(u.balance)}💎</b>`, ...(d.desc ? [`📝 ${esc(d.desc)}`] : []), await C.cancelNotice()];
    return send(c.chat, P('🧾 تأیید آگهی', ...lines, { hint: enough ? 'با تأیید، هزینه کم می‌شود و لینک اختصاصی آگهی ساخته و منتشر می‌شود.' : `❌ موجودی کافی نیست؛ <b>${money(total - u.balance)}💎</b> کم دارید.` }), enough ? K([B('🟢 تأیید و انتشار', 'order:ok', 'success'), B('🔴 لغو', 'home', 'danger')]) : K([B('❌ انصراف', 'home', 'danger')]));
  }
  if (st.s === 'report') { const o = await C.orderRow(st.d.oid || 0); await stClear(c.uid); if (o && text && ownerId()) await send(ownerId(), `🚩 گزارش روی آگهی <b>#${o.id}</b> از <code>${c.uid}</code>:\n${esc(text.slice(0, 300))}`, K([B(`👁 آگهی #${o.id}`, `order:view:${o.id}`)], [B('🚫 بلاک چت', `admin:blockchat:${o.id}`, 'danger')])); return send(c.chat, '🚩 گزارش برای مدیریت ارسال شد. ممنون.', BACKB('home', '🏠 منو')); }
  if (st.s === 'xfer_to') { const r = await C.findUser(text); if (!r) return send(c.chat, '❌ این کاربر در ربات پیدا نشد. باید قبلاً ربات را استارت کرده باشد.'); if (r.id === c.uid) return send(c.chat, '❌ نمی‌توانید به خودتان انتقال دهید.'); if (r.banned) return send(c.chat, '❌ این کاربر قابل دریافت نیست.');
    await stSet(c.uid, 'xfer_amount', { to: r.id, to_name: r.first_name || r.username || String(r.id) }); const u = await user(c.uid);
    return send(c.chat, P('💎 مبلغ انتقال', `گیرنده: <b>${esc(r.first_name || r.id)}</b>`, `💎 موجودی شما: <b>${money(u.balance)}💎</b> | حداقل: <b>${money(await Sf('transfer_min'))}💎</b>`, { hint: 'مبلغ را (به 💎) بفرستید:' }), BACKB('acct', '❌ انصراف')); }
  if (st.s === 'xfer_amount') { const a = fnum(text), mn = await Sf('transfer_min'), fee = await Sf('transfer_fee_pct'), u = await user(c.uid);
    if (a === null || a <= 0) return send(c.chat, '❌ مبلغ نامعتبر است. فقط عدد بفرستید.'); if (a + 1e-9 < mn) return send(c.chat, `❌ کمتر از حداقل انتقال (${money(mn)}💎) است.`); if (a > u.balance + 1e-9) return send(c.chat, '❌ موجودی کافی نیست.');
    const f = Math.round(a * fee / 100 * 1e6) / 1e6; await stSet(c.uid, 'xfer_confirm', { ...st.d, amount: a });
    return send(c.chat, P('🧾 تأیید انتقال', `گیرنده: <b>${esc(st.d.to_name)}</b> (<code>${st.d.to}</code>)`, `📤 از موجودی شما کم می‌شود: <b>${money(a)}💎</b>`, `💸 کارمزد (${money(fee)}٪): <b>${money(f)}💎</b>`, `📥 به گیرنده می‌رسد: <b>${money(a - f)}💎</b>`, { hint: 'تأیید می‌کنید؟' }), K([B('🟢 تأیید انتقال', 'xfer:ok', 'success'), B('🔴 لغو', 'acct', 'danger')])); }
  return false;
}

/** دکمه‌های کاربر؛ true اگر مصرف شد. */
export async function onCb(c) {
  const d = c.q.data, a = d.split(':');
  if (d.startsWith('rx:') && (await rxCb(c))) return true;
  if (d === 'home') { await answer(c.q); await home(c); return true; }
  if (a[0] === 'gate') { await gateCb(c, a.slice(1).join(':')); return true; }
  if (await C.isBanned(c.uid)) { await answer(c.q, '⛔ حساب شما مسدود است.', true); return true; }
  const need = ['order:new', 'order:custom', 'free:menu'].includes(d); if (need && !(await requireGate(c))) { await answer(c.q); return true; }
  if (d === 'free:menu') { await stClear(c.uid); await C.upsert(c.q.from); await answer(c.q); await freeHub(c); return true; }
  if (d === 'daily:claim') { await dailyClaim(c); return true; }
  if (a[0] === 'ads') { await answer(c.q); await adsList(c, Number(a[1]) || 0); return true; }
  if (a[0] === 'ad' && /^\d+$/.test(a[1] || '')) { await adView(c, Number(a[1])); return true; }
  if (a[0] === 'claim') { await claim(c); return true; }
  if (d === 'ad:report' || (a[0] === 'ad' && a[1] === 'report')) { await stSet(c.uid, 'report', { oid: Number(a[2]) }); await answer(c.q); await send(c.chat, P('🚩 گزارش آگهی', `آگهی <b>#${a[2]}</b>`, { hint: 'دلیل گزارش را بنویسید:' }), BACKB('home', '❌ انصراف')); return true; }
  if (d === 'wallet') { await wallet(c); return true; } if (d === 'wallet:inc') { await walletInc(c); return true; } if (d === 'wallet:use') { await walletUse(c); return true; }
  if (d === 'acct') { await acct(c); return true; } if (d === 'ref:menu') { await refMenu(c); return true; }
  if (d === 'qm:menu') { await quickMenu(c); return true; } if (a[0] === 'qm' && a[1] === 'p') { await quickPick(c, Number(a[2])); return true; }
  if (d === 'ref:banner') { await refBanner(c); return true; }
  if (d === 'fr:top') { await topInviters(c); return true; } if (a[0] === 'fr' && /^\d+$/.test(a[1] || '')) { await friends(c, Number(a[1])); return true; }
  if (d === 'order:new') { await orderType(c); return true; } if (d === 'order:custom') { await orderStart(c); return true; } if (d === 'order:member_custom') { await memberCustomStart(c); return true; } if (d === 'order:recheck') { await orderRecheck(c); return true; } if (d === 'order:ok') { await orderConfirm(c); return true; }
  if (d === 'order:mine') { await orderMine(c); return true; } if (d.startsWith('order:view:')) { await orderView(c); return true; } if (d.startsWith('order:cancel:')) { await orderCancelAsk(c); return true; } if (d.startsWith('order:cancelok:')) { await orderCancel(c); return true; }
  if (d === 'xfer:new') { await xferNew(c); return true; } if (d === 'xfer:ok') { await xferOk(c); return true; }
  if (d === 'ton:info') { await tonInfo(c); return true; } if (d === 'ton:check') { await tonCheck(c); return true; } if (d === 'dep:hist') { await depHist(c); return true; }
  if (d === 'lvl:me') { await lvlMe(c); return true; } if (d === 'lvl:list') { await lvlList(c); return true; }
  if (a[0] === 'help') { await help(c, Number(a[1]) || 0); return true; }
  if (d === 'support') { await answer(c.q, 'پشتیبانی هنوز تنظیم نشده است.', true); return true; }
  return false;
}
