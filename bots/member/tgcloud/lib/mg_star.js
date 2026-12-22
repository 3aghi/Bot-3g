// آگهی دونیت استارز (مثل پایتون، با اکانت): صاحب کانال پست + تعداد ⭐ + پاداش هر ⭐ را می‌دهد؛ کاربر روی پست ⭐ می‌دهد و «بررسی» را می‌زند؛
// ربات با اکانت واردشدهٔ مالک فهرست دونیت‌کننده‌های پست را می‌خواند (فقط کسانی که نامشان مخفی نیست) و یک‌بار پاداش می‌دهد.
// بدون اکانت واردشده این قابلیت کار نمی‌کند و روشن‌شدنش هم ممکن نیست. کانال باید یوزرنیم عمومی داشته باشد.
import { useAccount, loggedIn } from './account.js';
import * as C from './mg_core.js';
// import نام‌دار (نه destructure) تا حلقهٔ import در بستهٔ Serverless مشکلی نسازد
import { all, get, run, now, esc, send, edit, answer, tg, getS, kvGet, kvSet, kvDel, money, B, K, P, F, Sf, tx, addBal, spend, EPS } from './mg_core.js';

export const starRow = id => get('SELECT * FROM star_ads WHERE id=:i', { i: id });
export function reactionTarget(raw) {
  const s = String(raw || '').trim(); let m = s.match(/^https?:\/\/(?:www\.)?(?:t\.me|telegram\.me)\/([A-Za-z0-9_]+)\/(\d+)(?:\?.*)?$/);
  if (m && !['c', 's'].includes(m[1])) return ['@' + m[1], Number(m[2])];
  m = s.match(/^https?:\/\/(?:www\.)?(?:t\.me|telegram\.me)\/c\/(\d+)\/(\d+)(?:\?.*)?$/); return m ? ['-100' + m[1], Number(m[2])] : null;
}
// ── هسته ──
export async function createStarAd(owner, t, msgId, link, desc, stars, reward, baseline = 0) {
  const pool = Math.round(stars * reward * 1e6) / 1e6; if (!(await spend(owner, pool))) return null;
  const ex = await Sf('order_expiry_minutes'), r = await all('INSERT INTO star_ads(owner_id,chat_id,chat_title,chat_username,message_id,link,description,stars,reward,baseline,paid_seen,created_at,expires_at) VALUES(:o,:c,:t,:u,:m,:l,:d,:s,:r,:b,:b,:n,:e) RETURNING id',
    { o: owner, c: String(t.id), t: t.title, u: t.username, m: msgId, l: link, d: desc, s: stars, r: reward, b: baseline, n: now(), e: ex > 0 ? now() + Math.round(ex * 60) : 0 });
  await tx(owner, -pool, 'star_ad_hold', r[0].id); return r[0].id;
}
export function starText(a) {
  const st = { open: '🟢 <b>فعال</b>', done: '✅ <b>تکمیل شد</b>', cancelled: '⛔ <b>بسته شد</b>' }[a.status] || a.status;
  return P(`⭐ آگهی دونیت استارز #${a.id}`, `📣 کانال: <b>${esc(a.chat_title)}</b>`, `⭐ استارز موردنیاز: <b>${a.claimed}/${a.stars}</b>`, C.bar(a.claimed, a.stars), `💎 پاداش هر ⭐: <b>${money(a.reward)}💎</b>`, ...(a.description ? [`📝 ${esc(a.description)}`] : []), st);
}
export async function starKb(a, inBot = false) {
  if (a.status !== 'open') return null; const un = (await C.me()).username, rows = [];
  if (a.link) rows.push([B('🔗 رفتن به پست', null, 'primary', a.link)]);
  rows.push([inBot ? B('✅ دونیت کردم، بررسی کن', `star:chk:${a.id}`, 'success') : B('⭐ بررسی و دریافت پاداش', null, 'success', `https://t.me/${un}?start=sad_${a.id}`)]);
  return K(...rows);
}
export async function postStarReceipt(aid) {
  const rc = await getS('receipt_channel_id', ''); if (!rc) return false; const a = await starRow(aid);
  const r = await send(rc, starText(a), await starKb(a)); if (!r.ok) return false;
  await run('UPDATE star_ads SET receipt_chat=:c,receipt_msg=:m WHERE id=:i', { c: rc, m: r.r.message_id, i: aid }); return true;
}
export async function pushStarCard(aid) {
  const a = await starRow(aid); if (!a || !a.receipt_msg) return;
  await tg('editMessageText', { chat_id: a.receipt_chat, message_id: a.receipt_msg, text: starText(a), parse_mode: 'HTML', ...(a.status === 'open' ? { reply_markup: await starKb(a) } : {}) });
}
/** با اکانت می‌خواند این کاربر روی پست ⭐ داده یا نه؛ یک‌بار و حداکثر تا ظرفیت باقی‌مانده پاداش می‌دهد (مثل star_check_pay پایتون). */
export async function starCheckPay(aid, uid) {
  const a = await starRow(aid); if (!a) return { code: 'no_ad' }; if (a.owner_id === uid) return { code: 'own' };
  const old = await get('SELECT * FROM star_claims WHERE k=:k', { k: `${aid}:${uid}` }); if (old?.status === 'paid') return { code: 'already', paid_stars: old.paid_stars };
  if (a.status !== 'open') return { code: 'closed' };
  if (!(await loggedIn())) return { code: 'noacct' };
  const ch = String(a.chat_username || '').replace(/^@/, ''); if (!ch) return { code: 'private' };
  const pr = await useAccount('paidReactors', { chat: ch, msg: a.message_id }); if (!pr.ok) return { code: 'retry', error: pr.error };
  const donated = Number(pr.r.users?.[String(uid)] || 0), give = Math.min(donated, a.stars - a.claimed); if (give <= 0) return { code: 'none', anonymous: pr.r.anonymous || 0 };
  const t = now(), amount = Math.round(give * a.reward * 1e6) / 1e6;
  // رزرو اتمی سهم از استخر؛ دو نفر هم‌زمان نمی‌توانند بیشتر از استخر بگیرند
  if (!(await all('UPDATE star_ads SET claimed=claimed+:g WHERE id=:i AND claimed+:g<=stars RETURNING id', { g: give, i: aid })).length) return { code: 'none', anonymous: pr.r.anonymous || 0 };
  const release = () => run('UPDATE star_ads SET claimed=claimed-:g WHERE id=:i', { g: give, i: aid });
  if (old) { if (!(await all("UPDATE star_claims SET stars=:g,paid_stars=:g,status='paid',paid_at=:t WHERE id=:i AND status!='paid' RETURNING id", { g: give, t, i: old.id })).length) { await release(); return { code: 'already', paid_stars: old.paid_stars }; } }
  else if (!(await all('INSERT OR IGNORE INTO star_claims(k,ad_id,user_id,stars,paid_stars,status,created_at,expires_at,paid_at) VALUES(:k,:a,:u,:g,:g,\'paid\',:t,:t,:t) RETURNING id', { k: `${aid}:${uid}`, a: aid, u: uid, g: give, t })).length) { await release(); return { code: 'already', paid_stars: give }; }
  await addBal(uid, amount, 'star_earning', `${aid}:${give}`); const bonus = await C.applyBonus(uid, amount, `star:${aid}`);
  const f = await starRow(aid); let done = false;
  if (f.claimed >= f.stars) done = (await all("UPDATE star_ads SET status='done',closed_at=:t WHERE id=:i AND status='open' RETURNING id", { t, i: aid })).length > 0;
  if (done) await send(a.owner_id, `✅ آگهی استارز <b>#${aid}</b> برای «${esc(a.chat_title)}» کامل شد (${a.stars}/${a.stars}).`);
  await pushStarCard(aid); return { code: 'paid', give, amount, bonus, done, ad: a };
}

export async function closeStarAd(aid, status, reason, refundAllowed = true) {
  const r = await all("UPDATE star_ads SET status=:s,closed_at=:t,close_reason=:r WHERE id=:i AND status='open' RETURNING *", { s: status, t: now(), r: reason, i: aid }); if (!r.length) return null;
  const a = r[0]; let refund = Math.round((a.stars - a.claimed) * a.reward * 1e6) / 1e6, burned = 0;
  if (!refundAllowed && refund > 0) { burned = refund; refund = 0; await tx(a.owner_id, 0, 'star_ad_burn', `${aid}:${burned}`); }
  await run("UPDATE star_claims SET status='expired' WHERE ad_id=:a AND status='pending'", { a: aid });
  if (refund > EPS) await addBal(a.owner_id, refund, 'star_ad_refund', aid); return { ad: a, refund, burned };
}
export async function cancelStarAd(aid, reason, extra = '', refundAllowed = true) {
  const r = await closeStarAd(aid, 'cancelled', reason, refundAllowed); if (!r) return null;
  let note = `⛔ آگهی استارز <b>#${aid}</b> برای «${esc(r.ad.chat_title)}» بسته شد.`; if (r.refund > 0) note += `\n💸 ${money(r.refund)}💎 به موجودی شما برگشت.`; if (r.burned > 0) note += `\n🔥 ${money(r.burned)}💎 باقی‌مانده طبق قوانین سوخت و برنگشت.`;
  await pushStarCard(aid); await send(r.ad.owner_id, note + (extra ? '\n' + extra : '')); return r.refund;
}
/** از tick: بستن آگهی‌های منقضی (بازگشت باقی‌مانده). */
export async function starTick() {
  for (const a of await all("SELECT id FROM star_ads WHERE status='open' AND expires_at>0 AND expires_at<=:t LIMIT 20", { t: now() })) await cancelStarAd(a.id, 'expired', '⏳ مهلت آگهی تمام شد.', true);
}
export async function closeStarForChat(chat, reason, extra) { for (const a of await all("SELECT id FROM star_ads WHERE chat_id=:c AND status='open'", { c: String(chat) })) await cancelStarAd(a.id, reason, extra); }

// ── رابط کاربر ──
const show = (c, t, k) => (c.q ? (async () => { const r = await edit(c.q, t, k); if (r.ok || /not modified/i.test(r.err || '')) return r; return send(c.chat, t, k); })() : send(c.chat, t, k));
const st = uid => kvGet(`st:${uid}`), stSet = (uid, s, d = {}) => kvSet(`st:${uid}`, { s, d }, 7200);
const fint = t => { const v = Number(String(t || '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).trim()); return Number.isInteger(v) ? v : null; };
const fnum = t => { const v = Number(String(t || '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[,٬]/g, '').trim()); return Number.isFinite(v) && String(t).trim() !== '' ? v : null; };
const CANCEL = () => K([B('❌ انصراف', 'order:new', 'danger')]);
async function ensureOn(c) { if ((await F('stars_enabled')) && (await loggedIn())) return true; await answer(c.q, 'آگهی‌های استارز فعلاً غیرفعال است.', true); return false; }
async function info(c) {
  if (!(await ensureOn(c))) return; await answer(c.q);
  return show(c, P('⭐ دونیت استارز', '<b>📋 شرایط و قوانین</b>', '• شما آگهی ثبت می‌کنید؛ کاربران ربات روی پست کانال شما به‌دلخواه ⭐ می‌دهند و از موجودی آگهی 💎 می‌گیرند.', '• کانال باید یوزرنیم عمومی داشته باشد و ربات هم ادمین آن باشد.',
    `• تعداد ⭐ و پاداش هر ⭐ را خودتان تعیین می‌کنید (حداقل پاداش هر ⭐: <b>${money(await Sf('stars_min_reward'))}💎</b>).`, '• هزینه موقع ثبت از 💎 شما کم می‌شود؛ باقی‌ماندهٔ آگهی ناتمام طبق قانون ربات برمی‌گردد.', '• ربات با اکانت خودش می‌بیند چه کسی ⭐ داده؛ دونیت‌های «ناشناس» دیده نمی‌شوند.'),
    K([B('✅ ادامه و ثبت آگهی', 'star:new', 'success')], [B('🔙 بازگشت', 'order:new', 'danger')]));
}
async function newAd(c) {
  if (!(await ensureOn(c))) return; await stSet(c.uid, 'star_link'); await answer(c.q); const un = (await C.me()).username;
  return show(c, P('⭐ ثبت آگهی دونیت استارز', 'لینک مستقیم یک <b>پست کانالتان</b> را بفرستید؛ مثل <code>https://t.me/channelname/123</code>', { hint: '⚠️ ربات باید ادمین کانال باشد و شما هم ادمین کانال باشید. فقط کانال، نه گروه.' }),
    K([B('➕ افزودن ربات به کانال', null, 'success', `https://t.me/${un}?startchannel=true&admin=invite_users+post_messages`)], [B('❌ انصراف', 'order:new', 'danger')]));
}
async function prepare(uid, linkText) {
  const tg_ = reactionTarget(linkText); if (!tg_) return ['❌ لینک معتبر نیست. نمونه: https://t.me/channelname/123 یا https://t.me/c/123456/789'];
  const ch = await tg('getChat', { chat_id: tg_[0] }); if (!ch.ok) return ['❌ کانال پیدا نشد. اگر خصوصی است ابتدا ربات را در آن ادمین کنید.'];
  if (ch.r.type !== 'channel') return ['❌ آگهی استارز فقط برای پست‌های «کانال» ممکن است.'];
  if (!ch.r.username) return ['❌ برای بررسی دونیت با اکانت، کانال باید <b>یوزرنیم عمومی</b> داشته باشد.'];
  const t = C.chatInfo(ch.r); if (await C.isBlockedChat(t.id)) return ['🚫 این کانال توسط مدیریت مسدود شده است.'];
  if (!(await C.userIsChatAdmin(t.id, uid))) return ['❌ شما ادمین این کانال نیستید؛ فقط ادمین کانال می‌تواند آگهی استارز ثبت کند.'];
  const [ok, why] = await C.botAdminState(t.id); if (!ok) return [`❌ ${why}\nربات را ادمین کانال کنید و دوباره لینک را بفرستید.`];
  return [null, { t, msg: tg_[1], link: String(linkText).trim() }];
}
export async function starText_(c, m) { // ورودی‌های متنی FSM؛ true اگر مصرف شد
  const s = await st(c.uid), text = (m.text || '').trim(); if (!s?.s?.startsWith('star_')) return false;
  if (s.s === 'star_link') { const [err, d] = await prepare(c.uid, text); if (err) return send(c.chat, err, CANCEL()); await stSet(c.uid, 'star_qty', d); const mn = Math.round(await Sf('stars_min_qty')), mx = Math.round(await Sf('stars_max_qty'));
    return send(c.chat, P('🔢 تعداد استارز', `📣 کانال: <b>${esc(d.t.title)}</b>`, `💎 موجودی شما: <b>${money(await C.bal(c.uid))}💎</b>`, `حداقل: <b>${mn}</b> | حداکثر: <b>${mx}</b>`, { hint: 'چند ⭐ می‌خواهید روی این پست بگیرید؟ (عدد)' }), CANCEL()); }
  if (s.s === 'star_qty') { const q = fint(text), mn = Math.round(await Sf('stars_min_qty')), mx = Math.round(await Sf('stars_max_qty')); if (q === null || q < mn || q > mx) return send(c.chat, `❌ تعداد باید عدد صحیح بین ${mn} و ${mx} باشد.`);
    await stSet(c.uid, 'star_price', { ...s.d, qty: q }); const mr = await Sf('stars_min_reward'); return send(c.chat, P('💎 پاداش هر ⭐', `حداقل مجاز: <b>${money(mr)}💎</b> برای هر ⭐`, await C.cancelNotice() || null, { hint: 'هر کاربر برای هر ⭐ چند 💎 بگیرد؟' }), CANCEL()); }
  if (s.s === 'star_price') { const p = fnum(text), mr = await Sf('stars_min_reward'); if (p === null || p < mr - 1e-9 || p > 100000) return send(c.chat, `❌ پاداش هر ⭐ باید حداقل ${money(mr)}💎 باشد.`);
    await stSet(c.uid, 'star_desc', { ...s.d, price: p }); return send(c.chat, P('📝 توضیحات', { hint: 'توضیح کوتاه بنویسید یا «-» بفرستید.' }), CANCEL()); }
  if (s.s === 'star_desc') { const d = { ...s.d, desc: text === '-' ? '' : text.slice(0, 200) }; await stSet(c.uid, 'star_confirm', d); const total = Math.round(d.qty * d.price * 1e6) / 1e6, have = await C.bal(c.uid), enough = have + 1e-9 >= total;
    return send(c.chat, P('🧾 تأیید آگهی استارز', `📣 کانال: <b>${esc(d.t.title)}</b>`, `📎 پست: ${esc(d.link)}`, `⭐ تعداد: <b>${d.qty}</b>`, `💎 پاداش هر ⭐: <b>${money(d.price)}💎</b>`, `🧾 هزینهٔ کل: <b>${money(total)}💎</b>`, `💎 موجودی شما: <b>${money(have)}💎</b>`, ...(d.desc ? [`📝 ${esc(d.desc)}`] : []),
      '⚠️ ⭐هایی که از قبل روی پست هست هم حساب می‌شود؛ بهتر است پست تازه باشد.', await C.cancelNotice(), { hint: enough ? 'با تأیید، هزینه از موجودی کم می‌شود.' : `❌ موجودی کافی نیست؛ ${money(total - have)}💎 کم دارید.` }), enough ? K([B('🟢 تأیید و انتشار', 'star:ok', 'success'), B('🔴 لغو', 'home', 'danger')]) : CANCEL()); }
  return false;
}
async function confirm(c) {
  const s = await st(c.uid); if (s?.s !== 'star_confirm') { await answer(c.q, 'جلسه منقضی شده؛ از اول شروع کنید.', true); return; }
  const d = s.d; if (await C.isBlockedChat(d.t.id)) return answer(c.q, '🚫 این کانال مسدود شده است.', true);
  const [ok, why] = await C.botAdminState(d.t.id); if (!ok) return answer(c.q, '❌ ' + why, true);
  const aid = await createStarAd(c.uid, d.t, d.msg, d.link, d.desc, d.qty, d.price, 0); if (!aid) return answer(c.q, '❌ موجودی کافی نیست.', true);
  await kvDel(`st:${c.uid}`); const posted = await postStarReceipt(aid); await C.audit(c.uid, 'star_ad_create', `${aid}:${d.t.id}/${d.msg} ${d.qty}x${d.price}`);
  await answer(c.q, '✅ آگهی منتشر شد'); await show(c, P('✅ آگهی استارز ثبت شد', `شمارهٔ آگهی: <b>#${aid}</b>`, `🧾 ${money(d.qty * d.price)}💎 از موجودی کسر شد`, posted ? '📢 در کانال آگهی‌ها منتشر شد' : '⚠️ کانال آگهی‌ها تنظیم نشده؛ آگهی فقط در بخش «⭐ آگهی‌های استارز» ربات دیده می‌شود.'), K([B('⭐ مشاهدهٔ آگهی', `star:mview:${aid}`)], [C.HOME()]));
  await C.announceLevel(c.uid);
}
async function list(c, page) {
  if (!(await ensureOn(c))) return; await answer(c.q); const PP = 5, uid = c.uid;
  const cond = "a.status='open' AND a.owner_id!=:u AND a.id NOT IN (SELECT ad_id FROM star_claims WHERE user_id=:u AND status='paid')";
  const tot = Number((await get(`SELECT COUNT(*) AS n FROM star_ads a WHERE ${cond}`, { u: uid })).n), rows = await all(`SELECT * FROM star_ads a WHERE ${cond} ORDER BY a.id DESC LIMIT :l OFFSET :o`, { u: uid, l: PP, o: page * PP });
  const nav = [page > 0 ? B('◀️', `star:list:${page - 1}`) : null, (page + 1) * PP < tot ? B('▶️', `star:list:${page + 1}`) : null].filter(Boolean);
  return show(c, P(`⭐ آگهی‌های استارز (${tot})`, rows.length ? 'روی آگهی بزنید، بعد «ثبت دونیت» و روی پست ⭐ بدهید تا 💎 بگیرید.' : 'فعلاً آگهی باز نیست.'), K(...rows.map(a => [B(`⭐ #${a.id} · ${a.claimed}/${a.stars} · ${money(a.reward)}💎/⭐ · ${a.chat_title.slice(0, 14)}`, `star:open:${a.id}`)]), ...(nav.length ? [nav] : []), [B('🔙 بازگشت', 'free:menu', 'danger')]));
}
async function openAd(c, aid) {
  const a = await starRow(aid); if (!a) return answer(c.q, 'آگهی پیدا نشد.', true); await answer(c.q);
  const my = await get('SELECT * FROM star_claims WHERE k=:k', { k: `${aid}:${c.uid}` }), note = my?.status === 'paid' ? `
✅ پاداش شما: ${my.paid_stars}⭐` : '';
  const k = (await starKb(a, true)) || K([B('🔙 بازگشت', 'star:list:0', 'danger')]); k.inline_keyboard.push([B('🔙 فهرست', 'star:list:0', 'danger')]); return show(c, starText(a) + note, k);
}
const CHK = {
  noacct: '⚠️ اکانت ربات وصل نیست؛ فعلاً بررسی ممکن نیست. به مدیر ربات خبر بدهید.', private: '⚠️ کانال این آگهی یوزرنیم عمومی ندارد و بررسی ممکن نیست.', retry: '⏳ خواندن اطلاعات پست الان نشد؛ چند دقیقهٔ دیگر دوباره بزنید.',
  none: '⭐ هنوز دونیتی از شما روی این پست نمی‌بینم. اگر «نام من مخفی بماند» روشن بوده، ربات شما را نمی‌بیند؛ آن را خاموش کنید، دوباره ⭐ بدهید (یا بررسی را چند دقیقه بعد بزنید).',
  closed: '⛔ این آگهی بسته شده است.', own: 'این آگهی خودتان است.', no_ad: 'آگهی پیدا نشد.'
};
async function check(c, aid) {
  if (!(await ensureOn(c))) return; if (!(await C.user(c.uid))) await C.upsert(c.q.from); const r = await starCheckPay(aid, c.uid);
  if (r.code === 'already') return answer(c.q, `✅ پاداش ${r.paid_stars}⭐ قبلاً به شما داده شده.`, true);
  if (r.code !== 'paid') return answer(c.q, CHK[r.code] || 'خطا', true);
  await answer(c.q, `🎉 +${money(r.amount)}💎`);
  await send(c.chat, P('✅ پاداش دونیت', `⭐ ${r.give} استارز برای «${esc(r.ad.chat_title)}» تأیید شد.`, `💎 <b>+${money(r.amount)}💎</b>${r.bonus > 0 ? ` (+${money(r.bonus)}💎 بونوس سطح)` : ''}`), K([C.HOME()]));
  await C.announceLevel(c.uid);
}
async function mine(c) {
  await answer(c.q); const rows = await all('SELECT * FROM star_ads WHERE owner_id=:u ORDER BY id DESC LIMIT 15', { u: c.uid }), ic = { open: '🟢', done: '✅', cancelled: '⛔' };
  if (!rows.length) return show(c, P('⭐ آگهی‌های استارز من', 'هنوز آگهی استارزی ثبت نکرده‌اید.'), K([B('⭐ ثبت آگهی استارز', 'star:new', 'success')], [B('🔙 بازگشت', 'order:mine', 'danger')]));
  return show(c, P('⭐ آگهی‌های استارز من', 'یکی را برای جزئیات بزنید.'), K(...rows.map(a => [B(`${ic[a.status] || '•'} #${a.id} · ${a.claimed}/${a.stars}⭐ · ${a.chat_title.slice(0, 14)}`, `star:mview:${a.id}`)]), [B('⭐ ثبت آگهی جدید', 'star:new', 'success')], [B('🔙 بازگشت', 'order:mine', 'danger')]));
}
async function mview(c, aid) {
  const a = await starRow(aid); if (!a || (a.owner_id !== c.uid && !(await C.isAdmin(c.uid)))) return answer(c.q, 'آگهی پیدا نشد.', true); await answer(c.q);
  const rows = []; if (a.status === 'open') rows.push([B('❌ لغو و بازگشت وجه', `star:cancel:${aid}`, 'danger')]); rows.push([B('🔙 بازگشت', a.owner_id === c.uid ? 'star:mine' : 'admin:orders', 'danger')]);
  return show(c, starText(a), K(...rows));
}
export async function starCb(c) {
  const d = c.q.data; if (!d.startsWith('star:')) return false; const [, act, arg] = d.split(':'), id = Number(arg);
  if (act === 'info') await info(c); else if (act === 'new') await newAd(c); else if (act === 'ok') await confirm(c); else if (act === 'list') await list(c, Number(arg) || 0); else if (act === 'open') await openAd(c, id);
  else if (act === 'chk') await check(c, id); else if (act === 'mine') await mine(c); else if (act === 'mview') await mview(c, id);
  else if (act === 'cancel') { await answer(c.q); await show(c, P('❌ لغو آگهی', `آگهی استارز #${id} لغو شود؟`, await C.cancelNotice()), K([B('🟢 بله، لغو شود', `star:cancelok:${id}`, 'danger'), B('🔙 نه', `star:mview:${id}`)])); }
  else if (act === 'cancelok') { const a = await starRow(id); if (!a || (a.owner_id !== c.uid && !(await C.isAdmin(c.uid)))) return answer(c.q, 'آگهی پیدا نشد.', true); const r = await cancelStarAd(id, a.owner_id === c.uid ? 'user_cancel' : 'admin_cancel', '', await C.cancelRefundOk(c.uid, a.owner_id)); await answer(c.q, r === null ? 'قبلاً بسته شده.' : 'لغو شد'); await mine(c); }
  else return false; return true;
}
