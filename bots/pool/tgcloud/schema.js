import { table, integer, text, real } from 'sdk/db';
export const settings = table('settings', { key: text().primaryKey(), value: text().notNull() });
export const kv = table('kv', { k: text().primaryKey(), v: text().notNull(), until: integer().notNull().default(0) });
const n = () => integer().notNull().default(0);
const one = () => integer().notNull().default(1);
export const users = table('users', { id: integer().primaryKey(), name: text().notNull().default(''), money: integer().notNull().default(20), bank: n(), bank_day: n(), power: one(), speed: one(), quality: one(), belly: integer().notNull().default(100), hunger: real().notNull().default(100), unc: real().notNull().default(0), calc: n(), food: n(), daily_key: n(), streak: n(), xp: n(), level: one(), activity_total: n(), activity_today: n(), activity_date: text().notNull().default(''), diamonds: n(), tickets: n(), common_chests: n(), mission_state: text().notNull().default('{}'), pets_state: text().notNull().default('{}'), pet_dog_coin: n(), pet_cat_coin: n(), pet_pigeon_coin: n(), pet_frog_coin: n(), factory_level: n(), factory_unclaimed: n(), factory_last_income: n(), factory_state: text().notNull().default('{}'), relationship_state: text().notNull().default('{}'), life_state: text().notNull().default('{}'), saqi: text().notNull().default('') });

// Append-only audit trail for money/bank movements. Balances remain in users.
export const poolLedger = table('pool_ledger', { id: text().primaryKey(), user_id: integer().notNull(), currency: text().notNull(), delta: integer().notNull(), reason: text().notNull(), counterparty: integer().notNull().default(0), created_at: integer().notNull() });
