"""خرید برف با TON — کاملاً خودکار.

هر کاربر ممو اختصاصی خودش را دارد (پیشوند همین ربات + کد تصادفی کاربر، مثل K7QD-8M2RWX). ربات هر ~۲۰ ثانیه تراکنش‌های
ورودیِ کیف پولی که مالک ثبت کرده را می‌خواند، فقط واریزهایی را که ممویشان با پیشوند همین ربات شروع شود پردازش می‌کند و
برف را بر اساس نرخ مالک (برف برای هر ۱ TON) محاسبه و همان لحظه به کیف پول برف کاربر اضافه می‌کند — بدون تأیید مالک.

مثال: نرخ ۵۰۰۰ برف برای هر 1 TON و واریز 0.42 TON ⇒ ۲۱۰۰ برف.
"""
import asyncio
import base64
import json
import re
import time

import self_db as db
from self_db import log_error
from self_utils import esc

API_V2 = "https://toncenter.com/api/v2/getTransactions"
API_V3 = "https://toncenter.com/api/v3/transactions"
API_TONAPI = "https://tonapi.io/v2/blockchain/accounts/{addr}/transactions"
POLL_EVERY = 20
_ADDR_FRIENDLY = re.compile(r"^[A-Za-z0-9_\-]{48}$")
_ADDR_RAW = re.compile(r"^-?\d:[0-9a-fA-F]{64}$")
STATE = {"ok": 0, "err": "", "provider": ""}
_last_manual = {}


def valid_address(a):
    a = (a or "").strip()
    return bool(_ADDR_FRIENDLY.match(a) or _ADDR_RAW.match(a))


def enabled():
    try:
        return int(db.get_config("snow_per_ton", "0") or 0) > 0 and valid_address(db.get_config("snow_ton_wallet", ""))
    except ValueError:
        return False


def snow_for(nano, per_ton):
    """برف = کفِ (مبلغ TON × نرخ) با محاسبهٔ صحیح (بدون خطای اعشار)."""
    return int(nano) * int(per_ton) // 1_000_000_000


def canon_hash(h):
    h = (h or "").strip()
    if re.fullmatch(r"[0-9a-fA-F]{64}", h):
        return h.lower()
    try:
        return base64.b64decode((h + "=" * (-len(h) % 4)).replace("-", "+").replace("_", "/")).hex()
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
    key = db.get_config("snow_toncenter_key", "")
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
    key = db.get_config("snow_toncenter_key", "")
    data = await _get_json(session, API_V3, {"account": address, "limit": str(limit), "sort": "desc"},
                           {"X-API-Key": key} if key else None)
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
    try:
        value = int(tx.get("value") or 0)
    except (TypeError, ValueError):
        return None
    if value <= 0 or not tx.get("src") or not tx.get("hash"):
        return None
    return canon_hash(tx["hash"]), value, (tx.get("comment") or "").strip(), int(tx.get("utime") or 0)


async def process(bot, owner_id, txs):
    """تراکنش‌ها را پردازش می‌کند؛ تعداد واریزهای جدیدِ شارژشده را برمی‌گرداند."""
    try:
        per_ton = int(db.get_config("snow_per_ton", "0") or 0)
    except ValueError:
        per_ton = 0
    if per_ton <= 0:
        return 0
    try:
        since = int(db.get_config("snow_ton_since", "0") or 0)
    except ValueError:
        since = 0
    credited = 0
    for tx in txs:
        p = parse_incoming(tx)
        if not p:
            continue
        h, nano, comment, utime = p
        if utime and utime < since:
            continue
        norm = db.snow_normalize_memo(comment)
        if not db.snow_memo_is_ours(norm):
            continue                              # ممو خالی یا مال ربات دیگر؛ هیچ اثری ندارد
        if db.snow_ton_seen(h):
            continue
        ton = nano / 1e9
        uid = db.snow_user_by_memo(norm)
        if not uid:
            if db.snow_ton_skip(h, 0, nano, norm, "unmatched"):
                await _tell(bot, owner_id, f"💎 واریز TON با ممو ناشناخته\nمبلغ: <b>{ton:g} TON</b>\nممو: <code>{esc(norm)}</code>\nهش: <code>{h[:20]}…</code>")
            continue
        snow = snow_for(nano, per_ton)
        if snow < 1:
            if db.snow_ton_skip(h, uid, nano, norm, "too_small"):
                await _tell(bot, uid, f"⚠️ واریز <b>{ton:g} TON</b> برای ۱ برف هم کافی نبود و شارژ نشد. با مالک در ارتباط باشید.")
                await _tell(bot, owner_id, f"⚠️ واریز بسیار کوچک از کاربر <code>{uid}</code>: {ton:g} TON (کمتر از ۱ برف)؛ شارژ نشد.")
            continue
        if db.snow_ton_auto_credit(h, uid, nano, snow, norm):
            credited += 1
            await _tell(bot, uid, f"✅ واریز <b>{ton:g} TON</b> تأیید شد.\n❄️ <b>{snow}</b> برف به کیف پولت اضافه شد.\n💰 موجودی: <b>{db.snow_balance(uid)}</b>")
            await _tell(bot, owner_id, f"💎 خرید برف: کاربر <code>{uid}</code> — {ton:g} TON ⇒ {snow} ❄️")
    return credited


async def _tell(bot, uid, text):
    try:
        await bot.send_message(int(uid), text)
    except Exception as e:
        log_error("ton_notify", e)


async def poll_once(bot, owner_id):
    if not enabled():
        return 0
    txs = await fetch_txs(db.get_config("snow_ton_wallet", "").strip())
    return await process(bot, owner_id, txs)


async def ton_loop(bot, owner_id):
    db.snow_init_schema()
    while True:
        try:
            await poll_once(bot, owner_id)
        except asyncio.CancelledError:
            raise
        except Exception as e:
            log_error("ton_poll", e)
        await asyncio.sleep(POLL_EVERY)


async def check_now(bot, owner_id, uid):
    """بررسی فوریِ دکمهٔ کاربر (هر کاربر حداکثر هر ۵ ثانیه)؛ None یعنی خیلی زود."""
    if time.time() - _last_manual.get(uid, 0) < 5:
        return None
    _last_manual[uid] = time.time()
    if len(_last_manual) > 5000:
        _last_manual.clear()
    return await poll_once(bot, owner_id)
