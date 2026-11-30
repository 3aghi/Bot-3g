import { table, integer, text, real } from 'sdk/db';
export const settings = table('settings', { key: text().primaryKey(), value: text().notNull() });
export const kv = table('kv', { k: text().primaryKey(), v: text().notNull(), until: integer().notNull().default(0) });
export const users = table('users', { id: integer().primaryKey(), name: text().notNull().default('') });
export const channels = table('channels', { id: integer().primaryKey(), owner: integer().notNull(), title: text().notNull().default(''), emojis: text().notNull().default('👍'), random: integer().notNull().default(0), off: integer().notNull().default(0), count: integer().notNull().default(0) });
