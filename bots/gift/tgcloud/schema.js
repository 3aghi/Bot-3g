import { table, integer, text } from 'sdk/db';

export const settings = table('settings', { key: text().primaryKey(), value: text().notNull() });
export const kv = table('kv', { k: text().primaryKey(), v: text().notNull(), until: integer().notNull().default(0) });
export const account = table('account', { id: integer().primaryKey(), api_id: integer().notNull().default(0), api_hash: text().notNull().default(''), phone: text().notNull().default(''), session: text().notNull().default(''), ready: integer().notNull().default(0) });
export const seen = table('seen', { slug: text().primaryKey(), stars: integer().notNull(), ts: integer().notNull() });
export const xacc = table('xacc', { id: integer().primaryKey(), phone: text().notNull().default(''), session: text().notNull().default(''), ready: integer().notNull().default(0) });
