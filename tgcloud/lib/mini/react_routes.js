// ری‌اکشن بازار مینی‌اپ (معادل factory_react.py). قیمت هر ۱۰۰ ری‌اکشن: تنظیمات rx:<mode>:<ton|stars>.
// صادقانه: ری‌اکشن را اکانت‌های واردشدهٔ سلف می‌زنند؛ تا وقتی هیچ اکانتی (ورود با شماره) به استخر وصل نشده،
// ظرفیت صفر است و سفارش پذیرفته نمی‌شود تا پولی بی‌تحویل نماند.
import * as W from '../wallet/core.js';
import { guard, err } from './guard.js';

const MODES = [['normal', 'ری‌اکشن معمولی', 'روی یک پست مشخص؛ هر اکانت فقط یک ری‌اکشن می‌زند.'],
  ['premium', 'ری‌اکشن پرمیوم', 'ری‌اکشن پرمیوم (ایموجی سفارشی) روی یک پست؛ باید قبلاً یک ری‌اکشن پرمیوم روی همان پست باشد.'],
  ['auto', 'ری‌اکشن خودکار', 'روی هر پست جدید کانال خودکار ری‌اکشن می‌زند تا تعداد پست‌ها تمام شود.']];
const price = async (mode, cur) => { const v = String(await W.setting(`rx:${mode}:${cur}`, '0')).trim(); return v && v !== '0' ? (cur === 'ton' ? (W.toUnits('ton', v) || 0) / W.NANO : Number(v) || 0) : 0; };
const accounts = async () => Number(await W.setting('rx:accounts', '0')) || 0; // تا وقتی پل اکانت‌ها نیست صفر

export async function reactGet(ctx) {
  await guard(ctx);
  const modes = [];
  for (const [id, name, desc] of MODES) {
    const per100 = { ton: await price(id, 'ton'), stars: await price(id, 'stars') };
    if (per100.ton || per100.stars) modes.push({ id, name, desc, per100 });
  }
  const acc = await accounts();
  return { enabled: modes.length > 0, modes, basic: ['👍', '❤️', '🔥', '🎉'], capacity: { accounts: acc }, orders: [],
    note: acc ? '' : 'ری‌اکشن از اکانت‌های واردشدهٔ سلف‌سازها زده می‌شود و هنوز اکانتی به استخر وصل نشده؛ سفارش‌گیری به‌محض آماده شدن شروع می‌شود.' };
}
const none = () => err('ظرفیت ری‌اکشن فعلاً صفر است (هنوز اکانتی از سلف‌سازها وصل نشده)؛ هزینه‌ای کم نشد.');
export async function reactProbe(ctx) { await guard(ctx, true); if (!(await accounts())) none(); err('بررسی پست هنوز آماده نیست.'); }
export async function reactOrder(ctx) { await guard(ctx, true); if (!(await accounts())) none(); err('ثبت سفارش هنوز آماده نیست.'); }
