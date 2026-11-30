import { table, integer, text } from 'sdk/db';

// Serverless: بدون کلید مرکب؛ یکتایی جفت‌ها با ستون k = "الف:ب".
export const settings = table('settings', { key: text().primaryKey(), value: text().notNull() });
export const kv = table('kv', { k: text().primaryKey(), v: text().notNull(), until: integer().notNull().default(0) });
export const del_queue = table('del_queue', { id: integer().primaryKey({ autoIncrement: true }), chat_id: integer().notNull(), message_id: integer().notNull(), at: integer().notNull() });
export const users = table('users', { user_id: integer().primaryKey(), first_name: text().notNull().default(''), last_name: text().notNull().default(''), username: text(), is_bot: integer().notNull().default(0), started_bot: integer().notNull().default(0), seen: integer() });
export const groups = table('groups', {
  chat_id: integer().primaryKey(), title: text().notNull().default(''), username: text(), chat_type: text().notNull().default('supergroup'),
  state: text().notNull().default('INSTALLING'), expires_at: integer().notNull().default(0), timezone: text().notNull().default('Asia/Tehran'),
  added_by: integer(), installed_at: integer().notNull(), last_activity_at: integer()
});
export const gs = table('gs', {
  chat_id: integer().primaryKey(), rules_text: text(), warn_mute_threshold: integer().notNull().default(3), warn_ban_threshold: integer().notNull().default(5),
  warn_mute_seconds: integer().notNull().default(86400), warn_expire_days: integer().notNull().default(0), confirm_moderation: integer().notNull().default(0),
  auto_delete_commands: integer().notNull().default(0), auto_delete_bot_seconds: integer().notNull().default(0), maintenance_mode: integer().notNull().default(0),
  raid_mode_until: integer().notNull().default(0), admins_exempt: integer().notNull().default(1), locks: text().notNull().default('[]'),
  captcha_enabled: integer().notNull().default(0), captcha_timeout_seconds: integer().notNull().default(120), force_join_enabled: integer().notNull().default(0),
  delete_service_messages: integer().notNull().default(0)
});
export const members = table('members', { id: integer().primaryKey({ autoIncrement: true }), k: text().notNull().unique(), chat_id: integer().notNull(), user_id: integer().notNull(), msgs: integer().notNull().default(0), joined_at: integer(), last_seen: integer(), status: text().notNull().default('member') });
export const gadmins = table('gadmins', { id: integer().primaryKey({ autoIncrement: true }), k: text().notNull().unique(), chat_id: integer().notNull(), user_id: integer().notNull(), perms: text().notNull().default('[]'), added_by: integer() });
export const bot_admins = table('bot_admins', { user_id: integer().primaryKey(), added_at: integer().notNull() });
export const restr = table('restr', { id: integer().primaryKey({ autoIncrement: true }), chat_id: integer().notNull(), user_id: integer().notNull(), kind: text().notNull(), until: integer().notNull().default(0), reason: text(), by_user: integer(), created_at: integer().notNull(), active: integer().notNull().default(1) });
export const warnings = table('warnings', { id: integer().primaryKey({ autoIncrement: true }), chat_id: integer().notNull(), user_id: integer().notNull(), by_user: integer(), reason: text(), created_at: integer().notNull(), active: integer().notNull().default(1) });
export const user_notes = table('user_notes', { id: integer().primaryKey({ autoIncrement: true }), chat_id: integer().notNull(), user_id: integer().notNull(), note: text().notNull(), by_user: integer(), created_at: integer().notNull() });
export const welcome = table('welcome', { chat_id: integer().primaryKey(), enabled: integer().notNull().default(0), text: text(), media_type: text(), media_file_id: text(), auto_delete_seconds: integer().notNull().default(0) });
export const fjoin = table('fjoin', { id: integer().primaryKey({ autoIncrement: true }), k: text().notNull().unique(), chat_id: integer().notNull(), channel_id: text().notNull(), title: text(), link: text() });
export const captcha_pending = table('captcha_pending', { id: integer().primaryKey({ autoIncrement: true }), k: text().notNull().unique(), chat_id: integer().notNull(), user_id: integer().notNull(), answer: integer().notNull(), until: integer().notNull(), msg_id: integer() });
export const sec_features = table('sec_features', { id: integer().primaryKey({ autoIncrement: true }), k: text().notNull().unique(), chat_id: integer().notNull(), feature: text().notNull(), enabled: integer().notNull().default(0), level: text().notNull().default('medium') });
export const sec_config = table('sec_config', { id: integer().primaryKey({ autoIncrement: true }), k: text().notNull().unique(), chat_id: integer().notNull(), key: text().notNull(), value: text().notNull() });
export const sec_lists = table('sec_lists', { id: integer().primaryKey({ autoIncrement: true }), k: text().notNull().unique(), chat_id: integer().notNull(), list_name: text().notNull(), value: text().notNull() });
export const stats = table('stats', { id: integer().primaryKey({ autoIncrement: true }), k: text().notNull().unique(), chat_id: integer().notNull(), day: text().notNull(), messages: integer().notNull().default(0), new_users: integer().notNull().default(0), leaves: integer().notNull().default(0), bans: integer().notNull().default(0), mutes: integer().notNull().default(0), warnings: integer().notNull().default(0), commands: integer().notNull().default(0) });
