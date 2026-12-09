import { allowed, sbHome } from '../lib/sb/engine.js';
import { tg, withClose } from '../lib/sb/kit.js';
import { dueTick } from '../lib/sb/smart.js';

// @ربات را در هر چتی بنویس (پیام‌های ذخیره‌شده، گروه، کانال، چت با ربات دیگر) ← یک نتیجهٔ «پنل سلف» با دکمه‌های کامل.
export default async function (iq) {
  if (!iq?.id || !iq.from) return;
  try { await dueTick(); } catch (e) { console.error('sb tick', e?.message || e); }
  const uid = iq.from.id;
  if (!await allowed(uid)) return void await tg('answerInlineQuery', { inline_query_id: iq.id, cache_time: 5, is_personal: true, results: [], button: { text: 'فعال‌سازی سلف در ربات کارخانه', start_parameter: 'self' } });
  const [text, kbd] = await sbHome(uid);
  await tg('answerInlineQuery', { inline_query_id: iq.id, cache_time: 0, is_personal: true, results: [{ type: 'article', id: 'selfpanel', title: '🧩 پنل سلف کارخانه', description: 'بزن تا پنل کامل همین‌جا باز شود (فقط خودت می‌توانی کنترلش کنی)', input_message_content: { message_text: text, parse_mode: 'HTML', disable_web_page_preview: true }, reply_markup: withClose(kbd) }] });
}
