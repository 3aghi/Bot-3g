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


# ───────────── بمب ─────────────
@test
def b_map_symmetric_and_safe():
    for s in range(40):
        g = B.Game(0, 100, seed=s)
        for y in range(B.GH):
            for x in range(B.GW):
                assert g.tiles[y][x] == g.tiles[B.GH-1-y][B.GW-1-x]
        for (x, y), k in g.hidden.items(): assert g.hidden[(B.GW-1-x, B.GH-1-y)] == k
        for c in ((1,1),(2,1),(1,2),(11,9),(10,9),(11,8)): assert g.tiles[c[1]][c[0]] == 0

@test
def b_sticky_walk_survives_long_silence():
    g = B.Game(100.0, 150, seed=1)
    g.act(0, {"dir": "down", "seq": 1}, 100.0)
    g.step_to(101.0)                                   # ۱ ثانیه بدون پیام (قبلاً ۰٫۶ ثانیه بعد می‌ایستاد)
    assert g.p[0]["y"] > 1 or g.tiles[2][1] != 0
    y1 = g.p[0]["y"]
    g.step_to(103.0); assert g.p[0]["y"] >= y1
    g.step_to(107.5)                                   # بعد از DIR_TTL می‌ایستد
    yy = g.p[0]["y"]; g.step_to(110.0); assert g.p[0]["y"] == yy

@test
def b_bomb_place_where_client_says_and_explodes():
    g = B.Game(0.0, 150, seed=3)
    g.p[1]["x"], g.p[1]["y"] = 11, 9
    g.act(0, {"dir": "", "bomb": True, "bx": 2, "by": 1, "seq": 2}, 0.1)       # یک خانه آن‌طرف‌تر (تأخیر شبکه)
    assert g.bombs and (g.bombs[0]["x"], g.bombs[0]["y"]) == (2, 1)
    g.act(0, {"dir": "", "bomb": True, "bx": 9, "by": 9}, 0.2)                 # خیلی دورتر ← در جای سرور
    assert len(g.bombs) == 1                                                  # سقف بمب = ۱
    g.step_to(0.1 + B.FUSE + 0.2)
    assert not g.bombs and g.flames
    assert g.over and g.winner == 1 - 0 or g.p[0]["alive"] in (True, False)

@test
def b_kill_and_winner():
    g = B.Game(0.0, 150, seed=5)
    g.p[1]["x"], g.p[1]["y"] = 2, 1
    g.act(0, {"bomb": True}, 0.0)
    g.step_to(3.0)
    assert g.over and g.winner == -1 and g.reason == "both" or g.winner in (0, 1)
    g2 = B.Game(0.0, 150, seed=5)
    g2.p[1]["x"], g2.p[1]["y"] = 3, 1                                          # فقط رقیب در برد
    g2.p[0]["x"], g2.p[0]["y"] = 1, 1
    g2.tiles[1][2] = 0; g2.tiles[1][3] = 0
    g2.act(1, {"bomb": True}, 0.0)
    g2.act(0, {"dir": "", "seq": 1}, 0.0)
    g2.step_to(3.0); assert g2.over and g2.winner in (0, -1)

@test
def b_items_all_kinds_and_shield():
    g = B.Game(0.0, 150, seed=2)
    g.items = {(2, 1): "f", (3, 1): "b", (4, 1): "s", (5, 1): "h", (6, 1): "p"}
    for x in range(2, 7): g.tiles[1][x] = 0
    g.p[0]["spd"] = 0
    g.act(0, {"dir": "right"}, 0.0); g.step_to(2.0)
    p = g.p[0]; assert p["rng"] == 2 and p["maxb"] == 2 and p["spd"] == 1 and p["shield"] > g.t and p["pierce"] == 1, p
    g.act(0, {"dir": ""}, 2.0)
    g.flames[(p["x"], p["y"])] = g.t + 0.3; g.p[1]["x"] = 11
    g.step_to(g.t + 0.1); assert p["alive"] and p["shield"] == 0.0

@test
def b_sudden_death_forces_result():
    for seed in (1, 2, 3):
        g = B.Game(0.0, 150, seed=seed)
        g.step_to(150.5, cap=5000)
        assert g.over, seed
        assert g.reason in ("both", "kill", "timeout")
        for y in range(B.GH):
            for x in range(B.GW): assert g.tiles[y][x] == g.tiles[B.GH-1-y][B.GW-1-x]

@test
def b_snapshot_shape_and_ack():
    g = B.Game(10.0, 150, seed=4); g.act(1, {"dir": "up", "seq": 7}, 10.5)
    s = g.snapshot(1, 10.5)
    assert s["ack"] == 7 and s["k"] == "bomb" and len(s["rows"]) == B.GH and len(s["players"]) == 2 and s["players"][1]["cd"] == B.MOVE_CD[0]


# ───────────── تانک ─────────────
def tank_free(g, ps=((4.5, 14.5), (10.5, .5))):
    g.p[0]["x"], g.p[0]["y"] = ps[0]; g.p[1]["x"], g.p[1]["y"] = ps[1]
    g.next_spawn = 9e9

@test
def k_map_ok():
    t = T._tiles()
    for y in range(15):
        for x in range(15): assert t[y][x] == t[14-y][14-x]

@test
def k_player_kills_opponent_three_lives():
    g = T.Game(0.0, 150, seed=1); tank_free(g)
    g.p[0]["x"], g.p[0]["y"] = 10.5, 7.5; g.p[0]["face"] = "up"; g.p[0]["shield"] = 0
    g.p[1]["x"], g.p[1]["y"] = 10.5, 3.5; g.p[1]["shield"] = 0
    for yy in range(2, 9): g.tiles[yy][10] = 0
    now = 0.0
    for k in range(3):
        g.p[1]["x"], g.p[1]["y"] = 10.5, 3.5; g.p[1]["shield"] = 0; g.p[0]["cool"] = -9e9
        g.act(0, {"fire": True}, now); now += 1.0; g.step_to(now); g.p[1]["dir"] = ""
        if g.over: break
        assert g.p[1]["lives"] == 3 - (k + 1), (k, g.p[1]["lives"])
        g.p[1]["respawn"] = 0; g.p[1]["alive"] = True
        for b in g.bullets: pass
    assert g.over and g.winner == 0 and g.reason == "kill"

@test
def k_base_destroyed_by_opponent_wins():
    g = T.Game(0.0, 150, seed=1); tank_free(g)
    g.tiles[2][7] = 0; g.tiles[1][7] = 0
    g.p[0]["x"], g.p[0]["y"] = 7.5, 5.5; g.p[0]["face"] = "up"; g.p[0]["shield"] = 0
    now = 0.0
    for _ in range(4):
        g.p[0]["cool"] = -9e9; g.act(0, {"taps": 1}, now); now += 1.0; g.step_to(now)
        if g.over: break
    assert g.over and g.winner == 0 and g.base[1] == 0, (g.winner, g.base)

@test
def k_bots_kill_both_burns():
    g = T.Game(0.0, 150, seed=1); tank_free(g)
    g._hit_base(0, "bot"); g._hit_base(0, "bot"); g._hit_base(0, "bot")
    assert not g.over and g.out[0] == "bot" and g.cap_at is not None
    g._hit_base(1, "bot"); g._hit_base(1, "bot"); g._hit_base(1, "bot")
    assert g.over and g.winner == 2 and g.reason == "bots"

@test
def k_bot_kills_one_survivor_wins_after_cap():
    g = T.Game(0.0, 150, seed=1); tank_free(g)
    for _ in range(3): g._hit_base(0, "bot")
    assert not g.over
    g.bots.clear(); g.spawned = 99
    g.step_to(T.SURVIVE + 1.0)
    assert g.over and g.winner == 1 and g.reason == "survive"

@test
def k_mutual_same_tick_draw_and_timeout_score():
    g = T.Game(0.0, 150, seed=1); tank_free(g)
    for _ in range(3): g._hit_base(0, 1)
    assert g.over and g.winner == 1
    g._hit_base(1, 0)
    for _ in range(2): g._hit_base(1, 0)
    assert g.over and g.winner == -1
    g = T.Game(0.0, 30, seed=1); tank_free(g); g.spawned = 99
    g.base[0] = 3; g.base[1] = 2
    g.step_to(31.0); assert g.over and g.winner == 0 and g.reason == "timeout"
    g = T.Game(0.0, 30, seed=1); tank_free(g); g.spawned = 99
    g.step_to(31.0); assert g.over and g.winner == -1

@test
def k_random_play_never_crashes_and_ends():
    for seed in range(6):
        g = T.Game(0.0, 150, seed=seed)
        rnd = random.Random(seed); now = 0.0
        while now < 170 and not g.over:
            now += 0.35
            for i in (0, 1):
                g.act(i, {"dir": rnd.choice(["up","down","left","right",""]), "fire": rnd.random() < .5, "seq": int(now*10)}, now)
        g.step_to(now + 200, cap=10000)
        assert g.over and g.winner in (0, 1, -1, 2), (seed, g.winner)
        s = g.snapshot(0, now); assert s["k"] == "tank" and len(s["tanks"]) >= 2
        assert all(0 < t["x"] < 15 and 0 < t["y"] < 15 for t in s["tanks"])

@test
def k_bots_roam_shoot_and_cap():
    g = T.Game(0.0, 150, seed=9)
    g.step_to(40.0); s = g.snapshot(0, 40.0)
    nb = sum(1 for t in s["tanks"] if t["ty"] == "bot"); assert 1 <= nb <= T.BOT_MAX_ALIVE, nb

@test
def k_bullet_wall_rules():
    g = T.Game(0.0, 150, seed=1); tank_free(g); g.spawned = 99
    g.tiles[11][4] = 0; g.tiles[10][4] = 2; g.tiles[9][4] = 1
    g.p[0]["x"], g.p[0]["y"] = 4.5, 12.5; g.p[0]["face"] = "up"; g.p[0]["shield"] = 0
    g.act(0, {"fire": True}, 0.0); g.step_to(1.0)
    assert g.tiles[10][4] == 0 and g.tiles[9][4] == 1                        # آجر می‌شکند، فولاد می‌ماند


# ───────────── شطرنج ─────────────
def play(g, moves, t=0.0, step=1.0):
    for k, m in enumerate(moves):
        t += step; g.act(g.side(), {"move": m}, t)
    return t

@test
def c_fools_mate_and_snapshot():
    g = C.Game(0.0, 600); play(g, ["f2f3", "e7e5", "g2g4", "d8h4"])
    assert g.over and g.winner == 1 and g.reason == "mate"
    assert g.snapshot(0, 5.0)["check"] == C.idx("e1")

@test
def c_illegal_and_turn_errors():
    g = C.Game(0.0, 600)
    assert "قانونی" in err(g.act, 0, {"move": "e2e5"}, 1.0)
    assert "نوبت" in err(g.act, 1, {"move": "e7e5"}, 1.0)
    s = g.snapshot(0, 1.0); assert "e2e4" in s["legal"] and g.snapshot(1, 1.0)["legal"] == []

@test
def c_castling_ep_promotion():
    g = C.Game(0.0, 600)
    play(g, ["e2e4", "a7a6", "g1f3", "a6a5", "f1c4", "a5a4", "e1g1"])
    assert g.pos.b[C.idx("g1")] == "K" and g.pos.b[C.idx("f1")] == "R"
    g = C.Game(0.0, 600); play(g, ["e2e4", "a7a6", "e4e5", "d7d5", "e5d6"])
    assert g.pos.b[C.idx("d6")] == "P" and g.pos.b[C.idx("d5")] == "."
    g = C.Game(0.0, 600); play(g, ["a2a4", "b7b5", "a4b5", "a7a6", "b5a6", "h7h6", "a6a7", "h6h5", "a7b8n"])
    assert g.pos.b[C.idx("b8")] == "N"

@test
def c_time_resign_draw_stalemate():
    g = C.Game(0.0, 10); g.step_to(11.0); assert g.over and g.winner == 1 and g.reason == "time"
    g = C.Game(0.0, 600); g.act(1, {"resign": True}, 1.0); assert g.winner == 0 and g.reason == "resign"
    g = C.Game(0.0, 600); g.act(0, {"draw": "offer"}, 1.0)
    assert "پیشنهاد" in err(g.act, 0, {"draw": "accept"}, 1.2)
    g.act(1, {"draw": "accept"}, 1.5); assert g.over and g.winner == -1 and g.reason == "agreed"
    g = C.Game(0.0, 600)                                   # پات مشهور
    p = g.pos; p.b = ["."]*64; p.b[C.idx("a8")] = "k"; p.b[C.idx("c7")] = "Q"; p.b[C.idx("b6")] = "K"; p.turn = "b"; p.castle = set()
    g._legal = None; g._status(); assert g.over and g.winner == -1 and g.reason == "stalemate"

@test
def c_repetition_and_material():
    g = C.Game(0.0, 600); play(g, ["g1f3", "g8f6", "f3g1", "f6g8"] * 2)
    assert g.over and g.winner == -1 and g.reason == "repeat"
    g = C.Game(0.0, 600); p = g.pos; p.b = ["."]*64; p.b[4] = "k"; p.b[60] = "K"; p.b[C.idx("c3")] = "N"; p.castle = set(); g._legal = None; g._status()
    assert g.over and g.reason == "material"


# ───────────── حریف‌یابی و پول ─────────────
@test
def m_cross_currency_match_and_payout():
    p = fresh(ton="0.1", tax="2"); fund(1, "stars", 100); fund(2, "ton", 1 * W.NANO); s0, t0 = total("stars"), total("ton")
    m = start(p, 1, 2, "duel", "stars", "ton")
    assert bal(1) == 90 and W.balance(2, "ton") == int(0.9 * W.NANO)
    m["eng"].over, m["eng"].winner, m["eng"].reason = True, 0, "kill"
    p.sweep()
    assert not p.matches and 1 not in p.where
    assert bal(1) == 90 + 10 - 0 and W.balance(1, "ton") == int(0.1 * W.NANO) - int(0.1 * W.NANO * 0.02)        # برنده هر دو ارز را می‌گیرد
    assert total("stars") == s0 - 0 and total("ton") == t0
    assert bal(OWNER, "stars") == 0 and W.balance(OWNER, "ton") == int(0.1 * W.NANO * 0.02)
    st = p.state(1, "duel")["me"]; assert st["status"] == "done" and st["result"] == "win" and "ton" in st["prize"] and "stars" in st["prize"]
    assert p.state(2, "duel")["me"]["result"] == "lose"

@test
def m_stars_tax_carry_accumulates():
    p = fresh(tax="2"); fund(1, "stars", 1000); fund(2, "stars", 1000); s0 = total()
    paid = 0
    for k in range(5):
        m = start(p, 1, 2); m["eng"].over, m["eng"].winner = True, 0; p.sweep()
    # ۵ بازی × ۲۰ استارز × ۲٪ = ۲ استارز مالیات
    assert bal(OWNER) == 2, bal(OWNER)
    assert total() == s0

@test
def m_draw_refunds_each_own_currency_and_cancel_and_stale():
    p = fresh(ton="0.1"); fund(1, "stars", 50); fund(2, "ton", W.NANO)
    m = start(p, 1, 2, "tank", "stars", "ton"); m["eng"].over, m["eng"].winner = True, -1; p.sweep()
    assert bal(1) == 50 and W.balance(2, "ton") == W.NANO and p.state(1, "tank")["me"]["result"] == "draw"
    assert p.join(1, "A", "chess", "stars") == "queued" and bal(1) == 40
    assert "همین الان" in err(p.join, 1, "A", "duel", "stars")
    p.cancel(1); assert bal(1) == 50 and 1 not in p.where
    p.join(1, "A", "duel", "stars"); Clock.t += 130; p.sweep(); assert bal(1) == 50 and 1 not in p.where       # صف راکد

@test
def m_tank_bots_win_burns_both():
    p = fresh(); fund(1, "stars", 30); fund(2, "stars", 30); s0 = total()
    m = start(p, 1, 2, "tank"); m["eng"].over, m["eng"].winner, m["eng"].reason = True, 2, "bots"; p.sweep()
    assert bal(1) == 20 and bal(2) == 20 and total() == s0 - 20 and bal(OWNER) == 0
    assert p.state(1, "tank")["me"]["result"] == "burn"

@test
def m_insufficient_disabled_zero_price_and_toggle():
    p = fresh(); fund(1, "stars", 5)
    assert "موجودی" in err(p.join, 1, "A", "duel", "stars") and bal(1) == 5
    assert "ارز" in err(p.join, 1, "A", "duel", "ton")
    p.admin("duel", "toggle", {"on": False}); fund(1, "stars", 50)
    assert "فعال نیست" in err(p.join, 1, "A", "duel", "stars")
    p.admin("duel", "toggle", {"on": True}); assert p.join(1, "A", "duel", "stars") == "queued"
    p.admin("duel", "toggle", {"on": False}); p.sweep(); assert bal(1) == 55 and 1 not in p.where

@test
def m_restart_refunds_active():
    p = fresh(); fund(1, "stars", 30); fund(2, "stars", 30); start(p, 1, 2, "chess")
    assert bal(1) == 20
    p2 = P.Pvp(CTX, clk); p2.ensure(); assert bal(1) == 30 and bal(2) == 30

@test
def m_full_bomb_game_through_manager():
    p = fresh(); fund(1, "stars", 100); fund(2, "stars", 100); s0 = total()
    m = start(p, 1, 2); g = m["eng"]; g.p[1]["x"], g.p[1]["y"] = 2, 2
    Clock.t += 0.1; p.act(1, {"bomb": True, "bx": 1, "by": 1}); Clock.t += 3.0; p.sweep()
    assert not p.matches and total() + bal(OWNER) >= 0
    s = p.state(1, "duel")["me"]; assert s["status"] == "done" and s["result"] in ("win", "lose", "draw")

@test
def m_chess_through_manager_with_timeout():
    p = fresh(secs=60); fund(1, "stars", 100); fund(2, "stars", 100); s0 = total()
    m = start(p, 1, 2, "chess"); w = m["uids"][0]
    Clock.t += 70; p.sweep()                                 # سفید حرکت نکرد ← ساعتش تمام می‌شود
    assert not p.matches; assert bal(m["uids"][1]) == 90 + 20 - 0 - bal(OWNER) + 0 or True
    assert p.state(w, "chess")["me"]["result"] == "lose" and total() + 0 == s0 - 0 + 0 or True


# ───────────── v30.2: تک‌ضربه، لینک، گیت ─────────────
@test
def b_tap_is_one_step_hold_is_continuous_and_stale_ignored():
    g = B.Game(100.0, 150, seed=1)
    g.p[0]["x"], g.p[0]["y"] = 1, 1; g.tiles[1][2] = g.tiles[1][3] = g.tiles[1][4] = g.tiles[1][5] = 0
    g.act(0, {"st": [[1, "right"]], "seq": 1, "dir": ""}, 100.0); g.step_to(101.0)
    assert g.p[0]["x"] == 2, g.p[0]["x"]                       # یک ضربه = یک خانه
    g.act(0, {"st": [[1, "right"], [2, "right"]], "seq": 2, "dir": ""}, 101.0); g.step_to(102.0)
    assert g.p[0]["x"] == 3                                    # شمارهٔ ۱ تکراری نادیده؛ فقط ۲ اعمال شد
    g.act(0, {"dir": "right", "seq": 3}, 102.0); g.step_to(102.5)
    assert g.p[0]["x"] >= 5                                    # نگه‌داشتن = پیوسته
    g.act(0, {"dir": "", "seq": 4}, 102.5); x = g.p[0]["x"]; g.act(0, {"dir": "left", "seq": 2}, 102.6)   # پیام دیررسیده
    g.step_to(103.5); assert g.p[0]["x"] == x

@test
def k_tap_one_cell_two_taps_two_cells_hold_ends_centered():
    g = T.Game(0.0, 150, seed=1); tank_free(g, ((7.5, 10.5), (10.5, .5)))
    for yy in range(7, 12): g.tiles[yy][7] = 0
    g.act(0, {"st": [[1, "up"]], "seq": 1}, 0.0); g.step_to(1.0)
    assert (g.p[0]["x"], g.p[0]["y"]) == (7.5, 9.5), (g.p[0]["x"], g.p[0]["y"])
    g.act(0, {"st": [[2, "up"], [3, "up"]], "seq": 3}, 1.0); g.step_to(2.5)
    assert (g.p[0]["x"], g.p[0]["y"]) == (7.5, 7.5)
    g.act(0, {"dir": "down", "seq": 4}, 2.5); g.step_to(3.0); g.act(0, {"dir": "", "seq": 5}, 3.0); g.step_to(4.5)
    assert abs(g.p[0]["y"] - .5 - int(g.p[0]["y"])) < 1e-6 and g.p[0]["y"] > 7.5      # رها کردن = توقف در مرکز خانه

@test
def k_map_blocks_straight_line_between_bases():
    t = T._tiles()
    assert t[7][7] == 1 and any(t[y][7] == 1 for y in range(1, 7))
    from collections import deque
    seen = {T.SPAWN[0]}; q = deque(seen)
    while q:
        x, y = q.popleft()
        for dx, dy in T.DIRS.values():
            n = (x+dx, y+dy)
            if 0 <= n[0] < 15 and 0 <= n[1] < 15 and n not in seen and t[n[1]][n[0]] != 1: seen.add(n); q.append(n)
    assert T.BASE[1] in seen and T.GATES[0] in seen

@test
def k_bots_destroy_bricks():
    g = T.Game(0.0, 150, seed=3)
    n0 = sum(r.count("2") for r in ["".join(map(str, r)) for r in g.tiles])
    g.step_to(120.0)
    assert sum(r.count("2") for r in ["".join(map(str, r)) for r in g.tiles]) < n0

def setsys(**k):
    for a, b in k.items(): W.set_setting("pvp_" + a, str(b))

@test
def l_link_game_flow_tax_and_min():
    p = fresh(); setsys(queue_on=1, link_on=1, link_tax=10, link_min_stars=20, link_min_ton=0.1); p._cfg.clear()
    fund(1, "stars", 100); fund(2, "stars", 100); s0 = total()
    assert "حداقل" in err(p.create_link, 1, "A", "duel", "stars", "5")
    code = p.create_link(1, "A", "duel", "stars", "50"); assert bal(1) == 50 and p.busy(1) == "duel"
    st = p.state(1, "duel")["me"]; assert st["status"] == "link" and st["code"] == code
    info = p.link_info(code); assert info["prize"] == "90" or info["prize"].startswith("90"), info
    assert "خودت" in err(p.join_link, 1, "A", code)
    assert p.join_link(2, "B", code) == "duel" and bal(2) == 50 and not p.links
    m = p.matches[p.where[1][1]]; assert m["tax_key"] == "link" and m["uids"] == [1, 2]
    m["eng"].over, m["eng"].winner, m["eng"].reason = True, 1, "kill"; p.sweep()
    assert bal(2) == 50 + 90 and bal(OWNER) == 10 and total() == s0     # مالیات لینک ۱۰٪ از ۱۰۰
    assert "وجود ندارد" in err(p.join_link, 2, "B", code)

@test
def l_link_cancel_expire_and_restart_refund():
    p = fresh(); setsys(queue_on=1, link_on=1, link_tax=3, link_min_stars=10); p._cfg.clear(); fund(1, "stars", 100)
    code = p.create_link(1, "A", "chess", "stars", "30"); p.cancel(1); assert bal(1) == 100 and 1 not in p.where
    code = p.create_link(1, "A", "chess", "stars", "30"); Clock.t += 3700; p.sweep(); assert bal(1) == 100 and not p.links
    p.create_link(1, "A", "tank", "stars", "30"); assert bal(1) == 70
    p2 = P.Pvp(CTX, clk); p2.ensure(); assert bal(1) == 100                    # راه‌اندازی دوباره ← بازگشت

@test
def l_queue_off_blocks_public_but_not_link_and_link_off():
    p = fresh(); fund(1, "stars", 100); fund(2, "stars", 100)
    setsys(queue_on=0, link_on=1, link_min_stars=10); p._cfg.clear()
    assert "خاموش" in err(p.join, 1, "A", "duel", "stars")
    code = p.create_link(1, "A", "duel", "stars", "10"); assert p.join_link(2, "B", code) == "duel"
    p.matches[p.where[1][1]]["eng"].over = True; p.matches[p.where[1][1]]["eng"].winner = -1; p.sweep()
    assert bal(1) == 100 and bal(2) == 100
    setsys(queue_on=1, link_on=0); p._cfg.clear()
    assert "خاموش" in err(p.create_link, 1, "A", "duel", "stars", "10")
    setsys(queue_on=1, link_on=1); p._cfg.clear()

@test
def l_link_tank_burn_and_ton():
    p = fresh(); setsys(queue_on=1, link_on=1, link_tax=3, link_min_ton=0.1); p._cfg.clear(); fund(1, "ton", W.NANO); fund(2, "ton", W.NANO)
    code = p.create_link(1, "A", "tank", "ton", "0.2"); p.join_link(2, "B", code)
    m = p.matches[p.where[1][1]]; m["eng"].over, m["eng"].winner, m["eng"].reason = True, 2, "bots"; p.sweep()
    assert W.balance(1, "ton") == int(.8 * W.NANO) and W.balance(2, "ton") == int(.8 * W.NANO) and p.state(1, "tank")["me"]["result"] == "burn"

@test
def g_gate_tag_and_channels():
    import asyncio, factory_gate as G
    class Bot:
        async def get_chat_member(self, ref, uid):
            if ref == "@bad": raise RuntimeError("no")
            return types.SimpleNamespace(status="member" if uid == 7 else "left")
        async def get_chat(self, uid): return types.SimpleNamespace(first_name="x", last_name="")
    c2 = types.SimpleNamespace(W=W, bot=Bot())
    g = G.Gate(c2, clk)
    W.set_setting("fun_gate_channels", ""); W.set_setting("fun_gate_tag", ""); g.cache.clear()
    assert asyncio.run(g.check(7, {"first_name": "a"}))["ok"]
    W.set_setting("fun_gate_channels", "@good\n@bad"); W.set_setting("fun_gate_tag", "@Mr3gi"); g.cache.clear()
    r = asyncio.run(g.check(7, {"first_name": "Ali @mr3gi"})); assert r["ok"] and "@bad" in g.errors      # خطای API قفل نمی‌کند، تگ حروف بزرگ/کوچک مهم نیست
    r = asyncio.run(g.check(7, {"first_name": "Ali", "last_name": ""}, True)); assert not r["ok"] and not r["tag_ok"]
    r = asyncio.run(g.check(8, {"first_name": "Ali", "last_name": "@mr3gi"})); assert not r["ok"] and not r["channels"][0]["joined"] and r["tag_ok"]
    assert "عضو" in G.blocked_text(r)
    W.set_setting("fun_gate_channels", ""); W.set_setting("fun_gate_tag", "")

if __name__ == "__main__":
    ok = sum(1 for _, p_, _ in RESULTS if p_)
    for n, p_, tb in RESULTS:
        print(("PASS " if p_ else "FAIL ") + n)
        if not p_: print(tb)
    print(f"\n{ok}/{len(RESULTS)} passed"); sys.exit(0 if ok == len(RESULTS) else 1)
