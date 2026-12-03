// دریافت API ID / API HASH از my.telegram.org با شمارهٔ خودِ کاربر (معادل factory_apicreds.py نسخهٔ ۳۲).
// بدون ذخیره: شماره و کد هیچ‌جا نوشته نمی‌شوند؛ random_hash را مینی‌اپ نگه می‌دارد و نشست (کوکی) فقط در همان درخواست verify زنده است.
const BASE = 'https://my.telegram.org';
const UA = 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36';
const FA = '۰۱۲۳۴۵۶۷۸۹', AR = '٠١٢٣٤٥٦٧٨٩';
export class ApiCredsError extends Error {}
const bad = m => { throw new ApiCredsError(m); };

export function normPhone(p) {
  let s = String(p || '').replace(/[۰-۹٠-٩]/g, c => String(FA.includes(c) ? FA.indexOf(c) : AR.indexOf(c))).replace(/[\s\-()]/g, '');
  if (s.startsWith('00')) s = '+' + s.slice(2);
  if (!s.startsWith('+')) s = '+' + s;
  if (!/^\+\d{7,15}$/.test(s)) bad('شماره نامعتبر است. با کد کشور بنویس، مثل +98912…');
  return s;
}
const ID_RE = /App api_id:<\/label>[\s\S]*?<strong>\s*(\d+)\s*<\/strong>/, HASH_RE = /App api_hash:<\/label>[\s\S]*?<span[^>]*>\s*([0-9a-fA-F]{32})\s*<\/span>/;
const FORM_RE = /name=["']hash["']\s+value=["']([^"']+)["']|value=["']([^"']+)["']\s+name=["']hash["']/;
export const parseApp = html => { const a = ID_RE.exec(html), h = HASH_RE.exec(html); return a && h ? { api_id: Number(a[1]), api_hash: h[1].toLowerCase() } : null; };
const form = o => new URLSearchParams(o).toString();
const cookieOf = res => {
  const list = res.headers.getSetCookie ? res.headers.getSetCookie() : [res.headers.get('set-cookie') || ''];
  const m = list.join(';').match(/stel_token=([^;,\s]+)/);
  return m ? 'stel_token=' + m[1] : '';
};
const post = (f, path, body, cookie) => f(BASE + path, { method: 'POST', headers: { 'user-agent': UA, origin: BASE, referer: BASE + '/auth', 'content-type': 'application/x-www-form-urlencoded', ...(cookie ? { cookie } : {}) }, body: form(body) });

/** مرحلهٔ ۱: کد را تلگرام داخل خود تلگرام می‌فرستد. خروجی: { hash, phone } */
export async function sendCode(phone, f = fetch) {
  const p = normPhone(phone);
  let txt;
  try { txt = await (await post(f, '/auth/send_password', { phone: p })).text(); } catch { bad('اتصال به my.telegram.org برقرار نشد؛ کمی بعد دوباره امتحان کن.'); }
  if (/too many tries/i.test(txt)) bad('تلگرام موقتاً درخواست‌های بیشتر را نمی‌پذیرد؛ چند ساعت بعد دوباره امتحان کن.');
  let rh; try { rh = JSON.parse(txt).random_hash; } catch { /* پایین */ }
  if (!rh) bad('تلگرام این شماره را نپذیرفت. شماره را با کد کشور درست بنویس.');
  return { hash: String(rh), phone: p };
}

/** مرحلهٔ ۲: ورود با کد + خواندن (یا ساخت) برنامه. خروجی: { api_id, api_hash, created } */
export async function verify({ phone, hash, code }, f = fetch, sleep = ms => new Promise(r => setTimeout(r, ms))) {
  const p = normPhone(phone), c = String(code || '').trim();
  if (!/^[A-Za-z0-9_\-]{4,32}$/.test(c)) bad('کد را همان‌طور که تلگرام فرستاد (حروف و عدد) وارد کن.');
  if (!hash) bad('نشست تمام شد؛ دوباره شماره را بفرست.');
  let res;
  try { res = await post(f, '/auth/login', { phone: p, random_hash: String(hash), password: c }); } catch { bad('اتصال به my.telegram.org برقرار نشد؛ کمی بعد دوباره امتحان کن.'); }
  const t = (await res.text()).trim(), cookie = cookieOf(res);
  if (t !== 'true' || !cookie) bad('کد اشتباه است.');
  const get = async () => (await f(BASE + '/apps', { headers: { 'user-agent': UA, cookie } })).text();
  let html; try { html = await get(); } catch { bad('اتصال به my.telegram.org برقرار نشد؛ کمی بعد دوباره امتحان کن.'); }
  const got = parseApp(html);
  if (got) return { ...got, created: false };
  const m = FORM_RE.exec(html), fh = m && (m[1] || m[2]);
  if (!fh) bad('سایت تلگرام الان شلوغ است یا صفحه را نداد. چند دقیقه بعد دوباره شماره را بفرست.');
  const tag = Array.from(crypto.getRandomValues(new Uint8Array(3)), x => x.toString(16).padStart(2, '0')).join('');
  const ct = await (await post(f, '/apps/create', { hash: fh, app_title: 'My Bots', app_shortname: 'mybots' + tag, app_url: '', app_platform: 'other', app_desc: '' }, cookie)).text();
  if (/too many|flood/i.test(ct)) bad('تلگرام می‌گوید درخواست‌ها زیاد است. چند دقیقه بعد دوباره امتحان کن.');
  await sleep(600);
  const again = parseApp(await get());
  if (!again) bad('تلگرام ساخت برنامه را نپذیرفت (معمولاً چون سرورهایش شلوغ است). چند دقیقه بعد دوباره امتحان کن.');
  return { ...again, created: true };
}
