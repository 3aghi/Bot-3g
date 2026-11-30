"""موتور «نبرد تانک» — ۲ بازیکن حریف هم + تانک‌های ربات (v30).

قوانین
• هر بازیکن یک تانک با ۳ جان و یک پایگاه (۳ ضربه) دارد. بازیکن ۱ پایین و بازیکن ۲ بالای نقشه است (نقشه با چرخش ۱۸۰° متقارن).
• تانک‌های ربات (جدا از هر دو بازیکن) هوش ساده و تقریباً تصادفی دارند و به پایگاه‌ها و بازیکن‌ها شلیک می‌کنند.
• حذف بازیکن: تمام‌شدن جان‌ها یا نابودی پایگاهش. «قاتل» ثبت می‌شود (بازیکن حریف یا ربات).
  - حذف به دست حریف ← حریف فوراً برنده می‌شود.
  - حذف به دست ربات ← بازی ادامه دارد؛ بازمانده باید ≤ ۲۵ ثانیهٔ دیگر زنده بماند تا برنده شود.
  - هر دو بازیکن حذف‌شده (و آخری به دست ربات) ← ربات‌ها برنده‌اند (winner = 2) و ورودی هر دو می‌سوزد.
  - هم‌زمان حذف‌شدن با ضربهٔ هم ← مساوی.
• اتمام زمان: امتیاز = ۲×جان پایگاه + جان تانک؛ بیشتر برنده، مساوی = بازگشت ورودی.
• ورودی چسبنده است؛ شلیک با «شلیک بافری» (ضربهٔ کوتاه بین دو پولینگ از دست نمی‌رود).
"""
from __future__ import annotations

import math
import random

W, H = 15, 15
TICK = 0.05
HALF = 0.4                     # نیم‌اندازهٔ تانک (واحد = خانه)
SPEED_P, SPEED_B = 2.9, 1.7
BULLET_V = 8.5
BASE_HP = 3
LIVES = 3
RESPAWN = 1.2
SHIELD = 2.5
FIRE_CD_P, FIRE_CD_B = 0.55, 1.5
FIRE_BUFFER = 0.7
BOT_MAX_ALIVE, BOT_TOTAL, BOT_EVERY = 4, 16, 4.5
SURVIVE = 25.0
DIRS = {"up": (0, -1), "down": (0, 1), "left": (-1, 0), "right": (1, 0)}
DKEYS = ("up", "down", "left", "right")

_TOP = [
    "....#bb.bb#....",
    "....#.bbb.#....",
    ".b.b...#...b.b.",
    "..#.b.b.b.b.#..",
    "b..b.......b..b",
    ".#..b.###.b..#.",
    "..b...b.b...b..",
    "..b..b.#.b..b..",
]
ROWS = _TOP + [r[::-1] for r in reversed(_TOP[:-1])]
SPAWN = [(3, 14), (11, 0)]
BASE = [(7, 14), (7, 0)]
GATES = [(0, 7), (14, 7)]
DIR_TTL = 2.5


def _tiles():
    return [[{"#": 1, "b": 2}.get(c, 0) for c in r] for r in ROWS]


def _overlap(ax, ay, bx, by, ha=HALF, hb=HALF):
    return abs(ax - bx) < ha + hb and abs(ay - by) < ha + hb


class Game:
    kind = "tank"

    def __init__(self, t0: float, secs: float = 150.0, seed=None):
        self.rng = random.Random(seed)
        self.t0 = self.t = t0
        self.deadline = t0 + secs
        self.tiles = _tiles()
        self.over = False
        self.winner = None            # 0/1 برنده، -1 مساوی، 2 ربات‌ها (سوختن)
        self.reason = ""
        self.base = [BASE_HP, BASE_HP]
        self.out = [None, None]       # None = در بازی؛ یا قاتل: 0/1/"bot"/"time"
        self.p = [self._mk(i) for i in range(2)]
        self.bots: list = []
        self.bullets: list = []
        self.fx: list = []
        self._fid = 0
        self._bid = 0
        self.spawned = 0
        self.next_spawn = t0 + 1.5
        self.seq = [0, 0]
        self.cap_at = None
        self.brains: dict = {}          # v32: مغز حریف‌های هوش مصنوعی {اندیس: مغز}

    def _mk(self, i):
        sx, sy = SPAWN[i]
        return dict(x=sx + .5, y=sy + .5, dir="", face="up" if i == 0 else "down", lives=LIVES, alive=True, shield=self.t0 + SHIELD,
                    respawn=0.0, want=-9e9, cool=-9e9, moved=-9e9, seen=-9e9, mv=False, ty=i, steps=[], sseq=0, goal=None)

    # ───── ورودی ─────
    def act(self, i: int, a: dict, now: float):
        self.step_to(now)
        if self.over:
            return
        p = self.p[i]
        p["seen"] = max(self.t, now)
        try:
            sq = int(a.get("seq", 0))
        except (TypeError, ValueError):
            sq = 0
        st = a.get("st")
        if isinstance(st, list):
            for e in st[:8]:
                try:
                    n, d0 = int(e[0]), e[1]
                except (TypeError, ValueError, IndexError, KeyError):
                    continue
                if n > p["sseq"] and d0 in DIRS:
                    p["sseq"] = n
                    if len(p["steps"]) < 3:
                        p["steps"].append(d0)
        if sq >= self.seq[i]:
            d = a.get("dir", "")
            p["dir"] = d if d in DIRS else ""
            self.seq[i] = sq
        try:
            taps = int(a.get("taps", 0) or 0)
        except (TypeError, ValueError):
            taps = 0
        if a.get("fire") or taps > 0:
            p["want"] = max(self.t, now) + FIRE_BUFFER

    # ───── شبیه‌سازی ─────
    def step_to(self, now: float, cap: int = 400):
        n = 0
        while not self.over and self.t + TICK <= now and n < cap:
            self.t += TICK
            n += 1
            for _i, _b in self.brains.items():
                _b.tick(self, _i, self.t)
            self._tick(self.t)
        if not self.over and now >= self.deadline:
            self._time_up()

    def _emit(self, kind, x, y):
        self._fid += 1
        self.fx.append([self._fid, kind, round(x, 2), round(y, 2), round(self.t, 2)])
        self.fx = [f for f in self.fx if self.t - f[4] < 2.5][-30:]

    def _solid(self, x, y):
        """آیا مستطیل تانک در (x,y) با نقشه برخورد دارد؟"""
        for tx in (math.floor(x - HALF + 1e-6), math.floor(x + HALF - 1e-6)):
            for ty in (math.floor(y - HALF + 1e-6), math.floor(y + HALF - 1e-6)):
                if not (0 <= tx < W and 0 <= ty < H) or self.tiles[ty][tx] != 0:
                    return True
                for bi, (bx, by) in enumerate(BASE):
                    if (tx, ty) == (bx, by) and self.base[bi] > 0:
                        return True
        return False

    def _tanks(self):
        for p in self.p:
            if p["alive"]:
                yield p
        for b in self.bots:
            yield b

    def _blocked_by_tank(self, me, x, y):
        for o in self._tanks():
            if o is not me and _overlap(x, y, o["x"], o["y"], HALF, HALF):
                return True
        return False

    def _move(self, tk, d, speed):
        dx, dy = DIRS[d]
        # هم‌ترازی با مرکز خانه هنگام چرخش (عبور از راهروهای یک‌خانه‌ای)
        if dx:
            cy = int(tk["y"]) + .5
            if abs(tk["y"] - cy) > 1e-3 and not self._solid(tk["x"], cy) and not self._blocked_by_tank(tk, tk["x"], cy):
                tk["y"] = cy
        else:
            cx = int(tk["x"]) + .5
            if abs(tk["x"] - cx) > 1e-3 and not self._solid(cx, tk["y"]) and not self._blocked_by_tank(tk, cx, tk["y"]):
                tk["x"] = cx
        step = speed * TICK
        nx, ny = tk["x"] + dx * step, tk["y"] + dy * step
        if self._solid(nx, ny) or self._blocked_by_tank(tk, nx, ny):
            return False
        tk["x"], tk["y"] = nx, ny
        return True

    def _goal(self, tk, d):
        """مرکز خانهٔ بعدی در جهت d (یا None اگر مسدود است). هر «قدم» = رسیدن به مرکز خانهٔ بعدی."""
        x, y = tk["x"], tk["y"]
        dx, dy = DIRS[d]
        if dx:
            c = math.floor(x) + .5
            gx = (c if c > x + .05 else c + 1) if dx > 0 else (c if c < x - .05 else c - 1)
            gy = math.floor(y) + .5
        else:
            c = math.floor(y) + .5
            gy = (c if c > y + .05 else c + 1) if dy > 0 else (c if c < y - .05 else c - 1)
            gx = math.floor(x) + .5
        if self._solid(gx, gy):
            return None
        return [gx, gy, d]

    def _go(self, tk, speed):
        gx, gy, d = tk["goal"]
        dx, dy = DIRS[d]
        if dx:
            if abs(tk["y"] - gy) > 1e-3:
                if self._solid(tk["x"], gy) or self._blocked_by_tank(tk, tk["x"], gy):
                    tk["goal"] = None
                    return False
                tk["y"] = gy
            rem = abs(gx - tk["x"])
        else:
            if abs(tk["x"] - gx) > 1e-3:
                if self._solid(gx, tk["y"]) or self._blocked_by_tank(tk, gx, tk["y"]):
                    tk["goal"] = None
                    return False
                tk["x"] = gx
            rem = abs(gy - tk["y"])
        step = min(speed * TICK, rem)
        nx, ny = tk["x"] + dx * step, tk["y"] + dy * step
        if self._solid(nx, ny) or self._blocked_by_tank(tk, nx, ny):
            tk["goal"] = None
            return False
        tk["x"], tk["y"] = nx, ny
        if rem - step < 1e-6:
            tk["x"], tk["y"] = (gx, ny) if dx else (nx, gy)
            tk["goal"] = None
        return True

    def _fire(self, tk, owner):
        d = tk["face"]
        dx, dy = DIRS[d]
        self._bid += 1
        self.bullets.append(dict(id=self._bid, x=tk["x"] + dx * 0.55, y=tk["y"] + dy * 0.55, d=d, o=owner))

    def _hit_player(self, i, killer):
        p = self.p[i]
        if not p["alive"] or p["shield"] > self.t:
            return
        p["lives"] -= 1
        self._emit("tank", p["x"], p["y"])
        if p["lives"] <= 0:
            p["alive"] = False
            self._eliminate(i, killer)
        else:
            p["alive"] = False
            p["respawn"] = self.t + RESPAWN
            p["dir"] = ""
            p["goal"] = None
            p["steps"] = []

    def _eliminate(self, i, killer):
        if self.out[i] is None:
            self.out[i] = killer
        self.p[i]["alive"] = False
        self.bullets = [b for b in self.bullets if b["o"] != i]          # گلولهٔ بازیکن حذف‌شده هم محو می‌شود
        self._check_end()

    def _check_end(self):
        o0, o1 = self.out
        if o0 is None and o1 is None:
            return
        if o0 is not None and o1 is not None:
            self.over = True
            if o0 in (0, 1) or o1 in (0, 1):      # هم‌زمان با ضربهٔ حریف ← مساوی
                self.winner, self.reason = -1, "mutual"
            else:                                  # هر دو را ربات‌ها نابود کردند ← ربات‌ها برنده‌اند
                self.winner, self.reason = 2, "bots"
            return
        i = 0 if o0 is not None else 1
        killer = self.out[i]
        if killer in (0, 1):
            self.over = True
            self.winner, self.reason = killer, "kill"
        elif self.cap_at is None:
            self.cap_at = self.t + SURVIVE
            self.deadline = min(self.deadline, self.cap_at)

    def _time_up(self):
        self.over = True
        self.reason = "timeout"
        alive = [i for i in (0, 1) if self.out[i] is None]
        if len(alive) == 1:
            self.winner = alive[0]
            self.reason = "survive"
            return
        sc = [self.base[i] * 2 + self.p[i]["lives"] for i in (0, 1)]
        self.winner = 0 if sc[0] > sc[1] else 1 if sc[1] > sc[0] else -1

    def _hit_base(self, bi, killer):
        if self.base[bi] <= 0 or self.out[bi] is not None:
            return
        self.base[bi] -= 1
        bx, by = BASE[bi]
        self._emit("base", bx + .5, by + .5)
        if self.base[bi] <= 0:
            self._emit("tank", bx + .5, by + .5)
            self.p[bi]["alive"] = False
            self._eliminate(bi, killer)

    def _spawn_bot(self, t):
        gx, gy = GATES[self.spawned % 2]
        x, y = gx + .5, gy + .5
        if any(_overlap(x, y, o["x"], o["y"], HALF, HALF + 0.3) for o in self._tanks()):
            return
        self._bid += 1
        self.spawned += 1
        armored = self.spawned % 3 == 0
        self.bots.append(dict(id=self._bid, x=x, y=y, dir="left" if gx else "right", face="left" if gx else "right", hp=2 if armored else 1,
                              ty="bot", t_turn=t + 0.8, cool=t + 1.0, mv=False, armored=armored))
        self._emit("spawn", x, y)

    def _tick(self, t):
        # بازیکنان
        for i, p in enumerate(self.p):
            if self.out[i] is not None:
                continue
            if not p["alive"]:
                if p["respawn"] and t >= p["respawn"]:
                    sx, sy = SPAWN[i]
                    p.update(x=sx + .5, y=sy + .5, alive=True, shield=t + SHIELD, respawn=0.0, face="up" if i == 0 else "down", dir="", goal=None, steps=[])
                continue
            if t - p["seen"] > DIR_TTL:
                p["dir"] = ""
            p["mv"] = False
            if p["goal"] is None:
                d = p["steps"].pop(0) if p["steps"] else p["dir"]
                if d:
                    p["face"] = d
                    p["goal"] = self._goal(p, d)
            if p["goal"] is not None and self._go(p, SPEED_P):
                p["mv"] = True
                p["moved"] = t
            if p["want"] >= t and t - p["cool"] >= FIRE_CD_P and not any(b["o"] == i for b in self.bullets):
                p["cool"] = t
                p["want"] = -9e9
                self._fire(p, i)
        # ربات‌ها
        if self.spawned < BOT_TOTAL and t >= self.next_spawn and len(self.bots) < BOT_MAX_ALIVE:
            self._spawn_bot(t)
            self.next_spawn = t + BOT_EVERY
        for b in self.bots:
            self._bot_ai(b, t)
        # گلوله‌ها (دو زیرگام)
        for _ in range(2):
            for bl in list(self.bullets):
                if bl not in self.bullets:
                    continue
                dx, dy = DIRS[bl["d"]]
                bl["x"] += dx * BULLET_V * TICK / 2
                bl["y"] += dy * BULLET_V * TICK / 2
                self._bullet_hit(bl)

    def _bullet_hit(self, bl):
        x, y = bl["x"], bl["y"]
        tx, ty = int(x), int(y)
        if not (0 <= tx < W and 0 <= ty < H):
            self.bullets.remove(bl)
            return
        tl = self.tiles[ty][tx]
        if tl == 1:
            self._emit("spark", x, y)
            self.bullets.remove(bl)
            return
        if tl == 2:
            self.tiles[ty][tx] = 0
            self._emit("brick", tx + .5, ty + .5)
            self.bullets.remove(bl)
            return
        o = bl["o"]
        for bi, (bx, by) in enumerate(BASE):
            if (tx, ty) == (bx, by) and self.base[bi] > 0:
                if o == bi:                       # به پایگاه خودی ضرر نمی‌زند، فقط جذب می‌شود
                    self.bullets.remove(bl)
                    return
                self.bullets.remove(bl)
                self._hit_base(bi, o)
                return
        for other in list(self.bullets):
            if other is not bl and other["o"] != o and not (o == "bot" and other["o"] == "bot") and _overlap(x, y, other["x"], other["y"], .15, .15):
                self.bullets.remove(bl)
                self.bullets.remove(other)
                self._emit("spark", x, y)
                return
        for i, p in enumerate(self.p):
            if p["alive"] and o != i and _overlap(x, y, p["x"], p["y"], .12, HALF):
                self.bullets.remove(bl)
                if p["shield"] > self.t:
                    self._emit("spark", x, y)
                else:
                    self._hit_player(i, o)
                return
        if o != "bot":
            for b in list(self.bots):
                if _overlap(x, y, b["x"], b["y"], .12, HALF):
                    self.bullets.remove(bl)
                    b["hp"] -= 1
                    if b["hp"] <= 0:
                        self.bots.remove(b)
                        self._emit("tank", b["x"], b["y"])
                    else:
                        self._emit("spark", x, y)
                    return

    def _bot_ai(self, b, t):
        rng = self.rng
        b["mv"] = False
        if t >= b["t_turn"]:
            b["t_turn"] = t + rng.uniform(0.6, 1.8)
            r = rng.random()
            if r < 0.12:
                b["dir"] = ""
            elif r < 0.55:                        # به‌سمت یکی از پایگاه‌های زنده (تصادفی)
                tg = [BASE[k] for k in (0, 1) if self.base[k] > 0]
                if tg:
                    bx, by = rng.choice(tg)
                    ex, ey = bx + .5 - b["x"], by + .5 - b["y"]
                    if abs(ey) >= abs(ex) or rng.random() < 0.3:
                        b["dir"] = "down" if ey > 0 else "up"
                    else:
                        b["dir"] = "right" if ex > 0 else "left"
            else:
                b["dir"] = rng.choice(DKEYS)
        d = b["dir"]
        if d:
            b["face"] = d
            if self._move(b, d, SPEED_B):
                b["mv"] = True
            else:
                b["t_turn"] = min(b["t_turn"], t + 0.05)
                b["dir"] = rng.choice(DKEYS)
        if t >= b["cool"] and not any(bl["o"] == "bot" and bl.get("bid") == b["id"] for bl in self.bullets):
            dx, dy = DIRS[b["face"]]
            line = False
            for bi, (bx, by) in enumerate(BASE):
                if self.base[bi] > 0:
                    fx, fy = bx + .5 - b["x"], by + .5 - b["y"]
                    if (dx and abs(fy) < .5 and fx * dx > 0) or (dy and abs(fx) < .5 and fy * dy > 0):
                        line = True
            wall = False                            # آجر روبه‌رو: ربات‌ها دیوارها را هم خراب می‌کنند
            tx, ty = int(b["x"] + dx * 0.95), int(b["y"] + dy * 0.95)
            if 0 <= tx < W and 0 <= ty < H and self.tiles[ty][tx] == 2:
                wall = True
            for i, p in enumerate(self.p):
                if p["alive"] and ((dx and abs(p["y"] - b["y"]) < .45 and (p["x"] - b["x"]) * dx > 0) or (dy and abs(p["x"] - b["x"]) < .45 and (p["y"] - b["y"]) * dy > 0)):
                    line = True
            if line or (wall and rng.random() < 0.4) or rng.random() < 0.03:
                b["cool"] = t + FIRE_CD_B * rng.uniform(0.8, 1.4)
                self._fire(b, "bot")
                self.bullets[-1]["bid"] = b["id"]

    # ───── خروجی ─────
    def snapshot(self, you: int, now: float):
        t = self.t
        tanks = []
        for i, p in enumerate(self.p):
            tanks.append({"x": round(p["x"], 3), "y": round(p["y"], 3), "d": p["face"], "mv": p["mv"] and t - p["moved"] < 0.2, "al": p["alive"], "lv": p["lives"],
                          "sh": round(max(0.0, p["shield"] - t), 1), "gl": p["goal"], "sq": list(p["steps"]), "hd": p["dir"], "ty": i, "out": self.out[i] is not None, "rs": round(max(0.0, p["respawn"] - t), 1) if p["respawn"] else 0})
        for b in self.bots:
            tanks.append({"x": round(b["x"], 3), "y": round(b["y"], 3), "d": b["face"], "mv": b["mv"], "al": True, "lv": b["hp"], "sh": 0, "ty": "bot", "ar": 1 if b["armored"] else 0})
        return {
            "k": "tank", "t": round(t, 3), "rows": ["".join(str(c) for c in r) for r in self.tiles], "tanks": tanks,
            "bul": [[round(b["x"], 3), round(b["y"], 3), b["d"], b["o"]] for b in self.bullets],
            "base": list(self.base), "you": you, "left": max(0, int(self.deadline - now + 0.99)), "over": self.over,
            "winner": self.winner, "reason": self.reason, "ack": self.seq[you], "fx": self.fx[-14:],
            "bots_left": max(0, BOT_TOTAL - self.spawned) + len(self.bots), "survive": round(max(0.0, self.cap_at - t), 1) if self.cap_at else 0,
            "out": [o is not None for o in self.out],
        }
