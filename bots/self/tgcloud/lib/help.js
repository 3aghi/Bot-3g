// راهنمای سلف و ۴ پلن (هماهنگ با آنچه واقعاً ساخته شده)
import { btn, kb, panel, answer, edit, send } from './kit.js';
export const TIERS = ['normal', 'pro', 'promax', 'vip'];
const NAME = { normal: '🥉 Normal', pro: '🥈 Pro', promax: '🥇 Pro Max', vip: '👑 VIP' };
const F = [
  ['normal', '💥 <b>ساعت کنار نام / بیو</b>\nساعت زندهٔ تهران کنار نام یا بیو؛ فونت اعداد (انگلیسی/فارسی/درشت) از پنل انتخاب می‌شود. پروفایلت همیشه «زنده» دیده می‌شود.'],
  ['normal', '💬 <b>پاسخ خودکار</b>\nدر هر چتی بنویس <code>پاسخ \'قیمت\' لیست قیمت‌ها…</code>؛ به هر پیام حاوی «قیمت» جواب داده می‌شود. حذف: <code>حذف پاسخ \'قیمت\'</code>. دامنه: همه‌جا / فقط گروه‌ها / فقط پیوی‌ها از پنل. چند پاسخ برای یک کلمه = تصادفی.'],
  ['normal', '🌙 <b>منشی</b>\nوقتی نیستی، به هر نفر حداکثر هر ۶ ساعت یک‌بار پیام «الان نیستم» می‌رود.'],
  ['normal', '❤️ <b>عشق / دشمن / رفیق</b>\nروی پیام یک نفر ریپلای کن و بنویس <code>تنظیم عشق</code> (یا دشمن/رفیق، با <code>پسر</code>/<code>دختر</code>/<code>پت</code>)؛ سلف به پیام‌هایش جملهٔ مخصوص آن رابطه را جواب می‌دهد. حذف: <code>حذف عشق</code>.'],
  ['normal', '🥰 <b>ری‌اکشن خودکار</b>\nروی پیام یک نفر ریپلای + <code>ری اکشن 🥰</code> ← روی همهٔ پیام‌هایش (در گروه‌های تحت نظر) ری‌اکشن می‌زند. حذف: <code>حذف ری اکشن</code>.'],
  ['normal', '👋 <b>خوشامد</b>\nخوشامد پیوی: به هر کس اولین‌بار پیام داد یک‌بار. خوشامد گروه: داخل گروه بنویس <code>خوشامد تنظیم سلام {نام_کاربر}</code> · <code>خوشامد روشن/خاموش/نمایش</code>.'],
  ['normal', '⌨️ <b>دستورهای سریع</b>\n<code>سلف اف</code> / <code>سلف آن</code> مکث و ادامه؛ <code>تاس 4</code> تاس تا رسیدن عدد دلخواه. سقف پاسخ خودکار در ساعت: Normal ۳۰ · Pro ۵۰ · Pro Max ۲۰۰ · VIP نامحدود.'],
  ['pro', '🔒 <b>جوین اجباری پیوی</b>\nهر کس در پیوی پیام بدهد و عضو کانالت نباشد، پیامش پاک می‌شود و لینک کانال را می‌گیرد؛ با نوشتن <code>معاف</code> در پیوی او معاف می‌شود. هر پیوی تازه = یک عضو برای کانال.'],
  ['promax', '📢 <b>تبچی: تبلیغ زمان‌بندی‌شده</b>\nبنر متنی، مقصدهای انتخابی (گروه/کانال‌های خودت) و فاصله (حداقل ۱۵ دقیقه). تا ۱۰ تبلیغ؛ ارسال فوری هم دارد. بین ارسال‌ها مکث هست تا اکانت محدود نشود.'],
  ['promax', '🔁 <b>فوروارد کانال</b>\nکانال مبدا را بده؛ هر پست تازه خودکار به مقصدهای انتخابی فوروارد می‌شود. اکانت باید عضو کانال مبدا باشد.'],
  ['vip', '👑 <b>VIP</b>\nهمهٔ امکانات بالا + سقف پاسخ نامحدود. (خرید خودکار گیفت در «ربات شکار گیفت» جداگانه است.)'],
];
const rank = t => TIERS.indexOf(t);
export function pages(tier, limit = 3400) {
  const head = { normal: '🥉 <b>Normal</b> — شروع و برند شخصی', pro: '🥈 <b>Pro</b> — همهٔ Normal + جوین اجباری پیوی', promax: '🥇 <b>Pro Max</b> — همهٔ Pro + تبچی و فوروارد کانال', vip: '👑 <b>VIP</b> — همهٔ امکانات + سقف نامحدود' }[tier];
  const blocks = [head, ...F.filter(([mn]) => rank(mn) <= rank(tier)).map(x => x[1])];
  const out = []; let cur = '';
  for (const b of blocks) { if (cur && cur.length + b.length + 2 > limit) { out.push(cur); cur = b; } else cur = cur ? cur + '\n\n' + b : b; }
  return cur ? [...out, cur] : out;
}
export function helpMenu() {
  return [panel('📖 راهنمای سلف', ['سلف یک دستیار خودکار روی خود حساب تلگرام توست: جواب می‌دهد، خوشامد می‌گوید، تبلیغ زمان‌بندی می‌کند. هر پلن همهٔ امکانات پلن‌های پایین‌تر را هم دارد. یک پلن را انتخاب کن:']),
    kb(TIERS.map(t => [btn(NAME[t], `s:help:${t}:0`, '')]), [btn('بازگشت', 's:home', '')])];
}
export async function helpCallback(q) {
  const [, act, tier, pg] = String(q.data || '').split(':');
  if (act !== 'help') return false;
  await answer(q);
  if (!TIERS.includes(tier)) { const [t, k] = helpMenu(); await edit(q, t, k); return true; }
  const ps = pages(tier), i = Math.min(Number(pg) || 0, ps.length - 1);
  const nav = []; if (i > 0) nav.push(btn('◀️', `s:help:${tier}:${i - 1}`, '')); if (i < ps.length - 1) nav.push(btn('▶️', `s:help:${tier}:${i + 1}`, ''));
  await edit(q, ps[i], kb(...(nav.length ? [nav] : []), [btn('پلن‌ها', 's:help', '')]));
  return true;
}
