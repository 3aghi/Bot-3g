"""شارژ موجودی با TON.

کاربر به آدرس TON که مالک در ربات ثبت کرده، همراه با ممو (کامنت) اختصاصی خودش پول می‌فرستد.
ممو هر کاربر = پیشوند اختصاصی همین ربات + کد تصادفی همان کاربر (مثل K7QD-8M2RWX)، نه آیدی عددی.
ربات هر ~۲۰ ثانیه تراکنش‌های ورودی آدرس را از toncenter می‌خواند و فقط تراکنش‌هایی را پردازش می‌کند که ممویشان با
پیشوند همین ربات شروع شود؛ پس اگر کیف پول مالک برای ربات دیگری هم استفاده شود، واریز هر ربات فقط به حساب خودش می‌نشیند.
(هر تراکنش فقط یک‌بار — بر اساس هش) مبلغ 🦄 به موجودی کاربر اضافه می‌شود.
آدرس کیف پول هیچ‌جا داخل کد نیست؛ فقط از تنظیمات مالک خوانده می‌شود.
"""
import asyncio
import base64
import json
import logging
import re
import time

import member13_db as db
import member13_ui as ui

log = logging.getLogger("member")

API_V2 = "https://toncenter.com/api/v2/getTransactions"
API_V3 = "https://toncenter.com/api/v3/transactions"
API_TONAPI = "https://tonapi.io/v2/blockchain/accounts/{addr}/transactions"
POLL_EVERY = 20
_ADDR_FRIENDLY = re.compile(r"^[A-Za-z0-9_\-]{48}$")
_ADDR_RAW = re.compile(r"^-?\d:[0-9a-fA-F]{64}$")
_last_manual = {}
STATE = {"ok": 0, "err": "", "provider": ""}      # آخرین وضعیت اتصال؛ در پنل مالک نمایش داده می‌شود


def valid_address(a):
    a = (a or "").strip()
    return bool(_ADDR_FRIENDLY.match(a) or _ADDR_RAW.match(a))


def memo_for(uid):
    """ممو اختصاصی کاربر در این ربات."""
    return db.user_memo(uid) or ""


def enabled():
    return db.flag("ton_enabled") and valid_address(db.get_setting("ton_address"))


def canon_hash(h):
    """هش تراکنش را به hex کوچک تبدیل می‌کند تا بین سرویس‌های مختلف یکسان باشد."""
    h = (h or "").strip()
    if re.fullmatch(r"[0-9a-fA-F]{64}", h):
        return h.lower()
    try:
        pad = h + "=" * (-len(h) % 4)
        return base64.b64decode(pad.replace("-", "+").replace("_", "/")).hex()
    except Exception:
        return h


def _b64_text(t):
    try:
        return base64.b64decode(t + "=" * (-len(t) % 4)).decode("utf-8", "ignore")
    except Exception:
        return ""


async def _get_json(session, url, params=None, headers=None):
    async with session.get(url, params=params, headers=headers) as r:
        txt = await r.text()
        try:
            data = json.loads(txt)
        except ValueError:
            raise RuntimeError(f"HTTP {r.status} پاسخ نامعتبر")
        if r.status >= 400:
            raise RuntimeError(f"HTTP {r.status}: {str(data.get('error') or data)[:80]}")
        return data


async def _v2(session, address, limit):
    params = {"address": address, "limit": str(limit), "archival": "false"}
    key = db.get_setting("toncenter_key")
    if key:
        params["api_key"] = key
    data = await _get_json(session, API_V2, params)
    if not data.get("ok"):
        raise RuntimeError(str(data.get("error", "toncenter"))[:80])
    out = []
    for tx in data.get("result", []):
        inm = tx.get("in_msg") or {}
        comment = inm.get("message") or ""
        if not comment:
            md = inm.get("msg_data") or {}
            if md.get("@type") == "msg.dataText":
                comment = _b64_text(md.get("text", ""))
        out.append({"hash": (tx.get("transaction_id") or {}).get("hash"), "utime": int(tx.get("utime") or 0),
                    "value": inm.get("value"), "src": inm.get("source"), "comment": comment if isinstance(comment, str) else ""})
    return out


async def _v3(session, address, limit):
    params = {"account": address, "limit": str(limit), "sort": "desc"}
    key = db.get_setting("toncenter_key")
    headers = {"X-API-Key": key} if key else None
    data = await _get_json(session, API_V3, params, headers)
    out = []
    for tx in data.get("transactions", []):
        inm = tx.get("in_msg") or {}
        mc = inm.get("message_content") or {}
        dec = mc.get("decoded") or {}
        comment = dec.get("comment") if dec.get("type") == "text_comment" else ""
        if not comment and mc.get("body") is None and inm.get("comment"):
            comment = inm["comment"]
        out.append({"hash": tx.get("hash"), "utime": int(tx.get("now") or 0), "value": inm.get("value"),
                    "src": inm.get("source"), "comment": comment or ""})
    return out


async def _tonapi(session, address, limit):
    data = await _get_json(session, API_TONAPI.format(addr=address), {"limit": str(limit)})
    out = []
    for tx in data.get("transactions", []):
        inm = tx.get("in_msg") or {}
        src = inm.get("source")
        src = src.get("address") if isinstance(src, dict) else src
        body = inm.get("decoded_body") or {}
        out.append({"hash": tx.get("hash"), "utime": int(tx.get("utime") or 0), "value": inm.get("value"),
                    "src": src, "comment": body.get("text") or ""})
    return out


async def fetch_txs(address, limit=60):
    """تراکنش‌های آدرس را از چند سرویس (به‌ترتیب، با جایگزین) می‌خواند و به شکل یکسان برمی‌گرداند."""
    import aiohttp
    errs = []
    async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=15)) as s:
        for name, fn in (("toncenter-v2", _v2), ("toncenter-v3", _v3), ("tonapi", _tonapi)):
            try:
                res = await fn(s, address, limit)
                STATE.update(ok=int(time.time()), err="", provider=name)
                return res
            except Exception as e:
                errs.append(f"{name}: {str(e)[:60]}")
    STATE["err"] = " | ".join(errs)
    raise RuntimeError(STATE["err"])


def parse_incoming(tx):
    """(hash, nanoton, comment, utime) فقط برای واریز ورودی با مبلغ مثبت؛ وگرنه None."""
    try:
        value = int(tx.get("value") or 0)
    except (TypeError, ValueError):
        return None
    if value <= 0 or not tx.get("src") or not tx.get("hash"):
        return None
    return canon_hash(tx["hash"]), value, (tx.get("comment") or "").strip(), int(tx.get("utime") or 0)


async def process(bot, txs):
    """تراکنش‌ها را پردازش می‌کند. تعداد اعتبارهای جدید را برمی‌گرداند.

    فقط تراکنش‌هایی که ممویشان با پیشوند همین ربات شروع می‌شود دیده می‌شوند؛ بقیه (ممو خالی یا مال ربات دیگر)
    کاملاً نادیده گرفته می‌شوند و هیچ اثری ندارند.
    """
    rate = db.get_float("ton_rate", 1000)
    min_ton = db.get_float("ton_min", 0.01)
    since = int(db.get_float("ton_since", 0))
    credited = 0
    for tx in txs:
        p = parse_incoming(tx)
        if not p:
            continue
        h, value, comment, utime = p
        if utime and utime < since:
            continue
        norm = db.normalize_memo(comment)
        if not db.memo_is_ours(norm):
            continue                       # مال این ربات نیست
        if db.ton_seen(h):
            continue
        ton = value / 1e9
        u = db.user_by_memo(norm)
        if not u or u["banned"] or ton + 1e-12 < min_ton:
            why = "ممو شناخته‌نشده" if not u else ("کاربر مسدود" if u["banned"] else "کمتر از حداقل")
            if db.ton_unmatched(h, ton, comment[:60]):
                await _notify_owner(bot, f"🦄 واریز TON <b>بدون تطبیق</b> ({why})\nمبلغ: <b>{ton:g} TON</b>\nکامنت: <code>{ui.esc(comment[:60]) or '-'}</code>\n"
                                         f"هش: <code>{h[:20]}…</code>\nدر صورت نیاز از «پنل مالک ← کاربران» دستی شارژ کنید.")
            continue
        uid = int(u["id"])
        usd = round(ton * rate, 6)
        if db.ton_credit(h, uid, ton, usd, norm):
            credited += 1
            try:
                await bot.send_message(uid, ui.panel("🦄 شارژ موفق", f"واریز: <b>{ton:g} TON</b>", f"➕ <b>{ui.money(usd)}🦄</b> به موجودی شما اضافه شد."),
                                       reply_markup=ui.kb([ui.b("🛒 ثبت سفارش", "order:new", "success")], [ui.b("🏠 منو", "home", "danger")]))
            except Exception:
                pass
            await _notify_owner(bot, f"🦄 شارژ TON: کاربر <code>{uid}</code> — {ton:g} TON ← {ui.money(usd)}🦄")
            try:
                import member13_core
                await member13_core.announce_level(bot, uid)      # شارژ با TON جزو شرط سطح‌هاست
            except Exception:
                log.exception("level refresh after ton failed")
    return credited


async def _notify_owner(bot, text):
    from member13_config import settings
    try:
        await bot.send_message(settings.OWNER_ID, text)
    except Exception:
        pass


async def poll_once(bot):
    if not enabled():
        return 0
    txs = await fetch_txs(db.get_setting("ton_address").strip())
    return await process(bot, txs)


async def poll_loop(bot):
    while True:
        try:
            await poll_once(bot)
        except asyncio.CancelledError:
            raise
        except Exception as e:
            log.warning("ton poll failed: %s", e)
        await asyncio.sleep(POLL_EVERY)


async def check_now(bot, uid):
    """بررسی فوری برای دکمهٔ کاربر (حداکثر هر ۵ ثانیه یک‌بار برای هر کاربر). خطا را به‌صورت exception می‌دهد."""
    if time.time() - _last_manual.get(uid, 0) < 5:
        return None
    _last_manual[uid] = time.time()
    if len(_last_manual) > 5000:
        _last_manual.clear()
    return await poll_once(bot)
