# -*- coding: utf-8 -*-
"""خرید ری‌اکشن در بازار مینی‌اپ (معمولی، پرمیوم، خودکار) با اکانت‌های سلف همهٔ سلف‌سازها.

از «پل ری‌اکشن» موجود استفاده می‌کند (self_reaction_bridge.db): اکانت‌های سلف هر ۳۰ ثانیه فهرست استخرها (pool_map) را
می‌خوانند؛ مادر یک استخر مخصوص بازار (POOL) برای همهٔ سلف‌سازها ثبت می‌کند و کار را در صف همان پل می‌گذارد؛ پس هیچ
تغییری در ربات‌های فرزند لازم نیست. قیمت‌ها: کلید rx:<mode>:<cur> = قیمت هر ۱۰۰ ری‌اکشن (تون/استارز).
حالت خودکار: هر ~۴۵ ثانیه صفحهٔ وب عمومی کانال (t.me/s) خوانده می‌شود؛ هر پست جدید (حتی اگر بعداً حذف شده باشد) یک
پست حساب می‌شود و برای پست‌های موجود ری‌اکشن ثبت می‌شود تا سقف پست‌ها. ری‌اکشن ناموفق متناسب با مبلغ برمی‌گردد.
"""
from __future__ import annotations

import asyncio, json, logging, math, re, sqlite3, time, uuid
from pathlib import Path

POOL = 900_000_001                       # شناسهٔ استخر بازار در پل (بزرگ‌تر از هر شناسهٔ ربات)
MODES = ("normal", "premium", "auto")
MODE_NAME = {"normal": "ری‌اکشن معمولی", "premium": "ری‌اکشن پرمیوم", "auto": "ری‌اکشن خودکار"}
MODE_DESC = {"normal": "روی یک پست مشخص؛ هر اکانت فقط یک ری‌اکشن می‌زند.",
             "premium": "ری‌اکشن پرمیوم (ایموجی سفارشی) روی یک پست؛ باید قبلاً یک ری‌اکشن پرمیوم روی همان پست باشد.",
             "auto": "روی هر پست جدید کانال خودکار ری‌اکشن می‌زند تا تعداد پست‌ها تمام شود."}
BASIC = ["👍", "❤️", "🔥", "🎉"]
MAX_PER_POST, MAX_POSTS, MAX_AUTO_ACTIVE = 500, 100, 3
POLL_EVERY, JOB_TTL, AUTO_LIFE = 45, 600, 30 * 86400
ALIVE = 180                              # یک اکانت اگر در این چند ثانیه نبض داده باشد «آنلاین» است (قبلاً ۹۰؛ نبض‌ها هر ۱۰ ثانیه ولی گاهی دیر می‌رسند)
LINK_RE = re.compile(r"^(?:https?://)?(?:t\.me|telegram\.me)/([A-Za-z][A-Za-z0-9_]{3,31})/(\d+)(?:\?.*)?$")
CHAN_RE = re.compile(r"^(?:https?://)?(?:(?:t\.me|telegram\.me)/s?/?|@)([A-Za-z][A-Za-z0-9_]{3,31})/?$")
log = logging.getLogger("react")

SCHEMA = """
CREATE TABLE IF NOT EXISTS react_orders(
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, mode TEXT NOT NULL, chat TEXT NOT NULL, msg_id INTEGER NOT NULL DEFAULT 0,
  count INTEGER NOT NULL, posts INTEGER NOT NULL DEFAULT 1, cur TEXT NOT NULL, amount INTEGER NOT NULL, emoji TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active', trace TEXT NOT NULL DEFAULT '[]', refunded INTEGER NOT NULL DEFAULT 0,
  done_count INTEGER NOT NULL DEFAULT 0, failed_count INTEGER NOT NULL DEFAULT 0, posts_done INTEGER NOT NULL DEFAULT 0,
  last_id INTEGER NOT NULL DEFAULT 0, next_poll INTEGER NOT NULL DEFAULT 0, fails INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_rx_o_user ON react_orders(user_id,id);
CREATE TABLE IF NOT EXISTS react_jobs(
  job_id TEXT PRIMARY KEY, order_id INTEGER NOT NULL, msg_id INTEGER NOT NULL, qty INTEGER NOT NULL, settled INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_rx_j_order ON react_jobs(order_id,settled);
"""
BRIDGE_DDL = """
CREATE TABLE IF NOT EXISTS workers(factory_bot_id INTEGER NOT NULL, account_id INTEGER NOT NULL, tier TEXT NOT NULL DEFAULT 'normal',
  seen_at INTEGER NOT NULL, PRIMARY KEY(factory_bot_id,account_id));
CREATE TABLE IF NOT EXISTS reaction_jobs(id TEXT PRIMARY KEY, factory_bot_id INTEGER NOT NULL, target_chat TEXT NOT NULL,
  message_id INTEGER NOT NULL, reaction TEXT NOT NULL, premium INTEGER NOT NULL DEFAULT 0, quantity INTEGER NOT NULL,
  created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'queued');
CREATE TABLE IF NOT EXISTS reaction_actions(id INTEGER PRIMARY KEY AUTOINCREMENT, job_id TEXT NOT NULL, ordinal INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued', account_id INTEGER, error TEXT DEFAULT '', updated_at INTEGER NOT NULL, UNIQUE(job_id,ordinal));
CREATE INDEX IF NOT EXISTS idx_rx_actions_queue ON reaction_actions(status,id);
CREATE INDEX IF NOT EXISTS idx_rx_jobs_bot ON reaction_jobs(factory_bot_id,status);
CREATE TABLE IF NOT EXISTS reaction_probes(id TEXT PRIMARY KEY, factory_bot_id INTEGER NOT NULL, target_chat TEXT NOT NULL,
  message_id INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'queued', result TEXT NOT NULL DEFAULT '', account_id INTEGER,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_rx_probe_q ON reaction_probes(factory_bot_id,status);
"""


class ReactError(Exception):
    pass


# ───────────────────────── ابزارهای خالص ─────────────────────────
def parse_post(text):
    m = LINK_RE.match(str(text or "").strip())
    return (m.group(1), int(m.group(2))) if m else None


def parse_channel(text):
    """@name یا t.me/name → (name, last_known_id یا 0) ؛ لینک پست هم قبول است (پست‌های بعد از آن «جدید» حساب می‌شوند)."""
    t = str(text or "").strip()
    p = parse_post(t)
    if p:
        return p
    m = CHAN_RE.match(t)
    return (m.group(1), 0) if m else None


def cost_units(per100, total):
    return int(math.ceil(per100 * total / 100.0))


def take_from_trace(trace, amt):
    """amt واحد را از ابتدای ردّ مصرف جدا می‌کند → (برش، باقی‌مانده)."""
    out, rest, need = [], [], int(amt)
    for u in trace:
        t = int(u["taken"])
        if need <= 0:
            rest.append(u)
            continue
        k = min(t, need)
        need -= k
        out.append(dict(u, taken=k))
        if t > k:
            rest.append(dict(u, taken=t - k))
    return out, rest


def parse_page_ids(html, chan):
    return sorted({int(x) for x in re.findall(r'data-post="%s/(\d+)"' % re.escape(chan), html, re.I)})


def new_post_plan(last_id, seen_ids):
    """از آخرین شناسهٔ شناخته‌شده و شناسه‌های دیده‌شده: لیست (id, موجود؟) برای هر پست جدید؛ جای خالی = حذف‌شده (بازهم پست حساب می‌شود)."""
    seen = {i for i in seen_ids if i > last_id}
    if not seen:
        return []
    top = max(seen)
    start = max(last_id + 1, top - 60)
    return [(i, i in seen) for i in range(start, top + 1)]


# ───────────────────────── ماژول ─────────────────────────
class React:
    def __init__(self, CTX, bridge_path, fetch_page=None, tell=None):
        self.CTX, self.bridge_path, self.tell = CTX, str(bridge_path), tell
        self.fetch_page = fetch_page or self._fetch_page
        self._task = None
        with self._db() as c:
            c.executescript(SCHEMA)

    # ── دیتابیس‌ها ──
    def _db(self):
        return self.CTX.W._DB["ctx"]()

    def _bridge(self):
        c = sqlite3.connect(self.bridge_path, timeout=20)
        c.row_factory = sqlite3.Row
        c.execute("PRAGMA busy_timeout=20000")
        c.executescript(BRIDGE_DDL)
        return c

    # ── قیمت و ظرفیت ──
    def per100(self, mode):
        W = self.CTX.W
        return {c: W.price(f"rx:{mode}", c) for c in W.CURS}

    def workers(self):
        try:
            c = self._bridge()
            try:
                rows = c.execute("SELECT tier,COUNT(DISTINCT account_id) n FROM workers WHERE factory_bot_id=? AND seen_at>=? GROUP BY tier",
                                 (POOL, int(time.time()) - ALIVE)).fetchall()
            finally:
                c.close()
        except Exception:
            return {"total": 0, "vip": 0}
        d = {"total": 0, "vip": 0}
        for r in rows:
            d["total"] += int(r["n"])
            if str(r["tier"]).lower() in ("vip", "premium"):
                d["vip"] += int(r["n"])
        return d

    def workers_by_bot(self):
        """عیب‌یابی: هر سلف‌ساز چند اکانت آنلاین دارد (شناسهٔ کارگر = شناسهٔ سلف‌ساز × ۱٬۰۰۰٬۰۰۰ + شناسهٔ اکانت)."""
        try:
            c = self._bridge()
            try:
                rows = c.execute("SELECT account_id FROM workers WHERE factory_bot_id=? AND seen_at>=?", (POOL, int(time.time()) - ALIVE)).fetchall()
            finally:
                c.close()
        except Exception:
            return {}
        out = {}
        for r in rows:
            k = int(r["account_id"]) // 1_000_000
            out[k] = out.get(k, 0) + 1
        return out

    def state(self, uid):
        W = self.CTX.W
        modes = []
        for m in MODES:
            p = self.per100(m)
            if any(p.values()):
                modes.append({"id": m, "name": MODE_NAME[m], "desc": MODE_DESC[m],
                              "per100": {"ton": p["ton"] / W.NANO, "stars": int(p["stars"])}})
        w = self.workers()
        return {"enabled": bool(modes), "modes": modes, "capacity": {"accounts": w["total"], "premium": w["vip"]},
                "basic": BASIC, "per_bot": self.workers_by_bot(), "orders": self.my_orders(uid)}

    async def inspect(self, target, mode):
        """مرحلهٔ اول سفارش: یکی از اکانت‌های وصل‌شده پست را باز می‌کند و ری‌اکشن‌های موجود/مجاز را برمی‌گرداند."""
        pp = parse_post(target)
        if not pp:
            raise ReactError("لینک پست را مثل https://t.me/mychannel/123 بفرست (فقط کانال/گروه عمومی).")
        chat, msg_id = pp
        w = self.workers()
        if not w["total"]:
            raise ReactError("الان هیچ اکانتی برای ری‌اکشن آنلاین نیست؛ کمی بعد دوباره امتحان کن.")
        info = await self.probe(chat, msg_id)
        if info is None:
            raise ReactError("پست بررسی نشد (هیچ اکانتی جواب نداد)؛ کمی بعد دوباره تلاش کن.")
        if info.get("error"):
            raise ReactError("پست پیدا نشد یا کانال عمومی نیست؛ لینک را بررسی کن.")
        allowed = [e for e in (info.get("allowed") or []) if e]
        count_of = {x.get("e"): int(x.get("count", 0) or 0) for x in (info.get("plain") or []) if x.get("e")}
        plain = [{"e": e, "count": count_of.get(e, 0)} for e in (allowed or BASIC)]
        for e, n in count_of.items():
            if e not in [x["e"] for x in plain] and not allowed:
                plain.append({"e": e, "count": n})
        custom = [{"id": str(x["id"]), "alt": x.get("alt") or "", "count": int(x.get("count", 0) or 0)}
                  for x in (info.get("custom") or []) if str(x.get("id", "")).isdigit()]
        return {"chat": chat, "msg_id": msg_id, "plain": plain, "custom": custom,
                "accounts": w["total"], "premium_accounts": w["vip"], "mode": mode}

    def my_orders(self, uid, limit=20):
        W = self.CTX.W
        with self._db() as c:
            rows = c.execute("SELECT * FROM react_orders WHERE user_id=? ORDER BY id DESC LIMIT ?", (int(uid), limit)).fetchall()
        out = []
        for r in rows:
            tgt = f"@{r['chat']}" + (f"/{r['msg_id']}" if r["mode"] != "auto" else "")
            out.append({"id": r["id"], "mode": r["mode"], "target": tgt, "count": r["count"], "posts_total": r["posts"],
                        "posts_done": r["posts_done"], "done_count": r["done_count"], "status": r["status"], "cur": r["cur"],
                        "amount": r["amount"] / W.NANO if r["cur"] == "ton" else r["amount"],
                        "refunded": r["refunded"] / W.NANO if r["cur"] == "ton" else r["refunded"]})
        return out

    # ── پایش پست توسط اکانت‌های سلف ──
    async def probe(self, chat, msg_id, timeout=20):
        pid = uuid.uuid4().hex[:16]
        now = int(time.time())

        def put():
            c = self._bridge()
            try:
                c.execute("INSERT INTO reaction_probes(id,factory_bot_id,target_chat,message_id,status,created_at,updated_at) VALUES(?,?,?,?,'queued',?,?)",
                          (pid, POOL, chat, int(msg_id), now, now))
                c.commit()
            finally:
                c.close()
        await asyncio.to_thread(put)
        end = time.time() + timeout
        while time.time() < end:
            def get():
                c = self._bridge()
                try:
                    return c.execute("SELECT status,result FROM reaction_probes WHERE id=?", (pid,)).fetchone()
                finally:
                    c.close()
            r = await asyncio.to_thread(get)
            if r and r["status"] in ("done", "failed"):
                try:
                    return json.loads(r["result"] or "{}")
                except ValueError:
                    return None
            await asyncio.sleep(1)
        return None

    def enqueue(self, job_id, chat, msg_id, emoji, premium, qty):
        now = int(time.time())
        c = self._bridge()
        try:
            c.execute("BEGIN IMMEDIATE")
            if c.execute("SELECT 1 FROM reaction_jobs WHERE id=?", (job_id,)).fetchone():
                c.commit()
                return
            c.execute("INSERT INTO reaction_jobs(id,factory_bot_id,target_chat,message_id,reaction,premium,quantity,created_at,expires_at,status) VALUES(?,?,?,?,?,?,?,?,?,'queued')",
                      (job_id, POOL, chat, int(msg_id), emoji, int(bool(premium)), int(qty), now, now + JOB_TTL))
            c.executemany("INSERT INTO reaction_actions(job_id,ordinal,status,updated_at) VALUES(?,?,'queued',?)", [(job_id, i, now) for i in range(int(qty))])
            c.commit()
        except Exception:
            c.rollback()
            raise
        finally:
            c.close()

    def job_progress(self, job_id):
        c = self._bridge()
        try:
            now = int(time.time())
            c.execute("UPDATE reaction_actions SET status='failed',error='expired',updated_at=? WHERE status IN ('queued','running') AND job_id IN (SELECT id FROM reaction_jobs WHERE id=? AND expires_at<=?)", (now, job_id, now))
            c.execute("UPDATE reaction_jobs SET status='expired' WHERE id=? AND expires_at<=? AND status IN ('queued','running')", (job_id, now))
            c.commit()
            j = c.execute("SELECT 1 FROM reaction_jobs WHERE id=?", (job_id,)).fetchone()
            r = c.execute("SELECT COUNT(*) t,SUM(status='success') ok,SUM(status='failed') bad FROM reaction_actions WHERE job_id=?", (job_id,)).fetchone()
        finally:
            c.close()
        if not j:
            return None
        return {"total": int(r["t"] or 0), "ok": int(r["ok"] or 0), "failed": int(r["bad"] or 0)}

    # ── ثبت سفارش ──
    async def order(self, uid, mode, target, count, posts, cur, emoji_pick=None):
        W = self.CTX.W
        if mode not in MODES:
            raise ReactError("نوع ری‌اکشن نامعتبر است.")
        if cur not in W.CURS:
            raise ReactError("ارز را انتخاب کن.")
        p100 = self.per100(mode)[cur]
        if p100 <= 0:
            raise ReactError("این سرویس با این ارز قیمت ندارد.")
        try:
            count, posts = int(count), (int(posts) if mode == "auto" else 1)
        except (TypeError, ValueError):
            raise ReactError("تعداد نامعتبر است.")
        w = self.workers()
        cap = w["vip"] if mode == "premium" else w["total"]
        if not 1 <= count <= MAX_PER_POST:
            raise ReactError(f"تعداد ری‌اکشن باید بین ۱ و {MAX_PER_POST} باشد.")
        if count > cap:
            raise ReactError(f"الان فقط {cap} اکانت آماده است؛ تعداد را کمتر کن." if cap else "الان اکانتی برای ری‌اکشن آنلاین نیست؛ کمی بعد امتحان کن.")
        if not 1 <= posts <= MAX_POSTS:
            raise ReactError(f"تعداد پست باید بین ۱ و {MAX_POSTS} باشد.")
        emoji, last_id, msg_id = "", 0, 0
        if mode == "auto":
            ch = parse_channel(target)
            if not ch:
                raise ReactError("کانال را مثل @mychannel بنویس.")
            chat, hint = ch
            with self._db() as c:
                n = c.execute("SELECT COUNT(*) FROM react_orders WHERE user_id=? AND mode='auto' AND status='active'", (int(uid),)).fetchone()[0]
            if n >= MAX_AUTO_ACTIVE:
                raise ReactError(f"حداکثر {MAX_AUTO_ACTIVE} سفارش خودکار هم‌زمان مجاز است.")
            try:
                ids = parse_page_ids(await self.fetch_page(chat), chat)
            except Exception:
                ids = []
            if not ids and not hint:
                raise ReactError("کانال عمومی با پیش‌نمایش وب پیدا نشد؛ لینک آخرین پستش را بفرست (مثل https://t.me/mychannel/123).")
            last_id = max(ids + [hint])
            emoji = str(emoji_pick) if emoji_pick in BASIC else BASIC[0]
        else:
            pp = parse_post(target)
            if not pp:
                raise ReactError("لینک پست را مثل https://t.me/mychannel/123 بفرست (فقط کانال/گروه عمومی).")
            chat, msg_id = pp
            info = await self.probe(chat, msg_id)
            if info is None:
                raise ReactError("پست بررسی نشد؛ کمی بعد دوباره تلاش کن.")
            if info.get("error"):
                raise ReactError("پست پیدا نشد یا کانال عمومی نیست؛ لینک را بررسی کن.")
            pick = str(emoji_pick or "").strip()
            if mode == "premium":
                cu = [x for x in (info.get("custom") or []) if str(x.get("id", "")).isdigit()]
                if not cu:
                    raise ReactError("روی این پست هنوز ری‌اکشن پرمیوم نیست؛ اول خودت یکی بزن، بعد سفارش بده.")
                ids = [str(x["id"]) for x in cu]
                if pick and pick not in ids:
                    raise ReactError("این ری‌اکشن پرمیوم روی پست نیست؛ یکی از ری‌اکشن‌های موجود را انتخاب کن.")
                emoji = pick or str(max(cu, key=lambda x: x.get("count", 0))["id"])
            else:
                allowed = [e for e in (info.get("allowed") or []) if e]
                if pick:
                    if allowed and pick not in allowed:
                        raise ReactError("این ری‌اکشن در این چت مجاز نیست؛ یکی از ری‌اکشن‌های مجاز را انتخاب کن.")
                    if not allowed and pick not in BASIC:
                        raise ReactError("ری‌اکشن نامعتبر است.")
                    emoji = pick
                else:
                    emoji = next((e for e in BASIC if not allowed or e in allowed), None) or (allowed[0] if allowed else BASIC[0])
        total = count * posts
        amount = cost_units(p100, total)
        used = W.spend(uid, cur, amount, f"ری‌اکشن {MODE_NAME[mode]}", "react")
        if used is None:
            raise ReactError(f"موجودی کافی نیست؛ {W.human(cur, amount)} لازم است.")
        now = int(time.time())
        try:
            with self._db() as c:
                oid = c.execute("INSERT INTO react_orders(user_id,mode,chat,msg_id,count,posts,cur,amount,emoji,trace,last_id,next_poll,created_at,expires_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                                (int(uid), mode, chat, msg_id, count, posts, cur, amount, emoji, json.dumps(used), last_id, now + POLL_EVERY, now,
                                 now + (AUTO_LIFE if mode == "auto" else JOB_TTL * 3))).lastrowid
            if mode != "auto":
                await self._start_job(oid, chat, msg_id, emoji, mode == "premium", count)
        except Exception:
            log.exception("react order failed")
            W.refund(uid, cur, used)
            with self._db() as c:
                c.execute("UPDATE react_orders SET status='refunded' WHERE user_id=? AND status='active' AND trace=?", (int(uid), json.dumps(used)))
            raise ReactError("ثبت سفارش ناموفق بود و هزینه برگشت.")
        return {"id": oid, "amount": amount, "mode": mode}

    async def _start_job(self, oid, chat, msg_id, emoji, premium, qty):
        jid = uuid.uuid4().hex[:16]
        with self._db() as c:
            c.execute("INSERT INTO react_jobs(job_id,order_id,msg_id,qty,created_at) VALUES(?,?,?,?,?)", (jid, oid, msg_id, qty, int(time.time())))
        await asyncio.to_thread(self.enqueue, jid, chat, msg_id, emoji, premium, qty)

    # ── حلقهٔ پس‌زمینه ──
    async def _fetch_page(self, chan):
        import aiohttp
        async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=12)) as s:
            async with s.get(f"https://t.me/s/{chan}", headers={"User-Agent": "Mozilla/5.0"}) as r:
                if r.status != 200:
                    raise ReactError("page")
                return await r.text()

    def _refund(self, o, units):
        """units واحد از باقی‌ماندهٔ ردّ مصرف سفارش را به کیف پول برمی‌گرداند (اتمیک روی ردیف سفارش)."""
        W = self.CTX.W
        units = int(units)
        if units <= 0:
            return 0
        with self._db() as c:
            r = c.execute("SELECT trace,refunded,amount FROM react_orders WHERE id=?", (o["id"],)).fetchone()
            units = min(units, int(r["amount"]) - int(r["refunded"]))
            if units <= 0:
                return 0
            part, rest = take_from_trace(json.loads(r["trace"] or "[]"), units)
            c.execute("UPDATE react_orders SET trace=?,refunded=refunded+? WHERE id=?", (json.dumps(rest), units, o["id"]))
        W.refund(o["user_id"], o["cur"], part)
        return units

    async def _notify(self, uid, text):
        if self.tell:
            try:
                await self.tell(uid, text)
            except Exception:
                pass

    async def settle_jobs(self):
        with self._db() as c:
            jobs = c.execute("SELECT j.*,o.user_id,o.cur,o.amount,o.count,o.posts,o.mode FROM react_jobs j JOIN react_orders o ON o.id=j.order_id WHERE j.settled=0").fetchall()
        for j in jobs:
            pr = await asyncio.to_thread(self.job_progress, j["job_id"])
            if pr is None:
                if time.time() - j["created_at"] < 120:
                    continue
                pr = {"total": j["qty"], "ok": 0, "failed": j["qty"]}
            if pr["ok"] + pr["failed"] < pr["total"]:
                continue
            with self._db() as c:
                n = c.execute("UPDATE react_jobs SET settled=1 WHERE job_id=? AND settled=0", (j["job_id"],)).rowcount
                if n != 1:
                    continue
                c.execute("UPDATE react_orders SET done_count=done_count+?,failed_count=failed_count+? WHERE id=?", (pr["ok"], pr["failed"], j["order_id"]))
            if pr["failed"]:
                tot = j["count"] * j["posts"]
                self._refund({"id": j["order_id"], "user_id": j["user_id"], "cur": j["cur"]}, j["amount"] * pr["failed"] // tot)
        await self._finish_orders()

    async def _finish_orders(self):
        W = self.CTX.W
        with self._db() as c:
            act = c.execute("SELECT * FROM react_orders WHERE status='active'").fetchall()
        now = int(time.time())
        for o in act:
            with self._db() as c:
                open_jobs = c.execute("SELECT COUNT(*) FROM react_jobs WHERE order_id=? AND settled=0", (o["id"],)).fetchone()[0]
            if open_jobs:
                continue
            finished = o["posts_done"] >= o["posts"]
            if not finished and o["mode"] == "auto" and now < o["expires_at"]:
                continue
            if not finished and o["mode"] == "auto":                       # مهلت تمام شد: سهم پست‌های نیامده برمی‌گردد
                self._refund(o, o["amount"] * (o["posts"] - o["posts_done"]) // o["posts"])
            with self._db() as c:
                r = c.execute("SELECT done_count,refunded,amount FROM react_orders WHERE id=?", (o["id"],)).fetchone()
                st = "refunded" if r["done_count"] == 0 and r["refunded"] >= r["amount"] else "done"
                c.execute("UPDATE react_orders SET status=? WHERE id=? AND status='active'", (st, o["id"]))
            msg = f"ری‌اکشن #{o['id']} تمام شد: {r['done_count']} ری‌اکشن زده شد."
            if r["refunded"]:
                msg += f" مبلغ {W.human(o['cur'], r['refunded'])} برای موارد ناموفق به کیف پولت برگشت."
            await self._notify(o["user_id"], msg)

    async def poll_auto(self):
        now = int(time.time())
        with self._db() as c:
            due = c.execute("SELECT * FROM react_orders WHERE mode='auto' AND status='active' AND next_poll<=? AND posts_done<posts", (now,)).fetchall()
        for o in due:
            with self._db() as c:
                c.execute("UPDATE react_orders SET next_poll=? WHERE id=?", (now + POLL_EVERY, o["id"]))
            try:
                ids = parse_page_ids(await self.fetch_page(o["chat"]), o["chat"])
            except Exception:
                with self._db() as c:
                    c.execute("UPDATE react_orders SET fails=fails+1 WHERE id=?", (o["id"],))
                continue
            plan = new_post_plan(o["last_id"], ids)
            last, done = o["last_id"], o["posts_done"]
            for mid, exists in plan:
                if done >= o["posts"]:
                    break
                done += 1
                last = mid
                if exists:
                    try:
                        await self._start_job(o["id"], o["chat"], mid, o["emoji"], False, o["count"])
                    except Exception:
                        log.exception("auto job failed")
                        self._refund(o, o["amount"] // o["posts"])
            with self._db() as c:
                c.execute("UPDATE react_orders SET last_id=?,posts_done=?,fails=0 WHERE id=?", (last, done, o["id"]))

    async def loop(self):
        while True:
            try:
                await self.poll_auto()
                await self.settle_jobs()
            except asyncio.CancelledError:
                raise
            except Exception:
                log.exception("react loop")
            await asyncio.sleep(20)

    def start(self):
        if self._task is None:
            self._task = asyncio.ensure_future(self.loop())
