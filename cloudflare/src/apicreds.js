// دریافت API ID / API HASH از my.telegram.org با شمارهٔ خودِ کاربر (معادل factory_apicreds.py نسخهٔ ۳۲).
// بدون ذخیره: شماره و کد هیچ‌جا نوشته نمی‌شوند؛ random_hash را مینی‌اپ نگه می‌دارد و نشست (کوکی) فقط در همان درخواست verify زنده است.
const BASE = 'https://my.telegram.org';
const UA = 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36';
const FA = '۰۱۲۳۴۵۶۷۸۹', AR = '٠١٢٣٤٥٦٧٨٩';
export class ApiCredsError extends Error {}
const bad = (m, debug) => { const e = new ApiCredsError(m); e.debug = debug; throw e; };
const snip = t => String(t || '').replace(/\s+/g, ' ').slice(0, 90);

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
// کوکی‌های سایت (مثل کوکی‌دان پایتون): از ارسال کد به ورود هم منتقل می‌شوند.
const parseJar = jar => Object.fromEntries(String(jar || '').split(';').map(x => x.trim()).filter(Boolean).map(x => [x.slice(0, x.indexOf('=')), x.slice(x.indexOf('=') + 1)]));
const jarOf = (res, prev = '') => {
  const list = res.headers.getSetCookie ? res.headers.getSetCookie() : [res.headers.get('set-cookie') || ''], j = parseJar(prev);
  for (const c of list.flatMap(x => String(x).split(/,(?=\s*[A-Za-z0-9_\-]+=)/))) { const m = /^\s*([^=;\s]+)=([^;]*)/.exec(c); if (m) j[m[1]] = m[2]; }
  return Object.entries(j).map(([k, v]) => `${k}=${v}`).join('; ');
};
const post = (f, path, body, cookie) => f(BASE + path, { method: 'POST', headers: { 'user-agent': UA, origin: BASE, referer: BASE + '/auth', 'x-requested-with': 'XMLHttpRequest', accept: 'application/json, text/javascript, */*; q=0.01', 'content-type': 'application/x-www-form-urlencoded', ...(cookie ? { cookie } : {}) }, body: form(body) });

/** مرحلهٔ ۱: کد را تلگرام داخل خود تلگرام می‌فرستد. خروجی: { hash, phone, jar } */
export async function sendCode(phone, f = fetch) {
  const p = normPhone(phone);
  let txt, jar = '';
  try { const r = await post(f, '/auth/send_password', { phone: p }); jar = jarOf(r); txt = await r.text(); } catch { bad('اتصال به my.telegram.org برقرار نشد؛ کمی بعد دوباره امتحان کن.'); }
  if (/too many tries/i.test(txt)) bad('تلگرام موقتاً درخواست‌های بیشتر را نمی‌پذیرد؛ چند ساعت بعد دوباره امتحان کن.');
  let rh; try { rh = JSON.parse(txt).random_hash; } catch { /* پایین */ }
  if (!rh) bad('تلگرام این شماره را نپذیرفت. شماره را با کد کشور درست بنویس.', 'send: ' + snip(txt));
  return { hash: String(rh), phone: p, jar };
}

const NET = 'اتصال به my.telegram.org برقرار نشد؛ کمی بعد دوباره امتحان کن.';
const getApps = async (f, cookie) => { try { return await (await f(BASE + '/apps', { headers: { 'user-agent': UA, cookie, 'x-requested-with': 'XMLHttpRequest' } })).text(); } catch { return bad(NET); } };
const randTag = () => Array.from(crypto.getRandomValues(new Uint8Array(3)), x => x.toString(16).padStart(2, '0')).join('');

/** خواندن برنامهٔ موجود یا ساختن برنامه با مقادیر پیش‌فرض. اگر ساخت خودکار نشد: { need_app, jar, title, short } تا مینی‌اپ از کاربر بپرسد. */
async function finish(cookie, f, sleep, opt = {}) {
  let html = await getApps(f, cookie);
  const got = parseApp(html);
  if (got) return { ...got, created: false };
  const m = FORM_RE.exec(html), fh = m && (m[1] || m[2]);
  const title = String(opt.title || 'My Bots').slice(0, 30), short = String(opt.short || 'mybots' + randTag()).slice(0, 32);
  const ask = (why, debug) => ({ need_app: true, jar: cookie, title, short, why, debug });
  if (!fh) return ask('سایت تلگرام فرم ساخت برنامه را نداد.', 'apps: no form hash; ' + snip(html));
  let ct; try { ct = await (await post(f, '/apps/create', { hash: fh, app_title: title, app_shortname: short, app_url: '', app_platform: 'other', app_desc: '' }, cookie)).text(); } catch { bad(NET); }
  if (/too many|flood/i.test(ct)) bad('تلگرام می‌گوید درخواست‌ها زیاد است. چند دقیقه بعد دوباره امتحان کن.', 'create: ' + snip(ct));
  await sleep(600);
  const again = parseApp(await getApps(f, cookie));
  if (!again) return ask('تلگرام ساخت برنامه را نپذیرفت' + (snip(ct) ? ': ' + snip(ct).slice(0, 60) : '') + '. نام را عوض کن و دوباره بزن.', 'create: ' + snip(ct));
  return { ...again, created: true };
}

/** مرحلهٔ ۲: ورود با کد + خواندن (یا ساخت) برنامه. خروجی: { api_id, api_hash, created } یا { need_app, jar, ... } */
export async function verify({ phone, hash, code, jar }, f = fetch, sleep = ms => new Promise(r => setTimeout(r, ms))) {
  const p = normPhone(phone), c = String(code || '').trim();
  if (!/^[A-Za-z0-9_\-]{4,32}$/.test(c)) bad('کد را همان‌طور که تلگرام فرستاد (حروف و عدد) وارد کن.');
  if (!hash) bad('نشست تمام شد؛ دوباره شماره را بفرست.');
  let res;
  try { res = await post(f, '/auth/login', { phone: p, random_hash: String(hash), password: c, remember: '1' }, String(jar || '')); } catch { bad(NET); }
  const t = (await res.text()).trim(), all = jarOf(res, jar), cookie = all.includes('stel_token=') ? all : '';
  if (t !== 'true') bad(/^false$|invalid|wrong|confirmation|code/i.test(t) || !t ? 'تلگرام این کد را نپذیرفت. کد را دقیقاً (با حروف بزرگ و کوچک) بنویس و اگر دوباره «ارسال کد» زده‌ای فقط کد آخر معتبر است.' : 'سایت تلگرام جواب غیرمنتظره داد: ' + snip(t).slice(0, 70), 'login: ' + snip(t));
  if (!cookie) bad('کد درست بود ولی سایت تلگرام نشست ورود نداد؛ دوباره «ارسال کد» بزن و کد تازه را وارد کن.', 'login ok but no stel_token; cookies=' + all.split(';').map(x => x.split('=')[0].trim()).join(','));
  return finish(cookie, f, sleep);
}

/** مرحلهٔ ۳ (فقط اگر ساخت خودکار نشد): کاربر نام را ویرایش می‌کند و با نشست همان ورود دوباره ساخته می‌شود. */
export async function createApp({ jar, title, short }, f = fetch, sleep = ms => new Promise(r => setTimeout(r, ms))) {
  if (!/stel_token=/.test(String(jar || ''))) bad('نشست تمام شد؛ دوباره شماره را بفرست.');
  const t = String(title || '').trim(), sh = String(short || '').trim();
  if (t.length < 2 || t.length > 30) bad('نام برنامه باید ۲ تا ۳۰ نویسه باشد.');
  if (!/^[A-Za-z][A-Za-z0-9]{4,31}$/.test(sh)) bad('نام کوتاه باید انگلیسی باشد: ۵ تا ۳۲ حرف و عدد، با حرف شروع شود.');
  return finish(String(jar), f, sleep, { title: t, short: sh });
}
