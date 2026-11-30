"""منطق مشترک Member Getter 13 (PTB): بررسی ادمین بودن ربات، شرایط ورود، کارت آگهی، بستن آگهی و حالت گفتگو (FSM سبک)."""
import asyncio
import os
import logging
import re
import time

from telegram import KeyboardButton, ReplyKeyboardMarkup
from telegram.error import BadRequest, RetryAfter

import member13_db as db
import member13_ui as ui
from member13_config import settings

log = logging.getLogger("member")

MEMBER_STATUSES = {"member", "administrator", "creator", "restricted"}
_ME = {}
_PENDING = {}
_MINI_SHOWN = {}
_BG = set()                  # مرجع Taskهای پس‌زمینه (جلوی حذف زودهنگام توسط GC و تکرار Task)


def spawn(coro):
    """یک Task پس‌زمینه می‌سازد و مرجعش را نگه می‌دارد."""
    t = asyncio.create_task(coro)
    _BG.add(t)
    t.add_done_callback(_BG.discard)
    return t


def retry_secs(e, cap=30):
    """مدت انتظار RetryAfter (در PTB ممکن است int یا timedelta باشد)."""
    v = getattr(e, "retry_after", 1)
    v = v.total_seconds() if hasattr(v, "total_seconds") else v
    return min(float(v or 1), cap)


# ───────────────────────── حالت گفتگو (جایگزین FSM؛ فقط در RAM، با انقضا) ─────────────────────────
_FSM = {}
FSM_TTL = 2 * 3600


def fsm_state(uid):
    r = _FSM.get(int(uid))
    return r["s"] if r else None


def fsm_data(uid):
    r = _FSM.get(int(uid))
    return r["d"] if r else {}


def fsm_set(uid, state, **data):
    r = _FSM.setdefault(int(uid), {"s": None, "d": {}, "t": 0})
    r["s"] = state
    r["d"].update(data)
    r["t"] = time.time()


def fsm_update(uid, **data):
    r = _FSM.setdefault(int(uid), {"s": None, "d": {}, "t": 0})
    r["d"].update(data)
    r["t"] = time.time()


def fsm_clear(uid):
    _FSM.pop(int(uid), None)


def fsm_purge():
    now_ = time.time()
    for k in [k for k, v in _FSM.items() if now_ - v["t"] > FSM_TTL]:
        _FSM.pop(k, None)


async def me(bot):
    if "me" not in _ME:
        _ME["me"] = await bot.get_me()
    return _ME["me"]


async def bot_username(bot):
    return (await me(bot)).username or ""


def is_admin(uid):
    return int(uid) == settings.OWNER_ID or db.is_admin(uid)


def ui_icon(text):
    from member13_ui import icon_fix
    return icon_fix(text)


# ───────────────────────── ویرایش امن پیام ─────────────────────────
async def edit(q, text, markup=None):
    """پیام پنل را ویرایش می‌کند؛ اگر نشد پیام جدید می‌فرستد. خطای «تغییری نکرده» نادیده گرفته می‌شود. q = CallbackQuery."""
    msg = q.message
    if msg is None:
        return
    text = ui_icon(text)
    try:
        await q.edit_message_text(text, reply_markup=markup)
    except BadRequest as e:
        if "not modified" in str(e).lower():
            return
        await q.get_bot().send_message(msg.chat.id, text, reply_markup=markup)
    except RetryAfter as e:
        await asyncio.sleep(retry_secs(e))
        try:
            await q.edit_message_text(text, reply_markup=markup)
        except Exception:
            pass


async def reply(q, text, reply_markup=None, **kw):
    """ارسال پیام جدید در همان چتِ دکمه (پیام جدید، بدون نقل‌قول). q = CallbackQuery."""
    msg = q.message
    if msg is None:
        return None
    return await q.get_bot().send_message(msg.chat.id, text, reply_markup=reply_markup, **kw)


# شناسهٔ افکت‌های رسمی پیام Bot API 7.4+ (فقط چت خصوصی): 🎉 کانفتی
FX_CONFETTI = "5046509860389126442"


async def send_fx(bot, chat_id, text, reply_markup=None, effect=FX_CONFETTI, **kw):
    """ارسال پیام با افکت انیمیشنی تلگرام (message_effect_id). اگر خاموش بود، یا تلگرام نپذیرفت، همان پیام بدون افکت می‌رود."""
    if effect and db.get_setting("fx_enabled", "1") != "0":
        try:
            return await bot.send_message(chat_id, ui_icon(text), reply_markup=reply_markup, message_effect_id=effect, **kw)
        except BadRequest:
            pass
        except TypeError:
            kw.setdefault("api_kwargs", {})["message_effect_id"] = effect
            try:
                return await bot.send_message(chat_id, ui_icon(text), reply_markup=reply_markup, **kw)
            except BadRequest:
                kw.pop("api_kwargs", None)
    return await bot.send_message(chat_id, ui_icon(text), reply_markup=reply_markup, **kw)


async def ans(m, text, reply_markup=None, **kw):
    """پاسخ به یک پیام متنی کاربر به‌صورت پیام جدید (بدون نقل‌قول). m = Message."""
    return await m.get_bot().send_message(m.chat_id, text, reply_markup=reply_markup, **kw)


# ───────────────────────── مقصد (کانال/گروه) ─────────────────────────
def parse_ref(text):
    s = (text or "").strip()
    if s.startswith("@") and len(s) > 1:
        return "ref", s
    if re.fullmatch(r"-?\d{5,}", s):
        return "ref", s
    s2 = re.sub(r"^https?://", "", s, flags=re.I)
    if s2.lower().startswith(("t.me/", "telegram.me/")):
        tail = s2.split("/", 1)[1].split("?", 1)[0].strip("/")
        if tail.startswith("+") or tail.startswith("joinchat"):
            return "invite", s
        if tail and "/" not in tail and not tail.startswith("c"):
            return "ref", "@" + tail
        if tail.startswith("c/"):
            parts = tail.split("/")
            if len(parts) > 1 and parts[1].isdigit():
                return "ref", "-100" + parts[1]
    return "unknown", s


def chat_info(ch):
    typ = "channel" if ch.type == "channel" else "group"
    return {"id": str(ch.id), "title": ch.title or (("@" + ch.username) if ch.username else str(ch.id)),
            "username": ("@" + ch.username) if ch.username else "", "type": typ, "raw_type": ch.type}


async def resolve_target(bot, m):
    """از پیام (فوروارد/متن) مقصد را پیدا می‌کند. (info, error)"""
    origin = getattr(m, "forward_origin", None)
    ch = (getattr(origin, "chat", None) or getattr(origin, "sender_chat", None)) if origin else None
    if ch is not None:
        return chat_info(ch), None
    kind, val = parse_ref(m.text or "")
    if kind == "invite":
        return None, ("لینک خصوصی (+...) آیدی چت را نمی‌دهد. یک پیام از آن کانال/گروه را اینجا فوروارد کنید "
                      "یا آیدی عددی‌اش را بفرستید.")
    if kind != "ref":
        return None, "ورودی نامعتبر است. @username، لینک عمومی، آیدی عددی یا یک پیام فورواردشده بفرستید."
    try:
        ch = await bot.get_chat(val)
    except Exception:
        return None, "چتی با این مشخصات پیدا نشد. اگر خصوصی است، ربات را ادمین کنید و یک پیام از آن فوروارد کنید."
    if ch.type not in {"channel", "supergroup", "group"}:
        return None, "فقط کانال یا گروه قابل قبول است."
    return chat_info(ch), None


async def bot_admin_state(bot, chat_id):
    """(ok, reason) — آیا ربات در این چت ادمین با دسترسی دعوت است؟"""
    try:
        m = await bot.get_chat_member(chat_id, (await me(bot)).id)
    except Exception:
        return False, "ربات در این چت عضو نیست."
    if m.status == "creator":
        return True, ""
    if m.status != "administrator":
        return False, "ربات فقط عضو است و ادمین نیست." if m.status in MEMBER_STATUSES else "ربات در این چت نیست."
    if getattr(m, "can_invite_users", True) is False:
        return False, "ربات ادمین است اما دسترسی «دعوت کاربران» ندارد."
    return True, ""


async def user_is_chat_admin(bot, chat_id, uid):
    try:
        m = await bot.get_chat_member(chat_id, uid)
    except Exception:
        return False
    return m.status in {"creator", "administrator"}


async def is_joined(bot, chat_id, uid):
    """True/False؛ اگر استعلام ممکن نبود None."""
    try:
        m = await bot.get_chat_member(chat_id, uid)
    except BadRequest as e:
        t = str(e).lower()
        if "participant_id_invalid" in t or "user not found" in t:
            return False
        return None
    except Exception:
        return None
    return m.status in MEMBER_STATUSES and not (m.status == "restricted" and getattr(m, "is_member", True) is False)


# ───────────────────────── جوین اجباری همگانی (از ربات مادر؛ قابل خاموش شدن توسط مالک این ربات نیست) ─────────────────────────
_GJ = {}            # uid -> (ts, [missing channels])
_HTTP = {"s": None}


def _http():
    """یک نشست aiohttp مشترک (به‌جای ساخت/بستن نشست در هر بررسی؛ رم و اتصال کمتر)."""
    import aiohttp
    s = _HTTP["s"]
    if s is None or s.closed:
        s = _HTTP["s"] = aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=4), connector=aiohttp.TCPConnector(limit=4))
    return s


async def global_missing(uid):
    """کانال‌های جوین اجباری همگانی که کاربر هنوز عضو نیست. اگر مادر در دسترس نباشد، کاربر مسدود نمی‌شود."""
    url, secret = os.getenv("GJ_URL"), os.getenv("GJ_SECRET")
    if not url or not secret:
        return []
    hit = _GJ.get(uid)
    if hit and time.time() - hit[0] < 6:
        return hit[1]
    try:
        async with _http().get(f"{url}/gj/check", params={"uid": str(uid), "bot": os.getenv("MEMBER_FACTORY_BOT_ID", "")}, headers={"X-GJ": secret}) as r:
            data = await r.json()
            status = r.status
        miss = list(data.get("missing") or []) if status == 200 else []
    except Exception:
        return []
    if len(_GJ) > 2000:                               # کش کوچک و کران‌دار: ورودی‌های قدیمی‌تر از ۱ دقیقه حذف می‌شوند
        now_ = time.time()
        for k in [k for k, v in _GJ.items() if now_ - v[0] > 60]:
            _GJ.pop(k, None)
        if len(_GJ) > 2000:
            _GJ.clear()
    _GJ[uid] = (time.time(), miss)
    return miss


# ───────────────────────── شرایط ورود ─────────────────────────
async def missing_gates(bot, uid):
    if is_admin(uid):
        return []
    miss = []
    if await global_missing(uid):
        miss.append("join")
    if db.flag("join_required_enabled"):
        for ch in db.required_channels():
            if ch["chat_id"] and await is_joined(bot, ch["chat_id"], uid) is False:
                miss.append("join")
                break
    u = db.user(uid)
    if not u:
        return ["join"] if miss else []
    if db.flag("captcha_enabled") and not u["captcha_verified"]:
        miss.append("captcha")
    if db.flag("phone_enabled") and not u["phone_verified"]:
        miss.append("phone")
    if db.flag("miniapp_enabled") and not u["gate_verified"] and db.get_setting("miniapp_url", settings.WEBAPP_URL):
        miss.append("miniapp")
    return miss


async def gate_prompt(bot, uid, miss):
    rows = []
    lines = []
    if "join" in miss:
        lines.append("🟢 عضویت در کانال‌های زیر")
        for ch in await global_missing(uid):
            if ch.get("url"):
                rows.append([ui.b("🟢 عضویت در " + (ch.get("title") or "کانال"), url=ch["url"], style="success")])
        for ch in (db.required_channels() if db.flag("join_required_enabled") else []):
            url = ch["invite_link"] or (("https://t.me/" + ch["username"][1:]) if ch["username"] else "")
            if url:
                rows.append([ui.b("🟢 عضویت در " + (ch["title"] or "کانال"), url=url, style="success")])
    if "captcha" in miss:
        lines.append("🧩 حل کپچا")
        rows.append([ui.b("🧩 حل کپچا", "gate:captcha", "primary")])
    if "phone" in miss:
        lines.append("📱 تأیید شماره")
        rows.append([ui.b("📱 تأیید شماره", "gate:phone", "primary")])
    if "miniapp" in miss:
        lines.append("🔵 فعال‌سازی مینی‌اپ (لینک را باز کنید، بعد «باز کردم» را بزنید)")
        url = db.get_setting("miniapp_url", settings.WEBAPP_URL)
        if len(_MINI_SHOWN) > 2000:      # کش کران‌دار: ورودی‌های قدیمی حذف می‌شوند
            for k, _t in sorted(_MINI_SHOWN.items(), key=lambda kv: kv[1])[:1000]:
                _MINI_SHOWN.pop(k, None)
        _MINI_SHOWN[uid] = time.time()
        rows.append([ui.b("🔵 باز کردن مینی‌اپ", url=url, style="primary"), ui.b("✅ باز کردم", "gate:miniapp", "success")])
    rows.append([ui.b("🔄 بررسی مجدد", "gate:check", "success")])
    text = ui.panel("🔒 فعال‌سازی حساب", "برای استفاده از ربات این موارد را کامل کنید:",
                    *[f"• {l}" for l in lines], hint="بعد از انجام، «بررسی مجدد» را بزنید.")
    return text, ui.kb(*rows)


def contact_keyboard():
    return ReplyKeyboardMarkup([[KeyboardButton("📱 ارسال شماره من", request_contact=True)]],
                               resize_keyboard=True, one_time_keyboard=True)


def miniapp_pass_ok(uid, min_wait=4):
    """لینک مینی‌اپ را نمی‌توان از تلگرام چک کرد؛ فقط مطمئن می‌شویم کاربر چند ثانیه بعد از دیدن دکمه برگشته باشد."""
    t = _MINI_SHOWN.get(uid)
    return t is not None and time.time() - t >= min_wait


def mention(uid, name=""):
    """نام قابل‌لمس (باز کردن پروفایل کاربر)."""
    import html as _h
    u = db.user(uid)
    nm = (name or (u["first_name"] if u else "") or (("@" + u["username"]) if u and u["username"] else "") or str(uid)).strip()
    return f'<a href="tg://user?id={int(uid)}">{_h.escape(nm)}</a>'


async def settle_referral(bot, uid):
    """بعد از کامل شدن شرایط، پاداش دعوت را (فقط یک‌بار) به دعوت‌کننده می‌دهد."""
    if await missing_gates(bot, uid):
        return
    r = db.pay_referral(uid)
    if r and r[1] > 0:
        info = r[2] if len(r) > 2 else {}
        lines = [f"🎉 دوستتان {mention(uid)} فعال شد و <b>{ui.money(r[1])}🦄</b> به موجودی شما اضافه شد."]
        if info.get("premium_bonus", 0) > 0:
            lines.append(f"⭐ دوستتان کاربر پرمیوم تلگرام است؛ <b>{ui.money(info['premium_bonus'])}🦄</b> بونوس پرمیوم هم گرفتید.")
        if info.get("level_bonus", 0) > 0:
            lines.append(f"🏅 بونوس سطح: <b>+{ui.money(info['level_bonus'])}🦄</b>")
        try:
            await bot.send_message(r[0], "\n".join(lines))
        except Exception:
            pass
    if r:
        await announce_level(bot, r[0])        # دعوت جزو شرط سطح‌هاست
        if db.flag("ref_traits_enabled") and db.ref_rules():
            spawn(settle_traits(bot, uid))      # بررسی گیفت/لول دوست (کند است؛ پس بی‌صدا در پس‌زمینه)


async def announce_level(bot, uid):
    """سطح کاربر را دوباره می‌سنجد و اگر بالا رفته بود هدیه را می‌دهد و خبرش می‌کند. نتیجهٔ refresh_level را برمی‌گرداند."""
    try:
        res = db.refresh_level(uid)
    except Exception:
        log.exception("level refresh failed uid=%s", uid)
        return None
    if res["new"]:
        total = sum(g for _, g in res["new"])
        lv = res["level"]
        lines = [f"🏅 تبریک! به <b>سطح {lv}</b> رسیدید."]
        if total > 0:
            lines.append(f"🎁 هدیهٔ سطح: <b>{ui.money(total)}🦄</b> به موجودی شما اضافه شد.")
        pct = db.level_pct_effective(lv)
        if pct > 0:
            lines.append(f"✨ از حالا روی هر یونیِ رایگان <b>{ui.money(pct)}٪</b> بونوس می‌گیرید.")
        try:
            await bot.send_message(uid, ui.panel("🏅 ارتقای سطح", *lines),
                                   reply_markup=ui.kb([ui.b("🏅 سطح من", "lvl:me", "success")], [ui.b("🏠 منو", "home", "danger")]))
        except Exception:
            pass
    return res


async def bot_is_admin(bot, chat_id):
    """ربات در این چت ادمین است؟ (برای دریافت شمارندهٔ استارز لازم است.)"""
    try:
        m = await bot.get_chat_member(chat_id, (await me(bot)).id)
    except Exception:
        return False, "ربات در این کانال عضو نیست."
    if m.status in ("creator", "administrator"):
        return True, ""
    return False, "ربات باید در این کانال «ادمین» باشد تا بتواند استارزِ پست را بشمارد."


# ───────────────────────── کارت آگهی در کانال رسیدها ─────────────────────────
async def post_receipt(bot, oid):
    rc = db.get_setting("receipt_channel_id", "")
    if not rc:
        return False
    o = db.get_order(oid)
    try:
        m = await bot.send_message(rc, ui.order_text(o), reply_markup=ui.order_card_kb(o, await bot_username(bot)))
        db.set_order_card(oid, receipt_chat=rc, receipt_msg=m.message_id)
        return True
    except Exception as e:
        log.warning("receipt post failed for order %s: %s", oid, e)
        return False


async def repost_receipt(bot, oid):
    """انتشار دوبارهٔ آگهی ناتمام در کانال آگهی‌ها: کارت قبلی پاک و کارتِ تازه ارسال می‌شود (تا آگهی بالای کانال بماند)."""
    o = db.get_order(oid)
    if not o or o["status"] != "open" or not o["receipt_msg"]:
        return False
    try:
        await bot.delete_message(o["receipt_chat"], o["receipt_msg"])
    except Exception:
        pass
    return await post_receipt(bot, oid)


async def push_card(bot, oid):
    """متن و دکمه‌های کارت آگهی در کانال را با آخرین وضعیت (مثلاً 3/50) به‌روز می‌کند."""
    o = db.get_order(oid)
    if not o or not o["receipt_msg"]:
        return
    for _ in range(2):
        try:
            await bot.edit_message_text(ui.order_text(o), chat_id=o["receipt_chat"], message_id=o["receipt_msg"],
                                        reply_markup=ui.order_card_kb(o, await bot_username(bot)))
            return
        except RetryAfter as e:
            await asyncio.sleep(retry_secs(e))
        except BadRequest as e:
            if "not modified" not in str(e).lower():
                log.warning("card edit failed for %s: %s", oid, e)
            return
        except Exception as e:
            log.warning("card edit error for %s: %s", oid, e)
            return


def schedule_card(bot, oid, delay=1.5):
    """به‌روزرسانی کارت را تجمیع می‌کند تا با ازدحام کاربران به محدودیت تلگرام نخوریم."""
    if oid in _PENDING:
        return

    async def run():
        try:
            await asyncio.sleep(delay)
        finally:
            _PENDING.pop(oid, None)
        await push_card(bot, oid)

    _PENDING[oid] = spawn(run())


async def revoke_link(bot, o):
    """لینک اختصاصی آگهی را باطل می‌کند تا دیگر قابل استفاده نباشد."""
    if o["invite_link"]:
        try:
            await bot.revoke_chat_invite_link(o["target_chat_id"], o["invite_link"])
        except Exception as e:
            log.info("revoke failed for order %s: %s", o["id"], e)


async def finish_order(bot, oid, notify=True, extra=""):
    """بعد از بسته شدن آگهی (تکمیل/لغو): لینک حذف، کارت نهایی، اطلاع به خریدار."""
    o = db.get_order(oid)
    if not o:
        return
    await revoke_link(bot, o)
    await push_card(bot, oid)
    if notify:
        if o["status"] == "done":
            msg = f"✅ آگهی <b>#{oid}</b> برای «{ui.esc(o['target_title'])}» کامل شد ({o['quantity']}/{o['quantity']}) و لینکش غیرفعال شد."
        else:
            msg = f"⛔ آگهی <b>#{oid}</b> برای «{ui.esc(o['target_title'])}» بسته شد." + (f"\n{extra}" if extra else "")
        try:
            await bot.send_message(o["buyer_id"], msg)
        except Exception:
            pass


async def cancel_order(bot, oid, reason, notify_extra="", refund_allowed=True):
    r = db.close_order(oid, "cancelled", reason, refund_allowed)
    if r is None:
        return None
    refund = r["refund"]
    note = (f"💸 {ui.money(refund)}🦄 به موجودی شما برگشت." if refund > 0 else "")
    if r.get("burned", 0) > 0:
        note += f"🔥 {ui.money(r['burned'])}🦄 باقی‌مانده طبق قوانین سوخت و برنگشت."
    note += (("\n" + notify_extra) if notify_extra else "")
    await finish_order(bot, oid, extra=note.strip())
    return refund


async def block_chat_and_close(bot, chat_id, title=""):
    """چت را بلاک می‌کند و آگهی‌های بازش را لغو (با بازگشت وجه) می‌کند. تعداد آگهی‌های بسته‌شده را می‌دهد."""
    db.block_chat(chat_id, title)
    n = 0
    for o in db.open_orders_of_chat(chat_id):
        if await cancel_order(bot, o["id"], "chat_blocked", "این کانال/گروه توسط مدیریت مسدود شد.") is not None:
            n += 1
    for a in db.star_ads_of_chat(chat_id):
        await settle_star_ad(bot, a["id"])
        if await cancel_star_ad(bot, a["id"], "chat_blocked", "این کانال توسط مدیریت مسدود شد.") is not None:
            n += 1
    return n


async def close_orders_for_chat(bot, chat_id, why):
    for o in db.open_orders_of_chat(chat_id):
        await cancel_order(bot, o["id"], "bot_lost", why)
    for a in db.star_ads_of_chat(chat_id):
        await settle_star_ad(bot, a["id"])
        await cancel_star_ad(bot, a["id"], "bot_lost", why)


# ───────────────────────── حذف خودکار آگهی‌های منقضی ─────────────────────────
def cancel_notice():
    """سیاست لغوِ آگهی توسط خود کاربر (قابل تنظیم در پنل مالک). حذف خودکار وجود ندارد."""
    if db.flag("user_cancel_refund"):
        return "💸 اگر خودتان آگهی را لغو کنید، یونیِ باقی‌ماندهٔ آگهی به موجودی‌تان برمی‌گردد."
    return "🔥 اگر خودتان آگهی را لغو کنید، یونیِ باقی‌مانده <b>برنمی‌گردد</b>."


def cancel_refund_ok(actor_id, owner_id):
    """لغو توسط خود صاحب آگهی تابع تنظیم مالک است؛ لغو توسط مدیر/سیستم همیشه بازگشت وجه دارد."""
    return True if int(actor_id) != int(owner_id) else bool(db.flag("user_cancel_refund"))


# ───────── سفارش ری‌اکشن: تشخیص لینک پست (تابع خالص، بدون وابستگی) ─────────
def reaction_target(raw):
    """Return (chat, message_id) for supported Telegram post links, else None."""
    raw=(raw or '').strip()
    m=re.fullmatch(r'https?://(?:www\.)?(?:t\.me|telegram\.me)/([A-Za-z0-9_]+)/([0-9]+)(?:\?.*)?',raw)
    if m and m.group(1) not in ('c','s'):
        return '@'+m.group(1),int(m.group(2))
    m=re.fullmatch(r'https?://(?:www\.)?(?:t\.me|telegram\.me)/c/([0-9]+)/([0-9]+)(?:\?.*)?',raw)
    if m:
        return '-100'+m.group(1),int(m.group(2))
    return None


# ───────────────────────── آگهی دونیت استارز ─────────────────────────
def star_card_text(a):
    done = int(a["claimed"])
    link = a["link"] or ""
    status = {"open": "🟢 <b>فعال</b>", "done": "✅ <b>تکمیل شد</b>", "cancelled": "⛔ <b>بسته شد</b>"}.get(a["status"], a["status"])
    lines = [f"📣 کانال: <b>{ui.esc(a['chat_title'])}</b>",
             f"⭐ استارز موردنیاز: <b>{done}/{a['stars']}</b>", ui.bar(done, a["stars"]),
             f"🦄 پاداش هر ⭐: <b>{ui.money(a['reward'])}🦄</b>"]
    if a["description"]:
        lines.append(f"📝 {ui.esc(a['description'])}")
    lines.append(status)
    return ui.panel(f"⭐ آگهی دونیت استارز #{a['id']}", *lines)


def star_card_kb(a):
    if a["status"] != "open":
        return None
    rows = []
    if a["link"]:
        rows.append(ui.b("🔗 رفتن به پست", url=a["link"], style="primary"))
    rows.append(ui.b("✅ بررسی دونیت", f"star:chk:{a['id']}", "success"))
    return ui.kb(rows)


async def post_star_receipt(bot, aid):
    rc = db.get_setting("receipt_channel_id", "")
    if not rc:
        return False
    a = db.star_ad(aid)
    try:
        m = await bot.send_message(rc, star_card_text(a),
                                   reply_markup=star_card_kb(a))
        db.star_ad_set_receipt(aid, rc, m.message_id)
        return True
    except Exception as e:
        log.warning("star receipt post failed for %s: %s", aid, e)
        return False


async def push_star_card(bot, aid):
    a = db.star_ad(aid)
    if not a or not a["receipt_msg"]:
        return
    try:
        markup = star_card_kb(a)
        await bot.edit_message_text(star_card_text(a), chat_id=a["receipt_chat"], message_id=a["receipt_msg"],
                                    reply_markup=markup)
    except Exception as e:
        if "not modified" not in str(e).lower():
            log.info("star card edit failed for %s: %s", aid, e)


async def notify_star_results(bot, aid, res):
    """به کسانی که پاداش گرفتند یا مهلتشان تمام شد خبر می‌دهد؛ اگر آگهی تمام شد به صاحبش هم."""
    a = db.star_ad(aid)
    title = ui.esc(a["chat_title"]) if a else ""
    for p in res.get("paid", []):
        try:
            extra = f" (+{ui.money(p['bonus'])}🦄 بونوس سطح)" if p.get("bonus", 0) > 0 else ""
            await bot.send_message(p["user_id"], ui.panel("✅ پاداش دونیت", f"⭐ {p['stars']} استارز برای «{title}» تأیید شد.",
                                                       f"🦄 <b>+{ui.money(p['amount'])}🦄</b>{extra}"),
                                   reply_markup=ui.back("home", "🏠 منو"))
        except Exception:
            pass
        await announce_level(bot, p["user_id"])
    for e in res.get("expired", []):
        try:
            await bot.send_message(e["user_id"], ui.panel("⌛ مهلت تمام شد", f"دونیتی برای آگهی «{title}» دیده نشد.",
                                                       hint="اگر دونیت کرده‌اید، چند دقیقه صبر کنید (تلگرام تعداد استارز را با تأخیر می‌فرستد) و دوباره از «آگهی‌های استارز» ثبت‌نام کنید."),
                                   reply_markup=ui.back("home", "🏠 منو"))
        except Exception:
            pass
    if res.get("paid"):
        if res.get("done") and a:
            try:
                await bot.send_message(a["owner_id"], f"✅ آگهی استارز <b>#{aid}</b> برای «{title}» کامل شد ({a['stars']}/{a['stars']}).")
            except Exception:
                pass
        await push_star_card(bot, aid)


async def settle_star_ad(bot, aid):
    res = db.star_settle(aid)
    if res["paid"] or res["expired"]:
        await notify_star_results(bot, aid, res)
    return res


async def finish_star_ad(bot, aid, note=""):
    """بعد از بسته‌شدن آگهی: کارت را به‌روز و صاحبش را مطلع می‌کند."""
    a = db.star_ad(aid)
    if not a:
        return
    await push_star_card(bot, aid)
    if note:
        try:
            await bot.send_message(a["owner_id"], note)
        except Exception:
            pass


async def cancel_star_ad(bot, aid, reason, extra="", refund_allowed=True):
    r = db.star_close(aid, "cancelled", reason, refund_allowed)
    if r is None:
        return None
    a = r["ad"]
    note = f"⛔ آگهی استارز <b>#{aid}</b> برای «{ui.esc(a['chat_title'])}» بسته شد."
    if r["refund"] > 0:
        note += f"\n💸 {ui.money(r['refund'])}🦄 به موجودی شما برگشت."
    if r["burned"] > 0:
        note += f"\n🔥 {ui.money(r['burned'])}🦄 باقی‌مانده طبق قوانین سوخت و برنگشت."
    if extra:
        note += "\n" + extra
    await finish_star_ad(bot, aid, note)
    return r["refund"]


# ───────────────────────── دونیت استارز با اکانت ─────────────────────────
async def star_check_by_account(a, uid):
    """با اکانت وصل‌شده می‌بیند این کاربر روی پست استارز داده یا نه و (یک‌بار) پاداش می‌دهد.
    خروجی: dict(code=paid|none|already|closed|own|retry|noacct, ...)"""
    import member13_account as acct
    if not acct.connected():
        return {"code": "noacct"}
    probe = await acct.paid_reactors(a["chat_id"], a["chat_username"], a["message_id"], timeout=20)
    if probe is None:
        return {"code": "retry"}
    return db.star_check_pay(a["id"], uid, int(probe["users"].get(int(uid), 0)))


async def notify_star_owner_progress(bot, aid):
    a = db.star_ad(aid)
    if not a:
        return
    if a["status"] == "done":
        try:
            await bot.send_message(a["owner_id"], f"✅ آگهی استارز <b>#{aid}</b> برای «{ui.esc(a['chat_title'])}» کامل شد ({a['stars']}/{a['stars']}).")
        except Exception:
            pass
    await push_star_card(bot, aid)


# ───────────────────────── پاداش زیرمجموعه بر اساس گیفت/NFT/لول ─────────────────────────
async def bot_traits(bot, uid):
    """گیفت‌ها و لول را از Bot API می‌خواند (اگر نسخهٔ API پشتیبانی کند). مقدارِ نامعلوم = None."""
    out = {"nft": None, "gift": None, "level": None}
    try:
        import aiohttp
        base = f"https://api.telegram.org/bot{bot.token}"
        tmo = aiohttp.ClientTimeout(total=15)
        s = _http()
        async with s.post(f"{base}/getUserGifts", data={"user_id": int(uid), "limit": 100}, timeout=tmo) as r:
            data = await r.json()
        if data.get("ok"):
            res = data.get("result") or {}
            gifts = res.get("gifts") or []
            out["gift"] = int(res.get("total_count", len(gifts)))
            out["nft"] = sum(1 for g in gifts if g.get("type") == "unique")
        async with s.post(f"{base}/getChat", data={"chat_id": int(uid)}, timeout=tmo) as r:
            data = await r.json()
        if data.get("ok"):
            rating = (data.get("result") or {}).get("rating") or {}
            if rating.get("level") is not None:
                out["level"] = int(rating["level"])
    except Exception as e:
        log.info("bot traits failed uid=%s: %s", uid, e)
    return out


async def collect_traits(bot, uid, username=""):
    """اول Bot API، بعد (برای هر چیزِ نامعلوم) اکانت وصل‌شده."""
    import member13_account as acct
    t = await bot_traits(bot, uid)
    need = {r["kind"] for r in db.ref_rules()}
    if any(t.get(k) is None for k in need) and acct.connected():
        t2 = await acct.user_traits(uid, username or "")
        if t2:
            for k, v in t2.items():
                if t.get(k) is None and v is not None:
                    t[k] = v
    return t


async def settle_traits(bot, uid, max_tries=4):
    """گیفت/لول دوست را می‌سنجد و پاداش ویژه را (یک‌بار) به دعوت‌کننده می‌دهد."""
    if not (db.flag("ref_traits_enabled") and db.ref_rules()):
        return
    u = db.user(uid)
    if not u or not u["referred_by"] or u["traits_paid"]:
        return
    t = await collect_traits(bot, uid, u["username"] or "")
    need = {r["kind"] for r in db.ref_rules()}
    unknown = [k for k in need if t.get(k) is None]
    if unknown and db.traits_touch(uid) < max_tries:
        return                                  # بعداً دوباره تلاش می‌شود (حلقهٔ traits_loop)
    r = db.pay_traits(uid, t)
    if not r or r[1] <= 0:
        return
    ref, total, matches, bonus = r
    lines = [f"🎁 دوستتان {mention(uid)} ویژگی‌های ارزشمندی دارد و پاداش ویژه گرفتید:"]
    lines += [f"• {db.RULE_KINDS[rule['kind']]} ({db.rule_range_txt(rule)}): <b>+{ui.money(rw)}🦄</b>" for rule, rw in matches]
    if bonus > 0:
        lines.append(f"🏅 بونوس سطح: <b>+{ui.money(bonus)}🦄</b>")
    try:
        await bot.send_message(ref, "\n".join(lines))
    except Exception:
        pass
    await announce_level(bot, ref)


async def traits_loop(bot, every=300):
    """دوره‌ای: دعوت‌شده‌هایی که بررسی گیفت/لولشان ناتمام مانده را دوباره می‌سنجد."""
    while True:
        idle = True
        try:
            if db.flag("ref_traits_enabled") and db.ref_rules():
                pend = db.traits_pending(10, 30, db.get_setting("ref_traits_since", ""))
                idle = not pend
                for u in pend:
                    await settle_traits(bot, u["id"])
                    await asyncio.sleep(2)
        except asyncio.CancelledError:
            raise
        except Exception:
            log.exception("traits loop error")
        await asyncio.sleep(every * (3 if idle else 1))      # بیکار → سه برابر کندتر چک می‌کند
