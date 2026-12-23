// اعتبارسنجی و ذخیرهٔ تنظیمات مالی مالک (مشترک بین چت ربات مادر و مینی‌اپ).
import * as W from './core.js';
import { validAddress } from '../mini/guard.js';

export const NUM_KEYS = [['usd_deposit_on', '💵 شارژ دلار با ترون/تتر (۱ = روشن، ۰ = خاموش)'], ['min_dep_usd', '📉 حداقل شارژ دلار ($)'], ['stars_usd', '⭐ ارزش هر استارز تلگرام ($)'], ['gift_wd_fee_usd', '🎁 هزینهٔ برداشت هر گیفت ($)'], ['ref_pct', '👥 پاداش دعوت‌کننده از هر شارژ (٪)'], ['wd_fee_ton', '🏦 کمیسیون برداشت 💎 (٪)'], ['wd_fee_stars', '🏦 کمیسیون برداشت ⭐ (٪)'],
  ['xf_fee_ton', '🔁 کمیسیون انتقال 💎 (٪)'], ['xf_fee_stars', '🔁 کمیسیون انتقال ⭐ (٪)'], ['conv_fee_stars', '🔄 کمیسیون تبدیل استارز (٪)'], ['min_wd_ton', '📉 حداقل برداشت 💎'], ['conv_fee_stars', '🔄 کمیسیون تبدیل استارز (٪)'], ['min_wd_stars', '📉 حداقل برداشت ⭐'],
  ['min_xf_ton', '📉 حداقل انتقال 💎'], ['min_xf_stars', '📉 حداقل انتقال ⭐'], ['min_dep_ton', '📉 حداقل شارژ 💎'], ['min_dep_stars', '📉 حداقل شارژ ⭐'], ['stars_hold_days', '🔒 قفل برداشت استارز (روز)']];
export const TEXT_KEYS = [['trx_address', '👛 آدرس ترون مالک (TRX، دریافت شارژ)'], ['bsc_address', '👛 آدرس BEP20 مالک (USDT، دریافت شارژ)'], ['ton_address', '👛 آدرس ولت مالک (دریافت شارژ)'], ['memo_prefix', '🔖 پیشوند ممو'], ['toncenter_key', '🔑 کلید toncenter (اختیاری)']];
export const LABEL = Object.fromEntries([...NUM_KEYS, ...TEXT_KEYS]);
export const isPriceKey = k => /^(build|pro|plan):[\w:]+:(ton|stars)$/.test(k) || /^plan:\d+:(ton|stars)$/.test(k);

/** مقدار جدید یک تنظیم؛ پیام خطا یا null. */
export async function applySetting(key, raw) {
  const v = String(raw ?? '').trim();
  if (key === 'usd_deposit_on') { await W.setSetting(key, v === '1' ? '1' : '0'); return null; }
  if (isPriceKey(key)) {
    const cur = key.endsWith(':stars') ? 'stars' : 'ton';
    try { await W.setSetting(key, W.normPrice(cur, v)); } catch (e) { return e.message; }
    return null;
  }
  if (key === 'ton_address') {
    if (v === '-') { await W.setSetting(key, ''); return null; }
    if (!validAddress(v)) return 'آدرس ولت معتبر نیست (آدرس گرام ۴۸ نویسه‌ای یا raw).';
    await W.setSetting(key, v); return null;
  }
  if (key === 'trx_address' || key === 'bsc_address') {
    if (v === '-') { await W.setSetting(key, ''); return null; }
    const re = key === 'trx_address' ? /^T[1-9A-HJ-NP-Za-km-z]{33}$/ : /^0x[0-9a-fA-F]{40}$/;
    if (!re.test(v)) return key === 'trx_address' ? 'آدرس ترون معتبر نیست (با T شروع می‌شود، ۳۴ نویسه).' : 'آدرس BEP20 معتبر نیست (0x… ۴۲ نویسه).';
    await W.setSetting(key, v); return null;
  }
  if (key === 'memo_prefix') {
    if (!/^[A-Za-z0-9]{2,8}$/.test(v)) return 'پیشوند ممو: ۲ تا ۸ حرف/عدد انگلیسی.';
    await W.setSetting(key, v.toUpperCase()); return null;
  }
  if (key === 'toncenter_key') { await W.setSetting(key, v === '-' ? '' : v.slice(0, 200)); return null; }
  if (LABEL[key]) {
    const n = Number(v.replace(',', '.'));
    if (!Number.isFinite(n) || n < 0 || n > 1e6) return 'یک عدد معتبر بفرست.';
    if (/(_fee_|ref_pct)/.test(key) && n > 100) return 'درصد باید بین ۰ تا ۱۰۰ باشد.';
    await W.setSetting(key, String(n)); return null;
  }
  return 'کلید نامعتبر.';
}
