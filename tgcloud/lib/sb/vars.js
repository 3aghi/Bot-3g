// متغیرهای متن پاسخ‌ها (سلف کارخانه): {name} {first} {time} {date} {day}. دست‌نویس است (تولیدی نیست).
const FA = '۰۱۲۳۴۵۶۷۸۹';
export const faNum = n => String(n).replace(/\d/g, d => FA[d]);
export const DAY_NAMES = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه']; // getUTCDay(): 0 = یکشنبه
const MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];

/** زمان تهران (UTC+3:30 ثابت؛ ایران ساعت تابستانی ندارد) به‌صورت Date که با getUTC* خوانده می‌شود. */
export const tehran = (ms = Date.now()) => new Date(ms + 12600 * 1000);

export function toJalali(gy, gm, gd) {
  const g = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  let jy; if (gy > 1600) { jy = 979; gy -= 1600; } else { jy = 0; gy -= 621; }
  const gy2 = gm > 2 ? gy + 1 : gy;
  let days = 365 * gy + Math.floor((gy2 + 3) / 4) - Math.floor((gy2 + 99) / 100) + Math.floor((gy2 + 399) / 400) - 80 + gd + g[gm - 1];
  jy += 33 * Math.floor(days / 12053); days %= 12053;
  jy += 4 * Math.floor(days / 1461); days %= 1461;
  if (days > 365) { jy += Math.floor((days - 1) / 365); days = (days - 1) % 365; }
  const jm = days < 186 ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
  const jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30);
  return [jy, jm, jd];
}
export const clockStr = d => `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
export function dateStr(d) { const [y, m, dd] = toJalali(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()); return `${faNum(dd)} ${MONTHS[m - 1]} ${faNum(y)}`; }

const nameOfMsg = msg => {
  const c = msg?.chat, f = msg?.from;
  const x = (c && c.type === 'private' ? c : f) || {};
  return { first: String(x.first_name || '').trim(), full: [x.first_name, x.last_name].filter(Boolean).join(' ').trim() };
};
/** جایگزینی متغیرها؛ متنی که متغیر ندارد دست‌نخورده می‌ماند. */
export function fill(text, msg) {
  const t = String(text ?? '');
  if (!t.includes('{')) return t;
  const n = nameOfMsg(msg), d = tehran();
  return t.replaceAll('{name}', n.full || 'دوست من').replaceAll('{first}', n.first || 'دوست من')
    .replaceAll('{time}', faNum(clockStr(d))).replaceAll('{date}', dateStr(d)).replaceAll('{day}', DAY_NAMES[d.getUTCDay()]);
}
