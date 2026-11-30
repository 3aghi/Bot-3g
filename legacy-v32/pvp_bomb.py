"""موتور «دوئل بمب» (بازی ۲ نفرهٔ آرنا) — نسخهٔ v30.

تفاوت با v29
• ورودی «چسبنده» است: جهت تا ورودی بعدی باقی می‌ماند (قبلاً ۰٫۶ ثانیه بعد می‌ایستاد و آدمک راه نمی‌رفت).
• بمب در خانهٔ موردنظر کلاینت گذاشته می‌شود (حداکثر ۲ خانه فاصله از جای سرور) ← تأخیر شبکه باعث بمب در جای اشتباه نمی‌شود.
• پیش‌نمایش حرکت در کلاینت با همین قوانین انجام می‌شود، پس موتور فقط ~۲–۳ بار در ثانیه پولینگ می‌شود.
• آیتم‌های متنوع: برد انفجار، بمب اضافه، سرعت، سپر، بمب نافذ.
• «انقباض آرنا» در ۴۵ ثانیهٔ آخر (دیوارها از بیرون می‌بندند) تا بازی مساوی نشود.
• نقشه متقارن (۱۸۰°) است؛ شانس در نتیجه نقشی ندارد.
"""
from __future__ import annotations

import random

GW, GH = 13, 11
TICK = 0.05
MOVE_CD = (0.20, 0.165, 0.135, 0.11)     # بر اساس سطح سرعت (۰..۳)
DIR_TTL = 2.5                             # اگر بازیکن این‌قدر هیچ پیامی نفرستد می‌ایستد (قطع شدن)
FUSE = 2.4
FLAME = 0.30
SHIELD_SECS = 7.0
SUDDEN = 45.0                             # ثانیه‌های آخر: انقباض آرنا
DIRS = {"up": (0, -1), "down": (0, 1), "left": (-1, 0), "right": (1, 0)}
ITEM_W = (("f", 26), ("b", 26), ("s", 18), ("h", 16), ("p", 14))
MAXRNG, MAXB, MAXSPD = 7, 4, 3


def _hard(x, y):
    return x in (0, GW - 1) or y in (0, GH - 1) or (x % 2 == 0 and y % 2 == 0)


def _pick(rng):
    tot = sum(w for _, w in ITEM_W)
    r = rng.random() * tot
    for k, w in ITEM_W:
        r -= w
        if r <= 0:
            return k
    return "f"


class Game:
    kind = "bomb"
    """p[0] بالا-چپ، p[1] پایین-راست."""

    def __init__(self, t0: float, secs: float = 150.0, seed=None):
        rng = random.Random(seed)
        self.t0 = self.t = t0
        self.deadline = t0 + secs
        self.tiles = [[1 if _hard(x, y) else 0 for x in range(GW)] for y in range(GH)]
        self.hidden: dict = {}
        safe = {(1, 1), (2, 1), (1, 2), (GW - 2, GH - 2), (GW - 3, GH - 2), (GW - 2, GH - 3)}
        for y in range(1, GH - 1):
            for x in range(1, GW - 1):
                mx, my = GW - 1 - x, GH - 1 - y
                if _hard(x, y) or (x, y) in safe or (y, x) > (my, mx):
                    continue
                if rng.random() < 0.64:
                    item = _pick(rng) if rng.random() < 0.30 else None
                    for cx, cy in {(x, y), (mx, my)}:
                        self.tiles[cy][cx] = 2
                        if item:
                            self.hidden[(cx, cy)] = item
        self.items: dict = {}
        self.bombs: list = []
        self.flames: dict = {}
        self.p = [self._mk(1, 1), self._mk(GW - 2, GH - 2)]
        self.p[1]["face"] = "left"
        self.over = False
        self.winner = None         # 0 / 1 / -1 (مساوی)
        self.reason = ""
        self.seq = [0, 0]
        self.fx: list = []
        self._fid = 0
        self.sd_start = self.deadline - SUDDEN
        self.sd_order = self._ring()
        self.sd_done = 0
        self.brains: dict = {}          # v32: مغز حریف‌های هوش مصنوعی {اندیس: مغز}

    @staticmethod
    def _mk(x, y):
        return dict(x=x, y=y, alive=True, rng=1, maxb=1, spd=0, shield=0.0, inv=0.0, pierce=0, dir="", dir_ts=-9e9,
                    last=-9e9, bomb=None, face="right", seen=-9e9, steps=[], sseq=0)

    def _ring(self):
        """ترتیب بسته‌شدن خانه‌ها: جفت‌های متقارن، از لایهٔ بیرونی به داخل."""
        cells = []
        for y in range(1, GH - 1):
            for x in range(1, GW - 1):
                if _hard(x, y):
                    continue
                mx, my = GW - 1 - x, GH - 1 - y
                if (y, x) > (my, mx):
                    continue
                layer = min(x, y, GW - 1 - x, GH - 1 - y)
                cells.append((layer, (x + y) % 7, x, y))
        cells.sort()
        return [(x, y) for _l, _s, x, y in cells]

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
        # «تک‌ضربه»: هر عضو st = [شماره، جهت] یک قدم است؛ شمارهٔ تکراری/قدیمی نادیده گرفته می‌شود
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
        if sq >= self.seq[i]:                       # درخواست دیررسیده‌ی قدیمی جهت را خراب نکند
            d = a.get("dir", "")
            p["dir"] = d if d in DIRS else ""
            self.seq[i] = sq
        if a.get("bomb") and p["alive"]:
            bx, by = a.get("bx"), a.get("by")
            try:
                bx, by = int(bx), int(by)
            except (TypeError, ValueError):
                bx, by = p["x"], p["y"]
            if abs(bx - p["x"]) + abs(by - p["y"]) > 2 or not (0 < bx < GW - 1 and 0 < by < GH - 1) or self.tiles[by][bx] != 0:
                bx, by = p["x"], p["y"]
            self._place(i, bx, by)

    def _place(self, i, x, y):
        p = self.p[i]
        mine = sum(1 for b in self.bombs if b["o"] == i)
        if mine >= p["maxb"] or self._bomb_at(x, y) or self.tiles[y][x] != 0:
            return False
        pierce = p["pierce"] > 0
        if pierce:
            p["pierce"] -= 1
        self.bombs.append(dict(x=x, y=y, o=i, r=p["rng"], at=self.t + FUSE, pi=pierce, out=set()))
        # بازیکنانی که روی همین خانه ایستاده‌اند می‌توانند از آن خارج شوند
        for q in self.p:
            if (q["x"], q["y"]) == (x, y):
                self.bombs[-1]["out"].add(id(q))
        return True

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
            self.over, self.winner, self.reason = True, -1, "timeout"

    def _bomb_at(self, x, y):
        return any(b["x"] == x and b["y"] == y for b in self.bombs)

    def _emit(self, kind, x, y):
        self._fid += 1
        self.fx.append([self._fid, kind, x, y, round(self.t, 2)])
        self.fx = [f for f in self.fx if self.t - f[4] < 2.5][-30:]

    def _explode(self, t):
        q = [b for b in self.bombs if b["at"] <= t]
        seen = 0
        revealed = set()
        while q and seen < 60:
            seen += 1
            b = q.pop()
            if b not in self.bombs:
                continue
            self.bombs.remove(b)
            self._emit("boom", b["x"], b["y"])
            cells = [(b["x"], b["y"])]
            for dx, dy in DIRS.values():
                for k in range(1, b["r"] + 1):
                    x, y = b["x"] + dx * k, b["y"] + dy * k
                    if self.tiles[y][x] == 1:
                        break
                    cells.append((x, y))
                    if self.tiles[y][x] == 2:
                        self.tiles[y][x] = 0
                        it = self.hidden.pop((x, y), None)
                        if it:
                            self.items[(x, y)] = it
                            revealed.add((x, y))
                        self._emit("crate", x, y)
                        if not b["pi"]:
                            break
                        continue
                    other = next((o for o in self.bombs if o["x"] == x and o["y"] == y), None)
                    if other:
                        q.append(other)
                        break
            for c in cells:
                self.flames[c] = t + FLAME
                if c in self.items and c not in revealed:
                    del self.items[c]

    def _tick(self, t):
        self._explode(t)
        for c in [c for c, e in self.flames.items() if e <= t]:
            del self.flames[c]
        # انقباض آرنا
        if t >= self.sd_start:
            want = min(len(self.sd_order), int((t - self.sd_start) / 0.8) + 1)
            while self.sd_done < want:
                x, y = self.sd_order[self.sd_done]
                self.sd_done += 1
                for cx, cy in {(x, y), (GW - 1 - x, GH - 1 - y)}:
                    if self.tiles[cy][cx] == 1:
                        continue
                    self.tiles[cy][cx] = 1
                    self.hidden.pop((cx, cy), None)
                    self.items.pop((cx, cy), None)
                    self.bombs = [b for b in self.bombs if (b["x"], b["y"]) != (cx, cy)]
                    self.flames.pop((cx, cy), None)
                    self._emit("wall", cx, cy)
                    for p in self.p:
                        if p["alive"] and (p["x"], p["y"]) == (cx, cy):
                            p["alive"] = False
                            p["crushed"] = True
        for i, p in enumerate(self.p):
            if not p["alive"]:
                continue
            if t - p["seen"] > DIR_TTL:
                p["dir"] = ""
            cd = MOVE_CD[p["spd"]]
            d = ""
            if t - p["last"] >= cd:
                d = p["steps"].pop(0) if p["steps"] else p["dir"]
            if d:
                dx, dy = DIRS[d]
                p["face"] = d
                nx, ny = p["x"] + dx, p["y"] + dy
                blocked = self.tiles[ny][nx] != 0
                if blocked:
                    p["last"] = t - cd * 0.5            # به دیوار خوردن، چرخش را سریع می‌کند ولی قفل نمی‌شود
                bb = next((b for b in self.bombs if b["x"] == nx and b["y"] == ny), None)
                if bb is not None and id(p) not in bb["out"]:
                    blocked = True
                if not blocked:
                    p["x"], p["y"], p["last"] = nx, ny, t
                    it = self.items.pop((nx, ny), None)
                    if it:
                        self._emit("pick", nx, ny)
                        if it == "f":
                            p["rng"] = min(p["rng"] + 1, MAXRNG)
                        elif it == "b":
                            p["maxb"] = min(p["maxb"] + 1, MAXB)
                        elif it == "s":
                            p["spd"] = min(p["spd"] + 1, MAXSPD)
                        elif it == "h":
                            p["shield"] = t + SHIELD_SECS
                        elif it == "p":
                            p["pierce"] += 1
            for b in self.bombs:                      # پایین آمدن از روی بمبی که خودش گذاشته
                if id(p) in b["out"] and (p["x"], p["y"]) != (b["x"], b["y"]):
                    b["out"].discard(id(p))
        dead = []
        for i, p in enumerate(self.p):
            if p["alive"] and (p["x"], p["y"]) in self.flames:
                if p["shield"] > t:
                    p["shield"] = 0.0
                    p["inv"] = t + FLAME + 0.2
                    self._emit("shield", p["x"], p["y"])
                elif p["inv"] > t:
                    pass
                else:
                    dead.append(i)
        for i in dead:
            self.p[i]["alive"] = False
        alive = [i for i, p in enumerate(self.p) if p["alive"]]
        if len(alive) < 2:
            self.over = True
            if not alive:
                self.winner, self.reason = -1, "both"
            else:
                self.winner, self.reason = alive[0], "kill"

    def snapshot(self, you: int, now: float):
        t = self.t
        pl = []
        for p in self.p:
            pl.append({"x": p["x"], "y": p["y"], "alive": p["alive"], "face": p["face"], "dir": p["dir"], "rng": p["rng"], "maxb": p["maxb"],
                       "spd": p["spd"], "cd": MOVE_CD[p["spd"]], "nm": round(max(0.0, p["last"] + MOVE_CD[p["spd"]] - t), 2), "sq": list(p["steps"]),
                       "sh": round(max(0.0, p["shield"] - t), 1), "pi": p["pierce"]})
        return {
            "k": "bomb", "t": round(t, 3), "rows": ["".join(str(c) for c in r) for r in self.tiles],
            "items": [[x, y, k] for (x, y), k in self.items.items()],
            "bombs": [[b["x"], b["y"], round(max(0.0, b["at"] - t), 2), b["o"], 1 if b["pi"] else 0, b["r"]] for b in self.bombs],
            "flames": [[x, y, round(max(0.0, e - t), 2)] for (x, y), e in self.flames.items()],
            "players": pl, "you": you, "left": max(0, int(self.deadline - now + 0.99)), "over": self.over,
            "winner": self.winner, "reason": self.reason, "ack": self.seq[you], "fx": self.fx[-12:],
            "sd": max(0.0, round(self.sd_start - t, 1)),
        }
