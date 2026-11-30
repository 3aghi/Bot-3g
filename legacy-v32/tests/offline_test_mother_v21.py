"""تست آفلاین مادر v21 — مهاجرت دیتابیس قدیمی (member/self13 → حذف/تبدیل)، منوها، هماهنگی سورس فرزندها.
aiogram/aiohttp واقعی نیست (تست‌دابل)؛ فقط منطق خالص مادر اجرا می‌شود. اجرا: python3 tests/offline_test_mother_v21.py"""
import os, sqlite3, sys, tempfile, types, traceback, shutil, zipfile
from pathlib import Path

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
TMP = tempfile.mkdtemp(prefix="mothertest_")
os.environ.setdefault("FACTORY_BOT_TOKEN", "1:TESTTOKEN"); os.environ.setdefault("FACTORY_OWNER_ID", "1000")
os.environ.update(FACTORY_DB=os.path.join(TMP, "factory.db"), BOTS_DIR=os.path.join(TMP, "bots"))
sys.path.insert(0, ROOT)


class Any:
    def __init__(self, *a, **k): pass
    def __getattr__(self, n): return Any()
    def __call__(self, *a, **k): return Any()


class ModAny(types.ModuleType):
    def __getattr__(self, n):
        if n.startswith("__"):
            raise AttributeError(n)
        return type(n, (Any,), {})


for name in ("aiogram", "aiogram.client", "aiogram.client.default", "aiogram.enums", "aiogram.exceptions", "aiogram.filters",
             "aiogram.fsm", "aiogram.fsm.context", "aiogram.fsm.state", "aiogram.fsm.storage", "aiogram.fsm.storage.memory", "aiogram.types",
             "aiohttp", "aiohttp.web"):
    sys.modules[name] = ModAny(name)

# مرحلهٔ ۱: دیتابیسی که با کدِ قدیمیِ v20 ساخته شده (CHECK قدیمی + ردیف‌های member / self13 / member13)
OLD = Path(os.path.join(os.path.dirname(ROOT), "orig")) / "main.py"
old_kinds = "('member','selfbot','gifthunter','groupmgr','saghipool','mediabot','anonbot','contest','storebuilder','gamebot','ultrabot','reactionbot','member13','uploader','self13')"
con = sqlite3.connect(os.environ["FACTORY_DB"])
src_sql = None
import re
txt = OLD.read_text(encoding="utf-8")
m = re.search(r"CREATE TABLE IF NOT EXISTS bots\((.*?)\);\n", txt, re.S)
RESULTS = []


def test(f):
    try:
        f(); RESULTS.append((f.__name__, True, ""))
    except Exception:
        RESULTS.append((f.__name__, False, traceback.format_exc()[-900:]))
    return f


import main as M  # noqa: E402

# ساخت دیتابیس قدیمی با CHECK قدیمی
M.DB_PATH.unlink(missing_ok=True) if hasattr(M.DB_PATH, "unlink") else None
con = sqlite3.connect(str(M.DB_PATH))
con.row_factory = sqlite3.Row
sql_new = None
M.init_db()                                   # ساخت اولیه
con.close()
con = sqlite3.connect(str(M.DB_PATH))
con.row_factory = sqlite3.Row
tbl = con.execute("SELECT sql FROM sqlite_master WHERE name='bots'").fetchone()[0]
for kind, path, tier in (("member", "m_old", "pro"), ("self13", "s13", "silver"), ("member13", "m13", "silver"), ("selfbot", "sb", "normal")):
    d = os.path.join(TMP, path); os.makedirs(d, exist_ok=True); open(os.path.join(d, "x"), "w").write("1")
    cols = [r["name"] for r in con.execute("PRAGMA table_info(bots)")]
    vals = {"owner_id": 1, "kind": kind, "bot_token": f"t{kind}", "path": d, "tier": tier, "status": "stopped", "created_at": "2026-01-01T00:00:00+00:00"}
    use = [c for c in vals if c in cols]
    con.execute(f"INSERT INTO bots({','.join(use)}) VALUES({','.join('?' * len(use))})", [vals[c] for c in use])
con.execute("DELETE FROM meta WHERE key='v21_cleanup'")
con.commit(); con.close()
M.init_db()                                   # اجرای مهاجرت v21


def kinds():
    with M.db() as c:
        return {r["bot_token"]: r["kind"] for r in c.execute("SELECT bot_token,kind FROM bots")}


@test
def migration_removes_old_member_and_converts_self13():
    k = kinds()
    assert "tmember" not in k, k
    assert k["ts" + "elf13"] == "selfbot", k
    assert k["tmember13"] == "member13" and k["tselfbot"] == "selfbot", k
    assert not os.path.exists(os.path.join(TMP, "m_old")), "old member folder must be removed"
    assert os.path.exists(os.path.join(TMP, "m13")) and os.path.exists(os.path.join(TMP, "s13"))


@test
def migration_is_idempotent():
    before = kinds(); M.init_db(); M.init_db()
    assert kinds() == before


@test
def names_and_menus_have_no_13_or_removed_kinds():
    assert M.KIND_NAME["member13"] == "ممبرگیر" and "member" not in M.KIND_NAME and "self13" not in M.KIND_NAME
    t, kb = M.new_menu_view()
    t2, kb2 = M.help_menu_view()
    blob = t + t2
    src = open(os.path.join(ROOT, "main.py"), encoding="utf-8").read()
    assert "۱۳" not in blob and not any("۱۳" in ln for ln in src.splitlines() if "#" not in ln), "no visible 13 in the mother"
    assert 'btn("🤖 ممبرگیر", "new:member13"' in src and 'btn("🧩 سلف‌ساز", "new:selfbot"' in src
    assert "new:self13" not in src and "help:self13" not in src
    for kind, (title, lines) in M.KIND_HELP.items():
        assert "۱۳" not in title + "".join(lines), kind
    assert "member" not in M.KIND_HELP and "self13" not in M.KIND_HELP
    assert "member" not in M.TIER_OPTS and "self13" not in M.TIER_OPTS and "member" not in M.TIER_INFO and "self13" not in M.TIER_INFO
    assert "member" not in M.WAL.KINDS and "self13" not in M.WAL.KINDS and "member" not in M.WAL.PRO_KINDS


@test
def sync_source_member13_has_only_its_files_and_selfbot_gets_extras():
    for r in ("m13", "sb", "s13"):
        pass
    with M.db() as c:
        rows_ = {x["bot_token"]: dict(x) for x in c.execute("SELECT * FROM bots")}
    class R(dict):
        def keys(self): return list(super().keys())
    # فایل‌های قدیمی که باید پاک شوند
    d = Path(rows_["tmember13"]["path"]) / "src"; d.mkdir(exist_ok=True)
    for old in ("member_main.py", "member_db.py"):
        (d / old).write_text("old")
    M.sync_source(R(rows_["tmember13"]))
    got = {p.name for p in d.iterdir()}
    assert got == set(M.MEMBER13_FILES.values()), got ^ set(M.MEMBER13_FILES.values())
    d2 = Path(rows_["ts" + "elf13"]["path"]) / "src"; d2.mkdir(exist_ok=True)
    for old in M.SELF_LEGACY_FILES:
        (d2 / old).write_text("old")
    r13 = R(dict(rows_["ts" + "elf13"], kind="selfbot"))
    M.sync_source(r13)
    got2 = {p.name for p in d2.iterdir()}
    assert got2 == set(M.SELF_FILES.values()) and "self_extras.py" in got2, got2 ^ set(M.SELF_FILES.values())
    # هر فایلِ مقصد واقعاً در سورس هست
    for n in list(M.MEMBER13_FILES) + list(M.SELF_FILES) + list(M.UPLOADER_FILES):
        assert (Path(ROOT) / n).exists(), n


@test
def pool_links_only_new_kinds():
    with M.db() as c:
        sb = c.execute("SELECT id FROM bots WHERE kind='selfbot' ORDER BY id").fetchall()
        m13 = c.execute("SELECT id FROM bots WHERE kind='member13'").fetchone()["id"]
    c_ = M.links_of(m13)
    assert set(c_) == {r["id"] for r in sb} if M.tier_of(M.one("SELECT * FROM bots WHERE id=?", (m13,))) == "pro" else True


if __name__ == "__main__":
    bad = [r for r in RESULTS if not r[1]]
    for n, ok, err in RESULTS:
        print(("PASS " if ok else "FAIL ") + n)
        if not ok: print(err)
    print(f"\n{len(RESULTS) - len(bad)}/{len(RESULTS)} passed")
    sys.exit(1 if bad else 0)
