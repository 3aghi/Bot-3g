import { api } from 'sdk';

// ایموجی‌های سفارشی بستهٔ https://t.me/addemoji/FinoContent2_by_TgEmojis_bot  (@FinoBox)
// fb = ایموجی معمولی جایگزین؛ id = custom_emoji_id.
// نکته (Bot API 9.4+): ایموجی سفارشی در پیام/دکمهٔ ربات فقط وقتی نمایش داده می‌شود که مالک ربات Telegram Premium داشته باشد.
// برای همین هر ارسال/ویرایش یک بار با ایموجی سفارشی امتحان می‌شود و در صورت خطا بدون آن تکرار می‌شود.
export const E = {
  chain: { fb: '⛓', id: '5924797090071846208' },
  bolt: { fb: '⚡️', id: '5926952137157254651' },
  ok: { fb: '✅', id: '5924512711697243023' },
  warn: { fb: '❗️', id: '5926794400188341823' },
  back: { fb: '⬅️', id: '5924918800855079954' },
  star: { fb: '⭐️', id: '5926874277990113243' },
  plane: { fb: '✈️', id: '5924843522963283807' },
  heart: { fb: '❤️', id: '5926870137641639952' },
  err: { fb: '❌', id: '5924534341152547232' },
  bot: { fb: '🤖', id: '5927209409993252821' },
  user: { fb: '👤', id: '5926870167706411093' },
  users: { fb: '👥', id: '5926760573025919078' },
  next: { fb: '➡️', id: '5924708008155160369' },
  hammer: { fb: '🔨', id: '5924985952668753579' },
  diamond: { fb: '💎', id: '5924873244136971385' },
  fire: { fb: '🔥', id: '5931272298731413162' },
  moon: { fb: '🌘', id: '5931612086479100925' },
  eyes: { fb: '👀', id: '5931324963620395903' },
  chart: { fb: '📈', id: '5931631224853374266' },
  tag: { fb: '🏷', id: '5931433347120111873' },
  chat: { fb: '💬', id: '5931293984021290815' },
  gift: { fb: '🎁', id: '5933815739709398870' },
  link: { fb: '🔗', id: '5931538999020626429' },
  clock: { fb: '🕓', id: '5931485131540798698' },
  money: { fb: '💵', id: '5931498914090852197' },
  image: { fb: '🖼', id: '5931541163684142986' },
  repeat: { fb: '🔁', id: '5933497843410018713' },
  plus: { fb: '➕', id: '5956076954636525081' },
  wow: { fb: '🤩', id: '5956469213999668363' },
  inf: { fb: '♾', id: '5969801453911417195' },
  coin: { fb: '🪙', id: '6001459486051539746' },
  art: { fb: '🎨', id: '6010209326570936907' },
  d0: { fb: '0️⃣', id: '5931677567550497871' }, d1: { fb: '1️⃣', id: '5931464481338040390' },
  d2: { fb: '2️⃣', id: '5931793651926572255' }, d3: { fb: '3️⃣', id: '5931327970097504084' },
  d4: { fb: '4️⃣', id: '5931326853406006632' }, d5: { fb: '5️⃣', id: '5931287554455249059' },
  d6: { fb: '6️⃣', id: '5931603217371634833' }, d7: { fb: '7️⃣', id: '5934024784357629616' },
  d8: { fb: '8️⃣', id: '5931727616804396335' }, d9: { fb: '9️⃣', id: '5931723953197295247' }
};

/** الگوی متنی با نشانه‌هایی مثل {ok} را به { text, entities } تبدیل می‌کند (offset/length بر پایهٔ UTF-16). */
export function fmt(template) {
  const src = String(template ?? '');
  let text = '', last = 0, m;
  const entities = [], re = /\{(\w+)\}/g;
  while ((m = re.exec(src))) {
    text += src.slice(last, m.index);
    const e = E[m[1]];
    if (e) { entities.push({ type: 'custom_emoji', offset: text.length, length: e.fb.length, custom_emoji_id: e.id }); text += e.fb; }
    else text += m[0];
    last = re.lastIndex;
  }
  text += src.slice(last);
  return { text, entities };
}
/** متن کاربر را از تفسیر نشانه‌ها محافظت می‌کند. */
export const lit = s => String(s ?? '').replace(/[{}]/g, c => (c === '{' ? '﹛' : '﹜'));

/**
 * دکمهٔ شیشه‌ای رنگی (Bot API 9.4: style + icon_custom_emoji_id).
 * label می‌تواند با {نام‌ایموجی} شروع شود؛ همان به آیکن دکمه تبدیل می‌شود. style: primary | success | danger
 */
export function b(label, data, style) {
  const m = /^\{(\w+)\}\s*/.exec(String(label));
  const icon = m && E[m[1]] ? E[m[1]].id : null;
  const text = m && E[m[1]] ? String(label).slice(m[0].length) : String(label);
  return { text, callback_data: data, ...(style ? { style } : {}), ...(icon ? { icon_custom_emoji_id: icon } : {}) };
}
export function urlBtn(label, url, style) {
  const x = b(label, 'x', style); delete x.callback_data; x.url = url; return x;
}
/** دکمهٔ باز کردن مینی‌اپ داخل تلگرام (web_app) با initData امضاشده. */
export function webAppBtn(label, url, style) {
  const x = b(label, 'x', style); delete x.callback_data; x.web_app = { url }; return x;
}
/** نسخهٔ بدون آیکن/رنگ برای حالتی که سرور آن‌ها را نپذیرد. */
export function plainMarkup(markup) {
  if (!markup?.inline_keyboard) return markup;
  return { inline_keyboard: markup.inline_keyboard.map(row => row.map(({ icon_custom_emoji_id, style, ...rest }) => rest)) };
}

const errText = e => String(e?.description || e?.message || e || '');

export async function sendRich(chat_id, template, reply_markup, extra = {}) {
  const { text, entities } = fmt(template);
  try {
    return await api.sendMessage({ chat_id, text, ...(entities.length ? { entities } : {}), ...(reply_markup ? { reply_markup } : {}), ...extra });
  } catch (e) {
    return await api.sendMessage({ chat_id, text, ...(reply_markup ? { reply_markup: plainMarkup(reply_markup) } : {}), ...extra });
  }
}
export async function editRich(chat_id, message_id, template, reply_markup) {
  const { text, entities } = fmt(template);
  try {
    return await api.editMessageText({ chat_id, message_id, text, ...(entities.length ? { entities } : {}), ...(reply_markup ? { reply_markup } : {}) });
  } catch (e) {
    if (/not modified/i.test(errText(e))) return null;
    try {
      return await api.editMessageText({ chat_id, message_id, text, ...(reply_markup ? { reply_markup: plainMarkup(reply_markup) } : {}) });
    } catch (e2) {
      if (/not modified/i.test(errText(e2))) return null;
      throw e2;
    }
  }
}
