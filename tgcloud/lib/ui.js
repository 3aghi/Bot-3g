import { isOwner } from './access.js';
import { b, webAppBtn, lit } from './emoji.js';
import { appUrl } from './access.js';
import * as W from './wallet/core.js';

/* زبان ربات: fa (پیش‌فرض) | en | ru — ذخیره در mk_settings با کلید lang:<uid> (همان زبان مینی‌اپ) */
export const LANGS = { fa: '🇮🇷 فارسی', en: '🇬🇧 English', ru: '🇷🇺 Русский' };
export async function getLang(uid) { try { const l = String(await W.setting('lang:' + uid, '') || ''); return LANGS[l] ? l : 'fa'; } catch { return 'fa'; } }
export const setLang = (uid, l) => W.setSetting('lang:' + uid, LANGS[l] ? l : 'fa');
const TX = {
  en: { 'ساخت ربات ممبرگیر': 'Create a member-gain bot', 'ساخت ربات': 'Create a bot', 'ربات‌های من': 'My bots', 'کیف پول': 'Wallet', 'گسترده': 'Broadcast', 'راهنما': 'Help', 'چک‌ها': 'Checks', 'لینکدونی': 'Link directory', 'سلف روی اکانتم': 'Self-bot on my account', 'پنل مالک': 'Owner panel', 'پنل کامل (مینی‌اپ)': 'Full panel (Mini App)',
    'کارخانه ربات‌سازی ساقی': 'Saghi Bot Factory', 'عزیز': '', 'نقش: مالک کارخانه': 'Role: factory owner', 'نقش: کاربر': 'Role: user', 'ربات‌های ثبت‌شده شما:': 'Your registered bots:', 'کل ربات‌ها:': 'All bots:', 'درخواست‌های در انتظار:': 'Pending requests:', 'از دکمه‌های زیر استفاده کن.': 'Use the buttons below.', 'سلام': 'Hello', 'دوست': 'friend' },
  ru: { 'ساخت ربات ممبرگیر': 'Бот для набора подписчиков', 'ساخت ربات': 'Создать бота', 'ربات‌های من': 'Мои боты', 'کیف پول': 'Кошелёк', 'گسترده': 'Рассылка', 'راهنما': 'Помощь', 'چک‌ها': 'Чеки', 'لینکدونی': 'Каталог ссылок', 'سلف روی اکانتم': 'Селф-бот на моём аккаунте', 'پنل مالک': 'Панель владельца', 'پنل کامل (مینی‌اپ)': 'Полная панель (Mini App)',
    'کارخانه ربات‌سازی ساقی': 'Фабрика ботов Saghi', 'عزیز': '', 'نقش: مالک کارخانه': 'Роль: владелец фабрики', 'نقش: کاربر': 'Роль: пользователь', 'ربات‌های ثبت‌شده شما:': 'Ваши боты:', 'کل ربات‌ها:': 'Всего ботов:', 'درخواست‌های در انتظار:': 'Заявок в ожидании:', 'از دکمه‌های زیر استفاده کن.': 'Используйте кнопки ниже.', 'سلام': 'Привет', 'دوست': 'друг' }
};
export const tr = (text, lang) => { const d = TX[lang]; if (!d) return text; let out = String(text); for (const k of Object.keys(d).sort((a, b) => b.length - a.length)) out = out.split(k).join(d[k]); return out; };

// همهٔ متن‌ها «الگو» هستند: نشانه‌هایی مثل {fire} هنگام ارسال به ایموجی سفارشی بستهٔ FinoBox تبدیل می‌شوند.
const LINE = '━━━━━━━━━━━━━━━━';

export function homeText(user, botCount = 0, ownerStats = null, lang = 'fa') {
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
  return tr(lines.join('\n'), lang);
}
export function homeKeyboard(user, miniAppUrl = appUrl(), lang = 'fa') {
  const rows = [
    [b('{users} ساخت ربات ممبرگیر', 'kind:member13', 'success')],
    [b('{plus} ساخت ربات', 'newmenu', 'success'), b('{bot} ربات‌های من', 'mine', 'primary')],
    [b('{coin} کیف پول', 'wal'), b('🌐 گسترده', 'wd:menu'), b('{bolt} راهنما', 'help')],
    [b('🧾 چک‌ها', 'ck:menu', 'success'), b('🔗 لینکدونی', 'ld:menu', 'primary')]
  ];
  rows.splice(2, 0, [b('🧩 سلف روی اکانتم', 'sb:home', 'primary')]);
  if (isOwner(user.id)) rows.splice(2, 0, [b('{hammer} پنل مالک', 'owner', 'danger')]);
  if (miniAppUrl) rows.splice(rows.length - 1, 0, [webAppBtn('{star} پنل کامل (مینی‌اپ)', miniAppUrl, 'primary')]);
  rows.push([b(LANGS[lang] ? '🌐 ' + LANGS[lang].slice(5) : '🌐 Language', 'lg:menu')]);
  const T = r => r.map(x => ({ ...x, text: tr(x.text, lang) }));
  return { inline_keyboard: lang === 'fa' ? rows : rows.map(T) };
}
export const backKb = (to = 'home', label = '{back} بازگشت') => ({ inline_keyboard: [[b(label, to)]] });
