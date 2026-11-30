"""سرگرمی مینی‌اپ — حریف‌یابی و امانت‌داری مشترک بازی‌های ۲ نفره (v30): دوئل بمب، نبرد تانک، شطرنج.

اصل‌ها
• ورودی هر بازی را مالک تعیین می‌کند (هم به استارز، هم به تون). بازیکنی که با تون وارد می‌شود و بازیکنی که با استارز وارد می‌شود
  با هم حریف می‌شوند؛ هر کس به ارز خودش پرداخت می‌کند و برنده هر دو ارز را (منهای مالیات) می‌گیرد. مالیات به حساب مالک می‌رود.
• امانت: ورودی هر نفر هنگام ورود از کیف پول کم می‌شود و ردّ منشأ ذخیره می‌شود؛ مساوی/لغو = بازگشت همان لات‌ها؛
  برد = جایزه؛ «سوختن» (فقط تانک: ربات‌ها هر دو را حذف کنند) = هیچ‌جا واریز نمی‌شود.
• مالیات کسری (استارز عدد صحیح است) انباشته می‌شود و هر وقت به ۱ واحد رسید از جایزهٔ همان بازی کم می‌شود.
• هیچ تسک پس‌زمینه‌ای نیست؛ وضعیت هر بازی با ساعت سرور و در هر درخواست جلو می‌رود. اگر سرور وسط بازی خاموش شود
  هنگام راه‌اندازی ورودی همهٔ بازی‌های نیمه‌کاره برگردانده می‌شود.
• مینی‌اپ فقط ~۲–۳ درخواست در ثانیه می‌فرستد و همهٔ درخواست‌های بازی از محدودکنندهٔ «۴۰ نوشتن در دقیقه» معاف‌اند
  (همان محدودکننده علت هنگ‌کردن بازی در v29 بود).
"""
from __future__ import annotations

import json
import logging
import random
import secrets
import time

import pvp_bomb
import pvp_chess
import pvp_tank
import pvp_ai
import factory_gate
from factory_fun import clean_name

log = logging.getLogger("pvp")

GAMES = {
    "duel": dict(title="دوئل بمب", eng=pvp_bomb.Game, secs=150, lo=60, hi=600, label="حداکثر زمان بازی (ثانیه)"),
    "tank": dict(title="نبرد تانک", eng=pvp_tank.Game, secs=150, lo=60, hi=600, label="حداکثر زمان بازی (ثانیه)"),
    "chess": dict(title="شطرنج", eng=pvp_chess.Game, secs=600, lo=60, hi=3600, label="زمان هر بازیکن (ثانیه)"),
}
QUEUE_STALE = 120.0                      # کاربر می‌تواند برای چت‌کردن مینی‌اپ را پایین بیاورد
LINK_TTL = 3600.0                        # بازی با لینک: بعد از یک ساعت بدون حریف، ورودی برمی‌گردد
CFG_TTL = 3.0


class Pvp:
    def __init__(self, CTX, clock=time.time):
        self.CTX, self.clock = CTX, clock
        self.W = CTX.W
        self.ready = False
        self.queues = {g: {} for g in GAMES}
        self.matches: dict = {}
        self.where: dict = {}          # uid → ("q", game) | ("l", code) | ("m", mid)
        self.links: dict = {}
        self.done: dict = {}
        self._cfg: dict = {}
        self.rng = random.SystemRandom()

    # ───────────── ذخیره‌سازی ─────────────
    def _db(self):
        return self.W._DB["ctx"]

    def ensure(self):
        if self.ready:
            return
        with self._db()() as c:
            c.executescript("""CREATE TABLE IF NOT EXISTS pvp_matches(
                id INTEGER PRIMARY KEY AUTOINCREMENT, game TEXT NOT NULL, status TEXT NOT NULL,
                p1 INTEGER, p2 INTEGER, cur1 TEXT, cur2 TEXT, stake1 INTEGER, stake2 INTEGER, used1 TEXT, used2 TEXT,
                winner INTEGER, tax_stars INTEGER NOT NULL DEFAULT 0, tax_ton INTEGER NOT NULL DEFAULT 0, reason TEXT,
                created_at REAL, ended_at REAL);""")
            for col in ("link TEXT", "taxpct REAL"):
                try:
                    c.execute("ALTER TABLE pvp_matches ADD COLUMN " + col)
                except Exception:
                    pass
            defaults = {"duel_enabled": "0", "duel_price_stars": "10", "duel_price_ton": "0", "duel_tax": "2", "duel_secs": "150",
                        "tank_enabled": "0", "tank_price_stars": "10", "tank_price_ton": "0", "tank_tax": "2", "tank_secs": "150",
                        "chess_enabled": "0", "chess_price_stars": "10", "chess_price_ton": "0", "chess_tax": "2", "chess_secs": "600",
                        "pvp_queue_on": "1", "pvp_link_on": "1", "pvp_link_tax": "3", "pvp_link_min_stars": "10", "pvp_link_min_ton": "0.1",
                        "pvp_ai_on": "1", "pvp_ai_bots": "[]", "pvp_ai_wait_min": "5", "pvp_ai_wait_max": "14",
                        "pvp_ai_pnl_stars": "0", "pvp_ai_pnl_ton": "0"}
            for k, v in defaults.items():
                c.execute("INSERT OR IGNORE INTO mk_settings(key,value) VALUES(?,?)", (k, v))
            rows = [dict(r) for r in c.execute("SELECT * FROM pvp_matches WHERE status IN ('queued','active')").fetchall()]
            legacy = []
            try:
                legacy = [dict(r) for r in c.execute("SELECT * FROM duel_matches WHERE status IN ('queued','active')").fetchall()]
            except Exception:
                pass
        self.ready = True
        for r in rows:                                        # بازماندهٔ توقف سرور ← بازگشت ورودی‌ها
            self._refund_row(r)
        for r in legacy:                                      # جدول قدیمی v29
            for uid, used in ((r["p1"], r["used1"]), (r["p2"], r["used2"])):
                if uid and used:
                    try:
                        self.W.refund(uid, r["cur"], json.loads(used))
                    except Exception:
                        pass
            with self._db()() as c:
                c.execute("UPDATE duel_matches SET status='cancelled_restart',ended_at=? WHERE id=?", (self.clock(), r["id"]))

    def _refund_row(self, r):
        for uid, cur, used in ((r["p1"], r["cur1"], r["used1"]), (r["p2"], r["cur2"], r["used2"])):
            if uid and used and cur:
                try:
                    self.W.refund(uid, cur, json.loads(used))
                except Exception:
                    log.exception("restart refund failed")
        with self._db()() as c:
            c.execute("UPDATE pvp_matches SET status='cancelled_restart',ended_at=? WHERE id=?", (self.clock(), r["id"]))

    # ───────────── تنظیمات (کش کوتاه؛ هر پولینگ نباید چند کوئری بزند) ─────────────
    def cfg(self, g):
        now = self.clock()
        c = self._cfg.get(g)
        if c and now - c[0] < CFG_TTL:
            return c[1]
        W = self.W
        spec = GAMES[g]

        def getf(k, d):
            try:
                return float(W.setting(f"{g}_{k}", str(d)))
            except ValueError:
                return float(d)
        prices = {}
        for cur in ("stars", "ton"):
            v = int(W.to_units(cur, W.setting(f"{g}_price_{cur}", "0")) or 0)
            if v > 0:
                prices[cur] = v
        d = dict(enabled=W.setting(f"{g}_enabled", "0") == "1", prices=prices, tax=max(0.0, min(30.0, getf("tax", 2))),
                 secs=int(max(spec["lo"], min(spec["hi"], getf("secs", spec["secs"])))))
        self._cfg[g] = (now, d)
        return d

    def sysc(self):
        """تنظیمات سراسری: صف عمومی، بازی با لینک و حداقل/مالیات مخصوص لینک."""
        now = self.clock()
        c = self._cfg.get("_sys")
        if c and now - c[0] < CFG_TTL:
            return c[1]
        W = self.W
        try:
            tax = max(0.0, min(30.0, float(W.setting("pvp_link_tax", "3"))))
        except ValueError:
            tax = 3.0
        mins = {}
        for cur in ("stars", "ton"):
            mins[cur] = max(1, int(W.to_units(cur, W.setting(f"pvp_link_min_{cur}", "0")) or 0))
        d = dict(queue_on=W.setting("pvp_queue_on", "1") == "1", link_on=W.setting("pvp_link_on", "1") == "1", link_tax=tax, link_min=mins)
        self._cfg["_sys"] = (now, d)
        return d

    def enabled(self, g):
        self.ensure()
        return self.cfg(g)["enabled"]

    def any_enabled(self):
        self.ensure()
        return [g for g in GAMES if self.cfg(g)["enabled"]]

    # ───────────── جارو ─────────────
    def sweep(self):
        self.ensure()
        now = self.clock()
        sysc = self.sysc()
        for code, e in list(self.links.items()):
            if now - e["t0"] > LINK_TTL or not sysc["link_on"] or not self.cfg(e["game"])["enabled"]:
                self._drop_link(code, "expired")
        for g, q in self.queues.items():
            if not self.cfg(g)["enabled"] or not sysc["queue_on"]:
                for uid in list(q):
                    self._leave_queue(uid, "off")
            for uid, e in list(q.items()):
                if now - e["seen"] > QUEUE_STALE:
                    self._leave_queue(uid, "stale")
        self._ai_match(now)
        for mid, m in list(self.matches.items()):
            eng = m["eng"]
            if eng.brains and getattr(eng, "kind", "") == "chess" and not eng.over:
                for _bi, _br in list(eng.brains.items()):
                    try:
                        _br.tick(eng, _bi, now)
                    except Exception:
                        log.exception("chess ai failed")
            if not eng.over and eng.t < now - 1.0:
                eng.step_to(now)
            if not eng.over and now >= getattr(eng, "deadline", 9e18):
                eng.step_to(now)
            if eng.over:
                self._finish(mid)

    def _leave_queue(self, uid, why):
        w = self.where.get(uid)
        if not w or w[0] != "q":
            return False
        e = self.queues[w[1]].pop(uid, None)
        self.where.pop(uid, None)
        if not e:
            return False
        try:
            self.W.refund(uid, e["cur"], e["used"])
        except Exception:
            log.exception("queue refund failed")
        with self._db()() as c:
            c.execute("UPDATE pvp_matches SET status=?,ended_at=? WHERE id=?", ("cancelled_" + why, self.clock(), e["mid"]))
        return True

    def _drop_link(self, code, why):
        e = self.links.pop(code, None)
        if not e:
            return False
        self.where.pop(e["uid"], None)
        try:
            self.W.refund(e["uid"], e["cur"], e["used"])
        except Exception:
            log.exception("link refund failed")
        with self._db()() as c:
            c.execute("UPDATE pvp_matches SET status=?,ended_at=? WHERE id=?", ("cancelled_" + why, self.clock(), e["mid"]))
        return True

    # ───────────── ورود به صف ─────────────
    def join(self, uid, name, game, cur):
        self.ensure()
        if game not in GAMES:
            raise ValueError("بازی نامعتبر است.")
        self.sweep()
        cfg = self.cfg(game)
        if not cfg["enabled"]:
            raise ValueError(f"بخش «{GAMES[game]['title']}» الان فعال نیست.")
        if not self.sysc()["queue_on"]:
            raise ValueError("حریف‌یابی خودکار فعلاً خاموش است؛ با «بازی با لینک» برای دوستت بازی بساز.")
        if uid in self.where:
            raise ValueError("همین الان در یک بازی یا صف هستی.")
        stake = cfg["prices"].get(cur)
        if not stake:
            raise ValueError("این ارز برای این بازی فعال نیست.")
        used = self.W.spend(uid, cur, stake, f"ورودی {GAMES[game]['title']}", "pvp")
        if used is None:
            raise ValueError("موجودی کافی نیست.")
        self.done.pop(uid, None)
        name = clean_name(name)
        now = self.clock()
        q = self.queues[game]
        opp = next((o for o in q.values() if o["uid"] != uid), None)
        if not opp:
            with self._db()() as c:
                mid = c.execute("INSERT INTO pvp_matches(game,status,p1,cur1,stake1,used1,created_at) VALUES(?,?,?,?,?,?,?)",
                                (game, "queued", uid, cur, stake, json.dumps(used), now)).lastrowid
            q[uid] = dict(uid=uid, name=name, cur=cur, stake=stake, used=used, seen=now, t0=now, mid=mid, bot_at=now + self._ai_delay())
            self.where[uid] = ("q", game)
            return "queued"
        del q[opp["uid"]]
        me = dict(uid=uid, name=name, cur=cur, stake=stake, used=used)
        with self._db()() as c:
            c.execute("UPDATE pvp_matches SET status='active',p2=?,cur2=?,stake2=?,used2=? WHERE id=?",
                      (uid, cur, stake, json.dumps(used), opp["mid"]))
        self._start(game, [opp, me], opp["mid"], now, cfg["tax"], "q")
        return "playing"

    def _start(self, game, ents, mid, now, tax_pct, tax_key):
        if game == "chess" and random.SystemRandom().random() < 0.5:
            ents.reverse()
        eng = GAMES[game]["eng"](now, self.cfg(game)["secs"], seed=random.SystemRandom().random())
        self.matches[mid] = dict(id=mid, game=game, eng=eng, ents=ents, uids=[e["uid"] for e in ents], names=[e["name"] for e in ents],
                                 seen=[now, now], t0=now, fails=0, tax_pct=tax_pct, tax_key=tax_key)
        for k, e in enumerate(ents):
            if e.get("bot"):
                eng.brains[k] = pvp_ai.make(game, e["skill"], e["acc"], seed=self.rng.random())
            else:
                self.where[e["uid"]] = ("m", mid)

    # ───────────── حریف هوش مصنوعی (v32)
    def ai_bots(self):
        try:
            arr = json.loads(self.W.setting("pvp_ai_bots", "[]") or "[]")
        except ValueError:
            arr = []
        out = []
        for b in arr if isinstance(arr, list) else []:
            try:
                out.append(dict(id=int(b["id"]), name=clean_name(str(b["name"])), skill=max(0, min(100, int(b["skill"]))), acc=max(0, min(100, int(b["acc"]))),
                                games=[g for g in b.get("games", []) if g in GAMES], on=bool(b.get("on", True))))
            except (KeyError, ValueError, TypeError):
                continue
        return out

    def _ai_delay(self):
        try:
            lo = max(1.0, float(self.W.setting("pvp_ai_wait_min", "5")))
            hi = max(lo, float(self.W.setting("pvp_ai_wait_max", "14")))
        except ValueError:
            lo, hi = 5.0, 14.0
        return self.rng.uniform(lo, hi)

    def _ai_match(self, now):
        """بازیکن تنها در صف بعد از چند ثانیهٔ تصادفی به یکی از حریف‌های هوش مصنوعیِ آزاد وصل می‌شود."""
        if self.W.setting("pvp_ai_on", "1") != "1":
            return
        due = [(g, e) for g, q in self.queues.items() for e in q.values() if e.get("bot_at") and now >= e["bot_at"] and self.cfg(g)["enabled"]]
        if not due:
            return
        bots = [b for b in self.ai_bots() if b["on"]]
        if not bots:
            return
        busy = {e["bid"] for m in self.matches.values() for e in m["ents"] if e.get("bot")}
        for g, e in due:
            free = [b for b in bots if g in b["games"] and b["id"] not in busy]
            if not free or e["uid"] not in self.queues[g]:
                continue
            b = self.rng.choice(free)
            busy.add(b["id"])
            del self.queues[g][e["uid"]]
            ent = dict(uid=-b["id"], name=b["name"], cur=e["cur"], stake=e["stake"], used=[], bot=True, bid=b["id"], skill=b["skill"], acc=b["acc"])
            with self._db()() as c:
                c.execute("UPDATE pvp_matches SET status='active',p2=?,cur2=?,stake2=?,used2=? WHERE id=?", (-b["id"], e["cur"], e["stake"], "[]", e["mid"]))
            self._start(g, [e, ent], e["mid"], now, self.cfg(g)["tax"], "q")

    def _pnl(self, cur, delta):
        if not delta:
            return
        try:
            with self.W.tx() as c:
                r = c.execute("SELECT value FROM mk_settings WHERE key=?", (f"pvp_ai_pnl_{cur}",)).fetchone()
                v = int(float(r["value"] or 0)) if r else 0
                c.execute("INSERT INTO mk_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", (f"pvp_ai_pnl_{cur}", str(v + delta)))
        except Exception:
            log.exception("pnl failed")

    # ───────────── بازی با لینک ─────────────
    def _units(self, cur, v):
        try:
            return int(self.W.to_units(cur, str(v).replace(",", ".")) or 0)
        except Exception:
            return 0

    def create_link(self, uid, name, game, cur, amount):
        self.ensure()
        if game not in GAMES:
            raise ValueError("بازی نامعتبر است.")
        self.sweep()
        sysc = self.sysc()
        if not sysc["link_on"]:
            raise ValueError("بازی با لینک فعلاً خاموش است.")
        if not self.cfg(game)["enabled"]:
            raise ValueError(f"بخش «{GAMES[game]['title']}» الان فعال نیست.")
        if cur not in ("stars", "ton"):
            raise ValueError("ارز نامعتبر است.")
        if uid in self.where:
            raise ValueError("همین الان در یک بازی یا صف هستی.")
        stake = self._units(cur, amount)
        lo = sysc["link_min"][cur]
        if stake < lo:
            raise ValueError(f"حداقل ورودی این بازی {self._fmt(cur, lo)} {'استارز' if cur == 'stars' else 'تون'} است.")
        if stake > self._units(cur, "100000" if cur == "stars" else "1000"):
            raise ValueError("مبلغ بیش از حد بزرگ است.")
        used = self.W.spend(uid, cur, stake, f"ورودی {GAMES[game]['title']} (بازی با لینک)", "pvp")
        if used is None:
            raise ValueError("موجودی کافی نیست.")
        self.done.pop(uid, None)
        now = self.clock()
        code = secrets.token_urlsafe(6).replace("-", "a").replace("_", "b")
        with self._db()() as c:
            mid = c.execute("INSERT INTO pvp_matches(game,status,p1,cur1,stake1,used1,created_at,link,taxpct) VALUES(?,?,?,?,?,?,?,?,?)",
                            (game, "queued", uid, cur, stake, json.dumps(used), now, code, sysc["link_tax"])).lastrowid
        self.links[code] = dict(code=code, uid=uid, name=clean_name(name), game=game, cur=cur, stake=stake, used=used, mid=mid, t0=now)
        self.where[uid] = ("l", code)
        return code

    def link_info(self, code):
        self.ensure()
        self.sweep()
        e = self.links.get(code)
        if not e:
            return None
        sysc = self.sysc()
        pot = e["stake"] * 2
        tax = int(pot * sysc["link_tax"] // 100) if pot * sysc["link_tax"] >= 100 else 0
        return {"code": code, "game": e["game"], "title": GAMES[e["game"]]["title"], "cur": e["cur"], "stake": self._fmt(e["cur"], e["stake"]), "creator": e["name"],
                "tax": sysc["link_tax"], "prize": self._fmt(e["cur"], pot - tax), "expires": int(e["t0"] + LINK_TTL - self.clock())}

    def join_link(self, uid, name, code):
        self.ensure()
        self.sweep()
        e = self.links.get(code)
        if not e:
            raise ValueError("این بازی دیگر وجود ندارد (لغو شده، شروع شده یا منقضی شده).")
        if e["uid"] == uid:
            raise ValueError("این بازی را خودت ساخته‌ای؛ لینک را برای دوستت بفرست.")
        if uid in self.where:
            raise ValueError("همین الان در یک بازی یا صف هستی.")
        game = e["game"]
        if not self.cfg(game)["enabled"] or not self.sysc()["link_on"]:
            raise ValueError("این بازی الان فعال نیست.")
        used = self.W.spend(uid, e["cur"], e["stake"], f"ورودی {GAMES[game]['title']} (بازی با لینک)", "pvp")
        if used is None:
            raise ValueError("موجودی کافی نیست.")
        self.done.pop(uid, None)
        del self.links[code]
        now = self.clock()
        me = dict(uid=uid, name=clean_name(name), cur=e["cur"], stake=e["stake"], used=used)
        opp = dict(uid=e["uid"], name=e["name"], cur=e["cur"], stake=e["stake"], used=e["used"])
        with self._db()() as c:
            c.execute("UPDATE pvp_matches SET status='active',p2=?,cur2=?,stake2=?,used2=? WHERE id=?", (uid, e["cur"], e["stake"], json.dumps(used), e["mid"]))
        self._start(game, [opp, me], e["mid"], now, self.sysc()["link_tax"], "link")
        return game

    def cancel(self, uid):
        self.sweep()
        w = self.where.get(uid)
        if w and w[0] == "l":
            return self._drop_link(w[1], "user")
        return self._leave_queue(uid, "user")

    # ───────────── ورودی بازی ─────────────
    def act(self, uid, payload):
        w = self.where.get(uid)
        if not w or w[0] != "m":
            return
        m = self.matches.get(w[1])
        if not m:
            return
        i = m["uids"].index(uid)
        now = self.clock()
        m["seen"][i] = now
        try:
            m["eng"].act(i, payload, now)
        finally:
            if m["eng"].over:
                self._finish(m["id"])

    # ───────────── تسویه ─────────────
    def _tax(self, c, game, cur, pot, pct=None, kind="q"):
        """مالیات برای یک ارز (با انباشت کسر). حریف‌یابی: مالیات خود بازی؛ بازی با لینک: مالیات مخصوص لینک. داخل تراکنش c."""
        key = f"pvp_carry_{'link' if kind == 'link' else game}_{cur}"
        pct = self.cfg(game)["tax"] if pct is None else pct
        r = c.execute("SELECT value FROM mk_settings WHERE key=?", (key,)).fetchone()
        carry = int(float(r["value"] or 0)) if r else 0
        carry += int(pot * round(pct * 100))
        tax = min(carry // 10000, max(pot - 1, 0))
        carry -= tax * 10000
        c.execute("INSERT INTO mk_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", (key, str(carry)))
        return tax

    def _finish(self, mid):
        m = self.matches.get(mid)
        if not m:
            return
        eng, game, ents = m["eng"], m["game"], m["ents"]
        W = self.W
        w = eng.winner
        pot, tax = {}, {}
        outcome = "draw"
        try:
            hum = [e for e in ents if not e.get("bot")]
            if w in (0, 1):
                outcome = "win"
                wu, lu = m["uids"][w], m["uids"][1 - w]
                for e in ents:
                    pot[e["cur"]] = pot.get(e["cur"], 0) + e["stake"]
                if ents[w].get("bot"):                           # حریف هوش مصنوعی برد: ورودی کاربر برای مالک می‌ماند
                    for e in hum:
                        self._pnl(e["cur"], e["stake"])
                else:
                    with W.tx() as c:
                        for cur, p in pot.items():
                            tax[cur] = self._tax(c, game, cur, p, m["tax_pct"], m["tax_key"])
                            parts = [x for e in ents if e["cur"] == cur for x in (W.parts_of(e["used"]) or [(0, e["stake"])])]
                            W._credit_split(c, wu, cur, p - tax[cur], parts, "game", lu, f"برد {GAMES[game]['title']} (جایزهٔ دو ورودی)", f"pvp{mid}", kind="game_win")
                            if tax[cur] > 0 and W._DB.get("owner"):
                                W._credit(c, W._DB["owner"], cur, tax[cur], "deposit", 0, f"مالیات {GAMES[game]['title']}{' (لینک)' if m['tax_key'] == 'link' else ''} #{mid}", f"pvp{mid}", kind="commission")
                    for e in ents:
                        if e.get("bot"):
                            self._pnl(e["cur"], -(e["stake"] - tax.get(e["cur"], 0)))
            elif w == 2:                                          # ربات‌ها برنده‌اند: ورودی هر دو می‌سوزد
                outcome = "burn"
                for e in ents:
                    pot[e["cur"]] = pot.get(e["cur"], 0) + e["stake"]
                for e in hum:
                    if any(x.get("bot") for x in ents):
                        self._pnl(e["cur"], e["stake"])
            else:                                                  # مساوی ← بازگشت ورودی هر کس به ارز خودش
                for e in hum:
                    W.refund(e["uid"], e["cur"], e["used"])
        except Exception:
            m["fails"] += 1
            log.exception("pvp settle failed (try %s)", m["fails"])
            if m["fails"] >= 5:                                   # تسویه ممکن نشد: ورودی‌ها برگردانده شود
                for e in ents:
                    if e.get("bot"):
                        continue
                    try:
                        W.refund(e["uid"], e["cur"], e["used"])
                    except Exception:
                        pass
                outcome, w, pot, tax = "draw", -1, {}, {}
            else:
                return
        self.matches.pop(mid, None)
        for u in m["uids"]:
            self.where.pop(u, None)
        with self._db()() as c:
            c.execute("UPDATE pvp_matches SET status=?,winner=?,tax_stars=?,tax_ton=?,reason=?,ended_at=? WHERE id=?",
                      ("done" if outcome in ("win", "draw") else outcome, m["uids"][w] if w in (0, 1) else None, tax.get("stars", 0), tax.get("ton", 0),
                       eng.reason, self.clock(), mid))
        now = self.clock()
        res = dict(mid=mid, game=game, outcome=outcome, winner=w, reason=eng.reason, names=m["names"], uids=m["uids"], pot=pot, tax=tax,
                   cur=[e["cur"] for e in ents], stake=[e["stake"] for e in ents], t=now,
                   snap=[eng.snapshot(0, now), eng.snapshot(1, now)])
        self.done[m["uids"][0]] = self.done[m["uids"][1]] = res
        if len(self.done) > 2000:
            for k, _ in sorted(self.done.items(), key=lambda kv: kv[1]["t"])[:1000]:
                self.done.pop(k, None)

    # ───────────── وضعیت برای کاربر ─────────────
    def busy(self, uid):
        """بازی‌ای که کاربر الان در صف یا وسط آن است (یا None)."""
        w = self.where.get(uid)
        if not w:
            return None
        if w[0] == "q":
            return w[1]
        if w[0] == "l":
            e = self.links.get(w[1])
            return e["game"] if e else None
        m = self.matches.get(w[1])
        return m["game"] if m else None

    def _fmt(self, cur, v):
        return self.W.fmt(cur, v, icon=False)

    def lobby(self, game, uid):
        cfg = self.cfg(game)
        return {"game": game, "title": GAMES[game]["title"], "enabled": cfg["enabled"], "prices": {c: self._fmt(c, v) for c, v in cfg["prices"].items()},
                "tax": cfg["tax"], "secs": cfg["secs"], "waiting": len(self.queues[game])}

    def sysinfo(self):
        s = self.sysc()
        return {"queue_on": s["queue_on"], "link_on": s["link_on"], "link_tax": s["link_tax"], "link_min": {c: self._fmt(c, v) for c, v in s["link_min"].items()}}

    def state(self, uid, game):
        self.ensure()
        self.sweep()
        now = self.clock()
        out = self.lobby(game, uid)
        out["now"] = int(now * 1000)
        out["sys"] = self.sysinfo()
        w = self.where.get(uid)
        if w and w[0] == "l":
            e = self.links.get(w[1])
            if e:
                out["me"] = {"status": "link", "game": e["game"], "code": e["code"], "cur": e["cur"], "stake": self._fmt(e["cur"], e["stake"]),
                             "left": int(e["t0"] + LINK_TTL - now), "tax": self.sysc()["link_tax"]}
                return out
        if w and w[0] == "q":
            e = self.queues[w[1]].get(uid)
            if e:
                e["seen"] = now
                out["me"] = {"status": "queued", "game": w[1], "cur": e["cur"], "waited": int(now - e["t0"])}
                return out
        if w and w[0] == "m":
            m = self.matches.get(w[1])
            if m:
                i = m["uids"].index(uid)
                m["seen"][i] = now
                eng = m["eng"]
                eng.step_to(now)
                if eng.over:
                    self._finish(m["id"])
                else:
                    pot = {}
                    for e in m["ents"]:
                        pot[e["cur"]] = pot.get(e["cur"], 0) + e["stake"]
                    out["me"] = {"status": "playing", "game": m["game"], "names": m["names"], "you": i, "mid": m["id"],
                                 "cur": [e["cur"] for e in m["ents"]], "pot": {c: self._fmt(c, v) for c, v in pot.items()},
                                 "snap": eng.snapshot(i, now)}
                    return out
        d = self.done.get(uid)
        if d and now - d["t"] < 900:
            i = d["uids"].index(uid)
            wn = d["winner"]
            res = "win" if wn == i else "burn" if d["outcome"] == "burn" else "draw" if wn == -1 else "lose"
            out["me"] = {"status": "done", "mid": d["mid"], "game": d["game"], "names": d["names"], "you": i, "result": res, "reason": d["reason"], "snap": d["snap"][i],
                         "pot": {c: self._fmt(c, v) for c, v in d["pot"].items()}, "tax": {c: self._fmt(c, v) for c, v in d["tax"].items()},
                         "prize": {c: self._fmt(c, d["pot"][c] - d["tax"].get(c, 0)) for c in d["pot"]} if res == "win" else {},
                         "mycur": d["cur"][i]}
            out["bal"] = self.W.balances(uid)
            return out
        out["me"] = {"status": "idle"}
        out["bal"] = self.W.balances(uid)
        return out

    # ───────────── مدیر ─────────────
    def admin_state(self):
        self.ensure()
        res = {}
        with self._db()() as c:
            for g in GAMES:
                n = c.execute("SELECT COUNT(*) FROM pvp_matches WHERE game=? AND status='done'", (g,)).fetchone()[0]
                dec = c.execute("SELECT COUNT(*) FROM pvp_matches WHERE game=? AND status='done' AND winner IS NOT NULL", (g,)).fetchone()[0]
                burned = c.execute("SELECT COUNT(*) FROM pvp_matches WHERE game=? AND status='burned'", (g,)).fetchone()[0]
                ts, tt = c.execute("SELECT COALESCE(SUM(tax_stars),0),COALESCE(SUM(tax_ton),0) FROM pvp_matches WHERE game=?", (g,)).fetchone()
                res[g] = {"title": GAMES[g]["title"], "enabled": self.cfg(g)["enabled"], "price_stars": self.W.setting(f"{g}_price_stars", "0"),
                          "price_ton": self.W.setting(f"{g}_price_ton", "0"), "tax": self.W.setting(f"{g}_tax", "2"), "secs": self.W.setting(f"{g}_secs", str(GAMES[g]["secs"])),
                          "secs_label": GAMES[g]["label"], "matches": n, "decided": dec, "burned": burned,
                          "tax_total": {"stars": self._fmt("stars", ts), "ton": self._fmt("ton", tt)},
                          "waiting": len(self.queues[g]), "playing": sum(1 for m in self.matches.values() if m["game"] == g)}
        return res

    def admin_ai(self):
        self.ensure()
        W = self.W
        busy = {e["bid"] for m in self.matches.values() for e in m["ents"] if e.get("bot")}
        pnl = {c: self._fmt(c, int(float(W.setting(f"pvp_ai_pnl_{c}", "0") or 0))) for c in ("stars", "ton")}
        pnlraw = {c: int(float(W.setting(f"pvp_ai_pnl_{c}", "0") or 0)) for c in ("stars", "ton")}
        return {"on": W.setting("pvp_ai_on", "1") == "1", "wait_min": W.setting("pvp_ai_wait_min", "5"), "wait_max": W.setting("pvp_ai_wait_max", "14"),
                "bots": [dict(b, busy=b["id"] in busy) for b in self.ai_bots()], "pnl": pnl, "pnl_raw": pnlraw,
                "games": {g: GAMES[g]["title"] for g in GAMES}}

    def admin_ai_set(self, d):
        self.ensure()
        W = self.W
        act = str(d.get("action", ""))
        if act == "settings":
            W.set_setting("pvp_ai_on", "1" if d.get("on") else "0")
            try:
                lo, hi = float(d.get("wait_min", 5)), float(d.get("wait_max", 14))
            except (TypeError, ValueError):
                raise ValueError("زمان انتظار نامعتبر است.")
            if not (1 <= lo <= hi <= 120):
                raise ValueError("زمان انتظار باید بین ۱ تا ۱۲۰ ثانیه و کمینه ≤ بیشینه باشد.")
            W.set_setting("pvp_ai_wait_min", str(lo))
            W.set_setting("pvp_ai_wait_max", str(hi))
        elif act == "save":
            name = clean_name(str(d.get("name", "")))
            if len(str(d.get("name", "")).strip()) < 2:
                raise ValueError("نام حریف را بنویس (مثل یک کاربر واقعی).")
            try:
                skill, acc = int(float(d.get("skill"))), int(float(d.get("acc")))
            except (TypeError, ValueError):
                raise ValueError("درصد هوش و دقت را عدد بده.")
            if not (0 <= skill <= 100 and 0 <= acc <= 100):
                raise ValueError("درصدها باید بین ۰ تا ۱۰۰ باشند.")
            games = [g for g in (d.get("games") or []) if g in GAMES]
            if not games:
                raise ValueError("حداقل یک بازی را انتخاب کن.")
            arr = self.ai_bots()
            bid = d.get("id")
            if bid:
                it = next((b for b in arr if b["id"] == int(bid)), None)
                if not it:
                    raise ValueError("این حریف وجود ندارد.")
                it.update(name=name, skill=skill, acc=acc, games=games, on=bool(d.get("on", True)))
            else:
                if len(arr) >= 60:
                    raise ValueError("حداکثر ۶۰ حریف.")
                arr.append(dict(id=max([b["id"] for b in arr] + [0]) + 1, name=name, skill=skill, acc=acc, games=games, on=True))
            W.set_setting("pvp_ai_bots", json.dumps(arr, ensure_ascii=False))
        elif act == "delete":
            arr = [b for b in self.ai_bots() if b["id"] != int(d.get("id", 0))]
            W.set_setting("pvp_ai_bots", json.dumps(arr, ensure_ascii=False))
        elif act == "delete_all":
            W.set_setting("pvp_ai_bots", "[]")
        elif act == "reset_pnl":
            W.set_setting("pvp_ai_pnl_stars", "0")
            W.set_setting("pvp_ai_pnl_ton", "0")
        else:
            raise ValueError("عملیات نامعتبر.")

    def admin_sys(self):
        s = self.sysc()
        W = self.W
        return {"queue_on": s["queue_on"], "link_on": s["link_on"], "link_tax": W.setting("pvp_link_tax", "3"), "link_min_stars": W.setting("pvp_link_min_stars", "10"),
                "link_min_ton": W.setting("pvp_link_min_ton", "0.1"), "links_open": len(self.links)}

    def admin_sys_set(self, action, d):
        self.ensure()
        W = self.W
        if action == "toggle_queue":
            W.set_setting("pvp_queue_on", "1" if d.get("on") else "0")
        elif action == "toggle_link":
            W.set_setting("pvp_link_on", "1" if d.get("on") else "0")
        elif action == "set":
            def num(k, lo, hi):
                v = d.get(k)
                if v is None or str(v).strip() == "":
                    return None
                try:
                    x = float(str(v).replace(",", "."))
                except ValueError:
                    raise ValueError("عدد نامعتبر.")
                if not lo <= x <= hi:
                    raise ValueError(f"مقدار باید بین {lo} و {hi} باشد.")
                return x
            for k, lo, hi in (("link_tax", 0, 30), ("link_min_stars", 1, 100000), ("link_min_ton", 0.001, 1000)):
                v = num(k, lo, hi)
                if v is not None:
                    W.set_setting("pvp_" + k, v)
        else:
            raise ValueError("عملیات نامعتبر.")
        self._cfg.pop("_sys", None)
        self.sweep()

    def admin(self, game, action, d):
        self.ensure()
        if game not in GAMES:
            raise ValueError("بازی نامعتبر.")
        if action == "toggle":
            self.W.set_setting(f"{game}_enabled", "1" if d.get("on") else "0")
        elif action == "set":
            def num(k, lo, hi, cast=float):
                v = d.get(k)
                if v is None or str(v).strip() == "":
                    return None
                try:
                    x = cast(str(v).replace(",", "."))
                except ValueError:
                    raise ValueError("عدد نامعتبر.")
                if not lo <= x <= hi:
                    raise ValueError(f"مقدار باید بین {lo} و {hi} باشد.")
                return x
            spec = GAMES[game]
            vals = (("price_stars", num("price_stars", 0, 100000, int)), ("price_ton", num("price_ton", 0, 1000)), ("tax", num("tax", 0, 30)),
                    ("secs", num("secs", spec["lo"], spec["hi"], int)))
            for k, v in vals:
                if v is not None:
                    self.W.set_setting(f"{game}_{k}", v)
        else:
            raise ValueError("عملیات نامعتبر.")
        self._cfg.pop(game, None)
        self.sweep()
        return self.admin_state()


def register(router, H):
    CTX, err, jr = H.CTX, H.err, H.jr
    pvp = Pvp(CTX)
    hits: dict = {}

    def _rate(uid, limit=45, window=5):
        now = time.time()
        q = hits.setdefault(uid, [])
        q[:] = [t for t in q if now - t < window]
        if len(q) >= limit:
            return False
        q.append(now)
        if len(hits) > 5000:
            hits.clear()
        return True

    def _name(u):
        return (u or {}).get("first_name") or (u or {}).get("username") or ""

    def _game(req):
        g = req.match_info.get("game", "")
        if g not in GAMES:
            raise ValueError("بازی نامعتبر است.")
        return g

    gate = factory_gate.get(CTX)

    async def gate_or_err(u, uid, force=False):
        g = await gate.check(uid, u, force)
        return g, (None if g["ok"] else err(factory_gate.blocked_text(g), 403))

    async def lobby(req):                         # برای تب سرگرمی: وضعیت همهٔ بازی‌ها در یک درخواست
        u, uid = H.guard(req)
        pvp.ensure()
        pvp.sweep()
        g = await gate.check(uid, u, req.query.get("force") == "1")
        out = {k: pvp.lobby(k, uid) for k in GAMES}
        return jr({"games": out, "busy": pvp.busy(uid), "sys": pvp.sysinfo(), "gate": g})

    async def link_get(req):
        u, uid = H.guard(req)
        info = pvp.link_info(req.match_info.get("code", ""))
        g = await gate.check(uid, u)
        if not info:
            return jr({"found": False, "gate": g})
        return jr({"found": True, "info": info, "gate": g, "bal": pvp.W.balances(uid), "busy": pvp.busy(uid)})

    async def link_join(req):
        u, uid = H.guard(req)
        _gt, bad = await gate_or_err(u, uid)
        if bad:
            return bad
        if not _rate(uid):
            return err("درخواست‌ها زیاد است.", 429)
        try:
            game = pvp.join_link(uid, _name(u), req.match_info.get("code", ""))
        except ValueError as e:
            return err(str(e))
        return jr({"ok": True, "game": game, "state": pvp.state(uid, game)})

    async def link_create(req):
        u, uid = H.guard(req)
        d = await H.body(req)
        try:
            game = _game(req)
        except ValueError as e:
            return err(str(e))
        _gt, bad = await gate_or_err(u, uid)
        if bad:
            return bad
        if not _rate(uid):
            return err("درخواست‌ها زیاد است.", 429)
        try:
            pvp.create_link(uid, _name(u), game, str(d.get("cur", "stars")), d.get("amount"))
        except ValueError as e:
            return err(str(e))
        return jr({"ok": True, "state": pvp.state(uid, game)})

    async def state(req):
        u, uid = H.guard(req)
        try:
            g = _game(req)
        except ValueError as e:
            return err(str(e))
        if not _rate(uid):
            return err("درخواست‌ها زیاد است.", 429)
        return jr(pvp.state(uid, g))

    async def join(req):
        u, uid = H.guard(req)
        d = await H.body(req)
        try:
            g = _game(req)
        except ValueError as e:
            return err(str(e))
        _gt, bad = await gate_or_err(u, uid)
        if bad:
            return bad
        if not _rate(uid):
            return err("درخواست‌ها زیاد است.", 429)
        try:
            st = pvp.join(uid, _name(u), g, str(d.get("cur", "stars")))
        except ValueError as e:
            return err(str(e))
        return jr({"ok": True, "status": st, "state": pvp.state(uid, g)})

    async def cancel(req):
        u, uid = H.guard(req)
        try:
            g = _game(req)
        except ValueError as e:
            return err(str(e))
        pvp.cancel(uid)
        return jr({"ok": True, "state": pvp.state(uid, g)})

    async def act(req):
        u, uid = H.guard(req)
        d = await H.body(req)
        try:
            g = _game(req)
        except ValueError as e:
            return err(str(e))
        if not _rate(uid):
            return err("درخواست‌ها زیاد است.", 429)
        try:
            pvp.act(uid, d if isinstance(d, dict) else {})
        except ValueError as e:
            return jr({"ok": False, "error": str(e), "state": pvp.state(uid, g)})
        return jr({"ok": True, "state": pvp.state(uid, g)})

    async def admin_get(req):
        _, uid = H.guard(req)
        H.owner_only(uid)
        return jr({"games": pvp.admin_state(), "sys": pvp.admin_sys(), "gate": gate.admin_state()})

    async def admin_post(req):
        _, uid = H.guard(req, True)
        H.owner_only(uid)
        d = await H.body(req)
        try:
            if d.get("game") == "sys":
                pvp.admin_sys_set(str(d.get("action", "")), d)
                if d.get("action") == "set" and ("channels" in d or "tag" in d):
                    gate.admin_set(d)
            elif d.get("game") == "gate":
                gate.admin_set(d)
            else:
                pvp.admin(str(d.get("game", "")), str(d.get("action", "")), d)
        except ValueError as e:
            return err(str(e))
        CTX.M.audit(uid, f"pvp_{d.get('game')}_{d.get('action')}", None, "")
        return jr({"ok": True, "games": pvp.admin_state(), "sys": pvp.admin_sys(), "gate": gate.admin_state()})

    router.add_get("/api/mini/pvp/lobby", lobby)
    router.add_get("/api/mini/pvp/link/{code}", link_get)
    router.add_post("/api/mini/pvp/link/{code}/join", link_join)
    router.add_post("/api/mini/pvp/{game}/link", link_create)
    router.add_get("/api/mini/pvp/{game}/state", state)
    router.add_post("/api/mini/pvp/{game}/join", join)
    router.add_post("/api/mini/pvp/{game}/cancel", cancel)
    router.add_post("/api/mini/pvp/{game}/act", act)
    async def ai_get(req):
        _, uid = H.guard(req)
        H.owner_only(uid)
        return jr(pvp.admin_ai())

    async def ai_post(req):
        _, uid = H.guard(req, True)
        H.owner_only(uid)
        d = await H.body(req)
        try:
            pvp.admin_ai_set(d)
        except ValueError as e:
            return err(str(e))
        CTX.M.audit(uid, f"pvp_ai_{d.get('action')}", None, "")
        return jr(pvp.admin_ai())

    router.add_get("/api/mini/admin/pvp/ai", ai_get)
    router.add_post("/api/mini/admin/pvp/ai", ai_post)
    router.add_get("/api/mini/admin/pvp", admin_get)
    router.add_post("/api/mini/admin/pvp", admin_post)
    return pvp
