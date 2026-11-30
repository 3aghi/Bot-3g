# کارخانه ربات‌سازی ساقی — مهاجرت Serverless نسخهٔ ۳۵

این بسته ادامهٔ انتقال سورس v32 به Telegram Serverless است. نسخهٔ Python مرجع داخل `legacy-v32/` نگهداری شده است.

## قابلیت‌های این مرحله
- ثبت و اعتبارسنجی توکن ربات کاربر با Bot API `getMe`.
- تطبیق آیدی عددی واردشده با کاربر تأییدشدهٔ Telegram Mini App.
- عدم ذخیرهٔ توکن خام در دیتابیس یا لاگ.
- ثبت متادیتای ربات فرزند با وضعیت `token_verified_serverless_setup_required`.
- گزارش صریح عدم پشتیبانی selfbot مبتنی بر MTProto در runtime فعلی.

## محدودیت‌های مهم
- اعتبارسنجی توکن به معنی Deploy نیست. هر ربات فرزند برای اجرای مستقل به Serverless فعال‌شده در BotFather و پروژه/CLI Access مختص همان ربات نیاز دارد.
- سلف‌ساز v32 با Pyrogram/Kurigram، ورود شماره و کد و Session کاربر کار می‌کند. Serverless فعلی محیط Bot API + HTTP + SQLite در V8 isolate است و MTProto یا پردازش دائمی در آن مستند نشده؛ پس سلف واقعی را نمی‌توان با این runtime اجرا کرد.
- این بسته هنوز نسخهٔ نهایی کارخانه نیست و نباید به‌عنوان سامانهٔ تولیدی کامل معرفی شود.

## توسعه محلی
```bash
npm install
npm run check
```

پس از دریافت دسترسی رسمی Serverless برای ربات مادر:
```bash
npx tgcloud login
npx tgcloud push
npx tgcloud migrate
```

مستندات رسمی: https://core.telegram.org/bots/serverless

## نسخه ۳۶ — مالک اصلی و کنترل عمومی

شناسه مالک اصلی از سورس نسخه ۳۲ حفظ شده است: `7535343420`. دستورهای `/owner`، `/public on|off`، `/grant`، `/revoke`، `/ban` و `/unban` اضافه شده‌اند. عملیات مالک در `audit_log` ثبت می‌شود. جزئیات و محدودیت‌های صادقانهٔ اجرای سلف و ربات‌های فرزند در `docs/OWNER_AND_RUNTIME_REALITY.fa.md` آمده است.

توجه: این نسخه هنوز استقرار زنده یا مهاجرت کامل همهٔ ۱۳ نوع فرزند نیست. `npm run check` فقط Syntax جاوااسکریپت را بررسی می‌کند.

## ربات‌ساز واقعی (میزبان Cloudflare)
ساخت و اجرای ربات‌های کاربران (با توکن یا Managed Bots): راهنمای راه‌اندازی در `SETUP.fa.md`.
