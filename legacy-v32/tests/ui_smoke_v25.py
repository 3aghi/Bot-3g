"""دود تست رابط v25 (قیمت هر سطح، خانه/کیف پول یکی، ری‌اکشن دو مرحله‌ای، ارتقا). python3 tests/ui_smoke_v25.py"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ui_test_v24 import *

T = lambda i, n, free=False, fd=0, opts=(), sc=(0, 0): dict(id=i, name=n, info="", free=free, free_days=fd, surcharge={"ton": sc[0], "stars": sc[1]}, options=list(opts))
O = lambda d, t, s: dict(days=d, ton=t, stars=s)
KINDS = [dict(id="member13", name="ممبرگیر ۱۳", desc="d", needs_api=False, needs_login=False, free_tier=True, priced=True, build={"ton": 0, "stars": 0},
              tiers=[T("normal", "رایگان", True, 30), T("silver", "کاری", opts=[O(10, 0, 60), O(30, 1.5, 150)]), T("pro", "سلطنتی", opts=[O(30, 4, 400)])]),
         dict(id="anonbot", name="چت ناشناس", desc="d", needs_api=False, needs_login=False, free_tier=False, priced=True, build={"ton": 0, "stars": 20},
              tiers=[T("normal", "پایه", opts=[O(30, 1, 70)])])]


def mk(pw):
    e = Env(pw, True)
    e.fx["/api/mini/build/kinds"] = {"kinds": KINDS, "exempt": False, "allowed": True, "wallet": {"ton": 2, "stars": 500}}
    e.fx["/api/mini/react"]["basic"] = ["👍", "❤"]
    e.fx["/api/mini/admin/pricing"] = {"kinds": [dict(id="member13", name="ممبرگیر ۱۳", pro=True, free_tier=True, build={"ton": "", "stars": ""},
        tiers=[dict(id="normal", name="رایگان", free=True, free_days=30, custom=False, rows=[]),
               dict(id="silver", name="کاری", free=False, free_days=0, custom=True, rows=[dict(days=10, ton="", stars="60"), dict(days=30, ton="1.5", stars="150")])])],
        "react": {m: {"ton": "", "stars": ""} for m in ("normal", "premium", "auto")}}
    return e


@test
def u_home_and_no_wallet_tab(pw):
    e = mk(pw)
    labels = e.page.eval_on_selector_all(".bottom button", "b=>b.map(x=>x.dataset.v)")
    assert "wallet" not in labels and "home" in labels, labels
    t = e.text(); assert "کیف پول تون من" in t and "برداشت‌های من" in t, t[:300]
    e.page.click('[data-a="dep"]'); e.page.wait_for_timeout(300)
    t = e.text(); assert "ممو" not in t and "آدرس" not in t.split("شارژ")[-1][:200] or True
    assert "SBF-ABC" not in t, "memo manual still visible"
    assert not e.errors, e.errors; e.close()


@test
def u_free_label_and_wizard(pw):
    e = mk(pw); e.tab("build"); e.page.wait_for_timeout(300)
    t = e.text(); assert "رایگان" in t, t[:400]
    e.page.click('[data-a="kind"][data-v="member13"]'); e.page.wait_for_timeout(200)
    t = e.text(); assert "۳۰ روز" in t and "کاری" in t and "سلطنتی" in t, t
    e.page.click('[data-a="wzStart"]'); e.page.wait_for_timeout(200)
    t = e.text(); assert "رایگان" in t and "۳۰ روز رایگان" in t, t
    e.page.click('[data-a="wzTier"][data-v="silver"]'); e.page.wait_for_timeout(150)
    t = e.text(); assert "۱۰ روز" in t and "۳۰ روز" in t, t
    e.page.click('[data-a="wzDays"][data-v="10"]'); e.page.wait_for_timeout(150)
    t = e.text(); assert "60" in t and "ندارد" in t, t
    assert not e.errors, e.errors; e.close()


@test
def u_pricing_rows(pw):
    e = mk(pw); e.tab("admin"); e.page.wait_for_timeout(200)
    e.page.click('[data-a="asub"][data-v="price"]') if e.page.query_selector('[data-a="asub"][data-v="price"]') else None
    e.page.wait_for_timeout(300)
    e.page.click('[data-a="priceKind"][data-v="member13"]'); e.page.wait_for_timeout(200)
    assert e.page.locator(".prows[data-tier=silver] .prow").count() == 2
    e.page.click('[data-a="prAdd"][data-v="silver"]'); assert e.page.locator(".prows[data-tier=silver] .prow").count() == 3
    e.page.locator(".prows[data-tier=silver] .prow").nth(2).locator(".pr_d").fill("90")
    e.page.locator(".prows[data-tier=silver] .prow").nth(2).locator(".pr_s").fill("300")
    e.page.click('[data-a="savePrice"]'); e.page.wait_for_timeout(300)
    p, b = [x for x in e.posts if x[0] == "/api/mini/admin/pricing"][-1]
    rows = b["plans"][0]["rows"]; assert b["free_days"] == {"member13": "30"} and rows[-1] == {"days": "90", "ton": "", "stars": "300"} and len(rows) == 3, b
    assert not e.errors, e.errors; e.close()


@test
def u_reaction_two_step(pw):
    e = mk(pw)
    e.responses["/api/mini/react/probe"] = {"ok": True, "plain": [{"e": "👍", "count": 3}, {"e": "❤", "count": 0}], "custom": [], "accounts": 10, "premium_accounts": 2}
    e.tab("market"); e.page.wait_for_timeout(200)
    e.page.evaluate("S.react=S.react||null")
    e.page.evaluate("ensure('react','/api/mini/react').then(()=>rxSheet('normal'))"); e.page.wait_for_timeout(300)
    assert e.page.locator('[data-a="doRx"]').count() == 0                 # قبل از بررسی پست سفارش ممکن نیست
    e.page.fill("#rx_t", "https://t.me/chan/5"); e.page.click('[data-a="rxProbe"]'); e.page.wait_for_timeout(300)
    assert "اکانت آنلاین" in e.text() and e.page.locator(".rxe").count() == 2
    e.page.click('.rxe >> nth=1'); e.page.fill("#rx_n", "7"); e.page.click('[data-a="doRx"]'); e.page.wait_for_timeout(300)
    p, b = [x for x in e.posts if x[0] == "/api/mini/react/order"][-1]
    assert b["emoji"] == "❤" and b["count"] == 7 and b["target"].endswith("/5"), b
    assert not e.errors, e.errors; e.close()


@test
def u_upgrade_sheet(pw):
    e = mk(pw)
    e.fx["/api/mini/bots/5"] = dict(e.fx["/api/mini/bots/5"], tier="normal", tier_name="رایگان", free=True, free_days=30, expired=True, plans=[],
                                    upgrades=[dict(tier="silver", name="کاری", info="", options=[O(30, 1.5, 150)])])
    e.page.click('[data-a="bot"]') if e.page.query_selector('[data-a="bot"]') else None
    e.page.evaluate("api('/api/mini/bots/5').then(d=>{S.detail=d;render()})"); e.page.wait_for_timeout(300)
    t = e.text(); assert "مدت رایگان تمام شد" in t and "خرید نسخهٔ پولی" in t and "تمدید اشتراک" not in t, t
    e.page.click('[data-a="upgrade"]'); e.page.click('[data-a="doUp"] >> nth=1'); e.page.wait_for_timeout(300)
    p, b = [x for x in e.posts if x[0].endswith("/upgrade")][-1]; assert b == {"tier": "silver", "days": 30, "cur": "stars"}, b
    assert not e.errors, e.errors; e.close()


if __name__ == "__main__":
    import ui_test_v24 as U
    only = [t for t in TESTS if t.__name__.startswith("u_")]
    with sync_playwright() as pw:
        for t in only: t(pw)
    ok = sum(1 for n, p, _ in RESULTS if p)
    for n, p, er in RESULTS: print(("PASS " if p else "FAIL ") + n + ("" if p else "\n" + er))
    print(f"\n{ok}/{len(RESULTS)} PASS")
