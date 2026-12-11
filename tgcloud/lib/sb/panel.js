// منوی دسته‌بندی‌شدهٔ سلف کارخانه (دست‌نویس؛ توسط مولد تولید نمی‌شود). به engine/plus وابسته نیست (برای جلوگیری از چرخهٔ import).
// قاعدهٔ رنگ دکمه‌ها: سبز = روشن/فعال · آبی = رفتن به یک بخش یا انجام کار · قرمز = حذف/پاک‌کردن · بی‌رنگ = خاموش/برگشت.
// همهٔ دکمه‌ها callback با پیشوند sx: دارند؛ پیام‌های اینلاین/Business هم با kit.edit درست ویرایش می‌شوند.
import { all, get, esc, btn, kb, panel } from './kit.js';
import { S, flagOn, CATS, getP, alertsOf, remsOf, brainCount } from './store.js';
import { asOn } from './assist.js';
import { anyOn, clkOn, onlOn } from './clock.js';
import { MODES, TONES, aiOnFor, labelOn, selCount } from './smart.js';
import { faNum } from './vars.js';
const dayKey = () => Math.floor((Math.floor(Date.now() / 1000) + 12600) / 86400);

const dot = v => (v ? '🟢' : '⚪️');
/** دکمهٔ کلید روشن/خاموش: روشن = سبز، خاموش = بی‌رنگ */
const sw = (label, on, data) => btn(`${dot(on)} ${label}`, data, on ? 'success' : '');
const go = (label, data) => btn(label, data, 'primary');
const back = (to = 'sx:home', label = '⬅️ برگشت') => [btn(label, to, '')];
const SHORT_MODE = { auto: 'خودکار', suggest: 'پیشنهادی', selected: 'منتخب' };
const SHORT_TONE = { '': 'عادی', friendly: 'دوستانه', formal: 'رسمی', funny: 'طنز', short: 'کوتاه' };
const secOn = p => !!(p.sched_on);
const hoursTxt = p => (p.sched_from === p.sched_to ? 'همیشه' : `${faNum(p.sched_from)}:۰۰ تا ${faNum(p.sched_to)}:۰۰`);

// ───── منوی اصلی ─────
export async function mainPanel(uid, s, head = [], isOwnerUser = false) {
  const p = await getP(uid), n = (await get('SELECT COUNT(*) AS n FROM sb_replies WHERE uid=:u', { u: uid })).n;
  const text = panel('🧩 پنل سلف', [
    ...head,
    `${dot(s.enabled)} سلف ${s.enabled ? 'روشن' : 'خاموش'} · ${dot(s.ar_on)} پاسخ خودکار (${faNum(n)}) · ${dot(secOn(p) || s.away_on)} منشی`,
    '',
    '💬 <b>پاسخ‌ها</b> — کلمه‌کلیدی، منشی، خوش‌آمد، متن آماده',
    '🤖 <b>هوش</b> — هوش مصنوعی که جای تو جواب می‌دهد',
    '🧭 <b>دستیار</b> — با نوشتن «دستیار …» کار بسپار',
    '📥 <b>صندوق</b> — دسته‌بندی پیام‌ها، پیگیری، گزارش',
    '🕒 <b>نام</b> — ساعت و آنلاین کنار اسم',
    '🌐 <b>ترجمه</b> — مترجم پیام‌های خارجی',
    '🧠 <b>مغز</b> — یادداشت و یادآور',
    '🛡 <b>امنیت</b> — ضدحذف و هشدار کلمه',
    '⚙️ <b>بیشتر</b> — استایل، آمار، راهنمای دستورها',
  ], '«پنل» را در هر چت اکانتت بنویس. در گروه/کانال از @ربات (اینلاین) استفاده کن.');
  return [text, kb(
    [btn(s.enabled ? '🟢 سلف روشن' : '⚪️ سلف خاموش', 'sx:t:enabled', s.enabled ? 'success' : 'danger')],
    [go('💬 پاسخ‌ها', 'sx:r'), go('🤖 هوش', 'sx:a')],
    [go('🧭 دستیار', 'sx:d'), go('📥 صندوق', 'sx:i')],
    [go('🕒 نام', 'sx:k'), go('🌐 ترجمه', 'sx:tr')],
    [go('🧠 مغز', 'sx:b'), go('🛡 امنیت', 'sx:s')],
    [go('⚙️ بیشتر', 'sx:x'), ...(isOwnerUser ? [btn('👑 مالک', 'sb:own', 'success')] : [])])];
}

// ───── 💬 پاسخ‌ها ─────
export async function repliesView(uid, s) {
  const p = await getP(uid);
  const n = (await get('SELECT COUNT(*) AS n FROM sb_replies WHERE uid=:u', { u: uid })).n;
  const sn = await all('SELECT name FROM sb_snips WHERE uid=:u ORDER BY name LIMIT 30', { u: uid });
  return [panel('💬 پاسخ‌ها', [
    'هر چیزی که خودکار به مخاطب جواب می‌دهد، این‌جاست.',
    '',
    `${dot(s.ar_on)} <b>کلمه‌کلیدی</b>: اگر پیام حاوی کلمه‌ای بود، جواب آماده می‌رود (${faNum(n)} مورد)`,
    `${dot(secOn(p) || s.away_on)} <b>منشی</b>: وقتی نیستی، یک پیام خودکار می‌رود${secOn(p) ? ` (${hoursTxt(p)})` : ''}`,
    `${dot(p.welcome_on)} <b>خوش‌آمد</b>: فقط به اولین پیام هر مخاطب`,
    `🧩 <b>متن آماده</b>: ${sn.length ? sn.map(r => ';' + esc(r.name)).join(' ') : 'هنوز نداری'}`,
  ], [
    '«ذخیره متن سلام سلام {name}!» را در چت بنویس، بعد فقط ;سلام بفرست.',
    '«لیست متن‌ها» · «حذف متن سلام» · «بی‌صدا»/«صدا» (ریپلای روی پیام مخاطب)',
    'در همهٔ متن‌ها: {name} {first} {time} {date} {day}',
  ].join('\n')),
  kb([sw('کلمه‌کلیدی', s.ar_on, 'sx:t:ar_on'), go('📋 فهرست', 'sb:ar')],
    [go(`${dot(secOn(p) || s.away_on)} منشی`, 'sx:sec'), go(`${dot(p.welcome_on)} خوش‌آمد`, 'sx:wel')],
    back())];
}

// ───── منشی (یکی برای همه: جایگزین «منشی» و «منشی زمان‌دار») ─────
export async function secView(uid, s) {
  const p = await getP(uid), on = secOn(p) || !!s.away_on, text = p.sched_text || s.away_text || '';
  const cur = `${p.sched_from}-${p.sched_to}`;
  const pre = (lab, key, v) => btn(cur === v ? `✅ ${lab}` : lab, `sx:hp:${key}`, cur === v ? 'success' : '');
  return [panel('🕒 منشی', [
    'جواب خودکار وقتی نیستی؛ به هر مخاطب حداکثر هر ۶ ساعت یک‌بار می‌رود.',
    '',
    `${dot(on)} وضعیت: ${on ? 'روشن' : 'خاموش'}`,
    `⏰ ساعت فعال (وقت تهران): ${hoursTxt(p)}`,
    `📝 متن: ${text ? esc(text.slice(0, 200)) : '— هنوز ننوشته‌ای —'}`,
  ], 'برای متن می‌توانی {name} {first} {time} {date} {day} بگذاری.'),
  kb([sw('منشی', on, 'sx:t:sec'), go('📝 متن', 'sx:stext')],
    [pre('همیشه', 'all', '0-0'), pre('شب ۲۲–۸', 'night', '22-8'), pre('کار ۹–۱۷', 'work', '9-17')],
    [go('✏️ ساعت دلخواه', 'sx:hours')],
    back('sx:r', '⬅️ پاسخ‌ها'))];
}

export async function welView(uid) {
  const p = await getP(uid);
  return [panel('👋 خوش‌آمد', [
    'یک پیام برای اولین پیامِ هر مخاطب جدید؛ فقط یک‌بار.',
    '',
    `${dot(p.welcome_on)} وضعیت: ${p.welcome_on ? 'روشن' : 'خاموش'}`,
    `📝 متن: ${p.welcome ? esc(p.welcome.slice(0, 200)) : '— هنوز ننوشته‌ای —'}`,
  ]), kb([sw('خوش‌آمد', p.welcome_on, 'sx:t:welcome_on'), go('📝 متن', 'sx:wtext')], back('sx:r', '⬅️ پاسخ‌ها'))];
}

// ───── 🤖 هوش ─────
export async function aiView(uid) {
  const mode = await S(uid, 'ai_mode', 'auto'), tone = await S(uid, 'ai_tone', ''), pause = await S(uid, 'ai_pause', '30');
  const on = await aiOnFor(uid), lbl = await labelOn(uid), sel = await selCount(uid);
  return [panel('🤖 هوش', [
    'هوش مصنوعی به جای تو به پیام‌های مخاطب‌ها جواب می‌دهد.',
    '',
    `${dot(on)} وضعیت: ${on ? 'روشن' : 'خاموش'}`,
    `🔀 حالت: ${MODES[mode]}${mode === 'selected' ? ` (${faNum(sel)} نفر)` : ''}`,
    `🎭 لحن: ${TONES[tone] || TONES['']}`,
    `⏸ وقتی خودت جواب می‌دهی، AI ${Number(pause) ? faNum(pause) + ' دقیقه' : 'ساکت نمی‌شود'}`,
    `🏷 برچسب «پاسخ هوشمند»: ${lbl ? 'روشن' : 'خاموش'}`,
  ], [
    'در چت بنویس: «پیشنهاد» (جواب پیشنهادی) · «تحلیل» · «منتخب» (این چت به افراد منتخب) · «حذف منتخب»',
    'ℹ️ حالت «پیشنهادی» جواب نمی‌فرستد؛ فقط در پیوی ربات پیشنهاد می‌دهد.',
  ].join('\n')),
  kb([sw('هوش', on, 'sx:m:aion'), sw('برچسب', lbl, 'sx:m:lbl')],
    [go(`🔀 حالت: ${SHORT_MODE[mode]}`, 'sx:m:mode'), go(`🎭 لحن: ${SHORT_TONE[tone] || 'عادی'}`, 'sx:m:tone')],
    [go(`⏸ توقف: ${Number(pause) ? faNum(pause) + 'د' : 'بی‌توقف'}`, 'sx:m:pause'), btn('🧹 منتخب‌ها', 'sx:m:selclr', 'danger')],
    back())];
}

// ───── 🧭 دستیار ─────
export async function assistView(uid) {
  const on = await asOn(uid);
  return [panel('🧭 دستیار', [
    'یک هوش مصنوعی که دستورت را انجام می‌دهد: جواب به مخاطب، یادآور، یادداشت، پیام به کانال…',
    '',
    `${dot(on)} وضعیت: ${on ? 'روشن' : 'خاموش'} — فقط پیام‌هایی که با «دستیار» شروع شوند`,
  ], [
    'نمونه (در هر چت اکانتت یا پیوی ربات):',
    '«دستیار جواب علی رو بده» · «دستیار به @kanal بنویس سلام»',
    '«دستیار فردا ساعت ۱۰ یادم بنداز» · «دستیار من میرم بخوابم، مدیریت رضا با تو»',
    '🤝 «چت رفیق»: در پیوی ربات بدون گفتن «دستیار» با او حرف بزن؛ با «خروج» بیرون بیا.',
  ].join('\n')),
  kb([sw('دستیار', on, 'sx:as'), go('🤝 چت رفیق', 'sx:f')], back())];
}

// ───── 📥 صندوق ─────
export async function inboxMenu(uid) {
  const [inb, rem] = [await get('SELECT SUM(un) AS u, COUNT(*) AS n FROM sb_inbox WHERE uid=:u', { u: uid }), (await remsOf(uid)).length];
  const f = (k, d) => flagOn(uid, k, d), fu = await f('fu_on');
  return [panel('📥 صندوق', [
    'پیام‌های مخاطب‌ها را دسته‌بندی می‌کند و چیزهای مهم را یادت می‌اندازد.',
    '',
    `📨 ${faNum(inb?.n || 0)} گفتگو · 🔴 ${faNum(inb?.u || 0)} بی‌پاسخ`,
    `${dot(await f('urg_on', '1'))} <b>هشدار فوری</b>: پیام ضروری را فوری در پیوی ربات خبر می‌دهد`,
    `${dot(fu)} <b>پیگیری</b>: اگر ${faNum(await S(uid, 'fu_hours', '6'))} ساعت بی‌پاسخ ماند یادآوری می‌کند`,
    `${dot(await f('deal_on'))} <b>تحلیل پیشنهاد</b>: پیام‌های خرید/همکاری را ارزیابی می‌کند`,
    `${dot(await f('rep_on'))} <b>گزارش هفتگی</b>: خلاصهٔ هفته در پیوی ربات`,
  ], 'در چت: «دسته دوست/کاری/عادی» برای تغییر دستهٔ همان مخاطب.'),
  kb([go('📥 ببین', 'sx:m:inbox'), go('📈 گزارش', 'sx:m:report')],
    [sw('هشدار فوری', await f('urg_on', '1'), 'sx:m:urg'), sw('پیگیری', fu, 'sx:m:fu')],
    [sw('تحلیل پیشنهاد', await f('deal_on'), 'sx:m:deal'), sw('گزارش هفتگی', await f('rep_on'), 'sx:m:rep')],
    back())];
}
export async function inboxView(uid) {
  const rows = await all('SELECT name,cat,un,snip FROM sb_inbox WHERE uid=:u AND last_in>0 ORDER BY last_in DESC LIMIT 40', { u: uid });
  const by = {}; for (const r of rows) (by[r.cat] ||= []).push(r);
  const L = ['📥 <b>صندوق هوشمند</b>'];
  for (const c of ['urgent', 'need', 'biz', 'friend', 'other', 'spam']) if (by[c]) L.push('', `${CATS[c]} (${faNum(by[c].length)})`, ...by[c].slice(0, 5).map(r => `${r.un ? '🔴' : '✅'} ${esc(r.name || '؟')}: ${esc(r.snip.slice(0, 50))}`));
  if (L.length === 1) L.push('هنوز پیامی نیامده.');
  return [L.join('\n'), kb(back('sx:i'))];
}

// ───── 🌐 ترجمه ─────
export async function trView(uid) {
  const on = await flagOn(uid, 'tr_on');
  return [panel('🌐 ترجمه', [
    'پیام‌های مخاطب به زبان خارجی را خودکار به فارسی ترجمه و در پیوی ربات نشان می‌دهد.',
    '',
    `${dot(on)} ترجمهٔ خودکار: ${on ? 'روشن' : 'خاموش'}`,
  ], [
    'در چت بنویس:',
    '«ترجمه» (ریپلای روی یک پیام) · «ترجمه به آلمانی» (پیام‌های خروجی‌ات به آن زبان می‌روند) · «ترجمه خاموش»',
  ].join('\n')), kb([sw('ترجمه', on, 'sx:m:tr')], back())];
}

// ───── 🧠 مغز ─────
export async function brainView(uid) {
  const rem = (await remsOf(uid)).length, auto = await flagOn(uid, 'rem_auto');
  return [panel('🧠 مغز', [
    'جایی برای یادداشت، یادآور و جستجو در گفتگوها.',
    '',
    `🧠 ${faNum(await brainCount(uid))} یادداشت · ⏰ ${faNum(rem)} یادآور`,
    `${dot(auto)} <b>یادآور خودکار</b>: اگر به کسی بگویی «فردا جواب می‌دم»، خودش یادآور می‌سازد`,
  ], [
    '«یادآوری فردا ساعت ۱۰ زنگ بزن» · «یادداشت …» · «یادداشت‌ها» · «یادآورها»',
    '«جستجو …» (در گفتگوها و یادداشت‌ها) · «جستجوی وب …»',
    'ℹ️ تلگرام تایمر ندارد: یادآور با اولین فعالیت ربات بعد از رسیدن وقتش می‌رسد.',
  ].join('\n')),
  kb([go('🧠 یادداشت‌ها', 'sx:m:brain'), go('⏰ یادآورها', 'sx:m:rems')], [sw('یادآور خودکار', auto, 'sx:m:rem')], back())];
}

// ───── 🛡 امنیت ─────
export async function secuView(uid) {
  const p = await getP(uid), a = alertsOf(p);
  const mu = (await get('SELECT COUNT(*) AS n FROM sb_peers WHERE uid=:u AND mute=1', { u: uid })).n;
  return [panel('🛡 امنیت', [
    `${dot(p.anti)} <b>ضدحذف</b>: پیام حذف‌شده یا ویرایش‌شدهٔ مخاطب را در پیوی ربات نشان می‌دهد`,
    `🔔 <b>هشدار کلمه</b>: ${a.length ? a.map(esc).join('، ') : 'هیچ'} — اگر مخاطب این کلمه‌ها را بنویسد خبر می‌دهم`,
    `🔕 <b>بی‌صدا</b>: ${faNum(mu)} مخاطب (پاسخ خودکار برایشان نمی‌رود)`,
  ], [
    '«هشدار قیمت» · «حذف هشدار قیمت» — در چت بنویس.',
    'روی پیام مخاطب ریپلای کن و بنویس «بی‌صدا» یا «صدا».',
  ].join('\n')),
  kb([sw('ضدحذف', p.anti, 'sx:t:anti'), btn('🧹 پاک‌کردن لاگ', 'sx:clr', 'danger')], back())];
}

// ───── ⚙️ بیشتر ─────
const STYLE_FA = { '': 'خاموش', bold: 'درشت', italic: 'کج', code: 'تک‌فاصله', blockquote: 'نقل‌قول' };
export async function moreView(uid) {
  const st = (await get('SELECT style FROM sb_selfs WHERE uid=:u', { u: uid }))?.style || '';
  return [panel('⚙️ بیشتر', [
    `✍️ <b>استایل</b> (${STYLE_FA[st] || 'خاموش'}): شکل نوشتهٔ پاسخ‌هایی که سلف می‌فرستد؛ با هر لمس عوض می‌شود`,
    '📊 <b>آمار</b>: پیام‌های امروز و هفته، فعال‌ترین مخاطب‌ها',
    '📖 <b>راهنما</b>: همهٔ دستورهای داخل چت، دسته‌بندی‌شده',
  ]), kb([go(`✍️ استایل: ${STYLE_FA[st] || 'خاموش'}`, 'sb:style'), go('📊 آمار', 'sx:stats')], [go('📖 راهنما', 'sx:hlp')], back())];
}
export async function statsView(uid) {
  const k = dayKey();
  const days = await all('SELECT k,n FROM sb_stat WHERE k>=:a AND k<=:b ORDER BY k DESC', { a: `${uid}:${k - 6}`, b: `${uid}:${k}` });
  const sum = days.reduce((a, r) => a + r.n, 0), today = days.find(r => r.k === `${uid}:${k}`)?.n || 0;
  const peers = (await get('SELECT COUNT(*) AS n FROM sb_peers WHERE uid=:u', { u: uid })).n;
  const top = await all('SELECT name,n FROM sb_peers WHERE uid=:u AND n>0 ORDER BY n DESC LIMIT 5', { u: uid });
  return [panel('📊 آمار', [`📥 پیام دریافتی امروز: ${faNum(today)}`, `📅 ۷ روز اخیر: ${faNum(sum)}`, `👥 مخاطب‌ها: ${faNum(peers)}`, ...(top.length ? ['', '🏆 فعال‌ترین‌ها:', ...top.map((r, i) => `${faNum(i + 1)}. ${esc(r.name || '—')} (${faNum(r.n)})`)] : [])]), kb(back('sx:x'))];
}
export async function helpView() {
  return [panel('📖 راهنمای دستورها', [
    'همه را داخل چت اکانتت بنویس (پیامت به نتیجه تبدیل می‌شود).',
    '',
    '🔧 <b>ابزار</b>: ساعت · تاریخ · سکه · «عدد ۶» · «انتخاب الف | ب»',
    '💬 <b>پاسخ</b>: «پاسخ \'سلام\' علیک» · «ذخیره متن …» · ;نام · «لیست متن‌ها»',
    '🔕 <b>مخاطب</b>: «بی‌صدا» · «صدا» (ریپلای) · «دسته دوست/کاری/عادی»',
    '🤖 <b>هوش</b>: «پیشنهاد» · «تحلیل» · «منتخب» · «حذف منتخب»',
    '🧭 <b>دستیار</b>: «دستیار …» هر کاری',
    '🌐 <b>ترجمه</b>: «ترجمه» · «ترجمه به آلمانی» · «ترجمه خاموش»',
    '🧠 <b>مغز</b>: «یادآوری …» · «یادداشت …» · «جستجو …» · «جستجوی وب …» · «گزارش»',
    '🛡 <b>امنیت</b>: «هشدار کلمه» · «حذف هشدار کلمه»',
    '⏯ سلف: «سلف اف» / «سلف آن»',
  ]), kb(back('sx:x'))];
}
export const nameStatus = async uid => ({ any: await anyOn(uid), clk: await clkOn(uid), onl: await onlOn(uid) });
