# نصب خودکار Mini App روی Saghi Bot Factory v21 (Waifly)

این ZIP شامل سورس کارخانه با Mini App و آدرس HTTPS از پیش تنظیم‌شده است. پورت سرویس همچنان روی تنظیم PORT هاست یا 25014 می‌ماند؛ در پنل Waifly چیزی وارد نکنید.

## کار لازم در Cloudflare (فقط یک بار)
Cloudflare Worker جدا از فایل‌های Waifly است؛ استخراج ZIP روی Waifly کد Worker را منتشر نمی‌کند. قبل یا بعد از استخراج ZIP، این کار را انجام دهید:
1. وارد Cloudflare شوید و از `Workers & Pages`، Worker با نام `small-hall-bbd0` را باز کنید.
2. `Edit code` را بزنید.
3. محتوای فایل `cloudflare_worker.js` همین ZIP را کامل جایگزین کد آزمایشی فعلی کنید.
4. `Deploy` را بزنید.
5. هیچ Environment Variable، Binding، دامنه یا پورتی اضافه نکنید؛ هاست `node1.waifly.com` و پورت `25014` از قبل در فایل تنظیم شده‌اند.

آدرس عمومی Mini App از قبل مشخص است: `https://small-hall-bbd0.soroshsamad.workers.dev/app`.

## نصب روی Waifly
1. از `factory.db` و پوشه‌های داده/سشن یک نسخه پشتیبان بگیرید.
2. ZIP را در همان مسیر ریشه سورس کارخانه استخراج و فایل‌های هم‌نام را جایگزین کنید. فایل‌های داده، دیتابیس‌ها، سشن‌ها و ZIPهای فرزند را حذف نکنید.
3. ربات مادر را Restart کنید.
4. برنامه به‌صورت خودکار از آدرس `https://small-hall-bbd0.soroshsamad.workers.dev` برای Mini App استفاده می‌کند.
5. پس از Deploy کد Worker و Restart مادر، URL مینی‌اپ `https://small-hall-bbd0.soroshsamad.workers.dev/app` است. برای Launch App روی پروفایل، همین URL را یک‌بار در BotFather بخش Main App ثبت کنید.

## نکته
اگر Worker هنوز کد آزمایشی قبلی را اجرا کند، Mini App کار نمی‌کند. ابتدا فایل `cloudflare_worker.js` را در Worker منتشر کنید. تمام ربات‌ها و دیتابیس‌ها همچنان روی Waifly باقی می‌مانند.
