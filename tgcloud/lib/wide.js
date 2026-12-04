// «ممبر گسترده» — منطق factory_wide.py: کمپین‌ها، شمارش ورود/خروج، درآمد سازندهٔ لینک و سفارش پولی.
// ورود با «نام» لینک دعوت شناخته می‌شود: w<کمپین>_<ربات>_<کاربر> و فقط لینک‌هایی که خود ربات کارخانه ساخته پذیرفته می‌شوند.
import { notice } from './notices.js';
import { api } from 'sdk';
import * as W from './wallet/core.js';
import { all, get, run, ret, epoch, nowIso } from './wallet/sql.js';
import { host } from './factory.js';
import { tell, esc, OWNER } from './mini/guard.js';

export const PACKS = [100, 500, 1000];
export const DEFAULTS = { 'wd:on': '0', 'wd:chat': '', 'wd:title': '', 'wd:url': '', 'wd:rate': '0.5', 'wd:hold': '24', 'wd:min_claim': '100',
  'wd:ord:ton:100': '0.1', 'wd:ord:ton:500': '0.45', 'wd:ord:ton:1000': '0.8', 'wd:ord:stars:100': '20', 'wd:ord:stars:500': '90', 'wd:ord:stars:1000': '170' };
export class WideError extends Error {}
const fail = m => { throw new WideError(m); };

export const S = k => W.setting(k, DEFAULTS[k] ?? '');
const num = async k => { const v = parseFloat(await S(k)); return Number.isFinite(v) && v >= 0 ? v : parseFloat(DEFAULTS[k]) || 0; };
export const rate = () => num('wd:rate');
export const hold = () => num('wd:hold');
export const unit = async () => Math.max(1, Math.trunc(await num('wd:min_claim')));
export const enabled = async () => (await S('wd:on')) === '1' && !!(await S('wd:chat'));
export const orderPrice = async (n, cur) => W.toUnits(cur, await S(`wd:ord:${cur}:${n}`)) || 0;

export const campaign = id => get('SELECT * FROM mk_wd_campaigns WHERE id=:i', { i: Number(id) });
export const activeCampaigns = () => all("SELECT * FROM mk_wd_campaigns WHERE status='active' ORDER BY (owner_uid=0), id LIMIT 100");
export const myCampaigns = uid => all('SELECT * FROM mk_wd_campaigns WHERE owner_uid=:u ORDER BY id DESC LIMIT 10', { u: Number(uid) });

/** کمپین بی‌پایان کانال اصلی؛ با تغییر کانال، قبلی بسته می‌شود. */
export async function mainCampaign() {
  const chat = await S('wd:chat');
  if (!chat) return null;
  const r = await get("SELECT * FROM mk_wd_campaigns WHERE owner_uid=0 AND status='active' ORDER BY id DESC LIMIT 1");
  if (r && String(r.chat_id) === String(chat)) return r;
  await run("UPDATE mk_wd_campaigns SET status='done' WHERE owner_uid=0 AND status='active'");
  const [row] = await ret('INSERT INTO mk_wd_campaigns(chat_id,title,url,created_at) VALUES(:c,:t,:u,:ca) RETURNING *',
    { c: String(chat), t: await S('wd:title'), u: await S('wd:url'), ca: nowIso() });
  return row;
}
/** سفارش پولی اول صف، وگرنه کانال اصلی. */
export const headCampaign = async () => (await get("SELECT * FROM mk_wd_campaigns WHERE status='active' AND owner_uid<>0 ORDER BY id LIMIT 1")) || mainCampaign();

/** فهرست کمپین‌ها برای ربات‌های رایگان روی میزبان. خطا فقط ثبت می‌شود (مگر strict). */
export async function syncHost(strict = false) {
  try {
    const h = host(); if (!h?.setWide) throw new Error('میزبان در دسترس نیست');
    const on = await enabled(), main = on ? await mainCampaign() : null;
    const queue = on ? await all("SELECT id,chat_id,title FROM mk_wd_campaigns WHERE status='active' AND owner_uid<>0 ORDER BY id LIMIT 20") : [];
    await h.setWide({ on, main: main && { id: main.id, chat_id: main.chat_id, title: main.title }, queue });
    return true;
  } catch (e) { console.error('wide sync failed', e?.message || e); await notice('error', 'ممبر گسترده', 'همگام‌سازی با میزبان ناموفق: ' + String(e?.message || e).slice(0, 150)); if (strict) throw e; return false; }
}

// ── دعوت ──
export async function canInvite(chatId) {
  try {
    const me = await api.getMe(), m = await api.getChatMember({ chat_id: chatId, user_id: me.id });
    if (m.status === 'creator' || (m.status === 'administrator' && m.can_invite_users)) return '';
  } catch (e) { return 'ربات کارخانه به این چت دسترسی ندارد.'; }
  return 'ربات کارخانه باید ادمین با دسترسی «دعوت کاربران» باشد.';
}
/** ورودی کاربر (@username، آیدی، لینک عمومی یا پیام فورواردشده) ← {id,title,url}. */
export async function resolveChat(message, text = '') {
  let ch = message?.forward_origin?.chat || message?.forward_origin?.sender_chat || message?.forward_from_chat;
  if (!ch) {
    const t = String(text || message?.text || '').trim().replace(/^(https?:\/\/)?t\.me\//i, '@').replace(/\/+$/, '');
    if (!/^@\w{4,32}$/.test(t) && !/^-?\d{5,16}$/.test(t)) fail('آیدی (@username)، آیدی عددی یا یک پیام فورواردشده از کانال بفرست.');
    try { ch = await api.getChat({ chat_id: t.startsWith('@') ? t : Number(t) }); } catch { fail('چنین کانال/گروهی پیدا نشد.'); }
  }
  if (!['channel', 'supergroup', 'group'].includes(ch.type)) fail('فقط کانال یا گروه.');
  return { id: ch.id, title: ch.title || '', url: ch.username ? `https://t.me/${ch.username}` : '' };
}
export async function personalLink(uid) {
  if (!(await enabled())) fail('گسترده فعلاً فعال نیست.');
  const k = await headCampaign(), key = `${k.id}:${Number(uid)}`;
  const old = await get('SELECT url FROM mk_wd_links WHERE key=:k', { k: key });
  if (old) return { url: old.url, campaign: k };
  const why = await canInvite(Number(k.chat_id));
  if (why) fail(why);
  const inv = await api.createChatInviteLink({ chat_id: Number(k.chat_id), name: `w${k.id}_0_${Number(uid)}` });
  await run('INSERT OR IGNORE INTO mk_wd_links(key,url) VALUES(:k,:u)', { k: key, u: inv.invite_link });
  return { url: inv.invite_link, campaign: k };
}

// ── شمارش ──
export async function recordJoin(chatId, joinerId, creatorUid, botId, campaignId) {
  const k = await campaign(campaignId);
  if (!k || k.status !== 'active' || String(k.chat_id) !== String(chatId) || Number(joinerId) === Number(creatorUid)) return false;
  const rows = await ret('INSERT OR IGNORE INTO mk_wd_joins(key,campaign_id,creator_uid,bot_id,joiner_id,joined_at) VALUES(:k,:c,:u,:b,:j,:t) RETURNING key',
    { k: `${k.id}:${Number(joinerId)}`, c: k.id, u: Number(creatorUid), b: Number(botId), j: Number(joinerId), t: epoch() }); // هر کاربر در هر کمپین یک‌بار
  if (!rows.length) return false;
  const [after] = await ret("UPDATE mk_wd_campaigns SET delivered=delivered+1, status=CASE WHEN target>0 AND delivered+1>=target THEN 'done' ELSE status END WHERE id=:i AND status='active' RETURNING status", { i: k.id });
  if (after?.status === 'done') {
    await tell(k.owner_uid, `✅ سفارش ممبر گسترده #${k.id} کامل شد (${k.target} ممبر برای ${esc(k.title)}).`);
    await syncHost();
  }
  return true;
}
export async function recordLeave(chatId, joinerId) {
  const rows = await all('SELECT j.key, j.campaign_id FROM mk_wd_joins j JOIN mk_wd_campaigns k ON k.id=j.campaign_id WHERE j.joiner_id=:j AND k.chat_id=:c AND j.left_at=0',
    { j: Number(joinerId), c: String(chatId) });
  for (const r of rows) {
    if (!(await ret('UPDATE mk_wd_joins SET left_at=:t WHERE key=:k AND left_at=0 RETURNING key', { t: epoch(), k: r.key })).length) continue;
    await run("UPDATE mk_wd_campaigns SET delivered=MAX(0,delivered-1) WHERE id=:i AND status='active'", { i: r.campaign_id });
  }
  return rows.length;
}
const inChat = m => ['member', 'administrator', 'creator'].includes(m?.status) || (m?.status === 'restricted' && m.is_member !== false);
export async function onChatMember(u) {
  const was = inChat(u?.old_chat_member), is = inChat(u?.new_chat_member), joiner = u?.new_chat_member?.user?.id;
  if (!joiner || was === is) return;
  if (!is) return void (await recordLeave(u.chat.id, joiner));
  const m = /^w(\d+)_(\d+)_(\d+)$/.exec(u.invite_link?.name || '');
  if (!m || u.invite_link.creator?.id !== (await api.getMe()).id) return;
  await recordJoin(u.chat.id, joiner, Number(m[3]), Number(m[2]), Number(m[1]));
}

// ── درآمد ──
export async function stats(uid) {
  const cut = epoch() - Math.trunc((await hold()) * 3600);
  const n = async cond => Number((await get(`SELECT COUNT(*) AS n FROM mk_wd_joins WHERE creator_uid=:u${cond}`, cond.includes(':cut') ? { u: Number(uid), cut } : { u: Number(uid) })).n);
  return { total: await n(''), active: await n(' AND left_at=0'), claimable: await n(' AND left_at=0 AND paid=0 AND joined_at<=:cut'), paid: await n(' AND paid=1') };
}
/** بزرگ‌ترین مضرب «حداقل» از ورودی‌های ماندگار ← TON. خروجی {members, units} */
export async function claim(uid) {
  uid = Number(uid);
  if (!uid) fail('نامعتبر');
  const step = await unit(), nano = Math.round((await rate()) * W.NANO), cut = epoch() - Math.trunc((await hold()) * 3600);
  const ready = (await stats(uid)).claimable, n = ready - (ready % step);
  if (n <= 0 || Math.trunc((n * nano) / 1000) <= 0) fail(`حداقل ${step} ممبر ماندگار لازم است (الان قابل برداشت: ${ready}).`);
  // علامت‌گذاری در یک دستور: لمس هم‌زمان همان ردیف‌ها را دوباره برنمی‌دارد
  const rows = await ret('UPDATE mk_wd_joins SET paid=1 WHERE key IN (SELECT key FROM mk_wd_joins WHERE creator_uid=:u AND left_at=0 AND paid=0 AND joined_at<=:cut ORDER BY joined_at,key LIMIT :n) AND paid=0 RETURNING key', { u: uid, cut, n });
  const amt = Math.trunc((rows.length * nano) / 1000);
  if (amt <= 0) fail('چیزی برای برداشت نیست.');
  try { await W.wideCredit(uid, 'ton', amt, 'wide', `${rows.length} ممبر گسترده`, 'wide_claim'); }
  catch (e) { for (const r of rows) await run('UPDATE mk_wd_joins SET paid=0 WHERE key=:k', { k: r.key }); throw e; }
  return { members: rows.length, units: amt };
}

// ── سفارش ──
async function userIsAdmin(chatId, uid) {
  try { return ['creator', 'administrator'].includes((await api.getChatMember({ chat_id: chatId, user_id: Number(uid) })).status); } catch { return false; }
}
export async function checkOrderChat(uid, info) {
  if (!(await userIsAdmin(info.id, uid))) fail('تو ادمین این کانال/گروه نیستی.');
  const why = await canInvite(info.id);
  if (why) fail(why);
}
/** expected: قیمتی که کاربر دیده؛ اگر عوض شده باشد پولی کم نمی‌شود. */
export async function createOrder(uid, info, n, cur, expected = null) {
  uid = Number(uid); n = Number(n);
  if (!(await enabled())) fail('گسترده فعلاً فعال نیست.');
  const price = PACKS.includes(n) && W.CURS.includes(cur) ? await orderPrice(n, cur) : 0;
  if (!price) fail('این بسته فعلاً موجود نیست.');
  if (expected !== null && expected !== price) fail('قیمت عوض شده؛ دوباره انتخاب کن.');
  await checkOrderChat(uid, info);
  const key = `wdorder:${uid}`, token = `${Date.now()}-${Math.random()}`, now = epoch();
  if (!(await ret('INSERT INTO mk_locks(key,token,until) VALUES(:k,:t,:u) ON CONFLICT(key) DO UPDATE SET token=:t,until=:u WHERE mk_locks.until<:now RETURNING key', { k: key, t: token, u: now + 30, now })).length) fail('سفارش قبلی در حال ثبت است.');
  try {
    if (await get("SELECT 1 AS x FROM mk_wd_campaigns WHERE owner_uid=:u AND chat_id=:c AND status='active'", { u: uid, c: String(info.id) })) fail('برای این کانال یک سفارش فعال داری؛ بعد از تمام شدنش دوباره سفارش بده.');
    const used = await W.spend(uid, cur, price, `سفارش گسترده ${n}`, 'wide');
    if (!used) fail(`موجودی کافی نیست؛ ${W.human(cur, price)} لازم است.`);
    let row;
    try {
      [row] = await ret('INSERT INTO mk_wd_campaigns(chat_id,title,url,owner_uid,target,cur,paid,created_at) VALUES(:c,:t,:url,:u,:n,:cur,:p,:ca) RETURNING id',
        { c: String(info.id), t: info.title, url: info.url, u: uid, n, cur, p: price, ca: nowIso() });
    } catch (e) { await W.refund(uid, cur, used); throw e; }
    await syncHost();
    await tell(OWNER, `📈 کمپین گسترده #${row.id}: ${n} ممبر برای «${esc(info.title)}» (کاربر <code>${uid}</code>)`);
    return row.id;
  } finally { await run('DELETE FROM mk_locks WHERE key=:k AND token=:t', { k: key, t: token }); }
}
/** لغو توسط مالک: سهم تحویل‌نشده به خریدار برمی‌گردد. */
export async function cancelCampaign(id) {
  const [k] = await ret("UPDATE mk_wd_campaigns SET status='cancelled' WHERE id=:i AND status='active' AND owner_uid<>0 RETURNING *", { i: Number(id) });
  if (!k) return null;
  const amt = k.target ? Math.trunc((k.paid * Math.max(0, k.target - k.delivered)) / k.target) : 0;
  if (amt > 0) await W.wideCredit(k.owner_uid, k.cur, amt, 'refund', `لغو کمپین #${k.id}`, 'wide_refund');
  await tell(k.owner_uid, `↩️ کمپین گسترده #${k.id} لغو شد${amt ? ` و ${W.human(k.cur, amt)} (سهم تحویل‌نشده) به کیف پولت برگشت` : ''}.`);
  await syncHost();
  return { campaign: k, refund: amt };
}
