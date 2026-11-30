"""ربات مادر (کارخانه ربات‌ساز): ساخت، اجرا، پایش و مدیریت ربات‌های ممبرگیر و سلف‌ساز."""
import asyncio
import hashlib
import json
import logging
import os
import re
import secrets
import shutil
import sqlite3
import sys
import time
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path

from aiogram import Bot, Dispatcher, F
from aiogram.client.default import DefaultBotProperties
from aiogram.enums import ParseMode
from aiogram.exceptions import TelegramBadRequest
from aiogram.filters import Command, CommandStart
from aiogram.fsm.context import FSMContext
from aiogram.fsm.state import State, StatesGroup
from aiogram.fsm.storage.memory import MemoryStorage
from aiogram.types import CallbackQuery, ErrorEvent, FSInputFile, InlineKeyboardButton, InlineKeyboardMarkup, Message, MenuButtonWebApp, WebAppInfo

import factory_gamecfg as GCFG
import factory_ipcheck as IPC
import factory_ops as ops
import factory_wallet as WAL

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("factory")

APP_DIR = Path(__file__).resolve().parent

# ───────── تنظیمات داخل سورس (برای هاستی که امکان افزودن متغیر ندارد) ─────────
# اگر متغیر محیطی همین نام‌ها تنظیم شده باشد، همان اولویت دارد؛ وگرنه مقدار زیر استفاده می‌شود.
BUILTIN_FACTORY_TOKEN = "[REDACTED_BOT_TOKEN]"
BUILTIN_OWNER_ID = 7535343420


def _pick_root():
    """پوشهٔ داده: DATA_DIR اگر داده شده؛ وگرنه /data اگر وجود دارد و قابل نوشتن است؛ وگرنه کنار سورس (پوشهٔ data)."""
    env = os.getenv("DATA_DIR", "").strip()
    cands = [Path(env)] if env else [Path("/data"), APP_DIR / "data"]
    for p in cands:
        try:
            p.mkdir(parents=True, exist_ok=True)
            probe = p / ".w"
            probe.write_text("1")
            probe.unlink()
            return p
        except OSError:
            continue
    return APP_DIR / "data"


ROOT = _pick_root()
DB_PATH = Path(os.getenv("FACTORY_DB", str(ROOT / "factory.db")))
BOTS_DIR = Path(os.getenv("BOTS_DIR", str(ROOT / "bots")))
FACTORY_OWNER_ID = int(os.getenv("FACTORY_OWNER_ID", "") or BUILTIN_OWNER_ID)
FACTORY_TOKEN = os.getenv("FACTORY_BOT_TOKEN", "").strip() or BUILTIN_FACTORY_TOKEN
if not FACTORY_TOKEN or not FACTORY_OWNER_ID:
    raise SystemExit("توکن و آیدی مالک کارخونه تنظیم نشده است (BUILTIN_* بالای main.py).")

BACKUP_DIR = ROOT / "backups"
RESTORE_TMP = ROOT / "restore_tmp"
GITHUB_REPO = os.getenv("GITHUB_REPO", "").strip()
GITHUB_BRANCH = os.getenv("GITHUB_BRANCH", "main").strip() or "main"
GITHUB_TOKEN = os.getenv("GITHUB_TOKEN", "").strip()
START_TS = time.time()
ROOT.mkdir(parents=True, exist_ok=True)
BOTS_DIR.mkdir(parents=True, exist_ok=True)
BACKUP_DIR.mkdir(parents=True, exist_ok=True)

# فایل‌های هر نوع ربات: (نام در سورس مادر → نام در پوشهٔ ربات ساخته‌شده)
# ممبرگیر (python-telegram-bot): فقط وابسته به PTB؛ دیتابیس مستقل. (ممبرگیر قدیمیِ aiogram در v21 به‌کل حذف شد)
UPLOADER_FILES = {"uploader_main.py": "main.py", "uploader_db.py": "uploader_db.py"}
MEMBER13_FILES = {
    "member13_main.py": "main.py", "member13_config.py": "member13_config.py", "member13_db.py": "member13_db.py",
    "member13_core.py": "member13_core.py", "member13_ui.py": "member13_ui.py", "member13_router.py": "member13_router.py",
    "member13_handlers.py": "member13_handlers.py", "member13_admin.py": "member13_admin.py", "member13_ux.py": "member13_ux.py",
    "member13_ton.py": "member13_ton.py", "member13_levels.py": "member13_levels.py", "member13_account.py": "member13_account.py",
    "member13_acct_worker.py": "member13_acct_worker.py", "member13_quick.py": "member13_quick.py", "member13_smm.py": "member13_smm.py", "member13_fake.py": "member13_fake.py", "member13_advisor.py": "member13_advisor.py",
}
MEMBER_LEGACY_FILES = ["member_main.py", "member_config.py", "member_db.py", "member_core.py", "member_ui.py", "member_handlers.py", "member_admin.py",
                       "member_ton.py", "member_levels.py", "member_account.py", "member_ux.py", "member_services.py", "member_jobs.py", "member_keyboards.py",
                       "self_bridge.py", "member_reaction_utils.py"]  # فایل‌های ممبرگیر قدیمی؛ اگر در پوشهٔ ربات مانده باشند پاک می‌شوند
SELF_KINDS = ("selfbot",)
SELF_LEGACY_FILES = ["self13_main.py", "self13_botui.py", "self13_ui.py", "self13_compat.py", "self13_extras.py"]   # سلف‌ساز ۱۳ حذف شد
SELF_FILES = {
    "self_main.py": "main.py", "self_db.py": "self_db.py", "self_engine.py": "self_engine.py",
    "self_manager.py": "self_manager.py", "self_botui.py": "self_botui.py", "self_ui.py": "self_ui.py",
    "self_utils.py": "self_utils.py", "self_texts.py": "self_texts.py", "self_gifts.py": "self_gifts.py",
    "self_ton.py": "self_ton.py", "self_help.py": "self_help.py", "self_extras.py": "self_extras.py",
}
HUNTER_ZIP = "gift_hunter.zip"   # سورس کامل ربات شکار گیفت (یک فایل؛ موقع ساخت ربات باز می‌شود)
SP_ZIP = "saghipool.zip"   # سورس کامل ربات بازی ساقی‌پول
GM_ZIP = "group_manager.zip"   # سورس کامل ربات مدیریت گروه (یک فایل؛ موقع روشن‌شدن باز می‌شود)
MEDIA_ZIP = "media_search.zip"      # ربات جستجو و دانلودر مدیا (ربات + worker در یک پروسه)
ANON_ZIP = "anon_bot.zip"           # ربات چت ناشناس (لینک ناشناس، دوست‌یابی، نجوا)
CONTEST_ZIP = "contest_bot.zip"     # ربات قرعه‌کشی و مسابقه
STORE_ZIP = "store_builder.zip"     # ربات فروشگاه‌ساز
GAME_ZIP = "game_bot.zip"           # ربات بازی کوچک (برادر کوچک ساقی‌پول)
ULTRA_ZIP = "stars_giver.zip"       # ربات استارز گیر (دعوت ← 𝐒𝐓𝐀𝐑𝐒 ← برداشت)
REACT_ZIP = "reaction_bot.zip"      # شبکهٔ ری‌اکشن (فوق‌سبک)
KIND_NAME = {"selfbot": "سلف‌ساز", "gifthunter": "شکار گیفت", "groupmgr": "مدیریت گروه", "saghipool": "ساقی‌پول",
             "mediabot": "جستجوگر مدیا", "anonbot": "چت ناشناس", "contest": "قرعه‌کشی", "storebuilder": "فروشگاه‌ساز", "gamebot": "ربات بازی",
             "ultrabot": "استارز گیر", "reactionbot": "شبکه ری‌اکشن", "member13": "ممبرگیر", "uploader": "آپلودر"}
KIND_ICON = {"selfbot": "🧩", "gifthunter": "🎯", "groupmgr": "🛡", "saghipool": "🎰",
             "mediabot": "🎬", "anonbot": "🕵️", "contest": "🎁", "storebuilder": "🛒", "gamebot": "🎮", "ultrabot": "🌟", "reactionbot": "❤️", "member13": "🤖", "uploader": "📤"}
KIND_ZIP = {"gifthunter": HUNTER_ZIP, "groupmgr": GM_ZIP, "saghipool": SP_ZIP,
            "mediabot": MEDIA_ZIP, "anonbot": ANON_ZIP, "contest": CONTEST_ZIP, "storebuilder": STORE_ZIP, "gamebot": GAME_ZIP,
            "ultrabot": ULTRA_ZIP, "reactionbot": REACT_ZIP}
TOKEN_ONLY_KINDS = ("member13", "uploader", "groupmgr", "saghipool", "mediabot", "anonbot", "contest", "storebuilder", "gamebot", "ultrabot", "reactionbot")   # فقط آیدی مالک + توکن (بدون API ID/HASH)
KINDS_SQL = "('member','selfbot','gifthunter','groupmgr','saghipool','mediabot','anonbot','contest','storebuilder','gamebot','ultrabot','reactionbot','member13','uploader','self13')"

LOCK = asyncio.Lock()
PROCS = {}          # bot_id -> Process
STOPPING = set()    # توقف‌های عمدی (برای تشخیص کرش)
RESTARTS = {}       # bot_id -> [timestamps]
STATE = {"shutdown": False}
MARKET = {}         # poll_loop بازار (در build_dispatcher پر می‌شود)
_TASKS = set()


def _spawn(coro):
    t = asyncio.create_task(coro)
    _TASKS.add(t)
    t.add_done_callback(_TASKS.discard)
    return t


def now():
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


# ───────────────────────── دیتابیس ─────────────────────────
@contextmanager
def db():
    c = sqlite3.connect(DB_PATH, timeout=30)
    c.row_factory = sqlite3.Row
    try:
        c.execute("PRAGMA journal_mode=WAL")
        c.execute("PRAGMA busy_timeout=30000")
        yield c
        c.commit()
    finally:
        c.close()


def init_db():
    with db() as c:
        c.executescript("""
        CREATE TABLE IF NOT EXISTS access(
          user_id INTEGER PRIMARY KEY, granted_by INTEGER NOT NULL, created_at TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS bots(
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          kind TEXT NOT NULL CHECK(kind IN ('member','selfbot','gifthunter','groupmgr','saghipool','mediabot','anonbot','contest','storebuilder','gamebot','ultrabot','reactionbot','member13','uploader','self13')),
          owner_id INTEGER NOT NULL, bot_token TEXT NOT NULL, api_id INTEGER, api_hash TEXT,
          status TEXT NOT NULL DEFAULT 'stopped', pid INTEGER, path TEXT NOT NULL UNIQUE,
          created_at TEXT NOT NULL, last_error TEXT NOT NULL DEFAULT '');
        CREATE TABLE IF NOT EXISTS audit(
          id INTEGER PRIMARY KEY AUTOINCREMENT, actor_id INTEGER NOT NULL,
          action TEXT NOT NULL, bot_id INTEGER, detail TEXT, created_at TEXT NOT NULL);
        CREATE INDEX IF NOT EXISTS idx_bots_owner ON bots(owner_id);
        CREATE INDEX IF NOT EXISTS idx_audit_time ON audit(id);
        CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT NOT NULL DEFAULT '');
        """)
        sql = (c.execute("SELECT sql FROM sqlite_master WHERE name='bots'").fetchone() or [""])[0] or ""
        if "self13" not in sql:     # مهاجرت: نوع‌های جدید (SQLite امکان تغییر CHECK ندارد) ← جدول با همان ستون‌ها و دادهٔ کامل بازسازی می‌شود
            import re as _re
            old_cols = [r["name"] for r in c.execute("PRAGMA table_info(bots)")]
            new_sql = _re.sub(r"CHECK\s*\(\s*kind\s+IN\s*\([^)]*\)\s*\)", "CHECK(kind IN " + KINDS_SQL + ")", sql, count=1)
            if new_sql == sql:
                raise RuntimeError("bots table check constraint not found; migration aborted")
            snap = f"bots_old_{int(time.time())}"
            c.execute("PRAGMA legacy_alter_table=ON")
            c.execute(f"ALTER TABLE bots RENAME TO {snap}")
            c.execute(new_sql)
            c.execute(f"INSERT INTO bots({','.join(old_cols)}) SELECT {','.join(old_cols)} FROM {snap}")
            c.execute("PRAGMA legacy_alter_table=OFF")
            # Keep the complete pre-migration table as a safety snapshot. Never DROP
            # legacy bot data during automatic startup migrations.
            c.execute("CREATE INDEX IF NOT EXISTS idx_bots_owner_v3 ON bots(owner_id)")
        have = {r["name"] for r in c.execute("PRAGMA table_info(bots)")}
        if "created_by" not in have:
            c.execute("ALTER TABLE bots ADD COLUMN created_by INTEGER")
            c.execute("UPDATE bots SET created_by=owner_id WHERE created_by IS NULL")
        if "session" not in have:
            c.execute("ALTER TABLE bots ADD COLUMN session TEXT DEFAULT ''")
        if "username" not in have:
            c.execute("ALTER TABLE bots ADD COLUMN username TEXT DEFAULT ''")
        if "extra_sessions" not in have:  # اکانت‌های اضافهٔ اسکنر (آرایهٔ JSON از StringSession) برای ربات شکار گیفت
            c.execute("ALTER TABLE bots ADD COLUMN extra_sessions TEXT NOT NULL DEFAULT '[]'")
        if "desired" not in have:  # run | stop : وضعیتی که کاربر خواسته؛ بعد از ری‌استارت مادر همین بازیابی می‌شود
            c.execute("ALTER TABLE bots ADD COLUMN desired TEXT DEFAULT 'stop'")
            c.execute("UPDATE bots SET desired='run' WHERE status='running'")
        # Optional integrations are explicitly opt-in. Existing child bots keep their old behavior.
        if "allow_public_self" not in have:
            c.execute("ALTER TABLE bots ADD COLUMN allow_public_self INTEGER NOT NULL DEFAULT 0")
        if "member_self_reactions" not in have:
            c.execute("ALTER TABLE bots ADD COLUMN member_self_reactions INTEGER NOT NULL DEFAULT 0")
        if "member_selfbot_id" not in have:
            c.execute("ALTER TABLE bots ADD COLUMN member_selfbot_id INTEGER NOT NULL DEFAULT 0")
        if "tier" not in have:            # normal | pro ؛ ربات‌های قدیمی «pro» می‌مانند تا چیزی از آن‌ها گرفته نشود
            c.execute("ALTER TABLE bots ADD COLUMN tier TEXT NOT NULL DEFAULT 'pro'")
        if "expires_at" not in have:      # خالی = بدون انقضا
            c.execute("ALTER TABLE bots ADD COLUMN expires_at TEXT NOT NULL DEFAULT ''")
        if "expiry_warned" not in have:
            c.execute("ALTER TABLE bots ADD COLUMN expiry_warned INTEGER NOT NULL DEFAULT 0")
        if not c.execute("SELECT 1 FROM meta WHERE key='v21_cleanup'").fetchone():
            # v21: ممبرگیر قدیمی (aiogram) به‌کل حذف شد؛ سلف‌ساز ۱۳ هم حذف شد و ربات‌های موجودش همان «سلف‌ساز» می‌شوند (دیتابیس و سشن‌ها یکی است).
            for old in c.execute("SELECT id,path FROM bots WHERE kind='member'").fetchall():
                shutil.rmtree(old["path"], ignore_errors=True)
            c.execute("DELETE FROM bots WHERE kind='member'")
            c.execute("UPDATE bots SET kind='selfbot' WHERE kind='self13'")
            c.execute("INSERT OR REPLACE INTO meta(key,value) VALUES('v21_cleanup','1')")
        if not c.execute("SELECT 1 FROM meta WHERE key='m13_plans_v1'").fetchone():
            # ممبرگیر ۱۳ حالا سه پلن دارد (normal=رایگان محدود). ربات‌های ۱۳ که قبلاً با «normal» ساخته شده بودند همهٔ امکانات را داشتند ← سلطنتی می‌مانند.
            c.execute("UPDATE bots SET tier='pro' WHERE kind='member13' AND tier='normal'")
            c.execute("INSERT INTO meta(key,value) VALUES('m13_plans_v1','1')")
        c.execute("CREATE TABLE IF NOT EXISTS member_links(member_id INTEGER NOT NULL, selfbot_id INTEGER NOT NULL, PRIMARY KEY(member_id,selfbot_id))")
        c.execute("DELETE FROM member_links WHERE member_id NOT IN (SELECT id FROM bots) OR selfbot_id NOT IN (SELECT id FROM bots)")
        c.execute("INSERT OR IGNORE INTO access(user_id,granted_by,created_at) VALUES(?,?,?)",
                  (FACTORY_OWNER_ID, FACTORY_OWNER_ID, now()))


def rows(sql, args=()):
    with db() as c:
        return c.execute(sql, args).fetchall()


def one(sql, args=()):
    with db() as c:
        return c.execute(sql, args).fetchone()


def run(sql, args=()):
    with db() as c:
        c.execute(sql, args)


def audit(actor, action, bot_id=None, detail=""):
    run("INSERT INTO audit(actor_id,action,bot_id,detail,created_at) VALUES(?,?,?,?,?)",
        (actor, action, bot_id, str(detail)[:500], now()))


def _parse_sessions(raw):
    try:
        v = json.loads(raw or "[]")
    except (ValueError, TypeError):
        return []
    return [x for x in v if isinstance(x, str) and x] if isinstance(v, list) else []


def get_extra_sessions(bot_id):
    r = one("SELECT extra_sessions FROM bots WHERE id=?", (bot_id,))
    return _parse_sessions(r["extra_sessions"]) if r else []


def set_extra_sessions(bot_id, sessions):
    clean = [x for x in (sessions or []) if isinstance(x, str) and x]
    run("UPDATE bots SET extra_sessions=? WHERE id=?", (json.dumps(clean), bot_id))


def sess_fp(s):
    """اثرانگشت کوتاه و یک‌طرفه از سشن (برای نمایش و تأیید حذف؛ خود سشن هرگز نمایش داده نمی‌شود)."""
    return hashlib.sha256(s.encode()).hexdigest()[:8]


def get_uid_map(bot_id):
    try:
        d = json.loads(get_meta(f"xs_uid:{bot_id}", "{}") or "{}")
    except ValueError:
        d = {}
    return {str(k): int(v) for k, v in d.items() if isinstance(v, int)} if isinstance(d, dict) else {}


def set_uid_map(bot_id, d):
    set_meta(f"xs_uid:{bot_id}", json.dumps(d))


def is_exempt(uid):
    """مالک و افراد لیست «دسترسی‌ها» ربات را رایگان می‌سازند."""
    return uid == FACTORY_OWNER_ID or one("SELECT 1 FROM access WHERE user_id=?", (uid,)) is not None


def is_allowed(uid):
    """ربات مادر عمومی است (مالک می‌تواند از «مدیریت مالی» خصوصی‌اش کند)؛ کاربر مسدود هیچ‌کاری نمی‌تواند."""
    if uid == FACTORY_OWNER_ID:
        return True
    try:
        if WAL.is_banned(uid):
            return False
        if WAL.setting("public_mode", "1") == "1":
            return True
    except Exception:
        return is_exempt(uid)
    return is_exempt(uid)


# سطح‌ها: ممبرگیر رایگان/پولی/سلطنتی ؛ سلف‌ساز برنز/نقره/طلایی (مقدار ذخیره: normal | silver | pro)
TIER_OPTS = {"selfbot": [("normal", "🥉 برنز"), ("silver", "🥈 نقره"), ("pro", "🥇 طلایی")],
             "member13": [("normal", "🆓 رایگان"), ("silver", "💼 کاری"), ("pro", "👑 سلطنتی")],
             "uploader": [("normal", "🆓 رایگان"), ("pro", "💳 پولی")],
             "gamebot": [("normal", "🆓 رایگان"), ("pro", "💳 پولی")]}
TIER_INFO = {
    "gamebot": {"normal": "نسخهٔ رایگان ربات بازی؛ بدون هزینه",
                "pro": "نسخهٔ کامل ربات بازی با همهٔ امکانات"},
    "member13": {"normal": "فقط ممبرگیری بسته‌ای (۱۰/۲۵/۱۰۰) با مالیات ثابت ۲۰٪؛ پنل مالک محدود؛ فقط یک ماه رایگان (بعد باید «کاری» بخری)؛ جوین اجباری/کانال مالک کارخانه نمایش داده می‌شود",
                 "silver": "ممبرگیری کامل + ثبت آگهی دلخواه؛ مالک همه‌چیز و درصد مالیات را تنظیم می‌کند؛ بدون ری‌اکشن/استارز/لول",
                 "pro": "ممبرگیر پیشرفته با همهٔ قابلیت‌ها: لول، پرمیوم، استارز، ری‌اکشن، ممبر فیک و اتصال خودکار به سلف‌سازها"},
    "uploader": {"normal": "رایگان؛ تبلیغ و جوین اجباری مالک کارخانه روی ربات است (و صف سفارش‌های گسترده)",
                 "pro": "بدون تبلیغ و جوین اجباری کارخانه؛ امکان درآمد از گسترده"},
    "selfbot": {"normal": "حداکثر ۱۰ اکانت؛ فقط مالک و ادمین اکانت می‌سازند؛ خصوصی؛ پلن‌های Normal/Pro/Pro Max",
                "silver": "اکانت نامحدود؛ مالک/ادمین اکانت می‌سازند و می‌توانند ربات را عمومی کنند تا کاربران هم سلف بخرند؛ بدون پلن VIP",
                "pro": "همهٔ امکانات؛ پلن VIP هم برای اکانت‌های مالک، ادمین‌ها و کاربران"},
}


def tier_of(r):
    return (r["tier"] or "pro")


def tier_label(kind, t):
    return dict(TIER_OPTS.get(kind, [])).get(t, t)


def tier_rank(kind, t):
    ids = [x for x, _ in TIER_OPTS.get(kind, [])]
    return ids.index(t) if t in ids else len(ids)


def tier_pkey(kind, t):
    return WAL.tier_pkey(kind, t)


def tier_price(kind, t, cur):
    return WAL.tier_surcharge(kind, t, cur)


def tier_offered(kind, t):
    """سطح پایه همیشه هست؛ سطح بالاتر وقتی مالک برایش پلن (tpl) یا قیمت سطح گذاشته باشد."""
    return t == "normal" or bool(WAL.tier_plans_raw(kind, t)) or any(tier_price(kind, t, c_) for c_ in WAL.CURS)


def tiers_offered(kind):
    """سطح‌هایی که مالک برایشان قیمت گذاشته (به‌علاوهٔ پایه)."""
    return [(t, n) for t, n in TIER_OPTS.get(kind, []) if tier_offered(kind, t)]


def links_of(member_id):
    manual = [r["selfbot_id"] for r in rows("SELECT selfbot_id FROM member_links WHERE member_id=? ORDER BY selfbot_id", (member_id,))]
    m = one("SELECT tier FROM bots WHERE id=? AND kind='member13'", (member_id,))
    if m and tier_of(m) == "pro":                      # ممبرگیر حرفه‌ای: همهٔ سلف‌سازهای کارخانه خودکار متصل‌اند
        manual += [r["id"] for r in rows("SELECT id FROM bots WHERE kind='selfbot'")]
    return sorted(set(manual))


def pools_of(selfbot_id):
    manual = [r["member_id"] for r in rows("SELECT member_id FROM member_links WHERE selfbot_id=? ORDER BY member_id", (selfbot_id,))]
    manual += [r["id"] for r in rows("SELECT id FROM bots WHERE kind='member13' AND tier='pro'")]
    return sorted(set(manual))


_POOL_SIG = {"v": None}


def sync_pool_map():
    """فهرست «کدام سلف‌ساز به کدام ممبرگیر خدمت می‌دهد» را در دیتابیس پل می‌نویسد؛ سلف‌سازها زنده می‌خوانند (بدون ری‌استارت).
    اگر چیزی عوض نشده باشد اصلاً به دیسک نمی‌نویسد."""
    try:
        try:
            from factory_react import POOL as _RXP        # استخر بازار مینی‌اپ: همهٔ سلف‌سازها به آن خدمت می‌دهند
        except Exception:
            _RXP = 0
        pairs = sorted(set((sb["id"], mid) for sb in rows("SELECT id FROM bots WHERE kind='selfbot'") for mid in list(pools_of(sb["id"])) + ([_RXP] if _RXP else [])))
        sig = hashlib.md5(repr(pairs).encode()).hexdigest()
        if _POOL_SIG["v"] == sig:
            return
        con = sqlite3.connect(str(ROOT / "self_reaction_bridge.db"), timeout=20)
        try:
            con.execute("CREATE TABLE IF NOT EXISTS pool_map(selfbot_id INTEGER NOT NULL, member_id INTEGER NOT NULL, PRIMARY KEY(selfbot_id,member_id))")
            con.execute("DELETE FROM pool_map")
            for sid, mid in pairs:
                con.execute("INSERT OR IGNORE INTO pool_map(selfbot_id,member_id) VALUES(?,?)", (sid, mid))
            con.commit()
            _POOL_SIG["v"] = sig
        finally:
            con.close()
    except Exception:
        log.exception("sync_pool_map failed")


def can_manage(uid, r):
    return uid == FACTORY_OWNER_ID or uid in (r["owner_id"], r["created_by"])


# ───────────────────────── جوین اجباری همگانی (برای همهٔ ربات‌های ممبرگیر) ─────────────────────────
GJ_PORT = int(os.getenv("GJ_PORT", "18765"))
GJ_SECRET = hashlib.sha256(("gj:" + FACTORY_TOKEN).encode()).hexdigest()[:32]
GJ_MAX = 3
_GJ_CACHE = {}      # (uid, chat_id) -> (ts, joined)


def get_meta(key, default=""):
    r = one("SELECT value FROM meta WHERE key=?", (key,))
    return r["value"] if r else default


def set_meta(key, value):
    run("INSERT INTO meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", (key, str(value)))


def gj_load():
    try:
        d = json.loads(get_meta("global_join", "{}") or "{}")
    except ValueError:
        d = {}
    return {"on": bool(d.get("on")), "ch": list(d.get("ch") or [])[:GJ_MAX]}


def gj_save(d):
    set_meta("global_join", json.dumps({"on": bool(d["on"]), "ch": d["ch"][:GJ_MAX]}, ensure_ascii=False))


async def gj_joined(bot, chat_id, uid):
    """True/False؛ اگر ربات مادر نتواند بررسی کند None (آن‌وقت کاربر گیر نمی‌افتد)."""
    k = (uid, chat_id)
    hit = _GJ_CACHE.get(k)
    if hit and asyncio.get_event_loop().time() - hit[0] < (60 if hit[1] else 8):
        return hit[1]
    try:
        m = await bot.get_chat_member(chat_id, uid)
        ok = m.status in ("creator", "administrator", "member") or (m.status == "restricted" and getattr(m, "is_member", True))
    except TelegramBadRequest as e:
        t = str(e).lower()
        if "participant_id_invalid" in t or "user not found" in t:
            ok = False
        else:
            return None
    except Exception:
        return None
    if len(_GJ_CACHE) > 20000:
        _GJ_CACHE.clear()
    _GJ_CACHE[k] = (asyncio.get_event_loop().time(), ok)
    return ok


async def start_gj_server(bot):
    """سرویس محلی: ربات‌های ممبرگیر (فرزند) از اینجا می‌پرسند کاربر در کانال‌های جوین اجباری همگانی عضو است یا نه."""
    from aiohttp import web

    async def check(req):
        if req.headers.get("X-GJ") != GJ_SECRET:
            return web.json_response({"error": "forbidden"}, status=403)
        try:
            uid = int(req.query.get("uid", "0"))
        except ValueError:
            return web.json_response({"error": "uid"}, status=400)
        cfg = gj_load()
        missing = []
        if cfg["on"] and uid:
            for ch in cfg["ch"]:
                if await gj_joined(bot, ch["chat_id"], uid) is False:
                    missing.append({"title": ch.get("title") or "کانال", "url": ch.get("url") or ""})
        try:      # ممبرگیر رایگان: صف سفارش‌های گسترده یا کانال مالک (جوین‌های دستی مالک کنار می‌رود وقتی سفارش فعال است)
            br = one("SELECT id, kind, tier FROM bots WHERE id=?", (int(req.query.get("bot", "0")),)) if req.query.get("bot") else None
            if br and br["kind"] == "member13" and (br["tier"] or "") == "normal" and uid:
                import factory_wide
                missing = await factory_wide.free_missing(bot, br["id"], uid, gj_joined, missing)
        except Exception:
            log.exception("free member13 join")
        return web.json_response({"on": cfg["on"], "missing": missing,
                                  "channels": [{"title": c.get("title") or "کانال", "url": c.get("url") or ""} for c in cfg["ch"]] if cfg["on"] else []})

    app = web.Application()
    app.router.add_get("/gj/check", check)
    import factory_wide
    factory_wide.add_routes(app, bot, GJ_SECRET, lambda i: one("SELECT id, kind, tier, created_by FROM bots WHERE id=?", (i,)), gj_joined)
    runner = web.AppRunner(app)
    await runner.setup()
    await web.TCPSite(runner, "127.0.0.1", GJ_PORT).start()
    return runner


# ───────────────────────── رابط ─────────────────────────
LINE = "━━━━━━━━━━━━━━━━"


def esc(s):
    return str(s if s is not None else "").replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def btn(text, data=None, style="primary", url=None):
    kw = {"text": text, "style": style}
    if url:
        kw["url"] = url
    else:
        kw["callback_data"] = data
    return InlineKeyboardButton(**kw)


def kb(*rows_):
    return InlineKeyboardMarkup(inline_keyboard=[list(r) for r in rows_ if r])


def panel(title, *lines, hint=None):
    out = [f"<b>{title}</b>", LINE, *[l for l in lines if l is not None]]
    if hint:
        out += [LINE, hint]
    return "\n".join(out)


def status_icon(r):
    return {"running": "🟢", "error": "🔴", "stopped": "⚫"}.get(r["status"], "⚪")


def status_name(r):
    return {"running": "در حال اجرا", "error": "خطا", "stopped": "خاموش"}.get(r["status"], r["status"])


def greeting():
    try:
        from zoneinfo import ZoneInfo
        h = datetime.now(ZoneInfo(os.getenv("TIMEZONE", "Asia/Tehran"))).hour
    except Exception:
        h = datetime.now().hour
    return "🌅 صبح بخیر" if 5 <= h < 12 else "☀️ ظهر بخیر" if 12 <= h < 16 else "🌆 عصر بخیر" if 16 <= h < 20 else "🌙 شب بخیر"


def bar(n, total, width=10):
    if total <= 0:
        return "▱" * width
    k = round(width * n / total)
    return "▰" * k + "▱" * (width - k)


def kind_counts(rs):
    out = []
    for k in KIND_NAME:
        n = sum(1 for r in rs if r["kind"] == k)
        if n:
            out.append(f"{KIND_ICON[k]} {n}")
    return "  ".join(out) or "—"


def fmt_uptime(sec):
    sec = int(sec)
    d, sec = divmod(sec, 86400)
    h, sec = divmod(sec, 3600)
    m = sec // 60
    return (f"{d} روز " if d else "") + (f"{h} ساعت " if h else "") + f"{m} دقیقه"


def home_view(uid):
    is_owner = uid == FACTORY_OWNER_ID
    mine = rows("SELECT status, kind FROM bots WHERE created_by=? OR owner_id=?", (uid, uid))
    run_n = sum(1 for r in mine if r["status"] == "running")
    lines = [f"💰 {WAL.header(uid)}", f"{greeting()} · {'👑 مالک کارخانه' if is_owner else '👤 کاربر'}", "",
             f"🤖 <b>ربات‌های شما</b>: {len(mine)}   {bar(run_n, len(mine))}",
             f"   🟢 {run_n} روشن · ⚫ {len(mine) - run_n} خاموش/خطا",
             f"   {kind_counts(mine)}"]
    if is_owner:
        allb = rows("SELECT status, kind FROM bots")
        err = sum(1 for r in allb if r["status"] == "error")
        users = one("SELECT COUNT(*) n FROM access")["n"] - 1
        used, total = ops.disk(ROOT)
        lines += ["", f"🌐 <b>کل کارخانه</b>: {len(allb)}   {bar(sum(1 for r in allb if r['status'] == 'running'), len(allb))}",
                  f"   🟢 {sum(1 for r in allb if r['status'] == 'running')} روشن · 🔴 {err} خطا · 👥 {users} کاربر مجاز",
                  f"   {kind_counts(allb)}",
                  f"⏱ آپتایم مادر: {fmt_uptime(time.time() - START_TS)} · 💽 دیسک: {ops.human(used)} از {ops.human(total)}"]
        if err:
            lines.append(f"⚠️ <b>{err} ربات خطا دارند</b> ← «🗂 همهٔ ربات‌ها» ← فیلتر 🔴")
    guide = [f"➕ <b>ساخت ربات</b> — {len(KIND_NAME)} نوع: " + "، ".join(KIND_NAME.values()),
             "📋 <b>ربات‌های من</b> — روشن/خاموش، تمدید، ارتقا، لاگ"]
    if is_owner:
        guide += ["🗂 <b>همهٔ ربات‌ها</b> — ربات‌های همهٔ کاربران (فیلتر 🔴 خطادارها)",
                  "💰 <b>کیف پول</b> — شارژ، برداشت، انتقال، زیرمجموعه",
                  "🏦 <b>مالی و قیمت‌ها</b> — قیمت ساخت/اشتراک/پلن‌ها و برداشت‌ها",
                  "👥 <b>دسترسی ساخت</b> — افراد مجاز به ساخت رایگان",
                  "📊 <b>آمار و ابزارها</b> — آمار سرور، به‌روزرسانی همه، جوین اجباری، لاگ",
                  "💾 <b>بکاپ و انتقال</b> — یک فایل بکاپ؛ همان را بفرست تا همه‌چیز برگردد"]
    else:
        guide += ["💰 <b>کیف پول</b> — شارژ و پرداخت هزینه‌ها"]
    text = panel("🏭 کارخانه ربات‌ساز", *lines, "", *guide, hint="یک گزینه را انتخاب کنید 👇  (ℹ️ راهنما: توضیح هر ربات و پلن)")
    if is_owner:
        rows_ = [[btn("➕ ساخت ربات", "newmenu", "success"), btn("📋 ربات‌های من", "mine:0", "primary")],
                 [btn("🗂 همهٔ ربات‌ها" + (f" · 🔴{err}" if err else ""), "all:0", "danger" if err else "primary"), btn("💰 کیف پول", "w:menu", "success")],
                 [btn("🏦 مالی و قیمت‌ها", "mk:menu", "success"), btn("👥 دسترسی ساخت", "access:menu", "primary")],
                 [btn("📊 آمار و ابزارها", "stats", "primary"), btn("💾 بکاپ و انتقال", "bk:menu", "success")]]
    else:
        rows_ = [[btn("➕ ساخت ربات", "newmenu", "success"), btn("📋 ربات‌های من", "mine:0", "primary")],
                 [btn("💰 کیف پول", "w:menu", "success")]]
    app_url = (get_meta("ipcheck_url", "") or IPC.default_base()).rstrip("/") + "/app"
    if app_url.startswith("https://"):      # v26: دکمهٔ برنامه (مینی‌اپ) همیشه اولین ردیف پنل است
        rows_.insert(0, [InlineKeyboardButton(text="📱 باز کردن برنامه", web_app=WebAppInfo(url=app_url))])
    try:
        import factory_wide
        if factory_wide.enabled() or is_owner:
            rows_.append([btn("🌐 گسترده (درآمد از ممبر)", "wd:menu", "success")])
    except Exception:
        log.exception("wide button")
    rows_.append([btn("ℹ️ راهنما", "help", "primary"), btn("🔃 تازه‌سازی", "home", "primary")])
    return text, kb(*rows_)


def new_menu_view():
    text = panel("➕ ساخت ربات جدید",
                 "قیمت ساخت و اشتراک را در مرحلهٔ آخر می‌بینی؛ پرداخت از کیف پول (💎 تون یا ⭐ استارز) است.",
                 "🤖 <b>ممبرگیر</b> — فروشگاه و ممبرگیری با 🦄 یونی (رایگان / پولی / سلطنتی)",
                 "🧩 <b>سلف‌ساز</b> — سلف‌بات با اکانت شخصی؛ پنل مالک، وضعیت رنگی اکانت‌ها، روشن‌کردن همه، حذف نخاله‌ها، هشدار و گزارش",
                 "🎯 <b>شکار گیفت</b> — اسکن بازار و پست‌گذاری گیفت ارزان",
                 "🛡 <b>مدیریت گروه</b> — مدیریت کامل فارسی گروه",
                 "🎰 <b>ساقی‌پول</b> — بازی اقتصادی ساقی‌پول",
                 "🎬 <b>جستجوگر مدیا</b> — کتابخانهٔ فیلم/آهنگ/فایل با جستجو و اعلان",
                 "🕵️ <b>چت ناشناس</b> — لینک ناشناس، دوست‌یابی، نجوا و سکه",
                 "🎁 <b>قرعه‌کشی</b> — مسابقه و قرعه‌کشی با شرط عضویت",
                 "🛒 <b>فروشگاه‌ساز</b> — بازارچهٔ چندفروشنده با اسکرو و ارز 🛒",
                 "🎮 <b>ربات بازی</b> — بازی سبک و کم‌مصرف برای شلوغ‌کردن گروه‌ها",
                 "🌟 <b>استارز گیر</b> — دعوت دوستان ← Stars ← برداشت Premium/گیفت/NFT/Ultra",
                 "❤️ <b>شبکه ری‌اکشن</b> — ری‌اکشن خودکار روی پست کانال‌ها (فوق‌سبک)",
                 "📤 <b>آپلودر</b> — فایل/ویدیو/متن بفرست، لینک بگیر؛ جوین اجباری، کپچا، حذف خودکار، تبلیغ، ادمین",
                 hint="نوع ربات را انتخاب کنید 👇")
    return text, kb([btn("🤖 ممبرگیر", "new:member13", "success"), btn("🧩 سلف‌ساز", "new:selfbot", "primary")],
                    [btn("🎯 شکار گیفت", "new:gifthunter", "success"), btn("🛡 مدیریت گروه", "new:groupmgr", "success")],
                    [btn("🎰 ساقی‌پول", "new:saghipool", "success"), btn("🎬 جستجوگر مدیا", "new:mediabot", "success")],
                    [btn("🕵️ چت ناشناس", "new:anonbot", "success"), btn("🎁 قرعه‌کشی", "new:contest", "success")],
                    [btn("🛒 فروشگاه‌ساز", "new:storebuilder", "success"), btn("🎮 ربات بازی", "new:gamebot", "success")],
                    [btn("🌟 استارز گیر", "new:ultrabot", "success"), btn("❤️ شبکه ری‌اکشن", "new:reactionbot", "success")],
                    [btn("📤 آپلودر", "new:uploader", "success")],
                    [btn("ℹ️ راهنما", "help", "primary")],
                    [btn("🏠 خانه", "home", "danger")])


async def edit(c: CallbackQuery, text, markup=None):
    if c.message is None:
        return
    try:
        await c.message.edit_text(text, reply_markup=markup, disable_web_page_preview=True)
    except TelegramBadRequest as e:
        if "not modified" in str(e).lower():
            return
        await c.message.answer(text, reply_markup=markup, disable_web_page_preview=True)


# ───────────────────────── مدیریت پروسه‌ها ─────────────────────────
def log_path(r):
    return Path(r["path"]) / "bot.log"


def log_tail(r, lines=14, limit=1800):
    p = log_path(r)
    try:
        with open(p, "rb") as f:
            f.seek(0, os.SEEK_END)
            f.seek(max(f.tell() - 6000, 0))
            txt = f.read().decode("utf-8", "ignore")
    except OSError:
        return ""
    return "\n".join(txt.strip().splitlines()[-lines:])[-limit:]


def sync_source(r):
    """سورس آخرین نسخهٔ مادر را داخل پوشهٔ ربات کپی می‌کند (با هر روشن/ری‌استارت)."""
    src = Path(r["path"]) / "src"
    src.mkdir(parents=True, exist_ok=True)
    if r["kind"] in KIND_ZIP:
        import zipfile
        zname = KIND_ZIP[r["kind"]]
        with zipfile.ZipFile(APP_DIR / zname) as zf:      # سورس داخل یک فایل زیپ است تا ریپوی گیت‌هاب بدون پوشه بماند
            for n in zf.namelist():
                if n.startswith("/") or ".." in Path(n).parts:
                    raise RuntimeError("bad path in zip")
            zf.extractall(src)
        return
    files = UPLOADER_FILES if r["kind"] == "uploader" else MEMBER13_FILES if r["kind"] == "member13" else SELF_FILES
    for name, target in files.items():
        shutil.copy2(APP_DIR / name, src / target)
    keep = set(files.values())
    if r["kind"] == "member13":      # پوشهٔ src فقط فایل‌های خودش را دارد؛ فایل‌های ممبرگیر قدیمی/aiogram نباید بمانند
        for old in MEMBER_LEGACY_FILES:
            if old not in keep:
                (src / old).unlink(missing_ok=True)
        # دیتابیس قدیمی «member13_market.db» همان‌جا می‌ماند (اسم داخلی؛ داده‌ها حفظ می‌شوند)
    elif r["kind"] == "uploader":
        for old in list(MEMBER13_FILES.values()) + MEMBER_LEGACY_FILES:
            if old not in keep:
                (src / old).unlink(missing_ok=True)
    elif r["kind"] == "selfbot":     # باقی‌ماندهٔ سلف‌ساز ۱۳ (PTB) که به سلف‌ساز تبدیل شده
        for old in SELF_LEGACY_FILES:
            (src / old).unlink(missing_ok=True)


def is_expired(r):
    e = r["expires_at"] if "expires_at" in r.keys() else ""
    return bool(e) and e <= now()


def left_text(r):
    e = r["expires_at"] or ""
    if not e:
        return "بدون محدودیت"
    try:
        sec = (datetime.fromisoformat(e) - datetime.now(timezone.utc)).total_seconds()
    except ValueError:
        return "—"
    if sec <= 0:
        return "⛔ منقضی شده"
    d = int(sec // 86400)
    return f"{d} روز" if d >= 1 else f"{max(1, int(sec // 3600))} ساعت"


def extend_expiry(bot_id, days):
    """اشتراک را از «بیشینهٔ الان و پایان فعلی» به‌اندازهٔ days روز تمدید می‌کند."""
    from datetime import timedelta
    r = one("SELECT expires_at FROM bots WHERE id=?", (bot_id,))
    base = datetime.now(timezone.utc)
    if r and r["expires_at"]:
        try:
            base = max(base, datetime.fromisoformat(r["expires_at"]))
        except ValueError:
            pass
    new = (base + timedelta(days=int(days))).replace(microsecond=0).isoformat()
    run("UPDATE bots SET expires_at=?,expiry_warned=0 WHERE id=?", (new, bot_id))
    return new


def set_status(bot_id, status, err=None, pid=None):
    if err is None:
        run("UPDATE bots SET status=?,pid=? WHERE id=?", (status, pid, bot_id))
    else:
        run("UPDATE bots SET status=?,pid=?,last_error=? WHERE id=?", (status, pid, err[:500], bot_id))


NEW_KINDS = ("mediabot", "anonbot", "contest", "storebuilder", "gamebot", "ultrabot", "reactionbot")


def child_env_new(r, base):
    """متغیرهای محیطی ربات‌های جدید (قرارداد یکسان): DATA_DIR داخل پوشهٔ همان ربات (در بکاپ کامل مادر می‌آید) + TIMEZONE."""
    data = (base / "data").resolve()
    env = {"DATA_DIR": str(data), "TIMEZONE": os.getenv("TIMEZONE", "Asia/Tehran"),
           # کم‌مصرف: کش‌های کمتر برای malloc و بدون نوشتن pyc
           "MALLOC_ARENA_MAX": "2", "MALLOC_TRIM_THRESHOLD_": "65536", "PYTHONDONTWRITEBYTECODE": "1"}
    kind = r["kind"]
    if kind == "ultrabot":
        env.update(DB_PATH=str(data / "ultra_rewards.sqlite3"), PUBLIC_BOT_USERNAME=(r["username"] or ""),
                   IPCHECK_DB=str(ROOT / "ipcheck.sqlite3"), IPCHECK_BOT_ID=str(r["id"]), IPCHECK_KEY=IPC.child_key(r["id"]))
    if kind == "reactionbot":
        env.update(TRN_DATABASE_PATH=str(data / "trn.sqlite3"))
    if kind == "mediabot" and os.getenv("TMDB_API_KEY"):
        env["TMDB_API_KEY"] = os.getenv("TMDB_API_KEY", "")
    if kind == "anonbot":      # فقط polling (وبهوک و پورت مشترک نباید به ربات فرزند برسد)
        env.update(BUTTON_STYLES=os.getenv("BUTTON_STYLES", "1"), WEBHOOK_URL="", WEBHOOK_SECRET="")
    return env


# ───────────────────────── مدیریت هوشمند مصرف ربات مادر ─────────────────────────
IDLE_AFTER = 900          # ثانیه بدون هیچ تعاملی با مادر ← حالت کم‌مصرف
ACT = {"ts": time.time(), "idle": False}


def is_idle():
    return ACT["idle"]


def _malloc_trim():
    try:
        import ctypes
        ctypes.CDLL("libc.so.6").malloc_trim(0)
    except Exception:
        pass


async def idle_manager():
    """وقتی کسی با ربات مادر کار نمی‌کند، فقط خودِ مادر سبک می‌شود: حافظهٔ آزاد به سیستم‌عامل برمی‌گردد، کش‌ها خالی می‌شوند و
    حلقه‌های غیرضروری (مثل پایش واریز TON) کندتر می‌شوند. ربات‌های فرزند (پروسه‌های جدا) هیچ‌وقت خاموش یا دست‌کاری نمی‌شوند.
    با اولین تعامل کاربر، مادر فوراً به حالت عادی برمی‌گردد."""
    import gc
    while True:
        await asyncio.sleep(60 if not ACT["idle"] else 180)
        try:
            quiet = time.time() - ACT["ts"]
            if not ACT["idle"] and quiet >= IDLE_AFTER:
                ACT["idle"] = True
                gc.collect()
                _malloc_trim()
                log.info("mother idle: low-power mode (children untouched)")
            elif ACT["idle"] and quiet < IDLE_AFTER:
                ACT["idle"] = False
                log.info("mother active again")
            elif ACT["idle"]:
                _malloc_trim()
        except asyncio.CancelledError:
            raise
        except Exception:
            log.exception("idle_manager")


# ───────────────────────── دکمهٔ Menu تلگرام برای همهٔ ربات‌های فرزند ─────────────────────────
_MENU_DONE = set()

# فهرست دستورهای دکمهٔ آبی «Menu» هر نوع ربات. فقط دستورهایی که در سورس همان ربات واقعاً هندلر دارند.
# (public: برای همه، owner: اضافه برای مالک). ربات‌هایی که خودشان دستور می‌گذارند (مدیریت گروه، ساقی‌پول، استارز گیر) دست‌نخورده می‌مانند.
KIND_CMDS = {
    "member13": ([("start", "▶️ شروع و منوی اصلی"), ("menu", "🏠 منوی اصلی"), ("cancel", "❌ لغو عملیات جاری")], []),
    "selfbot": ([("start", "▶️ شروع و منوی اصلی"), ("panel", "📱 پنل سلف"), ("cancel", "❌ لغو عملیات جاری")], []),
    "gifthunter": ([("start", "▶️ شروع و منوی اصلی")], [("panel", "⚙️ پنل مدیریت")]),
    "mediabot": ([("start", "▶️ شروع و جستجو"), ("cancel", "❌ لغو عملیات جاری")], []),
    "anonbot": ([("start", "▶️ شروع چت ناشناس")], []),
    "contest": ([("start", "▶️ شروع و منوی اصلی"), ("cancel", "❌ لغو عملیات جاری"), ("privacy_delete", "🗑 حذف داده‌های من")], [("panel", "⚙️ پنل مدیریت")]),
    "storebuilder": ([("start", "▶️ شروع و منوی اصلی"), ("cancel", "❌ لغو عملیات جاری")], []),
    "gamebot": ([("start", "▶️ شروع و منوی اصلی")], []),
    "uploader": ([("start", "▶️ شروع")], [("panel", "⚙️ پنل مدیریت"), ("cancel", "❌ لغو عملیات جاری")]),
    "reactionbot": ([("start", "▶️ شروع و منوی اصلی"), ("emojis", "😀 ایموجی‌های شبکه"), ("referrals", "👥 دعوت‌های من"),
                     ("trn_optin", "🔔 دریافت اطلاعیه‌ها"), ("trn_optout", "🔕 لغو اطلاعیه‌ها")], [("panel", "⚙️ پنل مدیریت"), ("cancel", "❌ لغو عملیات در انتظار")]),
}
MOTHER_CMDS = ([("start", "▶️ شروع و منوی اصلی")], [("panel", "⚙️ پنل مدیریت کارخانه"), ("cancel", "❌ لغو عملیات جاری")])


async def apply_menu(token, kind, owner_id):
    """دستورهای Menu را ثبت و دکمهٔ آبی Menu را روی «commands» می‌گذارد. اگر ربات منوی وب‌اپ (آپ) دارد، همان آپ دست‌نخورده می‌ماند."""
    import aiohttp
    base = f"https://api.telegram.org/bot{token}/"
    async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=15)) as s:
        async def call(method, payload=None):
            async with s.post(base + method, json=payload or {}) as resp:
                return await resp.json()
        pub, own = KIND_CMDS.get(kind, MOTHER_CMDS if kind == "mother" else (None, None)) if kind != "mother" else MOTHER_CMDS
        mk = lambda lst: [{"command": c, "description": d} for c, d in lst]
        if pub is not None:
            await call("setMyCommands", {"commands": mk(pub)})
            if own:
                await call("setMyCommands", {"commands": mk(pub + own), "scope": {"type": "chat", "chat_id": int(owner_id)}})
        else:                                           # ربات‌هایی که خودشان دستور دارند: فقط /start تضمین می‌شود
            cmds = ((await call("getMyCommands")) or {}).get("result") or []
            if not any(c.get("command") == "start" for c in cmds):
                cmds = [{"command": "start", "description": "▶️ شروع و منوی اصلی"}] + [c for c in cmds if c.get("command") != "start"]
                await call("setMyCommands", {"commands": cmds[:100]})
        cur = await call("getChatMenuButton")
        res = (cur or {}).get("result") or {}
        ctype = res.get("type", "default")
        if ctype != "web_app" and ctype != "commands":   # آپ (وب‌اپ) دارد ← همان آپ باز می‌شود؛ وگرنه فهرست دستورها
            await call("setChatMenuButton", {"menu_button": {"type": "commands"}})
        # v26: دکمهٔ آپ بدون اسم → اسم «باز کردن برنامه» (همان آدرس؛ هم پیش‌فرض هم چت مالک)
        targets = [None] + ([int(owner_id)] if owner_id else [])
        for chat_id in targets:
            try:
                r = await call("getChatMenuButton", {"chat_id": chat_id} if chat_id else None)
                mb = (r or {}).get("result") or {}
                wa = mb.get("web_app") or {}
                if mb.get("type") == "web_app" and wa.get("url") and not str(mb.get("text") or "").strip():
                    payload = {"menu_button": {"type": "web_app", "text": "باز کردن برنامه", "web_app": {"url": wa["url"]}}}
                    if chat_id:
                        payload["chat_id"] = chat_id
                    await call("setChatMenuButton", payload)
            except Exception:
                pass


async def ensure_menu_button(bot_id, delay=8):
    """دکمهٔ Menu آبی کنار محل تایپ هر ربات: دستورهای واقعی همان ربات (یا آپ، اگر ربات آپ دارد). برای هر ربات یک‌بار در هر اجرا."""
    if bot_id in _MENU_DONE or get_meta("menu_button", "1") != "1":
        return
    await asyncio.sleep(delay)                     # اگر خود ربات هنگام راه‌اندازی دستور می‌گذارد، اول آن تمام شود
    r = one("SELECT bot_token, kind, owner_id FROM bots WHERE id=?", (bot_id,))
    if not r or not r["bot_token"]:
        return
    try:
        await apply_menu(r["bot_token"], r["kind"], r["owner_id"])
        _MENU_DONE.add(bot_id)
    except asyncio.CancelledError:
        raise
    except Exception as e:
        log.warning("menu button for bot %s failed: %s", bot_id, type(e).__name__)


async def start_child(bot_id):
    r = one("SELECT * FROM bots WHERE id=?", (bot_id,))
    if not r:
        return False, "ربات پیدا نشد."
    if is_expired(r):
        set_status(bot_id, "stopped")
        return False, "⛔ اشتراک این ربات تمام شده؛ از «مدیریت ربات ← تمدید» اشتراک را تمدید کنید."
    async with LOCK:
        p = PROCS.get(bot_id)
        if p and p.returncode is None:
            return True, ""
        try:
            sync_source(r)
        except Exception as e:
            set_status(bot_id, "error", f"copy failed: {e}")
            return False, f"کپی سورس ناموفق: {e}"
        env = os.environ.copy()
        for k in ("FACTORY_BOT_TOKEN", "FACTORY_OWNER_ID", "FACTORY_DB", "MTPROTO_SESSION_STRING", "MTPROTO_EXTRA_SESSIONS"):
            env.pop(k, None)  # ربات‌های فرزند نباید توکن مادر را ببینند
        # کم‌مصرف برای همهٔ ربات‌های فرزند: آرنای malloc کمتر + برگرداندن حافظهٔ آزاد به سیستم + بدون pyc
        env.setdefault("MALLOC_ARENA_MAX", "2")
        env.setdefault("MALLOC_TRIM_THRESHOLD_", "65536")
        env.setdefault("PYTHONDONTWRITEBYTECODE", "1")
        env.update(PYTHONUNBUFFERED="1", BOT_TOKEN=r["bot_token"], OWNER_ID=str(r["owner_id"]), ADMIN_ID=str(r["owner_id"]),
                   BOT_TIER=r["tier"] or "pro")
        base = Path(r["path"])
        if r["kind"] in SELF_KINDS:
            env.update(API_ID=str(r["api_id"]), API_HASH=r["api_hash"] or "", DB_PATH=str(base / "self_bot.db"),
                       TIMEZONE=os.getenv("TIMEZONE", "Asia/Tehran"),
                       ALLOW_PUBLIC_SELF="1",      # دکمهٔ «عمومی / خصوصی» همیشه در پنل مالک سلف‌ساز هست
                       SELF_BRIDGE_DB=str(ROOT / "self_reaction_bridge.db"), SELF_BRIDGE_BOT_ID=str(r["id"]),
                       SELF_BRIDGE_POOLS=",".join(str(x) for x in pools_of(r["id"])))
        elif r["kind"] == "gifthunter":
            (base / "data").mkdir(exist_ok=True)
            env.update(API_ID=str(r["api_id"] or ""), API_HASH=r["api_hash"] or "", MTPROTO_SESSION_STRING=r["session"] or "",
                       MTPROTO_EXTRA_SESSIONS=json.dumps(_parse_sessions(r["extra_sessions"])),
                       DATABASE_URL="sqlite:///" + str(base / "data" / "gifts.db"), MTPROTO_SESSION_PATH=str(base / "data" / "mtproto"))
        elif r["kind"] == "saghipool":
            (base / "data").mkdir(exist_ok=True)
            env.update(SAGHI_DATA_DIR=str(base / "data"))        # دیتابیس هر ساقی‌پول جدا و داخل پوشهٔ خودش (برای بکاپ)
        elif r["kind"] == "groupmgr":
            (base / "data").mkdir(exist_ok=True)
            env.update(DATABASE_URL="sqlite:///" + str(base / "data" / "bot.db"), DATA_DIR=str(base / "data"),
                       DEFAULT_TIMEZONE=os.getenv("TIMEZONE", "Asia/Tehran"))
        elif r["kind"] in NEW_KINDS:
            (base / "data").mkdir(exist_ok=True)
            env.update(child_env_new(r, base))
        elif r["kind"] == "uploader":
            (base / "data").mkdir(exist_ok=True)
            env.update(DB_PATH=str(base / "data" / "uploader.db"), BOT_USERNAME=r["username"] or "", FACTORY_BOT_ID=str(r["id"]),
                       GJ_URL=f"http://127.0.0.1:{GJ_PORT}", GJ_SECRET=GJ_SECRET)
        elif r["kind"] == "member13":
            (base / "data").mkdir(exist_ok=True)      # دیتابیس مستقل: data/member13_market.db (اسم داخلی؛ داده‌ها حفظ می‌شود)
            env.update(DB_PATH=str(base / "data" / "member13_market.db"), BOT_USERNAME=r["username"] or "",
                       GJ_URL=f"http://127.0.0.1:{GJ_PORT}", GJ_SECRET=GJ_SECRET,
                       SELF_REACTIONS_ENABLED="1" if tier_of(r) == "pro" else "0",
                       SELF_BRIDGE_DB=str(ROOT / "self_reaction_bridge.db"), SELF_BRIDGE_BOT_ID=str(r["id"] if tier_of(r) == "pro" or links_of(r["id"]) else 0),
                       MEMBER_FACTORY_BOT_ID=str(r["id"]), BUTTON_STYLES=os.getenv("BUTTON_STYLES", "1"), WEBHOOK_URL="", WEBHOOK_SECRET="")
        lp = log_path(r)
        try:
            if lp.exists() and lp.stat().st_size > 2_000_000:
                lp.replace(lp.with_suffix(".log.1"))
            lf = open(lp, "ab")
        except OSError as e:
            return False, f"فایل لاگ باز نشد: {e}"
        try:
            lf.write(f"\n===== start {now()} =====\n".encode())
            lf.flush()
            p = await asyncio.create_subprocess_exec(sys.executable, "main.py", cwd=str(base / "src"), env=env,
                                                     stdout=lf, stderr=asyncio.subprocess.STDOUT)
        except Exception as e:
            set_status(bot_id, "error", str(e))
            return False, str(e)
        finally:
            lf.close()
        PROCS[bot_id] = p
        run("UPDATE bots SET status='running',pid=?,last_error='',desired='run' WHERE id=?", (p.pid, bot_id))
        t = asyncio.create_task(watch_process(bot_id, p))
        _TASKS.add(t)
        t.add_done_callback(_TASKS.discard)
        if bot_id not in _MENU_DONE:
            _spawn(ensure_menu_button(bot_id))
        return True, ""


def mem_snapshot():
    """(آزاد MB, سقف MB یا None) — از cgroup (v2/v1) و در نبودش /proc/meminfo. فقط خواندن سبک."""
    def rd(path):
        try:
            v = open(path).read().strip()
            return None if v == "max" else int(v)
        except Exception:
            return None
    lim = rd("/sys/fs/cgroup/memory.max") or rd("/sys/fs/cgroup/memory/memory.limit_in_bytes")
    cur = rd("/sys/fs/cgroup/memory.current") or rd("/sys/fs/cgroup/memory/memory.usage_in_bytes")
    if lim and cur is not None and lim < (1 << 50):
        return max(0, (lim - cur) // 1048576), lim // 1048576
    try:
        for ln in open("/proc/meminfo"):
            if ln.startswith("MemAvailable:"):
                return int(ln.split()[1]) // 1024, None
    except Exception:
        pass
    return None, lim // 1048576 if lim else None


def describe_exit(rc):
    """کد خروج را برای کاربر قابل‌فهم می‌کند. سیگنال ۹ (−9/137) یعنی سیستم‌عامل پروسه را کشته (معمولاً کمبود رم)."""
    import signal as _sg
    sig = -rc if rc < 0 else (rc - 128 if rc > 128 else 0)
    if sig:
        try:
            nm = _sg.Signals(sig).name
        except Exception:
            nm = str(sig)
        extra = " — معمولاً یعنی رم سرور تمام شده و سیستم‌عامل ربات را کشته (OOM)" if sig == 9 else ""
        return f"پروسه با سیگنال {nm} کشته شد (exit {rc}){extra}"
    return f"exit code {rc}"


async def wait_headroom(need_mb=220, max_wait=45):
    """پیش از بالا آوردن یک ربات صبر می‌کند تا رمِ آزاد کافی باشد (حداکثر max_wait ثانیه) تا استارت همزمان همه‌چیز جهش رم و OOM نسازد."""
    t = 0
    while t < max_wait:
        free, _ = mem_snapshot()
        if free is None or free >= need_mb:
            return
        await asyncio.sleep(3)
        t += 3


async def watch_process(bot_id, p):
    """منتظر پایان پروسه می‌ماند؛ در صورت کرش (نه توقف عمدی) با تأخیر دوباره بالا می‌آورد."""
    rc = await p.wait()
    intentional = p.pid in STOPPING
    STOPPING.discard(p.pid)
    current = PROCS.get(bot_id)
    if current is p:
        PROCS.pop(bot_id, None)
    if STATE["shutdown"] or intentional or (current is not None and current is not p):
        return  # توقف عمدی/جایگزین‌شده/خاموشی مادر: وضعیت را کسی که متوقف کرده ثبت می‌کند
    r = one("SELECT * FROM bots WHERE id=?", (bot_id,))
    if not r:
        return
    if rc == 0:
        set_status(bot_id, "stopped")
        return
    free, lim = mem_snapshot()
    why = describe_exit(rc) + (f" | رم آزاد ≈ {free}MB" + (f" از {lim}MB" if lim else "") if free is not None else "")
    tail = (log_tail(r, 6, 450) or "") + "\n⚠️ " + why
    tail = tail.strip()
    set_status(bot_id, "error", tail)
    if r["desired"] != "run":
        return
    t0 = asyncio.get_event_loop().time()
    hist = [t for t in RESTARTS.get(bot_id, []) if t > t0 - 600] + [t0]
    RESTARTS[bot_id] = hist
    if len(hist) > 5:
        set_status(bot_id, "error", "ربات مدام کرش می‌کند و راه‌اندازی خودکار متوقف شد.\n" + tail)
        return
    log.warning("bot %s crashed (rc=%s); restart #%s", bot_id, rc, len(hist))
    await asyncio.sleep(3 * len(hist))
    await wait_headroom()
    if not STATE["shutdown"] and one("SELECT desired FROM bots WHERE id=?", (bot_id,)) and \
            one("SELECT desired FROM bots WHERE id=?", (bot_id,))["desired"] == "run":
        await start_child(bot_id)


async def stop_child(bot_id, user_request=True):
    async with LOCK:
        p = PROCS.get(bot_id)
        if user_request:
            run("UPDATE bots SET desired='stop' WHERE id=?", (bot_id,))
        if p and p.returncode is None:
            STOPPING.add(p.pid)
            p.terminate()
            try:
                await asyncio.wait_for(p.wait(), 8)
            except asyncio.TimeoutError:
                p.kill()
                await p.wait()
        PROCS.pop(bot_id, None)
    set_status(bot_id, "stopped")


async def start_checked(bot_id):
    """بعد از روشن کردن چند ثانیه صبر می‌کند تا اگر ربات فوراً کرش کرد، خطا را همان لحظه نشان دهیم."""
    ok, msg = await start_child(bot_id)
    if not ok:
        return False, msg
    await asyncio.sleep(3)
    p = PROCS.get(bot_id)
    if p is None or p.returncode is not None:
        r = one("SELECT * FROM bots WHERE id=?", (bot_id,))
        return False, log_tail(r, 8, 700) or "ربات بلافاصله بسته شد."
    return True, ""


async def delete_child(bot_id, actor):
    r = one("SELECT * FROM bots WHERE id=?", (bot_id,))
    if not r:
        return False, "ربات پیدا نشد."
    if not can_manage(actor, r):
        return False, "دسترسی ندارید."
    await stop_child(bot_id)
    if r["kind"] in SELF_KINDS:
        linked = rows("SELECT b.id,b.status FROM bots b JOIN member_links l ON l.member_id=b.id WHERE l.selfbot_id=?", (bot_id,))
        run("DELETE FROM member_links WHERE selfbot_id=?", (bot_id,))
        for linked_row in linked:
            if linked_row["status"] == "running":
                await stop_child(int(linked_row["id"]), user_request=False)
                ok, err = await start_checked(int(linked_row["id"]))
                if not ok:
                    log.warning("member bot %s failed restart after linked selfbot deletion: %s", linked_row["id"], err)
    shutil.rmtree(r["path"], ignore_errors=True)
    run("DELETE FROM member_links WHERE member_id=?", (bot_id,))
    run("DELETE FROM bots WHERE id=?", (bot_id,))   # اکانت‌های اضافه (extra_sessions) داخل همین ردیف‌اند
    run("DELETE FROM meta WHERE key=?", (f"xs_uid:{bot_id}",))
    audit(actor, "delete", bot_id, r["kind"])
    return True, "ربات حذف شد."


async def restart_child(bot_id):
    """بعد از تغییر اکانت‌ها: اگر ربات قرار است روشن باشد، ری‌استارت می‌شود؛ ربات خاموش دست‌نخورده می‌ماند."""
    r = one("SELECT desired FROM bots WHERE id=?", (bot_id,))
    if not r or r["desired"] != "run":
        return True, ""
    await stop_child(bot_id)
    return await start_checked(bot_id)


async def session_uid(session, api_id, api_hash):
    """شناسهٔ کاربری تلگرام یک StringSession (یا None اگر نشد). اتصال موقت و کوتاه."""
    cl = None
    try:
        from telethon import TelegramClient
        from telethon.sessions import StringSession
        cl = TelegramClient(StringSession(session), int(api_id), api_hash)
        await asyncio.wait_for(cl.connect(), 20)
        me = await asyncio.wait_for(cl.get_me(), 20)
        return me.id if me else None
    except Exception:
        return None
    finally:
        if cl is not None:
            try:
                await cl.disconnect()
            except Exception:
                pass


async def create_child(kind, owner_id, creator_id, token, api_id=None, api_hash=None, session=None, tier="pro", days=0):
    if token == FACTORY_TOKEN:
        return None, "این توکن مربوط به ربات مادر است؛ یک ربات جدید از BotFather بسازید."
    if one("SELECT id FROM bots WHERE bot_token=?", (token,)):
        return None, "این توکن قبلاً برای یک ربات دیگر ثبت شده است."
    check = Bot(token)
    try:
        me = await check.get_me()
    except Exception:
        return None, "توکن نامعتبر است یا تلگرام آن را نپذیرفت."
    finally:
        await check.session.close()
    base = BOTS_DIR / f"bot_{secrets.token_hex(6)}"
    (base / "src").mkdir(parents=True)
    with db() as c:
        cur = c.execute("INSERT INTO bots(kind,owner_id,created_by,bot_token,api_id,api_hash,username,path,created_at,session,tier,allow_public_self) "
                        "VALUES(?,?,?,?,?,?,?,?,?,?,?,1)", (kind, owner_id, creator_id, token, api_id, api_hash, me.username or "", str(base), now(), session or "", tier))
        bid = cur.lastrowid
    audit(creator_id, "create", bid, f"{kind} owner={owner_id} @{me.username} tier={tier} days={days}")
    if days:
        extend_expiry(bid, days)
    sync_pool_map()
    ok, msg = await start_checked(bid)
    return bid, (me.username or str(me.id)), ok, msg


# ───────────────────────── بکاپ / بازیابی / به‌روزرسانی ─────────────────────────
OPS_BUSY = {"restore": False, "update": False, "backup": False}


def all_bot_rows():
    return [dict(r) for r in rows("SELECT * FROM bots ORDER BY id")]


async def make_backup(only_bot=None, note=""):
    """zip را در پس‌زمینه می‌سازد و فهرست تکه‌های قابل ارسال را برمی‌گرداند."""
    bots = all_bot_rows()
    loop = asyncio.get_running_loop()
    path = await loop.run_in_executor(None, lambda: ops.build_backup(DB_PATH, bots, APP_DIR, BACKUP_DIR, only_bot=only_bot, note=note, bridge_db=ROOT / "self_reaction_bridge.db"))
    return await loop.run_in_executor(None, ops.split_parts, path)


def prune_backups(keep=7):
    files = sorted(BACKUP_DIR.glob("saghi_backup_*"), key=lambda p: p.stat().st_mtime, reverse=True)
    groups = {}
    for f in files:
        groups.setdefault(f.name.split(".zip")[0], []).append(f)
    for old in list(groups)[keep:]:
        for f in groups[old]:
            f.unlink(missing_ok=True)


async def send_files(bot, chat_id, parts, caption):
    total = len(parts)
    for i, p in enumerate(parts, 1):
        cap = caption + (f"\n📦 بخش {i} از {total}" if total > 1 else "")
        await bot.send_document(chat_id, FSInputFile(p), caption=cap[:1000])


def backup_caption(kind="all"):
    n = one("SELECT COUNT(*) n FROM bots")["n"]
    return (f"💾 <b>بکاپ {'کامل ربات مادر' if kind == 'all' else 'ربات'}</b>\n🕒 {now()[:16].replace('T', ' ')} UTC · 🤖 {n} ربات\n"
            "📥 برای بازگردانی: «💾 بکاپ و انتقال ← 📥 بازگردانی» را بزن و <b>همین فایل</b> را بفرست.\n"
            "⚠️ شامل توکن‌ها و سشن‌هاست؛ جایی عمومی نگذارید.")


def last_backup_text():
    ts = get_meta("last_backup_at", "")
    return ts[:16].replace("T", " ") + " UTC" if ts else "هنوز گرفته نشده"


async def do_backup_to(bot, chat_id, note="manual"):
    if OPS_BUSY["backup"]:
        return False
    OPS_BUSY["backup"] = True
    try:
        parts = await make_backup(note=note)
        await send_files(bot, chat_id, parts, backup_caption())
        set_meta("last_backup_at", now())
        prune_backups()
        return True
    finally:
        OPS_BUSY["backup"] = False


async def auto_backup_loop(bot):
    """بکاپ خودکار روزانه برای مالک (اگر روشن باشد)."""
    await asyncio.sleep(90)
    while not STATE["shutdown"]:
        try:
            if get_meta("auto_backup", "0") == "1":
                last = get_meta("last_backup_at", "")
                due = True
                if last:
                    try:
                        due = (datetime.now(timezone.utc) - datetime.fromisoformat(last)).total_seconds() >= 23.5 * 3600
                    except ValueError:
                        due = True
                if due:
                    await do_backup_to(bot, FACTORY_OWNER_ID, "auto")
        except Exception:
            log.exception("auto backup failed")
        await asyncio.sleep(1800)


async def stop_all_children():
    for bid in list(PROCS):
        try:
            await stop_child(bid, user_request=False)
        except Exception:
            log.exception("stop %s failed", bid)


async def start_desired(progress=None):
    ids = [r["id"] for r in rows("SELECT id FROM bots WHERE desired='run' ORDER BY id")]
    ok = bad = 0
    for i, bid in enumerate(ids, 1):
        try:
            await wait_headroom()
            good, _ = await start_checked(bid)
        except Exception:
            good = False
        await asyncio.sleep(2)
        ok += 1 if good else 0
        bad += 0 if good else 1
        if progress:
            await progress(i, len(ids))
    return ok, bad


async def run_restore(bot, chat_id, files, actor):
    OPS_BUSY["restore"] = True
    msg = await bot.send_message(chat_id, "♻️ بازیابی شروع شد…\n1/4 ساخت نسخهٔ ایمنی از وضع فعلی")
    try:
        loop = asyncio.get_running_loop()
        RESTORE_TMP.mkdir(parents=True, exist_ok=True)
        joined = RESTORE_TMP / f"joined_{int(time.time())}.zip"
        await loop.run_in_executor(None, ops.join_parts, files, joined)
        manifest = await loop.run_in_executor(None, ops.read_manifest, joined)
        try:
            safety = await make_backup(note="pre-restore")
            for p in safety:
                shutil.copy2(p, BACKUP_DIR / p.name.replace("saghi_backup_", "saghi_prerestore_"))
        except Exception:
            log.exception("pre-restore backup failed (continuing)")
        await msg.edit_text("♻️ 2/4 خاموش‌کردن ربات‌ها…")
        await stop_all_children()
        await msg.edit_text("♻️ 3/4 جایگزینی دیتابیس و دادهٔ ربات‌ها…")
        info = await loop.run_in_executor(None, ops.restore_full, joined, DB_PATH, BOTS_DIR, RESTORE_TMP / "work", ROOT / "self_reaction_bridge.db")
        init_db()
        RESTARTS.clear()
        audit(actor, "restore", None, f"bots={info['bots_count']} from={manifest.get('created_at')}")
        await msg.edit_text(f"♻️ 4/4 روشن‌کردن ربات‌ها…\n🤖 {info['bots_count']} ربات بازیابی شد")

        async def prog(i, n):
            if i == n or i % 3 == 0:
                try:
                    await msg.edit_text(f"♻️ 4/4 روشن‌کردن ربات‌ها… {i}/{n}")
                except Exception:
                    pass
        ok, bad = await start_desired(prog)
        sm = info.get("summary") or {}
        extra = []
        if sm:
            extra.append(f"👤 حساب‌های سلف: <b>{sm.get('self_accounts', 0)}</b> · 👥 کاربران ممبرگیر: <b>{sm.get('member_users', 0)}</b>")
            extra.append(f"💎 مجموع الماس: <b>{sm.get('member_diamonds', 0):g}</b>")
            if sm.get("missing"):
                extra.append(f"⚠️ بدون داده در بکاپ: {len(sm['missing'])} ربات")
            if sm.get("unreadable"):
                extra.append(f"⚠️ دیتابیس ناخوانا: {len(sm['unreadable'])} ربات")
        await bot.send_message(chat_id, panel("✅ بازیابی کامل شد", f"🤖 ربات‌ها: <b>{info['bots_count']}</b>", f"🟢 روشن شد: {ok} · 🔴 ناموفق: {bad}", *extra,
                                              f"🕒 زمان بکاپ: <code>{esc(str(manifest.get('created_at', ''))[:16])}</code>",
                                              hint="اگر ربات خطا داد از «🔴 خطادارها» لاگ را ببینید."),
                               reply_markup=kb([btn("🏠 خانه", "home", "success")]))
    except Exception as e:
        log.exception("restore failed")
        await bot.send_message(chat_id, "❌ بازیابی ناموفق بود:\n<code>%s</code>\nنسخهٔ ایمنی قبل از بازیابی در پوشهٔ backups ذخیره شده است." % esc(str(e)[:400]),
                               reply_markup=kb([btn("🏠 خانه", "home", "danger")]))
    finally:
        OPS_BUSY["restore"] = False
        shutil.rmtree(RESTORE_TMP, ignore_errors=True)


async def run_update(bot, chat_id, actor):
    OPS_BUSY["update"] = True
    set_meta("last_update_try", str(time.time()))
    msg = await bot.send_message(chat_id, "🔄 به‌روزرسانی شروع شد…")

    async def say(t):
        try:
            await msg.edit_text(t)
        except Exception:
            pass
    try:
        loop = asyncio.get_running_loop()
        notes, mother_changed = [], False
        if GITHUB_REPO:
            await say("🔄 1/3 دریافت آخرین سورس از گیت‌هاب…")
            try:
                r = await loop.run_in_executor(None, lambda: ops.github_update(APP_DIR, GITHUB_REPO, GITHUB_BRANCH, GITHUB_TOKEN, ROOT / "prev_source"))
            except Exception as e:
                await say("❌ دریافت از گیت‌هاب ناموفق (هیچ فایلی تغییر نکرد):\n" + str(e)[:300])
                notes.append("گیت‌هاب: " + str(e)[:100])
                r = {"changed": [], "main_changed": False, "requirements_changed": False}
            ch = r["changed"]
            notes.append(f"📥 فایل‌های تغییرکرده: {len(ch)}" + (f" ({', '.join(ch[:6])}{'…' if len(ch) > 6 else ''})" if ch else ""))
            mother_changed = any(x in ch for x in ("main.py", "factory_ops.py", "factory_wallet.py", "factory_market.py", "factory_ton.py", "factory_wide.py", "factory_miniapp.py", "factory_miniui.py", "factory_minibuild.py", "factory_react.py", "factory_shop.py", "factory_ipcheck.py"))
            if r["requirements_changed"]:
                await say("🔄 نصب وابستگی‌های جدید…")
                try:
                    proc = await asyncio.create_subprocess_exec(sys.executable, "-m", "pip", "install", "-q", "-r", str(APP_DIR / "requirements.txt"),
                                                                stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.STDOUT)
                    out, _ = await asyncio.wait_for(proc.communicate(), 600)
                    notes.append("📦 وابستگی‌ها نصب شد" if proc.returncode == 0 else "⚠️ نصب وابستگی خطا داد: " + out.decode("utf-8", "ignore")[-150:])
                except Exception as e:
                    notes.append("⚠️ نصب وابستگی ناموفق: " + str(e)[:100])
        else:
            notes.append("ℹ️ GITHUB_REPO تنظیم نشده؛ ربات‌ها با سورس فعلی مادر (آخرین دیپلوی) به‌روز شدند.")
        audit(actor, "update", None, "; ".join(notes)[:300])
        if mother_changed:
            await say("🔄 2/3 مادر هم تغییر کرده؛ ربات‌ها خاموش و مادر با کد جدید ری‌استارت می‌شود…\n" + "\n".join(notes))
            STATE["shutdown"] = True
            await stop_all_children()
            await bot.send_message(chat_id, "♻️ مادر ری‌استارت شد؛ ربات‌ها با سورس جدید خودکار روشن می‌شوند (تا یک دقیقه).\n" + "\n".join(notes))
            await asyncio.sleep(3)
            os.execv(sys.executable, [sys.executable, *sys.argv])
            return
        running = [r["id"] for r in rows("SELECT id FROM bots WHERE desired='run' ORDER BY id")]
        ok = bad = 0
        for i, bid in enumerate(running, 1):
            await say(f"🔄 2/3 ری‌استارت ربات‌ها با سورس جدید… {i}/{len(running)}")
            try:
                await stop_child(bid, user_request=False)
                good, _ = await start_checked(bid)
            except Exception:
                good = False
            ok += 1 if good else 0
            bad += 0 if good else 1
        await say("✅ 3/3 تمام شد")
        await bot.send_message(chat_id, panel("✅ به‌روزرسانی انجام شد", f"🤖 ربات‌ها: 🟢 {ok} · 🔴 {bad}", *notes,
                                              hint="بعد از دیپلوی مادر هم همین دکمه ربات‌ها را به آخرین سورس می‌رساند."),
                               reply_markup=kb([btn("🏠 خانه", "home", "success")]))
    except Exception as e:
        log.exception("update failed")
        STATE["shutdown"] = False
        await bot.send_message(chat_id, "❌ به‌روزرسانی ناموفق:\n<code>%s</code>" % esc(str(e)[:400]))
    finally:
        OPS_BUSY["update"] = False


def stats_view():
    allb = rows("SELECT * FROM bots")
    mem = ops.rss_of(os.getpid())
    child_mem = sum(ops.rss_of(p.pid) for p in PROCS.values() if p.returncode is None)
    used, total = ops.disk(ROOT)
    data = ops.dir_size(BOTS_DIR)
    big = sorted(((ops.dir_size(Path(r["path"])), r) for r in allb), key=lambda x: -x[0])[:3]
    lines = [f"⏱ آپتایم مادر: <b>{fmt_uptime(time.time() - START_TS)}</b>",
             f"🧠 رم مادر: {ops.human(mem)} · ربات‌ها (مجموع): {ops.human(child_mem)}",
             f"💽 دیسک: {ops.human(used)} / {ops.human(total)}  {bar(used, total)}",
             f"📁 دادهٔ ربات‌ها: {ops.human(data)} · بکاپ‌های ذخیره‌شده: {ops.human(ops.dir_size(BACKUP_DIR))}", "",
             f"🤖 تعداد: {len(allb)} · {kind_counts([dict(r) for r in allb])}",
             f"🟢 روشن {sum(1 for r in allb if r['status'] == 'running')} · 🔴 خطا {sum(1 for r in allb if r['status'] == 'error')} · ⚫ خاموش {sum(1 for r in allb if r['status'] == 'stopped')}"]
    if big:
        lines += ["", "📦 بزرگ‌ترین ربات‌ها:"] + [f"   #{r['id']} {KIND_ICON.get(r['kind'], '')} @{esc(r['username'] or '—')} · {ops.human(sz)}" for sz, r in big]
    lines += ["", "<b>ابزارها</b>",
              "🔄 <b>به‌روزرسانی همه</b> — سورس جدید را می‌گیرد و ربات‌ها را ری‌استارت می‌کند",
              "📣 <b>جوین اجباری</b> — کانال‌های عضویت اجباری برای همهٔ ممبرگیرها",
              "📜 <b>لاگ مادر</b> — ۲۵ رویداد آخر",
              "▶️ <b>روشن کردن خاموش‌ها</b> / 🔁 <b>ری‌استارت خطادارها</b> — یک‌جا"]
    return panel("📊 آمار و ابزارها", *lines), kb(
        [btn("🔄 به‌روزرسانی همه", "upd:ask", "success"), btn("📣 جوین اجباری", "gj:menu", "primary")],
        [btn("▶️ روشن کردن خاموش‌ها", "bulk:start", "success"), btn("🔁 ری‌استارت خطادارها", "bulk:err", "danger")],
        [btn("📜 لاگ مادر", "audit", "primary"), btn("🌐 تشخیص IP", "ipc:menu", "primary")],
        [btn("🔃 تازه‌سازی", "stats", "primary")],
        [btn("🏠 خانه", "home", "danger")])


def ipc_view():
    custom = get_meta("ipcheck_url", "")
    running, base, port = IPC.status(custom)
    mode = "🔗 لینک امضاشده (بدون نیاز به HTTPS)" if base.startswith("http://") else "📱 Mini App (HTTPS)"
    lines = [f"وضعیت سرور: {'🟢 روشن' if running else '🔴 خاموش'} · پورت: <code>{port or '—'}</code>",
             f"آدرس عمومی: <code>{esc(base) if base else 'ثبت نشده ⛔'}</code>" + (" (دستی)" if custom else " (پیش‌فرض Waifly)"),
             f"روش تأیید: {mode}", "",
             "این آدرس برای «تأیید IP/دستگاه» در ربات‌های <b>استارز گیر</b> است؛ فقط هش IP/دستگاه ذخیره می‌شود.", "",
             "<b>راه‌اندازی:</b>", "۱) پورت پیش‌فرض ۲۵۰۱۴ و آدرس پیش‌فرض <code>http://node1.waifly.com:25014</code> است؛ اگر Waifly متغیر PORT بدهد همان استفاده می‌شود.",
             "۲) با آدرس http کاربر یک لینک امضاشده را در مرورگر باز می‌کند (تلگرام Mini App فقط https قبول می‌کند). اگر دامنهٔ https داری با «✏️ آدرس دستی» ثبتش کن تا Mini App فعال شود.",
             "۳) در ربات استارز گیر: «شرایط ورود ← تأیید IP/دستگاه» را روشن کنید."]
    return panel("🌐 تشخیص IP", *lines), kb([btn("✏️ آدرس دستی", "ipc:set", "primary"), btn("♻️ خودکار", "ipc:auto", "success")], [btn("🔙 بازگشت", "stats", "danger")])


def backup_view():
    auto = get_meta("auto_backup", "0") == "1"
    text = panel("💾 بکاپ و انتقال",
                 "💾 <b>بکاپ کامل</b> — <b>یک فایل</b> برایت می‌فرستد: همهٔ ربات‌ها، توکن‌ها، سشن‌ها، کاربران، الماس‌ها، آمار و داده‌ها.",
                 "📥 <b>بازگردانی</b> — همان فایل را بفرست؛ بعد از تأیید همه‌چیز سر جایش برمی‌گردد و ربات‌ها دوباره روشن می‌شوند.",
                 "⏰ <b>بکاپ خودکار</b> — هر روز یک فایل برای مالک می‌فرستد.",
                 f"🕒 آخرین بکاپ: <b>{last_backup_text()}</b> · ⏰ خودکار: <b>{'🟢 روشن' if auto else '⚫ خاموش'}</b>",
                 hint="انتقال سرور: بکاپ بگیر ← سورس و توکن مادر را روی سرور جدید بگذار ← «📥 بازگردانی» ← فایل را بفرست.")
    return text, kb([btn("💾 بکاپ کامل", "bk:now", "success"), btn("📥 بازگردانی", "bk:restore", "danger")],
                    [btn("⏰ خودکار: " + ("خاموش کردن" if auto else "روشن کردن"), "bk:auto", "primary")],
                    [btn("🏠 خانه", "home", "primary")])


# ───────────────────────── ربات مادر ─────────────────────────
class Flow(StatesGroup):
    owner = State(); token = State(); api_id = State(); api_hash = State(); access_user = State(); phone = State(); code = State(); twofa = State(); gj_add = State(); restore = State(); gcfg = State(); ipc_url = State()


PER_PAGE = 6
MAX_EXTRA = 90      # سقف اکانت اضافه (محدودیت ۱۰۰ دکمه در یک کیبورد تلگرام)


def bot_list_view(uid, scope, page):
    if scope == "all":
        data = rows("SELECT * FROM bots ORDER BY id DESC")
        title = "🗂 همهٔ ربات‌ها"
    elif scope == "err":
        data = rows("SELECT * FROM bots WHERE status='error' ORDER BY id DESC")
        title = "🔴 ربات‌های خطادار"
    else:
        data = rows("SELECT * FROM bots WHERE created_by=? OR owner_id=? ORDER BY id DESC", (uid, uid))
        title = "📋 ربات‌های من"
    pages = max((len(data) + PER_PAGE - 1) // PER_PAGE, 1)
    page = min(max(page, 0), pages - 1)
    chunk = data[page * PER_PAGE:(page + 1) * PER_PAGE]
    btns = [[btn(f"{status_icon(r)} #{r['id']} · {KIND_NAME[r['kind']]} · @{r['username'] or '—'}", f"bot:{r['id']}:{scope}:{page}",
                 "success" if r["status"] == "running" else "danger" if r["status"] == "error" else "primary")] for r in chunk]
    nav = []
    if page > 0:
        nav.append(btn("◀️ قبلی", f"{scope}:{page - 1}", "primary"))
    if page + 1 < pages:
        nav.append(btn("بعدی ▶️", f"{scope}:{page + 1}", "primary"))
    body = [f"تعداد: <b>{len(data)}</b> (صفحه {page + 1}/{pages})"] if data else ["هنوز رباتی ساخته نشده."]
    body.append("🟢 روشن · ⚫ خاموش · 🔴 خطا — روی هر ربات بزن تا مدیریتش کنی.")
    filt = []
    if scope in ("all", "err"):
        filt = [btn(("• " if scope == "all" else "") + "🗂 همه", "all:0", "primary"), btn(("• " if scope == "err" else "") + "🔴 خطادارها", "err:0", "danger")]
    return panel(title, *body), kb(*btns, nav, filt, [btn("🏠 خانه", "home", "danger")])


def bridge_online(selfbot_id):
    """تعداد اکانت‌های سلفِ آنلاین یک ربات سلف‌ساز (برای نمایش در مادر). فقط‌خواندنی؛ هر خطایی = None."""
    p = ROOT / "self_reaction_bridge.db"
    if not selfbot_id or not p.is_file():
        return None
    try:
        c = sqlite3.connect(f"file:{p}?mode=ro", uri=True, timeout=3)
        try:
            return int(c.execute("SELECT COUNT(*) FROM workers WHERE factory_bot_id=? AND seen_at>=?",
                                 (int(selfbot_id), int(time.time()) - 90)).fetchone()[0])
        finally:
            c.close()
    except Exception:
        return None


def upgrade_targets(r):
    """سطح‌های بالاتر که مالک قیمت گذاشته: [(tier, label)]."""
    kind, cur = r["kind"], tier_of(r)
    return [(t, n) for t, n in tiers_offered(kind) if tier_rank(kind, t) > tier_rank(kind, cur)]


def bot_view(r, scope="mine", page=0, viewer=0):
    mi = {"running": "success", "error": "danger"}.get(r["status"], "primary")
    pro = tier_of(r) == "pro"
    tl = tier_label(r["kind"], tier_of(r))
    text = panel(f"🤖 ربات #{r['id']}",
                 f"نوع: <b>{KIND_NAME[r['kind']]}</b>" + (f" · {tl}" if r["kind"] in WAL.PRO_KINDS else ""),
                 f"نام: @{esc(r['username'] or '—')}",
                 f"وضعیت: {status_icon(r)} <b>{status_name(r)}</b>",
                 f"⏳ اشتراک: <b>{left_text(r)}</b>",
                 f"👑 مالک ربات: <code>{r['owner_id']}</code> | سازنده: <code>{r['created_by']}</code>",
                 f"📅 ساخت: <code>{r['created_at'][:10]}</code>",
                 f"⚠️ آخرین خطا:\n<code>{esc((r['last_error'] or '-')[-400:])}</code>" if r["status"] == "error" or r["last_error"] else None)
    s = f"{r['id']}:{scope}:{page}"
    is_fo = viewer == FACTORY_OWNER_ID
    if r["kind"] == "gifthunter":
        text += f"\n🎯 اکانت‌های اسکنر: <b>{1 + len(_parse_sessions(r['extra_sessions']))}</b>"
    if r["kind"] in SELF_KINDS:
        pools = pools_of(r["id"])
        text += f"\n🔗 ممبرگیرهای متصل: <b>{len(pools)}</b> (خودکار)"
    elif r["kind"] == "member13":
        lk = links_of(r["id"])
        n = bridge_online(r["id"]) if lk else None
        text += (f"\n🧩 سلف‌های متصل: <b>{len(lk)}</b> (خودکار) | اکانت آنلاین: <b>{n if n is not None else '—'}</b>"
                 f" | ری‌اکشن: <b>{'فعال' if pro and lk else 'غیرفعال'}</b>")
    running = r["status"] == "running"
    rows_ = [[btn("⏹ خاموش" if running else "▶️ روشن", f"act:{'stop' if running else 'start'}:{s}", "danger" if running else "success"),
              btn("🔄 ری‌استارت", f"act:restart:{s}", mi)]]
    pay = [btn("⏳ تمدید", f"bx:ren:{s}", "success")]
    if r["kind"] in WAL.PRO_KINDS and upgrade_targets(r):
        pay.append(btn("⬆️ ارتقا", f"bx:pro:{s}", "success"))
    rows_.append(pay)
    if r["kind"] == "gifthunter":
        rows_.append([btn("📱 اکانت‌های اسکنر", f"xacc:menu:{s}", "primary")])
    if r["kind"] == "gamebot":
        rows_.append([btn("🎮 دستورها و واژه‌ها", f"gcfg:menu:{s}", "primary")])
    if is_fo and r["kind"] in WAL.PRO_KINDS:
        rows_.append([btn(f"🏷 نوع: {tl} ← تغییر", f"botcfg:tier:{s}", "success" if pro else "primary")])
    rows_.append([btn("📄 لاگ", f"log:{s}", "primary"), btn("💾 بکاپ", f"botbk:{s}", "success"), btn("📖 راهنما", f"hk:{r['kind']}:{s}", "primary")])
    rows_.append([btn("🗑 حذف", f"del:{s}", "danger"), btn("🔙 بازگشت", f"{scope}:{page}", "danger")])
    return text, kb(*rows_)


NEXT_STEPS = {
    "member13": ("۱) ربات را باز کن و /start بزن؛ دکمهٔ «⚙️ پنل مدیریت» مخصوص مالک است.\n"
                 "۲) در پنل: «🧾 کانال آگهی‌ها» را تنظیم کن (ربات باید در آن کانال ادمین باشد) و قیمت هر عضو را بگذار.\n"
                 "۳) پلن «رایگان» فقط بسته‌های ۱۰/۲۵/۱۰۰ با مالیات ثابت ۲۰٪ دارد؛ برای آگهی دلخواه «پولی» و برای همهٔ امکانات «سلطنتی» را از «⚙️ مدیریت ربات» انتخاب کن."),
    "uploader": ("۱) ربات را باز کن و /start بزن تا پنل بیاید.\n"
                 "۲) هر فایل/ویدیو/متن را بفرست؛ کپشن را اگر خواستی ویرایش کن و «🔗 ساخت لینک» را بزن.\n"
                 "۳) در «⚙️ تنظیمات» جوین اجباری، کپچا، حذف خودکار و تبلیغ را تنظیم کن. ربات رایگان است مگر پلن «پولی» بگیری."),
}

KIND_HELP = {
    "uploader": ("📤 آپلودر", [
        "<b>کاربرد:</b> مالک ویدیو/فایل/عکس/متن می‌فرستد و لینک می‌گیرد؛ هر کس لینک را باز کند همان محتوا را دریافت می‌کند.",
        "<b>امکانات:</b> جوین اجباری، کپچا، حذف خودکار، تبلیغ/بنر بعد از فایل، ادمین با دسترسی‌های جدا، آمار، گسترده.",
        "<b>ساخت:</b> آیدی عددی مالک ← توکن. اگر مالک کارخانه ساخت آپلودر را رایگان گذاشته باشد، ربات رایگان است و ممکن است تبلیغ/جوین اجباری کارخانه روی آن باشد؛ ساخت پولی بدون تبلیغ است.",
        "<b>گسترده:</b> اگر در پنل ربات روشن شود، کاربران عضو کانال‌های همکار می‌شوند و درآمدش به حساب کارخانهٔ سازندهٔ ربات می‌رود."]),
    "member13": ("🤖 ممبرگیر", [
        "<b>کاربرد:</b> فروشگاه ممبرگیری با 🦄 یونی؛ آگهی عضویت، جوین اجباری، دعوت، سطح‌ها، TON، ری‌اکشن، استارز، ممبر فیک و پنل مالک؛ سبک و کم‌مصرف.",
        "<b>ساخت:</b> آیدی عددی مالک ← توکن ربات.",
        "<b>پلن‌ها:</b> 🆓 رایگان = فقط ممبرگیری بسته‌ای ۱۰/۲۵/۱۰۰ با مالیات ثابت ۲۰٪، پنل مالک محدود، جوین اجباری/کانال کارخانه · 💳 پولی = ممبرگیری کامل + آگهی دلخواه + تنظیم همهٔ درصدها · 👑 سلطنتی = همه‌چیز (لول، پرمیوم، استارز، ری‌اکشن، ممبر فیک).",
        "<b>مالک:</b> /start ← پنل مالک."]),
    "selfbot": ("🧩 سلف‌ساز", [
        "<b>کاربرد:</b> ساخت و مدیریت سلف روی اکانت‌های شخصی (پاسخ خودکار، تبچی، ری‌اکشن، ساعت، خرید خودکار گیفت).",
        "<b>ساخت:</b> آیدی عددی مالک ← توکن ← API ID ← API HASH.",
        "<b>مالک:</b> /start ← پنل مالک: افزودن اکانت (سشن)، پلن هر اکانت، تمدید، کد ورود، ادمین‌ها.",
        "<b>رنگ اکانت‌ها:</b> 🟢 اشتراک دارد · 🔵 منقضی (آماده‌به‌کار برای ری‌اکشن) · 🔴 نخاله (بدون سشن/خراب) · ⛔ مسدود. فقط نخاله‌ها قرمزند.",
        "<b>ابزار مالک:</b> 🟢 روشن‌کردن همه · 🧹 حذف نخاله‌ها · فیلتر 🟢/🔵/🔴 · 🚀 ابزار و هشدارها: هشدار انقضا، گزارش روزانه، بکاپ خودکار، پایش و ترمیم خودکار، تمدید گروهی، خروجی CSV.",
        "<b>پلن‌ها:</b> 🥉 برنز = تا ۱۰ اکانت، خصوصی · 🥈 نقره = نامحدود + حالت عمومی · 🥇 طلایی = همه‌چیز + VIP."]),
    "gifthunter": ("🎯 شکار گیفت", [
        "<b>کاربرد:</b> اسکن بازارهای تلگرام/Portals و پست‌گذاری گیفت‌های ارزان در کانال‌ها و گروه‌ها.",
        "<b>ساخت:</b> آیدی مالک ← توکن ← API ID ← API HASH ← ورود با شمارهٔ یک اکانت اختصاصی (فقط برای خواندن بازار).",
        "<b>اکانت‌ها (سشن):</b> یک اکانت کافی است؛ از «📱 اکانت‌های اسکنر» اکانت‌های بیشتر برای اسکن سریع‌تر اضافه کنید.",
        "<b>مالک:</b> /start ← پنل: کانال‌ها، مجموعه‌ها، بازهٔ قیمت، جوین اجباری."]),
    "groupmgr": ("🛡 مدیریت گروه", [
        "<b>کاربرد:</b> مدیریت کامل فارسی گروه (قفل‌ها، خوشامد، آمار، مسابقه، اشتراک).",
        "<b>ساخت:</b> آیدی عددی مالک ← توکن.",
        "<b>شروع:</b> ربات را در گروه ادمین کنید و بنویسید «پنل». (BotFather: /setprivacy ← Disable)"]),
    "saghipool": ("🎰 ساقی‌پول", [
        "<b>کاربرد:</b> بازی اقتصادی ساقی‌پول با الماس، شغل، بازی‌ها و رتبه‌بندی.",
        "<b>ساخت:</b> آیدی عددی مالک ← توکن.",
        "<b>داده:</b> دیتابیس بازی داخل پوشهٔ همان ربات است و در بکاپ کامل مادر می‌آید."]),
    "mediabot": ("🎬 جستجوگر مدیا", [
        "<b>کاربرد:</b> کتابخانهٔ مدیا (فیلم، آهنگ، فایل) با جستجوی کاربران، سهمیهٔ جستجوی روزانه، اعلان مدیای جدید به کاربران رضایت‌داده و دریافت محدود فایل از لینک مجاز.",
        "<b>ساخت:</b> آیدی عددی مالک ← توکن ربات.",
        "<b>مالک:</b> /start یا /panel ← پنل مدیریت (منابع، مدیران، بکاپ، آمار). ربات و worker اعلان‌ها در یک پروسه اجرا می‌شوند.",
        "<b>داده:</b> دیتابیس و فایل‌ها داخل پوشهٔ data همان ربات است و در بکاپ کامل مادر می‌آید."]),
    "anonbot": ("🕵️ چت ناشناس", [
        "<b>کاربرد:</b> لینک پیام ناشناس، چت ناشناس، دوست‌یابی، بنفیت، نجوا (inline) و کیف سکه ♥️ با شارژ استارز/TON.",
        "<b>ساخت:</b> آیدی عددی مالک ← توکن ربات. (در BotFather قابلیت Inline را برای نجوا روشن کنید.)",
        "<b>مالک:</b> /start ← پنل مدیریت: قیمت‌ها، جوین اجباری، کاربران، بنر و آمار.",
        "<b>داده:</b> دیتابیس داخل پوشهٔ data همان ربات است و در بکاپ کامل مادر می‌آید."]),
    "contest": ("🎁 قرعه‌کشی", [
        "<b>کاربرد:</b> ساخت مسابقه و قرعه‌کشی با شرط عضویت در کانال، ثبت‌نام کاربران و انتخاب برنده.",
        "<b>ساخت:</b> آیدی عددی مالک ← توکن ربات.",
        "<b>مالک:</b> /start ← پنل مدیریت برای ساخت و مدیریت مسابقه‌ها. اگر شرط عضویت دارید ربات را در کانال ادمین کنید."]),
    "storebuilder": ("🛒 فروشگاه‌ساز", [
        "<b>کاربرد:</b> بازارچهٔ چندفروشنده: هر فروشنده فروشگاه می‌سازد و یک دکمه روی صفحهٔ اصلی می‌گیرد؛ محصول فیزیکی/دیجیتال (کد یا فایل)، کد تخفیف، سبد خرید و فروش گروه/کانال/ربات/گیفت با اسکرو.",
        "<b>ساخت:</b> آیدی عددی مالک ← توکن ربات.",
        "<b>ارز 🛒:</b> شارژ با TON (آدرس کیف را مالک در پنل ثبت می‌کند؛ شارژ خودکار با memo) و Stars، یا رایگان (جایزهٔ روزانه + دعوت با بنر). قیمت‌ها و کارمزد (هر فروشنده جدا) را مالک تعیین می‌کند.",
        "<b>مالک:</b> /start ← «🛡 مدیریت»: تنظیمات، اختلاف‌ها، برداشت‌ها، آگهی‌ها، بکاپ.",
        "<b>داده:</b> دیتابیس داخل پوشهٔ data همان ربات است و در بکاپ کامل مادر می‌آید."]),
    "gamebot": ("🎮 ربات بازی", [
        "<b>کاربرد:</b> بازی سبک برای شلوغ‌کردن گروه‌ها: پاداش روزانه، شیرخط، دوئل، مسابقهٔ سریع، هدیه و چالش چت، با رقابت کاربران و رقابت گروه‌ها. مصرف دیتابیس و سرور خیلی کم است.",
        "<b>ساخت:</b> آیدی عددی مالک ← توکن ربات. ربات را در گروه ادمین کنید و «راهنما» بنویسید.",
        "<b>واژه‌ها:</b> از «مدیریت ربات ← 🎮 دستورها و واژه‌ها» کلمهٔ هر دستور، نام و نماد ارز و عنوان ربات را تغییر دهید (بدون ری‌استارت اعمال می‌شود).",
        "<b>داده:</b> دیتابیس داخل پوشهٔ data همان ربات است و در بکاپ کامل مادر می‌آید."]),
    "ultrabot": ("🌟 استارز گیر", [
        "<b>کاربرد:</b> ربات دعوت و برداشت: کاربر دوست دعوت می‌کند، Stars می‌گیرد و با آن Premium، گیفت استارزی، NFT یا ارز Ultra برداشت می‌کند. هر برداشت در کانال مالک اعلام و «اتوماتیک/دستی پرداخت شد» می‌شود.",
        "<b>ساخت:</b> آیدی عددی مالک ← توکن ربات.",
        "<b>مالک:</b> /start ← «🛡 پنل مالک» — همه‌چیز با دکمه است: «🚀 راه‌اندازی سریع» را بزن و موارد ⛔ را انجام بده (کانال سفارش‌ها و جوین اجباری با دکمهٔ انتخاب کانال، بدون تایپ لینک).",
        "<b>شرایط ورود:</b> کپچای ریاضی، تأیید IP/دستگاه، جوین اجباری، شماره، Premium، گیفت، NFT، لول تلگرام — هرکدام با یک دکمه روشن/خاموش.",
        "<b>پاداش دعوت:</b> برای دوست عادی/دارای گیفت/NFT/لول جدا تنظیم می‌شود. محصولات: Premium، گیفت از کاتالوگ تلگرام، NFT از حساب Business و ارز Ultra با نرخ.",
        "<b>NFT/گیفت خودکار:</b> ربات را در تلگرام از Settings ← Business ← Chatbots وصل کنید؛ تحویل خودکار/دستی برای هر دسته جدا قابل تنظیم است.",
        "<b>تأیید IP/دستگاه:</b> یک حساب برای هر دستگاه (Mini App روی آدرس عمومی مادر). در پنل کارخانه: «📊 آمار و ابزارها ← 🌐 تشخیص IP» را بخوانید؛ در Waifly یک آدرس عمومی HTTPS فعال و در «🌐 تشخیص IP» با «آدرس دستی» ثبت کنید.",
        "<b>داده:</b> دیتابیس داخل پوشهٔ data همان ربات است و در بکاپ کامل مادر می‌آید."]),
    "reactionbot": ("❤️ شبکه ری‌اکشن", [
        "<b>کاربرد:</b> ثبت کانال و زدن ری‌اکشن خودکار روی پست‌های جدید با چند «ربات ری‌اکشن» فرعی؛ پروفایل ایموجی، رفرال، جوین اجباری، پیام همگانی و بکاپ.",
        "<b>ساخت:</b> آیدی عددی مالک ← توکن ربات. هیچ متغیر یا کلیدی لازم نیست.",
        "<b>مالک:</b> /start یا /panel ← ثبت توکن ربات‌های ری‌اکشن (هرکدام با ایموجی‌های مجاز) و کانال‌ها. ربات‌های ری‌اکشن و ربات مادر باید ادمین کانال باشند.",
        "<b>سبک:</b> یک پروسه، یک worker، بدون polling دیتابیس، پاک‌سازی خودکار دادهٔ قدیمی؛ کم‌ترین مصرف RAM/دیسک.",
        "<b>داده:</b> دیتابیس داخل پوشهٔ data همان ربات است و در بکاپ کامل مادر می‌آید."]),
}
PLAN_HELP = [
    "<b>⏳ اشتراک (۱/۳/۷/… روزه):</b> مدت فعال‌بودن ربات؛ با «⏳ تمدید» از پایان اشتراک فعلی اضافه می‌شود. بعد از انقضا ربات خاموش می‌شود ولی داده‌اش می‌ماند.",
    "<b>🤖 ممبرگیر:</b> 🥉 ساده = فقط ممبر · 👑 حرفه‌ای = ری‌اکشن/استارز/لول/گیفت و اتصال خودکار به سلف‌ها.",
    "<b>🧩 سلف‌ساز:</b> 🥉 برنز = تا ۱۰ اکانت، خصوصی · 🥈 نقره = نامحدود، قابل عمومی‌شدن · 🥇 طلایی = همه‌چیز + VIP.",
    "<b>⬆️ ارتقا:</b> مبلغ = قیمت سطح جدید منهای سطح فعلی؛ فوری اعمال می‌شود.",
    "<b>💰 پرداخت:</b> از کیف پول (💎 تون یا ⭐ استارز)؛ اگر ساخت ناموفق باشد برمی‌گردد.",
]
HELP_TOPICS = {"general": "💾 بکاپ و انتقال"}


def help_menu_view():
    text = panel("ℹ️ راهنما",
                 "برای هر ربات یا پلن، دکمهٔ آن را بزنید تا توضیح کامل بیاید.",
                 "• هر ربات مستقل اجرا می‌شود و اگر کرش کند خودکار بالا می‌آید.",
                 "• بعد از هر دیپلوی مادر، «🔄 ری‌استارت» آخرین سورس را به ربات می‌دهد.",
                 "• اگر ربات روشن نشد، «📄 لاگ» علتش را نشان می‌دهد.",
                 hint="توکن را از @BotFather بگیرید؛ پیام توکن بعد از دریافت پاک می‌شود.")
    return text, kb([btn("🤖 ممبرگیر", "help:member13", "primary"), btn("🧩 سلف‌ساز", "help:selfbot", "primary")],
                    [btn("📤 آپلودر", "help:uploader", "primary")],
                    [btn("🎯 شکار گیفت", "help:gifthunter", "primary"), btn("🛡 مدیریت گروه", "help:groupmgr", "primary")],
                    [btn("🎰 ساقی‌پول", "help:saghipool", "primary"), btn("🎬 جستجوگر مدیا", "help:mediabot", "primary")],
                    [btn("🕵️ چت ناشناس", "help:anonbot", "primary"), btn("🎁 قرعه‌کشی", "help:contest", "primary")],
                    [btn("🛒 فروشگاه‌ساز", "help:storebuilder", "primary"), btn("🎮 ربات بازی", "help:gamebot", "primary")],
                    [btn("🌟 استارز گیر", "help:ultrabot", "primary"), btn("❤️ شبکه ری‌اکشن", "help:reactionbot", "primary")],
                    [btn("🏷 پلن‌ها و اشتراک", "help:plans", "success")],
                    [btn("💾 بکاپ و انتقال", "help:backup", "success")],
                    [btn("🏠 خانه", "home", "danger")])


def help_topic_view(topic, back="help"):
    if topic == "plans":
        return panel("🏷 پلن‌ها و اشتراک", *PLAN_HELP), kb([btn("🔙 راهنما", back, "danger")])
    if topic == "backup":
        return panel("💾 بکاپ و انتقال",
                     "۱) «💾 بکاپ کامل» یک <b>فایل</b> می‌فرستد: ربات‌ها، توکن‌ها، سشن‌ها، کاربران، الماس‌ها، آمار و همهٔ داده‌ها.",
                     "۲) روی سرور جدید: سورس و توکن مادر را بگذارید ← «📥 بازگردانی» ← <b>همان فایل</b> را بفرستید ← تأیید.",
                     "۳) همهٔ ربات‌ها خودکار دوباره روشن می‌شوند.",
                     hint="فقط اگر بکاپ از ۱۸MB بزرگ‌تر شود (محدودیت دانلود تلگرام) به چند بخش تقسیم می‌شود؛ در آن حالت همهٔ بخش‌ها را بفرستید."), kb([btn("🔙 راهنما", back, "danger")])
    title, lines = KIND_HELP[topic]
    return panel(title, *lines), kb([btn("🔙 راهنما", back, "danger")])


def build_dispatcher():
    dp = Dispatcher(storage=MemoryStorage())

    async def _activity(handler, event, data):
        ACT["ts"] = time.time()                    # هر تعامل کاربر: مادر از حالت کم‌مصرف بیرون می‌آید
        return await handler(event, data)
    dp.update.outer_middleware(_activity)

    async def guard(c: CallbackQuery):
        if not is_allowed(c.from_user.id):
            await c.answer("🔒 دسترسی ندارید.", show_alert=True)
            return False
        return True

    async def owner_guard(c: CallbackQuery):
        if c.from_user.id != FACTORY_OWNER_ID:
            await c.answer("فقط مالک کارخانه.", show_alert=True)
            return False
        return True

    def get_bot(c, bid):
        r = one("SELECT * FROM bots WHERE id=?", (bid,))
        if not r or not can_manage(c.from_user.id, r):
            return None
        return r

    @dp.errors()
    async def on_error(event: ErrorEvent):
        log.exception("handler error", exc_info=event.exception)
        cb = event.update.callback_query
        if cb:
            try:
                await cb.answer("⚠️ خطای موقت؛ دوباره تلاش کنید.", show_alert=True)
            except Exception:
                pass
        return True

    @dp.message(CommandStart())
    @dp.message(Command("panel", "cancel"))
    async def start(m: Message, state: FSMContext):
        await state.clear()
        ref = None
        parts = (m.text or "").split(maxsplit=1)
        mini_arg = parts[1].strip() if len(parts) > 1 else ""
        mini_create = mini_arg == "mini_create"
        mini_kind = mini_arg[len("mini_create_"):] if mini_arg.startswith("mini_create_") else ""
        if len(parts) > 1 and parts[1].startswith("ref_") and parts[1][4:].isdigit():
            ref = int(parts[1][4:])
        WAL.ensure_user(m.from_user.id, ref)
        if mini_arg.startswith("ch_") and re.fullmatch(r"[A-Za-z0-9]{4,16}", mini_arg[3:]):     # v30: دعوت به بازی با لینک ← باز کردن مینی‌اپ روی همان بازی
            base = (get_meta("ipcheck_url", "") or IPC.default_base()).rstrip("/") + "/app"
            if base.startswith("https://"):
                return await m.answer("🎮 دعوت به بازی! برای دیدن شرایط و قبول بازی روی دکمه بزن 👇",
                                      reply_markup=InlineKeyboardMarkup(inline_keyboard=[[InlineKeyboardButton(text="🎮 ورود به بازی", web_app=WebAppInfo(url=base + "?ch=" + mini_arg[3:]))]]))
        if not is_allowed(m.from_user.id):
            return await m.answer("🔒 ساخت ربات فعلاً فقط برای افراد مجاز است.\nآیدی عددی شما: <code>%d</code>\nآن را به مالک بدهید." % m.from_user.id)
        if mini_kind in KIND_NAME:
            text = panel("➕ ساخت ربات", f"مدل انتخاب‌شده: <b>{KIND_NAME[mini_kind]}</b>", hint="برای ادامه، روی دکمه زیر بزن. قیمت و پرداخت از مسیر امن فعلی کارخانه انجام می‌شود.")
            markup = kb([btn("ادامه ساخت این ربات", f"new:{mini_kind}", "success")],
                        [btn("انتخاب مدل دیگر", "newmenu", "primary")])
        elif mini_create:
            text, markup = new_menu_view()
        else:
            text, markup = home_view(m.from_user.id)
        await m.answer(text, reply_markup=markup)

    @dp.callback_query(F.data == "home")
    async def home(c: CallbackQuery, state: FSMContext):
        if not await guard(c):
            return
        await state.clear()
        text, markup = home_view(c.from_user.id)
        await edit(c, text, markup)
        await c.answer()

    @dp.callback_query(F.data.regexp(r"^help(:\w+)?$"))
    async def help_cb(c: CallbackQuery):
        if not await guard(c):
            return
        topic = c.data.split(":")[1] if ":" in c.data else None
        if topic is None:
            await edit(c, *help_menu_view())
        elif topic in KIND_HELP or topic in ("plans", "backup"):
            await edit(c, *help_topic_view(topic))
        await c.answer()

    @dp.callback_query(F.data.startswith("hk:"))
    async def kind_help_cb(c: CallbackQuery):
        if not await guard(c):
            return
        _, kind, bid, scope, page = c.data.split(":")
        if kind not in KIND_HELP or not get_bot(c, int(bid)):
            return await c.answer("ربات پیدا نشد یا دسترسی ندارید.", show_alert=True)
        title, lines = KIND_HELP[kind]
        extra = [""] + ["<b>پلن‌ها و اشتراک:</b>"] + PLAN_HELP[:1] + (PLAN_HELP[1:2] if kind == "member13" else PLAN_HELP[2:3] if kind in SELF_KINDS else [])
        await edit(c, panel(title, *lines, *extra), kb([btn("🔙 بازگشت", f"bot:{bid}:{scope}:{page}", "danger")]))
        await c.answer()

    # ── ساخت ربات ──
    async def owner_prompt(c, state, kind, uid):
        await state.set_state(Flow.owner)
        await edit(c, panel(f"{KIND_ICON[kind]} ساخت {KIND_NAME[kind]}  ·  مرحله ۱",
                            hint="🆔 آیدی عددی <b>مالک ربات</b> را بفرستید (کسی که پنل مالک را می‌بیند).\nاگر خودتان مالک هستید دکمهٔ زیر را بزنید."),
                   kb([btn(f"👤 خودم ({uid})", "own:self", "success")], [btn("❌ انصراف", "home", "danger")]))

    @dp.callback_query(F.data.startswith("new:"))
    async def new_cb(c: CallbackQuery, state: FSMContext):
        if not await guard(c):
            return
        kind = c.data.split(":")[1]
        await state.clear()
        if kind not in KIND_NAME:
            return await c.answer("این نوع ربات وجود ندارد.", show_alert=True)
        await state.update_data(kind=kind)
        uid = c.from_user.id
        if not is_exempt(uid) and has_price(kind):      # اول هزینه و دارایی؛ بعد توکن
            plans = avail_plans(kind, "normal")
            await state.update_data(pay_tier="normal", pay_days=plans[0] if plans else 0, pay_cur="ton")
            text, markup = checkout_view(await state.get_data(), uid)
            await edit(c, text, markup)
        else:
            await owner_prompt(c, state, kind, uid)
        await c.answer()

    async def ask_token(target, state, owner_id):
        await state.update_data(owner_id=owner_id)
        await state.set_state(Flow.token)
        await target.answer(panel("🔐 مرحله ۲", f"👑 مالک: <code>{owner_id}</code>", hint="<b>توکن ربات</b> را از BotFather بفرستید.\nپیام توکن بعد از دریافت پاک می‌شود."),
                            reply_markup=kb([btn("❌ انصراف", "home", "danger")]))

    @dp.callback_query(F.data == "own:self")
    async def own_self(c: CallbackQuery, state: FSMContext):
        if not await guard(c):
            return
        if (await state.get_state()) != Flow.owner.state:
            return await c.answer("جلسه منقضی شده؛ از اول شروع کنید.", show_alert=True)
        await c.answer()
        await ask_token(c.message, state, c.from_user.id)

    @dp.message(Flow.owner)
    async def owner_step(m: Message, state: FSMContext):
        if not is_allowed(m.from_user.id):
            return await state.clear()
        if not re.fullmatch(r"\d{3,15}", (m.text or "").strip()):
            return await m.answer("❌ فقط آیدی عددی معتبر بفرستید (مثل 123456789).")
        await ask_token(m, state, int(m.text.strip()))

    @dp.message(Flow.token)
    async def token_step(m: Message, state: FSMContext):
        if not is_allowed(m.from_user.id):
            return await state.clear()
        token = (m.text or "").strip()
        try:
            await m.delete()
        except Exception:
            pass
        if not re.fullmatch(r"\d{6,12}:[A-Za-z0-9_-]{20,}", token):
            return await m.answer("❌ فرمت توکن صحیح نیست. دوباره بفرستید.")
        await state.update_data(token=token)
        d = await state.get_data()
        if d["kind"] in TOKEN_ONLY_KINDS:
            return await finish_create(m, state)
        await state.set_state(Flow.api_id)
        await m.answer(panel("🔢 مرحله ۳", hint="<b>API ID</b> را بفرستید (از my.telegram.org)."), reply_markup=kb([btn("❌ انصراف", "home", "danger")]))

    @dp.message(Flow.api_id)
    async def apiid_step(m: Message, state: FSMContext):
        if not is_allowed(m.from_user.id):
            return await state.clear()
        if not (m.text or "").strip().isdigit():
            return await m.answer("❌ API ID باید عدد باشد.")
        await state.update_data(api_id=int(m.text.strip()))
        await state.set_state(Flow.api_hash)
        await m.answer(panel("🔑 مرحله ۴", hint="<b>API HASH</b> را بفرستید (۳۲ کاراکتر)."), reply_markup=kb([btn("❌ انصراف", "home", "danger")]))

    @dp.message(Flow.api_hash)
    async def apihash_step(m: Message, state: FSMContext):
        if not is_allowed(m.from_user.id):
            return await state.clear()
        h = (m.text or "").strip()
        try:
            await m.delete()
        except Exception:
            pass
        if not re.fullmatch(r"[0-9a-fA-F]{32}", h):
            return await m.answer("❌ API HASH نامعتبر است (۳۲ کاراکتر هگز).")
        await state.update_data(api_hash=h)
        if (await state.get_data()).get("kind") == "gifthunter":
            await state.set_state(Flow.phone)
            return await m.answer(panel("📱 مرحله ۵", hint="شمارهٔ <b>اکانت اختصاصی شکارچی</b> را با کد کشور بفرستید (مثلاً <code>+989120000000</code>).\n"
                                                         "این اکانت فقط بازار را می‌خواند؛ اکانت اصلی‌تان را استفاده نکنید."),
                                  reply_markup=kb([btn("❌ انصراف", "home", "danger")]))
        await finish_create(m, state)

    # ── ورود اکانت شکارچی (Telethon) ──
    LOGINS = {}

    async def _drop_login(uid):
        cl = LOGINS.pop(uid, None)
        if cl:
            try:
                await cl["client"].disconnect()
            except Exception:
                pass

    @dp.message(Flow.phone)
    async def phone_step(m: Message, state: FSMContext):
        if not is_allowed(m.from_user.id):
            return await state.clear()
        phone = re.sub(r"[\s\-()]", "", m.text or "")
        if not re.fullmatch(r"\+\d{8,15}", phone):
            return await m.answer("❌ شماره را با + و کد کشور بفرستید (مثل +989120000000).")
        d = await state.get_data()
        if d.get("add_to") is not None:
            r = one("SELECT * FROM bots WHERE id=?", (d["add_to"],))
            if not r or r["kind"] != "gifthunter" or not can_manage(m.from_user.id, r):
                await state.clear()
                return await m.answer("❌ ربات پیدا نشد یا دسترسی ندارید.", reply_markup=kb([btn("🏠 خانه", "home", "danger")]))
        await _drop_login(m.from_user.id)
        try:
            from telethon import TelegramClient
            from telethon.sessions import StringSession
            client = TelegramClient(StringSession(), int(d["api_id"]), d["api_hash"])
            await client.connect()
            sent = await client.send_code_request(phone)
        except Exception as e:
            await _drop_login(m.from_user.id)
            await state.clear()
            return await m.answer("❌ ارسال کد ناموفق: <code>%s</code>\nAPI ID/HASH و شماره را بررسی و از اول شروع کنید." % esc(str(e)[:200]),
                                  reply_markup=kb([btn("🏠 خانه", "home", "danger")]))
        LOGINS[m.from_user.id] = {"client": client, "phone": phone, "hash": sent.phone_code_hash}
        await state.set_state(Flow.code)
        await m.answer(panel("🔐 مرحله ۶", hint="کدی که تلگرام فرستاد را <b>با فاصله بین ارقام</b> بفرستید (مثلاً <code>1 2 3 4 5</code>) تا تلگرام آن را نبندد."),
                       reply_markup=kb([btn("❌ انصراف", "home", "danger")]))

    async def _login_done(m, state):
        d0 = await state.get_data()
        if d0.get("add_to") is not None:
            return await finish_add_account(m, state, d0)
        cl = LOGINS.pop(m.from_user.id, None)
        session = cl["client"].session.save()
        try:
            await cl["client"].disconnect()
        except Exception:
            pass
        await state.update_data(session=session)
        await finish_create(m, state)

    @dp.message(Flow.code)
    async def code_step(m: Message, state: FSMContext):
        if not is_allowed(m.from_user.id):
            return await state.clear()
        cl = LOGINS.get(m.from_user.id)
        code = re.sub(r"\D", "", m.text or "")
        try:
            await m.delete()
        except Exception:
            pass
        if not cl:
            await state.clear()
            return await m.answer("⌛ جلسهٔ ورود منقضی شد؛ از اول شروع کنید.", reply_markup=kb([btn("🏠 خانه", "home", "danger")]))
        if not (4 <= len(code) <= 7):
            return await m.answer("❌ کد را با فاصله بین ارقام بفرستید (مثل 1 2 3 4 5).")
        from telethon.errors import SessionPasswordNeededError, PhoneCodeInvalidError, PhoneCodeExpiredError
        try:
            await cl["client"].sign_in(cl["phone"], code, phone_code_hash=cl["hash"])
        except SessionPasswordNeededError:
            await state.set_state(Flow.twofa)
            return await m.answer(panel("🔒 مرحله ۷", hint="رمز دو مرحله‌ای (2FA) اکانت را بفرستید. پیام پاک می‌شود."),
                                  reply_markup=kb([btn("❌ انصراف", "home", "danger")]))
        except PhoneCodeInvalidError:
            return await m.answer("❌ کد اشتباه است؛ دوباره بفرستید.")
        except PhoneCodeExpiredError:
            await _drop_login(m.from_user.id)
            await state.clear()
            return await m.answer("⌛ کد منقضی شد؛ از اول شروع کنید.", reply_markup=kb([btn("🏠 خانه", "home", "danger")]))
        except Exception as e:
            await _drop_login(m.from_user.id)
            await state.clear()
            return await m.answer("❌ ورود ناموفق: <code>%s</code>" % esc(str(e)[:200]), reply_markup=kb([btn("🏠 خانه", "home", "danger")]))
        await _login_done(m, state)

    @dp.message(Flow.twofa)
    async def twofa_step(m: Message, state: FSMContext):
        if not is_allowed(m.from_user.id):
            return await state.clear()
        cl = LOGINS.get(m.from_user.id)
        pw = m.text or ""
        try:
            await m.delete()
        except Exception:
            pass
        if not cl:
            await state.clear()
            return await m.answer("⌛ جلسهٔ ورود منقضی شد؛ از اول شروع کنید.", reply_markup=kb([btn("🏠 خانه", "home", "danger")]))
        try:
            await cl["client"].sign_in(password=pw)
        except Exception as e:
            return await m.answer("❌ رمز اشتباه است: <code>%s</code>\nدوباره بفرستید." % esc(str(e)[:120]))
        await _login_done(m, state)

    # ── پرداخت و ساخت ──
    def avail_plans(kind=None, tier="normal", renew=False):
        """مدت‌های دارای قیمت برای «این نوع ربات و این سطح» (فهرست مالک؛ وگرنه قیمت عمومی مدت‌ها)."""
        return [o["days"] for o in WAL.plan_options(kind, tier, renew)]

    def totals_for(d):
        """{cur: (total, ok)} برای انتخاب‌های فعلی؛ ok=False یعنی آن پلن در این ارز قیمت ندارد."""
        kind, tier, days = d["kind"], d.get("pay_tier", "normal"), int(d.get("pay_days", 0) or 0)
        return WAL.quote(kind, tier, days)

    def pro_offered(kind):
        return kind in WAL.PRO_KINDS and len(tiers_offered(kind)) > 1

    def has_price(kind):
        return bool(any(avail_plans(kind, t_) for t_ in WAL.tiers_of(kind)) or pro_offered(kind) or any(WAL.price(f"build:{kind}", c_) for c_ in WAL.CURS))

    def checkout_view(d, uid):
        kind = d["kind"]
        t = totals_for(d)
        cur = d.get("pay_cur", "ton")
        bal = WAL.balances(uid)
        lines = [f"{KIND_ICON[kind]} <b>{KIND_NAME[kind]}</b>", f"💰 موجودی شما: {WAL.header(uid)}", ""]
        rows_ = []
        if pro_offered(kind):
            tier = d.get("pay_tier", "normal")
            lines.append(f"🏷 نوع: <b>{tier_label(kind, tier)}</b>")
            lines.append(f"<i>{TIER_INFO[kind].get(tier, '')}</i>")
            rows_.append([btn(("✅ " if tier == t_ else "") + n_, f"bp:t:{t_}", "success" if t_ != "normal" else "primary") for t_, n_ in tiers_offered(kind)])
        tier_now = d.get("pay_tier", "normal")
        plans = avail_plans(kind, tier_now)
        if kind in WAL.FREE_TIER_KINDS and tier_now == "normal":
            fd = WAL.free_days(kind)
            lines.append("🎁 " + (f"رایگان برای <b>{fd} روز</b>؛ بعد از آن باید به نسخهٔ پولی ارتقا بدهی." if fd else "رایگان و دائمی."))
        if plans:
            days = int(d.get("pay_days") or plans[0])
            if days not in plans:
                days = plans[0]
            lines.append(f"📅 مدت اشتراک: <b>{days} روز</b>")
            prow = []
            for x in plans:
                _o = WAL.plan_option(kind, tier_now, x) or {}
                _pr = " / ".join(WAL.human(c_, _o[c_]) for c_ in WAL.CURS if _o.get(c_))
                prow.append(btn(("✅ " if x == days else "") + f"{x} روز" + (f" · {_pr}" if _pr else ""), f"bp:d:{x}", "primary"))
                if len(prow) == 2:
                    rows_.append(prow); prow = []
            if prow:
                rows_.append(prow)
        lines.append("")
        crow = []
        for c_ in WAL.CURS:
            tot, ok = t[c_]
            lines.append(f"{WAL.ICON[c_]} جمع: <b>{WAL.human(c_, tot) if ok else 'در این ارز موجود نیست'}</b>" + ("" if not ok else f" (موجودی {WAL.human(c_, bal[c_])})"))
            crow.append(btn(("✅ " if cur == c_ else "") + f"پرداخت با {WAL.ICON[c_]}", f"bp:c:{c_}", "success" if ok else "danger"))
        rows_.append(crow)
        tot, ok = t[cur]
        rows_.append([btn("✅ پرداخت و ادامه (گرفتن توکن)" if not d.get("token") else "✅ پرداخت و ساخت ربات", "bp:go", "success")])
        rows_.append([btn("💰 شارژ کیف پول", "w:dep", "primary"), btn("❌ انصراف", "home", "danger")])
        return panel("🧾 پرداخت و ساخت", *lines, hint="هزینه از کیف پول کم می‌شود؛ اگر ساخت ربات ناموفق باشد خودکار برمی‌گردد."), kb(*rows_)

    async def finish_create(m: Message, state: FSMContext):
        """بعد از گرفتن توکن (و سشن): هزینه‌ای که کاربر قبلاً در مرحلهٔ پرداخت تأیید کرده از کیف پول کم و ربات ساخته می‌شود."""
        d = await state.get_data()
        uid = m.from_user.id
        if is_exempt(uid):
            await state.clear()
            return await do_create(m, uid, d, "pro", 0, None)
        if not d.get("checked"):                # مالک قیمتی نگذاشته: ساخت رایگان (سطح پایه؛ ممبرگیر رایگان = فقط روزهای رایگان)
            await state.clear()
            return await do_create(m, uid, d, "normal", WAL.free_days(d["kind"]) if d["kind"] in WAL.FREE_TIER_KINDS else 0, None)
        cur = d.get("pay_cur", "ton")
        tot, ok = totals_for(d)[cur]
        used = None
        if tot > 0:
            used = WAL.spend(uid, cur, tot, f"build:{d['kind']}")
            if used is None:
                await state.clear()
                return await m.answer(f"❌ موجودی کافی نیست؛ {WAL.human(cur, tot)} لازم است. کیف پول را شارژ کنید و دوباره شروع کنید.",
                                      reply_markup=kb([btn("💰 کیف پول", "w:menu", "primary")], [btn("🏠 خانه", "home", "danger")]))
        await state.clear()
        tier_ = d.get("pay_tier", "normal") if pro_offered(d["kind"]) else "normal"
        days_ = WAL.free_days(d["kind"]) if (d["kind"] in WAL.FREE_TIER_KINDS and tier_ == "normal") else int(d.get("pay_days") or 0)
        await do_create(m, uid, d, tier_, days_, (cur, used) if used else None)

    @dp.callback_query(F.data.regexp(r"^bp:(t|d|c):\w+$"))
    async def bp_choose(c: CallbackQuery, state: FSMContext):
        if not await guard(c):
            return
        d = await state.get_data()
        if not d.get("kind"):
            return await c.answer("جلسه منقضی شده؛ از اول شروع کنید.", show_alert=True)
        _, k, v = c.data.split(":")
        if k == "t" and v in [t_ for t_, _ in tiers_offered(d["kind"])]:
            pl_ = avail_plans(d["kind"], v)
            await state.update_data(pay_tier=v, pay_days=pl_[0] if pl_ else 0)
        elif k == "d" and v.isdigit() and int(v) in avail_plans(d["kind"], d.get("pay_tier", "normal")):
            await state.update_data(pay_days=int(v))
        elif k == "c" and v in WAL.CURS:
            await state.update_data(pay_cur=v)
        d = await state.get_data()
        text, markup = checkout_view(d, c.from_user.id)
        await edit(c, text, markup)
        await c.answer()

    @dp.callback_query(F.data == "bp:go")
    async def bp_go(c: CallbackQuery, state: FSMContext):
        """مرحلهٔ ۰: فقط موجودی بررسی می‌شود؛ پول بعد از گرفتن توکن و درست بودن همه‌چیز کم می‌شود."""
        if not await guard(c):
            return
        d = await state.get_data()
        if not d.get("kind"):
            return await c.answer("جلسه منقضی شده؛ از اول شروع کنید.", show_alert=True)
        uid, cur = c.from_user.id, d.get("pay_cur", "ton")
        tot, ok = totals_for(d)[cur]
        if not ok:
            return await c.answer("این انتخاب در این ارز قیمت ندارد؛ ارز دیگر را انتخاب کنید.", show_alert=True)
        if tot > 0 and WAL.balances(uid)[cur] < tot:
            return await c.answer(f"موجودی کافی نیست؛ {WAL.human(cur, tot)} لازم است. اول کیف پول را شارژ کنید.", show_alert=True)
        await state.update_data(checked=True)
        await c.answer("✅ موجودی کافی است")
        await owner_prompt(c, state, d["kind"], uid)

    async def do_create(m, creator_id, d, tier, days, paid):
        wait = await m.answer("⏳ در حال ساخت و راه‌اندازی ربات…")

        async def refund_():
            if paid:
                WAL.refund(creator_id, paid[0], paid[1])

        try:
            res = await create_child(d["kind"], d["owner_id"], creator_id, d["token"], d.get("api_id"), d.get("api_hash"), d.get("session"), tier, days)
        except Exception as e:
            log.exception("create failed")
            await refund_()
            return await wait.edit_text("❌ ساخت ربات ناموفق بود%s.\n<code>%s</code>" % (" (هزینه برگشت)" if paid else "", esc(str(e)[:300])), reply_markup=kb([btn("🏠 خانه", "home", "danger")]))
        if res[0] is None:
            await refund_()
            return await wait.edit_text("❌ " + esc(res[1]) + ("\n💰 هزینه به کیف پولت برگشت." if paid else ""), reply_markup=kb([btn("🏠 خانه", "home", "danger")]))
        bid, uname, ok, msg = res
        if ok:
            text = panel("✅ ربات ساخته و روشن شد", f"🤖 @{esc(uname)}", f"🆔 شناسهٔ داخلی: <code>#{bid}</code>", f"👑 مالک: <code>{d['owner_id']}</code>",
                         f"🏷 نوع: <b>{tier_label(d['kind'], tier) if d['kind'] in WAL.PRO_KINDS else 'استاندارد'}</b>" + (f" | ⏳ اشتراک: {days} روز" if days else ""),
                         "ℹ️ یک اکانت کافی است؛ بعداً می‌توانید از «⚙️ مدیریت ربات ← ➕ افزودن اکانت اسکنر» اکانت‌های بیشتر اضافه کنید." if d["kind"] == "gifthunter" else None,
                         hint=("ربات را به گروه اضافه و ادمین کنید، بعد در گروه بنویسید «پنل». (در BotFather: /setprivacy ← Disable)" if d["kind"] == "groupmgr"
                               else "در BotFather قابلیت Inline را برای نجوا روشن کنید؛ مالک با /start وارد پنل می‌شود." if d["kind"] == "anonbot"
                               else NEXT_STEPS.get(d["kind"]) or "مالک ربات می‌تواند با /start وارد پنل شود."))
        else:
            text = panel("⚠️ ربات ساخته شد ولی روشن نشد", f"🤖 @{esc(uname)} · #{bid}", f"<code>{esc(msg)}</code>",
                         hint="از «مدیریت ربات» لاگ کامل را ببینید و بعد از رفع مشکل دوباره روشن کنید.")
        await wait.edit_text(text, reply_markup=kb([btn("⚙️ مدیریت ربات", f"bot:{bid}:mine:0", "primary")], [btn("🏠 خانه", "home", "danger")]))

    async def finish_add_account(m: Message, state: FSMContext, d):
        """پایان ورودِ «افزودن اکانت اسکنر»: سشن به extra_sessions اضافه می‌شود و ربات ری‌استارت می‌شود."""
        uid = m.from_user.id
        cl = LOGINS.pop(uid, None)
        bid = int(d["add_to"])
        scope, page = d.get("x_scope", "mine"), int(d.get("x_page", 0))
        await state.clear()
        back = kb([btn("📱 مدیریت اکانت‌ها", f"xacc:menu:{bid}:{scope}:{page}", "primary")], [btn("🔙 ربات", f"bot:{bid}:{scope}:{page}", "danger")])
        if not cl:
            return await m.answer("⌛ جلسهٔ ورود منقضی شد؛ از اول شروع کنید.", reply_markup=kb([btn("🏠 خانه", "home", "danger")]))
        wait = await m.answer("⏳ در حال افزودن اکانت و ری‌استارت ربات…")
        new_uid = None
        try:
            session = cl["client"].session.save()
            try:
                me = await asyncio.wait_for(cl["client"].get_me(), 20)
                new_uid = me.id if me else None
            except Exception:
                new_uid = None
        finally:
            try:
                await cl["client"].disconnect()
            except Exception:
                pass
        try:
            r = one("SELECT * FROM bots WHERE id=?", (bid,))
            if not r or r["kind"] != "gifthunter" or not can_manage(uid, r):
                return await wait.edit_text("❌ ربات پیدا نشد یا دسترسی ندارید.", reply_markup=kb([btn("🏠 خانه", "home", "danger")]))
            extras = _parse_sessions(r["extra_sessions"])
            if len(extras) >= MAX_EXTRA:
                return await wait.edit_text(f"❌ حداکثر {MAX_EXTRA} اکانت اضافه مجاز است.", reply_markup=back)
            umap = get_uid_map(bid)
            if "main" not in umap and r["session"]:       # شناسایی اکانت اصلی (فقط یک‌بار؛ در متای مادر ذخیره می‌شود)
                mu = await session_uid(r["session"], r["api_id"], r["api_hash"])
                if mu is not None:
                    umap["main"] = mu
            known = {umap["main"]} if "main" in umap else set()
            known |= {umap[sess_fp(x)] for x in extras if sess_fp(x) in umap}
            if session in extras or session == (r["session"] or "") or (new_uid is not None and new_uid in known):
                set_uid_map(bid, umap)
                return await wait.edit_text(panel("⚠️ اکانت تکراری", "این اکانت قبلاً (به‌عنوان اکانت اصلی یا اضافه) در این ربات ثبت شده است.",
                                                  hint="یک اکانت دیگر را وارد کنید."), reply_markup=back)
            extras.append(session)
            set_extra_sessions(bid, extras)
            if new_uid is not None:
                umap[sess_fp(session)] = new_uid
            set_uid_map(bid, umap)
            audit(uid, "add_account", bid, f"bot={bid}")
            ok, msg = await restart_child(bid)
        except Exception as e:
            log.exception("add account failed")
            return await wait.edit_text("❌ افزودن اکانت ناموفق بود.\n<code>%s</code>" % esc(str(e)[:300]), reply_markup=back)
        lines = [f"🤖 ربات <b>#{bid}</b>", f"🎯 تعداد اکانت‌های اسکنر: <b>{1 + len(extras)}</b>"]
        if not ok:
            lines.append(f"⚠️ اکانت ذخیره شد ولی ربات روشن نشد:\n<code>{esc(msg[-400:])}</code>")
        elif one("SELECT desired FROM bots WHERE id=?", (bid,))["desired"] != "run":
            lines.append("ربات خاموش است؛ با روشن‌شدن، اکانت جدید هم استفاده می‌شود.")
        await wait.edit_text(panel("✅ اکانت اسکنر اضافه شد", *lines, hint="پیام‌های کد/رمز پاک شدند."), reply_markup=back)

    # ── لیست و مدیریت ──
    @dp.callback_query(F.data.regexp(r"^(mine|all|err):\d+$"))
    async def list_cb(c: CallbackQuery, state: FSMContext):
        if not await guard(c):
            return
        scope, page = c.data.split(":")
        if scope in ("all", "err") and not await owner_guard(c):
            return
        await state.clear()
        text, markup = bot_list_view(c.from_user.id, scope, int(page))
        await edit(c, text, markup)
        await c.answer()

    @dp.callback_query(F.data.startswith("bot:"))
    async def bot_cb(c: CallbackQuery):
        if not await guard(c):
            return
        _, bid, scope, page = c.data.split(":")
        r = get_bot(c, int(bid))
        if not r:
            return await c.answer("ربات پیدا نشد یا دسترسی ندارید.", show_alert=True)
        text, markup = bot_view(r, scope, int(page), c.from_user.id)
        await edit(c, text, markup)
        await c.answer()

    async def restart_if_running(bid):
        sync_pool_map()
        r = one("SELECT status FROM bots WHERE id=?", (bid,))
        if r and r["status"] == "running":
            await stop_child(bid, user_request=False)
            ok, err = await start_checked(bid)
            if not ok:
                log.warning("restart %s failed: %s", bid, err)

    # ── ربات بازی: ویرایش واژه‌ها و دستورها (config.json داخل data همان ربات؛ ربات بدون ری‌استارت می‌خواند) ──
    def gcfg_view(r, scope, page):
        cfg = GCFG.load(r["path"])
        its = GCFG.items(cfg)
        s_ = f"{r['id']}:{scope}:{page}"
        rows_ = []
        for i in range(0, len(its), 2):
            rows_.append([btn("✏️ " + lab.replace("دستور ", "")[:22], f"gcfg:e:{iid}:{s_}", "primary") for iid, lab, _v in its[i:i + 2]])
        rows_.append([btn("♻️ پیش‌فرض", f"gcfg:rs:{s_}", "danger"), btn("🔙 بازگشت", f"bot:{s_}", "danger")])
        text = panel("🎮 دستورها و واژه‌ها", *[f"• {lab}: <b>{esc(v)}</b>" for _i, lab, v in its],
                     hint="کاربران در گروه همین کلمه‌ها را می‌نویسند. هر دکمه یک مورد را تغییر می‌دهد؛ تغییر بدون ری‌استارت اعمال می‌شود.")
        return text, kb(*rows_)

    @dp.callback_query(F.data.startswith("gcfg:"))
    async def gcfg_cb(c: CallbackQuery, state: FSMContext):
        if not await guard(c):
            return
        parts = c.data.split(":")
        act = parts[1]
        item = parts[2] if act == "e" else ""
        bid, scope, page = parts[-3], parts[-2], parts[-1]
        r = get_bot(c, int(bid))
        if not r or r["kind"] != "gamebot":
            return await c.answer("ربات پیدا نشد یا دسترسی ندارید.", show_alert=True)
        if act == "rs":
            GCFG.save(r["path"], GCFG.default_config())
            audit(c.from_user.id, "game.cfg_reset", r["id"], "")
            await c.answer("به پیش‌فرض برگشت.", show_alert=False)
        elif act == "e":
            cfg = GCFG.load(r["path"])
            cur = {i: (lab, v) for i, lab, v in GCFG.items(cfg)}.get(item)
            if not cur:
                return await c.answer("مورد نامعتبر.", show_alert=True)
            await state.set_state(Flow.gcfg)
            await state.update_data(bid=int(bid), item=item, scope=scope, page=int(page))
            await edit(c, panel("✏️ " + cur[0], f"مقدار فعلی: <b>{esc(cur[1])}</b>", hint="مقدار جدید را بفرستید."),
                       kb([btn("❌ انصراف", f"gcfg:menu:{bid}:{scope}:{page}", "danger")]))
            return await c.answer()
        await state.clear()
        await edit(c, *gcfg_view(get_bot(c, int(bid)), scope, int(page)))
        await c.answer()

    @dp.message(Flow.gcfg)
    async def gcfg_msg(m: Message, state: FSMContext):
        d = await state.get_data()
        r = one("SELECT * FROM bots WHERE id=?", (d.get("bid", 0),))
        if not r or r["kind"] != "gamebot" or not can_manage(m.from_user.id, r):
            await state.clear()
            return await m.answer("دسترسی ندارید.")
        try:
            cfg = GCFG.set_item(GCFG.load(r["path"]), d["item"], m.text or "")
        except ValueError as e:
            return await m.answer("❌ " + esc(str(e)))
        GCFG.save(r["path"], cfg)
        audit(m.from_user.id, "game.cfg", r["id"], d["item"])
        await state.clear()
        text, markup = gcfg_view(r, d["scope"], d["page"])
        await m.answer("✅ ذخیره شد.\n\n" + text, reply_markup=markup)

    @dp.callback_query(F.data.startswith("botcfg:"))
    async def bot_config_toggle(c: CallbackQuery):
        if not await guard(c):
            return
        _, option, bid, scope, page = c.data.split(":")
        bid = int(bid)
        r = get_bot(c, bid)
        if not r:
            return await c.answer("ربات پیدا نشد یا دسترسی ندارید.", show_alert=True)
        if c.from_user.id != FACTORY_OWNER_ID:
            return await c.answer("این تنظیم فقط در اختیار مالک کارخانه است.", show_alert=True)
        if option == "tier" and r["kind"] in WAL.PRO_KINDS:
            ids = [t_ for t_, _ in TIER_OPTS[r["kind"]]]
            cur_ = tier_of(r)
            value = ids[(ids.index(cur_) + 1) % len(ids)] if cur_ in ids else ids[0]
            run("UPDATE bots SET tier=? WHERE id=?", (value, bid))
            audit(c.from_user.id, "child.tier", bid, value)
            note = "نوع ربات: " + tier_label(r["kind"], value)
        else:
            return await c.answer("این تنظیم برای این نوع ربات نیست.", show_alert=True)
        await restart_if_running(bid)
        fresh = one("SELECT * FROM bots WHERE id=?", (bid,))
        text, markup = bot_view(fresh, scope, int(page), c.from_user.id)
        await edit(c, text, markup)
        await c.answer(note[:180], show_alert=True)

    # ── تمدید و ارتقا (پرداخت از کیف پول) ──
    @dp.callback_query(F.data.startswith("bx:ren:"))
    async def bx_renew(c: CallbackQuery):
        if not await guard(c): return
        _, _, bid, scope, page = c.data.split(":")
        r = get_bot(c, int(bid))
        if not r:
            return await c.answer("ربات پیدا نشد یا دسترسی ندارید.", show_alert=True)
        tier = tier_of(r)
        if r["kind"] in WAL.FREE_TIER_KINDS and tier == "normal":
            if r["kind"] in WAL.PRO_KINDS and upgrade_targets(r):
                return await c.answer("نسخهٔ رایگان تمدید ندارد؛ برای ادامه از «⬆️ ارتقا» نسخهٔ پولی را بخر.", show_alert=True)
            return await c.answer("نسخهٔ رایگان تمدید ندارد.", show_alert=True)
        plans = avail_plans(r["kind"], tier, True)
        if not plans:
            return await c.answer("مالک هنوز قیمت اشتراکی تعیین نکرده است.", show_alert=True)
        rows_ = []
        for d_ in plans:
            o_ = WAL.plan_option(r["kind"], tier, d_, True)
            row = []
            for cur in WAL.CURS:
                p_ = o_[cur]
                if p_:
                    row.append(btn(f"{d_} روز — {WAL.human(cur, p_)}", f"bx:r:{bid}:{d_}:{cur}:{scope}:{page}", "success" if cur == "ton" else "primary"))
            rows_.append(row)
        rows_.append([btn("💰 شارژ کیف پول", "w:dep", "primary"), btn("🔙 بازگشت", f"bot:{bid}:{scope}:{page}", "danger")])
        await edit(c, panel("⏳ تمدید اشتراک", f"ربات @{esc(r['username'])} — {tier_label(r['kind'], tier) if r['kind'] in WAL.PRO_KINDS else ''} — باقی‌مانده: <b>{left_text(r)}</b>",
                            f"💰 موجودی: {WAL.header(c.from_user.id)}",
                            hint="مدت تمدید از پایان اشتراک فعلی اضافه می‌شود."), kb(*rows_))
        await c.answer()

    @dp.callback_query(F.data.startswith("bx:r:"))
    async def bx_renew_pay(c: CallbackQuery):
        if not await guard(c): return
        _, _, bid, days, cur, scope, page = c.data.split(":")
        r = get_bot(c, int(bid))
        days = int(days)
        if not r or cur not in WAL.CURS or days not in avail_plans(r["kind"], tier_of(r), True) or (r["kind"] in WAL.FREE_TIER_KINDS and tier_of(r) == "normal"):
            return await c.answer("نامعتبر.", show_alert=True)
        price_ = WAL.plan_option(r["kind"], tier_of(r), days, True)[cur]
        if not price_:
            return await c.answer("این پلن در این ارز قیمت ندارد.", show_alert=True)
        used = WAL.spend(c.from_user.id, cur, price_, f"renew:{bid}:{days}")
        if used is None:
            return await c.answer(f"موجودی کافی نیست؛ {WAL.human(cur, price_)} لازم است.", show_alert=True)
        extend_expiry(int(bid), days)
        audit(c.from_user.id, "renew", int(bid), f"{days}d {cur}")
        ok, err = await start_checked(int(bid)) if r["desired"] == "run" or r["status"] != "running" else (True, "")
        fresh = one("SELECT * FROM bots WHERE id=?", (int(bid),))
        await edit(c, *bot_view(fresh, scope, int(page), c.from_user.id))
        await c.answer("✅ تمدید شد" + ("" if ok else " (روشن شدن ناموفق: " + str(err)[:80] + ")"), show_alert=True)

    @dp.callback_query(F.data.startswith("bx:pro:"))
    async def bx_pro(c: CallbackQuery):
        if not await guard(c): return
        _, _, bid, scope, page = c.data.split(":")
        r = get_bot(c, int(bid))
        if not r or r["kind"] not in WAL.PRO_KINDS or not upgrade_targets(r):
            return await c.answer("این ربات قابل ارتقا نیست.", show_alert=True)
        kind, cur_t = r["kind"], tier_of(r)
        rows_, lines = [], []
        for t, n in upgrade_targets(r):
            lines.append(f"{n}: <i>{TIER_INFO[kind][t]}</i>")
            if WAL.tier_plans_raw(kind, t):         # فهرست مدت/قیمت مالک: هر مدت یک دکمه (قیمت کامل همان سطح)
                for o_ in WAL.plan_options(kind, t):
                    for cur in WAL.CURS:
                        if o_[cur]:
                            rows_.append([btn(f"{n} · {o_['days']} روز · {WAL.human(cur, o_[cur])}", f"bx:pq:{bid}:{t}:{o_['days']}:{cur}:{scope}:{page}", "success")])
                continue
            for cur in WAL.CURS:
                pr = tier_price(kind, t, cur) - (tier_price(kind, cur_t, cur) if cur_t != "normal" else 0)
                if tier_price(kind, t, cur) and pr > 0:
                    rows_.append([btn(f"{n} · پرداخت {WAL.human(cur, pr)}", f"bx:pp:{bid}:{t}:{cur}:{scope}:{page}", "success")])
        rows_.append([btn("🔙 بازگشت", f"bot:{bid}:{scope}:{page}", "danger")])
        await edit(c, panel("⬆️ ارتقای سطح", *lines, "", f"💰 موجودی: {WAL.header(c.from_user.id)}",
                            hint="ارتقا با فهرست مدت‌ها: قیمت کامل همان سطح و مدت پرداخت می‌شود و مدت به اشتراک فعلی اضافه می‌شود."), kb(*rows_))
        await c.answer()

    async def _after_tier_change(c, bid, scope, page, r, tier, note):
        await restart_if_running(int(bid))
        fresh = one("SELECT * FROM bots WHERE id=?", (int(bid),))
        if fresh and fresh["status"] != "running" and not is_expired(fresh):
            await start_checked(int(bid))
            fresh = one("SELECT * FROM bots WHERE id=?", (int(bid),))
        await edit(c, *bot_view(fresh, scope, int(page), c.from_user.id))
        await c.answer(note, show_alert=True)

    @dp.callback_query(F.data.startswith("bx:pq:"))
    async def bx_pro_pay_plan(c: CallbackQuery):
        """ارتقا با قیمت کامل «سطح × مدت» از فهرست مالک؛ مدت به اشتراک اضافه می‌شود."""
        if not await guard(c): return
        _, _, bid, tier, days, cur, scope, page = c.data.split(":")
        r = get_bot(c, int(bid))
        if not r or r["kind"] not in WAL.PRO_KINDS or cur not in WAL.CURS or tier not in [t_ for t_, _ in upgrade_targets(r)]:
            return await c.answer("نامعتبر.", show_alert=True)
        o_ = WAL.plan_option(r["kind"], tier, int(days))
        price_ = o_[cur] if o_ else 0
        if not price_:
            return await c.answer("قیمت تعیین نشده.", show_alert=True)
        if WAL.spend(c.from_user.id, cur, price_, f"tier:{bid}:{tier}:{days}") is None:
            return await c.answer(f"موجودی کافی نیست؛ {WAL.human(cur, price_)} لازم است.", show_alert=True)
        run("UPDATE bots SET tier=? WHERE id=?", (tier, int(bid)))
        extend_expiry(int(bid), int(days))
        audit(c.from_user.id, "upgrade_tier", int(bid), f"{tier} {days}d {cur}")
        await _after_tier_change(c, bid, scope, page, r, tier, "✅ ارتقا انجام شد: " + tier_label(r["kind"], tier))

    @dp.callback_query(F.data.startswith("bx:pp:"))
    async def bx_pro_pay(c: CallbackQuery):
        if not await guard(c): return
        _, _, bid, tier, cur, scope, page = c.data.split(":")
        r = get_bot(c, int(bid))
        if not r or r["kind"] not in WAL.PRO_KINDS or cur not in WAL.CURS or tier not in [t_ for t_, _ in upgrade_targets(r)]:
            return await c.answer("نامعتبر.", show_alert=True)
        cur_t = tier_of(r)
        full = tier_price(r["kind"], tier, cur)
        price_ = full - (tier_price(r["kind"], cur_t, cur) if cur_t != "normal" else 0)
        if not full or price_ <= 0:
            return await c.answer("قیمت تعیین نشده.", show_alert=True)
        if WAL.spend(c.from_user.id, cur, price_, f"tier:{bid}:{tier}") is None:
            return await c.answer(f"موجودی کافی نیست؛ {WAL.human(cur, price_)} لازم است.", show_alert=True)
        run("UPDATE bots SET tier=? WHERE id=?", (tier, int(bid)))
        if r["kind"] in WAL.FREE_TIER_KINDS and cur_t == "normal" and r["expires_at"]:
            run("UPDATE bots SET expires_at='' WHERE id=?", (int(bid),))     # فقط مدت رایگان محدود بود؛ نسخهٔ پولی (روش قدیمی بدون فهرست مدت) بی‌انقضا
        audit(c.from_user.id, "upgrade_tier", int(bid), f"{tier} {cur}")
        await _after_tier_change(c, bid, scope, page, r, tier, "✅ ارتقا انجام شد: " + tier_label(r["kind"], tier))

    @dp.callback_query(F.data.startswith("act:"))
    async def act(c: CallbackQuery):
        if not await guard(c):
            return
        _, action, bid, scope, page = c.data.split(":")
        bid = int(bid)
        r = get_bot(c, bid)
        if not r:
            return await c.answer("ربات پیدا نشد یا دسترسی ندارید.", show_alert=True)
        await c.answer("⏳ در حال انجام…")
        if action == "start":
            ok, msg = await start_checked(bid)
        elif action == "stop":
            await stop_child(bid)
            ok, msg = True, ""
        elif action == "restart":
            await stop_child(bid)
            ok, msg = await start_checked(bid)
        else:
            return
        audit(c.from_user.id, action, bid, msg[:100])
        r = one("SELECT * FROM bots WHERE id=?", (bid,))
        text, markup = bot_view(r, scope, int(page), c.from_user.id)
        if not ok:
            text = "❌ <b>روشن نشد:</b>\n<code>%s</code>\n\n%s" % (esc(msg[-600:]), text)
        await edit(c, text, markup)

    @dp.callback_query(F.data.startswith("log:"))
    async def log_cb(c: CallbackQuery):
        if not await guard(c):
            return
        _, bid, scope, page = c.data.split(":")
        r = get_bot(c, int(bid))
        if not r:
            return await c.answer("ربات پیدا نشد.", show_alert=True)
        tail = log_tail(r, 22, 3000)
        await edit(c, panel(f"📄 لاگ ربات #{bid}", f"<code>{esc(tail)}</code>" if tail else "هنوز لاگی ثبت نشده."),
                   kb([btn("🔄 تازه‌سازی", c.data, "success"), btn("🔙 بازگشت", f"bot:{bid}:{scope}:{page}", "danger")]))
        await c.answer()

    @dp.callback_query(F.data.startswith("del:"))
    async def del_ask(c: CallbackQuery):
        if not await guard(c):
            return
        _, bid, scope, page = c.data.split(":")
        r = get_bot(c, int(bid))
        if not r:
            return await c.answer("ربات پیدا نشد.", show_alert=True)
        await edit(c, panel("🗑 حذف ربات", f"ربات <b>#{bid}</b> (@{esc(r['username'] or '—')}) و <b>همهٔ دادهٔ آن</b> برای همیشه پاک می‌شود.", hint="مطمئنید؟"),
                   kb([btn("✅ بله، حذف شود", f"delok:{bid}:{scope}:{page}", "danger"), btn("🔙 نه", f"bot:{bid}:{scope}:{page}", "primary")]))
        await c.answer()

    @dp.callback_query(F.data.startswith("delok:"))
    async def del_do(c: CallbackQuery):
        if not await guard(c):
            return
        _, bid, scope, page = c.data.split(":")
        await c.answer("⏳ در حال حذف…")
        ok, msg = await delete_child(int(bid), c.from_user.id)
        if not ok:
            return await c.answer(msg, show_alert=True)
        text, markup = bot_list_view(c.from_user.id, scope, int(page))
        await edit(c, "🗑 ربات حذف شد.\n\n" + text, markup)

    # ── اکانت‌های اسکنر ربات شکار گیفت ──
    def hunter_bot(c, bid):
        r = get_bot(c, int(bid))
        return r if r and r["kind"] == "gifthunter" else None

    def xacc_view(r, scope, page, note=None):
        extras = _parse_sessions(r["extra_sessions"])
        umap = get_uid_map(r["id"])
        s = f"{r['id']}:{scope}:{page}"
        lines = [f"🤖 ربات <b>#{r['id']}</b> · @{esc(r['username'] or '—')}", "اکانت 1 · اصلی (از اینجا قابل حذف نیست)"]
        btns = []
        for i, x in enumerate(extras):
            tag = str(umap[sess_fp(x)])[-4:] if sess_fp(x) in umap else sess_fp(x)[-4:]
            lines.append(f"اکانت {i + 2} · <code>{esc(tag)}</code>")
            btns.append([btn(f"🗑 حذف اکانت {i + 2} · {tag}", f"xacc:del:{i}:{sess_fp(x)[:6]}:{s}", "danger")])
        if not extras:
            lines.append("هنوز اکانت اضافه‌ای ثبت نشده.")
        text = panel("📱 مدیریت اکانت‌های اسکنر", *([note] if note else []), *lines,
                     hint="اکانت اصلی (اولین) فقط با ساخت دوبارهٔ ربات قابل تغییر است.\nبرای اکانت اضافه حتماً شمارهٔ اختصاصی استفاده کنید.")
        return text, kb([btn("➕ افزودن اکانت اسکنر", f"xacc:add:{s}", "success")], *btns, [btn("🔙 بازگشت", f"bot:{s}", "danger")])

    @dp.callback_query(F.data.regexp(r"^xacc:(add|menu|cancel):\d+:(mine|all|err):\d+$"))
    async def xacc_basic(c: CallbackQuery, state: FSMContext):
        if not await guard(c):
            return
        _, action, bid, scope, page = c.data.split(":")
        r = hunter_bot(c, bid)
        if not r:
            return await c.answer("ربات پیدا نشد یا دسترسی ندارید.", show_alert=True)
        if action == "cancel":
            await state.clear()
            await _drop_login(c.from_user.id)
            text, markup = bot_view(r, scope, int(page), c.from_user.id)
        elif action == "menu":
            await state.clear()
            await _drop_login(c.from_user.id)
            text, markup = xacc_view(r, scope, int(page))
        else:
            if not r["api_id"] or not r["api_hash"]:
                return await c.answer("API ID/HASH این ربات ثبت نشده است.", show_alert=True)
            if len(_parse_sessions(r["extra_sessions"])) >= MAX_EXTRA:
                return await c.answer(f"حداکثر {MAX_EXTRA} اکانت اضافه مجاز است.", show_alert=True)
            await state.clear()
            await _drop_login(c.from_user.id)
            await state.update_data(add_to=r["id"], api_id=int(r["api_id"]), api_hash=r["api_hash"], x_scope=scope, x_page=int(page))
            await state.set_state(Flow.phone)
            text = panel("➕ افزودن اکانت اسکنر", f"🤖 ربات <b>#{r['id']}</b>",
                         hint="شمارهٔ <b>اکانت اختصاصی</b> جدید را با کد کشور بفرستید (مثلاً <code>+989120000000</code>).\n"
                              "⚠️ از اکانت شخصی/اصلی‌تان استفاده نکنید؛ فقط اکانت‌های اختصاصی. API ID/HASH از خود ربات گرفته می‌شود.")
            markup = kb([btn("❌ انصراف", f"xacc:cancel:{bid}:{scope}:{page}", "danger")])
        await edit(c, text, markup)
        await c.answer()

    @dp.callback_query(F.data.regexp(r"^xacc:(del|delok):\d+:[0-9a-f]{6}:\d+:(mine|all|err):\d+$"))
    async def xacc_del(c: CallbackQuery, state: FSMContext):
        if not await guard(c):
            return
        _, action, idx, fp, bid, scope, page = c.data.split(":")
        idx = int(idx)
        r = hunter_bot(c, bid)
        if not r:
            return await c.answer("ربات پیدا نشد یا دسترسی ندارید.", show_alert=True)
        extras = _parse_sessions(r["extra_sessions"])
        if not (0 <= idx < len(extras)) or sess_fp(extras[idx])[:6] != fp:
            text, markup = xacc_view(r, scope, int(page), "⚠️ فهرست تغییر کرده بود؛ دوباره انتخاب کنید.")
            await edit(c, text, markup)
            return await c.answer()
        s = f"{idx}:{fp}:{bid}:{scope}:{page}"
        if action == "del":
            await edit(c, panel("🗑 حذف اکانت اسکنر", f"اکانت <b>{idx + 2}</b> از ربات <b>#{bid}</b> حذف می‌شود و ربات ری‌استارت می‌شود.", hint="مطمئنید؟"),
                       kb([btn("✅ بله، حذف شود", f"xacc:delok:{s}", "danger"), btn("🔙 نه", f"xacc:menu:{bid}:{scope}:{page}", "primary")]))
            return await c.answer()
        await c.answer("⏳ در حال حذف…")
        try:
            gone = extras.pop(idx)
            set_extra_sessions(r["id"], extras)
            umap = get_uid_map(r["id"])
            if umap.pop(sess_fp(gone), None) is not None:
                set_uid_map(r["id"], umap)
            audit(c.from_user.id, "remove_account", r["id"], f"bot={r['id']} idx={idx + 2}")
            ok, msg = await restart_child(r["id"])
        except Exception as e:
            log.exception("remove account failed")
            return await edit(c, "❌ حذف اکانت ناموفق بود.\n<code>%s</code>" % esc(str(e)[:300]),
                              kb([btn("🔙 بازگشت", f"bot:{bid}:{scope}:{page}", "danger")]))
        r = one("SELECT * FROM bots WHERE id=?", (r["id"],))
        text, markup = xacc_view(r, scope, int(page), "✅ اکانت حذف شد." if ok else "✅ اکانت حذف شد ولی ربات روشن نشد:\n<code>%s</code>" % esc(msg[-300:]))
        await edit(c, text, markup)

    # ── جوین اجباری همگانی ──
    def gj_view():
        cfg = gj_load()
        lines = [f"وضعیت: <b>{'🟢 روشن' if cfg['on'] else '⚫ خاموش'}</b>",
                 f"کانال‌ها: <b>{len(cfg['ch'])}/{GJ_MAX}</b>"] + [f"• {esc(c.get('title') or c['chat_id'])}" for c in cfg["ch"]]
        btns = [[btn(f"🗑 حذف {esc((c.get('title') or str(c['chat_id']))[:24])}", f"gj:del:{i}", "danger")] for i, c in enumerate(cfg["ch"])]
        rows_ = [[btn("🔴 خاموش کردن" if cfg["on"] else "🟢 روشن کردن", "gj:toggle", "danger" if cfg["on"] else "success")]]
        if len(cfg["ch"]) < GJ_MAX:
            rows_.append([btn("➕ افزودن کانال", "gj:add", "success")])
        return (panel("📣 جوین اجباری همگانی", *lines,
                      hint="روی همهٔ ربات‌های ممبرگیر ساخته‌شده اعمال می‌شود و مالک آن ربات‌ها نمی‌تواند خاموشش کند.\n"
                           "ربات مادر باید در این کانال‌ها ادمین باشد."),
                kb(*rows_, *btns, [btn("🔙 بازگشت", "home", "danger")]))

    @dp.callback_query(F.data == "ipc:menu")
    async def ipc_menu(c: CallbackQuery, state: FSMContext):
        if not await owner_guard(c):
            return
        await state.clear()
        t, k = ipc_view()
        await edit(c, t, k)
        await c.answer()

    @dp.callback_query(F.data == "ipc:auto")
    async def ipc_auto(c: CallbackQuery, state: FSMContext):
        if not await owner_guard(c):
            return
        set_meta("ipcheck_url", "")
        IPC.set_base(IPC.default_base())
        t, k = ipc_view()
        await edit(c, t, k)
        await c.answer("خودکار شد")

    @dp.callback_query(F.data == "ipc:set")
    async def ipc_set(c: CallbackQuery, state: FSMContext):
        if not await owner_guard(c):
            return
        await state.set_state(Flow.ipc_url)
        await edit(c, panel("✏️ آدرس عمومی", hint="آدرس https کامل را بفرستید، مثال: https://example.com"), kb([btn("❌ انصراف", "ipc:menu", "danger")]))
        await c.answer()

    @dp.message(Flow.ipc_url)
    async def ipc_url_msg(m: Message, state: FSMContext):
        if m.from_user.id != FACTORY_OWNER_ID:
            return await state.clear()
        u = (m.text or "").strip().rstrip("/")
        if not re.fullmatch(r"https?://[A-Za-z0-9.\-]+(:\d+)?", u):
            return await m.answer("❌ آدرس باید با http:// یا https:// شروع شود و بدون مسیر باشد.")
        set_meta("ipcheck_url", u)
        IPC.set_base(u)
        await state.clear()
        t, k = ipc_view()
        await m.answer(t, reply_markup=k)

    @dp.callback_query(F.data == "gj:menu")
    async def gj_menu(c: CallbackQuery, state: FSMContext):
        if not await owner_guard(c):
            return
        await state.clear()
        t, k = gj_view()
        await edit(c, t, k)
        await c.answer()

    @dp.callback_query(F.data == "gj:toggle")
    async def gj_toggle(c: CallbackQuery, state: FSMContext):
        if not await owner_guard(c):
            return
        cfg = gj_load()
        if not cfg["on"] and not cfg["ch"]:
            return await c.answer("اول حداقل یک کانال اضافه کنید.", show_alert=True)
        cfg["on"] = not cfg["on"]
        gj_save(cfg)
        audit(c.from_user.id, "gj_toggle", None, cfg["on"])
        await gj_menu(c, state)

    @dp.callback_query(F.data == "gj:add")
    async def gj_add_cb(c: CallbackQuery, state: FSMContext):
        if not await owner_guard(c):
            return
        if len(gj_load()["ch"]) >= GJ_MAX:
            return await c.answer(f"حداکثر {GJ_MAX} کانال.", show_alert=True)
        await state.set_state(Flow.gj_add)
        await edit(c, panel("➕ کانال جوین اجباری", hint="@username کانال، آیدی عددی (-100…) یا یک پیام فورواردشده از آن کانال را بفرستید.\n"
                                                        "ربات مادر باید در کانال ادمین باشد."),
                   kb([btn("❌ انصراف", "gj:menu", "danger")]))
        await c.answer()

    @dp.message(Flow.gj_add)
    async def gj_add_msg(m: Message, state: FSMContext):
        if m.from_user.id != FACTORY_OWNER_ID:
            return await state.clear()
        ref = None
        fc = getattr(m, "forward_from_chat", None)
        if fc is None and getattr(m, "forward_origin", None) is not None:
            fc = getattr(m.forward_origin, "chat", None)
        if fc is not None:
            ref = fc.id
        else:
            t = (m.text or "").strip()
            if re.fullmatch(r"-?\d{5,16}", t):
                ref = int(t)
            elif re.fullmatch(r"@?[A-Za-z][A-Za-z0-9_]{4,31}", t):
                ref = "@" + t.lstrip("@")
        if ref is None:
            return await m.answer("❌ @username، آیدی عددی یا پیام فورواردشده بفرستید.")
        try:
            info = await m.bot.get_chat(ref)
            me = await m.bot.get_me()
            mem = await m.bot.get_chat_member(info.id, me.id)
            if mem.status not in ("administrator", "creator"):
                return await m.answer("❌ ربات مادر در این کانال ادمین نیست؛ ادمینش کنید و دوباره بفرستید.")
            url = f"https://t.me/{info.username}" if info.username else (info.invite_link or "")
            if not url:
                url = (await m.bot.create_chat_invite_link(info.id, name="Global Join")).invite_link
        except Exception as e:
            return await m.answer("❌ کانال پیدا نشد یا ربات به آن دسترسی ندارد.\n<code>%s</code>" % esc(str(e)[:150]))
        cfg = gj_load()
        if any(str(x["chat_id"]) == str(info.id) for x in cfg["ch"]):
            return await m.answer("این کانال قبلاً اضافه شده.")
        if len(cfg["ch"]) >= GJ_MAX:
            return await m.answer(f"حداکثر {GJ_MAX} کانال.")
        cfg["ch"].append({"chat_id": info.id, "title": info.title or str(info.id), "url": url})
        cfg["on"] = True
        gj_save(cfg)
        audit(m.from_user.id, "gj_add", None, info.id)
        await state.clear()
        t, k = gj_view()
        await m.answer("✅ اضافه شد و جوین اجباری همگانی روشن شد.\n\n" + t, reply_markup=k)

    @dp.callback_query(F.data.startswith("gj:del:"))
    async def gj_del(c: CallbackQuery, state: FSMContext):
        if not await owner_guard(c):
            return
        i = int(c.data.split(":")[2])
        cfg = gj_load()
        if 0 <= i < len(cfg["ch"]):
            cfg["ch"].pop(i)
            if not cfg["ch"]:
                cfg["on"] = False
            gj_save(cfg)
        await gj_menu(c, state)

    # ── منوی ساخت، آمار، بکاپ، بازیابی، به‌روزرسانی (مالک) ──
    @dp.callback_query(F.data == "newmenu")
    async def newmenu_cb(c: CallbackQuery, state: FSMContext):
        if not await guard(c):
            return
        await state.clear()
        t, k = new_menu_view()
        await edit(c, t, k)
        await c.answer()

    @dp.callback_query(F.data == "stats")
    async def stats_cb(c: CallbackQuery, state: FSMContext):
        if not await owner_guard(c):
            return
        await state.clear()
        t, k = stats_view()
        await edit(c, t, k)
        await c.answer()

    @dp.callback_query(F.data.startswith("bulk:"))
    async def bulk_cb(c: CallbackQuery):
        if not await owner_guard(c):
            return
        mode = c.data.split(":")[1]
        ids = [r["id"] for r in rows("SELECT id FROM bots WHERE status=?", ("error" if mode == "err" else "stopped",))]
        if not ids:
            return await c.answer("رباتی برای این کار نیست.", show_alert=True)
        await c.answer(f"⏳ {len(ids)} ربات…")
        ok = 0
        for bid in ids:
            if mode == "err":
                await stop_child(bid, user_request=False)
            good, _ = await start_checked(bid)
            ok += 1 if good else 0
        audit(c.from_user.id, "bulk_" + mode, None, f"{ok}/{len(ids)}")
        t, k = stats_view()
        await edit(c, f"✅ {ok} از {len(ids)} ربات روشن شد.\n\n" + t, k)

    @dp.callback_query(F.data == "bk:menu")
    async def bk_menu(c: CallbackQuery, state: FSMContext):
        if not await owner_guard(c):
            return
        await state.clear()
        t, k = backup_view()
        await edit(c, t, k)
        await c.answer()

    @dp.callback_query(F.data == "bk:auto")
    async def bk_auto(c: CallbackQuery):
        if not await owner_guard(c):
            return
        set_meta("auto_backup", "0" if get_meta("auto_backup", "0") == "1" else "1")
        t, k = backup_view()
        await edit(c, t, k)
        await c.answer("ذخیره شد")

    @dp.callback_query(F.data == "bk:now")
    async def bk_now(c: CallbackQuery):
        if not await owner_guard(c):
            return
        if OPS_BUSY["backup"] or OPS_BUSY["restore"]:
            return await c.answer("یک عملیات بکاپ/بازیابی در جریان است.", show_alert=True)
        await c.answer("⏳ در حال ساخت بکاپ…")
        note = await c.message.answer("⏳ در حال ساخت بکاپ کامل… (چند ثانیه)")
        try:
            ok = await do_backup_to(c.bot, c.from_user.id, "manual")
            audit(c.from_user.id, "backup", None, "manual")
            await note.edit_text("✅ بکاپ ارسال شد. فایل را جای امن نگه دارید؛ برای بازگردانی همان را بفرستید." if ok else "یک بکاپ دیگر در جریان است.")
        except Exception as e:
            log.exception("backup failed")
            await note.edit_text("❌ ساخت بکاپ ناموفق:\n<code>%s</code>" % esc(str(e)[:300]))

    @dp.callback_query(F.data.startswith("botbk:"))
    async def botbk(c: CallbackQuery):
        if not await guard(c):
            return
        bid = int(c.data.split(":")[1])
        r = get_bot(c, bid)
        if not r:
            return await c.answer("ربات پیدا نشد یا دسترسی ندارید.", show_alert=True)
        await c.answer("⏳ در حال ساخت بکاپ این ربات…")
        try:
            parts = await make_backup(only_bot=bid, note="single")
            await send_files(c.bot, c.from_user.id, parts, f"💾 بکاپ ربات #{bid} ({KIND_NAME[r['kind']]})\n⚠️ شامل توکن/سشن است؛ محرمانه نگه دارید.")
            audit(c.from_user.id, "backup_bot", bid, "")
        except Exception as e:
            log.exception("bot backup failed")
            await c.message.answer("❌ بکاپ ناموفق:\n<code>%s</code>" % esc(str(e)[:300]))

    @dp.callback_query(F.data == "bk:restore")
    async def bk_restore(c: CallbackQuery, state: FSMContext):
        if not await owner_guard(c):
            return
        if OPS_BUSY["restore"] or OPS_BUSY["update"]:
            return await c.answer("عملیات دیگری در جریان است.", show_alert=True)
        shutil.rmtree(RESTORE_TMP, ignore_errors=True)
        RESTORE_TMP.mkdir(parents=True, exist_ok=True)
        await state.set_state(Flow.restore)
        await state.update_data(files=[])
        await edit(c, panel("📥 بازگردانی بکاپ",
                            "فایل بکاپ را همین‌جا به‌صورت <b>فایل</b> بفرست (همان فایلی که «💾 بکاپ کامل» داده بود).",
                            "⚠️ دادهٔ فعلی ربات‌ها با بکاپ <b>جایگزین</b> می‌شود؛ قبلش خودکار یک نسخهٔ ایمنی گرفته می‌شود.",
                            hint="فایل را که بفرستی، خلاصهٔ بکاپ را می‌بینی و با یک دکمه تأیید می‌کنی."),
                   kb([btn("❌ انصراف", "bk:menu", "danger")]))
        await c.answer()

    def restore_confirm_view(files):
        """فایل(ها) را بررسی می‌کند و صفحهٔ تأیید را می‌سازد؛ در خطا OpsError."""
        RESTORE_TMP.mkdir(parents=True, exist_ok=True)
        tmpj = RESTORE_TMP / "check.zip"
        try:
            ops.join_parts(files, tmpj)
            man = ops.read_manifest(tmpj)
        finally:
            tmpj.unlink(missing_ok=True)
        if man.get("scope") == "bot":
            raise ops.OpsError("این بکاپِ تکی یک ربات است؛ برای بازگردانی کامل، «بکاپ کامل» لازم است.")
        bl = man.get("bots", [])
        return panel("♻️ تأیید بازگردانی",
                     f"🕒 زمان بکاپ: <code>{esc(str(man.get('created_at', ''))[:16])}</code>",
                     f"🤖 ربات‌ها در بکاپ: <b>{len(bl)}</b>  ({kind_counts(bl)})",
                     "همهٔ ربات‌های فعلی خاموش و با دادهٔ بکاپ جایگزین می‌شوند؛ ربات‌هایی که قبلاً روشن بودند دوباره روشن می‌شوند.",
                     hint="مطمئنید؟"), kb([btn("✅ بله، بازگردانی کن", "bk:do", "danger")], [btn("❌ انصراف", "bk:menu", "primary")])

    async def restore_receive(m: Message, state: FSMContext):
        d = m.document
        if d.file_size and d.file_size > 20 * 1024 * 1024:
            return await m.answer("❌ این فایل از ۲۰MB بزرگ‌تر است و ربات‌های تلگرام اجازهٔ دانلودش را ندارند. بکاپ‌های ربات خودکار به بخش‌های کوچک‌تر (.001، .002 …) تقسیم می‌شوند؛ همهٔ بخش‌ها را بفرست.")
        name = re.sub(r"[^A-Za-z0-9._-]", "_", Path(d.file_name or "backup.zip").name)[:80]
        dest = RESTORE_TMP / name
        RESTORE_TMP.mkdir(parents=True, exist_ok=True)
        try:
            await m.bot.download(d, destination=dest)
        except Exception as e:
            return await m.answer("❌ دریافت فایل ناموفق: <code>%s</code>" % esc(str(e)[:150]))
        data = await state.get_data()
        files = [f for f in data.get("files", []) if f != str(dest)] + [str(dest)]
        await state.set_state(Flow.restore)
        await state.update_data(files=files)
        if re.search(r"\.\d{3}$", name):                     # بکاپ چندبخشی: منتظر بقیهٔ بخش‌ها
            return await m.answer(f"📥 بخش دریافت شد: <code>{esc(name)}</code> · تعداد: <b>{len(files)}</b>\nبقیهٔ بخش‌ها را هم بفرست؛ بعد «▶️ ادامه» را بزن.",
                                  reply_markup=kb([btn("▶️ ادامه", "bk:go", "success")], [btn("❌ انصراف", "bk:menu", "danger")]))
        try:
            text, markup = restore_confirm_view([Path(f) for f in files])
        except ops.OpsError as e:
            await state.clear()
            return await m.answer("❌ " + esc(str(e)), reply_markup=kb([btn("💾 بکاپ و انتقال", "bk:menu", "primary")]))
        await m.answer(text, reply_markup=markup)

    @dp.message(Flow.restore, F.document)
    async def restore_doc(m: Message, state: FSMContext):
        if m.from_user.id != FACTORY_OWNER_ID:
            return await state.clear()
        await restore_receive(m, state)

    @dp.message(Flow.restore)
    async def restore_other(m: Message, state: FSMContext):
        if m.from_user.id == FACTORY_OWNER_ID:
            await m.answer("فایل بکاپ را به‌صورت <b>فایل (Document)</b> بفرست.")

    @dp.message(F.document, F.from_user.id == FACTORY_OWNER_ID, F.document.file_name.regexp(r"^saghi_backup_.*\.(zip|\d{3})$"))
    async def restore_direct(m: Message, state: FSMContext):
        """مالک مستقیم فایل بکاپ را بفرستد (بدون زدن دکمه) هم کار می‌کند."""
        if OPS_BUSY["restore"] or OPS_BUSY["update"]:
            return await m.answer("عملیات دیگری در جریان است؛ کمی بعد دوباره بفرست.")
        await state.clear()
        shutil.rmtree(RESTORE_TMP, ignore_errors=True)
        RESTORE_TMP.mkdir(parents=True, exist_ok=True)
        await restore_receive(m, state)

    @dp.callback_query(F.data == "bk:go")
    async def bk_go(c: CallbackQuery, state: FSMContext):
        if not await owner_guard(c):
            return
        data = await state.get_data()
        files = [Path(f) for f in data.get("files", []) if Path(f).exists()]
        if not files:
            return await c.answer("هنوز فایلی نفرستاده‌اید.", show_alert=True)
        try:
            text, markup = restore_confirm_view(files)
        except ops.OpsError as e:
            return await c.answer(str(e)[:190], show_alert=True)
        await edit(c, text, markup)
        await c.answer()

    @dp.callback_query(F.data == "bk:do")
    async def bk_do(c: CallbackQuery, state: FSMContext):
        if not await owner_guard(c):
            return
        if OPS_BUSY["restore"]:
            return await c.answer("بازیابی در جریان است.", show_alert=True)
        data = await state.get_data()
        files = [Path(f) for f in data.get("files", []) if Path(f).exists()]
        await state.clear()
        if not files:
            return await c.answer("فایل‌ها منقضی شدند؛ دوباره بفرستید.", show_alert=True)
        await c.answer("⏳ شروع شد…")
        _spawn(run_restore(c.bot, c.from_user.id, files, c.from_user.id))

    @dp.callback_query(F.data == "upd:ask")
    async def upd_ask(c: CallbackQuery):
        if not await owner_guard(c):
            return
        n = one("SELECT COUNT(*) n FROM bots WHERE desired='run'")["n"]
        src = (f"📥 منبع: گیت‌هاب <code>{esc(GITHUB_REPO)}</code> (شاخهٔ {esc(GITHUB_BRANCH)})" if GITHUB_REPO
               else "📥 منبع: سورس فعلی مادر (بعد از دیپلوی). برای دریافت خودکار از گیت‌هاب متغیر <code>GITHUB_REPO</code> (مثل user/repo) و برای مخزن خصوصی <code>GITHUB_TOKEN</code> را در تنظیمات محیط Waifly بگذارید.")
        await edit(c, panel("🔄 به‌روزرسانی همه", src, f"🤖 {n} ربات روشن یکی‌یکی با آخرین سورس ری‌استارت می‌شوند (چند ثانیه قطعی برای هر ربات).",
                            "اگر کد خود مادر عوض شده باشد، مادر هم ری‌استارت می‌شود و ربات‌ها خودکار برمی‌گردند.",
                            hint="شروع شود؟"),
                   kb([btn("✅ شروع به‌روزرسانی", "upd:go", "success")], [btn("❌ انصراف", "home", "danger")]))
        await c.answer()

    @dp.callback_query(F.data == "upd:go")
    async def upd_go(c: CallbackQuery):
        if not await owner_guard(c):
            return
        if OPS_BUSY["update"] or OPS_BUSY["restore"]:
            return await c.answer("عملیات دیگری در جریان است.", show_alert=True)
        try:
            if time.time() - float(get_meta("last_update_try", "0") or 0) < 60:
                return await c.answer("به‌روزرسانی قبلی تازه انجام شده؛ یک دقیقه بعد دوباره تلاش کنید.", show_alert=True)
        except ValueError:
            pass
        await c.answer("⏳ شروع شد…")
        _spawn(run_update(c.bot, c.from_user.id, c.from_user.id))

    # ── مالک ──
    @dp.callback_query(F.data == "access:menu")
    async def access_menu(c: CallbackQuery, state: FSMContext):
        if not await owner_guard(c):
            return
        await state.clear()
        users = rows("SELECT user_id FROM access WHERE user_id!=? ORDER BY created_at", (FACTORY_OWNER_ID,))
        btns = [[btn(f"🗑 حذف {r['user_id']}", f"access:del:{r['user_id']}", "danger")] for r in users]
        await edit(c, panel("👥 دسترسی ساخت", f"👑 مالک: <code>{FACTORY_OWNER_ID}</code>", *[f"• <code>{r['user_id']}</code>" for r in users],
                            hint="افراد این لیست ربات را بدون پرداخت و بدون انقضا می‌سازند. بقیه طبق قیمت‌های «مدیریت مالی» می‌سازند (یا اگر مالک ربات را خصوصی کرده باشد، فقط همین افراد)."),
                   kb([btn("➕ افزودن کاربر", "access:add", "success")], *btns, [btn("🔙 بازگشت", "home", "danger")]))
        await c.answer()

    @dp.callback_query(F.data == "access:add")
    async def access_add(c: CallbackQuery, state: FSMContext):
        if not await owner_guard(c):
            return
        await state.set_state(Flow.access_user)
        await edit(c, panel("➕ افزودن کاربر", hint="آیدی عددی کاربر را بفرستید:"), kb([btn("❌ انصراف", "access:menu", "danger")]))
        await c.answer()

    @dp.message(Flow.access_user)
    async def access_user(m: Message, state: FSMContext):
        if m.from_user.id != FACTORY_OWNER_ID:
            return await state.clear()
        if not re.fullmatch(r"\d{3,15}", (m.text or "").strip()):
            return await m.answer("❌ آیدی عددی معتبر بفرستید.")
        uid = int(m.text.strip())
        run("INSERT OR REPLACE INTO access(user_id,granted_by,created_at) VALUES(?,?,?)", (uid, FACTORY_OWNER_ID, now()))
        audit(FACTORY_OWNER_ID, "access_add", None, str(uid))
        await state.clear()
        await m.answer(f"✅ دسترسی <code>{uid}</code> اضافه شد.", reply_markup=kb([btn("👥 دسترسی ساخت", "access:menu", "primary")], [btn("🏠 خانه", "home", "danger")]))

    @dp.callback_query(F.data.startswith("access:del:"))
    async def access_del(c: CallbackQuery, state: FSMContext):
        if not await owner_guard(c):
            return
        uid = int(c.data.split(":")[2])
        if uid == FACTORY_OWNER_ID:
            return await c.answer("مالک کارخانه قابل حذف نیست.", show_alert=True)
        run("DELETE FROM access WHERE user_id=?", (uid,))
        audit(FACTORY_OWNER_ID, "access_del", None, str(uid))
        await c.answer("حذف شد")
        await access_menu(c, state)

    @dp.callback_query(F.data == "audit")
    async def audit_cb(c: CallbackQuery):
        if not await owner_guard(c):
            return
        rs = rows("SELECT * FROM audit ORDER BY id DESC LIMIT 25")
        lines = [f"<code>{r['created_at'][5:16].replace('T', ' ')}</code> {r['actor_id']} · {esc(r['action'])} · #{r['bot_id'] or '-'}" for r in rs]
        await edit(c, panel("📜 لاگ مادر", *(lines or ["لاگی نیست."])), kb([btn("🔙 بازگشت", "home", "danger")]))
        await c.answer()

    from types import SimpleNamespace
    import factory_market
    factory_market.IDLE_FN = is_idle
    MARKET["poll"] = factory_market.register(dp, SimpleNamespace(btn=btn, kb=kb, panel=panel, edit=edit, owner_id=FACTORY_OWNER_ID))

    import factory_wide
    factory_wide.register(dp, SimpleNamespace(btn=btn, kb=kb, panel=panel, edit=edit, owner_id=FACTORY_OWNER_ID,
                                              bot_names=lambda u: {r["id"]: r["username"] for r in rows("SELECT id, username FROM bots WHERE kind='uploader' AND created_by=?", (u,))}))

    @dp.callback_query()
    async def stale(c: CallbackQuery):
        await c.answer("این دکمه منقضی شده؛ /start را بزنید.", show_alert=True)

    return dp


async def expiry_loop(bot):
    """هر ۱۰ دقیقه: ربات‌های منقضی را خاموش و دو روز مانده به پایان هشدار می‌دهد."""
    while True:
        try:
            sync_pool_map()
            for r in rows("SELECT * FROM bots WHERE expires_at!=''"):
                try:
                    exp = datetime.fromisoformat(r["expires_at"]).timestamp()
                except ValueError:
                    continue
                if exp <= time.time():
                    if r["desired"] == "run" or r["status"] == "running":
                        await stop_child(r["id"], user_request=True)
                        try:
                            await bot.send_message(r["owner_id"], f"⛔ اشتراک ربات <b>@{esc(r['username'])}</b> (#{r['id']}) تمام شد و ربات خاموش شد.\nاز «📋 ربات‌های من ← مدیریت ← ⏳ تمدید» دوباره روشنش کنید.")
                        except Exception:
                            pass
                else:
                    left = exp - time.time()
                    stage = 2 if left <= 86400 else (1 if left <= 3 * 86400 else 0)    # v26: هشدار ۳ روز مانده و دوباره ۱ روز مانده
                    if stage > int(r["expiry_warned"] or 0):
                        run("UPDATE bots SET expiry_warned=? WHERE id=?", (stage, r["id"]))
                        txt = (f"⏰ <b>کمتر از ۱ روز</b> به پایان اشتراک ربات <b>@{esc(r['username'])}</b> (#{r['id']}) مانده؛ بعد از آن ربات خاموش می‌شود."
                               if stage == 2 else
                               f"⏳ حدود ۳ روز به پایان اشتراک ربات <b>@{esc(r['username'])}</b> (#{r['id']}) مانده؛ از همین‌جا تمدید کن.")
                        try:
                            await bot.send_message(r["owner_id"], txt, reply_markup=kb([btn("🔄 مدیریت و تمدید", f"bot:{r['id']}:mine:0", "success")]))
                        except Exception:
                            pass
        except asyncio.CancelledError:
            raise
        except Exception:
            log.exception("expiry loop")
        await asyncio.sleep(600)


async def mother_menu():
    """دکمهٔ Menu خود ربات مادر: /start برای همه، /panel و /cancel برای مالک."""
    try:
        await apply_menu(FACTORY_TOKEN, "mother", FACTORY_OWNER_ID)
    except Exception as e:
        log.warning("mother menu failed: %s", type(e).__name__)


async def main():
    init_db()
    WAL.init(db, FACTORY_OWNER_ID)
    import factory_wide
    factory_wide.init()
    bot = Bot(FACTORY_TOKEN, default=DefaultBotProperties(parse_mode=ParseMode.HTML))
    dp = build_dispatcher()
    try:
        mother_me = await bot.get_me()
        set_meta("mother_username", mother_me.username or "")
    except Exception:
        log.exception("could not read mother bot username")
    await bot.delete_webhook(drop_pending_updates=True)
    try:
        await start_gj_server(bot)
    except Exception:
        log.exception("global-join server failed to start (continuing without it)")
    try:
        public_base = get_meta("ipcheck_url", "") or IPC.default_base()
        if not public_base.startswith("https://"):
            public_base = IPC.default_base()
            set_meta("ipcheck_url", public_base)
        import factory_miniapp
        import factory_ton
        import factory_wide as _fw
        from types import SimpleNamespace as _NS
        factory_miniapp.CTX.M = sys.modules[__name__]
        factory_miniapp.CTX.bot = bot
        factory_miniapp.CTX.W = WAL
        factory_miniapp.CTX.WD = _fw
        factory_miniapp.CTX.T = factory_ton
        import factory_shop
        factory_shop.init()
        factory_miniapp.CTX.SHOP = factory_shop
        factory_miniapp.CTX.public_base = lambda: (get_meta("ipcheck_url", "") or IPC.default_base())
        factory_miniapp.CTX.mother_username = lambda: get_meta("mother_username", "")
        await IPC.start(lambda i: (one("SELECT bot_token FROM bots WHERE id=?", (i,)) or {"bot_token": ""})["bot_token"] or "", ROOT / "ipcheck.sqlite3",
                        FACTORY_TOKEN, public_base, factory_db_path=DB_PATH, bots_dir=BOTS_DIR, factory_token=FACTORY_TOKEN, factory_owner_id=FACTORY_OWNER_ID)
        # Telegram Mini Apps require HTTPS. The same public host/port already serves the IP-check pages.
        miniapp_url = public_base.rstrip("/") + "/app"
        if miniapp_url.startswith("https://"):
            try:
                await bot.set_chat_menu_button(menu_button=MenuButtonWebApp(text="باز کردن برنامه", web_app=WebAppInfo(url=miniapp_url)))
            except Exception:
                log.exception("Mini App menu button could not be configured")
    except Exception:
        log.exception("ipcheck server failed to start (continuing without it)")
    _spawn(auto_backup_loop(bot))
    _spawn(mother_menu())
    _spawn(expiry_loop(bot))
    _spawn(idle_manager())
    if MARKET.get("poll"):
        _spawn(MARKET["poll"](bot))
    async def _restore_children():
        """بازیابی پله‌ای: یکی‌یکی با فاصله و منتظر رم آزاد (استارت همزمان همهٔ ربات‌ها = جهش رم = کشته‌شدن توسط OOM)."""
        for r in rows("SELECT id FROM bots WHERE desired='run' ORDER BY id"):
            try:
                await wait_headroom()
                await start_child(r["id"])
            except Exception:
                log.exception("restore failed for %s", r["id"])
            await asyncio.sleep(3)
    _spawn(_restore_children())
    try:
        await dp.start_polling(bot)
    finally:
        STATE["shutdown"] = True  # وضعیت «در حال اجرا» حفظ می‌شود تا بعد از دیپلوی دوباره بالا بیایند
        for p in list(PROCS.values()):
            if p.returncode is None:
                p.terminate()
        await asyncio.gather(*[asyncio.wait_for(p.wait(), 8) for p in list(PROCS.values())], return_exceptions=True)


if __name__ == "__main__":
    asyncio.run(main())
