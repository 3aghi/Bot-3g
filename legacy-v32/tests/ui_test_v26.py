"""تست رابط v26: تم روز/شب، برگشت شناور/بستن، جدول مدیریت گروه. python3 tests/ui_test_v26.py"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ui_test_v24 import *
import ui_test_v24 as U
from ui_smoke_v25 import mk


def theme(e): return e.page.evaluate("document.documentElement.getAttribute('data-theme')")
def bg(e): return e.page.evaluate("getComputedStyle(document.body).backgroundColor")


@test
def v_theme_toggle_and_persist(pw):
    e = Env(pw, True)
    t0 = theme(e); assert t0 in ("dark", "light"), t0
    e.page.click("#themeBtn"); t1 = theme(e); assert t1 != t0
    # روشن = پس‌زمینهٔ سفید/روشن
    if t1 == "light":
        r, g, b = [int(x) for x in bg(e).replace("rgb(", "").replace(")", "").split(",")[:3]]; assert r > 200 and g > 200 and b > 200, bg(e)
    e.page.click("#themeBtn"); assert theme(e) == t0
    # روز را انتخاب کن و صفحه را دوباره باز کن ← ماندگار
    if t0 == "dark": e.page.click("#themeBtn")
    assert theme(e) == "light"
    e.page.reload(); e.page.wait_for_selector(".bottom button"); assert theme(e) == "light"
    r, g, b = [int(x) for x in bg(e).replace("rgb(", "").replace(")", "").split(",")[:3]]; assert r > 200
    assert not e.errors, e.errors; e.close()


@test
def v_theme_follows_telegram_scheme(pw):
    e = Env(pw, False)
    e.page.evaluate("localStorage.removeItem('sbf_theme')")
    e.page.evaluate("window.tg={colorScheme:'light',onEvent(){},setHeaderColor(){},setBackgroundColor(){}};tg=window.tg;initTheme()")
    assert theme(e) == "light"
    e.page.evaluate("tg.colorScheme='dark';initTheme()"); assert theme(e) == "dark"
    assert not e.errors, e.errors; e.close()


@test
def v_back_and_close_buttons(pw):
    e = mk(pw)
    # صفحهٔ اصلی: بدون برگشت، دکمهٔ بستن
    assert e.page.is_hidden("#backBtn") and e.page.is_visible("#closeBtn")
    e.tab("build"); e.page.wait_for_selector('[data-a="kind"]')
    assert e.page.is_visible("#backBtn") and e.page.is_hidden("#closeBtn")   # تب غیر خانه: برگشت به خانه
    e.page.click('[data-a="kind"][data-v="anonbot"]'); e.page.wait_for_timeout(150)
    e.page.evaluate("window.scrollTo(0,600)")           # حتی با اسکرول، شناور و در دسترس است
    box = e.page.locator("#backBtn").bounding_box(); assert box and 0 <= box["y"] < 800
    e.page.click("#backBtn"); e.page.wait_for_selector('[data-a="kind"]'); assert e.page.evaluate("!S.kind")
    e.page.click("#backBtn"); e.page.wait_for_timeout(150); assert e.page.evaluate("S.tab") == "home"
    assert e.page.is_hidden("#backBtn") and e.page.is_visible("#closeBtn")
    # برگه (sheet) باز است ← برگشت فقط برگه را می‌بندد
    e.page.click('[data-a="dep"]'); e.page.wait_for_selector(".sheet"); assert e.page.is_visible("#backBtn")
    e.page.click("#backBtn"); e.page.wait_for_timeout(150); assert e.page.locator(".sheet").count() == 0 and e.page.evaluate("S.tab") == "home"
    assert not e.errors, e.errors; e.close()


@test
def v_native_back_button_sync(pw):
    e = Env(pw, True)
    e.page.evaluate("window.__bb=[];tg={BackButton:{show(){__bb.push('s')},hide(){__bb.push('h')},onClick(){}},close(){window.__closed=1},ready(){}};window.Telegram={WebApp:tg}")
    e.tab("market"); e.page.wait_for_timeout(200)
    assert e.page.evaluate("__bb.slice(-1)[0]") == "s"
    e.page.click("#backBtn"); e.page.wait_for_timeout(200); assert e.page.evaluate("__bb.slice(-1)[0]") == "h"
    e.page.click("#closeBtn"); assert e.page.evaluate("window.__closed") == 1
    assert not e.errors, e.errors; e.close()


@test
def v_gm_price_sheet_opens(pw):
    e = Env(pw, True)
    e.tab("admin"); e.page.click('[data-a="asub"][data-v="market"]'); e.page.wait_for_selector('[data-a="gmEdit"]')
    e.page.click('[data-a="gmEdit"]'); e.page.wait_for_selector("#gm_30_t")
    t = e.text(); assert "خودکار" in t and "بعد از تأیید تو" not in t
    assert not e.errors, e.errors; e.close()


@test
def v_coupon_in_wizard_and_admin(pw):
    e = mk(pw)
    e.responses["/api/mini/build/quote"] = lambda b: {"ok": True, "quote": {"coupon": {"code": "SAGHI50", "pct": 50}}}
    e.tab("build"); e.page.wait_for_selector('[data-a="kind"]')
    e.page.click('[data-a="kind"][data-v="anonbot"]'); e.page.wait_for_timeout(150)
    e.page.click('[data-a="wzStart"]'); e.page.wait_for_timeout(200)
    assert e.page.locator("#wz_coupon").count() == 1
    e.page.click('[data-a="wzCur"][data-v="stars"]'); e.page.wait_for_timeout(100)
    before = e.text(); assert "70" in before
    e.page.fill("#wz_coupon", "saghi50"); e.page.click('[data-a="wzCoupon"]'); e.page.wait_for_timeout(300)
    t = e.text(); assert "50٪" in t.replace("٪", "٪") or "۵۰٪" in t, t[:500]
    assert "35" in t and e.page.locator("#wz_coupon").count() == 0, t           # ۷۰ ← ۳۵
    e.page.click('[data-a="wzCouponClear"]'); e.page.wait_for_timeout(100); assert e.page.locator("#wz_coupon").count() == 1
    # ساخت با کد: کد در درخواست می‌رود
    e.page.fill("#wz_coupon", "saghi50"); e.page.click('[data-a="wzCoupon"]'); e.page.wait_for_timeout(300)
    assert e.page.evaluate("S.wz.cpct") == 50 and e.page.evaluate("S.wz.coupon") == "SAGHI50"
    # مدیر: بخش کدها در قیمت‌گذاری
    e.fx["/api/mini/admin/coupons"] = {"coupons": [{"code": "OLD", "pct": 10, "max_uses": 5, "used": 1, "expires_at": "", "active": 1}]}
    e.responses["/api/mini/admin/coupon"] = lambda b: {"ok": True, "coupons": [{"code": b["code"], "pct": int(b["pct"]), "max_uses": 0, "used": 0, "expires_at": "", "active": 1}]}
    e.tab("admin"); e.page.click('[data-a="asub"][data-v="price"]'); e.page.wait_for_selector("#cp_code")
    assert "OLD" in e.text()
    e.page.fill("#cp_code", "NEW20"); e.page.fill("#cp_pct", "20"); e.page.click('[data-a="cpSave"]'); e.page.wait_for_timeout(300)
    assert "NEW20" in e.text()
    assert not e.errors, e.errors; e.close()


def _fun(phase="betting", **k):
    import time
    now = time.time()
    d = dict(enabled=True, phase=phase, now=now * 1000, round=7, hash="ab"*32, bet_end=now * 1000 + 4000, fly_start=now * 1000, next_at=now * 1000 + 4000, mult=1.0,
             bets=[{"name": "Ali", "amount": 50, "cash": None, "status": "open", "profit": 0, "me": False}], bettors=1, my=None, coins=300,
             history=[1.2, 15.5, 3.1], max_bet=1000)
    d.update(k); return d


SYS = {"queue_on": True, "link_on": True, "link_tax": 3, "link_min": {"stars": "10", "ton": "0.100"}}


def _lobby(**on):
    g = lambda t, en, **p: dict(title=t, enabled=en, prices=p or {"stars": "10", "ton": "0.100"}, tax=2, secs=150, waiting=0)
    return {"games": {"duel": g("دوئل بمب", on.get("duel", True)), "tank": g("نبرد تانک", on.get("tank", True)), "chess": g("شطرنج", on.get("chess", True))}, "busy": None, "sys": SYS, "gate": {"ok": True, "channels": [], "tag": "", "tag_ok": True}}


def _pv(game, status="idle", **k):
    d = dict(game=game, title="x", enabled=True, prices={"stars": "10", "ton": "0.100"}, tax=2, secs=150, waiting=0, now=0, sys=SYS, bal={"stars": 500, "ton": 2500000000}, me={"status": status})
    d.update(k); return d


@test
def v_fun_hub_lobby_and_crash_next_bet(pw):
    e = mk(pw)
    e.fx["/api/mini/fun/state"] = _fun(); e.fx["/api/mini/pvp/lobby"] = _lobby()
    e.page.evaluate("S.fun=null;S.pvl=null;render()"); e.page.wait_for_selector(".funcard", timeout=4000)
    e.page.click('.funcard [data-a="tab"]'); e.page.wait_for_selector('[data-a="game"][data-v="crash"]')
    for g in ("duel", "tank", "chess"): assert e.page.locator('[data-a="game"][data-v="%s"]' % g).count() == 1, g
    no_emoji(e, "hub")
    e.fx["/api/mini/pvp/tank/state"] = _pv("tank")
    e.page.click('[data-a="game"][data-v="tank"]'); e.page.wait_for_selector('[data-a="pvJoin"][data-v="stars"]'); e.page.wait_for_selector('[data-a="pvJoin"][data-v="ton"]')
    assert "تانک" in e.text() and "ربات" in e.text(); no_emoji(e, "lobby")
    e.responses["/api/mini/pvp/tank/join"] = lambda b: {"ok": True, "status": "queued", "state": _pv("tank", "queued", me={"status": "queued", "cur": b["cur"], "waited": 0})}
    e.page.click('[data-a="pvJoin"][data-v="ton"]'); e.fx["/api/mini/pvp/tank/state"] = _pv("tank", "queued", me={"status": "queued", "cur": "ton", "waited": 0})
    e.page.wait_for_selector('[data-a="pvCancel"]')
    e.responses["/api/mini/pvp/tank/cancel"] = lambda b: {"ok": True, "state": _pv("tank")}
    e.page.click('[data-a="pvCancel"]'); e.fx["/api/mini/pvp/tank/state"] = _pv("tank"); e.page.wait_for_selector('[data-a="pvJoin"]')
    e.page.click("#backBtn"); e.page.wait_for_selector('[data-a="game"][data-v="crash"]')
    e.page.click('[data-a="game"][data-v="crash"]'); e.page.wait_for_selector("#fm")
    e.fx["/api/mini/fun/state"] = _fun(phase="flying", my={"amount": 50, "cash": None, "auto": None})
    e.page.wait_for_selector("#fnext", timeout=4000)                                  # وسط راند: شرط راند بعد
    e.responses["/api/mini/fun/next"] = lambda b: {"ok": True, "state": _fun(phase="flying", my={"amount": 50, "cash": None, "auto": None}, next={"amount": int(b["amount"]), "auto": None})}
    e.page.fill("#fun_namt", "80"); e.page.click('[data-a="funNext"]'); e.page.wait_for_selector('[data-a="funNextX"]')
    assert any(p == "/api/mini/fun/next" and b.get("amount") == "80" for p, b in e.posts)
    no_emoji(e, "crash")
    e.page.evaluate("S.tab='home';stopAllFun();render()")
    assert not e.errors, e.errors; e.close()


@test
def v_gate_link_make_wait_and_invite(pw):
    e = mk(pw)
    gate = {"ok": False, "tag": "@mr3gi", "tag_ok": False, "channels": [{"ref": "@ch1", "url": "https://t.me/ch1", "joined": False}]}
    lob = _lobby(); lob["gate"] = gate
    e.fx["/api/mini/fun/state"] = _fun(); e.fx["/api/mini/pvp/lobby"] = lob
    e.page.evaluate("S.fun=null;S.pvl=null;S.tab='fun';render()"); e.page.wait_for_selector('[data-a="gateCheck"]', timeout=4000)
    assert "@mr3gi" in e.text() and e.page.locator('[data-a="gateOpen"]').count() == 1; no_emoji(e, "gate")
    lob2 = _lobby(); e.fx["/api/mini/pvp/lobby"] = lob2
    e.page.click('[data-a="gateCheck"]'); e.page.wait_for_selector('[data-a="game"][data-v="duel"]', timeout=4000)
    assert e.page.locator(".cover").count() == 3 and "بمب گیم 3aghi" in e.text() and "تانک گیم 3aghi" in e.text() and "شطرنج گیم 3aghi" in e.text(); no_emoji(e, "covers")
    e.fx["/api/mini/pvp/duel/state"] = _pv("duel")
    e.page.click('[data-a="game"][data-v="duel"]'); e.page.wait_for_selector('[data-a="lkMake"]')
    e.responses["/api/mini/pvp/duel/link"] = lambda b: {"ok": True, "state": _pv("duel", "link", me={"status": "link", "game": "duel", "code": "AbC123xy", "cur": b["cur"], "stake": b["amount"], "left": 3000, "tax": 3})}
    e.page.click('[data-a="lkCur"][data-v="ton"]'); e.page.fill("#lk_amt", "0.5"); e.page.click('[data-a="lkMake"]')
    e.fx["/api/mini/pvp/duel/state"] = _pv("duel", "link", me={"status": "link", "game": "duel", "code": "AbC123xy", "cur": "ton", "stake": "0.5", "left": 3000, "tax": 3})
    e.page.wait_for_selector('[data-a="lkShare"]', timeout=4000)
    assert any(p.endswith("/duel/link") and b.get("cur") == "ton" and b.get("amount") == "0.5" for p, b in e.posts)
    assert "ch_AbC123xy" in e.text() or e.page.evaluate("document.querySelector('.codebox')&&document.querySelector('.codebox').textContent").find("ch_AbC123xy") >= 0
    no_emoji(e, "link wait")
    e.page.evaluate("S.me.mother_username='mybot';S.game=null;S.tab='fun';S.chal={code:'AbC123xy',found:true,info:{game:'tank',title:'t',cur:'stars',stake:'25',creator:'Ali',tax:3,prize:'48'},gate:{ok:true},bal:{stars:500,ton:0}};S.game='chal';render()")
    e.page.wait_for_selector('[data-a="chalJoin"]'); assert "Ali" in e.text() and "۴۸" in e.text(); no_emoji(e, "invite")
    assert not e.errors, e.errors; e.close()


@test
def v_fun_admin_own_tab(pw):
    e = mk(pw)
    e.fx["/api/mini/fun/state"] = _fun(enabled=False, phase="off"); e.fx["/api/mini/pvp/lobby"] = _lobby(duel=False, tank=False, chess=False)
    e.page.evaluate("S.fun=null;S.pvl=null;render()"); e.page.wait_for_timeout(500)
    assert e.page.locator(".funcard").count() == 0
    row = lambda t, en: dict(title=t, enabled=en, price_stars="10", price_ton="0.1", tax="2", secs="150", secs_label="حداکثر زمان", matches=3, decided=2, burned=1, tax_total={"stars": "1", "ton": "0.000"}, waiting=0, playing=0)
    sysd = {"queue_on": True, "link_on": True, "link_tax": "3", "link_min_stars": "10", "link_min_ton": "0.1", "links_open": 0}
    gate = {"channels": "@ch1", "tag": "@mr3gi", "errors": {}}
    e.fx["/api/mini/admin/pvp"] = {"games": {"duel": row("د", False), "tank": row("ت", False), "chess": row("ش", False)}, "sys": sysd, "gate": gate}
    seen = []
    e.responses["/api/mini/admin/pvp"] = lambda b: (seen.append(b), {"games": {"duel": row("د", True), "tank": row("ت", False), "chess": row("ش", False)}, "sys": sysd, "gate": gate})[1]
    e.fx["/api/mini/admin/fun"] = dict(enabled=False, players=4, circulation=1200, grant=300, max_bet=1000)
    e.tab("admin"); e.page.wait_for_timeout(300)
    assert e.page.locator("#pa_tank_ps").count() == 0                              # تنظیمات سرگرمی دیگر در تب برداشت‌ها نیست
    e.page.click('[data-a="asub"][data-v="fun"]'); e.page.wait_for_selector("#pa_tank_ps")
    for g in ("duel", "tank", "chess"): assert e.page.locator("#pa_%s_pt" % g).count() == 1
    e.page.fill("#pa_duel_ps", "25"); e.page.fill("#pa_duel_pt", "0.2"); e.page.fill("#pa_duel_tax", "5"); e.page.click('[data-a="pvAdm"][data-v="duel:set"]'); e.page.wait_for_timeout(300)
    assert seen and seen[0]["game"] == "duel" and seen[0]["price_stars"] == "25" and seen[0]["price_ton"] == "0.2" and seen[0]["tax"] == "5", seen
    e.page.click('[data-a="pvAdm"][data-v="duel:toggle"]'); e.page.wait_for_timeout(300); assert seen[-1]["on"] is False
    e.page.click('[data-a="pvSys"][data-v="toggle_queue"]'); e.page.wait_for_timeout(300); assert seen[-1]["game"] == "sys" and seen[-1]["action"] == "toggle_queue" and seen[-1]["on"] is False
    e.page.fill("#ps_tax", "7"); e.page.fill("#ps_ms", "30"); e.page.click('[data-a="pvSys"][data-v="set"]'); e.page.wait_for_timeout(300)
    assert seen[-1]["link_tax"] == "7" and seen[-1]["link_min_stars"] == "30"
    e.page.fill("#pg_ch", "@a\n@b"); e.page.fill("#pg_tag", "@x"); e.page.click('[data-a="pvGate"]'); e.page.wait_for_timeout(300)
    assert seen[-1]["game"] == "gate" and seen[-1]["tag"] == "@x" and "@b" in seen[-1]["channels"]
    no_emoji(e, "admin fun")
    assert not e.errors, e.errors; e.close()


if __name__ == "__main__":
    mine = [t for t in U.TESTS if t.__name__.startswith("v_")]
    with sync_playwright() as pw:
        for t in mine: t(pw)
    ok = sum(1 for n, p, _ in U.RESULTS if p)
    for n, p, er in U.RESULTS: print(("PASS " if p else "FAIL ") + n + ("" if p else "\n" + er))
    print(f"\n{ok}/{len(U.RESULTS)} PASS")
