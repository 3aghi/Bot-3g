// پنل مالک استارز گیر.
import * as C from './sg_core.js';
import * as U from './sg_user.js';
import { kb, btn, esc, send, tg, now, all, get, run, answer, putS, kvGet, kvSet, kvDel } from './kit.js';
import { fd, fa, stars, mention, S, on, iv } from './sg_core.js';
const { reply, stGet, stSet, stClear } = U;
const BK = (d = 'o:home') => [btn('🔙 بازگشت', d, '')];
const GATES = [['gate_captcha', '🤖 کپچا'], ['gate_join', '📢 جوین اجباری'], ['gate_phone', '📱 تأیید شماره'], ['phone_iran_only', '🇮🇷 فقط شمارهٔ ایران'], ['gate_premium', '💎 فقط Premium'], ['gate_gift', '🎁 داشتن گیفت'], ['gate_nft', '💎 داشتن NFT'], ['gate_level', '⭐ حداقل لول تلگرام'], ['auto_verify', '🔎 تأیید خودکار از پروفایل'], ['leaderboard_on', '🏆 جدول برترین‌ها']];
const NUM = { reward_general: 'پاداش دوست عادی', reward_gift: 'پاداش دوست گیفت‌دار', reward_nft: 'پاداش دوست NFT‌دار', reward_level: 'پاداش دوست لول‌دار', min_level: 'حداقل لول', fee_premium: 'کارمزد Premium', fee_gift: 'کارمزد گیفت', fee_nft: 'کارمزد NFT', fee_ultra: 'کارمزد Ultra' };
const TXT = { welcome_text: 'پیام خوش‌آمد', rules_text: 'متن قوانین', public_owner_prefix: 'پیشوند پیام مالک', ultra_link: 'لینک ربات Ultra' };
const mark = v => v ? '✅' : '▫️';

export async function homeView() {
  const n = async q => Number((await get(q)).n), pend = await n("SELECT COUNT(*) AS n FROM orders WHERE status='pending'"), sp = await n("SELECT COUNT(*) AS n FROM sponsors WHERE status='pending'");
  return [`🛡 <b>پنل مالک — استارز گیر</b>\n━━━━━━━━━━━━\n👥 کاربران: ${fd(await n('SELECT COUNT(*) AS n FROM users'))}\n📦 سفارش در انتظار: ${fd(pend)}\n🤝 اسپانسر در انتظار: ${fd(sp)}\n💰 مجموع امتیازها: ${fd(await n('SELECT COALESCE(SUM(points),0) AS n FROM users'))}`,
    kb([btn(`🧾 سفارش‌ها (${fa(pend)})`, 'o:orders:0', 'success'), btn('🎁 محصولات', 'o:prod')], [btn('🪙 ارزهای Ultra', 'o:coins'), btn(`🤝 اسپانسرها (${fa(sp)})`, 'o:sp')], [btn('🚪 دروازه‌ها', 'o:gates'), btn('🎯 پاداش/کارمزد', 'o:num')], [btn('🚚 تحویل و فروشگاه', 'o:dlv'), btn('📢 کانال‌ها', 'o:ch')], [btn('👤 کاربران', 'o:users'), btn('📣 پیام همگانی', 'o:bc')], [btn('✏️ متن‌ها', 'o:tx'), btn('🔗 Business', 'o:biz'), btn('🧾 ممیزی', 'o:audit')], [btn('🏠 صفحهٔ کاربر', 'home', '')])];
}
async function numView() { const rows = []; for (const [k, v] of Object.entries(NUM)) rows.push([btn(`${v}: ${fa(await S(k))}`, `o:n:${k}`, '')]); rows.push(BK()); return ['🎯 <b>پاداش و کارمزد</b>\nروی مورد بزن و عدد جدید را بفرست.', kb(...rows)]; }
async function gatesView() { const rows = []; for (const [k, v] of GATES) rows.push([btn(`${mark(await on(k))} ${v}`, `o:t:${k}`, '')]); rows.push(BK()); return ['🚪 <b>دروازه‌های ورود</b>', kb(...rows)]; }
async function dlvView() {
  const rows = []; for (const cat of ['premium', 'gift', 'nft']) { const a = (await S('delivery_' + cat)) === 'auto'; rows.push([btn(`${C.CAT_LABEL[cat]}: ${a ? '🤖 خودکار' : '✋ دستی'}`, `o:dl:${cat}`, ''), btn(`${mark(await on('shop_' + cat))} فروشگاه`, `o:t:shop_${cat}`, '')]); }
  rows.push([btn(`${C.CAT_LABEL.ultra}: ${mark(await on('shop_ultra'))} فروشگاه`, 'o:t:shop_ultra', ''), btn(`${mark(await on('ultra_start_once'))} تأیید استارت Ultra یک‌بار`, 'o:t:ultra_start_once', '')], BK());
  return ['🚚 <b>تحویل و فروشگاه</b>\nخودکار: ربات با sendGift / giftPremiumSubscription / transferGift (از موجودی Stars یا حساب Business) خودش می‌فرستد؛ اگر نشد، سفارش در صف دستی می‌ماند.', kb(...rows)];
}
async function ordersView(page) {
  const l = await all("SELECT * FROM orders WHERE status='pending' ORDER BY id LIMIT 8 OFFSET :o", { o: page * 8 }), total = Number((await get("SELECT COUNT(*) AS n FROM orders WHERE status='pending'")).n), rows = [];
  for (const o of l) rows.push([btn(`#${o.id} · ${o.product_name} · ${fd(o.cost)}`.slice(0, 60), `o:ov:${o.id}`, '')]); const nav = []; if (page) nav.push(btn('◀️', `o:orders:${page - 1}`, '')); if ((page + 1) * 8 < total) nav.push(btn('▶️', `o:orders:${page + 1}`, '')); rows.push(nav, BK());
  return [`🧾 <b>سفارش‌های در انتظار</b> (${fa(total)})`, kb(...rows)];
}
async function prodList(kind, page) { const l = await C.products(kind, false, 8, page * 8), total = await C.countProducts(kind, false), rows = l.map(p => [btn(`${p.active ? '✅' : '🚫'} #${p.id} ${p.name} — ${fd(p.price)}`.slice(0, 60), `o:pv:${p.id}`, '')]), nav = []; if (page) nav.push(btn('◀️', `o:pl:${kind}:${page - 1}`, '')); if ((page + 1) * 8 < total) nav.push(btn('▶️', `o:pl:${kind}:${page + 1}`, '')); rows.push(nav, [btn('➕ افزودن', `o:pa:${kind}`, 'success')], BK('o:prod')); return [`${C.CAT_LABEL[kind]} — محصولات (${fa(total)})`, kb(...rows)]; }
async function userCard(uid) {
  const u = await C.user(uid); if (!u) return ['کاربر پیدا نشد.', kb(BK('o:users'))]; const [q, p] = await C.referralCounts(uid);
  return [`👤 <b>${mention(u.user_id, u.full_name, u.username)}</b>\n🆔 <code>${u.user_id}</code>\n💰 موجودی: ${stars(u.points)}\n👥 دعوت: ${fa(q)} ✅ / ${fa(p)} ⏳\n🎁 گیفت: ${mark(u.verified_gift)} | 💎 NFT: ${mark(u.verified_nft)} | ⭐ لول: ${fa(u.telegram_level)}\n⚠️ ریسک: ${fa(u.risk_score)} | 🚫 مسدود: ${mark(u.banned)}`,
    kb([btn('➕➖ تغییر امتیاز', `o:adj:${uid}`)], [btn(u.banned ? '♻️ رفع مسدودی' : '⛔ مسدود', `o:ban:${uid}`, u.banned ? 'success' : 'danger'), btn('✅ اجازهٔ ورود', `o:allow:${uid}`, '')], BK('o:users'))];
}
async function bcStep(c) {
  const s = await kvGet('bc'); if (!s) return reply(c, 'پیامی برای ارسال نیست.', kb(BK())); const l = await all('SELECT user_id FROM users WHERE banned=0 AND blocked_bot=0 AND user_id>:l ORDER BY user_id LIMIT 25', { l: s.last });
  if (!l.length) { await kvDel('bc'); return reply(c, `✅ ارسال تمام شد.\nارسال‌شده: ${fa(s.ok)} | ناموفق: ${fa(s.fail)}`, kb(BK())); }
  for (const r of l) { const x = await tg('copyMessage', { chat_id: r.user_id, from_chat_id: s.src[0], message_id: s.src[1] }); if (x.ok) s.ok++; else { s.fail++; if (/blocked|deactivated|chat not found/i.test(x.err)) await run('UPDATE users SET blocked_bot=1 WHERE user_id=:i', { i: r.user_id }); } s.last = r.user_id; }
  await kvSet('bc', s, 86400); await reply(c, `📣 در حال ارسال… ارسال‌شده: ${fa(s.ok)} | ناموفق: ${fa(s.fail)}`, kb([btn('▶️ ادامه', 'o:bcgo', 'success')], BK()));
}
const rawGifts = async (kind, page) => {
  if (kind === 'gift') { let l = await kvGet('gcat'); if (!l) { const r = await tg('getAvailableGifts', {}); if (!r.ok) return null; l = (r.r.gifts || []).map(g => ({ id: g.id, n: `${g.sticker?.emoji || '🎁'} ${g.star_count}⭐`, star: g.star_count })); await kvSet('gcat', l, 600); } return l; }
  const conn = await S('business_connection_id'); if (!conn) return null; let l = await kvGet('ncat'); if (!l) { const r = await tg('getBusinessAccountGifts', { business_connection_id: conn, exclude_unique: false, limit: 50 }); if (!r.ok) return null; l = (r.r.gifts || []).filter(g => g.owned_gift_id).map(g => ({ id: g.owned_gift_id, n: g.gift?.name || g.gift?.title || (g.gift?.id ? 'گیفت ' + g.gift.id : 'NFT'), star: g.transfer_star_count || 0 })); await kvSet('ncat', l, 600); } return l;
};

export async function adminCb(c) {
  const q = c.q, p = q.data.split(':'); let a = p[0] === 'o' ? p[1] : p[0]; const x = p[0] === 'o' ? p.slice(2) : p.slice(1), uid = c.uid;
  if (!C.isOwner(uid)) return answer(q, '⛔ فقط مالک.', true);
  const show = (t, k) => reply(c, t, k);
  if (a === 'home') { await stClear(uid); return show(...await homeView()); }
  if (a === 'num') return show(...await numView()); if (a === 'gates') return show(...await gatesView()); if (a === 'dlv') return show(...await dlvView());
  if (a === 't') { await C.toggle(x[0]); await answer(q); return show(...(x[0].startsWith('shop_') || x[0] === 'ultra_start_once' ? await dlvView() : await gatesView())); }
  if (a === 'dl') { const cat = x[0]; await putS('delivery_' + cat, (await S('delivery_' + cat)) === 'auto' ? 'manual' : 'auto'); await answer(q); return show(...await dlvView()); }
  if (a === 'n') { await stSet(uid, 'num', { key: x[0] }); await answer(q); return send(c.chat, `مقدار جدید «${NUM[x[0]]}» را بفرست (عدد):`); }
  if (a === 'tx') return show('✏️ <b>متن‌ها</b>', kb(...Object.entries(TXT).map(([k, v]) => [btn(v, `o:tk:${k}`, '')]), BK())); if (a === 'tk') { await stSet(uid, 'txt', { key: x[0] }); await answer(q); return send(c.chat, `متن جدید «${TXT[x[0]]}» را بفرست (برای پاک‌کردن «-»):\nفعلی: ${esc(await S(x[0])) || '—'}`); }
  if (a === 'orders') return show(...await ordersView(Number(x[0]) || 0));
  if (a === 'ov') { const o = await C.getOrder(Number(x[0])); if (!o) return answer(q, 'پیدا نشد', true); return show(await U.orderCard(o, C.STATUS[o.status]), kb(o.status === 'pending' ? [btn('✅ پرداخت کردم', `op:${o.id}`, 'success'), btn('❌ رد', `or:${o.id}`, 'danger')] : [], BK('o:orders:0'))); }
  if (a === 'op') { const o = await U.markPaid(Number(x[0]), uid); await answer(q, o ? '✅ ثبت شد' : 'قبلاً نهایی شده', true); return q.message.chat.id === uid ? show(...await ordersView(0)) : null; }
  if (a === 'or') { await stSet(uid, 'reject', { oid: Number(x[0]) }); await answer(q); return send(uid, `دلیل رد سفارش #${x[0]} را بفرست (کاربر می‌بیند):`); }
  if (a === 'prod') return show('🎁 <b>محصولات</b>', kb(...['premium', 'gift', 'nft'].map(k => [btn(C.CAT_LABEL[k], `o:pl:${k}:0`)]), BK()));
  if (a === 'pl') return show(...await prodList(x[0], Number(x[1]) || 0));
  if (a === 'pv') { const pr = await C.product(Number(x[0])); if (!pr) return answer(q); return show(`🎁 <b>#${pr.id} ${esc(pr.name)}</b>\n💰 ${stars(pr.price)} | نوع: ${pr.kind}\nوضعیت: ${pr.active ? '✅ فعال' : '🚫 غیرفعال'}\n<code>${esc(pr.metadata)}</code>`, kb([btn(pr.active ? '🚫 غیرفعال' : '✅ فعال', `o:pt:${pr.id}`, ''), btn('💰 قیمت', `o:pp:${pr.id}`, ''), btn('🗑 حذف', `o:pd:${pr.id}`, 'danger')], BK(`o:pl:${C.catOf(pr.kind)}:0`))); }
  if (a === 'pt') { await run('UPDATE products SET active=1-active WHERE id=:i', { i: Number(x[0]) }); await answer(q); return adminCb({ ...c, q: { ...q, data: `o:pv:${x[0]}` } }); }
  if (a === 'pp') { await stSet(uid, 'pprice', { id: Number(x[0]) }); await answer(q); return send(c.chat, 'قیمت جدید (عدد):'); }
  if (a === 'pd') { const r = await C.deleteProduct(Number(x[0])); await answer(q, r === 'hidden' ? 'سفارش دارد؛ فقط پنهان شد' : 'حذف شد', true); return show(...await prodList('gift', 0)); }
  if (a === 'pa') {
    const k = x[0];
    if (k === 'premium') return show('مدت Premium:', kb([btn('۳ ماه', 'o:pm:3'), btn('۶ ماه', 'o:pm:6'), btn('۱۲ ماه', 'o:pm:12')], BK('o:pl:premium:0')));
    const l = await rawGifts(k, 0); if (!l) return show(k === 'gift' ? '⚠️ کاتالوگ گیفت خوانده نشد.' : '⚠️ حساب Business وصل نیست یا گیفتی نخواند (بخش 🔗 Business).', kb(BK(`o:pl:${k}:0`)));
    return show(`${C.CAT_LABEL[k]} — یکی را برای فروش انتخاب کن:`, kb(...l.slice(0, 30).map((g, i) => [btn(String(g.n).slice(0, 50), `o:pg:${k}:${i}`, '')]), BK(`o:pl:${k}:0`)));
  }
  if (a === 'pm') { const m = Number(x[0]); await stSet(uid, 'newprod', { kind: 'premium', name: `Premium ${fa(m)} ماه`, md: { month_count: m, star_count: C.PREMIUM_STARS[m] } }); await answer(q); return send(c.chat, 'قیمت به 𝐒𝐓𝐀𝐑𝐒 (عدد):'); }
  if (a === 'pg') { const k = x[0], l = await rawGifts(k), g = l?.[Number(x[1])]; if (!g) return answer(q, 'منقضی شد', true); await stSet(uid, 'newprod', { kind: k, name: String(g.n).slice(0, 60), md: k === 'gift' ? { gift_id: g.id, star_count: g.star } : { owned_gift_id: g.id, single: 1 } }); await answer(q); return send(c.chat, 'قیمت به 𝐒𝐓𝐀𝐑𝐒 (عدد):'); }
  if (a === 'coins') { await C.ensureCoins(); const l = await C.coins(); return show('🪙 <b>ارزهای Ultra</b>\nروی ارز بزن.', kb(...l.map(k => [btn(`${mark(k.active)} ${k.title} — نرخ ${fa(k.rate)}`, `o:co:${k.code}`, '')]), [btn('➕ ارز جدید', 'o:coadd', 'success')], BK())); }
  if (a === 'co') { const k = await C.coin(x[0]); if (!k) return answer(q); return show(`🪙 <b>${esc(k.title)}</b>\nنرخ: ۱ امتیاز = ${fa(k.rate)}\nحداقل: ${fa(k.min_points)}\nوضعیت: ${k.active ? 'فعال' : 'غیرفعال'}`, kb([btn('✏️ نرخ', `o:cr:${k.code}`), btn('✏️ حداقل', `o:cm:${k.code}`), btn(k.active ? '🚫 غیرفعال' : '✅ فعال', `o:cx:${k.code}`, '')], BK('o:coins'))); }
  if (a === 'cr' || a === 'cm') { await stSet(uid, a === 'cr' ? 'crate' : 'cmin', { code: x[0] }); await answer(q); return send(c.chat, a === 'cr' ? 'نرخ (به ازای ۱ امتیاز، مثل 0.5):' : 'حداقل امتیاز برداشت:'); }
  if (a === 'cx') { await run('UPDATE coins SET active=1-active WHERE code=:c', { c: x[0] }); await answer(q); return adminCb({ ...c, q: { ...q, data: `o:co:${x[0]}` } }); }
  if (a === 'coadd') { await stSet(uid, 'coadd'); await answer(q); return send(c.chat, 'کد و عنوان را بفرست، مثل:\nusdt USDT'); }
  if (a === 'sp') { const l = await all("SELECT * FROM sponsors WHERE status='pending' ORDER BY id LIMIT 10"), l2 = await all("SELECT * FROM sponsors WHERE status='approved' AND gift_received=0 ORDER BY id LIMIT 10"); return show(`🤝 <b>اسپانسرها</b>\nدر انتظار تأیید: ${fa(l.length)} | منتظر گیفت: ${fa(l2.length)}`, kb(...l.map(s => [btn(`✅ #${s.id} (${fd(s.price)}، ${fd(s.target_members)} عضو)`, `o:spok:${s.id}`, 'success'), btn('❌', `o:sprej:${s.id}`, 'danger')]), ...l2.map(s => [btn(`🎁 فعال‌سازی گیفت #${s.id}`, `o:spact:${s.id}`, '')]), BK())); }
  if (a === 'spok') { const [ok, m] = await C.approveSponsor(Number(x[0])); await answer(q, m.slice(0, 190), true); return ok ? show(...await homeView()) : null; }
  if (a === 'sprej') { await stSet(uid, 'sprej', { sid: Number(x[0]) }); await answer(q); return send(c.chat, 'دلیل رد را بفرست:'); }
  if (a === 'spact') { const pr = await C.activateSponsor(Number(x[0])); await answer(q, pr ? 'فعال شد ✅' : 'امکان‌پذیر نیست', true); return; }
  if (a === 'ch') { const l = await C.joinChannels(), oc = await S('orders_channel'); return show(`📢 <b>کانال‌ها</b>\nکانال سفارش‌ها: ${oc ? esc(oc) : '—'}\nجوین اجباری: ${fa(l.length)} کانال`, kb([btn('📌 تنظیم کانال سفارش‌ها', 'o:och')], ...l.map(k => [btn(`🗑 ${k.title || k.chat_id}`.slice(0, 60), `o:jdel:${k.id}`, 'danger')]), [btn('➕ افزودن کانال جوین اجباری', 'o:jadd', 'success')], BK())); }
  if (a === 'och') { await stSet(uid, 'och'); await answer(q); return send(c.chat, '@username یا آیدی عددی کانال سفارش‌ها (ربات باید ادمین باشد):'); }
  if (a === 'jadd') { await stSet(uid, 'jadd'); await answer(q); return send(c.chat, '@username یا آیدی عددی کانال (ربات باید ادمین باشد):'); }
  if (a === 'jdel') { await run('DELETE FROM join_channels WHERE id=:i', { i: Number(x[0]) }); await answer(q, 'حذف شد'); return adminCb({ ...c, q: { ...q, data: 'o:ch' } }); }
  if (a === 'users') { await stSet(uid, 'usearch'); return show('👤 آیدی عددی یا @username کاربر را بفرست:', kb(BK())); }
  if (a === 'uc') return show(...await userCard(Number(x[0])));
  if (a === 'adj') { await stSet(uid, 'adj', { uid: Number(x[0]) }); await answer(q); return send(c.chat, 'مقدار تغییر (مثل 10 یا -5):'); }
  if (a === 'ban') { const t = Number(x[0]), u = await C.user(t); await C.setField(t, 'banned', u?.banned ? 0 : 1); await C.audit(uid, u?.banned ? 'unban' : 'ban', t); await answer(q); return show(...await userCard(t)); }
  if (a === 'allow') { await U.release(Number(x[0])); await C.notifyUser(Number(x[0]), '✅ حساب شما بررسی و آزاد شد؛ /start بزنید.'); await answer(q, 'آزاد شد ✅', true); return; }
  if (a === 'bc') { await stSet(uid, 'bc'); return show('📣 پیام همگانی را (هر نوع پیامی) بفرست؛ همان کپی می‌شود.', kb(BK())); }
  if (a === 'bcgo') { await answer(q); return bcStep(c); }
  if (a === 'biz') { const id = await S('business_connection_id'); return show(`🔗 <b>Telegram Business</b>\nوضعیت: ${id ? '✅ وصل' : '▫️ وصل نیست'}\n\nبرای تحویل خودکار NFT: تنظیمات تلگرام ← Business ← Chatbots ← این ربات را اضافه کن و مجوز «انتقال و ارتقای گیفت‌ها» را روشن کن.`, kb(BK())); }
  if (a === 'audit') { const l = await all('SELECT * FROM audit_log ORDER BY id DESC LIMIT 15'); return show('🧾 <b>ممیزی</b>\n' + (l.map(r => `${r.action} ${esc(r.target)} ${esc(r.details).slice(0, 40)}`).join('\n') || '—'), kb(BK())); }
  return answer(q);
}
const num = t => { const n = Number(String(t).trim().replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))); return Number.isFinite(n) ? n : NaN; };
export async function adminText(c, m) {
  if (!C.isOwner(c.uid)) return false; const s = await stGet(c.uid), t = (m.text || '').trim(); if (!s) return false;
  const done = async (msg, back = 'o:home') => { await stClear(c.uid); await send(c.chat, msg, kb(BK(back))); return true; };
  if (s.k === 'bc') { await kvSet('bc', { src: [m.chat.id, m.message_id], last: 0, ok: 0, fail: 0 }, 86400); await stClear(c.uid); await send(c.chat, 'پیش‌نمایش بالاست. ارسال شروع شود؟', kb([btn('▶️ ارسال به همه', 'o:bcgo', 'success')], BK())); return true; }
  if (s.k === 'num') { const n = num(t); if (!(n >= 0)) { await send(c.chat, 'عدد نامعتبر.'); return true; } await putS(s.d.key, String(Math.trunc(n))); await C.audit(c.uid, 'setting', s.d.key, String(n)); return done('✅ ذخیره شد.', 'o:num'); }
  if (s.k === 'txt') { await putS(s.d.key, t === '-' ? '' : t.slice(0, 2000)); return done('✅ ذخیره شد.', 'o:tx'); }
  if (s.k === 'reject') { const o = await U.reject(s.d.oid, t.slice(0, 300), c.uid); return done(o ? '✅ رد شد و امتیاز برگشت.' : 'قبلاً نهایی شده.', 'o:orders:0'); }
  if (s.k === 'newprod' || s.k === 'pprice') { const n = num(t); if (!(n >= 1)) { await send(c.chat, 'قیمت نامعتبر.'); return true; } if (s.k === 'pprice') { await run('UPDATE products SET price=:p WHERE id=:i', { p: Math.trunc(n), i: s.d.id }); return done('✅ ذخیره شد.', `o:pv:${s.d.id}`); } const id = await C.addProduct(s.d.kind, s.d.name, n, '', s.d.md); await C.audit(c.uid, 'product_add', id); return done(`✅ محصول #${id} افزوده شد.`, `o:pl:${s.d.kind}:0`); }
  if (s.k === 'crate') { const n = num(t); if (!(n > 0)) { await send(c.chat, 'نرخ نامعتبر.'); return true; } await run('UPDATE coins SET rate=:r WHERE code=:c', { r: String(n), c: s.d.code }); return done('✅ ذخیره شد.', `o:co:${s.d.code}`); }
  if (s.k === 'cmin') { const n = num(t); if (!(n >= 1)) { await send(c.chat, 'عدد نامعتبر.'); return true; } await run('UPDATE coins SET min_points=:r WHERE code=:c', { r: Math.trunc(n), c: s.d.code }); return done('✅ ذخیره شد.', `o:co:${s.d.code}`); }
  if (s.k === 'coadd') { const [code, ...ti] = t.split(/\s+/); if (!/^[a-z0-9]{2,12}$/i.test(code || '')) { await send(c.chat, 'کد نامعتبر.'); return true; } await run("INSERT OR IGNORE INTO coins(code,title,rate,min_points,active) VALUES(:c,:t,'0',1,1)", { c: code.toLowerCase(), t: ti.join(' ') || code }); return done('✅ افزوده شد.', 'o:coins'); }
  if (s.k === 'sprej') { const r = await all("UPDATE sponsors SET status='rejected',reason=:r WHERE id=:i AND status='pending' RETURNING user_id", { r: t.slice(0, 200), i: s.d.sid }); if (r.length) await C.notifyUser(r[0].user_id, `❌ درخواست اسپانسری #${s.d.sid} رد شد.\n📝 ${esc(t)}`); return done(r.length ? '✅ رد شد.' : 'قبلاً بررسی شده.', 'o:sp'); }
  if (s.k === 'och' || s.k === 'jadd') {
    const ref = /^-?\d+$/.test(t) ? Number(t) : t.startsWith('@') ? t : '@' + t, ch = await tg('getChat', { chat_id: ref }); if (!ch.ok) { await send(c.chat, '⚠️ چت پیدا نشد: ' + esc(ch.err)); return true; }
    if (s.k === 'och') { await putS('orders_channel', String(ch.r.id)); return done('✅ کانال سفارش‌ها ثبت شد.', 'o:ch'); }
    await run('INSERT OR IGNORE INTO join_channels(chat_id,title,username,invite_link,created_at) VALUES(:c,:t,:u,:l,:n)', { c: String(ch.r.id), t: ch.r.title || '', u: ch.r.username || '', l: '', n: now() }); return done('✅ کانال جوین اجباری افزوده شد.', 'o:ch');
  }
  if (s.k === 'usearch') { const u = await C.findUser(t); await stClear(c.uid); if (!u) { await send(c.chat, 'کاربر پیدا نشد.', kb(BK('o:users'))); return true; } const [tx, k] = await userCard(u.user_id); await send(c.chat, tx, k); return true; }
  if (s.k === 'adj') { const n = num(t); if (!Number.isInteger(n) || !n) { await send(c.chat, 'عدد صحیح غیرصفر بفرست.'); return true; } const r = await C.adjust(s.d.uid, n, 'admin', `admin:${s.d.uid}:${now()}:${Math.random()}`); await C.audit(c.uid, 'balance_adjust', s.d.uid, String(n)); return done(`✅ تغییر اعمال شد: ${fa(r ?? 0)}`, `o:uc:${s.d.uid}`); }
  return false;
}
