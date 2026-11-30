"""خواندن واریزهای ورودی TON برای ربات مادر (toncenter v2/v3 و tonapi با جایگزینی خودکار).

مستقل از دیتابیس است؛ فقط تراکنش‌ها را به شکل یکسان برمی‌گرداند. پردازش و اعتبار دادن در factory_market.py انجام می‌شود.
"""
import base64
import json
import re
import time

API_V2 = "https://toncenter.com/api/v2/getTransactions"
API_V3 = "https://toncenter.com/api/v3/transactions"
API_TONAPI = "https://tonapi.io/v2/blockchain/accounts/{addr}/transactions"
_ADDR_FRIENDLY = re.compile(r"^[A-Za-z0-9_\-]{48}$")
_ADDR_RAW = re.compile(r"^-?\d:[0-9a-fA-F]{64}$")
STATE = {"ok": 0, "err": "", "provider": ""}


def valid_address(a):
    a = (a or "").strip()
    return bool(_ADDR_FRIENDLY.match(a) or _ADDR_RAW.match(a))


def canon_hash(h):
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


async def _v2(session, address, limit, key):
    params = {"address": address, "limit": str(limit), "archival": "false"}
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


async def _v3(session, address, limit, key):
    params = {"account": address, "limit": str(limit), "sort": "desc"}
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


async def _tonapi(session, address, limit, key):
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


async def fetch_txs(address, limit=60, key=""):
    import aiohttp
    errs = []
    async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=15)) as s:
        for name, fn in (("toncenter-v2", _v2), ("toncenter-v3", _v3), ("tonapi", _tonapi)):
            try:
                res = await fn(s, address, limit, key)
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
