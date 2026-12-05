// هستهٔ ری‌اکشن بازار: استخر اکانت‌های سلف، اجرای دسته‌ای و بازگشت بخشی هزینه. مشترک بین مسیرهای مینی‌اپ و هندلر پست کانال.
import { notice } from './notices.js';
import { api } from 'sdk';
import * as W from './wallet/core.js';
import { all } from './wallet/sql.js';
import * as F from './factory.js';

export const BASIC = ['👍', '❤️', '🔥', '🎉'];
export const LINK = /^(?:https?:\/\/)?(?:t\.me|telegram\.me)\/([A-Za-z][A-Za-z0-9_]{3,31})\/(\d+)(?:\?.*)?$/;
export const CHAN = /^(?:(?:https?:\/\/)?(?:t\.me|telegram\.me)\/|@)([A-Za-z][A-Za-z0-9_]{3,31})\/?$/;
export const timeout = (p, ms) => (typeof setTimeout !== 'function' ? p : Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))])); // Serverless تایمر ندارد
const rawPrice = async (mode, cur) => { const v = String(await W.setting(`rx:${mode}:${cur}`, '0')).trim(); return v && v !== '0' ? v : ''; };
export const per100 = async (mode, cur) => { const v = await rawPrice(mode, cur); return v ? (W.toUnits(cur, v) || 0) : 0; };

/** ربات‌های سلف روشن با اکانت آماده و استخر روشن؛ premium = اکانت پرمیوم. */
export async function pool() {
  const h = F.host();
  if (!h) return [];
  const bots = await all("SELECT id,deploymentRef FROM child_bots WHERE kind='selfbot' AND status='running' AND deploymentRef IS NOT NULL AND deploymentRef!='' ORDER BY id LIMIT 40");
  const res = await Promise.all(bots.map(b => timeout(h.deliver(b.deploymentRef, { pool: 1 }), 6000).then(r => (r && r.ready && r.share ? b : null)).catch(() => null)));
  return res.filter(Boolean);
}

/** reaction: { chat, msg, emoji } یا { chat, msg, custom }؛ تعداد موفق را برمی‌گرداند. */
export async function runReact(accs, count, reaction) {
  let ok = 0;
  let lastErr = '';
  await Promise.all(accs.slice(0, count).map(a => timeout(F.host().deliver(a.deploymentRef, { react: reaction }), 30000).then(() => { ok++; }).catch(e => { lastErr = String(e?.message || e).slice(0, 120); })));
  const want = Math.min(count, accs.length);
  if (ok < want) await notice('warn', 'ری‌اکشن', `${ok} از ${want} ری‌اکشن زده شد${lastErr ? ': ' + lastErr : ''}`);
  return ok;
}

/** از trace مبلغ مشخصی را جدا می‌کند. */
export function takeFrom(used, amt) {
  const out = []; let need = amt;
  for (const u of used) { if (need <= 0) break; const t = Math.min(need, Number(u.taken)); if (t > 0) out.push({ ...u, taken: t }); need -= t; }
  return out;
}
/** مقدار مشخصی را از trace کم می‌کند و باقی‌مانده را برمی‌گرداند. */
export function remainder(used, amt) {
  const out = []; let need = amt;
  for (const u of used) { const t = Math.min(need, Number(u.taken)); need -= t; const left = Number(u.taken) - t; if (left > 0) out.push({ ...u, taken: left }); }
  return out;
}

/** نمایش ایموجی پرمیوم با نویسهٔ جایگزین. */
export async function altOf(ids) {
  const out = {};
  if (!ids.length) return out;
  try { for (const s of await api.getCustomEmojiStickers({ custom_emoji_ids: ids.slice(0, 20) })) out[s.custom_emoji_id] = s.emoji || '★'; } catch { /* اختیاری */ }
  return out;
}
