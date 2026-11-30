import { table, integer, text, real } from 'sdk/db';

// Serverless: کلید مرکب نداریم؛ برای یکتایی جفت‌ها ستون k = "الف:ب" با unique ساخته می‌شود.
export const settings = table('settings', { key: text().primaryKey(), value: text().notNull() });
export const kv = table('kv', { k: text().primaryKey(), v: text().notNull(), until: integer().notNull().default(0) });
export const users = table('users', {
  id: integer().primaryKey(), name: text(), code: text().unique(), bal: integer().notNull().default(0), banned: integer().notNull().default(0),
  state: text().notNull().default(''), sd: text().notNull().default(''), ref: integer().notNull().default(0), cur: integer().notNull().default(0),
  joined: integer(), seen: integer(), invites: integer().notNull().default(0)
});
export const admins = table('admins', { id: integer().primaryKey() });
export const profiles = table('profiles', {
  uid: integer().primaryKey(), fname: text().notNull().default(''), lname: text().notNull().default(''), gender: integer().notNull().default(0),
  age: integer().notNull().default(0), city: text().notNull().default(''), ptype: text().notNull().default(''), seek: integer().notNull().default(-1),
  amin: integer().notNull().default(18), amax: integer().notNull().default(99), ori: integer().notNull().default(0), intr: integer().notNull().default(0),
  fant: text().notNull().default(''), bseek: integer().notNull().default(-1), singer: text().notNull().default(''), movie: text().notNull().default(''),
  hobby: text().notNull().default(''), dating: integer().notNull().default(0), dpaid: integer().notNull().default(0)
});
export const anon = table('anon', { id: integer().primaryKey({ autoIncrement: true }), k: text().notNull().unique(), owner: integer().notNull(), visitor: integer().notNull() });
export const blocks = table('blocks', { id: integer().primaryKey({ autoIncrement: true }), k: text().notNull().unique(), owner: integer().notNull(), target: integer().notNull() });
export const sessions = table('sessions', { uid: integer().primaryKey(), peer: integer().notNull(), kind: text().notNull(), ts: integer() });
export const bqueue = table('bqueue', { uid: integer().primaryKey(), ts: integer().notNull() });
export const dreq = table('dreq', { id: integer().primaryKey({ autoIncrement: true }), k: text().notNull().unique(), frm: integer().notNull(), dst: integer().notNull(), ts: integer() });
export const wcontacts = table('wcontacts', { id: integer().primaryKey({ autoIncrement: true }), k: text().notNull().unique(), owner: integer().notNull(), key: text().notNull(), label: text(), ts: integer() });
export const txs = table('txs', { hash: text().primaryKey() });
export const pays = table('pays', {
  id: integer().primaryKey({ autoIncrement: true }), uid: integer(), kind: text(), amount: real(), coins: integer(), ref: text().unique(), ts: integer(),
  status: integer().notNull().default(0)
});
export const reports = table('reports', { id: integer().primaryKey({ autoIncrement: true }), frm: integer(), target: integer(), kind: text(), ts: integer() });
export const fjoin = table('fjoin', { chat: text().primaryKey(), title: text(), link: text() });
export const unmatched = table('unmatched', { hash: text().primaryKey(), value: integer(), comment: text(), kind: text(), ts: integer() });
export const refs = table('refs', { new_: integer().primaryKey(), ref: integer(), ts: integer() });
export const whispers = table('whispers', {
  tok: text().primaryKey(), s: integer().notNull(), tid: integer().notNull().default(0), tun: text().notNull().default(''), t: text().notNull(),
  label: text().notNull().default(''), state: integer().notNull().default(0), seen: integer().notNull().default(0), ch: integer().notNull().default(0), ts: integer().notNull()
});
