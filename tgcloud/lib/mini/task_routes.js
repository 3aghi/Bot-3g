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
    if (!(amount > 0)) err(cur === 'stars' ? 'استارز فقط عدد صحیح (حداقل ۱) می‌شود.' : 'مبلغ گرام نامعتبر است.');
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


// ───── تسک‌های 3G (سکهٔ داخلی؛ جدا از تون/استارز) ─────
// تسک‌ها: یک‌بارمصرف یا روزانه؛ شرط هر تسک از روی داده‌های خود کارخانه بررسی می‌شود. مالک می‌تواند تسک اضافه/ویرایش/خاموش کند و کل بخش را خاموش کند.
export const G3_KINDS = {
  first_deposit: 'اولین واریز', first_bot: 'ساخت ربات (تعداد)', bot_users: 'کاربران رباتهایم (تعداد)', bot_groups: 'نصب رباتهایم در گروه (تعداد)',
  free_spin: 'چرخاندن گردونهٔ رایگان', buy_self: 'خرید سلف', stake: 'استیک', invite: 'دعوت دوستان (تعداد)', daily_login: 'حضور روزانه (بدون شرط)'
};
const G3_SEED = [
  ['اولین واریز', 'اولین شارژ کیف پولت را انجام بده.', 'first_deposit', 1, 50, 'once'], ['اولین ربات', 'اولین ربات‌ات را با کارخانه بساز.', 'first_bot', 1, 30, 'once'],
  ['۱۰۰۰ کاربر برای ربات‌هایت', 'مجموع کاربران ربات‌هایت به ۱۰۰۰ برسد.', 'bot_users', 1000, 200, 'once'], ['نصب ربات در ۵ گروه', 'ربات‌هایت در ۵ گروه نصب باشند.', 'bot_groups', 5, 40, 'once'],
  ['چرخش رایگان', 'یک بار گردونهٔ رایگان سرگرمی را بچرخان.', 'free_spin', 1, 10, 'once'], ['خرید سلف', 'یک سلف از بازار بخر.', 'buy_self', 1, 80, 'once'],
  ['دعوت ۳ دوست', 'سه نفر را با لینک دعوتت بیاور.', 'invite', 3, 25, 'once'], ['حضور روزانه', 'هر روز سر بزن و جایزه‌ات را بگیر.', 'daily_login', 1, 2, 'daily']
];
const g3On = async () => (await W.setting('g3_on', '1')) !== '0';
const g3Day = () => new Date(Date.now() + 12600000).toISOString().slice(0, 10);
const g3Pk = t => (t.period === 'daily' ? g3Day() : 'once');
const g3Seed = async () => {
  if ((await get('SELECT COUNT(*) AS n FROM g3_tasks'))?.n > 0) return;
  for (const x of G3_SEED) await run('INSERT INTO g3_tasks(title,descr,kind,param,reward,period,active,cap,paid_n,created_at) VALUES(:t,:d,:k,:p,:r,:o,1,0,0,:c)', { t: x[0], d: x[1], k: x[2], p: x[3], r: x[4], o: x[5], c: nowIso() });
};
async function g3Facts(uid) {
  const f = {};
  f.first_deposit = Number((await get('SELECT COUNT(*) AS n FROM mk_deposits WHERE user_id=:u', { u: uid }))?.n || 0);
  const bots = await all("SELECT id,deploymentRef AS d FROM child_bots WHERE CAST(ownerTelegramId AS TEXT)=:u AND deploymentRef IS NOT NULL AND deploymentRef!=''", { u: String(uid) });
  f.first_bot = bots.length;
  f.bot_users = null; f.bot_groups = null;
  f._bots = bots;
  f.free_spin = Number((await get('SELECT spins FROM mk_wheel_state WHERE user_id=:u', { u: uid }))?.spins || 0);
  f.buy_self = Number((await get("SELECT COUNT(*) AS n FROM shop_orders WHERE user_id=:u AND status IN ('done','paid','delivered') AND title LIKE '%سلف%'", { u: uid }))?.n || 0);
  f.stake = Number((await get('SELECT COUNT(*) AS n FROM mk_stakes WHERE user_id=:u', { u: uid }))?.n || 0);
  try { f.invite = Number((await W.referralStats(uid))?.count || 0); } catch { f.invite = 0; }
  f.daily_login = 1;
  return f;
}
async function g3Stats(f) {
  if (f.bot_users !== null) return;
  let u = 0, g = 0;
  const host = F.host();
  for (const b of f._bots.slice(0, 20)) { try { const s = (await host?.stats(b.d)) || {}; u += Number(s.users || 0); g += Number(s.groups || 0); } catch { /* آمار در دسترس نیست */ } }
  f.bot_users = u; f.bot_groups = g;
}
async function g3Ready(t, f) {
  if (t.kind === 'bot_users' || t.kind === 'bot_groups') await g3Stats(f);
  const v = Number(f[t.kind] ?? 0);
  return t.kind === 'daily_login' ? true : v >= Math.max(1, Number(t.param) || 1);
}
export async function g3Get(ctx) {
  const { uid } = await guard(ctx);
  const on = await g3On();
  if (!on) return { on: false, bal: 0, items: [] };
  await g3Seed();
  const rows = await all('SELECT * FROM g3_tasks WHERE active=1 ORDER BY id LIMIT 100');
  const done = new Set((await all('SELECT key FROM g3_claims WHERE user_id=:u AND (key LIKE :d OR key LIKE :o)', { u: uid, d: '%:' + g3Day(), o: '%:once' })).map(r => r.key.split(':').slice(0, 2).join(':')));
  const f = await g3Facts(uid), bal = await get('SELECT bal,earned FROM g3_bal WHERE user_id=:u', { u: uid });
  const items = [];
  for (const t of rows) {
    const d = done.has(`${t.id}:${uid}`), left = Number(t.cap) > 0 ? Math.max(0, Number(t.cap) - Number(t.paid_n)) : null;
    items.push({ id: t.id, title: t.title, descr: t.descr, kind: t.kind, param: t.param, reward: t.reward, period: t.period, done: d, left, ready: !d && (left === null || left > 0) && await g3Ready(t, f), progress: ['bot_users', 'bot_groups'].includes(t.kind) ? f[t.kind] : (f[t.kind] ?? null) });
  }
  return { on: true, bal: Number(bal?.bal || 0), earned: Number(bal?.earned || 0), items };
}
export async function g3Claim(ctx, _q, d) {
  const { uid } = await guard(ctx, true);
  if (!(await g3On())) err('بخش تسک‌های 3G فعلاً خاموش است.');
  const t = await get('SELECT * FROM g3_tasks WHERE id=:i', { i: Number(d?.id) || 0 });
  if (!t || !t.active) err('این تسک پیدا نشد یا خاموش است.');
  const f = await g3Facts(uid);
  if (!(await g3Ready(t, f))) err('شرط این تسک هنوز کامل نشده است.');
  const k = `${t.id}:${uid}:${g3Pk(t)}`;
  if (!(await ret('UPDATE g3_tasks SET paid_n=paid_n+1 WHERE id=:i AND active=1 AND (cap=0 OR paid_n<cap) RETURNING id', { i: t.id })).length) err('ظرفیت این تسک تمام شده است.');
  const got = await ret('INSERT OR IGNORE INTO g3_claims(key,task_id,user_id,reward,ts) VALUES(:k,:t,:u,:r,:n) RETURNING key', { k, t: t.id, u: uid, r: t.reward, n: epoch() });
  if (!got.length) { await run('UPDATE g3_tasks SET paid_n=MAX(paid_n-1,0) WHERE id=:i', { i: t.id }); err('این تسک را قبلاً گرفته‌ای.'); }
  await run('INSERT INTO g3_bal(user_id,bal,earned) VALUES(:u,:r,:r) ON CONFLICT(user_id) DO UPDATE SET bal=bal+:r,earned=earned+:r', { u: uid, r: t.reward });
  return { ok: true, reward: t.reward, bal: Number((await get('SELECT bal FROM g3_bal WHERE user_id=:u', { u: uid }))?.bal || 0) };
}
export async function g3AdminGet(ctx) {
  const { uid } = await guard(ctx); ownerOnly(uid);
  await g3Seed();
  return { on: await g3On(), kinds: G3_KINDS, items: await all('SELECT * FROM g3_tasks ORDER BY id DESC LIMIT 200'),
    total: Number((await get('SELECT COALESCE(SUM(bal),0) AS s FROM g3_bal'))?.s || 0), holders: Number((await get('SELECT COUNT(*) AS n FROM g3_bal WHERE bal>0'))?.n || 0) };
}
export async function g3AdminPost(ctx, q, b) {
  const { uid } = await guard(ctx, true); ownerOnly(uid);
  const a = String(b?.action || '');
  if (a === 'section') await W.setSetting('g3_on', b.on ? '1' : '0');
  else if (a === 'toggle') await run('UPDATE g3_tasks SET active=1-active WHERE id=:i', { i: Number(b.id) || 0 });
  else if (a === 'delete') await run('DELETE FROM g3_tasks WHERE id=:i', { i: Number(b.id) || 0 });
  else if (a === 'grant') {
    const to = Number(b.user), amt = Math.trunc(Number(b.amount));
    if (!to || !Number.isSafeInteger(amt) || amt === 0 || Math.abs(amt) > 1e9) err('آیدی یا مقدار نامعتبر است.');
    await run('INSERT INTO g3_bal(user_id,bal,earned) VALUES(:u,MAX(:r,0),MAX(:r,0)) ON CONFLICT(user_id) DO UPDATE SET bal=MAX(bal+:r,0),earned=earned+MAX(:r,0)', { u: to, r: amt });
  } else if (a === 'save') {
    const title = clip(b.title, 60), descr = clip(b.descr, 300), kind = String(b.kind || ''), period = b.period === 'daily' ? 'daily' : 'once';
    if (!title) err('عنوان تسک را بنویس.');
    if (!G3_KINDS[kind]) err('نوع تسک نامعتبر است.');
    const reward = Math.trunc(Number(b.reward)), param = Math.max(1, Math.trunc(Number(b.param) || 1)), cap = Math.max(0, Math.trunc(Number(b.cap) || 0));
    if (!(reward >= 1 && reward <= 1e9) || param > 1e9 || cap > 1e7) err('پاداش/شرط/سقف نامعتبر است.');
    if (b.id) await run('UPDATE g3_tasks SET title=:t,descr=:d,kind=:k,param=:p,reward=:r,period=:o,cap=:c WHERE id=:i', { t: title, d: descr, k: kind, p: param, r: reward, o: period, c: cap, i: Number(b.id) });
    else await run('INSERT INTO g3_tasks(title,descr,kind,param,reward,period,active,cap,paid_n,created_at) VALUES(:t,:d,:k,:p,:r,:o,1,:c,0,:n)', { t: title, d: descr, k: kind, p: param, r: reward, o: period, c: cap, n: nowIso() });
  } else err('درخواست نامعتبر است.');
  return g3AdminGet(ctx);
}
