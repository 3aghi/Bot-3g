import { table, integer, text, real } from 'sdk/db';
export const settings = table('settings', { key: text().primaryKey(), value: text().notNull() });
export const kv = table('kv', { k: text().primaryKey(), v: text().notNull(), until: integer().notNull().default(0) });
const n = () => integer().notNull().default(0);
// bal = اعتبار خرید (از Stars)، earn = درآمد فروش (تنها بخش قابل برداشت)
export const users = table('users', { id: integer().primaryKey(), name: text().notNull().default(''), bal: n(), earn: n() });
export const stores = table('stores', { id: integer().primaryKey({ autoIncrement: true }), owner: integer().notNull().unique(), name: text().notNull(), suspended: n() });
export const products = table('products', { id: integer().primaryKey({ autoIncrement: true }), store: integer().notNull(), title: text().notNull(), price: integer().notNull(), auto: n(), off: n() });
export const stock = table('stock', { id: integer().primaryKey({ autoIncrement: true }), product: integer().notNull(), kind: text().notNull(), payload: text().notNull(), used: n() });
export const orders = table('orders', { id: integer().primaryKey({ autoIncrement: true }), buyer: integer().notNull(), seller: integer().notNull(), product: integer().notNull(), title: text().notNull(), price: integer().notNull(), status: text().notNull(), ts: n() });
export const pays = table('pays', { charge: text().primaryKey(), uid: integer().notNull(), amount: integer().notNull(), ts: n() });
export const withdraws = table('withdraws', { id: integer().primaryKey({ autoIncrement: true }), uid: integer().notNull(), amount: integer().notNull(), dest: text().notNull(), status: text().notNull().default('pending'), ts: n() });
