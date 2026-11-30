"""SQLite layer. Compatible with the databases of v3-v6 (tables are only created if missing,
columns are only added, nothing is dropped)."""
import os, sqlite3, threading, time
import secrets as _secrets
import time as _time
from contextlib import contextmanager
from datetime import datetime, timezone, timedelta

DB_PATH = os.environ.get("DB_PATH", "self_bot.db")
_LOCK = threading.RLock()


def now_iso():
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


_CONN = None
_DEPTH = 0


def _open():
    conn = sqlite3.connect(DB_PATH, timeout=30, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA synchronous=NORMAL")          # در WAL امن است؛ fsync بسیار کمتر
    conn.execute("PRAGMA busy_timeout=30000")
    conn.execute("PRAGMA foreign_keys=ON")
    conn.execute("PRAGMA cache_size=-1024")            # حداکثر ~1MB کش
    conn.execute("PRAGMA journal_size_limit=1048576")  # فایل WAL بعد از چک‌پوینت بزرگ نماند
    return conn


@contextmanager
def db():
    """یک اتصال مشترک (به‌جای ساخت/بستن اتصال در هر فراخوانی). همهٔ دسترسی‌ها زیر _LOCK سریال است."""
    global _CONN, _DEPTH
    with _LOCK:
        if _CONN is None:
            _CONN = _open()
        _DEPTH += 1
        try:
            yield _CONN
            if _DEPTH == 1:
                _CONN.commit()
        except BaseException:
            if _DEPTH == 1:
                try:
                    _CONN.rollback()
                except Exception:
                    pass
            raise
        finally:
            _DEPTH -= 1


def _col(c, table, col, ddl):
    cols = {r[1] for r in c.execute(f"PRAGMA table_info({table})").fetchall()}
    if col not in cols:
        c.execute(f"ALTER TABLE {table} ADD COLUMN {col} {ddl}")


def init_db():
    with db() as c:
        c.executescript("""
        CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS accounts(
            id INTEGER PRIMARY KEY AUTOINCREMENT, phone TEXT UNIQUE NOT NULL, user_id INTEGER UNIQUE,
            username TEXT, first_name TEXT, last_name TEXT, session_name TEXT UNIQUE NOT NULL,
            enabled INTEGER NOT NULL DEFAULT 1, connected INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL, last_seen TEXT, last_error TEXT);
        CREATE TABLE IF NOT EXISTS subscriptions(
            id INTEGER PRIMARY KEY AUTOINCREMENT, account_id INTEGER NOT NULL UNIQUE,
            start_date TEXT NOT NULL, expire_date TEXT NOT NULL,
            plan_name TEXT NOT NULL DEFAULT 'Custom', status TEXT NOT NULL DEFAULT 'active');
        CREATE TABLE IF NOT EXISTS account_stats(
            account_id INTEGER PRIMARY KEY, messages_processed INTEGER NOT NULL DEFAULT 0,
            responses_sent INTEGER NOT NULL DEFAULT 0, users_interacted INTEGER NOT NULL DEFAULT 0,
            errors_count INTEGER NOT NULL DEFAULT 0, total_uptime_seconds INTEGER NOT NULL DEFAULT 0,
            last_activity TEXT, started_at TEXT, version TEXT NOT NULL DEFAULT 'XL-7.0');
        CREATE TABLE IF NOT EXISTS interaction_users(
            account_id INTEGER NOT NULL, user_id INTEGER NOT NULL, first_seen TEXT NOT NULL,
            last_seen TEXT NOT NULL, PRIMARY KEY(account_id,user_id));
        CREATE TABLE IF NOT EXISTS error_log(id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT NOT NULL,
            account_id INTEGER, source TEXT, error TEXT);
        CREATE TABLE IF NOT EXISTS activity_log(id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT NOT NULL,
            account_id INTEGER, event TEXT, detail TEXT);
        CREATE TABLE IF NOT EXISTS self_reply_rules(
            id INTEGER PRIMARY KEY AUTOINCREMENT, account_id INTEGER NOT NULL, trigger_text TEXT NOT NULL,
            response_text TEXT NOT NULL, location_type TEXT NOT NULL DEFAULT 'all', location_chat_id INTEGER,
            mode TEXT NOT NULL DEFAULT 'exact', enabled INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS bot_config(key TEXT PRIMARY KEY, value TEXT NOT NULL DEFAULT '');
        CREATE TABLE IF NOT EXISTS bot_admins(
            user_id INTEGER PRIMARY KEY, role TEXT NOT NULL DEFAULT 'admin',
            permissions_json TEXT NOT NULL DEFAULT '[]', created_at INTEGER NOT NULL, created_by INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS account_relationships(
            account_id INTEGER NOT NULL, target_user_id INTEGER NOT NULL,
            relation TEXT NOT NULL CHECK(relation IN ('love','enemy','friend')),
            target_gender TEXT NOT NULL DEFAULT 'unknown', created_at INTEGER NOT NULL,
            PRIMARY KEY(account_id,target_user_id,relation));
        CREATE TABLE IF NOT EXISTS account_reactions(
            account_id INTEGER NOT NULL, target_user_id INTEGER NOT NULL, reaction TEXT NOT NULL,
            created_at INTEGER NOT NULL, PRIMARY KEY(account_id,target_user_id));
        CREATE TABLE IF NOT EXISTS self_cfg(
            account_id INTEGER PRIMARY KEY, clock_enabled INTEGER NOT NULL DEFAULT 0,
            clock_font TEXT NOT NULL DEFAULT 'bold', clock_seconds INTEGER NOT NULL DEFAULT 0,
            custom_prefix TEXT NOT NULL DEFAULT '', base_name TEXT NOT NULL DEFAULT '');
        CREATE TABLE IF NOT EXISTS jobs(
            id INTEGER PRIMARY KEY AUTOINCREMENT, account_id INTEGER NOT NULL, kind TEXT NOT NULL,
            name TEXT NOT NULL DEFAULT '', text TEXT NOT NULL DEFAULT '',
            src_chat INTEGER, src_msg INTEGER, source_chat INTEGER,
            target_mode TEXT NOT NULL DEFAULT 'selected', interval_min INTEGER NOT NULL DEFAULT 60,
            enabled INTEGER NOT NULL DEFAULT 0, last_run INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS job_targets(
            job_id INTEGER NOT NULL, chat_id INTEGER NOT NULL, title TEXT NOT NULL DEFAULT '',
            PRIMARY KEY(job_id,chat_id));
        CREATE TABLE IF NOT EXISTS gift_cfg(
            account_id INTEGER PRIMARY KEY, auto_buy INTEGER NOT NULL DEFAULT 0, dry_run INTEGER NOT NULL DEFAULT 1,
            interval_sec INTEGER NOT NULL DEFAULT 5, max_per_run INTEGER NOT NULL DEFAULT 1,
            budget INTEGER NOT NULL DEFAULT 0, budget_since INTEGER NOT NULL DEFAULT 0);
        CREATE TABLE IF NOT EXISTS gift_rules(
            id INTEGER PRIMARY KEY AUTOINCREMENT, account_id INTEGER NOT NULL, name TEXT NOT NULL,
            min_price INTEGER NOT NULL DEFAULT 0, max_price INTEGER NOT NULL, enabled INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS gift_orders(
            id INTEGER PRIMARY KEY AUTOINCREMENT, account_id INTEGER NOT NULL, names TEXT NOT NULL,
            min_price INTEGER NOT NULL DEFAULT 0, max_price INTEGER NOT NULL, qty INTEGER NOT NULL DEFAULT 1,
            bought INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'active',
            created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL);
        CREATE INDEX IF NOT EXISTS idx_gift_orders ON gift_orders(account_id,status);
        CREATE TABLE IF NOT EXISTS gift_log(
            id INTEGER PRIMARY KEY AUTOINCREMENT, account_id INTEGER NOT NULL, ts INTEGER NOT NULL,
            status TEXT NOT NULL, title TEXT, slug TEXT, num INTEGER, price INTEGER, detail TEXT);
        CREATE INDEX IF NOT EXISTS idx_gift_log ON gift_log(account_id,id);
        CREATE INDEX IF NOT EXISTS idx_rules_acc ON self_reply_rules(account_id);
        CREATE INDEX IF NOT EXISTS idx_jobs_acc ON jobs(account_id,kind);
        CREATE INDEX IF NOT EXISTS idx_act ON activity_log(account_id,id);
        CREATE INDEX IF NOT EXISTS idx_err ON error_log(account_id,id);
        """)
        _col(c, "jobs", "last_msg", "INTEGER NOT NULL DEFAULT 0")
        _col(c, "self_cfg", "public_enabled", "INTEGER NOT NULL DEFAULT 0")
        _col(c, "accounts", "tier", "TEXT NOT NULL DEFAULT 'vip'")      # existing accounts keep every feature; new ones start 'normal'
        _col(c, "gift_cfg", "gap_ms", "INTEGER NOT NULL DEFAULT 200")
        if c.execute("SELECT 1 FROM bot_config WHERE key='gift_gap_v4'").fetchone() is None:
            c.execute("UPDATE gift_cfg SET gap_ms=200 WHERE gap_ms=400")        # new default speed (one-time)
            c.execute("INSERT OR REPLACE INTO bot_config(key,value) VALUES('gift_gap_v4','1')")
        if c.execute("SELECT 1 FROM bot_config WHERE key='gift_gap_v5'").fetchone() is None:
            c.execute("UPDATE gift_cfg SET gap_ms=100 WHERE gap_ms>100")             # faster default (one-time)
            c.execute("INSERT OR REPLACE INTO bot_config(key,value) VALUES('gift_gap_v5','1')")
        _col(c, "self_cfg", "clock_mode", "TEXT NOT NULL DEFAULT 'clock'")     # clock | dot (🟢 آنلاین / ⚫ آفلاین)
        _col(c, "accounts", "blocked", "INTEGER NOT NULL DEFAULT 0")
        _col(c, "accounts", "added_by", "INTEGER")
        _col(c, "account_relationships", "target_name", "TEXT NOT NULL DEFAULT ''")
        _col(c, "account_reactions", "target_name", "TEXT NOT NULL DEFAULT ''")
        c.execute("""CREATE TABLE IF NOT EXISTS group_welcome(
            account_id INTEGER NOT NULL, chat_id INTEGER NOT NULL, enabled INTEGER NOT NULL DEFAULT 1,
            text TEXT NOT NULL DEFAULT '', PRIMARY KEY(account_id, chat_id))""")
        _col(c, "group_welcome", "title", "TEXT NOT NULL DEFAULT ''")
        c.execute("""CREATE TABLE IF NOT EXISTS pv_gate(
            account_id INTEGER PRIMARY KEY, enabled INTEGER NOT NULL DEFAULT 0, chat_id INTEGER NOT NULL DEFAULT 0,
            title TEXT NOT NULL DEFAULT '', link TEXT NOT NULL DEFAULT '')""")
        c.execute("""CREATE TABLE IF NOT EXISTS pv_gate_exempt(
            account_id INTEGER NOT NULL, user_id INTEGER NOT NULL, PRIMARY KEY(account_id, user_id))""")
        c.execute("""CREATE TABLE IF NOT EXISTS ar_usage(
            account_id INTEGER PRIMARY KEY, win_start INTEGER NOT NULL DEFAULT 0, cnt INTEGER NOT NULL DEFAULT 0,
            notified INTEGER NOT NULL DEFAULT 0)""")
        c.execute("""CREATE TABLE IF NOT EXISTS plan_lbl_state(
            account_id INTEGER PRIMARY KEY, orig_last TEXT NOT NULL DEFAULT '', applied TEXT NOT NULL DEFAULT '')""")
        for r in c.execute("SELECT id FROM accounts").fetchall():
            c.execute("INSERT OR IGNORE INTO account_stats(account_id) VALUES(?)", (r[0],))
            c.execute("INSERT OR IGNORE INTO self_cfg(account_id) VALUES(?)", (r[0],))
            c.execute("INSERT OR IGNORE INTO subscriptions(account_id,start_date,expire_date,plan_name,status)"
                      " VALUES(?,?,?,?,?)", (r[0], now_iso(), now_iso(), "None", "expired"))


# ---------------- config / admins ----------------
def get_config(key, default=""):
    if key == "gift_scout_enabled" and os.environ.get("BOT_TIER", "pro") == "normal":
        return "0"                      # اسکات گیفت در نسخهٔ برنز نیست
    with db() as c:
        r = c.execute("SELECT value FROM bot_config WHERE key=?", (key,)).fetchone()
    return r[0] if r else default


def set_config(key, value):
    with db() as c:
        c.execute("INSERT OR REPLACE INTO bot_config(key,value) VALUES(?,?)", (key, str(value)))


def list_admins():
    with db() as c:
        return [r[0] for r in c.execute("SELECT user_id FROM bot_admins ORDER BY created_at").fetchall()]


def add_admin(uid, by):
    with db() as c:
        c.execute("INSERT OR IGNORE INTO bot_admins(user_id,role,created_at,created_by) VALUES(?,?,?,?)",
                  (int(uid), "admin", int(time.time()), int(by)))


def remove_admin(uid):
    with db() as c:
        c.execute("DELETE FROM bot_admins WHERE user_id=?", (int(uid),))


# ---------------- accounts ----------------
def _d(r):
    return dict(r) if r else None


def list_accounts():
    with db() as c:
        return [dict(r) for r in c.execute("SELECT * FROM accounts ORDER BY id").fetchall()]


def get_account(aid):
    with db() as c:
        return _d(c.execute("SELECT * FROM accounts WHERE id=?", (aid,)).fetchone())


# ───────── پلن‌ها: normal < pro < promax < vip ─────────
TIERS = ("normal", "pro", "promax", "vip")
TIER_CODE = {"normal": "n", "pro": "p", "promax": "m", "vip": "v"}      # پیشوند کلید قیمت: price:<code>:<days>
TIER_TITLE = {"normal": "Normal", "pro": "Pro", "promax": "Pro Max", "vip": "⭐ VIP"}
TIER_FA = {"normal": "معمولی", "pro": "پرو", "promax": "پرو مکس", "vip": "VIP"}
PLAN_DAYS = (1, 3, 7, 15, 30, 90)
# هر ویژگی از چه پلنی به بالا باز است
FEATURE_MIN = {"analysis": "pro", "pvgate": "pro", "sender": "promax", "tabchi": "promax", "scan": "vip", "gift": "vip"}
FEATURE_FA = {"analysis": "سندر و آنالیز (آنالیز گروه)", "pvgate": "جوین اجباری پیوی", "sender": "سندر (ارسال/فوروارد بنر و پیام)",
              "tabchi": "تبچی (تبلیغات و فوروارد کانال)", "scan": "تشخیص کاربران Premium و Gift‌دار + ارسال به آن‌ها", "gift": "خرید خودکار گیفت"}
# سقف پاسخ خودکار در هر ساعت (None = نامحدود)
AR_LIMITS = {"normal": 30, "pro": 50, "promax": 200, "vip": None}
_TIER_CACHE = {}


def norm_tier(t):
    t = str(t or "").lower().replace(" ", "").replace("_", "").replace("-", "")
    return t if t in TIERS else ("promax" if t == "promax" else "normal")


def tier_of(aid):
    hit = _TIER_CACHE.get(aid)
    if hit and time.time() - hit[0] < 10:
        return hit[1]
    with db() as c:
        r = c.execute("SELECT tier FROM accounts WHERE id=?", (aid,)).fetchone()
    t = norm_tier(r[0]) if r else "normal"
    _TIER_CACHE[aid] = (time.time(), t)
    return t


def tier_rank(t):
    return TIERS.index(norm_tier(t))


def can(aid, feature):
    """آیا پلن این حساب ویژگی را باز کرده؟  analysis ≥ Pro · tabchi ≥ Pro Max · gift = VIP."""
    need = FEATURE_MIN.get(feature)
    return need is None or tier_rank(tier_of(aid)) >= tier_rank(need)


def is_vip(aid):
    """VIP = همه‌چیز + خرید گیفت (برای سازگاری با کدهای قدیمی)."""
    return tier_of(aid) == "vip"


def vip_allowed():
    """پلن VIP فقط در سلف‌سازِ «طلایی» (BOT_TIER=pro) مجاز است."""
    return os.environ.get("BOT_TIER", "pro") == "pro"


def set_tier(aid, tier):
    tier = norm_tier(tier)
    if tier == "vip" and not vip_allowed():
        tier = "promax"
    with db() as c:
        c.execute("UPDATE accounts SET tier=? WHERE id=?", (tier, aid))
    _TIER_CACHE.pop(aid, None)


def get_account_by_user(uid):
    with db() as c:
        return _d(c.execute("SELECT * FROM accounts WHERE user_id=?", (int(uid),)).fetchone())


def get_account_by_phone(phone):
    with db() as c:
        return _d(c.execute("SELECT * FROM accounts WHERE phone=?", (phone,)).fetchone())


def add_account(phone, session_name, added_by=None):
    with db() as c:
        cur = c.execute("INSERT INTO accounts(phone,session_name,created_at,last_seen,added_by,enabled,tier)"
                        " VALUES(?,?,?,?,?,1,'normal')", (phone, session_name, now_iso(), now_iso(), added_by))
        aid = cur.lastrowid
        c.execute("INSERT OR IGNORE INTO account_stats(account_id) VALUES(?)", (aid,))
        c.execute("INSERT OR IGNORE INTO self_cfg(account_id) VALUES(?)", (aid,))
        c.execute("INSERT OR IGNORE INTO subscriptions(account_id,start_date,expire_date,plan_name,status)"
                  " VALUES(?,?,?,?,?)", (aid, now_iso(), now_iso(), "None", "expired"))
        return aid


_ACC_FIELDS = {"user_id", "username", "first_name", "last_name", "enabled", "connected",
               "last_seen", "last_error", "blocked", "added_by", "tier"}


def update_account(aid, **kw):
    pairs = [(k, v) for k, v in kw.items() if k in _ACC_FIELDS]
    if pairs:
        with db() as c:
            c.execute("UPDATE accounts SET " + ",".join(f"{k}=?" for k, _ in pairs) + " WHERE id=?",
                      [v for _, v in pairs] + [aid])


def set_welcome(aid, chat_id, text=None, enabled=None, title=None):
    """خوش‌آمد گروهی هر حساب (جدول افزایشی). text=None یعنی متن قبلی حفظ شود."""
    with db() as c:
        old = c.execute("SELECT text, enabled, title FROM group_welcome WHERE account_id=? AND chat_id=?", (aid, chat_id)).fetchone()
        new_text = text if text is not None else (old["text"] if old else "")
        new_en = int(enabled) if enabled is not None else (old["enabled"] if old else 1)
        new_title = (title if title is not None else (old["title"] if old else ""))[:60]
        c.execute("INSERT OR REPLACE INTO group_welcome(account_id,chat_id,enabled,text,title) VALUES(?,?,?,?,?)",
                  (aid, chat_id, new_en, new_text, new_title))


def get_welcome(aid, chat_id):
    with db() as c:
        r = c.execute("SELECT enabled, text FROM group_welcome WHERE account_id=? AND chat_id=?", (aid, chat_id)).fetchone()
        return {"enabled": bool(r["enabled"]), "text": r["text"]} if r else None


# ---------------- جوین اجباری پیوی (سلف) ----------------
def get_pvgate(aid):
    with db() as c:
        r = c.execute("SELECT enabled,chat_id,title,link FROM pv_gate WHERE account_id=?", (aid,)).fetchone()
    return {"enabled": bool(r["enabled"]), "chat_id": r["chat_id"], "title": r["title"], "link": r["link"]} if r else None


def set_pvgate(aid, **kw):
    ok = {"enabled", "chat_id", "title", "link"}
    pairs = [(k, v) for k, v in kw.items() if k in ok]
    if not pairs:
        return
    with db() as c:
        c.execute("INSERT OR IGNORE INTO pv_gate(account_id) VALUES(?)", (aid,))
        c.execute("UPDATE pv_gate SET " + ",".join(f"{k}=?" for k, _ in pairs) + " WHERE account_id=?", [v for _, v in pairs] + [aid])


def pvgate_exempt_ids(aid):
    with db() as c:
        return {r[0] for r in c.execute("SELECT user_id FROM pv_gate_exempt WHERE account_id=?", (aid,)).fetchall()}


def pvgate_exempt_add(aid, uid):
    with db() as c:
        c.execute("INSERT OR IGNORE INTO pv_gate_exempt(account_id,user_id) VALUES(?,?)", (aid, int(uid)))


def pvgate_exempt_clear(aid):
    with db() as c:
        c.execute("DELETE FROM pv_gate_exempt WHERE account_id=?", (aid,))


def delete_account(aid):
    with db() as c:
        for t in ("subscriptions", "account_stats", "interaction_users", "self_reply_rules",
                  "account_relationships", "account_reactions", "self_cfg", "gift_cfg", "gift_rules", "gift_log", "gift_orders", "group_welcome", "pv_gate", "pv_gate_exempt", "ar_usage", "plan_lbl_state"):
            c.execute(f"DELETE FROM {t} WHERE account_id=?", (aid,))
        c.execute("DELETE FROM job_targets WHERE job_id IN (SELECT id FROM jobs WHERE account_id=?)", (aid,))
        c.execute("DELETE FROM jobs WHERE account_id=?", (aid,))
        c.execute("DELETE FROM accounts WHERE id=?", (aid,))


# ---------------- subscription ----------------
def _parse(s):
    try:
        d = datetime.fromisoformat(str(s).replace("Z", "+00:00"))
        return d if d.tzinfo else d.replace(tzinfo=timezone.utc)
    except Exception:
        return datetime.now(timezone.utc)


def sub_info(aid):
    with db() as c:
        r = c.execute("SELECT * FROM subscriptions WHERE account_id=?", (aid,)).fetchone()
        if not r:
            return {"active": False, "days": 0, "left": 0, "start": None, "expire": None, "plan": "-"}
        exp = _parse(r["expire_date"])
        left = int((exp - datetime.now(timezone.utc)).total_seconds())
        active = left > 0
        st = "active" if active else "expired"
        if st != r["status"]:
            c.execute("UPDATE subscriptions SET status=? WHERE account_id=?", (st, aid))
    return {"active": active, "left": max(0, left), "days": max(0, left) // 86400 + (1 if left % 86400 and left > 0 else 0)
            if left > 0 else 0, "start": _parse(r["start_date"]), "expire": exp, "plan": r["plan_name"]}


def add_days(aid, days, plan=None):
    """Extend (days>0) or reduce (days<0). Extension starts from max(now, current expire)."""
    with db() as c:
        r = c.execute("SELECT * FROM subscriptions WHERE account_id=?", (aid,)).fetchone()
        now = datetime.now(timezone.utc)
        if r:
            exp, start = _parse(r["expire_date"]), r["start_date"]
            old_plan = r["plan_name"]
        else:
            exp, start, old_plan = now, now.isoformat(), "None"
        if days > 0:
            if exp < now:
                exp, start = now, now.replace(microsecond=0).isoformat()
            new = exp + timedelta(days=days)
        else:
            new = exp + timedelta(days=days)
        st = "active" if new > now else "expired"
        c.execute("""INSERT INTO subscriptions(account_id,start_date,expire_date,plan_name,status) VALUES(?,?,?,?,?)
                     ON CONFLICT(account_id) DO UPDATE SET start_date=excluded.start_date,
                     expire_date=excluded.expire_date, plan_name=excluded.plan_name, status=excluded.status""",
                  (aid, start, new.replace(microsecond=0).isoformat(), plan or old_plan, st))
    return sub_info(aid)


# ---------------- stats / logs ----------------
def flush_stats(aid, msgs, replies, users):
    now = now_iso()
    with db() as c:
        c.execute("INSERT OR IGNORE INTO account_stats(account_id) VALUES(?)", (aid,))
        c.execute("UPDATE account_stats SET messages_processed=messages_processed+?,"
                  " responses_sent=responses_sent+?, last_activity=? WHERE account_id=?", (msgs, replies, now, aid))
        for u in users:
            c.execute("INSERT OR IGNORE INTO interaction_users(account_id,user_id,first_seen,last_seen) VALUES(?,?,?,?)",
                      (aid, int(u), now, now))
            c.execute("UPDATE interaction_users SET last_seen=? WHERE account_id=? AND user_id=?", (now, aid, int(u)))
        c.execute("UPDATE account_stats SET users_interacted=(SELECT COUNT(*) FROM interaction_users WHERE account_id=?)"
                  " WHERE account_id=?", (aid, aid))


def get_stats(aid):
    with db() as c:
        r = c.execute("SELECT * FROM account_stats WHERE account_id=?", (aid,)).fetchone()
    return dict(r) if r else {}


def set_started(aid, on=True):
    with db() as c:
        c.execute("INSERT OR IGNORE INTO account_stats(account_id) VALUES(?)", (aid,))
        if on:
            c.execute("UPDATE account_stats SET started_at=? WHERE account_id=?", (now_iso(), aid))
        else:
            r = c.execute("SELECT started_at FROM account_stats WHERE account_id=?", (aid,)).fetchone()
            if r and r[0]:
                up = int((datetime.now(timezone.utc) - _parse(r[0])).total_seconds())
                c.execute("UPDATE account_stats SET total_uptime_seconds=total_uptime_seconds+?, started_at=NULL"
                          " WHERE account_id=?", (max(0, up), aid))


def log_error(source, exc, aid=None):
    try:
        with db() as c:
            c.execute("INSERT INTO error_log(created_at,account_id,source,error) VALUES(?,?,?,?)",
                      (now_iso(), aid, source, str(exc)[:2000]))
            if aid:
                c.execute("UPDATE account_stats SET errors_count=errors_count+1 WHERE account_id=?", (aid,))
            c.execute("DELETE FROM error_log WHERE id < (SELECT MAX(id)-2000 FROM error_log)")
    except Exception:
        pass


def log_activity(event, detail="", aid=None):
    try:
        with db() as c:
            c.execute("INSERT INTO activity_log(created_at,account_id,event,detail) VALUES(?,?,?,?)",
                      (now_iso(), aid, event, str(detail)[:500]))
            c.execute("DELETE FROM activity_log WHERE id < (SELECT MAX(id)-5000 FROM activity_log)")
    except Exception:
        pass


def recent_logs(aid=None, limit=25):
    with db() as c:
        q = "SELECT created_at,event,detail FROM activity_log" + (" WHERE account_id=?" if aid else "") + " ORDER BY id DESC LIMIT ?"
        return [tuple(r) for r in c.execute(q, ((aid, limit) if aid else (limit,))).fetchall()]


def recent_errors(aid=None, limit=15):
    with db() as c:
        q = "SELECT created_at,source,error FROM error_log" + (" WHERE account_id=?" if aid else "") + " ORDER BY id DESC LIMIT ?"
        return [tuple(r) for r in c.execute(q, ((aid, limit) if aid else (limit,))).fetchall()]


# ---------------- reply rules ----------------
def add_rule(aid, trig, resp, loc, loc_chat, mode):
    with db() as c:
        return c.execute("INSERT INTO self_reply_rules(account_id,trigger_text,response_text,location_type,"
                         "location_chat_id,mode,created_at) VALUES(?,?,?,?,?,?,?)",
                         (aid, trig, resp, loc, loc_chat, mode, now_iso())).lastrowid


def list_rules(aid):
    with db() as c:
        return [dict(r) for r in c.execute("SELECT * FROM self_reply_rules WHERE account_id=? AND enabled=1 ORDER BY id",
                                           (aid,)).fetchall()]


def del_rules_by_trigger(aid, trig):
    with db() as c:
        return c.execute("DELETE FROM self_reply_rules WHERE account_id=? AND trigger_text=?", (aid, trig)).rowcount


def del_rule(aid, rid):
    with db() as c:
        return c.execute("DELETE FROM self_reply_rules WHERE account_id=? AND id=?", (aid, rid)).rowcount


# ---------------- relations / reactions ----------------
def set_relation(aid, uid, rel, gender, name=""):
    with db() as c:
        c.execute("INSERT OR REPLACE INTO account_relationships(account_id,target_user_id,relation,target_gender,"
                  "created_at,target_name) VALUES(?,?,?,?,?,?)", (aid, uid, rel, gender, int(time.time()), name))


def del_relation(aid, uid, rel):
    with db() as c:
        return c.execute("DELETE FROM account_relationships WHERE account_id=? AND target_user_id=? AND relation=?",
                         (aid, uid, rel)).rowcount


def list_relations(aid, rel=None):
    with db() as c:
        q = "SELECT * FROM account_relationships WHERE account_id=?" + (" AND relation=?" if rel else "") + " ORDER BY created_at"
        return [dict(r) for r in c.execute(q, (aid, rel) if rel else (aid,)).fetchall()]


def set_reaction(aid, uid, emoji, name=""):
    with db() as c:
        c.execute("INSERT OR REPLACE INTO account_reactions(account_id,target_user_id,reaction,created_at,target_name)"
                  " VALUES(?,?,?,?,?)", (aid, uid, emoji, int(time.time()), name))


def del_reaction(aid, uid):
    with db() as c:
        return c.execute("DELETE FROM account_reactions WHERE account_id=? AND target_user_id=?", (aid, uid)).rowcount


def list_reactions(aid):
    with db() as c:
        return [dict(r) for r in c.execute("SELECT * FROM account_reactions WHERE account_id=?", (aid,)).fetchall()]


# ---------------- self cfg ----------------
def get_cfg(aid):
    with db() as c:
        c.execute("INSERT OR IGNORE INTO self_cfg(account_id) VALUES(?)", (aid,))
        return dict(c.execute("SELECT * FROM self_cfg WHERE account_id=?", (aid,)).fetchone())


def set_cfg(aid, **kw):
    ok = {"clock_enabled", "clock_font", "clock_seconds", "custom_prefix", "base_name", "public_enabled", "clock_mode"}
    pairs = [(k, v) for k, v in kw.items() if k in ok]
    if pairs:
        with db() as c:
            c.execute("INSERT OR IGNORE INTO self_cfg(account_id) VALUES(?)", (aid,))
            c.execute("UPDATE self_cfg SET " + ",".join(f"{k}=?" for k, _ in pairs) + " WHERE account_id=?",
                      [v for _, v in pairs] + [aid])


# ---------------- NFT gift auto-buy ----------------
_GIFT_CFG = {"auto_buy", "dry_run", "interval_sec", "max_per_run", "budget", "budget_since", "gap_ms"}


def get_gift_cfg(aid):
    with db() as c:
        c.execute("INSERT OR IGNORE INTO gift_cfg(account_id,gap_ms) VALUES(?,200)", (aid,))
        return dict(c.execute("SELECT * FROM gift_cfg WHERE account_id=?", (aid,)).fetchone())


def set_gift_cfg(aid, **kw):
    pairs = [(k, v) for k, v in kw.items() if k in _GIFT_CFG]
    if pairs:
        with db() as c:
            c.execute("INSERT OR IGNORE INTO gift_cfg(account_id,gap_ms) VALUES(?,200)", (aid,))
            c.execute("UPDATE gift_cfg SET " + ",".join(f"{k}=?" for k, _ in pairs) + " WHERE account_id=?",
                      [v for _, v in pairs] + [aid])


def list_gift_rules(aid, enabled_only=False):
    with db() as c:
        q = "SELECT * FROM gift_rules WHERE account_id=?" + (" AND enabled=1" if enabled_only else "") + " ORDER BY id"
        return [dict(r) for r in c.execute(q, (aid,)).fetchall()]


def add_gift_rule(aid, name, lo, hi):
    with db() as c:
        return c.execute("INSERT INTO gift_rules(account_id,name,min_price,max_price,created_at) VALUES(?,?,?,?,?)",
                         (aid, name, int(lo), int(hi), now_iso())).lastrowid


def toggle_gift_rule(aid, rid):
    with db() as c:
        c.execute("UPDATE gift_rules SET enabled=1-enabled WHERE account_id=? AND id=?", (aid, rid))


def del_gift_rule(aid, rid):
    with db() as c:
        return c.execute("DELETE FROM gift_rules WHERE account_id=? AND id=?", (aid, rid)).rowcount


MAX_GIFT_ORDERS = 5


def add_gift_order(aid, names, lo, hi, hours, qty=1):
    import json
    t = int(time.time())
    with db() as c:
        return c.execute("INSERT INTO gift_orders(account_id,names,min_price,max_price,qty,created_at,expires_at) VALUES(?,?,?,?,?,?,?)",
                         (aid, json.dumps(list(names), ensure_ascii=False), lo, hi, qty, t, t + int(hours * 3600))).lastrowid


def _order(r):
    import json
    d = dict(r)
    d["names"] = json.loads(d["names"] or "[]")
    return d


def list_gift_orders(aid, live_only=False):
    """live_only: فقط سفارش‌های فعالِ منقضی‌نشده."""
    q = "SELECT * FROM gift_orders WHERE account_id=?"
    a = [aid]
    if live_only:
        q += " AND status='active' AND expires_at>?"
        a.append(int(time.time()))
    with db() as c:
        return [_order(r) for r in c.execute(q + " ORDER BY id DESC LIMIT 40", a).fetchall()]


def get_gift_order(aid, oid):
    with db() as c:
        r = c.execute("SELECT * FROM gift_orders WHERE account_id=? AND id=?", (aid, oid)).fetchone()
    return _order(r) if r else None


def update_gift_order(aid, oid, **kw):
    ok = {"status", "qty", "expires_at", "min_price", "max_price"}
    pairs = [(k, v) for k, v in kw.items() if k in ok]
    if pairs:
        with db() as c:
            c.execute("UPDATE gift_orders SET " + ",".join(f"{k}=?" for k, _ in pairs) + " WHERE account_id=? AND id=?",
                      [v for _, v in pairs] + [aid, oid])


def bump_gift_order(aid, oid):
    """یک خرید موفق ثبت می‌کند؛ اگر به تعداد رسید سفارش 'done' می‌شود. (bought, qty, done) برمی‌گرداند."""
    with db() as c:
        c.execute("UPDATE gift_orders SET bought=bought+1 WHERE account_id=? AND id=?", (aid, oid))
        r = c.execute("SELECT bought,qty FROM gift_orders WHERE account_id=? AND id=?", (aid, oid)).fetchone()
        done = bool(r and r["bought"] >= r["qty"])
        if done:
            c.execute("UPDATE gift_orders SET status='done' WHERE account_id=? AND id=?", (aid, oid))
        return (r["bought"], r["qty"], done) if r else (0, 0, False)


def expire_gift_orders(aid):
    """سفارش‌های فعالِ گذشته از مدت را 'expired' می‌کند و فهرستشان را برمی‌گرداند."""
    with db() as c:
        rows = [_order(r) for r in c.execute("SELECT * FROM gift_orders WHERE account_id=? AND status='active' AND expires_at<=?",
                                             (aid, int(time.time()))).fetchall()]
        if rows:
            c.execute("UPDATE gift_orders SET status='expired' WHERE account_id=? AND status='active' AND expires_at<=?",
                      (aid, int(time.time())))
    return rows


def del_gift_order(aid, oid):
    with db() as c:
        return c.execute("DELETE FROM gift_orders WHERE account_id=? AND id=?", (aid, oid)).rowcount


def log_gift(aid, status, title="", slug="", num=0, price=0, detail=""):
    try:
        with db() as c:
            c.execute("INSERT INTO gift_log(account_id,ts,status,title,slug,num,price,detail) VALUES(?,?,?,?,?,?,?,?)",
                      (aid, int(time.time()), status, title, slug, int(num or 0), int(price or 0), str(detail)[:300]))
            c.execute("DELETE FROM gift_log WHERE account_id=? AND id < (SELECT MAX(id)-500 FROM gift_log WHERE account_id=?)",
                      (aid, aid))
    except Exception:
        pass


def recent_gift_log(aid, limit=12):
    with db() as c:
        return [dict(r) for r in c.execute("SELECT * FROM gift_log WHERE account_id=? ORDER BY id DESC LIMIT ?",
                                           (aid, limit)).fetchall()]


def gift_totals(aid, since=0):
    """(bought_count, stars_spent, failed_count) — spent counts only purchases after `since`."""
    with db() as c:
        b = c.execute("SELECT COUNT(*) FROM gift_log WHERE account_id=? AND status='bought'", (aid,)).fetchone()[0]
        sp = c.execute("SELECT COALESCE(SUM(price),0) FROM gift_log WHERE account_id=? AND status='bought' AND ts>=?",
                       (aid, since)).fetchone()[0]
        f = c.execute("SELECT COUNT(*) FROM gift_log WHERE account_id=? AND status='failed'", (aid,)).fetchone()[0]
    return b, sp, f


# ---------------- jobs (ads + channel forwarders) ----------------
def add_job(aid, kind, name):
    with db() as c:
        return c.execute("INSERT INTO jobs(account_id,kind,name,created_at) VALUES(?,?,?,?)",
                         (aid, kind, name, now_iso())).lastrowid


def get_job(jid):
    with db() as c:
        return _d(c.execute("SELECT * FROM jobs WHERE id=?", (jid,)).fetchone())


def list_jobs(aid, kind=None):
    with db() as c:
        q = "SELECT * FROM jobs WHERE account_id=?" + (" AND kind=?" if kind else "") + " ORDER BY id"
        return [dict(r) for r in c.execute(q, (aid, kind) if kind else (aid,)).fetchall()]


def all_enabled_jobs(aid, kind):
    with db() as c:
        return [dict(r) for r in c.execute("SELECT * FROM jobs WHERE account_id=? AND kind=? AND enabled=1",
                                           (aid, kind)).fetchall()]


_JOB_FIELDS = {"name", "text", "src_chat", "src_msg", "source_chat", "target_mode", "interval_min", "enabled", "last_run", "last_msg"}


def update_job(jid, **kw):
    pairs = [(k, v) for k, v in kw.items() if k in _JOB_FIELDS]
    if pairs:
        with db() as c:
            c.execute("UPDATE jobs SET " + ",".join(f"{k}=?" for k, _ in pairs) + " WHERE id=?",
                      [v for _, v in pairs] + [jid])


def advance_last_msg(jid, msg_id):
    """Atomically move the 'last forwarded message id' forward. True only for the caller that won."""
    with db() as c:
        return c.execute("UPDATE jobs SET last_msg=? WHERE id=? AND last_msg<?", (msg_id, jid, msg_id)).rowcount > 0


def delete_job(jid):
    with db() as c:
        c.execute("DELETE FROM job_targets WHERE job_id=?", (jid,))
        c.execute("DELETE FROM jobs WHERE id=?", (jid,))


def add_target(jid, chat_id, title=""):
    with db() as c:
        c.execute("INSERT OR REPLACE INTO job_targets(job_id,chat_id,title) VALUES(?,?,?)", (jid, chat_id, (title or "")[:60]))


def del_target(jid, chat_id):
    with db() as c:
        c.execute("DELETE FROM job_targets WHERE job_id=? AND chat_id=?", (jid, chat_id))


def toggle_target(jid, chat_id, title=""):
    with db() as c:
        if c.execute("SELECT 1 FROM job_targets WHERE job_id=? AND chat_id=?", (jid, chat_id)).fetchone():
            c.execute("DELETE FROM job_targets WHERE job_id=? AND chat_id=?", (jid, chat_id))
            return False
        c.execute("INSERT INTO job_targets(job_id,chat_id,title) VALUES(?,?,?)", (jid, chat_id, title))
        return True


def job_targets(jid):
    with db() as c:
        return [(r[0], r[1]) for r in c.execute("SELECT chat_id,title FROM job_targets WHERE job_id=?", (jid,)).fetchall()]


def backup_db(dest):
    os.makedirs(os.path.dirname(dest) or ".", exist_ok=True)
    with db() as c:
        d = sqlite3.connect(dest)
        try:
            c.connection.backup(d)
        finally:
            d.close()
    return dest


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


_BR = {"conn": None, "path": None, "ino": None}
_BR_LOCK = threading.RLock()
_BR_DEPTH = 0


def _bridge_conn():
    """اتصال مشترکِ پل (به‌جای باز/بستن در هر فراخوانی)؛ اگر فایل جایگزین شد دوباره باز می‌شود."""
    path = _bridge_path()
    try:
        ino = os.stat(path).st_ino
    except OSError:
        ino = None
    if _BR["conn"] is None or _BR["path"] != path or (ino is not None and _BR["ino"] != ino):
        if _BR["conn"] is not None:
            try:
                _BR["conn"].close()
            except Exception:
                pass
        os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
        c = sqlite3.connect(path, timeout=20, check_same_thread=False)
        c.row_factory = sqlite3.Row
        c.execute("PRAGMA busy_timeout=20000")
        c.execute("PRAGMA synchronous=NORMAL")
        c.execute("PRAGMA cache_size=-512")
        try:
            _BR["ino"] = os.stat(path).st_ino
        except OSError:
            _BR["ino"] = None
        _BR["conn"], _BR["path"] = c, path
    return _BR["conn"]


@contextmanager
def _bridge_connect():
    global _BR_DEPTH
    with _BR_LOCK:
        c = _bridge_conn()
        _BR_DEPTH += 1
        try:
            yield c
            if _BR_DEPTH == 1:
                c.commit()
        except BaseException:
            if _BR_DEPTH == 1:
                try:
                    c.rollback()
                except Exception:
                    pass
            raise
        finally:
            _BR_DEPTH -= 1


def bridge_init():
    global _BRIDGE_READY
    if _BRIDGE_READY == _bridge_path():
        return
    with _bridge_connect() as c:
        c.executescript(_BRIDGE_DDL)
    _BRIDGE_READY = _bridge_path()


def bridge_pools(own):
    """ممبرگیرهایی که این سلف‌ساز به آن‌ها خدمت می‌دهد؛ مادر جدول pool_map را به‌روز نگه می‌دارد (ممبرگیرِ حرفه‌ای = خودکار)."""
    try:
        bridge_init()
        with _bridge_connect() as c:
            c.execute("CREATE TABLE IF NOT EXISTS pool_map(selfbot_id INTEGER NOT NULL, member_id INTEGER NOT NULL, PRIMARY KEY(selfbot_id,member_id))")
            return [int(r[0]) for r in c.execute("SELECT member_id FROM pool_map WHERE selfbot_id=?", (int(own),)).fetchall()]
    except Exception:
        return []


def bridge_heartbeat(factory_bot_id, account_id, tier='normal'):
    bridge_init()
    with _bridge_connect() as c:
        c.execute('''INSERT INTO workers(factory_bot_id,account_id,tier,seen_at) VALUES(?,?,?,?)
          ON CONFLICT(factory_bot_id,account_id) DO UPDATE SET tier=excluded.tier,seen_at=excluded.seen_at''',
          (int(factory_bot_id), int(account_id), str(tier), int(_time.time())))


def bridge_claim_next(factory_bot_id, account_id):
    bridge_init(); now=int(_time.time())
    with _bridge_connect() as c:
        c.execute('BEGIN IMMEDIATE')
        # One account contributes at most one reaction to any one order.
        row=c.execute('''SELECT a.id action_id,a.job_id,j.target_chat,j.message_id,j.reaction,j.premium,j.expires_at
          FROM reaction_actions a JOIN reaction_jobs j ON j.id=a.job_id
          WHERE a.status='queued' AND j.status IN ('queued','running') AND j.factory_bot_id=? AND j.expires_at>?
                    AND NOT EXISTS(SELECT 1 FROM reaction_actions x WHERE x.job_id=a.job_id AND x.account_id=? AND x.status IN ('running','success','failed'))
          ORDER BY j.created_at,a.id LIMIT 1''',(int(factory_bot_id),now,int(account_id))).fetchone()
        if not row:
            c.commit(); return None
        c.execute("UPDATE reaction_actions SET status='running',account_id=?,updated_at=? WHERE id=? AND status='queued'",
                  (int(account_id),now,int(row['action_id'])))
        c.execute("UPDATE reaction_jobs SET status='running' WHERE id=? AND status='queued'",(row['job_id'],))
        c.commit()
        return dict(row)


def bridge_finish_action(action_id, account_id, ok, error=''):
    bridge_init(); now=int(_time.time())
    with _bridge_connect() as c:
        c.execute('BEGIN IMMEDIATE')
        c.execute('UPDATE reaction_actions SET status=?,error=?,updated_at=? WHERE id=? AND account_id=? AND status=\'running\'',
                  ('success' if ok else 'failed',str(error)[:300],now,int(action_id),int(account_id)))
        c.commit()


# ───────────────────────── اسکات گیفت: همهٔ اکانت‌های یک سلف‌ساز برای سفارش یک کاربر بازار را می‌گردند ─────────────────────────
# اکانت‌های کمکی فقط «پیدا می‌کنند» و آگهی را در scout_finds می‌گذارند؛ خرید را همیشه خودِ صاحب سفارش با استارز خودش انجام می‌دهد.
_SCOUT_DDL = '''
        CREATE TABLE IF NOT EXISTS scout_requests(
          scope INTEGER NOT NULL, buyer_id INTEGER NOT NULL, orders TEXT NOT NULL, gap_ms INTEGER NOT NULL DEFAULT 100,
          updated_at INTEGER NOT NULL, PRIMARY KEY(scope,buyer_id));
        CREATE TABLE IF NOT EXISTS scout_finds(
          id INTEGER PRIMARY KEY AUTOINCREMENT, scope INTEGER NOT NULL, buyer_id INTEGER NOT NULL, order_id INTEGER NOT NULL,
          slug TEXT NOT NULL, price INTEGER NOT NULL, title TEXT NOT NULL DEFAULT '', num INTEGER NOT NULL DEFAULT 0,
          finder_id INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'new', created_at INTEGER NOT NULL,
          UNIQUE(buyer_id,slug));
        CREATE INDEX IF NOT EXISTS idx_scout_finds_q ON scout_finds(buyer_id,status);'''
_SCOUT_READY = None


def scout_scope():
    """شناسهٔ گروهِ اکانت‌های یک سلف‌ساز: شناسهٔ ربات کارخانه، وگرنه هش مسیر دیتابیس همین سلف‌ساز."""
    v = int(os.environ.get("SELF_BRIDGE_BOT_ID", "0") or 0)
    if v:
        return v
    import zlib
    return 1_000_000_000 + zlib.crc32(str(DB_PATH if 'DB_PATH' in globals() else 'self').encode())


def scout_init():
    global _SCOUT_READY
    if _SCOUT_READY == _bridge_path():
        return
    bridge_init()
    with _bridge_connect() as c:
        c.executescript(_SCOUT_DDL)
    _SCOUT_READY = _bridge_path()


def scout_publish(scope, buyer_id, orders, gap_ms):
    """orders: [{id,names,min_price,max_price}] ؛ خالی = درخواست حذف می‌شود."""
    import json
    scout_init()
    with _bridge_connect() as c:
        if not orders:
            c.execute("DELETE FROM scout_requests WHERE scope=? AND buyer_id=?", (int(scope), int(buyer_id)))
            return
        c.execute('''INSERT INTO scout_requests(scope,buyer_id,orders,gap_ms,updated_at) VALUES(?,?,?,?,?)
          ON CONFLICT(scope,buyer_id) DO UPDATE SET orders=excluded.orders,gap_ms=excluded.gap_ms,updated_at=excluded.updated_at''',
          (int(scope), int(buyer_id), json.dumps(orders, ensure_ascii=False), int(gap_ms), int(_time.time())))


def scout_requests(scope, exclude_buyer=0, fresh=20):
    import json
    scout_init()
    with _bridge_connect() as c:
        rows = c.execute("SELECT buyer_id,orders,gap_ms FROM scout_requests WHERE scope=? AND buyer_id!=? AND updated_at>?",
                         (int(scope), int(exclude_buyer), int(_time.time()) - fresh)).fetchall()
    out = []
    for r in rows:
        try:
            out.append({"buyer_id": r["buyer_id"], "orders": json.loads(r["orders"]), "gap_ms": r["gap_ms"]})
        except Exception:
            continue
    return out


def scout_workers(scope, fresh=30):
    """اکانت‌های زندهٔ همین سلف‌ساز (مرتب) — برای تقسیم کالکشن‌ها بین‌شان."""
    scout_init()
    with _bridge_connect() as c:
        return [r[0] for r in c.execute("SELECT account_id FROM workers WHERE factory_bot_id=? AND seen_at>? ORDER BY account_id",
                                        (int(scope), int(_time.time()) - fresh)).fetchall()]


def scout_add_find(scope, buyer_id, order_id, slug, price, title, num, finder_id):
    scout_init()
    with _bridge_connect() as c:
        cur = c.execute('''INSERT OR IGNORE INTO scout_finds(scope,buyer_id,order_id,slug,price,title,num,finder_id,created_at)
          VALUES(?,?,?,?,?,?,?,?,?)''', (int(scope), int(buyer_id), int(order_id), str(slug), int(price), str(title)[:80], int(num or 0),
                                          int(finder_id), int(_time.time())))
        return cur.rowcount > 0


def scout_claim_finds(buyer_id, max_age=90):
    """آگهی‌های تازهٔ پیدا‌شده برای همین خریدار را اتمیک برمی‌دارد (هر آگهی فقط یک‌بار تحویل می‌شود)."""
    scout_init(); now = int(_time.time())
    with _bridge_connect() as c:
        c.execute("BEGIN IMMEDIATE")
        c.execute("UPDATE scout_finds SET status='stale' WHERE status='new' AND created_at<?", (now - max_age,))
        rows = c.execute("SELECT * FROM scout_finds WHERE buyer_id=? AND status='new' ORDER BY price,id", (int(buyer_id),)).fetchall()
        for r in rows:
            c.execute("UPDATE scout_finds SET status='taken' WHERE id=? AND status='new'", (r["id"],))
        c.execute("DELETE FROM scout_finds WHERE created_at<?", (now - 6 * 3600,))
        c.commit()
        return [dict(r) for r in rows]


# ───────────────────────── کیف پول برف و قمار برف (سلف عمومی) — همه‌چیز اتمیک و idempotent ─────────────────────────
def snow_init_schema():
    with db() as c:
        c.executescript('''
        CREATE TABLE IF NOT EXISTS snow_wallets(user_id INTEGER PRIMARY KEY, balance INTEGER NOT NULL DEFAULT 0);
        CREATE TABLE IF NOT EXISTS snow_ledger(id INTEGER PRIMARY KEY AUTOINCREMENT, txid TEXT NOT NULL UNIQUE,
            user_id INTEGER NOT NULL, delta INTEGER NOT NULL, reason TEXT NOT NULL, game_id TEXT, created_at INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS snow_games(id TEXT PRIMARY KEY, account_id INTEGER NOT NULL, chat_id INTEGER NOT NULL,
            stake INTEGER NOT NULL, fee_pct INTEGER NOT NULL DEFAULT 10, status TEXT NOT NULL DEFAULT 'open',
            created_at INTEGER NOT NULL, ends_at INTEGER NOT NULL, winner_id INTEGER, payout INTEGER NOT NULL DEFAULT 0);
        CREATE TABLE IF NOT EXISTS snow_game_players(game_id TEXT NOT NULL, user_id INTEGER NOT NULL,
            stake INTEGER NOT NULL, joined_at INTEGER NOT NULL, PRIMARY KEY(game_id,user_id));
        CREATE INDEX IF NOT EXISTS idx_snow_games_status ON snow_games(status,ends_at);
        CREATE TABLE IF NOT EXISTS snow_vip_requests(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL,
            account_id INTEGER NOT NULL, price INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending',
            created_at INTEGER NOT NULL, resolved_at INTEGER);
        CREATE TABLE IF NOT EXISTS snow_users(user_id INTEGER PRIMARY KEY, ref_by INTEGER, joined_at INTEGER NOT NULL,
            captcha_ok INTEGER NOT NULL DEFAULT 0, phone_ok INTEGER NOT NULL DEFAULT 0, ref_paid INTEGER NOT NULL DEFAULT 0);
        CREATE TABLE IF NOT EXISTS snow_ton_orders(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL,
            ton REAL NOT NULL, snow INTEGER NOT NULL, memo TEXT NOT NULL, tx TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL DEFAULT 'awaiting', created_at INTEGER NOT NULL, resolved_at INTEGER);
        ''')
        _col(c, 'snow_vip_requests', 'days', 'INTEGER NOT NULL DEFAULT 0')
        _col(c, 'snow_users', 'name', "TEXT NOT NULL DEFAULT ''")
        _col(c, 'snow_users', 'username', "TEXT NOT NULL DEFAULT ''")
        _col(c, 'snow_users', 'memo', "TEXT NOT NULL DEFAULT ''")
        c.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_snow_users_memo ON snow_users(memo) WHERE memo!=''")
        c.execute('''CREATE TABLE IF NOT EXISTS snow_ton_tx(hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL DEFAULT 0,
            nano INTEGER NOT NULL, snow INTEGER NOT NULL DEFAULT 0, memo TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL, created_at INTEGER NOT NULL)''')


def snow_balance(uid):
    with db() as c:
        r=c.execute('SELECT balance FROM snow_wallets WHERE user_id=?',(int(uid),)).fetchone()
        return int(r[0]) if r else 0


def snow_credit(uid, amount, reason='grant', txid=None):
    amount=int(amount)
    if amount <= 0: raise ValueError('amount must be positive')
    txid=txid or _secrets.token_hex(16)
    with db() as c:
        if c.execute('SELECT 1 FROM snow_ledger WHERE txid=?',(txid,)).fetchone(): return False
        c.execute('INSERT OR IGNORE INTO snow_wallets(user_id,balance) VALUES(?,0)',(int(uid),))
        c.execute('UPDATE snow_wallets SET balance=balance+? WHERE user_id=?',(amount,int(uid)))
        c.execute('INSERT INTO snow_ledger(txid,user_id,delta,reason,created_at) VALUES(?,?,?,?,?)',
                  (txid,int(uid),amount,reason,int(_time.time())))
        return True


def snow_user_open_game(c, uid):
    """بازی بازِ فعلیِ کاربر (به‌عنوان سازنده یا بازیکن) یا None — هر نفر هم‌زمان فقط یک قمار."""
    return c.execute("SELECT g.id FROM snow_games g JOIN snow_game_players p ON p.game_id=g.id "
                     "WHERE g.status='open' AND p.user_id=? LIMIT 1", (int(uid),)).fetchone()


def snow_create_game(account_id, chat_id, stake, fee_pct=10, duration=60, now=None, creator=None):
    """ساخت قمار. اگر creator بدهیم، سازنده باید برف کافی داشته باشد؛ برفش همان لحظه کسر و او اولین بازیکن می‌شود.
    در یک گروه هر تعداد قمار هم‌زمان مجاز است، ولی هر کاربر فقط در یک قمارِ باز."""
    stake=int(stake); fee_pct=int(fee_pct); now=int(_time.time() if now is None else now)
    duration=int(duration)
    if stake < 1 or stake > 100000: raise ValueError('stake must be 1..100000')
    if not 0 <= fee_pct <= 50: raise ValueError('fee must be 0..50')
    if not 10 <= duration <= 300: raise ValueError('duration must be 10..300 seconds')
    gid=_secrets.token_hex(4)
    with db() as c:
        c.execute('BEGIN IMMEDIATE')
        if creator is not None:
            if snow_user_open_game(c, creator):
                raise ValueError('تو همین حالا در یک قمار باز هستی؛ اول آن تمام شود.')
            c.execute('INSERT OR IGNORE INTO snow_wallets(user_id,balance) VALUES(?,0)',(int(creator),))
            cur=c.execute('UPDATE snow_wallets SET balance=balance-? WHERE user_id=? AND balance>=?',(stake,int(creator),stake))
            if cur.rowcount != 1:
                raise ValueError('برف کافی نداری؛ مبلغ قمار نباید بیشتر از موجودی‌ات باشد.')
        c.execute('INSERT INTO snow_games(id,account_id,chat_id,stake,fee_pct,created_at,ends_at) VALUES(?,?,?,?,?,?,?)',
                  (gid,int(account_id),int(chat_id),stake,fee_pct,now,now+duration))
        if creator is not None:
            c.execute('INSERT INTO snow_ledger(txid,user_id,delta,reason,game_id,created_at) VALUES(?,?,?,?,?,?)',
                      (f'game:{gid}:entry:{int(creator)}',int(creator),-stake,'wager_entry',gid,now))
            c.execute('INSERT INTO snow_game_players(game_id,user_id,stake,joined_at) VALUES(?,?,?,?)',(gid,int(creator),stake,now))
    return gid


def snow_due_open_games(account_id=None, now=None):
    """Return open games that have reached their deadline; safe to call after process restarts."""
    now=int(_time.time() if now is None else now)
    with db() as c:
        if account_id is None:
            rows=c.execute("SELECT id,account_id,chat_id,ends_at FROM snow_games WHERE status='open' AND ends_at<=? ORDER BY ends_at",(now,)).fetchall()
        else:
            rows=c.execute("SELECT id,account_id,chat_id,ends_at FROM snow_games WHERE status='open' AND ends_at<=? AND account_id=? ORDER BY ends_at",(now,int(account_id))).fetchall()
        return [dict(r) for r in rows]


def snow_next_open_deadline(account_id=None):
    with db() as c:
        if account_id is None:
            r=c.execute("SELECT MIN(ends_at) FROM snow_games WHERE status='open'").fetchone()
        else:
            r=c.execute("SELECT MIN(ends_at) FROM snow_games WHERE status='open' AND account_id=?",(int(account_id),)).fetchone()
        return int(r[0]) if r and r[0] is not None else None


def snow_join_game(gid, uid, now=None):
    now=int(now or _time.time())
    with db() as c:
        c.execute('BEGIN IMMEDIATE')
        g=c.execute('SELECT * FROM snow_games WHERE id=?',(gid,)).fetchone()
        if not g or g['status']!='open' or now>=g['ends_at']: return False,'بازی بسته شده است.'
        c.execute('INSERT OR IGNORE INTO snow_wallets(user_id,balance) VALUES(?,0)',(int(uid),))
        if c.execute('SELECT 1 FROM snow_game_players WHERE game_id=? AND user_id=?',(gid,int(uid))).fetchone():
            return False,'قبلاً وارد بازی شده‌ای.'
        if snow_user_open_game(c, uid):
            return False,'تو در یک قمار دیگر هستی؛ هر نفر هم‌زمان فقط یک قمار.'
        cur=c.execute('UPDATE snow_wallets SET balance=balance-? WHERE user_id=? AND balance>=?',(g['stake'],int(uid),g['stake']))
        if cur.rowcount != 1: return False,'برف کافی نداری.'
        txid=f'game:{gid}:entry:{int(uid)}'
        c.execute('INSERT INTO snow_ledger(txid,user_id,delta,reason,game_id,created_at) VALUES(?,?,?,?,?,?)',
                  (txid,int(uid),-g['stake'],'wager_entry',gid,now))
        c.execute('INSERT INTO snow_game_players(game_id,user_id,stake,joined_at) VALUES(?,?,?,?)',(gid,int(uid),g['stake'],now))
        return True,'وارد بازی شدی.'


def snow_settle_game(gid, now=None, force=False):
    now=int(now or _time.time())
    with db() as c:
        c.execute('BEGIN IMMEDIATE')
        g=c.execute('SELECT * FROM snow_games WHERE id=?',(gid,)).fetchone()
        if not g: return {'status':'missing'}
        if g['status']!='open': return {'status':g['status'],'winner_id':g['winner_id'],'payout':g['payout']}
        if now < g['ends_at'] and not force: return {'status':'not_due'}
        players=[int(r[0]) for r in c.execute('SELECT user_id FROM snow_game_players WHERE game_id=? ORDER BY user_id',(gid,)).fetchall()]
        if len(players)<2:
            for uid in players:
                txid=f'game:{gid}:refund:{uid}'
                if not c.execute('SELECT 1 FROM snow_ledger WHERE txid=?',(txid,)).fetchone():
                    c.execute('UPDATE snow_wallets SET balance=balance+? WHERE user_id=?',(g['stake'],uid))
                    c.execute('INSERT INTO snow_ledger(txid,user_id,delta,reason,game_id,created_at) VALUES(?,?,?,?,?,?)',
                              (txid,uid,g['stake'],'wager_refund',gid,now))
            c.execute("UPDATE snow_games SET status='refunded' WHERE id=? AND status='open'",(gid,))
            return {'status':'refunded','players':len(players)}
        winner=_secrets.choice(players); pot=len(players)*int(g['stake']); fee=pot*int(g['fee_pct'])//100; payout=pot-fee
        txid=f'game:{gid}:payout:{winner}'
        if not c.execute('SELECT 1 FROM snow_ledger WHERE txid=?',(txid,)).fetchone():
            c.execute('UPDATE snow_wallets SET balance=balance+? WHERE user_id=?',(payout,winner))
            c.execute('INSERT INTO snow_ledger(txid,user_id,delta,reason,game_id,created_at) VALUES(?,?,?,?,?,?)',
                      (txid,winner,payout,'wager_win',gid,now))
        c.execute("UPDATE snow_games SET status='settled',winner_id=?,payout=? WHERE id=? AND status='open'",(winner,payout,gid))
        return {'status':'settled','winner_id':winner,'payout':payout,'fee':fee,'players':len(players)}



def snow_tehran_day(now=None):
    """کلید روز به وقت تهران (UTC+3:30، بدون ساعت تابستانی)."""
    return _time.strftime('%Y%m%d', _time.gmtime(int(_time.time() if now is None else now) + 12600))


def snow_claim_daily(uid, amount, now=None):
    """برف روزانه: هر کاربر در هر روز تهران فقط یک بار (کلید یکتا در لجر)."""
    amount = int(amount)
    if amount <= 0:
        return False, 'برف روزانه فعال نیست.'
    ok = snow_credit(uid, amount, 'daily', f'daily:{int(uid)}:{snow_tehran_day(now)}')
    return (True, f'✅ {amount} برف دریافت کردی.') if ok else (False, 'امروز برف روزانه‌ات را گرفته‌ای؛ فردا دوباره بیا.')


def snow_request_vip(uid, account_id, price, days=0, now=None):
    """درخواست VIP: برف همان لحظه نگه داشته می‌شود؛ تا تأیید/رد مالک وضعیت pending است."""
    price = int(price); now = int(_time.time() if now is None else now)
    if price < 1 or not vip_allowed():
        return False, 'خرید VIP با برف فعال نیست.', None
    with db() as c:
        c.execute('BEGIN IMMEDIATE')
        if c.execute("SELECT 1 FROM snow_vip_requests WHERE account_id=? AND status='pending'", (int(account_id),)).fetchone():
            return False, 'یک درخواست VIP برای این حساب در انتظار بررسی است.', None
        c.execute('INSERT OR IGNORE INTO snow_wallets(user_id,balance) VALUES(?,0)', (int(uid),))
        cur = c.execute('UPDATE snow_wallets SET balance=balance-? WHERE user_id=? AND balance>=?', (price, int(uid), price))
        if cur.rowcount != 1:
            return False, 'برف کافی نداری.', None
        cur = c.execute('INSERT INTO snow_vip_requests(user_id,account_id,price,created_at,days) VALUES(?,?,?,?,?)',
                        (int(uid), int(account_id), price, now, int(days)))
        rid = cur.lastrowid
        c.execute('INSERT INTO snow_ledger(txid,user_id,delta,reason,created_at) VALUES(?,?,?,?,?)',
                  (f'vip:{rid}:hold', int(uid), -price, 'vip_hold', now))
        return True, 'درخواست ثبت شد و منتظر تأیید مالک است.', rid


def snow_resolve_vip(rid, approve, now=None):
    """تأیید یا رد مالک. رد = بازگشت کامل برف (idempotent: بار دوم هیچ اثری ندارد)."""
    now = int(_time.time() if now is None else now)
    with db() as c:
        c.execute('BEGIN IMMEDIATE')
        r = c.execute('SELECT * FROM snow_vip_requests WHERE id=?', (int(rid),)).fetchone()
        if not r:
            return {'status': 'missing'}
        if r['status'] != 'pending':
            return {'status': r['status'], 'user_id': r['user_id'], 'account_id': r['account_id'], 'again': True}
        if approve:
            c.execute("UPDATE snow_vip_requests SET status='approved',resolved_at=? WHERE id=? AND status='pending'", (now, int(rid)))
            return {'status': 'approved', 'user_id': r['user_id'], 'account_id': r['account_id'], 'days': r['days']}
        txid = f'vip:{int(rid)}:refund'
        if not c.execute('SELECT 1 FROM snow_ledger WHERE txid=?', (txid,)).fetchone():
            c.execute('UPDATE snow_wallets SET balance=balance+? WHERE user_id=?', (r['price'], r['user_id']))
            c.execute('INSERT INTO snow_ledger(txid,user_id,delta,reason,created_at) VALUES(?,?,?,?,?)',
                      (txid, r['user_id'], r['price'], 'vip_refund', now))
        c.execute("UPDATE snow_vip_requests SET status='rejected',resolved_at=? WHERE id=? AND status='pending'", (now, int(rid)))
        return {'status': 'rejected', 'user_id': r['user_id'], 'account_id': r['account_id'], 'refund': r['price']}



def snow_spend(uid, amount, reason, txid, now=None):
    """کسر اتمیک برف (idempotent با txid)."""
    amount = int(amount); now = int(_time.time() if now is None else now)
    if amount < 1:
        return False
    with db() as c:
        c.execute('BEGIN IMMEDIATE')
        if c.execute('SELECT 1 FROM snow_ledger WHERE txid=?', (txid,)).fetchone():
            return False
        cur = c.execute('UPDATE snow_wallets SET balance=balance-? WHERE user_id=? AND balance>=?', (amount, int(uid), amount))
        if cur.rowcount != 1:
            return False
        c.execute('INSERT INTO snow_ledger(txid,user_id,delta,reason,created_at) VALUES(?,?,?,?,?)', (txid, int(uid), -amount, reason, now))
        return True


def snow_buy_plan(uid, aid, price, days, plan_name, tier=None):
    """خرید اشتراک با برف: اول کسر، بعد تمدید (و تعیین پلن در صورت tier)؛ اگر تمدید خطا داد، برف برمی‌گردد."""
    txid = f'plan:{int(aid)}:{_secrets.token_hex(6)}'
    if not snow_spend(uid, price, 'plan', txid):
        return False
    try:
        add_days(int(aid), int(days), plan_name)
        if tier:
            set_tier(int(aid), tier)
    except Exception:
        snow_credit(uid, price, 'plan_refund', txid + ':refund')
        raise
    return True


def snow_register_user(uid, ref_by=None, now=None):
    """ثبت کاربر. دعوت‌کننده فقط برای کاربر تازه و فقط اگر خودش قبلاً ثبت شده باشد معتبر است."""
    now = int(_time.time() if now is None else now)
    with db() as c:
        if c.execute('SELECT 1 FROM snow_users WHERE user_id=?', (int(uid),)).fetchone():
            return False
        ref = int(ref_by) if ref_by and int(ref_by) != int(uid) and c.execute(
            'SELECT 1 FROM snow_users WHERE user_id=?', (int(ref_by),)).fetchone() else None
        c.execute('INSERT INTO snow_users(user_id,ref_by,joined_at) VALUES(?,?,?)', (int(uid), ref, now))
        return True


def snow_touch(uid, name='', username=''):
    """نام و یوزرنیم کاربر را برای جست‌وجو در ارسال برف نگه می‌دارد."""
    with db() as c:
        c.execute('UPDATE snow_users SET name=?,username=? WHERE user_id=?',
                  (str(name or '')[:60], str(username or '').lstrip('@').lower()[:40], int(uid)))


def snow_find_users(query, limit=6):
    """جست‌وجوی گیرنده: آیدی عددی، @یوزرنیم یا بخشی از نام (فقط کسانی که ربات را استارت کرده‌اند)."""
    q = str(query or '').strip()
    with db() as c:
        if q.lstrip('-').isdigit():
            rows = c.execute('SELECT * FROM snow_users WHERE user_id=?', (int(q),)).fetchall()
        elif q.startswith('@') or q.replace('_', '').isascii() and q.replace('_', '').isalnum():
            rows = c.execute('SELECT * FROM snow_users WHERE username=? LIMIT ?', (q.lstrip('@').lower(), limit)).fetchall()
            if not rows and not q.startswith('@'):
                rows = c.execute('SELECT * FROM snow_users WHERE name LIKE ? LIMIT ?', (f'%{q}%', limit)).fetchall()
        else:
            rows = c.execute('SELECT * FROM snow_users WHERE name LIKE ? LIMIT ?', (f'%{q}%', limit)).fetchall()
        return [dict(r) for r in rows]


def snow_transfer(from_uid, to_uid, amount, fee_pct=0, now=None):
    """انتقال برف کاربر به کاربر؛ اتمیک، با کارمزد اختیاری (از فرستنده کسر، به گیرنده کامل می‌رسد). → (ok, پیام, دریافتی)"""
    amount = int(amount); fee_pct = max(0, min(50, int(fee_pct))); now = int(_time.time() if now is None else now)
    if int(from_uid) == int(to_uid):
        return False, 'نمی‌توانی به خودت برف بفرستی.', 0
    if not 1 <= amount <= 1000000:
        return False, 'مبلغ باید بین ۱ تا ۱٬۰۰۰٬۰۰۰ باشد.', 0
    fee = amount * fee_pct // 100
    tid = _secrets.token_hex(8)
    with db() as c:
        c.execute('BEGIN IMMEDIATE')
        if not c.execute('SELECT 1 FROM snow_users WHERE user_id=?', (int(to_uid),)).fetchone():
            return False, 'گیرنده هنوز ربات را استارت نکرده است.', 0
        c.execute('INSERT OR IGNORE INTO snow_wallets(user_id,balance) VALUES(?,0)', (int(from_uid),))
        c.execute('INSERT OR IGNORE INTO snow_wallets(user_id,balance) VALUES(?,0)', (int(to_uid),))
        cur = c.execute('UPDATE snow_wallets SET balance=balance-? WHERE user_id=? AND balance>=?', (amount + fee, int(from_uid), amount + fee))
        if cur.rowcount != 1:
            return False, 'برف کافی نداری' + (f' (مبلغ + کارمزد {fee})' if fee else '') + '.', 0
        c.execute('UPDATE snow_wallets SET balance=balance+? WHERE user_id=?', (amount, int(to_uid)))
        c.execute('INSERT INTO snow_ledger(txid,user_id,delta,reason,created_at) VALUES(?,?,?,?,?)',
                  (f'xfer:{tid}:out', int(from_uid), -(amount + fee), f'transfer_to:{int(to_uid)}', now))
        c.execute('INSERT INTO snow_ledger(txid,user_id,delta,reason,created_at) VALUES(?,?,?,?,?)',
                  (f'xfer:{tid}:in', int(to_uid), amount, f'transfer_from:{int(from_uid)}', now))
    return True, 'ارسال شد.', amount


def snow_history(uid, limit=8):
    with db() as c:
        return [dict(r) for r in c.execute('SELECT delta,reason,created_at FROM snow_ledger WHERE user_id=? ORDER BY id DESC LIMIT ?', (int(uid), int(limit))).fetchall()]


def snow_user(uid):
    with db() as c:
        r = c.execute('SELECT * FROM snow_users WHERE user_id=?', (int(uid),)).fetchone()
        return dict(r) if r else None


def snow_mark(uid, **flags):
    ok = {k: int(bool(v)) for k, v in flags.items() if k in ('captcha_ok', 'phone_ok')}
    if not ok:
        return
    with db() as c:
        c.execute('UPDATE snow_users SET ' + ','.join(f'{k}=?' for k in ok) + ' WHERE user_id=?', list(ok.values()) + [int(uid)])


def snow_pay_referral(uid, reward):
    """پاداش دعوت، فقط یک‌بار برای هر دعوت‌شده؛ برمی‌گرداند آیدی دعوت‌کننده یا None."""
    reward = int(reward)
    with db() as c:
        c.execute('BEGIN IMMEDIATE')
        r = c.execute('SELECT ref_by, ref_paid FROM snow_users WHERE user_id=?', (int(uid),)).fetchone()
        if not r or not r['ref_by'] or r['ref_paid'] or reward < 1:
            return None
        c.execute('UPDATE snow_users SET ref_paid=1 WHERE user_id=?', (int(uid),))
        inviter = int(r['ref_by'])
        c.execute('INSERT OR IGNORE INTO snow_wallets(user_id,balance) VALUES(?,0)', (inviter,))
        c.execute('UPDATE snow_wallets SET balance=balance+? WHERE user_id=?', (reward, inviter))
        c.execute('INSERT INTO snow_ledger(txid,user_id,delta,reason,created_at) VALUES(?,?,?,?,?)',
                  (f'ref:{int(uid)}', inviter, reward, 'referral', int(_time.time())))
        return inviter


def snow_invited_count(uid):
    with db() as c:
        return c.execute('SELECT COUNT(*) FROM snow_users WHERE ref_by=?', (int(uid),)).fetchone()[0]


def snow_ton_create(uid, ton, snow):
    memo = 'S' + _secrets.token_hex(3).upper()
    with db() as c:
        cur = c.execute('INSERT INTO snow_ton_orders(user_id,ton,snow,memo,created_at) VALUES(?,?,?,?,?)',
                        (int(uid), float(ton), int(snow), memo, int(_time.time())))
        return cur.lastrowid, memo


def snow_ton_submit(oid, uid, tx):
    with db() as c:
        cur = c.execute("UPDATE snow_ton_orders SET tx=?,status='pending' WHERE id=? AND user_id=? AND status='awaiting'",
                        (str(tx)[:200], int(oid), int(uid)))
        return cur.rowcount == 1


def snow_ton_resolve(oid, approve):
    """تأیید مالک: برف دقیقاً یک‌بار شارژ می‌شود. رد: هیچ شارژی انجام نمی‌شود."""
    with db() as c:
        c.execute('BEGIN IMMEDIATE')
        r = c.execute('SELECT * FROM snow_ton_orders WHERE id=?', (int(oid),)).fetchone()
        if not r:
            return {'status': 'missing'}
        if r['status'] != 'pending':
            return {'status': r['status'], 'again': True, 'user_id': r['user_id']}
        now = int(_time.time())
        if approve:
            c.execute('INSERT OR IGNORE INTO snow_wallets(user_id,balance) VALUES(?,0)', (r['user_id'],))
            c.execute('UPDATE snow_wallets SET balance=balance+? WHERE user_id=?', (r['snow'], r['user_id']))
            c.execute('INSERT INTO snow_ledger(txid,user_id,delta,reason,created_at) VALUES(?,?,?,?,?)',
                      (f'ton:{int(oid)}', r['user_id'], r['snow'], 'ton_purchase', now))
        c.execute('UPDATE snow_ton_orders SET status=?,resolved_at=? WHERE id=?', ('confirmed' if approve else 'rejected', now, int(oid)))
        return {'status': 'confirmed' if approve else 'rejected', 'user_id': r['user_id'], 'snow': r['snow']}


# ───────── واریز خودکار TON (ممو اختصاصی هر ربات و هر کاربر؛ بدون تأیید مالک) ─────────
_MEMO_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def _mrand(n):
    return "".join(_secrets.choice(_MEMO_ALPHABET) for _ in range(n))


def snow_memo_prefix():
    """پیشوند ممو این ربات سلف‌ساز؛ یک‌بار ساخته می‌شود و ثابت می‌ماند."""
    p = get_config("ton_memo_prefix", "")
    if p:
        return p
    with db() as c:
        c.execute("INSERT OR IGNORE INTO bot_config(key,value) VALUES('ton_memo_prefix',?)", (_mrand(4),))
    return get_config("ton_memo_prefix", "")


def snow_normalize_memo(text):
    import re
    t = re.sub(r"[\s\u200c\u200f\u200e]", "", str(text or "")).upper()
    if re.fullmatch(r"[A-Z0-9]{10}", t):
        t = t[:4] + "-" + t[4:]
    return t if re.fullmatch(r"[A-Z0-9]{4}-[A-Z0-9]{6}", t) else ""


def snow_memo_is_ours(norm):
    return bool(norm) and norm.startswith(snow_memo_prefix() + "-")


def snow_user_memo(uid):
    """ممو اختصاصی کاربر در این ربات؛ کاربر باید قبلاً ثبت شده باشد (/start)."""
    prefix = snow_memo_prefix()
    with db() as c:
        r = c.execute('SELECT memo FROM snow_users WHERE user_id=?', (int(uid),)).fetchone()
        if not r:
            return None
        if r['memo']:
            return r['memo']
        for _ in range(30):
            memo = f"{prefix}-{_mrand(6)}"
            try:
                c.execute("UPDATE snow_users SET memo=? WHERE user_id=? AND memo=''", (memo, int(uid)))
                return c.execute('SELECT memo FROM snow_users WHERE user_id=?', (int(uid),)).fetchone()['memo']
            except sqlite3.IntegrityError:
                continue
    raise RuntimeError('memo generation failed')


def snow_user_by_memo(norm):
    if not norm:
        return None
    with db() as c:
        r = c.execute('SELECT user_id FROM snow_users WHERE memo=?', (norm,)).fetchone()
        return int(r[0]) if r else None


def snow_ton_seen(h):
    with db() as c:
        return c.execute('SELECT 1 FROM snow_ton_tx WHERE hash=?', (h,)).fetchone() is not None


def snow_ton_auto_credit(h, uid, nano, snow, memo):
    """واریز را دقیقاً یک‌بار (بر اساس هش) به برف تبدیل می‌کند. True اگر جدید بود."""
    with db() as c:
        c.execute('BEGIN IMMEDIATE')
        if c.execute("INSERT OR IGNORE INTO snow_ton_tx(hash,user_id,nano,snow,memo,status,created_at) VALUES(?,?,?,?,?,'paid',?)",
                     (h, int(uid), int(nano), int(snow), memo, int(_time.time()))).rowcount != 1:
            return False
        c.execute('INSERT OR IGNORE INTO snow_wallets(user_id,balance) VALUES(?,0)', (int(uid),))
        c.execute('UPDATE snow_wallets SET balance=balance+? WHERE user_id=?', (int(snow), int(uid)))
        c.execute('INSERT INTO snow_ledger(txid,user_id,delta,reason,created_at) VALUES(?,?,?,?,?)',
                  (f'tonauto:{h}', int(uid), int(snow), 'ton_purchase', int(_time.time())))
        return True


def snow_ton_skip(h, uid, nano, memo, status):
    """واریزی که برف نمی‌شود (ریز، ممو ناشناخته) را ثبت می‌کند تا دوباره پردازش/اعلام نشود. True اگر جدید بود."""
    with db() as c:
        return c.execute("INSERT OR IGNORE INTO snow_ton_tx(hash,user_id,nano,snow,memo,status,created_at) VALUES(?,?,?,0,?,?,?)",
                         (h, int(uid), int(nano), memo, status, int(_time.time()))).rowcount == 1


def snow_ton_recent(limit=10):
    with db() as c:
        return [dict(r) for r in c.execute('SELECT * FROM snow_ton_tx ORDER BY created_at DESC LIMIT ?', (int(limit),)).fetchall()]


def snow_stats():
    with db() as c:
        return {'users': c.execute('SELECT COUNT(*) FROM snow_users').fetchone()[0],
                'total': c.execute('SELECT COALESCE(SUM(balance),0) FROM snow_wallets').fetchone()[0],
                'vip_pending': c.execute("SELECT COUNT(*) FROM snow_vip_requests WHERE status='pending'").fetchone()[0],
                'ton_pending': c.execute("SELECT COUNT(*) FROM snow_ton_orders WHERE status='pending'").fetchone()[0]}


def accounts_of(uid):
    with db() as c:
        return [dict(r) for r in c.execute('SELECT * FROM accounts WHERE added_by=? ORDER BY id', (int(uid),)).fetchall()]


def bridge_probe_claim(factory_bot_id):
    """یک درخواست خواندن ری‌اکشن‌های پست را برمی‌دارد (درخواست‌های قدیمی‌تر از ۶۰ ثانیه منقضی می‌شوند)."""
    bridge_init(); now = int(_time.time())
    with _bridge_connect() as c:
        c.execute("BEGIN IMMEDIATE")
        c.execute("UPDATE reaction_probes SET status='expired',updated_at=? WHERE status IN ('queued','running') AND created_at<?", (now, now - 60))
        row = c.execute("SELECT * FROM reaction_probes WHERE status='queued' AND factory_bot_id=? ORDER BY created_at LIMIT 1",
                        (int(factory_bot_id),)).fetchone()
        if not row:
            c.commit(); return None
        c.execute("UPDATE reaction_probes SET status='running',updated_at=? WHERE id=? AND status='queued'", (now, row["id"]))
        c.commit()
        return dict(row)


def bridge_probe_finish(pid, account_id, ok, result_json):
    bridge_init(); now = int(_time.time())
    with _bridge_connect() as c:
        c.execute("UPDATE reaction_probes SET status=?,result=?,account_id=?,updated_at=? WHERE id=? AND status='running'",
                  ("done" if ok else "failed", str(result_json)[:6000], int(account_id), now, str(pid)))


def snow_get_game(gid):
    with db() as c:
        r = c.execute('SELECT * FROM snow_games WHERE id=?', (gid,)).fetchone()
        return dict(r) if r else None


def snow_game_players(gid):
    with db() as c:
        return c.execute('SELECT COUNT(*) FROM snow_game_players WHERE game_id=?', (gid,)).fetchone()[0]


def list_welcomes(aid):
    with db() as c:
        return [dict(r) for r in c.execute('SELECT chat_id,enabled,text,title FROM group_welcome WHERE account_id=? ORDER BY chat_id', (aid,)).fetchall()]


def del_welcome(aid, chat_id):
    with db() as c:
        return c.execute('DELETE FROM group_welcome WHERE account_id=? AND chat_id=?', (aid, int(chat_id))).rowcount


# ───────────────────────── ابزار پنل مالک: جستجوی کاربر، محرومیت، برف، انقضا ─────────────────────────
def bans_init():
    with db() as c:
        c.execute("CREATE TABLE IF NOT EXISTS bot_bans(user_id INTEGER PRIMARY KEY, banned_at INTEGER NOT NULL)")


def is_banned(uid):
    bans_init()
    with db() as c:
        return c.execute("SELECT 1 FROM bot_bans WHERE user_id=?", (int(uid),)).fetchone() is not None


def set_banned(uid, flag):
    bans_init()
    with db() as c:
        if flag:
            c.execute("INSERT OR REPLACE INTO bot_bans(user_id,banned_at) VALUES(?,?)", (int(uid), int(time.time())))
        else:
            c.execute("DELETE FROM bot_bans WHERE user_id=?", (int(uid),))


def accounts_of_user(uid):
    """حساب‌های یک کاربر: یا صاحب واقعی (user_id) یا کسی که اضافه کرده (added_by)."""
    with db() as c:
        return [dict(r) for r in c.execute("SELECT * FROM accounts WHERE user_id=? OR added_by=? ORDER BY id", (int(uid), int(uid))).fetchall()]


def snow_owner_adjust(uid, delta, by=0):
    """افزودن (delta>0) یا کسر (delta<0، حداکثر تا صفر) برف توسط مالک. → (برف اعمال‌شده، موجودی جدید)"""
    delta = int(delta)
    if delta == 0:
        return 0, snow_balance(uid)
    tx = f"owner_adj:{int(uid)}:{_secrets.token_hex(6)}"
    if delta > 0:
        snow_credit(uid, delta, "owner_grant", tx)
        return delta, snow_balance(uid)
    with db() as c:
        c.execute("BEGIN IMMEDIATE")
        c.execute("INSERT OR IGNORE INTO snow_wallets(user_id,balance) VALUES(?,0)", (int(uid),))
        bal = c.execute("SELECT balance FROM snow_wallets WHERE user_id=?", (int(uid),)).fetchone()[0]
        take = min(bal, -delta)
        if take > 0:
            c.execute("UPDATE snow_wallets SET balance=balance-? WHERE user_id=?", (take, int(uid)))
            c.execute("INSERT INTO snow_ledger(txid,user_id,delta,reason,created_at) VALUES(?,?,?,?,?)",
                      (tx, int(uid), -take, "owner_deduct", int(_time.time())))
        return -take, bal - take


def expire_now(aid):
    """اشتراک همین حالا تمام شود (پلن حفظ می‌شود)."""
    with db() as c:
        c.execute("UPDATE subscriptions SET expire_date=?, status='expired' WHERE account_id=?", (now_iso(), aid))
    return sub_info(aid)


def find_users(query, limit=8):
    """جستجوی کاربر: آیدی عددی، @یوزرنیم، شمارهٔ اکانت (تلفن)، یا بخشی از نام. → [{user_id, name, username, phone}]"""
    q = str(query or "").strip()
    if not q:
        return []
    snow_init_schema()
    out, seen = [], set()

    def push(uid, name="", username="", phone=""):
        if uid is None or int(uid) in seen:
            return
        seen.add(int(uid))
        out.append({"user_id": int(uid), "name": name or "", "username": username or "", "phone": phone or ""})

    digits = "".join(ch for ch in q if ch.isdigit())
    with db() as c:
        if q.lstrip("-").isdigit() or q.startswith("+") or (digits and digits == q.replace(" ", "").replace("+", "")):
            for r in c.execute("SELECT * FROM snow_users WHERE user_id=?", (int(digits or 0),)).fetchall():
                push(r["user_id"], r["name"], r["username"])
            for r in c.execute("SELECT * FROM accounts WHERE user_id=? OR added_by=?", (int(digits or 0), int(digits or 0))).fetchall():
                push(r["user_id"] or r["added_by"], r["first_name"] or "", r["username"] or "", r["phone"])
            tail = digits[1:] if digits.startswith("0") else digits           # 0912… ← 98912…
            if len(tail) >= 5:
                for r in c.execute("SELECT * FROM accounts WHERE REPLACE(phone,'+','') LIKE ? LIMIT ?", ("%" + tail, limit)).fetchall():
                    push(r["user_id"] or r["added_by"], r["first_name"] or "", r["username"] or "", r["phone"])
        else:
            u = q.lstrip("@").lower()
            for r in c.execute("SELECT * FROM snow_users WHERE username=? OR name LIKE ? LIMIT ?", (u, f"%{q}%", limit)).fetchall():
                push(r["user_id"], r["name"], r["username"])
            for r in c.execute("SELECT * FROM accounts WHERE LOWER(username)=? OR first_name LIKE ? LIMIT ?", (u, f"%{q}%", limit)).fetchall():
                push(r["user_id"] or r["added_by"], r["first_name"] or "", r["username"] or "", r["phone"])
    return out[:limit]


# ---------------- settings (key/value) ----------------
def get_setting(key, default=None):
    with db() as c:
        r = c.execute("SELECT value FROM settings WHERE key=?", (str(key),)).fetchone()
    return default if r is None else r[0]


def set_setting(key, value):
    with db() as c:
        c.execute("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", (str(key), str(value)))


def rx_expired_enabled():
    """همیشه روشن: هر اکانتِ دارای سشن معتبر (ON/OFF/منقضی) در ری‌اکشن مالک و سفارش ممبرگیر شرکت می‌کند. سوئیچ مالک حذف شد."""
    return True


# ====================================================================== v16
# ---------- سقف پاسخ خودکار (پنجرهٔ یک‌ساعته؛ در دیتابیس ذخیره می‌شود تا با ری‌استارت دور زده نشود)
_AR = {}          # aid -> [win_start, cnt, notified]  (کش رم؛ منبع حقیقت: جدول ar_usage)


def _ar_load(aid):
    st = _AR.get(aid)
    if st is None:
        with db() as c:
            r = c.execute("SELECT win_start,cnt,notified FROM ar_usage WHERE account_id=?", (aid,)).fetchone()
        st = _AR[aid] = [int(r[0]), int(r[1]), int(r[2])] if r else [0, 0, 0]
    return st


def _ar_save(aid, st):
    with db() as c:
        c.execute("INSERT INTO ar_usage(account_id,win_start,cnt,notified) VALUES(?,?,?,?) ON CONFLICT(account_id) DO UPDATE SET "
                  "win_start=excluded.win_start,cnt=excluded.cnt,notified=excluded.notified", (aid, st[0], st[1], st[2]))


def ar_limit(aid):
    return AR_LIMITS.get(tier_of(aid))


def ar_gate(aid):
    """قبل از ارسال پاسخ خودکار. → (مجاز؟, باید_اطلاع_بدهیم؟, ثانیهٔ_انتظار). پیام ردشده هرگز صف نمی‌شود."""
    lim = ar_limit(aid)
    if lim is None:
        return True, False, 0
    now = int(time.time())
    st = _ar_load(aid)
    if now - st[0] >= 3600:
        st[0], st[1], st[2] = 0, 0, 0
    if st[1] < lim:
        return True, False, 0
    wait = max(1, st[0] + 3600 - now)
    if not st[2]:
        st[2] = 1
        _ar_save(aid, st)
        return False, True, wait
    return False, False, wait


def ar_count(aid):
    """بعد از ارسال موفق: یک پاسخ واقعی شمرده می‌شود."""
    if ar_limit(aid) is None:
        return
    now = int(time.time())
    st = _ar_load(aid)
    if now - st[0] >= 3600 or not st[0]:
        st[0], st[1], st[2] = now, 0, 0
    st[1] += 1
    _ar_save(aid, st)


def ar_usage(aid):
    lim = ar_limit(aid)
    st = _ar_load(aid)
    now = int(time.time())
    if now - st[0] >= 3600:
        return 0, lim, 0
    return st[1], lim, max(0, st[0] + 3600 - now)


# ---------- برچسب اختصاصی پلن‌ها (نام خانوادگی اکانت)
def plan_label_cfg(tier):
    """(متن, روشن؟) برای یک پلن؛ مالک سلف‌ساز تعیین می‌کند."""
    t = norm_tier(tier)
    return (get_setting(f"plan_lbl:{t}", "") or "")[:64], str(get_setting(f"plan_lbl_on:{t}", "0")) == "1"


def set_plan_label(tier, text):
    set_setting(f"plan_lbl:{norm_tier(tier)}", (text or "").strip()[:64])


def toggle_plan_label(tier):
    t = norm_tier(tier)
    new = "0" if str(get_setting(f"plan_lbl_on:{t}", "0")) == "1" else "1"
    set_setting(f"plan_lbl_on:{t}", new)
    return new == "1"


def desired_plan_label(aid):
    """برچسبی که الان باید روی نام خانوادگی باشد؛ '' = چیزی نباید باشد (اشتراک تمام شده/خاموش بودن برچسب)."""
    if not sub_info(aid)["active"]:
        return ""
    text, on = plan_label_cfg(tier_of(aid))
    return text if (on and text) else ""


def label_state(aid):
    with db() as c:
        r = c.execute("SELECT orig_last,applied FROM plan_lbl_state WHERE account_id=?", (aid,)).fetchone()
    return (r[0], r[1]) if r else None


def set_label_state(aid, orig_last, applied):
    with db() as c:
        c.execute("INSERT INTO plan_lbl_state(account_id,orig_last,applied) VALUES(?,?,?) ON CONFLICT(account_id) DO UPDATE SET "
                  "orig_last=excluded.orig_last,applied=excluded.applied", (aid, orig_last or "", applied or ""))
