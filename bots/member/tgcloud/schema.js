import { table, integer, text, real } from 'sdk/db';

export const settings = table('settings', { key: text().primaryKey(), value: text().notNull() });
export const kv = table('kv', { k: text().primaryKey(), v: text().notNull(), until: integer().notNull().default(0) });
export const users = table('users', {
  id: integer().primaryKey(), username: text(), first_name: text().notNull().default(''), balance: real().notNull().default(0),
  referred_by: integer(), referral_paid: integer().notNull().default(0), first_seen: integer().notNull().default(0), last_seen: integer().notNull().default(0),
  active: integer().notNull().default(1), phone_verified: integer().notNull().default(0), captcha_verified: integer().notNull().default(0),
  is_premium: integer().notNull().default(0), banned: integer().notNull().default(0), level: integer().notNull().default(1), memo: text().unique()
});
export const admins = table('admins', { user_id: integer().primaryKey(), added_by: integer(), created_at: integer().notNull().default(0) });
export const required_channels = table('required_channels', { id: integer().primaryKey({ autoIncrement: true }), chat_id: text().notNull().unique(), title: text().notNull().default(''), username: text().notNull().default(''), invite_link: text().notNull().default('') });
export const orders = table('orders', {
  id: integer().primaryKey({ autoIncrement: true }), buyer_id: integer().notNull(), target_chat_id: text().notNull(), target_title: text().notNull().default(''), target_username: text().notNull().default(''),
  target_type: text().notNull().default('channel'), description: text().notNull().default(''), quantity: integer().notNull(), price_per_member: real().notNull(), remaining: integer().notNull(),
  status: text().notNull().default('open'), created_at: integer().notNull(), closed_at: integer(), close_reason: text().notNull().default(''), invite_link: text().notNull().default(''),
  receipt_chat: text().notNull().default(''), receipt_msg: integer().notNull().default(0), expires_at: integer().notNull().default(0), expire_refund: integer().notNull().default(1)
});
export const order_claims = table('order_claims', { id: integer().primaryKey({ autoIncrement: true }), k: text().notNull().unique(), order_id: integer().notNull(), worker_id: integer().notNull(), claimed_at: integer().notNull() });
export const transactions = table('transactions', { id: integer().primaryKey({ autoIncrement: true }), user_id: integer().notNull(), amount: real().notNull(), kind: text().notNull(), ref: text().notNull().default(''), created_at: integer().notNull() });
export const blocked_chats = table('blocked_chats', { chat_id: text().primaryKey(), title: text().notNull().default(''), created_at: integer().notNull().default(0) });
export const ton_tx = table('ton_tx', { hash: text().primaryKey(), user_id: integer(), ton: real().notNull().default(0), usd: real().notNull().default(0), memo: text().notNull().default(''), status: text().notNull().default('paid'), created_at: integer().notNull().default(0) });
export const daily_claims = table('daily_claims', { k: text().primaryKey(), user_id: integer().notNull(), claim_date: text().notNull(), amount: real().notNull(), created_at: integer().notNull() });
export const level_rewards = table('level_rewards', { k: text().primaryKey(), user_id: integer().notNull(), level: integer().notNull(), amount: real().notNull(), created_at: integer().notNull() });
export const audit = table('audit', { id: integer().primaryKey({ autoIncrement: true }), actor_id: integer(), action: text().notNull(), details: text().notNull().default(''), created_at: integer().notNull() });
export const account = table('account', { id: integer().primaryKey(), api_id: integer().notNull().default(0), api_hash: text().notNull().default(''), phone: text().notNull().default(''), session: text().notNull().default(''), ready: integer().notNull().default(0) });
// پاداش گیفت/لول دعوت‌شده‌ها (نسخهٔ حرفه‌ای): قانون‌ها و وضعیت سنجش هر کاربر
export const ref_rules = table('ref_rules', { id: integer().primaryKey({ autoIncrement: true }), kind: text().notNull(), lo: integer().notNull().default(0), hi: integer().notNull().default(0), reward: real().notNull().default(0), created_at: integer().notNull().default(0) });
export const traits = table('traits', { user_id: integer().primaryKey(), paid: integer().notNull().default(0), tries: integer().notNull().default(0), try_at: integer().notNull().default(0), json: text().notNull().default('') });

// هر ورود از لینک اختصاصی آگهی (برای strict_join؛ معادل order_joins پایتون)
export const order_joins = table('order_joins', { k: text().primaryKey(), order_id: integer().notNull(), user_id: integer().notNull(), at: integer().notNull().default(0) });

// آگهی دونیت استارز (معادل star_ads/star_claims پایتون)
export const star_ads = table('star_ads', {
  id: integer().primaryKey({ autoIncrement: true }), owner_id: integer().notNull(), chat_id: text().notNull(), chat_title: text().notNull().default(''), chat_username: text().notNull().default(''),
  message_id: integer().notNull(), link: text().notNull().default(''), description: text().notNull().default(''), stars: integer().notNull(), reward: real().notNull(), claimed: integer().notNull().default(0),
  baseline: integer().notNull().default(0), paid_seen: integer().notNull().default(0), status: text().notNull().default('open'), created_at: integer().notNull(), closed_at: integer().notNull().default(0),
  close_reason: text().notNull().default(''), expires_at: integer().notNull().default(0), receipt_chat: text().notNull().default(''), receipt_msg: integer().notNull().default(0)
});
export const star_claims = table('star_claims', {
  id: integer().primaryKey({ autoIncrement: true }), k: text().notNull().unique(), ad_id: integer().notNull(), user_id: integer().notNull(), stars: integer().notNull(), paid_stars: integer().notNull().default(0),
  status: text().notNull().default('pending'), created_at: integer().notNull(), expires_at: integer().notNull(), paid_at: integer().notNull().default(0)
});

// سفارش‌های خرید ری‌اکشن (معادل reaction_orders پایتون): هر سفارش یک ردیف؛ وضعیت و بازگشت وجه ثبت می‌شود
export const reaction_orders = table('reaction_orders', {
  id: integer().primaryKey({ autoIncrement: true }), user_id: integer().notNull(), target: text().notNull().default(''), reaction: text().notNull().default(''), premium: integer().notNull().default(0),
  quantity: integer().notNull(), success: integer().notNull().default(0), charged: real().notNull().default(0), refunded: real().notNull().default(0), status: text().notNull().default('running'), created_at: integer().notNull().default(0)
});
