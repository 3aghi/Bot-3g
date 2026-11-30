// پرداخت موفق استارز → شارژ کیف پول (پورت paid()/after_deposit() از factory_market.py).
import { api } from 'sdk';
import * as W from '../wallet/core.js';
import { OWNER, tell } from './guard.js';

export async function handleSuccessfulPayment(message) {
  const sp = message?.successful_payment;
  if (!sp || sp.currency !== 'XTR' || !String(sp.invoice_payload || '').startsWith('dep:')) return false;
  const uid = message.from.id, amt = Number(sp.total_amount);
  const res = await W.deposit(uid, 'stars', amt, 'st:' + sp.telegram_payment_charge_id);
  if (res === null) return true; // قبلاً ثبت شده (ارسال مجدد تلگرام)
  await api.sendMessage({ chat_id: message.chat.id, parse_mode: 'HTML',
    text: `✅ <b>شارژ موفق</b>\n➕ <b>${amt}</b> ⭐ به کیف پولت اضافه شد.\nموجودی: ${await W.header(uid)}`,
    reply_markup: { inline_keyboard: [[{ text: '💰 کیف پول', callback_data: 'w:menu', style: 'success' }, { text: '🏠 خانه', callback_data: 'home', style: 'danger' }]] } });
  if (res.bonus) { const [rid, b] = res.bonus; await tell(rid, `🎁 <b>پاداش زیرمجموعه</b>\nیکی از دوستانت کیف پولش را شارژ کرد.\n➕ <b>${W.human('stars', b)}</b> به حساب تو اضافه شد.`); }
  await tell(OWNER, `💰 شارژ: کاربر <code>${uid}</code> — ${W.human('stars', amt)}`);
  return true;
}
