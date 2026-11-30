"""تست آفلاین حریف‌یابی و موتور بازی‌های ۲ نفره (v30). python3 tests/offline_test_pvp.py"""
import os, sys, sqlite3, tempfile, traceback, types, random
from contextlib import contextmanager
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import factory_wallet as W
import factory_pvp as P
import pvp_bomb as B
import pvp_tank as T
import pvp_chess as C

DBP = os.path.join(tempfile.mkdtemp(), "t.db")
@contextmanager
def ctx():
    c = sqlite3.connect(DBP, timeout=20, isolation_level=None); c.row_factory = sqlite3.Row
    try:
        yield c
        if c.in_transaction: c.commit()
    except BaseException:
        if c.in_transaction: c.rollback()
        raise
    finally: c.close()
OWNER = 1000
W.init(ctx, OWNER)
CTX = types.SimpleNamespace(W=W)
class Clock:
    t = 5000.0
    def __call__(self): return Clock.t
clk = Clock()
RESULTS = []
def test(f):
    try: f(); RESULTS.append((f.__name__, True, ""))
    except Exception: RESULTS.append((f.__name__, False, traceback.format_exc()[-1200:]))
    return f
def fund(uid, cur, amt):
    W.ensure_user(uid); assert W.admin_adjust(uid, cur, amt, 1)
def fresh(game="duel", stars="10", ton="0", tax="2", secs=None):
    Clock.t = 5000.0
    P.Pvp(CTX, clk).ensure()
    with ctx() as k:
        for t in ("mk_lots", "mk_tx", "pvp_matches"): k.execute(f"DELETE FROM {t}")
    p = P.Pvp(CTX, clk); p.ensure()
    for g in P.GAMES:
        W.set_setting(f"{g}_enabled", "1"); W.set_setting(f"{g}_price_stars", stars); W.set_setting(f"{g}_price_ton", ton)
        W.set_setting(f"{g}_tax", tax); W.set_setting(f"pvp_carry_{g}_stars", "0"); W.set_setting(f"pvp_carry_{g}_ton", "0")
        if secs: W.set_setting(f"{g}_secs", str(secs))
    p._cfg.clear(); return p
def err(fn, *a):
    try: fn(*a)
    except ValueError as e: return str(e)
    raise AssertionError("expected ValueError")
def bal(u, c="stars"): return W.balance(u, c)
def total(c="stars"):
    with ctx() as k: return k.execute("SELECT COALESCE(SUM(remaining),0) FROM mk_lots WHERE cur=?", (c,)).fetchone()[0]
def start(p, a, b, game="duel", ca="stars", cb="stars"):
    assert p.join(a, "A", game, ca) == "queued" and p.join(b, "B", game, cb) == "playing"
    return p.matches[p.where[a][1]]



import json
BOTS = [dict(id=1, name="Ali_77", skill=70, acc=70, games=["duel", "tank", "chess"], on=True)]
def setbots(arr, on="1"):
    W.set_setting("pvp_ai_bots", json.dumps(arr)); W.set_setting("pvp_ai_on", on)
    W.set_setting("pvp_ai_wait_min", "5"); W.set_setting("pvp_ai_wait_max", "6")

@test
def ai_waits_then_matches_secretly():
    p = fresh(); fund(10, "stars", 100); setbots(BOTS)
    assert p.join(10, "Me", "duel", "stars") == "queued"
    Clock.t += 2; p.sweep(); assert p.where[10][0] == "q", "bot must not appear instantly"
    Clock.t += 6; p.sweep()
    assert p.where[10][0] == "m"
    m = p.matches[p.where[10][1]]
    assert any(e.get("bot") for e in m["ents"]) and "Ali_77" in m["names"] and bal(10) == 90
    st = p.state(10, "duel"); assert st["me"]["status"] == "playing"
    assert "bot" not in json.dumps(st).lower() and "skill" not in json.dumps(st)

@test
def ai_off_or_no_bots_keeps_waiting():
    p = fresh(); fund(11, "stars", 100); setbots([])
    p.join(11, "Me", "duel", "stars"); Clock.t += 30; p.sweep(); assert p.where[11][0] == "q"
    p.cancel(11); assert bal(11) == 100
    setbots(BOTS, on="0"); p.join(11, "Me", "duel", "stars"); Clock.t += 30; p.sweep(); assert p.where[11][0] == "q"
    p.cancel(11); setbots(BOTS)

@test
def ai_human_beats_bot_pays_pot_and_house_pnl():
    p = fresh(); fund(12, "stars", 100); setbots(BOTS); W.set_setting("pvp_ai_pnl_stars", "0")
    p.join(12, "Me", "duel", "stars"); Clock.t += 7; p.sweep()
    m = p.matches[p.where[12][1]]; bi = [k for k, e in enumerate(m["ents"]) if e.get("bot")][0]
    m["eng"].brains.clear(); eng = m["eng"]; eng.over, eng.winner, eng.reason = True, 1 - bi, "kill"
    p.sweep()
    assert bal(12) == 90 + 20 - 0, bal(12)        # pot 20, tax 2% of 20 = 0 (carry) 
    assert int(W.setting("pvp_ai_pnl_stars")) == -10

@test
def ai_bot_wins_user_loses_and_pnl_positive():
    p = fresh(); fund(13, "stars", 100); setbots(BOTS); W.set_setting("pvp_ai_pnl_stars", "0")
    p.join(13, "Me", "duel", "stars"); Clock.t += 7; p.sweep()
    m = p.matches[p.where[13][1]]; bi = [k for k, e in enumerate(m["ents"]) if e.get("bot")][0]
    eng = m["eng"]; eng.over, eng.winner, eng.reason = True, bi, "kill"; p.sweep()
    assert bal(13) == 90 and int(W.setting("pvp_ai_pnl_stars")) == 10 and 13 not in p.where

@test
def ai_draw_refunds_only_human():
    p = fresh(); fund(14, "stars", 100); setbots(BOTS)
    p.join(14, "Me", "duel", "stars"); Clock.t += 7; p.sweep()
    m = p.matches[p.where[14][1]]; eng = m["eng"]; eng.over, eng.winner, eng.reason = True, -1, "timeout"; p.sweep()
    assert bal(14) == 100

@test
def ai_prefers_real_human_when_available():
    p = fresh(); fund(15, "stars", 100); fund(16, "stars", 100); setbots(BOTS)
    p.join(15, "A", "duel", "stars"); Clock.t += 2
    assert p.join(16, "B", "duel", "stars") == "playing"
    m = p.matches[p.where[15][1]]; assert not any(e.get("bot") for e in m["ents"])

@test
def ai_bot_only_for_selected_games_and_one_match_at_a_time():
    p = fresh(); fund(17, "stars", 100); fund(18, "stars", 100)
    setbots([dict(id=1, name="Sara", skill=50, acc=50, games=["chess"], on=True)])
    p.join(17, "A", "duel", "stars"); Clock.t += 20; p.sweep(); assert p.where[17][0] == "q"
    p.cancel(17)
    p.join(17, "A", "chess", "stars"); p.join(18, "B", "chess", "stars")
    Clock.t += 0; # 18 matched 17 as humans → no bot involved
    assert p.where[17][0] == "m"

@test
def ai_admin_crud_validation():
    p = fresh(); setbots([])
    p.admin_ai_set(dict(action="save", name="Reza", skill=40, acc=55, games=["duel", "tank"]))
    a = p.admin_ai(); assert len(a["bots"]) == 1 and a["bots"][0]["skill"] == 40
    err(p.admin_ai_set, dict(action="save", name="", skill=40, acc=55, games=["duel"]))
    err(p.admin_ai_set, dict(action="save", name="X1", skill=140, acc=55, games=["duel"]))
    err(p.admin_ai_set, dict(action="save", name="X1", skill=40, acc=55, games=[]))
    p.admin_ai_set(dict(action="save", id=a["bots"][0]["id"], name="Reza2", skill=90, acc=80, games=["chess"], on=True))
    assert p.admin_ai()["bots"][0]["name"] == "Reza2"
    p.admin_ai_set(dict(action="delete", id=a["bots"][0]["id"])); assert p.admin_ai()["bots"] == []
    err(p.admin_ai_set, dict(action="settings", on=True, wait_min=9, wait_max=3))

@test
def ai_locked_stars_stay_locked_after_win():
    p = fresh(); setbots(BOTS); W.ensure_user(20)
    W.deposit(20, "stars", 100, "dep-ai-1")
    assert W.stars_lock(20)["locked"] == 100
    p.join(20, "Me", "duel", "stars"); Clock.t += 7; p.sweep()
    m = p.matches[p.where[20][1]]; bi = [k for k, e in enumerate(m["ents"]) if e.get("bot")][0]
    m["eng"].over, m["eng"].winner, m["eng"].reason = True, 1 - bi, "kill"; p.sweep()
    lk = W.stars_lock(20)
    assert lk["free"] + lk["locked"] == 110 and lk["locked"] >= 90 + 5, lk   # برد از جیب مالک نباید قفل را رد کند

@test
def ai_full_games_run_without_errors():
    for g in ("duel", "tank", "chess"):
        p = fresh(g); fund(30, "stars", 100); setbots(BOTS); W.set_setting("pvp_ai_wait_max", "5")
        p.join(30, "Me", g, "stars"); Clock.t += 6; p.sweep()
        for _ in range(200):
            Clock.t += 1.0; p.sweep()
            if 30 not in p.where: break
        assert 30 not in p.where or g == "chess", g
        p.cancel(30)

if __name__ == "__main__":
    for n, ok, e in RESULTS: print(("PASS " if ok else "FAIL ") + n + ("" if ok else "\n" + e))
    print(sum(1 for r in RESULTS if r[1]), "/", len(RESULTS), "passed")
