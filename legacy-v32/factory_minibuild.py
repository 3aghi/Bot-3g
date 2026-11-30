"""Mini App v24 — ساخت ربات داخل مینی‌اپ، ورود اکانت (سلف‌ساز / شکارچی گیفت)، قیمت‌گذاری «ربات‌سازی» و گزارش درآمد.

اصل‌ها
• هیچ منطق پولی جدیدی نیست: همهٔ پرداخت‌ها از factory_wallet.spend/refund می‌گذرند و ساخت ربات با همان main.create_child انجام می‌شود.
• توکن، API HASH، کد ورود و رمز دومرحله‌ای فقط سمت سرور مصرف می‌شوند؛ هیچ‌کدام لاگ نمی‌شوند و به کلاینت برنمی‌گردند.
• حالت میانهٔ ورود اکانت فقط در حافظه و با انقضای کوتاه نگه‌داری می‌شود.
"""
from __future__ import annotations

import asyncio
import hashlib
import json
import logging
import os
import re
import secrets
import sqlite3
import time
from collections import deque
from datetime import datetime, timedelta, timezone

log = logging.getLogger("minibuild")

_EMOJI = re.compile("[\U0001F000-\U0001FFFF☀-➿⬀-⯿←-⇿️‍]")


def plain(s):
    """حذف ایموجی از متن‌هایی که از ربات مادر می‌آیند (رابط مینی‌اپ با آیکون SVG کار می‌کند)."""
    return re.sub(r"\s+", " ", _EMOJI.sub("", str(s or ""))).strip()


KIND_ORDER = ("selfbot", "member13", "gifthunter", "groupmgr", "saghipool", "mediabot", "anonbot", "contest",
              "storebuilder", "gamebot", "ultrabot", "reactionbot", "uploader")
KIND_DESC = {
    "selfbot": "سلف‌ساز با اکانت‌های شخصی؛ پنل مالک، وضعیت اکانت‌ها، روشن‌کردن همه و گزارش.",
    "member13": "ممبرگیری و فروشگاه با سه سطح رایگان، پولی و سلطنتی.",
    "gifthunter": "اسکن بازار و پست‌گذاری گیفت‌های ارزان؛ نیاز به یک اکانت اختصاصی دارد.",
    "groupmgr": "مدیریت کامل فارسی گروه: قفل‌ها، خوش‌آمد، آنتی‌اسپم و آمار.",
    "saghipool": "بازی اقتصادی ساقی‌پول برای گروه‌ها.",
    "mediabot": "کتابخانهٔ فیلم، آهنگ و فایل با جستجو و اعلان.",
    "anonbot": "لینک ناشناس، دوست‌یابی، نجوا و سکه.",
    "contest": "مسابقه و قرعه‌کشی با شرط عضویت.",
    "storebuilder": "بازارچهٔ چندفروشنده با اسکرو و ارز داخلی.",
    "gamebot": "بازی سبک و کم‌مصرف برای شلوغ‌کردن گروه‌ها.",
    "ultrabot": "دعوت دوستان، جمع‌کردن استارز و برداشت.",
    "reactionbot": "ری‌اکشن خودکار روی پست کانال‌ها؛ فوق‌سبک.",
    "uploader": "آپلود فایل و گرفتن لینک؛ جوین اجباری، کپچا و حذف خودکار.",
}
TOKEN_RE = re.compile(r"\d{6,12}:[A-Za-z0-9_-]{20,}")
HASH_RE = re.compile(r"[0-9a-fA-F]{32}")

# ───────────────────────── محدودیت نرخ ساده (حافظه) ─────────────────────────
_HITS: dict = {}


def rate_ok(key, limit, window):
    now = time.time()
    h = [t for t in _HITS.get(key, ()) if now - t < window]
    if len(h) >= limit:
        _HITS[key] = h
        return False
    h.append(now)
    _HITS[key] = h
    if len(_HITS) > 8000:
        _HITS.clear()
    return True


# ───────────────────────── خطاهای فارسی ورود ─────────────────────────
_LOGIN_ERR = {
    "PhoneNumberInvalid": "شماره نامعتبر است؛ آن را با کد کشور بنویس (مثلاً 989120000000+).",
    "PhoneNumberBanned": "این شماره توسط تلگرام مسدود شده است.",
    "PhoneNumberFlood": "برای این شماره درخواست زیادی ثبت شده؛ بعداً دوباره امتحان کن.",
    "PhoneNumberUnoccupied": "این شماره در تلگرام ثبت‌نام نشده است.",
    "PhoneCodeInvalid": "کد اشتباه است.",
    "PhoneCodeExpired": "کد منقضی شده؛ دوباره کد بگیر.",
    "PhoneCodeEmpty": "کد را وارد کن.",
    "PasswordHashInvalid": "رمز دومرحله‌ای اشتباه است.",
    "ApiIdInvalid": "API ID یا API HASH معتبر نیست.",
    "ApiIdPublishedFlood": "این API ID موقتاً از طرف تلگرام محدود شده است.",
    "AuthKeyUnregistered": "نشست ورود معتبر نیست؛ از اول شروع کن.",
    "SessionPasswordNeeded": "رمز دومرحله‌ای لازم است.",
}


def _fmt_wait(sec):
    sec = int(sec or 0)
    if sec >= 3600:
        return f"{sec // 3600} ساعت"
    if sec >= 60:
        return f"{sec // 60} دقیقه"
    return f"{max(sec, 1)} ثانیه"


def login_error(e):
    n = type(e).__name__
    if n.endswith("Error"):
        n = n[:-5]
    if n == "FloodWait":
        sec = getattr(e, "value", None) or getattr(e, "seconds", None) or 0
        return f"تلگرام موقتاً محدودیت گذاشته؛ {_fmt_wait(sec)} دیگر دوباره امتحان کن."
    if n in _LOGIN_ERR:
        return _LOGIN_ERR[n]
    if isinstance(e, (asyncio.TimeoutError, ConnectionError, OSError)):
        return "اتصال به تلگرام برقرار نشد؛ کمی بعد دوباره امتحان کن."
    return "ورود انجام نشد؛ دوباره امتحان کن."


def exc_name(e):
    n = type(e).__name__
    return n[:-5] if n.endswith("Error") else n


class LoginFail(Exception):
    """خطای قابل‌نمایش به کاربر (متن فارسی)."""


# ───────────────────────── بک‌اندهای ورود ─────────────────────────
class PyroBackend:
    """ورود اکانت سلف با pyrogram/kurigram؛ فایل سشن موقت داخل پوشهٔ sessions همان ربات سلف ساخته می‌شود."""
    kind = "pyro"

    def __init__(self, api_id, api_hash, workdir, name):
        self.api_id, self.api_hash, self.workdir, self.name = int(api_id), api_hash, workdir, name
        self.client = None

    async def start(self, phone):
        from pyrogram import Client
        kw = {}
        try:
            from self_utils import lite_client_kwargs
            kw = lite_client_kwargs()
        except Exception:
            kw = {}
        os.makedirs(self.workdir, exist_ok=True)
        self.client = Client(self.name, api_id=self.api_id, api_hash=self.api_hash, workdir=self.workdir, **kw)
        await asyncio.wait_for(self.client.connect(), 25)
        sent = await asyncio.wait_for(self.client.send_code(phone), 30)
        return sent.phone_code_hash

    async def sign_in(self, phone, code_hash, code):
        await asyncio.wait_for(self.client.sign_in(phone, code_hash, code), 30)

    async def password(self, pw):
        await asyncio.wait_for(self.client.check_password(pw), 30)

    async def me(self):
        m = await asyncio.wait_for(self.client.get_me(), 30)
        return {"id": m.id, "username": m.username or "", "first_name": m.first_name or "", "last_name": m.last_name or ""}

    async def close(self):
        try:
            if self.client:
                await asyncio.wait_for(self.client.disconnect(), 15)
        except Exception:
            pass

    async def logout(self):
        try:
            if self.client:
                await asyncio.wait_for(self.client.log_out(), 20)
        except Exception:
            pass

    def session_path(self):
        return os.path.join(self.workdir, self.name + ".session")

    def purge(self):
        for ext in (".session", ".session-journal"):
            try:
                os.remove(os.path.join(self.workdir, self.name + ext))
            except OSError:
                pass


class TeleBackend:
    """ورود اکانت شکارچی گیفت با Telethon (StringSession؛ هیچ فایلی روی دیسک ساخته نمی‌شود)."""
    kind = "tele"

    def __init__(self, api_id, api_hash, workdir=None, name=None):
        self.api_id, self.api_hash = int(api_id), api_hash
        self.client = None

    async def start(self, phone):
        from telethon import TelegramClient
        from telethon.sessions import StringSession
        self.client = TelegramClient(StringSession(), self.api_id, self.api_hash)
        await asyncio.wait_for(self.client.connect(), 25)
        sent = await asyncio.wait_for(self.client.send_code_request(phone), 30)
        return sent.phone_code_hash

    async def sign_in(self, phone, code_hash, code):
        await asyncio.wait_for(self.client.sign_in(phone, code, phone_code_hash=code_hash), 30)

    async def password(self, pw):
        await asyncio.wait_for(self.client.sign_in(password=pw), 30)

    async def me(self):
        m = await asyncio.wait_for(self.client.get_me(), 30)
        return {"id": m.id, "username": m.username or "", "first_name": m.first_name or "", "last_name": m.last_name or ""}

    def session_string(self):
        return self.client.session.save()

    async def close(self):
        try:
            if self.client:
                await asyncio.wait_for(self.client.disconnect(), 15)
        except Exception:
            pass

    async def logout(self):
        try:
            if self.client:
                await asyncio.wait_for(self.client.log_out(), 20)
        except Exception:
            pass

    def purge(self):
        pass


BACKENDS = {"pyro": PyroBackend, "tele": TeleBackend}


# ───────────────────────── مدیر ورودها (حافظه، انقضای کوتاه) ─────────────────────────
class LoginMgr:
    CODE_TTL = 420          # ثانیه برای وارد کردن کد / رمز
    DONE_TTL = 1800         # ورود کامل‌شدهٔ شکارچی تا پایان ساخت ربات
    MAX_ACTIVE = 4
    MAX_CODE_TRIES = 3
    SEND_LIMIT = (3, 1800)  # حداکثر ۳ ارسال کد در ۳۰ دقیقه برای هر کاربر

    def __init__(self):
        self.items: dict = {}

    async def _drop(self, it, purge=True):
        self.items.pop(it["id"], None)
        be = it["be"]
        await be.close()
        if purge:
            be.purge()

    def _clean_stale(self, workdir):
        """سشن‌های موقت mini_* بازمانده (ری‌استارت وسط ورود) که دیگر نشست زنده‌ای ندارند پاک می‌شوند؛ هرگز به account_* دست نمی‌زند."""
        if not workdir or not os.path.isdir(workdir):
            return
        live = {it["be"].name for it in self.items.values()}
        for f in os.listdir(workdir):
            if f.startswith("mini_") and f.split(".")[0] not in live:
                fp = os.path.join(workdir, f)
                try:
                    if time.time() - os.path.getmtime(fp) > self.CODE_TTL + 60:
                        os.remove(fp)
                except OSError:
                    pass

    async def sweep(self):
        now = time.time()
        for it in list(self.items.values()):
            if it["deadline"] < now:
                await self._drop(it)

    async def cancel_user(self, uid):
        for it in list(self.items.values()):
            if it["uid"] == uid:
                await self._drop(it)

    async def start(self, uid, purpose, phone, backend_key, api_id, api_hash, workdir=None, meta=None):
        await self.sweep()
        if not rate_ok(("loginsend", uid), *self.SEND_LIMIT):
            raise LoginFail("تعداد درخواست کد زیاد شد؛ نیم ساعت بعد دوباره امتحان کن.")
        await self.cancel_user(uid)
        self._clean_stale(workdir)
        if len(self.items) >= self.MAX_ACTIVE:
            raise LoginFail("الان چند ورود هم‌زمان در جریان است؛ چند دقیقه بعد دوباره امتحان کن.")
        name = "mini_" + secrets.token_hex(6)
        be = BACKENDS[backend_key](api_id, api_hash, workdir, name)
        try:
            code_hash = await be.start(phone)
        except Exception as e:
            log.warning("login start failed: %s", exc_name(e))
            await be.close()
            be.purge()
            raise LoginFail(login_error(e))
        it = {"id": secrets.token_urlsafe(16), "uid": uid, "purpose": purpose, "phone": phone, "hash": code_hash, "be": be,
              "step": "code", "tries": 0, "deadline": time.time() + self.CODE_TTL, "meta": meta or {},
              "cred": hashlib.sha256(f"{api_id}:{api_hash}".encode()).hexdigest()}
        self.items[it["id"]] = it
        return it

    def get(self, login_id, uid):
        it = self.items.get(str(login_id or ""))
        if not it or it["uid"] != uid or it["deadline"] < time.time():
            raise LoginFail("نشست ورود منقضی شده؛ دوباره شماره را بفرست.")
        return it

    async def submit_code(self, login_id, uid, code):
        it = self.get(login_id, uid)
        if it["step"] != "code":
            raise LoginFail("این مرحله دیگر معتبر نیست.")
        code = re.sub(r"\D", "", str(code or "").translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")))
        if not 4 <= len(code) <= 8:
            raise LoginFail("کد را کامل وارد کن (۵ رقم).")
        it["tries"] += 1
        try:
            await it["be"].sign_in(it["phone"], it["hash"], code)
        except Exception as e:
            n = exc_name(e)
            if n == "SessionPasswordNeeded":
                it["step"], it["deadline"] = "password", time.time() + self.CODE_TTL
                it["tries"] = 0
                return "password"
            if n == "PhoneCodeInvalid" and it["tries"] < self.MAX_CODE_TRIES:
                raise LoginFail(f"کد اشتباه است؛ {self.MAX_CODE_TRIES - it['tries']} بار دیگر می‌توانی امتحان کنی.")
            await self._drop(it)                       # کد منقضی/سوخته یا تلاش‌های اشتباه تمام شد: هیچ‌چیز ثبت نمی‌شود
            if n == "PhoneCodeInvalid":
                raise LoginFail("کد چند بار اشتباه بود؛ از اول شروع کن (هیچ‌چیز ثبت نشد).")
            raise LoginFail(login_error(e) + (" هیچ‌چیز ثبت نشد." if n in ("PhoneCodeExpired",) else ""))
        return "done"

    async def submit_password(self, login_id, uid, pw):
        it = self.get(login_id, uid)
        if it["step"] != "password":
            raise LoginFail("این مرحله دیگر معتبر نیست.")
        pw = str(pw or "")
        if not pw or len(pw) > 256:
            raise LoginFail("رمز را وارد کن.")
        it["tries"] += 1
        try:
            await it["be"].password(pw)
        except Exception as e:
            if exc_name(e) == "PasswordHashInvalid" and it["tries"] < 5:
                raise LoginFail(f"رمز اشتباه است؛ {5 - it['tries']} بار دیگر می‌توانی امتحان کنی.")
            await self._drop(it)
            raise LoginFail(login_error(e) if exc_name(e) != "PasswordHashInvalid" else "رمز چند بار اشتباه بود؛ از اول شروع کن.")
        return "done"

    async def finish(self, it, keep_session=False):
        """بعد از ورود موفق. keep_session=True (شکارچی): نشست در حافظه می‌ماند تا ساخت ربات؛ وگرنه اتصال بسته می‌شود."""
        me = await it["be"].me()
        if keep_session:
            it["session"] = it["be"].session_string()
            it["step"] = "done"
            it["deadline"] = time.time() + self.DONE_TTL
            await it["be"].close()
        return me

    async def cancel(self, login_id, uid):
        it = self.items.get(str(login_id or ""))
        if it and it["uid"] == uid:
            await self._drop(it)

    def take_session(self, login_id, uid, api_id, api_hash):
        it = self.items.get(str(login_id or ""))
        want = hashlib.sha256(f"{api_id}:{api_hash}".encode()).hexdigest()
        if not it or it["uid"] != uid or it["purpose"] != "hunter" or it["step"] != "done" or it["cred"] != want or it["deadline"] < time.time():
            return None
        return it["session"]

    def discard(self, login_id):
        self.items.pop(str(login_id or ""), None)


LOGINS = LoginMgr()


def mask_phone(p):
    p = str(p or "")
    return (p[:4] + "•••" + p[-3:]) if len(p) > 8 else p


def norm_phone(raw):
    d = re.sub(r"\D", "", str(raw or "").translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")))
    if not 8 <= len(d) <= 15:
        return None
    return "+" + d


# ───────────────────────── ثبت مسیرها ─────────────────────────
def register(router, H):
    CTX, OWNER = H.CTX, H.OWNER
    err, jr = H.err, H.jr
    _BUILDING = set()

    def units(cur, u):
        return u / CTX.W.NANO if cur == "ton" else int(u)

    # ── قیمت و پلن‌ها ──
    def _tier_name(kind, t):
        M = CTX.M
        if kind in CTX.W.PRO_KINDS:
            return plain(M.tier_label(kind, t))
        return "پایه"

    def _opts(kind, t, renew=False):
        W = CTX.W
        return [{"days": o["days"], **{c: units(c, o[c]) for c in W.CURS}} for o in W.plan_options(kind, t, renew)]

    def kind_catalog(uid, kind):
        """هر سطح (tier) مدت‌ها و قیمت‌های خودش را دارد؛ سطح رایگان فقط «روزهای رایگان» دارد."""
        M, W = CTX.M, CTX.W
        build = {c: W.price(f"build:{kind}", c) for c in W.CURS}
        tiers = []
        for t in W.tiers_of(kind):
            if kind in W.PRO_KINDS and not M.tier_offered(kind, t):
                continue
            free = kind in W.FREE_TIER_KINDS and t == "normal"
            tiers.append({"id": t, "name": _tier_name(kind, t), "info": plain(M.TIER_INFO.get(kind, {}).get(t, "")),
                          "free": free, "free_days": W.free_days(kind) if free else 0,
                          "surcharge": {c: units(c, W.tier_surcharge(kind, t, c)) for c in W.CURS},
                          "options": [] if free else _opts(kind, t)})
        paid_tiers = [t for t in tiers if not t["free"]]
        priced = bool(any(build.values()) or any(t["options"] or any(t["surcharge"].values()) for t in paid_tiers))
        return {"id": kind, "name": H.KIND_NAMES.get(kind, kind), "desc": KIND_DESC.get(kind, ""),
                "needs_api": kind not in M.TOKEN_ONLY_KINDS, "needs_login": kind == "gifthunter",
                "free_tier": kind in W.FREE_TIER_KINDS, "priced": priced or kind in W.FREE_TIER_KINDS,
                "build": {c: units(c, build[c]) for c in W.CURS}, "tiers": tiers}

    def make_quote(uid, kind, tier=None, days=None, coupon=None):
        """قیمت قطعی (همان منطق ربات مادر: W.quote). خروجی: dict یا ValueError با متن فارسی."""
        M, W = CTX.M, CTX.W
        if kind not in M.KIND_NAME:
            raise ValueError("این نوع ربات وجود ندارد.")
        if M.is_exempt(uid):
            return {"mode": "exempt", "tier": "pro", "days": 0, "totals": {}}
        cat = kind_catalog(uid, kind)
        ids = [t["id"] for t in cat["tiers"]]
        tier = tier if tier in ids else ("normal" if "normal" in ids else ids[0])
        if kind in W.FREE_TIER_KINDS and tier == "normal":
            return {"mode": "free", "tier": "normal", "days": W.free_days(kind), "totals": {}}
        if not cat["priced"]:
            return {"mode": "free", "tier": "normal", "days": 0, "totals": {}}
        plans = [o["days"] for o in W.plan_options(kind, tier)]
        if plans:
            try:
                days = int(days)
            except (TypeError, ValueError):
                days = plans[0]
            if days not in plans:
                raise ValueError("مدت اشتراک نامعتبر است.")
        else:
            days = 0
        q = W.quote(kind, tier, days)
        out = {"mode": "paid", "tier": tier, "days": days, "totals": {c: {"units": q[c][0], "ok": q[c][1]} for c in W.CURS}}
        if coupon:
            pct = W.coupon_check(coupon, uid)           # ValueError با متن فارسی
            for c in W.CURS:
                out["totals"][c]["before"] = out["totals"][c]["units"]
                out["totals"][c]["units"] = W.apply_pct(out["totals"][c]["units"], pct)
            out["coupon"] = {"code": W.norm_code(coupon), "pct": pct}
        return out

    async def kinds_get(req):
        _, uid = H.guard(req)
        M = CTX.M
        cats = [kind_catalog(uid, k) for k in KIND_ORDER if k in M.KIND_NAME]
        return jr({"kinds": cats, "exempt": bool(M.is_exempt(uid)), "allowed": bool(M.is_allowed(uid)),
                   "wallet": H.wallet_state(uid)["balances"]})

    # ── ساخت ربات ──
    async def check_token(req):
        _, uid = H.guard(req, True)
        M = CTX.M
        if not rate_ok(("tok", uid), 12, 60):
            return err("درخواست‌ها زیاد است؛ کمی صبر کن.", 429)
        d = await H.body(req)
        token = str(d.get("token", "")).strip()
        if not TOKEN_RE.fullmatch(token):
            return err("قالب توکن درست نیست؛ توکن را کامل از BotFather کپی کن.")
        if token == M.FACTORY_TOKEN:
            return err("این توکن مربوط به ربات مادر است؛ یک ربات جدید از BotFather بساز.")
        if M.one("SELECT id FROM bots WHERE bot_token=?", (token,)):
            return err("این توکن قبلاً برای یک ربات دیگر ثبت شده است.")
        probe = M.Bot(token)
        try:
            me = await asyncio.wait_for(probe.get_me(), 20)
        except Exception:
            return err("توکن نامعتبر است یا تلگرام آن را نپذیرفت.")
        finally:
            try:
                await probe.session.close()
            except Exception:
                pass
        return jr({"ok": True, "username": me.username or "", "name": plain(getattr(me, "first_name", "") or "")})

    async def hunter_send(req):
        _, uid = H.guard(req, True)
        d = await H.body(req)
        api_id, api_hash = str(d.get("api_id", "")).strip(), str(d.get("api_hash", "")).strip()
        if not api_id.isdigit() or not HASH_RE.fullmatch(api_hash):
            return err("API ID باید عدد و API HASH باید ۳۲ کاراکتر هگز باشد.")
        phone = norm_phone(d.get("phone"))
        if not phone:
            return err("شماره را با کد کشور بنویس (مثلاً 989120000000+).")
        try:
            it = await LOGINS.start(uid, "hunter", phone, "tele", int(api_id), api_hash)
        except LoginFail as e:
            return err(str(e))
        return jr({"ok": True, "login_id": it["id"], "step": "code", "phone": mask_phone(phone)})

    async def build_create(req):
        u, uid = H.guard(req, True)
        M, W = CTX.M, CTX.W
        d = await H.body(req)
        kind = str(d.get("kind", ""))
        cur = d.get("cur")
        if kind not in M.KIND_NAME:
            return err("این نوع ربات وجود ندارد.")
        if not M.is_allowed(uid):
            return err("ساخت ربات فعلاً فقط برای افراد مجاز است.", 403)
        if not rate_ok(("build", uid), 5, 600):
            return err("تعداد تلاش‌های ساخت زیاد شد؛ چند دقیقه صبر کن.", 429)
        token = str(d.get("token", "")).strip()
        if not TOKEN_RE.fullmatch(token):
            return err("قالب توکن درست نیست.")
        try:
            owner_id = int(d.get("owner_id") or uid)
        except (TypeError, ValueError):
            return err("آیدی مالک نامعتبر است.")
        if not 100 <= owner_id <= 10 ** 15:
            return err("آیدی مالک نامعتبر است.")
        if owner_id == OWNER and uid != OWNER:
            return err("این آیدی برای مالک ربات مجاز نیست.")
        api_id = api_hash = session = None
        if kind not in M.TOKEN_ONLY_KINDS:
            a_id, a_hash = str(d.get("api_id", "")).strip(), str(d.get("api_hash", "")).strip()
            if not a_id.isdigit() or not HASH_RE.fullmatch(a_hash):
                return err("API ID باید عدد و API HASH باید ۳۲ کاراکتر هگز باشد.")
            api_id, api_hash = int(a_id), a_hash
        if kind == "gifthunter":
            session = LOGINS.take_session(d.get("login_id"), uid, api_id, api_hash)
            if not session:
                return err("ورود اکانت شکارچی کامل نیست یا منقضی شده؛ مرحلهٔ ورود را دوباره انجام بده.")
        coupon = W.norm_code(d.get("coupon")) if d.get("coupon") else ""
        try:
            q = make_quote(uid, kind, d.get("tier"), d.get("days"), coupon or None)
        except ValueError as e:
            return err(str(e))
        tot, used, coupon_taken = 0, None, False
        if q["mode"] == "paid":
            if cur not in W.CURS:
                return err("ارز پرداخت را انتخاب کن.")
            t = q["totals"][cur]
            if not t["ok"]:
                return err("این انتخاب در این ارز قیمت ندارد؛ ارز دیگر را انتخاب کن.")
            tot = t["units"]
        if token == M.FACTORY_TOKEN:
            return err("این توکن مربوط به ربات مادر است.")
        if M.one("SELECT id FROM bots WHERE bot_token=?", (token,)):
            return err("این توکن قبلاً برای یک ربات دیگر ثبت شده است.")
        tkey = hashlib.sha256(token.encode()).hexdigest()
        if uid in _BUILDING or tkey in _BUILDING:
            return err("ساخت دیگری در جریان است؛ چند لحظه صبر کن.")
        _BUILDING.update((uid, tkey))
        try:
            if q.get("coupon"):
                if not W.coupon_use(coupon, uid):
                    return err("کد تخفیف دیگر معتبر نیست؛ بدون کد ادامه بده یا کد دیگری بزن.")
                coupon_taken = True
            if tot > 0:
                used = W.spend(uid, cur, tot, f"build:{kind}")
                if used is None:
                    if coupon_taken:
                        W.coupon_release(coupon, uid)
                    return err(f"موجودی کافی نیست؛ {W.human(cur, tot)} لازم است. اول کیف پول را شارژ کن.")
            try:
                res = await M.create_child(kind, owner_id, uid, token, api_id, api_hash, session, q["tier"], q["days"])
            except Exception as e:
                log.warning("mini create failed: %s", exc_name(e))
                if used:
                    W.refund(uid, cur, used)
                if coupon_taken:
                    W.coupon_release(coupon, uid)
                return err("ساخت ربات ناموفق بود" + (" و هزینه به کیف پولت برگشت." if used else "."))
            if res[0] is None:
                if used:
                    W.refund(uid, cur, used)
                if coupon_taken:
                    W.coupon_release(coupon, uid)
                return err(str(res[1]) + (" هزینه به کیف پولت برگشت." if used else ""))
            bid, uname, ok, msg = res
            if session:
                LOGINS.discard(d.get("login_id"))
            M.audit(uid, "mini_create", bid, f"{kind} owner={owner_id} tier={q['tier']} days={q['days']}")
            return jr({"ok": True, "bot_id": bid, "username": uname, "started": bool(ok), "message": "" if ok else str(msg)[-300:],
                       "paid": ({"cur": cur, "amount": units(cur, tot)} if used else None), "wallet": H.wallet_state(uid)["balances"]})
        finally:
            _BUILDING.discard(uid)
            _BUILDING.discard(tkey)

    # ── افزودن اکانت سلف ──
    def self_bot(bid):
        S = CTX.SHOP
        b = S.bot_row(bid)
        return b if b and b["kind"] == "selfbot" and int(b["owner_id"]) == OWNER else None

    def self_policy(bot, uid):
        S = CTX.SHOP
        is_fo = uid == OWNER
        try:
            c = S._self_conn(bot)
        except S.ShopError as e:
            return {"ok": False, "why": str(e)}
        try:
            cols = {r["name"] for r in c.execute("PRAGMA table_info(accounts)")}
            if not {"added_by", "tier"} <= cols:
                return {"ok": False, "why": "ربات سلف باید یک‌بار ری‌استارت شود تا آماده شود."}
            try:
                admin = is_fo or c.execute("SELECT 1 FROM bot_admins WHERE user_id=?", (uid,)).fetchone() is not None
            except sqlite3.Error:
                admin = is_fo
            try:
                pm = c.execute("SELECT value FROM bot_config WHERE key='public_mode'").fetchone()
            except sqlite3.Error:
                pm = None
            n_acc = c.execute("SELECT COUNT(*) FROM accounts").fetchone()[0]
            mine = c.execute("SELECT COUNT(*) FROM accounts WHERE user_id=? OR added_by=?", (uid, uid)).fetchone()[0]
        finally:
            c.close()
        normal = (bot.get("tier") or "pro") == "normal"
        public_on = bool(pm and pm[0] == "1") and not normal
        if normal and n_acc >= 10:
            return {"ok": False, "why": "ظرفیت این سلف‌ساز پر است."}
        if admin:
            return {"ok": True, "admin": True}
        if not public_on:
            return {"ok": False, "why": "افزودن اکانت در این سلف‌ساز فعلاً برای کاربران باز نیست."}
        if mine:
            return {"ok": False, "why": "اکانت تو قبلاً اضافه شده است؛ پلن بخر."}
        return {"ok": True, "admin": False}

    async def selfacc_targets(req):
        _, uid = H.guard(req)
        S = CTX.SHOP
        out = []
        for b in S.owner_bots(OWNER):
            if b["kind"] != "selfbot":
                continue
            p = self_policy(b, uid)
            out.append({"bot_id": b["id"], "username": b.get("username") or "", "can_add": p["ok"], "why": p.get("why", ""),
                        "accounts": S.self_accounts(b, uid)})
        return jr({"targets": out})

    def register_self_account(bot, uid, phone, be, me, is_admin):
        """ثبت اکانت در دیتابیس همان ربات سلف (همان ساختار add_account + finish_login). خروجی: شناسهٔ اکانت."""
        S = CTX.SHOP
        digits = phone.replace("+", "")
        session_name = "account_" + digits
        workdir = be.workdir
        c = S._self_conn(bot)
        try:
            c.execute("BEGIN IMMEDIATE")
            if c.execute("SELECT 1 FROM accounts WHERE phone=? OR session_name=? OR user_id=?", (phone, session_name, me["id"])).fetchone():
                c.execute("ROLLBACK")
                raise LoginFail("این حساب قبلاً در این سلف‌ساز ثبت شده است.")
            target = os.path.join(workdir, session_name + ".session")
            os.replace(be.session_path(), target)                    # فایل سشن بعد از disconnect بسته است
            ts = datetime.now(timezone.utc).replace(microsecond=0).isoformat()
            cur = c.execute("INSERT INTO accounts(phone,session_name,created_at,last_seen,added_by,enabled,tier,user_id,username,first_name,last_name,connected,last_error)"
                            " VALUES(?,?,?,?,?,1,'normal',?,?,?,?,0,'')",
                            (phone, session_name, ts, ts, uid, me["id"], me["username"], me["first_name"], me["last_name"]))
            aid = cur.lastrowid
            c.execute("INSERT OR IGNORE INTO account_stats(account_id) VALUES(?)", (aid,))
            c.execute("INSERT OR IGNORE INTO self_cfg(account_id) VALUES(?)", (aid,))
            c.execute("INSERT OR IGNORE INTO subscriptions(account_id,start_date,expire_date,plan_name,status) VALUES(?,?,?,?,?)",
                      (aid, ts, ts, "None", "expired"))
            c.execute("COMMIT")
            return aid
        except LoginFail:
            raise
        except Exception as e:
            try:
                c.execute("ROLLBACK")
            except Exception:
                pass
            try:
                os.remove(os.path.join(workdir, session_name + ".session"))
            except OSError:
                pass
            log.warning("register self account failed: %s", exc_name(e))
            raise LoginFail("ثبت اکانت در ربات سلف ناموفق بود؛ دوباره امتحان کن.")
        finally:
            c.close()

    async def selfacc_send(req):
        _, uid = H.guard(req, True)
        S = CTX.SHOP
        d = await H.body(req)
        try:
            bot = self_bot(int(d.get("bot_id")))
        except (TypeError, ValueError):
            bot = None
        if not bot:
            return err("این ربات سلف‌ساز در بازار نیست.", 404)
        p = self_policy(bot, uid)
        if not p["ok"]:
            return err(p["why"], 403)
        phone = norm_phone(d.get("phone"))
        if not phone:
            return err("شماره را با کد کشور بنویس (مثلاً 989120000000+).")
        if not bot.get("api_id") or not bot.get("api_hash"):
            return err("تنظیمات API این سلف‌ساز کامل نیست؛ به مالک خبر بده.", 500)
        c = S._self_conn(bot)
        try:
            ex = c.execute("SELECT added_by,user_id FROM accounts WHERE phone=?", (phone,)).fetchone()
        finally:
            c.close()
        if ex:
            mine = uid in (ex["added_by"], ex["user_id"])
            return err("این شماره قبلاً اضافه شده است؛ مستقیم پلن بخر." if mine else "این شماره قبلاً در این سلف‌ساز ثبت شده است.")
        workdir = os.path.join(str(bot["path"]), "src", "sessions")
        try:
            it = await LOGINS.start(uid, "self", phone, "pyro", int(bot["api_id"]), bot["api_hash"], workdir, {"bot_id": bot["id"], "admin": p.get("admin", False)})
        except LoginFail as e:
            return err(str(e))
        return jr({"ok": True, "login_id": it["id"], "step": "code", "phone": mask_phone(phone)})

    async def complete_login(uid, it):
        """بعد از ورود موفق: کار مخصوص هر هدف. خروجی: dict پاسخ."""
        S = CTX.SHOP
        if it["purpose"] == "hunter":
            me = await LOGINS.finish(it, keep_session=True)
            return {"ok": True, "step": "done", "me": {"username": me["username"], "name": plain(me["first_name"])}}
        me = await LOGINS.finish(it)
        bot = self_bot(it["meta"]["bot_id"])
        try:
            if not bot:
                raise LoginFail("این ربات سلف‌ساز در بازار نیست.")
            if not it["meta"]["admin"] and me["id"] != uid:
                await it["be"].logout()
                it["be"].purge()
                raise LoginFail("این شماره مال حساب تلگرام دیگری است. سلف فقط روی همان حسابی که با مینی‌اپ وارد شده‌ای فعال می‌شود؛ "
                                "با خودِ حساب خودت وارد شو.")
            await it["be"].close()
            aid = register_self_account(bot, uid, it["phone"], it["be"], me, it["meta"]["admin"])
        except LoginFail:
            await it["be"].close()
            it["be"].purge()
            LOGINS.discard(it["id"])
            raise
        finally:
            LOGINS.discard(it["id"])
        CTX.M.audit(uid, "mini_add_account", bot["id"], f"aid={aid}")
        return {"ok": True, "step": "done", "account_id": aid, "bot_id": bot["id"], "accounts": S.self_accounts(bot, uid)}

    async def login_code(req):
        _, uid = H.guard(req, True)
        d = await H.body(req)
        try:
            step = await LOGINS.submit_code(d.get("login_id"), uid, d.get("code"))
            if step == "password":
                return jr({"ok": True, "step": "password"})
            it = LOGINS.get(d.get("login_id"), uid)
            return jr(await complete_login(uid, it))
        except LoginFail as e:
            return err(str(e))

    async def login_password(req):
        _, uid = H.guard(req, True)
        d = await H.body(req)
        try:
            await LOGINS.submit_password(d.get("login_id"), uid, d.get("password"))
            it = LOGINS.get(d.get("login_id"), uid)
            return jr(await complete_login(uid, it))
        except LoginFail as e:
            return err(str(e))

    async def login_cancel(req):
        _, uid = H.guard(req, True)
        d = await H.body(req)
        await LOGINS.cancel(d.get("login_id"), uid)
        return jr({"ok": True})

    # ── قیمت‌گذاری ربات‌سازی (مالک) ──
    def pricing_state():
        M, W = CTX.M, CTX.W

        def raw(key, cur):
            v = W.setting(f"{key}:{cur}", "0")
            return "" if str(v).strip() in ("", "0", "0.0") else str(v).strip()

        def rows_of(kind, t):
            out = []
            for o in W.plan_options(kind, t):
                out.append({"days": o["days"], "ton": ("%.9f" % (o["ton"] / W.NANO)).rstrip("0").rstrip(".") if o["ton"] else "",
                            "stars": str(int(o["stars"])) if o["stars"] else ""})
            return out
        kinds = []
        for k in KIND_ORDER:
            if k not in M.KIND_NAME:
                continue
            tiers = []
            for t in W.tiers_of(k):
                free = k in W.FREE_TIER_KINDS and t == "normal"
                tiers.append({"id": t, "name": _tier_name(k, t), "free": free, "free_days": W.free_days(k) if free else 0,
                              "custom": bool(W.tier_plans_raw(k, t)), "rows": [] if free else rows_of(k, t)})
            kinds.append({"id": k, "name": H.KIND_NAMES.get(k, k), "pro": k in W.PRO_KINDS, "free_tier": k in W.FREE_TIER_KINDS,
                          "build": {"ton": raw(f"build:{k}", "ton"), "stars": raw(f"build:{k}", "stars")}, "tiers": tiers})
        return {"kinds": kinds,
                "react": {m: {"ton": raw(f"rx:{m}", "ton"), "stars": raw(f"rx:{m}", "stars")} for m in ("normal", "premium", "auto")}}

    def allowed_price_keys():
        keys = set()
        for k in KIND_ORDER:
            keys.add(f"build:{k}")
        for m in ("normal", "premium", "auto"):
            keys.add(f"rx:{m}")
        for d in CTX.W.PLAN_DAYS:                                   # قیمت‌های قدیمیِ مدت‌ها (پشتیبانی از نسخهٔ قبلی؛ فهرست tpl اولویت دارد)
            keys.add(f"plan:{d}")
            for k in KIND_ORDER:
                keys.add(f"plan:{k}:{d}")
        for k in CTX.W.PRO_KINDS:
            keys.add(f"pro:{k}")
            keys.add(f"pro:{k}_s")
        return keys

    async def pricing_get(req):
        _, uid = H.guard(req)
        H.owner_only(uid)
        return jr(pricing_state())

    async def pricing_save(req):
        _, uid = H.guard(req, True)
        H.owner_only(uid)
        W = CTX.W
        d = await H.body(req)
        items = d.get("items") or []
        plans = d.get("plans") or []
        frees = d.get("free_days") or {}
        if not isinstance(items, list) or not isinstance(plans, list) or not isinstance(frees, dict) or not (items or plans or frees):
            return err("چیزی برای ذخیره نیست.")
        if len(items) > 100 or len(plans) > 60:
            return err("تعداد ردیف‌ها زیاد است.")
        ok_keys = allowed_price_keys()
        writes = []
        for it in items:
            key = str((it or {}).get("key", ""))
            if key not in ok_keys:
                return err("کلید قیمت نامعتبر است.")
            for cur in W.CURS:
                try:
                    writes.append((f"{key}:{cur}", W.norm_price(cur, (it or {}).get(cur, ""))))
                except ValueError as e:
                    return err(f"{e}.")
        for k, v in frees.items():
            if k not in W.FREE_TIER_KINDS:
                return err("این ربات نسخهٔ رایگان ندارد.")
            try:
                n = int(str(v).strip() or 0)
            except ValueError:
                return err("روزهای رایگان باید عدد صحیح باشد.")
            if not 0 <= n <= W.MAX_PLAN_DAYS:
                return err("روزهای رایگان نامعتبر است.")
            writes.append((f"free_days:{k}", str(n)))
        # پلن‌ها: ابتدا همه اعتبارسنجی؛ بعد نوشتن (همه یا هیچ)
        parsed = []
        for pl in plans:
            kind, tier = str((pl or {}).get("kind", "")), str((pl or {}).get("tier", ""))
            rows = (pl or {}).get("rows")
            try:
                clean = _validate_rows(W, kind, tier, rows)
            except ValueError as e:
                return err(f"{e}.")
            parsed.append((f"tpl:{kind}:{tier}", clean))
        for k, v in parsed:
            writes.append((k, v))
        with W._DB["ctx"]() as c:                                  # همه یا هیچ
            c.executemany("INSERT INTO mk_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", writes)
        CTX.M.audit(uid, "mini_pricing", None, f"{len(writes)} keys")
        return jr({"ok": True, "state": pricing_state()})

    def _validate_rows(W, kind, tier, rows):
        """همان قوانین W.set_tier_plans، بدون نوشتن: JSON آمادهٔ ذخیره."""
        if kind not in W.KINDS or tier not in W.tiers_of(kind):
            raise ValueError("نوع ربات یا سطح نامعتبر است")
        if kind in W.FREE_TIER_KINDS and tier == "normal":
            raise ValueError("سطح رایگان قیمت ندارد")
        rows = rows or []
        if not isinstance(rows, list) or len(rows) > 24:
            raise ValueError("حداکثر ۲۴ مدت برای هر پلن")
        seen, out = set(), []
        for it in rows:
            try:
                dd = int(str((it or {}).get("days", "")).strip())
            except ValueError:
                raise ValueError("مدت باید عدد صحیح (روز) باشد")
            if not 1 <= dd <= W.MAX_PLAN_DAYS:
                raise ValueError(f"مدت باید بین ۱ و {W.MAX_PLAN_DAYS} روز باشد")
            if dd in seen:
                raise ValueError(f"مدت {dd} روزه تکراری است")
            seen.add(dd)
            row = {"d": dd}
            for cur in W.CURS:
                row[cur] = W.norm_price(cur, (it or {}).get(cur, ""))
            if row["ton"] == "0" and row["stars"] == "0":
                raise ValueError(f"برای {dd} روز حداقل یک قیمت بگذار")
            out.append(row)
        out.sort(key=lambda x: x["d"])
        return json.dumps(out, ensure_ascii=False)

    # ── گزارش درآمد (مالک) ──
    def categorize(note, ref):
        n = str(note or "")
        if n.startswith("build:"):
            return "build"
        if n.startswith("renew:"):
            return "renew"
        if n.startswith("tier:"):
            return "tier"
        if n.startswith("بازار:") or str(ref).startswith("shop:"):
            return "market"
        if str(ref) == "wide" or n.startswith("سفارش گسترده"):
            return "wide"
        return "other"

    async def report_get(req):
        _, uid = H.guard(req)
        H.owner_only(uid)
        W, M, S = CTX.W, CTX.M, CTX.SHOP
        try:
            days = max(1, min(90, int(req.query.get("days", 30))))
        except (TypeError, ValueError):
            days = 30
        now = datetime.now(timezone.utc)
        since = (now - timedelta(days=days)).replace(microsecond=0).isoformat()
        try:                                   # v26: بعد از «ریست آمار» همه‌چیز از همان لحظه شمرده می‌شود
            ss = str(M.get_meta("stats_since", "") or "")
            if ss and ss > since:
                since = ss
        except Exception:
            pass
        cats = {}
        daily = {}
        kinds = {}
        refunds = {c: 0 for c in W.CURS}
        with W._DB["ctx"]() as c:
            rows = c.execute("SELECT cur,amount,kind,note,ref,created_at FROM mk_tx WHERE kind IN ('purchase','refund') AND created_at>=?", (since,)).fetchall()
            new_users = c.execute("SELECT COUNT(*) FROM mk_users WHERE created_at>=?", (since,)).fetchone()[0]
            dep = {cur: int(c.execute("SELECT COALESCE(SUM(amount),0) FROM mk_deposits WHERE cur=? AND created_at>=?", (cur, since)).fetchone()[0]) for cur in W.CURS}
            orders = c.execute("SELECT status,COUNT(*) n FROM shop_orders WHERE created_at>=? GROUP BY status", (since,)).fetchall()
            built = c.execute("SELECT kind,COUNT(*) n FROM bots WHERE created_at>=? GROUP BY kind", (since,)).fetchall()
        for r in rows:
            cur, amt = r["cur"], int(r["amount"])
            day = str(r["created_at"])[:10]
            dd = daily.setdefault(day, {c_: 0 for c_ in W.CURS})
            if r["kind"] == "refund":
                refunds[cur] += amt
                dd[cur] -= amt
                continue
            g = -amt
            cat = categorize(r["note"], r["ref"])
            cats.setdefault(cat, {c_: 0 for c_ in W.CURS})[cur] += g
            dd[cur] += g
            if cat == "build":
                k = str(r["note"]).split(":", 1)[1]
                kinds.setdefault(k, {c_: 0 for c_ in W.CURS})[cur] += g
        conv = lambda cur, v: units(cur, v)
        labels = {"build": "ساخت ربات", "renew": "تمدید اشتراک", "tier": "ارتقای سطح", "market": "بازار", "wide": "ممبر گسترده", "other": "سایر"}
        gross = {c_: sum(v[c_] for v in cats.values()) for c_ in W.CURS}
        series = []
        for i in range(days - 1, -1, -1):
            day = (now - timedelta(days=i)).strftime("%Y-%m-%d")
            v = daily.get(day, {c_: 0 for c_ in W.CURS})
            series.append({"day": day, "ton": conv("ton", v["ton"]), "stars": conv("stars", v["stars"])})
        return jr({"days": days,
                   "gross": {c_: conv(c_, gross[c_]) for c_ in W.CURS},
                   "refunds": {c_: conv(c_, refunds[c_]) for c_ in W.CURS},
                   "net": {c_: conv(c_, gross[c_] - refunds[c_]) for c_ in W.CURS},
                   "deposits": {c_: conv(c_, dep[c_]) for c_ in W.CURS},
                   "categories": [{"id": k, "label": labels[k], **{c_: conv(c_, cats[k][c_]) for c_ in W.CURS}} for k in labels if k in cats],
                   "by_kind": [{"id": k, "name": H.KIND_NAMES.get(k, k), **{c_: conv(c_, v[c_]) for c_ in W.CURS}} for k, v in kinds.items()],
                   "bots_built": [{"id": r["kind"], "name": H.KIND_NAMES.get(r["kind"], r["kind"]), "n": r["n"]} for r in built],
                   "orders": {r["status"]: r["n"] for r in orders}, "new_users": new_users, "series": series})

    # ── سفارش‌های بازار (مالک): فهرست با فیلتر وضعیت/خریدار ──
    async def orders_get(req):
        _, uid = H.guard(req)
        H.owner_only(uid)
        S, W = CTX.SHOP, CTX.W
        st = req.query.get("status", "")
        who = req.query.get("user", "").strip()
        q, args = "SELECT * FROM shop_orders", []
        cond = []
        if st in ("paid", "delivered", "refunded", "failed"):
            cond.append("status=?"); args.append(st)
        if who.isdigit():
            cond.append("user_id=?"); args.append(int(who))
        if cond:
            q += " WHERE " + " AND ".join(cond)
        q += " ORDER BY id DESC LIMIT 100"
        with S._c() as c:
            rows = [S._order(r_) for r_ in c.execute(q, args).fetchall()]
            counts = {r_["status"]: r_["n"] for r_ in c.execute("SELECT status,COUNT(*) n FROM shop_orders GROUP BY status").fetchall()}
        return jr({"orders": rows, "counts": counts})

    async def coupon_quote(req):
        _, uid = H.guard(req, True)
        d = await H.body(req)
        if not rate_ok(("cq", uid), 20, 60):
            return err("درخواست‌ها زیاد است؛ کمی صبر کن.", 429)
        try:
            q = make_quote(uid, str(d.get("kind", "")), d.get("tier"), d.get("days"), d.get("coupon"))
        except ValueError as e:
            return err(str(e))
        return jr({"ok": True, "quote": q})

    async def coupons_get(req):
        _, uid = H.guard(req, True)
        H.owner_only(uid)
        return jr({"coupons": CTX.W.coupon_list()})

    async def coupon_post(req):
        _, uid = H.guard(req, True)
        H.owner_only(uid)
        d = await H.body(req)
        W = CTX.W
        try:
            if d.get("delete"):
                W.coupon_delete(d.get("code"))
            else:
                W.coupon_save(d.get("code"), d.get("pct"), d.get("max_uses") or 0, d.get("expires_at") or "", d.get("active", True) is not False)
        except ValueError as e:
            return err(str(e))
        CTX.M.audit(uid, "coupon", None, str(d.get("code"))[:30])
        return jr({"ok": True, "coupons": W.coupon_list()})

    RESET_TABLES = ("mk_lots", "mk_tx", "mk_deposits", "mk_unmatched", "mk_withdrawals", "shop_orders", "react_orders", "react_jobs",
                    "reaction_actions", "reaction_probes", "reaction_jobs", "wd_joins", "wd_links", "wd_campaigns")

    async def reset_stats(req):
        """فقط مالک: همهٔ تراکنش‌ها، موجودی‌ها، سفارش‌ها و چارت‌ها صفر می‌شود (کاربران و ربات‌ها پاک نمی‌شوند). قبلش بکاپ گرفته می‌شود."""
        _, uid = H.guard(req, True)
        H.owner_only(uid)
        d = await H.body(req)
        if d.get("confirm") is not True:
            return err("تأیید لازم است.")
        M, W = CTX.M, CTX.W
        try:
            await asyncio.wait_for(M.make_backup(note="before_reset"), 180)
        except Exception as e:
            log.warning("reset: backup failed: %s", exc_name(e))
            return err("بکاپ قبل از ریست گرفته نشد، پس ریست انجام نشد. دوباره امتحان کن.", 500)
        cleared = {}
        with W._DB["ctx"]() as c:
            for t in RESET_TABLES:
                try:
                    cleared[t] = c.execute(f"DELETE FROM {t}").rowcount
                except Exception:
                    pass
        with W._DB["ctx"]() as c:
            try:
                c.execute("DELETE FROM mk_coupon_uses"); c.execute("UPDATE mk_coupons SET used=0")
            except Exception:
                pass
        stamp = (datetime.now(timezone.utc).replace(microsecond=0) + timedelta(seconds=1)).isoformat()   # +۱ثانیه: هر چیز ثبت‌شده تا همین لحظه شمرده نشود
        M.set_meta("stats_since", stamp)
        try:
            M.audit(uid, "reset_stats", None, ",".join(f"{k}={v}" for k, v in cleared.items()))
        except Exception:
            pass
        log.info("stats reset by owner: %s", cleared)
        return jr({"ok": True, "since": stamp, "cleared": cleared})

    r = router
    try:
        import factory_fun
        factory_fun.register(r, H)           # v28: سرگرمی (بازی انفجار با سکهٔ سرگرمی)
    except Exception:
        log.exception("factory_fun could not be registered")
    try:
        import factory_pvp
        factory_pvp.register(r, H)           # v30: دوئل بمب، نبرد تانک و شطرنج (۲ نفره، با ورودی تون/استارز مشترک)
    except Exception:
        log.exception("factory_pvp could not be registered")
    try:
        import factory_apicreds
        factory_apicreds.register(r, H)      # v31: دریافت API ID/HASH از my.telegram.org داخل مینی‌اپ
    except Exception:
        log.exception("factory_apicreds could not be registered")
    r.add_post("/api/mini/admin/reset", reset_stats)
    r.add_post("/api/mini/build/quote", coupon_quote)
    r.add_get("/api/mini/admin/coupons", coupons_get)
    r.add_post("/api/mini/admin/coupon", coupon_post)
    r.add_get("/api/mini/admin/orders", orders_get)
    r.add_get("/api/mini/build/kinds", kinds_get)
    r.add_post("/api/mini/build/token", check_token)
    r.add_post("/api/mini/build/hunter/send", hunter_send)
    r.add_post("/api/mini/build/create", build_create)
    r.add_get("/api/mini/selfacc/targets", selfacc_targets)
    r.add_post("/api/mini/selfacc/send", selfacc_send)
    r.add_post("/api/mini/login/code", login_code)
    r.add_post("/api/mini/login/password", login_password)
    r.add_post("/api/mini/login/cancel", login_cancel)
    r.add_get("/api/mini/admin/pricing", pricing_get)
    r.add_post("/api/mini/admin/pricing", pricing_save)
    r.add_get("/api/mini/admin/report", report_get)
    return SimpleNS(make_quote=make_quote, kind_catalog=kind_catalog, pricing_state=pricing_state)


class SimpleNS:
    def __init__(self, **kw):
        self.__dict__.update(kw)
