import { table, integer, text, real } from 'sdk/db';

// Telegram Serverless: every bot deployment owns an independent SQLite database.
// Foreign keys are deliberately avoided; ownership is checked in every query.
export const factoryUsers = table('factory_users', {
  id: integer().primaryKey(), telegramId: text().notNull().unique(), username: text(),
  firstName: text(), role: text().notNull().default('user'), status: text().notNull().default('active'),
  createdAt: integer().notNull(), updatedAt: integer().notNull()
});
export const accessGrants = table('access_grants', {
  telegramId: text().primaryKey(), grantedBy: text().notNull(), createdAt: integer().notNull()
});
export const bannedUsers = table('banned_users', {
  telegramId: text().primaryKey(), reason: text().notNull().default(''), bannedBy: text().notNull(), createdAt: integer().notNull()
});
export const childBots = table('child_bots', {
  id: integer().primaryKey({ autoIncrement: true }), ownerTelegramId: text().notNull(),
  kind: text().notNull(), displayName: text().notNull(), botUsername: text(),
  deploymentRef: text(), status: text().notNull().default('draft'), configJson: text().notNull().default('{}'),
  createdAt: integer().notNull(), updatedAt: integer().notNull()
});
export const walletAccounts = table('wallet_accounts', {
  telegramId: text().primaryKey(), balance: integer().notNull().default(0), currency: text().notNull().default('COIN'),
  updatedAt: integer().notNull()
});
export const walletLedger = table('wallet_ledger', {
  id: integer().primaryKey({ autoIncrement: true }), telegramId: text().notNull(), idempotencyKey: text().notNull().unique(),
  direction: text().notNull(), amount: integer().notNull(), balanceAfter: integer().notNull(), reason: text().notNull(), createdAt: integer().notNull()
});
export const factoryJobs = table('factory_jobs', {
  id: integer().primaryKey({ autoIncrement: true }), ownerTelegramId: text().notNull(), kind: text().notNull(),
  state: text().notNull().default('queued'), payloadJson: text().notNull().default('{}'), errorCode: text(),
  createdAt: integer().notNull(), updatedAt: integer().notNull()
});
export const auditLog = table('audit_log', {
  id: integer().primaryKey({ autoIncrement: true }), actorTelegramId: text().notNull(), action: text().notNull(),
  target: text(), detailJson: text().notNull().default('{}'), createdAt: integer().notNull()
});
export const factorySettings = table('factory_settings', {
  key: text().primaryKey(), value: text().notNull(), updatedAt: integer().notNull()
});
export const conversationStates = table('conversation_states', {
  telegramId: text().primaryKey(), state: text().notNull(), payloadJson: text().notNull().default('{}'), expiresAt: integer().notNull(), updatedAt: integer().notNull()
});


// ───────── کیف پول (v37) — همان جدول‌ها و ستون‌های factory_wallet.py نسخهٔ ۳۲ (نام snake_case عمداً حفظ شده تا SQL خام و واردکردن داده یکی باشد) ─────────
// نکتهٔ مهم: Serverless کلید خارجی ندارد و تراکنش SQL مستند نیست؛ یکتایی/اتمیک‌بودن در lib/wallet/sql.js تضمین می‌شود.
export const mkSettings = table('mk_settings', { key: text().primaryKey(), value: text().notNull() });
export const mkUsers = table('mk_users', {
  user_id: integer().primaryKey(), ref_by: integer(), ton_wallet: text().default(''), memo: text().unique(),
  banned: integer().notNull().default(0), created_at: text().notNull()
});
export const mkLots = table('mk_lots', {
  id: integer().primaryKey({ autoIncrement: true }), user_id: integer().notNull(), cur: text().notNull(), amount: integer().notNull(),
  remaining: integer().notNull(), source: text().notNull(), src_user: integer().notNull().default(0), note: text().notNull().default(''),
  created_at: text().notNull(), hold_until: integer().notNull().default(0)
});
export const mkTx = table('mk_tx', {
  id: integer().primaryKey({ autoIncrement: true }), user_id: integer().notNull(), cur: text().notNull(), amount: integer().notNull(),
  kind: text().notNull(), ref: text().notNull().default(''), note: text().notNull().default(''), created_at: text().notNull()
});
export const mkDeposits = table('mk_deposits', {
  ref_id: text().primaryKey(), user_id: integer().notNull(), cur: text().notNull(), amount: integer().notNull(), memo: text().default(''), created_at: text().notNull()
});
export const mkWdCampaigns = table('mk_wd_campaigns', {
  id: integer().primaryKey({ autoIncrement: true }), chat_id: text().notNull(), title: text().notNull().default(''), url: text().notNull().default(''),
  owner_uid: integer().notNull().default(0), target: integer().notNull().default(0), delivered: integer().notNull().default(0),
  status: text().notNull().default('active'), cur: text().notNull().default(''), paid: integer().notNull().default(0), created_at: text().notNull()
});
export const mkWdJoins = table('mk_wd_joins', {
  key: text().primaryKey(), campaign_id: integer().notNull(), creator_uid: integer().notNull(), bot_id: integer().notNull().default(0),
  joiner_id: integer().notNull(), joined_at: integer().notNull(), left_at: integer().notNull().default(0), paid: integer().notNull().default(0)
});
export const mkStakes = table('mk_stakes', {
  id: integer().primaryKey({ autoIncrement: true }), user_id: integer().notNull(), principal: integer().notNull(), days: integer().notNull(),
  pct_bp: integer().notNull(), started_at: integer().notNull(), ends_at: integer().notNull(), claimed: integer().notNull().default(0),
  status: text().notNull().default('active'), trace: text().notNull().default('[]'), done_at: integer().notNull().default(0)
});
export const rxAuto = table('rx_auto', {
  id: integer().primaryKey({ autoIncrement: true }), user_id: integer().notNull(), chat_id: integer().notNull(), username: text().notNull(),
  emoji: text().notNull(), per_post: integer().notNull(), posts_total: integer().notNull(), posts_left: integer().notNull(), cur: text().notNull(),
  paid: integer().notNull(), refunded: integer().notNull().default(0), done_reacts: integer().notNull().default(0),
  trace: text().notNull().default('[]'), status: text().notNull().default('active'), created_at: text().notNull()
});
export const ldKnown = table('ld_known', {
  chat_id: integer().primaryKey(), title: text().notNull().default(''), type: text().notNull().default(''), username: text().notNull().default(''),
  added_by: integer().notNull(), admin: integer().notNull().default(0), updated_at: text().notNull()
});
export const ldEntries = table('ld_entries', {
  chat_id: integer().primaryKey(), user_id: integer().notNull(), title: text().notNull(), members: integer().notNull().default(0),
  link: text().notNull().default(''), msg_id: integer().notNull().default(0), created_at: text().notNull()
});
export const ldPosts = table('ld_posts', {
  id: integer().primaryKey({ autoIncrement: true }), chat_id: integer().notNull(), user_id: integer().notNull(), title: text().notNull(), members: integer().notNull().default(0),
  link: text().notNull().default(''), msg_id: integer().notNull().default(0), created_at: text().notNull()
});
export const adminNotices = table('admin_notices', {
  id: integer().primaryKey({ autoIncrement: true }), kind: text().notNull().default('error'), source: text().notNull().default(''), text: text().notNull(), created_at: text().notNull()
});
export const mkWdLinks = table('mk_wd_links', { key: text().primaryKey(), url: text().notNull() });
export const mkCoupons = table('mk_coupons', {
  code: text().primaryKey(), pct: integer().notNull(), max_uses: integer().notNull().default(0), used: integer().notNull().default(0),
  expires_at: text().notNull().default(''), active: integer().notNull().default(1), created_at: text().notNull()
});
// در v32 کلید اصلی ترکیبی (code,user_id) بود؛ این‌جا یکتایی با قفل کیف پول در couponUse تضمین می‌شود.
export const mkCouponUses = table('mk_coupon_uses', { code: text().notNull(), user_id: integer().notNull(), ts: text().notNull() });
export const mkWheelState = table('mk_wheel_state', {
  user_id: integer().primaryKey(), last_spin: integer().notNull().default(0), bonus: integer().notNull().default(0), shared: integer().notNull().default(0),
  spins: integer().notNull().default(0), star_micro: integer().notNull().default(0)
});
export const mkWheelItems = table('mk_wheel_items', {
  id: integer().primaryKey({ autoIncrement: true }), user_id: integer().notNull(), kind: text().notNull(), label: text().notNull(), status: text().notNull(),
  code: text().notNull().default(''), meta: integer().notNull().default(0), created_at: text().notNull()
});
export const mkTasks = table('mk_tasks', {
  id: integer().primaryKey({ autoIncrement: true }), title: text().notNull(), descr: text().notNull().default(''), url: text().notNull(), cur: text().notNull(),
  amount: integer().notNull(), mode: text().notNull().default('auto'), cap: integer().notNull().default(0), paid_n: integer().notNull().default(0),
  active: integer().notNull().default(1), created_at: text().notNull()
});
export const mkTaskClaims = table('mk_task_claims', {
  key: text().primaryKey(), task_id: integer().notNull(), user_id: integer().notNull(), status: text().notNull(), opened_at: integer().notNull().default(0), note: text().notNull().default('')
});
export const g3Tasks = table('g3_tasks', {
  id: integer().primaryKey({ autoIncrement: true }), title: text().notNull(), descr: text().notNull().default(''), kind: text().notNull(), param: integer().notNull().default(1),
  reward: integer().notNull(), period: text().notNull().default('once'), active: integer().notNull().default(1), cap: integer().notNull().default(0), paid_n: integer().notNull().default(0), created_at: text().notNull()
});
export const g3Claims = table('g3_claims', { key: text().primaryKey(), task_id: integer().notNull(), user_id: integer().notNull(), reward: integer().notNull(), ts: integer().notNull() });
export const g3Cents = table('g3_cents', { user_id: integer().primaryKey(), bal: integer().notNull().default(0), earned: integer().notNull().default(0) });
export const g3Bal = table('g3_bal', { user_id: integer().primaryKey(), bal: integer().notNull().default(0), earned: integer().notNull().default(0) });
export const mkBoostOrders = table('mk_boost_orders', {
  id: integer().primaryKey({ autoIncrement: true }), user_id: integer().notNull(), chat_id: text().notNull(), chat_user: text().notNull(), chat_title: text().notNull(),
  days: integer().notNull(), qty: integer().notNull(), cur: text().notNull(), price: integer().notNull(), payout: integer().notNull(), paid: integer().notNull(),
  filled: integer().notNull().default(0), refunded: integer().notNull().default(0), status: text().notNull(), created: integer().notNull(), expire_at: integer().notNull()
});
export const mkBoostSlots = table('mk_boost_slots', {
  id: integer().primaryKey({ autoIncrement: true }), order_id: integer().notNull(), user_id: integer().notNull(), boost_id: text().notNull(), starts: integer().notNull(),
  ends: integer().notNull(), exp: integer().notNull(), status: text().notNull(), removed_at: integer().notNull().default(0), chk: integer().notNull().default(0)
});
export const mkUnmatched = table('mk_unmatched', { ref_id: text().primaryKey(), amount: integer().notNull(), comment: text(), created_at: text().notNull() });
export const mkWithdrawals = table('mk_withdrawals', {
  id: integer().primaryKey({ autoIncrement: true }), user_id: integer().notNull(), cur: text().notNull(), amount: integer().notNull(),
  fee: integer().notNull(), net: integer().notNull(), address: text().default(''), status: text().notNull().default('pending'),
  trace: text().notNull().default('[]'), created_at: text().notNull(), decided_at: text()
});
export const funCoins = table('fun_coins', { user_id: integer().primaryKey(), balance: integer().notNull().default(0), epoch: integer().notNull().default(0) });
export const funRuntime = table('fun_runtime', { id: integer().primaryKey(), data: text().notNull(), version: integer().notNull().default(0), updated_at: integer().notNull() });
export const funLocks = table('fun_locks', { key: text().primaryKey(), token: text().notNull(), until: integer().notNull() });
export const funRate = table('fun_rate', { user_id: integer().primaryKey(), window_start: integer().notNull(), n: integer().notNull().default(0) });
export const pvpSettlements = table('pvp_settlements', { id: text().primaryKey(), payload: text().notNull(), created_at: integer().notNull() });
export const pvpMatches = table('pvp_matches', { id: integer().primaryKey({ autoIncrement: true }), game: text().notNull(), status: text().notNull(), p1: integer(), p2: integer(), cur1: text(), cur2: text(), stake1: integer(), stake2: integer(), used1: text(), used2: text(), winner: integer(), tax_stars: integer().notNull().default(0), tax_ton: integer().notNull().default(0), reason: text(), created_at: real(), ended_at: real(), link: text(), taxpct: real() });
// جدول‌های کمکی Serverless
export const mkLocks = table('mk_locks', { key: text().primaryKey(), token: text().notNull(), until: integer().notNull() });
export const mkOps = table('mk_ops', {
  id: integer().primaryKey({ autoIncrement: true }), kind: text().notNull(), info: text().notNull().default(''), state: text().notNull().default('open'), created_at: text().notNull()
});
export const mkRate = table('mk_rate', { user_id: integer().primaryKey(), window_start: integer().notNull(), n: integer().notNull() });

// بازار ربات‌های مالک (معادل factory_shop.py)
export const shopProducts = table('shop_products', {
  id: integer().primaryKey({ autoIncrement: true }), bot_id: integer().notNull(), title: text().notNull(),
  descr: text().notNull().default(''), ton: integer().notNull().default(0), stars: integer().notNull().default(0),
  prompt: text().notNull().default(''), active: integer().notNull().default(1), created_at: text().notNull(),
  code: text().notNull().default(''), delivery: text().notNull().default('manual')
});
export const shopOrders = table('shop_orders', {
  id: integer().primaryKey({ autoIncrement: true }), user_id: integer().notNull(), bot_id: integer().notNull(), product_id: integer().notNull(),
  title: text().notNull(), cur: text().notNull(), amount: integer().notNull(), field: text().notNull().default(''),
  status: text().notNull(), result: text().notNull().default(''), trace: text().notNull().default('[]'), created_at: text().notNull(), done_at: text()
});

// سلف Business روی خودِ ربات کارخانه (کپی از bots/self با پیشوند sb_؛ tgcloud/lib/sb/*)
export const sb_users = table('sb_users', { uid: integer().primaryKey(), name: text().notNull().default(''), allowed: integer().notNull().default(0), until: integer().notNull().default(0), ts: integer().notNull().default(0), tier: text().notNull().default('normal') });
export const sb_selfs = table('sb_selfs', {
  uid: integer().primaryKey(), conn: text().notNull().default(''), rights: text().notNull().default('{}'), first_name: text().notNull().default(''), last_name: text().notNull().default(''),
  enabled: integer().notNull().default(1), ar_on: integer().notNull().default(1), away_on: integer().notNull().default(0), away_text: text().notNull().default(''),
  clock_on: integer().notNull().default(0), clock_last: text().notNull().default(''), style: text().notNull().default(''), hour: integer().notNull().default(0), sent: integer().notNull().default(0)
});
export const sb_replies = table('sb_replies', { id: integer().primaryKey({ autoIncrement: true }), uid: integer().notNull(), keyword: text().notNull(), answer: text().notNull(), exact: integer().notNull().default(0) });
export const sb_away = table('sb_away', { k: text().primaryKey(), ts: integer().notNull() });
export const sb_rels = table('sb_rels', { id: integer().primaryKey({ autoIncrement: true }), uid: integer().notNull(), target: integer().notNull(), rel: text().notNull(), gender: text().notNull().default('male'), name: text().notNull().default('') });
export const sb_settings = table('sb_settings', { key: text().primaryKey(), value: text().notNull() });
export const sb_kv = table('sb_kv', { k: text().primaryKey(), v: text().notNull(), until: integer().notNull().default(0) });
export const sb_plus = table('sb_plus', { uid: integer().primaryKey(), anti: integer().notNull().default(0), welcome_on: integer().notNull().default(0), welcome: text().notNull().default(''), sched_on: integer().notNull().default(0), sched_from: integer().notNull().default(22), sched_to: integer().notNull().default(8), sched_text: text().notNull().default(''), alerts: text().notNull().default('[]') });
export const sb_peers = table('sb_peers', { k: text().primaryKey(), uid: integer().notNull(), chat: integer().notNull(), name: text().notNull().default(''), first_ts: integer().notNull().default(0), last_ts: integer().notNull().default(0), n: integer().notNull().default(0), mute: integer().notNull().default(0) });
export const sb_snips = table('sb_snips', { k: text().primaryKey(), uid: integer().notNull(), name: text().notNull(), body: text().notNull() });
export const sb_log = table('sb_log', { id: integer().primaryKey({ autoIncrement: true }), uid: integer().notNull(), chat: integer().notNull(), mid: integer().notNull(), who: integer().notNull().default(0), name: text().notNull().default(''), text: text().notNull().default(''), ts: integer().notNull().default(0) });
export const sb_pu = table('sb_pu', { k: text().primaryKey(), uname: text().notNull().default(''), ts: integer().notNull().default(0) });
export const sb_rem = table('sb_rem', { id: integer().primaryKey({ autoIncrement: true }), uid: integer().notNull(), chat: integer().notNull().default(0), name: text().notNull().default(''), text: text().notNull(), due: integer().notNull(), done: integer().notNull().default(0) });
export const sb_brain = table('sb_brain', { id: integer().primaryKey({ autoIncrement: true }), uid: integer().notNull(), text: text().notNull(), ts: integer().notNull().default(0) });
export const sb_cnotes = table('sb_cnotes', { id: integer().primaryKey({ autoIncrement: true }), uid: integer().notNull(), chat: integer().notNull(), text: text().notNull(), ts: integer().notNull().default(0) });
export const sb_inbox = table('sb_inbox', { k: text().primaryKey(), uid: integer().notNull(), chat: integer().notNull(), name: text().notNull().default(''), label: text().notNull().default(''), cat: text().notNull().default('other'), last_in: integer().notNull().default(0), last_out: integer().notNull().default(0), snip: text().notNull().default(''), un: integer().notNull().default(0), alerted: integer().notNull().default(0) });
export const sb_stat = table('sb_stat', { k: text().primaryKey(), n: integer().notNull().default(0) });
export const sb_mem = table('sb_mem', { id: integer().primaryKey({ autoIncrement: true }), uid: integer().notNull(), chat: integer().notNull(), o: integer().notNull().default(0), t: text().notNull().default(''), ts: integer().notNull().default(0) });
export const sb_facts = table('sb_facts', { id: integer().primaryKey({ autoIncrement: true }), uid: integer().notNull(), text: text().notNull(), ts: integer().notNull().default(0) });
export const sb_chans = table('sb_chans', { k: text().primaryKey(), uid: integer().notNull(), chat: integer().notNull(), title: text().notNull().default(''), uname: text().notNull().default(''), about: text().notNull().default(''), ts: integer().notNull().default(0) });
export const sb_posts = table('sb_posts', { id: integer().primaryKey({ autoIncrement: true }), chat: integer().notNull(), mid: integer().notNull().default(0), text: text().notNull().default(''), ts: integer().notNull().default(0) });
