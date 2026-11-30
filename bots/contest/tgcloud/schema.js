import { table, integer, text } from 'sdk/db';

export const settings = table('settings', { key: text().primaryKey(), value: text().notNull() });
export const kv = table('kv', { k: text().primaryKey(), v: text().notNull(), until: integer().notNull().default(0) });
export const admins = table('admins', { uid: integer().primaryKey(), perms: text().notNull().default(''), added: integer().notNull().default(0) });
export const chats = table('chats', { id: integer().primaryKey(), title: text().notNull().default(''), type: text().notNull().default(''), username: text().notNull().default(''), bot_admin: integer().notNull().default(0), linked: integer().notNull().default(0), ts: integer().notNull().default(0) });
export const campaigns = table('campaigns', {
  id: integer().primaryKey({ autoIncrement: true }), title: text().notNull(), descr: text().notNull().default(''), image: text().notNull().default(''), rules: text().notNull().default(''), rules_ver: integer().notNull().default(1),
  kind: text().notNull(), status: text().notNull().default('draft'), chat_id: integer().notNull().default(0), req_chats: text().notNull().default(''), starts: integer().notNull().default(0), ends: integer().notNull().default(0),
  capacity: integer().notNull().default(0), winners_n: integer().notNull().default(1), prize: text().notNull().default(''), ref_points: integer().notNull().default(1), question: text().notNull().default(''), answer_key: text().notNull().default(''),
  mode: text().notNull().default('random'), include_admins: integer().notNull().default(0), post_msg: integer().notNull().default(0), created_by: integer().notNull(), created: integer().notNull(), ended_at: integer().notNull().default(0),
  need_premium: integer().notNull().default(0), need_phone: integer().notNull().default(0), need_captcha: integer().notNull().default(0), ticket_mode: integer().notNull().default(0), fair_commit: text().notNull().default(''), fair_secret: text().notNull().default('')
});
export const participants = table('participants', {
  k: text().primaryKey(), cid: integer().notNull(), uid: integer().notNull(), name: text().notNull().default(''), joined: integer().notNull(), rules_ver: integer().notNull().default(1), points: integer().notNull().default(0), last_pt: integer().notNull().default(0),
  flag: integer().notNull().default(0), ans: text().notNull().default(''), ans_ts: integer().notNull().default(0), ans_ok: integer().notNull().default(0), review: integer().notNull().default(0), tries: integer().notNull().default(0), tix: integer().notNull().default(1)
});
export const referrals = table('referrals', { k: text().primaryKey(), cid: integer().notNull(), invitee: integer().notNull(), inviter: integer().notNull(), ts: integer().notNull(), valid: integer().notNull().default(1), reason: text().notNull().default('') });
export const point_log = table('point_log', { id: integer().primaryKey({ autoIncrement: true }), cid: integer().notNull(), uid: integer().notNull(), delta: integer().notNull(), reason: text().notNull(), by: integer().notNull().default(0), ts: integer().notNull() });
export const draws = table('draws', { id: integer().primaryKey({ autoIncrement: true }), cid: integer().notNull(), ts: integer().notNull(), by: integer().notNull(), method: text().notNull(), rules_ver: integer().notNull(), eligible: integer().notNull(), snapshot: text().notNull(), snapshot_hash: text().notNull(), active: integer().notNull().default(1) });
export const winners = table('winners', { id: integer().primaryKey({ autoIncrement: true }), draw_id: integer().notNull(), cid: integer().notNull(), uid: integer().notNull(), name: text().notNull().default(''), rank: integer().notNull(), status: text().notNull().default('winner'), reason: text().notNull().default(''), ts: integer().notNull() });
export const audit = table('audit', { id: integer().primaryKey({ autoIncrement: true }), ts: integer().notNull(), actor: integer().notNull(), action: text().notNull(), target: text().notNull().default(''), detail: text().notNull().default('') });
export const vrf = table('vrf', { uid: integer().primaryKey(), phone_ok: integer().notNull().default(0), captcha_ts: integer().notNull().default(0) });
