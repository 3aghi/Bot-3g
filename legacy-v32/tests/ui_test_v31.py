"""تست رابط v31: دریافت API ID/HASH. python3 tests/ui_test_v31.py"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ui_test_v24 import *
import ui_test_v24 as U
from ui_smoke_v25 import KINDS
from ui_test_v26 import mk, _fun, _lobby


@test
def v_apicreds_flow(pw):
    e = Env(pw, False)
    e.fx["/api/mini/build/kinds"] = {"kinds": KINDS, "exempt": False, "allowed": True, "wallet": {"ton": 2, "stars": 500}}
    e.responses["/api/mini/apicreds/send"] = lambda b: {"error": "شماره نامعتبر است."} if b["phone"] == "bad" else {"ok": True}
    e.responses["/api/mini/apicreds/verify"] = lambda b: {"error": "کد اشتباه است."} if b["code"] == "nope" else {"ok": True, "api_id": 1234567, "api_hash": "0123456789abcdef0123456789abcdef", "created": True}
    e.tab("build"); e.page.wait_for_timeout(200)
    e.page.click('[data-a="acOpen"]'); e.page.wait_for_selector("#ac_phone")
    e.page.fill("#ac_phone", "bad"); e.page.click('[data-a="acSend"]'); e.page.wait_for_timeout(300)
    assert e.page.query_selector("#ac_phone"), "stays on phone step after error"
    e.page.fill("#ac_phone", "+989121234567"); e.page.click('[data-a="acSend"]'); e.page.wait_for_selector("#ac_code")
    assert e.posts[-1] == ("/api/mini/apicreds/send", {"phone": "+989121234567"}), e.posts[-1]
    e.page.fill("#ac_code", "nope"); e.page.click('[data-a="acVerify"]'); e.page.wait_for_timeout(300)
    assert e.page.query_selector("#ac_code")
    e.page.fill("#ac_code", "aB3x9Q"); e.page.click('[data-a="acVerify"]'); e.page.wait_for_selector('[data-a="acCopy"]')
    assert e.posts[-1][1] == {"code": "aB3x9Q"}
    t = e.text(); assert "1234567" in t and "0123456789abcdef0123456789abcdef" in t
    no_emoji(e, "apicreds")
    assert not e.errors, e.errors; e.close()


@test
def v_ai_admin_panel(pw):
    e = mk(pw)
    e.fx["/api/mini/fun/state"] = _fun(enabled=False, phase="off"); e.fx["/api/mini/pvp/lobby"] = _lobby(duel=False, tank=False, chess=False)
    row = lambda t: dict(title=t, enabled=True, price_stars="10", price_ton="0.1", tax="2", secs="150", secs_label="x", matches=0, decided=0, burned=0, tax_total={"stars": "0", "ton": "0"}, waiting=0, playing=0)
    e.fx["/api/mini/admin/pvp"] = {"games": {"duel": row("د"), "tank": row("ت"), "chess": row("ش")}, "sys": {"queue_on": True, "link_on": True, "link_tax": "3", "link_min_stars": "10", "link_min_ton": "0.1", "links_open": 0}, "gate": {"channels": "", "tag": "", "errors": {}}}
    ai = {"on": True, "wait_min": "5", "wait_max": "14", "pnl": {"stars": "0", "ton": "0"}, "pnl_raw": {"stars": 12, "ton": 0}, "games": {"duel": "دوئل بمب", "tank": "نبرد تانک", "chess": "شطرنج"},
          "bots": [{"id": 1, "name": "Ali_77", "skill": 70, "acc": 60, "games": ["duel", "chess"], "on": True, "busy": False}]}
    e.fx["/api/mini/admin/pvp/ai"] = ai
    seen = []
    e.responses["/api/mini/admin/pvp/ai"] = lambda b: (seen.append(b), ai)[1]
    e.fx["/api/mini/admin/fun"] = dict(enabled=False, players=0, circulation=0, grant=300, max_bet=1000)
    e.tab("admin"); e.page.wait_for_timeout(300)
    e.page.click('[data-a="asub"][data-v="fun"]'); e.page.wait_for_selector("#ai_1_n")
    assert e.page.input_value("#ai_1_s") == "70" and e.page.is_checked("#ai_1_duel") and not e.page.is_checked("#ai_1_tank")
    e.page.fill("#ai_new_n", "Sara_k"); e.page.fill("#ai_new_s", "40"); e.page.fill("#ai_new_a", "55"); e.page.uncheck("#ai_new_chess")
    e.page.click('[data-a="aiSave"][data-v="new"]'); e.page.wait_for_timeout(300)
    b = seen[-1]; assert b["action"] == "save" and b["name"] == "Sara_k" and b["skill"] == "40" and b["acc"] == "55" and sorted(b["games"]) == ["duel", "tank"], b
    e.page.fill("#ai_wmin", "3"); e.page.fill("#ai_wmax", "9"); e.page.click('[data-a="aiSet"]:not([data-v])'); e.page.wait_for_timeout(300)
    assert seen[-1]["action"] == "settings" and seen[-1]["wait_min"] == "3" and seen[-1]["on"] is True
    e.page.click('[data-a="aiDel"][data-v="1"]'); e.page.wait_for_timeout(300); assert seen[-1] == {"action": "delete", "id": 1}
    no_emoji(e, "ai panel")
    assert not e.errors, e.errors; e.close()


if __name__ == "__main__":
    mine = [t for t in U.TESTS if t.__name__.startswith(("v_apicreds", "v_ai_"))]
    with sync_playwright() as pw:
        for t in mine: t(pw)
    for n, p, er in U.RESULTS: print(("PASS " if p else "FAIL ") + n + ("" if p else "\n" + er))
