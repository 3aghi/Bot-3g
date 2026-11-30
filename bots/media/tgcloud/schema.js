import { table, integer, text, real } from 'sdk/db';
export const settings = table('settings', { key: text().primaryKey(), value: text().notNull() });
export const kv = table('kv', { k: text().primaryKey(), v: text().notNull(), until: integer().notNull().default(0) });
const n = () => integer().notNull().default(0);
export const users = table('users', { id: integer().primaryKey(), name: text().notNull().default(''), notify: n() });
export const media = table('media', { id: integer().primaryKey({ autoIncrement: true }), title: text().notNull(), norm: text().notNull(), genre: text().notNull().default(''), year: text().notNull().default(''), views: n(), added: n() });
export const files = table('files', { id: integer().primaryKey({ autoIncrement: true }), media_id: integer().notNull(), file_id: text().notNull(), uniq: text().notNull(), kind: text().notNull(), name: text().notNull().default('') });
export const favs = table('favs', { k: text().primaryKey(), uid: integer().notNull(), media_id: integer().notNull() });
