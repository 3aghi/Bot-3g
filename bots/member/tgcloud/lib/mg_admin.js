// پنل مدیریت ممبرگیر (مالک/ادمین‌ها).
import * as C from './mg_core.js';
import { hasCreds, loggedIn as hasLogged } from './account.js';
import * as T from './mg_traits.js';
import { show, stGet, stSet, stClear, sendBanner } from './mg_user.js';
// import نام‌دار (نه destructure) تا حلقهٔ import در بستهٔ Serverless مشکلی نسازد
import { all, get, run, now, esc, send, answer, tg, getS, putS, kvGet, kvSet, kvDel, ownerId, money, B, K, P, HOME, S, Sf, F, user, isAdmin } from './mg_core.js';

const NUM = [['referral_reward', '👥 پاداش هر دعوت (💎)'], ['referral_premium_bonus', '⭐ پاداش اضافهٔ دعوت پرمیوم (💎)'], ['first_login_reward', '🎁 پاداش ورود (💎)'], ['daily_reward_amount', '🎁 مقدار جایزهٔ روزانه (💎)'], ['level_bonus_mult', '🏅 ضریب بونوس سطح‌ها'],
  ['transfer_fee_pct', '💸 کارمزد انتقال (٪)'], ['transfer_min', '🔄 حداقل انتقال (💎)'], ['member_min_price', '📉 حداقل قیمت هر عضو'], ['member_max_price', '📈 حداکثر قیمت هر عضو'], ['member_min_qty', '🔻 حداقل تعداد آگهی'], ['member_max_qty', '🔺 حداکثر تعداد آگهی'],
  ['tax_pct', '🏛 مالیات سفارش (٪، سوخت)'], ['order_expiry_minutes', '⏳ مهلت آگهی (دقیقه؛ ۰=ندارد)'], ['reaction_price_10', '👍 قیمت ری‌اکشن معمولی (هر ۱۰ تا)'], ['reaction_premium_price_10', '👑 قیمت ری‌اکشن پرمیوم (هر ۱۰ تا)'], ['reaction_max_quantity', '❤️ حداکثر تعداد ری‌اکشن هر سفارش'], ['reaction_tax_pct', '❤️ مالیات ری‌اکشن (٪)'], ['qm_price', '⚡ قیمت هر عضو در سفارش سریع'], ['qm_tax_pct', '⚡ مالیات سفارش سریع (٪)'], ['ton_rate', '💱 نرخ: هر 1 TON چند 💎'], ['ton_min', '📉 حداقل واریز TON'], ['stars_min_reward', '⭐ حداقل پاداش هر ⭐ (💎)'], ['stars_min_qty', '⭐ حداقل تعداد ⭐ آگهی'], ['stars_max_qty', '⭐ حداکثر تعداد ⭐ آگهی'], ['stars_claim_minutes', '⭐ مهلت دونیت پس از ثبت‌نام (دقیقه)']];
// نسخهٔ بدون اکانت (Serverless): کلیدهای وابسته به اکانت و ری‌اکشن نمایش داده نمی‌شوند.
const hidden = k => !!globalThis.__saghiNoAccount && (C.ACCT_FLAGS.has(k) || k === 'reaction_orders_enabled');
const FLAGS = [['reaction_orders_enabled', '❤️ سفارش ری‌اکشن'], ['stars_enabled', '⭐ آگهی دونیت استارز (نیازمند اکانت)'], ['levels_enabled', '🏅 سطح‌ها و بونوس (نیازمند اکانت)'], ['strict_join', '🛡 پاداش فقط برای عضو جدید از لینک آگهی'], ['daily_reward_enabled', '🎁 جایزهٔ روزانه'], ['daily_auto_enabled', '📨 ارسال خودکار جایزهٔ روزانه (ساعت ۰۰:۰۵ تهران)'], ['transfer_enabled', '🔄 انتقال بین کاربران'], ['user_cancel_refund', '💸 بازگشت 💎 با لغو توسط خود کاربر'], ['order_expire_refund', '↩️ بازگشت 💎 آگهی منقضی'], ['levels_enabled', '🏅 سطح‌ها'],
  ['join_required_enabled', '📢 جوین اجباری'], ['captcha_enabled', '🧩 کپچا'], ['phone_enabled', '📱 تأیید شماره'], ['ton_enabled', '💎 شارژ با TON']];
const TXT = { daily_reward_text: '📝 متن جایزهٔ روزانه', ton_address: '👛 آدرس کیف پول TON', toncenter_key: '🔑 کلید toncenter (اختیاری)', support_target: '🆘 پشتیبانی (@یوزرنیم/لینک/آیدی)', qm_packs: '⚡ بسته‌های سفارش سریع (مثل 10,25,100)' };
// تنظیم پیشنهادی: نقطهٔ شروع است، نه نتیجهٔ آزمایش روی کاربر واقعی.
const PRESET = [['referral_reward', 2], ['referral_premium_bonus', 2], ['first_login_reward', 1], ['daily_reward_amount', 0.5], ['member_min_price', 0.5], ['qm_price', 1], ['qm_tax_pct', 15]];
async function adviceView(note = null) {
  const lines = []; for (const [k, v] of PRESET) { const cur = await Sf(k); lines.push(`${Math.abs(cur - v) < 1e-9 ? '✅' : '➜'} ${NUM.find(n => n[0] === k)[1]}: الان <b>${money(cur)}</b> ← پیشنهاد <b>${money(v)}</b>`); }
  return [P('💡 تنظیم پیشنهادی', note, ...lines, { hint: 'این اعداد نقطهٔ شروع‌اند (با فرض هر ۱ TON = ۱۰۰۰ 💎). دکمهٔ اعمال فقط همین مقدارها را عوض می‌کند.' }), K([B('✅ اعمال تنظیمات پیشنهادی', 'admin:advice:ok', 'success')], [B('🔙 بازگشت', 'admin:sec:rew', 'danger')])];
}
async function bannerView(note = null) {
  return [P('🖼 بنر دعوت', note, `متن: ${(await getS('banner_text', '')) ? 'دلخواه ✓' : 'پیش‌فرض'}`, `عکس: ${(await getS('banner_photo', '')) ? 'دارد ✓' : 'ندارد'}`, { hint: 'لینک دعوت هر کاربر خودکار زیر متن اضافه می‌شود.' }),
    K([B('📝 تنظیم متن', 'admin:banner:text'), B('🖼 تنظیم عکس', 'admin:banner:photo')], [B('♻️ متن پیش‌فرض', 'admin:banner:deftext'), B('🗑 حذف عکس', 'admin:banner:delphoto', 'danger')], [B('👁 پیش‌نمایش', 'admin:banner:preview', 'success')], [B('🔙 پنل', 'admin:home', 'danger')])];
}
const onoff = v => (v ? '✅' : '⛔');

// ── بخش‌بندی پنل: هر دکمهٔ صفحهٔ اصلی یک بخش است و فقط چیزهای مربوط به خودش را دارد ──
const DESC = {
  referral_reward: 'پاداش دعوت‌کننده برای هر عضو جدیدی که با لینکش بیاید', referral_premium_bonus: 'پاداش اضافه وقتی دعوت‌شده تلگرام پرمیوم دارد', first_login_reward: 'هدیهٔ ورود اول به هر کاربر', daily_reward_amount: 'مقدار جایزهٔ هر روز', level_bonus_mult: 'ضریب بونوس همهٔ سطح‌ها (۱ = عادی)',
  daily_reward_enabled: 'کاربر هر روز یک‌بار دکمهٔ جایزه را می‌زند', daily_auto_enabled: 'جایزه خودش هر شب ۰۰:۰۵ برای همه فرستاده می‌شود', levels_enabled: 'سطح‌بندی کاربران و بونوس هر سطح (نیازمند اکانت)', strict_join: 'پاداش دعوت فقط وقتی داده می‌شود که فرد تازه از لینک آگهی عضو شده باشد', daily_reward_text: 'پیامی که همراه جایزهٔ روزانه می‌رود',
  member_min_price: 'کمترین قیمتی که برای هر عضو می‌شود گذاشت', member_max_price: 'بیشترین قیمت هر عضو', member_min_qty: 'کمترین تعداد عضو در یک آگهی', member_max_qty: 'بیشترین تعداد عضو در یک آگهی', tax_pct: 'درصدی که از هر سفارش کم و سوخت می‌شود', order_expiry_minutes: 'بعد از این مدت آگهی بسته می‌شود (۰ = بدون مهلت)', qm_price: 'قیمت هر عضو در بسته‌های آمادهٔ ۱۰/۲۵/۱۰۰', qm_tax_pct: 'مالیات بسته‌های آماده', qm_packs: 'تعدادهای بسته‌های آماده، مثل 10,25,100',
  order_expire_refund: 'اگر آگهی منقضی شد باقی‌ماندهٔ 💎 به سازنده برمی‌گردد', user_cancel_refund: 'اگر کاربر خودش آگهی را لغو کرد 💎 باقی‌مانده برمی‌گردد',
  transfer_fee_pct: 'کارمزدی که از هر انتقال کم می‌شود', transfer_min: 'کمترین مقدار قابل انتقال', transfer_enabled: 'کاربران بتوانند 💎 به هم بدهند',
  reaction_price_10: 'قیمت هر ۱۰ ری‌اکشن معمولی', reaction_premium_price_10: 'قیمت هر ۱۰ ری‌اکشن پرمیوم', reaction_max_quantity: 'بیشترین ری‌اکشن در یک سفارش', reaction_tax_pct: 'مالیات سفارش ری‌اکشن', reaction_orders_enabled: 'فروش ری‌اکشن به کاربران', stars_enabled: 'آگهی دونیت ⭐ (نیازمند اکانت)', stars_min_reward: 'کمترین پاداش هر ⭐ برای دونیت‌کننده', stars_min_qty: 'کمترین ⭐ یک آگهی', stars_max_qty: 'بیشترین ⭐ یک آگهی', stars_claim_minutes: 'مهلت دونیت بعد از ثبت‌نام',
  ton_rate: 'هر ۱ TON چند 💎 می‌شود', ton_min: 'کمترین واریز TON', ton_enabled: 'شارژ خودکار با واریز TON', ton_address: 'آدرس کیف پولی که واریزها به آن می‌آید', toncenter_key: 'کلید اختیاری برای سرعت بررسی واریز',
  join_required_enabled: 'کاربر باید عضو کانال‌های زیر باشد', captcha_enabled: 'سؤال ساده برای تشخیص ربات', phone_enabled: 'کاربر شمارهٔ خودش را تأیید می‌کند', support_target: 'یوزرنیم/لینک پشتیبانی که کاربر می‌بیند',
  'admin:gates': 'کانال‌هایی که کاربر باید عضو شود', 'admin:receipt': 'کانالی که آگهی‌ها آنجا ارسال می‌شود', 'admin:bc': 'یک پیام برای همهٔ کاربران', 'admin:banner': 'عکس و متن دعوت', 'admin:admins': 'کسانی که به پنل دسترسی دارند', 'admin:lvl:0': 'هدیه و درصد بونوس هر سطح', 'admin:rules': 'پاداش دعوت دوستان گیفت‌دار/لول‌دار', 'admin:advice': 'عددهای پیشنهادی شروع',
};
const SEC = {
  rew: { t: '💎 پاداش‌ها', d: 'هر چیزی که کاربر 💎 رایگان می‌گیرد.', nums: ['referral_reward', 'referral_premium_bonus', 'first_login_reward', 'daily_reward_amount', 'level_bonus_mult'], flags: ['daily_reward_enabled', 'daily_auto_enabled', 'levels_enabled', 'strict_join'], txts: ['daily_reward_text'],
    extra: async () => [...(globalThis.__saghiNoAccount ? [] : [[B('📋 مدیریت سطح‌ها (هدیه و درصد)', 'admin:lvl:0', 'primary')]]), ...((await hasCreds()) ? [[B('🎁 پاداش گیفت/لول دوستان', 'admin:rules')]] : []), [B('💡 تنظیم پیشنهادی', 'admin:advice', 'success')]] },
  ord: { t: '🛒 قیمت و سفارش', d: 'قیمت ممبر، تعداد، مالیات، مهلت و بسته‌های سریع.', nums: ['member_min_price', 'member_max_price', 'member_min_qty', 'member_max_qty', 'tax_pct', 'order_expiry_minutes', 'qm_price', 'qm_tax_pct'], flags: ['order_expire_refund', 'user_cancel_refund'], txts: ['qm_packs'] },
  xfer: { t: '🔄 انتقال بین کاربران', d: 'کاربران بتوانند 💎 به هم بدهند؟', nums: ['transfer_fee_pct', 'transfer_min'], flags: ['transfer_enabled'], txts: [] },
  rx: { t: '❤️ ری‌اکشن و ⭐ استارز', d: 'فروش ری‌اکشن معمولی/پرمیوم و آگهی دونیت استارز.', nums: ['reaction_price_10', 'reaction_premium_price_10', 'reaction_max_quantity', 'reaction_tax_pct', 'stars_min_reward', 'stars_min_qty', 'stars_max_qty', 'stars_claim_minutes'], flags: ['reaction_orders_enabled', 'stars_enabled'], txts: [] },
  ton: { t: '💳 شارژ با TON', d: 'کاربران با TON کیف پولشان را شارژ کنند.', nums: ['ton_rate', 'ton_min'], flags: ['ton_enabled'], txts: ['ton_address', 'toncenter_key'] },
  lock: { t: '🛡 شرایط ورود', d: 'کاربر قبل از استفاده چه کارهایی باید بکند؟', nums: [], flags: ['join_required_enabled', 'captcha_enabled', 'phone_enabled'], txts: [],
    extra: async () => [[B('📢 کانال‌های جوین اجباری', 'admin:gates')], [B('🧾 کانال آگهی‌ها', 'admin:receipt')]] },
  talk: { t: '📣 ارتباط با کاربران', d: 'پیام همگانی، بنر دعوت، پشتیبانی و ادمین‌ها.', nums: [], flags: [], txts: ['support_target'],
    extra: async () => [[B('📣 پیام همگانی', 'admin:bc'), B('🖼 بنر دعوت', 'admin:banner')], ...(ownerId() ? [[B('🛡 ادمین‌ها', 'admin:admins')]] : [])] },
};
const secOf = k => Object.keys(SEC).find(g => SEC[g].nums.includes(k) || SEC[g].flags.includes(k) || SEC[g].txts.includes(k)) || 'rew';
const shortName = l => l.replace(/\s*[(（][^)）]*[)）]/g, '').replace(/\s*\(.*$/, '').trim();
async function secView(g) {
  const S_ = SEC[g]; if (!S_) return homeView();
  const rows = [], lines = [];
  for (const k of S_.flags) { const f = FLAGS.find(x => x[0] === k); if (f && !hidden(k)) { const on = await F(k); rows.push([B(`${onoff(on)} ${shortName(f[1])}`.slice(0, 40), `admin:flag:${k}`)]); lines.push(`${onoff(on)} <b>${esc(shortName(f[1]))}</b> — ${esc(DESC[k] || f[1])}`); } }
  for (const k of S_.nums) { const n = NUM.find(x => x[0] === k); if (n) { rows.push([B(shortName(n[1]).slice(0, 40), `admin:set:${k}`)]); lines.push(`✏️ <b>${esc(shortName(n[1]))}</b> — ${esc(DESC[k] || '')} (الان: <b>${money(await Sf(k))}</b>)`); } }
  for (const k of S_.txts) { rows.push([B(shortName(TXT[k]).slice(0, 40), `admin:txt:${k}`)]); lines.push(`📝 <b>${esc(shortName(TXT[k]))}</b> — ${esc(DESC[k] || '')}${(await getS(k, '')) ? ' (تنظیم شده ✓)' : ''}`); }
  if (S_.extra) { const ex = await S_.extra(); rows.push(...ex); for (const r of ex) for (const b of r) if (DESC[b.callback_data]) lines.push(`${b.text} — ${DESC[b.callback_data]}`); }
  if (g === 'rew') { const [ic, nm] = await C.currency(); rows.unshift([B(`💱 ارز ربات: ${nm} ${ic}`, 'admin:cur')]); }
  rows.push([B('🔙 پنل', 'admin:home', 'danger')]);
  return [P(S_.t, S_.d, '', ...lines, { hint: 'روی دکمه بزن؛ توضیح هر دکمه همین‌جا بالاست.' }), K(...rows)];
}
async function homeView() {
  const n = async (q, p) => Number((await get(q, p)).n || 0), t24 = now() - 86400;
  const st = { users: await n('SELECT COUNT(*) AS n FROM users'), a24: await n('SELECT COUNT(*) AS n FROM users WHERE last_seen>:t', { t: t24 }), open: await n("SELECT COUNT(*) AS n FROM orders WHERE status='open'"), done: await n("SELECT COUNT(*) AS n FROM orders WHERE status='done'"),
    joins: await n('SELECT COUNT(*) AS n FROM order_claims'), paid: await n("SELECT COALESCE(SUM(amount),0) AS n FROM transactions WHERE kind='member_earning'"), bal: await n('SELECT COALESCE(SUM(balance),0) AS n FROM users'), ton: await n("SELECT COALESCE(SUM(usd),0) AS n FROM ton_tx WHERE status='paid'"), ban: await n('SELECT COUNT(*) AS n FROM users WHERE banned=1'), bl: await n('SELECT COUNT(*) AS n FROM blocked_chats') };
  return [P('⚙️ پنل مالک ممبرگیری', `👥 کاربران: <b>${st.users}</b> | فعال ۲۴ساعت: <b>${st.a24}</b>`, `📦 آگهی باز: <b>${st.open}</b> | تکمیل‌شده: <b>${st.done}</b>`, `✅ عضویت‌های تأییدشده: <b>${st.joins}</b> | پرداختی به اعضا: <b>${money(st.paid)}💎</b>`, `💳 مجموع موجودی کاربران: <b>${money(st.bal)}💎</b> | شارژ TON: <b>${money(st.ton)}💎</b>`, `🚫 کاربر مسدود: <b>${st.ban}</b> | چت مسدود: <b>${st.bl}</b>`, '', '<b>دکمه‌ها:</b>', '👤 <b>کاربران</b> — جستجو، موجودی، مسدود کردن', '📦 <b>آگهی‌ها</b> — آگهی‌های باز و بسته', '💎 <b>پاداش‌ها</b> — دعوت، ورود، جایزهٔ روزانه، سطح‌ها', '🛒 <b>قیمت و سفارش</b> — قیمت و تعداد عضو، مالیات، مهلت', '❤️ <b>ری‌اکشن و ⭐ استارز</b> — فروش ری‌اکشن و دونیت', '💳 <b>شارژ با TON</b> — واریز و نرخ', '🛡 <b>شرایط ورود</b> — جوین اجباری، کپچا، شماره', '🔄 <b>انتقال</b> — 💎 دادن بین کاربران', '📣 <b>ارتباط</b> — پیام همگانی، بنر، پشتیبانی، ادمین‌ها', '🚫 <b>چت‌های مسدود</b> / 🧾 <b>لاگ</b> / 🏷 <b>نسخه‌ها</b> — ابزارهای جانبی'),
    K([B('👤 کاربران', 'admin:user'), B('📦 آگهی‌ها', 'admin:orders')], [B('💎 پاداش‌ها', 'admin:sec:rew', 'success'), B('🛒 قیمت و سفارش', 'admin:sec:ord', 'success')], [...(globalThis.__saghiNoAccount ? [] : [B('❤️ ری‌اکشن و ⭐ استارز', 'admin:sec:rx', 'success')]), B('💳 شارژ با TON', 'admin:sec:ton', 'success')], [B('🛡 شرایط ورود', 'admin:sec:lock', 'primary'), B('🔄 انتقال', 'admin:sec:xfer', 'primary')], [B('📣 ارتباط با کاربران', 'admin:sec:talk', 'primary'), B('🚫 چت‌های مسدود', 'admin:blocks')], [B('🧾 لاگ', 'admin:audit'), B('🏷 نسخه‌ها', 'admin:plans')], ...(ownerId() === 0 || !(await hasCreds()) ? [] : [[B('👤 اکانت (نسخهٔ حرفه‌ای)', 'admin:acct')]]), [B('🏠 منوی کاربری', 'home', 'danger')])];
}
async function userCard(id) {
  const u = await user(id); if (!u) return ['❌ کاربر پیدا نشد.', K([B('🔙', 'admin:user', 'danger')])];
  const s = await C.summary(id);
  return [P('👤 کاربر', `🆔 <code>${u.id}</code> ${u.username ? '@' + u.username : ''}\nنام: ${esc(u.first_name)}`, `💎 موجودی: <b>${money(u.balance)}💎</b> • 🏅 سطح ${u.level}`, `📢 عضویت: ${s.joined} • 👥 دوستان: ${s.refs}/${s.refs_all}`, `وضعیت: ${u.banned ? '🚫 مسدود' : '🟢 عادی'}`),
    K([B('➕ افزودن 💎', `admin:bal:${id}:a`, 'success'), B('➖ کسر 💎', `admin:bal:${id}:s`, 'danger')], [B(u.banned ? '✅ رفع مسدودی' : '🚫 مسدود کردن', `admin:ban:${id}`, u.banned ? 'success' : 'danger')], [B('🔙 کاربران', 'admin:user', 'danger')])];
}

export async function adminCb(c) {
  const uid = c.uid; if (!(await isAdmin(uid))) { await answer(c.q, '⛔', true); return true; }
  const a = c.q.data.split(':'), x = a[1]; await answer(c.q);
  const V = async (t, k) => show(c, t, k);
  if (x === 'home') { await stClear(uid); const [t, k] = await homeView(); return V(t, k); }
  if (x === 'advice') {
    let note = null;
    if (a[2] === 'ok') { for (const [k, v] of PRESET) await putS(k, String(v)); await C.audit(uid, 'advice_apply', PRESET.map(p => p[0]).join(',')); note = '✅ اعمال شد.'; }
    await stClear(uid); const [t, k] = await adviceView(note); return V(t, k);
  }
  if (x === 'banner') {
    const op = a[2], back = K([B('❌ انصراف', 'admin:banner', 'danger')]);
    if (op === 'text') { await stSet(uid, 'abtext'); return V(P('📝 متن بنر', { hint: 'متن دلخواه را بفرستید (حداکثر ۷۰۰ نویسه):' }), back); }
    if (op === 'photo') { await stSet(uid, 'abphoto'); return V(P('🖼 عکس بنر', { hint: 'عکس را به‌صورت «عکس» (نه فایل) بفرستید:' }), back); }
    if (op === 'preview') await sendBanner(c.chat, uid);
    if (op === 'deftext') await putS('banner_text', '');
    if (op === 'delphoto') await putS('banner_photo', '');
    await stClear(uid); const [t, k] = await bannerView(); return op === 'preview' ? send(c.chat, t, k) : V(t, k);
  }
  if (x === 'rules') return T.rulesCb(c, a, V);
  if (x === 'plans') {
    const cur = { free: '🆓 رایگان', paid: '💳 پولی', royal: '👑 حرفه‌ای' }[C.plan()];
    return V(P('🏷 مقایسهٔ نسخه‌ها', `نسخهٔ فعلی این ربات: <b>${cur}</b>`, null,
      ['🆓 <b>رایگان</b>: کارمزد ۲۰٪، بسته‌های ثابت، بدون ابزار مدیریتی کامل', '', '💳 <b>پولی</b>: همهٔ ابزار مدیریت (ارسال همگانی، جوین، تنظیمات، پشتیبانی) و بدون کارمزد', '',
        '👑 <b>حرفه‌ای</b>: همهٔ پولی + لول، فروش با استارز، سفارش ری‌اکشن، پاداش گیفت/لول، پاداش روزانه خودکار و ورود اکانت'].join('\n')), K([B('🔙 پنل', 'admin:home', 'danger')]));
  }
  if (x === 'sec') { const [t, k] = await secView(a[2]); return V(t, k); }
  if (x === 'money') { const [t, k] = await secView('rew'); return V(t, k); }
  if (x === 'cur') { const L = C.CURRENCIES, now_ = await C.currency(); await putS('currency', L[(L.indexOf(now_) + 1) % L.length][0]); await C.audit(uid, 'flag', 'currency'); const [t, k] = await secView('rew'); return V(t, k); }
  if (x === 'settings') { const [t, k] = await secView('lock'); return V(t, k); }
  if (x === 'flag') { const k = a[2]; if (C.ACCT_FLAGS.has(k) && !(await F(k)) && !(await hasLogged())) { await answer(c.q, '⚠️ اول اکانت را وصل کنید (پنل ← اکانت)؛ این قابلیت بدون اکانت کار نمی‌کند.', true); return true; } if (FLAGS.some(f => f[0] === k)) { await putS(k, (await F(k)) ? '0' : '1'); if (k === 'ton_enabled' && (await F(k)) && !Number(await getS('ton_since', '0'))) await putS('ton_since', now()); await C.audit(uid, 'flag', k); } const [t, kk] = await secView(secOf(k)); return V(t, kk); }
  if (x === 'lvl' && a[2] !== 'e') { const [t, k] = await lvlView(Math.max(0, Number(a[2]) || 0)); return V(t, k); }
  if (x === 'lvl') { const n = Number(a[3]); if (!(n >= 2 && n <= C.MAX_LEVEL)) return true; const [t, k] = await lvlEditView(n); return V(t, k); }
  if (x === 'set') { const k = a[2], lm = LVK.exec(k || ''); if (!lm && !NUM.some(n => n[0] === k)) return true; if (lm && !(Number(lm[2]) >= 2 && Number(lm[2]) <= C.MAX_LEVEL)) return true; await stSet(uid, 'aset', { k }); const lbl = lm ? `${lm[1] === 'gift' ? '🎁 هدیه' : '✨ درصد بونوس'} سطح ${lm[2]}` : NUM.find(n => n[0] === k)[1]; return V(P('✏️ مقدار جدید', `${lbl}\nفعلی: <b>${money(lm ? (lm[1] === 'gift' ? await C.giftOf(Number(lm[2])) : await C.pctOf(Number(lm[2]))) : await Sf(k))}</b>`, { hint: 'عدد جدید را بفرستید:' }), K([B('❌ انصراف', `admin:sec:${secOf(k)}`, 'danger')])); }
  if (x === 'txt') { const k = a[2]; if (!TXT[k]) return true; await stSet(uid, 'atxt', { k }); return V(P('✏️ ' + TXT[k], `فعلی: <code>${esc((await getS(k, '')) || '—')}</code>`, { hint: 'مقدار جدید را بفرستید (برای پاک کردن «-»):' }), K([B('❌ انصراف', `admin:sec:${secOf(k)}`, 'danger')])); }
  if (x === 'user') { await stSet(uid, 'auser'); return V(P('👤 کاربران', { hint: 'آیدی عددی یا @username کاربر را بفرستید:' }), K([B('🔙 پنل', 'admin:home', 'danger')])); }
  if (x === 'ucard') { const [t, k] = await userCard(Number(a[2])); return V(t, k); }
  if (x === 'bal') { await stSet(uid, 'abal', { id: Number(a[2]), sign: a[3] }); return V(P(a[3] === 'a' ? '➕ افزودن 💎' : '➖ کسر 💎', `کاربر <code>${a[2]}</code>`, { hint: 'مقدار را بفرستید:' }), K([B('❌ انصراف', `admin:ucard:${a[2]}`, 'danger')])); }
  if (x === 'ban') { const id = Number(a[2]), u = await user(id); if (u) { await run('UPDATE users SET banned=:b WHERE id=:i', { b: u.banned ? 0 : 1, i: id }); await C.audit(uid, 'ban', `${id}:${u.banned ? 0 : 1}`); } const [t, k] = await userCard(id); return V(t, k); }
  if (x === 'orders') { const rows = await all('SELECT * FROM orders ORDER BY id DESC LIMIT 10'); return V(P('📦 آخرین آگهی‌ها', rows.length ? 'برای مدیریت یکی را بزنید:' : 'آگهی‌ای نیست.'), K(...rows.map(o => [B(`${{ open: '🟢', done: '✅', cancelled: '⛔' }[o.status]} #${o.id} · ${C.filled(o)}/${o.quantity} · ${o.target_title.slice(0, 14)}`, `order:view:${o.id}`)]), [B('🔙 پنل', 'admin:home', 'danger')])); }
  if (x === 'blockchat') { const o = await C.orderRow(Number(a[2])); if (!o) return true; const n = await C.blockChatAndClose(o.target_chat_id, o.target_title); await C.audit(uid, 'blockchat', o.target_chat_id); return V(P('🚫 چت مسدود شد', `«${esc(o.target_title)}» بلاک و ${n} آگهی بازش با بازگشت وجه بسته شد.`), K([B('🔙 پنل', 'admin:home', 'danger')])); }
  if (x === 'blocks') { const rows = await all('SELECT * FROM blocked_chats ORDER BY created_at DESC LIMIT 15'); return V(P('🚫 چت‌های مسدود', rows.length ? 'برای رفع مسدودی بزنید:' : 'موردی نیست.'), K(...rows.map(b => [B(`✅ ${b.title || b.chat_id}`.slice(0, 40), `admin:unblock:${b.chat_id}`)]), [B('🔙 پنل', 'admin:home', 'danger')])); }
  if (x === 'unblock') { await run('DELETE FROM blocked_chats WHERE chat_id=:c', { c: a.slice(2).join(':') }); const rows = await all('SELECT * FROM blocked_chats LIMIT 15'); return V(P('🚫 چت‌های مسدود', rows.length ? 'برای رفع مسدودی بزنید:' : 'موردی نیست.'), K(...rows.map(b => [B(`✅ ${b.title || b.chat_id}`.slice(0, 40), `admin:unblock:${b.chat_id}`)]), [B('🔙 پنل', 'admin:home', 'danger')])); }
  if (x === 'audit') { const rows = await all('SELECT * FROM audit ORDER BY id DESC LIMIT 20'); return V(P('🧾 لاگ مدیریت', ...(rows.map(r => `<code>${new Date((r.created_at + 12600) * 1000).toISOString().slice(5, 16).replace('T', ' ')}</code> ${r.actor_id} · ${esc(r.action)} · ${esc(r.details).slice(0, 40)}`)), ''), K([B('🔙 پنل', 'admin:home', 'danger')])); }
  if (x === 'receipt') { await stSet(uid, 'arcpt'); return V(P('🧾 کانال آگهی‌ها', `فعلی: <code>${esc((await getS('receipt_channel_id', '')) || '—')}</code>`, { hint: 'ربات باید در کانال ادمین (با دسترسی ارسال پیام) باشد. @username یا آیدی عددی کانال، یا یک پیام فورواردشده بفرستید:' }), K([B('🗑 حذف کانال', 'admin:rcpt:del'), B('🔙 پنل', 'admin:home', 'danger')])); }
  if (x === 'rcpt') { await putS('receipt_channel_id', ''); await putS('receipt_channel_url', ''); const [t, k] = await homeView(); return V(t, k); }
  if (x === 'gates') { const rows = await all('SELECT * FROM required_channels ORDER BY id'); return V(P('📢 جوین اجباری', `وضعیت: ${(await F('join_required_enabled')) ? 'روشن ✅' : 'خاموش ⛔ (از تنظیمات)'}`, ...rows.map((r, i) => `${i + 1}. ${esc(r.title)} ${r.username}`)), K(...rows.map(r => [B(`🗑 ${r.title}`.slice(0, 40), `admin:gdel:${r.id}`, 'danger')]), [B('➕ افزودن کانال', 'admin:gadd', 'success')], [B('🔙 پنل', 'admin:home', 'danger')])); }
  if (x === 'gdel') { await run('DELETE FROM required_channels WHERE id=:i', { i: Number(a[2]) }); a[1] = 'gates'; c.q.data = 'admin:gates'; return adminCb(c); }
  if (x === 'gadd') { await stSet(uid, 'agate'); return V(P('➕ کانال جوین اجباری', { hint: 'ربات باید در آن کانال ادمین باشد. @username، آیدی عددی یا یک پیام فورواردشده بفرستید:' }), K([B('❌ انصراف', 'admin:gates', 'danger')])); }
  if (x === 'bc') { await stSet(uid, 'abc'); return V(P('📣 پیام همگانی', { hint: 'پیامی که برای همهٔ کاربران ارسال شود را بفرستید:' }), K([B('❌ انصراف', 'admin:home', 'danger')])); }
  if (x === 'bcgo') return bcStep(c);
  if (x === 'admins') {
    if (uid !== ownerId()) return true; if (a[2] === 'd') await run('DELETE FROM admins WHERE user_id=:u', { u: Number(a[3]) });
    if (a[2] === 'a') { await stSet(uid, 'aadm'); return V(P('🛡 افزودن ادمین', { hint: 'آیدی عددی ادمین جدید را بفرستید:' }), K([B('❌ انصراف', 'admin:admins', 'danger')])); }
    const l = await all('SELECT user_id FROM admins'); return V(P('🛡 ادمین‌ها', 'ادمین‌ها به پنل مدیریت دسترسی دارند.'), K(...l.map(r => [B(`🗑 ${r.user_id}`, `admin:admins:d:${r.user_id}`, 'danger')]), [B('➕ افزودن', 'admin:admins:a', 'success')], [B('🔙 پنل', 'admin:home', 'danger')]));
  }
  return true;
}
async function bcStep(c) {
  const j = await kvGet('bc'); if (!j) return send(c.chat, '📣 ارسال فعالی نیست.');
  const ids = await all('SELECT id FROM users WHERE active=1 AND id>:c ORDER BY id LIMIT 25', { c: j.cursor });
  for (const u of ids) { const r = await tg('copyMessage', { chat_id: u.id, from_chat_id: j.from, message_id: j.mid }); if (r.ok) j.ok++; else { j.bad++; if (/blocked|deactivated|chat not found/i.test(r.err || '')) await run('UPDATE users SET active=0 WHERE id=:i', { i: u.id }); } j.cursor = u.id; }
  if (ids.length < 25) { await kvDel('bc'); return show(c, P('📣 ارسال همگانی تمام شد', `✅ موفق: ${j.ok} • ❌ ناموفق: ${j.bad}`), K([B('🔙 پنل', 'admin:home', 'danger')])); }
  await kvSet('bc', j, 86400); return show(c, P('📣 در حال ارسال…', `✅ ${j.ok} • ❌ ${j.bad}`, { hint: 'برای دستهٔ بعد (۲۵ نفر) دکمه را بزنید.' }), K([B('▶️ ادامه ارسال', 'admin:bcgo', 'success')]));
}

const LVK = /^lvl_(gift|pct)_(\d+)$/;
async function lvlView(page) {
  const per = 10, start = 2 + page * per, ns = []; for (let n = start; n < Math.min(start + per, C.MAX_LEVEL + 1); n++) ns.push(n);
  const mult = await Sf('level_bonus_mult'), lines = [];
  for (const n of ns) { const pc = await C.pctOf(n); lines.push(`<b>L${n}</b> 🎁 ${money(await C.giftOf(n))}💎 | ✨ ${money(pc)}٪` + (mult !== 1 ? ` (×${money(mult)} = ${money(pc * mult)}٪)` : '')); }
  const btns = ns.map(n => B(`✏️ سطح ${n}`, `admin:lvl:e:${n}`, 'primary')), rows = []; for (let i = 0; i < btns.length; i += 5) rows.push(btns.slice(i, i + 5));
  const nav = []; if (page > 0) nav.push(B('◀️ قبلی', `admin:lvl:${page - 1}`, 'primary')); if (start + per <= C.MAX_LEVEL) nav.push(B('بعدی ▶️', `admin:lvl:${page + 1}`, 'primary'));
  return [P('📋 مدیریت سطح‌ها', ...lines, { hint: 'شرط‌های سطح ثابت است؛ فقط هدیه و درصد بونوس هر سطح قابل تغییر است.' }), K(...rows, ...(nav.length ? [nav] : []), [B('🔙 بازگشت', 'admin:sec:rew', 'danger')])];
}
async function lvlEditView(n) {
  const need = C.METRICS.filter(m => C.REQ[n][m]).map(m => `${C.LABELS[m]} ${C.REQ[n][m]}`).join(' • ');
  return [P(`✏️ سطح ${n}`, `شرط‌ها: ${need}`, `🎁 هدیه: <b>${money(await C.giftOf(n))}💎</b>`, `✨ درصد بونوس: <b>${money(await C.pctOf(n))}٪</b>`),
    K([B('🎁 تغییر هدیه', `admin:set:lvl_gift_${n}`, 'success'), B('✨ تغییر درصد', `admin:set:lvl_pct_${n}`, 'success')], [B('🔙 بازگشت', `admin:lvl:${Math.floor((n - 2) / 10)}`, 'danger')])];
}
/** ارسال خودکار جایزهٔ روزانه (ساعت ۰۰:۰۵ تهران به بعد، هر بار ۲۵ نفر از tick؛ مستقل از جایزهٔ دستی). */
export async function dailyAuto() {
  if (!(await F('daily_auto_enabled'))) return false;
  const loc = new Date(Date.now() + 12600e3); if (loc.getUTCHours() === 0 && loc.getUTCMinutes() < 5) return false;
  const day = C.tehranDay(); let cur = 0;
  if ((await getS('dad_day', '')) !== day) { await putS('dad_day', day); await putS('dad_cur', '0'); } else cur = Number(await getS('dad_cur', '0')) || 0;
  const ids = await all('SELECT id FROM users WHERE active=1 AND id>:c ORDER BY id LIMIT 25', { c: cur }); if (!ids.length) return false;
  const amount = Math.max(0.1, Math.round((await Sf('daily_reward_amount')) * 100) / 100), head = (await getS('daily_reward_text', '')) || '🎁 جایزهٔ روزانه';
  for (const u of ids) {
    const ins = await all('INSERT OR IGNORE INTO kv(k,v,until) VALUES(:k,:v,:u) RETURNING k', { k: `dad:${day}:${u.id}`, v: '1', u: now() + 3 * 86400 });
    if (ins.length) { await C.addBal(u.id, amount, 'daily_auto_reward', day); await C.applyBonus(u.id, amount, `daily_auto:${day}`); await send(u.id, `${head}\n\n💎 ${money(amount)} 💎 به موجودی شما اضافه شد.`).catch(() => {}); }
    cur = u.id;
  }
  await putS('dad_cur', String(cur)); return true;
}
/** ادامهٔ خودکار ارسال همگانی از tick (بدون نیاز به فشردن دکمه). */
export async function bcAuto() {
  const j = await kvGet('bc'); if (!j) return false;
  const ids = await all('SELECT id FROM users WHERE active=1 AND id>:c ORDER BY id LIMIT 25', { c: j.cursor });
  for (const u of ids) { const r = await tg('copyMessage', { chat_id: u.id, from_chat_id: j.from, message_id: j.mid }); if (r.ok) j.ok++; else { j.bad++; if (/blocked|deactivated|chat not found/i.test(r.err || '')) await run('UPDATE users SET active=0 WHERE id=:i', { i: u.id }); } j.cursor = u.id; }
  if (ids.length < 25) { await kvDel('bc'); await send(j.from, `📣 ارسال همگانی تمام شد.\n✅ موفق: ${j.ok} • ❌ ناموفق: ${j.bad}`); return false; }
  await kvSet('bc', j, 86400); return true;
}

/** متن‌های ادمین (FSM). true اگر مصرف شد. */
export async function adminText(c, m) {
  if (!(await isAdmin(c.uid))) return false; const st = await stGet(c.uid), t = (m.text || '').trim(); if (!st.s || !st.s.startsWith('a')) return false;
  const back = d => K([B('🔙', d, 'danger')]);
  if (st.s === 'arule') return T.rulesText_(c, m, st);
  if (st.s === 'abtext') {
    if (!t || t.length > 700) { await send(c.chat, '❌ متن باید بین ۱ تا ۷۰۰ نویسه باشد.'); return true; }
    await putS('banner_text', t); await stClear(c.uid); await C.audit(c.uid, 'banner_text'); const [tt, k] = await bannerView('✅ متن ذخیره شد.'); await send(c.chat, tt, k); return true;
  }
  if (st.s === 'abphoto') {
    const ph = m.photo && m.photo.at(-1); if (!ph) { await send(c.chat, '❌ یک عکس بفرستید.'); return true; }
    await putS('banner_photo', ph.file_id); await stClear(c.uid); await C.audit(c.uid, 'banner_photo'); const [tt, k] = await bannerView('✅ عکس ذخیره شد.'); await send(c.chat, tt, k); return true;
  }
  if (st.s === 'aset') { const v = Number(t.replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))); if (!Number.isFinite(v) || v < 0) { await send(c.chat, '❌ عدد نامعتبر.'); return true; } await putS(st.d.k, String(v)); await C.audit(c.uid, 'set', `${st.d.k}=${v}`); await stClear(c.uid); const lm = LVK.exec(st.d.k); const [tt, k] = lm ? await lvlEditView(Number(lm[2])) : await secView(secOf(st.d.k)); await send(c.chat, '✅ ذخیره شد.\n\n' + tt, k); return true; }
  if (st.s === 'atxt') { const v = t === '-' ? '' : t; await putS(st.d.k, v); if (st.d.k === 'ton_address' && v && !/^[A-Za-z0-9_\-]{48}$|^-?\d:[0-9a-fA-F]{64}$/.test(v)) await send(c.chat, '⚠️ قالب آدرس TON معتبر به نظر نمی‌رسد؛ ذخیره شد ولی شارژ تا اصلاح آدرس کار نمی‌کند.'); await C.audit(c.uid, 'txt', st.d.k); await stClear(c.uid); const [tt, k] = await secView(secOf(st.d.k)); await send(c.chat, '✅ ذخیره شد.\n\n' + tt, k); return true; }
  if (st.s === 'auser') { const u = await C.findUser(t); if (!u) { await send(c.chat, '❌ کاربر پیدا نشد.'); return true; } await stClear(c.uid); const [tt, k] = await userCard(u.id); await send(c.chat, tt, k); return true; }
  if (st.s === 'abal') { const v = Number(t.replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))); if (!Number.isFinite(v) || v <= 0) { await send(c.chat, '❌ مقدار نامعتبر.'); return true; } const ok = await C.adjust(st.d.id, st.d.sign === 'a' ? v : -v, st.d.sign === 'a' ? 'admin_add' : 'admin_sub', c.uid); if (!ok) { await send(c.chat, ok === null ? '❌ کاربر نیست.' : '❌ موجودی کاربر کافی نیست.'); return true; } await C.audit(c.uid, 'balance', `${st.d.id} ${st.d.sign}${v}`); await stClear(c.uid); const [tt, k] = await userCard(st.d.id); await send(c.chat, '✅ انجام شد.\n\n' + tt, k); return true; }
  if (st.s === 'arcpt' || st.s === 'agate') {
    const [info, err] = await C.resolveTarget(m); if (!info) { await send(c.chat, '❌ ' + err); return true; }
    const [ok, why] = await C.botAdminState(info.id); if (!ok) { await send(c.chat, `❌ ${why}\nربات را ادمین کنید و دوباره بفرستید.`); return true; }
    const chat = await tg('getChat', { chat_id: info.id }); let link = (chat.r && chat.r.invite_link) || '';
    if (info.username) link = `https://t.me/${info.username.slice(1)}`; else if (!link) { const l = await tg('exportChatInviteLink', { chat_id: info.id }); link = l.ok ? l.r : ''; }
    if (st.s === 'arcpt') { await putS('receipt_channel_id', info.id); await putS('receipt_channel_url', link); await C.audit(c.uid, 'receipt', info.id); await stClear(c.uid); const [tt, k] = await homeView(); await send(c.chat, `✅ کانال آگهی‌ها: ${esc(info.title)}\n\n` + tt, k); return true; }
    await run('INSERT INTO required_channels(chat_id,title,username,invite_link) VALUES(:c,:t,:u,:l) ON CONFLICT(chat_id) DO UPDATE SET title=:t,username=:u,invite_link=:l', { c: info.id, t: info.title, u: info.username, l: link }); await C.audit(c.uid, 'gate_add', info.id); await stClear(c.uid);
    await send(c.chat, `✅ ${esc(info.title)} به جوین اجباری اضافه شد.\n(برای اعمال، «جوین اجباری» را از تنظیمات روشن کنید.)`, K([B('📢 جوین اجباری', 'admin:gates')])); return true;
  }
  if (st.s === 'aadm') { if (c.uid !== ownerId() || !/^\d{5,}$/.test(t)) { await send(c.chat, '❌ آیدی عددی بفرستید.'); return true; } await run('INSERT OR IGNORE INTO admins(user_id,added_by,created_at) VALUES(:u,:a,:t)', { u: Number(t), a: c.uid, t: now() }); await stClear(c.uid); await send(c.chat, '✅ ادمین اضافه شد.', K([B('🛡 ادمین‌ها', 'admin:admins')])); return true; }
  if (st.s === 'abc') { await stClear(c.uid); await kvSet('bc', { from: c.uid, mid: m.message_id, cursor: 0, ok: 0, bad: 0 }, 86400); await send(c.chat, '📣 پیام ثبت شد. برای شروع ارسال بزنید:', K([B('🚀 شروع ارسال', 'admin:bcgo', 'success')], [B('❌ انصراف', 'admin:home', 'danger')])); return true; }
  return false;
}
export { homeView };
