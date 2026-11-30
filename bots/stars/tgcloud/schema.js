import { table, integer, text } from 'sdk/db';

export const settings = table('settings', { key: text().primaryKey(), value: text().notNull() });
export const kv = table('kv', { k: text().primaryKey(), v: text().notNull(), until: integer().notNull().default(0) });
export const users = table('users', {
  user_id: integer().primaryKey(), username: text().notNull().default(''), full_name: text().notNull().default(''), is_premium: integer().notNull().default(0), points: integer().notNull().default(0),
  phone: text().notNull().default(''), phone_verified: integer().notNull().default(0), created_at: integer().notNull(), last_seen: integer().notNull(), verified_gift: integer().notNull().default(0),
  verified_nft: integer().notNull().default(0), telegram_level: integer().notNull().default(0), risk_score: integer().notNull().default(0), captcha_ok: integer().notNull().default(0),
  ip_blocked: integer().notNull().default(0), ultra_ok: integer().notNull().default(0), banned: integer().notNull().default(0), blocked_bot: integer().notNull().default(0)
});
export const referrals = table('referrals', { id: integer().primaryKey({ autoIncrement: true }), referrer_id: integer().notNull(), invited_id: integer().notNull().unique(), status: text().notNull().default('pending'), reward: integer().notNull().default(0), created_at: integer().notNull(), note: text().notNull().default('') });
export const products = table('products', { id: integer().primaryKey({ autoIncrement: true }), kind: text().notNull(), name: text().notNull(), price: integer().notNull(), description: text().notNull().default(''), active: integer().notNull().default(1), created_at: integer().notNull(), metadata: text().notNull().default('{}') });
export const orders = table('orders', {
  id: integer().primaryKey({ autoIncrement: true }), user_id: integer().notNull(), product_id: integer().notNull(), product_name: text().notNull(), cost: integer().notNull(), status: text().notNull().default('pending'),
  created_at: integer().notNull(), finished_at: integer(), finished_by: integer(), note: text().default(''), request_key: text().unique(), channel_id: text(), channel_message_id: integer()
});
export const ledger = table('ledger', { id: integer().primaryKey({ autoIncrement: true }), user_id: integer().notNull(), delta: integer().notNull(), reason: text().notNull(), reference: text().unique(), created_at: integer().notNull() });
export const sponsors = table('sponsors', { id: integer().primaryKey({ autoIncrement: true }), user_id: integer().notNull(), gift_link: text().notNull(), price: integer().notNull(), target_members: integer().notNull(), channel_link: text().notNull(), status: text().notNull().default('pending'), reason: text().notNull().default(''), created_at: integer().notNull(), product_id: integer(), gift_slug: text().notNull().default(''), gift_received: integer().notNull().default(0) });
export const sponsor_campaigns = table('sponsor_campaigns', { id: integer().primaryKey({ autoIncrement: true }), sponsor_id: integer().notNull().unique(), chat_id: text().notNull(), invite_link: text().notNull().default(''), start_count: integer().notNull().default(0), target_count: integer().notNull(), status: text().notNull().default('active'), created_at: integer().notNull(), finished_at: integer() });
export const join_channels = table('join_channels', { id: integer().primaryKey({ autoIncrement: true }), chat_id: text().notNull().unique(), title: text().notNull().default(''), username: text().notNull().default(''), invite_link: text().notNull().default(''), created_at: integer().notNull() });
export const coins = table('coins', { code: text().primaryKey(), title: text().notNull(), rate: text().notNull().default('0'), min_points: integer().notNull().default(1), active: integer().notNull().default(1), product_id: integer() });
export const audit_log = table('audit_log', { id: integer().primaryKey({ autoIncrement: true }), actor_id: integer().notNull(), action: text().notNull(), target: text().notNull().default(''), details: text().notNull().default(''), created_at: integer().notNull() });
