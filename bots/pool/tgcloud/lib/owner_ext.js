/**
 * پنل مالک ساقی‌پول — بخش‌های تکمیلی (معادل owner_control_center.py نسخهٔ پایتون):
 * کاربران، پروفایل و عملیات (افزودن/کسر پول و الماس با تأیید دوم)، بن، گروه‌ها، تراکنش‌ها، رفتار مشکوک،
 * رصدخانهٔ اقتصاد، بازگشت کاربران، سلامت، پیام همگانی، قفل قابلیت‌ها و راهنمای مالک.
 * همهٔ تغییر موجودی‌ها از auditLedger رد می‌شود؛ عملیات حساس فقط برای مالک اصلی است.
 */
import { all, get, run, now, esc, btn, kb, panel, tg, send, kvGet, kvSet, kvDel, ownerId, toEn } from './kit.js';
import { auditLedger } from './economy.js';
import * as MORE from './owner_more.js';

const S = 'pool_owner:';
const put = (k, v) => run('INSERT INTO settings(key,value) VALUES(:k,:v) ON CONFLICT(key) DO UPDATE SET value=:v', { k: S + k, v: String(v) });
const getSet = async k => (await get('SELECT value FROM settings WHERE key=:k', { k: S + k }))?.value ?? null;
const isRoot = uid => Number(uid) === Number(ownerId());
const ago = ts => { const d = now() - Number(ts || 0); if (!ts) return '—'; return d < 90 ? 'همین الان' : d < 5400 ? `${Math.round(d / 60)} دقیقه پیش` : d < 172800 ? `${Math.round(d / 3600)} ساعت پیش` : `${Math.round(d / 86400)} روز پیش`; };
const num = n => Number(n || 0).toLocaleString('en-US');
const back = (uid, to = 'main', label = '↩️ پنل') => btn(label, `o:${uid}:${to}`, 'danger');

// ── بن و قفل قابلیت‌ها (در pool_main اعمال می‌شود) ──
export async function isBanned(uid) { return Boolean(await get('SELECT 1 AS x FROM kv WHERE k=:k', { k: `ban:${Number(uid)}` })); }
export const FEATURES = {
  farm: '🌾 مزرعه', pets: '🐾 حیوانات', factory: '🏭 کارخانه', city: '🏙 شهر', relations: '💞 رابطه', market: '🛒 بازار',
  clans: '🛡 اتحاد', groups: '👥 گروه', arena: '⚔️ مبارزه', games: '🎲 بازی‌ها', bank: '🏦 بانک', property: '🏠 املاک', referral: '🔗 رفرال', life: '🏡 خانه'
};
export async function featureOff(f) { return f ? (await getSet('lock:' + f)) === '1' : false; }
const KIND_FEATURE = { pr: 'property', fc: 'factory', p: 'pets', pf: 'pets', arm: 'arena', mk: 'market', cl: 'clans', gc: 'groups', rel: 'relations', vg: 'games', cc: 'groups', f: 'farm', rf: 'referral', h: 'life' };
export const featureOfCallback = (kind, act) => (kind === 'q' ? (['dep', 'wd'].includes(act) ? 'bank' : ['bet', 'st', 'games'].includes(act) ? 'games' : act === 'farm' ? 'farm' : null) : KIND_FEATURE[kind] || null);
const WORD_FEATURE = [
  [/^(مزرعه)/, 'farm'], [/^(حیوانات|پت)$/, 'pets'], [/^کارخانه$/, 'factory'], [/^شهر/, 'city'], [/^(رابطه|خواستگاری)$/, 'relations'], [/^بازار/, 'market'],
  [/^(اتحاد|تحقیق اتحاد|رتبه اتحاد|ترک اتحاد|ساخت اتحاد |پیوستن )/, 'clans'], [/^(گروه|ماموریت گروهی|رتبه گروه|خزانه گروه)/, 'groups'],
  [/^(بنگ|شلیک|حمله|اسلحه‌?\s?فروشی|داروخانه|کیف)/, 'arena'], [/^(سکه|تاس|دوئل|دزدی|لابی|جاسوس|مافیا)/, 'games'], [/^(چالش چت|چالش_چت)$/, 'groups'], [/^(واریز|برداشت)/, 'bank'],
  [/^(املاک|ملک|اجاره)$/, 'property'], [/^رفرال$/, 'referral'], [/^(خانه|سلامت)$/, 'life']
];
export const featureOfWord = word => (WORD_FEATURE.find(([re]) => re.test(word)) || [])[1] || null;

// ── منوی اصلی (ردیف‌های اضافه) ──
export function mainRows(uid) {
  const r = isRoot(uid);
  return [
    [btn('👤 کاربران', `o:${uid}:usr`, 'primary'), btn('👥 گروه‌ها', `o:${uid}:gr`, 'primary')],
    [btn('🧾 تراکنش‌ها', `o:${uid}:tx:0`, 'primary'), btn('🚨 رفتار مشکوک', `o:${uid}:an`, 'primary')],
    [btn('📈 رصدخانه', `o:${uid}:obs`, 'primary'), btn('🔁 بازگشت کاربران', `o:${uid}:ret`, 'primary')],
    [btn('📊 سلامت', `o:${uid}:hl`, 'primary'), btn('🚫 بن‌شده‌ها', `o:${uid}:bn`, 'primary')],
    r ? [btn('📣 پیام همگانی', `o:${uid}:bc`, 'success'), btn('🔐 قفل قابلیت‌ها', `o:${uid}:lk`, 'success')] : null,
    ...MORE.mainRows(uid),
    [btn('📚 راهنمای مالک', `o:${uid}:gd`, '')]
  ].filter(Boolean);
}
export const GUIDE_LINES = [
  '<b>دکمه‌ها:</b>',
  '👤 <b>کاربران</b> — تعداد کاربران، لیست فعال‌ها/جدیدها/ثروتمندان، جستجو با آیدی و صفحهٔ هر بازیکن (پول، بانک، الماس، سطح، تاریخچه)',
  '👥 <b>گروه‌ها</b> — گروه‌هایی که ربات در آن‌هاست؛ امتیاز، خروج ربات از گروه (با تأیید)',
  '🧾 <b>تراکنش‌ها</b> — آخرین حرکت‌های مالی (دفتر حسابرسی) صفحه‌به‌صفحه',
  '🚨 <b>رفتار مشکوک</b> — تراکنش‌های بسیار بزرگ و کاربران با دارایی غیرعادی',
  '📈 <b>رصدخانه</b> — کل پول در گردش، میانگین، سهم ثروتمندترین‌ها، ورود/خروج پول ۲۴ ساعت',
  '🔁 <b>بازگشت کاربران</b> — فعال ۲۴ساعت/۷روز/۳۰روز و کاربران جدید هر روز',
  '📊 <b>سلامت</b> — اندازهٔ جدول‌ها، آخرین فعالیت، وضعیت اقتصاد',
  '🚫 <b>بن‌شده‌ها</b> — فهرست کاربران مسدود و رفع بن',
  '📣 <b>پیام همگانی</b> (فقط مالک) — ارسال متن به همهٔ کاربران، فعال‌های ۲۴ساعت یا گروه‌ها، با تأیید و ارسال دسته‌ای',
  '🔐 <b>قفل قابلیت‌ها</b> (فقط مالک) — خاموش/روشن‌کردن هر بخش بازی برای بازیکنان',
  ...MORE.GUIDE,
  '💰 <b>افزودن/کسر</b> (فقط مالک، در صفحهٔ کاربر) — با تأیید دوم و ثبت در دفتر حسابرسی'
];

// ── بخش‌ها ──
async function usersHome(uid) {
  const t = now();
  const c = await get('SELECT COUNT(*) n,COALESCE(SUM(CASE WHEN created_at>:a THEN 1 ELSE 0 END),0) d1,COALESCE(SUM(CASE WHEN created_at>:b THEN 1 ELSE 0 END),0) d7 FROM users', { a: t - 86400, b: t - 604800 });
  const act = id => get('SELECT COUNT(DISTINCT user_id) n FROM pool_ledger WHERE created_at>:t', { t: t - id });
  const [h1, h24] = [await act(3600), await act(86400)];
  return [panel('👤 کاربران', [`👥 کل: <b>${num(c.n)}</b>`, `🔥 فعال ۱ ساعت: <b>${num(h1?.n)}</b> · ۲۴ ساعت: <b>${num(h24?.n)}</b>`, `🆕 جدید ۲۴ساعت: <b>${num(c.d1)}</b> · ۷ روز: <b>${num(c.d7)}</b>`], 'برای دیدن پروفایل، فهرست را باز کنید یا آیدی عددی را جستجو کنید.'),
    kb([btn('🔥 فعال ۱ساعت', `o:${uid}:ul:h1`), btn('🔥 فعال ۲۴ساعت', `o:${uid}:ul:h24`)], [btn('🆕 جدیدها', `o:${uid}:ul:new`), btn('💰 ثروتمندترین‌ها', `o:${uid}:ul:rich`)], [btn('🔎 جستجوی کاربر', `o:${uid}:find`, 'success')], [back(uid)])];
}
async function userList(uid, kind) {
  const t = now(); let rows, title;
  if (kind === 'h1' || kind === 'h24') { title = kind === 'h1' ? '🔥 فعال ۱ ساعت' : '🔥 فعال ۲۴ ساعت'; rows = await all('SELECT u.id,u.name,u.money FROM users u WHERE u.id IN (SELECT DISTINCT user_id FROM pool_ledger WHERE created_at>:t) ORDER BY u.money DESC LIMIT 15', { t: t - (kind === 'h1' ? 3600 : 86400) }); }
  else if (kind === 'new') { title = '🆕 کاربران جدید (۷ روز)'; rows = await all('SELECT id,name,money FROM users WHERE created_at>:t ORDER BY created_at DESC LIMIT 15', { t: t - 604800 }); }
  else { title = '💰 ثروتمندترین‌ها'; rows = await all('SELECT id,name,money FROM users ORDER BY money+bank DESC LIMIT 15'); }
  return [panel(title, rows.length ? rows.map(r => `• ${esc(r.name || r.id)} — <code>${r.id}</code> — ${num(r.money)}`) : ['موردی نیست.'], 'برای باز کردن پروفایل روی نام بزنید.'),
    kb(...rows.map(r => [btn(`👤 ${String(r.name || r.id).slice(0, 24)}`, `o:${uid}:up:${r.id}`)]), [back(uid, 'usr', '↩️ کاربران')])];
}
async function userProfile(uid, id) {
  const u = await get('SELECT * FROM users WHERE id=:i', { i: Number(id) });
  if (!u) return [panel('👤 کاربر', ['کاربری با این آیدی پیدا نشد.']), kb([back(uid, 'usr', '↩️ کاربران')])];
  const last = await get('SELECT MAX(created_at) t FROM pool_ledger WHERE user_id=:i', { i: u.id }), banned = await isBanned(u.id);
  const text = panel(`👤 ${esc(u.name || u.id)}`, [`🆔 <code>${u.id}</code>${banned ? ' · 🚫 بن' : ''}`, `💰 پول: <b>${num(u.money)}</b> · 🏦 بانک: <b>${num(u.bank)}</b>`, `💎 الماس: <b>${num(u.diamonds)}</b> · 🎟 بلیت: ${num(u.tickets)}`, `⭐ سطح: <b>${u.level}</b> · XP: ${num(u.xp)}`, `🔥 استریک: ${u.streak} · 👥 رفرال: ${u.referral_count}`, `🐾 سکهٔ حیوانات: 🐶${num(u.pet_dog_coin)} 🐱${num(u.pet_cat_coin)} 🕊${num(u.pet_pigeon_coin)} 🐸${num(u.pet_frog_coin)}`, `📅 عضویت: ${ago(u.created_at)} · آخرین تراکنش: ${ago(last?.t)}`]);
  const rows = [];
  if (isRoot(uid)) rows.push([btn('💰 افزودن/کسر پول', `o:${uid}:um:${u.id}`, 'success'), btn('💎 افزودن/کسر الماس', `o:${uid}:ud:${u.id}`, 'success')]);
  rows.push([btn(banned ? '♻️ رفع بن' : '🚫 بن', `o:${uid}:ub:${u.id}`, banned ? 'success' : 'danger'), btn('🕒 خط‌زمانی', `o:${uid}:tl:${u.id}`)], [back(uid, 'usr', '↩️ کاربران')]);
  return [text, kb(...rows)];
}
async function timeline(uid, id) {
  const rows = await all('SELECT currency,delta,reason,created_at FROM pool_ledger WHERE user_id=:i ORDER BY created_at DESC LIMIT 15', { i: Number(id) });
  return [panel('🕒 خط‌زمانی بازیکن', rows.length ? rows.map(x => `• ${x.currency} ${Number(x.delta) > 0 ? '+' : ''}${num(x.delta)} · ${esc(x.reason)} · ${ago(x.created_at)}`) : ['رکوردی نیست.']), kb([back(uid, `up:${id}`, '↩️ پروفایل')])];
}
async function groupsPanel(uid) {
  const rows = await all('SELECT chat_id,title,points,weekly_points FROM pool_groups ORDER BY points DESC LIMIT 12'), tot = await get('SELECT COUNT(*) n FROM pool_groups');
  return [panel('👥 گروه‌ها', [`تعداد: <b>${num(tot?.n)}</b>`, ...rows.map(g => `• ${esc(g.title || g.chat_id)} — امتیاز ${num(g.points)} (هفته ${num(g.weekly_points)})`)], 'برای خروج ربات از یک گروه آن را انتخاب کنید.'),
    kb(...rows.slice(0, 8).map(g => [btn(`👥 ${String(g.title || g.chat_id).slice(0, 26)}`, `o:${uid}:gv:${g.chat_id}`)]), [back(uid)])];
}
async function groupView(uid, id) {
  const g = await get('SELECT chat_id,title,points,weekly_points,owner_id FROM pool_groups WHERE chat_id=:c', { c: Number(id) });
  if (!g) return groupsPanel(uid);
  return [panel(`👥 ${esc(g.title)}`, [`🆔 <code>${g.chat_id}</code>`, `⭐ امتیاز: ${num(g.points)} · هفته: ${num(g.weekly_points)}`, `👑 ثبت‌کننده: <code>${g.owner_id}</code>`]),
    kb(isRoot(uid) ? [btn('🚪 خروج ربات', `o:${uid}:gl:${g.chat_id}`, 'danger')] : [], [back(uid, 'gr', '↩️ گروه‌ها')])];
}
async function txPanel(uid, page) {
  const p = Math.max(0, Number(page) || 0), rows = await all('SELECT user_id,currency,delta,reason,created_at FROM pool_ledger ORDER BY created_at DESC,rowid DESC LIMIT 11 OFFSET :o', { o: p * 10 });
  const nav = [p ? btn('⬅️ قبلی', `o:${uid}:tx:${p - 1}`) : null, rows.length > 10 ? btn('بعدی ➡️', `o:${uid}:tx:${p + 1}`) : null].filter(Boolean);
  return [panel(`🧾 تراکنش‌ها · صفحه ${p + 1}`, rows.length ? rows.slice(0, 10).map(x => `• <code>${x.user_id}</code> ${x.currency} ${Number(x.delta) > 0 ? '+' : ''}${num(x.delta)} · ${esc(x.reason)} · ${ago(x.created_at)}`) : ['رکوردی نیست.']), kb(nav, [back(uid)])];
}
async function anomalies(uid) {
  const big = await all('SELECT user_id,currency,delta,reason,created_at FROM pool_ledger WHERE created_at>:t ORDER BY ABS(delta) DESC LIMIT 6', { t: now() - 86400 });
  const avg = await get('SELECT AVG(money+bank) a FROM users'), lim = Math.max(10000, Number(avg?.a || 0) * 20);
  const rich = await all('SELECT id,name,money+bank w FROM users WHERE money+bank>:l ORDER BY w DESC LIMIT 6', { l: lim });
  return [panel('🚨 رفتار مشکوک', ['<b>بزرگ‌ترین حرکت‌های ۲۴ ساعت:</b>', ...(big.length ? big.map(x => `• <code>${x.user_id}</code> ${x.currency} ${Number(x.delta) > 0 ? '+' : ''}${num(x.delta)} · ${esc(x.reason)}`) : ['—']), `<b>دارایی بیش از ${num(Math.round(lim))} (≈۲۰ برابر میانگین):</b>`, ...(rich.length ? rich.map(x => `• ${esc(x.name || x.id)} <code>${x.id}</code> — ${num(x.w)}`) : ['—'])], 'این‌ها فقط هشدارند؛ برای بررسی، پروفایل کاربر را باز کنید.'),
    kb(...rich.slice(0, 4).map(x => [btn(`👤 ${String(x.name || x.id).slice(0, 24)}`, `o:${uid}:up:${x.id}`)]), [back(uid)])];
}
async function observatory(uid) {
  const r = await get('SELECT COUNT(*) n,COALESCE(SUM(money),0) m,COALESCE(SUM(bank),0) b,COALESCE(SUM(diamonds),0) d FROM users'), total = Number(r.m) + Number(r.b);
  const top = await all('SELECT money+bank w FROM users ORDER BY w DESC LIMIT 10'), t10 = top.reduce((a, x) => a + Number(x.w), 0), t1 = Number(top[0]?.w || 0);
  const fl = await all("SELECT currency,COALESCE(SUM(CASE WHEN delta>0 THEN delta ELSE 0 END),0) inn,COALESCE(SUM(CASE WHEN delta<0 THEN -delta ELSE 0 END),0) out FROM pool_ledger WHERE created_at>:t AND reason NOT LIKE 'bank_%' GROUP BY currency", { t: now() - 86400 });
  const pct = x => (total ? ((x / total) * 100).toFixed(1) : '0') + '٪';
  return [panel('📈 رصدخانهٔ اقتصاد', [`💰 کل پول (کیف+بانک): <b>${num(total)}</b>`, `💎 کل الماس: <b>${num(r.d)}</b>`, `📊 میانگین هر کاربر: <b>${num(r.n ? Math.round(total / r.n) : 0)}</b>`, `🥇 سهم نفر اول: <b>${pct(t1)}</b> · ۱۰ نفر اول: <b>${pct(t10)}</b>`, '<b>جریان ۲۴ ساعت (بدون جابه‌جایی بانک):</b>', ...(fl.length ? fl.map(x => `• ${x.currency}: ورودی +${num(x.inn)} / خروجی −${num(x.out)}`) : ['—'])]), kb([back(uid)])];
}
async function retention(uid) {
  const t = now(), tot = (await get('SELECT COUNT(*) n FROM users'))?.n || 0;
  const act = async s => (await get('SELECT COUNT(DISTINCT user_id) n FROM pool_ledger WHERE created_at>:t', { t: t - s }))?.n || 0;
  const [a1, a7, a30] = [await act(86400), await act(604800), await act(2592000)];
  const days = await all('SELECT CAST((created_at+12600)/86400 AS INTEGER) d,COUNT(*) n FROM users WHERE created_at>:t GROUP BY d ORDER BY d DESC', { t: t - 7 * 86400 });
  const p = x => (tot ? Math.round((x / tot) * 100) : 0) + '٪';
  return [panel('🔁 بازگشت کاربران', [`👥 کل: ${num(tot)}`, `۲۴ ساعت: <b>${num(a1)}</b> (${p(a1)}) · ۷ روز: <b>${num(a7)}</b> (${p(a7)}) · ۳۰ روز: <b>${num(a30)}</b> (${p(a30)})`, '<b>کاربر جدید هر روز (۷ روز اخیر):</b>', ...(days.length ? days.map(x => `• ${new Date(x.d * 86400000).toISOString().slice(5, 10)}: ${x.n}`) : ['—'])]), kb([back(uid)])];
}
async function health(uid) {
  const cnt = async t => Number((await get(`SELECT COUNT(*) n FROM ${t}`))?.n || 0), last = await get('SELECT MAX(created_at) t FROM pool_ledger');
  return [panel('📊 سلامت', [`👥 کاربران: ${num(await cnt('users'))}`, `🧾 رکورد دفتر: ${num(await cnt('pool_ledger'))}`, `👥 گروه‌ها: ${num(await cnt('pool_groups'))} · 🛡 اتحادها: ${num(await cnt('pool_clans'))}`, `🛒 پیشنهاد بازار باز: ${num((await get("SELECT COUNT(*) n FROM pool_market_offers WHERE status='open'"))?.n)}`, `⏱ آخرین تراکنش: ${ago(last?.t)}`, `⛔ اقتصاد: ${(await getSet('economy_frozen')) === '1' ? 'متوقف' : 'فعال'}`, `🔐 قابلیت خاموش: ${(await Promise.all(Object.keys(FEATURES).map(f => featureOff(f)))).filter(Boolean).length}`]), kb([btn('🔄 بروزرسانی', `o:${uid}:hl`), back(uid)])];
}
async function banned(uid) {
  const rows = await all("SELECT k FROM kv WHERE k LIKE 'ban:%' LIMIT 20"), ids = rows.map(r => Number(r.k.slice(4)));
  return [panel('🚫 بن‌شده‌ها', ids.length ? ids.map(i => `• <code>${i}</code>`) : ['کسی بن نیست.']), kb(...ids.slice(0, 10).map(i => [btn(`♻️ رفع بن ${i}`, `o:${uid}:ub:${i}`, 'success')]), [back(uid)])];
}
async function locks(uid) {
  const st = {}; for (const f of Object.keys(FEATURES)) st[f] = await featureOff(f);
  const keys = Object.keys(FEATURES);
  return [panel('🔐 قفل قابلیت‌ها', keys.map(f => `${st[f] ? '🔴 خاموش' : '🟢 روشن'} — ${FEATURES[f]}`), 'با زدن هر دکمه آن بخش برای بازیکنان روشن/خاموش می‌شود (مالک و مدیران همیشه دسترسی دارند).'),
    kb(...keys.reduce((a, f, i) => { (i % 2 ? a[a.length - 1] : a[a.push([]) - 1]).push(btn(`${st[f] ? '🔴' : '🟢'} ${FEATURES[f]}`, `o:${uid}:lkt:${f}`, st[f] ? 'danger' : 'success')); return a; }, []), [back(uid)])];
}
const guide = uid => [panel('📚 راهنمای مالک', ['فرمان‌های متنی: <code>پنل</code> (در پیوی) · <code>ادمین + شناسه</code> / <code>ادمین - شناسه</code>', 'نکته: همهٔ تغییرات پول در «🧾 تراکنش‌ها» ثبت می‌شود.', '', ...GUIDE_LINES]), kb([back(uid)])];

export async function section(uid, action, a) {
  if (action === 'usr') return usersHome(uid);
  if (action === 'ul') return userList(uid, a);
  if (action === 'up') return userProfile(uid, a);
  if (action === 'tl') return timeline(uid, a);
  if (action === 'gr') return groupsPanel(uid);
  if (action === 'gv') return groupView(uid, a);
  if (action === 'tx') return txPanel(uid, a);
  if (action === 'an') return anomalies(uid);
  if (action === 'obs') return observatory(uid);
  if (action === 'ret') return retention(uid);
  if (action === 'hl') return health(uid);
  if (action === 'bn') return banned(uid);
  if (action === 'lk') return isRoot(uid) ? locks(uid) : null;
  if (action === 'gd') return guide(uid);
  if (action === 'bc') return isRoot(uid) ? [panel('📣 پیام همگانی', ['گیرنده‌ها را انتخاب کنید؛ بعد متن پیام را می‌فرستید و قبل از ارسال تأیید می‌گیرید.', 'ارسال به‌صورت دسته‌ای (هر بار ۲۵ نفر) انجام می‌شود.']), kb([btn('👤 همهٔ کاربران', `o:${uid}:bt:all`), btn('🔥 فعال ۲۴ساعت', `o:${uid}:bt:h24`)], [btn('👥 گروه‌ها', `o:${uid}:bt:grp`)], [back(uid)])] : null;
  return null;
}

// ── عملیات ──
export async function action(q, parts) {
  const uid = q.from.id, [, , act, a] = parts, ok = (message, view, alert = false) => ({ handled: true, message, ...(view ? { text: view[0], keyboard: view[1] } : {}), alert });
  const root = isRoot(uid);
  if (act === 'find') { await kvSet(`os:${uid}`, { s: 'find' }, 900); return ok('', [panel('🔎 جستجو', ['آیدی عددی بازیکن را بفرستید.']), kb([back(uid, 'usr', '❌ انصراف')])]); }
  if (act === 'ub') {
    const id = Number(a); if (!Number.isSafeInteger(id) || id === Number(ownerId())) return ok('این شناسه را نمی‌شود بن کرد.', null, true);
    if (await isBanned(id)) { await kvDel(`ban:${id}`); await auditLedger(id, 'admin', 0, 'owner_unban:' + uid); } else { await kvSet(`ban:${id}`, { by: uid, at: now() }, 0); await auditLedger(id, 'admin', 0, 'owner_ban:' + uid); }
    return ok((await isBanned(id)) ? '🚫 بن شد' : '♻️ رفع بن شد', await userProfile(uid, id));
  }
  if (!root && ['um', 'ud', 'ok', 'gl', 'glc', 'lkt', 'bt', 'bg', 'bn2', 'bx'].includes(act)) return ok('این عملیات فقط برای مالک اصلی است.', null, true);
  if (act === 'um' || act === 'ud') {
    await kvSet(`os:${uid}`, { s: act, id: Number(a) }, 900);
    return ok('', [panel(act === 'um' ? '💰 افزودن/کسر پول' : '💎 افزودن/کسر الماس', [`کاربر: <code>${a}</code>`, 'عدد را بفرستید: <code>+500</code> برای افزودن، <code>-200</code> برای کسر.']), kb([back(uid, `up:${a}`, '❌ انصراف')])]);
  }
  if (act === 'ok') {
    const c = await kvGet(`oc:${uid}`); if (!c) return ok('درخواست منقضی شده است.', null, true);
    await kvDel(`oc:${uid}`);
    const col = c.cur === 'money' ? 'money' : 'diamonds', n = Math.abs(c.delta);
    const rows = c.delta > 0 ? await all(`UPDATE users SET ${col}=${col}+:n WHERE id=:i RETURNING id`, { n, i: c.id }) : await all(`UPDATE users SET ${col}=${col}-:n WHERE id=:i AND ${col}>=:n RETURNING id`, { n, i: c.id });
    if (!rows.length) return ok('انجام نشد (کاربر نیست یا موجودی کافی نیست).', await userProfile(uid, c.id), true);
    await auditLedger(c.id, col === 'money' ? 'money' : 'diamond', c.delta, 'owner_adjust', uid);
    try { await send(c.id, `ℹ️ موجودی ${col === 'money' ? 'پول' : 'الماس'} شما توسط مدیریت ${c.delta > 0 ? 'افزایش' : 'کاهش'} یافت: ${c.delta > 0 ? '+' : ''}${c.delta}`); } catch { /* */ }
    return ok('✅ انجام شد', await userProfile(uid, c.id));
  }
  if (act === 'gl') return ok('', [panel('🚪 خروج ربات', [`مطمئنید ربات از گروه <code>${a}</code> خارج شود؟`]), kb([btn('✅ بله، خروج', `o:${uid}:glc:${a}`, 'danger'), back(uid, `gv:${a}`, '❌ انصراف')])]);
  if (act === 'glc') { await tg('leaveChat', { chat_id: Number(a) }); await run('DELETE FROM pool_groups WHERE chat_id=:c', { c: Number(a) }); return ok('🚪 ربات خارج شد', await groupsPanel(uid)); }
  if (act === 'lkt') { if (!(a in FEATURES)) return ok('نامعتبر', null, true); await put('lock:' + a, (await featureOff(a)) ? '0' : '1'); return ok('انجام شد', await locks(uid)); }
  if (act === 'bt' && ['all', 'h24', 'grp'].includes(a)) { await kvSet(`os:${uid}`, { s: 'bc', t: a }, 900); return ok('', [panel('📣 متن پیام', ['متنی که باید ارسال شود را بفرستید (حداکثر ۳۰۰۰ نویسه).']), kb([back(uid, 'bc', '❌ انصراف')])]); }
  if (act === 'bg' || act === 'bn2') {
    const j = await kvGet(`bj:${uid}`); if (!j) return ok('پیامی در انتظار نیست.', null, true);
    const targets = j.t === 'grp' ? await all('SELECT chat_id id FROM pool_groups WHERE chat_id>:l ORDER BY chat_id LIMIT 25', { l: j.last }) : j.t === 'h24' ? await all('SELECT id FROM users WHERE id>:l AND id IN (SELECT DISTINCT user_id FROM pool_ledger WHERE created_at>:t) ORDER BY id LIMIT 25', { l: j.last, t: now() - 86400 }) : await all('SELECT id FROM users WHERE id>:l ORDER BY id LIMIT 25', { l: j.last });
    for (const r of targets) { const x = await send(r.id, j.text); x.ok ? j.ok++ : j.fail++; j.last = r.id; }
    if (targets.length < 25) { await kvDel(`bj:${uid}`); return ok('', [panel('📣 ارسال تمام شد', [`✅ موفق: ${j.ok}`, `❌ ناموفق: ${j.fail}`]), kb([back(uid)])]); }
    await kvSet(`bj:${uid}`, j, 3600);
    return ok('', [panel('📣 در حال ارسال', [`✅ تاکنون: ${j.ok} · ❌ ${j.fail}`, 'برای ادامه دکمه را بزنید.']), kb([btn('▶️ ادامهٔ ارسال', `o:${uid}:bn2`, 'success'), btn('⏹ توقف', `o:${uid}:bx`, 'danger')])]);
  }
  if (act === 'bx') { await kvDel(`bj:${uid}`); return ok('متوقف شد', [panel('📣 ارسال متوقف شد', []), kb([back(uid)])]); }
  const mo = await MORE.handle(uid, act, a); if (mo) return mo;
  const v = await section(uid, act, a);
  return v ? { handled: true, text: v[0], keyboard: v[1] } : { handled: false };
}

/** ورودی متنی مالک (جستجو، مقدار پول/الماس، متن پیام همگانی). true یعنی پیام مصرف شد. */
export async function input(m) {
  if (m.chat?.type !== 'private') return false;
  const uid = m.from.id, st = await kvGet(`os:${uid}`); if (!st) return false;
  const text = toEn(String(m.text || '').trim()), say = (t, k) => send(m.chat.id, t, k);
  await kvDel(`os:${uid}`);
  if (st.s === 'fj' || st.s === 'nw') return MORE.input(m, st);
  if (st.s === 'find') {
    if (!/^\d{3,15}$/.test(text)) { await say('❌ آیدی عددی بفرستید.'); return true; }
    const [t, k] = await userProfile(uid, Number(text)); await say(t, k); return true;
  }
  if ((st.s === 'um' || st.s === 'ud') && isRoot(uid)) {
    const mm = /^([+-])\s*(\d{1,9})$/.exec(text.replace('−', '-'));
    if (!mm || Number(mm[2]) <= 0) { await say('❌ قالب: <code>+500</code> یا <code>-200</code>'); return true; }
    const delta = (mm[1] === '-' ? -1 : 1) * Number(mm[2]), cur = st.s === 'um' ? 'money' : 'diamonds';
    await kvSet(`oc:${uid}`, { id: st.id, cur, delta }, 300);
    await say(panel('⚠️ تأیید', [`کاربر <code>${st.id}</code>`, `${cur === 'money' ? '💰 پول' : '💎 الماس'}: <b>${delta > 0 ? '+' : ''}${delta}</b>`, 'این کار در دفتر حسابرسی ثبت می‌شود.']), kb([btn('✅ تأیید', `o:${uid}:ok`, 'success'), btn('❌ انصراف', `o:${uid}:up:${st.id}`, 'danger')]));
    return true;
  }
  if (st.s === 'bc' && isRoot(uid)) {
    const body = String(m.text || '').slice(0, 3000); if (!body) return true;
    await kvSet(`bj:${uid}`, { t: st.t, text: body, last: -(2 ** 52), ok: 0, fail: 0 }, 3600);
    await say(panel('📣 تأیید ارسال', [`گیرنده: ${{ all: 'همهٔ کاربران', h24: 'فعال ۲۴ساعت', grp: 'گروه‌ها' }[st.t]}`, '', esc(body.slice(0, 400))]), kb([btn('✅ شروع ارسال', `o:${uid}:bg`, 'success'), btn('❌ انصراف', `o:${uid}:bx`, 'danger')]));
    return true;
  }
  return false;
}
