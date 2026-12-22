// وضعیت مینی‌اپ اختصاصی ربات: دو کلید مستقل، مالک کارخانه (factory) و مالک ربات (owner).
import { api } from 'sdk';
import { all, run, ownerId } from './kit.js';

export const TITLE = '__TITLE__';
export const KIND = '__KIND__';
export async function flags() {
  const m = Object.fromEntries((await all('SELECT k,v FROM app_flags')).map(r => [r.k, r.v]));
  return { factory: m.factory !== '0', owner: m.owner !== '0', url: m.url || '' };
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
