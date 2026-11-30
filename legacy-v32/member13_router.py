"""مسیریابی سبک Member Getter 13 روی python-telegram-bot.

- یک CallbackQueryHandler و یک MessageHandler برای همهٔ دکمه‌ها/پیام‌ها (RAM کمتر از صدها Handler جدا)؛
  ترتیب ثبت = اولویت (دقیقاً مثل قبل: کاربر ← راهنما/دوستان ← مالک).
- هر تابع می‌تواند هر زیرمجموعه‌ای از پارامترهای c (CallbackQuery)، m (Message)، bot، state، u (Update) را بگیرد.
- state = حالت گفتگوی کاربر (جایگزین FSM) که فقط در RAM است و منقضی می‌شود.
"""
import inspect
import logging
import re

from telegram import Update
from telegram.ext import ApplicationHandlerStop

import member13_core as core
import member13_db as db

log = logging.getLogger("member13")

ROUTES = []      # (regex, fn, state, admin, params)
STATES = {}      # state -> (fn, admin, params)


class FSM:
    """دسترسی به حالت گفتگوی یک کاربر؛ همهٔ متدها همگام (sync) هستند."""
    __slots__ = ("uid",)

    def __init__(self, uid):
        self.uid = int(uid)

    def set_state(self, name):
        core.fsm_set(self.uid, name)

    def update_data(self, **kw):
        core.fsm_update(self.uid, **kw)

    def get_data(self):
        return dict(core.fsm_data(self.uid))

    def clear(self):
        core.fsm_clear(self.uid)

    @property
    def state(self):
        return core.fsm_state(self.uid)


def cb(pattern, state=None, admin=False):
    """ثبت یک callback. pattern = regex (با ^ و $ دلخواه)؛ state = فقط وقتی کاربر در این حالت است؛ admin = فقط مالک/ادمین."""
    def deco(fn):
        ROUTES.append((re.compile(pattern), fn, state, admin, tuple(inspect.signature(fn).parameters)))
        return fn
    return deco


def on_state(name, admin=False):
    """ثبت پردازشگر پیام برای یک حالت گفتگو."""
    def deco(fn):
        STATES[name] = (fn, admin, tuple(inspect.signature(fn).parameters))
        return fn
    return deco


async def _call(fn, params, update, context):
    kw = {}
    for p in params:
        if p == "c":
            kw[p] = update.callback_query
        elif p == "m":
            kw[p] = update.effective_message
        elif p == "bot":
            kw[p] = context.bot
        elif p == "state":
            kw[p] = FSM(update.effective_user.id)
        elif p == "u":
            kw[p] = update
        elif p == "context":
            kw[p] = context
    return await fn(**kw)


async def dispatch_cb(update: Update, context):
    q = update.callback_query
    uid = q.from_user.id
    data = q.data or ""
    st = core.fsm_state(uid)
    try:
        import member13_db as _db
        deny = _db.plan_denied(data)
    except Exception:
        deny = None
    if deny:
        return await q.answer(deny, show_alert=True)
    is_adm = None
    for rx, fn, state, admin, params in ROUTES:
        if not rx.search(data):
            continue
        if state and st != state:
            continue
        if admin:
            if is_adm is None:
                is_adm = core.is_admin(uid)
            if not is_adm:
                continue
        return await _call(fn, params, update, context)
    await q.answer("این دکمه دیگر معتبر نیست؛ /start را بزنید.", show_alert=True)


# پردازشگرهای بدون حالت (پیام متنی ساده، مخاطب و ...) توسط main ثبت می‌شوند
FALLBACK_TEXT = {"fn": None, "params": ()}


async def dispatch_msg(update: Update, context):
    m = update.effective_message
    if m is None or update.effective_user is None:
        return
    uid = update.effective_user.id
    st = core.fsm_state(uid)
    if st:
        ent = STATES.get(st)
        if ent:
            fn, admin, params = ent
            if not admin or core.is_admin(uid):
                return await _call(fn, params, update, context)
        return
    if m.text and FALLBACK_TEXT["fn"]:
        return await _call(FALLBACK_TEXT["fn"], FALLBACK_TEXT["params"], update, context)


def fallback_text(fn):
    FALLBACK_TEXT["fn"] = fn
    FALLBACK_TEXT["params"] = tuple(inspect.signature(fn).parameters)
    return fn


async def ban_guard(update: Update, context):
    """کاربر مسدود هیچ پردازشی دریافت نمی‌کند (مالک/ادمین مستثنی‌اند)."""
    u = update.effective_user
    if not u or core.is_admin(u.id) or not db.is_banned(u.id):
        return
    try:
        if update.callback_query:
            await update.callback_query.answer("🚫 دسترسی شما مسدود شده است.", show_alert=True)
        elif update.effective_message and update.effective_chat and update.effective_chat.type == "private":
            await context.bot.send_message(update.effective_chat.id, "🚫 دسترسی شما به این ربات مسدود شده است.")
    except Exception:
        pass
    raise ApplicationHandlerStop


async def on_error(update, context):
    log.error("handler error", exc_info=context.error)
    try:
        if isinstance(update, Update) and update.callback_query:
            await update.callback_query.answer("⚠️ خطای موقت؛ دوباره تلاش کنید.", show_alert=True)
    except Exception:
        pass
