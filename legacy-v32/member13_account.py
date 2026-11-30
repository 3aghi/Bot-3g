"""اکانت تلگرامِ ربات ممبرگیر (Telethon).

مالک ربات یک اکانت وارد می‌کند (شماره ← کد ← رمز دومرحله‌ای در صورت وجود). این اکانت دو کار می‌کند که خودِ ربات نمی‌تواند:
  ۱) روی پست کانال می‌بیند «چه کسی» استارز داده (فهرست برترین دونیت‌کننده‌ها) تا پاداش به همان نفر برسد.
  ۲) گیفت‌ها (NFT / معمولی) و لول تلگرامی یک کاربر را می‌خواند (وقتی Bot API این اطلاعات را نداد).
نشستِ اکانت (StringSession) در جدول settings همین ربات ذخیره می‌شود و در بکاپ مادر هم می‌آید.
"""
import asyncio
import logging
import os
import time

import member13_db as db

log = logging.getLogger("member.account")

_STATE = {"client": None, "sig": None}
_LOCK = asyncio.Lock()


# ───────────────────────── اعتبارنامه‌ها ─────────────────────────
def api_creds():
    """(api_id, api_hash): اول از تنظیمات ربات (مالک وارد کرده)، بعد از متغیرهای محیطی."""
    aid = db.get_setting("acct_api_id", "") or os.environ.get("API_ID", "")
    ahash = db.get_setting("acct_api_hash", "") or os.environ.get("API_HASH", "")
    try:
        return int(aid), ahash
    except (TypeError, ValueError):
        return 0, ahash


def has_creds():
    a, h = api_creds()
    return bool(a and h)


def connected():
    return bool(db.get_setting("acct_session", ""))


def label():
    return db.get_setting("acct_name", "") or "—"


# ───────────────────────── ورود ─────────────────────────
async def begin_login(api_id, api_hash, phone):
    """کد ورود را می‌فرستد. خروجی: (client, phone_code_hash). خطا را پرتاب می‌کند."""
    from telethon import TelegramClient
    from telethon.sessions import StringSession
    _STATE["login_ts"] = time.time()
    client = TelegramClient(StringSession(), int(api_id), api_hash)
    await client.connect()
    try:
        sent = await client.send_code_request(phone)
    except Exception:
        await client.disconnect()
        raise
    return client, sent.phone_code_hash


async def save_login(client, api_id=None, api_hash=None):
    """بعد از ورود موفق: نشست را ذخیره می‌کند و اتصال موقت را می‌بندد."""
    me = await client.get_me()
    session = client.session.save()
    try:
        await client.disconnect()
    except Exception:
        pass
    if api_id:
        db.set_setting("acct_api_id", int(api_id))
        db.set_setting("acct_api_hash", api_hash or "")
    db.set_setting("acct_session", session)
    name = " ".join(x for x in [getattr(me, "first_name", "") or "", getattr(me, "last_name", "") or ""] if x).strip()
    uname = getattr(me, "username", "") or ""
    db.set_setting("acct_name", f"{name} (@{uname})" if uname else (name or str(me.id)))
    await drop()
    return me


async def logout():
    """اکانت را از ربات جدا می‌کند (نشست دور ریخته می‌شود؛ از خود تلگرام هم خارج می‌شود تا نشست باز نماند)."""
    cl = await get_client()
    if cl:
        try:
            await cl.log_out()
        except Exception as e:
            log.info("logout failed: %s", e)
    db.set_setting("acct_session", "")
    db.set_setting("acct_name", "")
    await drop()


async def drop():
    cl = _STATE.get("client")
    _STATE.update(client=None, sig=None)
    if cl:
        try:
            await cl.disconnect()
        except Exception:
            pass


IDLE_SECONDS = 30          # بعد از این مدت بی‌استفاده بودن، اتصال Telethon بسته می‌شود (رم/اتصال آزاد)؛ دفعهٔ بعد خودکار وصل می‌شود
_REAP = {"h": None}


def _touch():
    """هر استفاده، تایمرِ «بی‌کاری» را عقب می‌اندازد. بدون حلقهٔ پس‌زمینه: فقط یک call_later."""
    _STATE["last"] = time.time()
    if _REAP["h"] is None:
        try:
            _REAP["h"] = asyncio.get_running_loop().call_later(IDLE_SECONDS + 5, _reap)
        except RuntimeError:
            pass


def _reap():
    _REAP["h"] = None
    if _STATE.get("client") is None:
        return
    left = IDLE_SECONDS - (time.time() - _STATE.get("last", 0))
    if left > 0:
        _REAP["h"] = asyncio.get_running_loop().call_later(left + 2, _reap)
        return

    async def _go():
        async with _LOCK:
            if time.time() - _STATE.get("last", 0) >= IDLE_SECONDS:
                await drop()
                _unload_telethon()
    asyncio.get_running_loop().create_task(_go())


def _unload_telethon():
    """بعد از بیکاری، خود کتابخانهٔ Telethon هم از رم بیرون می‌رود (چند ده مگابایت)؛ دفعهٔ بعد خودکار دوباره بارگذاری می‌شود.
    وسط ورود اکانت (۱۵ دقیقهٔ اخیر) انجام نمی‌شود تا کلاس‌های خطا یکی بمانند."""
    import gc
    import sys
    if time.time() - _STATE.get("login_ts", 0) > 900:
        for name in [n for n in sys.modules if n == "telethon" or n.startswith("telethon.") or n == "cryptg"]:
            sys.modules.pop(name, None)
    gc.collect()
    try:
        import ctypes
        ctypes.CDLL("libc.so.6").malloc_trim(0)
    except Exception:
        pass


async def get_client():
    """کلاینت وصل و واردشده، یا None اگر اکانتی نیست/نشست باطل شده."""
    _touch()
    session = db.get_setting("acct_session", "")
    api_id, api_hash = api_creds()
    if not session or not api_id or not api_hash:
        return None
    async with _LOCK:
        cl = _STATE.get("client")
        if cl is not None and _STATE.get("sig") == session:
            try:
                if cl.is_connected():
                    return cl
                await cl.connect()
                return cl
            except Exception:
                await drop()
        try:
            from telethon import TelegramClient
            from telethon.sessions import StringSession
            cl = TelegramClient(StringSession(session), api_id, api_hash)
            await cl.connect()
            if not await cl.is_user_authorized():
                await cl.disconnect()
                log.warning("member account session is no longer authorized")
                return None
        except Exception as e:
            log.warning("member account connect failed: %s", e)
            return None
        _STATE.update(client=cl, sig=session)
        return cl


async def status():
    """(ok, text) برای نمایش در پنل مالک."""
    if not connected():
        return False, "اکانتی وصل نیست"
    cl = await get_client()
    if not cl:
        return False, "نشست اکانت باطل شده؛ دوباره وارد کنید"
    return True, label()


# ───────────────────────── چه کسی استارز داده؟ ─────────────────────────
async def _entity(cl, chat_id, username):
    refs = []
    if username:
        refs.append(username if username.startswith("@") else "@" + username)
    try:
        refs.append(int(chat_id))
    except (TypeError, ValueError):
        pass
    last = None
    for r in refs:
        try:
            return await cl.get_input_entity(r)
        except Exception as e:      # noqa: PERF203
            last = e
    raise last or ValueError("chat not found")


async def paid_reactors_local(chat_id, username, message_id, timeout=25):
    """فهرست دونیت‌کننده‌های استارز یک پست.

    خروجی: None (اکانت نیست/خواندن نشد) یا
      {"total": مجموع ⭐ پست, "users": {user_id: تعداد ⭐}, "anonymous": تعداد دونیت‌کنندهٔ ناشناس}
    فقط دونیت‌کننده‌هایی که «نام‌شان مخفی نیست» و در فهرست برترین‌ها هستند دیده می‌شوند.
    """
    cl = await get_client()
    if not cl:
        return None
    try:
        ent = await asyncio.wait_for(_entity(cl, chat_id, username), timeout)
        msg = await asyncio.wait_for(cl.get_messages(ent, ids=int(message_id)), timeout)
    except Exception as e:
        log.info("paid_reactors read failed: %s", e)
        return None
    if msg is None or getattr(msg, "empty", False):
        return None
    out = {"total": 0, "users": {}, "anonymous": 0}
    rr = getattr(msg, "reactions", None)
    if rr is None:
        return out
    try:
        from telethon.tl.types import ReactionPaid
    except Exception:       # نسخهٔ قدیمی Telethon
        ReactionPaid = ()
    for r in (getattr(rr, "results", None) or []):
        if ReactionPaid and isinstance(getattr(r, "reaction", None), ReactionPaid):
            out["total"] = int(getattr(r, "count", 0) or 0)
    for t in (getattr(rr, "top_reactors", None) or []):
        cnt = int(getattr(t, "count", 0) or 0)
        peer = getattr(t, "peer_id", None)
        uid = getattr(peer, "user_id", None) if peer is not None else None
        if getattr(t, "anonymous", False) or uid is None:
            out["anonymous"] += cnt
            continue
        out["users"][int(uid)] = out["users"].get(int(uid), 0) + cnt
    return out


# ───────────────────────── گیفت و لول کاربر ─────────────────────────
async def user_traits_local(uid, username=""):
    """{'nft': int|None, 'gift': int|None, 'level': int|None} با اکانت، یا None اگر کاربر پیدا نشد.
    کاربر باید یوزرنیم داشته باشد یا اکانت قبلاً او را دیده باشد؛ گیفت‌های مخفی‌شده دیده نمی‌شوند."""
    cl = await get_client()
    if not cl:
        return None
    ent = None
    for ref in ([("@" + username.lstrip("@"))] if username else []) + [int(uid)]:
        try:
            ent = await asyncio.wait_for(cl.get_input_entity(ref), 15)
            break
        except Exception:       # noqa: PERF203
            continue
    if ent is None:
        return None
    out = {"nft": None, "gift": None, "level": None}
    try:
        from telethon.tl.functions.users import GetFullUserRequest
        full = await asyncio.wait_for(cl(GetFullUserRequest(ent)), 20)
        fu = full.full_user
        sr = getattr(fu, "stars_rating", None)
        if sr is not None and getattr(sr, "level", None) is not None:
            out["level"] = int(sr.level)
        sg = getattr(fu, "stargifts_count", None)
        if sg is not None:
            out["gift"] = int(sg)
    except Exception as e:
        log.info("full user failed: %s", e)
    try:
        from telethon.tl.functions.payments import GetSavedStarGiftsRequest
        nft, total, offset = 0, 0, ""
        for _ in range(5):                      # حداکثر ۵۰۰ گیفت
            res = await asyncio.wait_for(cl(GetSavedStarGiftsRequest(peer=ent, offset=offset, limit=100)), 20)
            total = max(total, int(getattr(res, "count", 0) or 0))
            for g in (getattr(res, "gifts", None) or []):
                if type(getattr(g, "gift", None)).__name__ == "StarGiftUnique":
                    nft += 1
            offset = getattr(res, "next_offset", None)
            if not offset:
                break
        out["nft"] = nft
        out["gift"] = max(total, out["gift"] or 0)
    except Exception as e:
        log.info("saved gifts failed: %s", e)
    if all(v is None for v in out.values()):
        return None
    return out


# ───────────────────────── اجرای کم‌رم: هر کار Telethon در پروسهٔ کوتاه‌عمر ─────────────────────────
WORKER_ON = os.environ.get("ACCT_WORKER", "1") != "0"
_WORKER_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "member13_acct_worker.py")
_WLOCK = asyncio.Lock()


async def _run_worker(op, args, timeout):
    """(ok, result). ok=False یعنی خود کارگر اجرا نشد (فایل نیست/کرش) و باید به روش درون‌پروسه‌ای برگشت."""
    import json
    import sys
    if not WORKER_ON or not os.path.exists(_WORKER_PATH):
        return False, None
    async with _WLOCK:
        await drop()          # اتصال درون‌پروسه‌ای (ورود/وضعیت) با همین نشست هم‌زمان نماند
        try:
            p = await asyncio.create_subprocess_exec(
                sys.executable, "-u", _WORKER_PATH,
                stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.DEVNULL,
                cwd=os.path.dirname(_WORKER_PATH))
            out, _ = await asyncio.wait_for(p.communicate(json.dumps({"op": op, "args": args}).encode()), timeout)
        except asyncio.TimeoutError:
            try:
                p.kill()
            except Exception:
                pass
            log.info("account worker timeout (%s)", op)
            return True, None
        except Exception as e:
            log.info("account worker failed to start: %s", e)
            return False, None
    text = out.decode("utf-8", "replace")
    if "@@RESULT@@" not in text:
        return False, None
    try:
        return True, json.loads(text.rsplit("@@RESULT@@", 1)[1].strip())
    except ValueError:
        return False, None


async def paid_reactors(chat_id, username, message_id, timeout=25):
    ok, res = await _run_worker("paid", [chat_id, username, message_id, timeout], timeout + 40)
    if ok:
        if res and isinstance(res.get("users"), dict):
            res["users"] = {int(k): v for k, v in res["users"].items()}
        return res
    return await paid_reactors_local(chat_id, username, message_id, timeout)


async def user_traits(uid, username=""):
    ok, res = await _run_worker("traits", [uid, username], 90)
    if ok:
        return res
    return await user_traits_local(uid, username)
