import { table, integer, text } from 'sdk/db';

export const settings = table('settings', { key: text().primaryKey(), value: text().notNull() });
export const kv = table('kv', { k: text().primaryKey(), v: text().notNull(), until: integer().notNull().default(0) });
// دسترسی کاربران (مالک همیشه دسترسی دارد). until=0 یعنی بدون انقضا
export const users = table('users', { uid: integer().primaryKey(), name: text().notNull().default(''), allowed: integer().notNull().default(0), until: integer().notNull().default(0), ts: integer().notNull().default(0), tier: text().notNull().default('normal') });
export const selfs = table('selfs', {
  uid: integer().primaryKey(), conn: text().notNull().default(''), rights: text().notNull().default('{}'), first_name: text().notNull().default(''), last_name: text().notNull().default(''),
  enabled: integer().notNull().default(1), ar_on: integer().notNull().default(1), away_on: integer().notNull().default(0), away_text: text().notNull().default(''),
  clock_on: integer().notNull().default(0), clock_last: text().notNull().default(''), style: text().notNull().default(''), hour: integer().notNull().default(0), sent: integer().notNull().default(0)
});
export const replies = table('replies', { id: integer().primaryKey({ autoIncrement: true }), uid: integer().notNull(), keyword: text().notNull(), answer: text().notNull(), exact: integer().notNull().default(0), mode: text().notNull().default(''), loc: text().notNull().default('all'), loc_chat: text().notNull().default('') });
// فقط زمان آخرین پیام منشی به هر مخاطب؛ متن هیچ پیامی ذخیره نمی‌شود.
export const away_seen = table('away_seen', { k: text().primaryKey(), ts: integer().notNull() });
// اکانت اختیاری مالک (نشست رمزنگاری‌شده) و قابلیت‌های آن
export const account = table('account', { id: integer().primaryKey(), api_id: integer().notNull().default(0), api_hash: text().notNull().default(''), phone: text().notNull().default(''), session: text().notNull().default(''), ready: integer().notNull().default(0) });
// اکانت‌های وارد‌شده با شماره (چندتایی با aid). uid=صاحب اکانت (کاربر)، by_owner=1 یعنی مالک اضافه کرده (رایگان)
export const accs = table('accs', { aid: integer().primaryKey({ autoIncrement: true }), uid: integer().notNull().default(0), label: text().notNull().default(''), phone: text().notNull().default(''), session: text().notNull().default(''), ready: integer().notNull().default(0), tier: text().notNull().default('normal'), until: integer().notNull().default(0), by_owner: integer().notNull().default(0), ts: integer().notNull().default(0) });
export const dm_consents = table('dm_consents', { uid: integer().primaryKey(), enabled: integer().notNull().default(1), ts: integer().notNull().default(0) });
// پرونده‌های گزارش تخلف؛ گزارش نهایی توسط مالک در رابط رسمی تلگرام ارسال می‌شود.
export const reports = table('reports', { id: integer().primaryKey({ autoIncrement: true }), uid: integer().notNull(), aid: integer().notNull().default(0), target: text().notNull(), reason: text().notNull(), notes: text().notNull().default(''), status: text().notNull().default('pending'), ts: integer().notNull().default(0) });
export const acfx = table('acfx', { id: integer().primaryKey(), name_on: integer().notNull().default(0), bio_on: integer().notNull().default(0), first_name: text().notNull().default(''), last_name: text().notNull().default(''), about: text().notNull().default(''), last: text().notNull().default('') });
// روابط (عشق/رفیق/دشمن) برای هر مخاطب: پیام او را با جملهٔ همان رابطه جواب می‌دهد
export const rels = table('rels', { id: integer().primaryKey({ autoIncrement: true }), uid: integer().notNull(), target: integer().notNull(), rel: text().notNull(), gender: text().notNull().default('male'), name: text().notNull().default('') });

// تبچی: تبلیغ زمان‌بندی‌شده (ad) و فوروارد خودکار پست کانال (fwd) به گروه‌هایی که مالک انتخاب کرده
export const tjobs = table('tjobs', { id: integer().primaryKey({ autoIncrement: true }), kind: text().notNull(), name: text().notNull().default(''), body: text().notNull().default(''), src: text().notNull().default(''), interval_min: integer().notNull().default(60), enabled: integer().notNull().default(0), last_run: integer().notNull().default(0), last_msg: integer().notNull().default(0), cursor: integer().notNull().default(0), src_msg: integer().notNull().default(0), prev: text().notNull().default('') });
export const ttargets = table('ttargets', { id: integer().primaryKey({ autoIncrement: true }), job_id: integer().notNull(), k: text().notNull(), cid: text().notNull(), h: text().notNull().default('0'), title: text().notNull().default('') });

// موتور زندهٔ اکانت: گروه‌های تحت نظر (خوشامد/پاسخ/ری‌اکشن)، ری‌اکشن خودکار روی افراد، معافین جوین اجباری PV
export const wgroups = table('wgroups', { id: integer().primaryKey({ autoIncrement: true }), k: text().notNull(), cid: text().notNull(), h: text().notNull().default('0'), title: text().notNull().default(''), pts: integer().notNull().default(0), welcome_on: integer().notNull().default(0), welcome_text: text().notNull().default('') });
export const areact = table('areact', { target: integer().primaryKey(), emoji: text().notNull() });
export const pvx = table('pvx', { uid: integer().primaryKey() });

// خرید خودکار گیفت ریسیل با Stars اکانت: سفارش با سقف قیمت، تعداد و مهلت
export const gorders = table('gorders', { id: integer().primaryKey({ autoIncrement: true }), max_stars: integer().notNull(), qty: integer().notNull().default(1), bought: integer().notNull().default(0), spent: integer().notNull().default(0), until: integer().notNull().default(0), enabled: integer().notNull().default(1), names: text().notNull().default('["*"]'), min_price: integer().notNull().default(125), status: text().notNull().default('active') });
export const glog = table('glog', { id: integer().primaryKey({ autoIncrement: true }), ts: integer().notNull().default(0), status: text().notNull().default(''), title: text().notNull().default(''), num: integer().notNull().default(0), price: integer().notNull().default(0), detail: text().notNull().default('') });

// ── Gram 💎: ارز درون‌ربات سلف‌ساز (جدا از مینی‌اپ مادر؛ معادل «برف» پایتون) ──
export const gwallet = table('gwallet', { uid: integer().primaryKey(), bal: integer().notNull().default(0), last_daily: integer().notNull().default(0), ref_by: integer().notNull().default(0), invited: integer().notNull().default(0), memo: text().notNull().default(''), name: text().notNull().default('') });
export const gledger = table('gledger', { id: integer().primaryKey({ autoIncrement: true }), uid: integer().notNull(), delta: integer().notNull(), kind: text().notNull(), ref: text().notNull().default(''), ts: integer().notNull().default(0) });
export const gpays = table('gpays', { id: integer().primaryKey({ autoIncrement: true }), uid: integer().notNull(), nano: integer().notNull(), grams: integer().notNull(), ref: text().notNull(), ts: integer().notNull().default(0), status: integer().notNull().default(0) });
export const gtx = table('gtx', { hash: text().primaryKey() });
