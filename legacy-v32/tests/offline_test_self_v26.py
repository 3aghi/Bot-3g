"""تست آفلاین v26 سلف: «حذف لینک ها» (فقط پیام‌های ذخیره‌شده، با تأیید) + محدودکنندهٔ اعلان گیفت. python3 tests/offline_test_self_v26.py"""
import asyncio, os, sys, tempfile, time, traceback, types

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
TMP = tempfile.mkdtemp(prefix="self26_"); os.chdir(TMP); os.makedirs("sessions", exist_ok=True)
os.environ.update(DB_PATH=os.path.join(TMP, "self.db"), BOT_TOKEN="1:T", API_ID="1", API_HASH="h", OWNER_ID="111", BOT_TIER="pro")
sys.path.insert(0, ROOT)


class Any:
    def __init__(self, *a, **k): pass
    def __getattr__(self, n): return Any()
    def __call__(self, *a, **k): return Any()
    def __and__(self, o): return self
    def __rand__(self, o): return self
    def __or__(self, o): return self
    def __invert__(self): return self


class ModAny(types.ModuleType):
    def __getattr__(self, n):
        if n.startswith("__"): raise AttributeError(n)
        return type(n, (Any,), {})


class FloodWait(Exception):
    def __init__(self, v=0): self.value = v


class Btn:
    def __init__(self, text, callback_data=None, url=None, **k): self.text, self.callback_data, self.url = text, callback_data, url


class Markup:
    def __init__(self, rows): self.inline_keyboard = rows


for n in ("pyrogram", "pyrogram.types", "pyrogram.enums", "pyrogram.errors", "pyrogram.raw"):
    sys.modules[n] = ModAny(n)
sys.modules["pyrogram"].__path__ = []
sys.modules["pyrogram.errors"].FloodWait = FloodWait
sys.modules["pyrogram.errors"].MessageNotModified = type("MessageNotModified", (Exception,), {})
sys.modules["pyrogram.types"].InlineKeyboardMarkup = Markup
sys.modules["pyrogram.types"].InlineKeyboardButton = Btn
sys.modules["pytz"] = types.ModuleType("pytz"); sys.modules["pytz"].timezone = lambda n: None
sys.modules["pyrogram"].filters = Any()

import self_engine as E  # noqa
import self_ui as UI  # noqa

RESULTS = []
def test(f):
    try: f(); RESULTS.append((f.__name__, True, ""))
    except Exception: RESULTS.append((f.__name__, False, traceback.format_exc()[-900:]))
    return f
def run(co): return asyncio.new_event_loop().run_until_complete(co)


class Ent:
    def __init__(self, t): self.type = t
class Msg:
    def __init__(self, i, text="", ents=(), web=None, markup=None, caption=None):
        self.id, self.text, self.caption, self.entities, self.caption_entities, self.web_page, self.reply_markup = i, text, caption, list(ents), [], web, markup


@test
def t_command_regex():
    for ok in ("حذف لینک ها", "حذف لینک‌ها", "حذف لینکا", "حذف لینکا گیفت۴۴۳", "حذف لینکا گیفت443", "حذف لینک‌ها "):
        assert E.RE_LINKDEL.match(ok.strip()), ok
    for bad in ("حذف پاسخ «a»", "حذف لینک", "سلام حذف لینک ها", "حذف لینک ها همین الان"):
        assert not E.RE_LINKDEL.match(bad), bad


@test
def t_has_link():
    h = E.Engine._has_link
    assert h(Msg(1, "https://t.me/nft/Gift-12")) and h(Msg(2, "see t.me/xyz")) and h(Msg(3, "x", ents=[Ent("MessageEntityType.TEXT_LINK")]))
    assert h(Msg(4, "hi", web=object())) and h(Msg(5, "btn", markup=Markup([[Btn("go", url="https://a.b")]])))
    assert not h(Msg(6, "یادداشت مهم: رمز خانه")) and not h(Msg(7, "", markup=Markup([[Btn("ok", callback_data="x")]])))


class FakeClient:
    def __init__(self, msgs, flood_first=False):
        self.msgs, self.deleted, self.batches, self.flood = list(msgs), [], [], flood_first
    async def get_chat_history(self, chat):
        assert chat == "me"
        for m in self.msgs: yield m
    async def delete_messages(self, chat, ids):
        assert chat == "me" and len(ids) <= 100
        if self.flood: self.flood = False; raise FloodWait(0)
        self.batches.append(len(ids)); self.deleted += list(ids)
    async def send_message(self, *a, **k): pass


def mk(msgs, **k):
    e = E.Engine.__new__(E.Engine); e.aid = 1; e.client = FakeClient(msgs, **k); return e


@test
def t_delete_only_link_messages_in_batches():
    msgs = [Msg(i, f"https://t.me/nft/G-{i}") for i in range(1, 251)] + [Msg(1000 + i, f"یادداشت {i}") for i in range(30)]
    e = mk(msgs)
    n = run(e.delete_saved_links())
    assert n == 250 and sorted(e.client.deleted) == list(range(1, 251)) and max(e.client.batches) <= 100, (n, e.client.batches)
    assert not any(i >= 1000 for i in e.client.deleted)


@test
def t_floodwait_retries():
    e = mk([Msg(1, "t.me/a"), Msg(2, "plain")], flood_first=True)
    assert run(e.delete_saved_links()) == 1 and e.client.deleted == [1]


@test
def t_confirm_view_has_no_links_and_two_buttons():
    txt, kb = UI.linkdel_view(7)
    assert not E.RE_URL.search(txt) and len(kb.inline_keyboard[0]) == 2
    assert [b.callback_data for b in kb.inline_keyboard[0]] == ["s:lkd:y~7", "s:lkd:n~7"]


class CQ:
    def __init__(self): self.log = []
    async def answer(self, t="", show_alert=False): self.log.append(("ans", t))
    async def edit_message_text(self, t, reply_markup=None): self.log.append(("edit", t))


@test
def t_reject_does_nothing_and_accept_deletes():
    e = mk([Msg(1, "https://t.me/nft/x"), Msg(2, "ok")]); cq = CQ()
    run(UI._linkdel_cb(e, cq, False)); assert e.client.deleted == [] and any("لغو" in x[1] for x in cq.log)
    cq = CQ(); run(UI._linkdel_cb(e, cq, True)); assert e.client.deleted == [1] and any("1 پیام" in x[1] for x in cq.log), cq.log
    assert not e._linkdel_busy


@test
def t_gift_notice_throttle():
    import self_gifts as G
    h = G.GiftTrader.__new__(G.GiftTrader); h.aid = 1; h._sv_times = []; h._sv_dropped = 0; h._sv_flush = False; h._tasks = set()
    sent = []
    class C:
        async def send_message(self, chat, text): sent.append(text)
    h.client = C()
    async def go():
        for i in range(500): await h._saved(f"gift {i}")
        await asyncio.sleep(0)
    run(go())
    assert len(sent) == 6 and h._sv_dropped == 494, (len(sent), h._sv_dropped)


if __name__ == "__main__":
    ok = sum(1 for _, p, _ in RESULTS if p)
    for n, p, er in RESULTS: print(("PASS " if p else "FAIL ") + n + ("" if p else "\n" + er))
    print(f"\n{ok}/{len(RESULTS)} PASS")
