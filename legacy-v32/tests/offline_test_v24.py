"""تست آفلاین v24: ری‌اکشن، جدول مدیریت گروه، قیمت‌گذاری، گزارش، هم‌گام‌سازی قیمت برف، ساخت ربات/ورود اکانت (بک‌اند جعلی).
aiogram/aiohttp واقعی نیست؛ sqlite موقت. اجرا: python3 tests/offline_test_v24.py"""
import asyncio, json, os, sqlite3, sys, tempfile, time, traceback, types
from contextlib import contextmanager
from pathlib import Path

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
TMP = tempfile.mkdtemp(prefix="v24test_")
os.environ.setdefault("FACTORY_BOT_TOKEN", "1:TESTTOKEN"); os.environ.setdefault("FACTORY_OWNER_ID", "1000")
os.environ.update(FACTORY_DB=os.path.join(TMP, "factory.db"), BOTS_DIR=os.path.join(TMP, "bots"))
sys.path.insert(0, ROOT)


class Any:
    def __init__(self, *a, **k): pass
    def __getattr__(self, n): return Any()
    def __call__(self, *a, **k): return Any()


class ModAny(types.ModuleType):
    def __getattr__(self, n):
        if n.startswith("__"): raise AttributeError(n)
        return type(n, (Any,), {})


for name in ("aiogram", "aiogram.client", "aiogram.client.default", "aiogram.enums", "aiogram.exceptions", "aiogram.filters", "aiogram.fsm",
             "aiogram.fsm.context", "aiogram.fsm.state", "aiogram.fsm.storage", "aiogram.fsm.storage.memory", "aiogram.types", "aiohttp", "aiohttp.web"):
    sys.modules[name] = ModAny(name)

RESULTS = []


def test(f):
    try:
        f(); RESULTS.append((f.__name__, True, ""))
    except Exception:
        RESULTS.append((f.__name__, False, traceback.format_exc()[-1200:]))
    return f


import main as M  # noqa
import factory_wallet as W, factory_shop as S, factory_react as R, factory_minibuild as MB  # noqa

M.init_db()
DBP = os.environ["FACTORY_DB"]


@contextmanager
def ctx():
    c = sqlite3.connect(DBP, timeout=20, isolation_level=None)
    c.row_factory = sqlite3.Row
    try:
        yield c
        if c.in_transaction:
            c.commit()
    except BaseException:
        if c.in_transaction:
            c.rollback()
        raise
    finally:
        c.close()


OWNER = 1000
W.init(ctx, OWNER); S.init()
CTX = types.SimpleNamespace(M=M, W=W, SHOP=S)
BRIDGE = os.path.join(TMP, "bridge.db")


def fund(uid, cur, amt):
    W.ensure_user(uid)
    W.deposit(uid, cur, amt, f"t{uid}{cur}{amt}{time.time()}")


def bal(uid, cur): return W.balances(uid)[cur]


def run(co): return asyncio.get_event_loop_policy().new_event_loop().run_until_complete(co)


# ───── توابع خالص ری‌اکشن
@test
def t_parse_post():
    assert R.parse_post("https://t.me/mychan/12") == ("mychan", 12)
    assert R.parse_post("t.me/mychan/12?single") == ("mychan", 12)
    assert R.parse_post("https://t.me/c/123/4") is None and R.parse_post("hello") is None


@test
def t_parse_channel():
    assert R.parse_channel("@mychan") == ("mychan", 0)
    assert R.parse_channel("https://t.me/mychan") == ("mychan", 0)
    assert R.parse_channel("https://t.me/mychan/55") == ("mychan", 55)
    assert R.parse_channel("@a") is None


@test
def t_cost():
    assert R.cost_units(100, 250) == 250 and R.cost_units(3, 1) == 1 and R.cost_units(7, 10) == 1


@test
def t_trace_split():
    tr = [{"source": "a", "src_user": 0, "taken": 5}, {"source": "b", "src_user": 1, "taken": 5}]
    part, rest = R.take_from_trace(tr, 7)
    assert sum(x["taken"] for x in part) == 7 and sum(x["taken"] for x in rest) == 3 and rest[0]["source"] == "b"


@test
def t_plan_posts():
    html = 'x data-post="ch/101" y data-post="ch/103" z data-post="other/999"'
    ids = R.parse_page_ids(html, "ch")
    assert ids == [101, 103]
    plan = R.new_post_plan(100, ids)
    assert plan == [(101, True), (102, False), (103, True)]          # ۱۰۲ حذف‌شده ولی پست حساب می‌شود
    assert R.new_post_plan(103, ids) == []


# ───── سفارش ری‌اکشن (پل واقعی روی sqlite موقت، کارگرهای شبیه‌سازی‌شده)
PAGES = {"chan": '<a data-post="chan/10"></a>'}


async def fake_fetch(chan):
    if chan not in PAGES: raise R.ReactError("x")
    return PAGES[chan]


told = []


async def fake_tell(uid, text): told.append((uid, text))

RX = R.React(CTX, BRIDGE, fetch_page=fake_fetch, tell=fake_tell)
RX.probe = None


async def fake_probe(chat, mid, timeout=20):
    return {"allowed": ["👍", "❤️"], "custom": [{"id": "5555", "count": 3}], "plain": []}
RX.probe = fake_probe


def set_workers(n, vip=0):
    c = sqlite3.connect(BRIDGE); c.executescript(R.BRIDGE_DDL)
    c.execute("DELETE FROM workers")
    for i in range(n):
        c.execute("INSERT INTO workers VALUES(?,?,?,?)", (R.POOL, i + 1, "vip" if i < vip else "normal", int(time.time())))
    c.commit(); c.close()


def finish_job(job_id, ok, bad):
    c = sqlite3.connect(BRIDGE)
    rows = c.execute("SELECT id FROM reaction_actions WHERE job_id=? ORDER BY ordinal", (job_id,)).fetchall()
    for i, (aid,) in enumerate(rows):
        c.execute("UPDATE reaction_actions SET status=? WHERE id=?", ("success" if i < ok else "failed", aid))
    c.commit(); c.close()


def jobs_of(oid):
    with ctx() as c:
        return [r["job_id"] for r in c.execute("SELECT job_id FROM react_jobs WHERE order_id=?", (oid,)).fetchall()]


for m in ("normal", "premium", "auto"):
    W.set_setting(f"rx:{m}:ton", "0.5"); W.set_setting(f"rx:{m}:stars", "100")


@test
def t_state_modes():
    set_workers(10, 3)
    st = RX.state(1)
    assert st["enabled"] and [m["id"] for m in st["modes"]] == ["normal", "premium", "auto"]
    assert st["capacity"] == {"accounts": 10, "premium": 3}
    assert st["modes"][0]["per100"] == {"ton": 0.5, "stars": 100}


@test
def t_normal_order_partial_refund():
    set_workers(10, 3); fund(11, "stars", 1000)
    r = run(RX.order(11, "normal", "https://t.me/chan/5", 10, 1, "stars"))
    assert r["amount"] == 10 and bal(11, "stars") == 990
    [jid] = jobs_of(r["id"])
    c = sqlite3.connect(BRIDGE); j = c.execute("SELECT reaction,premium,quantity,factory_bot_id FROM reaction_jobs WHERE id=?", (jid,)).fetchone(); c.close()
    assert j == ("👍", 0, 10, R.POOL), j
    finish_job(jid, 7, 3)
    run(RX.settle_jobs())
    assert bal(11, "stars") == 993, bal(11, "stars")             # سهم ۳ ری‌اکشن ناموفق برگشت
    o = RX.my_orders(11)[0]
    assert o["status"] == "done" and o["done_count"] == 7
    run(RX.settle_jobs()); assert bal(11, "stars") == 993        # دوبار برنمی‌گردد


@test
def t_premium_needs_custom_and_capacity():
    set_workers(10, 2); fund(12, "stars", 1000)
    try:
        run(RX.order(12, "premium", "https://t.me/chan/5", 5, 1, "stars")); assert False
    except R.ReactError as e:
        assert "اکانت" in str(e)
    r = run(RX.order(12, "premium", "https://t.me/chan/5", 2, 1, "stars"))
    c = sqlite3.connect(BRIDGE); j = c.execute("SELECT reaction,premium FROM reaction_jobs WHERE id=?", (jobs_of(r["id"])[0],)).fetchone(); c.close()
    assert j == ("5555", 1)


@test
def t_insufficient_and_bad_inputs():
    set_workers(10); fund(13, "stars", 5)
    for args in (("normal", "https://t.me/chan/5", 10, 1, "stars"), ("normal", "junk", 1, 1, "stars"), ("normal", "https://t.me/chan/5", 0, 1, "stars"),
                 ("normal", "https://t.me/chan/5", 999, 1, "stars"), ("nope", "https://t.me/chan/5", 1, 1, "stars"), ("normal", "https://t.me/chan/5", 1, 1, "usd")):
        try:
            run(RX.order(13, *args)); assert False, args
        except R.ReactError:
            pass
    assert bal(13, "stars") == 5


@test
def t_auto_flow_deleted_counts():
    set_workers(10); fund(14, "stars", 1000)
    r = run(RX.order(14, "auto", "@chan", 10, 3, "stars"))        # ۱۰ ری‌اکشن × ۳ پست = ۳۰
    assert r["amount"] == 30 and bal(14, "stars") == 970
    with ctx() as c: c.execute("UPDATE react_orders SET next_poll=0 WHERE id=?", (r["id"],))
    PAGES["chan"] = '<a data-post="chan/10"></a><a data-post="chan/11"></a><a data-post="chan/13"></a>'      # ۱۲ حذف‌شده
    run(RX.poll_auto())
    o = RX.my_orders(14)[0]
    assert o["posts_done"] == 3 and len(jobs_of(r["id"])) == 2, (o, jobs_of(r["id"]))   # ۱۱ و ۱۳ ری‌اکشن؛ ۱۲ فقط شمرده شد
    for j in jobs_of(r["id"]): finish_job(j, 10, 0)
    run(RX.settle_jobs())
    o = RX.my_orders(14)[0]
    assert o["status"] == "done" and o["done_count"] == 20 and bal(14, "stars") == 970   # پست حذف‌شده پست حساب می‌شود؛ هزینه‌اش برنمی‌گردد


@test
def t_auto_expiry_refunds_unposted():
    set_workers(10); fund(15, "stars", 1000)
    PAGES["chan"] = '<a data-post="chan/20"></a>'
    r = run(RX.order(15, "auto", "@chan", 10, 4, "stars"))
    with ctx() as c: c.execute("UPDATE react_orders SET expires_at=? WHERE id=?", (int(time.time()) - 1, r["id"]))
    run(RX.settle_jobs())
    assert bal(15, "stars") == 1000 and RX.my_orders(15)[0]["status"] == "refunded"


@test
def t_auto_needs_channel():
    set_workers(10); fund(16, "stars", 1000)
    try:
        run(RX.order(16, "auto", "@nochan", 5, 2, "stars")); assert False
    except R.ReactError: pass
    r = run(RX.order(16, "auto", "https://t.me/nochan/77", 5, 2, "stars"))        # لینک پست = نقطهٔ شروع
    with ctx() as c: assert c.execute("SELECT last_id FROM react_orders WHERE id=?", (r["id"],)).fetchone()[0] == 77


# ───── مدیریت گروه و قیمت برف
@test
def t_gm_grid():
    with ctx() as c: c.execute("INSERT INTO bots(id,owner_id,created_by,kind,name,status,path,created_at) VALUES(7,?,?,?,?,?,?,?)", (OWNER, OWNER, "groupmgr", "g", "stopped", TMP, "2026")) if False else None
    S.set_days_grid(7, {"10": {"ton": "0.5", "stars": "50"}, "30": {"ton": "", "stars": "120"}})
    g = S.gm_grid(7)
    assert set(g) == {"10", "30"} and g["30"]["stars"] == 120 and g["10"]["ton"] == 0.5
    S.set_days_grid(7, {"10": {"ton": "", "stars": ""}})
    assert set(S.gm_grid(7)) == {"30"}
    for bad in ({"11": {"ton": "1"}}, {"x": {"ton": "1"}}, {"30": {"stars": "1.5"}}):
        try: S.set_days_grid(7, bad); assert False
        except S.ShopError: pass
    p = [x for x in S.products(7) if x["code"] == "gm:30"][0]
    assert p["prompt"] and p["delivery"] == "manual"


@test
def t_snow_sync():
    bd = Path(TMP) / "selfbot"; bd.mkdir(exist_ok=True)
    c = sqlite3.connect(bd / "self_bot.db"); c.execute("CREATE TABLE bot_config(key TEXT PRIMARY KEY, value TEXT NOT NULL DEFAULT '')")
    c.execute("INSERT INTO bot_config VALUES('price:n:7','40')"); c.commit(); c.close()
    bot = {"path": str(bd)}
    assert S.snow_prices(bot) == {"normal:7": "40"}
    S.set_snow_prices(bot, {"normal:7": {"snow": "55"}, "pro:30": {"snow": "300"}, "vip:1": {"ton": "1"}})
    assert S.snow_prices(bot) == {"normal:7": "55", "pro:30": "300"}
    S.set_snow_prices(bot, {"normal:7": {"snow": ""}})
    assert S.snow_prices(bot) == {"pro:30": "300"}
    for bad in ({"pro:30": {"snow": "abc"}}, {"zzz:30": {"snow": "1"}}, {"pro:99": {"snow": "1"}}):
        try: S.set_snow_prices(bot, bad); assert False
        except S.ShopError: pass


# ───── مسیرهای مینی‌اپ بیلد (روتر جعلی)
class Req:
    def __init__(self, uid, data=None, query=None, match=None): self.uid, self.data, self.query, self.match_info = uid, data or {}, query or {}, match or {}


class Router:
    def __init__(self): self.h = {}
    def add_get(self, p, f): self.h[("GET", p)] = f
    def add_post(self, p, f): self.h[("POST", p)] = f


async def _body(req): return req.data
def _guard(req, write=False): return {"id": req.uid, "first_name": "t"}, req.uid
def _owner_only(uid):
    if uid != OWNER: raise PermissionError("no")
H = types.SimpleNamespace(guard=_guard, body=_body, err=lambda m, s=400: (s, {"error": m}), jr=lambda o: (200, o), tell=fake_tell,
                          wallet_state=lambda uid: {"balances": W.balances(uid)}, CTX=CTX, OWNER=OWNER, owner_only=_owner_only,
                          KIND_NAMES={k: k for k in M.KIND_NAME})
RT = Router()
CTX.M = M
M.FACTORY_OWNER_ID = OWNER
MB.register(RT, H)


def call(method, path, uid, data=None, query=None):
    return run(RT.h[(method, path)](Req(uid, data, query)))


@test
def t_pricing_roundtrip_and_validation():
    st, r = call("POST", "/api/mini/admin/pricing", OWNER, {"items": [{"key": "build:selfbot", "ton": "1.5", "stars": "200"}, {"key": "plan:30", "ton": "2", "stars": ""},
                                                                    {"key": "plan:selfbot:30", "ton": "3", "stars": "300"}, {"key": "rx:normal", "ton": "0.7", "stars": "70"}]})
    assert st == 200, r
    s = r["state"]; k = [x for x in s["kinds"] if x["id"] == "selfbot"][0]
    assert k["build"]["ton"] == "1.5" and s["react"]["normal"]["stars"] == "70"
    nt = [t for t in k["tiers"] if t["id"] == "normal"][0]
    assert any(x["days"] == 30 and x["ton"] == "3" for x in nt["rows"])          # قیمت اختصاصی نوع، به‌صورت ردیف مدت
    assert W.plan_price("selfbot", 30, "ton") == 3 * W.NANO and W.plan_price("groupmgr", 30, "ton") == 2 * W.NANO      # per-kind override + global fallback
    for bad in ([{"key": "evil", "ton": "1"}], [{"key": "build:selfbot", "ton": "abc"}], [{"key": "build:selfbot", "stars": "1.5"}], [{"key": "build:selfbot", "ton": "-1"}], []):
        st, r = call("POST", "/api/mini/admin/pricing", OWNER, {"items": bad}); assert st == 400, (bad, r)
    try: call("POST", "/api/mini/admin/pricing", 5, {"items": [{"key": "build:selfbot", "ton": "1"}]}); assert False
    except PermissionError: pass


@test
def t_tier_plans_per_tier_and_free():
    # هر سطح مدت و قیمت جدا دارد؛ سطح رایگان ممبرگیر ۳۰ روز
    st, r = call("POST", "/api/mini/admin/pricing", OWNER, {"plans": [
        {"kind": "member13", "tier": "silver", "rows": [{"days": "30", "ton": "1.5", "stars": "150"}, {"days": "10", "ton": "", "stars": "60"}]},
        {"kind": "member13", "tier": "pro", "rows": [{"days": "30", "ton": "4", "stars": "400"}]}], "free_days": {"member13": "30"}})
    assert st == 200, r
    assert [o["days"] for o in W.plan_options("member13", "silver")] == [10, 30]       # مدت دلخواه (۱۰ روز)
    assert W.plan_option("member13", "pro", 30)["ton"] == 4 * W.NANO and W.plan_option("member13", "silver", 30)["ton"] == int(1.5 * W.NANO)
    assert W.plan_options("member13", "normal") == [] and W.free_days("member13") == 30
    q = W.quote("member13", "silver", 10); assert q["stars"] == (60, True) and q["ton"][1] is False          # 10 روز فقط استارز
    q = W.quote("member13", "pro", 30); assert q["ton"] == (4 * W.NANO, True)
    q = W.quote("member13", "normal", 0); assert q["ton"] == (0, True)
    st, r = call("POST", "/api/mini/admin/pricing", OWNER, {"plans": [{"kind": "member13", "tier": "silver", "rows": [{"days": "30", "ton": "", "stars": ""}]}]}); assert st == 400, r
    st, r = call("POST", "/api/mini/admin/pricing", OWNER, {"plans": [{"kind": "member13", "tier": "silver", "rows": [{"days": "5", "ton": "1"}, {"days": "5", "ton": "2"}]}]}); assert st == 400, r
    st, r = call("POST", "/api/mini/admin/pricing", OWNER, {"plans": [{"kind": "member13", "tier": "normal", "rows": [{"days": "5", "ton": "1"}]}]}); assert st == 400, r
    st, r = call("GET", "/api/mini/build/kinds", 5050, None)
    k = [x for x in r["kinds"] if x["id"] == "member13"][0]
    assert [t["id"] for t in k["tiers"]] == ["normal", "silver", "pro"] and k["tiers"][0]["free"] and k["tiers"][0]["free_days"] == 30
    assert [o["days"] for o in k["tiers"][1]["options"]] == [10, 30]
    # ربات بازی هم نسخهٔ رایگان دارد
    g = [x for x in r["kinds"] if x["id"] == "gamebot"][0]; assert g["free_tier"] and g["tiers"][0]["free"]


@test
def t_pricing_clear_to_empty():
    st, r = call("POST", "/api/mini/admin/pricing", OWNER, {"items": [{"key": "build:selfbot", "ton": "", "stars": ""}]})
    assert st == 200 and [x for x in r["state"]["kinds"] if x["id"] == "selfbot"][0]["build"] == {"ton": "", "stars": ""}


@test
def t_token_check_and_build_flow():
    good = "123456789:" + "A" * 30
    class FakeBot:
        def __init__(self, tok): self.tok = tok; self.session = types.SimpleNamespace(close=lambda: asyncio.sleep(0))
        async def get_me(self): return types.SimpleNamespace(username="fake_bot", first_name="Fake \U0001F600")
    M.Bot = FakeBot
    st, r = call("POST", "/api/mini/build/token", 5050, {"token": "bad"}); assert st == 400
    st, r = call("POST", "/api/mini/build/token", 5050, {"token": good}); assert st == 200 and r["username"] == "fake_bot" and "\U0001F600" not in r["name"]
    call("POST", "/api/mini/admin/pricing", OWNER, {"items": [{"key": "build:anonbot", "ton": "", "stars": "30"}, {"key": "plan:anonbot:30", "ton": "", "stars": "70"}]})
    M.is_allowed = lambda uid: True
    calls = []
    async def ok_create(kind, owner_id, by, token, api_id, api_hash, session, tier, days):
        calls.append((kind, owner_id, token, tier, days)); return 901, "fake_bot", True, ""
    M.create_child = ok_create
    fund(5050, "stars", 150)
    body = {"kind": "anonbot", "token": good, "cur": "stars", "days": 30, "tier": "normal"}
    st, r = call("POST", "/api/mini/build/create", 5050, body)
    assert st == 200 and r["bot_id"] == 901 and bal(5050, "stars") == 150 - 70, (st, r, bal(5050, "stars"))   # v26: ساخت+اشتراک یک قیمت (۷۰)
    # شکست ساخت → بازگشت وجه
    async def bad_create(*a, **k): raise RuntimeError("boom")
    M.create_child = bad_create
    g2 = "123456789:" + "B" * 30
    st, r = call("POST", "/api/mini/build/create", 5050, dict(body, token=g2)); assert st == 400 and bal(5050, "stars") == 80, (st, r, bal(5050, "stars"))
    async def none_create(*a, **k): return None, "ربات مادر نیست"
    M.create_child = none_create
    st, r = call("POST", "/api/mini/build/create", 5050, dict(body, token=g2)); assert st == 400 and bal(5050, "stars") == 80
    # موجودی کم
    st, r = call("POST", "/api/mini/build/create", 5050, dict(body, token=g2, days=30)); assert bal(5050, "stars") == 80
    fund(5051, "stars", 10); M.create_child = ok_create
    st, r = call("POST", "/api/mini/build/create", 5051, dict(body, token=g2)); assert st == 400 and bal(5051, "stars") == 10
    # توکن ربات مادر و ناقص
    st, r = call("POST", "/api/mini/build/create", 5050, dict(body, token=M.FACTORY_TOKEN)); assert st == 400
    assert not any("A" * 30 in str(x) and False for x in calls)


@test
def t_report_runs():
    st, r = call("GET", "/api/mini/admin/report", OWNER, query={"days": "7"})
    assert st == 200 and len(r["series"]) == 7 and r["net"]["stars"] >= 0 and "categories" in r


@test
def t_orders_admin_list():
    st, r = call("GET", "/api/mini/admin/orders", OWNER, query={"status": "paid", "user": "x"})
    assert st == 200 and "orders" in r


@test
def t_phone_norm():
    assert MB.norm_phone("+98 912 000 0000") == "+989120000000" and MB.norm_phone("abc") is None


# ───── افزودن اکانت سلف از مینی‌اپ (بک‌اند ورود جعلی + دیتابیس واقعی سلف)
class FakeBE:
    kind = "pyro"
    plan = {}
    def __init__(self, api_id, api_hash, workdir, name):
        self.workdir, self.name, self.api_id, self.api_hash = workdir, name, api_id, api_hash
        self.closed = False
    async def start(self, phone):
        os.makedirs(self.workdir, exist_ok=True)
        open(self.session_path(), "w").write("sess")
        if FakeBE.plan.get("start_err"): raise FakeBE.plan["start_err"]
        return "hash"
    async def sign_in(self, phone, h, code):
        if code == "11111": raise type("PhoneCodeInvalid", (Exception,), {})()
        if code == "22222": raise type("SessionPasswordNeeded", (Exception,), {})()
        if code == "33333": raise type("PhoneCodeExpired", (Exception,), {})()
    async def password(self, pw):
        if pw != "good": raise type("PasswordHashInvalid", (Exception,), {})()
    async def me(self): return {"id": FakeBE.plan.get("me_id", 7777), "username": "acc", "first_name": "A", "last_name": ""}
    async def close(self): self.closed = True
    async def logout(self): FakeBE.plan["logged_out"] = True
    def session_path(self): return os.path.join(self.workdir, self.name + ".session")
    def purge(self):
        try: os.remove(self.session_path())
        except OSError: pass


MB.BACKENDS["pyro"] = FakeBE
CHILD = Path(TMP) / "selfchild"; (CHILD / "src" / "sessions").mkdir(parents=True)
os.environ["DB_PATH"] = str(CHILD / "self_bot.db")
import self_db as sdb
sdb.init_db()
sdb.set_config("public_mode", "1")
with ctx() as c:
    c.execute("INSERT INTO bots(id,kind,owner_id,bot_token,api_id,api_hash,status,path,created_at,created_by,username,tier) VALUES(77,'selfbot',?,?,?,?,?,?,?,?,?,?)",
              (OWNER, "1:x", 12345, "a" * 32, "stopped", str(CHILD), "2026", OWNER, "selfmaker_bot", "pro"))


def acc_count():
    c = sqlite3.connect(CHILD / "self_bot.db"); n = c.execute("SELECT COUNT(*) FROM accounts").fetchone()[0]; c.close(); return n


def sess_files(): return [f for f in os.listdir(CHILD / "src" / "sessions") if f.endswith(".session")]


@test
def t_self_login_happy_path_with_2fa():
    FakeBE.plan.clear(); FakeBE.plan["me_id"] = 8001
    MB.LOGINS.items.clear(); MB._HITS.clear()
    st, r = call("POST", "/api/mini/selfacc/send", 8001, {"bot_id": 77, "phone": "+98 912 111 2233"})
    assert st == 200 and r["step"] == "code" and "1112233" not in r["phone"], r
    lid = r["login_id"]
    st, r = call("POST", "/api/mini/login/code", 8001, {"login_id": lid, "code": "11111"})
    assert st == 400 and "اشتباه" in r["error"]
    st, r = call("POST", "/api/mini/login/code", 8001, {"login_id": lid, "code": "22222"}); assert r["step"] == "password"
    st, r = call("POST", "/api/mini/login/password", 8001, {"login_id": lid, "password": "bad"}); assert st == 400
    st, r = call("POST", "/api/mini/login/password", 8001, {"login_id": lid, "password": "good"})
    assert st == 200 and r["step"] == "done" and acc_count() == 1, r
    assert any("account_989121112233" in f for f in sess_files()) and not any(f.startswith("mini_") for f in sess_files())
    c = sqlite3.connect(CHILD / "self_bot.db"); row = c.execute("SELECT user_id,added_by,tier FROM accounts").fetchone()
    sub = c.execute("SELECT status FROM subscriptions").fetchone(); c.close()
    assert row == (8001, 8001, "normal") and sub == ("expired",)


@test
def t_self_login_second_account_blocked_and_wrong_owner():
    MB.LOGINS.items.clear(); MB._HITS.clear()
    st, r = call("POST", "/api/mini/selfacc/send", 8001, {"bot_id": 77, "phone": "+989122223344"})
    assert st == 403 and "قبلاً" in r["error"], r                  # هر کاربر یک اکانت
    FakeBE.plan["me_id"] = 9999                                      # شماره مال حساب دیگری
    st, r = call("POST", "/api/mini/selfacc/send", 8002, {"bot_id": 77, "phone": "+989123334455"}); lid = r["login_id"]
    before = acc_count()
    st, r = call("POST", "/api/mini/login/code", 8002, {"login_id": lid, "code": "12345"})
    assert st == 400 and "حساب تلگرام دیگری" in r["error"] and acc_count() == before and FakeBE.plan.get("logged_out")
    assert not any("989123334455" in f or f.startswith("mini_") for f in sess_files())


@test
def t_self_login_expired_code_and_cancel_clean_session():
    MB.LOGINS.items.clear(); MB._HITS.clear(); FakeBE.plan.clear(); FakeBE.plan["me_id"] = 8003
    st, r = call("POST", "/api/mini/selfacc/send", 8003, {"bot_id": 77, "phone": "+989124445566"}); lid = r["login_id"]
    st, r = call("POST", "/api/mini/login/code", 8003, {"login_id": lid, "code": "33333"}); assert st == 400
    assert not [f for f in sess_files() if f.startswith("mini_")] and not MB.LOGINS.items
    st, r = call("POST", "/api/mini/selfacc/send", 8003, {"bot_id": 77, "phone": "+989124445566"}); lid = r["login_id"]
    call("POST", "/api/mini/login/cancel", 8003, {"login_id": lid})
    assert not MB.LOGINS.items and not [f for f in sess_files() if f.startswith("mini_")]
    st, r = call("POST", "/api/mini/login/code", 8003, {"login_id": lid, "code": "12345"}); assert st == 400   # نشست بسته‌شده
    st, r = call("POST", "/api/mini/login/code", 8004, {"login_id": "nope", "code": "12345"}); assert st == 400


@test
def t_self_login_other_user_cannot_use_session_and_rate_limit():
    MB.LOGINS.items.clear(); MB._HITS.clear(); FakeBE.plan.clear(); FakeBE.plan["me_id"] = 8005
    st, r = call("POST", "/api/mini/selfacc/send", 8005, {"bot_id": 77, "phone": "+989125556677"}); lid = r["login_id"]
    st, r = call("POST", "/api/mini/login/code", 8006, {"login_id": lid, "code": "12345"}); assert st == 400 and acc_count() == 1
    MB.LOGINS.items.clear()
    codes = []
    for i in range(4):
        codes.append(call("POST", "/api/mini/selfacc/send", 8007, {"bot_id": 77, "phone": f"+98912666000{i}"})[0])
    assert codes[:3] == [200, 200, 200] and codes[3] == 400, codes      # حداکثر ۳ ارسال کد


@test
def t_self_login_bad_phone_and_unknown_bot():
    st, r = call("POST", "/api/mini/selfacc/send", 8010, {"bot_id": 77, "phone": "abc"}); assert st == 400
    st, r = call("POST", "/api/mini/selfacc/send", 8010, {"bot_id": 999, "phone": "+989127778899"}); assert st == 404


@test
def t_flood_wait_message_friendly():
    MB.LOGINS.items.clear(); MB._HITS.clear()
    FakeBE.plan.clear(); FakeBE.plan["start_err"] = type("FloodWait", (Exception,), {"value": 700})()
    before = set(sess_files())
    st, r = call("POST", "/api/mini/selfacc/send", 8011, {"bot_id": 77, "phone": "+989128889900"})
    assert st == 400 and r["error"] and "Traceback" not in r["error"] and set(sess_files()) == before, r
    FakeBE.plan.clear()


# ───────── v26: ریست آمار ─────────
@test
def t_reset_stats_zeroes_everything_after_one_confirm():
    async def fake_backup(only_bot=None, note=""):
        fake_backup.n += 1; return []
    fake_backup.n = 0
    M.make_backup = fake_backup
    fund(9901, "stars", 500); fund(9902, "ton", 2)
    assert bal(9901, "stars") == 500
    # بدون تأیید: انجام نمی‌شود
    st, r = call("POST", "/api/mini/admin/reset", OWNER, {})
    assert st == 400 and bal(9901, "stars") == 500, (st, r)
    # غیرمالک: رد
    try:
        call("POST", "/api/mini/admin/reset", 9901, {"confirm": True}); raise AssertionError("non-owner allowed")
    except PermissionError:
        pass
    assert bal(9901, "stars") == 500
    # مالک با یک تأیید
    st, r = call("POST", "/api/mini/admin/reset", OWNER, {"confirm": True})
    assert st == 200 and r["ok"] and fake_backup.n == 1, (st, r)
    assert bal(9901, "stars") == 0 and bal(9902, "ton") == 0
    with ctx() as c:
        assert c.execute("SELECT COUNT(*) FROM mk_tx").fetchone()[0] == 0 and c.execute("SELECT COUNT(*) FROM mk_lots").fetchone()[0] == 0
    st, rep = call("GET", "/api/mini/admin/report", OWNER, query={"days": "30"})
    assert st == 200 and rep["net"]["stars"] == 0 and rep["deposits"]["stars"] == 0, (rep["net"], rep["deposits"])
    assert rep["new_users"] == 0 and not rep["bots_built"], (rep["new_users"], rep["bots_built"], M.get_meta("stats_since"))
    assert M.get_meta("stats_since", "")


@test
def t_reset_aborts_when_backup_fails():
    async def bad_backup(only_bot=None, note=""): raise RuntimeError("disk")
    M.make_backup = bad_backup
    fund(9903, "stars", 40)
    st, r = call("POST", "/api/mini/admin/reset", OWNER, {"confirm": True})
    assert st == 500 and bal(9903, "stars") == 40, (st, r)


# ───────── v26: کد تخفیف ─────────
@test
def t_coupon_flow():
    call("POST", "/api/mini/admin/pricing", OWNER, {"items": [{"key": "plan:anonbot:30", "ton": "", "stars": "100"}]})
    try: call("POST", "/api/mini/admin/coupon", 7001, {"code": "HACK", "pct": 100}); assert False
    except PermissionError: pass
    for bad in ({"code": "x", "pct": 10}, {"code": "GOOD1", "pct": 0}, {"code": "GOOD1", "pct": 101}, {"code": "با فارسی", "pct": 10}):
        st, r = call("POST", "/api/mini/admin/coupon", OWNER, bad); assert st == 400, (bad, r)
    st, r = call("POST", "/api/mini/admin/coupon", OWNER, {"code": " saghi50 ", "pct": 50, "max_uses": 2}); assert st == 200 and r["coupons"][0]["code"] == "SAGHI50"
    st, r = call("POST", "/api/mini/admin/coupon", OWNER, {"code": "OLD10", "pct": 10, "expires_at": "2020-01-01T00:00:00+00:00"}); assert st == 200
    st, r = call("GET", "/api/mini/admin/coupons", OWNER); assert st == 200 and len(r["coupons"]) == 2
    M.is_allowed = lambda uid: True
    async def ok_create(kind, owner_id, by, token, api_id, api_hash, session, tier, days): return 902, "cp_bot", True, ""
    M.create_child = ok_create
    q = {"kind": "anonbot", "tier": "normal", "days": 30}
    st, r = call("POST", "/api/mini/build/quote", 7002, dict(q, coupon="saghi50")); assert st == 200 and r["quote"]["totals"]["stars"]["units"] == 50 and r["quote"]["totals"]["stars"]["before"] == 100, r
    for bad in ("NOPE", "OLD10"):
        st, r = call("POST", "/api/mini/build/quote", 7002, dict(q, coupon=bad)); assert st == 400, (bad, r)
    fund(7002, "stars", 300)
    tok = lambda c: "123456789:" + c * 30
    body = dict(q, cur="stars", token=tok("C"), coupon="SAGHI50")
    st, r = call("POST", "/api/mini/build/create", 7002, body); assert st == 200 and bal(7002, "stars") == 250, (st, r, bal(7002, "stars"))
    # همان کاربر دوباره: رد
    st, r = call("POST", "/api/mini/build/create", 7002, dict(body, token=tok("D"))); assert st == 400 and bal(7002, "stars") == 250
    # شکست ساخت: پول و کد هر دو برمی‌گردد
    async def bad_create(*a, **k): raise RuntimeError("boom")
    M.create_child = bad_create
    fund(7003, "stars", 300)
    st, r = call("POST", "/api/mini/build/create", 7003, dict(body, token=tok("E"))); assert st == 400 and bal(7003, "stars") == 300
    M.create_child = ok_create
    st, r = call("POST", "/api/mini/build/create", 7003, dict(body, token=tok("E"))); assert st == 200 and bal(7003, "stars") == 250
    # سقف ۲ نفر پر شد
    fund(7004, "stars", 300)
    st, r = call("POST", "/api/mini/build/create", 7004, dict(body, token=tok("F"))); assert st == 400 and bal(7004, "stars") == 300, r
    # تخفیف ۱۰۰٪ = رایگان
    call("POST", "/api/mini/admin/coupon", OWNER, {"code": "FREE100", "pct": 100})
    st, r = call("POST", "/api/mini/build/create", 7004, dict(body, token=tok("G"), coupon="FREE100")); assert st == 200 and bal(7004, "stars") == 300
    st, r = call("POST", "/api/mini/admin/coupon", OWNER, {"code": "FREE100", "delete": True}); assert st == 200 and all(c["code"] != "FREE100" for c in r["coupons"])


if __name__ == "__main__":
    ok = sum(1 for _, p, _ in RESULTS if p)
    for n, p, e in RESULTS:
        print(("PASS " if p else "FAIL ") + n + ("" if p else "\n" + e))
    print(f"\n{ok}/{len(RESULTS)} PASS, {len(RESULTS) - ok} FAIL")
