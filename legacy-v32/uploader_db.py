"""دیتابیس ربات آپلودر (sqlite3 استاندارد؛ بدون وابستگی). هر ربات دیتابیس مستقل خودش را دارد."""
import json
import os
import secrets
import sqlite3
import threading
import time
from contextlib import contextmanager

DB_PATH = os.getenv("DB_PATH", "data/uploader.db")
PERMS = {"up": "📤 آپلود فایل", "links": "🔗 مدیریت لینک‌ها", "cfg": "⚙️ تنظیمات", "stats": "📊 آمار"}
DEFAULTS = {"fj": "[]", "captcha": "0", "autodel": "0", "protect": "0", "ad_text": "", "ad_btn": "", "ad_url": "",
            "wide_on": "0", "welcome": "سلام 👋\nبرای دریافت فایل، لینک اختصاصی را باز کنید."}
_L = threading.RLock()
_C = {"c": None}

SCHEMA = """
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS admins(user_id INTEGER PRIMARY KEY, perms TEXT NOT NULL DEFAULT '', added_at REAL NOT NULL);
CREATE TABLE IF NOT EXISTS links(code TEXT PRIMARY KEY, creator_id INTEGER NOT NULL, created_at REAL NOT NULL, opens INTEGER NOT NULL DEFAULT 0,
  title TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS items(id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT NOT NULL, pos INTEGER NOT NULL, kind TEXT NOT NULL,
  file_id TEXT, body TEXT NOT NULL DEFAULT '');
CREATE INDEX IF NOT EXISTS idx_items_code ON items(code, pos);
CREATE TABLE IF NOT EXISTS users(user_id INTEGER PRIMARY KEY, first_seen REAL NOT NULL, captcha_ok INTEGER NOT NULL DEFAULT 0, deliveries INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS del_queue(id INTEGER PRIMARY KEY AUTOINCREMENT, chat_id INTEGER NOT NULL, message_id INTEGER NOT NULL, at REAL NOT NULL);
CREATE INDEX IF NOT EXISTS idx_del_at ON del_queue(at);
"""


def connect(path=None):
    p = path or DB_PATH
    d = os.path.dirname(p)
    if d:
        os.makedirs(d, exist_ok=True)
    c = sqlite3.connect(p, check_same_thread=False, isolation_level=None)
    c.row_factory = sqlite3.Row
    c.execute("PRAGMA journal_mode=WAL")
    c.execute("PRAGMA synchronous=NORMAL")
    c.execute("PRAGMA busy_timeout=5000")
    c.executescript(SCHEMA)
    _C["c"] = c
    return c


@contextmanager
def q():
    with _L:
        if _C["c"] is None:
            connect()
        yield _C["c"]


# ── تنظیمات ──
def get(k):
    with q() as c:
        r = c.execute("SELECT value FROM settings WHERE key=?", (k,)).fetchone()
    return r["value"] if r else DEFAULTS.get(k, "")


def put(k, v):
    with q() as c:
        c.execute("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", (k, str(v)))


def flag(k):
    return get(k) == "1"


def toggle(k):
    put(k, "0" if flag(k) else "1")
    return flag(k)


def fj_list():
    try:
        v = json.loads(get("fj") or "[]")
        return v if isinstance(v, list) else []
    except ValueError:
        return []


def fj_save(lst):
    put("fj", json.dumps(lst, ensure_ascii=False))


# ── ادمین‌ها ──
def admin_perms(uid):
    with q() as c:
        r = c.execute("SELECT perms FROM admins WHERE user_id=?", (int(uid),)).fetchone()
    return None if not r else {p for p in r["perms"].split(",") if p in PERMS}


def admin_set(uid, perms):
    with q() as c:
        c.execute("INSERT INTO admins(user_id,perms,added_at) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET perms=excluded.perms",
                  (int(uid), ",".join(sorted(p for p in perms if p in PERMS)), time.time()))


def admin_del(uid):
    with q() as c:
        c.execute("DELETE FROM admins WHERE user_id=?", (int(uid),))


def admins():
    with q() as c:
        return [(r["user_id"], {p for p in r["perms"].split(",") if p in PERMS}) for r in c.execute("SELECT * FROM admins ORDER BY added_at")]


def toggle_perm(uid, perm):
    cur = admin_perms(uid)
    if cur is None or perm not in PERMS:
        return None
    cur ^= {perm}
    admin_set(uid, cur)
    return cur


# ── لینک‌ها ──
def link_create(creator_id, items, title=""):
    """items: [(kind, file_id, body)]. خروجی: code."""
    code = secrets.token_urlsafe(6).replace("-", "a").replace("_", "b")
    with q() as c:
        c.execute("BEGIN")
        try:
            c.execute("INSERT INTO links(code,creator_id,created_at,title) VALUES(?,?,?,?)", (code, int(creator_id), time.time(), title[:60]))
            c.executemany("INSERT INTO items(code,pos,kind,file_id,body) VALUES(?,?,?,?,?)",
                          [(code, i, k, f, b) for i, (k, f, b) in enumerate(items)])
            c.execute("COMMIT")
        except Exception:
            c.execute("ROLLBACK")
            raise
    return code


def link_get(code):
    with q() as c:
        return c.execute("SELECT * FROM links WHERE code=?", (code,)).fetchone()


def link_items(code):
    with q() as c:
        return c.execute("SELECT kind,file_id,body FROM items WHERE code=? ORDER BY pos", (code,)).fetchall()


def link_open(code):
    with q() as c:
        c.execute("UPDATE links SET opens=opens+1 WHERE code=?", (code,))


def link_del(code):
    with q() as c:
        c.execute("DELETE FROM items WHERE code=?", (code,))
        return c.execute("DELETE FROM links WHERE code=?", (code,)).rowcount > 0


def links_page(offset=0, limit=8, creator=None):
    with q() as c:
        if creator is None:
            rows = c.execute("SELECT l.*, (SELECT COUNT(*) FROM items i WHERE i.code=l.code) n FROM links l ORDER BY created_at DESC LIMIT ? OFFSET ?", (limit, offset)).fetchall()
            total = c.execute("SELECT COUNT(*) FROM links").fetchone()[0]
        else:
            rows = c.execute("SELECT l.*, (SELECT COUNT(*) FROM items i WHERE i.code=l.code) n FROM links l WHERE creator_id=? ORDER BY created_at DESC LIMIT ? OFFSET ?",
                             (int(creator), limit, offset)).fetchall()
            total = c.execute("SELECT COUNT(*) FROM links WHERE creator_id=?", (int(creator),)).fetchone()[0]
    return rows, total


# ── کاربران ──
def user_touch(uid):
    with q() as c:
        c.execute("INSERT OR IGNORE INTO users(user_id,first_seen) VALUES(?,?)", (int(uid), time.time()))


def user_captcha_ok(uid):
    with q() as c:
        r = c.execute("SELECT captcha_ok FROM users WHERE user_id=?", (int(uid),)).fetchone()
    return bool(r and r["captcha_ok"])


def user_set_captcha(uid):
    user_touch(uid)
    with q() as c:
        c.execute("UPDATE users SET captcha_ok=1 WHERE user_id=?", (int(uid),))


def user_delivered(uid):
    with q() as c:
        c.execute("UPDATE users SET deliveries=deliveries+1 WHERE user_id=?", (int(uid),))


def stats():
    with q() as c:
        g = lambda s, *a: c.execute(s, a).fetchone()[0]
        return {"users": g("SELECT COUNT(*) FROM users"), "links": g("SELECT COUNT(*) FROM links"),
                "opens": g("SELECT COALESCE(SUM(opens),0) FROM links"), "items": g("SELECT COUNT(*) FROM items"),
                "today": g("SELECT COUNT(*) FROM users WHERE first_seen>?", time.time() - 86400)}


# ── صف حذف خودکار (ماندگار؛ با ری‌استارت از بین نمی‌رود) ──
def del_schedule(chat_id, message_ids, after_sec):
    at = time.time() + after_sec
    with q() as c:
        c.executemany("INSERT INTO del_queue(chat_id,message_id,at) VALUES(?,?,?)", [(int(chat_id), int(m), at) for m in message_ids])


def del_due(limit=100):
    with q() as c:
        return c.execute("SELECT * FROM del_queue WHERE at<=? ORDER BY at LIMIT ?", (time.time(), limit)).fetchall()


def del_done(ids):
    with q() as c:
        c.executemany("DELETE FROM del_queue WHERE id=?", [(i,) for i in ids])
