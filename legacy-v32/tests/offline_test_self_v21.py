"""تست آفلاین سلف‌ساز v21 — با تست‌دابل (Pyrogram/pytz جعلی)، بدون تلگرام واقعی.
تأیید می‌کند: رنگ اکانت‌ها (🟢/🔵/🔴)، نخاله‌یابی و حذف، روشن‌کردن همه، نظارت خودکار، اکانت تکراری، امکانات جدید و دکمه‌های پنل.
اجرا: python3 tests/offline_test_self_v21.py"""
import asyncio
import os
import sqlite3
import sys
import tempfile
import time
import traceback
import types
from datetime import datetime, timedelta, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
TMP = tempfile.mkdtemp(prefix="selftest_")
os.chdir(TMP)
os.makedirs("sessions", exist_ok=True)
os.environ.update(DB_PATH=os.path.join(TMP, "self.db"), BOT_TOKEN="1:T", API_ID="1", API_HASH="h", OWNER_ID="111", BOT_TIER="pro")
sys.path.insert(0, ROOT)


# ───────────── تست‌دابل‌ها ─────────────
class FakeErr(Exception):
    pass


def make_pkg(name, **attrs):
    m = types.ModuleType(name)
    m.__dict__.update(attrs)
    sys.modules[name] = m
    return m


class Any:
    """هر attribute را کلاس عمومی برمی‌گرداند (برای import از pyrogram.filters/enums...)."""
    def __init__(self, *a, **k): pass
    def __getattr__(self, n): return Any()
    def __call__(self, *a, **k): return Any()
    def __and__(self, o): return self
    def __rand__(self, o): return self
    def __or__(self, o): return self
    def __invert__(self): return self


class ModAny(types.ModuleType):
    def __getattr__(self, n):
        if n.startswith("__"):
            raise AttributeError(n)
        return type(n, (Any,), {})


class Btn:
    def __init__(self, text, callback_data=None, **kw):
        self.text, self.callback_data = text, callback_data


class Markup:
    def __init__(self, rows):
        self.inline_keyboard = rows


FAKE_CLIENTS = {}          # session_name -> "ok" | "dead" | "flood" | "hang"
STARTED = []


class FakeMe:
    def __init__(self, i):
        self.id, self.username, self.first_name, self.last_name, self.is_premium = i, f"u{i}", f"N{i}", None, False


class FakeClient:
    ME = {}

    def __init__(self, name, **kw):
        self.name = name
        self.kw = kw
        self.is_connected = False

    async def start(self):
        beh = FAKE_CLIENTS.get(self.name, "ok")
        if beh == "dead":
            raise type("AuthKeyUnregistered", (FakeErr,), {})("401 AUTH_KEY_UNREGISTERED")
        if beh == "flood":
            raise type("FloodWait", (FakeErr,), {})("420 FLOOD_WAIT")
        self.is_connected = True
        STARTED.append(self.name)

    async def stop(self):
        self.is_connected = False

    async def get_me(self):
        return FakeMe(FakeClient.ME.get(self.name, abs(hash(self.name)) % 10**8))

    async def send_message(self, *a, **k):
        return None


class FakeEngine:
    def __init__(self, mgr, aid, client):
        self.mgr, self.aid, self.client = mgr, aid, client
        self.reaction_only, self.listen, self.tasks = False, False, []
        self.me = None

    async def start(self, reaction_only=False, listen=False):
        self.me = await self.client.get_me()
        self.reaction_only, self.listen = bool(reaction_only), bool(listen)

    async def stop(self):
        pass


pyro = make_pkg("pyrogram", Client=FakeClient, filters=Any(), idle=lambda: None)
pyro.__path__ = []
make_pkg("pyrogram.errors", SessionPasswordNeeded=FakeErr, PhoneCodeInvalid=FakeErr, PhoneCodeExpired=FakeErr, PasswordHashInvalid=FakeErr,
         PhoneNumberInvalid=FakeErr, MessageNotModified=type("MessageNotModified", (Exception,), {}), FloodWait=FakeErr, UserNotParticipant=FakeErr, RPCError=FakeErr)
sys.modules["pyrogram.types"] = ModAny("pyrogram.types")
sys.modules["pyrogram.types"].InlineKeyboardMarkup = Markup
sys.modules["pyrogram.types"].InlineKeyboardButton = Btn
sys.modules["pyrogram.enums"] = ModAny("pyrogram.enums")
sys.modules["pyrogram.raw"] = ModAny("pyrogram.raw")
make_pkg("pytz", timezone=lambda n: timezone.utc)
make_pkg("self_engine", Engine=FakeEngine)

import self_db as db  # noqa: E402
import self_manager as SM  # noqa: E402
import self_extras as X  # noqa: E402

db.init_db()
RESULTS = []


def test(f):
    def run():
        try:
            r = f()
            if asyncio.iscoroutine(r):
                asyncio.run(r)
            RESULTS.append((f.__name__, True, ""))
        except Exception:
            RESULTS.append((f.__name__, False, traceback.format_exc()[-900:]))
    run.__name__ = f.__name__
    run._is_test = True
    return run


_N = [0]


def mk_session(name, valid=True, user_id=5):
    path = os.path.join("sessions", name + ".session")
    con = sqlite3.connect(path)
    con.execute("CREATE TABLE sessions(dc_id INTEGER PRIMARY KEY, api_id INTEGER, test_mode INTEGER, auth_key BLOB, date INTEGER NOT NULL, user_id INTEGER, is_bot INTEGER)")
    con.execute("INSERT INTO sessions VALUES(2,1,0,?,0,?,0)", (b"k" * 256 if valid else None, user_id if valid else None))
    con.commit()
    con.close()


def mk_account(days=0, session="ok", blocked=False, enabled=1, tg_id=None):
    _N[0] += 1
    phone = f"+98912000{_N[0]:04d}"
    name = "account_" + phone[1:]
    aid = db.add_account(phone, name, 111)
    if session == "ok":
        mk_session(name)
    elif session == "incomplete":
        mk_session(name, valid=False)
    elif session == "empty":
        open(os.path.join("sessions", name + ".session"), "wb").close()
    elif session == "garbage":
        open(os.path.join("sessions", name + ".session"), "wb").write(b"not a sqlite file at all" * 10)
    db.update_account(aid, blocked=1 if blocked else 0, enabled=enabled, user_id=tg_id or (1000 + _N[0]))
    if days:
        db.add_days(aid, days, f"{days}d")
    FakeClient.ME[name] = tg_id or (1000 + _N[0])
    return aid


def new_mgr():
    class Bot:
        sent = []

        async def send_message(self, chat, text, **k):
            Bot.sent.append((chat, text))

        async def send_document(self, chat, path, **k):
            Bot.sent.append((chat, "DOC:" + os.path.basename(path)))
    SM.free_mem_mb = lambda: None
    m = SM.Manager(1, "h", Bot(), 111)
    m._bot = Bot
    return m


def wipe():
    for a in db.list_accounts():
        with db.db() as c:
            pass
    asyncio.run(_wipe())


async def _wipe():
    m = new_mgr()
    for a in db.list_accounts():
        await m.remove_account(a["id"])
    FAKE_CLIENTS.clear()
    STARTED.clear()


# ───────────── تست‌ها ─────────────
@test
def colors_only_depend_on_sub_and_session():
    wipe()
    m = new_mgr()
    green = mk_account(days=10)
    blue = mk_account(days=0)
    red_nosess = mk_account(days=10, session="none")
    red_inc = mk_account(days=10, session="incomplete")
    red_empty = mk_account(session="empty")
    red_garb = mk_account(session="garbage")
    blocked = mk_account(days=10, blocked=True)
    assert m.state_of(green) == "green"
    assert m.state_of(blue) == "blue"
    for x in (red_nosess, red_inc, red_empty, red_garb):
        assert m.state_of(x) == "red", (x, m.junk_reason(x))
    assert m.state_of(blocked) == "blocked"
    # هیچ موتوری روشن نیست، ولی سبز/آبی همچنان سبز/آبی است (رنگ از «موتور روشن» نمی‌آید)
    assert not m.engines and m.state_of(green) == "green" and m.state_of(blue) == "blue"
    # خاموش‌کردن توسط مالک رنگ را عوض نمی‌کند
    db.update_account(green, enabled=0)
    assert m.state_of(green) == "green"
    c = m.counts()
    assert (c["green"], c["blue"], c["red"], c["blocked"]) == (1, 1, 4, 1), c


@test
def junk_detection_and_purge_removes_rows_and_files():
    wipe()
    m = new_mgr()
    good = mk_account(days=5)
    bad = [mk_account(session="none"), mk_account(session="incomplete"), mk_account(session="empty"), mk_account(session="garbage")]
    names = {x: db.get_account(x)["session_name"] for x in bad}
    assert {a["id"] for a, _ in m.junk_list()} == set(bad)
    # اکانتِ درحال ورود هرگز نخاله نیست
    m.logins[bad[0]] = {"client": None}
    assert bad[0] not in {a["id"] for a, _ in m.junk_list()}
    m.logins.pop(bad[0])
    gone = asyncio.run(m.purge_junk())
    assert len(gone) == 4, gone
    left = [a["id"] for a in db.list_accounts()]
    assert left == [good], left
    for x, n in names.items():
        assert not os.path.exists(os.path.join("sessions", n + ".session"))
    assert os.path.exists(os.path.join("sessions", db.get_account(good)["session_name"] + ".session"))


@test
def dead_session_error_marks_red_but_transient_does_not():
    wipe()
    m = new_mgr()
    a_dead, a_flood = mk_account(days=3), mk_account(days=3)
    FAKE_CLIENTS[db.get_account(a_dead)["session_name"]] = "dead"
    FAKE_CLIENTS[db.get_account(a_flood)["session_name"]] = "flood"
    ok1, e1 = asyncio.run(m.start_account(a_dead))
    ok2, e2 = asyncio.run(m.start_account(a_flood))
    assert not ok1 and not ok2
    assert m.state_of(a_dead) == "red", db.get_account(a_dead)["last_error"]      # سشن باطل ← نخاله
    assert m.state_of(a_flood) == "green"                                        # خطای گذرا ← همچنان سبز و بازتلاش می‌شود
    assert m.junk_reason(a_flood) is None


@test
def power_on_all_green_for_subscribed_blue_for_expired():
    wipe()
    m = new_mgr()
    sub = [mk_account(days=5) for _ in range(3)]
    exp = [mk_account(days=0) for _ in range(3)]
    off = mk_account(days=5, enabled=0)
    junk = mk_account(session="none")
    up, bad, why = asyncio.run(m.power_on_all())
    assert up == 7 and not bad and not why, (up, bad, why)
    for x in sub + [off]:
        e = m.engines[x]
        assert e.reaction_only is False, x                       # اشتراک‌دار ← سلف کامل
        assert db.get_account(x)["enabled"] == 1
    for x in exp:
        assert m.engines[x].reaction_only is True, x             # منقضی ← آماده‌به‌کار
    assert junk not in m.engines
    c = m.counts()
    assert (c["green"], c["blue"], c["red"]) == (4, 3, 1), c


@test
def power_on_all_reports_reasons_and_never_changes_colors():
    wipe()
    m = new_mgr()
    ok = [mk_account(days=5) for _ in range(2)]
    fl = [mk_account(days=5) for _ in range(2)]
    for x in fl:
        FAKE_CLIENTS[db.get_account(x)["session_name"]] = "flood"
    up, bad, why = asyncio.run(m.power_on_all())
    assert up == 2 and len(bad) == 2 and why.get("FloodWait") == 2, (up, bad, why)
    assert all(m.state_of(x) == "green" for x in ok + fl)


@test
def supervisor_restarts_disconnected_and_retries_missing():
    wipe()
    m = new_mgr()
    a1, a2 = mk_account(days=5), mk_account(days=0)
    asyncio.run(m.power_on_all())
    assert a1 in m.engines and a2 in m.engines
    m.engines[a1].client.is_connected = False          # اتصال افتاده
    before = len(STARTED)
    asyncio.run(m.supervise_once())                    # دور اول: فقط شمارش
    assert a1 in m.engines
    asyncio.run(m.supervise_once())                    # دور دوم: ریستارت
    assert m.engines[a1].client.is_connected is True and len(STARTED) > before
    # موتوری که از فهرست افتاده، خودش دوباره بالا می‌آید
    m.engines.pop(a2)
    m.retry_at.clear()
    asyncio.run(m.supervise_once())
    assert a2 in m.engines


@test
def expired_full_engine_turns_into_standby_not_off():
    wipe()
    m = new_mgr()
    a = mk_account(days=5)
    asyncio.run(m.power_on_all())
    assert m.engines[a].reaction_only is False
    db.expire_now(a)
    asyncio.run(m.supervise_once())
    assert a in m.engines and m.engines[a].reaction_only is True
    assert m.state_of(a) == "blue"


@test
def duplicate_telegram_user_does_not_break_start():
    wipe()
    m = new_mgr()
    a1 = mk_account(days=5, tg_id=777)
    a2 = mk_account(days=5, tg_id=778)
    FakeClient.ME[db.get_account(a2)["session_name"]] = 777           # همان اکانتِ تلگرام با شمارهٔ دیگر ثبت شده
    ok1, _ = asyncio.run(m.start_account(a1))
    ok2, err2 = asyncio.run(m.start_account(a2))
    assert ok1 and ok2, err2
    assert a2 in m.engines and "تکراری" in (db.get_account(a2)["last_error"] or "")


@test
def failed_start_leaves_no_zombie_engine():
    wipe()
    m = new_mgr()
    a = mk_account(days=5)
    orig = db.set_started
    db.set_started = lambda *x, **k: (_ for _ in ()).throw(RuntimeError("boom"))
    try:
        ok, _ = asyncio.run(m.start_account(a))
    finally:
        db.set_started = orig
    assert not ok and a not in m.engines


@test
def extras_expiry_report_csv_and_autopurge():
    wipe()
    m = new_mgr()
    soon = mk_account(days=2)
    far = mk_account(days=60)
    junk = mk_account(session="none")
    asyncio.run(m.power_on_all())
    Bot = m._bot
    Bot.sent.clear()
    db.set_config("x_backup", "1")
    asyncio.run(X.tick(m.bot, m, now=time.time() + 10))
    txt = "\n".join(t for _, t in Bot.sent)
    assert "اشتراک نزدیک انقضا" in txt and db.get_account(soon)["phone"] in txt and db.get_account(far)["phone"] not in txt, txt
    assert "گزارش سلف‌ساز" in txt and "نخاله" in txt
    assert "DOC:self_backup_" in txt
    # روزی یک‌بار: دور دوم تکرار نمی‌کند
    Bot.sent.clear()
    asyncio.run(X.tick(m.bot, m, now=time.time() + 20))
    assert not any("نزدیک انقضا" in t for _, t in Bot.sent)
    p = X.csv_file(m)
    body = open(p, encoding="utf-8-sig").read()
    os.remove(p)
    assert "نخاله" in body and "اشتراک‌دار" in body and "بدون سشن" in body
    # پاکسازی خودکار
    db.set_config("x_autopurge", "1")
    db.set_config("x_junk_ts", "0")
    asyncio.run(X.tick(m.bot, m, now=time.time() + 30))
    assert junk not in [a["id"] for a in db.list_accounts()]


@test
def bulk_extend_skips_junk_and_blocked():
    wipe()
    m = new_mgr()
    a = mk_account(days=0)
    b = mk_account(days=5)
    j = mk_account(session="none")
    k = mk_account(days=0, blocked=True)
    n = asyncio.run(X.bulk_extend(m, 7, only_expired=True))
    assert n == 1 and db.sub_info(a)["active"] and db.sub_info(b)["days"] <= 5 and not db.sub_info(j)["active"] and not db.sub_info(k)["active"]
    n = asyncio.run(X.bulk_extend(m, 30))
    assert n == 2


# ───────────── دکمه‌های پنل (end-to-end با bot جعلی) ─────────────
class FakeMsg:
    def __init__(self, bot): self.bot = bot
    async def edit_text(self, text, **k): self.bot.sent.append(("edit", text))


class FakeBot:
    def __init__(self):
        self.cb = None
        self.sent = []
        self.handlers = []

    def on_callback_query(self, *a, **k):
        def deco(f):
            self.cb = f
            return f
        return deco

    def __getattr__(self, n):
        if n.startswith("on_"):
            return lambda *a, **k: (lambda f: f)
        raise AttributeError(n)

    async def send_message(self, chat, text, **k):
        self.sent.append((chat, text, k.get("reply_markup")))
        return FakeMsg(self)

    async def send_document(self, chat, path, **k):
        self.sent.append((chat, "DOC", None))


class FakeCQ:
    def __init__(self, data, uid=111):
        self.data = data
        self.from_user = types.SimpleNamespace(id=uid)
        self.answers, self.edits = [], []
        self.message = types.SimpleNamespace()

    async def answer(self, text="", show_alert=False, **k): self.answers.append((text, show_alert))
    async def edit_message_text(self, text, reply_markup=None, **k): self.edits.append((text, reply_markup))


def buttons(markup):
    return [b.text for row in markup.inline_keyboard for b in row] if markup else []


def setup_panel():
    wipe()
    import importlib
    import self_botui as botui
    importlib.reload(botui)
    bot = FakeBot()
    mgr = new_mgr()
    mgr.bot = bot
    botui.register(bot, mgr)
    return bot, mgr


@test
def panel_list_shows_three_colors_and_renamed_buttons():
    bot, mgr = setup_panel()
    g, b, r = mk_account(days=9), mk_account(days=0), mk_account(session="none")
    cq = FakeCQ("m:al:0")
    asyncio.run(bot.cb(None, cq))
    text, kb = cq.edits[-1]
    labels = buttons(kb)
    joined = "\n".join(labels)
    assert any(t.startswith("🟢 +98912") for t in labels) and any(t.startswith("🔵") for t in labels) and any(t.startswith("🔴") for t in labels), joined
    assert "🧹 حذف نخاله‌ها" in labels and "🟢 روشن‌کردن همه" in labels, labels
    assert "🧹 حذف بدون‌سشن/خراب" not in labels and "🟡" not in joined + text
    # فیلتر
    cq = FakeCQ("m:al:0:red")
    asyncio.run(bot.cb(None, cq))
    labs = buttons(cq.edits[-1][1])
    assert sum(1 for t in labs if t.startswith(("🟢 +", "🔵 +", "🔴 +"))) == 1 and any(t.startswith("🔴 +") for t in labs)


@test
def panel_turn_on_all_button_works_end_to_end():
    bot, mgr = setup_panel()
    subs = [mk_account(days=9) for _ in range(2)]
    exps = [mk_account(days=0) for _ in range(2)]
    mk_account(session="none")

    async def go():
        cq = FakeCQ("m:accon")
        await bot.cb(None, cq)
        await asyncio.sleep(0.5)
        for _ in range(40):
            if any("روشن‌کردن همه تمام شد" in str(x[1]) for x in bot.sent):
                break
            await asyncio.sleep(0.2)
        return cq
    cq = asyncio.run(go())
    done = [x for x in bot.sent if "روشن‌کردن همه تمام شد" in str(x[1])]
    assert done, bot.sent
    assert "روشن شد: 4" in done[-1][1] and "🟢 2 · 🔵 2 · 🔴 1" in done[-1][1], done[-1][1]
    assert all(x in mgr.engines for x in subs + exps)


@test
def panel_junk_button_confirm_then_delete():
    bot, mgr = setup_panel()
    good = mk_account(days=9)
    for s_ in ("none", "incomplete", "garbage"):
        mk_account(session=s_)
    cq = FakeCQ("m:acccl")
    asyncio.run(bot.cb(None, cq))
    text, kb = cq.edits[-1]
    assert "حذف نخاله‌ها" in text and "3 اکانت" in text, text
    assert "✅ بله، حذف شوند" in buttons(kb)
    cq = FakeCQ("m:acclok")
    asyncio.run(bot.cb(None, cq))
    assert [a["id"] for a in db.list_accounts()] == [good]
    cq = FakeCQ("m:acccl")
    asyncio.run(bot.cb(None, cq))
    assert "نخاله‌ای پیدا نشد" in cq.answers[-1][0]


@test
def panel_main_menu_and_extras_buttons_and_owner_only():
    bot, mgr = setup_panel()
    mk_account(days=9)
    cq = FakeCQ("m:home")
    asyncio.run(bot.cb(None, cq))
    text, kb = cq.edits[-1]
    assert "🚀 ابزار و هشدارها" in buttons(kb) and "نخاله" in text
    cq = FakeCQ("x:menu")
    asyncio.run(bot.cb(None, cq))
    labs = buttons(cq.edits[-1][1])
    assert "📅 تمدید گروهی" in labs and "📤 خروجی CSV" in labs and "🛠 ترمیم الان" in labs, labs
    cq = FakeCQ("x:t:x_report")
    asyncio.run(bot.cb(None, cq))
    assert db.get_config("x_report", "1") in ("0", "1")
    cq = FakeCQ("x:menu", uid=999)             # غیرمالک
    asyncio.run(bot.cb(None, cq))
    assert "فقط مالک" in cq.answers[-1][0]
    cq = FakeCQ("m:accon", uid=999)            # غیرادمین
    asyncio.run(bot.cb(None, cq))
    assert "دسترسی" in cq.answers[-1][0]


@test
def panel_account_detail_shows_status_and_error():
    bot, mgr = setup_panel()
    a = mk_account(days=0)
    db.update_account(a, last_error="FloodWait: 420")
    cq = FakeCQ(f"m:a:{a}")
    asyncio.run(bot.cb(None, cq))
    text = cq.edits[-1][0]
    assert "🔵 منقضی" in text and "FloodWait" in text, text


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if callable(fn) and getattr(fn, "_is_test", False):
            fn()
    bad = [r for r in RESULTS if not r[1]]
    for n, ok, err in RESULTS:
        print(("PASS " if ok else "FAIL ") + n)
        if not ok:
            print(err)
    print(f"\n{len(RESULTS) - len(bad)}/{len(RESULTS)} passed")
    sys.exit(1 if bad else 0)
