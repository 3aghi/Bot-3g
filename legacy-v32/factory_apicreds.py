# -*- coding: utf-8 -*-
"""دریافت API ID / API HASH از my.telegram.org داخل مینی‌اپ (v31).

کاربر شماره را می‌دهد ← تلگرام کد (حروف+عدد) را داخل خود تلگرام می‌فرستد ← کاربر کد را وارد می‌کند ←
ربات همان کاری را می‌کند که کاربر در سایت می‌کرد و API ID/HASH را برمی‌گرداند.

حریم خصوصی: شماره و کد هرگز ذخیره/لاگ نمی‌شوند؛ نشست (کوکی سایت) فقط در RAM است و پس از پایان یا ۱۰ دقیقه پاک می‌شود.
نتیجه (api_id/api_hash) فقط در پاسخ همان درخواست به خود کاربر برمی‌گردد و ذخیره نمی‌شود.
توجه: این مسیر با سایت زندهٔ my.telegram.org در محیط توسعه آزمایش نشده؛ تست‌ها با سرور شبیه‌سازی‌شده‌اند.
"""
from __future__ import annotations

import logging
import re
import secrets
import time

import factory_wallet as W

log = logging.getLogger("apicreds")

BASE = "https://my.telegram.org"
TTL = 600
MAX_SESSIONS = 200
SEND_LIMIT = (3, 3600)          # هر کاربر: ۳ بار درخواست کد در ساعت
CODE_TRIES = 4
PHONE_RE = re.compile(r"\+?\d{7,15}")
CODE_RE = re.compile(r"[A-Za-z0-9_\-]{4,32}")
ID_RE = re.compile(r"App api_id:</label>.*?<strong>\s*(\d+)\s*</strong>", re.S)
HASH_RE = re.compile(r"App api_hash:</label>.*?<span[^>]*>\s*([0-9a-fA-F]{32})\s*</span>", re.S)
FORM_HASH_RE = re.compile(r"name=[\"']hash[\"']\s+value=[\"']([^\"']+)[\"']|value=[\"']([^\"']+)[\"']\s+name=[\"']hash[\"']")
UA = "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36"


class ApiErr(Exception):
    pass


def norm_phone(p: str) -> str:
    p = re.sub(r"[\s\-()]", "", str(p or "").translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")))
    if p.startswith("00"):
        p = "+" + p[2:]
    if not p.startswith("+"):
        p = "+" + p
    if not PHONE_RE.fullmatch(p):
        raise ApiErr("شماره نامعتبر است. با کد کشور بنویس، مثل +98912…")
    return p


def parse_app(html: str):
    a, h = ID_RE.search(html), HASH_RE.search(html)
    if a and h:
        return int(a.group(1)), h.group(1).lower()
    return None


def parse_form_hash(html: str):
    m = FORM_HASH_RE.search(html)
    return (m.group(1) or m.group(2)) if m else None


class Portal:
    """یک نشست با my.telegram.org (قابل جایگزینی در تست)."""

    def __init__(self):
        self.s = None
        self.rh = None
        self.phone = None

    async def _sess(self):
        if self.s is None:
            import aiohttp
            self.s = aiohttp.ClientSession(cookie_jar=aiohttp.CookieJar(unsafe=True), headers={"User-Agent": UA, "Origin": BASE, "Referer": BASE + "/auth"},
                                           timeout=aiohttp.ClientTimeout(total=25))
        return self.s

    async def send(self, phone):
        s = await self._sess()
        async with s.post(BASE + "/auth/send_password", data={"phone": phone}) as r:
            txt = await r.text()
        if "too many tries" in txt.lower():
            raise ApiErr("تلگرام موقتاً درخواست‌های بیشتر را نمی‌پذیرد؛ چند ساعت بعد دوباره امتحان کن.")
        try:
            import json
            self.rh = json.loads(txt)["random_hash"]
        except Exception:
            raise ApiErr("تلگرام این شماره را نپذیرفت. شماره را با کد کشور درست بنویس.")
        self.phone = phone

    async def login(self, code):
        s = await self._sess()
        async with s.post(BASE + "/auth/login", data={"phone": self.phone, "random_hash": self.rh, "password": code}) as r:
            txt = (await r.text()).strip()
        if txt != "true":
            raise ApiErr("کد اشتباه است.")

    async def fetch(self):
        s = await self._sess()
        async with s.get(BASE + "/apps") as r:
            html = await r.text()
        got = parse_app(html)
        if got:
            return got + (False,)
        fh = parse_form_hash(html)
        if not fh:
            raise ApiErr("سایت تلگرام الان شلوغ است یا صفحه را نداد. ۱ تا ۲ دقیقه صبر کن و دوباره «تأیید» را بزن؛ نیازی به کد جدید نیست.")
        tag = secrets.token_hex(3)
        async with s.post(BASE + "/apps/create", data={"hash": fh, "app_title": "My Bots", "app_shortname": "mybots" + tag, "app_url": "",
                                                       "app_platform": "other", "app_desc": ""}) as r:
            ctext = await r.text()
        if "too many" in ctext.lower() or "flood" in ctext.lower():
            raise ApiErr("تلگرام می‌گوید درخواست‌ها زیاد است. چند دقیقه صبر کن و دوباره «تأیید» را بزن؛ نیازی به کد جدید نیست.")
        async with s.get(BASE + "/apps") as r:
            html = await r.text()
        got = parse_app(html)
        if not got:
            raise ApiErr("تلگرام ساخت برنامه را نپذیرفت (معمولاً چون سرورهایش شلوغ است). چند دقیقه صبر کن و دوباره «تأیید» را بزن؛ نیازی به کد جدید نیست.")
        return got + (True,)

    async def close(self):
        if self.s is not None:
            try:
                await self.s.close()
            except Exception:
                pass
            self.s = None


class Service:
    def __init__(self, portal_cls=Portal, clock=time.time):
        self.P, self.now = portal_cls, clock
        self.sess: dict = {}
        self.sends: dict = {}

    def enabled(self):
        return W.setting("apicreds_on", "1") == "1"

    async def _drop(self, uid):
        it = self.sess.pop(uid, None)
        if it:
            await it["p"].close()

    async def _sweep(self):
        t = self.now()
        for uid in [u for u, it in self.sess.items() if t - it["t"] > TTL]:
            await self._drop(uid)

    async def send(self, uid, phone):
        if not self.enabled():
            raise ApiErr("این ابزار فعلاً خاموش است.")
        await self._sweep()
        phone = norm_phone(phone)
        t = self.now()
        q = [x for x in self.sends.get(uid, []) if t - x < SEND_LIMIT[1]]
        if len(q) >= SEND_LIMIT[0]:
            raise ApiErr("تعداد درخواست کد زیاد بود؛ حدود یک ساعت بعد دوباره امتحان کن.")
        if uid not in self.sess and len(self.sess) >= MAX_SESSIONS:
            raise ApiErr("سرور شلوغ است؛ چند دقیقه بعد امتحان کن.")
        await self._drop(uid)
        p = self.P()
        try:
            await p.send(phone)
        except ApiErr:
            await p.close()
            raise
        except Exception:
            await p.close()
            log.warning("apicreds send failed")
            raise ApiErr("اتصال به my.telegram.org برقرار نشد؛ کمی بعد دوباره امتحان کن.")
        q.append(t)
        self.sends[uid] = q
        if len(self.sends) > 5000:
            self.sends.clear()
        self.sess[uid] = {"p": p, "t": t, "tries": 0}

    async def verify(self, uid, code):
        await self._sweep()
        it = self.sess.get(uid)
        if not it:
            raise ApiErr("نشست تمام شد؛ دوباره شماره را بفرست.")
        code = str(code or "").strip()
        if not CODE_RE.fullmatch(code):
            raise ApiErr("کد را همان‌طور که تلگرام فرستاد (حروف و عدد) وارد کن.")
        if not it.get("logged"):
            it["tries"] += 1
        try:
            if not it.get("logged"):
                try:
                    await it["p"].login(code)
                except ApiErr:
                    if it["tries"] >= CODE_TRIES:
                        await self._drop(uid)
                        raise ApiErr("چند بار کد اشتباه بود؛ دوباره شماره را بفرست.")
                    raise
                it["logged"] = True                      # ورود موفق: اگر ساخت برنامه شلوغ بود، بدون کد جدید دوباره تلاش می‌شود
            api_id, api_hash, created = await it["p"].fetch()
        except ApiErr:
            raise
        except Exception:
            await self._drop(uid)
            log.warning("apicreds verify failed")
            raise ApiErr("اتصال به my.telegram.org برقرار نشد؛ دوباره از اول امتحان کن.")
        await self._drop(uid)
        return {"api_id": api_id, "api_hash": api_hash, "created": created}

    async def cancel(self, uid):
        await self._drop(uid)


def register(router, H):
    err, jr = H.err, H.jr
    svc = Service()

    async def info(req):
        H.guard(req)
        return jr({"on": svc.enabled()})

    async def send(req):
        _, uid = H.guard(req, True)
        d = await H.body(req)
        try:
            await svc.send(uid, d.get("phone", ""))
        except ApiErr as e:
            return err(str(e), 400)
        return jr({"ok": True})

    async def verify(req):
        _, uid = H.guard(req, True)
        d = await H.body(req)
        try:
            res = await svc.verify(uid, d.get("code", ""))
        except ApiErr as e:
            return err(str(e), 400)
        return jr({"ok": True, **res})

    async def cancel(req):
        _, uid = H.guard(req)
        await svc.cancel(uid)
        return jr({"ok": True})

    async def admin_set(req):
        _, uid = H.guard(req, True)
        H.owner_only(uid)
        d = await H.body(req)
        W.set_setting("apicreds_on", "1" if d.get("on") else "0")
        return jr({"ok": True, "on": svc.enabled()})

    router.add_get("/api/mini/apicreds", info)
    router.add_post("/api/mini/apicreds/send", send)
    router.add_post("/api/mini/apicreds/verify", verify)
    router.add_post("/api/mini/apicreds/cancel", cancel)
    router.add_post("/api/mini/apicreds/admin", admin_set)
    return svc
