"""دیتابیس ربات ممبرگیر — یک منبع واحد برای همهٔ داده‌ها و عملیات مالی.

همهٔ عملیات پولی (ثبت آگهی، دریافت پاداش، لغو و بازگشت وجه، انتقال، شارژ TON) داخل یک
تراکنش اتمیک انجام می‌شوند تا هیچ‌وقت پول دوبار پرداخت یا گم نشود.
"""
import time as _time
import os
import re
import secrets
import sqlite3
import threading
from contextlib import contextmanager
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from member13_config import settings
import member13_levels as LV

os.makedirs(os.path.dirname(settings.DB_PATH) or ".", exist_ok=True)

EPS = 1e-9


# یک اتصال مشترک sqlite (به‌جای باز/بستن اتصال و اجرای PRAGMA در هر فراخوانی): رم و CPU کمتر.
# ورودِ تو‌در‌تو با SAVEPOINT امن می‌شود؛ commit فقط در بیرونی‌ترین خروج انجام می‌شود.
_CONN = None
_DEPTH = 0
_LOCK = threading.RLock()


def _open_shared():
    c = sqlite3.connect(settings.DB_PATH, timeout=30, check_same_thread=False)
    c.row_factory = sqlite3.Row
    c.execute("PRAGMA journal_mode=WAL")
    c.execute("PRAGMA busy_timeout=30000")
    c.execute("PRAGMA synchronous=NORMAL")
    c.execute("PRAGMA cache_size=-1024")          # حداکثر ~۱ مگابایت کش صفحه
    c.execute("PRAGMA journal_size_limit=1048576")
    return c


@contextmanager
def conn():
    global _CONN, _DEPTH
    with _LOCK:
        if _CONN is None:
            _CONN = _open_shared()
        c = _CONN
        _DEPTH += 1
        depth = _DEPTH
        sp = f"sp{depth}"
        try:
            if depth > 1:
                c.execute(f"SAVEPOINT {sp}")
            yield c
            if depth > 1:
                c.execute(f"RELEASE {sp}")
            else:
                c.commit()
        except Exception:
            try:
                if depth > 1:
                    c.execute(f"ROLLBACK TO {sp}")
                    c.execute(f"RELEASE {sp}")
                else:
                    c.rollback()
            except Exception:
                pass
            raise
        finally:
            _DEPTH -= 1


def now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


SCHEMA = """
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY, username TEXT, first_name TEXT, balance REAL DEFAULT 0,
  referred_by INTEGER, referral_paid INTEGER DEFAULT 0, first_seen TEXT, last_seen TEXT,
  active INTEGER DEFAULT 1, phone_verified INTEGER DEFAULT 0, gate_verified INTEGER DEFAULT 0,
  captcha_verified INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS admins(user_id INTEGER PRIMARY KEY, added_by INTEGER, created_at TEXT);
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS required_channels(
  id INTEGER PRIMARY KEY AUTOINCREMENT, chat_id TEXT UNIQUE, title TEXT, username TEXT,
  invite_link TEXT DEFAULT '', enabled INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS destinations(
  chat_id TEXT PRIMARY KEY, title TEXT, username TEXT, type TEXT, invite_link TEXT DEFAULT '',
  enabled INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS orders(
  id INTEGER PRIMARY KEY AUTOINCREMENT, buyer_id INTEGER, target_chat_id TEXT, target_title TEXT,
  description TEXT, quantity INTEGER, price_per_member REAL, remaining INTEGER,
  status TEXT DEFAULT 'open', created_at TEXT, closed_at TEXT);
CREATE TABLE IF NOT EXISTS order_claims(
  id INTEGER PRIMARY KEY AUTOINCREMENT, order_id INTEGER, worker_id INTEGER,
  status TEXT DEFAULT 'pending', claimed_at TEXT, verified_at TEXT, UNIQUE(order_id, worker_id));
CREATE TABLE IF NOT EXISTS order_joins(
  order_id INTEGER, user_id INTEGER, joined_at TEXT, PRIMARY KEY(order_id, user_id));
CREATE TABLE IF NOT EXISTS transactions(
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, amount REAL, kind TEXT, ref TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS withdrawals(
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, amount REAL, status TEXT DEFAULT 'pending',
  created_at TEXT, processed_at TEXT);
CREATE TABLE IF NOT EXISTS blocked_chats(
  chat_id TEXT PRIMARY KEY, title TEXT DEFAULT '', created_at TEXT);
CREATE TABLE IF NOT EXISTS ton_tx(
  hash TEXT PRIMARY KEY, user_id INTEGER, ton REAL, usd REAL, memo TEXT, status TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS reports(
  id INTEGER PRIMARY KEY AUTOINCREMENT, reporter_id INTEGER, order_id INTEGER, target_chat_id TEXT,
  reason TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS audit(
  id INTEGER PRIMARY KEY AUTOINCREMENT, actor_id INTEGER, action TEXT, details TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS daily_claims(
  user_id INTEGER NOT NULL, claim_date TEXT NOT NULL, amount_hundredths INTEGER NOT NULL,
  created_at TEXT NOT NULL, PRIMARY KEY(user_id, claim_date));
CREATE TABLE IF NOT EXISTS daily_auto_rewards(
  user_id INTEGER NOT NULL, reward_date TEXT NOT NULL, amount_hundredths INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'paid', created_at TEXT NOT NULL,
  PRIMARY KEY(user_id, reward_date));
CREATE TABLE IF NOT EXISTS reaction_orders(
  id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, target_link TEXT NOT NULL, target_chat TEXT NOT NULL,
  message_id INTEGER NOT NULL, reaction TEXT NOT NULL, premium INTEGER NOT NULL DEFAULT 0,
  quantity INTEGER NOT NULL, unit_price REAL NOT NULL, charged REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued', created_at TEXT NOT NULL, settled_at TEXT DEFAULT '',
  success_count INTEGER NOT NULL DEFAULT 0, failed_count INTEGER NOT NULL DEFAULT 0,
  refunded REAL NOT NULL DEFAULT 0, last_report TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS fake_orders(
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, link TEXT NOT NULL, title TEXT DEFAULT '',
  quantity INTEGER NOT NULL, charged REAL NOT NULL, status TEXT NOT NULL DEFAULT 'queued',
  provider_order TEXT DEFAULT '', refunded REAL NOT NULL DEFAULT 0, note TEXT DEFAULT '',
  created_at TEXT NOT NULL, updated_at TEXT DEFAULT '');
CREATE INDEX IF NOT EXISTS idx_fake_status ON fake_orders(status);
CREATE TABLE IF NOT EXISTS star_ads(
  id INTEGER PRIMARY KEY AUTOINCREMENT, owner_id INTEGER NOT NULL, chat_id TEXT NOT NULL, chat_title TEXT DEFAULT '',
  chat_username TEXT DEFAULT '', message_id INTEGER NOT NULL, link TEXT DEFAULT '', description TEXT DEFAULT '',
  stars INTEGER NOT NULL, reward REAL NOT NULL, claimed INTEGER NOT NULL DEFAULT 0,
  baseline INTEGER NOT NULL DEFAULT 0, paid_seen INTEGER NOT NULL DEFAULT 0, seen_at TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open', created_at TEXT NOT NULL, closed_at TEXT DEFAULT '', close_reason TEXT DEFAULT '',
  expires_at TEXT DEFAULT '', expire_refund INTEGER DEFAULT 1, receipt_chat TEXT DEFAULT '', receipt_msg INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS star_claims(
  id INTEGER PRIMARY KEY AUTOINCREMENT, ad_id INTEGER NOT NULL, user_id INTEGER NOT NULL, stars INTEGER NOT NULL,
  paid_stars INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL, paid_at TEXT DEFAULT '', UNIQUE(ad_id, user_id));
CREATE TABLE IF NOT EXISTS level_rewards(
  user_id INTEGER NOT NULL, level INTEGER NOT NULL, amount REAL NOT NULL, created_at TEXT NOT NULL,
  PRIMARY KEY(user_id, level));
CREATE TABLE IF NOT EXISTS ref_rules(
  id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, lo INTEGER NOT NULL DEFAULT 0, hi INTEGER NOT NULL DEFAULT 0,
  reward REAL NOT NULL DEFAULT 0, created_at TEXT DEFAULT '');
CREATE INDEX IF NOT EXISTS idx_star_ads_chat ON star_ads(chat_id, message_id, status);
CREATE INDEX IF NOT EXISTS idx_star_claims_ad ON star_claims(ad_id, status, id);
CREATE INDEX IF NOT EXISTS idx_daily_auto_date ON daily_auto_rewards(reward_date, status);
CREATE INDEX IF NOT EXISTS idx_users_last_seen ON users(last_seen);
CREATE INDEX IF NOT EXISTS idx_tx_user ON transactions(user_id, id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status, remaining);
CREATE INDEX IF NOT EXISTS idx_orders_chat ON orders(target_chat_id, status);
"""

# ستون‌هایی که در نسخه‌های قدیمی‌تر دیتابیس وجود نداشتند.
MIGRATIONS = {
    "users": ["banned INTEGER DEFAULT 0", "is_premium INTEGER DEFAULT 0", "memo TEXT DEFAULT ''", "level INTEGER DEFAULT 1",
              "traits_paid INTEGER DEFAULT 0", "traits_try_at TEXT DEFAULT ''", "traits_json TEXT DEFAULT ''"],
    "star_claims": ["base INTEGER DEFAULT -1"],
    "required_channels": ["invite_link TEXT DEFAULT ''"],
    "destinations": ["invite_link TEXT DEFAULT ''"],
    "orders": ["invite_link TEXT DEFAULT ''", "target_username TEXT DEFAULT ''",
               "target_type TEXT DEFAULT ''", "receipt_chat TEXT DEFAULT ''",
               "receipt_msg INTEGER DEFAULT 0", "close_reason TEXT DEFAULT ''",
               "expires_at TEXT DEFAULT ''", "expire_refund INTEGER DEFAULT 1", "posted_at TEXT DEFAULT ''"],
}

DEFAULTS = {
    # سفارش سریع (بسته‌های آماده): قیمت هر عضو/⭐ و مالیات (سوخت). مالیات ممبر ۱۵٪ پیش‌فرض است.
    "qm_price": "1", "qm_tax_pct": "15", "qm_packs": "10,25,100", "qr_packs": "10,50,100", "qs_packs": "1,5,20",
    "fake_enabled": "0", "smm_api_url": "", "smm_api_key": "", "smm_service_id": "", "fk_packs": "100,500,1000",
    "fk_price_100": "120", "fk_price_500": "550", "fk_price_1000": "1000",
    "quick_star_price": "1", "star_tax_pct": "0", "reaction_tax_pct": "0", "repost_minutes": "60",
    "referral_reward": "1", "first_login_reward": "0", "member_min_price": "0.1",
    "member_max_price": "100", "member_min_qty": "5", "member_max_qty": "100000",
    "withdraw_min": "1", "join_required_enabled": "0", "receipt_channel_id": "",
    "receipt_channel_url": "", "captcha_enabled": "0", "phone_enabled": "0",
    "miniapp_enabled": "0", "miniapp_url": "", "strict_join": "1", "broadcast_delay": "0.05",
    "transfer_enabled": "1", "transfer_fee_pct": "10", "transfer_min": "1",
    "ton_enabled": "0", "ton_address": "", "ton_rate": "1000", "ton_min": "0.01", "ton_since": "0",
    "toncenter_key": "",
    "daily_reward_enabled": "1", "daily_reward_amount": "0.1",
    "daily_reward_text": "🎁 جایزهٔ روزانه آماده است؛ هر روز می‌توانید یونی رایگان بگیرید.",
    "daily_auto_enabled": "0", "daily_auto_delay": "0.15",
    "user_cancel_refund": "1",
    "reaction_orders_enabled": "1", "reaction_price_10": "1", "reaction_premium_price_10": "3",
    "reaction_max_quantity": "50", "reaction_order_timeout": "600",
    # پشتیبانی (لینک/یوزرنیم/آیدی عددی؛ دکمهٔ پشتیبانی مستقیم آن را باز می‌کند)
    "support_target": "",
    # رفرال: پاداش اضافهٔ دعوتِ کاربر پرمیوم تلگرام
    "referral_premium_bonus": "0",
    # سطح‌ها
    "levels_enabled": "1", "level_bonus_mult": "1",
    # آگهی دونیت استارز
    # پاداش زیرمجموعه بر اساس گیفت/NFT/لول تلگرامی دعوت‌شده (قانون‌ها را مالک تعیین می‌کند)
    "ref_traits_enabled": "0", "acct_api_id": "", "acct_api_hash": "", "acct_session": "", "acct_name": "",
    "stars_enabled": "1", "stars_min_reward": "1", "stars_min_qty": "1", "stars_max_qty": "1000", "stars_claim_minutes": "15",
}


def init_db():
    with conn() as c:
        c.executescript(SCHEMA)
        for table, cols in MIGRATIONS.items():
            have = {r["name"] for r in c.execute(f"PRAGMA table_info({table})")}
            for ddl in cols:
                if ddl.split()[0] not in have:
                    c.execute(f"ALTER TABLE {table} ADD COLUMN {ddl}")
        for k, v in DEFAULTS.items():
            c.execute("INSERT OR IGNORE INTO settings(key,value) VALUES(?,?)", (k, v))
        c.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_memo ON users(memo) WHERE memo!=''")
        c.execute("CREATE INDEX IF NOT EXISTS idx_users_referred ON users(referred_by)")
        c.execute("UPDATE settings SET value='0.01' WHERE key='ton_min' AND value='0.1'")   # پیش‌فرض قدیمی
    memo_prefix()


# ───────────────────────── تنظیمات و لاگ ─────────────────────────
def get_setting(k, d=""):
    if k == "qm_packs" and tier() == "normal":        # رایگان: بسته‌ها ثابت ۱۰/۲۵/۱۰۰
        return "10,25,100"
    with conn() as c:
        r = c.execute("SELECT value FROM settings WHERE key=?", (k,)).fetchone()
        return r["value"] if r else d


FREE_TAX_PCT = 20.0


def get_float(k, d=0.0):
    if k == "qm_tax_pct" and tier() == "normal":      # رایگان: مالیات ممبر ثابت ۲۰٪ (قابل تغییر نیست)
        return FREE_TAX_PCT
    try:
        return float(get_setting(k, str(d)))
    except ValueError:
        return d


# «معمولی»: این قابلیت‌ها فقط در ممبرگیرِ «حرفه‌ای» کار می‌کنند (BOT_TIER را مادر می‌دهد؛ ربات‌های قدیمی pro هستند)
PRO_ONLY_FLAGS = {"stars_enabled", "reaction_orders_enabled", "ref_traits_enabled", "daily_auto_enabled", "levels_enabled", "fake_enabled"}


def tier():
    return os.environ.get("BOT_TIER", "pro")


def plan():
    """پلن: رایگان (normal) | پولی (silver) | سلطنتی (pro؛ پیش‌فرض ربات‌های قدیمی)."""
    return {"normal": "free", "silver": "paid"}.get(tier(), "royal")


import re as _re
_ROYAL_ONLY = _re.compile(r"^(qr:|qs:|rx:|star:|fk:|order:rx$|acct:|admin:(fake|lvl:|rules|os:(rx|rxp|stars))|lvl:edit|rule:)")
_FREE_DENY = _re.compile(r"^(order:(custom|member)|admin:(orderset|advice|settings|gates|join|joindel|joinadd|fin|admins|adminadd|admindel|expiry|broadcast"
                         r"|blocks|blockadd|unblock|blockchat)|fin:|gt:|support:|expiry:|flag:(strict|daily|ref)|money:daily|money:set:(level|daily|referral_premium))")


def plan_denied(data):
    """پیام «در این پلن نیست» برای دکمه‌ای که پلن فعلی اجازه نمی‌دهد؛ None = آزاد."""
    pl = plan()
    if pl == "royal":
        return None
    if _ROYAL_ONLY.search(data):
        return "👑 این امکان فقط در پلن «سلطنتی» فعال است."
    if pl == "free" and _FREE_DENY.search(data):
        return "🆓 این بخش در پلن «رایگان» فعال نیست؛ برای دسترسی کامل ربات را «پولی» یا «سلطنتی» کنید."
    return None


def flag(k):
    if k in PRO_ONLY_FLAGS and tier() != "pro":
        return False
    return get_setting(k, "0") == "1"


def set_setting(k, v):
    with conn() as c:
        c.execute("INSERT INTO settings(key,value) VALUES(?,?) "
                  "ON CONFLICT(key) DO UPDATE SET value=excluded.value", (k, str(v)))


def audit(uid, action, details=""):
    with conn() as c:
        c.execute("INSERT INTO audit(actor_id,action,details,created_at) VALUES(?,?,?,?)",
                  (uid, action, str(details)[:1000], now()))


def recent_audit(limit=25):
    with conn() as c:
        return c.execute("SELECT * FROM audit ORDER BY id DESC LIMIT ?", (limit,)).fetchall()


# ───────────────────────── ممو (کامنت TON) اختصاصی هر ربات و هر کاربر ─────────────────────────
# ممو = «پیشوند اختصاصی همین ربات» + «کد تصادفی همان کاربر»، مثل  K7QD-8M2RWX
# ربات فقط تراکنش‌هایی را پردازش می‌کند که ممویشان با پیشوند خودش شروع شود؛ پس اگر همین کیف پول برای ربات
# دیگری هم استفاده شود، واریزهای هر ربات فقط به حساب همان ربات می‌نشیند.
_MEMO_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"        # بدون 0/O و 1/I تا هنگام تایپ اشتباه نشود


def _rand(n):
    return "".join(secrets.choice(_MEMO_ALPHABET) for _ in range(n))


def memo_prefix():
    """پیشوند ممو این ربات؛ یک‌بار ساخته و ثابت نگه داشته می‌شود."""
    with conn() as c:
        r = c.execute("SELECT value FROM settings WHERE key='memo_prefix'").fetchone()
        if r and r["value"]:
            return r["value"]
        c.execute("INSERT OR IGNORE INTO settings(key,value) VALUES('memo_prefix',?)", (_rand(4),))
        c.execute("UPDATE settings SET value=? WHERE key='memo_prefix' AND value=''", (_rand(4),))
        return c.execute("SELECT value FROM settings WHERE key='memo_prefix'").fetchone()["value"]


def normalize_memo(text):
    """کامنت را به شکل استاندارد «XXXX-YYYYYY» درمی‌آورد؛ اگر شکلش درست نباشد رشتهٔ خالی."""
    t = re.sub(r"[\s\u200c\u200f\u200e]", "", str(text or "")).upper()
    if re.fullmatch(r"[A-Z0-9]{10}", t):
        t = t[:4] + "-" + t[4:]
    return t if re.fullmatch(r"[A-Z0-9]{4}-[A-Z0-9]{6}", t) else ""


def memo_is_ours(norm):
    return bool(norm) and norm.startswith(memo_prefix() + "-")


def user_memo(uid):
    """ممو اختصاصی کاربر در این ربات (در صورت نبودن ساخته می‌شود). اگر کاربر وجود نداشته باشد None."""
    prefix = memo_prefix()
    with conn() as c:
        r = c.execute("SELECT memo FROM users WHERE id=?", (int(uid),)).fetchone()
        if not r:
            return None
        if r["memo"]:
            return r["memo"]
        for _ in range(30):
            memo = f"{prefix}-{_rand(6)}"
            try:
                c.execute("UPDATE users SET memo=? WHERE id=? AND (memo IS NULL OR memo='')", (memo, int(uid)))
                return c.execute("SELECT memo FROM users WHERE id=?", (int(uid),)).fetchone()["memo"]
            except sqlite3.IntegrityError:
                continue
        raise RuntimeError("memo generation failed")


def user_by_memo(norm):
    with conn() as c:
        return c.execute("SELECT * FROM users WHERE memo=?", (norm,)).fetchone() if norm else None


# ───────────────────────── بونوس سطح ─────────────────────────
def _cfg(c, key, default=""):
    r = c.execute("SELECT value FROM settings WHERE key=?", (key,)).fetchone()
    return r["value"] if r else default


def _cfg_f(c, key, default=0.0):
    try:
        return float(_cfg(c, key, str(default)))
    except ValueError:
        return float(default)


def level_gift_value(n):
    raw = get_setting(f"lvl_gift_{n}", "")
    try:
        return float(raw) if raw != "" else float(LV.default_gift(n))
    except ValueError:
        return float(LV.default_gift(n))


def level_pct_raw(n):
    """درصد بونوس سطح n همان‌طور که مالک تعیین کرده (بدون ضریب)."""
    raw = get_setting(f"lvl_pct_{n}", "")
    try:
        return float(raw) if raw != "" else float(LV.default_pct(n))
    except ValueError:
        return float(LV.default_pct(n))


def level_pct_effective(n):
    mult = get_float("level_bonus_mult", 1)
    return max(0.0, level_pct_raw(n) * mult) if n > 1 and flag("levels_enabled") else 0.0


def _level_pct_c(c, n):
    if n <= 1 or _cfg(c, "levels_enabled", "1") != "1":
        return 0.0
    raw = _cfg(c, f"lvl_pct_{n}", "")
    try:
        p = float(raw) if raw != "" else float(LV.default_pct(n))
    except ValueError:
        p = float(LV.default_pct(n))
    return max(0.0, p * _cfg_f(c, "level_bonus_mult", 1))


def _apply_bonus(c, uid, amount, ref):
    """بونوس سطح روی درآمدِ رایگان (جایزهٔ روزانه، آگهی، دعوت، استارز). مبلغ بونوس را برمی‌گرداند."""
    if amount <= 0:
        return 0.0
    r = c.execute("SELECT level FROM users WHERE id=?", (uid,)).fetchone()
    lvl = int(r["level"] or 1) if r else 1
    pct = _level_pct_c(c, lvl)
    if pct <= 0:
        return 0.0
    bonus = round(amount * pct / 100.0, 6)
    if bonus <= 0:
        return 0.0
    c.execute("UPDATE users SET balance=balance+? WHERE id=?", (bonus, uid))
    c.execute("INSERT INTO transactions(user_id,amount,kind,ref,created_at) VALUES(?,?,?,?,?)",
              (uid, bonus, "level_bonus", str(ref), now()))
    return bonus


# ───────────────────────── کاربران ─────────────────────────
def upsert_user(u, ref=None):
    """کاربر را ثبت/به‌روز می‌کند. اگر کاربر جدید بود True برمی‌گرداند."""
    t = now()
    with conn() as c:
        prem = 1 if getattr(u, "is_premium", False) else 0
        if c.execute("SELECT 1 FROM users WHERE id=?", (u.id,)).fetchone():
            c.execute("UPDATE users SET username=?,first_name=?,last_seen=?,active=1,is_premium=? WHERE id=?",
                      (u.username, u.first_name, t, prem, u.id))
            return False
        if ref == u.id:
            ref = None
        c.execute("INSERT INTO users(id,username,first_name,referred_by,first_seen,last_seen,is_premium) "
                  "VALUES(?,?,?,?,?,?,?)", (u.id, u.username, u.first_name, ref, t, t, prem))
        return True


def user(uid):
    with conn() as c:
        return c.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone()


def mark_verified(uid, field):
    assert field in {"phone_verified", "gate_verified", "captcha_verified"}
    with conn() as c:
        c.execute(f"UPDATE users SET {field}=1 WHERE id=?", (uid,))


def add_balance(uid, amt, kind, ref=""):
    with conn() as c:
        c.execute("UPDATE users SET balance=balance+? WHERE id=?", (amt, uid))
        c.execute("INSERT INTO transactions(user_id,amount,kind,ref,created_at) VALUES(?,?,?,?,?)",
                  (uid, amt, kind, str(ref), now()))


def adjust_balance(uid, delta, kind, ref=""):
    """تغییر موجودی توسط مدیر؛ اجازهٔ منفی شدن نمی‌دهد."""
    with conn() as c:
        r = c.execute("SELECT balance FROM users WHERE id=?", (uid,)).fetchone()
        if not r:
            return None
        if r["balance"] + delta < -EPS:
            return False
        c.execute("UPDATE users SET balance=balance+? WHERE id=?", (delta, uid))
        c.execute("INSERT INTO transactions(user_id,amount,kind,ref,created_at) VALUES(?,?,?,?,?)",
                  (uid, delta, kind, str(ref), now()))
        return True


def claim_daily_reward(uid):
    """Claim at most once per Tehran calendar day; amount is stored in integer hundredths."""
    uid = int(uid)
    day = datetime.now(ZoneInfo("Asia/Tehran")).date().isoformat()
    with conn() as c:
        enabled = c.execute("SELECT value FROM settings WHERE key='daily_reward_enabled'").fetchone()
        if not enabled or enabled["value"] != "1":
            return {"status": "disabled"}
        raw = c.execute("SELECT value FROM settings WHERE key='daily_reward_amount'").fetchone()
        try:
            amount_hundredths = int(round(float(raw["value"] if raw else "0.1") * 100))
        except (TypeError, ValueError):
            amount_hundredths = 10
        amount_hundredths = max(10, amount_hundredths)
        if not c.execute("SELECT 1 FROM users WHERE id=?", (uid,)).fetchone():
            return {"status": "no_user"}
        try:
            c.execute("INSERT INTO daily_claims(user_id,claim_date,amount_hundredths,created_at) VALUES(?,?,?,?)",
                      (uid, day, amount_hundredths, now()))
        except sqlite3.IntegrityError:
            return {"status": "claimed"}
        amount = amount_hundredths / 100.0
        c.execute("UPDATE users SET balance=balance+? WHERE id=?", (amount, uid))
        c.execute("INSERT INTO transactions(user_id,amount,kind,ref,created_at) VALUES(?,?,?,?,?)",
                  (uid, amount, "daily_reward", day, now()))
        bonus = _apply_bonus(c, uid, amount, f"daily:{day}")
        return {"status": "ok", "amount": amount, "amount_hundredths": amount_hundredths, "date": day, "bonus": bonus}


def pay_auto_daily_reward(uid, reward_date):
    """Pay the independent owner-scheduled daily reward once per user and Tehran date.

    The uniqueness constraint and balance/ledger writes share one SQLite transaction,
    so restarts or overlapping scheduler runs cannot pay twice.
    """
    uid = int(uid)
    reward_date = str(reward_date)
    with conn() as c:
        enabled = c.execute("SELECT value FROM settings WHERE key='daily_auto_enabled'").fetchone()
        if not enabled or enabled["value"] != "1":
            return {"status": "disabled"}
        raw = c.execute("SELECT value FROM settings WHERE key='daily_reward_amount'").fetchone()
        try:
            amount_hundredths = int(round(float(raw["value"] if raw else "0.1") * 100))
        except (TypeError, ValueError):
            amount_hundredths = 10
        amount_hundredths = max(10, amount_hundredths)
        if not c.execute("SELECT 1 FROM users WHERE id=? AND active=1", (uid,)).fetchone():
            return {"status": "no_user"}
        try:
            c.execute("INSERT INTO daily_auto_rewards(user_id,reward_date,amount_hundredths,status,created_at) VALUES(?,?,?,'paid',?)",
                      (uid, reward_date, amount_hundredths, now()))
        except sqlite3.IntegrityError:
            return {"status": "already_paid"}
        amount = amount_hundredths / 100.0
        c.execute("UPDATE users SET balance=balance+? WHERE id=?", (amount, uid))
        c.execute("INSERT INTO transactions(user_id,amount,kind,ref,created_at) VALUES(?,?,?,?,?)",
                  (uid, amount, "daily_auto_reward", reward_date, now()))
        bonus = _apply_bonus(c, uid, amount, f"daily_auto:{reward_date}")
        return {"status": "ok", "amount": amount, "amount_hundredths": amount_hundredths, "date": reward_date, "bonus": bonus}


def transactions(uid, limit=8):
    with conn() as c:
        return c.execute("SELECT * FROM transactions WHERE user_id=? ORDER BY id DESC LIMIT ?",
                         (uid, limit)).fetchall()


def user_summary(uid):
    with conn() as c:
        g = lambda q, *a: c.execute(q, a).fetchone()[0]
        return {
            "earned": g("SELECT COALESCE(SUM(amount),0) FROM transactions WHERE user_id=? "
                        "AND kind IN ('member_earning','referral','referral_premium','first_login','daily_reward','daily_auto_reward',"
                        "'star_earning','level_bonus','level_gift','referral_traits')", uid),
            "joined": g("SELECT COUNT(*) FROM order_claims WHERE worker_id=? AND status='verified'", uid),
            "refs": g("SELECT COUNT(*) FROM users WHERE referred_by=? AND referral_paid=1", uid),
            "refs_all": g("SELECT COUNT(*) FROM users WHERE referred_by=?", uid),
            "refs_premium": g("SELECT COUNT(*) FROM users WHERE referred_by=? AND referral_paid=1 AND COALESCE(is_premium,0)=1", uid),
            "star_ads": g("SELECT COUNT(*) FROM star_ads WHERE owner_id=?", uid),
            "rx_orders": g("SELECT COUNT(*) FROM reaction_orders WHERE user_id=?", uid),
            "orders_open": g("SELECT COUNT(*) FROM orders WHERE buyer_id=? AND status='open'", uid),
            "orders_all": g("SELECT COUNT(*) FROM orders WHERE buyer_id=?", uid),
        }


def pay_referral(uid):
    """پاداش دعوت را فقط یک‌بار می‌پردازد.

    خروجی: None یا (referrer_id, total, info) که total = پاداش پایه + بونوس دعوتِ پرمیوم + بونوس سطح و
    info = dict(base, premium_bonus, level_bonus, is_premium).
    """
    reward = get_float("referral_reward", 1)
    with conn() as c:
        u = c.execute("SELECT referred_by,is_premium FROM users WHERE id=?", (uid,)).fetchone()
        if not u or not u["referred_by"] or u["referred_by"] == uid:
            return None
        if c.execute("UPDATE users SET referral_paid=1 WHERE id=? AND referral_paid=0", (uid,)).rowcount != 1:
            return None
        ref = u["referred_by"]
        if not c.execute("SELECT 1 FROM users WHERE id=?", (ref,)).fetchone():
            return None
        prem_bonus = _cfg_f(c, "referral_premium_bonus", 0) if u["is_premium"] else 0.0
        level_bonus = 0.0
        if reward > 0:
            c.execute("UPDATE users SET balance=balance+? WHERE id=?", (reward, ref))
            c.execute("INSERT INTO transactions(user_id,amount,kind,ref,created_at) VALUES(?,?,?,?,?)",
                      (ref, reward, "referral", str(uid), now()))
            level_bonus += _apply_bonus(c, ref, reward, f"referral:{uid}")
        if prem_bonus > 0:
            c.execute("UPDATE users SET balance=balance+? WHERE id=?", (prem_bonus, ref))
            c.execute("INSERT INTO transactions(user_id,amount,kind,ref,created_at) VALUES(?,?,?,?,?)",
                      (ref, prem_bonus, "referral_premium", str(uid), now()))
            level_bonus += _apply_bonus(c, ref, prem_bonus, f"referral_premium:{uid}")
        info = {"base": reward, "premium_bonus": prem_bonus, "level_bonus": level_bonus, "is_premium": bool(u["is_premium"])}
        return ref, round(reward + prem_bonus + level_bonus, 6), info


def referrals(uid, limit=30):
    with conn() as c:
        return c.execute("SELECT id,username,first_name,referral_paid FROM users WHERE referred_by=? "
                         "ORDER BY first_seen DESC LIMIT ?", (uid, limit)).fetchall()


def referrals_page(uid, offset=0, limit=8):
    """دوستان (زیرمجموعه‌ها) صفحه‌به‌صفحه: (ردیف‌ها, کل). هر ردیف شامل پرمیوم، سطح و یونیی که از همان دوست گرفته‌اید."""
    with conn() as c:
        total = c.execute("SELECT COUNT(*) FROM users WHERE referred_by=?", (uid,)).fetchone()[0]
        rows = c.execute(
            "SELECT u.id,u.username,u.first_name,u.referral_paid,COALESCE(u.is_premium,0) AS is_premium,"
            "COALESCE(u.level,1) AS level,u.first_seen,"
            "(SELECT COALESCE(SUM(t.amount),0) FROM transactions t WHERE t.user_id=? "
            " AND t.kind IN ('referral','referral_premium','referral_traits') "
            " AND (t.ref=CAST(u.id AS TEXT) OR t.ref LIKE CAST(u.id AS TEXT)||':%')) AS earned "
            "FROM users u WHERE u.referred_by=? ORDER BY u.first_seen DESC, u.id DESC LIMIT ? OFFSET ?",
            (uid, uid, limit, offset)).fetchall()
        return rows, total


def referral_of(uid, friend_id):
    """یک دوست مشخص (فقط اگر واقعاً زیرمجموعهٔ همین کاربر باشد)."""
    with conn() as c:
        return c.execute(
            "SELECT u.id,u.username,u.first_name,u.referral_paid,COALESCE(u.is_premium,0) AS is_premium,"
            "COALESCE(u.level,1) AS level,u.first_seen,u.last_seen,"
            "(SELECT COALESCE(SUM(t.amount),0) FROM transactions t WHERE t.user_id=? "
            " AND t.kind IN ('referral','referral_premium','referral_traits') "
            " AND (t.ref=CAST(u.id AS TEXT) OR t.ref LIKE CAST(u.id AS TEXT)||':%')) AS earned "
            "FROM users u WHERE u.id=? AND u.referred_by=?", (uid, friend_id, uid)).fetchone()


# ───────────────────────── آگهی‌ها (سفارش ممبر) ─────────────────────────
def create_order(buyer, chat_id, title, username, ctype, desc, qty, price, expires_at="", expire_refund=1, tax_pct=0.0):
    """هزینه را کم می‌کند و آگهی می‌سازد. اگر موجودی کافی نباشد None."""
    pool = round(qty * price, 6)
    tax = round(pool * max(0.0, float(tax_pct)) / 100, 6)       # مالیات سوخت می‌شود و به عضوها نمی‌رسد (بازگشت هم ندارد)
    total = round(pool + tax, 6)
    with conn() as c:
        c.execute("BEGIN IMMEDIATE")
        if c.execute("UPDATE users SET balance=balance-? WHERE id=? AND balance>=?",
                     (total, buyer, total - EPS)).rowcount != 1:
            return None
        cur = c.execute(
            "INSERT INTO orders(buyer_id,target_chat_id,target_title,target_username,target_type,"
            "description,quantity,price_per_member,remaining,created_at,expires_at,expire_refund) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
            (buyer, str(chat_id), title, username, ctype, desc, qty, price, qty, now(), expires_at or "", int(expire_refund)))
        oid = cur.lastrowid
        c.execute("INSERT INTO transactions(user_id,amount,kind,ref,created_at) VALUES(?,?,?,?,?)",
                  (buyer, -pool, "order_hold", str(oid), now()))
        if tax > EPS:
            c.execute("INSERT INTO transactions(user_id,amount,kind,ref,created_at) VALUES(?,?,?,?,?)",
                      (buyer, -tax, "tax_burn", f"order:{oid}", now()))
        return oid


def set_order_card(oid, invite_link=None, receipt_chat=None, receipt_msg=None):
    with conn() as c:
        if invite_link is not None:
            c.execute("UPDATE orders SET invite_link=? WHERE id=?", (invite_link, oid))
        if receipt_chat is not None:
            c.execute("UPDATE orders SET receipt_chat=?,receipt_msg=?,posted_at=? WHERE id=?",
                      (str(receipt_chat), receipt_msg or 0, now(), oid))


def get_order(oid):
    with conn() as c:
        return c.execute("SELECT * FROM orders WHERE id=?", (oid,)).fetchone()


def open_orders(offset=0, limit=5, uid=None):
    """آگهی‌های باز. اگر uid بدهیم آگهی‌های خودش و آن‌هایی که قبلاً گرفته حذف می‌شوند."""
    cond, args = "status='open' AND remaining>0", []
    if uid is not None:
        cond += " AND buyer_id!=? AND id NOT IN (SELECT order_id FROM order_claims WHERE worker_id=?)"
        args = [uid, uid]
    with conn() as c:
        rows = c.execute(f"SELECT * FROM orders WHERE {cond} ORDER BY id DESC LIMIT ? OFFSET ?",
                         args + [limit, offset]).fetchall()
        total = c.execute(f"SELECT COUNT(*) FROM orders WHERE {cond}", args).fetchone()[0]
        return rows, total


def user_orders(uid, limit=15):
    with conn() as c:
        return c.execute("SELECT * FROM orders WHERE buyer_id=? ORDER BY id DESC LIMIT ?",
                         (uid, limit)).fetchall()


def recent_orders(limit=10):
    with conn() as c:
        return c.execute("SELECT * FROM orders ORDER BY id DESC LIMIT ?", (limit,)).fetchall()


def open_orders_of_chat(chat_id):
    with conn() as c:
        return c.execute("SELECT * FROM orders WHERE target_chat_id=? AND status='open'",
                         (str(chat_id),)).fetchall()


def close_order(oid, status, reason="", refund_allowed=True):
    """آگهی باز را می‌بندد و ظرفیت باقی‌مانده را به خریدار برمی‌گرداند.

    status: done | cancelled. اگر آگهی از قبل بسته بود None برمی‌گردد.
    """
    with conn() as c:
        c.execute("BEGIN IMMEDIATE")
        o = c.execute("SELECT * FROM orders WHERE id=? AND status='open'", (oid,)).fetchone()
        if not o:
            return None
        refund = round(o["remaining"] * o["price_per_member"], 6) if status != "done" else 0
        burned = 0
        if not refund_allowed and refund > 0:          # آگهی منقضی با «بدون بازگشت یونی»: باقی‌مانده می‌سوزد
            burned, refund = refund, 0
        c.execute("UPDATE orders SET status=?,closed_at=?,close_reason=?,remaining=? WHERE id=?",
                  (status, now(), reason, o["remaining"] if status != "done" else 0, oid))
        if burned > EPS:
            c.execute("INSERT INTO transactions(user_id,amount,kind,ref,created_at) VALUES(?,?,?,?,?)",
                      (o["buyer_id"], 0, "order_burn", f"{oid}:{burned}", now()))
        if refund > EPS:
            c.execute("UPDATE users SET balance=balance+? WHERE id=?", (refund, o["buyer_id"]))
            c.execute("INSERT INTO transactions(user_id,amount,kind,ref,created_at) VALUES(?,?,?,?,?)",
                      (o["buyer_id"], refund, "order_refund", str(oid), now()))
        return {"order": o, "refund": refund, "burned": burned}


def orders_due_repost(minutes):
    """(فقط سفارش‌های ۱۰۰ ممبر و بالاتر) آگهی‌های بازِ ناتمام که آخرین انتشارشان در کانال از `minutes` دقیقه بیشتر گذشته (برای انتشار دوبارهٔ ساعتی)."""
    from datetime import timedelta
    cut = (datetime.now(timezone.utc) - timedelta(minutes=int(minutes))).isoformat(timespec="seconds")
    with conn() as c:
        return c.execute("SELECT * FROM orders WHERE status='open' AND remaining>0 AND receipt_chat!='' AND receipt_msg>0 "
                         "AND quantity>=100 AND posted_at!='' AND posted_at<=? ORDER BY posted_at LIMIT 20", (cut,)).fetchall()


def expired_orders():
    """آگهی‌های بازی که مهلتشان تمام شده."""
    with conn() as c:
        return c.execute("SELECT * FROM orders WHERE status='open' AND expires_at!='' AND expires_at<=?", (now(),)).fetchall()


def record_join(oid, uid):
    with conn() as c:
        c.execute("INSERT OR IGNORE INTO order_joins(order_id,user_id,joined_at) VALUES(?,?,?)",
                  (oid, uid, now()))


def claim_order(oid, uid, strict=True):
    """ثبت و پرداخت پاداش عضویت — اتمیک.

    خروجی: dict با کلید code در {ok, no_order, closed, own, already, not_via_link}
    """
    with conn() as c:
        c.execute("BEGIN IMMEDIATE")
        o = c.execute("SELECT * FROM orders WHERE id=?", (oid,)).fetchone()
        if not o:
            return {"code": "no_order"}
        if o["status"] != "open" or o["remaining"] <= 0:
            return {"code": "closed", "order": o}
        if o["buyer_id"] == uid:
            return {"code": "own", "order": o}
        if c.execute("SELECT 1 FROM order_claims WHERE order_id=? AND worker_id=?", (oid, uid)).fetchone():
            return {"code": "already", "order": o}
        if strict and not c.execute("SELECT 1 FROM order_joins WHERE order_id=? AND user_id=?",
                                    (oid, uid)).fetchone():
            return {"code": "not_via_link", "order": o}
        t = now()
        c.execute("INSERT INTO order_claims(order_id,worker_id,status,claimed_at,verified_at) "
                  "VALUES(?,?,'verified',?,?)", (oid, uid, t, t))
        left = o["remaining"] - 1
        c.execute("UPDATE orders SET remaining=?,status=?,closed_at=? WHERE id=?",
                  (left, "done" if left <= 0 else "open", t if left <= 0 else None, oid))
        c.execute("UPDATE users SET balance=balance+? WHERE id=?", (o["price_per_member"], uid))
        c.execute("INSERT INTO transactions(user_id,amount,kind,ref,created_at) VALUES(?,?,?,?,?)",
                  (uid, o["price_per_member"], "member_earning", str(oid), t))
        bonus = _apply_bonus(c, uid, o["price_per_member"], f"order:{oid}")
        bal = c.execute("SELECT balance FROM users WHERE id=?", (uid,)).fetchone()["balance"]
        return {"code": "ok", "reward": o["price_per_member"], "bonus": bonus, "balance": bal, "done": left <= 0,
                "order": c.execute("SELECT * FROM orders WHERE id=?", (oid,)).fetchone()}


def worker_claimed(oid, uid):
    with conn() as c:
        return c.execute("SELECT 1 FROM order_claims WHERE order_id=? AND worker_id=?",
                         (oid, uid)).fetchone() is not None


def purge_cancelled(uid=None, older_hours=0):
    """آگهی‌های لغوشده (و گزارش‌های قدیمی) برای همیشه نگه داشته نمی‌شوند. فقط تعداد حذف‌شده‌ها برمی‌گردد.
    آگهی منقضی‌ای که واقعاً ممبر گرفته بماند (برای لول)؛ لغو دستی/بی‌نتیجه حذف و در لول حساب نمی‌شود."""
    cut = ""
    if older_hours:
        from datetime import datetime, timedelta, timezone
        cut = (datetime.now(timezone.utc) - timedelta(hours=older_hours)).isoformat()
    n = 0
    with conn() as c:
        for tbl, own, fill in (("orders", "buyer_id", "remaining<quantity"), ("star_ads", "owner_id", "claimed>0")):
            q = f"DELETE FROM {tbl} WHERE status='cancelled' AND NOT (close_reason='expired' AND {fill})"
            a = []
            if uid is not None:
                q += f" AND {own}=?"; a.append(uid)
            if cut:
                q += " AND COALESCE(NULLIF(closed_at,''), created_at) < ?"; a.append(cut)
            n += c.execute(q, a).rowcount
        if uid is None:
            c.execute("DELETE FROM reports")
    return n




# ───────────────────────── مسدودسازی ─────────────────────────
def set_banned(uid, banned=True):
    with conn() as c:
        return c.execute("UPDATE users SET banned=? WHERE id=?", (1 if banned else 0, uid)).rowcount


def is_banned(uid):
    with conn() as c:
        r = c.execute("SELECT banned FROM users WHERE id=?", (uid,)).fetchone()
        return bool(r and r["banned"])


def block_chat(chat_id, title=""):
    with conn() as c:
        c.execute("INSERT INTO blocked_chats(chat_id,title,created_at) VALUES(?,?,?) "
                  "ON CONFLICT(chat_id) DO UPDATE SET title=excluded.title", (str(chat_id), title or "", now()))
        c.execute("UPDATE destinations SET enabled=0 WHERE chat_id=?", (str(chat_id),))


def unblock_chat(chat_id):
    with conn() as c:
        c.execute("DELETE FROM blocked_chats WHERE chat_id=?", (str(chat_id),))


def is_chat_blocked(chat_id):
    with conn() as c:
        return c.execute("SELECT 1 FROM blocked_chats WHERE chat_id=?", (str(chat_id),)).fetchone() is not None


def blocked_chats():
    with conn() as c:
        return c.execute("SELECT * FROM blocked_chats ORDER BY created_at DESC").fetchall()


def find_user(ref):
    """آیدی عددی یا @username -> ردیف کاربر یا None."""
    ref = (ref or "").strip()
    with conn() as c:
        if ref.lstrip("-").isdigit():
            return c.execute("SELECT * FROM users WHERE id=?", (int(ref),)).fetchone()
        return c.execute("SELECT * FROM users WHERE lower(username)=lower(?)", (ref.lstrip("@"),)).fetchone()


# ───────────────────────── انتقال موجودی بین کاربران ─────────────────────────
def transfer(src, dst, amount, fee_pct):
    """انتقال اتمیک. فرستنده کل مبلغ را می‌پردازد، گیرنده (مبلغ − کارمزد) را می‌گیرد.

    خروجی: dict(ok=True, sent, fee, received) یا dict(ok=False, code) با code در
    {self, no_user, banned, balance}
    """
    amount = round(float(amount), 6)
    fee = round(amount * fee_pct / 100.0, 6)
    net = round(amount - fee, 6)
    if src == dst:
        return {"ok": False, "code": "self"}
    with conn() as c:
        c.execute("BEGIN IMMEDIATE")
        r = c.execute("SELECT banned FROM users WHERE id=?", (dst,)).fetchone()
        if not r:
            return {"ok": False, "code": "no_user"}
        if r["banned"]:
            return {"ok": False, "code": "banned"}
        if c.execute("UPDATE users SET balance=balance-? WHERE id=? AND balance>=?",
                     (amount, src, amount - EPS)).rowcount != 1:
            return {"ok": False, "code": "balance"}
        c.execute("UPDATE users SET balance=balance+? WHERE id=?", (net, dst))
        t = now()
        c.execute("INSERT INTO transactions(user_id,amount,kind,ref,created_at) VALUES(?,?,?,?,?)",
                  (src, -amount, "transfer_out", f"{dst}|fee={fee}", t))
        c.execute("INSERT INTO transactions(user_id,amount,kind,ref,created_at) VALUES(?,?,?,?,?)",
                  (dst, net, "transfer_in", str(src), t))
        return {"ok": True, "sent": amount, "fee": fee, "received": net}


# ───────────────────────── شارژ با TON ─────────────────────────
def ton_credit(tx_hash, uid, ton, usd, memo):
    """اعتبار یک تراکنش TON را یک‌بار (بر اساس هش) به کاربر می‌دهد. True اگر جدید بود."""
    with conn() as c:
        c.execute("BEGIN IMMEDIATE")
        if c.execute("INSERT OR IGNORE INTO ton_tx(hash,user_id,ton,usd,memo,status,created_at) VALUES(?,?,?,?,?,?,?)",
                     (tx_hash, uid, ton, usd, memo, "paid", now())).rowcount != 1:
            return False
        c.execute("UPDATE users SET balance=balance+? WHERE id=?", (usd, uid))
        c.execute("INSERT INTO transactions(user_id,amount,kind,ref,created_at) VALUES(?,?,?,?,?)",
                  (uid, usd, "ton_topup", tx_hash[:24], now()))
        return True


def ton_unmatched(tx_hash, ton, memo):
    """تراکنش بدون ممو معتبر را ثبت می‌کند. True اگر جدید بود."""
    with conn() as c:
        return c.execute("INSERT OR IGNORE INTO ton_tx(hash,user_id,ton,usd,memo,status,created_at) VALUES(?,?,?,?,?,?,?)",
                         (tx_hash, 0, ton, 0, memo or "", "unmatched", now())).rowcount == 1


def ton_seen(tx_hash):
    """هش به هر دو شکل (hex جدید و base64 نسخه‌های قبلی) چک می‌شود تا هیچ واریزی دوبار حساب نشود."""
    import base64
    alts = {tx_hash}
    try:
        alts.add(base64.b64encode(bytes.fromhex(tx_hash)).decode())
    except ValueError:
        pass
    with conn() as c:
        q = ",".join("?" * len(alts))
        return c.execute(f"SELECT 1 FROM ton_tx WHERE hash IN ({q})", tuple(alts)).fetchone() is not None


def ton_recent(limit=10, status=None):
    with conn() as c:
        if status:
            return c.execute("SELECT * FROM ton_tx WHERE status=? ORDER BY created_at DESC LIMIT ?", (status, limit)).fetchall()
        return c.execute("SELECT * FROM ton_tx ORDER BY created_at DESC LIMIT ?", (limit,)).fetchall()


# ───────────────────────── مدیریت ─────────────────────────
def is_admin(uid):
    with conn() as c:
        return c.execute("SELECT 1 FROM admins WHERE user_id=?", (uid,)).fetchone() is not None


def admins():
    with conn() as c:
        return c.execute("SELECT * FROM admins ORDER BY created_at").fetchall()


def add_admin(uid, actor):
    with conn() as c:
        c.execute("INSERT OR REPLACE INTO admins(user_id,added_by,created_at) VALUES(?,?,?)",
                  (uid, actor, now()))


def del_admin(uid):
    with conn() as c:
        c.execute("DELETE FROM admins WHERE user_id=?", (uid,))


def required_channels():
    with conn() as c:
        return c.execute("SELECT * FROM required_channels WHERE enabled=1 ORDER BY id").fetchall()


def add_required(chat_id, title, username, invite_link=""):
    with conn() as c:
        c.execute("INSERT INTO required_channels(chat_id,title,username,invite_link) VALUES(?,?,?,?) "
                  "ON CONFLICT(chat_id) DO UPDATE SET title=excluded.title,username=excluded.username,"
                  "invite_link=excluded.invite_link,enabled=1", (str(chat_id), title, username, invite_link))


def remove_required(rid):
    with conn() as c:
        c.execute("UPDATE required_channels SET enabled=0 WHERE id=?", (rid,))


def add_destination(chat_id, title, username, typ, invite_link=""):
    with conn() as c:
        c.execute("INSERT INTO destinations(chat_id,title,username,type,invite_link) VALUES(?,?,?,?,?) "
                  "ON CONFLICT(chat_id) DO UPDATE SET title=excluded.title,username=excluded.username,"
                  "type=excluded.type,invite_link=excluded.invite_link,enabled=1",
                  (str(chat_id), title, username, typ, invite_link))


def disable_destination(chat_id):
    with conn() as c:
        c.execute("UPDATE destinations SET enabled=0 WHERE chat_id=?", (str(chat_id),))


def destinations():
    with conn() as c:
        return c.execute("SELECT * FROM destinations WHERE enabled=1 ORDER BY title").fetchall()


def active_user_ids():
    with conn() as c:
        return [r["id"] for r in c.execute("SELECT id FROM users WHERE active=1")]


def set_inactive(uid):
    with conn() as c:
        c.execute("UPDATE users SET active=0 WHERE id=?", (uid,))


def stats():
    with conn() as c:
        one = lambda q: c.execute(q).fetchone()[0]
        return {
            "users": one("SELECT COUNT(*) FROM users"),
            "active1": one("SELECT COUNT(*) FROM users WHERE last_seen>=datetime('now','-1 hour')"),
            "active24": one("SELECT COUNT(*) FROM users WHERE last_seen>=datetime('now','-1 day')"),
            "orders": one("SELECT COUNT(*) FROM orders"),
            "open": one("SELECT COUNT(*) FROM orders WHERE status='open'"),
            "done": one("SELECT COUNT(*) FROM orders WHERE status='done'"),
            "joins": one("SELECT COUNT(*) FROM order_claims WHERE status='verified'"),
            "paid": one("SELECT COALESCE(SUM(amount),0) FROM transactions WHERE kind='member_earning'"),
            "reports": 0,
            "banned": one("SELECT COUNT(*) FROM users WHERE banned=1"),
            "blocked": one("SELECT COUNT(*) FROM blocked_chats"),
            "ton_paid": one("SELECT COALESCE(SUM(usd),0) FROM ton_tx WHERE status='paid'"),
            "groups": one("SELECT COUNT(*) FROM destinations WHERE enabled=1"),
            "balance": one("SELECT COALESCE(SUM(balance),0) FROM users"),
        }


# ───────────────────────── خرید ری‌اکشن سلف (افزایشی) ─────────────────────────
def create_reaction_order(uid, order_id, target_link, target_chat, message_id, reaction, premium, quantity, unit_price, tax_pct=0.0):
    """Charge diamonds and create a durable order atomically in the Member Getter DB."""
    uid=int(uid); quantity=int(quantity); unit_price=float(unit_price)
    charged=round(unit_price*quantity*(1+max(0.0,float(tax_pct))/100), 6)    # مالیات (اگر مالک تعیین کرده) جزو هزینه است و برنمی‌گردد
    with conn() as c:
        c.execute("BEGIN IMMEDIATE")
        u=c.execute("SELECT balance FROM users WHERE id=?",(uid,)).fetchone()
        if not u: return {"status":"no_user"}
        if c.execute("SELECT 1 FROM reaction_orders WHERE id=?",(str(order_id),)).fetchone():
            return {"status":"exists"}
        if float(u['balance']) + EPS < charged: return {"status":"insufficient","balance":float(u['balance']),"cost":charged}
        c.execute("UPDATE users SET balance=balance-? WHERE id=?",(charged,uid))
        c.execute("INSERT INTO transactions(user_id,amount,kind,ref,created_at) VALUES(?,?,?,?,?)",
                  (uid,-charged,"reaction_order_hold",str(order_id),now()))
        c.execute("""INSERT INTO reaction_orders(id,user_id,target_link,target_chat,message_id,reaction,premium,quantity,unit_price,charged,status,created_at)
          VALUES(?,?,?,?,?,?,?,?,?,?, 'queued',?)""",(str(order_id),uid,str(target_link),str(target_chat),int(message_id),str(reaction),int(bool(premium)),quantity,unit_price,charged,now()))
        return {"status":"ok","charged":charged}

def reaction_order(order_id):
    with conn() as c: return c.execute("SELECT * FROM reaction_orders WHERE id=?",(str(order_id),)).fetchone()

def pending_reaction_orders(limit=100):
    with conn() as c: return c.execute("SELECT * FROM reaction_orders WHERE status IN ('queued','running') ORDER BY created_at LIMIT ?",(int(limit),)).fetchall()

def settle_reaction_order(order_id, success_count, failed_count, refund_amount, report=''):
    """Idempotent finalization; refund is credited at most once."""
    with conn() as c:
        c.execute("BEGIN IMMEDIATE")
        r=c.execute("SELECT * FROM reaction_orders WHERE id=?",(str(order_id),)).fetchone()
        if not r: return {"status":"missing"}
        if r['status'] in ('done','partial','failed','expired'): return {"status":"already_settled","order":dict(r)}
        refund=max(0.0,min(float(r['charged']),round(float(refund_amount),6)))
        if refund:
            c.execute("UPDATE users SET balance=balance+? WHERE id=?",(refund,r['user_id']))
            c.execute("INSERT INTO transactions(user_id,amount,kind,ref,created_at) VALUES(?,?,?,?,?)",
                      (r['user_id'],refund,"reaction_order_refund",str(order_id),now()))
        status='done' if int(success_count)>=int(r['quantity']) else ('failed' if int(success_count)==0 else 'partial')
        if int(success_count)==0 and refund>=float(r['charged'])-EPS: status='failed'
        c.execute("UPDATE reaction_orders SET status=?,settled_at=?,success_count=?,failed_count=?,refunded=?,last_report=? WHERE id=? AND status IN ('queued','running')",
                  (status,now(),int(success_count),int(failed_count),refund,str(report)[:1500],str(order_id)))
        return {"status":"ok","state":status,"refund":refund,"charged":float(r['charged'])}

def mark_reaction_order_running(order_id):
    with conn() as c:
        c.execute("UPDATE reaction_orders SET status='running' WHERE id=? AND status='queued'",(str(order_id),))


# ───────────────────────── پل ری‌اکشن ممبرگیر ⇄ سلف (صف پایدار SQLite روی دیسک مشترک) ─────────────────────────
# هر دو طرف (ممبرگیر و سلف) از یک فایل SELF_BRIDGE_DB استفاده می‌کنند؛ جدول‌ها یکسان و فقط‌افزایشی‌اند.
_BRIDGE_READY = None   # مسیر فایلی که جدول‌هایش ساخته شده


def _bridge_path():
    return os.environ.get("SELF_BRIDGE_DB", "/data/self_reaction_bridge.db")
_BRIDGE_DDL = '''
        CREATE TABLE IF NOT EXISTS workers(
          factory_bot_id INTEGER NOT NULL, account_id INTEGER NOT NULL, tier TEXT NOT NULL DEFAULT 'normal',
          seen_at INTEGER NOT NULL, PRIMARY KEY(factory_bot_id,account_id));
        CREATE TABLE IF NOT EXISTS reaction_jobs(
          id TEXT PRIMARY KEY, factory_bot_id INTEGER NOT NULL, target_chat TEXT NOT NULL,
          message_id INTEGER NOT NULL, reaction TEXT NOT NULL, premium INTEGER NOT NULL DEFAULT 0,
          quantity INTEGER NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL,
          status TEXT NOT NULL DEFAULT 'queued');
        CREATE TABLE IF NOT EXISTS reaction_actions(
          id INTEGER PRIMARY KEY AUTOINCREMENT, job_id TEXT NOT NULL, ordinal INTEGER NOT NULL,
          status TEXT NOT NULL DEFAULT 'queued', account_id INTEGER, error TEXT DEFAULT '',
          updated_at INTEGER NOT NULL, UNIQUE(job_id,ordinal));
        CREATE INDEX IF NOT EXISTS idx_rx_actions_queue ON reaction_actions(status,id);
        CREATE INDEX IF NOT EXISTS idx_rx_jobs_bot ON reaction_jobs(factory_bot_id,status);
        CREATE TABLE IF NOT EXISTS reaction_probes(
          id TEXT PRIMARY KEY, factory_bot_id INTEGER NOT NULL, target_chat TEXT NOT NULL, message_id INTEGER NOT NULL,
          status TEXT NOT NULL DEFAULT 'queued', result TEXT NOT NULL DEFAULT '', account_id INTEGER,
          created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
        CREATE INDEX IF NOT EXISTS idx_rx_probe_q ON reaction_probes(factory_bot_id,status);'''


@contextmanager
def _bridge_connect():
    path = _bridge_path()
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    c = sqlite3.connect(path, timeout=20)
    c.row_factory = sqlite3.Row
    c.execute("PRAGMA busy_timeout=20000")
    try:
        yield c
        c.commit()
    except Exception:
        c.rollback()
        raise
    finally:
        c.close()


def bridge_init():
    global _BRIDGE_READY
    if _BRIDGE_READY == _bridge_path():
        return
    with _bridge_connect() as c:
        c.executescript(_BRIDGE_DDL)
    _BRIDGE_READY = _bridge_path()


def bridge_worker_counts(factory_bot_id):
    bridge_init(); cutoff=int(_time.time())-90
    with _bridge_connect() as c:
        rows=c.execute('SELECT tier,COUNT(*) n FROM workers WHERE factory_bot_id=? AND seen_at>=? GROUP BY tier',
                       (int(factory_bot_id),cutoff)).fetchall()
    result={'total':0,'normal':0,'vip':0}
    for r in rows:
        tier='vip' if str(r['tier']).lower() in ('vip','premium') else 'normal'
        result[tier]=int(r['n']); result['total']+=int(r['n'])
    return result


def bridge_enqueue(job_id, factory_bot_id, target_chat, message_id, reaction, premium, quantity, ttl=600):
    bridge_init(); now=int(_time.time())
    with _bridge_connect() as c:
        c.execute('BEGIN IMMEDIATE')
        old=c.execute('SELECT id FROM reaction_jobs WHERE id=?',(str(job_id),)).fetchone()
        if old:
            c.commit(); return False
        c.execute('''INSERT INTO reaction_jobs(id,factory_bot_id,target_chat,message_id,reaction,premium,quantity,created_at,expires_at,status)
          VALUES(?,?,?,?,?,?,?,?,?,'queued')''',(str(job_id),int(factory_bot_id),str(target_chat),int(message_id),str(reaction),int(bool(premium)),int(quantity),now,now+int(ttl)))
        c.executemany('INSERT INTO reaction_actions(job_id,ordinal,status,updated_at) VALUES(?,?,\'queued\',?)',
                      [(str(job_id),i,now) for i in range(int(quantity))])
        c.commit(); return True


def bridge_job_progress(job_id):
    bridge_init()
    with _bridge_connect() as c:
        r=c.execute("SELECT COUNT(*) total,SUM(status='success') ok,SUM(status='failed') failed,SUM(status='queued') queued,SUM(status='running') running FROM reaction_actions WHERE job_id=?",(str(job_id),)).fetchone()
        j=c.execute('SELECT * FROM reaction_jobs WHERE id=?',(str(job_id),)).fetchone()
    if not j: return None
    return {'job':dict(j),'total':int(r['total'] or 0),'ok':int(r['ok'] or 0),'failed':int(r['failed'] or 0),
            'queued':int(r['queued'] or 0),'running':int(r['running'] or 0)}


def bridge_close_expired(factory_bot_id=None):
    bridge_init(); now=int(_time.time())
    with _bridge_connect() as c:
        if factory_bot_id is None:
            c.execute("UPDATE reaction_actions SET status='failed',error='expired: no connected account',updated_at=? WHERE status IN ('queued','running') AND job_id IN (SELECT id FROM reaction_jobs WHERE expires_at<=?)",(now,now))
            c.execute("UPDATE reaction_jobs SET status='expired' WHERE expires_at<=? AND status IN ('queued','running')",(now,))
        else:
            c.execute("UPDATE reaction_actions SET status='failed',error='expired: no connected account',updated_at=? WHERE status IN ('queued','running') AND job_id IN (SELECT id FROM reaction_jobs WHERE factory_bot_id=? AND expires_at<=?)",(now,int(factory_bot_id),now))
            c.execute("UPDATE reaction_jobs SET status='expired' WHERE factory_bot_id=? AND expires_at<=? AND status IN ('queued','running')",(int(factory_bot_id),now))


def bridge_probe_create(factory_bot_id, target_chat, message_id):
    """یک درخواست «ری‌اکشن‌های این پست را بخوان» برای اکانت‌های سلف می‌گذارد؛ شناسه را برمی‌گرداند."""
    import uuid
    bridge_init(); now = int(_time.time()); pid = uuid.uuid4().hex[:16]
    with _bridge_connect() as c:
        c.execute("INSERT INTO reaction_probes(id,factory_bot_id,target_chat,message_id,status,created_at,updated_at) VALUES(?,?,?,?,'queued',?,?)",
                  (pid, int(factory_bot_id), str(target_chat), int(message_id), now, now))
    return pid


def bridge_probe_get(pid):
    bridge_init()
    with _bridge_connect() as c:
        r = c.execute("SELECT * FROM reaction_probes WHERE id=?", (str(pid),)).fetchone()
    return dict(r) if r else None


def user_reaction_orders(uid, limit=10):
    with conn() as c:
        return c.execute("SELECT * FROM reaction_orders WHERE user_id=? ORDER BY created_at DESC LIMIT ?", (int(uid), int(limit))).fetchall()


# ───────────────────────── سطح‌ها ─────────────────────────
def level_stats(uid, c=None):
    """آمار فعالیت کاربر برای شرط‌های سطح."""
    def run(c):
        g = lambda q, *a: (c.execute(q, a).fetchone()[0] or 0)
        return {
            "daily": g("SELECT COUNT(*) FROM daily_claims WHERE user_id=?", uid),
            "refs": g("SELECT COUNT(*) FROM users WHERE referred_by=? AND referral_paid=1", uid),
            "joins": g("SELECT COUNT(*) FROM order_claims WHERE worker_id=? AND status='verified'", uid)
                     + g("SELECT COUNT(*) FROM star_claims WHERE user_id=? AND status='paid'", uid),
            "orders": g("SELECT COUNT(*) FROM orders WHERE buyer_id=? AND (status!='cancelled' OR (close_reason='expired' AND remaining<quantity))", uid)
                      + g("SELECT COUNT(*) FROM reaction_orders WHERE user_id=? AND (status IN ('queued','running','done','partial') OR success_count>0)", uid)
                      + g("SELECT COUNT(*) FROM star_ads WHERE owner_id=? AND (status!='cancelled' OR (close_reason='expired' AND claimed>0))", uid),
            "ton": float(g("SELECT COALESCE(SUM(ton),0) FROM ton_tx WHERE user_id=? AND status='paid'", uid)),
            "premium": g("SELECT COUNT(*) FROM users WHERE referred_by=? AND referral_paid=1 AND COALESCE(is_premium,0)=1", uid),
        }
    if c is not None:
        return run(c)
    with conn() as c2:
        return run(c2)


def get_level(uid):
    with conn() as c:
        r = c.execute("SELECT level FROM users WHERE id=?", (int(uid),)).fetchone()
        return int(r["level"] or 1) if r else 1


def refresh_level(uid):
    """سطح کاربر را با آمار فعلی می‌سنجد؛ برای هر سطحِ تازه‌رسیده هدیه را (فقط یک‌بار) می‌دهد.

    خروجی: dict(level, old, new=[(سطح, هدیه)], stats). سطح هیچ‌وقت کم نمی‌شود.
    """
    uid = int(uid)
    with conn() as c:
        c.execute("BEGIN IMMEDIATE")
        u = c.execute("SELECT level FROM users WHERE id=?", (uid,)).fetchone()
        if not u:
            return {"level": 1, "old": 1, "new": [], "stats": {}}
        old = int(u["level"] or 1)
        stats = level_stats(uid, c)
        if _cfg(c, "levels_enabled", "1") != "1":
            return {"level": old, "old": old, "new": [], "stats": stats}
        target = max(old, LV.level_for(stats))
        gained = []
        for n in range(2, target + 1):
            if c.execute("SELECT 1 FROM level_rewards WHERE user_id=? AND level=?", (uid, n)).fetchone():
                continue
            raw = _cfg(c, f"lvl_gift_{n}", "")
            try:
                gift = float(raw) if raw != "" else float(LV.default_gift(n))
            except ValueError:
                gift = float(LV.default_gift(n))
            c.execute("INSERT INTO level_rewards(user_id,level,amount,created_at) VALUES(?,?,?,?)", (uid, n, gift, now()))
            if gift > 0:
                c.execute("UPDATE users SET balance=balance+? WHERE id=?", (gift, uid))
                c.execute("INSERT INTO transactions(user_id,amount,kind,ref,created_at) VALUES(?,?,?,?,?)",
                          (uid, gift, "level_gift", f"level:{n}", now()))
            gained.append((n, gift))
        if target != old:
            c.execute("UPDATE users SET level=? WHERE id=?", (target, uid))
        return {"level": target, "old": old, "new": gained, "stats": stats}


# ───────────────────────── آگهی دونیت استارز ─────────────────────────
# ربات‌ها نمی‌توانند ببینند «چه کسی» استارز داده؛ فقط وقتی ربات ادمین کانال است، تلگرام «مجموع استارزِ پست» را
# (به‌صورت message_reaction_count و با تأخیر تا چند دقیقه) می‌فرستد. تأیید بر اساس افزایش این شمارنده و
# «صف ثبت‌نام» انجام می‌شود: هر کاربر قبل از دونیت ثبت‌نام می‌کند و به ترتیب ثبت‌نام، با رسیدن شمارنده پاداش می‌گیرد.
def star_ad_create(owner, chat_id, title, username, message_id, link, desc, stars, reward, baseline=0,
                   expires_at="", expire_refund=1, tax_pct=0.0):
    stars = int(stars)
    pool = round(stars * float(reward), 6)
    tax = round(pool * max(0.0, float(tax_pct)) / 100, 6)
    total = round(pool + tax, 6)
    with conn() as c:
        c.execute("BEGIN IMMEDIATE")
        if c.execute("UPDATE users SET balance=balance-? WHERE id=? AND balance>=?", (total, owner, total - EPS)).rowcount != 1:
            return None
        cur = c.execute(
            "INSERT INTO star_ads(owner_id,chat_id,chat_title,chat_username,message_id,link,description,stars,reward,baseline,"
            "paid_seen,created_at,expires_at,expire_refund) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (owner, str(chat_id), title, username, int(message_id), link, desc, stars, float(reward), int(baseline), int(baseline),
             now(), expires_at or "", int(expire_refund)))
        aid = cur.lastrowid
        c.execute("INSERT INTO transactions(user_id,amount,kind,ref,created_at) VALUES(?,?,?,?,?)",
                  (owner, -pool, "star_ad_hold", str(aid), now()))
        if tax > EPS:
            c.execute("INSERT INTO transactions(user_id,amount,kind,ref,created_at) VALUES(?,?,?,?,?)",
                      (owner, -tax, "tax_burn", f"star:{aid}", now()))
        return aid


def star_ad(aid):
    with conn() as c:
        return c.execute("SELECT * FROM star_ads WHERE id=?", (int(aid),)).fetchone()


def star_ad_set_receipt(aid, chat, msg):
    with conn() as c:
        c.execute("UPDATE star_ads SET receipt_chat=?,receipt_msg=? WHERE id=?", (str(chat), int(msg or 0), int(aid)))


def star_pending_stars(c, aid):
    return c.execute("SELECT COALESCE(SUM(stars),0) FROM star_claims WHERE ad_id=? AND status='pending'", (aid,)).fetchone()[0]


def star_open_ads(offset=0, limit=5, uid=None):
    """آگهی‌های استارزِ باز (برای کاربری که می‌خواهد پاداش بگیرد). آگهی خودش و آن‌هایی که قبلاً شرکت کرده حذف می‌شوند."""
    cond = "a.status='open' AND a.claimed + COALESCE((SELECT SUM(stars) FROM star_claims p WHERE p.ad_id=a.id AND p.status='pending'),0) < a.stars"
    args = []
    if uid is not None:
        cond += " AND a.owner_id!=? AND a.id NOT IN (SELECT ad_id FROM star_claims WHERE user_id=? AND status IN ('paid','pending'))"
        args = [uid, uid]
    with conn() as c:
        rows = c.execute(f"SELECT a.* FROM star_ads a WHERE {cond} ORDER BY a.id DESC LIMIT ? OFFSET ?", args + [limit, offset]).fetchall()
        total = c.execute(f"SELECT COUNT(*) FROM star_ads a WHERE {cond}", args).fetchone()[0]
        return rows, total


def user_star_ads(uid, limit=15):
    with conn() as c:
        return c.execute("SELECT * FROM star_ads WHERE owner_id=? ORDER BY id DESC LIMIT ?", (int(uid), limit)).fetchall()


def star_claim_get(aid, uid):
    with conn() as c:
        return c.execute("SELECT * FROM star_claims WHERE ad_id=? AND user_id=?", (int(aid), int(uid))).fetchone()


def star_claim_register(aid, uid, stars):
    """ثبت‌نام قبل از دونیت. خروجی: dict(code=ok|no_ad|closed|own|exists|too_many|bad_qty, ...)"""
    stars = int(stars)
    with conn() as c:
        c.execute("BEGIN IMMEDIATE")
        a = c.execute("SELECT * FROM star_ads WHERE id=?", (int(aid),)).fetchone()
        if not a:
            return {"code": "no_ad"}
        if a["status"] != "open":
            return {"code": "closed"}
        if a["owner_id"] == uid:
            return {"code": "own"}
        left = a["stars"] - a["claimed"] - star_pending_stars(c, a["id"])
        if left <= 0:
            return {"code": "closed"}
        if stars < 1:
            return {"code": "bad_qty", "left": left}
        if stars > left:
            return {"code": "too_many", "left": left}
        old = c.execute("SELECT * FROM star_claims WHERE ad_id=? AND user_id=?", (a["id"], uid)).fetchone()
        mins = max(2, int(_cfg_f(c, "stars_claim_minutes", 15)))
        from datetime import timedelta
        exp = (datetime.now(timezone.utc) + timedelta(minutes=mins)).isoformat(timespec="seconds")
        if old:
            if old["status"] != "expired":
                return {"code": "exists", "claim": old}
            c.execute("UPDATE star_claims SET stars=?,paid_stars=0,status='pending',created_at=?,expires_at=?,paid_at='' WHERE id=?",
                      (stars, now(), exp, old["id"]))
        else:
            c.execute("INSERT INTO star_claims(ad_id,user_id,stars,status,created_at,expires_at) VALUES(?,?,?,'pending',?,?)",
                      (a["id"], uid, stars, now(), exp))
        return {"code": "ok", "ad": a, "expires_at": exp, "minutes": mins}


def _star_close_if_done(c, a):
    claimed = c.execute("SELECT claimed FROM star_ads WHERE id=?", (a["id"],)).fetchone()["claimed"]
    if claimed >= a["stars"]:
        c.execute("UPDATE star_ads SET status='done',closed_at=? WHERE id=? AND status='open'", (now(), a["id"]))
        return True
    return False


def star_settle(aid):
    """صف ثبت‌نام‌ها را با شمارندهٔ فعلی تسویه می‌کند. لیست پرداخت‌ها و انقضاها را می‌دهد (برای اطلاع‌رسانی).

    FIFO: اول‌نفر تا کامل نشود نفر بعدی رد نمی‌شود، مگر مهلتِ نفر اول تمام شود (آن‌وقت هر مقدار که واقعاً
    دونیت شده پرداخت و بقیه منقضی می‌شود).
    """
    out = {"paid": [], "expired": [], "done": False}
    with conn() as c:
        c.execute("BEGIN IMMEDIATE")
        a = c.execute("SELECT * FROM star_ads WHERE id=?", (int(aid),)).fetchone()
        if not a or a["status"] != "open":
            return out
        available = max(0, int(a["paid_seen"]) - int(a["baseline"]) - int(a["claimed"]))
        t = now()
        rows = c.execute("SELECT * FROM star_claims WHERE ad_id=? AND status='pending' AND COALESCE(base,-1)<0 ORDER BY id", (a["id"],)).fetchall()
        claimed_now = 0
        for cl in rows:
            expired = cl["expires_at"] <= t
            give = 0
            if cl["stars"] <= available:
                give = cl["stars"]
            elif expired and available > 0:
                give = available
            if give > 0:
                amount = round(give * a["reward"], 6)
                c.execute("UPDATE users SET balance=balance+? WHERE id=?", (amount, cl["user_id"]))
                c.execute("INSERT INTO transactions(user_id,amount,kind,ref,created_at) VALUES(?,?,?,?,?)",
                          (cl["user_id"], amount, "star_earning", f"{a['id']}:{give}", t))
                bonus = _apply_bonus(c, cl["user_id"], amount, f"star:{a['id']}")
                c.execute("UPDATE star_claims SET status='paid',paid_stars=?,paid_at=? WHERE id=?", (give, t, cl["id"]))
                available -= give
                claimed_now += give
                out["paid"].append({"user_id": cl["user_id"], "stars": give, "amount": amount, "bonus": bonus,
                                    "asked": cl["stars"], "ad_id": a["id"]})
                if give < cl["stars"]:        # کمتر از ادعا دیده شد؛ بقیهٔ ظرفیت آزاد می‌شود
                    pass
            elif expired:
                c.execute("UPDATE star_claims SET status='expired' WHERE id=?", (cl["id"],))
                out["expired"].append({"user_id": cl["user_id"], "ad_id": a["id"], "stars": cl["stars"]})
            else:
                break          # اول‌نفرِ صف هنوز منتظر است؛ نفر بعد جلو نمی‌افتد
        # منقضی‌شده‌های پشت صف (وقتی نفر اول هنوز منتظر است اما اینها مهلتشان تمام شده)
        for cl in c.execute("SELECT * FROM star_claims WHERE ad_id=? AND status='pending' AND expires_at<=? ORDER BY id", (a["id"], t)).fetchall():
            c.execute("UPDATE star_claims SET status='expired' WHERE id=?", (cl["id"],))
            out["expired"].append({"user_id": cl["user_id"], "ad_id": a["id"], "stars": cl["stars"]})
        if claimed_now:
            c.execute("UPDATE star_ads SET claimed=claimed+? WHERE id=?", (claimed_now, a["id"]))
            out["done"] = _star_close_if_done(c, a)
    return out


def star_seen(chat_id, message_id, paid_total):
    """شمارندهٔ استارزِ یک پست به‌روز شد (از update تلگرام). آگهی‌های باز آن پست را برمی‌گرداند و شمارنده فقط بالا می‌رود."""
    ids = []
    with conn() as c:
        c.execute("BEGIN IMMEDIATE")
        for a in c.execute("SELECT id,paid_seen FROM star_ads WHERE chat_id=? AND message_id=? AND status='open'",
                           (str(chat_id), int(message_id))).fetchall():
            if int(paid_total) > int(a["paid_seen"]):
                c.execute("UPDATE star_ads SET paid_seen=?,seen_at=? WHERE id=?", (int(paid_total), now(), a["id"]))
            ids.append(a["id"])
    return ids


def star_active_ad_ids():
    """آگهی‌های باز که ثبت‌نام در صف دارند (برای حلقهٔ تسویه)."""
    with conn() as c:
        return [r[0] for r in c.execute("SELECT DISTINCT ad_id FROM star_claims WHERE status='pending'").fetchall()]


def star_close(aid, status="cancelled", reason="", refund_allowed=True):
    """آگهی استارز را می‌بندد و استارزِ ناگرفته × پاداش را به صاحب برمی‌گرداند (ثبت‌نام‌های در انتظار منقضی می‌شوند)."""
    with conn() as c:
        c.execute("BEGIN IMMEDIATE")
        a = c.execute("SELECT * FROM star_ads WHERE id=? AND status='open'", (int(aid),)).fetchone()
        if not a:
            return None
        remaining = a["stars"] - a["claimed"]
        refund = round(remaining * a["reward"], 6)
        burned = 0.0
        if not refund_allowed and refund > 0:
            burned, refund = refund, 0.0
        c.execute("UPDATE star_ads SET status=?,closed_at=?,close_reason=? WHERE id=?", (status, now(), reason, a["id"]))
        pend = [dict(r) for r in c.execute("SELECT user_id FROM star_claims WHERE ad_id=? AND status='pending'", (a["id"],)).fetchall()]
        c.execute("UPDATE star_claims SET status='expired' WHERE ad_id=? AND status='pending'", (a["id"],))
        if burned > EPS:
            c.execute("INSERT INTO transactions(user_id,amount,kind,ref,created_at) VALUES(?,?,?,?,?)",
                      (a["owner_id"], 0, "star_ad_burn", f"{a['id']}:{burned}", now()))
        if refund > EPS:
            c.execute("UPDATE users SET balance=balance+? WHERE id=?", (refund, a["owner_id"]))
            c.execute("INSERT INTO transactions(user_id,amount,kind,ref,created_at) VALUES(?,?,?,?,?)",
                      (a["owner_id"], refund, "star_ad_refund", str(a["id"]), now()))
        return {"ad": a, "refund": refund, "burned": burned, "pending_users": [p["user_id"] for p in pend]}


def star_expired_ads():
    with conn() as c:
        return c.execute("SELECT * FROM star_ads WHERE status='open' AND expires_at!='' AND expires_at<=?", (now(),)).fetchall()


def star_ads_of_chat(chat_id):
    with conn() as c:
        return c.execute("SELECT * FROM star_ads WHERE chat_id=? AND status='open'", (str(chat_id),)).fetchall()


# ───────────────────────── روزانه ─────────────────────────
def daily_claimed_today(uid):
    day = datetime.now(ZoneInfo("Asia/Tehran")).date().isoformat()
    with conn() as c:
        return c.execute("SELECT 1 FROM daily_claims WHERE user_id=? AND claim_date=?", (int(uid), day)).fetchone() is not None


# ───────────────────────── پاداش زیرمجموعه بر اساس گیفت/NFT/لول ─────────────────────────
# kind: nft = تعداد گیفت NFT (یونیک) | gift = تعداد کل گیفت‌های پروفایل | level = لول تلگرامی (امتیاز ستاره‌ای)
RULE_KINDS = {"nft": "🖼 گیفت NFT", "gift": "🎁 گیفت معمولی", "level": "🏅 لول تلگرام"}


def ref_rules(kind=None):
    with conn() as c:
        if kind:
            return c.execute("SELECT * FROM ref_rules WHERE kind=? ORDER BY lo,hi,id", (kind,)).fetchall()
        return c.execute("SELECT * FROM ref_rules ORDER BY kind,lo,hi,id").fetchall()


def ref_rule_add(kind, lo, hi, reward):
    if kind not in RULE_KINDS:
        return None
    with conn() as c:
        return c.execute("INSERT INTO ref_rules(kind,lo,hi,reward,created_at) VALUES(?,?,?,?,?)",
                         (kind, int(lo), int(hi), float(reward), now())).lastrowid


def ref_rule_del(rid):
    with conn() as c:
        return c.execute("DELETE FROM ref_rules WHERE id=?", (int(rid),)).rowcount


def rule_range_txt(r):
    lo, hi = int(r["lo"]), int(r["hi"])
    if r["kind"] == "level":
        return f"لول {lo}" if hi == lo else (f"لول {lo} به بالا" if hi <= 0 else f"لول {lo} تا {hi}")
    return f"{lo}+" if hi <= 0 else (f"{lo}" if hi == lo else f"{lo} تا {hi}")


def match_rules(traits):
    """traits = {'nft':int|None,'gift':int|None,'level':int|None}. در هر دسته بهترین قانونِ منطبق (بیشترین پاداش) برنده است؛
    دسته‌ها با هم جمع می‌شوند. خروجی: [(rule_row, reward), ...]"""
    out = []
    for kind in RULE_KINDS:
        v = traits.get(kind)
        if v is None:
            continue
        best = None
        for r in ref_rules(kind):
            lo, hi = int(r["lo"]), int(r["hi"])
            if v >= lo and (hi <= 0 or v <= hi) and (best is None or r["reward"] > best["reward"]):
                best = r
        if best is not None and best["reward"] > 0:
            out.append((best, float(best["reward"])))
    return out


def ref_rules_hint():
    """یک خط کوتاه برای هاب: اگر قانون فعال است به کاربر می‌گوید دوستِ دارای گیفت/لول پاداش بیشتری دارد."""
    if not flag("ref_traits_enabled") or not ref_rules():
        return ""
    return "🎁 اگر دوستتان گیفت (NFT یا معمولی) یا لول تلگرامی بالا داشته باشد پاداش ویژه هم می‌گیرید (جزئیات در «دعوت دوستان»)."


def ref_rules_text():
    rows = ref_rules()
    if not rows:
        return ""
    lines = []
    for kind in RULE_KINDS:
        rs = [r for r in rows if r["kind"] == kind]
        if rs:
            lines.append(f"<b>{RULE_KINDS[kind]}</b>")
            lines += [f"├ {rule_range_txt(r)} ← <b>{float(r['reward']):g}🦄</b>" for r in rs]
    return "\n".join(lines)


def traits_pending(limit=20, retry_minutes=30, since=""):
    """دعوت‌شده‌هایی که پاداش پایه‌شان داده شده ولی پاداش گیفت/لولشان هنوز بررسی نشده (فقط کسانی که بعد از روشن شدن قابلیت آمده‌اند)."""
    from datetime import timedelta
    cutoff = (datetime.now(timezone.utc) - timedelta(minutes=retry_minutes)).isoformat(timespec="seconds")
    with conn() as c:
        return c.execute("SELECT id,username,referred_by FROM users WHERE referral_paid=1 AND COALESCE(traits_paid,0)=0 "
                         "AND referred_by IS NOT NULL AND first_seen>=? AND (traits_try_at='' OR traits_try_at<=?) ORDER BY id LIMIT ?",
                         (since or "", cutoff, int(limit))).fetchall()


def traits_tries(uid):
    import json as _json
    with conn() as c:
        r = c.execute("SELECT traits_json FROM users WHERE id=?", (int(uid),)).fetchone()
    try:
        return int((_json.loads(r["traits_json"] or "{}") or {}).get("tries", 0)) if r else 0
    except Exception:
        return 0


def traits_touch(uid):
    """یک تلاش ناموفق (اطلاعات کامل نبود) را ثبت می‌کند و تعداد تلاش‌ها را می‌دهد."""
    import json as _json
    n = traits_tries(uid) + 1
    with conn() as c:
        c.execute("UPDATE users SET traits_try_at=?,traits_json=? WHERE id=? AND COALESCE(traits_paid,0)=0",
                  (now(), _json.dumps({"tries": n}), int(uid)))
    return n


def pay_traits(uid, traits):
    """پاداش‌های گیفت/NFT/لول دعوت‌شده را فقط یک‌بار به دعوت‌کننده می‌دهد. خروجی: None | (referrer, total, [(rule, reward)], level_bonus)."""
    import json as _json
    matches = match_rules(traits)
    with conn() as c:
        c.execute("BEGIN IMMEDIATE")
        u = c.execute("SELECT referred_by FROM users WHERE id=?", (int(uid),)).fetchone()
        if not u or not u["referred_by"]:
            return None
        if c.execute("UPDATE users SET traits_paid=1,traits_json=?,traits_try_at=? WHERE id=? AND COALESCE(traits_paid,0)=0",
                     (_json.dumps(traits), now(), int(uid))).rowcount != 1:
            return None
        ref = u["referred_by"]
        if not matches or not c.execute("SELECT 1 FROM users WHERE id=?", (ref,)).fetchone():
            return (ref, 0.0, [], 0.0)
        total = 0.0
        bonus = 0.0
        for rule, reward in matches:
            c.execute("UPDATE users SET balance=balance+? WHERE id=?", (reward, ref))
            c.execute("INSERT INTO transactions(user_id,amount,kind,ref,created_at) VALUES(?,?,?,?,?)",
                      (ref, reward, "referral_traits", f"{uid}:{rule['kind']}", now()))
            bonus += _apply_bonus(c, ref, reward, f"traits:{uid}:{rule['kind']}")
            total += reward
        return (ref, round(total, 6), matches, round(bonus, 6))


# ───────────────────────── دونیت استارز با اکانت (تشخیص «چه کسی») ─────────────────────────
def star_claim_set_base(aid, uid, base):
    with conn() as c:
        c.execute("UPDATE star_claims SET base=? WHERE ad_id=? AND user_id=?", (int(base), int(aid), int(uid)))


def star_claim_pay_user(aid, uid, donated):
    """بعد از دیدن تعداد استارزِ این کاربر روی پست (donated = تعداد فعلی − تعداد هنگام ثبت‌نام).
    فقط یک‌بار و حداکثر به اندازهٔ ثبت‌نام او می‌پردازد؛ دکمه را هرچقدر بزند بیشتر نمی‌دهد.
    خروجی: dict(code=paid|none|no_claim|already|closed, give, amount, bonus, done)"""
    with conn() as c:
        c.execute("BEGIN IMMEDIATE")
        a = c.execute("SELECT * FROM star_ads WHERE id=?", (int(aid),)).fetchone()
        cl = c.execute("SELECT * FROM star_claims WHERE ad_id=? AND user_id=?", (int(aid), int(uid))).fetchone()
        if not a or not cl:
            return {"code": "no_claim"}
        if cl["status"] == "paid":
            return {"code": "already", "paid_stars": cl["paid_stars"]}
        if a["status"] != "open":
            return {"code": "closed"}
        give = min(int(donated), int(cl["stars"]), int(a["stars"]) - int(a["claimed"]))
        if give <= 0:
            return {"code": "none"}
        t = now()
        amount = round(give * a["reward"], 6)
        c.execute("UPDATE users SET balance=balance+? WHERE id=?", (amount, int(uid)))
        c.execute("INSERT INTO transactions(user_id,amount,kind,ref,created_at) VALUES(?,?,?,?,?)",
                  (int(uid), amount, "star_earning", f"{a['id']}:{give}", t))
        bonus = _apply_bonus(c, int(uid), amount, f"star:{a['id']}")
        c.execute("UPDATE star_claims SET status='paid',paid_stars=?,paid_at=? WHERE id=?", (give, t, cl["id"]))
        c.execute("UPDATE star_ads SET claimed=claimed+? WHERE id=?", (give, a["id"]))
        done = _star_close_if_done(c, a)
        return {"code": "paid", "give": give, "amount": amount, "bonus": bonus, "done": done, "ad": a}


def star_check_pay(aid, uid, donated):
    """بدون ثبت‌نام قبلی: اگر کاربر روی پست استارز داده باشد، یک‌بار و حداکثر به اندازهٔ ظرفیت باقی‌مانده پاداش می‌گیرد."""
    uid = int(uid)
    with conn() as c:
        c.execute("BEGIN IMMEDIATE")
        a = c.execute("SELECT * FROM star_ads WHERE id=?", (int(aid),)).fetchone()
        if not a:
            return {"code": "no_ad"}
        if a["owner_id"] == uid:
            return {"code": "own"}
        cl = c.execute("SELECT * FROM star_claims WHERE ad_id=? AND user_id=?", (a["id"], uid)).fetchone()
        if cl and cl["status"] == "paid":
            return {"code": "already", "paid_stars": cl["paid_stars"]}
        if a["status"] != "open":
            return {"code": "closed"}
        give = min(int(donated), int(a["stars"]) - int(a["claimed"]))
        if give <= 0:
            return {"code": "none"}
        t = now()
        amount = round(give * a["reward"], 6)
        c.execute("UPDATE users SET balance=balance+? WHERE id=?", (amount, uid))
        c.execute("INSERT INTO transactions(user_id,amount,kind,ref,created_at) VALUES(?,?,?,?,?)",
                  (uid, amount, "star_earning", f"{a['id']}:{give}", t))
        bonus = _apply_bonus(c, uid, amount, f"star:{a['id']}")
        if cl:
            c.execute("UPDATE star_claims SET stars=?,paid_stars=?,status='paid',paid_at=? WHERE id=?", (give, give, t, cl["id"]))
        else:
            c.execute("INSERT INTO star_claims(ad_id,user_id,stars,paid_stars,status,created_at,expires_at,paid_at) VALUES(?,?,?,?,'paid',?,?,?)",
                      (a["id"], uid, give, give, t, t, t))
        c.execute("UPDATE star_ads SET claimed=claimed+? WHERE id=?", (give, a["id"]))
        done = _star_close_if_done(c, a)
        return {"code": "paid", "give": give, "amount": amount, "bonus": bonus, "done": done, "ad": a}


# ───────────────────────── آمار تکمیلی ─────────────────────────
def extra_stats():
    with conn() as c:
        one = lambda q: c.execute(q).fetchone()[0] or 0
        return {
            "premium_users": one("SELECT COUNT(*) FROM users WHERE is_premium=1"),
            "star_open": one("SELECT COUNT(*) FROM star_ads WHERE status='open'"),
            "star_paid": one("SELECT COALESCE(SUM(amount),0) FROM transactions WHERE kind='star_earning'"),
            "rx_orders": one("SELECT COUNT(*) FROM reaction_orders"),
            "level_gifts": one("SELECT COALESCE(SUM(amount),0) FROM transactions WHERE kind='level_gift'"),
            "level_bonus": one("SELECT COALESCE(SUM(amount),0) FROM transactions WHERE kind='level_bonus'"),
            "top_level": one("SELECT COALESCE(MAX(level),1) FROM users"),
        }


def level_distribution():
    with conn() as c:
        return [(r["level"], r["n"]) for r in c.execute("SELECT level, COUNT(*) n FROM users GROUP BY level ORDER BY level").fetchall()]


# ───────────────────────── ممبر فیک (پنل SMM) ─────────────────────────
def fake_create(uid, link, title, qty, price):
    """هزینه را اتمیک کم می‌کند و سفارش می‌سازد. موجودی کم → None."""
    price = round(float(price), 6)
    with conn() as c:
        c.execute("BEGIN IMMEDIATE")
        if c.execute("UPDATE users SET balance=balance-? WHERE id=? AND balance>=?", (price, uid, price - EPS)).rowcount != 1:
            return None
        cur = c.execute("INSERT INTO fake_orders(user_id,link,title,quantity,charged,status,created_at,updated_at) VALUES(?,?,?,?,?,'queued',?,?)",
                        (uid, link, title, int(qty), price, now(), now()))
        fid = cur.lastrowid
        c.execute("INSERT INTO transactions(user_id,amount,kind,ref,created_at) VALUES(?,?,?,?,?)", (uid, -price, "fake_hold", str(fid), now()))
        return fid


def fake_get(fid):
    with conn() as c:
        return c.execute("SELECT * FROM fake_orders WHERE id=?", (int(fid),)).fetchone()


def fake_mark(fid, status, provider_order=None, note=None):
    with conn() as c:
        c.execute("UPDATE fake_orders SET status=?,provider_order=COALESCE(?,provider_order),note=COALESCE(?,note),updated_at=? WHERE id=?",
                  (status, provider_order, note, now(), int(fid)))


def fake_active(limit=100):
    with conn() as c:
        return c.execute("SELECT * FROM fake_orders WHERE status='submitted' AND provider_order!='' ORDER BY id LIMIT ?", (int(limit),)).fetchall()


def fake_user_orders(uid, limit=10):
    with conn() as c:
        return c.execute("SELECT * FROM fake_orders WHERE user_id=? ORDER BY id DESC LIMIT ?", (uid, int(limit))).fetchall()


def fake_settle(fid, final_status, remaining_fraction, note=""):
    """سفارش را می‌بندد و سهم تحویل‌نشده را برمی‌گرداند؛ فقط یک‌بار (idempotent). خروجی: refund یا None اگر قبلاً بسته شده."""
    frac = min(1.0, max(0.0, float(remaining_fraction)))
    with conn() as c:
        c.execute("BEGIN IMMEDIATE")
        o = c.execute("SELECT * FROM fake_orders WHERE id=? AND status IN ('queued','submitted','review')", (int(fid),)).fetchone()
        if not o:
            return None
        refund = round(float(o["charged"]) * frac, 6)
        if refund > EPS:
            c.execute("UPDATE users SET balance=balance+? WHERE id=?", (refund, o["user_id"]))
            c.execute("INSERT INTO transactions(user_id,amount,kind,ref,created_at) VALUES(?,?,?,?,?)", (o["user_id"], refund, "fake_refund", str(fid), now()))
        c.execute("UPDATE fake_orders SET status=?,refunded=?,note=?,updated_at=? WHERE id=?", (final_status, refund, note[:300], now(), int(fid)))
        return refund
