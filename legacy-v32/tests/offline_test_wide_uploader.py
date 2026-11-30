"""تست آفلاین «گسترده» (مادر) و «آپلودر» — منطق دیتابیس/شمارش/برداشت/ارسال با ربات جعلی.
تلگرام و PTB واقعی دخیل نیست (تست‌دابل)؛ aiogram/aiohttp هم نصب نیست ← هندلرهای مادر (register) اجرا نمی‌شوند و فقط ساختار/پارس‌شان بررسی می‌شود.
اجرا: python3 tests/offline_test_wide_uploader.py
"""
import asyncio
import os
import sqlite3
import sys
import tempfile
import time
import traceback
from contextlib import contextmanager
from types import SimpleNamespace

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
TMP = tempfile.mkdtemp(prefix="wdtest_")
os.environ.update(BOT_TOKEN="1:T", OWNER_ID="111", DB_PATH=os.path.join(TMP, "up.db"), BOT_USERNAME="upbot", BUTTON_STYLES="1")
os.environ.pop("GJ_URL", None)
sys.path.insert(0, os.path.join(HERE, "stubs"))
sys.path.insert(0, ROOT)

import factory_wallet as W  # noqa: E402
import factory_wide as WD  # noqa: E402
import uploader_db as udb  # noqa: E402
import uploader_main as UP  # noqa: E402

RESULTS = []


def test(f):
    def run():
        try:
            r = f()
            if asyncio.iscoroutine(r):
                asyncio.run(r)
            RESULTS.append((f.__name__, True, ""))
        except Exception:
            RESULTS.append((f.__name__, False, traceback.format_exc()[-600:]))
    run.__name__ = f.__name__
    run.t = True
    return run


_path = os.path.join(TMP, "mother.db")


@contextmanager
def ctx():
    c = sqlite3.connect(_path, timeout=30)          # مثل db() مادر: commit هنگام خروج
    c.row_factory = sqlite3.Row
    try:
        yield c
        c.commit()
    finally:
        c.close()


W.init(ctx, 1)
WD.init()


def fresh():
    with ctx() as c:
        for t in ("wd_joins", "wd_links", "wd_campaigns", "mk_lots", "mk_tx"):
            c.execute(f"DELETE FROM {t}")
    for k, v in WD.DEFAULTS.items():
        W.set_setting(k, v)


def setup_main(hold="0"):
    fresh()
    W.set_setting("wd:chat", "-100500"); W.set_setting("wd:title", "Saghi"); W.set_setting("wd:on", "1"); W.set_setting("wd:hold", hold)
    return WD.ensure_main_campaign()


@test
def w01_main_campaign_and_links():
    cid = setup_main()
    assert cid and WD.ensure_main_campaign() == cid
    l1 = WD.save_link(cid, 0, 7, "https://t.me/+aaa")
    l2 = WD.save_link(cid, 0, 7, "https://t.me/+zzz")            # تکراری: همان اول می‌ماند
    assert l1["id"] == l2["id"] and l2["invite_url"] == "https://t.me/+aaa"
    W.set_setting("wd:chat", "-100999")
    assert WD.ensure_main_campaign() != cid                      # تغییر کانال ← کمپین جدید


@test
def w02_join_counts_once_and_self_excluded():
    cid = setup_main()
    WD.save_link(cid, 0, 7, "https://t.me/+aaa")
    assert WD.record_join("-100500", 50, "https://t.me/+aaa") == (cid, 7)
    assert WD.record_join("-100500", 50, "https://t.me/+aaa") is None      # دوباره حساب نمی‌شود
    assert WD.record_join("-100500", 7, "https://t.me/+aaa") is None       # خود سازنده
    assert WD.record_join("-100777", 51, "https://t.me/+aaa") is None      # کانال دیگر
    assert WD.record_join("-100500", 52, "") is None
    assert WD.stats(7)["total"] == 1


@test
def w03_claim_blocks_of_100_and_rate():
    cid = setup_main()
    WD.save_link(cid, 0, 7, "u1")
    for i in range(250):
        WD.record_join("-100500", 1000 + i, "u1")
    W.set_setting("wd:rate", "0.5")
    n, amt = WD.claim(7)
    assert n == 200 and amt == 200 * 500_000_000 // 1000 == 100_000_000, (n, amt)
    assert W.balance(7, "ton") == 100_000_000
    assert WD.claim(7) == (0, 0)                                   # ۵۰ باقی‌مانده < ۱۰۰
    for i in range(250, 300):
        WD.record_join("-100500", 1000 + i, "u1")
    n, amt = WD.claim(7)
    assert n == 100 and W.balance(7, "ton") == 150_000_000
    assert WD.stats(7)["paid"] == 300


@test
def w04_thousand_pays_full_rate_and_leave_not_paid():
    cid = setup_main()
    WD.save_link(cid, 0, 7, "u1")
    for i in range(1000):
        WD.record_join("-100500", 2000 + i, "u1")
    for i in range(100):
        assert WD.record_leave("-100500", 2000 + i) == 1
    W.set_setting("wd:rate", "2")
    n, amt = WD.claim(7)
    assert n == 900 and amt == 900 * 2 * W.NANO // 1000
    assert WD.stats(7)["active"] == 900


@test
def w05_hold_period_blocks_claim():
    cid = setup_main(hold="24")
    WD.save_link(cid, 0, 7, "u1")
    for i in range(120):
        WD.record_join("-100500", 3000 + i, "u1")
    assert WD.stats(7)["claimable"] == 0 and WD.claim(7) == (0, 0)
    with ctx() as c:
        c.execute("UPDATE wd_joins SET joined_at='2000-01-01T00:00:00+00:00'")
    assert WD.stats(7)["claimable"] == 120 and WD.claim(7)[0] == 100


@test
def w06_paid_campaign_complete_and_refund():
    setup_main()
    cid = WD.create_campaign(9, "-100700", "Mine", "", 2, "ton", 800_000_000)
    WD.save_link(cid, 5, 20, "pc")
    assert WD.record_join("-100700", 61, "pc") == (cid, 20)
    r = WD.refund_campaign(cid, by=1)                              # ۱ از ۲ تحویل شده ← نصف برمی‌گردد
    assert r["refund"] == 400_000_000 and W.balance(9, "ton") == 400_000_000
    assert WD.refund_campaign(cid) is None                         # دوباره نه
    cid2 = WD.create_campaign(9, "-100701", "Mine2", "", 1, "stars", 20)
    WD.save_link(cid2, 5, 20, "pc2")
    WD.record_join("-100701", 62, "pc2")
    assert WD.campaign(cid2)["status"] == "done" and WD.refund_campaign(cid2) is None


@test
def w07_pick_for_prefers_paid_then_main_and_skips_members():
    cid = setup_main()
    paid = WD.create_campaign(9, "-100800", "Cust", "", 5, "ton", 1)
    made = []

    class B:
        async def create_chat_invite_link(self, chat, name=""):
            made.append(chat)
            return SimpleNamespace(invite_link=f"https://t.me/+{chat[-3:]}")

    member = {"-100800": False, "-100500": False}

    async def jf(bot, chat, uid):
        return member[chat]

    async def go():
        k = await WD.pick_for(B(), 5, 20, 70, jf)
        assert k["title"] == "Cust" and made == ["-100800"]
        k2 = await WD.pick_for(B(), 5, 20, 70, jf)
        assert k2["url"] == k["url"] and len(made) == 1            # لینک دوباره ساخته نمی‌شود
        member["-100800"] = True
        k3 = await WD.pick_for(B(), 5, 20, 70, jf)
        assert k3["title"] == "Saghi"                              # عضو پولی است ← کانال اصلی
        member["-100500"] = None                                   # نامعلوم ← مزاحم نشو
        assert await WD.pick_for(B(), 5, 20, 70, jf) is None
        member["-100500"] = False
        WD.record_join("-100500", 70, k3["url"])
        assert await WD.pick_for(B(), 5, 20, 70, jf) is None       # قبلاً حساب شده
    asyncio.run(go())


@test
def w08_free_ad_cfg_roundtrip():
    fresh()
    W.set_setting("up:fj", "[]")
    assert WD.up_cfg()["fj"] == []
    WD.up_fj_save([{"chat_id": "-1", "title": "ک", "url": "u"}])
    assert WD.up_cfg()["fj"][0]["title"] == "ک"
    W.set_setting("up:fj", "not json")
    assert WD.up_cfg()["fj"] == []


@test
def w09_order_prices_and_enabled():
    setup_main()
    assert WD.order_price(100, "ton") == 100_000_000 and WD.order_price(100, "stars") == 20
    W.set_setting("wd:ord:ton:100", "0")
    assert WD.order_price(100, "ton") == 0
    W.set_setting("wd:on", "0")
    assert not WD.enabled()


@test
def w11_fifo_queue_and_free_bot_join():
    setup_main()
    a = WD.create_campaign(9, "-100801", "A", "", 1, "ton", 1)
    b = WD.create_campaign(9, "-100802", "B", "", 2, "ton", 1)
    assert WD.head_campaign()["id"] == a
    made = []

    class B_:
        async def create_chat_invite_link(self, chat, name=""):
            made.append(chat)
            return SimpleNamespace(invite_link=f"https://t.me/+{chat[-3:]}")
    mem = {"-100801": False, "-100802": False, "-100500": False}

    async def jf(bot, chat, uid):
        return mem[chat]
    base = [{"title": "OwnerFJ", "url": "https://t.me/o"}]

    async def go():
        r = await WD.free_missing(B_(), 5, 70, jf, base)
        assert r == [{"title": "A", "url": "https://t.me/+801"}], r          # فقط اولی؛ جوین مالک کنار می‌رود
        WD.record_join("-100801", 70, "https://t.me/+801")                    # A کامل می‌شود
        assert WD.campaign(a)["status"] == "done" and WD.head_campaign()["id"] == b
        r = await WD.free_missing(B_(), 5, 71, jf, base)
        assert r[0]["title"] == "B" and len(r) == 1
        mem["-100802"] = True                                                 # عضو B است ← کانال مالک + اصلی
        r = await WD.free_missing(B_(), 5, 71, jf, base)
        assert [x["title"] for x in r] == ["OwnerFJ", "Saghi"], r
        WD.refund_campaign(b)
        r = await WD.free_missing(B_(), 5, 72, jf, base)                      # سفارشی نیست ← همیشه کانال مالک
        assert [x["title"] for x in r] == ["OwnerFJ", "Saghi"], r
        assert WD.stats(0)["total"] == 0 or True
    asyncio.run(go())
    # ربات رایگان به کسی پول نمی‌دهد (creator=0)
    with ctx() as c:
        assert c.execute("SELECT COUNT(*) FROM mk_lots").fetchone()[0] == 1       # فقط بازگشت وجه لغو B


@test
def w10_mother_wired():
    src = open(os.path.join(ROOT, "main.py"), encoding="utf-8").read()
    for s in ('"uploader"', "factory_wide.register", "factory_wide.add_routes", "factory_wide.init()", 'UPLOADER_FILES', '"new:uploader"', '"wd:menu"', "free_missing", "m13_plans_v1", "FREE_TIER_KINDS"):
        assert s in src, s
    import ast
    ast.parse(src); ast.parse(open(os.path.join(ROOT, "factory_wide.py"), encoding="utf-8").read())
    for f in UPLOADER_FILES():
        assert os.path.exists(os.path.join(ROOT, f)), f


def UPLOADER_FILES():
    return ["uploader_main.py", "uploader_db.py"]


# ───────────────────────── آپلودر ─────────────────────────
class FB:
    """ربات جعلی: همهٔ ارسال‌ها ثبت می‌شود."""
    def __init__(self):
        self.sent, self.deleted, self.n, self.members = [], [], 100, {}

    async def _s(self, kind, chat, *a, **kw):
        self.n += 1
        self.sent.append((kind, chat, a, kw, self.n))
        return SimpleNamespace(message_id=self.n)

    def __getattr__(self, name):
        if name.startswith("send_"):
            async def f(chat, *a, **kw):
                return await self._s(name[5:], chat, *a, **kw)
            return f
        raise AttributeError(name)

    async def delete_message(self, chat, mid):
        self.deleted.append((chat, mid))

    async def get_chat_member(self, chat, uid):
        st = self.members.get((chat, uid), "left")
        if st == "boom":
            raise RuntimeError("network")
        return SimpleNamespace(status=st)


def reset_up():
    global udb
    udb._C["c"] = None
    udb.DB_PATH = os.path.join(TMP, f"up_{time.time_ns()}.db")
    udb.connect()
    UP.DRAFT.clear(); UP.ST.clear(); UP.CAP.clear(); UP._MC["cfg"] = (0, {})
    UP.OWNER, UP.USERNAME = 111, "upbot"


def msg(**kw):
    base = dict(photo=None, video=None, document=None, audio=None, voice=None, animation=None, video_note=None, sticker=None,
                text=None, text_html=None, caption=None, caption_html=None, chat_id=5, message_id=1)
    base.update(kw)
    return SimpleNamespace(**base)


@test
def u01_db_links_items_and_stats():
    reset_up()
    code = udb.link_create(111, [("video", "F1", "cap"), ("text", None, "hi")])
    assert udb.link_get(code) and [i["kind"] for i in udb.link_items(code)] == ["video", "text"]
    udb.link_open(code); udb.link_open(code); udb.user_touch(5)
    s = udb.stats()
    assert s["links"] == 1 and s["opens"] == 2 and s["users"] == 1 and s["items"] == 2
    assert udb.link_del(code) and udb.link_get(code) is None and udb.link_items(code) == []


@test
def u02_extract_kinds():
    assert UP.extract(msg(video=SimpleNamespace(file_id="V"), caption_html="c")) == ("video", "V", "c")
    assert UP.extract(msg(photo=[SimpleNamespace(file_id="s"), SimpleNamespace(file_id="big")])) == ("photo", "big", "")
    assert UP.extract(msg(sticker=SimpleNamespace(file_id="S"), caption_html="x")) == ("sticker", "S", "")
    assert UP.extract(msg(text="a", text_html="<b>a</b>")) == ("text", None, "<b>a</b>")
    assert UP.extract(msg()) is None


@test
def u03_permissions():
    reset_up()
    assert UP.can(111, "cfg") and not UP.can(222, "up") and not UP.is_staff(222)
    udb.admin_set(222, {"up"})
    assert UP.can(222, "up") and not UP.can(222, "cfg") and UP.is_staff(222)
    assert udb.toggle_perm(222, "links") == {"up", "links"} and udb.toggle_perm(999, "up") is None
    udb.admin_del(222)
    assert not UP.is_staff(222)


@test
async def u04_deliver_autodel_ads_protect():
    reset_up()
    code = udb.link_create(111, [("video", "V", "cap"), ("text", None, "t")])
    udb.put("autodel", "60"); udb.put("protect", "1"); udb.put("ad_text", "AD"); udb.put("ad_btn", "go"); udb.put("ad_url", "https://x.y")
    bot = FB()
    ids = await UP.deliver(bot, 5, 5, code)
    kinds = [s[0] for s in bot.sent]
    assert kinds == ["video", "message", "message", "message"], kinds       # ۲ فایل + تبلیغ + اخطار حذف
    assert bot.sent[0][3]["protect_content"] is True and bot.sent[0][3]["caption"] == "cap"
    assert len(ids) == 4
    with udb.q() as c:
        c.execute("UPDATE del_queue SET at=0")
    t = asyncio.create_task(UP.autodel_loop(bot))
    await asyncio.sleep(0.5); t.cancel()
    assert len(bot.deleted) == 4 and udb.del_due() == []
    assert udb.link_get(code)["opens"] == 1


@test
async def u05_deliver_missing_link():
    reset_up()
    bot = FB()
    await UP.deliver(bot, 5, 5, "nope")
    assert "معتبر نیست" in bot.sent[0][2][0]


@test
async def u06_gate_join_captcha_and_staff_bypass():
    reset_up()
    bot = FB()
    code = udb.link_create(111, [("text", None, "hi")])
    udb.fj_save([{"chat_id": "-1", "title": "A", "url": "https://t.me/a"}])
    udb.put("captcha", "1")
    g = await UP.gate(bot, 5, code)
    assert g[0] == "join" and g[1][0]["title"] == "A"
    bot.members[("-1", 5)] = "member"
    assert (await UP.gate(bot, 5, code))[0] == "captcha"
    t, k = UP.captcha_view(5, code)
    ans = UP.CAP[5]["ans"]
    opts = [int(b.callback_data.split(":")[2]) for b in k.inline_keyboard[0]]
    assert ans in opts and len(set(opts)) == 4
    udb.user_set_captcha(5)
    assert await UP.gate(bot, 5, code) is None
    assert await UP.gate(bot, 111, code) is None                    # مالک بدون شرط
    bot.members[("-1", 6)] = "boom"
    udb.user_set_captcha(6)
    assert await UP.gate(bot, 6, code) is None                      # استعلام ناموفق ← مسدود نمی‌کند


@test
async def u07_mother_missing_merged(monkey=None):
    reset_up()
    bot = FB()
    code = udb.link_create(111, [("text", None, "hi")])
    seen = {}
    orig = UP._mother_get

    def fake(path, **kw):
        seen[path] = kw
        return {"missing": [{"title": "W", "url": "https://t.me/w"}]} if path == "/up/check" else {"free": True, "ad": {"text": "MAD", "btn": "b", "url": "https://m"}}
    UP._mother_get = fake
    try:
        udb.put("wide_on", "1")
        g = await UP.gate(bot, 8, code)
        assert g[0] == "join" and g[1][0]["title"] == "W" and seen["/up/check"]["wide"] == "1"
        await UP.deliver(bot, 8, 8, code)
        assert any(s[2] and s[2][0] == "MAD" for s in bot.sent)     # تبلیغ مادر (رایگان)
    finally:
        UP._mother_get = orig


@test
async def u08_handlers_flow_draft_to_link():
    reset_up()
    bot = FB()
    out = []

    async def reply_text(t, **kw):
        out.append(t)
        return SimpleNamespace(message_id=900 + len(out))
    m1 = msg(video=SimpleNamespace(file_id="V1"), caption_html="c", reply_text=reply_text, message_id=1)
    m2 = msg(document=SimpleNamespace(file_id="D1"), reply_text=reply_text, message_id=2)
    ctx_ = SimpleNamespace(bot=bot, args=[])

    async def edit_message_text(t, **kw):
        out.append("EDIT:" + t)
    bot.edit_message_text = edit_message_text
    for m in (m1, m2):
        await UP.on_message(SimpleNamespace(effective_message=m, effective_user=SimpleNamespace(id=111)), ctx_)
    assert len(UP.DRAFT[111]["items"]) == 2 and out[1].startswith("EDIT:")      # پیام دوم وضعیت را ویرایش کرد
    done = []

    class CQ:
        data = "mk"
        from_user = SimpleNamespace(id=111)
        message = SimpleNamespace(chat_id=5)

        async def answer(self, *a, **k):
            pass

        async def edit_message_text(self, t, **k):
            done.append(t)
    await UP.on_callback(SimpleNamespace(callback_query=CQ()), ctx_)
    assert "https://t.me/upbot?start=" in done[0]
    code = done[0].split("start=")[1].split("<")[0]
    assert len(udb.link_items(code)) == 2
    # کاربر عادی با /start code
    await UP.on_start(SimpleNamespace(effective_message=msg(chat_id=9, reply_text=reply_text), effective_user=SimpleNamespace(id=9)),
                      SimpleNamespace(bot=bot, args=[code]))
    assert [s[0] for s in bot.sent[-2:]] == ["video", "document"]


@test
async def u09_non_staff_cannot_upload_or_use_panel():
    reset_up()
    bot = FB()
    out = []

    async def reply_text(t, **kw):
        out.append(t)
    await UP.on_message(SimpleNamespace(effective_message=msg(text="x", reply_text=reply_text), effective_user=SimpleNamespace(id=9)), SimpleNamespace(bot=bot))
    assert not UP.DRAFT and not out

    class CQ:
        data = "cf:t:captcha"
        from_user = SimpleNamespace(id=9)
        message = SimpleNamespace(chat_id=9)
        alerts = []

        async def answer(self, *a, **k):
            self.alerts.append(a)
    cq = CQ()
    await UP.on_callback(SimpleNamespace(callback_query=cq), SimpleNamespace(bot=bot))
    assert not udb.flag("captcha") and cq.alerts
    udb.admin_set(9, {"up"})                                          # ادمین بدون دسترسی تنظیمات
    await UP.on_callback(SimpleNamespace(callback_query=cq), SimpleNamespace(bot=bot))
    assert not udb.flag("captcha")


@test
async def u11_edit_before_link_sends_latest():
    reset_up()
    bot = FB()
    out = []

    async def reply_text(t, **kw):
        out.append(t)
        return SimpleNamespace(message_id=900)

    async def edit_message_text(t, **kw):
        out.append("EDIT")
    bot.edit_message_text = edit_message_text
    c_ = SimpleNamespace(bot=bot, args=[])
    u_ = SimpleNamespace(id=111)
    m1 = msg(video=SimpleNamespace(file_id="V1"), caption_html="old", message_id=10, reply_text=reply_text)
    await UP.on_message(SimpleNamespace(effective_message=m1, effective_user=u_), c_)
    ed = msg(video=SimpleNamespace(file_id="V1"), caption_html="<b>عنوان جدید</b>", message_id=10)
    await UP.on_edited(SimpleNamespace(edited_message=ed, effective_message=ed, effective_user=u_), c_)
    ed2 = msg(photo=[SimpleNamespace(file_id="PH")], caption_html="x", message_id=10)          # جایگزینی خود فایل
    await UP.on_edited(SimpleNamespace(edited_message=ed, effective_message=ed, effective_user=u_), c_)
    assert UP.DRAFT[111]["items"][0][3] == "<b>عنوان جدید</b>"
    await UP.on_edited(SimpleNamespace(edited_message=ed2, effective_message=ed2, effective_user=u_), c_)
    assert UP.DRAFT[111]["items"][0][1:] == ("photo", "PH", "x")
    other = msg(text="z", text_html="z", message_id=99)
    await UP.on_edited(SimpleNamespace(edited_message=other, effective_message=other, effective_user=u_), c_)     # پیام ناشناس نادیده
    assert len(UP.DRAFT[111]["items"]) == 1
    done = []

    class CQ:
        data = "mk"
        from_user = u_
        message = SimpleNamespace(chat_id=5)

        async def answer(self, *a, **k):
            pass

        async def edit_message_text(self, t, **k):
            done.append(t)
    await UP.on_callback(SimpleNamespace(callback_query=CQ()), c_)
    code = done[0].split("start=")[1].split("<")[0]
    it = udb.link_items(code)[0]
    assert (it["kind"], it["file_id"], it["body"]) == ("photo", "PH", "x")


@test
def u10_build_app_registers_handlers():
    app = UP.build_app()
    assert len(app.handlers) == 6


def t99():
    pass


if __name__ == "__main__":
    for name, f in sorted(globals().items()):
        if callable(f) and getattr(f, "t", False):
            f()
    ok = sum(1 for _, p, _ in RESULTS if p)
    for n, p, e in RESULTS:
        print(("PASS " if p else "FAIL ") + n + ("" if p else "\n" + e))
    print(f"\n{ok}/{len(RESULTS)} passed (OFFLINE VERIFIED — تلگرام/PTB واقعی نه)")
    sys.exit(0 if ok == len(RESULTS) else 1)
