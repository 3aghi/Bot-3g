// هستهٔ استارز گیر: کاربر، امتیاز (ledger)، رفرال، محصول/سکه، سفارش، تحویل، اسپانسر، دروازه‌ها.
import { all, get, run, now, esc, btn, kb, send, tg, getS, putS, ownerId, kvGet, kvSet, kvDel, botUsername, LINE } from './kit.js';
export { all, get, run, now, esc, btn, kb, send, tg, getS, putS, ownerId, kvGet, kvSet, kvDel, botUsername, LINE };

export const DEF = {
  gate_captcha: '1', gate_join: '1', gate_phone: '0', phone_iran_only: '0', gate_premium: '0', gate_gift: '0', gate_nft: '0', gate_level: '0', min_level: '1', auto_verify: '1',
  reward_general: '1', reward_gift: '2', reward_nft: '5', reward_level: '3', fee_premium: '0', fee_gift: '0', fee_nft: '25', fee_ultra: '0',
  delivery_premium: 'manual', delivery_gift: 'manual', delivery_nft: 'manual', shop_premium: '1', shop_gift: '1', shop_nft: '1', shop_ultra: '1',
  orders_channel: '', ultra_link: '', ultra_start_once: '0', public_owner_prefix: '', business_connection_id: '', leaderboard_on: '1', welcome_text: '', rules_text: ''
};
export const CATEGORIES = [['premium', '⭐ Premium'], ['gift', '🎁 گیفت استارزی'], ['nft', '💎 گیفت NFT'], ['ultra', '🪙 ارز Ultra']];
export const CAT_LABEL = Object.fromEntries(CATEGORIES);
export const STATUS = { pending: '⏳ در انتظار بررسی', paid_manual: '✅ دستی پرداخت شد', paid_auto: '✅ اتوماتیک پرداخت شد', rejected: '❌ رد شد؛ امتیاز برگشت' };
export const ST = { pending: '⏳ در انتظار پرداخت/تحویل', auto: '✅ اتوماتیک پرداخت شد', manual: '✅ دستی پرداخت شد', autofail: '⚠️ تحویل خودکار ناموفق؛ در انتظار پرداخت دستی', rejected: '❌ رد شد؛ امتیاز برگشت' };
export const PREMIUM_STARS = { 3: 1000, 6: 1500, 12: 2500 };
export const S = async k => { const v = await getS(k, null); return v === null ? (DEF[k] ?? '') : v; };
export const on = async k => (await S(k)) === '1';
export const iv = async (k, d = 0) => { const n = Number(await S(k)); return Number.isFinite(n) ? Math.trunc(n) : d; };
export const toggle = async k => { const v = (await on(k)) ? '0' : '1'; await putS(k, v); return v === '1'; };
export const isOwner = uid => !!ownerId() && uid === ownerId();
export const fa = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
export const fd = n => fa(Number(n).toLocaleString('en-US').replace(/,/g, '٬'));
export const stars = n => `${fd(n)} 𝐒𝐓𝐀𝐑𝐒`;
export const mention = (id, name, un) => un ? `<a href="https://t.me/${esc(un)}">${esc(name || un)}</a>` : `<a href="tg://user?id=${id}">${esc(name || id)}</a>`;
export const audit = (actor, action, target = '', details = '') => run('INSERT INTO audit_log(actor_id,action,target,details,created_at) VALUES(:a,:b,:t,:d,:n)', { a: actor, b: action, t: String(target), d: String(details).slice(0, 300), n: now() });
export const fmtDec = x => { const n = Number(Number(x).toFixed(8)); return String(n); };

// ── کاربران ──
export async function upsertUser(u) {
  const t = now(), ex = await get('SELECT 1 AS x FROM users WHERE user_id=:i', { i: u.id });
  await run('INSERT INTO users(user_id,username,full_name,is_premium,created_at,last_seen) VALUES(:i,:u,:n,:p,:t,:t) ON CONFLICT(user_id) DO UPDATE SET username=:u,full_name=:n,is_premium=:p,last_seen=:t,blocked_bot=0',
    { i: u.id, u: u.username || '', n: [u.first_name, u.last_name].filter(Boolean).join(' ').slice(0, 60), p: u.is_premium ? 1 : 0, t });
  return !ex;
}
export const user = id => get('SELECT * FROM users WHERE user_id=:i', { i: id });
export async function findUser(text) { const t = String(text || '').trim().replace(/^@/, ''); return /^\d+$/.test(t) ? user(Number(t)) : get('SELECT * FROM users WHERE lower(username)=lower(:u)', { u: t }); }
const FIELDS = ['captcha_ok', 'ip_blocked', 'ultra_ok', 'verified_gift', 'verified_nft', 'telegram_level', 'risk_score', 'banned', 'blocked_bot'];
export async function setField(uid, f, v) { if (!FIELDS.includes(f)) return false; await run(`UPDATE users SET ${f}=:v WHERE user_id=:i`, { v, i: uid }); return true; }
export const balance = async uid => Number((await get('SELECT points FROM users WHERE user_id=:i', { i: uid }))?.points || 0);

// ── امتیاز: همیشه ledger با reference یکتا + به‌روزرسانی اتمیک ──
export async function credit(uid, amount, reason, reference) {
  if (amount <= 0) return false;
  if (!(await all('INSERT OR IGNORE INTO ledger(user_id,delta,reason,reference,created_at) VALUES(:u,:d,:r,:f,:t) RETURNING id', { u: uid, d: amount, r: reason, f: reference, t: now() })).length) return false;
  await run('UPDATE users SET points=points+:a WHERE user_id=:u', { a: amount, u: uid }); return true;
}
async function debit(uid, amount, reason, reference) {
  if (!(await all('UPDATE users SET points=points-:a WHERE user_id=:u AND points>=:a AND banned=0 RETURNING user_id', { a: amount, u: uid })).length) return false;
  if (!(await all('INSERT OR IGNORE INTO ledger(user_id,delta,reason,reference,created_at) VALUES(:u,:d,:r,:f,:t) RETURNING id', { u: uid, d: -amount, r: reason, f: reference, t: now() })).length) { await run('UPDATE users SET points=points+:a WHERE user_id=:u', { a: amount, u: uid }); return false; }
  return true;
}
export async function adjust(uid, delta, reason, ref) {
  const u = await user(uid); if (!u) return null; if (delta < 0) delta = -Math.min(-delta, u.points); if (!delta) return 0;
  if (delta > 0) return (await credit(uid, delta, reason, ref)) ? delta : 0;
  return (await debit(uid, -delta, reason, ref)) ? delta : 0;
}
export const history = (uid, n = 10) => all('SELECT delta,reason FROM ledger WHERE user_id=:u ORDER BY id DESC LIMIT :n', { u: uid, n });

// ── رفرال ──
export async function recordReferral(referrer, invited) {
  if (referrer === invited || !(await user(referrer))) return false;
  return (await all("INSERT OR IGNORE INTO referrals(referrer_id,invited_id,status,created_at) VALUES(:r,:i,'pending',:t) RETURNING id", { r: referrer, i: invited, t: now() })).length === 1;
}
export const getReferral = invited => get("SELECT * FROM referrals WHERE invited_id=:i AND status='pending'", { i: invited });
export async function onHold(r) { const x = await get('SELECT MAX(risk_score) AS s, MAX(banned) AS b FROM users WHERE user_id IN (:a,:b)', { a: r.referrer_id, b: r.invited_id }); return !!(x && (Number(x.s) > 0 || Number(x.b) > 0)); }
export async function referralReward(r) {
  const f = await user(r.invited_id), g = await iv('reward_general', 1); if (!f) return g; const o = [g];
  if (f.verified_gift) o.push(await iv('reward_gift', 2)); if (f.verified_nft) o.push(await iv('reward_nft', 5));
  if (f.telegram_level > 0 && f.telegram_level >= await iv('min_level', 1)) o.push(await iv('reward_level', 3)); return Math.max(...o);
}
export async function completeReferral(invited, reward) {
  if (reward < 0) return null; const r = await getReferral(invited); if (!r || await onHold(r)) return null;
  if (!(await all("UPDATE referrals SET status='qualified',reward=:w WHERE id=:i AND status='pending' RETURNING id", { w: reward, i: r.id })).length) return null;
  if (reward) await credit(r.referrer_id, reward, 'referral_reward', `referral:${r.invited_id}`); return r;
}
export async function referralCounts(uid) { const r = await get("SELECT SUM(status='qualified') AS q, SUM(status='pending') AS p, COALESCE(SUM(CASE WHEN status='qualified' THEN reward END),0) AS s FROM referrals WHERE referrer_id=:u", { u: uid }); return [Number(r.q || 0), Number(r.p || 0), Number(r.s || 0)]; }
export const leaderboard = n => all("SELECT r.referrer_id AS uid, COUNT(*) AS n, u.full_name FROM referrals r JOIN users u ON u.user_id=r.referrer_id WHERE r.status='qualified' AND u.banned=0 GROUP BY r.referrer_id ORDER BY n DESC, MAX(r.id) ASC LIMIT :n", { n });
export const pendingInvitees = uid => all("SELECT invited_id FROM referrals WHERE referrer_id=:u AND status='pending'", { u: uid }).then(r => r.map(x => x.invited_id));

// ── محصول / سکه ──
export const meta = p => { try { const m = JSON.parse(p?.metadata || '{}'); return m && typeof m === 'object' ? m : {}; } catch { return {}; } };
export const product = id => get('SELECT * FROM products WHERE id=:i', { i: id });
export async function addProduct(kind, name, price, desc = '', md = {}) { return (await all('INSERT INTO products(kind,name,price,description,created_at,metadata) VALUES(:k,:n,:p,:d,:t,:m) RETURNING id', { k: kind, n: String(name).slice(0, 80), p: Math.trunc(price), d: String(desc).slice(0, 300), t: now(), m: JSON.stringify(md) }))[0].id; }
const NOULTRA = "kind NOT LIKE 'ultra\\_%' ESCAPE '\\'";
export const products = (kind, activeOnly = true, limit = 6, off = 0) => all(`SELECT * FROM products WHERE ${NOULTRA}${activeOnly ? ' AND active=1' : ''}${kind ? ' AND kind=:k' : ''} ORDER BY id DESC LIMIT :l OFFSET :o`, { ...(kind ? { k: kind } : {}), l: limit, o: off });
export const countProducts = async (kind, activeOnly = true) => Number((await get(`SELECT COUNT(*) AS n FROM products WHERE ${NOULTRA}${activeOnly ? ' AND active=1' : ''}${kind ? ' AND kind=:k' : ''}`, kind ? { k: kind } : {})).n);
export async function deleteProduct(pid) { if (await get('SELECT 1 AS x FROM orders WHERE product_id=:i LIMIT 1', { i: pid })) { await run('UPDATE products SET active=0 WHERE id=:i', { i: pid }); return 'hidden'; } await run('DELETE FROM products WHERE id=:i', { i: pid }); return 'deleted'; }
export const coins = (activeOnly = false) => all(`SELECT * FROM coins${activeOnly ? ' WHERE active=1 AND CAST(rate AS REAL)>0' : ''} ORDER BY rowid`);
export const coin = code => get('SELECT * FROM coins WHERE code=:c', { c: code });
export async function ensureCoins() { for (const [c, t] of [['dogs', 'Dogs'], ['cats', 'Cats'], ['ton', 'Ton']]) await run("INSERT OR IGNORE INTO coins(code,title,rate,min_points,active) VALUES(:c,:t,'0',1,1)", { c, t }); }
export async function coinAnchor(code) {
  const c = await coin(code); if (!c) return null; if (c.product_id && await product(c.product_id)) return c.product_id;
  const id = await addProduct(`ultra_${code}`, `Ultra ${c.title}`, 1); await run('UPDATE coins SET product_id=:p WHERE code=:c', { p: id, c: code }); return id;
}

// ── سفارش ──
export const fee = async cat => Math.max(0, await iv('fee_' + cat, 0));
export const catOf = kind => kind.startsWith('ultra_') ? 'ultra' : ['premium', 'gift', 'nft'].includes(kind) ? kind : 'gift';
export const totalOf = async p => p.price + await fee(catOf(p.kind));
export const getOrder = id => get('SELECT * FROM orders WHERE id=:i', { i: id });
/** کسر اتمیک + ثبت سفارش. null = نشد (کلید تکراری/موجودی/محصول). */
export async function createOrder(uid, p, key, name, cost) {
  cost = Math.trunc(cost ?? p.price); name = name || p.name;
  const row = await all('INSERT OR IGNORE INTO orders(user_id,product_id,product_name,cost,created_at,request_key) VALUES(:u,:p,:n,:c,:t,:k) RETURNING id', { u: uid, p: p.id, n: name, c: cost, t: now(), k: key });
  if (!row.length) return null; const oid = row[0].id, undo = () => run('DELETE FROM orders WHERE id=:i', { i: oid });
  const pr = await product(p.id); if (!pr || !pr.active) { await undo(); return null; }
  const single = !!meta(pr).single;
  if (single && !(await all('UPDATE products SET active=0 WHERE id=:i AND active=1 RETURNING id', { i: p.id })).length) { await undo(); return null; }
  if (!(await debit(uid, cost, 'order', `order:${oid}`))) { await undo(); if (single) await run('UPDATE products SET active=1 WHERE id=:i', { i: p.id }); return null; }
  return oid;
}
export async function finishOrder(oid, status, actor, note = '') {
  const r = await all("UPDATE orders SET status=:s,finished_at=:t,finished_by=:a,note=:n WHERE id=:i AND status='pending' RETURNING *", { s: status, t: now(), a: actor, n: note, i: oid }); return r[0] || null;
}
export async function rejectOrder(oid, reason, actor) {
  const o = await finishOrder(oid, 'rejected', actor, reason); if (!o) return null;
  await credit(o.user_id, o.cost, 'order_refund', `refund:${oid}`); const p = await product(o.product_id);
  if (p && meta(p).single) await run('UPDATE products SET active=1 WHERE id=:i', { i: p.id }); return o;
}

// ── نوتیفای ──
export const ownerPrefix = async () => { const c = (await S('public_owner_prefix')).trim(); if (c) return c; const u = await botUsername(); return u ? `این پیام از طرف مالک معتبر ربات @${u} است.` : 'این پیام از طرف مالک معتبر ربات است.'; };
export const notifyUser = async (uid, text, markup) => send(uid, `🛡 <i>${esc(await ownerPrefix())}</i>\n\n${text}`, markup);
export const notifyOwner = (text, markup) => ownerId() ? send(ownerId(), text, markup) : null;

// ── تحویل خودکار (فقط متدهای رسمی Bot API) ──
export async function deliver(uid, product, prefix, bizId) {
  const md = meta(product), note = String(prefix || '').slice(0, 128);
  if (product.kind === 'gift') { const g = String(md.gift_id || '').trim(); if (!g) return [false, 'شناسهٔ گیفت (gift_id) ثبت نشده؛ محصول را از «کاتالوگ تلگرام» بساز.']; const r = await tg('sendGift', { user_id: uid, gift_id: g, ...(note ? { text: note } : {}) }); return r.ok ? [true, 'گیفت با sendGift ارسال شد.'] : [false, 'تلگرام خطا داد: ' + r.err]; }
  if (product.kind === 'premium') { const m = Number(md.month_count || 0); if (!PREMIUM_STARS[m]) return [false, 'مدت Premium (۳، ۶ یا ۱۲ ماه) ثبت نشده.']; const r = await tg('giftPremiumSubscription', { user_id: uid, month_count: m, star_count: Number(md.star_count) || PREMIUM_STARS[m], ...(note ? { text: note } : {}) }); return r.ok ? [true, 'Premium ارسال شد.'] : [false, 'تلگرام خطا داد: ' + r.err]; }
  if (product.kind === 'nft') { const conn = String(md.business_connection_id || bizId || '').trim(), owned = String(md.owned_gift_id || '').trim(); if (!conn) return [false, 'حساب Business به ربات وصل نیست.']; if (!owned) return [false, 'NFT به گیفتی از حساب Business متصل نشده (owned_gift_id).']; const r = await tg('transferGift', { business_connection_id: conn, owned_gift_id: owned, new_owner_chat_id: uid, ...(/^\d+$/.test(String(md.star_count ?? '')) ? { star_count: Number(md.star_count) } : {}) }); return r.ok ? [true, 'NFT با transferGift منتقل شد.'] : [false, 'تلگرام خطا داد: ' + r.err]; }
  return [false, 'برای این نوع محصول تحویل خودکار نیست.'];
}

// ── دروازه‌های ورود ──
export async function refreshFlags(uid) {
  if (!(await on('auto_verify'))) return; let level = null, gift = null, nft = null;
  const c = await tg('getChat', { chat_id: uid }); if (c.ok && c.r?.rating && 'level' in c.r.rating) level = Number(c.r.rating.level || 0);
  const g = await tg('getUserGifts', { user_id: uid, limit: 1 }); if (g.ok) gift = !!(g.r?.total_count || g.r?.gifts?.length);
  if (gift) { const n = await tg('getUserGifts', { user_id: uid, exclude_unlimited: true, exclude_limited_upgradable: true, exclude_limited_non_upgradable: true, limit: 1 }); if (n.ok) nft = !!(n.r?.total_count || n.r?.gifts?.length); }
  if (gift) await run('UPDATE users SET verified_gift=1 WHERE user_id=:i', { i: uid }); if (nft) await run('UPDATE users SET verified_nft=1 WHERE user_id=:i', { i: uid });
  if (level !== null) await run('UPDATE users SET telegram_level=:l WHERE user_id=:i AND telegram_level<:l', { l: level, i: uid });
}
export const joinChannels = () => all('SELECT * FROM join_channels ORDER BY id');
export const activeCampaigns = () => all("SELECT * FROM sponsor_campaigns WHERE status='active' ORDER BY id");
const joinUrl = c => c.invite_link || (c.username ? `https://t.me/${c.username}` : '');
export async function missingChannels() {
  const need = []; if (await on('gate_join')) for (const c of await joinChannels()) need.push([c.chat_id, c.title || 'کانال', joinUrl(c)]);
  for (const c of await activeCampaigns()) need.push([c.chat_id, `کانال اسپانسر #${c.sponsor_id}`, c.invite_link || '']);
  return need;
}
export async function checkJoined(uid, need) {
  const out = [];
  for (const [id, title, url] of need) {
    const r = await tg('getChatMember', { chat_id: /^-?\d+$/.test(String(id)) ? Number(id) : id, user_id: uid });
    if (r.ok) { const s = r.r.status; if (!(['member', 'administrator', 'creator'].includes(s) || (s === 'restricted' && r.r.is_member))) out.push([title, url]); }
    else if (/participant_id_invalid|user not found/i.test(r.err)) out.push([title, url]);
    else if ((await kvGet('warn:' + id)) === null) { await kvSet('warn:' + id, 1, 3600); await notifyOwner(`⚠️ ربات نمی‌تواند عضویت را در «${esc(title)}» بخواند؛ ربات را ادمین آن کانال کنید.`); }
  }
  return out;
}
export const phoneAllowed = async ph => { if (!(await on('phone_iran_only'))) return true; let d = String(ph).replace(/\D/g, ''); if (d.startsWith('00')) d = d.slice(2); return d.startsWith('98'); };
export async function setPhone(uid, phone) {
  const norm = v => { let d = String(v || '').replace(/\D/g, ''); return d.startsWith('00') ? d.slice(2) : d; }, n = norm(phone);
  const dup = n ? (await all('SELECT user_id,phone FROM users WHERE phone_verified=1 AND user_id<>:u', { u: uid })).filter(r => norm(r.phone) === n).map(r => r.user_id) : [];
  await run('UPDATE users SET phone=:p,phone_verified=1 WHERE user_id=:u', { p: phone, u: uid }); if (dup.length) await run('UPDATE users SET risk_score=1 WHERE user_id=:u', { u: uid }); return dup;
}

// ── اسپانسر ──
export const sponsor = id => get('SELECT * FROM sponsors WHERE id=:i', { i: id });
export async function approveSponsor(sid) {
  const sp = await sponsor(sid); if (!sp || sp.status !== 'pending') return [false, 'درخواست پیدا نشد یا قبلاً بررسی شده.'];
  const ref = sp.channel_link.startsWith('id:') ? Number(sp.channel_link.slice(3)) : sp.channel_link; if (!ref) return [false, 'آدرس کانال نامعتبر است.'];
  const ch = await tg('getChat', { chat_id: ref }); if (!ch.ok) return [false, 'چت پیدا نشد: ' + ch.err];
  const me = await tg('getMe', {}), m = await tg('getChatMember', { chat_id: ch.r.id, user_id: me.r?.id }); if (!m.ok || !['administrator', 'creator'].includes(m.r.status)) return [false, 'ربات در آن چت ادمین نیست.'];
  const inv = await tg('createChatInviteLink', { chat_id: ch.r.id, name: `sponsor ${sid}` }); if (!inv.ok) return [false, 'ساخت لینک دعوت ناموفق: ' + inv.err];
  const cnt = await tg('getChatMemberCount', { chat_id: ch.r.id });
  if (!(await all("UPDATE sponsors SET status='approved' WHERE id=:i AND status='pending' RETURNING id", { i: sid })).length) return [false, 'همزمان تغییر کرد.'];
  await run("INSERT INTO sponsor_campaigns(sponsor_id,chat_id,invite_link,start_count,target_count,status,created_at) VALUES(:s,:c,:l,:n,:t,'active',:a)", { s: sid, c: String(ch.r.id), l: inv.r?.invite_link || '', n: cnt.ok && Number.isInteger(cnt.r) ? cnt.r : 0, t: sp.target_members, a: now() });
  const pid = await addProduct(sp.gift_slug ? 'nft' : 'gift', `گیفت اسپانسر #${sid}`, sp.price, `لینک گیفت: ${sp.gift_link}`, sp.gift_slug ? { single: 1 } : {}); await run('UPDATE products SET active=0 WHERE id=:i', { i: pid }); await run('UPDATE sponsors SET product_id=:p WHERE id=:i', { p: pid, i: sid });
  await audit(ownerId(), 'sponsor_approved', sid, `product=${pid}`);
  await notifyUser(sp.user_id, `✅ درخواست اسپانسری #${sid} <b>تأیید شد</b>.\nگیفت را به حساب مالک بفرستید؛ به‌محض رسیدن در فروشگاه فعال می‌شود.\nکانال شما تا ${fd(sp.target_members)} عضو جدید در جوین اجباری می‌ماند.`, kb([btn('🎁 گیفت را فرستادم', `sp:sent:${sid}`, 'success')]));
  return [true, `درخواست #${sid} تأیید شد؛ محصول #${pid} تا رسیدن گیفت پنهان است.`];
}
export async function activateSponsor(sid, owned) {
  const sp = await sponsor(sid); if (!sp || sp.status !== 'approved' || !sp.product_id) return null; const p = await product(sp.product_id); if (!p) return null; const md = meta(p);
  if (owned) { md.owned_gift_id = owned; md.single = 1; await run("UPDATE products SET kind='nft' WHERE id=:i", { i: p.id }); }
  await run('UPDATE products SET metadata=:m,active=1 WHERE id=:i', { m: JSON.stringify(md), i: p.id }); await run('UPDATE sponsors SET gift_received=1 WHERE id=:i', { i: sid }); await audit(ownerId(), 'sponsor_activated', sid, `product=${p.id}`);
  await notifyUser(sp.user_id, `🎁 گیفت اسپانسری #${sid} دریافت شد و در فروشگاه فعال است. ممنون! 💙`); return p;
}
/** بدون chat_member: تعداد اعضا را به‌صورت تنبل می‌شماریم و کمپین تمام‌شده را برمی‌داریم. */
export async function sweepCampaigns() {
  for (const c of await activeCampaigns()) {
    const n = await tg('getChatMemberCount', { chat_id: Number(c.chat_id) }); if (!n.ok || n.r - c.start_count < c.target_count) continue;
    if (!(await all("UPDATE sponsor_campaigns SET status='done',finished_at=:t WHERE id=:i AND status='active' RETURNING id", { t: now(), i: c.id })).length) continue;
    const text = `🎯 کمپین اسپانسر #${c.sponsor_id} به هدف ${fd(c.target_count)} عضو رسید و از جوین اجباری خارج شد؛ گیفتش همچنان در فروشگاه است.`;
    await notifyOwner(text); const sp = await sponsor(c.sponsor_id); if (sp) await send(sp.user_id, '🎯 کانال شما به تعداد عضو درخواستی رسید و از جوین اجباری برداشته شد. ممنون! 💙'); const oc = await S('orders_channel'); if (oc) await send(/^-?\d+$/.test(oc) ? Number(oc) : oc, text);
  }
}
