// مأموریت‌های درآمدی: مالک ربات/مینی‌اپ را با لینک (و جایزهٔ تون/استارز) ثبت می‌کند؛ هر کاربر فقط یک بار جایزه می‌گیرد.
// صادقانه: ما نمی‌توانیم ببینیم کاربر واقعاً داخل ربات دیگر Start زده یا نه. دو حالت: «خودکار» (بعد از باز کردن لینک و ۱۵ ثانیه صبر)
// و «با تأیید مالک». برای جلوگیری از چند اکانت، هش شبکه (IP) روی میزبان Cloudflare ثبت و مقایسه می‌شود (VPN یا شبکهٔ مشترک خطا می‌دهد؛ مالک دستی تأیید می‌کند).
import * as W from '../wallet/core.js';
import * as F from '../factory.js';
import { HOST_URL } from '../host_remote.js';
import { all, get, run, ret, epoch, nowIso } from '../wallet/sql.js';
import { guard, ownerOnly, err, audit, tell, esc, OWNER } from './guard.js';

export const WAIT = 15;
export const DEFAULT_DESC = 'ربات را با لینک زیر باز کن و Start بزن. بعد از چند ثانیه برگرد و جایزه‌ات را بگیر.';
const clip = (x, n) => String(x ?? '').trim().slice(0, n);
const key = (tid, uid) => `${tid}:${uid}`;
const view = (t, st) => ({
  id: t.id, title: t.title, descr: t.descr || DEFAULT_DESC, url: t.url, cur: t.cur, amount: t.cur === 'ton' ? Number(t.amount) / W.NANO : Number(t.amount),
  mode: t.mode, left: Number(t.cap) > 0 ? Math.max(0, Number(t.cap) - Number(t.paid_n)) : null, status: st || ''
});

export async function tasksGet(ctx) {
  const { uid } = await guard(ctx);
  const rows = await all('SELECT * FROM mk_tasks WHERE active=1 ORDER BY id DESC LIMIT 100');
  const mine = Object.fromEntries((await all('SELECT task_id,status FROM mk_task_claims WHERE user_id=:u', { u: uid })).map(r => [String(r.task_id), r.status]));
  return { ip_url: HOST_URL + '/ipcheck', wait: WAIT, items: rows.map(t => view(t, mine[String(t.id)])) };
}

async function taskOf(id) {
  const t = await get('SELECT * FROM mk_tasks WHERE id=:i', { i: Number(id) || 0 });
  if (!t) err('این مأموریت پیدا نشد.');
  return t;
}

export async function taskOpen(ctx, _q, d) {
  const { uid } = await guard(ctx, true);
  const t = await taskOf(d.id);
  if (!t.active) err('این مأموریت غیرفعال است.');
  await run("INSERT OR IGNORE INTO mk_task_claims(key,task_id,user_id,status,opened_at,note) VALUES(:k,:t,:u,'opened',:n,'')", { k: key(t.id, uid), t: t.id, u: uid, n: epoch() });
  return { ok: true, url: t.url };
}

async function reserve(t) {
  return (await ret('UPDATE mk_tasks SET paid_n=paid_n+1 WHERE id=:i AND active=1 AND (cap=0 OR paid_n<cap) RETURNING id', { i: t.id })).length > 0;
}
const unreserve = t => run('UPDATE mk_tasks SET paid_n=MAX(paid_n-1,0) WHERE id=:i', { i: t.id });
const setStatus = (k, st, note = '') => run('UPDATE mk_task_claims SET status=:s,note=:n WHERE key=:k', { k, s: st, n: note });

/** پرداخت جایزه؛ ردیف باید قبلاً «paying» شده باشد. موفقیت ⇒ paid، شکست ⇒ برگشت به from. */
async function pay(t, uid, from) {
  const k = key(t.id, uid);
  if (!(await reserve(t))) { await setStatus(k, from); err('ظرفیت این مأموریت تمام شده است.'); }
  try { await W.wideCredit(uid, t.cur, Number(t.amount), 'task', `مأموریت: ${t.title}`, 'task_reward'); }
  catch (e) { await unreserve(t); await setStatus(k, from); err('پرداخت جایزه ناموفق بود؛ دوباره تلاش کن.'); }
  await setStatus(k, 'paid');
  await tell(uid, `🎁 جایزهٔ مأموریت «${esc(t.title)}» به کیف پولت اضافه شد: ${W.human(t.cur, Number(t.amount))}`);
}

export async function taskClaim(ctx, _q, d) {
  const { uid } = await guard(ctx, true);
  const t = await taskOf(d.id);
  if (!t.active) err('این مأموریت غیرفعال است.');
  const k = key(t.id, uid);
  const row = await get('SELECT * FROM mk_task_claims WHERE key=:k', { k });
  if (!row) err('اول دکمهٔ «باز کردن» را بزن.');
  if (row.status === 'paid') err('جایزهٔ این مأموریت را قبلاً گرفته‌ای.');
  if (row.status === 'pending') err('درخواستت در انتظار تأیید مالک است.');
  if (row.status === 'rejected') err('این درخواست رد شده است.');
  if (row.status !== 'opened') err('درخواستت در حال بررسی است.');
  if (epoch() - Number(row.opened_at) < WAIT) err(`چند ثانیه صبر کن (حداقل ${WAIT} ثانیه بعد از باز کردن).`);
  if (t.mode === 'auto' && Number(t.cap) > 0 && Number(t.paid_n) >= Number(t.cap)) err('ظرفیت این مأموریت تمام شده است.');
  const got = await ret("UPDATE mk_task_claims SET status='paying' WHERE key=:k AND status='opened' RETURNING key", { k });
  if (!got.length) err('درخواست قبلی هنوز در حال بررسی است.');
  // کنترل «یک نفر، یک اکانت» (روی میزبان)
  const host = F.host();
  let r;
  try { if (!host?.ipClaim) throw new Error('no host'); r = await host.ipClaim(`t${t.id}`, uid); }
  catch { await setStatus(k, 'opened'); err('بررسی شبکه ممکن نشد؛ کمی بعد دوباره تلاش کن.'); }
  if (r?.unknown) { await setStatus(k, 'opened'); err('شبکهٔ تو ثبت نشد؛ دوباره دکمه را بزن.'); }
  if (r?.dup) {
    await setStatus(k, 'ipblock', 'شبکهٔ مشترک با حساب دیگر');
    await tell(OWNER, `⚠️ مأموریت «${esc(t.title)}»: کاربر <code>${uid}</code> از شبکهٔ مشترک با حساب دیگری درخواست داد. اگر حساب‌ها یک نفر نیستند از مینی‌اپ ← مدیریت ← مأموریت‌ها تأیید کن.`);
    err('از همین شبکه قبلاً حساب دیگری این جایزه را گرفته است. اگر خانوادگی/شبکهٔ مشترک است، مالک می‌تواند دستی تأیید کند.');
  }
  if (t.mode === 'review') {
    await setStatus(k, 'pending');
    await tell(OWNER, `📝 درخواست جایزه: «${esc(t.title)}»\nکاربر: <code>${uid}</code>\nاز مینی‌اپ ← مدیریت ← مأموریت‌ها تأیید یا رد کن.`);
    return { ok: true, status: 'pending' };
  }
  try { await pay(t, uid, 'opened'); } catch (e) { try { await host.ipRelease(`t${t.id}`, uid); } catch { /* بی‌اثر */ } throw e; }
  await audit(uid, 'task_claim', t.id, `${t.cur} ${t.amount}`);
  return { ok: true, status: 'paid' };
}

// ───── مالک ─────
async function adminState() {
  const rows = await all('SELECT * FROM mk_tasks ORDER BY id DESC LIMIT 100');
  const pending = await all("SELECT c.key,c.task_id,c.user_id,c.status,c.note,t.title FROM mk_task_claims c JOIN mk_tasks t ON t.id=c.task_id WHERE c.status IN ('pending','ipblock') ORDER BY c.opened_at LIMIT 100");
  return { items: rows.map(t => ({ ...view(t), active: !!t.active, paid_n: Number(t.paid_n), cap: Number(t.cap) })), pending: pending.map(p => ({ key: p.key, task_id: p.task_id, user_id: p.user_id, status: p.status, title: p.title, note: p.note })) };
}
export async function taskAdminGet(ctx) { const { uid } = await guard(ctx); ownerOnly(uid); return adminState(); }
export async function taskAdminPost(ctx, _q, b) {
  const { uid } = await guard(ctx, true); ownerOnly(uid);
  const a = String(b.action || '');
  if (a === 'save') {
    const title = clip(b.title, 60), url = clip(b.url, 300), descr = clip(b.descr, 400);
    if (!title) err('نام ربات/مینی‌اپ را بنویس.');
    if (!/^https:\/\/t\.me\/\S+$/i.test(url)) err('لینک باید با https://t.me/ شروع شود.');
    const cur = String(b.cur || '');
    if (!W.CURS.includes(cur)) err('ارز نامعتبر است.');
    const amount = W.toUnits(cur, b.amount);
    if (!(amount > 0)) err(cur === 'stars' ? 'استارز فقط عدد صحیح (حداقل ۱) می‌شود.' : 'مبلغ تون نامعتبر است.');
    const mode = b.mode === 'review' ? 'review' : 'auto';
    const cap = Number(b.cap || 0);
    if (!Number.isInteger(cap) || cap < 0 || cap > 1000000) err('سقف تعداد نامعتبر است.');
    if (b.id) await run('UPDATE mk_tasks SET title=:t,descr=:d,url=:u,cur=:c,amount=:a,mode=:m,cap=:cap WHERE id=:i', { t: title, d: descr, u: url, c: cur, a: amount, m: mode, cap, i: Number(b.id) });
    else await run('INSERT INTO mk_tasks(title,descr,url,cur,amount,mode,cap,paid_n,active,created_at) VALUES(:t,:d,:u,:c,:a,:m,:cap,0,1,:at)', { t: title, d: descr, u: url, c: cur, a: amount, m: mode, cap, at: nowIso() });
  } else if (a === 'toggle') await run('UPDATE mk_tasks SET active=1-active WHERE id=:i', { i: Number(b.id) || 0 });
  else if (a === 'delete') await run('UPDATE mk_tasks SET active=0 WHERE id=:i', { i: Number(b.id) || 0 });
  else if (a === 'approve' || a === 'reject') {
    const [tid, tuid] = String(b.key || '').split(':').map(Number);
    const t = await taskOf(tid);
    const from = (await get('SELECT status FROM mk_task_claims WHERE key=:k', { k: key(tid, tuid) }))?.status;
    if (!['pending', 'ipblock'].includes(from)) err('این درخواست دیگر در انتظار نیست.');
    if (!(await ret("UPDATE mk_task_claims SET status='paying' WHERE key=:k AND status=:f RETURNING key", { k: key(tid, tuid), f: from })).length) err('درخواست در حال پردازش است.');
    if (a === 'reject') { await setStatus(key(tid, tuid), 'rejected'); try { await F.host()?.ipRelease?.(`t${tid}`, tuid); } catch { /* بی‌اثر */ } await tell(tuid, `❌ درخواست جایزهٔ «${esc(t.title)}» رد شد.`); }
    else await pay(t, tuid, from);
  } else err('عمل نامعتبر.');
  await audit(uid, 'task_' + a, null, '');
  return adminState();
}
