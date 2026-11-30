// آدرس مینی‌اپ روی Telegram Serverless (خروجی `tgcloud push` → Static)
export const MINI_APP_URL = 'https://app8749032453.tgcloud.ai/';
// روی میزبان Cloudflare آدرس مینی‌اپ همان آدرس خود Worker است.
export const appUrl = () => { const h = globalThis.__saghiHost?.(); return h?.publicUrl ? h.publicUrl + '/' : MINI_APP_URL; };
export const MINI_APP_TITLE = 'پنل کارخانه';
