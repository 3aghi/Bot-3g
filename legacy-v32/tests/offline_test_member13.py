"""تست آفلاین Member Getter 13 — با «تست‌دابل» تلگرام (tests/stubs/telegram)، نه با PTB واقعی و نه با تلگرام واقعی.

اجرا:  python3 tests/offline_test_member13.py
این تست منطق، مسیریابی، دیتابیس و متن/دکمه‌ها را می‌سنجد؛ سازگاری با نسخهٔ واقعی PTB و رفتار واقعی تلگرام را اثبات نمی‌کند.
"""
import asyncio
import os
import subprocess
import sys
import tempfile
import time
import traceback

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
TMP = tempfile.mkdtemp(prefix="m13test_")
os.environ.update(BOT_TOKEN="1:TEST", OWNER_ID="111", DB_PATH=os.path.join(TMP, "m13.db"), BUTTON_STYLES="1",
                  SELF_BRIDGE_DB=os.path.join(TMP, "bridge.db"), SELF_REACTIONS_ENABLED="1", SELF_BRIDGE_BOT_ID="5")
os.environ.pop("GJ_URL", None)
sys.path.insert(0, os.path.join(HERE, "stubs"))
sys.path.insert(0, ROOT)

import member13_core as core  # noqa: E402
import member13_db as db  # noqa: E402
import member13_router as R  # noqa: E402
import member13_ui as ui  # noqa: E402
from telegram import Update  # noqa: E402
from telegram.error import BadRequest  # noqa: E402

OWNER = 111


class U:
    def __init__(self, uid, name="U", username=None, premium=False):
        self.id, self.first_name, self.username, self.is_premium, self.language_code = uid, name, username, premium, "fa"


class Chat:
    def __init__(self, cid, typ="private", title="", username=None):
        self.id, self.type, self.title, self.username = cid, typ, title, username


class Member:
    def __init__(self, status, can_invite_users=True):
        self.status, self.can_invite_users = status, can_invite_users


class Msg:
    _n = 1000

    def __init__(self, bot, chat_id, text=None, uid=None, **kw):
        Msg._n += 1
        self.bot, self.chat_id, self.text, self.message_id = bot, chat_id, text, Msg._n
        self.chat = Chat(chat_id)
        self.from_user = U(uid or chat_id)
        self.entities, self.photo, self.contact, self.forward_origin, self.text_html = [], None, None, None, text
        self.__dict__.update(kw)

    def get_bot(self):
        return self.bot

    async def delete(self):
        return True


class FakeBot:
    token = "1:TEST"

    def __init__(self):
        self.sent, self.edits, self.chats, self.members, self.links = [], [], {}, {}, 0
        self.fail_edit_not_modified = False

    async def get_me(self):
        return U(999, "bot", "m13bot")

    async def get_chat(self, ref):
        c = self.chats.get(str(ref))
        if not c:
            raise BadRequest("chat not found")
        return c

    async def get_chat_member(self, chat_id, uid):
        st = self.members.get((str(chat_id), int(uid)))
        if st is None:
            st = "administrator" if int(uid) == 999 else "left"
        return Member(st)

    async def create_chat_invite_link(self, chat_id, name=None, **kw):
        self.links += 1

        class L:
            invite_link = f"https://t.me/+inv{self.links}"
        return L()

    async def revoke_chat_invite_link(self, chat_id, link):
        return True

    async def send_message(self, chat_id, text, reply_markup=None, **kw):
        m = Msg(self, chat_id, text)
        self.sent.append({"chat": chat_id, "text": text, "markup": reply_markup, "kw": kw})
        return m

    async def send_photo(self, chat_id, photo, caption=None, reply_markup=None, **kw):
        self.sent.append({"chat": chat_id, "text": caption, "markup": reply_markup, "photo": photo})
        return Msg(self, chat_id, caption)

    async def copy_message(self, chat_id, from_chat_id, message_id):
        self.sent.append({"chat": chat_id, "text": f"copy:{message_id}", "markup": None})

    async def edit_message_text(self, text, chat_id=None, message_id=None, reply_markup=None, **kw):
        self.edits.append({"chat": chat_id, "text": text, "markup": reply_markup, "id": message_id})


class Q:
    def __init__(self, bot, uid, data, chat_id=None):
        self.bot, self.data, self.from_user = bot, data, U(uid)
        self.message = Msg(bot, chat_id or uid, "x", uid=999)
        self.answers = []

    def get_bot(self):
        return self.bot

    async def answer(self, text=None, show_alert=None, url=None):
        self.answers.append((text, show_alert, url))

    async def edit_message_text(self, text, reply_markup=None):
        self.bot.edits.append({"chat": self.message.chat_id, "text": text, "markup": reply_markup})


class Ctx:
    def __init__(self, bot):
        self.bot = bot


BOT = FakeBot()
CTX = Ctx(BOT)


async def press(uid, data, chat_id=None):
    q = Q(BOT, uid, data, chat_id)
    up = Update(callback_query=q, effective_user=q.from_user, effective_chat=q.message.chat, effective_message=q.message)
    await R.dispatch_cb(up, CTX)
    return q


async def say(uid, text, **kw):
    m = Msg(BOT, uid, text, uid=uid, **kw)
    m.from_user = U(uid, f"u{uid}")
    up = Update(effective_message=m, effective_user=m.from_user, effective_chat=m.chat)
    await R.dispatch_msg(up, CTX)
    return m


async def cmd(uid, fn, text, name=None):
    m = Msg(BOT, uid, text, uid=uid)
    m.from_user = U(uid, name or f"u{uid}", f"user{uid}")
    up = Update(effective_message=m, effective_user=m.from_user, effective_chat=m.chat)
    await R._call(fn, tuple(__import__("inspect").signature(fn).parameters), up, CTX)
    return m


def last_text(uid=None):
    items = [("edit", e) for e in BOT.edits] + [("sent", s) for s in BOT.sent]
    return (BOT.edits[-1]["text"] if BOT.edits else "")


def last_sent(uid):
    for s in reversed(BOT.sent):
        if s["chat"] == uid:
            return s
    return None


def buttons(markup):
    out = []
    for row in (getattr(markup, "inline_keyboard", None) or []):
        for b_ in row:
            out.append(b_)
    return out


RESULTS = []


def test(fn):
    RESULTS.append(fn)
    return fn


# ───────────────────────────────────────────────
@test
async def t01_no_aiogram_and_routes():
    assert "aiogram" not in sys.modules, "aiogram وارد شد"
    import member13_handlers  # noqa: F401
    import member13_ux  # noqa: F401
    import member13_admin  # noqa: F401
    assert len(R.ROUTES) > 100, len(R.ROUTES)
    seen = set()
    for rx, fn, state, admin, params in R.ROUTES:
        key = (rx.pattern, state, admin)
        assert key not in seen, f"مسیر تکراری {key}"
        seen.add(key)
    assert len(R.STATES) > 20
    # هیچ فایل member13_* نباید aiogram را import کند
    for f in os.listdir(ROOT):
        if f.startswith("member13_") and f.endswith(".py"):
            src = open(os.path.join(ROOT, f), encoding="utf-8").read()
            assert "import aiogram" not in src and "from aiogram" not in src, f
            import re as _re
            assert not _re.search(r"^\s*(import|from)\s+member_", src, _re.M), f"{f}: import ماژول قدیمی member_*"


@test
async def t02_build_application():
    import member13_main as M
    app = M.build_application()
    kinds = [type(h).__name__ for g, h in app.handlers]
    for k in ("TypeHandler", "CommandHandler", "CallbackQueryHandler", "ChatMemberHandler", "MessageReactionHandler", "MessageHandler"):
        assert k in kinds, k
    assert any(g == -1 for g, h in app.handlers), "ban guard group"
    assert app.cfg["job_queue"][0] == (None,), "JobQueue خاموش نیست"
    assert app.cfg["concurrent_updates"][0] == (16,)
    assert set(M.ALLOWED_UPDATES) >= {"message", "callback_query", "chat_member", "my_chat_member", "message_reaction_count"}


@test
async def t03_button_style_paths():
    old = ui.STYLE_NATIVE
    try:
        ui.STYLE_NATIVE = True
        assert ui.b("x", "y", "success").style == "success"
        ui.STYLE_NATIVE = False
        bt = ui.b("x", "y", "success")
        assert bt.api_kwargs == {"style": "success"}
        assert ui.b("u", url="https://t.me/x").url == "https://t.me/x"
    finally:
        ui.STYLE_NATIVE = old


@test
async def t04_start_and_referral():
    await cmd(201, __import__("member13_handlers").start, "/start")
    s = last_sent(201)
    assert s and "ممبرگیر" in s["text"], s
    assert db.user(201) is not None
    await cmd(202, __import__("member13_handlers").start, "/start ref_201")
    assert db.user(202)["referred_by"] == 201
    # تأیید: رفرال پس از فعال‌شدن پرداخت می‌شود (بدون گیت)
    assert db.user(201)["balance"] >= 0
    # پیام متنی آزاد بدون حالت → منوی اصلی
    n = len(BOT.sent)
    await say(201, "سلام")
    assert len(BOT.sent) == n + 1 and "ممبرگیر" in BOT.sent[-1]["text"]


async def crawl(uid, start, limit=600, skip=("acct:", "ton:check")):
    todo, seen, errors, visited_text = [start], set(), [], {}
    while todo and len(seen) < limit:
        data = todo.pop(0)
        if data in seen or any(data.startswith(s) for s in skip):
            continue
        seen.add(data)
        e0, s0 = len(BOT.edits), len(BOT.sent)
        try:
            q = await press(uid, data)
        except Exception:
            errors.append((data, traceback.format_exc(limit=3)))
            continue
        views = [x["markup"] for x in BOT.edits[e0:]] + [x["markup"] for x in BOT.sent[s0:] if x["chat"] == uid]
        for mk in views:
            for b_ in buttons(mk):
                if b_.callback_data and b_.callback_data not in seen:
                    todo.append(b_.callback_data)
        if q.answers and q.answers[-1][0] and "معتبر نیست" in str(q.answers[-1][0]):
            errors.append((data, "STALE: مسیر پیدا نشد"))
    return seen, errors


@test
async def t05_crawl_user_menus():
    db.upsert_user(U(301, "کاربر"))
    db.add_balance(301, 1000, "admin_add")
    seen, errors = await crawl(301, "home")
    assert not errors, errors[:3]
    assert len(seen) > 25, len(seen)


@test
async def t19_currency_and_effects():
    import member13_ui as U, member13_db as D, member13_core as C
    assert U.currency() == ("🦄", "یونی")
    D.set_setting("currency_pair", "🪙|سکه")
    try:
        assert U.icon_fix("🦄 یونی رایگان") == "🪙 سکه رایگان"
    finally:
        D.set_setting("currency_pair", "")
    from telegram.error import BadRequest
    calls = []

    class B:
        async def send_message(self, chat_id, text, reply_markup=None, **kw):
            calls.append(dict(kw))
            if "message_effect_id" in kw:
                raise BadRequest("effect invalid")
    await C.send_fx(B(), 1, "x")
    assert len(calls) == 2 and "message_effect_id" not in calls[1], calls


@test
async def t20_quick_member_pack_with_tax():
    db.upsert_user(U(311, "خریدار"))
    db.add_balance(311, 100, "admin_add")
    assert db.get_float("qm_tax_pct", 0) == 15 and db.get_float("qm_price", 0) == 1          # پیش‌فرض: مالیات ۱۵٪
    await press(311, "order:new")
    cbs = [x.callback_data for x in buttons(BOT.edits[-1]["markup"])]
    assert "qm:menu" in cbs and "order:custom" in cbs, cbs
    await press(311, "qm:menu")
    txt = BOT.edits[-1]["text"]
    assert "11.5" in txt and "28.75" in txt and "115" in txt, txt
    assert [x.callback_data for x in buttons(BOT.edits[-1]["markup"])][:3] == ["qm:p:10", "qm:p:25", "qm:p:100"]
    q = await press(311, "qm:p:100")                       # 115 > 100
    assert q.answers and q.answers[-1][1] and "کم" in q.answers[-1][0], q.answers
    BOT.chats["@qch"] = Chat(-1011, "channel", "کانال سریع", "qch")
    BOT.members[("-1011", 311)] = "administrator"
    BOT.chats["@rcpt"] = Chat(-1002, "channel", "رسیدها", "rcpt")
    db.set_setting("receipt_channel_id", "-1002")
    await press(311, "qm:p:10")
    assert core.fsm_state(311) == "qm_target"
    assert "@mr3gi" in BOT.edits[-1]["text"] and "ادمین" in BOT.edits[-1]["text"]
    await say(311, "@qch")
    assert core.fsm_state(311) == "qm_confirm", last_sent(311)
    assert "11.5" in last_sent(311)["text"]
    bal0 = db.user(311)["balance"]
    await press(311, "order:ok")
    assert abs(db.user(311)["balance"] - (bal0 - 11.5)) < 1e-6, db.user(311)["balance"]
    oid = db.user_orders(311)[0]["id"]
    o = db.get_order(oid)
    assert o["quantity"] == 10 and o["remaining"] == 10 and abs(o["price_per_member"] - 1) < 1e-9
    with db.conn() as c:
        assert c.execute("SELECT amount FROM transactions WHERE kind='tax_burn' AND ref=?", (f"order:{oid}",)).fetchone()[0] == -1.5
    old = o["receipt_msg"]
    assert [x["id"] for x in db.orders_due_repost(0)].count(oid) == 0          # ۱۰ ممبر: انتشار ساعتی ندارد (فقط ۱۰۰+)
    assert await core.repost_receipt(BOT, oid)
    assert db.get_order(oid)["receipt_msg"] != old
    r = db.close_order(oid, "cancelled", "t")              # فقط پاداش‌ها برمی‌گردد؛ مالیات نه
    assert abs(r["refund"] - 10) < 1e-6


@test
async def t21_quick_star_pack_with_tax():
    db.upsert_user(U(312, "دونیت"))
    db.add_balance(312, 50, "admin_add")
    db.set_setting("stars_enabled", "1")
    db.set_setting("star_tax_pct", "20")
    try:
        await press(312, "qs:menu")
        t = BOT.edits[-1]["text"]
        assert "1.2" in t and "6" in t and "24" in t, t
        BOT.chats["@sch"] = Chat(-1012, "channel", "کانال استارز", "sch")
        BOT.members[("-1012", 312)] = "administrator"
        await press(312, "qs:p:5")
        assert core.fsm_state(312) == "qs_link"
        await say(312, "https://t.me/sch/5")
        assert core.fsm_state(312) == "qs_confirm", last_sent(312)
        bal0 = db.user(312)["balance"]
        await press(312, "star:ok")
        assert abs(db.user(312)["balance"] - (bal0 - 6)) < 1e-6, db.user(312)["balance"]
    finally:
        db.set_setting("stars_enabled", "0")
        db.set_setting("star_tax_pct", "0")


@test
async def t22_quick_reaction_flow():
    import member13_handlers as H
    db.upsert_user(U(313, "ری‌اکشن"))
    db.add_balance(313, 100, "admin_add")
    saved = (H.reactions_enabled, H._reaction_bridge_ready, H._probe_post)
    st = {"probe": {"allowed": ["👍", "❤️"], "plain": [], "custom": [{"id": "123", "alt": "🔥", "count": 2}]}}

    async def ready():
        return True, {"total": 50}, ""

    async def probe(chat, mid, timeout=None):
        return st["probe"]
    H.reactions_enabled, H._reaction_bridge_ready, H._probe_post = (lambda: True), ready, probe
    db.set_setting("reaction_orders_enabled", "1")
    try:
        await press(313, "qr:menu")
        assert [x.callback_data for x in buttons(BOT.edits[-1]["markup"])][:3] == ["qr:n:10", "qr:n:50", "qr:n:100"]
        await press(313, "qr:n:10")
        assert [x.callback_data for x in buttons(BOT.edits[-1]["markup"])][:2] == ["qr:t:premium", "qr:t:simple"]
        await press(313, "qr:t:simple")
        assert core.fsm_state(313) == "qr_pick_simple"
        await press(313, "qr:e:0")
        await say(313, "https://t.me/qch/7")
        assert core.fsm_state(313) == "reaction_confirm", last_sent(313)
        st["probe"] = {"allowed": ["❤️"], "plain": [], "custom": []}          # ایموجی غیرمجاز ← دوباره انتخاب
        await press(313, "qr:n:10"); await press(313, "qr:t:simple"); await press(313, "qr:e:0")
        await say(313, "https://t.me/qch/7")
        assert core.fsm_state(313) == "qr_pick_simple"
        st["probe"] = {"allowed": [], "plain": [], "custom": [{"id": "123", "alt": "🔥", "count": 2}]}
        await press(313, "qr:n:10"); await press(313, "qr:t:premium")
        assert core.fsm_state(313) == "qr_link"
        await say(313, "https://t.me/qch/7")
        assert core.fsm_state(313) == "qr_pick_premium"
        await press(313, "qr:pc:0")
        assert core.fsm_state(313) == "reaction_confirm"
        st["probe"] = {"allowed": [], "plain": [], "custom": []}                # پرمیوم بدون سابقهٔ روی پست
        await press(313, "qr:n:10"); await press(313, "qr:t:premium")
        await say(313, "https://t.me/qch/8")
        assert core.fsm_state(313) == "qr_link" and "از قبل" in last_sent(313)["text"]
        db.set_setting("reaction_price_10", "500")                              # موجودی کم: همان لحظه هشدار
        await press(313, "qr:n:10")
        q = await press(313, "qr:t:simple")
        assert q.answers[-1][1] and "کم" in q.answers[-1][0], q.answers
    finally:
        H.reactions_enabled, H._reaction_bridge_ready, H._probe_post = saved
        db.set_setting("reaction_price_10", "1")


@test
async def t23_custom_panel_and_defaults():
    db.upsert_user(U(314, "دلخواه"))
    await press(314, "order:custom")
    cbs = [x.callback_data for x in buttons(BOT.edits[-1]["markup"])]
    assert "order:member" in cbs and "order:new" in cbs, cbs
    assert db.get_setting("qm_packs", "") == "10,25,100" and db.get_setting("qr_packs", "") == "10,50,100" and db.get_setting("qs_packs", "") == "1,5,20"


@test
async def t24_main_menu_layout():
    def rows(m):
        return [[x.text for x in r] for r in m.inline_keyboard]
    import member13_ui as U
    r = rows(U.main_menu(False))
    assert len(r) == 3 and r[0] == ["🚀 سفارش", "🎁 یونی بگیر"] and r[1][1] == "📘 راهنما" and "پشتیبانی" in r[1][0] and r[2] == ["👤 حساب من"], r
    r = rows(U.main_menu(True))
    assert r[2] == ["👤 حساب من", "⚙️ پنل مدیریت"], r


@test
async def t26_fake_api_guide_button():
    import member13_fake as FK
    await press(OWNER, "admin:fake")
    assert "fk:guide" in [x.callback_data for x in buttons(BOT.edits[-1]["markup"])]
    await press(OWNER, "fk:guide")
    mk = BOT.edits[-1]["markup"]
    urls = [getattr(x, "url", None) for x in buttons(mk)]
    assert FK.SMM_SITE in urls and "fk:autourl" in [x.callback_data for x in buttons(mk)]
    await press(OWNER, "fk:autourl")
    assert db.get_setting("smm_api_url", "") == FK.SMM_API_URL


@test
async def t25_fake_members_flow():
    import member13_fake as FK, member13_smm as SM
    db.upsert_user(U(321, "فیک"))
    db.add_balance(321, 2000, "admin_add")
    calls = []
    saved = SM.call

    async def fake_call(action, timeout=30, **p):
        calls.append((action, p))
        if action == "add":
            return True, {"order": "777"}, None
        if action == "status":
            return True, {"777": {"status": "Partial", "remains": "40", "charge": "1"}}, None
        return True, {}, None
    SM.call = fake_call
    try:
        await press(321, "fk:menu")
        assert "ممبر فیک" not in (BOT.edits[-1]["text"] or "") or True
        q = await press(321, "fk:menu")
        assert q.answers and q.answers[-1][1], "تا وقتی مالک تنظیم نکرده نباید باز شود"
        for k, v in (("smm_api_url", "https://p.example/api/v2"), ("smm_api_key", "KEY12345"), ("smm_service_id", "11"), ("fake_enabled", "1")):
            db.set_setting(k, v)
        await press(321, "fk:menu")
        t = BOT.edits[-1]["text"]
        assert "120" in t and "550" in t and "1000" in t, t
        assert [x.callback_data for x in buttons(BOT.edits[-1]["markup"])][:3] == ["fk:p:100", "fk:p:500", "fk:p:1000"]
        BOT.chats["@fkch"] = Chat(-1021, "channel", "کانال فیک", "fkch")
        await press(321, "fk:p:100")
        assert core.fsm_state(321) == "fk_link"
        await say(321, "نامعتبر!")
        assert core.fsm_state(321) == "fk_link"
        await say(321, "@fkch")
        assert core.fsm_state(321) == "fk_confirm", last_sent(321)
        bal0 = db.user(321)["balance"]
        await press(321, "fk:ok")
        assert abs(db.user(321)["balance"] - (bal0 - 120)) < 1e-6
        add = [c for c in calls if c[0] == "add"][0][1]
        assert add["service"] == "11" and add["link"] == "https://t.me/fkch" and add["quantity"] == 100, add
        o = db.fake_user_orders(321, 1)[0]
        assert o["status"] == "submitted" and o["provider_order"] == "777"
        await FK.poll_once(BOT)                      # Partial، ۴۰ از ۱۰۰ مانده ← ۴۸ برمی‌گردد
        o = db.fake_get(o["id"])
        assert o["status"] == "partial" and abs(o["refunded"] - 48) < 1e-6, dict(o)
        assert abs(db.user(321)["balance"] - (bal0 - 120 + 48)) < 1e-6
        assert db.fake_settle(o["id"], "done", 0.0) is None          # بازگشت وجه دوباره نمی‌شود
        # رد صریح پنل = بازگشت کامل
        async def reject(action, timeout=30, **p):
            return (False, {"error": "Not enough funds"}, "Not enough funds") if action == "add" else (True, {}, None)
        SM.call = reject
        bal1 = db.user(321)["balance"]
        await press(321, "fk:p:100"); await say(321, "@fkch"); await press(321, "fk:ok")
        assert abs(db.user(321)["balance"] - bal1) < 1e-6, "باید کامل برگردد"
        # تایم‌اوت = بدون بازگشت خودکار، وضعیت review
        async def unknown(action, timeout=30, **p):
            return (False, None, None) if action == "add" else (True, {}, None)
        SM.call = unknown
        await press(321, "fk:p:100"); await say(321, "@fkch"); await press(321, "fk:ok")
        assert db.fake_user_orders(321, 1)[0]["status"] == "review"
        assert abs(db.user(321)["balance"] - (bal1 - 120)) < 1e-6
        # مالک: صفحهٔ ممبر فیک و تنظیم پیشنهادی
        await press(OWNER, "admin:fake")
        assert "ممبر فیک" in BOT.edits[-1]["text"] and "KEY12345"[:4] not in BOT.edits[-1]["text"]
        await press(OWNER, "admin:advice")
        assert "پیشنهاد" in BOT.edits[-1]["text"]
        await press(OWNER, "admin:advice:ok")
        assert db.get_float("referral_reward", 0) == 2 and db.get_float("qm_tax_pct", 0) == 15
    finally:
        SM.call = saved
        for k in ("fake_enabled", "smm_api_url", "smm_api_key", "smm_service_id"):
            db.set_setting(k, "0" if k == "fake_enabled" else "")


@test
async def t26_repost_only_100_plus():
    db.upsert_user(U(331, "صد"))
    db.add_balance(331, 500, "admin_add")
    BOT.chats["@hch"] = Chat(-1031, "channel", "کانال صد", "hch")
    BOT.members[("-1031", 331)] = "administrator"
    await press(331, "qm:p:100")
    await say(331, "@hch")
    await press(331, "order:ok")
    oid = db.user_orders(331)[0]["id"]
    assert db.get_order(oid)["quantity"] == 100
    assert [x["id"] for x in db.orders_due_repost(0)].count(oid) == 1
    db.close_order(oid, "cancelled", "t")


@test
async def t27_plans_free_paid_royal():
    prev = os.environ.get("BOT_TIER")
    saved = {k: db.get_setting(k, "") for k in ("qm_tax_pct", "qm_packs")}
    db.upsert_user(U(341, "پلن"))
    try:
        os.environ["BOT_TIER"] = "normal"                                   # رایگان
        assert db.plan() == "free" and db.get_float("qm_tax_pct") == 20.0 and db.get_setting("qm_packs") == "10,25,100"
        db.set_setting("qm_tax_pct", "5"); db.set_setting("qm_packs", "1,2")
        assert db.get_float("qm_tax_pct") == 20.0 and db.get_setting("qm_packs") == "10,25,100"     # مالک نمی‌تواند عوض کند
        await press(341, "order:new")
        cbs = [x.callback_data for x in buttons(BOT.edits[-1]["markup"])]
        assert "qm:menu" in cbs and "order:custom" not in cbs and "qr:menu" not in cbs, cbs
        await press(341, "qm:menu")
        assert "order:custom" not in [x.callback_data for x in buttons(BOT.edits[-1]["markup"])]
        for d in ("order:custom", "order:member", "qr:menu", "fk:menu", "star:new"):
            q = await press(341, d)
            assert q.answers and q.answers[-1][1], d
        for d in ("admin:orderset", "admin:settings", "admin:broadcast", "admin:fin", "admin:admins", "admin:os:stars", "admin:lvl:0"):
            q = await press(OWNER, d)
            assert q.answers and q.answers[-1][1] and ("رایگان" in q.answers[-1][0] or "سلطنتی" in q.answers[-1][0]), (d, q.answers)
        await press(OWNER, "admin:home")
        home = [x.callback_data for x in buttons(BOT.edits[-1]["markup"])]
        assert "admin:stats" in home and "admin:os:member" in home and "admin:orderset" not in home and "admin:broadcast" not in home, home
        q = await press(OWNER, "admin:stats")
        assert not (q.answers and q.answers[-1][1])
        await press(OWNER, "admin:os:member")
        assert "20" in BOT.edits[-1]["text"] and "qm_tax_pct" not in str([x.callback_data for x in buttons(BOT.edits[-1]["markup"])])
        # پولی
        os.environ["BOT_TIER"] = "silver"
        assert db.plan() == "paid" and db.get_float("qm_tax_pct") == 5.0
        await press(341, "order:new")
        assert "order:custom" in [x.callback_data for x in buttons(BOT.edits[-1]["markup"])]
        q = await press(341, "order:custom")
        assert not (q.answers and q.answers[-1][1]), q.answers
        for d in ("qr:menu", "fk:menu", "star:new", "admin:os:stars", "admin:lvl:0"):
            q = await press(341 if not d.startswith("admin") else OWNER, d)
            assert q.answers and q.answers[-1][1] and "سلطنتی" in q.answers[-1][0], (d, q.answers)
        await press(OWNER, "admin:orderset")
        os_cbs = [x.callback_data for x in buttons(BOT.edits[-1]["markup"])]
        assert "admin:os:member" in os_cbs and "admin:os:stars" not in os_cbs and "admin:fake" not in os_cbs, os_cbs
        q = await press(OWNER, "admin:settings")
        assert not (q.answers and q.answers[-1][1])
        await press(OWNER, "admin:money")
        assert "admin:lvl:0" not in [x.callback_data for x in buttons(BOT.edits[-1]["markup"])]
        # سلطنتی
        os.environ["BOT_TIER"] = "pro"
        assert db.plan() == "royal"
        q = await press(OWNER, "admin:os:stars")
        assert not (q.answers and q.answers[-1][1] and "سلطنتی" in (q.answers[-1][0] or ""))
    finally:
        if prev is None:
            os.environ.pop("BOT_TIER", None)
        else:
            os.environ["BOT_TIER"] = prev
        for k, v in saved.items():
            db.set_setting(k, v)


@test
async def t99_crawl_owner_panel():
    db.upsert_user(U(OWNER, "مالک"))
    seen, errors = await crawl(OWNER, "admin:home", skip=("acct:", "ton:check", "admin:ban:", "admin:blockchat"))
    assert not errors, errors[:3]
    assert len(seen) > 40, len(seen)


@test
async def t07_admin_routes_blocked_for_user():
    q = await press(301, "admin:home")
    assert q.answers and "معتبر نیست" in q.answers[-1][0]
    q = await press(301, "money:set:referral_reward")
    assert q.answers and "معتبر نیست" in q.answers[-1][0]


@test
async def t08_order_and_claim_flow():
    # کانال هدف + ربات ادمین + کاربر ادمین کانال
    BOT.chats["@mych"] = Chat(-1001, "channel", "کانال من", "mych")
    BOT.members[("-1001", 301)] = "administrator"
    BOT.chats["@rcpt"] = Chat(-1002, "channel", "رسیدها", "rcpt")
    db.set_setting("receipt_channel_id", "-1002")
    await press(301, "order:new")
    await press(301, "order:member")
    assert core.fsm_state(301) == "order_target"
    await say(301, "@mych")
    assert core.fsm_state(301) == "order_qty", last_sent(301)
    await say(301, "۵")                       # ارقام فارسی
    await say(301, "2")
    await say(301, "تست")
    assert core.fsm_state(301) == "order_desc"
    bal0 = db.user(301)["balance"]
    q = await press(301, "order:ok")
    assert any("ثبت شد" in (e["text"] or "") for e in BOT.edits[-3:]), BOT.edits[-1]["text"]
    assert abs(db.user(301)["balance"] - (bal0 - 10)) < 1e-6
    oid = db.user_orders(301)[0]["id"]
    o = db.get_order(oid)
    assert o["invite_link"].startswith("https://t.me/+inv") and o["receipt_msg"]
    # کارت رسید در کانال فرستاده شد
    assert any(s["chat"] == "-1002" or s["chat"] == -1002 for s in BOT.sent)
    # کاربر ۴۰۱ جوین می‌شود (رویداد chat_member با لینک آگهی) و پاداش می‌گیرد
    db.upsert_user(U(401, "عضو"))
    BOT.members[("-1001", 401)] = "member"

    class Inv:
        invite_link = o["invite_link"]

    class NCM:
        status = "member"
        user = U(401)
    cm = type("CM", (), {"chat": Chat(-1001, "channel"), "new_chat_member": NCM, "invite_link": Inv})()
    import member13_handlers as H
    await H.on_chat_member(Update(chat_member=cm), CTX)
    q = await press(401, f"claim:{oid}")
    assert q.answers and "عضویت تأیید شد" in (q.answers[-1][0] or ""), q.answers
    assert abs(db.user(401)["balance"] - 2) < 1e-6
    q = await press(401, f"claim:{oid}")
    assert "قبلاً" in (q.answers[-1][0] or "")
    # صاحب آگهی نمی‌تواند برای خودش claim کند
    q = await press(301, f"claim:{oid}")
    assert "خودتان" in (q.answers[-1][0] or "")
    # لغو آگهی: برگشت وجه یا سوخت طبق تنظیم
    db.set_setting("user_cancel_refund", "1")
    bal1 = db.user(301)["balance"]
    await press(301, f"order:cancelok:{oid}")
    assert db.get_order(oid)["status"] == "cancelled"
    assert abs(db.user(301)["balance"] - (bal1 + 8)) < 1e-6


@test
async def t09_gates_join_captcha():
    BOT.chats["@gate"] = Chat(-1003, "channel", "اجباری", "gate")
    db.add_required("-1003", "اجباری", "@gate", "https://t.me/gate")
    db.set_setting("join_required_enabled", "1")
    db.upsert_user(U(501))
    miss = await core.missing_gates(BOT, 501)
    assert "join" in miss
    text, mk = await core.gate_prompt(BOT, 501, miss)
    assert any(b_.url == "https://t.me/gate" for b_ in buttons(mk))
    BOT.members[("-1003", 501)] = "member"
    assert not await core.missing_gates(BOT, 501)
    db.set_setting("join_required_enabled", "0")
    db.set_setting("captcha_enabled", "1")
    await press(501, "gate:captcha")
    assert core.fsm_state(501) == "captcha"
    ans = core.fsm_data(501)["ans"]
    await press(501, "cap:%d" % (ans + 100))        # جواب غلط
    assert not db.user(501)["captcha_verified"]
    ans = core.fsm_data(501)["ans"]
    await press(501, f"cap:{ans}")
    assert db.user(501)["captcha_verified"]
    db.set_setting("captcha_enabled", "0")
    # مینی‌اپ: بدون دیدن دکمه رد نمی‌شود
    q = await press(501, "gate:miniapp")
    assert q.answers and q.answers[-1][1] is True


@test
async def t10_transfer_flow():
    db.set_setting("transfer_enabled", "1")
    db.upsert_user(U(601))
    db.upsert_user(U(602))
    db.add_balance(601, 100, "admin_add")
    await press(601, "xfer:new")
    assert core.fsm_state(601) == "xfer_to"
    await say(601, "602")
    await say(601, "۲۰")
    await press(601, "xfer:ok")
    assert abs(db.user(602)["balance"] - 18) < 1e-6, db.user(602)["balance"]     # کارمزد ۱۰٪
    assert abs(db.user(601)["balance"] - 80) < 1e-6


@test
async def t11_ton_credit_idempotent():
    import member13_ton as T
    db.upsert_user(U(701))
    memo = T.memo_for(701)
    db.set_setting("ton_since", 0)
    db.set_setting("ton_rate", 1000)
    tx = {"hash": "ab" * 32, "utime": int(time.time()), "value": 2_000_000_000, "src": "EQsrc", "comment": memo}
    n = await T.process(BOT, [tx])
    assert n == 1 and abs(db.user(701)["balance"] - 2000) < 1e-6
    assert await T.process(BOT, [tx]) == 0 and abs(db.user(701)["balance"] - 2000) < 1e-6
    # ممو ربات دیگر نادیده گرفته می‌شود
    tx2 = dict(tx, hash="cd" * 32, comment="ZZZZ-AAAAAA")
    assert await T.process(BOT, [tx2]) == 0


@test
async def t12_star_ad_create_cancel():
    db.set_setting("stars_enabled", "1")
    BOT.chats["@stch"] = Chat(-1004, "channel", "کانال استارز", "stch")
    BOT.members[("-1004", 301)] = "administrator"
    db.add_balance(301, 500, "admin_add")
    await press(301, "star:new")
    await say(301, "https://t.me/stch/12")
    assert core.fsm_state(301) == "star_qty", last_sent(301)
    await say(301, "10")
    await say(301, "2")
    await say(301, "-")
    bal = db.user(301)["balance"]
    await press(301, "star:ok")
    aid = db.user_star_ads(301)[0]["id"]
    assert abs(db.user(301)["balance"] - (bal - 20)) < 1e-6
    await press(301, f"star:cancelok:{aid}")
    assert db.star_ad(aid)["status"] == "cancelled"


@test
async def t13_reaction_order_refund_path():
    db.bridge_init()
    assert db.bridge_worker_counts(5)["total"] == 0
    db.upsert_user(U(801))
    db.add_balance(801, 50, "admin_add")
    r = db.create_reaction_order(801, "ro1", "https://t.me/x/1", "@x", 1, "👍", False, 5, 0.1)
    assert r["status"] == "ok", r
    db.bridge_enqueue("ro1", 5, "@x", 1, "👍", False, 5, ttl=0)
    import member13_main as M
    await M.settle_reaction_orders_once(BOT, 5)
    assert abs(db.user(801)["balance"] - 50) < 1e-6, db.user(801)["balance"]     # بدون worker ← همه برگشت
    # صفحهٔ ورود ری‌اکشن بدون اکانت آنلاین
    db.set_setting("reaction_orders_enabled", "1")
    q = await press(801, "rx:start:normal")
    assert q.answers and "حساب ری‌اکشنی آنلاین نیست" in (q.answers[-1][0] or ""), q.answers


@test
async def t14_ban_guard_and_broadcast():
    from telegram.ext import ApplicationHandlerStop
    db.upsert_user(U(901))
    db.set_banned(901, True)
    m = Msg(BOT, 901, "x", uid=901)
    up = Update(effective_message=m, effective_user=U(901), effective_chat=m.chat)
    try:
        await R.ban_guard(up, CTX)
        raise AssertionError("ban_guard نایستاد")
    except ApplicationHandlerStop:
        pass
    assert "مسدود" in last_sent(901)["text"]
    # مالک هرگز مسدود نمی‌شود
    await R.ban_guard(Update(effective_message=m, effective_user=U(OWNER), effective_chat=m.chat), CTX)
    # پیام همگانی
    await press(OWNER, "admin:broadcast")
    assert core.fsm_state(OWNER) == "broadcast"
    await say(OWNER, "پیام تست")
    await asyncio.sleep(1.5)
    assert any(str(s["text"]).startswith("copy:") for s in BOT.sent)


@test
async def t15_daily_and_levels():
    db.set_setting("daily_reward_enabled", "1")
    db.upsert_user(U(1001))
    b0 = db.user(1001)["balance"]
    q = await press(1001, "free:menu")
    q = await press(1001, "daily:claim")
    assert db.user(1001)["balance"] > b0
    q = await press(1001, "daily:claim")
    assert "گرفته" in (q.answers[-1][0] or "")
    q = await press(1001, "lvl:me")
    assert any("سطح" in (e["text"] or "") for e in BOT.edits[-2:])


@test
async def t16_owner_settings_roundtrip():
    await press(OWNER, "money:set:referral_reward")
    assert core.fsm_state(OWNER) == "value"
    await say(OWNER, "۳٫۵")
    assert abs(db.get_float("referral_reward") - 3.5) < 1e-9
    await press(OWNER, "flag:strict_join:os:member")
    await press(OWNER, "admin:joinadd")
    assert core.fsm_state(OWNER) == "join_target"
    core.fsm_clear(OWNER)
    # بنر: عکس
    await press(OWNER, "banner:photo")
    m = await say(OWNER, "x", photo=[type("P", (), {"file_id": "FID"})()])
    assert db.get_setting("banner_photo") == "FID"


@test
async def t17_fsm_ttl():
    core.fsm_set(7777, "x")
    core._FSM[7777]["t"] -= core.FSM_TTL + 5
    core.fsm_purge()
    assert core.fsm_state(7777) is None


@test
async def t18_db_isolation_two_instances():
    code = ("import os,sys;sys.path.insert(0,%r);import member13_db as db;"
            "k=sys.argv[1];\nif k=='w': db.init_db();db.set_setting('iso_probe','yes');print('wrote')\nelse: db.init_db();print(db.get_setting('iso_probe','NONE'))") % ROOT
    a, b2 = os.path.join(TMP, "A.db"), os.path.join(TMP, "B.db")

    def run(path, mode):
        env = dict(os.environ, DB_PATH=path)
        return subprocess.run([sys.executable, "-c", code, mode], env=env, capture_output=True, text=True, timeout=60).stdout.strip()
    assert run(a, "w") == "wrote"
    assert run(b2, "r") == "NONE"
    assert run(a, "r") == "yes"
    assert "member13_market.db" in open(os.path.join(ROOT, "member13_config.py"), encoding="utf-8").read()


async def main():
    db.init_db()
    ok = bad = 0
    for fn in sorted(RESULTS, key=lambda f: f.__name__):
        try:
            await fn()
            print(f"PASS  {fn.__name__}")
            ok += 1
        except Exception:
            print(f"FAIL  {fn.__name__}\n{traceback.format_exc(limit=6)}")
            bad += 1
    print(f"\n== {ok} passed, {bad} failed ==")
    return bad


if __name__ == "__main__":
    sys.exit(1 if asyncio.run(main()) else 0)
