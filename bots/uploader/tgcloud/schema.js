import { table, integer, text } from 'sdk/db';

export const settings = table('settings', { key: text().primaryKey(), value: text().notNull() });
export const kv = table('kv', { k: text().primaryKey(), v: text().notNull(), until: integer().notNull().default(0) });
export const admins = table('admins', { user_id: integer().primaryKey(), perms: text().notNull().default(''), added_at: integer().notNull() });
export const links = table('links', {
  code: text().primaryKey(), creator_id: integer().notNull(), created_at: integer().notNull(),
  opens: integer().notNull().default(0), title: text().notNull().default(''),
  paused: integer().notNull().default(0), pass: text().notNull().default(''), expires_at: integer().notNull().default(0), max_opens: integer().notNull().default(0),
  protect: integer().notNull().default(-1), autodel: integer().notNull().default(-1), invites: integer().notNull().default(0)
});
// دعوت: هر کاربر تازه (که هرگز ربات را استارت نزده) فقط برای یک دعوت‌کننده و یک لینک شمرده می‌شود
export const invites = table('invites', { invitee: integer().primaryKey(), inviter: integer().notNull(), code: text().notNull(), ts: integer().notNull() });
export const items = table('items', {
  id: integer().primaryKey({ autoIncrement: true }), code: text().notNull(), pos: integer().notNull(), kind: text().notNull(),
  file_id: text(), body: text().notNull().default(''), ents: text().notNull().default('[]')
});
export const draft_items = table('draft_items', {
  id: integer().primaryKey({ autoIncrement: true }), user_id: integer().notNull(), mid: integer().notNull(), kind: text().notNull(),
  file_id: text(), body: text().notNull().default(''), ents: text().notNull().default('[]'), ts: integer().notNull().default(0)
});
export const users = table('users', {
  user_id: integer().primaryKey(), first_seen: integer().notNull(), captcha_ok: integer().notNull().default(0), deliveries: integer().notNull().default(0), banned: integer().notNull().default(0), last_seen: integer().notNull().default(0)
});
export const opens_day = table('opens_day', { day: text().primaryKey(), n: integer().notNull().default(0), users: integer().notNull().default(0) });
export const del_queue = table('del_queue', {
  id: integer().primaryKey({ autoIncrement: true }), chat_id: integer().notNull(), message_id: integer().notNull(), at: integer().notNull()
});
