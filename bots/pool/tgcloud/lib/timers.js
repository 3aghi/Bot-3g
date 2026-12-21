/** تایمرهای بازیکن (روزانه، غذا، کار، دزدی، ارتقاها، کارخانه…) برای نمایش زیر «پول»، «ساقی»، «غذا» و «شهر». */
import { all, get, now, tehranDay } from './kit.js';

const dur = s => (s >= 3600 ? `${Math.floor(s / 3600)} ساعت و ${Math.floor((s % 3600) / 60)} دقیقه` : s >= 60 ? `${Math.floor(s / 60)} دقیقه و ${s % 60} ثانیه` : `${Math.max(1, s)} ثانیه`);
const LABEL = { work: '💼 کار', steal: '🥷 دزدی', coin: '🪙 سکه', dice: '🎲 تاس', pickpocket: '🥷 جیب‌بری', cargo: '🚚 بار', claim: '🏭 برداشت کارخانه' };
const UPN = { power: 'قدرت', belly: 'شکم', speed: 'سرعت', quality: 'کیفیت' };
export async function timerLines(u) {
  const t = now(), lines = [];
  const left = (tehranDay() + 1) * 86400 - 12600 - t;
  lines.push(u.daily_key === tehranDay() ? `🎁 روزانه: ${dur(left)} دیگر (ریست نیمه‌شب تهران)` : '🎁 روزانه: ✅ آماده — بنویس «روزانه»');
  const f = 3600 - (t - Number(u.food || 0)); lines.push(f > 0 ? `🍗 غذا: ${dur(f)} دیگر` : '🍗 غذا: ✅ آماده — بنویس «غذا»');
  const cds = await all("SELECT k,until FROM kv WHERE k LIKE :p AND until>:t ORDER BY until LIMIT 8", { p: `cd:${u.id}:%`, t });
  for (const c of cds) { const key = c.k.split(':')[2]; if (!['coin', 'dice'].includes(key)) lines.push(`⏳ ${LABEL[key] || key}: ${dur(c.until - t)} دیگر`); }
  for (const k of ['work', 'steal']) if (!cds.some(c => c.k.endsWith(':' + k))) lines.push(`${LABEL[k]}: ✅ آماده`);
  const ups = await all("SELECT k,v FROM kv WHERE k LIKE :p LIMIT 6", { p: `up:${u.id}:%` });
  for (const x of ups) { try { const st = JSON.parse(x.v); lines.push(`🔧 ارتقا ${UPN[x.k.split(':')[2]] || x.k.split(':')[2]}: ${st.at > t ? dur(st.at - t) + ' دیگر' : '✅ آماده (با باز کردن ساقی اعمال می‌شود)'}`); } catch { /* */ } }
  return lines;
}
export async function timersById(id) { const u = await get('SELECT id,food,daily_key FROM users WHERE id=:i', { i: id }); return u ? timerLines(u) : []; }
