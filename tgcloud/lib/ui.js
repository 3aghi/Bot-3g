import { isOwner } from './access.js';
import { b, webAppBtn, lit } from './emoji.js';
import { appUrl } from './app.js';

// همهٔ متن‌ها «الگو» هستند: نشانه‌هایی مثل {fire} هنگام ارسال به ایموجی سفارشی بستهٔ FinoBox تبدیل می‌شوند.
const LINE = '━━━━━━━━━━━━━━━━';

export function homeText(user, botCount = 0, ownerStats = null) {
  const owner = isOwner(user.id);
  const lines = [
    '{fire} کارخانه ربات‌سازی ساقی',
    LINE,
    `{wow} سلام ${lit(String(user.first_name || 'دوست').slice(0, 50))} عزیز`,
    owner ? '{diamond} نقش: مالک کارخانه' : '{user} نقش: کاربر',
    `{bot} ربات‌های ثبت‌شده شما: ${botCount}`,
  ];
  if (owner && ownerStats) lines.push(`{chart} کل ربات‌ها: ${ownerStats.total}`, `{clock} درخواست‌های در انتظار: ${ownerStats.pending}`);
  lines.push('', 'از دکمه‌های زیر استفاده کن.');
  return lines.join('\n');
}
export function homeKeyboard(user, miniAppUrl = appUrl()) {
  const rows = [
    [b('{users} ساخت ربات ممبرگیر', 'kind:member13', 'success')],
    [b('{plus} ساخت ربات', 'newmenu', 'success'), b('{bot} ربات‌های من', 'mine', 'primary')],
    [b('{coin} کیف پول', 'wal'), b('🌐 گسترده', 'wd:menu'), b('{bolt} راهنما', 'help')],
    [b('🧾 چک‌ها', 'ck:menu', 'success'), b('🔗 لینکدونی', 'ld:menu', 'primary')]
  ];
  rows.splice(2, 0, [b('🧩 سلف روی اکانتم', 'sb:home', 'primary')]);
  if (isOwner(user.id)) rows.splice(2, 0, [b('{hammer} پنل مالک', 'owner', 'danger')]);
  if (miniAppUrl) rows.splice(rows.length - 1, 0, [webAppBtn('{star} پنل کامل (مینی‌اپ)', miniAppUrl, 'primary')]);
  return { inline_keyboard: rows };
}
export const backKb = (to = 'home', label = '{back} بازگشت') => ({ inline_keyboard: [[b(label, to)]] });
