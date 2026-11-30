// صفحات کاربر استارز گیر: ورود/دروازه‌ها، خانه، دعوت، فروشگاه، Ultra، سفارش‌ها، اسپانسر.
import * as C from './sg_core.js';
import { kb, btn, esc, send, tg, now, all, get, run, answer, edit, kvGet, kvSet, kvDel } from './kit.js';
import { fd, stars, fa, mention, isOwner, S, on, iv } from './sg_core.js';
const BH = [btn('🏠 خانه', 'home', '')];
export const stGet = uid => kvGet('st:' + uid), stSet = (uid, k, d = {}) => kvSet('st:' + uid, { k, d }, 3600), stClear = uid => kvDel('st:' + uid);
export async function reply(c, text, markup) {
  if (c.q) { if (!c.q._a) { c.q._a = 1; await answer(c.q); } const r = await edit(c.q, text, markup); if (r.ok || /not modified/i.test(r.err || '')) return r; }
  return send(c.chat, text, markup);
}
const pager = (pre, page, total, per) => { const r = []; if (page > 0) r.push(btn('◀️', `${pre}:${page - 1}`, '')); if ((page + 1) * per < total) r.push(btn('▶️', `${pre}:${page + 1}`, '')); return r; };

// ── دروازه‌ها ──
async function captchaView(uid, wrong = false) {
  const a = 2 + Math.floor(Math.random() * 8), b = 2 + Math.floor(Math.random() * 8); let vals = [...new Set([a + b, a + b + 1, a + b - 1, a + b + 2])].slice(0, 3);
  if (!vals.includes(a + b)) vals[0] = a + b; vals.sort(() => Math.random() - .5); await kvSet('cap:' + uid, a + b, 900);
  return [`🤖 <b>${wrong ? 'جواب درست نبود؛ دوباره حل کن' : 'برای ورود به ربات، این سؤال ساده را حل کن'}</b>\n\n<b>${a} + ${b} = ؟</b>`, kb(vals.map(v => btn(String(v), `cap:${v}`)))];
}
const recheck = (l = '🔄 بررسی دوباره') => [btn(l, 'recheck', 'success')];
export async function accessProblem(uid, force = false) {
  if (isOwner(uid)) return null; const f = await C.user(uid); if (!f) return ['برای شروع روی /start بزن.', null];
  if (f.banned) return ['⛔ دسترسی تو به این ربات توسط مالک بسته شده است.', null];
  if (f.ip_blocked) return ['⛔ <b>حساب تو متوقف شد.</b>\nاگر با هم‌خانه‌ای از یک اینترنت استفاده می‌کنی، دکمهٔ زیر را بزن تا مالک بررسی کند.', kb([btn('📨 درخواست بررسی توسط مالک', 'ipappeal')])];
  if (!force && await kvGet('pass:' + uid)) return null;
  if (await on('gate_captcha') && !f.captcha_ok) return captchaView(uid);
  const need = await C.missingChannels(); if (need.length) { const miss = await C.checkJoined(uid, need); if (miss.length) return ['📢 <b>برای ادامه ابتدا در کانال‌های زیر عضو شو</b>، بعد دکمهٔ بررسی را بزن:\n' + miss.map(m => '• ' + esc(m[0])).join('\n'), kb(...miss.filter(m => m[1]).map(m => [btn('📢 عضویت در ' + m[0], '', null, m[1])]), recheck('✅ عضو شدم، بررسی کن'))]; }
  if (await on('gate_phone') && !f.phone_verified) return ['📱 <b>تأیید شماره</b>\nشماره فقط وقتی دریافت می‌شود که خودت دکمهٔ ارسال را بزنی.', kb([btn('📱 ارسال شمارهٔ من', 'phone')])];
  if (await on('gate_premium') && !f.is_premium) return ['💎 برای استفاده از ربات داشتن <b>Telegram Premium</b> الزامی است.', kb(recheck())];
  const ng = await on('gate_gift') && !f.verified_gift, nn = await on('gate_nft') && !f.verified_nft, minL = await iv('min_level', 1), nl = await on('gate_level') && f.telegram_level < minL;
  if (ng || nn || nl) {
    await C.refreshFlags(uid); const g = await C.user(uid);
    if (await on('gate_gift') && !g.verified_gift) return ['🎁 <b>گیفت در پروفایل تو پیدا نشد.</b>\nنمایش گیفت‌ها باید برای ربات‌ها فعال باشد (تنظیمات ← حریم خصوصی ← گیفت‌ها).', kb(recheck())];
    if (await on('gate_nft') && !g.verified_nft) return ['💎 <b>گیفت NFT در پروفایل تو پیدا نشد.</b>', kb(recheck())];
    if (await on('gate_level') && g.telegram_level < minL) return [`⭐ <b>لول تلگرام تو کمتر از حداقل (${fa(minL)}) است.</b>`, kb(recheck())];
  }
  await kvSet('pass:' + uid, 1, 60); return null;
}
export async function finalizeReferral(uid) {
  const ref = await C.getReferral(uid); if (!ref) return; await C.refreshFlags(uid); if (await C.onHold(ref)) return;
  const w = await C.referralReward(ref); if (await C.completeReferral(uid, w)) { await C.audit(C.ownerId(), 'referral_qualified', uid, `referrer=${ref.referrer_id} reward=${w}`); await send(ref.referrer_id, `✅ یکی از دوستانت وارد ربات شد و همهٔ شرایط را کامل کرد.\n💰 ${stars(w)} به موجودی‌ات اضافه شد.`); }
}
export async function release(uid) { await run('UPDATE users SET ip_blocked=0,risk_score=0 WHERE user_id=:u', { u: uid }); await kvDel('pass:' + uid); for (const i of [uid, ...await C.pendingInvitees(uid)]) if (!(await accessProblem(i, true))) await finalizeReferral(i); }

// ── خانه ──
export async function homeMarkup(uid) {
  const rows = [[btn('🎁 برداشت', 'shop', 'success'), btn('👥 دعوت دوستان', 'ref')], [btn('💰 موجودی من', 'bal'), btn('📦 سفارش‌های من', 'orders:0', '')]], r3 = [btn('🤝 اسپانسر شو', 'sp:intro', '')];
  if (await on('leaderboard_on')) r3.unshift(btn('🏆 برترین‌ها', 'lb', '')); rows.push(r3, [btn('📘 راهنما', 'help', ''), btn('📋 قوانین', 'rules', '')]); if (isOwner(uid)) rows.push([btn('🛡 پنل مالک', 'o:home', 'danger')]); return kb(...rows);
}
export async function homeText(u) {
  const [q, p] = await C.referralCounts(u.id), custom = (await S('welcome_text')).trim();
  return `🌟 <b>استارز گیر</b>\nسلام ${esc(u.first_name || 'دوست عزیز')} 👋\n━━━━━━━━━━━━\n💰 موجودی: ${stars(await C.balance(u.id))}\n👥 دوستان تأییدشده: ${fd(q)}   ⏳ در انتظار: ${fd(p)}\n━━━━━━━━━━━━\n${custom ? esc(custom) : 'دوستانت را دعوت کن، 𝐒𝐓𝐀𝐑𝐒 جمع کن و با آن <b>Premium</b>، <b>گیفت</b>، <b>NFT</b> یا <b>ارز Ultra</b> برداشت کن.'}`;
}
export async function home(c, prefix = '') { await reply(c, prefix + await homeText(c.from), await homeMarkup(c.uid)); }
export async function proceed(c, welcome = false) { const p = await accessProblem(c.uid, true); if (p) { await reply(c, ...p); return false; } await finalizeReferral(c.uid); await home(c, welcome ? '' : '✅ همهٔ شرایط تأیید شد.\n\n'); return true; }
export async function start(c, arg) {
  const isNew = await C.upsertUser(c.from); await stClear(c.uid); await kvDel('pass:' + c.uid);
  const m = /^ref_(\d+)$/.exec(arg || ''); if (isNew && m && Number(m[1]) !== c.uid) await C.recordReferral(Number(m[1]), c.uid);
  await send(c.chat, '🌟', { remove_keyboard: true }); await proceed(c, true);
}
export async function captchaCb(c, v) { const exp = await kvGet('cap:' + c.uid); if (exp === null) return reply(c, ...await captchaView(c.uid)); if (Number(v) !== exp) return reply(c, ...await captchaView(c.uid, true)); await kvDel('cap:' + c.uid); await C.setField(c.uid, 'captcha_ok', 1); await proceed(c); }
export const phoneCb = async c => send(c.chat, '📱 دکمهٔ زیر را بزن تا شمارهٔ خودت ارسال شود.', { keyboard: [[{ text: '📱 ارسال شمارهٔ من', request_contact: true }], [{ text: '❌ لغو' }]], resize_keyboard: true, one_time_keyboard: true });
export async function contact(c, m) {
  const ct = m.contact; if (!ct || ct.user_id !== c.uid) return send(c.chat, 'فقط با دکمهٔ «ارسال شمارهٔ من» شمارهٔ خودت را بفرست.');
  if (!(await C.phoneAllowed(ct.phone_number))) return send(c.chat, '⛔ فقط شماره‌های ایران (+98) پذیرفته می‌شود.', { remove_keyboard: true });
  await C.upsertUser(c.from); const dup = await C.setPhone(c.uid, ct.phone_number); await send(c.chat, '📱 شماره ثبت شد.', { remove_keyboard: true });
  if (dup.length) { await C.audit(C.ownerId(), 'duplicate_phone', c.uid, dup.join(',')); await C.notifyOwner(`⚠️ شمارهٔ ${mention(c.uid, c.from.first_name, c.from.username)} قبلاً برای ${dup.join(', ')} تأیید شده؛ پاداش دعوتش نگه داشته شد.`, kb([btn('✅ اجازه', `o:allow:${c.uid}`, 'success'), btn('⛔ مسدود', `o:ban:${c.uid}`, 'danger')])); }
  await kvDel('pass:' + c.uid); await proceed(c);
}
export async function ipAppeal(c) { await C.notifyOwner(`📨 <b>درخواست بررسی حساب متوقف‌شده</b>\n${mention(c.uid, c.from.first_name, c.from.username)}`, kb([btn('✅ اجازهٔ ورود', `o:allow:${c.uid}`, 'success'), btn('⛔ مسدود', `o:ban:${c.uid}`, 'danger')])); await reply(c, '📨 درخواستت برای مالک ارسال شد.', null); }

// ── دعوت / موجودی / رتبه / قوانین / راهنما ──
const gate = async c => { const p = await accessProblem(c.uid); if (p) { await reply(c, ...p); return true; } return false; };
export async function referral(c) {
  if (await gate(c)) return; const u = await C.botUsername(), link = `https://t.me/${u}?start=ref_${c.uid}`, [q, p, e] = await C.referralCounts(c.uid), share = 'https://t.me/share/url?url=' + encodeURIComponent(link) + '&text=' + encodeURIComponent('با این ربات 𝐒𝐓𝐀𝐑𝐒 جمع کن و Premium، گیفت و NFT بگیر ✨');
  await reply(c, `👥 <b>دعوت دوستان</b>\n\n🔗 لینک اختصاصی تو:\n<code>${link}</code>\n\n✅ دعوت موفق: ${fd(q)}   ⏳ در انتظار: ${fd(p)}\n💰 درآمد از دعوت: ${stars(e)}\n\n🎯 <b>پاداش هر دعوت واجد شرایط</b>\n• دوست عادی: ${stars(await iv('reward_general', 1))}\n• دوستِ دارای گیفت: ${stars(await iv('reward_gift', 2))}\n• دوستِ دارای NFT: ${stars(await iv('reward_nft', 5))}\n• دوستِ دارای لول تلگرام: ${stars(await iv('reward_level', 3))}\n<i>(بالاترین مورد قابل‌اعمال حساب می‌شود.)</i>\n\nپاداش وقتی ثبت می‌شود که دوستت همهٔ شرایط ورود را کامل کند.`, kb([btn('📤 اشتراک‌گذاری', '', 'success', share)], BH));
}
export async function balance(c) {
  const names = { referral_reward: '🎯 پاداش دعوت', order: '🎁 برداشت', order_refund: '↩️ برگشت سفارش', admin: '🛠 تغییر توسط مالک' }, rows = await C.history(c.uid, 10);
  await reply(c, `💰 <b>موجودی تو</b>\n${stars(await C.balance(c.uid))}\n\n🧾 <b>۱۰ تراکنش آخر</b>\n${rows.map(r => `${r.delta > 0 ? '➕' : '➖'} ${stars(Math.abs(r.delta))} — ${names[r.reason] || esc(r.reason)}`).join('\n') || 'هنوز تراکنشی نداری.'}`, kb([btn('🎁 برداشت', 'shop', 'success'), btn('👥 دعوت دوستان', 'ref')], BH));
}
export async function leaderboard(c) {
  const rows = await C.leaderboard(10), med = ['🥇', '🥈', '🥉', ...Array(7).fill('🔹')], mask = n => { n = (n || 'کاربر').trim(); return esc(n.length > 2 ? n.slice(0, 2) + '•••' : n); };
  await reply(c, `🏆 <b>برترین دعوت‌کننده‌ها</b>\n\n${rows.map((r, i) => `${med[i]} ${mask(r.full_name)} — ${fd(r.n)} دعوت`).join('\n') || 'هنوز کسی دعوتی ثبت نکرده؛ اولین نفر باش! 🚀'}`, kb([btn('👥 دعوت دوستان', 'ref', 'success'), ...BH]));
}
const RULES = '📋 <b>قوانین</b>\n• هر نفر فقط یک حساب.\n• دعوت وقتی امتیاز دارد که دوستت واقعی باشد و همهٔ شرایط ورود را انجام دهد.\n• گیفت، NFT و لول تلگرام از روی پروفایل خودت خوانده می‌شود.\n• هر برداشت در کانال سفارش‌ها ثبت و با «اتوماتیک/دستی پرداخت شد» نهایی می‌شود.\n• برای برداشت ارز Ultra باید ربات Ultra را استارت کرده باشی، وگرنه امتیازت می‌سوزد.\n• تقلب یا حساب تکراری = مسدودی و صفر شدن امتیاز.\n• امتیازها معادل پول نقد نیستند.';
export const rules = async c => { const t = (await S('rules_text')).trim(); await reply(c, t ? esc(t) : RULES, kb(BH)); };
const GUIDE = {
  start: ['🚪 شروع و شرایط ورود', 'ممکن است چند مرحله باشد (مالک انتخاب می‌کند): سؤال ساده، عضویت در کانال‌ها، تأیید شماره، Premium، گیفت/NFT و حداقل لول تلگرام. بعد از انجام، «🔄 بررسی» را بزن.'],
  earn: ['👥 جمع‌کردن امتیاز', 'از «👥 دعوت دوستان» لینک اختصاصی‌ات را بفرست. وقتی دوستت همهٔ شرایط را کامل کرد، 𝐒𝐓𝐀𝐑𝐒 می‌گیری؛ اگر گیفت/NFT/لول داشته باشد بیشتر.'],
  withdraw: ['🎁 برداشت', 'از «🎁 برداشت» نوع جایزه را انتخاب کن. بعد از تأیید امتیاز کم می‌شود و درخواست در کانال سفارش‌ها ثبت می‌شود. اگر مالک رد کند امتیاز برمی‌گردد.'],
  sponsor: ['🤝 اسپانسر شدن', 'گیفتی هدیه می‌دهی و در عوض کانال/گروهت عضو می‌گیرد: لینک گیفت ← قیمت ← تعداد عضو ← انتخاب کانال.'],
  help: ['🆘 مشکل دارم', '• دکمه جواب نمی‌دهد؟ /start بزن.\n• «حساب متوقف شد»؟ «درخواست بررسی» را بزن.\n• سفارش دیر شد؟ مالک دستی پرداخت می‌کند.']
};
export async function guide(c, topic) {
  if (GUIDE[topic]) return reply(c, `<b>${GUIDE[topic][0]}</b>\n\n${GUIDE[topic][1]}`, kb([btn('📘 راهنما', 'help'), ...BH]));
  await reply(c, '📘 <b>راهنما</b>\nموضوع را انتخاب کن:', kb(...Object.entries(GUIDE).map(([k, v]) => [btn(v[0], `help:${k}`)]), BH));
}

// ── کارت سفارش در کانال ──
const ultraText = (uid, code, amt) => `Ultra ${amt} ${code} ${uid}`;
export async function orderCard(o, state) {
  const p = await C.product(o.product_id) || { kind: 'gift' }, cat = C.catOf(p.kind), u = await C.user(o.user_id) || {};
  const L = [`📦 <b>سفارش #${o.id}</b>`, '━━━━━━━━━━━━', `🏷 نوع: ${C.CAT_LABEL[cat] || cat}`, `🎁 مورد: ${esc(o.product_name)}`, `👤 کاربر: ${mention(o.user_id, u.full_name, u.username)}`, `💰 هزینه: ${stars(o.cost)}`];
  if (cat === 'ultra') L.push(`\n🪙 دستور انتقال:\n<code>${esc(ultraText(o.user_id, p.kind.split('_')[1], o.product_name.split(' ')[0]))}</code>`);
  if (o.note && o.status === 'rejected') L.push(`📝 دلیل رد: ${esc(o.note)}`); L.push('━━━━━━━━━━━━', `وضعیت: <b>${state}</b>`); return L.join('\n');
}
const orderMarkup = (o, pending) => pending ? kb([btn('✅ پرداخت کردم', `op:${o.id}`, 'success'), btn('❌ رد سفارش', `or:${o.id}`, 'danger')]) : null;
const chRef = ch => /^-?\d+$/.test(ch) ? Number(ch) : ch;
export async function publishOrder(o, state, pending = true) {
  const ch = await S('orders_channel'); if (!ch) return C.notifyOwner(`⚠️ کانال سفارش‌ها تنظیم نشده؛ سفارش #${o.id} فقط در «🧾 سفارش‌ها» دیده می‌شود.`, kb([btn('📢 تنظیم کانال سفارش‌ها', 'o:ch')]));
  const r = await send(chRef(ch), await orderCard(o, state), orderMarkup(o, pending)); if (r.ok) await run('UPDATE orders SET channel_id=:c,channel_message_id=:m WHERE id=:i', { c: ch, m: r.r.message_id, i: o.id });
  else await C.notifyOwner(`⚠️ نتوانستم سفارش #${o.id} را در کانال بگذارم: ${esc(r.err)}\nربات باید ادمین کانال با مجوز ارسال باشد.`);
}
export async function updateOrderCard(o, state, pending = false) {
  if (!o.channel_id || !o.channel_message_id) return publishOrder(o, state, pending);
  const r = await tg('editMessageText', { chat_id: chRef(o.channel_id), message_id: o.channel_message_id, text: await orderCard(o, state), parse_mode: 'HTML', ...(orderMarkup(o, pending) ? { reply_markup: orderMarkup(o, pending) } : {}) });
  if (!r.ok && !/not modified/i.test(r.err)) await publishOrder(o, state, pending);
}
export async function markPaid(oid, actor) { const o = await C.finishOrder(oid, 'paid_manual', actor); if (!o) return null; await C.audit(actor, 'order_paid_manual', oid); await C.notifyUser(o.user_id, `✅ سفارش #${oid} (${esc(o.product_name)}) <b>دستی پرداخت شد</b>.`); await updateOrderCard(await C.getOrder(oid), C.ST.manual); return o; }
export async function reject(oid, reason, actor = C.ownerId()) { const o = await C.rejectOrder(oid, reason, actor); if (!o) return null; await C.audit(actor, 'order_rejected', oid, reason); await C.notifyUser(o.user_id, `❌ سفارش #${oid} (${esc(o.product_name)}) رد شد.\n📝 پیام مالک: ${esc(reason)}\n💰 امتیازت به موجودی برگشت.`); await updateOrderCard(await C.getOrder(oid), C.ST.rejected); return o; }

// ── ثبت سفارش ──
async function placeOrder(c, p, key, name, cost, back = 'shop') {
  const oid = await C.createOrder(c.uid, p, key, name, cost);
  if (oid === null) {
    const dup = await get('SELECT id FROM orders WHERE request_key=:k', { k: key }); if (dup) return reply(c, `این درخواست قبلاً ثبت شده: سفارش #${dup.id}.`, kb([btn('📦 سفارش‌های من', 'orders:0')]));
    const f = await C.product(p.id); if (!f || !f.active) return reply(c, 'این مورد همین الان فروخته شد یا دیگر موجود نیست.', kb([btn('🔙 بازگشت', back, '')]));
    return reply(c, '💰 موجودی 𝐒𝐓𝐀𝐑𝐒 تو کافی نیست.', kb([btn('👥 دعوت دوستان', 'ref'), btn('🔙 بازگشت', back, '')]));
  }
  const cat = C.catOf(p.kind); let state = C.ST.pending, pending = true, note = 'درخواستت در کانال ثبت شد و بعد از پرداخت توسط مالک نهایی می‌شود.';
  if (['gift', 'nft', 'premium'].includes(cat) && (await S('delivery_' + cat)) === 'auto') {
    const [ok, detail] = await C.deliver(c.uid, p, await C.ownerPrefix(), await S('business_connection_id'));
    if (ok) { await C.finishOrder(oid, 'paid_auto', C.ownerId()); await C.audit(C.ownerId(), 'order_paid_auto', oid, detail); state = C.ST.auto; pending = false; note = '✅ پاداشت به‌صورت <b>اتوماتیک</b> برایت ارسال شد.'; }
    else { state = C.ST.autofail; note = 'تحویل خودکار انجام نشد؛ سفارش در صف پرداخت دستی مالک است.'; await C.notifyOwner(`⚠️ تحویل خودکار سفارش #${oid} انجام نشد:\n${esc(detail)}\nسفارش در صف دستی ماند.`); }
  }
  const o = await C.getOrder(oid); await publishOrder(o, state, pending);
  await reply(c, `✅ <b>درخواست #${oid} ثبت شد</b>\n🎁 ${esc(o.product_name)}\n💰 هزینه: ${stars(o.cost)}\n\n${note}`, kb([btn('📦 سفارش‌های من', 'orders:0'), ...BH])); return oid;
}

// ── فروشگاه ──
const PER = 6, shopOn = cat => on('shop_' + cat);
export async function shopMenu(c) {
  if (await gate(c)) return; const rows = [];
  for (const [cat, label] of C.CATEGORIES) { if (!(await shopOn(cat))) continue; const n = cat === 'ultra' ? (await C.coins(true)).length : await C.countProducts(cat); if (n) rows.push([btn(`${label}  (${fd(n)})`, `shop:${cat}:0`)]); }
  rows.push(BH); if (rows.length === 1) return reply(c, 'فعلاً چیزی برای برداشت فعال نیست. بعداً سر بزن 🌱', kb(...rows));
  await reply(c, `🎁 <b>برداشت</b>\n💰 موجودی تو: ${stars(await C.balance(c.uid))}\n\nنوع برداشت را انتخاب کن:`, kb(...rows));
}
export async function shopCategory(c, cat, page = 0) {
  if (await gate(c)) return; if (!(await shopOn(cat))) return reply(c, 'این بخش فعلاً غیرفعال است.', kb([btn('🔙 بازگشت', 'shop', '')]));
  const fe = await C.fee(cat), head = `${C.CAT_LABEL[cat]}\n💰 موجودی تو: ${stars(await C.balance(c.uid))}${fe ? `\n💸 کارمزد برداشت: ${stars(fe)} (داخل قیمت‌ها حساب شده)` : ''}`;
  if (cat === 'ultra') { const cs = await C.coins(true); if (!cs.length) return reply(c, 'فعلاً ارزی فعال نیست.', kb([btn('🔙 بازگشت', 'shop', '')])); return reply(c, `${head}\n\nارز موردنظر را انتخاب کن:`, kb(...cs.map(x => [btn(`🪙 ${x.title} — ۱ امتیاز = ${fa(x.rate)}`, `ultra:${x.code}`)]), [btn('🔙 بازگشت', 'shop', '')])); }
  const items = await C.products(cat, true, PER, page * PER), total = await C.countProducts(cat); if (!items.length) return reply(c, 'فعلاً موردی در این بخش نیست.', kb([btn('🔙 بازگشت', 'shop', '')]));
  const rows = []; for (const p of items) rows.push([btn(`${p.name} — ${stars(await C.totalOf(p))}`, `buy:${p.id}`)]);
  const pg = pager(`shop:${cat}`, page, total, PER); if (pg.length) rows.push(pg); rows.push([btn('🔙 بازگشت', 'shop', '')]); await reply(c, `${head}\n\nانتخاب کن:`, kb(...rows));
}
async function avail(p) { return p && p.active && await shopOn(C.catOf(p.kind)); }
export async function buyView(c, pid) {
  if (await gate(c)) return; const p = await C.product(pid); if (!(await avail(p))) return reply(c, 'این مورد دیگر در دسترس نیست.', kb([btn('🔙 بازگشت', 'shop', '')]));
  await reply(c, `🎁 <b>${esc(p.name)}</b>\n💰 قیمت نهایی: ${stars(await C.totalOf(p))}\n💳 موجودی تو: ${stars(await C.balance(c.uid))}\n${p.description ? '\n' + esc(p.description) + '\n' : ''}\nبا تأیید، امتیاز کم می‌شود و درخواستت در کانال ثبت می‌گردد.`, kb([btn('✅ تأیید و برداشت', `buyok:${pid}`, 'success')], [btn('🔙 بازگشت', `shop:${C.catOf(p.kind)}:0`, 'danger')]));
}
export async function buyOk(c, pid) { if (await gate(c)) return; const p = await C.product(pid); if (!(await avail(p))) return reply(c, 'این مورد دیگر در دسترس نیست.', kb([btn('🔙 بازگشت', 'shop', '')])); await placeOrder(c, p, c.q.id, p.name, await C.totalOf(p), `shop:${C.catOf(p.kind)}:0`); }

// ── Ultra ──
const amountOf = (coin, pts) => C.fmtDec(Number(coin.rate) * pts);
export async function ultraView(c, code) {
  if (await gate(c)) return; const co = await C.coin(code); if (!co || !co.active || !(Number(co.rate) > 0)) return reply(c, 'این ارز فعلاً فعال نیست.', kb([btn('🔙 بازگشت', 'shop:ultra:0', '')]));
  const bal = await C.balance(c.uid), fe = await C.fee('ultra'), mn = Math.max(1, co.min_points), opts = [...new Set([mn, 5, 10, 25, 50, 100, 250, 500])].filter(x => x >= mn && x + fe <= bal).sort((a, b) => a - b).slice(0, 8), rows = [];
  for (let i = 0; i < opts.length; i += 2) rows.push(opts.slice(i, i + 2).map(x => btn(`${fd(x)} امتیاز = ${fa(amountOf(co, x))}`, `ultrapts:${code}:${x}`)));
  if (bal - fe >= mn) rows.push([btn(`🔝 همهٔ موجودی (${fd(bal - fe)})`, `ultrapts:${code}:${bal - fe}`, 'success'), btn('✏️ عدد دلخواه', `ultraown:${code}`)]); rows.push([btn('🔙 بازگشت', 'shop:ultra:0', 'danger')]);
  await reply(c, `🪙 <b>برداشت ${esc(co.title)}</b>\n۱ امتیاز = <b>${fa(co.rate)}</b> ${esc(co.title)}\nحداقل برداشت: ${stars(mn)}${fe ? ` | کارمزد: ${stars(fe)}` : ''}\n💰 موجودی تو: ${stars(bal)}\n\n${bal - fe >= mn ? 'مقدار امتیاز را انتخاب کن:' : 'موجودی‌ات برای حداقل برداشت کافی نیست.'}`, kb(...rows));
}
export async function ultraConfirm(c, code, pts) {
  if (await gate(c)) return; const co = await C.coin(code); if (!co || !co.active || pts < Math.max(1, co.min_points)) return reply(c, 'مقدار نامعتبر است.', kb([btn('🔙 بازگشت', `ultra:${code}`, '')]));
  const fe = await C.fee('ultra'), f = await C.user(c.uid), needStart = !(await on('ultra_start_once') && f.ultra_ok), link = (await S('ultra_link')).trim(), rows = [];
  let t = `🪙 <b>تأیید برداشت</b>\nمقدار: <b>${fa(amountOf(co, pts))} ${esc(co.title)}</b>\nهزینه: ${stars(pts + fe)}\nآیدی عددی تو: <code>${c.uid}</code>\n\n`;
  if (needStart) { t += '⚠️ <b>ربات Ultra را استارت کن</b> و تأیید کن؛ اگر استارت نکرده باشی پرداخت انجام نمی‌شود و امتیازت می‌سوزد.'; if (link) rows.push([btn('🚀 باز کردن ربات Ultra', '', null, link)]); rows.push([btn('✅ استارت کردم، تأیید و برداشت', `ultraok:${code}:${pts}`, 'success')]); } else rows.push([btn('✅ تأیید و برداشت', `ultraok:${code}:${pts}`, 'success')]);
  rows.push([btn('❌ لغو', `ultra:${code}`, 'danger')]); await reply(c, t, kb(...rows));
}
export async function ultraOk(c, code, pts) {
  if (await gate(c)) return; const co = await C.coin(code); if (!co || !co.active || !(Number(co.rate) > 0) || pts < Math.max(1, co.min_points)) return reply(c, 'این برداشت دیگر معتبر نیست.', kb([btn('🔙 بازگشت', 'shop:ultra:0', '')]));
  const p = await C.product(await C.coinAnchor(code)), oid = await placeOrder(c, p, c.q.id, `${amountOf(co, pts)} ${co.title}`, pts + await C.fee('ultra'), 'shop:ultra:0'); if (oid) await C.setField(c.uid, 'ultra_ok', 1);
}

// ── سفارش‌های من ──
export async function myOrders(c, page = 0) {
  const total = Number((await get('SELECT COUNT(*) AS n FROM orders WHERE user_id=:u', { u: c.uid })).n), l = await all('SELECT * FROM orders WHERE user_id=:u ORDER BY id DESC LIMIT 8 OFFSET :o', { u: c.uid, o: page * 8 });
  if (!l.length) return reply(c, '📦 هنوز سفارشی ثبت نکرده‌ای.', kb([btn('🎁 برداشت', 'shop', 'success'), ...BH]));
  const rows = l.map(o => [btn(`#${o.id} · ${o.product_name} · ${C.STATUS[o.status] || o.status}`.slice(0, 60), `order:${o.id}`, '')]), pg = pager('orders', page, total, 8); if (pg.length) rows.push(pg); rows.push(BH); await reply(c, '📦 <b>سفارش‌های من</b>', kb(...rows));
}
export async function orderView(c, oid) {
  const o = await C.getOrder(oid); if (!o || o.user_id !== c.uid) return reply(c, 'سفارش پیدا نشد.', kb([btn('🔙 بازگشت', 'orders:0', '')]));
  await reply(c, `📦 <b>سفارش #${o.id}</b>\n🎁 ${esc(o.product_name)}\n💰 ${stars(o.cost)}\nوضعیت: <b>${C.STATUS[o.status] || o.status}</b>${o.note ? `\n📝 پیام مالک: ${esc(o.note)}` : ''}`, kb([btn('🔙 بازگشت', 'orders:0', 'danger')]));
}

// ── اسپانسر ──
const PRICES = [50, 100, 250, 500, 1000], MEMBERS = [50, 100, 250, 500, 1000, 5000], CANCEL = kb([btn('❌ لغو', 'cancel', 'danger')]);
export async function spIntro(c) { if (await gate(c)) return; await reply(c, '🤝 <b>اسپانسر ربات شو</b>\n\n۱) یک گیفت (ترجیحاً NFT) برای مالک می‌فرستی و قیمتش را به 𝐒𝐓𝐀𝐑𝐒 تعیین می‌کنی.\n۲) تعداد عضو موردنظر را انتخاب می‌کنی.\n۳) کانال/گروهت تا رسیدن به آن تعداد در «جوین اجباری» می‌ماند و بعد خودکار برداشته می‌شود.\n۴) گیفتت در فروشگاه می‌ماند تا کاربران بخرند.\n\n⚠️ ربات باید در کانال/گروه تو <b>ادمین</b> باشد.', kb([btn('🚀 شروع درخواست', 'sp:new', 'success')], BH)); }
export async function spNew(c) { await stSet(c.uid, 'sp_link'); await reply(c, '🔗 <b>مرحلهٔ ۱ از ۴ — لینک گیفت</b>\nلینک گیفت را بفرست (مثلاً <code>https://t.me/nft/PlushPepe-1234</code>).', CANCEL); }
const priceKb = () => kb(PRICES.slice(0, 3).map(p => btn(fd(p), `sp:price:${p}`)), PRICES.slice(3).map(p => btn(fd(p), `sp:price:${p}`)), [btn('❌ لغو', 'cancel', 'danger')]);
export async function spPrice(c, price) {
  const s = await stGet(c.uid); if (!s || s.k !== 'sp_price') return; if (!(price >= 1 && price <= 1e7)) return send(c.chat, 'عدد خارج از محدوده است.'); s.d.price = price; await stSet(c.uid, 'sp_members', s.d);
  await send(c.chat, '👥 <b>مرحلهٔ ۳ از ۴ — تعداد عضو</b>\nچند عضو جدید می‌خواهی؟ (یا عدد دلخواه را تایپ کن)', kb(MEMBERS.slice(0, 3).map(m => btn(fd(m), `sp:mem:${m}`)), MEMBERS.slice(3).map(m => btn(fd(m), `sp:mem:${m}`)), [btn('❌ لغو', 'cancel', 'danger')]));
}
export async function spMembers(c, n) {
  const s = await stGet(c.uid); if (!s || s.k !== 'sp_members') return; if (!(n >= 1 && n <= 1e6)) return send(c.chat, 'تعداد باید بین ۱ تا ۱٬۰۰۰٬۰۰۰ باشد.'); s.d.members = n; await stSet(c.uid, 'sp_chat', s.d);
  const rights = { is_anonymous: false, can_manage_chat: true, can_invite_users: true };
  await send(c.chat, '📍 <b>مرحلهٔ ۴ از ۴ — کانال یا گروه</b>\nیکی از دکمه‌ها را بزن و چتت را انتخاب کن.', { keyboard: [[{ text: '📢 انتخاب کانال', request_chat: { request_id: 3, chat_is_channel: true, bot_administrator_rights: rights, bot_is_member: true } }, { text: '👥 انتخاب گروه', request_chat: { request_id: 4, chat_is_channel: false, bot_administrator_rights: rights, bot_is_member: true } }], [{ text: '❌ لغو' }]], resize_keyboard: true, one_time_keyboard: true });
}
export async function spChatShared(c, m) {
  const s = await stGet(c.uid); if (!s || s.k !== 'sp_chat') return false; const ch = await tg('getChat', { chat_id: m.chat_shared.chat_id }), me = await tg('getMe', {}); if (!ch.ok) return send(c.chat, 'نتوانستم این چت را بررسی کنم. ربات را ادمین کن و دوباره انتخاب کن.');
  const mm = await tg('getChatMember', { chat_id: ch.r.id, user_id: me.r?.id }); if (!mm.ok || !['administrator', 'creator'].includes(mm.r.status)) return send(c.chat, 'ربات هنوز ادمین نیست؛ آن را ادمین کن و دوباره انتخاب کن.');
  if (mm.r.status === 'administrator' && !mm.r.can_invite_users) return send(c.chat, 'ربات مجوز «دعوت کاربران با لینک» ندارد؛ فعالش کن و دوباره انتخاب کن.');
  const ref = ch.r.username ? '@' + ch.r.username : 'id:' + ch.r.id, id = (await all('INSERT INTO sponsors(user_id,gift_link,price,target_members,channel_link,created_at) VALUES(:u,:g,:p,:m,:c,:t) RETURNING id', { u: c.uid, g: s.d.link, p: s.d.price, m: s.d.members, c: ref, t: now() }))[0].id; await stClear(c.uid);
  await send(c.chat, `✅ درخواست اسپانسری #${id} برای مالک ارسال شد؛ نتیجه همین‌جا اعلام می‌شود.`, { remove_keyboard: true });
  await C.notifyOwner(`🤝 <b>درخواست اسپانسری #${id}</b>\n👤 ${mention(c.uid, c.from.first_name, c.from.username)}\n🎁 ${esc(s.d.link)}\n💰 قیمت: ${stars(s.d.price)}\n👥 هدف: ${fd(s.d.members)} عضو\n📍 ${esc(ch.r.title || ch.r.id)} (${esc(ref)})\n✅ ربات در آن ادمین است`, kb([btn('✅ تأیید', `o:spok:${id}`, 'success'), btn('❌ رد درخواست', `o:sprej:${id}`, 'danger')]));
  await send(c.chat, 'برگرد به منو 👇', kb(BH)); return true;
}
export async function spSent(c, sid) { const sp = await C.sponsor(sid); if (!sp || sp.user_id !== c.uid) return answer(c.q); await C.notifyOwner(`🎁 ${mention(c.uid, c.from.first_name, c.from.username)} می‌گوید گیفت اسپانسر #${sid} را فرستاده؛ پس از دریافت در پنل فعالش کنید.`, kb([btn('✅ دریافت شد؛ فعال کن', `o:spact:${sid}`, 'success')])); await answer(c.q, 'برای مالک اطلاع داده شد ✅', true); }

// ── ورودی متن کاربر در حالت‌ها ──
export async function onText(c, m) {
  const t = (m.text || '').trim(); if (t === '❌ لغو') { await stClear(c.uid); await send(c.chat, 'لغو شد.', { remove_keyboard: true }); return home(c); }
  const s = await stGet(c.uid); if (!s) return false;
  if (s.k === 'sp_link') { if (!/^https?:\/\/(t\.me|telegram\.me)\/\S+$/.test(t)) { await send(c.chat, 'لینک معتبر تلگرام بفرست (با https://t.me/ شروع شود).'); return true; } await stSet(c.uid, 'sp_price', { link: t }); await send(c.chat, '💰 <b>مرحلهٔ ۲ از ۴ — قیمت گیفت</b>\nقیمت را به 𝐒𝐓𝐀𝐑𝐒 انتخاب کن (یا عدد تایپ کن):', priceKb()); return true; }
  if (s.k === 'sp_price' && /^\d+$/.test(t)) { await spPrice(c, Number(t)); return true; }
  if (s.k === 'sp_members' && /^\d+$/.test(t)) { await spMembers(c, Number(t)); return true; }
  if (s.k === 'ultra_own') { const pts = Number(t); await stClear(c.uid); if (!Number.isInteger(pts) || pts < 1) { await send(c.chat, 'عدد معتبر بفرست.'); return true; } c.q = null; await ultraConfirm(c, s.d.code, pts); return true; }
  return false;
}
export async function onCb(c) {
  const p = c.q.data.split(':'), a = p[0];
  if (a === 'home') { await stClear(c.uid); return home(c); } if (a === 'cap') return captchaCb(c, p[1]);
  if (a === 'recheck') { await kvDel('pass:' + c.uid); return proceed(c); } if (a === 'phone') return phoneCb(c); if (a === 'ipappeal') return ipAppeal(c);
  if (a === 'ref') return referral(c); if (a === 'bal') return balance(c); if (a === 'lb') return leaderboard(c); if (a === 'rules') return rules(c); if (a === 'help') return guide(c, p[1]);
  if (a === 'shop') return p[1] ? shopCategory(c, p[1], Number(p[2]) || 0) : shopMenu(c); if (a === 'buy') return buyView(c, Number(p[1])); if (a === 'buyok') return buyOk(c, Number(p[1]));
  if (a === 'ultra') return ultraView(c, p[1]); if (a === 'ultrapts') return ultraConfirm(c, p[1], Number(p[2])); if (a === 'ultraok') return ultraOk(c, p[1], Number(p[2]));
  if (a === 'ultraown') { await stSet(c.uid, 'ultra_own', { code: p[1] }); await answer(c.q); return send(c.chat, 'مقدار امتیاز موردنظر را به‌صورت عدد بفرست:'); }
  if (a === 'orders') return myOrders(c, Number(p[1]) || 0); if (a === 'order') return orderView(c, Number(p[1]));
  if (a === 'cancel') { await stClear(c.uid); await send(c.chat, 'لغو شد.', { remove_keyboard: true }); return home(c); }
  if (a === 'sp') { if (p[1] === 'intro') return spIntro(c); if (p[1] === 'new') { if (await gate(c)) return; return spNew(c); } if (p[1] === 'price') { await answer(c.q); return spPrice(c, Number(p[2])); } if (p[1] === 'mem') { await answer(c.q); return spMembers(c, Number(p[2])); } if (p[1] === 'sent') return spSent(c, Number(p[2])); }
  return false;
}
