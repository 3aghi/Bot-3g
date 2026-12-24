// پنل مالک سلف‌ساز به سبک نسخهٔ پایتون: منوی اصلی، فهرست اکانت‌ها با وضعیت، کارت هر اکانت (روشن/خاموش، اشتراک ±، پلن، حذف)، جستجو، توضیح پلن‌ها.
import { ownerId, all, get, run, now, esc, btn, kb, panel, edit, answer, send, flag, toggle, kvGet, kvSet, kvDel } from './kit.js';
import { pages } from './help.js';
import { accsCallback, accsCancel, isFactory } from './accs.js';
import { stickerCallback } from './sticker_blast.js';
import { setCallback, setMessage, statsView, settingsView } from './owner_set.js';

const TIERS = ['normal', 'pro', 'promax', 'vip'];
const NAME = { normal: '🥉 Normal', pro: '🥈 Pro', promax: '🥇 Pro Max', vip: '👑 VIP' };
const PAGE = 8, DAY = 86400;
const isOwner = uid => uid === ownerId();
const left = u => (u.until ? Math.ceil((u.until - now()) / DAY) : null);
/** 🟢 فعال و دارای اشتراک (یا بدون سقف) · 🔵 اشتراک تمام‌شده · 🔴 خاموش (دسترسی ندارد) */
const icon = u => (!u.allowed ? '🔴' : u.until && u.until <= now() ? '🔵' : '🟢');
const dayTxt = u => (!u.until ? 'بدون سقف' : u.until <= now() ? 'منقضی' : `${left(u)} روز`);
const short = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

export async function ownerMenu() {
  const n = async q => Number((await get(q, q.includes(':t') ? { t: now() } : undefined)).n || 0);
  const [tot, green, blue, red, linked] = [await n('SELECT COUNT(*) AS n FROM users WHERE allowed=1 OR until>0'),
    await n('SELECT COUNT(*) AS n FROM users WHERE allowed=1 AND (until=0 OR until>:t)'), await n('SELECT COUNT(*) AS n FROM users WHERE allowed=1 AND until>0 AND until<=:t'),
    await n('SELECT COUNT(*) AS n FROM users WHERE allowed=0 AND until>0'), await n("SELECT COUNT(*) AS n FROM selfs WHERE conn<>''")];
  const pub = await flag('public');
  return [panel('⚙️ پنل مالک سلف‌ساز', [
    `📱 اکانت‌ها: <b>${tot}</b> · 🟢 فعال: <b>${green}</b> · 🔵 منقضی: <b>${blue}</b> · 🔴 خاموش: <b>${red}</b>`,
    `🔗 متصل به Business: <b>${linked}</b> · حالت: <b>${pub ? '🌐 عمومی' : '🔒 خصوصی'}</b>`, '',
    '📱 <b>اکانت‌ها</b> — فهرست؛ روشن/خاموش، اشتراک، پلن',
    '➕ <b>افزودن اکانت</b> — پلن ← مدت ← شماره ← کد',
    '🔎 <b>جستجوی کاربر</b> — با آیدی یا نام',
    '🏷 <b>پلن‌ها</b> — توضیح Normal / Pro / Pro Max / VIP',
    '🥰 <b>ری‌اکشن همه</b> — با لینک پست، اکانت ری‌اکشن می‌زند',
    '📊 <b>آمار و لاگ</b> — آمار کلی و پلن‌ها',
    '⚙️ <b>تنظیمات</b> — ادمین‌ها، پشتیبانی، اسکات گیفت',
    '🌐 <b>سلف‌ساز عمومی</b> — عمومی/خصوصی، Gram و شارژ TON، قیمت‌ها، کپچا، جوین اجباری',
    '🚀 <b>ابزار و هشدارها</b> — هشدار انقضا، گزارش، CSV، تمدید گروهی، ارسال به کاربران']),
  kb([btn('📱 اکانت‌ها', 's:ol:0'), btn('➕ افزودن اکانت', 's:oa', 'success')], [btn('🔎 جستجوی کاربر', 's:ou'), btn('🏷 پلن‌ها', 's:op')],
    [btn('🥰 ری‌اکشن همه', 's:rx'), btn('📊 آمار و لاگ', 's:stats')], [btn('⚙️ تنظیمات', 's:set'), btn('🚀 ابزار و هشدارها', 's:otl')], [btn('🌐 سلف‌ساز عمومی', 'p:hub', 'success'), btn(pub ? '🔒 خصوصی کن' : '🌐 عمومی کن', 's:pub')], ...(isFactory() ? [[btn('🎨 ارسال استیکر زمان‌بندی‌شده', 's:sticker', 'success')]] : []), [btn('🏠 پنل کاربری', 's:home')])];
}
export async function listView(page = 0) {
  const rows = await all('SELECT uid,name,allowed,until,tier FROM users WHERE allowed=1 OR until>0 ORDER BY allowed DESC, until DESC, ts DESC LIMIT :l OFFSET :o', { l: PAGE + 1, o: page * PAGE });
  const more = rows.length > PAGE, view = rows.slice(0, PAGE), total = Number((await get('SELECT COUNT(*) AS n FROM users WHERE allowed=1 OR until>0')).n || 0);
  const nav = []; if (page > 0) nav.push(btn('◀️', `s:ol:${page - 1}`)); if (more) nav.push(btn('▶️', `s:ol:${page + 1}`));
  return [panel('📱 اکانت‌ها', [`مجموع: ${total} · صفحهٔ ${page + 1}`, '🟢 فعال · 🔵 منقضی · 🔴 خاموش', ...(view.length ? [] : ['هنوز اکانتی نیست؛ «➕ افزودن اکانت» را بزن.'])]),
    kb(...view.map(u => [btn(`${icon(u)} ${short(u.name || u.uid, 18)} · ${NAME[u.tier] || NAME.normal} · ${dayTxt(u)}`, `s:oc:${u.uid}`)]), ...(nav.length ? [nav] : []), [btn('➕ افزودن اکانت', 's:oa', 'success'), btn('🔙 پنل', 's:own')])];
}
export async function cardView(id, note = null) {
  const u = await get('SELECT uid,name,allowed,until,tier FROM users WHERE uid=:u', { u: id });
  if (!u) return [panel('❌ پیدا نشد', ['کاربری با این آیدی نیست.']), kb([btn('🔙', 's:ol:0')])];
  const s = await get('SELECT conn,enabled,ar_on,away_on,clock_on FROM selfs WHERE uid=:u', { u: id });
  const on = v => (v ? '🟢' : '⚪️');
  const lines = [...(note ? [note, ''] : []), `${icon(u)} <b>${esc(u.name || u.uid)}</b> · <code>${u.uid}</code>`, `🏷 پلن: <b>${NAME[u.tier] || NAME.normal}</b>`,
    `⏳ اشتراک: <b>${dayTxt(u)}</b>${u.until ? ` (تا ${new Date(u.until * 1000).toISOString().slice(0, 10)})` : ''}`,
    `🔌 دسترسی: <b>${u.allowed ? 'روشن' : 'خاموش'}</b> · 🔗 Business: <b>${s?.conn ? 'متصل' : 'وصل نشده'}</b>`];
  if (s?.conn) lines.push(`${on(s.enabled)} سلف · ${on(s.ar_on)} پاسخ · ${on(s.away_on)} منشی · ${on(s.clock_on)} ساعت`);
  const d = x => btn(x > 0 ? `➕ ${x} روز` : `➖ ${-x} روز`, `s:ocd:${id}:${x}`, x > 0 ? '' : 'danger');
  return [panel('📱 اکانت', lines), kb([btn(u.allowed ? '⏸ خاموش کردن' : '▶️ روشن کردن', `s:oct:${id}`, u.allowed ? 'danger' : 'success')],
    [d(1), d(7), d(30), d(90)], [d(-1), d(-7), d(-30)],
    [btn('🔁 پلن:', 's:op'), ...TIERS.map(t => btn(`${u.tier === t ? '✅' : ''}${NAME[t].split(' ')[1]}`, `s:ocp:${id}:${t}`))],
    [btn('🗑 حذف اکانت', `s:ocx:${id}`, 'danger'), btn('🔙 فهرست', 's:ol:0')])];
}
export function plansView(t) {
  if (!TIERS.includes(t)) return [panel('🏷 پلن‌های سلف', ['هر اکانت یک پلن دارد؛ پلن بالاتر همهٔ امکانات پایین‌تر را هم دارد.', '', '🥉 Normal: ساعت، پاسخ خودکار (۳۰/ساعت)، منشی، عشق/دشمن/رفیق، خوشامد', '🥈 Pro: + آنالیز گروه و جوین اجباری PV (۵۰/ساعت)', '🥇 Pro Max: + تبچی و فوروارد کانال (۲۰۰/ساعت)', '👑 VIP: + تشخیص Premium/Gift و خرید گیفت (نامحدود)']),
    kb(TIERS.slice(0, 2).map(x => btn('ℹ️ ' + NAME[x], `s:op:${x}`)), TIERS.slice(2).map(x => btn('ℹ️ ' + NAME[x], `s:op:${x}`)), [btn('🔙 پنل', 's:own')])];
  return [pages(t)[0], kb([btn('🔙 پلن‌ها', 's:op')])];
}
export const toolsView = async () => {
  const f = async k => (await flag(k, '1')) ? '🟢' : '⚪️';
  return [panel('🚀 ابزار و هشدارها', ['هشدار انقضا (≤۳ روز)، گزارش روزانه، خروجی CSV، تمدید گروهی، ارسال به همهٔ کاربران.']),
    kb([btn(`${await f('x_expiry')} هشدار انقضا`, 's:xf:x_expiry'), btn(`${await f('x_report')} گزارش روزانه`, 's:xf:x_report')],
      [btn('📊 گزارش الان', 's:rep'), btn('📤 خروجی CSV', 's:csv')], [btn('📅 تمدید گروهی', 's:extall'), btn('📣 ارسال به کاربران', 's:bc', 'success')], [btn('🔙 پنل', 's:own')])];
};

/** callbackهای پنل مالک؛ true اگر مربوط بود. */
export async function ownerCallback(q) {
  if (await stickerCallback(q)) return true;
  if (await setCallback(q)) return true;
  if (await accsCancel(q) || await accsCallback(q)) return true;
  const [, act, a1, a2] = String(q.data || '').split(':');
  if (!['own', 'ol', 'olu', 'oc', 'oct', 'ocd', 'ocp', 'ocx', 'ocxy', 'oa', 'ou', 'op', 'otl'].includes(act)) return false;
  if (!isOwner(q.from.id)) { await answer(q, 'فقط مالک.', true); return true; }
  await answer(q);
  const show = async v => { const [t, k] = await v; await edit(q, t, k); };
  const uid = Number(a1);
  if (act === 'own') await show(ownerMenu());
  else if (act === 'ol' || act === 'olu') await show(listView(Number(a1) || 0));
  else if (act === 'oc') await show(cardView(uid));
  else if (act === 'oct') { await run('UPDATE users SET allowed=1-allowed WHERE uid=:u', { u: uid }); await show(cardView(uid)); }
  else if (act === 'ocd') {
    const d = Math.trunc(Number(a2)); if (!Number.isFinite(d) || !d || Math.abs(d) > 3650) return true;
    const u = await get('SELECT until FROM users WHERE uid=:u', { u: uid }); if (!u) return true;
    const base = Math.max(u.until || 0, now()), un = d > 0 ? base + d * DAY : (u.until || now()) + d * DAY;
    await run('UPDATE users SET until=:n,allowed=1 WHERE uid=:u', { n: Math.max(1, un), u: uid });
    await show(cardView(uid, `${d > 0 ? '✅ اضافه شد' : '✅ کم شد'}: ${Math.abs(d)} روز`));
  } else if (act === 'ocp') { if (TIERS.includes(a2)) await run('UPDATE users SET tier=:t WHERE uid=:u', { t: a2, u: uid }); await show(cardView(uid, '✅ پلن عوض شد.')); }
  else if (act === 'ocx') await edit(q, `🗑 اکانت <code>${uid}</code> حذف شود؟ دسترسی و اشتراک پاک می‌شود (تنظیمات سلف می‌ماند).`, kb([btn('✅ بله، حذف', `s:ocxy:${uid}`, 'danger'), btn('❌ نه', `s:oc:${uid}`)]));
  else if (act === 'ocxy') { await run('UPDATE users SET allowed=0,until=0,tier=\'normal\' WHERE uid=:u', { u: uid }); await show(listView(0)); }
  else if (act === 'ou') { await kvSet(`st:${q.from.id}`, { a: 'osearch' }); await send(q.message.chat.id, '🔎 آیدی عددی یا بخشی از نام را بفرست:'); }
  else if (act === 'op') await show(plansView(a1));
  else if (act === 'otl') await show(toolsView());
  return true;
}
/** جستجوی کاربر (FSM). true اگر مصرف شد. */
export async function ownerMessage(m, state) {
  if (await setMessage(m, state)) return true;
  if (state?.a !== 'osearch' || !isOwner(m.from.id)) return false;
  await kvDel(`st:${m.from.id}`);
  const t = String(m.text || '').trim().replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
  const r = /^\d+$/.test(t) ? await get('SELECT uid FROM users WHERE uid=:u', { u: Number(t) }) : await get('SELECT uid FROM users WHERE name LIKE :n ORDER BY ts DESC LIMIT 1', { n: `%${t.replace(/[%_]/g, '')}%` });
  if (!r) { await send(m.chat.id, '❌ پیدا نشد.'); return true; }
  const [tx, k] = await cardView(r.uid); await send(m.chat.id, tx, k); return true;
}
