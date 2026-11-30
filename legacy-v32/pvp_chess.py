"""موتور شطرنج کامل (قوانین رسمی) برای مسابقهٔ ۲ نفرهٔ مینی‌اپ — v30.

• حرکت‌های قانونی، کیش، مات، پات، قلعه‌روی، آنپاسان، ارتقای پیاده، قانون ۵۰ حرکت، تکرار سه‌باره، مادهٔ ناکافی.
• ساعت برای هر طرف (به‌علاوهٔ افزوده‌ی ثابت پس از هر حرکت)؛ تمام شدن زمان = باخت.
• تسلیم و پیشنهاد مساوی (پذیرش حریف).
• سرور تنها مرجع است؛ کلاینت فقط فهرست حرکت‌های قانونی را از سرور می‌گیرد و یکی را ارسال می‌کند.
"""
from __future__ import annotations

START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR"
INC = 3.0
KN = ((-2, -1), (-2, 1), (-1, -2), (-1, 2), (1, -2), (1, 2), (2, -1), (2, 1))
KG = ((-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 1), (1, -1), (1, 0), (1, 1))
BD = ((-1, -1), (-1, 1), (1, -1), (1, 1))
RD = ((-1, 0), (1, 0), (0, -1), (0, 1))


def sq(i):
    return "abcdefgh"[i % 8] + str(8 - i // 8)


def idx(s):
    return (8 - int(s[1])) * 8 + "abcdefgh".index(s[0])


def _white(p):
    return p.isupper()


class Pos:
    def __init__(self):
        rows = START.split("/")
        self.b = []
        for r in rows:
            for ch in r:
                self.b.extend("." * int(ch) if ch.isdigit() else ch)
        self.turn = "w"
        self.castle = set("KQkq")
        self.ep = None
        self.half = 0
        self.full = 1
        self.rep: dict = {}
        self._count()

    def key(self):
        return ("".join(self.b), self.turn, "".join(sorted(self.castle)), self.ep)

    def _count(self):
        k = self.key()
        self.rep[k] = self.rep.get(k, 0) + 1

    def copy_board(self):
        return list(self.b)

    # ───── تولید حرکت ─────
    def attacked(self, s, by_white):
        """آیا خانهٔ s توسط رنگ مهاجم تهدید می‌شود؟"""
        b = self.b
        r, c = divmod(s, 8)
        pw = "P" if by_white else "p"
        pr = r + 1 if by_white else r - 1
        for dc in (-1, 1):
            if 0 <= pr < 8 and 0 <= c + dc < 8 and b[pr * 8 + c + dc] == pw:
                return True
        nn = "N" if by_white else "n"
        for dr, dc in KN:
            rr, cc = r + dr, c + dc
            if 0 <= rr < 8 and 0 <= cc < 8 and b[rr * 8 + cc] == nn:
                return True
        kk = "K" if by_white else "k"
        for dr, dc in KG:
            rr, cc = r + dr, c + dc
            if 0 <= rr < 8 and 0 <= cc < 8 and b[rr * 8 + cc] == kk:
                return True
        bq = ("B", "Q") if by_white else ("b", "q")
        rq = ("R", "Q") if by_white else ("r", "q")
        for dirs, pcs in ((BD, bq), (RD, rq)):
            for dr, dc in dirs:
                rr, cc = r + dr, c + dc
                while 0 <= rr < 8 and 0 <= cc < 8:
                    p = b[rr * 8 + cc]
                    if p != ".":
                        if p in pcs:
                            return True
                        break
                    rr += dr
                    cc += dc
        return False

    def king_sq(self, white):
        return self.b.index("K" if white else "k")

    def in_check(self, white=None):
        w = self.turn == "w" if white is None else white
        return self.attacked(self.king_sq(w), not w)

    def pseudo(self):
        out = []
        b = self.b
        white = self.turn == "w"
        for s in range(64):
            p = b[s]
            if p == "." or _white(p) != white:
                continue
            r, c = divmod(s, 8)
            t = p.upper()
            if t == "P":
                d = -1 if white else 1
                start = 6 if white else 1
                last = 0 if white else 7
                r1 = r + d
                if 0 <= r1 < 8 and b[r1 * 8 + c] == ".":
                    self._pm(out, s, r1 * 8 + c, r1 == last)
                    if r == start and b[(r + 2 * d) * 8 + c] == ".":
                        out.append((s, (r + 2 * d) * 8 + c, None))
                for dc in (-1, 1):
                    cc = c + dc
                    if 0 <= r1 < 8 and 0 <= cc < 8:
                        to = r1 * 8 + cc
                        q = b[to]
                        if q != "." and _white(q) != white:
                            self._pm(out, s, to, r1 == last)
                        elif to == self.ep:
                            out.append((s, to, None))
            elif t == "N" or t == "K":
                for dr, dc in (KN if t == "N" else KG):
                    rr, cc = r + dr, c + dc
                    if 0 <= rr < 8 and 0 <= cc < 8:
                        q = b[rr * 8 + cc]
                        if q == "." or _white(q) != white:
                            out.append((s, rr * 8 + cc, None))
                if t == "K":
                    self._castle(out, s, white)
            else:
                dirs = BD if t == "B" else RD if t == "R" else BD + RD
                for dr, dc in dirs:
                    rr, cc = r + dr, c + dc
                    while 0 <= rr < 8 and 0 <= cc < 8:
                        q = b[rr * 8 + cc]
                        if q == ".":
                            out.append((s, rr * 8 + cc, None))
                        else:
                            if _white(q) != white:
                                out.append((s, rr * 8 + cc, None))
                            break
                        rr += dr
                        cc += dc
        return out

    @staticmethod
    def _pm(out, s, to, promo):
        if promo:
            for pc in "qrbn":
                out.append((s, to, pc))
        else:
            out.append((s, to, None))

    def _castle(self, out, s, white):
        b = self.b
        row = 7 if white else 0
        if s != row * 8 + 4 or self.in_check(white):
            return
        k, q = ("K", "Q") if white else ("k", "q")
        rook = "R" if white else "r"
        if k in self.castle and b[row * 8 + 5] == "." and b[row * 8 + 6] == "." and b[row * 8 + 7] == rook \
                and not self.attacked(row * 8 + 5, not white) and not self.attacked(row * 8 + 6, not white):
            out.append((s, row * 8 + 6, None))
        if q in self.castle and b[row * 8 + 3] == "." and b[row * 8 + 2] == "." and b[row * 8 + 1] == "." and b[row * 8] == rook \
                and not self.attacked(row * 8 + 3, not white) and not self.attacked(row * 8 + 2, not white):
            out.append((s, row * 8 + 2, None))

    def apply(self, m):
        """اعمال حرکت روی همین صفحه؛ خروجی: اطلاعات لازم برای بازگرداندن."""
        s, to, promo = m
        b = self.b
        p = b[s]
        white = _white(p)
        cap = b[to]
        saved = (self.turn, set(self.castle), self.ep, self.half, self.full)
        ep_sq = ep_p = None
        if p.upper() == "P" and to == self.ep and cap == ".":
            ep_sq = to + (8 if white else -8)
            ep_p = b[ep_sq]
            b[ep_sq] = "."
        b[to] = (promo.upper() if white else promo) if promo else p
        b[s] = "."
        rook = None
        if p.upper() == "K" and abs(to - s) == 2:
            row = s // 8 * 8
            rook = (row + 7, row + 5) if to > s else (row, row + 3)
            b[rook[1]] = b[rook[0]]
            b[rook[0]] = "."
        if p == "K":
            self.castle -= {"K", "Q"}
        elif p == "k":
            self.castle -= {"k", "q"}
        for sqr, flag in ((63, "K"), (56, "Q"), (7, "k"), (0, "q")):
            if s == sqr or to == sqr:
                self.castle.discard(flag)
        self.ep = (s + to) // 2 if p.upper() == "P" and abs(to - s) == 16 else None
        self.half = 0 if (p.upper() == "P" or cap != "." or ep_sq is not None) else self.half + 1
        if self.turn == "b":
            self.full += 1
        self.turn = "b" if self.turn == "w" else "w"
        return (m, cap, saved, ep_sq, ep_p, rook)

    def undo(self, u):
        m, cap, saved, ep_sq, ep_p, rook = u
        s, to, promo = m
        b = self.b
        p = b[to]
        if promo:
            p = "P" if _white(p) else "p"
        b[s] = p
        b[to] = cap
        if ep_sq is not None:
            b[ep_sq] = ep_p
        if rook:
            b[rook[0]] = b[rook[1]]
            b[rook[1]] = "."
        self.turn, self.castle, self.ep, self.half, self.full = saved

    def legal(self):
        res = []
        white = self.turn == "w"
        for m in self.pseudo():
            u = self.apply(m)
            ok = not self.attacked(self.king_sq(white), not white)
            self.undo(u)
            if ok:
                res.append(m)
        return res

    def insufficient(self):
        pcs = [p for p in self.b if p not in ".Kk"]
        if not pcs:
            return True
        if len(pcs) == 1 and pcs[0].upper() in "NB":
            return True
        if len(pcs) == 2 and all(p.upper() == "B" for p in pcs):
            bs = [i for i, p in enumerate(self.b) if p.upper() == "B"]
            return (bs[0] // 8 + bs[0] % 8) % 2 == (bs[1] // 8 + bs[1] % 8) % 2
        return False


class Game:
    kind = "chess"

    def __init__(self, t0: float, secs: float = 600.0, seed=None):
        self.t0 = self.t = t0
        self.pos = Pos()
        self.clock = [float(secs), float(secs)]
        self.turn_t = t0
        self.over = False
        self.winner = None          # 0 سفید / 1 سیاه / -1 مساوی
        self.reason = ""
        self.last = None
        self.moves: list = []
        self.draw_by = None
        self.seen = [t0, t0]
        self.deadline = t0 + secs * 2 + 3600
        self._legal = None
        self.brains: dict = {}

    def side(self):
        return 0 if self.pos.turn == "w" else 1

    def legal(self):
        if self._legal is None:
            self._legal = self.pos.legal()
        return self._legal

    def step_to(self, now: float, cap=None):
        if self.over:
            return
        i = self.side()
        left = self.clock[i] - (now - self.turn_t)
        self.t = now
        if left <= 0:
            self.over, self.winner, self.reason = True, 1 - i, "time"
            self.clock[i] = 0.0

    def act(self, i: int, a: dict, now: float):
        self.step_to(now)
        if self.over:
            return
        self.seen[i] = now
        if a.get("resign"):
            self.over, self.winner, self.reason = True, 1 - i, "resign"
            return
        dr = a.get("draw")
        if dr == "offer":
            self.draw_by = i
            return
        if dr == "accept":
            if self.draw_by is not None and self.draw_by != i:
                self.over, self.winner, self.reason = True, -1, "agreed"
                return
            raise ValueError("پیشنهاد مساوی‌ای وجود ندارد.")
        if dr == "decline":
            if self.draw_by is not None and self.draw_by != i:
                self.draw_by = None
            return
        mv = a.get("move")
        if mv is None:
            return
        if i != self.side():
            raise ValueError("نوبت تو نیست.")
        try:
            mv = str(mv)
            fr, to = idx(mv[0:2]), idx(mv[2:4])
            promo = mv[4].lower() if len(mv) > 4 else None
        except (ValueError, IndexError):
            raise ValueError("حرکت نامعتبر است.")
        move = None
        for m in self.legal():
            if m[0] == fr and m[1] == to and ((m[2] or None) == (promo or None) or (m[2] == "q" and not promo)):
                move = m
                break
        if move is None:
            raise ValueError("این حرکت قانونی نیست.")
        # ساعت
        self.clock[i] = self.clock[i] - (now - self.turn_t) + INC
        self.turn_t = now
        self.pos.apply(move)
        self.pos._count()
        self._legal = None
        self.last = [move[0], move[1]]
        self.moves.append(sq(move[0]) + sq(move[1]) + (move[2] or ""))
        self.draw_by = None
        self._status()

    def _status(self):
        p = self.pos
        leg = self.legal()
        if not leg:
            self.over = True
            if p.in_check():
                self.winner, self.reason = 1 - self.side(), "mate"
            else:
                self.winner, self.reason = -1, "stalemate"
        elif p.insufficient():
            self.over, self.winner, self.reason = True, -1, "material"
        elif p.half >= 100:
            self.over, self.winner, self.reason = True, -1, "fifty"
        elif p.rep.get(p.key(), 0) >= 3:
            self.over, self.winner, self.reason = True, -1, "repeat"

    def snapshot(self, you: int, now: float):
        self.step_to(now)
        i = self.side()
        rem = list(self.clock)
        if not self.over:
            rem[i] = max(0.0, rem[i] - (now - self.turn_t))
        legal = []
        if not self.over and you == i:
            legal = [sq(m[0]) + sq(m[1]) + (m[2] or "") for m in self.legal()]
        chk = -1
        if not self.over or self.reason == "mate":
            if self.pos.in_check():
                chk = self.pos.king_sq(self.pos.turn == "w")
        return {"k": "chess", "t": round(now, 3), "board": "".join(self.pos.b), "turn": i, "you": you, "legal": legal, "last": self.last,
                "check": chk, "clock": [int(c * 1000) for c in rem], "over": self.over, "winner": self.winner, "reason": self.reason,
                "draw": self.draw_by, "moves": self.moves[-14:], "n": len(self.moves), "left": 0}
