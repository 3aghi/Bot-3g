"""کلاینت پنل‌های SMM با API استاندارد «v2» (JustAnotherPanel، PerfectPanel و تقریباً همهٔ پنل‌های هم‌خانواده).

درخواست: POST فرم‌کدشده به یک URL با key و action. اکشن‌های استفاده‌شده: services، add، status(es)، balance.
مالک آدرس API و کلید و شمارهٔ سرویس را در پنل ربات وارد می‌کند؛ هیچ پنل خاصی در کد ثابت نیست.
"""
import asyncio
import logging

import member13_db as db

log = logging.getLogger("member13.smm")


def configured():
    return bool(db.get_setting("smm_api_url", "") and db.get_setting("smm_api_key", "") and db.get_setting("smm_service_id", ""))


async def call(action, timeout=30, **params):
    """(ok, json|None, error). ok=False و error=None یعنی نتیجه نامعلوم (قطعی/تایم‌اوت)؛ error پر یعنی پنل صریحاً رد کرده."""
    import aiohttp
    url, key = db.get_setting("smm_api_url", "").strip(), db.get_setting("smm_api_key", "").strip()
    if not url or not key:
        return False, None, "API تنظیم نشده است"
    if not url.lower().startswith(("http://", "https://")):
        url = "https://" + url
    data = {"key": key, "action": action, **{k: str(v) for k, v in params.items()}}
    try:
        async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=timeout)) as s:
            async with s.post(url, data=data) as r:
                js = await r.json(content_type=None)
    except (asyncio.TimeoutError, aiohttp.ClientError, ValueError) as e:
        log.info("smm %s failed: %s", action, e)
        return False, None, None
    if isinstance(js, dict) and js.get("error"):
        return False, js, str(js["error"])[:200]
    return True, js, None


async def add_order(link, quantity):
    """(ok, provider_order_id, error, definitive). definitive=False یعنی نمی‌دانیم سفارش ثبت شد یا نه."""
    sid = db.get_setting("smm_service_id", "")
    ok, js, err = await call("add", service=sid, link=link, quantity=int(quantity))
    if ok and isinstance(js, dict) and js.get("order"):
        return True, str(js["order"]), None, True
    if err:
        return False, None, err, True
    return False, None, "پاسخ نامعلوم از پنل", False


async def statuses(order_ids):
    """{order_id: {"status","remains","start_count","charge"}} برای حداکثر ۱۰۰ سفارش."""
    ids = [str(x) for x in order_ids][:100]
    if not ids:
        return {}
    ok, js, err = await call("status", orders=",".join(ids))
    if ok and isinstance(js, dict):
        return {k: v for k, v in js.items() if isinstance(v, dict)}
    out = {}
    for i in ids:                                  # بعضی پنل‌ها orders= را نمی‌شناسند
        ok, js, err = await call("status", order=i)
        if ok and isinstance(js, dict):
            out[i] = js
    return out


async def balance():
    ok, js, err = await call("balance", timeout=20)
    if ok and isinstance(js, dict):
        return True, f"{js.get('balance', '?')} {js.get('currency', '')}".strip()
    return False, err or "پاسخی نیامد"


async def telegram_member_services(limit=12):
    """سرویس‌های عضو تلگرام را (ارزان‌ترین اول) برمی‌گرداند تا مالک شمارهٔ سرویس را انتخاب کند."""
    ok, js, err = await call("services", timeout=40)
    if not ok or not isinstance(js, list):
        return False, err or "فهرست سرویس‌ها خوانده نشد"
    out = []
    for s in js:
        text = f"{s.get('category', '')} {s.get('name', '')}".lower()
        if "telegram" in text and ("member" in text or "subscriber" in text) and "view" not in text and "reaction" not in text:
            try:
                out.append((float(s.get("rate", 0)), s))
            except (TypeError, ValueError):
                pass
    out.sort(key=lambda x: x[0])
    return True, [s for _, s in out[:limit]]


def norm(status):
    return str(status or "").strip().lower().replace("_", " ")


DONE = {"completed"}
PARTIAL = {"partial"}
DEAD = {"canceled", "cancelled", "refunded", "fail", "failed", "error"}
