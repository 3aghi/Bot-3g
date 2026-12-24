// هستهٔ ری‌اکشن بازار: استخر اکانت‌های سلف، اجرای دسته‌ای و بازگشت بخشی هزینه. مشترک بین مسیرهای مینی‌اپ و هندلر پست کانال.
import { notice } from './notices.js';
import { api } from 'sdk';
import * as W from './wallet/core.js';
import { all } from './wallet/sql.js';
import * as F from './factory.js';

export const BASIC = ['👍', '❤️', '🔥', '🎉'];
export const LINK = /^(?:https?:\/\/)?(?:t\.me|telegram\.me)\/(?:c\/(\d+)|([A-Za-z][A-Za-z0-9_]{3,31}))\/(\d+)(?:\?.*)?$/;
export const parseLink = target => { const m = LINK.exec(String(target || '').trim()); return m ? { chat: m[1] ? '-100' + m[1] : m[2], msg: Number(m[3]) } : null; };
export const CHAN = /^(?:(?:https?:\/\/)?(?:t\.me|telegram\.me)\/|@)([A-Za-z][A-Za-z0-9_]{3,31})\/?$/;
export const timeout = (p, ms) => (typeof setTimeout !== 'function' ? p : Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))])); // Serverless تایمر ندارد
const rawPrice = async (mode, cur) => { const v = String(await W.setting(`rx:${mode}:${cur}`, '0')).trim(); return v && v !== '0' ? v : ''; };
export const per100 = async (mode, cur) => { const v = await rawPrice(mode, cur); return v ? (W.toUnits(cur, v) || 0) : 0; };

/** هر اکانتِ آماده یک ظرفیت مستقل است؛ سلف‌سازهای چنداکانته به تعداد نشست‌های آماده شمرده می‌شوند. */
export async function pool() {
  const h = F.host();
  if (!h) return [];
  const bots = await all("SELECT id,deploymentRef FROM child_bots WHERE kind='selfbot' AND status='running' AND deploymentRef IS NOT NULL AND deploymentRef!='' ORDER BY id LIMIT 40");
  const res = await Promise.all(bots.map(async b => {
    try {
      const state = await timeout(h.deliver(b.deploymentRef, { pool: 1 }), 6000);
      if (!state?.ready || !state.share) return null;
      const slots = Array.isArray(state.slots) && state.slots.length ? state.slots : ['main'];
      return slots.map(slot => ({ id: b.id, deploymentRef: b.deploymentRef, slot: String(slot) }));
    } catch { return null; }
  }));
  return res.filter(Boolean).flat();
}

/** reaction: { chat, msg, emoji|custom }؛ هر نشست فقط یک بار فراخوانی می‌شود. */
export async function runReact(accs, count, reaction) {
  let ok = 0, lastErr = '';
  const selected = accs.slice(0, count);
  for (let i = 0; i < selected.length; i++) {
    const a = selected[i];
    try {
      const r = await timeout(F.host().deliver(a.deploymentRef, { react: { ...reaction, slot: a.slot } }), 30000);
      if (r?.ok === false) throw new Error(r.error || 'REACTION_FAILED');
      ok++;
    } catch (e) { lastErr = String(e?.message || e).slice(0, 120); }
    if (i + 1 < selected.length) await new Promise(resolve => setTimeout(resolve, 1200));
  }
  const want = selected.length;
  if (ok < want) await notice('warn', 'ری‌اکشن', `${ok} از ${want} ری‌اکشن زده شد${lastErr ? ': ' + lastErr : ''}`).catch(() => {});
  return ok;
}

/** واکنش‌های موجود و مجاز پست را از یک سلف‌ساز می‌خواند؛ هر سلف فقط یک بار امتحان می‌شود. */
export async function probePost(chat, msg, accs = null) {
  const poolRows = accs || await pool(), seen = new Set();
  for (const a of poolRows) {
    if (seen.has(a.id)) continue;
    seen.add(a.id);
    try {
      return await timeout(F.host().deliver(a.deploymentRef, { probe: { chat, msg } }), 25000);
    } catch { /* نشست/سلف بعدی */ }
  }
  throw new Error('POST_PROBE_FAILED');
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
