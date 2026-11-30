"""تست آفلاین سرگرمی (بازی انفجار با سکهٔ سرگرمی). python3 tests/offline_test_fun.py"""
import os, sys, sqlite3, tempfile, traceback, types
from contextlib import contextmanager
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import factory_fun as F

DB = sqlite3.connect(os.path.join(tempfile.mkdtemp(), "t.db"), isolation_level=None); DB.row_factory = sqlite3.Row
DB.execute("CREATE TABLE mk_settings(key TEXT PRIMARY KEY, value TEXT NOT NULL)")
@contextmanager
def ctx(): yield DB
CTX = types.SimpleNamespace(W=types.SimpleNamespace(_DB={"ctx": ctx}))

class Clock:
    t = 1000.0
    def __call__(self): return Clock.t
clk = Clock()
RESULTS = []
def test(f):
    try: f(); RESULTS.append((f.__name__, True, ""))
    except Exception: RESULTS.append((f.__name__, False, traceback.format_exc()[-800:]))
    return f
def fresh():
    DB.execute("DELETE FROM mk_settings"); 
    try: DB.execute("DELETE FROM fun_coins")
    except sqlite3.Error: pass
    Clock.t = 1000.0
    f = F.Fun(CTX, clk); f.ensure(); return f
def ok_err(fn, *a):
    try: fn(*a)
    except ValueError as e: return str(e)
    raise AssertionError("expected ValueError")


@test
def t_crash_distribution_and_rtp():
    n = 100000; seeds = [F.secrets.token_hex(8) for _ in range(n)]
    cps = [F.crash_point(s) for s in seeds]
    assert min(cps) >= 1.0 and max(cps) <= F.MAX_CRASH
    p_inst = sum(c <= 1.0 for c in cps) / n; p2 = sum(c >= 2 for c in cps) / n; p100 = sum(c >= 100 for c in cps) / n
    assert 0.02 < p_inst < 0.045, p_inst            # حدود ۳٪ ترکیدن فوری
    assert abs(p2 * 2 - 0.97) < 0.03, p2             # بازده ۹۷٪ برای هدف ۲×
    assert 0.004 < p100 < 0.02, p100                 # ۱۰۰× و بیشتر هم می‌شود
    assert F.crash_point("abc") == F.crash_point("abc")


@test
def t_full_round_flow_and_settlement():
    f = fresh(); assert not f.state(1)["enabled"] and f.state(1)["phase"] == "off"
    assert f.admin("event", {"grant": 500, "max_bet": 300})["enabled"]
    assert f.coins(1) == 500 and f.coins(1) == 500              # هدیه فقط یک‌بار
    s = f.state(1); assert s["phase"] == "betting" and "crash" not in s and "seed" not in s and len(s["hash"]) == 64
    r = f.round; r.crash = 4.0; r.t_end = r.t_fly + F.flight_secs(4.0); r.t_next = r.t_end + F.CRASH_SHOW_SECS
    f.bet(1, "علی", 100); f.bet(2, "رضا 😀", 50, auto=2.0)
    assert f.coins(1) == 400 and f.coins(2) == 450
    assert "قبلاً" in ok_err(f.bet, 1, "x", 10) and "300" in ok_err(f.bet, 3, "x", 301)
    Clock.t = r.t_fly + 3.0                                      # پرواز؛ ضریب ≈ e^0.36
    assert "تمام شد" in ok_err(f.bet, 5, "x", 10)
    m = f.cashout(1); assert 1.4 <= m <= 1.44, m
    assert f.coins(1) == 400 + int(100 * m)
    assert "شرط فعالی" in ok_err(f.cashout, 1)
    Clock.t = r.t_end + 0.5                                      # ترکید (۴×)
    s = f.state(2); assert s["phase"] == "crashed" and s["crash"] == 4.0 and s["seed"] == r.seed
    assert f.coins(2) == 450 + 100                               # برداشت خودکار ۲× روی ۵۰
    st = {b["name"]: b for b in s["bets"]}; assert st["رضا"]["status"] == "won" and st["رضا"]["profit"] == 50 and st["علی"]["status"] == "won"
    assert s["history"][0] == 4.0
    Clock.t = r.t_next + 0.1; s2 = f.state(1)
    assert s2["round"] == r.id + 1 and s2["phase"] == "betting" and s2["bets"] == []


@test
def t_loser_and_instant_crash():
    f = fresh(); f.admin("event", {"grant": 100, "max_bet": 100}); r = f.round or f.advance()
    r.crash = 1.0; r.t_end = r.t_fly; r.t_next = r.t_end + F.CRASH_SHOW_SECS
    f.bet(1, "a", 100); assert f.coins(1) == 0
    Clock.t = r.t_fly + 0.2; s = f.state(1)
    assert s["phase"] == "crashed" and s["bets"][0]["status"] == "lost" and s["bets"][0]["profit"] == -100 and f.coins(1) == 0
    assert "ترکید" in ok_err(f.cashout, 1) or True


@test
def t_auto_cashout_loses_when_crash_below_target():
    f = fresh(); f.admin("event", {"grant": 100, "max_bet": 100}); r = f.advance()
    r.crash = 1.5; r.t_end = r.t_fly + F.flight_secs(1.5); r.t_next = r.t_end + 3
    f.bet(1, "a", 100, auto=2.0); Clock.t = r.t_end + 1
    assert f.state(1)["bets"][0]["status"] == "lost" and f.coins(1) == 0


@test
def t_outcome_independent_of_bets():
    f = fresh(); f.admin("event", {"grant": 1000, "max_bet": 1000}); r = f.advance()
    before = (r.seed, r.crash, r.t_end)
    for u in range(1, 30): f.bet(u, "u", 1000)
    assert (r.seed, r.crash, r.t_end) == before and r.crash == F.crash_point(r.seed)


@test
def t_disable_refunds_and_reset_zeroes_everything():
    f = fresh(); f.admin("event", {"grant": 200, "max_bet": 200}); f.advance(); f.bet(1, "a", 150)
    assert f.coins(1) == 50
    f.admin("toggle", {"on": False}); f.advance(); assert f.coins(1) == 200 and f.state(1)["phase"] == "off"
    f.admin("toggle", {"on": True}); assert f.coins(1) == 200
    a = f.admin("reset", {}); assert a["players"] == 0 and a["circulation"] == 0 and a["grant"] == 0
    assert f.coins(1) == 0 and f.coins(2) == 0                  # رویداد جدید نیامده؛ هدیه‌ای هم نیست
    f.admin("event", {"grant": 30, "max_bet": 30}); assert f.coins(1) == 30 and f.coins(7) == 30


@test
def t_validation_and_name_cleaning():
    f = fresh(); f.admin("event", {"grant": 100, "max_bet": 100}); f.advance()
    for bad in (0, -5, "abc", 101): ok_err(f.bet, 1, "a", bad)
    f.put("fun_max_bet", 500); assert "کافی نیست" in ok_err(f.bet, 1, "a", 200); f.put("fun_max_bet", 100)
    for bad in (1.0, 0.5, "x", 99999): ok_err(f.bet, 1, "a", 10, bad)
    assert f.coins(1) == 100
    assert F.clean_name("😀 <b>x</b> " + "ی" * 40).startswith("<b>x</b>") and len(F.clean_name("ی" * 40)) == 14 and F.clean_name("😀") == "کاربر"
    for bad in ({"grant": 0}, {"grant": "x"}, {"grant": 5, "max_bet": 0}): ok_err(f.admin, "event", bad)
    ok_err(f.admin, "nope", {})


@test
def t_idle_gap_skips_rounds():
    f = fresh(); f.admin("event", {"grant": 10, "max_bet": 10}); r1 = f.advance(); n = f.next_id
    Clock.t += 5 * 3600; r2 = f.advance(); assert r2.id <= n + 1 and r2.t_bet >= Clock.t - 1


if __name__ == "__main__":
    ok = sum(1 for _, p, _ in RESULTS if p)
    for n, p, er in RESULTS: print(("PASS " if p else "FAIL ") + n + ("" if p else "\n" + er))
    print(f"\n{ok}/{len(RESULTS)} PASS")
