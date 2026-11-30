import { api } from 'sdk';
import { isBanned } from '../lib/wallet/core.js';

// پورت pre_checkout در factory_market.py: فقط فاکتور شارژ کیف پول (dep:) و کاربر غیرمسدود.
export default async function (q) {
  const ok = String(q?.invoice_payload || '').startsWith('dep:') && !(await isBanned(q.from.id));
  await api.answerPreCheckoutQuery({ pre_checkout_query_id: q.id, ok, ...(ok ? {} : { error_message: 'پرداخت ممکن نیست.' }) });
}
