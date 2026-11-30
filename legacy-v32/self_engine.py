"""One Engine per connected Telegram account: handlers, clock, ad jobs, channel forwarders."""
import asyncio, random, re, time, os, json, html
from datetime import datetime, timedelta
from pyrogram import filters
from pyrogram.types import InlineKeyboardMarkup, InlineKeyboardButton
from pyrogram.enums import ChatType, ParseMode
from pyrogram.errors import FloodWait, RPCError
import self_db as db
from self_db import log_error, log_activity
from self_utils import stylize, now_local, strip_clock, render_welcome, WELCOME_PLACEHOLDER, norm_chat
from self_texts import pick_text
from self_gifts import GiftTrader

RE_REPLY = re.compile(r"^پاسخ\s+['\"«“‘](.+?)['\"»”’]\s+(.+)$", re.S)
RE_DELREPLY = re.compile(r"^حذف\s+پاسخ\s+['\"«“‘](.+?)['\"»”’]\s*$", re.S)
REL_CMD = {"تنظیم عشق": ("set", "love"), "تنظیم دشمن": ("set", "enemy"), "تنظیم رفیق": ("set", "friend"),
           "حذف عشق": ("del", "love"), "حذف دشمن": ("del", "enemy"), "حذف رفیق": ("del", "friend")}
MIN_INTERVAL = 1  # minutes


_FA2EN = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
MEDIA_FA = {"photo": "🖼 عکس", "video": "🎬 ویدیو", "audio": "🎵 موزیک", "voice": "🎤 ویس", "document": "📎 فایل",
            "sticker": "🏷 استیکر", "animation": "🎞 گیف", "video_note": "⭕ ویدیو مسیج", "poll": "📊 نظرسنجی",
            "contact": "👤 مخاطب", "location": "📍 موقعیت", "venue": "📍 مکان", "web_page": "🔗 لینک", "dice": "🎲 تاس"}


PG_TTL_MEMBER = 45        # ثانیه؛ کش عضویتِ تأییدشده
PG_TTL_OTHER = 20         # ثانیه؛ کش غیرعضو / بررسی‌نشده
POWER_ON = {"سلف آن", "سلف ان", "سلف فعال"}
POWER_OFF = {"سلف اف", "سلف خاموش"}
DICE_MAX_TRIES = 60
RE_DICE = re.compile(r"^تاس\s*([1-6۱-۶])$")
# v26: «حذف لینک ها» فقط در پیام‌های ذخیره‌شده (Saved Messages)؛ با دکمهٔ تأیید/رد
RE_LINKDEL = re.compile(r"^حذف\s*لینک(?:\s*|‌)?(?:ها|ا)(?:\s*گیفت\s*[0-9۰-۹]*)?$")
RE_URL = re.compile(r"(?i)(?:https?://|tg://|t\.me/|telegram\.me/|www\.)\S+")
_FA_DIG = str.maketrans("۱۲۳۴۵۶", "123456")


def dname(u):
    if not u:
        return ""
    n = " ".join(x for x in [u.first_name, u.last_name] if x)
    return n or (u.username or str(u.id))


_HTTP = None


def _http_session():
    global _HTTP
    import aiohttp
    if _HTTP is None or _HTTP.closed:
        _HTTP = aiohttp.ClientSession()
    return _HTTP


class Engine:
    def __init__(self, mgr, aid, client):
        self.mgr, self.aid, self.client = mgr, aid, client
        self.me = None
        self.pending = None            # {"kind":..., "imid":..., **data}
        self.tasks = []
        self.buf = {"m": 0, "r": 0, "u": set()}
        self.cool = {}
        self.dialogs = []              # cache of dialogs for pickers
        self.busy = set()              # job ids currently sending
        self.fwd_locks = {}
        self.clock_last = None
        self.last_analysis = None
        self.gifts = GiftTrader(self)
        self.last_rel_text = {}
        self.gdraft = None           # new-gift-order wizard state
        self._wel_seen = {}          # (chat, user) -> ts ؛ حذف ورودِ تکراری از دو مسیر
        self.wel_last = {}           # chat -> (ts, مسیر, خطا) ؛ برای عیب‌یابی خوش‌آمد
        self.pg = None               # کش تنظیمات جوین اجباری پیوی (None = هنوز لود نشده)
        self.pg_exempt = set()
        self.pg_ok = {}              # uid -> (ts, عضو؟) ؛ کش کوتاه‌مدت بررسی عضویت
        self.pg_notice = {}          # uid -> ts آخرین پیام «عضو شو»
        self.pg_err = ""
        self.pg_warned = 0
        self.reaction_only = False   # آماده‌به‌کار (خاموش/منقضی): فقط پل ری‌اکشن اجرا می‌شود (بقیهٔ قابلیت‌ها بسته)
        self.listen = False          # آماده‌به‌کار با شنیدن دستور «سلف آن»
        self._dice_busy = False

    # ------------------------------------------------------------ lifecycle
    async def start(self, reaction_only=False, listen=False):
        self.me = await self.client.get_me()
        self.reaction_only = bool(reaction_only)
        self.listen = bool(listen)
        if self.reaction_only:
            # آماده‌به‌کار (سلف خاموش/منقضی): بدون ساعت/جاب/گیفت؛ رم و ریسک کمتر. سقف‌های ضدفلود پل همان‌طور می‌ماند.
            # اگر اشتراک فعال است (فقط خاموش شده) یک هندلر بسیار سبک برای «سلف آن» نصب می‌شود.
            if self.listen:
                self._install_standby()
            self.tasks.append(asyncio.create_task(self._guard(self._reaction_bridge_loop)))
            return
        # رم: دیگر همهٔ گفتگوها در شروع اسکن/نگه‌داری نمی‌شوند؛ گروه/کانال فقط با لینک، آیدی یا فوروارد و در لحظهٔ نیاز بررسی می‌شود.
        cfg = db.get_cfg(self.aid)
        if cfg["clock_enabled"]:
            await self.sync_base_name()
        self._install()
        for fn in (self._stats_loop, self._clock_loop, self._jobs_loop, self._fwd_poll_loop, self.gifts.loop, self.gifts.scout_collect_loop, self.gifts.scout_help_loop, self._reaction_bridge_loop):
            self.tasks.append(asyncio.create_task(self._guard(fn)))

    async def stop(self):
        for t in self.tasks:
            t.cancel()
        await self._flush()          # نام برنمی‌گردد (کمتر رم/درخواست)؛ هر اکانت همان نام آخر را نگه می‌دارد

    async def _guard(self, fn):
        while True:
            try:
                await fn()
            except asyncio.CancelledError:
                raise
            except Exception as e:
                log_error(fn.__name__, e, self.aid)
                await asyncio.sleep(15)

    async def _flush(self):
        b, self.buf = self.buf, {"m": 0, "r": 0, "u": set()}
        if b["m"] or b["r"]:
            db.flush_stats(self.aid, b["m"], b["r"], b["u"])

    async def _stats_loop(self):
        while True:
            await asyncio.sleep(20)
            await self._flush()

    # ------------------------------------------------------------ dialogs
    async def load_dialogs(self, force=False):
        """فقط برای حالت‌های «همهٔ گروه‌ها/پیوی‌ها» هنگام ارسال: فهرست موقت ساخته و بلافاصله رها می‌شود (کش دائمی ندارد)."""
        out = []
        async for d in self.client.get_dialogs():
            ch = d.chat
            if ch.type in (ChatType.GROUP, ChatType.SUPERGROUP):
                kind = "group"
            elif ch.type == ChatType.CHANNEL:
                kind = "channel"
            elif ch.type == ChatType.PRIVATE:
                kind = "pv"
            else:
                continue
            title = ch.title or " ".join(x for x in [ch.first_name, ch.last_name] if x) or str(ch.id)
            out.append({"id": ch.id, "title": title, "kind": kind})
        return out

    async def resolve_ref(self, m, text=""):
        """ورودی کاربر برای تعیین گروه/کانال/چت: پیام فورواردشده، لینک t.me، @یوزرنیم یا آیدی عددی.
        → (chat_id, عنوان, نوع['group'|'channel'|'pv']) یا None. فقط همان یک چت از تلگرام خوانده می‌شود."""
        from self_utils import parse_ref
        chat = getattr(m, "forward_from_chat", None)
        if chat is None:
            fo = getattr(m, "forward_origin", None)
            chat = getattr(fo, "chat", None) if fo else None
        if chat is None and getattr(m, "forward_from", None):
            u = m.forward_from
            return u.id, dname(u), "pv"
        if chat is None:
            ref = parse_ref(text)
            if ref is None:
                return None
            try:
                chat = await self.client.get_chat(ref)
            except Exception as e:
                log_error("resolve_ref", e, self.aid)
                return None
        ct = str(getattr(chat, "type", "")).split(".")[-1].upper()
        kind = "group" if ct in ("GROUP", "SUPERGROUP") else "channel" if ct == "CHANNEL" else "pv"
        title = getattr(chat, "title", None) or " ".join(x for x in [getattr(chat, "first_name", ""), getattr(chat, "last_name", "")] if x) or str(chat.id)
        return chat.id, title, kind

    async def resolve_targets(self, job):
        mode = job["target_mode"]
        if mode == "selected":
            return [t[0] for t in db.job_targets(job["id"])]
        ds = await self.load_dialogs(force=True)
        want = {"groups_all": {"group"}, "pv_all": {"pv"}, "both_all": {"group", "pv"}}.get(mode, set())
        ids = [d["id"] for d in ds if d["kind"] in want and d["id"] not in (self.me.id, 777000)]
        return ids

    # ------------------------------------------------------------ sending
    async def _safe(self, coro_fn):
        """Run a send with FloodWait handling. Returns True/False."""
        for _ in range(2):
            try:
                await coro_fn()
                return True
            except FloodWait as e:
                await asyncio.sleep(min(e.value + 1, 600))
            except RPCError as e:
                log_error("send", f"{type(e).__name__}: {e}", self.aid)
                return False
            except Exception as e:
                log_error("send", e, self.aid)
                return False
        return False

    async def _throttle(self):
        """Anti-spam: outgoing user-facing messages (replies, ads, forwards) are spaced by a random 1-5 s gap."""
        lock = self.__dict__.setdefault("_out_lock", asyncio.Lock())
        async with lock:
            wait = self.__dict__.get("_out_last", 0) + random.uniform(1.0, 5.0) - time.time()
            if wait > 0:
                await asyncio.sleep(wait)
            self._out_last = time.time()

    async def send_banner(self, job, chat_id):
        await self._throttle()
        if job["src_chat"] and job["src_msg"]:
            return await self._safe(lambda: self.client.copy_message(chat_id, job["src_chat"], job["src_msg"]))
        if job["text"]:
            return await self._safe(lambda: self.client.send_message(chat_id, job["text"]))
        return False

    async def run_job(self, job):
        jid = job["id"]
        if jid in self.busy:
            return 0, 0
        self.busy.add(jid)
        ok = bad = 0
        db.update_job(jid, last_run=int(time.time()))   # interval is measured start-to-start
        try:
            targets = await self.resolve_targets(job)
            for cid in targets:
                if await self.send_banner(job, cid):
                    ok += 1
                    self.buf["r"] += 1
                else:
                    bad += 1
                await asyncio.sleep(random.uniform(2, 4))
            log_activity("ad_run", f"job={jid} ok={ok} fail={bad}", self.aid)
        finally:
            self.busy.discard(jid)
        return ok, bad

    async def _jobs_loop(self):
        while True:
            await asyncio.sleep(5)
            now = int(time.time())
            if not db.can(self.aid, "tabchi"):
                continue
            for job in db.all_enabled_jobs(self.aid, "ad"):
                if job["id"] in self.busy:
                    continue
                if now - job["last_run"] >= max(MIN_INTERVAL, job["interval_min"]) * 60:
                    asyncio.create_task(self.run_job(job))

    async def _fwd_new(self, job_id, m):
        """Forward one new channel post to the job's targets (exactly once per message id)."""
        lock = self.fwd_locks.setdefault(job_id, asyncio.Lock())
        async with lock:
            job = db.get_job(job_id)
            if not job or not job["enabled"] or job["source_chat"] != m.chat.id:
                return
            if not db.advance_last_msg(job_id, m.id):
                return
            targets = await self.resolve_targets(job)
            ok = 0
            for cid in targets:
                if cid == m.chat.id:
                    continue
                await self._throttle()
                sent = await self._safe(lambda cid=cid: self.client.forward_messages(cid, m.chat.id, m.id))
                if not sent:   # e.g. protected content / forwards disabled -> try copy
                    sent = await self._safe(lambda cid=cid: self.client.copy_message(cid, m.chat.id, m.id))
                if sent:
                    ok += 1
                    self.buf["r"] += 1
                await asyncio.sleep(random.uniform(2, 4))
            log_activity("forward_run", f"job={job_id} msg={m.id} sent={ok}/{len(targets)}", self.aid)

    async def _latest_id(self, chat_id):
        async for x in self.client.get_chat_history(chat_id, limit=1):
            return x.id
        return 0

    async def _fwd_poll_loop(self):
        """Safety net: even if a live update is missed, new channel posts are picked up within ~40s."""
        while True:
            await asyncio.sleep(40)
            if not db.can(self.aid, "tabchi"):
                continue
            for job in db.all_enabled_jobs(self.aid, "fwd"):
                if not job["source_chat"]:
                    continue
                try:
                    msgs = [x async for x in self.client.get_chat_history(job["source_chat"], limit=15)]
                    if not msgs:
                        continue
                    if job["last_msg"] == 0:
                        db.update_job(job["id"], last_msg=max(x.id for x in msgs))
                        continue
                    for x in sorted((x for x in msgs if x.id > job["last_msg"] and not x.service), key=lambda x: x.id):
                        await self._fwd_new(job["id"], x)
                except Exception as e:
                    if self._cool(("fwderr", job["id"]), 1800):
                        log_error("fwd_poll", e, self.aid)

    # ------------------------------------------------------------ analysis
    async def analyze_group(self, chat_id, hours=24 * 7, cap=10000):
        """Users active in the group, MOST RECENT first (history is read newest->oldest)."""
        if not db.can(self.aid, "analysis"):                         # منطق اجرا هم قفل است (نه فقط دکمه)
            return 0, []
        cutoff = time.time() - hours * 3600
        users = {}
        total = 0
        async for m in self.client.get_chat_history(chat_id, limit=cap):
            if m.date.timestamp() < cutoff:
                break
            total += 1
            u = m.from_user
            if not u or u.is_bot:
                continue
            e = users.setdefault(u.id, {"name": dname(u), "username": u.username, "count": 0, "premium": False})
            e["count"] += 1
            if getattr(u, "is_premium", False):
                e["premium"] = True
        rows = list(users.items())
        return total, rows

    async def has_gifts(self, uid):
        """True/False = کاربر گیفتِ قابل‌نمایش روی پروفایل دارد یا نه؛ None = قابل تشخیص نبود (کتابخانه/حریم خصوصی/خطا).
        فقط گیفت‌هایی که صاحبشان عمومی نگه داشته دیده می‌شود؛ گیفت‌های مخفی قابل تشخیص نیستند."""
        from pyrogram import raw
        fn = getattr(raw.functions.payments, "GetSavedStarGifts", None)
        if fn is None:
            return None
        try:
            peer = await self.client.resolve_peer(uid)
            r = await self.client.invoke(fn(peer=peer, offset="", limit=1))
            return int(getattr(r, "count", 0) or 0) > 0 or bool(getattr(r, "gifts", None))
        except FloodWait as e:
            await asyncio.sleep(min(int(getattr(e, "value", 5) or 5), 30))
            return None
        except Exception:
            return None

    async def scan_users(self, rows, uids):
        """Premium از خودِ پیام‌های آنالیز (بدون درخواست اضافه)؛ Gift با یک درخواست سبک برای هر نفر، آرام و پشت‌سرهم."""
        if not db.can(self.aid, "scan"):
            return {"premium": [], "gift": [], "checked": 0, "unknown": 0, "ts": time.time()}
        prem = {uid for uid, e in rows if e.get("premium")}
        gift, unknown = set(), 0
        for uid in uids:
            g = await self.has_gifts(uid)
            if g is None:
                unknown += 1
            elif g:
                gift.add(uid)
            await asyncio.sleep(0.8)
        return {"premium": [u for u in uids if u in prem], "gift": [u for u in uids if u in gift],
                "checked": len(uids), "unknown": unknown, "ts": time.time()}

    async def broadcast(self, mode, ref, uids, scan=False):
        """Send (copy) or forward one message to many private chats, slowly (random 1-5s gaps). Report goes to Saved Messages."""
        if not db.can(self.aid, "scan" if scan else "sender"):       # محدودیت در منطق اجرا هم اعمال می‌شود، نه فقط دکمه‌ها
            return
        if self.__dict__.get("_bc_busy"):
            await self.client.send_message("me", "⏳ یک ارسال همگانی هنوز در حال انجام است.")
            return
        self._bc_busy = True
        ok = bad = 0
        try:
            src_chat, src_id = ref
            for uid in uids:
                await self._throttle()
                if mode == "fwd":
                    sent = await self._safe(lambda uid=uid: self.client.forward_messages(uid, src_chat, src_id))
                else:
                    sent = await self._safe(lambda uid=uid: self.client.copy_message(uid, src_chat, src_id))
                if sent:
                    ok += 1
                    self.buf["r"] += 1
                else:
                    bad += 1
            log_activity("broadcast", f"{mode} ok={ok} fail={bad}", self.aid)
        finally:
            self._bc_busy = False
        try:
            await self.client.send_message("me", f"{'🔁 فوروارد' if mode == 'fwd' else '📨 ارسال'} همگانی تمام شد.\n✅ موفق: {ok} | ❌ ناموفق: {bad}")
        except Exception:
            pass

    async def _stash(self, m, text):
        """Keep a copy of ANY message in Saved Messages; returns (chat_id, msg_id) or None."""
        src = m.reply_to_message if (text == "همین" and m.reply_to_message) else m
        try:
            if src.chat.id == self.me.id:
                ref = src.id
            else:
                ref = (await self.client.copy_message("me", src.chat.id, src.id)).id
        except Exception as ex:
            log_error("bcast_copy", ex, self.aid)
            await self.client.send_message("me", f"⚠️ این نوع پیام قابل ذخیره نیست: {str(ex)[:120]}\nیک پیام دیگر بفرست یا «لغو».")
            return None
        if src is not m or m.chat.id != self.me.id:
            await self._del(m)
        return (self.me.id, ref), src

    # ------------------------------------------------------------ clock
    async def current_name(self):
        """The name that is REALLY on the account right now (clock suffix removed)."""
        me = await self.client.get_me()
        self.me = me
        return strip_clock(me.first_name or "")

    async def sync_base_name(self):
        base = await self.current_name()
        if base:
            db.set_cfg(self.aid, base_name=base)
        return base

    async def is_online_now(self):
        """وضعیت آنلاین بودن خودِ حساب در تلگرام (از وضعیتی که تلگرام برای کاربر گزارش می‌کند). None = نامشخص."""
        try:
            u = await self.client.get_users("me")
            st = str(getattr(u, "status", "")).split(".")[-1].upper()
            if not st or st == "NONE":
                return None
            return st == "ONLINE"
        except FloodWait as e:
            await asyncio.sleep(min(int(getattr(e, "value", 5) or 5), 30))
            return None
        except Exception as e:
            log_error("online_status", e, self.aid)
            return None

    async def apply_clock(self, online=None):
        """Write name + (clock | 🟢/⚫) to the profile right now (no waiting for the next tick)."""
        cfg = db.get_cfg(self.aid)
        if not cfg["clock_enabled"]:
            self.clock_last = None
            return
        base = cfg["custom_prefix"] or cfg["base_name"] or strip_clock(self.me.first_name or "")
        if cfg.get("clock_mode") == "dot":
            if online is None:
                online = await self.is_online_now()
            if online is None:
                online = self.__dict__.get("_dot_last", False)
            self._dot_last = bool(online)
            name = f"{base} | {'🟢' if online else '⚫️'}"[:64]
        else:
            t = now_local().strftime("%H:%M")
            name = f"{base} | {stylize(t, cfg['clock_font'])}"[:64]
        if name != self.clock_last:
            if cfg.get("clock_mode") == "dot" and time.time() - self.__dict__.get("_dot_ts", 0) < 20:
                return                                           # حداقل ۲۰ ثانیه بین دو تغییر نام (جلوگیری از FloodWait)
            await self.client.update_profile(first_name=name)
            self.clock_last = name
            self._dot_ts = time.time()

    async def _clock_loop(self):
        ticks = 0
        while True:
            cfg = db.get_cfg(self.aid)
            if cfg["clock_enabled"]:
                try:
                    ticks += 1
                    # every ~5 min: if the user renamed the account by hand, adopt the new name as the base name
                    if ticks % 5 == 0 and self.clock_last:
                        live = (await self.client.get_me()).first_name or ""
                        if live != self.clock_last and strip_clock(live):
                            db.set_cfg(self.aid, base_name=strip_clock(live))
                    await self.apply_clock()
                except FloodWait as e:
                    await asyncio.sleep(e.value + 1)
                except Exception as e:
                    log_error("clock", e, self.aid)
            else:
                self.clock_last = None
            # ساعت فقط در مرز دقیقه به‌روز می‌شود؛ حالت «وضعیت آنلاین» هر ۳۰ ثانیه یک درخواست سبک می‌زند (فقط وقتی روشن است).
            if cfg["clock_enabled"] and cfg.get("clock_mode") == "dot":
                await asyncio.sleep(30)
            else:
                await asyncio.sleep(max(1, 60 - datetime.now().second))

    async def set_clock(self, enabled):
        cfg = db.get_cfg(self.aid)
        if enabled:
            await self.sync_base_name()          # always start from the CURRENT real name
            db.set_cfg(self.aid, clock_enabled=1)
            self.clock_last = None
            await self.apply_clock()
        else:
            db.set_cfg(self.aid, clock_enabled=0)
            self.clock_last = None
            base = cfg["base_name"] or await self.current_name()
            try:
                await self.client.update_profile(first_name=base)
            except Exception as e:
                log_error("clock_off", e, self.aid)

    # ------------------------------------------------------------ inline panel opening
    async def open_inline(self, chat_id, query):
        res = await self.client.get_inline_bot_results(self.mgr.bot_username, query)
        if not res.results:
            raise RuntimeError("no inline results (enable inline mode in @BotFather)")
        await self.client.send_inline_bot_result(chat_id, res.query_id, res.results[0].id)

    async def read_post_reactions(self, target, msg_id):
        """ری‌اکشن‌های موجود روی یک پست را می‌خواند (برای نمایش به کاربر ممبرگیر): معمولی‌ها، سفارشی/پرمیوم‌ها و ری‌اکشن‌های مجازِ چت."""
        tgt = norm_chat(target)
        msg = await self.client.get_messages(tgt, int(msg_id))
        if msg is None or getattr(msg, "empty", False):
            return {"error": "MessageNotFound"}
        plain, custom = [], []
        paid = 0
        rr = getattr(msg, "reactions", None)
        for r in ((rr and getattr(rr, "reactions", None)) or []):
            if getattr(r, "is_paid", False):
                paid = int(getattr(r, "count", 0) or 0)      # شمارندهٔ استارز پست (برای آگهی دونیت ممبرگیر)
                continue
            cid = getattr(r, "custom_emoji_id", None)
            cnt = int(getattr(r, "count", 0) or 0)
            if cid:
                custom.append({"id": str(cid), "alt": "", "count": cnt})
            elif getattr(r, "emoji", None):
                plain.append({"e": r.emoji, "count": cnt})
        if custom:      # ایموجی جایگزین هر ری‌اکشن پرمیوم، تا کاربر بفهمد کدام است
            try:
                stk = await self.client.get_custom_emoji_stickers([int(x["id"]) for x in custom])
                alt = {str(getattr(s, "custom_emoji_id", "")): (getattr(s, "emoji", "") or "") for s in (stk or [])}
                for i, x in enumerate(custom):
                    x["alt"] = alt.get(x["id"]) or ((getattr(stk[i], "emoji", "") or "") if stk and i < len(stk) else "")
            except Exception as exc:
                log_error("probe_custom_alt", exc, self.aid)
        allowed = []
        try:
            chat = await self.client.get_chat(tgt)
            av = getattr(chat, "available_reactions", None)
            for r in ((av and getattr(av, "reactions", None)) or []):
                if getattr(r, "emoji", None) and not getattr(r, "custom_emoji_id", None):
                    allowed.append(r.emoji)
        except Exception:
            pass
        return {"plain": plain, "custom": custom, "allowed": allowed, "paid": paid}

    async def _handle_probe(self, probe):
        import json as _json
        ok, out = False, {}
        try:
            out = await self.read_post_reactions(probe["target_chat"], probe["message_id"])
            ok = "error" not in out
        except Exception as exc:
            out = {"error": type(exc).__name__}
            log_error("reaction_probe", f"{type(exc).__name__}: {exc}", self.aid)
        db.bridge_probe_finish(probe["id"], self.aid, ok, _json.dumps(out, ensure_ascii=False))

    async def _reaction_bridge_loop(self):
        """هر اکانت سلفِ روشن می‌تواند برای هر سفارش یک ری‌اکشن بزند و ری‌اکشن‌های پست را برای ممبرگیر بخواند."""
        # «استخر»ها: شناسهٔ هر ممبرگیری که به این سلف‌ساز وصل است (مادر در SELF_BRIDGE_POOLS می‌دهد). یک سلف‌ساز می‌تواند به چند ممبرگیر خدمت کند.
        own = int(os.environ.get("SELF_BRIDGE_BOT_ID", "0") or 0)
        env_pools = [int(x) for x in os.environ.get("SELF_BRIDGE_POOLS", "").replace(" ", "").split(",") if x.isdigit() and int(x) > 0]
        # شناسهٔ کارگر باید بین چند سلف‌ساز یکتا باشد (شمارندهٔ اکانت هر سلف‌ساز از ۱ شروع می‌شود)
        wid = own * 1_000_000 + int(self.aid) if own else int(self.aid)
        pools = env_pools
        last_sync = 0.0
        last_hb = 0.0
        while True:
            try:
                import time as _t
                if _t.time() - last_sync > 30:               # فهرست استخرها زنده از مادر خوانده می‌شود (بدون ری‌استارت)
                    last_sync = _t.time()
                    live = db.bridge_pools(own) if own else []
                    pools = sorted(set(env_pools) | set(live))
                if not pools:
                    await asyncio.sleep(10)
                    continue
                if _t.time() - last_hb > 10:                  # پنجرهٔ «زنده بودن» ≥ ۳۰ ثانیه است؛ نیازی به نوشتن هر ۲ ثانیه نیست
                    last_hb = _t.time()
                    tier_ = "vip" if bool(getattr(self.me, "is_premium", False)) else "normal"
                    for pool in pools:
                        db.bridge_heartbeat(pool, wid, tier_)
                probe = None
                for pool in pools:
                    probe = db.bridge_probe_claim(pool)
                    if probe:
                        break
                if probe:
                    await self._handle_probe(probe)
                    continue
                action = None
                for pool in pools:
                    action = db.bridge_claim_next(pool, wid)
                    if action:
                        break
                if not action:
                    await asyncio.sleep(2)
                    continue
                ok = False; err = ""
                try:
                    from pyrogram.raw.functions.messages import SendReaction
                    from pyrogram.raw.types import ReactionEmoji, ReactionCustomEmoji
                    peer = await self.client.resolve_peer(norm_chat(action["target_chat"]))
                    reaction = (ReactionCustomEmoji(document_id=int(action["reaction"])) if action["premium"]
                                else ReactionEmoji(emoticon=str(action["reaction"])))
                    await self.client.invoke(SendReaction(peer=peer, msg_id=int(action["message_id"]),
                                                          reaction=[reaction], big=False, add_to_recent=False))
                    ok = True
                except FloodWait as exc:
                    err = f"FloodWait {getattr(exc, 'value', '')}"
                    log_error("member_reaction_delivery", err, self.aid)
                    await asyncio.sleep(min(int(getattr(exc, "value", 5) or 5), 60))
                except Exception as exc:
                    err = f"{type(exc).__name__}: {exc}"
                    log_error("member_reaction_delivery", err, self.aid)
                    if type(exc).__name__ in ("AuthKeyUnregistered", "SessionRevoked", "SessionExpired", "AuthKeyInvalid", "UserDeactivated", "UserDeactivatedBan"):
                        self.mgr.mark_bad_session(self.aid, type(exc).__name__)     # از چرخه خارج می‌شود تا حلقه گیر نکند
                finally:
                    db.bridge_finish_action(action["action_id"], wid, ok, err)
                await asyncio.sleep(random.uniform(0.8, 2.2))
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                log_error("reaction_bridge_loop", exc, self.aid)
                await asyncio.sleep(5)

    # ------------------------------------------------------------ handlers
    def _install(self):
        c, aid, me_id = self.client, self.aid, self.me.id

        @c.on_message(filters.me & ~filters.service & ~filters.channel)
        async def outgoing(_, m):
            try:
                await self._on_outgoing(m)
            except Exception as e:
                log_error("outgoing", e, aid)

        @c.on_message(~filters.me & (filters.private | filters.group) & ~filters.service)
        async def incoming(_, m):
            try:
                await self._on_incoming(m)
            except Exception as e:
                log_error("incoming", e, aid)

        async def welcome_users(chat_id, users, how):
            """ارسال خوش‌آمد؛ هر ورود از دو مسیر (پیام سرویس و رویداد عضویت) می‌رسد، پس تکراری‌ها حذف می‌شوند."""
            cfg = db.get_welcome(aid, chat_id)
            if not cfg or not cfg["enabled"] or not cfg["text"].strip():
                return
            now = time.time()
            for k in [k for k, t in self._wel_seen.items() if now - t > 120]:
                self._wel_seen.pop(k, None)
            fresh = []
            for uid_, nm in users:
                if uid_ == me_id or (chat_id, uid_) in self._wel_seen:
                    continue
                self._wel_seen[(chat_id, uid_)] = now
                fresh.append((uid_, nm))
            if not fresh:
                return
            try:
                await c.send_message(chat_id, render_welcome(cfg["text"], fresh[:5]), parse_mode=ParseMode.HTML)
                self.wel_last[chat_id] = (now, how, "")
            except Exception as e:
                self.wel_last[chat_id] = (now, how, str(e)[:120])
                log_error("welcome_send", e, aid)

        @c.on_message(filters.new_chat_members, group=2)
        async def welcome_new_members(_, m):
            """خوش‌آمد: فقط در گروه‌هایی که صاحب حساب با «خوشامد تنظیم» روشن کرده؛ ربات‌ها و خود حساب نادیده."""
            try:
                users = [(u.id, dname(u)) for u in (m.new_chat_members or []) if not u.is_bot and u.id != me_id]
                if users:
                    self.wel_last[m.chat.id] = (time.time(), "service", "seen")
                    await welcome_users(m.chat.id, users, "service")
            except Exception as e:
                log_error("welcome", e, aid)

        if hasattr(c, "on_chat_member_updated"):
            @c.on_chat_member_updated(group=3)
            async def welcome_member_update(_, u):
                """گروه‌های بزرگ پیام «X پیوست» نمی‌فرستند؛ اینجا از رویداد عضویت می‌خوانیم (برای ادمین بودن حساب یا گروه‌های کوچک)."""
                try:
                    new, old = u.new_chat_member, u.old_chat_member
                    if not new or not getattr(new, "user", None) or new.user.is_bot:
                        return
                    st = str(getattr(new, "status", "")).split(".")[-1].upper()
                    ost = str(getattr(old, "status", "")).split(".")[-1].upper() if old else "LEFT"
                    if st == "MEMBER" and ost in ("LEFT", "BANNED", "RESTRICTED", "NONE", ""):
                        self.wel_last[u.chat.id] = (time.time(), "member_update", "seen")
                        await welcome_users(u.chat.id, [(new.user.id, dname(new.user))], "member_update")
                except Exception as e:
                    log_error("welcome_member_update", e, aid)

        # group=1 on purpose: Pyrogram runs only the FIRST matching handler per group, and posts you
        # publish yourself in your own channel also match "filters.me".
        @c.on_message(filters.channel & ~filters.service, group=1)
        async def channel_post(_, m):
            try:
                if not db.can(aid, "tabchi"):
                    return
                for job in db.all_enabled_jobs(aid, "fwd"):
                    if job["source_chat"] == m.chat.id:
                        asyncio.create_task(self._fwd_new(job["id"], m))
            except Exception as e:
                log_error("channel_post", e, aid)

    # ---- outgoing: panel, commands, pending input
    async def _on_outgoing(self, m):
        if m.via_bot:
            return
        text = (m.text or m.caption or "").strip()
        p = self.pending
        if p and time.time() - p.get("ts", 0) > 180:
            self.pending = p = None
        if p:
            if text == "لغو":
                self.pending = None
                await self._del(m)
                return
            if text not in ("پنل", "/panel") and not RE_REPLY.match(text):
                await self._consume_pending(m, text)
                return
        if not text:
            return
        if text in POWER_OFF or text in POWER_ON:
            await self._power_cmd(m, text in POWER_ON)
            return
        if RE_LINKDEL.match(text) and m.chat and m.from_user and m.chat.id == m.from_user.id:
            await self._del(m)
            try:
                await self.open_inline(m.chat.id, "lkd")
            except Exception as e:
                log_error("linkdel_open", e, self.aid)
                await self.client.send_message("me", f"⚠️ باز کردن پیام تأیید ناموفق بود:\n{e}")
            return
        md_ = RE_DICE.match(text)
        if md_:
            await self._dice_cmd(m, int(md_.group(1).translate(_FA_DIG)))
            return
        if m.chat and m.chat.type in (ChatType.GROUP, ChatType.SUPERGROUP) and text.startswith("خوشامد"):
            if await self._welcome_cmd(m, text):
                return
        if text in ("پنل", "/panel", "panel"):
            await self._del(m)
            try:
                await self.open_inline(m.chat.id, "panel")
            except Exception as e:
                log_error("open_panel", e, self.aid)
                await self.client.send_message("me", f"⚠️ باز کردن پنل ناموفق بود:\n{e}")
            return
        mt = RE_REPLY.match(text)
        if mt:
            trig, resp = mt.group(1).strip(), mt.group(2).strip()
            did = self.mgr.new_draft({"aid": self.aid, "kind": "reply", "trig": trig, "resp": resp,
                                      "chat_id": m.chat.id, "loc": None})
            await self._del(m)
            await self.open_inline(m.chat.id, f"draft:{did}")
            return
        md = RE_DELREPLY.match(text)
        if md:
            n = db.del_rules_by_trigger(self.aid, md.group(1).strip())
            await self._del(m)
            await self.client.send_message("me", f"🗑 {n} پاسخ برای «{md.group(1).strip()}» حذف شد." if n
                                           else f"پاسخی با متن «{md.group(1).strip()}» پیدا نشد.")
            return
        if text in REL_CMD or text.startswith("ری اکشن") or text == "حذف ری اکشن":
            await self._on_reply_command(m, text)

    @staticmethod
    def _has_link(m):
        """پیام لینک دارد؟ (متن/کپشن، موجودیت لینک، پیش‌نمایش وب، یا دکمهٔ لینک‌دار)"""
        t = (getattr(m, "text", None) or getattr(m, "caption", None) or "")
        if t and RE_URL.search(t):
            return True
        for ents in (getattr(m, "entities", None), getattr(m, "caption_entities", None)):
            for e in (ents or []):
                if str(getattr(e, "type", "")).split(".")[-1].upper() in ("URL", "TEXT_LINK"):
                    return True
        if getattr(m, "web_page", None):
            return True
        rm = getattr(m, "reply_markup", None)
        for row in (getattr(rm, "inline_keyboard", None) or []):
            for b in row:
                if getattr(b, "url", None):
                    return True
        return False

    async def delete_saved_links(self):
        """همهٔ پیام‌های دارای لینک در Saved Messages همین اکانت را پاک می‌کند (دسته‌ای، با رعایت FloodWait). تعداد پیام حذف‌شده را برمی‌گرداند."""
        ids, scanned, deleted = [], 0, 0

        async def flush():
            nonlocal ids, deleted
            while ids:
                batch, ids = ids[:100], ids[100:]
                for _ in range(5):
                    try:
                        await self.client.delete_messages("me", batch)
                        deleted += len(batch)
                        break
                    except FloodWait as fw:
                        await asyncio.sleep(min(int(getattr(fw, "value", 5) or 5) + 1, 120))
                    except Exception as e:
                        log_error("linkdel_batch", e, self.aid)
                        break
                await asyncio.sleep(0.4)

        async for msg in self.client.get_chat_history("me"):
            scanned += 1
            if self._has_link(msg):
                ids.append(msg.id)
            if len(ids) >= 100:
                await flush()
        await flush()
        log_activity("linkdel", f"{deleted}/{scanned}", self.aid)
        return deleted

    async def _del(self, m):
        try:
            await m.delete()
        except Exception:
            pass

    # ------------------------------------------------------------ دستورهای روشن/خاموش و تاس
    def _install_standby(self):
        """فقط پیام‌های خودِ صاحب حساب و فقط عبارت‌های «سلف آن/ان/فعال» بررسی می‌شود؛ هیچ کار دیگری نمی‌کند."""
        @self.client.on_message(filters.me & filters.text & ~filters.service & ~filters.channel)
        async def standby_cmd(_, m):
            try:
                if (m.text or "").strip() in POWER_ON:
                    await self._power_cmd(m, True)
            except Exception as e:
                log_error("standby_cmd", e, self.aid)

    async def _power_cmd(self, m, on):
        """«سلف آن/اف». اعلام در پیام‌های ذخیره‌شده؛ تغییر وضعیت با تأخیر کوتاه تا هندلر جاری تمام شود."""
        await self._del(m)
        if on and not db.sub_info(self.aid)["active"]:
            await self.client.send_message("me", "⏳ اشتراک این اکانت تمام شده؛ اول اشتراک را تمدید کن تا سلف روشن شود.")
            return
        a = db.get_account(self.aid) or {}
        if bool(a.get("enabled")) == on and bool(self.reaction_only) != on:
            await self.client.send_message("me", "✅ سلف از قبل " + ("روشن" if on else "خاموش") + " است.")
            return
        await self.client.send_message("me", ("🟢 سلف روشن می‌شود… چند ثانیه صبر کن." if on else
                                              "⏸ سلف خاموش شد. اشتراکت همچنان طبق تاریخ انقضا می‌گذرد؛ با «سلف آن» دوباره روشنش کن."))
        mgr, aid = self.mgr, self.aid

        async def later():
            await asyncio.sleep(1.5)
            ok, why = await mgr.set_power(aid, on)
            if on and not ok:
                log_error("power_on", why, aid)
        asyncio.get_running_loop().create_task(later())

    async def _dice_cmd(self, m, want):
        """«تاس N»: تاس می‌اندازد؛ اگر عدد دلخواه نیامد همان تاس را پاک می‌کند و دوباره می‌اندازد تا عدد بیاید."""
        if self._dice_busy:
            return
        self._dice_busy = True
        chat_id = m.chat.id
        await self._del(m)
        wrong, tries, got = [], 0, False
        try:
            while tries < DICE_MAX_TRIES:
                tries += 1
                try:
                    d = await self.client.send_dice(chat_id, "🎲")
                except FloodWait as e:
                    await asyncio.sleep(min(int(getattr(e, "value", 3) or 3), 30))
                    continue
                val = getattr(getattr(d, "dice", None), "value", None)
                if val == want:
                    got = True
                    break
                wrong.append(d.id)
                if len(wrong) >= 3:                       # حذف دسته‌ای در پس‌زمینه تا چرخه سریع بماند
                    batch, wrong = wrong, []
                    asyncio.get_running_loop().create_task(self._del_ids(chat_id, batch))
                await asyncio.sleep(0.25)
        finally:
            if wrong:
                await self._del_ids(chat_id, wrong)
            self._dice_busy = False
        if not got:
            try:
                await self.client.send_message("me", f"⚠️ بعد از {tries} بار انداختن، عدد {want} نیامد؛ دوباره امتحان کن.")
            except Exception:
                pass

    async def _del_ids(self, chat_id, ids):
        try:
            await self.client.delete_messages(chat_id, ids, revoke=True)
        except FloodWait as e:
            await asyncio.sleep(min(int(getattr(e, "value", 3) or 3), 20))
            try:
                await self.client.delete_messages(chat_id, ids, revoke=True)
            except Exception:
                pass
        except Exception as e:
            log_error("dice_delete", e, self.aid)

    async def _on_reply_command(self, m, text):
        r = m.reply_to_message
        target = r.from_user if r else None
        if not target:
            await self._del(m)
            await self.client.send_message("me", "⚠️ این دستور را باید روی پیام کاربر «ریپلای» کنی.")
            return
        await self._del(m)
        if text in REL_CMD:
            act, rel = REL_CMD[text]
            if act == "del":
                n = db.del_relation(self.aid, target.id, rel)
                await self.client.send_message("me", f"✅ {dname(target)} از لیست حذف شد." if n else "این کاربر در آن لیست نبود.")
            else:
                did = self.mgr.new_draft({"aid": self.aid, "kind": "rel", "rel": rel, "uid": target.id, "name": dname(target)})
                await self.open_inline(m.chat.id, f"draft:{did}")
            return
        if text == "حذف ری اکشن":
            n = db.del_reaction(self.aid, target.id)
            await self.client.send_message("me", "✅ ری‌اکشن حذف شد." if n else "برای این کاربر ری‌اکشنی ثبت نشده بود.")
            return
        emoji = text[len("ری اکشن"):].strip().split()[0] if text[len("ری اکشن"):].strip() else ""
        if not emoji:
            await self.client.send_message("me", "⚠️ مثال: ری اکشن 🥰 (روی پیام کاربر ریپلای کن)")
            return
        db.set_reaction(self.aid, target.id, emoji, dname(target))
        log_activity("reaction_set", f"{target.id} {emoji}", self.aid)
        await self.client.send_message("me", f"✅ از این به بعد روی هر پیام {dname(target)} ری‌اکشن {emoji} می‌زنم.")

    async def _capture_banner(self, m, text, job_id):
        """Store ANY message (text with formatting/quotes, photo+caption, music, video, file, sticker...) as the banner.
        The message is copied into Saved Messages and re-sent later with copy_message, which keeps the exact format."""
        src = m.reply_to_message if (text == "همین" and m.reply_to_message) else m
        try:
            if src.chat.id == self.me.id:
                ref = src.id
            else:
                ref = (await self.client.copy_message("me", src.chat.id, src.id)).id
        except Exception as e:
            log_error("banner_copy", e, self.aid)
            await self.client.send_message("me", f"⚠️ این نوع پیام قابل ذخیره نیست: {str(e)[:120]}\nیک پیام دیگر بفرست یا «لغو».")
            return False
        kind = MEDIA_FA.get(src.media.value if src.media else "", "")
        body = (src.text or src.caption or "").strip().replace("\n", " ")
        preview = (kind + " " + body[:50]).strip() or "پیام"
        db.update_job(job_id, src_chat=self.me.id, src_msg=ref, text=preview)
        if src is m and m.chat.id != self.me.id:
            await self._del(m)          # original is kept in Saved Messages
        elif src is not m:
            await self._del(m)          # the "همین" command message
        return True

    async def is_admin_in(self, chat_id, fresh=False):
        """آیا این حساب در آن گروه ادمین است؟ (خوشامد فقط وقتی کار می‌کند که حساب ادمین باشد تا ورود عضو را ببیند). کش ۵ دقیقه."""
        cache = self.__dict__.setdefault("_adm_cache", {})
        hit = cache.get(chat_id)
        if hit and not fresh and time.time() - hit[0] < 300:
            return hit[1]
        ok = False
        try:
            mem = await self.client.get_chat_member(chat_id, "me")
            ok = str(getattr(mem, "status", "")).split(".")[-1].upper() in ("ADMINISTRATOR", "OWNER", "CREATOR")
        except Exception:
            ok = False
        cache[chat_id] = (time.time(), ok)
        return ok

    async def _welcome_cmd(self, m, text):
        """خوشامد تنظیم <متن> | خوشامد روشن | خوشامد خاموش | خوشامد وضعیت — برای همین گروه."""
        body = text[len("خوشامد"):].strip()
        NEED_ADMIN = ("⛔ خوشامد فقط در گروه‌هایی کار می‌کند که این حساب <b>ادمین</b> آن است "
                      "(تا ورود عضو جدید را ببیند). اول حساب را ادمین گروه کن، بعد دوباره بنویس.")
        if body.startswith("تنظیم"):
            tpl = body[len("تنظیم"):].strip()
            if not tpl:
                await m.reply_text(f"متن را بعد از «خوشامد تنظیم» بنویس. برای نام کاربر از <code>{WELCOME_PLACEHOLDER}</code> استفاده کن.",
                                   parse_mode=ParseMode.HTML)
                return True
            db.set_welcome(self.aid, m.chat.id, text=tpl[:1500], enabled=1, title=m.chat.title or "")
            adm = await self.is_admin_in(m.chat.id, fresh=True)
            await m.reply_text("✅ خوش‌آمد این گروه تنظیم و روشن شد." + ("" if adm else
                               "\n⚠️ این حساب ادمین گروه نیست: در گروه‌های کوچک کار می‌کند، ولی در گروه‌های بزرگ تلگرام پیام «X پیوست» نمی‌فرستد و برای دیدن ورود باید حساب ادمین باشد."))
            return True
        if body in ("روشن", "خاموش"):
            if not db.get_welcome(self.aid, m.chat.id):
                await m.reply_text("اول متن را تنظیم کن: «خوشامد تنظیم …»")
                return True
            db.set_welcome(self.aid, m.chat.id, enabled=1 if body == "روشن" else 0)
            await m.reply_text("✅ خوش‌آمد روشن شد." if body == "روشن" else "⏹ خوش‌آمد خاموش شد.")
            return True
        if body == "تست":
            cfg = db.get_welcome(self.aid, m.chat.id)
            if not cfg or not cfg["text"].strip():
                await m.reply_text("اول متن را تنظیم کن: «خوشامد تنظیم …»")
                return True
            await m.reply_text(render_welcome(cfg["text"], [(m.from_user.id, dname(m.from_user))]), parse_mode=ParseMode.HTML)
            return True
        if body == "وضعیت":
            cfg = db.get_welcome(self.aid, m.chat.id)
            if not cfg:
                await m.reply_text("برای این گروه خوش‌آمدی تنظیم نشده است.")
            else:
                last = self.wel_last.get(m.chat.id)
                info = "هنوز ورودی‌ای توسط این حساب دیده نشده است."
                if last:
                    info = f"آخرین ورود دیده‌شده: {int(time.time() - last[0])} ثانیه پیش ({last[1]})" + (f"\n⚠️ خطای ارسال: {last[2]}" if last[2] not in ("", "seen") else "")
                adm = await self.is_admin_in(m.chat.id, fresh=True)
                await m.reply_text(("🟢 روشن" if cfg["enabled"] else "🔴 خاموش") + (" · 🛡 حساب ادمین است" if adm else " · ⚠️ حساب ادمین نیست؛ تا ادمین نشود خوشامد نمی‌فرستد") + "\n" + render_welcome(cfg["text"], [(m.from_user.id, dname(m.from_user))])
                                   + "\n\n" + info + "\n(در گروه‌های بزرگ تلگرام پیام «X پیوست» نمی‌فرستد؛ حساب باید ادمین باشد.)",
                                   parse_mode=ParseMode.HTML)
            return True
        return False

    async def _consume_pending(self, m, text):
        p, self.pending = self.pending, None
        kind = p["kind"]
        note = "✅ ثبت شد."
        if kind == "banner":
            ok = await self._capture_banner(m, text, p["job"])
            if not ok:
                self.pending = p
                return
            note = "✅ بنر ثبت شد."
        elif kind == "bcast":
            uids = list(p["uids"])
            if p["mode"] == "fwd":
                src = m.reply_to_message if (text == "همین" and m.reply_to_message) else m
                ref = (src.chat.id, src.id)
            else:
                got = await self._stash(m, text)
                if not got:
                    self.pending = p
                    return
                ref = got[0]
            asyncio.create_task(self.broadcast(p["mode"], ref, uids, scan=bool(p.get("scan"))))
            note = f"🚀 {'فوروارد' if p['mode'] == 'fwd' else 'ارسال'} همگانی به {len(uids)} نفر شروع شد (با فاصلهٔ ۱ تا ۵ ثانیه)."
            if not (p.get("imid") and p.get("back")):
                await self.client.send_message("me", note)
            p = dict(p, back="anres") if p.get("imid") else p
        elif kind == "interval":
            try:
                mins = max(MIN_INTERVAL, int(text.translate(_FA2EN).replace("دقیقه", "").strip()))
            except ValueError:
                self.pending = p
                return
            db.update_job(p["job"], interval_min=mins)
            await self._del(m)
        elif kind == "prefix":
            db.set_cfg(self.aid, custom_prefix=text[:40])
            await self._del(m)
            await self.apply_clock()
        elif kind in ("gmin", "gmax"):
            d = self.gdraft
            try:
                v = int(text.translate(_FA2EN).replace(",", "").replace("،", "").strip())
                if v < 0 or v > 10_000_000: raise ValueError
            except ValueError:
                self.pending = p
                await self._del(m)
                return
            await self._del(m)
            if not d or not d.get("sel"):
                p = dict(p, back="gift")
            elif kind == "gmin":
                d["min"] = v
                self.pending = {"kind": "gmax", "imid": p.get("imid"), "back": "ask:gmax:0", "ts": time.time()}
                p = dict(p, back="ask:gmax:0")
            else:
                if v <= 0 or v < max(d.get("min", 0), 125):
                    self.pending = p                                  # max must be >= min: ask again
                    return
                d["max"] = v
                p = dict(p, back="gdur")
        elif kind == "gqmax":
            try:
                v = int(text.translate(_FA2EN).replace(",", "").replace("،", "").strip())
                if v < 125 or v > 10_000_000: raise ValueError
            except ValueError:
                self.pending = p                                      # ≥ 125 لازم است؛ دوباره می‌پرسد
                await self._del(m)
                return
            await self._del(m)
            import self_gifts
            for o in db.list_gift_orders(self.aid, live_only=True):
                if o["names"] == ["*"]:
                    db.update_gift_order(self.aid, o["id"], status="stopped")
            db.add_gift_order(self.aid, ["*"], self_gifts.MIN_STARS, v, self_gifts.QUICK_HOURS, qty=self_gifts.QUICK_QTY)
            db.log_activity("gift_quick", f"all collections 125-{v}", self.aid)
        elif kind == "giftnum":
            try:
                v = int(text.translate(_FA2EN).strip())
                if v < 0: raise ValueError
            except ValueError:
                self.pending = p
                return
            f = p["field"]
            if f == "budget":
                db.set_gift_cfg(self.aid, budget=v, budget_since=int(time.time()))
            elif f.startswith("qty:"):
                db.update_gift_order(self.aid, int(f[4:]), qty=max(1, min(v, 100)))
            await self._del(m)
        elif kind == "jobname":
            db.update_job(p["job"], name=text[:30])
            await self._del(m)
        elif kind in ("tgadd", "srcset", "anref"):
            ref = await self.resolve_ref(m, text)
            await self._del(m)
            if not ref:
                self.pending = p
                await self.client.send_message("me", "❔ چت پیدا نشد. یک پیام از آن گروه/کانال فوروارد کن یا لینک / @یوزرنیم / آیدی عددی‌اش را بفرست (اکانت باید عضو باشد). «لغو» = انصراف")
                return
            cid, title, ckind = ref
            if kind == "tgadd":
                db.add_target(p["job"], cid, title)
                note = f"✅ «{title}» به مقصدها اضافه شد."
            elif kind == "srcset":
                if ckind != "channel":
                    self.pending = p
                    await self.client.send_message("me", "⚠️ مبدا باید یک کانال باشد.")
                    return
                last = 0
                try:
                    last = await self._latest_id(cid)
                except Exception as e:
                    log_error("fwd_baseline", e, self.aid)
                db.update_job(p["job"], source_chat=cid, last_msg=last)
                db.set_config(f"jsrc_title:{p['job']}", title[:60])
                note = f"✅ کانال مبدا: «{title}»؛ از این لحظه هر پست جدید فوروارد می‌شود."
            else:
                if not db.can(self.aid, "analysis"):
                    return
                try:
                    if p.get("imid"):
                        await self.mgr.bot.edit_inline_text(p["imid"], f"⏳ در حال آنالیز «{html.escape(title)}»…")
                except Exception:
                    pass
                total, rows = await self.analyze_group(cid)
                self.last_analysis = (title, total, rows)
                db.log_activity("analyze", f"{title}: {len(rows)} users", self.aid)
                p = dict(p, back="anres")
                note = f"✅ آنالیز «{title}» تمام شد."
        elif kind == "pvgate":
            fc = getattr(m, "forward_from_chat", None)
            ok, msg = await self.pg_set_channel(text, fc)
            self.pg_err = "" if ok else msg
            await self._del(m)
        if p.get("imid") and p.get("back"):
            try:
                from self_ui import render
                t, kb = await render(self, p["back"])
                await self.mgr.bot.edit_inline_text(p["imid"], t, reply_markup=kb)
            except Exception as e:
                log_error("pending_refresh", e, self.aid)
        else:
            await self.client.send_message("me", note)

    # ---- جوین اجباری پیوی (کم‌مصرف: کش در رم، بدون پولینگ؛ فقط با پیام ورودی پیوی اجرا می‌شود)
    def pg_reload(self):
        self.pg = db.get_pvgate(self.aid) or {"enabled": False, "chat_id": 0, "title": "", "link": ""}
        self.pg_exempt = db.pvgate_exempt_ids(self.aid)
        self.pg_ok.clear()

    async def _bot_api(self, method, **params):
        import aiohttp
        tok = getattr(self.mgr.bot, "bot_token", "") or ""
        s = _http_session()
        async with s.post(f"https://api.telegram.org/bot{tok}/{method}", data=params, timeout=aiohttp.ClientTimeout(total=12)) as r:
            return await r.json()

    async def pg_bot_is_admin(self, chat_id):
        try:
            me = await self.mgr.bot.get_me()
            d = await self._bot_api("getChatMember", chat_id=chat_id, user_id=me.id)
            return bool(d.get("ok")) and (d.get("result") or {}).get("status") in ("administrator", "creator")
        except Exception as e:
            log_error("pg_bot_admin", e, self.aid)
            return False

    async def pg_is_member(self, uid, fresh=False):
        """True = عضو است (یا بررسی ممکن نیست؛ در این حالت کاربر قفل نمی‌شود).
        عضویت هر بار که کسی پیام می‌دهد دوباره سنجیده می‌شود؛ فقط کش ۴۵ ثانیه‌ای برای جلوگیری از فشار روی API
        (قبلاً ۱۰ دقیقه بود و کسی که از کانال خارج می‌شد مدتی هنوز می‌توانست پیام بدهد). fresh=True کش را رد می‌کند."""
        now = time.time()
        hit = self.pg_ok.get(uid)
        if hit and not fresh and now - hit[0] < (PG_TTL_MEMBER if (hit[1] and len(hit) < 3) else PG_TTL_OTHER):
            return hit[1]
        ok = True
        measured = False
        try:
            d = await self._bot_api("getChatMember", chat_id=self.pg["chat_id"], user_id=uid)
            if d.get("ok"):
                r = d["result"]
                ok = r.get("status") in ("creator", "administrator", "member") or (r.get("status") == "restricted" and r.get("is_member", True))
                measured = True
            else:
                desc = str(d.get("description", "")).lower()
                if "participant_id_invalid" in desc or "user not found" in desc:
                    ok = False
                    measured = True
                elif now - self.pg_warned > 3600:                  # ربات ادمین نیست/کانال پیدا نشد → مالک خبردار می‌شود، کاربران قفل نمی‌شوند
                    self.pg_warned = now
                    log_error("pg_member", RuntimeError(desc[:120]), self.aid)
        except Exception as e:
            if now - self.pg_warned > 3600:
                self.pg_warned = now
                log_error("pg_member", e, self.aid)
        if len(self.pg_ok) > 3000:
            self.pg_ok = {k: v for k, v in self.pg_ok.items() if now - v[0] < 120}
        # نتیجهٔ واقعاً سنجیده‌شده: عضو ۴۵ ثانیه کش می‌شود؛ نتیجهٔ «بررسی ناممکن» (fail-open) فقط ۲۰ ثانیه
        self.pg_ok[uid] = (now, ok) if measured else (now, ok, "unverified")
        return ok

    async def _pv_gate(self, m, u):
        """True = پیام مسدود شد (پاک شد) و بقیهٔ پردازش باید متوقف شود."""
        if self.pg is None:
            self.pg_reload()
        pg = self.pg
        if not pg["enabled"] or not pg["chat_id"] or not db.can(self.aid, "pvgate"):
            return False
        if u.id in self.pg_exempt or u.id == 777000 or getattr(u, "is_contact", False):
            return False
        if await self.pg_is_member(u.id):
            return False
        try:                                                      # پاک کردن از هر دو طرف
            await self.client.delete_messages(m.chat.id, m.id, revoke=True)
        except Exception as e:
            if not isinstance(e, FloodWait):
                log_error("pg_delete", e, self.aid)
        now = time.time()
        if now - self.pg_notice.get(u.id, 0) >= 3600:            # هر ساعت فقط یک بار پیام جوین
            self.pg_notice[u.id] = now
            if len(self.pg_notice) > 2000:
                self.pg_notice = {k: v for k, v in self.pg_notice.items() if now - v < 3600}
            try:
                await self.open_inline(m.chat.id, f"pgn:{u.id}")
            except Exception as e:
                log_error("pg_notice", e, self.aid)
        return True

    def pg_notice_view(self, uid):
        """پیام کوتاه و دوستانه. لینک فقط روی دکمه است (بدون پیش‌نمایش بزرگ کانال)."""
        pg = self.pg or db.get_pvgate(self.aid) or {}
        title = html.escape(pg.get("title") or "کانال")
        link = pg.get("link") or ""
        txt = ("🔒 <b>برای پیام دادن، اول عضو کانال شو</b>\n\n"
               "🤖 این کاربر از <b>دستیار مدیریت کانال</b> استفاده می‌کند و فقط اعضای "
               f"«{title}» می‌توانند در پیوی به او پیام بدهند.\n\n"
               "📣 عضو که شدی، دکمهٔ «تأیید» را بزن ✅\n"
               "🧹 پیام‌های قبلی‌ات حذف شده؛ بعد از تأیید دوباره بنویس 🙏")
        rows = []
        if link:
            rows.append([InlineKeyboardButton("📣 عضویت در کانال", url=link)])
        rows.append([InlineKeyboardButton("✅ تأیید", callback_data=f"s:pgv:{int(uid)}~{self.aid}")])
        return txt, InlineKeyboardMarkup(rows)

    async def pg_set_channel(self, text, fwd_chat=None):
        """ورودی: @یوزرنیم | لینک | آیدی -100… ؛ کانال/گروه را پیدا و ادمین‌بودن ربات سلف‌ساز را بررسی می‌کند. (ok, پیام)"""
        ref = text.strip().split()[0] if text.strip() else ""
        link_in = ""
        if ref.startswith(("http://", "https://", "t.me/")):
            link_in = ref
            m = re.match(r"^(?:https?://)?t\.me/(?!\+|joinchat)([A-Za-z0-9_]{4,})/?$", ref)
            if m:
                ref = "@" + m.group(1)
        target = ref.lstrip("@") if ref.startswith("@") else ref
        if re.fullmatch(r"-?\d+", target or ""):
            target = int(target)
        try:
            if fwd_chat:
                chat = fwd_chat
            elif link_in and ("t.me/+" in link_in or "joinchat" in link_in):
                chat = await self.client.get_chat(link_in)
            else:
                chat = await self.client.get_chat(target)
        except Exception:
            return False, "❌ کانال/گروه پیدا نشد؛ آیدی، @یوزرنیم یا لینک درست بفرست (برای کانال خصوصی اکانت باید عضوش باشد)."
        ctype = str(getattr(chat, "type", "")).split(".")[-1].upper()
        if ctype not in ("CHANNEL", "SUPERGROUP", "GROUP"):
            return False, "❌ این یک کانال یا گروه نیست."
        if not await self.pg_bot_is_admin(chat.id):
            return False, f"❌ ربات سلف‌ساز (@{self.mgr.bot_username}) در این کانال/گروه <b>ادمین</b> نیست. اول ادمینش کن بعد دوباره بفرست."
        link = ""
        if getattr(chat, "username", None):
            link = f"https://t.me/{chat.username}"
        elif link_in and "t.me" in link_in:
            link = link_in
        else:
            link = getattr(chat, "invite_link", "") or ""
            if not link:
                try:
                    link = await self.client.export_chat_invite_link(chat.id)
                except Exception:
                    link = ""
        db.set_pvgate(self.aid, chat_id=chat.id, title=(chat.title or "")[:60], link=link)
        self.pg_reload()
        return True, "✅ کانال ثبت شد."

    # ---- incoming
    def _cool(self, key, sec):
        now = time.time()
        if now - self.cool.get(key, 0) < sec:
            return False
        self.cool[key] = now
        if len(self.cool) > 5000:
            self.cool = {k: v for k, v in self.cool.items() if now - v < 120}
        return True

    async def _on_incoming(self, m):
        u = m.from_user
        if not u or u.is_bot:
            return
        self.buf["m"] += 1
        self.buf["u"].add(u.id)
        aid = self.aid
        if m.chat.type == ChatType.PRIVATE and await self._pv_gate(m, u):
            return
        # reaction
        for rx in db.list_reactions(aid):
            if rx["target_user_id"] == u.id:
                try:
                    await self.client.send_reaction(m.chat.id, m.id, rx["reaction"])
                except FloodWait as e:
                    await asyncio.sleep(min(e.value, 30))
                except Exception as e:
                    if self._cool(("rxerr", u.id), 600):
                        log_error("reaction", e, aid)
                break
        # relations
        rels = [r for r in db.list_relations(aid) if r["target_user_id"] == u.id]
        if rels and self._cool(("rel", u.id), 15):
            r = random.choice(rels)
            key = (u.id, r["relation"])
            t = pick_text(r["relation"], r["target_gender"], self.last_rel_text.get(key))
            self.last_rel_text[key] = t
            if len(self.last_rel_text) > 2000:
                self.last_rel_text.clear()
            await self._reply(m, t)
            return
        # reply rules
        text = (m.text or "").strip()
        if not text:
            return
        is_group = m.chat.type in (ChatType.GROUP, ChatType.SUPERGROUP)
        is_pv = m.chat.type == ChatType.PRIVATE
        low = text.lower()
        hits = []
        for r in db.list_rules(aid):
            loc = r["location_type"]
            if loc == "groups" and not is_group: continue
            if loc == "pvs" and not is_pv: continue
            if loc == "chat" and m.chat.id != r["location_chat_id"]: continue
            trig, mode = r["trigger_text"], r["mode"]
            if mode == "contains":
                ok = trig.lower() in low
            elif mode == "exact":
                ok = low == trig.lower() and not m.reply_to_message
            else:  # reply_only
                rp = m.reply_to_message
                ok = bool(rp and rp.from_user and rp.from_user.id == self.me.id and low == trig.lower())
            if ok:
                hits.append(r)
        if hits and self._cool(("rule", m.chat.id, u.id), 3):
            await self._reply(m, random.choice(hits)["response_text"])

    async def _ar_notice(self, wait):
        """یک‌بار در هر پنجره: به پیام‌های ذخیره‌شده اطلاع می‌دهد که سقف پاسخ خودکار پر شده است."""
        mins = max(1, int(wait // 60) + (1 if wait % 60 else 0))
        try:
            await self.client.send_message(
                "me", "⚠️ <b>سقف مصرف پاسخ خودکار شما به پایان رسید.</b>\n\n"
                      "تعداد پاسخ مجاز در یک ساعت تکمیل شده است.\n\n"
                      f"⏳ حدود <b>{mins} دقیقه</b> دیگر سیستم خودکار دوباره فعال می‌شود "
                      "(فقط به پیام‌های جدیدِ بعد از آن پاسخ داده می‌شود؛ پیام‌های این بازه بعداً جواب داده نمی‌شوند).\n\n"
                      "💎 برای دریافت ظرفیت بیشتر می‌توانید اشتراک خود را ارتقا دهید.", parse_mode=ParseMode.HTML)
        except Exception as e:
            log_error("ar_notice", e, self.aid)

    async def _reply(self, m, text):
        ok_, notify_, wait_ = db.ar_gate(self.aid)          # سقف ساعتی پاسخ خودکار بر اساس پلن
        if not ok_:
            if notify_:
                asyncio.get_running_loop().create_task(self._ar_notice(wait_))
            return
        try:
            await self.client.send_chat_action(m.chat.id, __import__("pyrogram").enums.ChatAction.TYPING)
        except Exception:
            pass
        await self._throttle()
        if await self._safe(lambda: m.reply_text(text)):
            self.buf["r"] += 1
            db.ar_count(self.aid)                              # فقط پاسخ واقعاً ارسال‌شده شمرده می‌شود
