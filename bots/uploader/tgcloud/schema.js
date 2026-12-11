import { table, integer, text } from 'sdk/db';

export const settings = table('settings', { key: text().primaryKey(), value: text().notNull() });
export const kv = table('kv', { k: text().primaryKey(), v: text().notNull(), until: integer().notNull().default(0) });
export const admins = table('admins', { user_id: integer().primaryKey(), perms: text().notNull().default(''), added_at: integer().notNull() });
export const links = table('links', {
  code: text().primaryKey(), creator_id: integer().notNull(), created_at: integer().notNull(),
  opens: integer().notNull().default(0), title: text().notNull().default('')
});
export const items = table('items', {
  id: integer().primaryKey({ autoIncrement: true }), code: text().notNull(), pos: integer().notNull(), kind: text().notNull(),
  file_id: text(), body: text().notNull().default(''), ents: text().notNull().default('[]')
});
export const draft_items = table('draft_items', {
  id: integer().primaryKey({ autoIncrement: true }), user_id: integer().notNull(), mid: integer().notNull(), kind: text().notNull(),
  file_id: text(), body: text().notNull().default(''), ents: text().notNull().default('[]'), ts: integer().notNull().default(0)
});
export const users = table('users', {
  user_id: integer().primaryKey(), first_seen: integer().notNull(), captcha_ok: integer().notNull().default(0), deliveries: integer().notNull().default(0)
});
export const del_queue = table('del_queue', {
  id: integer().primaryKey({ autoIncrement: true }), chat_id: integer().notNull(), message_id: integer().notNull(), at: integer().notNull()
});
