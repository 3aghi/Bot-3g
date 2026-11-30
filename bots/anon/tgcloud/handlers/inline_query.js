// نجوا. توجه: نام این هندلر در مستندات Serverless تأیید نشده؛ در /probe و اولین دیپلوی بررسی می‌شود.
import { onInline } from '../lib/main.js';
export default async function (inlineQuery) { await onInline(inlineQuery); }
