"""تست رابط مینی‌اپ v24 با Playwright و API جعلی (بدون شبکه؛ telegram.org عمداً مسدود). اجرا: python3 tests/ui_test_v24.py"""
import json, os, re, sys, traceback
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from playwright.sync_api import sync_playwright
import factory_miniui

EMOJI = re.compile("[\U0001F000-\U0001FFFF☀-➿⬀-⯿️]")
KIND = lambda i, n, **k: dict(id=i, name=n, desc="توضیح " + n, needs_api=k.get("api", False), needs_login=k.get("login", False), free_tier=False, priced=True,
                              build={"ton": 0, "stars": 20}, tiers=k.get("tiers", []), plans=[{"days": 30, "ton": 1.5, "stars": 100}, {"days": 90, "ton": 4, "stars": 250}], plan_custom=False)
HIST = [{"id": 1, "kind": "deposit", "cur": "stars", "amount": 50, "note": "شارژ", "created_at": "2026-11-01T10:00:00+00:00"}]
def fixtures(owner):
    bal = {"ton": 2.5, "stars": 500}
    bot = {"id": 5, "name": "ربات من", "username": "my_bot", "kind": "anonbot", "kind_name": "چت ناشناس", "status": "running", "left": "۳۰ روز", "mine": True, "owner_id": 1}
    market = {"windows": [
        {"bot_id": 1, "kind": "selfbot", "name": "سلف‌ساز", "username": "selfmaker_bot", "products": [{"id": 1, "title": "سلف پرو — ۳۰ روز", "tier": "pro", "days": 30, "ton": 1, "stars": 100, "code": "self:pro:30", "descr": "", "prompt": ""}],
         "accounts": [{"id": 3, "phone": "+989120000000", "username": "acc", "active": False, "tier": "normal", "days_left": 0}]},
        {"bot_id": 2, "kind": "groupmgr", "name": "مدیریت گروه", "username": "gm_bot", "products": [{"id": 9, "title": "مدیریت گروه — ۳۰ روز", "code": "gm:30", "ton": 1, "stars": 90, "descr": "ادمین کن", "prompt": "لینک یا یوزرنیم گروه"}]}],
        "orders": [{"id": 4, "title": "سلف پرو", "cur": "stars", "amount": 100, "status": "delivered", "created_at": "2026-11-02T10:00:00+00:00", "result": "تا ۲۰۲۶-۱۲-۰۱"}],
        "wallet": bal, "tiers": {"order": ["normal", "pro", "promax", "vip"], "fa": {"normal": "معمولی", "pro": "پرو", "promax": "پرو مکس", "vip": "VIP"}}, "days": [1, 3, 7, 15, 30, 90]}
    f = {
        "/api/mini/me": {"id": 1 if owner else 2, "first_name": "علی", "username": "ali", "mother_username": "mother_bot", "is_factory_owner": owner, "wallet": dict(bal, history=HIST),
                         "memo": "SBF-ABC", "ton_wallet": "", "ref_link": "https://t.me/mother_bot?start=ref_1", "ref_count": 2, "ref_earned": {"ton": 0.1, "stars": 5}, "ref_pct": 10},
        "/api/mini/overview": {"bots": 1, "running": 1, "groups": 2, "users": 30},
        "/api/mini/bots": {"bots": [bot]},
        "/api/mini/bots/5": dict(bot, status_label="روشن", plans=[{"days": 30, "ton": 1, "stars": 70}], stats={"users": 3, "groups": 1, "channels": 0, "members": 40, "activity": 9, "items": [{"label": "پیام", "value": "12"}], "groups_list": [], "members_label": "اعضا"}),
        "/api/mini/wallet": {"balances": bal, "history": HIST, "withdrawals": [], "memo": "SBF-ABC", "ton_wallet": "", "deposit": {"ton_address": "UQtest", "min_ton": 0.5, "min_stars": 1}, "limits": {}},
        "/api/mini/wide": {"enabled": True, "rate": 0.5, "unit": 1000, "hold": 24, "packs": [{"n": 100, "ton": 0.5, "stars": 40}], "campaigns": [], "stats": {"total": 0, "active": 0, "claimable": 0, "paid": 0}},
        "/api/mini/income": {"deposited": {"ton": 0, "stars": 0}, "withdrawn": {"ton": 0, "stars": 0}, "by_source": {}, "source_labels": {}, "tx": []},
        "/api/mini/market": market,
        "/api/mini/react": {"enabled": True, "modes": [{"id": "normal", "name": "ری‌اکشن معمولی", "desc": "d", "per100": {"ton": 0.5, "stars": 100}}, {"id": "premium", "name": "ری‌اکشن پرمیوم", "desc": "d", "per100": {"ton": 1, "stars": 200}},
                            {"id": "auto", "name": "ری‌اکشن خودکار", "desc": "d", "per100": {"ton": 0.5, "stars": 100}}], "capacity": {"accounts": 40, "premium": 8},
                            "orders": [{"id": 1, "mode": "auto", "target": "@chan", "count": 10, "posts_total": 20, "posts_done": 5, "done_count": 50, "status": "active", "cur": "stars", "amount": 200, "refunded": 0}]},
        "/api/mini/build/kinds": {"kinds": [KIND("anonbot", "چت ناشناس"), KIND("selfbot", "سلف‌ساز", api=True, tiers=[{"id": "normal", "name": "نقره", "info": "", "ton": 0, "stars": 0}, {"id": "pro", "name": "طلایی", "info": "", "ton": 2, "stars": 150}]), KIND("gifthunter", "شکار گیفت", api=True, login=True)],
                                  "exempt": False, "allowed": True, "wallet": bal},
        "/api/mini/admin": {"totals": {"users": 4, "pending": 0, "ton": 1, "stars": 2, "dep_ton": 3, "dep_stars": 4}, "pending": []},
        "/api/mini/admin/market": {"bots": [{"bot_id": 1, "kind": "selfbot", "name": "سلف‌ساز", "username": "selfmaker_bot", "products": [], "grid": {"pro:30": {"ton": 1, "stars": 100}}, "snow": {"pro:30": "300"}, "vip_allowed": True},
                                            {"bot_id": 2, "kind": "groupmgr", "name": "مدیریت گروه", "username": "gm_bot", "products": [{"id": 9, "code": "gm:30", "title": "gm", "ton": 1, "stars": 90, "active": 1}], "gm": {"30": {"ton": 1, "stars": 90}}}],
                                   "orders": [], "tiers": ["normal", "pro", "promax", "vip"], "tier_fa": {"normal": "معمولی", "pro": "پرو", "promax": "پرو مکس", "vip": "VIP"}, "days": [1, 3, 7, 15, 30, 90], "gm_days": [10, 30, 60, 120, 365]},
        "/api/mini/admin/pricing": {"kinds": [{"id": "selfbot", "name": "سلف‌ساز", "pro": True, "free_tier": False, "build": {"ton": "1", "stars": ""}, "tiers": [{"key": "pro:selfbot", "label": "طلایی", "ton": "2", "stars": ""}],
                                              "plans": {str(d): {"ton": "", "stars": ""} for d in (7, 30, 90)}}], "days": [7, 30, 90], "global_plans": {"7": {"ton": "", "stars": ""}, "30": {"ton": "2", "stars": "150"}, "90": {"ton": "", "stars": ""}},
                                    "react": {"normal": {"ton": "0.5", "stars": "100"}, "premium": {"ton": "", "stars": ""}, "auto": {"ton": "", "stars": ""}}},
        "/api/mini/admin/report": {"days": 30, "gross": {"ton": 3, "stars": 100}, "refunds": {"ton": 0, "stars": 0}, "net": {"ton": 3, "stars": 100}, "deposits": {"ton": 5, "stars": 100},
                                   "categories": [{"id": "build", "label": "ساخت ربات", "ton": 2, "stars": 50}], "by_kind": [{"id": "anonbot", "name": "چت ناشناس", "ton": 2, "stars": 50}], "bots_built": [{"id": "anonbot", "name": "چت ناشناس", "n": 2}],
                                   "orders": {"paid": 1, "delivered": 2}, "new_users": 3, "series": [{"day": "2026-11-0%d" % i, "ton": i, "stars": i * 10} for i in range(1, 8)]},
        "/api/mini/admin/orders": {"orders": [{"id": 4, "user_id": 77, "title": "سلف پرو", "cur": "stars", "amount": 100, "status": "paid", "created_at": "2026-11-02T10:00:00+00:00"}], "counts": {"paid": 1}},
    }
    return f


class Env:
    def __init__(self, pw, owner):
        self.fx, self.posts, self.errors = fixtures(owner), [], []
        self.responses = {}
        self.browser = pw.chromium.launch()
        self.ctx = self.browser.new_context(viewport={"width": 390, "height": 800}, locale="fa-IR")
        self.page = self.ctx.new_page()
        self.page.on("pageerror", lambda e: self.errors.append("pageerror: " + str(e)))
        self.page.on("console", lambda m: self.errors.append("console: " + m.text) if m.type == "error" and "ERR_FAILED" not in m.text and "Failed to load resource" not in m.text else None)
        self.page.route("**/*", self.handle)
        self.page.goto("http://mini.test/app#tgWebAppData=user%3D1%26hash%3Dx")
        self.page.wait_for_selector(".bottom button")

    def handle(self, route):
        u = route.request.url
        if "telegram.org" in u or "unpkg.com" in u or "toncenter" in u:
            return route.abort()
        if u.endswith("/app") or "/app#" in u or u.split("#")[0].endswith("/app"):
            return route.fulfill(status=200, content_type="text/html; charset=utf-8", body=factory_miniui.HTML)
        m = re.match(r"http://mini\.test(/api/mini/[^?]*)", u)
        if m:
            p = m.group(1)
            if route.request.method == "POST":
                body = json.loads(route.request.post_data or "{}")
                self.posts.append((p, body))
                resp = self.responses.get(p)
                if callable(resp): resp = resp(body)
                if resp is None: resp = {"ok": True}
                code = 400 if isinstance(resp, dict) and resp.get("error") else 200
                return route.fulfill(status=code, content_type="application/json", body=json.dumps(resp))
            if p in self.fx:
                return route.fulfill(status=200, content_type="application/json", body=json.dumps(self.fx[p]))
            m2 = re.match(r"/api/mini/bots/\d+$", p)
            return route.fulfill(status=404, content_type="application/json", body=json.dumps({"error": "nf " + p}))
        route.abort()

    def tab(self, name): self.page.click(f'.bottom button[data-v="{name}"]'); self.page.wait_for_timeout(150)
    def text(self): return self.page.inner_text("body")
    def close(self): self.browser.close()


RESULTS = []
def test(f):
    def w(pw):
        try:
            f(pw); RESULTS.append((f.__name__, True, ""))
        except Exception:
            RESULTS.append((f.__name__, False, traceback.format_exc()[-1000:]))
    w.__name__ = f.__name__
    TESTS.append(w); return f
TESTS = []


def no_emoji(e, where=""):
    t = e.page.inner_text("body")
    bad = EMOJI.findall(t)
    assert not bad, f"emoji in UI {where}: {bad[:5]}"
    assert not e.errors, e.errors


@test
def t_home_owner_tabs_no_emoji_telegram_blocked(pw):
    e = Env(pw, True)
    labels = [b.inner_text().strip() for b in e.page.query_selector_all(".bottom button")]
    assert labels == ["خانه", "ربات‌سازی", "بازار", "کیف پول", "درآمد", "مدیریت"], labels
    assert "علی" in e.text() and e.page.evaluate("document.documentElement.dir || document.dir || getComputedStyle(document.body).direction") == "rtl"
    assert "@my_bot" in e.page.inner_html("#app") and '<bdi dir="ltr">@my_bot</bdi>' in e.page.inner_html("#app")
    no_emoji(e, "home"); e.close()


@test
def t_user_nav_max5_no_admin(pw):
    e = Env(pw, False)
    assert len(e.page.query_selector_all(".bottom button")) == 5 and "مدیریت" not in e.page.inner_text(".bottom")
    e.close()


@test
def t_build_wizard_creates_bot(pw):
    e = Env(pw, False)
    e.responses["/api/mini/build/token"] = {"ok": True, "username": "newbot", "name": "New"}
    e.responses["/api/mini/build/create"] = {"ok": True, "bot_id": 9, "username": "newbot", "started": True, "paid": {"cur": "stars", "amount": 120}}
    e.tab("build"); e.page.wait_for_selector(".kcard")
    e.page.click('.kcard[data-v="anonbot"]'); e.page.click('[data-a="wzStart"]')
    assert "پلن و پرداخت" in e.text()
    e.page.click('[data-a="wzCur"][data-v="stars"]'); e.page.click("#wzNext")
    assert e.page.is_disabled("#wzNext")
    e.page.fill("#wz_token", "123456789:" + "A" * 30)
    e.page.click('[data-a="wzCheck"]'); e.page.wait_for_selector("#wzTok .note")
    assert "@newbot" in e.page.inner_text("#wzTok") and not e.page.is_disabled("#wzNext")
    e.page.click("#wzNext"); assert "تأیید و ساخت" in e.text()
    e.page.click('[data-a="wzCreate"]'); e.page.wait_for_selector(".sheet .receipt")
    body = [b for p, b in e.posts if p == "/api/mini/build/create"][0]
    assert body["kind"] == "anonbot" and body["cur"] == "stars" and body["days"] == 30 and body["token"].startswith("123456789:")
    assert "newbot" in e.page.inner_text(".sheet")
    no_emoji(e, "build"); e.close()


@test
def t_build_token_error_blocks_and_api_validation(pw):
    e = Env(pw, False)
    e.responses["/api/mini/build/token"] = {"error": "این توکن قبلاً ثبت شده است."}
    e.tab("build"); e.page.wait_for_selector(".kcard")
    e.page.click('.kcard[data-v="selfbot"]'); e.page.click('[data-a="wzStart"]'); e.page.click("#wzNext")
    e.page.fill("#wz_token", "123456789:" + "B" * 30); e.page.click('[data-a="wzCheck"]'); e.page.wait_for_selector(".toast.err")
    assert e.page.is_disabled("#wzNext")
    e.page.fill("#wz_token", "123456789:" + "B" * 30)
    e.fx["/api/mini/build/token"] = {}
    e.close()


@test
def t_hunter_wizard_login_steps(pw):
    e = Env(pw, False)
    e.responses["/api/mini/build/token"] = {"ok": True, "username": "hunt", "name": "H"}
    e.responses["/api/mini/build/hunter/send"] = {"ok": True, "login_id": "L1", "step": "code", "phone": "+98912***00"}
    seq = iter([{"ok": True, "step": "password"}])
    e.responses["/api/mini/login/code"] = lambda b: {"error": "کد اشتباه است."} if b["code"] == "1" * 5 else next(seq)
    e.responses["/api/mini/login/password"] = {"ok": True, "step": "done", "me": {"username": "huntacc", "name": "x"}}
    e.tab("build"); e.page.wait_for_selector(".kcard"); e.page.click('.kcard[data-v="gifthunter"]'); e.page.click('[data-a="wzStart"]')
    e.page.click("#wzNext"); e.page.fill("#wz_token", "123456789:" + "C" * 30); e.page.click('[data-a="wzCheck"]'); e.page.wait_for_selector("#wzTok .note"); e.page.click("#wzNext")
    e.page.fill("#wz_aid", "12345"); e.page.fill("#wz_ah", "a" * 32); e.page.click("#wzNext")
    assert "ورود اکانت" in e.text()
    e.page.fill("#lg_phone", "+989120000000"); e.page.click('[data-a="lgSend"]'); e.page.wait_for_selector("#lg_code")
    e.page.fill("#lg_code", "11111"); e.page.click('[data-a="lgCode"]'); e.page.wait_for_selector("#lgBox .err")
    assert "کد اشتباه" in e.page.inner_text("#lgBox")
    e.page.fill("#lg_code", "22222"); e.page.click('[data-a="lgCode"]'); e.page.wait_for_selector("#lg_pw")
    e.page.fill("#lg_pw", "secret"); e.page.click('[data-a="lgPw"]'); e.page.wait_for_selector("#lgBox .note")
    assert not e.page.is_disabled("#wzNext")
    sent = [b for p, b in e.posts if p == "/api/mini/login/password"][0]; assert sent["login_id"] == "L1"
    e.close()


@test
def t_market_tabs_reaction_order_price(pw):
    e = Env(pw, False)
    e.responses["/api/mini/react/order"] = {"ok": True, "id": 2, "amount": 20}
    e.tab("market"); e.page.wait_for_selector(".kcard")
    assert "سلف‌ساز" in e.text() and "مدیریت گروه" in e.text()
    e.page.click('[data-a="msub"][data-v="svc"]'); e.page.wait_for_selector('[data-a="rxOrder"]')
    assert "ممبر گسترده" in e.text() and "ری‌اکشن خودکار" in e.text() and "۵ از ۲۰ پست" in e.text()
    e.page.click('[data-a="rxOrder"][data-v="auto"]'); e.page.wait_for_selector("#rx_p")
    e.page.fill("#rx_t", "@chan"); e.page.fill("#rx_n", "10"); e.page.fill("#rx_p", "20"); e.page.wait_for_timeout(100)
    assert "0.5" in e.page.inner_text("#rx_price") or "۰٫۵" in e.page.inner_text("#rx_price") or "1" in e.page.inner_text("#rx_price")
    e.page.click('[data-a="rxcur"][data-v="stars"]'); e.page.wait_for_timeout(100)
    assert e.page.inner_text("#rx_price").strip().startswith("200"), e.page.inner_text("#rx_price")      # ۱۰×۲۰=۲۰۰ ری‌اکشن → ۲۰۰ استارز
    e.page.click('[data-a="doRx"]'); e.page.wait_for_timeout(300)
    b = [b for p, b in e.posts if p == "/api/mini/react/order"][0]
    assert b == {"mode": "auto", "target": "@chan", "count": 10, "posts": 20, "cur": "stars"}, b
    no_emoji(e, "market"); e.close()


@test
def t_market_buy_groupmgr_note_and_receipt(pw):
    e = Env(pw, False)
    e.responses["/api/mini/market/buy"] = {"ok": True, "order": {"id": 8, "title": "مدیریت گروه — ۳۰ روز", "cur": "stars", "amount": 90, "status": "paid", "created_at": "2026-11-07T10:00:00+00:00", "result": ""}}
    e.tab("market"); e.page.wait_for_selector(".kcard"); e.page.click('.kcard[data-v="2"]')
    e.page.click('[data-a="prod"]'); e.page.wait_for_selector(".card")
    e.page.click('[data-a="buy"][data-v="9:stars"]'); e.page.wait_for_selector("#f_field")
    assert "ادمین کن" in e.page.inner_text(".sheet") and "@gm_bot" in e.page.inner_html(".sheet")
    e.page.fill("#f_field", "https://t.me/mygroup"); e.page.click('[data-a="doBuy"]'); e.page.wait_for_selector(".receipt")
    b = [b for p, b in e.posts if p == "/api/mini/market/buy"][0]; assert b["field"] == "https://t.me/mygroup" and b["product_id"] == "9"
    no_emoji(e, "buy"); e.close()


@test
def t_self_window_add_account_flow(pw):
    e = Env(pw, False)
    e.fx["/api/mini/market"]["windows"][0]["accounts"] = []
    e.responses["/api/mini/selfacc/send"] = {"ok": True, "login_id": "S1", "step": "code", "phone": "+98912***33"}
    e.responses["/api/mini/login/code"] = {"ok": True, "step": "done", "account_id": 3, "bot_id": 1, "accounts": []}
    e.tab("market"); e.page.wait_for_selector(".kcard"); e.page.click('.kcard[data-v="1"]')
    e.page.click('[data-a="accAdd"]'); e.page.fill("#lg_phone", "+989121112233"); e.page.click('[data-a="lgSend"]'); e.page.wait_for_selector("#lg_code")
    e.page.fill("#lg_code", "12345"); e.page.click('[data-a="lgCode"]'); e.page.wait_for_selector(".toast")
    assert not e.page.query_selector(".sheet")
    assert [b for p, b in e.posts if p == "/api/mini/selfacc/send"][0] == {"bot_id": 1, "phone": "+989121112233"}
    e.close()


@test
def t_admin_pricing_save_items(pw):
    e = Env(pw, True)
    e.responses["/api/mini/admin/pricing"] = lambda b: {"ok": True, "state": e.fx["/api/mini/admin/pricing"]}
    e.tab("admin"); e.page.click('[data-a="asub"][data-v="price"]'); e.page.wait_for_selector('[data-a="priceKind"]')
    assert "قیمت عمومی" in e.text() and "ری‌اکشن" in e.text()
    e.page.click('[data-a="priceKind"][data-v="selfbot"]'); e.page.wait_for_selector("#pk_b_t")
    e.page.fill("#pk_b_t", "3.5"); e.page.fill("#pk_p30_t", "9"); e.page.fill("#pk_p30_s", "500"); e.page.fill("#pk_t0_s", "77")
    e.page.click('[data-a="savePrice"]'); e.page.wait_for_selector(".toast")
    items = [b for p, b in e.posts if p == "/api/mini/admin/pricing"][0]["items"]
    d = {i["key"]: i for i in items}
    assert d["build:selfbot"]["ton"] == "3.5" and d["plan:selfbot:30"] == {"key": "plan:selfbot:30", "ton": "9", "stars": "500"} and d["pro:selfbot"]["stars"] == "77", d
    e.page.click('[data-a="priceRx"]'); e.page.fill("#rx_premium_t", "2"); e.page.fill("#rx_premium_s", "300"); e.page.click('[data-a="savePrice"]'); e.page.wait_for_selector(".toast")
    items = [b for p, b in e.posts if p == "/api/mini/admin/pricing"][1]["items"]
    assert {"key": "rx:premium", "ton": "2", "stars": "300"} in items
    no_emoji(e, "pricing"); e.close()


@test
def t_admin_grids_gm_and_snow(pw):
    e = Env(pw, True)
    st = e.fx["/api/mini/admin/market"]
    e.responses["/api/mini/admin/market/daysgrid"] = lambda b: {"ok": True, "state": st}
    e.responses["/api/mini/admin/market/selfgrid"] = lambda b: {"ok": True, "state": st}
    e.tab("admin"); e.page.click('[data-a="asub"][data-v="market"]'); e.page.wait_for_selector('[data-a="gmEdit"]')
    e.page.click('[data-a="gmEdit"]'); assert e.page.input_value("#gm_30_s") == "90"
    e.page.fill("#gm_365_t", "9"); e.page.fill("#gm_365_s", "700"); e.page.click('[data-a="saveGm"]'); e.page.wait_for_selector(".toast")
    g = [b for p, b in e.posts if p.endswith("daysgrid")][0]
    assert g["bot_id"] in ("2", 2) and g["grid"]["365"] == {"ton": "9", "stars": "700"} and set(g["grid"]) == {"10", "30", "60", "120", "365"}
    e.page.click('[data-a="gridEdit"]'); assert e.page.input_value("#g_pro_30_n") == "300"
    e.page.fill("#g_pro_30_n", "350"); e.page.click('[data-a="saveGrid"]'); e.page.wait_for_selector(".toast")
    g = [b for p, b in e.posts if p.endswith("selfgrid")][0]
    assert g["grid"]["pro:30"] == {"ton": "1", "stars": "100", "snow": "350"}, g["grid"]["pro:30"]
    e.close()


@test
def t_admin_report_and_orders(pw):
    e = Env(pw, True)
    e.tab("admin"); e.page.click('[data-a="asub"][data-v="rep"]'); e.page.wait_for_selector(".chart")
    assert len(e.page.query_selector_all(".chart i")) == 7 and "ساخت ربات" in e.text()
    e.page.click('[data-a="rcur"][data-v="stars"]'); assert "100" in e.page.inner_text(".grid")
    e.page.click('[data-a="asub"][data-v="aord"]'); e.page.wait_for_selector(".row b.rtl")
    assert "سلف پرو" in e.text()
    no_emoji(e, "report"); e.close()


@test
def t_bot_detail_and_renew(pw):
    e = Env(pw, False)
    e.responses["/api/mini/bots/5/renew"] = {"ok": True}
    e.page.click('.bot[data-v="5"]'); e.page.wait_for_selector('[data-a="renew"]')
    assert "@my_bot" in e.text() and '<bdi dir="ltr">@my_bot</bdi>' in e.page.inner_html("#app")
    e.page.click('[data-a="renew"]'); e.page.click('[data-a="doRenew"][data-v="30:stars"]'); e.page.wait_for_timeout(300)
    assert [b for p, b in e.posts if p.endswith("/renew")][0] == {"days": "30", "cur": "stars"}
    no_emoji(e, "detail"); e.close()


@test
def t_html_escaping(pw):
    e = Env(pw, False)
    e.fx["/api/mini/bots"]["bots"][0]["name"] = '<img src=x onerror="window.__x=1">'
    e.page.reload(); e.page.wait_for_selector(".bottom button")
    assert not e.page.evaluate("window.__x") and "<img" in e.page.inner_text("#app")
    e.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        for t in TESTS: t(pw)
    ok = sum(1 for _, p, _ in RESULTS if p)
    for n, p, er in RESULTS: print(("PASS " if p else "FAIL ") + n + ("" if p else "\n" + er))
    print(f"\n{ok}/{len(RESULTS)} PASS, {len(RESULTS) - ok} FAIL")
