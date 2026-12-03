// دریافت API ID/HASH با شمارهٔ کاربر (معادل apicreds نسخهٔ ۳۲). کار واقعی روی میزبان Cloudflare انجام می‌شود (my.telegram.org از Serverless باز نیست).
// حریم خصوصی: شماره، کد و نتیجه ذخیره نمی‌شوند؛ فقط شمارندهٔ محدودیت (بدون شماره) در mk_settings می‌ماند.
import * as W from '../wallet/core.js';
import * as F from '../factory.js';
import { guard, err, ownerOnly } from './guard.js';
import { notice } from '../notices.js';

const SEND_MAX = 3, SEND_WIN = 3600, VERIFY_MAX = 6, VERIFY_WIN = 600;
const now = () => Math.floor(Date.now() / 1000);
async function limit(key, max, win, msg) {
  let q; try { q = JSON.parse(await W.setting(key, '[]')); } catch { q = []; }
  q = q.filter(t => now() - t < win);
  if (q.length >= max) err(msg);
  q.push(now()); await W.setSetting(key, JSON.stringify(q));
}
async function call(a) {
  if ((await W.setting('apicreds_on', '1')) !== '1') err('این ابزار فعلاً خاموش است.');
  const h = F.host();
  if (!h?.apiCreds) err('این ابزار به میزبان کارخانه نیاز دارد و الان در دسترس نیست؛ API را دستی بگیر (راهنما).');
  try { return await h.apiCreds(a); } catch (e) {
    if (e?.debug) { try { await notice('error', 'apicreds', `${a.step}: ${e.message} | ${e.debug}`); } catch { /* نادیده */ } } // بدون شماره و کد؛ فقط پاسخ سایت
    err(String(e?.message || 'خطا؛ دوباره امتحان کن.'));
  }
}
export async function apiCredsSend(ctx, _q, d) {
  const { uid } = await guard(ctx, true);
  await limit(`acr_s:${uid}`, SEND_MAX, SEND_WIN, 'تعداد درخواست کد زیاد بود؛ حدود یک ساعت بعد دوباره امتحان کن.');
  const r = await call({ step: 'send', phone: String(d?.phone || '') });
  return { ok: true, hash: r.hash, phone: r.phone, jar: r.jar || '' };
}
export async function apiCredsVerify(ctx, _q, d) {
  const { uid } = await guard(ctx, true);
  await limit(`acr_v:${uid}`, VERIFY_MAX, VERIFY_WIN, 'تلاش‌های زیاد؛ چند دقیقه بعد دوباره شماره را بفرست.');
  const r = await call({ step: 'verify', phone: String(d?.phone || ''), hash: String(d?.hash || ''), jar: String(d?.jar || '').slice(0, 600), code: String(d?.code || '') });
  return out(r);
}
const out = r => (r.need_app ? { ok: true, need_app: true, jar: r.jar, title: r.title, short: r.short, why: r.why || '' } : { ok: true, api_id: r.api_id, api_hash: r.api_hash, created: !!r.created });
export async function apiCredsCreate(ctx, _q, d) {
  const { uid } = await guard(ctx, true);
  await limit(`acr_c:${uid}`, VERIFY_MAX, VERIFY_WIN, 'تلاش‌های زیاد؛ چند دقیقه بعد دوباره امتحان کن.');
  return out(await call({ step: 'create', jar: String(d?.jar || '').slice(0, 800), title: String(d?.title || ''), short: String(d?.short || '') }));
}

// API مشترک مالک: وقتی گذاشته شود، از کاربران API خواسته نمی‌شود (سلف، شکارچی، ممبرگیر حرفه‌ای با همین ساخته می‌شوند).
const view = async () => { const c = await W.sharedApi(); return { ok: true, set: !!c, api_id: c ? String(c.apiId) : '', hash_tail: c ? c.apiHash.slice(-4) : '' }; };
export async function apiSharedGet(ctx) { const { uid } = await guard(ctx, false); ownerOnly(uid); return view(); }
export async function apiSharedPost(ctx, _q, d) {
  const { uid } = await guard(ctx, true); ownerOnly(uid);
  if (d?.clear) { await W.setSharedApi(null); return view(); }
  if (!(await W.setSharedApi(d))) err('API ID باید عدد و API HASH باید ۳۲ نویسهٔ هگز باشد.');
  return view();
}
