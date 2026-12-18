// Catalog transcribed from v32 factory_minibuild.py KIND_ORDER/KIND_DESC.
// v32 defines 13 kinds, not 14. Do not fabricate a fourteenth kind; reconcile against owner requirements.
export const BOT_CATALOG = [
  ['selfbot','سلف‌ساز','سلف رسمی: پاسخ خودکار، منشی، ساعت کنار نام؛ بدون شماره و کد ورود'],
  ['member13','ممبرگیر','ممبرگیری و فروشگاه با سطوح اشتراک'],
  ['gifthunter','شکارچی گیفت','پایش بازار گیفت و پست آگهی‌های ارزان (با اکانت خودت)'],
  ['groupmgr','مدیریت گروه','قفل‌ها، خوش‌آمد، ضداسپم و آمار'],
  ['saghipool','ساقی‌پول','بازی اقتصادی گروهی (نسخهٔ هسته)'],
  ['mediabot','جستجوی مدیا','کتابخانهٔ فیلم، آهنگ و فایل با جستجو'],
  ['anonbot','چت ناشناس','لینک ناشناس، دوست‌یابی و نجوا'],
  ['contest','مسابقه','مسابقه و قرعه‌کشی با شرط عضویت'],
  ['storebuilder','فروشگاه‌ساز','بازارچهٔ چندفروشنده با Stars و امانت'],
  ['gamebot','ربات بازی','بازی سبک گروهی: پاداش روزانه، شیرخط، دوئل، مسابقه و هدیه (امتیاز مجازی)'],
  ['ultrabot','استارزگیر','دعوت، امتیاز و درخواست برداشت'],
  ['reactionbot','شبکه ری‌اکشن','واکنش خودکار ربات روی پست‌های کانال خودت'],
  ['uploader','آپلودر','آپلود فایل و لینک‌دهی'],
  ['multimanager','مدیریت چنداکانتی','پنل خصوصی مالک کارخانه برای مدیریت چند اکانت، سندر، آنالیز گروه و تأمین‌کنندهٔ ری‌اکشن']
].map(([id,name,description])=>({id,name,description}));
export const findBotKind = id => BOT_CATALOG.find(x=>x.id===id) || null;
