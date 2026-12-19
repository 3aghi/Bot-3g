# قرارداد تکمیل کامل Mini App و انتقال بازی‌های اصلی از Python v32

تاریخ ممیزی: 2026-11-28  
شاخه توسعه: `feature/miniapp-games-parity`  
مرجع رفتاری: `legacy-v32/`  
شاخه اصلی: `main`

## تصمیم اولویت (اصلاح‌شده)

1. **ابتدا کل Mini App نسخه Python باید به JavaScript/Telegram Serverless منتقل و کامل شود.**
2. بازی‌های اصلی و پولی Mini App اولویت بالاتر از بازی نمایشی انفجار دارند.
3. بازی انفجار فقط سرگرمی با سکه مستقل است؛ در انتهای انتقال بازی‌ها قرار می‌گیرد و نباید توسعه آن باعث عقب‌افتادن بازی‌های اصلی شود.
4. پس از تکمیل، تست و تأیید Mini App، توسعه و تکمیل موتور اصلی Bot Factory ادامه پیدا می‌کند تا ساخت ربات فرزند واقعاً کار کند.
5. نسخه Python v32 منبع حقیقت رفتار است. حذف، ساده‌سازی، mock و پاسخ ساختگی ممنوع است. `main` تا پایان توسعه پایدار و بدون تغییر می‌ماند.

## یافته‌های قطعی ممیزی

### ۱. رابط Mini App
- `legacy-v32/factory_miniui.py`: رابط اصلی 238KB؛ شامل داشبورد، کیف پول، بازار، ساخت ربات، پنل مالک، سرگرمی، بازی‌های PVP، API credentials و حساب سلف.
- `legacy-v32/factory_miniapp.py`: backend اصلی 58KB؛ داشبورد، مدیریت ربات‌ها، آمار، کیف پول، واریز/برداشت، انتقال، درآمد، سفارش گسترده، بازار و واکنش.
- `legacy-v32/factory_minibuild.py`: ساخت ربات از Mini App، بررسی توکن، قیمت/پلن/کوپن، ورود اکانت، مدیریت سلف اکانت، گزارش و تنظیمات مالک.
- `legacy-v32/factory_pvp.py`: موتور مدیریت مسابقه و اقتصاد بازی‌های اصلی.
- `legacy-v32/pvp_bomb.py`, `pvp_tank.py`, `pvp_chess.py`: موتورهای واقعی بازی.
- `legacy-v32/pvp_ai.py`: هوش مصنوعی بازی‌ها.
- `legacy-v32/factory_gate.py`: شرط عضویت و دسترسی سرگرمی/PVP.
- `legacy-v32/factory_fun.py`: بازی انفجار نمایشی/سرگرمی؛ در اولویت پایین‌تر.
- `legacy-v32/factory_apicreds.py`: گردش دریافت API ID/HASH در Mini App.
- `legacy-v32/tests/offline_test_pvp.py` و `tests/e2e_pvp.py`: تست‌های مرجع PVP.

### ۲. Backend فعلی JavaScript ناقص است
`tgcloud/lib/mini/router.js` فقط تعداد کمی مسیر کیف پول را وصل کرده است. مسیر overview و bots فعلاً داده ساختگی صفر/آرایه خالی می‌دهند. اکثر APIهای رابط نسخه Python در Router جاوااسکریپت وجود ندارند؛ از جمله:
- PVP و موتورهای بازی
- ساخت ربات، استعلام توکن، quote و coupon
- ورود/کد/رمز/لغو و API credentials
- self-account targets و ارسال حساب
- بازار، سفارش‌ها و پنل بازار مالک
- wide orders و income
- react سفارش/بررسی
- قیمت‌گذاری، کوپن، گزارش و reset مالک
- fun و پنل آن

این placeholderها باید با منطق واقعی جایگزین شوند؛ نه اینکه صرفاً route به پاسخ ثابت وصل شود.

## فهرست کامل قابلیت‌های Mini App برای انتقال

### A. داشبورد و مدیریت ربات‌های فرزند
- `GET /api/mini/me`
- `GET /api/mini/overview`
- `GET /api/mini/bots`
- `GET /api/mini/bots/:bot_id`
- `POST /api/mini/bots/:bot_id/action`
- `POST /api/mini/bots/:bot_id/renew`
- `POST /api/mini/bots/:bot_id/upgrade`
- آمار واقعی هر ربات و وضعیت اجرا/اشتراک/انقضا
- کنترل امن ربات‌های متعلق به همان کاربر

### B. کیف پول و تراکنش‌ها
- `GET /api/mini/wallet`
- `POST /api/mini/wallet/address`
- `POST /api/mini/transfer`
- `POST /api/mini/deposit/stars`
- `POST /api/mini/withdraw`
- `POST /api/mini/deposit/check`
- تاریخچه، trace منشأ وجوه، برداشت و پنل مالک
- استفاده از توابع اتمیک کیف پول موجود؛ هیچ دستکاری مستقیم balance مجاز نیست.

### C. درآمد، سفارش گسترده و بازار
- `GET /api/mini/income`
- `GET /api/mini/wide`
- `POST /api/mini/wide/link`
- `POST /api/mini/wide/claim`
- `POST /api/mini/wide/order`
- `GET /api/mini/market`
- `POST /api/mini/market/buy`
- مسیرهای مدیریت بازار مالک، محصولات، grid قیمت و تحویل/بازپرداخت سفارش

### D. ساخت ربات از Mini App
- `GET /api/mini/build/kinds`
- `POST /api/mini/build/token`
- `POST /api/mini/build/quote`
- `POST /api/mini/build/create`
- `POST /api/mini/build/hunter/send`
- `GET /api/mini/selfacc/targets`
- `POST /api/mini/selfacc/send`
- `POST /api/mini/login/code`
- `POST /api/mini/login/password`
- `POST /api/mini/login/cancel`
- حفظ مالک عددی، نوع ربات، قیمت، پلن، کوپن، API credentials و session با همان قوانین v32
- جلوگیری از ثبت توکن تکراری یا توکن مادر؛ بازپرداخت کامل در شکست ساخت.

### E. پنل مالک Mini App
- `GET /api/mini/admin`
- `POST /api/mini/admin/hold`
- `POST /api/mini/admin/withdraw/:wid`
- `GET/POST /api/mini/admin/market...`
- `GET/POST /api/mini/admin/pricing`
- `GET /api/mini/admin/coupons`
- `POST /api/mini/admin/coupon`
- `GET /api/mini/admin/report`
- `GET /api/mini/admin/orders`
- `POST /api/mini/admin/reset` فقط با بکاپ موفق و تأیید صریح
- همه مسیرهای مالک باید با OWNER سمت سرور کنترل شوند.

### F. واکنش و API credentials
- `GET /api/mini/react`
- `POST /api/mini/react/probe`
- `POST /api/mini/react/order`
- `POST /api/mini/apicreds/send`
- `POST /api/mini/apicreds/verify`
- `POST /api/mini/apicreds/cancel`
- worker دائمی Python در Serverless نباید کپی شود؛ باید اجرای زمان‌بندی‌شده/درخواست‌محور و پایدار طراحی شود.

## بازی‌های اصلی (اولویت بالاتر)

بازی‌های اصلی موجود در Mini App طبق کد Python:
- **دوئل بمب** با موتور `pvp_bomb.Game`
- **نبرد تانک** با موتور `pvp_tank.Game`
- **شطرنج** با موتور `pvp_chess.Game`

مدیر مسابقه `factory_pvp.Pvp` و AI `pvp_ai.py` بخشی از بازی‌اند؛ انتقال فقط سه فایل موتور کافی نیست.

قابلیت‌های لازم:
- لابی و وضعیت همه بازی‌ها
- صف حریف‌یابی، match atomic، لینک دعوت و join
- حالت‌ها، حرکت/اکشن معتبر سمت سرور، snapshot و پایان بازی
- ارزهای Stars و TON با حفظ واحد و لات هر بازیکن
- ورودی، pot، مالیات، carry کسری، جایزه، refund، draw، cancel و recovery
- AI، تنظیمات سطح/دقت/تاخیر و سود/زیان AI
- gate عضویت، محدودیت نرخ، انقضای صف و لینک، پنل مالک و آمار
- تست‌های سناریویی و parity با Python

### مسیرهای PVP
- `GET /api/mini/pvp/lobby`
- `GET /api/mini/pvp/link/:code`
- `POST /api/mini/pvp/link/:code/join`
- `POST /api/mini/pvp/:game/link`
- `GET /api/mini/pvp/:game/state`
- `POST /api/mini/pvp/:game/join`
- `POST /api/mini/pvp/:game/cancel`
- `POST /api/mini/pvp/:game/act`
- `GET/POST /api/mini/admin/pvp`
- `GET/POST /api/mini/admin/pvp/ai`

### اقتصاد و ضدتقلب
- هر بازی/مسابقه state سمت سرور دارد؛ کلاینت فقط intent حرکت را می‌فرستد.
- هیچ state یا نتیجه مالی از کلاینت پذیرفته نمی‌شود.
- join و settlement باید در برابر دو درخواست هم‌زمان idempotent باشد.
- draw/cancel/timeout/restart دقیقاً یک‌بار لات خرج‌شده را refund کند.
- برنده فقط بر اساس موتور سرور تعیین شود.
- ورودی هر بازیکن با ارز خودش ثبت شود؛ هیچ تبدیل یا اختلاط TON/Stars صورت نگیرد.
- مالیات fractional carry و قواعد خاص burned در تانک دقیقاً مثل Python بماند.

## بازی انفجار: آخرین اولویت بازی
`factory_fun.py` بازی سرگرمی با سکه مخصوص خودش است، نه بازی اصلی و نه کیف پول واقعی. بعد از بازی‌های اصلی منتقل می‌شود. هیچ مسیر مالی PVP نباید به این سکه متصل شود.

## معماری انتقال به Serverless
Python از حافظه، صف، timer و workerهای طولانی استفاده می‌کند. در Serverless نباید فرض شود invocation بعدی همان isolate یا همان حافظه را می‌بیند.

الزامات:
1. state پایدار بازی، صف، دعوت، session ورود و jobها در SQLite/ذخیره‌ساز پایدار با schema روشن.
2. تمام زمان‌ها از timestamp سرور محاسبه شوند؛ request بعدی state را advance کند.
3. قفل/شرط CAS و idempotency برای join، حرکت، settle و refund.
4. هر job دارای lease/expiry و recovery باشد؛ worker دائمی کپی نشود.
5. polling UI با rate limit اختصاصی read/game کنترل شود؛ با سقف عمومی نوشتن کیف پول قاطی نشود.
6. Telegram initData سمت سرور اعتبارسنجی شود.
7. عملیات مالی فقط از wallet core و primitives مورد تأیید استفاده کند.
8. هیچ mock یا fallback با پاسخ موفق/داده جعلی برای feature منتقل‌نشده باقی نماند.

## ترتیب توسعه اجباری

- [ ] 0. ساخت ماتریس parity تمام APIهای Python در برابر JS؛ مشخص کردن هر route و schema.
- [ ] 1. انتقال کامل سه بازی اصلی و manager/AI/gate/اقتصاد؛ ابتدا duel، سپس tank، سپس chess.
- [ ] 2. پایدارسازی state و match-making برای Serverless؛ تست هم‌زمانی، restart، refund و settlement.
- [ ] 3. اتصال UI بازی‌های اصلی و تست واقعی Mini App در Telegram.
- [ ] 4. انتقال کامل داشبورد، آمار و مدیریت ربات‌های فرزند.
- [ ] 5. انتقال کامل بازار، درآمد، wide orders، واکنش و پنل مالک.
- [ ] 6. انتقال کامل ساخت ربات از داخل Mini App، ورود حساب و API credentials.
- [ ] 7. انتقال انفجار سرگرمی و سایر جزئیات فرعی Mini App.
- [ ] 8. تست کامل همه مسیرها، امنیت، اقتصاد، موبایل و رگرسیون؛ رفع placeholderها.
- [ ] 9. **فقط بعد از تکمیل Mini App:** ادامه توسعه موتور اصلی Bot Factory و اطمینان از ساخت و اجرای ربات فرزند.
- [ ] 10. freeze و انتشار فقط با گزارش تست و وضعیت‌های جداگانه OFFLINE VERIFIED / TELEGRAM LIVE VERIFIED.

## معیار نهایی تکمیل Mini App
- هیچ دکمه UI به route مفقود یا placeholder ختم نشود.
- همه APIهای استفاده‌شده در `factory_miniui.py` با backend واقعی و schema سازگار پاسخ دهند.
- همه رفتارهای Python مرجع حفظ شده و حذف قابلیت اعلام‌نشده صفر باشد.
- ساخت ربات، کنترل ربات، بازار، wallet و بازی‌ها از داخل Telegram واقعی کار کنند.
- هیچ عملیات مالی دوبار اجرا نشود و هیچ شکست ساخت/بازی باعث گم‌شدن پول نشود.
- تست‌های offline، parity، concurrency و regression سبز باشند.
- تأیید live فقط بعد از اجرای واقعی داخل Telegram اعلام شود.

## وضعیت فعلی واقعی
- ممیزی انجام شده و نبود backend بیشتر قابلیت‌ها در JS تأیید شده است.
- شاخه توسعه مستقل ساخته شده است.
- این سند قرارداد و ترتیب صحیح کار است؛ به معنی انتقال یا اجرای کامل هیچ بازی/قابلیتی نیست.
- فعلاً هیچ feature به‌عنوان LIVE VERIFIED گزارش نمی‌شود.


## ثبت پیشرفت پیاده‌سازی — 2026-11-28

### انجام‌شده در شاخهٔ توسعه (WIP، هنوز ادغام/انتشار نشده)
- مسیرهای `GET /api/mini/admin/fun` و `POST /api/mini/admin/fun` به Router جاوااسکریپت متصل شدند.
- کنترل مالک برای خواندن و تغییر تنظیمات سرگرمی اعمال شد.
- عملیات پنل مدیریت سرگرمی از Python v32 در سطح تنظیمات منتقل شد: روشن/خاموش، شروع رویداد و تعیین هدیه/سقف شرط، صفرکردن موجودی سکه‌ها، افزایش epoch و آمار تعداد کاربران/سکه‌های در گردش.
- جدول `fun_coins` به schema و DDL تست اضافه شد.
- تست آفلاین `tests/test_fun_admin.mjs` به مجموعهٔ regression اضافه شد.
- regex پارامترهای مسیر در Router اصلاح شد؛ مسیرهای دارای `:param` اکنون به‌درستی استخراج می‌شوند.

### محدودیت‌های باقی‌مانده (نباید تکمیل‌شده تلقی شوند)
- موتور پایدار راند انفجار و مسیرهای `/api/mini/fun/*` هنوز منتقل نشده‌اند؛ بنابراین انتقال سرگرمی هنوز کامل نیست.
- بازی‌های اصلی PVP و سایر APIهای Mini App همچنان در صف انتقال هستند.
- تست جدید به مخزن اضافه شده، اما اجرای CI/تست روی این commit هنوز تأیید نشده است.
- هیچ تست Telegram LIVE انجام نشده و هیچ تغییری به `main` ادغام نشده است.

PR کاری: https://github.com/amir3aghi/-/pull/2


## پیشرفت پیاده‌سازی بعدی — 2026-11-28 (همان شاخه، بدون شاخهٔ موازی)

### سرگرمی / انفجار
- موتور انفجار از `legacy-v32/factory_fun.py` به `tgcloud/lib/mini/fun_engine.js` منتقل شد.
- راند، seed و hash، نقطهٔ crash، فازهای betting/flying/crashed، سقف شرط، شرط خودکار، cashout، شرط راند بعد، لغو شرط، history، هدیهٔ epoch و refund هنگام خاموشی پیاده‌سازی شده‌اند.
- state در SQLite با version/CAS و قفل مستقل ذخیره می‌شود تا به حافظهٔ isolate وابسته نباشد.
- مسیرهای `/api/mini/fun/state`, `bet`, `next`, `cashout` و پنل `/api/mini/admin/fun` ثبت شده‌اند.
- جداسازی سکهٔ سرگرمی از TON/Stars در تست regression بررسی می‌شود.

### پنل مدیریت سه بازی اصلی
- تنظیمات بازی‌های duel/tank/chess، مالیات، ورودی‌ها، زمان بازی، تنظیمات صف/لینک، فهرست حریف‌های AI و gate به مسیرهای پنل مالک منتقل شده‌اند.
- مسیرهای `/api/mini/admin/pvp` و `/api/mini/admin/pvp/ai` ثبت شده‌اند.
- تا زمانی که موتورهای بازی و settlement واقعاً منتقل و تست نشده‌اند، فعال‌کردن بازی یا AI عمداً رد می‌شود؛ جلوگیری از نمایش بازی غیرقابل‌اجرا از جعل آمادگی مهم‌تر است.

### تست
- تست‌های مستقل `tests/test_fun_engine.mjs` و `tests/test_pvp_admin.mjs` به `tests/run_all.sh` اضافه شده‌اند.
- GitHub Actions برای commit `a048abc0ea8826a5c5008b07974682348a1adb88` با نتیجهٔ SUCCESS تمام شد: syntax check و Full offline regression suite.
- این موفقیت فقط OFFLINE VERIFIED است؛ Telegram LIVE VERIFIED نیست.

### هنوز منتقل نشده
- موتورهای اصلی PVP: `pvp_bomb.py`, `pvp_tank.py`, `pvp_chess.py`, `pvp_ai.py`، حریف‌یابی پایدار، دعوت با لینک، snapshot، پایان بازی، settlement/refund و recovery.
- APIهای اصلی Mini App شامل overview/bots/detail/action/renew/upgrade، income، wide، market، واکنش، pricing/coupons/orders/report، build/token/create، ورود Hunter/self-account و API credentials.
- وضعیت شش child bot جاوا و مسیر provisioning واقعی باید بعد از Mini App ممیزی شود؛ endpoint فعلی `createBot.js` فقط job می‌سازد و خودش ربات زنده ایجاد نمی‌کند، پس نباید آن را ساخت موفق تلقی کرد.

### قاعدهٔ ادامه
- همین شاخهٔ `feature/miniapp-games-parity` و همین PR کاری ادامه پیدا کند؛ شاخهٔ جدید نساز.
- هیچ تغییری به `main` تا پایان parity و تست‌های واقعی نرود.


## مرحلهٔ بعدی انتقال — PVP و APIهای اصلی Mini App

### انجام‌شده در شاخهٔ واحد توسعه
- موتورهای مستقل `pvp_bomb.js`, `pvp_tank.js`, `pvp_chess.js` اضافه شدند؛ شامل snapshot و serialize/rehydrate برای اجرای Serverless.
- مدیر پایدار PVP در `pvp_engine.js` اضافه شد: صف، حریف‌یابی، لینک دعوت، پیوستن، لغو صف، state/action، sweep صف‌های منقضی و پیشبرد بازی‌های فعال حتی در invocationهای بعدی.
- state مسابقه در `mk_settings` و رکوردهای مسابقه در `pvp_matches` نگهداری می‌شوند؛ قفل PVP مستقل از قفل بازی انفجار است.
- پرداخت جایزه، مالیات، carry کسری و refund با journal یکتا در `pvp_settlements` idempotent شده‌اند تا retry باعث پرداخت دوباره نشود.
- مسیرهای `/api/mini/pvp/lobby`, `/pvp/:game/state`, `join`, `act`, `cancel`, `link`, `/pvp/link/:code` و `join` ثبت شده‌اند.
- بازی‌های سه‌گانه از پنل مالک قابل روشن/خاموش‌اند؛ حریف‌های AI تا زمان انتقال موتور AI عمداً خاموش می‌مانند.
- محدودیت درخواست بازی جداگانه و پایدار ۴۰ درخواست در ۱۰ ثانیه است؛ بازی‌ها از محدودیت عمومی کیف پول ۴۰ درخواست در دقیقه مستثنا هستند.

### APIهای Mini App منتقل‌شده تا این مرحله
- داشبورد و فهرست/جزئیات ربات‌های ثبت‌شده، با وضعیت واقعی deployment و نمایش «—» برای آمار غیرقابل‌دسترسی (به‌جای صفر جعلی).
- درآمد، واریزها، برداشت‌های پرداخت‌شده و پاداش معرفی.
- کاتالوگ ساخت ربات، quote قیمت، بررسی توکن Bot API و کوپن‌ها.
- قیمت‌گذاری مالک، گزارش مالی مالک (قسمت‌هایی که داده‌شان در دیتابیس جدید وجود دارد).
- پنل سرگرمی/انفجار، gate عضویت، تنظیمات PVP و حریف‌های AI.

### تست
- GitHub Actions برای commit `64c93ca5651d35229ab4414f52d6618ce80962ec` با نتیجهٔ SUCCESS: syntax check و Full offline regression suite؛ شامل تست PVP صف/شطرنج/لینک/تسویه/لغو و سه موتور بازی.
- این هنوز فقط OFFLINE VERIFIED است، نه Telegram LIVE VERIFIED.

### باقی‌مانده‌های مسدودکنندهٔ تکمیل Mini App
- انتقال کامل AI بازی‌ها و مقایسهٔ رفتار موتورهای بازی با تست‌های مرجع Python؛ RNG در نسخهٔ JS هنوز از مولد Python استفاده نمی‌کند و باید در parity نهایی بررسی شود.
- بازار/سفارش‌های گسترده/واکنش و APIهای متصل به اکانت‌های MTProto.
- ورود حساب Hunter و Self-account، دریافت API ID/HASH با نگهداری امن نشست، ساخت و تحویل واقعی ربات فرزند، تمدید/ارتقا، گزارش و سفارش‌های بازار.
- اجرای واقعی در Telegram Mini App و آزمون موبایل/هم‌زمانی/بازی دوکاربره.
- پس از Mini App، ممیزی و تست واقعی شش ربات جاوا و مسیر provisioning کارخانه.

### هشدار وضعیت
- `POST /api/mini/build/create` فعلاً عمداً خطای 501 می‌دهد؛ ساخت job صوری یا اعلام موفقیت بدون deployment ممنوع است.
- عملیات start/stop/renew/upgrade ربات فرزند تا اتصال به deployment واقعی عمداً موفق گزارش نمی‌شوند.
- این شاخه و PR همان مسیر واحد توسعه هستند؛ `main` هنوز دست‌نخورده است.


### تأیید مجدد تست پس از اصلاح نرخ مالیات لینک
- commit `cdc18d9c6f304d494bdab54158d122ace9deda03` نیز با GitHub Actions موفق شد؛ syntax check و Full offline regression suite هر دو SUCCESS.
- مالیات نمایش‌داده‌شده در پیش‌نمایش لینک اکنون از نرخ ذخیره‌شده هنگام ایجاد همان لینک خوانده می‌شود، نه تنظیم جدیدی که بعداً مالک تغییر داده باشد.


## رفع باگ اتصال بازی‌های PVP به رابط Mini App — 2026-11-28

- علت قطعیِ ناسازگاری قرارداد API پیدا شد: رابط Python/HTML بعد از join، action، cancel و ساخت/پیوستن به دعوت، پاسخ دارای فیلد `state` را می‌خواند و همان را به renderer بازی می‌دهد؛ wrapperهای JavaScript فقط نتیجهٔ عملیات (مانند `{status,mid}` یا `{ok:true}`) برمی‌گرداندند و `state` در پاسخ وجود نداشت. در نتیجه رابط با `undefined` کار می‌کرد و polling/render بازی‌ها می‌شکست.
- `tgcloud/lib/mini/pvp_routes.js` اصلاح شد: پاسخ تمام عملیات join/action/cancel/link-create/link-join اکنون snapshot تازهٔ سرور را در `state` همراه نتیجه برمی‌گرداند. برای پایان مسابقه نیز state نهایی از مسیر استاندارد `P.state` بازیابی می‌شود.
- `tests/test_pvp_manager.mjs` گسترش یافت تا قرارداد `state` را برای chess، duel/bomb و tank، شامل صف، شروع بازی و action بررسی کند؛ همچنین پاسخ لغو و لینک دعوت را بررسی می‌کند.
- commitهای این اصلاح: `c74952d` و `8018f2f` و تست سه‌بازی `e8af0c0`.
- این اصلاح در شاخهٔ واحد `feature/miniapp-games-parity` و PR #2 است؛ `main` تغییر نکرده.
- وضعیت تست: تست‌های جدید به مجموعه اضافه شده‌اند، اما در این بررسی اجرای موفق GitHub Actions برای HEAD جدید هنوز دریافت/تأیید نشده است. بنابراین این تغییر هنوز OFFLINE VERIFIED یا TELEGRAM LIVE VERIFIED اعلام نمی‌شود.
- فعال‌بودن بازی‌ها و قیمت ورودی همچنان از پنل مالک کنترل می‌شود؛ برای جلوگیری از ورود ناخواسته به بازی پولی، هیچ بازی‌ای خودکار با ورودی مالی روشن نمی‌شود. پس از فعال‌سازی و تعیین قیمت، هر کاربری که از gate عمومی عبور کند می‌تواند وارد صف یا لینک دعوت شود.


## رفع مشکل نمایش منوی بازی و بازیابی مسابقه — 2026-11-28

- علت قراردادی دیگر در مقایسه با Python v32 پیدا شد: endpoint لابی JavaScript فقط `games/sys/now` می‌داد؛ نسخهٔ Python علاوه بر آن `busy` و `gate` را نیز برمی‌گرداند. رابط برای بازیابی صف/مسابقه پس از بازکردن مجدد Mini App به `busy` و برای نمایش صفحهٔ الزام عضویت/تگ به `gate` وابسته است.
- `pvp_engine.pvpLobby(uid)` اکنون بازی جاری کاربر را از ردیف فعال/صف استخراج می‌کند و `busy` را می‌دهد.
- `pvpLobbyRoute` اکنون نتیجهٔ بررسی gate را نیز در پاسخ لابی قرار می‌دهد؛ در نتیجه UI می‌تواند به‌جای گیرکردن روی صفحهٔ بارگذاری، علت محدودیت دسترسی را نشان دهد.
- UI مرجع `legacy-v32/factory_miniui.py` بعد از دریافت لابی در `pvBoot` رندر می‌شود و خطای اولین درخواست بازی را به کاربر نشان می‌دهد، به‌جای اینکه فقط چند بار بی‌صدا تکرار کند.
- تست‌های `test_pvp_manager.mjs` و `test_pvp_admin.mjs` قرارداد `busy` و `gate` را بررسی می‌کنند.
- این تغییرات هنوز نیازمند اجرای CI روی PR جدید و تست Telegram LIVE هستند. هیچ ادعای اجرای زنده یا آماده‌بودن نهایی مطرح نمی‌شود.


### تکمیل مسیر Gate در لابی PVP
- لابی باید حتی برای کاربری که هنوز شرط عضویت/تگ را تکمیل نکرده قابل دریافت باشد؛ در غیر این صورت رابط نمی‌تواند پیام راهنما و دکمهٔ بررسی دوباره را نمایش دهد.
- `pvpLobbyRoute` اکنون gate را بدون مسدودکردن درخواست لابی برمی‌گرداند؛ تمام درخواست‌های واقعی بازی (state/join/act/cancel/link) همچنان gate را اجباری بررسی می‌کنند.
- `tests/test_fun_gate.mjs` اکنون این تمایز را آزمایش می‌کند: لابی gate مسدود را گزارش می‌دهد، اما state بازی برای همان کاربر رد می‌شود.


## پیشرفت تکمیلی PVP — 2026-12-19

### اصلاحات موتور مسابقه
- وضعیت نهایی موتور قبل از تلاش برای تسویه در ذخیره‌ساز پایدار ثبت می‌شود؛ اگر پرداخت موقتاً شکست بخورد، حرکت نهایی از بین نمی‌رود و sweep بعدی تسویه را دوباره اجرا می‌کند.
- نتیجه هر بازیکن قبل از بستن رکورد مسابقه ذخیره می‌شود تا شکست در مرحلهٔ نهایی‌سازی باعث گم‌شدن نتیجه نشود.
- تست رگرسیون، خطای اجباری در پرداخت جایزه را ایجاد می‌کند و بازیابی بدون پرداخت دوباره را بررسی می‌کند؛ کمبود موجودی مالک و refund هر دو طرف هنگام گم‌شدن state نیز تست می‌شوند.
- برای شطرنج، ترتیب صندلی دو بازیکن در مسابقهٔ عمومی تصادفی است.

### هوش مصنوعی PVP
- ماژول مستقل `pvp_ai.js` برای بمب، تانک و شطرنج اضافه شد.
- بمب: نقشهٔ خطر با زنجیرهٔ انفجار، زمان‌بندی شعله، BFS برای فرار و انتخاب هدف بر اساس آیتم/جعبه/حریف.
- تانک: تشخیص مسیر گلوله و جاخالی، خط دید با فولاد/آجر، BFS تا موقعیت تیراندازی و شلیک به هدف/آجر.
- شطرنج: ارزیابی مهره و خانه، ترتیب حرکت‌ها، Negamax با Alpha-Beta در عمق ۱ تا ۳ و محدودیت زمان/گره برای جلوگیری از مصرف CPU بی‌مهار.
- تصمیم‌های AI در زمان اجرای شبیه‌سازی انجام می‌شوند؛ RNG و تایمرهای تصمیم‌گیری در state مسابقه ذخیره و بعد از اجرای مجدد بازیابی می‌شوند.
- حریف‌های AI بعد از زمان انتظار تنظیم‌شده وارد صف می‌شوند؛ هر حریف هم‌زمان فقط یک مسابقه فعال دارد.
- پنل مالک امکان تنظیم فهرست حریف‌ها، بازی‌های مجاز، مهارت، دقت و زمان انتظار را دارد؛ روشن‌کردن AI بدون حداقل یک حریف فعال رد می‌شود.
- ورودی هر حریف هوشمند واقعاً از کیف پول مالک با helper اتمیک `pvpAiReserve` کسر و لات‌های آن هم‌زمان در ردیف مسابقه ذخیره می‌شود؛ اگر مالک موجودی کافی نداشته باشد، مسابقه با AI ساخته نمی‌شود و صف برای حریف انسانی باز می‌ماند.
- برد AI، جایزهٔ دو ورودی را به کیف پول مالک می‌پردازد؛ برد انسان، جایزهٔ دو ورودی را پس از مالیات به انسان می‌دهد؛ مساوی هر دو ورودی را برمی‌گرداند؛ در سوختن تانک هر دو ورودی می‌سوزد.
- سود/زیان AI در دفتر ثبت جداگانه و با شناسهٔ یکتای مسابقه ثبت می‌شود؛ retry نهایی‌سازی باعث دوباره‌شماری PnL نمی‌شود. در بازیابی state گم‌شده نیز لات‌های بازیکن و مالک refund می‌شوند.
- در برد انسان، جایزه از مجموع دو ورودی پرداخت می‌شود و مالیات از مسیر wallet core محاسبه می‌شود؛ در برد AI، ورودی بازیکن به‌عنوان سود AI ثبت می‌شود؛ مساوی ورودی انسان را برمی‌گرداند.

### تست‌های افزوده‌شده
- `tests/test_pvp_parity.mjs`: سناریوهای عمیق‌تر برای حرکت، انفجار، آیتم‌ها، پایان مسابقه، تانک‌ها، ساعت و قوانین شطرنج.
- `tests/test_pvp_ai.mjs`: اجرای brainهای بمب/تانک، صف AI، نوبت شطرنج، بازیابی state، تسویه برد انسان/AI و جلوگیری از دوباره‌شماری سود AI.
- `tests/test_pvp_manager.mjs`: بازیابی وضعیت نهایی پس از شکست موقت پرداخت.
- GitHub Actions برای commit `2f306b8f4bce71c260ab46cead437b716e9c4bfc` با نتیجهٔ SUCCESS تمام شد: JavaScript syntax/import check و Full offline regression suite؛ لاگ شامل PASS تست‌های PVP parity، manager و AI است.
- اصلاحات بعدی تا HEAD فعلی `6c12328` در حال اجرای CI مجدد هستند؛ بنابراین موفقیت commit قبلی به معنی تأیید خودکار HEAD جدید نیست.

### بازی انفجار و دروازهٔ عضویت
- عملیات شرط، برداشت، تسویهٔ خودکار، بازپرداخت و ذخیرهٔ runtime با `withTx` و undo جبرانی هم‌راستا شده‌اند؛ شکست ذخیره باعث باقی‌ماندن پرداخت/کسر بدون state نمی‌شود.
- reset یک راند تازه با hash تازه می‌سازد؛ خاموش‌کردن بازی، شرط‌های فعال را فوراً به سکه برمی‌گرداند.
- دروازهٔ عضویت کانال روی خطای Telegram API دیگر fail-open نیست؛ خطای بررسی عضویت، دسترسی را رد و برای پنل مالک ثبت می‌کند.
- تست‌های جدید: crash قطعی، auto cashout، برداشت دستی، rollback هنگام خطای ذخیره، باخت، خاموش‌کردن و refund، و fail-closed عضویت.

### وضعیت تأیید
- OFFLINE VERIFIED: commit `a94710bb1c665d008797a01d26d6fd5af1afb2f7` — JavaScript syntax/import check و Full offline regression suite موفق؛ شامل Fun engine/gate و PVP parity/manager/AI، تست rollback برای صف/لینک و تست‌های تاکتیکی AI.
- Deploy workflow در PR به‌درستی SKIPPED شد؛ هیچ Deploy تولیدی انجام نشده است.
- آخرین کد تأییدشده: `a94710bb1c665d008797a01d26d6fd5af1afb2f7`؛ CI موفق.
- TELEGRAM LIVE VERIFIED: هنوز انجام نشده است.
- AI جاوااسکریپت عمداً بازنویسی شده و دنبالهٔ تصمیم‌ها قرار نیست با Python یکسان باشد؛ منطق استراتژیک و محدودیت مصرف CPU پیاده‌سازی شده، اما کیفیت بازی واقعی هر سطح مهارت هنوز به تست زنده و بازخورد بازیکن نیاز دارد.
