// وضعیت مینی‌اپ اختصاصی ربات: دو کلید مستقل، مالک کارخانه (factory) و مالک ربات (owner).
import { api } from 'sdk';
import { all, run, ownerId } from './kit.js';

export const TITLE = '__TITLE__';
export const KIND = '__KIND__';
export async function flags() {
  const m = Object.fromEntries((await all('SELECT k,v FROM app_flags')).map(r => [r.k, r.v]));
  return { factory: m.factory !== '0', owner: m.owner !== '0', bot: m.bot !== '0', url: m.url || '' };
}
export const setFlag = (k, v) => run('INSERT INTO app_flags(k,v) VALUES(:k,:v) ON CONFLICT(k) DO UPDATE SET v=:v', { k, v: String(v) });
export async function syncMenu() {
  const f = await flags();
  const on = f.factory && f.owner && f.url;
  try { await api.setChatMenuButton({ menu_button: on ? { type: 'web_app', text: 'اپ', web_app: { url: f.url } } : { type: 'commands' } }); } catch (e) { console.error('menu', e?.message || e); }
  return on;
}
/** «/app on» و «/app off» فقط برای مالک ربات. */
export async function appCommand(m) {
  const x = /^\/app(?:@\w+)?(?:\s+(on|off))?\s*$/.exec(m?.text || '');
  if (!x || m.chat?.type !== 'private' || m.from?.id !== ownerId()) return false;
  if (x[1]) { await setFlag('owner', x[1] === 'on' ? 1 : 0); await syncMenu(); }
  const f = await flags();
  const text = !f.factory ? '📵 مینی‌اپ این ربات از طرف کارخانه خاموش است.'
    : `📱 مینی‌اپ: ${f.owner ? 'روشن' : 'خاموش'}\nروشن: /app on\nخاموش: /app off`;
  await api.sendMessage({ chat_id: m.chat.id, text });
  return true;
}
export const botOn = async () => (await flags()).bot;
const OFF = 'ربات فعلاً خاموش است.';
/** true یعنی این آپدیت به خود ربات نرسد. پرداختِ انجام‌شده هیچ‌وقت بلوکه نمی‌شود. */
export async function gate(type, u) {
  if (type === 'message' && await appCommand(u)) return true;
  if (!['message', 'edited_message', 'callback_query', 'inline_query', 'pre_checkout_query', 'channel_post', 'business_message'].includes(type)) return false;
  if (u?.successful_payment || await botOn()) return false;
  try {
    if (type === 'callback_query') await api.answerCallbackQuery({ callback_query_id: u.id, text: OFF, show_alert: true });
    else if (type === 'pre_checkout_query') await api.answerPreCheckoutQuery({ pre_checkout_query_id: u.id, ok: false, error_message: OFF });
    else if (type === 'message' && u.chat?.type === 'private' && /^\/start/.test(u.text || '')) await api.sendMessage({ chat_id: u.chat.id, text: OFF });
  } catch (e) { console.error('off', e?.message || e); }
  return true;
}
/** آخرین خطای اجرای ربات؛ کارخانه آن را می‌خواند و در «اعلان‌ها» ثبت می‌کند. */
export async function logError(where, e) {
  try { await setFlag('err', `${where}: ${String(e?.message || e).slice(0, 300)} (${new Date().toISOString().slice(0, 16)}Z)`); } catch { /* */ }
}
export const lastError = async () => { try { return (await all("SELECT v FROM app_flags WHERE k='err'"))[0]?.v || ''; } catch { return ''; } };
