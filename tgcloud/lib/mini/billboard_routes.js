// Billboards on the Mini App home and paid market rentals.
import * as W from '../wallet/core.js';
import { all, get, run, epoch } from '../wallet/sql.js';
import { guard, ownerOnly, err, audit, tell, OWNER } from './guard.js';

const TERMS = new Set([1, 7, 30, 90]);
const CURRENCIES = ['stars', 'ton'];
const now = () => epoch();
// لینک مقصد دوستانه: @channel و t.me/x و example.com هم پذیرفته و به https تبدیل می‌شوند.
const normTarget = v => {
  let s = String(v || '').trim();
  if (/^@[A-Za-z0-9_]{3,}$/.test(s)) return 'https://t.me/' + s.slice(1);
  if (/^http:\/\//i.test(s)) s = 'https://' + s.slice(7);
  else if (s && !/^[a-z][a-z0-9+.-]*:/i.test(s)) s = 'https://' + s;
  return s;
};
const safeUrl = (v, image = false) => {
  const s = image ? String(v || '').trim() : normTarget(v);
  if (image && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s)) return s.length <= 400000 ? s : '';
  if (s.length > 1500) return '';
  // محیط Serverless کلاس URL ندارد → بررسی دستی
  const m = /^https:\/\/([A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?(?::\d{1,5})?)(\/[^\s?#]*)?(\?[^\s#]*)?(#\S*)?$/.exec(s);
  if (!m || !m[1].includes('.')) return '';
  if (image && !/\.(png|jpe?g|webp|gif)(?:$|\?)/i.test((m[2] || '') + (m[3] || ''))) return '';
  if (/[<>"'`]/.test(s)) return '';
  return s;
};
async function ensure() {
  await run(`CREATE TABLE IF NOT EXISTS mini_billboards (
    id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL DEFAULT '',
    image_url TEXT NOT NULL, target_url TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
  )`);
  await run(`CREATE TABLE IF NOT EXISTS mini_billboard_rentals (
    id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, title TEXT NOT NULL DEFAULT '',
    image_url TEXT NOT NULL, target_url TEXT NOT NULL, duration_days INTEGER NOT NULL,
    cur TEXT NOT NULL, amount INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'active',
    starts_at INTEGER NOT NULL, ends_at INTEGER NOT NULL, created_at INTEGER NOT NULL
  )`);
  for (const d of [1, 7, 30, 90]) for (const c of CURRENCIES)
    await W.setSetting('billboard_price_' + d + '_' + c, await W.setting('billboard_price_' + d + '_' + c, '0'));
  await W.setSetting('billboard_market_on', await W.setting('billboard_market_on', '1'));
}
export async function billboardPublic(ctx) {
  await guard(ctx); await ensure();
  const t = now();
  const fixed = await all('SELECT id,title,image_url,target_url,sort_order FROM mini_billboards WHERE active=1 ORDER BY sort_order,id');
  const rentals = await all("SELECT id,title,image_url,target_url,ends_at FROM mini_billboard_rentals WHERE status='active' AND ends_at>:n ORDER BY created_at DESC LIMIT 50", { n: t });
  return { enabled: await W.setting('billboard_market_on', '1') === '1', prices: await priceMap(), items: [
    ...fixed.map(x => ({ id: 'o' + x.id, title: x.title, image_url: x.image_url, target_url: x.target_url, kind: 'owner' })),
    ...rentals.map(x => ({ id: 'r' + x.id, title: x.title, image_url: x.image_url, target_url: x.target_url, kind: 'rental', ends_at: x.ends_at }))
  ] };
}
// Serverless: خروجی نباید شیئی با کلید عددی باشد (v8::Object key is not a string) → آرایهٔ {days, stars, ton}.
async function priceMap() {
  const out = [];
  for (const d of [1, 7, 30, 90]) out.push({
    days: d,
    stars: Number(await W.setting('billboard_price_' + d + '_stars', '0')) || 0,
    ton: (Number(await W.setting('billboard_price_' + d + '_ton', '0')) || 0) / W.NANO
  });
  return out;
}
// ورودی قیمت‌ها: آرایهٔ [{days, stars, ton}] (شکل قدیمی {7:{stars,ton}} هم پذیرفته می‌شود)
const priceIn = (prices, d) => Array.isArray(prices) ? prices.find(x => Number(x?.days) === d) : prices?.[d];
export async function billboardAdminGet(ctx) {
  const { uid } = await guard(ctx); ownerOnly(uid); await ensure();
  return {
    enabled: await W.setting('billboard_market_on', '1') === '1',
    prices: await priceMap(),
    billboards: await all('SELECT * FROM mini_billboards ORDER BY sort_order,id'),
    rentals: await all('SELECT * FROM mini_billboard_rentals ORDER BY id DESC LIMIT 100')
  };
}
export async function billboardAdminPost(ctx, _q, b) {
  const { uid } = await guard(ctx, true); ownerOnly(uid); await ensure();
  const action = String(b.action || '');
  if (action === 'market_toggle') {
    await W.setSetting('billboard_market_on', b.on ? '1' : '0');
  } else if (action === 'prices') {
    for (const d of [1, 7, 30, 90]) for (const c of CURRENCIES) {
      const raw = priceIn(b.prices, d)?.[c];
      if (raw === undefined || String(raw).trim() === '') continue;
      const units = W.toUnits(c, String(raw).replace(',', '.'));
      if (units === null || units < 0 || units > W.toUnits(c, c === 'ton' ? '100000' : '100000000')) err('قیمت بیلبورد نامعتبر است.');
      await W.setSetting('billboard_price_' + d + '_' + c, String(units));
    }
  } else if (action === 'save') {
    const id = Number(b.id || 0), title = String(b.title || '').trim().slice(0, 80);
    const image = safeUrl(b.image_url, true), target = safeUrl(b.target_url);
    if (!image) err('عکس انتخاب نشده یا خیلی بزرگ است؛ دوباره از گالری عکس بگذار.');
    if (!target) err('لینک مقصد معتبر نیست (مثلاً https://t.me/نام_کانال).');
    if (id) await run('UPDATE mini_billboards SET title=:t,image_url=:i,target_url=:u,active=:a,sort_order=:s WHERE id=:id',
      { t: title, i: image, u: target, a: b.active === false ? 0 : 1, s: Math.max(0, Math.min(10000, Number(b.sort_order) || 0)), id });
    else await run('INSERT INTO mini_billboards(title,image_url,target_url,active,sort_order,created_at) VALUES(:t,:i,:u,:a,:s,:n)',
      { t: title, i: image, u: target, a: b.active === false ? 0 : 1, s: Math.max(0, Math.min(10000, Number(b.sort_order) || 0)), n: now() });
  } else if (action === 'delete') {
    await run('DELETE FROM mini_billboards WHERE id=:id', { id: Number(b.id) });
  } else if (action === 'toggle') {
    await run('UPDATE mini_billboards SET active=CASE WHEN active=1 THEN 0 ELSE 1 END WHERE id=:id', { id: Number(b.id) });
  } else throw new Error('عملیات بیلبورد نامعتبر است.');
  await audit(uid, 'billboard_' + action, b.id || null, '');
  return billboardAdminGet(ctx);
}
export async function billboardRent(ctx, _q, b) {
  const { uid } = await guard(ctx, true); await ensure();
  if (await W.setting('billboard_market_on', '1') !== '1') err('اجارهٔ بیلبورد فعلاً غیرفعال است.');
  const days = Number(b.days), cur = String(b.cur || '');
  if (!TERMS.has(days) || !CURRENCIES.includes(cur)) err('مدت یا ارز نامعتبر است.');
  const image = safeUrl(b.image_url, true), target = safeUrl(b.target_url);
  if (!image) err('عکس انتخاب نشده یا خیلی بزرگ است؛ دوباره از گالری عکس بگذار.');
  if (!target) err('لینک مقصد معتبر نیست (مثلاً https://t.me/نام_کانال).');
  const amount = Number(await W.setting('billboard_price_' + days + '_' + cur, '0'));
  if (!Number.isSafeInteger(amount) || amount <= 0) err('مالک هنوز قیمت این مدت و ارز را تعیین نکرده است.');
  const paid = await W.marketPay(uid, OWNER, cur, amount, 'اجارهٔ بیلبورد ' + days + ' روز');
  if (!paid) err('موجودی کافی نیست.');
  const t = now();
  try {
    await run(`INSERT INTO mini_billboard_rentals(user_id,title,image_url,target_url,duration_days,cur,amount,status,starts_at,ends_at,created_at)
      VALUES(:u,:title,:image,:target,:days,:cur,:amount,'active',:start,:end,:created)`,
      { u: String(uid), title: String(b.title || '').trim().slice(0, 80), image, target, days, cur, amount, start: t, end: t + days * 86400, created: t });
  } catch (e) {
    if (Number(uid) !== Number(OWNER)) { const okp = await W.marketPay(OWNER, uid, cur, amount, 'برگشت اجارهٔ ناموفق بیلبورد'); if (!okp) await tell(OWNER, `⚠️ برگشت اجارهٔ بیلبورد انجام نشد: کاربر ${uid} — ${amount} ${cur}. دستی برگردان.`).catch(() => {}); }
    console.error('billboard rent failed', e?.message || e);
    err('ثبت اجاره ناموفق بود؛ مبلغ برگشت.');
  }
  await audit(uid, 'billboard_rent', null, days + ' days ' + cur + ' ' + amount);
  return { ok: true, ends_at: t + days * 86400, items: (await billboardPublic(ctx)).items };
}
