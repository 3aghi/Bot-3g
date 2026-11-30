# -*- coding: utf-8 -*-
"""مغز حریف‌های هوش مصنوعی برای دوئل بمب، نبرد تانک و شطرنج (v32).

هر مغز دو عدد دارد که مالک تنظیم می‌کند:
• skill (۰..۱۰۰): قدرت تصمیم‌گیری و سرعت واکنش (عمق جست‌وجو در شطرنج، واکنش به بمب/گلوله، هدف‌گیری حریف)
• acc   (۰..۱۰۰): دقت (احتمال اشتباه: بمب بی‌فکر، شلیک خطا، حرکت ضعیف شطرنج)
مغز فقط از همان ورودی‌های بازیکن واقعی استفاده می‌کند (قدم، شلیک، گذاشتن بمب، حرکت شطرنج)؛ تقلب ندارد.
واکنش‌ها با تأخیر و خطای انسانی ترکیب شده‌اند تا رفتارش «انسانی» به‌نظر برسد.
"""
from __future__ import annotations

import math
import random
import time
from collections import deque

import pvp_bomb as B
import pvp_tank as T
import pvp_chess as C


def lerp(a, b, k):
    return a + (b - a) * k


class Base:
    def __init__(self, skill, acc, seed=None):
        self.s = max(0.0, min(1.0, skill / 100.0))
        self.a = max(0.0, min(1.0, acc / 100.0))
        self.rng = random.Random(seed)
        self.next = 0.0


# ═══════════════════════════ بمب ═══════════════════════════
class BombBrain(Base):
    def _blast(self, g, x, y, r, pierce):
        cells = {(x, y)}
        for dx, dy in B.DIRS.values():
            for k in range(1, r + 1):
                cx, cy = x + dx * k, y + dy * k
                if not (0 <= cx < B.GW and 0 <= cy < B.GH) or g.tiles[cy][cx] == 1:
                    break
                cells.add((cx, cy))
                if g.tiles[cy][cx] == 2 and not pierce:
                    break
        return cells

    def _danger(self, g, t, extra=None):
        """cell → فهرست بازه‌های خطر (شروع، پایان)."""
        bombs = [dict(x=b["x"], y=b["y"], r=b["r"], pi=b["pi"], at=b["at"]) for b in g.bombs]
        if extra:
            bombs.append(extra)
        cov = [self._blast(g, b["x"], b["y"], b["r"], b["pi"]) for b in bombs]
        for _ in range(4):                                            # زنجیرهٔ انفجار
            ch = False
            for i, b in enumerate(bombs):
                for j, o in enumerate(bombs):
                    if i != j and (o["x"], o["y"]) in cov[i] and o["at"] > b["at"] + 1e-6:
                        o["at"] = b["at"]
                        ch = True
            if not ch:
                break
        d: dict = {}
        for b, cs in zip(bombs, cov):
            for c in cs:
                d.setdefault(c, []).append((b["at"] - 0.1, b["at"] + B.FLAME + 0.05))
        for c, e in g.flames.items():
            d.setdefault(c, []).append((t - 1, e + 0.05))
        return d

    @staticmethod
    def _bad(d, c, T0):
        return any(a <= T0 <= b for a, b in d.get(c, ()))

    def _bfs(self, g, i, t, danger, maxsteps=14):
        p = g.p[i]
        cd = B.MOVE_CD[p["spd"]] * 1.1 + 0.02
        w0 = max(0.0, p["last"] + B.MOVE_CD[p["spd"]] - t)
        start = (p["x"], p["y"])
        block = {(b["x"], b["y"]) for b in g.bombs} - {start}
        dist = {start: 0}
        first = {start: None}
        q = deque([start])
        while q:
            c = q.popleft()
            n = dist[c]
            if n >= maxsteps:
                continue
            for k, (dx, dy) in B.DIRS.items():
                nx, ny = c[0] + dx, c[1] + dy
                if (nx, ny) in dist or g.tiles[ny][nx] != 0 or (nx, ny) in block:
                    continue
                if self._bad(danger, (nx, ny), t + w0 + n * cd + 0.03):
                    continue
                dist[(nx, ny)] = n + 1
                first[(nx, ny)] = first[c] or k
                q.append((nx, ny))
        return dist, first

    def _stable_safe(self, danger, c, t):
        return not any(b > t for _a, b in danger.get(c, ()))

    def _flee(self, g, i, t, danger):
        dist, first = self._bfs(g, i, t, danger)
        best = None
        for c, n in dist.items():
            if self._stable_safe(danger, c, t) and (best is None or n < dist[best]):
                best = c
        return (first[best] if best and best != (g.p[i]["x"], g.p[i]["y"]) else ""), best is not None

    def tick(self, g, i, t):
        p = g.p[i]
        p["seen"] = t
        if not p["alive"] or t < self.next:
            return
        s, a, rng = self.s, self.a, self.rng
        self.next = t + lerp(0.36, 0.13, s) * rng.uniform(0.8, 1.3)
        if rng.random() < (1 - s) * 0.05:                              # مکث انسانی
            self.next += rng.uniform(0.3, 0.9)
            return
        me = (p["x"], p["y"])
        opp = g.p[1 - i]
        danger = self._danger(g, t)
        iv = [(a0, b0) for a0, b0 in danger.get(me, ()) if b0 > t]
        here_bad = bool(iv) and (min(a0 for a0, _b in iv) - t) <= lerp(1.0, 2.6, s)
        if here_bad:
            if rng.random() < (1 - a) * 0.10:                          # لحظهٔ غفلت
                return
            d, ok = self._flee(g, i, t, danger)
            if d:
                self._step(p, d)
            elif not ok:
                self._step(p, rng.choice(list(B.DIRS)))
            return
        # بمب‌گذاری
        mine = sum(1 for b in g.bombs if b["o"] == i)
        if mine < p["maxb"] and not g._bomb_at(*me) and not any(c == me for c in g.flames):
            cells = self._blast(g, me[0], me[1], p["rng"], p["pierce"] > 0)
            hits_opp = opp["alive"] and (opp["x"], opp["y"]) in cells
            near_opp = opp["alive"] and abs(opp["x"] - me[0]) + abs(opp["y"] - me[1]) <= 2
            crate = any(g.tiles[c[1]][c[0]] == 2 for c in self._ring(me))
            want = (hits_opp and rng.random() < lerp(0.5, 0.95, s)) or (near_opp and rng.random() < lerp(0.3, 0.8, s)) or (crate and rng.random() < lerp(0.55, 0.9, s))
            if want:
                hypo = dict(x=me[0], y=me[1], r=p["rng"], pi=p["pierce"] > 0, at=t + B.FUSE)
                d2 = self._danger(g, t, hypo)
                _d, ok = self._flee(g, i, t, d2)
                if ok or rng.random() < (1 - a) * 0.12:
                    g._place(i, me[0], me[1])
                    return
        # حرکت
        dist, first = self._bfs(g, i, t, danger)
        goal = None
        best = -1e9
        for c, n in dist.items():
            if c == me:
                continue
            sc = 0.0
            it = g.items.get(c)
            if it and s > 0.25:
                sc = 12 - n * 1.4
            if any(g.tiles[y][x] == 2 for x, y in self._ring(c)):
                sc = max(sc, 6 - n * 0.7)
            if opp["alive"]:
                dd = abs(opp["x"] - c[0]) + abs(opp["y"] - c[1])
                sc = max(sc, lerp(1.0, 5.0, s) - dd * 0.25 - n * 0.2 + (2 if (opp["x"] == c[0] or opp["y"] == c[1]) and dd <= p["rng"] else 0))
            sc += rng.random() * lerp(3.0, 0.6, s)
            if sc > best and self._stable_safe(danger, c, t):
                best, goal = sc, c
        if goal and first.get(goal):
            self._step(p, first[goal])

    def _ring(self, c):
        return [(c[0] + dx, c[1] + dy) for dx, dy in B.DIRS.values()]

    @staticmethod
    def _step(p, d):
        if not p["steps"]:
            p["steps"].append(d)


# ═══════════════════════════ تانک ═══════════════════════════
class TankBrain(Base):
    def __init__(self, skill, acc, seed=None):
        super().__init__(skill, acc, seed)
        self.last_tile, self.last_move = None, 0.0

    @staticmethod
    def _tile(tk):
        return (int(math.floor(tk["x"])), int(math.floor(tk["y"])))

    def _free(self, g, x, y):
        if not (0 <= x < T.W and 0 <= y < T.H) or g.tiles[y][x] != 0:
            return False
        return not any((x, y) == tuple(b) and g.base[k] > 0 for k, b in enumerate(T.BASE))

    def _line_clear(self, g, a, b, bricks_block=True):
        """بین دو خانهٔ هم‌ردیف/هم‌ستون: -1 اگر فولاد، 0 اگر باز، n اگر n آجر وسط است."""
        if a[0] != b[0] and a[1] != b[1]:
            return -1
        dx = (b[0] > a[0]) - (b[0] < a[0])
        dy = (b[1] > a[1]) - (b[1] < a[1])
        x, y, n = a[0] + dx, a[1] + dy, 0
        while (x, y) != b:
            tl = g.tiles[y][x]
            if tl == 1:
                return -1
            if tl == 2:
                n += 1
            x += dx
            y += dy
        return n

    @staticmethod
    def _dir_to(a, b):
        if a[0] == b[0]:
            return "down" if b[1] > a[1] else "up"
        return "right" if b[0] > a[0] else "left"

    def _bfs(self, g, start, goals, avoid=()):
        q = deque([start])
        prev = {start: None}
        while q:
            c = q.popleft()
            if c in goals and c != start:
                path = []
                while prev[c] is not None:
                    path.append(c)
                    c = prev[c]
                return path[::-1]
            for dx, dy in T.DIRS.values():
                n = (c[0] + dx, c[1] + dy)
                if n in prev or not self._free(g, *n) or n in avoid:
                    continue
                prev[n] = c
                q.append(n)
        return None

    def tick(self, g, i, t):
        p = g.p[i]
        p["seen"] = t
        if g.out[i] is not None or not p["alive"] or t < self.next:
            return
        s, a, rng = self.s, self.a, self.rng
        self.next = t + lerp(0.30, 0.11, s) * rng.uniform(0.8, 1.3)
        me = self._tile(p)
        if me != self.last_tile:
            self.last_tile, self.last_move = me, t
        enemy = g.p[1 - i]
        # ۱) فرار از گلوله
        if rng.random() < lerp(0.35, 0.97, s):
            for bl in g.bullets:
                if bl["o"] == i:
                    continue
                dx, dy = T.DIRS[bl["d"]]
                rx, ry = p["x"] - bl["x"], p["y"] - bl["y"]
                along = rx * dx + ry * dy
                across = abs(rx * dy) + abs(ry * dx)
                if 0 < along < 4.2 and across < 0.8:
                    for d in rng.sample(list(T.DKEYS), 4):
                        ddx, ddy = T.DIRS[d]
                        if (ddx * dx + ddy * dy) == 0 and self._free(g, me[0] + ddx, me[1] + ddy):
                            self._go(p, d)
                            return
        # ۲) شلیک وقتی در یک خط هستیم
        targets = []
        if enemy["alive"] and g.out[1 - i] is None:
            targets.append(("p", self._tile(enemy), 3))
        for k, (bx, by) in enumerate(T.BASE):
            if k != i and g.base[k] > 0:
                targets.append(("b", (bx, by), 4))
        for b in g.bots:
            tb = self._tile(b)
            own = T.BASE[i]
            if abs(tb[0] - own[0]) + abs(tb[1] - own[1]) <= 5:
                targets.append(("t", tb, 2))
        best = None
        for kind, tt, w in targets:
            n = self._line_clear(g, me, tt)
            if n == -1:
                continue
            dist = abs(tt[0] - me[0]) + abs(tt[1] - me[1])
            if dist == 0 or dist > 9:
                continue
            sc = w - n * 1.2 - dist * 0.15
            if best is None or sc > best[0]:
                best = (sc, tt, n)
        if best and p["goal"] is None:
            d = self._dir_to(me, best[1])
            if p["face"] != d:
                p["face"] = d
                return
            if rng.random() < lerp(0.55, 0.95, a):
                p["want"] = t + 0.1
            return
        # ۳) رفتن به خانهٔ تیراندازی
        goal_set = set()
        for kind, tt, w in targets:
            if kind == "t" and s < 0.5:
                continue
            for dx, dy in T.DIRS.values():
                x, y = tt[0] + dx, tt[1] + dy
                for _ in range(8):
                    if not (0 <= x < T.W and 0 <= y < T.H) or g.tiles[y][x] == 1:
                        break
                    if g.tiles[y][x] == 0 and self._free(g, x, y) and abs(x - tt[0]) + abs(y - tt[1]) >= 2:
                        goal_set.add((x, y))
                    x += dx
                    y += dy
        if not goal_set:
            goal_set = {T.BASE[1 - i]}
        path = self._bfs(g, me, goal_set)
        if path is None:
            path = self._bfs(g, me, {(7, 7)}) or []
        if rng.random() < (1 - a) * 0.12 or (t - self.last_move > 2.6):      # خطای انسانی/گیر کردن
            self._go(p, rng.choice(list(T.DKEYS)))
            self.last_move = t
            return
        if path:
            nxt = path[0]
            d = self._dir_to(me, nxt)
            self._go(p, d)
        else:                                                                # راه بسته: آجر روبه‌رو را بشکن
            for d in T.DKEYS:
                dx, dy = T.DIRS[d]
                x, y = me[0] + dx, me[1] + dy
                if 0 <= x < T.W and 0 <= y < T.H and g.tiles[y][x] == 2:
                    p["face"] = d
                    p["want"] = t + 0.1
                    return

    @staticmethod
    def _go(p, d):
        p["face"] = d
        if p["goal"] is None and not p["steps"]:
            p["steps"].append(d)


# ═══════════════════════════ شطرنج ═══════════════════════════
VAL = {"p": 100, "n": 320, "b": 335, "r": 500, "q": 950, "k": 0}
PST_C = [0, 0, 5, 10, 10, 5, 0, 0]


def _pst(pc, s):
    r, f = s // 8, s % 8
    base = PST_C[f] + PST_C[r]
    if pc in "pP":
        adv = (6 - r) if pc == "P" else (r - 1)
        return adv * 8 + (PST_C[f] if 2 <= r <= 5 else 0)
    if pc in "nNbB":
        return base * 2
    if pc in "qQ":
        return base // 2
    if pc in "kK":
        return -base // 2
    return base // 3


def evaluate(pos):
    sc = 0
    for s, pc in enumerate(pos.b):
        if pc == ".":
            continue
        v = VAL[pc.lower()] + _pst(pc, s)
        sc += v if pc.isupper() else -v
    return sc


class ChessBrain(Base):
    def __init__(self, skill, acc, seed=None):
        super().__init__(skill, acc, seed)
        self.ready_at = None

    def _order(self, pos, moves):
        def key(m):
            tgt = pos.b[m[1]]
            return -(VAL[tgt.lower()] * 10 - VAL[pos.b[m[0]].lower()]) if tgt != "." else 0 + (0 if not m[2] else -500)
        return sorted(moves, key=key)

    def _search(self, pos, depth, alpha, beta, deadline):
        if depth == 0 or time.time() > deadline:
            e = evaluate(pos)
            return e if pos.turn == "w" else -e
        moves = pos.legal()
        if not moves:
            return -99000 - depth if pos.in_check() else 0
        best = -10 ** 9
        for m in self._order(pos, moves):
            u = pos.apply(m)
            v = -self._search(pos, depth - 1, -beta, -alpha, deadline)
            pos.undo(u)
            if v > best:
                best = v
            if best > alpha:
                alpha = best
            if alpha >= beta:
                break
        return best

    def choose(self, g):
        pos = g.pos
        moves = g.legal()
        if not moves:
            return None
        s, a, rng = self.s, self.a, self.rng
        maxd = 1 if s < 0.25 else 2 if s < 0.6 else 3
        budget = lerp(0.08, 0.30, s)
        scored = []
        t0 = time.time()
        for m in self._order(pos, moves):
            dl = t0 + budget * 2
            u = pos.apply(m)
            v = -self._search(pos, maxd - 1, -10 ** 9, 10 ** 9, dl)
            pos.undo(u)
            scored.append((v + rng.uniform(-8, 8) * (1 - s), m))
            if time.time() - t0 > budget * 2.5:
                break
        scored.sort(key=lambda x: -x[0])
        pick = scored[0][1]
        if rng.random() < (1 - a) * 0.5 and len(scored) > 1:              # حرکت ضعیف‌تر از بهترین (دقت کم)
            k = min(len(scored), 2 + int((1 - a) * 4))
            pick = rng.choice(scored[:k])[1]
        return pick

    def tick(self, g, i, now):
        if g.over:
            return
        if g.draw_by is not None and g.draw_by != i:                      # پیشنهاد مساوی: معمولاً رد
            ev = evaluate(g.pos) * (1 if i == 0 else -1)
            if abs(ev) < 80 and self.rng.random() < 0.3 and len(g.moves) > 30:
                try:
                    g.act(i, {"draw": "accept"}, now)
                except ValueError:
                    pass
            else:
                g.draw_by = None
            return
        if g.side() != i:
            self.ready_at = None
            return
        if self.ready_at is None:
            left = g.clock[i] - (now - g.turn_t)
            base = lerp(3.5, 1.2, self.s) * self.rng.uniform(0.6, 1.5)
            if len(g.moves) < 6:
                base *= 0.5
            self.ready_at = now + max(0.6, min(base, left * 0.1))
        if now < self.ready_at:
            return
        m = self.choose(g)
        self.ready_at = None
        if m is None:
            return
        mv = C.sq(m[0]) + C.sq(m[1]) + (m[2] or "")
        try:
            g.act(i, {"move": mv}, now)
        except ValueError:
            pass


BRAINS = {"duel": BombBrain, "tank": TankBrain, "chess": ChessBrain}


def make(game, skill, acc, seed=None):
    return BRAINS[game](skill, acc, seed)
