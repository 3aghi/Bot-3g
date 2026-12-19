/**
 * هستهٔ سبک لیگ ماهانه و رویداد سراسری (مرجع: retention.py).
 * بدون وابستگی به progression تا recordActivity بتواند آن را صدا بزند. حالت در kv است (افزایشی، بدون تغییر schema):
 *   lg:<YYYY-MM>:<uid> = امتیاز لیگ بازیکن در ماه
 *   ge:<شناسهٔ رویداد> = پیشرفت جمعی رویداد هفتگی
 */
import { all, now } from './kit.js';

export const month = () => new Date(Date.now() + 12600000).toISOString().slice(0, 7);
export const WEEK = 7 * 86400;
export const eventId = () => Math.floor(now() / WEEK);
export const EVENT_TITLES = ['جشن ۱۰۰ هزار فعالیت', 'هفتهٔ ساخت‌وساز شهر', 'جشنوارهٔ بازیکنان', 'هفتهٔ طلایی ساقی‌ها'];
export const eventMeta = () => { const id = eventId(); return { id, title: EVENT_TITLES[id % EVENT_TITLES.length], target: 100000, ends: (id + 1) * WEEK }; };
const bumpKey = (k, n) => all('INSERT INTO kv(k,v,until) VALUES(:k,:n,0) ON CONFLICT(k) DO UPDATE SET v=CAST(CAST(kv.v AS INTEGER)+:n2 AS TEXT) RETURNING v', { k, n: String(n), n2: n });
/** هر فعالیت ثبت‌شده: +n امتیاز لیگ ماه و +n پیشرفت رویداد جهانی (خطا هرگز بازی را خراب نمی‌کند) */
export async function bumpWorld(uid, n = 1) {
  try { n = Math.max(1, Math.min(50, Math.trunc(n))); await bumpKey(`lg:${month()}:${uid}`, n); await bumpKey(`ge:${eventId()}`, n); } catch { /* */ }
}
export const leagueRank = s => (s >= 1000 ? '👑 Royal' : s >= 700 ? '💎 Diamond' : s >= 450 ? '🥇 Gold' : s >= 200 ? '🥈 Silver' : '🥉 Bronze');
