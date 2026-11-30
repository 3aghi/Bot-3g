# راه‌اندازی Cloudflare (اختیاری)

> ربات مادر **همین الان** روی Telegram Serverless کار می‌کند و به Cloudflare نیازی ندارد.
> Cloudflare فقط برای میزبانی ربات‌های فرزند است. اگر الان لازم نداری، کاری نکن.

## مرحلهٔ ۱ — ساخت توکن Cloudflare
1. در مرورگر این آدرس را باز کن (مستقیم به صفحهٔ توکن‌ها می‌رود):
```
https://dash.cloudflare.com/profile/api-tokens
```
2. اگر باز نشد: بالا سمت راست روی آیکون آدمک (پروفایل) بزن ← «Profile» ← از منوی کنار «API Tokens».
3. بزن روی دکمهٔ آبی «Create Token».
4. در لیست قالب‌ها، جلوی «Edit Cloudflare Workers» بزن «Use template».
5. اگر قسمت Account Resources یا Zone Resources خواست، همان گزینهٔ اول (Include ← حساب خودت) را بگذار.
6. پایین صفحه بزن «Continue to summary» و بعد «Create Token».
7. توکن را کپی کن (فقط یک بار نشان داده می‌شود؛ آن را جایی نفرست).

## مرحلهٔ ۲ — گذاشتن توکن در GitHub
1. برو به مخزن `amir3aghi/-` در GitHub.
2. بزن روی «Settings» (بالای مخزن).
3. از منوی کنار بزن روی «Secrets and variables» و بعد «Actions».
4. بزن روی «New repository secret».
5. در کادر Name این را بنویس:
```
CLOUDFLARE_API_TOKEN
```
6. در کادر Secret توکن مرحلهٔ ۱ را «پیست» کن و بزن «Add secret».

## مرحلهٔ ۳ — دو Secret دیگر (همین روش، مرحلهٔ ۲)
- نام اول: `BOT_TOKEN` ← مقدار: توکن یک ربات **آزمایشی** از BotFather.
  ⚠️ توکن @SaghiFatherbot را اینجا نگذار؛ وب‌هوک ربات مادر از Serverless برداشته می‌شود.
- نام دوم: `MASTER_KEY` ← مقدار: هر رمز طولانی دلخواه (حداقل ۳۲ حرف).

## مرحلهٔ ۴ — اجرا
1. در GitHub بزن روی تب «Actions».
2. از لیست سمت چپ بزن روی «راه‌اندازی کارخانه (Cloudflare)».
3. سمت راست بزن «Run workflow» و بعد دکمهٔ سبز «Run workflow».
4. صبر کن تا تیک سبز بیاید.
