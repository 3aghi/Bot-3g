"""سرگرمی مینی‌اپ — بازی «انفجار» با «سکهٔ سرگرمی».

اصل‌ها
• سکهٔ سرگرمی یک دارایی کاملاً جدا از تون و استارز است: خریدنی نیست، برداشت‌شدنی نیست، به تون/استارز تبدیل نمی‌شود
  و هیچ‌جای کیف پول واقعی را لمس نمی‌کند. مالک آن را رایگان می‌دهد (رویداد) و با یک دکمه صفرش می‌کند.
• نتیجهٔ هر راند قبل از شروع، با seed تصادفی ثابت می‌شود و فقط hash آن پیش از راند نمایش داده می‌شود؛ seed بعد از ترکیدن
  آشکار می‌شود (قابل راستی‌آزمایی). نتیجه هیچ‌وقت به مقدار شرط‌ها یا بازیکنان وابسته نیست.
• هیچ تسک پس‌زمینه‌ای نیست: وضعیت راند با ساعت سرور و هنگام هر درخواست جلو می‌رود (رم و CPU ناچیز).
"""
from __future__ import annotations

import hashlib
import hmac
import math
import re
import secrets
import time

EDGE = 0.03                 # سهم خانه در توزیع ضریب (برای سکهٔ بی‌ارزش؛ بازده ≈ ۹۷٪)
RATE = 0.12                 # ضریب = e^(RATE·t) — ۲× حدود ۶ ثانیه، ۱۰۰× حدود ۳۸ ثانیه
BET_SECS = 5.0
CRASH_SHOW_SECS = 3.0
MAX_CRASH = 10000.0
HISTORY = 20
_EMOJI = re.compile("[\U0001F000-\U0001FFFF☀-➿⬀-⯿←-⇿️‍]")


def crash_point(seed: str) -> float:
    """نقطهٔ ترکیدن از seed (HMAC): توزیع استاندارد crash با سهم خانهٔ EDGE. حداقل ۱.۰۰."""
    h = hmac.new(seed.encode(), b"crash", hashlib.sha256).hexdigest()
    r = int(h[:13], 16) / float(16 ** 13)
    m = (1 - EDGE) / (1 - r) if r < 1 else MAX_CRASH
    return max(1.0, min(MAX_CRASH, math.floor(m * 100) / 100))


def mult_at(t_fly: float) -> float:
    return math.exp(RATE * max(0.0, t_fly))


def flight_secs(crash: float) -> float:
    return math.log(crash) / RATE if crash > 1 else 0.0


def clean_name(s) -> str:
    s = re.sub(r"\s+", " ", _EMOJI.sub("", str(s or ""))).strip()
    return (s[:14] or "کاربر")


class Round:
    def __init__(self, rid: int, t0: float):
        self.id = rid
        self.seed = secrets.token_hex(16)
        self.hash = hashlib.sha256(self.seed.encode()).hexdigest()
        self.crash = crash_point(self.seed)
        self.t_bet = t0                           # شروع بازهٔ شرط‌بندی
        self.t_fly = t0 + BET_SECS                # شروع پرواز
        self.t_end = self.t_fly + flight_secs(self.crash)   # لحظهٔ ترکیدن
        self.t_next = self.t_end + CRASH_SHOW_SECS
        self.bets: dict[int, dict] = {}
        self.settled = False


class Fun:
    def __init__(self, CTX, clock=time.time):
        self.CTX, self.clock = CTX, clock
        self.round: Round | None = None
        self.history: list[float] = []
        self.next_id = 1
        self.ready = False
        self.next_q: dict[int, dict] = {}         # شرط «راند بعد»: وسط راند فعلی ثبت می‌شود و با شروع راند بعد خودکار اعمال می‌شود
        self.q_note: dict[int, str] = {}          # پیام یک‌باره برای کاربر (مثلاً سکهٔ کافی نبود)

    # ───────────── ذخیره‌سازی ─────────────
    def _db(self):
        return self.CTX.W._DB["ctx"]

    def ensure(self):
        if self.ready:
            return
        with self._db()() as c:
            c.executescript("CREATE TABLE IF NOT EXISTS fun_coins(user_id INTEGER PRIMARY KEY, balance INTEGER NOT NULL DEFAULT 0, epoch INTEGER NOT NULL DEFAULT 0);")
            for k, v in (("fun_enabled", "0"), ("fun_grant", "0"), ("fun_epoch", "0"), ("fun_max_bet", "1000")):
                c.execute("INSERT OR IGNORE INTO mk_settings(key,value) VALUES(?,?)", (k, v))
        self.ready = True

    def get(self, k, default=""):
        with self._db()() as c:
            r = c.execute("SELECT value FROM mk_settings WHERE key=?", (k,)).fetchone()
        return r["value"] if r else default

    def put(self, k, v):
        with self._db()() as c:
            c.execute("INSERT OR REPLACE INTO mk_settings(key,value) VALUES(?,?)", (k, str(v)))

    def enabled(self):
        self.ensure()
        return self.get("fun_enabled", "0") == "1"

    def coins(self, uid):
        """موجودی سکهٔ کاربر؛ اگر رویداد جدیدی شروع شده باشد هدیه یک‌بار اضافه می‌شود."""
        self.ensure()
        epoch, grant = int(self.get("fun_epoch", "0") or 0), int(self.get("fun_grant", "0") or 0)
        with self._db()() as c:
            r = c.execute("SELECT balance,epoch FROM fun_coins WHERE user_id=?", (int(uid),)).fetchone()
            bal = r["balance"] if r else 0
            if (not r or r["epoch"] != epoch):
                if grant > 0 and self.enabled():
                    bal += grant
                c.execute("INSERT OR REPLACE INTO fun_coins(user_id,balance,epoch) VALUES(?,?,?)", (int(uid), bal, epoch))
        return bal

    def _add(self, uid, delta):
        with self._db()() as c:
            c.execute("UPDATE fun_coins SET balance=MAX(balance+?,0) WHERE user_id=?", (int(delta), int(uid)))

    # ───────────── ماشین راند ─────────────
    def advance(self):
        """راند را با ساعت جلو می‌برد؛ راندهای تمام‌شده تسویه می‌شوند."""
        now = self.clock()
        if not self.enabled():
            if self.round:
                self._settle(self.round, force=True)
                self.round = None
            self.next_q.clear()
            return None
        r = self.round
        if r is None or now >= r.t_next + 60:        # اولین راند یا بعد از یک وقفهٔ طولانی: از همین لحظه
            if r is not None:
                self._settle(r)
            r = self.round = self._new_round(now)
        guard = 0
        while now >= r.t_next and guard < 200:
            self._settle(r)
            r = self.round = self._new_round(r.t_next)
            guard += 1
        if now >= r.t_end and not r.settled:
            self._settle(r)
        return r

    def _new_round(self, t0):
        r = Round(self._nid(), t0)
        for uid, q in list(self.next_q.items()):          # شرط‌های ثبت‌شده برای «راند بعد»
            self.next_q.pop(uid, None)
            try:
                if self.coins(uid) < q["amount"]:
                    self.q_note[uid] = "سکهٔ کافی برای شرط راند بعد نبود؛ شرط لغو شد."
                    continue
                self._add(uid, -q["amount"])
                r.bets[uid] = {"name": clean_name(q["name"]), "amount": q["amount"], "cash": None, "auto": q["auto"]}
            except Exception:
                continue
        return r

    def _nid(self):
        i, self.next_id = self.next_id, self.next_id + 1
        return i

    def _settle(self, r: Round, force=False):
        if r.settled:
            return
        r.settled = True
        for uid, b in r.bets.items():
            if b["cash"] is not None:
                continue
            if force:                         # بازی خاموش شد: شرط برگردانده می‌شود
                self._add(uid, b["amount"]); b["cash"] = None; b["refund"] = True
                continue
            a = b.get("auto")
            if a and a <= r.crash and a >= 1.01:
                b["cash"] = a
                self._add(uid, math.floor(b["amount"] * a))
        if not force:
            self.history = ([r.crash] + self.history)[:HISTORY]

    def phase(self, r, now=None):
        now = now or self.clock()
        if r is None:
            return "off"
        if now < r.t_fly:
            return "betting"
        if now < r.t_end:
            return "flying"
        return "crashed"

    # ───────────── عملیات کاربر ─────────────
    def bet(self, uid, name, amount, auto=None):
        r = self.advance()
        if not r:
            raise ValueError("سرگرمی فعلاً خاموش است.")
        if self.phase(r) != "betting":
            raise ValueError("زمان شرط‌بندی این راند تمام شد؛ راند بعد را صبر کن.")
        if uid in r.bets:
            raise ValueError("برای این راند قبلاً شرط بسته‌ای.")
        try:
            amount = int(amount)
        except (TypeError, ValueError):
            raise ValueError("مبلغ شرط نامعتبر است.")
        mx = int(self.get("fun_max_bet", "1000") or 1000)
        if amount < 1 or amount > mx:
            raise ValueError(f"مبلغ شرط باید بین ۱ تا {mx} سکه باشد.")
        a = None
        if auto not in (None, "", 0):
            try:
                a = float(auto)
            except (TypeError, ValueError):
                raise ValueError("ضریب برداشت خودکار نامعتبر است.")
            if not 1.01 <= a <= MAX_CRASH:
                raise ValueError("ضریب برداشت خودکار باید بین ۱.۰۱ و ۱۰۰۰۰ باشد.")
            a = math.floor(a * 100) / 100
        if self.coins(uid) < amount:
            raise ValueError("سکهٔ سرگرمی کافی نیست.")
        self._add(uid, -amount)
        r.bets[uid] = {"name": clean_name(name), "amount": amount, "cash": None, "auto": a}
        return r

    def _check_bet(self, amount, auto):
        try:
            amount = int(amount)
        except (TypeError, ValueError):
            raise ValueError("مبلغ شرط نامعتبر است.")
        mx = int(self.get("fun_max_bet", "1000") or 1000)
        if amount < 1 or amount > mx:
            raise ValueError(f"مبلغ شرط باید بین ۱ تا {mx} سکه باشد.")
        a = None
        if auto not in (None, "", 0):
            try:
                a = float(auto)
            except (TypeError, ValueError):
                raise ValueError("ضریب برداشت خودکار نامعتبر است.")
            if not 1.01 <= a <= MAX_CRASH:
                raise ValueError("ضریب برداشت خودکار باید بین ۱.۰۱ و ۱۰۰۰۰ باشد.")
            a = math.floor(a * 100) / 100
        return amount, a

    def queue_next(self, uid, name, amount, auto=None):
        """ثبت شرط برای راند بعدی (در هر لحظه، حتی وسط پرواز یا بعد از ترکیدن)."""
        r = self.advance()
        if not r:
            raise ValueError("سرگرمی فعلاً خاموش است.")
        amount, a = self._check_bet(amount, auto)
        if self.coins(uid) < amount:
            raise ValueError("سکهٔ سرگرمی کافی نیست.")
        self.next_q[uid] = {"name": name, "amount": amount, "auto": a}
        self.q_note.pop(uid, None)

    def cancel_next(self, uid):
        self.next_q.pop(uid, None)

    def cashout(self, uid):
        r = self.advance()
        now = self.clock()
        if not r or self.phase(r, now) != "flying":
            raise ValueError("الان نمی‌شود برداشت کرد.")
        b = r.bets.get(uid)
        if not b or b["cash"] is not None:
            raise ValueError("شرط فعالی برای برداشت نداری.")
        m = math.floor(mult_at(now - r.t_fly) * 100) / 100
        if m >= r.crash:
            raise ValueError("دیر شد؛ موشک ترکید.")
        b["cash"] = m
        self._add(uid, math.floor(b["amount"] * m))
        return m

    # ───────────── خروجی ─────────────
    def state(self, uid=None):
        self.ensure()
        r = self.advance()
        now = self.clock()
        out = {"enabled": self.enabled(), "now": int(now * 1000), "history": [round(x, 2) for x in self.history],
               "max_bet": int(self.get("fun_max_bet", "1000") or 1000), "phase": "off", "bets": []}
        if uid is not None:
            out["coins"] = self.coins(uid)
        if not r:
            return out
        ph = self.phase(r, now)
        out.update(phase=ph, round=r.id, hash=r.hash, bet_end=int(r.t_fly * 1000), fly_start=int(r.t_fly * 1000), next_at=int(r.t_next * 1000))
        if ph == "flying":
            out["mult"] = math.floor(mult_at(now - r.t_fly) * 100) / 100
        if ph == "crashed":
            out["crash"] = r.crash
            out["seed"] = r.seed
            out["mult"] = r.crash
        rows = []
        for u, b in r.bets.items():
            st = "live"
            profit = None
            if b["cash"] is not None:
                st, profit = "won", math.floor(b["amount"] * b["cash"]) - b["amount"]
            elif ph == "crashed" or r.settled:
                st, profit = "lost", -b["amount"]
            rows.append({"name": b["name"], "amount": b["amount"], "cash": b["cash"], "status": st, "profit": profit, "me": u == uid})
        rows.sort(key=lambda x: (-x["amount"]))
        out["bets"] = rows[:40]
        out["bettors"] = len(rows)
        if uid in r.bets:
            b = r.bets[uid]
            out["my"] = {"amount": b["amount"], "cash": b["cash"], "auto": b["auto"]}
        if uid in self.next_q:
            q = self.next_q[uid]
            out["next"] = {"amount": q["amount"], "auto": q["auto"]}
        if uid in self.q_note:
            out["note"] = self.q_note.pop(uid)
        return out

    # ───────────── مدیریت ─────────────
    def admin_state(self):
        self.ensure()
        with self._db()() as c:
            n, tot = c.execute("SELECT COUNT(*), COALESCE(SUM(balance),0) FROM fun_coins").fetchone()
        return {"enabled": self.enabled(), "grant": int(self.get("fun_grant", "0") or 0), "max_bet": int(self.get("fun_max_bet", "1000") or 1000),
                "epoch": int(self.get("fun_epoch", "0") or 0), "players": n, "circulation": tot}

    def admin(self, action, d):
        self.ensure()
        if action == "toggle":
            self.put("fun_enabled", "1" if d.get("on") else "0")
        elif action == "event":          # شروع رویداد: همه (یک‌بار) هدیه می‌گیرند
            try:
                g = int(d.get("grant") or 0)
                mx = d.get("max_bet")
                mx = int(self.get("fun_max_bet", "1000")) if mx in (None, "") else int(mx)
            except (TypeError, ValueError):
                raise ValueError("مقدار هدیه و سقف شرط باید عدد مثبت باشد.")
            if not 1 <= g <= 10 ** 9 or not 1 <= mx <= 10 ** 9:
                raise ValueError("مقدار هدیه و سقف شرط باید عدد مثبت باشد.")
            self.put("fun_grant", g); self.put("fun_max_bet", mx)
            self.put("fun_epoch", int(self.get("fun_epoch", "0") or 0) + 1)
            self.put("fun_enabled", "1")
        elif action == "reset":          # صفر کردن همهٔ سکه‌ها؛ هدیهٔ بعدی هم متوقف می‌شود
            with self._db()() as c:
                c.execute("DELETE FROM fun_coins")
            self.put("fun_grant", 0)
            self.put("fun_epoch", int(self.get("fun_epoch", "0") or 0) + 1)
            if self.round:
                self.round.bets.clear()
            self.next_q.clear()
        else:
            raise ValueError("عملیات نامعتبر است.")
        return self.admin_state()


def register(router, H):
    import factory_gate
    CTX, err, jr = H.CTX, H.err, H.jr
    gate = factory_gate.get(CTX)
    fun = Fun(CTX)
    _last = {}

    def _rate(uid, limit=40, window=10):
        now = time.time()
        q = _last.setdefault(uid, [])
        q[:] = [t for t in q if now - t < window]
        if len(q) >= limit:
            return False
        q.append(now)
        if len(_last) > 5000:
            _last.clear()
        return True

    async def state(req):
        u, uid = H.guard(req)
        g = await gate.check(uid, u)
        if not g["ok"]:
            return jr({"enabled": False, "phase": "off", "bets": [], "history": [], "gate": g})
        if not fun.enabled():
            fun.advance()                       # اگر تازه خاموش شده، شرط‌های باز برگردانده شوند
            return jr({"enabled": False, "phase": "off", "bets": [], "history": []})
        return jr(fun.state(uid))

    async def bet(req):
        u, uid = H.guard(req, True)
        d = await H.body(req)
        g = await gate.check(uid, u)
        if not g["ok"]:
            return err(factory_gate.blocked_text(g), 403)
        if not _rate(uid):
            return err("درخواست‌ها زیاد است؛ کمی صبر کن.", 429)
        try:
            fun.bet(uid, (u or {}).get("first_name") or (u or {}).get("username") or "", d.get("amount"), d.get("auto"))
        except ValueError as e:
            return err(str(e))
        return jr({"ok": True, "state": fun.state(uid)})

    async def nextbet(req):
        u, uid = H.guard(req, True)
        d = await H.body(req)
        g = await gate.check(uid, u)
        if not g["ok"]:
            return err(factory_gate.blocked_text(g), 403)
        if not _rate(uid):
            return err("درخواست‌ها زیاد است؛ کمی صبر کن.", 429)
        try:
            if d.get("cancel"):
                fun.cancel_next(uid)
            else:
                fun.queue_next(uid, (u or {}).get("first_name") or (u or {}).get("username") or "", d.get("amount"), d.get("auto"))
        except ValueError as e:
            return err(str(e))
        return jr({"ok": True, "state": fun.state(uid)})

    async def cashout(req):
        u, uid = H.guard(req, True)
        if not _rate(uid):
            return err("درخواست‌ها زیاد است؛ کمی صبر کن.", 429)
        try:
            m = fun.cashout(uid)
        except ValueError as e:
            return err(str(e))
        return jr({"ok": True, "mult": m, "state": fun.state(uid)})

    async def admin_get(req):
        _, uid = H.guard(req)
        H.owner_only(uid)
        return jr(fun.admin_state())

    async def admin_post(req):
        _, uid = H.guard(req, True)
        H.owner_only(uid)
        d = await H.body(req)
        try:
            st = fun.admin(str(d.get("action", "")), d)
        except ValueError as e:
            return err(str(e))
        CTX.M.audit(uid, "fun_" + str(d.get("action")), None, "")
        return jr({"ok": True, **st})

    router.add_get("/api/mini/fun/state", state)
    router.add_post("/api/mini/fun/bet", bet)
    router.add_post("/api/mini/fun/cashout", cashout)
    router.add_post("/api/mini/fun/next", nextbet)
    router.add_get("/api/mini/admin/fun", admin_get)
    router.add_post("/api/mini/admin/fun", admin_post)
    return fun
