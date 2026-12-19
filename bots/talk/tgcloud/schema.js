import { table, integer, text } from 'sdk/db';

export const settings = table('settings', { key: text().primaryKey(), value: text().notNull() });
export const kv = table('kv', { k: text().primaryKey(), v: text().notNull(), until: integer().notNull().default(0) });
// گروه‌ها: enabled=۰ تا ادمین گروه فعالش کند؛ lvl = درصد احتمال پاسخ به پیام‌های عادی؛ tag_h = هر چند ساعت یک نفر را تگ کند (۰ = خاموش)
export const groups = table('groups', {
  chat_id: integer().primaryKey(), title: text().notNull().default(''), enabled: integer().notNull().default(1), lvl: integer().notNull().default(25),
  tag_h: integer().notNull().default(12), jokes: integer().notNull().default(1), games: integer().notNull().default(1), learn: integer().notNull().default(1),
  adm_ok: integer().notNull().default(1), added_by: integer().notNull().default(0), last_tag: integer().notNull().default(0), last_at: integer().notNull().default(0), last_say: integer().notNull().default(0)
});
// بانک پاسخ: هر ردیف «حرفی که در گروه‌ها زده شده» ← «پاسخ ثبت‌شدهٔ هوش مصنوعی»؛ سقف ۱۰۰۰ ردیف برای هر ربات
export const bank = table('bank', { id: integer().primaryKey({ autoIncrement: true }), key: text().notNull().unique(), trig: text().notNull(), reply: text().notNull(), uses: integer().notNull().default(0), ts: integer().notNull() });
// صف حرف‌هایی که هنوز پاسخی برایشان ثبت نشده (دسته‌ای به هوش مصنوعی می‌رود، نه تک‌تک)
export const pend = table('pend', { id: integer().primaryKey({ autoIncrement: true }), key: text().notNull().unique(), text: text().notNull(), ts: integer().notNull() });
// اعضای دیده‌شده برای «تگ کردن گاهی»؛ k = "گروه:کاربر"
export const seen = table('seen', { id: integer().primaryKey({ autoIncrement: true }), k: text().notNull().unique(), chat_id: integer().notNull(), user_id: integer().notNull(), name: text().notNull().default(''), last: integer().notNull().default(0) });
// کاربرانی که در پیوی ربات را استارت کرده‌اند (برای پیام همگانی و آمار)
export const pusers = table('pusers', { user_id: integer().primaryKey(), name: text().notNull().default(''), ts: integer().notNull().default(0) });
// جوک/داستان/حقیقت/جرات/تگ‌هایی که مالک خودش اضافه کرده؛ kind = joke|story|truth|dare|tag
export const custom = table('custom', { id: integer().primaryKey({ autoIncrement: true }), kind: text().notNull(), text: text().notNull(), ts: integer().notNull().default(0) });
