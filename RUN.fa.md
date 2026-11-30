# اجرای ربات ساقی (SaghiFatherbot) روی Telegram Serverless

توکن CLI ربات داخل `.tgcloud/credentials` گذاشته شده؛ پس نیازی به `tgcloud login` نیست.
**این پوشه را در هیچ مخزن عمومی آپلود نکن** (`.tgcloud/` در `.gitignore` هست، ولی خود zip حاوی توکن است).

## پیش‌نیاز
- Node.js نسخهٔ ۱۸ یا بالاتر (۲۲ پیشنهاد می‌شود)
- اینترنت با دسترسی به `cloud.telegram.org`

## مراحل (روی کامپیوتر یا سرور خودت)
```bash
unzip SaghiFatherbot.zip && cd Saghi_botsaz-main
npm install
npm run check          # بررسی نحوی، باید صفر خطا بدهد
npx tgcloud migrate    # ساخت جدول‌های دیتابیس
npx tgcloud push       # آپلود کد و مینی‌اپ
npx tgcloud webhook    # باید «in sync» نشان بدهد
```

بعد از آن، ربات را در تلگرام باز کن و `/start` بزن.

## نکته‌ها
- مالک کارخانه با آیدی عددی `7535343420` تعریف شده (فایل `tgcloud/lib/access.js`). اگر آیدی خودت فرق دارد، همان‌جا عوضش کن و دوباره `npx tgcloud push` بزن.
- حالت عمومی پیش‌فرض روشن است، یعنی هر کسی `/start` بزند پنل را می‌بیند.
- قبل از استفادهٔ مینی‌اپ/TON، آدرس واقعی اپ را در `static/tonconnect-manifest.json` به‌جای `REPLACE_WITH_APP_HOST` بگذار و مینی‌اپ را در BotFather روی همین ربات تنظیم کن.
- دستور `/probe` (فقط مالک) روی سرور واقعی فرض‌های پلتفرم را تست می‌کند؛ بعد از اولین push حتماً یک بار بزنش.
- محدودیت: سلف‌ساز/MTProto روی Serverless اجرا نمی‌شود (جزئیات در `docs/OWNER_AND_RUNTIME_REALITY.fa.md`).
