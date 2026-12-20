// پرداخت موفق استارز → شارژ کیف پول (پورت paid()/after_deposit() از factory_market.py).
import { api } from 'sdk';
import * as W from '../wallet/core.js';
import { OWNER, tell } from './guard.js';
import { ldAfterDeposit } from '../linkdoni.js';

export async function handleSuccessfulPayment(message) {
  const sp = message?.successful_payment;
  if (!sp || sp.currency !== 'XTR' || !String(sp.invoice_payload || '').startsWith('dep:')) return false;
  const uid = message.from.id, amt = Number(sp.total_amount);
  // پول از کاربر گرفته شده؛ خطای ثبت نباید بی‌صدا بماند. ref یکتاست، پس تلاش دوباره دوبار شارژ نمی‌کند.
  const ref = 'st:' + sp.telegram_payment_charge_id;
  let res; const dep = async () => (await W.usdMode()) ? W.depositUsd(uid, 'stars', amt, ref) : W.deposit(uid, 'stars', amt, ref);
  try { res = await dep(); }
  catch {
    try { res = await dep(); }
    catch (e) {
      console.error('stars deposit failed', uid, amt, e?.message || e);
      await tell(OWNER, `🚨 <b>پرداخت استارز ثبت نشد</b>\nکاربر: <code>${uid}</code>\nمبلغ: ${amt} ⭐\nشناسهٔ پرداخت: <code>${sp.telegram_payment_charge_id}</code>\n\nبا دستور <code>/charge ${uid} stars ${amt}</code> دستی شارژ کن (اول «/user ${uid}» را ببین که دوبار نشود).`);
      await tell(message.chat.id, '⚠️ پرداختت رسید ولی ثبت آن در کیف پول خطا داد. برای مدیر پیام فرستاده شد و پیگیری می‌شود.');
      return true;
    }
  }
  if (res === null) return true; // قبلاً ثبت شده (ارسال مجدد تلگرام)
  await api.sendMessage({ chat_id: message.chat.id, parse_mode: 'HTML',
    text: `✅ <b>شارژ موفق</b>\n➕ <b>${res.usd ? W.fmt('usd', res.usd) + `</b> (${amt} ⭐)<b>` : amt + '</b> ⭐'} به کیف پولت اضافه شد.\nموجودی: ${await W.header(uid)}`,
    reply_markup: { inline_keyboard: [[{ text: '💰 کیف پول', callback_data: 'w:menu', style: 'success' }, { text: '🏠 خانه', callback_data: 'home', style: 'danger' }]] } });
  if (res.bonus) { const [rid, b] = res.bonus; await tell(rid, `🎁 <b>پاداش زیرمجموعه</b>\nیکی از دوستانت کیف پولش را شارژ کرد.\n➕ <b>${W.human(res.usd ? 'usd' : 'stars', b)}</b> به حساب تو اضافه شد.`); }
  try { await ldAfterDeposit(uid, message.chat.id); } catch (e) { console.error('ld after deposit', e?.message || e); }
  await tell(OWNER, `💰 شارژ: کاربر <code>${uid}</code> — ${W.human('stars', amt)}`);
  return true;
}
