"""Auto-buy of NFT (upgraded / collectible) Star Gifts from Telegram's Resale market.

Orders model: up to 5 live orders per account. Each order = a set of collections + min/max price (⭐) + lifetime
(e.g. 3h) + quantity. One background loop scans every collection that any live order needs, several times per
second, and buys the moment a matching listing appears (no confirmation, rivals are fast).

MTProto only (Kurigram/Pyrogram userbot):
  payments.getStarGifts       -> catalog (collection name -> gift_id)
  payments.getResaleStarGifts -> listings of one collection, cheapest first, Stars only
  payments.getPaymentForm     -> inputInvoiceStarGiftResale(slug, to_id=self)
  payments.sendStarsForm      -> the purchase

Every matching listing is bought for real with the account's Stars. If it cannot be bought (too little Stars, budget,
or a rival was faster) the gift link + price is sent to Saved Messages; every success is reported there too.
"""
import asyncio, os, time, zlib
from types import SimpleNamespace
import self_db as db
from self_db import log_error

try:
    from pyrogram import raw
    from pyrogram.errors import FloodWait, RPCError
    HAVE_RAW = all(hasattr(raw.functions.payments, n) for n in ("GetResaleStarGifts", "GetPaymentForm", "SendStarsForm", "GetStarGifts")) \
        and hasattr(raw.types, "InputInvoiceStarGiftResale")
except Exception:                      # pragma: no cover
    raw = None
    HAVE_RAW = False

    class FloodWait(Exception):
        value = 5

    class RPCError(Exception):
        pass

# مقیاس سرعت (درصد): (درصد، فاصلهٔ درخواست‌ها به میلی‌ثانیه، تعداد کارگر موازی، فاصلهٔ خواندن دوبارهٔ کاتالوگ به ثانیه)
# ۱۰٪ هم هنوز سریع است؛ ۱۰۰٪ حداکثر فشار ممکن (سریع‌تر از رقیب‌ها) و در صورت FloodWait تلگرام خودکار کند می‌شود.
SPEED_LEVELS = [(10, 400, 2, 2.5), (20, 300, 3, 2.0), (30, 220, 4, 1.6), (40, 160, 5, 1.2), (50, 120, 6, 1.0),
                (60, 90, 7, 0.8), (70, 70, 8, 0.7), (80, 55, 9, 0.6), (90, 45, 10, 0.5), (100, 30, 12, 0.35)]


def level_of(gap_ms):
    """نزدیک‌ترین سطح به مقدار ذخیره‌شده (سازگار با مقدارهای قدیمی ۵۰/۱۰۰/۲۰۰/۴۰۰/۸۰۰)."""
    return min(SPEED_LEVELS, key=lambda l: abs(l[1] - int(gap_ms or 100)))


def speed_bar(pct):
    n = max(1, min(10, round(pct / 10)))
    return "▰" * n + "▱" * (10 - n) + f" {pct}٪"


def speed_label(gap_ms):
    return speed_bar(level_of(gap_ms)[0])


CATALOG_TTL = {l[1]: l[3] for l in SPEED_LEVELS}
RETRY_SLUG_AFTER = 20          # a listing that was just tried is not retried for this long
MAX_ORDERS = db.MAX_GIFT_ORDERS
MIN_STARS = 125               # کف قیمت فروش مجدد گیفت NFT در تلگرام؛ حداقل همهٔ سفارش‌ها
QUICK_HOURS = 24 * 365 * 5    # «خرید فوری» عملاً تا وقتی خاموش نشود فعال می‌ماند
QUICK_QTY = 100000
SPEEDS = [(l[1], speed_bar(l[0])) for l in SPEED_LEVELS]        # سازگاری با کد قدیمی
WORKERS = {l[1]: l[2] for l in SPEED_LEVELS}
DURATIONS = [1, 2, 3, 6, 12, 24]

ERR_FA = {
    "BALANCE_TOO_LOW": "موجودی استارز کافی نیست",
    "STARGIFT_USAGE_LIMITED": "این گیفت تمام شده / محدودیت خرید دارد",
    "STARGIFT_NOT_FOUND": "این گیفت دیگر در بازار نیست",
    "STARGIFT_RESELL_CURRENCY_NOT_ALLOWED": "این گیفت فقط با TON قابل خرید است",
    "STARGIFT_OWNER_INVALID": "مالک گیفت نامعتبر است",
    "STARGIFT_SLUG_INVALID": "شناسهٔ گیفت نامعتبر است",
    "STARGIFT_USER_USAGE_LIMITED": "سقف تعداد خرید این گیفت برای اکانت پر شده",
    "API_GIFT_RESTRICTED_UPDATE_APP": "تلگرام این نسخهٔ کلاینت را برای خرید گیفت محدود کرده؛ کتابخانهٔ kurigram را آپدیت کنید",
    "FORM_UNSUPPORTED": "این نسخهٔ کلاینت فرم پرداخت را پشتیبانی نمی‌کند؛ kurigram را آپدیت کنید",
    "FORM_EXPIRED": "فرم پرداخت منقضی شد",
    "FORM_SUBMIT_DUPLICATE": "درخواست خرید تکراری بود",
    "STARS_FORM_AMOUNT_MISMATCH": "قیمت در لحظهٔ خرید تغییر کرد",
    "PRECHECKOUT_FAILED": "بررسی پیش از پرداخت رد شد",
    "TO_ID_INVALID": "گیرندهٔ گیفت نامعتبر است",
    "PEER_ID_INVALID": "گیرندهٔ گیفت نامعتبر است",
    "VERIFICATION_NEEDED": "پرداخت نیاز به تأیید دارد",
}

# ---------------------------------------------------------------- emojis (one per collection)
_EXACT = {
    "plush pepe": "🐸", "lol pop": "🍭", "hypno lollipop": "🍭", "heart locket": "💖", "durov's cap": "🧢", "precious peach": "🍑",
    "heroic helmet": "🪖", "mighty arm": "💪", "nail bracelet": "📿", "astral shard": "💠", "gem signet": "💎", "eternal rose": "🌹",
    "berry box": "🍓", "bunny muffin": "🧁", "candy cane": "🍬", "cookie heart": "🍪", "crystal ball": "🔮", "desk calendar": "🗓",
    "diamond ring": "💍", "easter egg": "🥚", "electric skull": "💀", "eternal candle": "🕯", "evil eye": "🧿", "flying broom": "🧹",
    "genie lamp": "🪔", "hanging star": "⭐", "hex pot": "🍲", "homemade cake": "🎂", "ion gem": "🔷", "jack-in-the-box": "🤡",
    "jelly bunny": "🐰", "jester hat": "🃏", "jingle bells": "🔔", "kissed frog": "👑", "light sword": "⚔️", "loot bag": "💰",
    "love candle": "❤️‍🔥", "love potion": "🧪", "lunar snake": "🐍", "mad pumpkin": "🎃", "magic potion": "⚗️", "mini oscar": "🏆",
    "neko helmet": "🐱", "party sparkler": "🎇", "pet snake": "🐍", "record player": "🎵", "sakura flower": "🌸", "santa hat": "🎅",
    "scared cat": "🙀", "sharp tongue": "👅", "signet ring": "💍", "skull flower": "🌺", "sleigh bell": "🛎", "snake box": "🐍",
    "snoop cigar": "🚬", "snoop dogg": "🐶", "spiced wine": "🍷", "spy agaric": "🍄", "star notepad": "📒", "swiss watch": "⌚",
    "tama gadget": "🐣", "top hat": "🎩", "toy bear": "🧸", "trapped heart": "💔", "vintage cigar": "🚬", "voodoo doll": "🪆",
    "winter wreath": "🎄", "witch hat": "🧙", "b-day candle": "🎂", "big year": "🎊", "bonded ring": "💍", "bow tie": "🎀",
    "bling binky": "🍼", "moon pendant": "🌙", "ginger cookie": "🍪", "holiday drink": "🥂", "ice cream": "🍦", "input key": "🔑",
    "instant ramen": "🍜", "khabib's papakha": "🧢", "lush bouquet": "💐", "whip cupcake": "🧁", "valentine box": "💝",
    "xmas stocking": "🧦", "restless jar": "🫙", "westside sign": "🪧", "joyful bundle": "🎁", "perfume bottle": "🧴",
    "faith amulet": "📿", "fresh socks": "🧦", "happy brownie": "🍫", "ionic dryer": "💨", "low rider": "🚗", "pool float": "🛟",
    "pretty posy": "🌼", "rare bird": "🦜", "swag bag": "👜", "snow globe": "🔮", "snow mittens": "🧤", "stellar rocket": "🚀",
    "sky stilettos": "👠",
}
_KEYWORDS = [("pepe", "🐸"), ("frog", "🐸"), ("pop", "🍭"), ("lolli", "🍭"), ("candy", "🍬"), ("heart", "💖"), ("rose", "🌹"),
             ("flower", "🌸"), ("cake", "🎂"), ("cookie", "🍪"), ("cat", "🐱"), ("dog", "🐶"), ("bear", "🧸"), ("snake", "🐍"),
             ("ring", "💍"), ("gem", "💎"), ("star", "⭐"), ("moon", "🌙"), ("skull", "💀"), ("hat", "🎩"), ("cap", "🧢"),
             ("bell", "🔔"), ("cigar", "🚬"), ("potion", "🧪"), ("candle", "🕯"), ("bunny", "🐰"), ("egg", "🥚"),
             ("ice", "🍦"), ("cup", "🧁"), ("watch", "⌚"), ("key", "🔑"), ("rocket", "🚀"), ("bird", "🦜"), ("socks", "🧦")]
_POOL = ["🎁", "✨", "🔥", "🌟", "🪩", "🎈", "🧿", "🌈", "🍀", "🎯", "🧩", "🪄"]


def emoji_for(name):
    n = " ".join((name or "").casefold().split())
    if n in _EXACT:
        return _EXACT[n]
    for k, e in _KEYWORDS:
        if k in n:
            return e
    return _POOL[zlib.crc32(n.encode()) % len(_POOL)]


def err_id(e):
    return (getattr(e, "ID", None) or getattr(e, "MESSAGE", None) or type(e).__name__ or "").upper().split(" ")[0]


def unique_price(g):
    """Stars price of a resale listing (None if it is TON-only)."""
    for a in (getattr(g, "resell_amount", None) or []):
        if type(a).__name__ == "StarsAmount":
            return int(a.amount)
    old = getattr(g, "resell_stars", None)                  # older layers
    return int(old) if old else None


def norm(s):
    return " ".join((s or "").casefold().split())


def nft_link(slug):
    return f"https://t.me/nft/{slug}"


class GiftTrader:
    def __init__(self, eng):
        self.eng = eng
        self.aid = eng.aid
        self.client = eng.client
        self._gap_lock = asyncio.Lock()
        self._next_slot = 0.0
        self._pause_until = 0.0      # global FloodWait pause
        self._gap_extra = 0.0        # grows after FloodWait, decays while things go well
        self._catalog = []           # [(gift_id, title, resale_count, floor_price)]
        self._catalog_ts = 0
        self._snap = {}              # gift_id -> (resale_count, floor) from the previous catalog read
        self._changed = set()        # collections whose count rose / floor dropped since the last read (scanned first)
        self._scanned = {}           # gift_id -> last scan ts (stalest first)
        self._cheap = {}             # gift_id -> (price, title, slug, ts) cheapest listing seen on the last scan
        self._flood_n = 0
        self._found = set()          # (order_id, slug) already announced in Saved Messages
        self._sv_times = []          # v26: زمان آخرین پیام‌های ارسالی به Saved Messages (سقف ۶ پیام در دقیقه)
        self._sv_dropped = 0
        self._sv_flush = False
        self._nb_n = 0               # v26: خریدنشدن به‌علت کمبود موجودی؛ فقط یک خلاصه هر ۱۰ دقیقه
        self._nb_ts = 0.0
        self._kw = {"stars_only": True}   # optional kwargs of GetResaleStarGifts that this library accepts
        self._bad = {}               # gift_id -> retry-after ts (collections that raise errors are skipped for a while)
        self._tried = {}             # slug -> ts
        self._alerted = set()        # (order_id, slug)
        self._inflight = {}          # order_id -> running purchases
        self._tasks = set()
        self._balance = None
        self._balance_ts = 0
        self._expire_ts = 0
        self._err_ts = {}
        self.last_scan = 0
        self.last_note = ""
        self.last_err = ""
        self.last_matches = 0
        self.passes = 0
        self.hot = set()
        self.cheapest = 0
        self._boost = (0, 0.0)       # (gap_ms, until) سرعت موقت وقتی برای کاربر دیگری اسکات می‌کنیم
        self._pub_ts = 0.0
        self._pub_live = False
        self.scout_helping = 0       # تعداد خریدارهایی که الان کمک‌شان می‌کنیم
        self.scout_workers = 1       # تعداد اکانت‌های زندهٔ همین سلف‌ساز
        self.scout_finds_in = 0      # آگهی‌هایی که اکانت‌های دیگر برای این اکانت پیدا کردند
        self.scout_finds_out = 0     # آگهی‌هایی که این اکانت برای دیگران پیدا کرد

    # ------------------------------------------------------------ plumbing
    @property
    def last_balance(self):
        return self._balance

    def _speed(self):
        own = db.get_gift_cfg(self.aid).get("gap_ms") or 100
        gap, until = self._boost
        if gap and until > time.time():
            return min(own, gap)
        return own

    def _gap(self):
        return max(0.025, level_of(self._speed())[1] / 1000.0) + self._gap_extra

    def _log_err(self, msg):
        """Visible in the panel + report (deduplicated, at most once a minute per message)."""
        msg = str(msg)[:160]
        self.last_err = msg
        if time.time() - self._err_ts.get(msg, 0) > 60:
            self._err_ts[msg] = time.time()
            db.log_gift(self.aid, "error", "", "", 0, 0, msg)
            if len(self._err_ts) > 200:
                self._err_ts.clear()

    async def _req(self, fn, urgent=False):
        """Paced scan request (global gap = speed setting, shared by all workers) with FloodWait handling.
        urgent=True (collections that probably have a fresh cheap listing) skips the queue but still obeys FloodWait."""
        for _ in range(4):
            if urgent:
                now = time.time()
                slot = max(now, self._pause_until)
            else:
                async with self._gap_lock:
                    now = time.time()
                    slot = max(now, self._next_slot, self._pause_until)
                    self._next_slot = slot + self._gap()
            if slot > now:
                await asyncio.sleep(slot - now)
            try:
                r = await fn()
                self._gap_extra = max(0.0, self._gap_extra - 0.01)
                return r
            except FloodWait as e:
                v = int(getattr(e, "value", 5) or 5)
                self._flood_n += 1
                self._pause_until = time.time() + v + 1
                self._gap_extra = min(2.0, self._gap_extra + 0.25)
                self.last_note = f"FloodWait {v}s (سرعت خودکار کم شد)"
        raise RuntimeError("FLOOD_WAIT_REPEATED")

    async def _fast(self, fn):
        """Purchase calls: no pacing (speed matters), only FloodWait handling."""
        for _ in range(2):
            try:
                return await fn()
            except FloodWait as e:
                await asyncio.sleep(min(int(getattr(e, "value", 2) or 2) + 1, 30))
        raise RuntimeError("FLOOD_WAIT_REPEATED")

    async def balance(self, force=False):
        if not force and self._balance is not None and time.time() - self._balance_ts < 45:
            return self._balance
        b = await self._req(lambda: self.client.get_stars_balance())
        self._balance, self._balance_ts = int(b), time.time()
        return self._balance

    async def catalog(self, force=False):
        if self._catalog and not force and time.time() - self._catalog_ts < level_of(self._speed())[3]:
            return self._catalog
        r = await self._req(lambda: self.client.invoke(raw.functions.payments.GetStarGifts(hash=0)))
        out = []
        for g in getattr(r, "gifts", []) or []:
            if type(g).__name__ != "StarGift":
                continue
            title = getattr(g, "title", None)
            if title:
                out.append((g.id, title, int(getattr(g, "availability_resale", 0) or 0), int(getattr(g, "resell_min_stars", 0) or 0)))
        if out:
            for gid, _t, c, f in out:
                old = self._snap.get(gid)
                if old is None or c > old[0] or (f and (not old[1] or f < old[1])):
                    self._changed.add(gid)
                self._snap[gid] = (c, f)
            self._catalog, self._catalog_ts = out, time.time()
        return self._catalog

    async def collections(self):
        """[(title, resale_count)] sorted by name — for the picker."""
        cat = await self.catalog(force=True)
        seen = {}
        for _, t, c, _f in cat:
            seen[t] = max(seen.get(t, 0), c)
        return sorted(seen.items(), key=lambda x: x[0].casefold())

    # ------------------------------------------------------------ scanning
    async def _resale(self, gift_id, offset, limit=8, urgent=False):
        """GetResaleStarGifts, cheapest first. Optional kwargs (stars_only) are dropped if the library rejects them."""
        for _ in range(3):
            kw = dict(self._kw)
            try:
                req = raw.functions.payments.GetResaleStarGifts(gift_id=gift_id, offset=offset, limit=limit, sort_by_price=True, **kw)
            except TypeError:
                if not self._kw:
                    raise
                self._kw = {}
                continue
            return await self._req(lambda: self.client.invoke(req), urgent)
        raise RuntimeError("RESALE_REQUEST_UNSUPPORTED")

    async def listings(self, gift_id, lo, hi, urgent=False):
        """Cheapest-first Stars listings of one collection inside [lo, hi]."""
        out, offset = [], ""
        for _ in range(4):
            r = await self._resale(gift_id, offset, urgent=urgent)
            items = [g for g in (getattr(r, "gifts", []) or []) if type(g).__name__ == "StarGiftUnique"]
            last_price = None
            if not offset:
                for g in items:                                  # cheapest listing seen (shown in the panel as proof the scan works)
                    p0 = unique_price(g)
                    if p0 is not None:
                        self._cheap[gift_id] = (p0, getattr(g, "title", "?"), g.slug, time.time())
                        break
            for g in items:
                p = unique_price(g)
                if p is None:
                    continue
                last_price = p
                if p > hi:
                    return out
                if p >= lo:
                    out.append((p, g))
            offset = getattr(r, "next_offset", None)
            if not offset or not items or last_price is None or last_price > hi:
                break
            if out:
                break
        return out

    def _is_mine(self, g):
        o = getattr(g, "owner_id", None)
        return bool(o and getattr(o, "user_id", None) == self.eng.me.id)

    def _targets(self, orders, cat, track=True):
        """[(gift_id, [orders])] wanted by an order and not known-bad. NO price-floor filtering (caps are often below
        the floor on purpose). Order: collections whose resale count rose / floor dropped first, then stalest scan."""
        by_title = {}
        floor = {}
        live_gids = []
        for gid, t, c, f in cat:
            by_title.setdefault(norm(t), []).append(gid)
            floor[gid] = f
            if c > 0:
                live_gids.append(gid)
        out = {}
        now = time.time()
        for o in orders:
            for name in o["names"]:
                # "*" = همهٔ مجموعه‌ها (خرید فوری): هر مجموعه‌ای که آگهی دست‌دوم دارد، حتی کالکشن‌های جدید
                for gid in (live_gids if name == "*" else by_title.get(norm(name), [])):
                    if self._bad.get(gid, 0) > now:
                        continue
                    if o not in out.setdefault(gid, []):
                        out[gid].append(o)
        hot = set()
        for gid, ords in out.items():
            f = floor.get(gid, 0)
            if f and any(f <= o["max_price"] for o in ords):
                hot.add(gid)                      # catalog says a listing at/below the cap exists RIGHT NOW
        if track:
            self.hot = hot
            cheapest = [(floor[g], g) for g in out if floor.get(g)]
            self.cheapest = min(cheapest)[0] if cheapest else 0
        ranked = sorted(out.items(), key=lambda kv: (kv[0] not in hot, kv[0] not in self._changed, self._scanned.get(kv[0], 0)))
        self._last_hot = hot
        return ranked

    async def _scan_gid(self, gid, ords, hot=False, buyer_id=None):
        """Returns [(price, gift, order)] for one collection, cheapest first (no buying)."""
        lo, hi = min(o["min_price"] for o in ords), max(o["max_price"] for o in ords)
        self._changed.discard(gid)
        self._scanned[gid] = time.time()
        try:
            found = await self.listings(gid, lo, hi, urgent=hot or gid in self.hot)
        except asyncio.CancelledError:
            raise
        except Exception as e:
            if "FLOOD" not in err_id(e) and "FLOOD" not in str(e).upper():
                self._bad[gid] = time.time() + 120                 # skip a broken collection for 2 min, keep scanning the rest
            self._log_err(f"مجموعه {gid}: {err_id(e)}")
            return []
        res = []
        for price, g in found:
            if self._is_mine(g):
                continue
            if buyer_id and getattr(getattr(g, "owner_id", None), "user_id", None) == buyer_id:
                continue                                     # آگهی خودِ خریدار
            for o in sorted(ords, key=lambda x: x["id"]):
                if o["min_price"] <= price <= o["max_price"]:
                    res.append((price, g, o))
                    break
        return res

    async def preview(self):
        """One pass over all live orders WITHOUT buying (for the 'test scan' button): [(price,title,num,slug,order_id)]"""
        orders = db.list_gift_orders(self.aid, live_only=True)
        if not orders:
            return []
        cat = await self.catalog(force=True)
        res = []
        for gid, ords in self._targets(orders, cat):
            for price, g, o in await self._scan_gid(gid, ords):
                res.append((price, getattr(g, "title", "?"), getattr(g, "num", 0), g.slug, o["id"]))
        res.sort()
        self.last_scan = int(time.time())
        return res

    # ------------------------------------------------------------ notify / alert
    async def _saved(self, text, force=False):
        now = time.time()
        self._sv_times = [t for t in self._sv_times if now - t < 60]
        if not force and len(self._sv_times) >= 6:           # سیل پیام (هزاران لینک گیفت) ممنوع؛ فقط شمارش و یک خلاصه
            self._sv_dropped += 1
            if not self._sv_flush:
                self._sv_flush = True
                t = asyncio.create_task(self._flush_dropped())
                self._tasks.add(t)
                t.add_done_callback(self._tasks.discard)
            return
        self._sv_times.append(now)
        try:
            await self.client.send_message("me", text)
        except Exception as e:
            self._log_err(f"ارسال پیام به Saved Messages ناموفق: {err_id(e)}")

    async def _flush_dropped(self):
        await asyncio.sleep(65)
        n, self._sv_dropped, self._sv_flush = self._sv_dropped, 0, False
        if n:
            await self._saved(f"📦 برای جلوگیری از شلوغی پیام‌های ذخیره‌شده، {n} اعلان گیفت دیگر ارسال نشد (در گزارش ربات ثبت شده‌اند).", force=True)

    def _announce(self, order, price, g):
        """The moment a matching listing is seen: link + price to Saved Messages (once per order+gift), in the background."""
        key = (order["id"], g.slug)
        if key in self._found:
            return
        self._found.add(key)
        if len(self._found) > 3000:
            self._found.clear()
        title, num = getattr(g, "title", "?"), getattr(g, "num", 0)
        db.log_gift(self.aid, "found", title, g.slug, num, price, f"سفارش #{order['id']}")
        t = asyncio.create_task(self._saved(
            f"👀 <b>گیفت هم‌بازه پیدا شد</b>\n{emoji_for(title)} {title} #{num}\n💰 قیمت: <b>{price} ⭐</b> | سفارش #{order['id']}\n"
            f"🔗 {nft_link(g.slug)}\n⏳ تلاش برای خرید..."))
        self._tasks.add(t)
        t.add_done_callback(self._tasks.discard)

    async def _alert(self, order, price, g, reason):
        """Gift could NOT be bought -> link + Stars price + reason to Saved Messages (once per order+gift)."""
        key = (order["id"], g.slug)
        if key in self._alerted:
            return
        self._alerted.add(key)
        if len(self._alerted) > 3000:
            self._alerted.clear()
        title, num = getattr(g, "title", "?"), getattr(g, "num", 0)
        db.log_gift(self.aid, "nobalance" if reason.startswith("⭐") else "failed", title, g.slug, num, price, reason[:200])
        if reason.startswith("⭐"):                       # موجودی کافی نیست: به‌جای یک پیام برای هر گیفت، هر ۱۰ دقیقه یک خلاصه (بدون لینک)
            self._nb_n += 1
            if time.time() - self._nb_ts < 600:
                return
            n, self._nb_n, self._nb_ts = self._nb_n, 0, time.time()
            return await self._saved(f"🎁❌ <b>موجودی استارز کافی نیست</b>\nدر ۱۰ دقیقهٔ اخیر {n} گیفت هم‌بازه پیدا شد ولی خریده نشد.\n"
                                     f"آخرین: {emoji_for(title)} {title} #{num} — <b>{price} ⭐</b>\n💡 استارز اکانت را شارژ کن؛ جزئیات هر مورد در گزارش ربات است.")
        await self._saved(f"🎁❌ <b>خریده نشد</b>\n{emoji_for(title)} {title} #{num}\n"
                          f"💰 قیمت: <b>{price} ⭐</b>\n📌 سفارش #{order['id']}\n⚠️ علت: {reason}\n🔗 {nft_link(g.slug)}")

    # ------------------------------------------------------------ buying
    def _budget_left(self, cfg):
        if not cfg["budget"]:
            return None
        _, spent, _ = db.gift_totals(self.aid, cfg["budget_since"])
        return max(0, cfg["budget"] - spent)

    async def _pay(self, slug, max_price):
        """GetPaymentForm + SendStarsForm; one retry when the form expired / price moved. Returns total Stars paid."""
        last = None
        for attempt in range(2):
            try:
                invoice = raw.types.InputInvoiceStarGiftResale(slug=slug, to_id=raw.types.InputPeerSelf())
                form = await self._fast(lambda: self.client.invoke(raw.functions.payments.GetPaymentForm(invoice=invoice)))
                inv = getattr(form, "invoice", None)
                if inv is None or getattr(inv, "currency", "") != "XTR":
                    raise RuntimeError("STARGIFT_RESELL_CURRENCY_NOT_ALLOWED")
                total = sum(int(p.amount) for p in inv.prices)
                if total > max_price or total < 0:
                    raise RuntimeError(f"PRICE_ABOVE_CAP:{total}")
                res = await self._fast(lambda: self.client.invoke(raw.functions.payments.SendStarsForm(form_id=form.form_id, invoice=invoice)))
                if type(res).__name__ == "PaymentVerificationNeeded":
                    raise RuntimeError("VERIFICATION_NEEDED")
                return total
            except asyncio.CancelledError:
                raise
            except Exception as e:
                last = e
                if err_id(e) in ("FORM_EXPIRED", "STARS_FORM_AMOUNT_MISMATCH") and attempt == 0:
                    continue
                raise
        raise last

    async def _do_buy(self, order, price, g):
        title, slug, num = getattr(g, "title", "?"), g.slug, getattr(g, "num", 0)
        oid = order["id"]
        try:
            total = await self._pay(slug, order["max_price"])
            db.log_gift(self.aid, "bought", title, slug, num, total, f"سفارش #{oid}")
            if self._balance is not None:
                self._balance = max(0, self._balance - total)
            bought, qty, done = db.bump_gift_order(self.aid, oid)
            await self._saved(f"🎁✅ <b>گیفت NFT خریداری شد</b>\n{emoji_for(title)} {title} #{num}\n💰 {total} ⭐ | سفارش #{oid} ({bought}/{qty})\n🔗 {nft_link(slug)}"
                              + ("\n🏁 سفارش کامل شد." if done else ""))
        except asyncio.CancelledError:
            raise
        except Exception as e:
            eid = err_id(e) if not isinstance(e, RuntimeError) else str(e).upper()
            if eid.startswith("PRICE_ABOVE_CAP"):
                tot = eid.split(":")[-1]
                db.log_gift(self.aid, "skipped", title, slug, num, tot, f"قیمت فرم ({tot}⭐) از سقف ({order['max_price']}⭐) بیشتر شد")
                fa = f"قیمت در لحظهٔ خرید {tot}⭐ شد (بیشتر از سقف)"
            else:
                fa = ERR_FA.get(eid, f"{eid} {str(e)[:60]}")
                if eid in ("STARGIFT_NOT_FOUND", "STARGIFT_USAGE_LIMITED", "STARGIFT_SLUG_INVALID"):
                    fa = "ربات دیگری زودتر خرید یا از بازار برداشته شد"
            log_error("gift_buy", f"{eid} {slug} {str(e)[:80]}", self.aid)
            self._log_err(f"خرید {slug}: {eid}")
            if eid == "BALANCE_TOO_LOW":
                self._balance, self._balance_ts = 0, time.time()
            await self._alert(order, price, g, ("⭐ " if eid == "BALANCE_TOO_LOW" else "") + f"{fa} ({eid})")
        finally:
            self._inflight[oid] = max(0, self._inflight.get(oid, 1) - 1)

    def _spawn_buy(self, order, price, g):
        self._inflight[order["id"]] = self._inflight.get(order["id"], 0) + 1
        t = asyncio.create_task(self._do_buy(order, price, g))
        self._tasks.add(t)
        t.add_done_callback(self._tasks.discard)

    async def _handle_match(self, order, price, g, cfg):
        """True if this listing was taken care of for `order`; False -> try the next order."""
        slug = g.slug
        cur = db.get_gift_order(self.aid, order["id"])       # fresh row: purchases may have finished meanwhile
        if not cur or cur["status"] != "active" or cur["expires_at"] <= time.time() \
                or cur["bought"] + self._inflight.get(cur["id"], 0) >= cur["qty"]:
            return False                                       # stopped / expired / full
        order = cur
        self._announce(order, price, g)                        # link + price to Saved Messages right now
        if time.time() - self._tried.get(slug, 0) < RETRY_SLUG_AFTER:
            return True
        left = self._budget_left(cfg)
        if left is not None and price > left:
            await self._alert(order, price, g, f"⭐ بودجه کافی نیست (باقی‌مانده {left}⭐)")
            return True
        self._tried[slug] = time.time()                        # (balance is NOT pre-checked: the server decides)
        if len(self._tried) > 3000:
            self._tried = {k: v for k, v in self._tried.items() if time.time() - v < 120}
        self._spawn_buy(order, price, g)       # fire immediately, keep scanning
        return True

    def cheapest_seen(self):
        """(price, title, slug, age_s) of the cheapest listing seen in the last 2 minutes, or None; and #collections fresh."""
        now = time.time()
        fresh = [v for v in self._cheap.values() if now - v[3] < 120]
        if not fresh:
            return None, 0
        p, t, sl, ts = min(fresh, key=lambda v: v[0])
        return (p, t, sl, int(now - ts)), len(fresh)

    # ------------------------------------------------------------ diagnostics
    async def health(self):
        """Step-by-step self test (nothing is bought): [(ok, text)]."""
        out = []
        if not HAVE_RAW:
            return [(False, "کتابخانه API بازار Resale را ندارد → باید kurigram نصب باشد (نه pyrogram قدیمی)")]
        try:
            import pyrogram
            out.append((True, f"کتابخانه: {getattr(pyrogram, '__name__', '?')} {getattr(pyrogram, '__version__', '')}"))
        except Exception:
            pass
        try:
            b = await self.balance(force=True)
            out.append((b > 0, f"موجودی استارز اکانت: {b} ⭐" + ("" if b > 0 else " — استارز باید روی خود همین اکانت سلف باشد")))
        except Exception as e:
            out.append((False, f"خواندن موجودی: {err_id(e)}"))
        gid = None
        try:
            cat = await self.catalog(force=True)
            with_resale = [x for x in cat if x[2] > 0]
            out.append((bool(cat), f"کاتالوگ: {len(cat)} مجموعه، {len(with_resale)} مجموعه با آگهی دست‌دوم"))
            if with_resale:
                gid = sorted(with_resale, key=lambda x: -x[2])[:4]
        except Exception as e:
            out.append((False, f"کاتالوگ: {err_id(e)}"))
        slug = None
        for cand in (gid or []):
            try:
                r = await self._resale(cand[0], "", 5)
                items = [g for g in (getattr(r, "gifts", []) or []) if type(g).__name__ == "StarGiftUnique"]
                priced = [(unique_price(g), g) for g in items if unique_price(g) is not None]
                if priced:
                    p, g = priced[0]
                    slug = g.slug
                    out.append((True, f"آگهی‌ها ({cand[1]}): ارزان‌ترین {p} ⭐ — {nft_link(g.slug)}"))
                    break
                out.append((False, f"آگهی‌ها ({cand[1]}): هیچ آگهی با ⭐ برگشت نخورد"))
            except Exception as e:
                out.append((False, f"خواندن آگهی‌ها ({cand[1]}): {err_id(e)} {str(e)[:60]}"))
        if slug:
            try:
                invoice = raw.types.InputInvoiceStarGiftResale(slug=slug, to_id=raw.types.InputPeerSelf())
                form = await self._fast(lambda: self.client.invoke(raw.functions.payments.GetPaymentForm(invoice=invoice)))
                inv = getattr(form, "invoice", None)
                tot = sum(int(p.amount) for p in inv.prices) if inv is not None else -1
                out.append((getattr(inv, "currency", "") == "XTR", f"فرم پرداخت (بدون پرداخت): {getattr(inv, 'currency', '?')} {tot}"))
            except Exception as e:
                eid = err_id(e)
                out.append((False, f"فرم پرداخت: {eid} — {ERR_FA.get(eid, str(e)[:60])}"))
        return out

    # ------------------------------------------------------------ main loop
    async def _expire(self):
        if time.time() - self._expire_ts < 5:
            return
        self._expire_ts = time.time()
        for o in db.expire_gift_orders(self.aid):
            names = "، ".join(("🌐 همهٔ مجموعه‌ها" if n == "*" else f"{emoji_for(n)} {n}") for n in o["names"][:6])
            await self._saved(f"⏳ سفارش گیفت #{o['id']} به پایان زمانش رسید و بسته شد.\n{names}\nخرید: {o['bought']}/{o['qty']}")

    async def scan_pass(self):
        """One pass over every needed collection (parallel workers). Returns number of collections scanned."""
        await self._expire()
        orders = db.list_gift_orders(self.aid, live_only=True)
        if not orders or not db.is_vip(self.aid):
            return 0
        t0 = time.time()
        cat = await self.catalog()
        targets = self._targets(orders, cat)
        if not targets:
            have = {norm(t) for _, t, _, _ in cat}
            if any(n != "*" and norm(n) not in have for o in orders for n in o["names"]):
                self.last_note = "نام مجموعه‌ها در بازار پیدا نشد"
            else:
                self.last_note = "هیچ مجموعه‌ای در بازهٔ قیمتی سفارش‌ها لیست نشده"
            self.last_scan = int(time.time())
            return 1                                              # catalog was read; avoid idle spin
        cfg = db.get_gift_cfg(self.aid)
        if time.time() - self._balance_ts > 45:
            try:
                await self.balance(force=True)
            except Exception as e:
                self._log_err(f"خواندن موجودی استارز ناموفق: {err_id(e)}")
        it = iter(targets)
        counters = {"n": 0, "m": 0}
        budget = level_of(self._speed())[3] + 1.0      # then go back and re-read the catalog (changes first)

        async def worker():
            for gid, ords in it:
                if time.time() - t0 > budget and counters["n"] > 0:
                    break
                for price, g, o in await self._scan_gid(gid, ords, hot=gid in self.hot):         # cheapest first
                    counters["m"] += 1
                    await self._handle_match(o, price, g, cfg)
                counters["n"] += 1

        await asyncio.gather(*[worker() for _ in range(level_of(self._speed())[2])])
        self.passes += 1
        self.last_matches = counters["m"]
        self.last_scan = int(time.time())
        self.last_note = f"{counters['n']} مجموعه در {time.time() - t0:.1f}ث بررسی شد، {counters['m']} منطبق"
        return counters["n"]

    # ------------------------------------------------------------ scout: all accounts of this self-builder help one buyer
    # Helpers only SEARCH. The listing goes into the shared bridge; the BUYER's own account pays with the BUYER's own Stars.
    def scout_on(self):
        return HAVE_RAW and db.get_config("gift_scout_enabled", "1") == "1"

    def scout_publish(self, force=False):
        """Publish this account's live orders so the other accounts scan for them (refreshed every few seconds)."""
        if time.time() - self._pub_ts < 3 and not force:
            return
        self._pub_ts = time.time()
        try:
            orders = []
            if self.scout_on() and db.is_vip(self.aid):
                me_id = int(getattr(self.eng.me, "id", 0) or 0)
                orders = [{"id": o["id"], "names": list(o["names"]), "min_price": max(MIN_STARS, int(o["min_price"])),
                           "max_price": int(o["max_price"]), "tg_id": me_id}
                          for o in db.list_gift_orders(self.aid, live_only=True)]
            if orders or self._pub_live:
                db.scout_publish(db.scout_scope(), self.aid, orders, self._speed_own())
            self._pub_live = bool(orders)
        except Exception as e:
            log_error("scout_publish", e, self.aid)

    def _speed_own(self):
        return db.get_gift_cfg(self.aid).get("gap_ms") or 100

    async def scout_collect_loop(self):
        """Buyer side: take listings that other accounts found for MY orders and buy them right now with MY Stars."""
        if not HAVE_RAW:
            while True:
                await asyncio.sleep(3600)
        while True:
            try:
                self.scout_publish()
                if not self._pub_live:
                    await asyncio.sleep(1.0)
                    continue
                rows = db.scout_claim_finds(self.aid)
                if rows:
                    cfg = db.get_gift_cfg(self.aid)
                    for r in rows:
                        order = db.get_gift_order(self.aid, r["order_id"])
                        if not order:
                            continue
                        g = SimpleNamespace(slug=r["slug"], title=r["title"], num=r["num"])
                        self.scout_finds_in += 1
                        await self._handle_match(order, int(r["price"]), g, cfg)
                    await asyncio.sleep(0.05)
                else:
                    await asyncio.sleep(0.15)
            except asyncio.CancelledError:
                raise
            except Exception as e:
                log_error("scout_collect", e, self.aid)
                await asyncio.sleep(2)

    async def scout_help_loop(self):
        """Helper side: scan collections for the OTHER accounts' orders (my share of the work), post what I find."""
        if not HAVE_RAW:
            while True:
                await asyncio.sleep(3600)
        scope = db.scout_scope()
        _hb_ts = 0.0
        while True:
            try:
                if not self.scout_on():
                    self.scout_helping = 0
                    await asyncio.sleep(10)
                    continue
                if time.time() - _hb_ts > 10:             # پنجرهٔ زنده بودن ≥ ۳۰ ثانیه
                    _hb_ts = time.time()
                    db.bridge_heartbeat(scope, self.aid, "vip" if bool(getattr(self.eng.me, "is_premium", False)) else "normal")
                reqs = db.scout_requests(scope, exclude_buyer=self.aid)
                self.scout_helping = len(reqs)
                if not reqs:
                    await asyncio.sleep(1.5)
                    continue
                workers = db.scout_workers(scope) or [self.aid]
                if self.aid not in workers:
                    workers.append(self.aid); workers.sort()
                self.scout_workers = len(workers)
                me_idx, n = workers.index(self.aid), len(workers)
                gap = min(int(r["gap_ms"] or 100) for r in reqs)
                self._boost = (gap, time.time() + 15)
                # one pseudo-order per buyer order, remembering who it belongs to
                pseudo = []
                for r in reqs:
                    for o in r["orders"]:
                        pseudo.append(dict(o, id=int(o["id"]), buyer=int(r["buyer_id"]), names=list(o["names"]),
                                           min_price=int(o["min_price"]), max_price=int(o["max_price"])))
                cat = await self.catalog()
                ranked = self._targets(pseudo, cat, track=False)
                hot = self._last_hot
                slot = int(time.time() // 3)
                mine = [(gid, ords) for i, (gid, ords) in enumerate(ranked)
                        if gid in hot or (i + slot) % n == me_idx]
                if not mine:
                    await asyncio.sleep(0.3)
                    continue
                t0 = time.time()
                budget = level_of(gap)[3] + 1.0
                it = iter(mine)

                async def worker():
                    for gid, ords in it:
                        if time.time() - t0 > budget:
                            break
                        # one buyer at a time so a listing is credited to the right account
                        by_buyer = {}
                        for o in ords:
                            by_buyer.setdefault(o["buyer"], []).append(o)
                        for buyer, bords in by_buyer.items():
                            for price, g, o in await self._scan_gid(gid, bords, hot=gid in hot, buyer_id=bords[0].get("tg_id")):
                                if db.scout_add_find(scope, buyer, o["id"], g.slug, price, getattr(g, "title", "?"),
                                                     getattr(g, "num", 0), self.aid):
                                    self.scout_finds_out += 1
                self_workers = level_of(gap)[2]
                await asyncio.gather(*[worker() for _ in range(self_workers)])
                await asyncio.sleep(0.02)
            except asyncio.CancelledError:
                raise
            except Exception as e:
                log_error("scout_help", e, self.aid)
                await asyncio.sleep(3)

    async def loop(self):
        """Background task started by the Engine. Idle (cheap) when there is no live order."""
        if not HAVE_RAW:
            self._log_err("کتابخانه از API بازار Resale پشتیبانی نمی‌کند (kurigram لازم است)")
            while True:
                await asyncio.sleep(3600)
        while True:
            try:
                if await self.scan_pass() == 0:
                    await asyncio.sleep(2)
            except asyncio.CancelledError:
                raise
            except Exception as e:
                self.last_note = f"{err_id(e)}"
                self._log_err(f"خطای بررسی بازار: {err_id(e)} {str(e)[:80]}")
                log_error("gift_cycle", e, self.aid)
                await asyncio.sleep(3)
