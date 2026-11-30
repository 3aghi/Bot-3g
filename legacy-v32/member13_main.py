"""Member Getter 13 — نقطهٔ ورود (python-telegram-bot، async، polling).

مستقل از aiogram و از ممبرگیر قدیمی: دیتابیس، فایل‌ها و پروسه‌اش جداست.
یک Application، یک CallbackQueryHandler و یک MessageHandler؛ Taskهای پس‌زمینه فقط یک‌بار در post_init ساخته می‌شوند.
"""
import asyncio
import gc
import logging
import os
from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

from telegram import LinkPreviewOptions, Update
from telegram.constants import ParseMode
from telegram.ext import (Application, ApplicationBuilder, CallbackQueryHandler, ChatMemberHandler, CommandHandler, Defaults,
                          MessageHandler, MessageReactionHandler, TypeHandler, filters)

from member13_config import settings

logging.basicConfig(level=logging.WARNING, format="%(asctime)s %(levelname)s %(name)s: %(message)s")   # کم‌لاگ: رم/دیسک کمتر
logging.getLogger("member13").setLevel(logging.INFO)
for _n in ("httpx", "httpcore", "telegram", "telegram.ext", "aiohttp"):
    logging.getLogger(_n).setLevel(logging.WARNING)
log = logging.getLogger("member13")

ALLOWED_UPDATES = ["message", "callback_query", "chat_member", "my_chat_member", "message_reaction_count"]   # message_reaction_count: شمارندهٔ استارز پست‌ها (ربات باید ادمین کانال باشد)


# ───────────────────────── Taskهای پس‌زمینه ─────────────────────────
async def auto_daily_reward_loop(bot):
    """صف جایزهٔ روزانهٔ مالک (ساعت ۰۰:۰۵ تهران)؛ برای نصب‌های جدید به‌طور پیش‌فرض خاموش است."""
    import member13_db as db
    tz = ZoneInfo("Asia/Tehran")
    while True:
        now_local = datetime.now(tz)
        target = datetime.combine(now_local.date(), time(0, 5), tzinfo=tz)
        if target <= now_local:
            target += timedelta(days=1)
        await asyncio.sleep(max(1.0, (target - now_local).total_seconds()))
        if not db.flag("daily_auto_enabled"):
            continue
        reward_day = datetime.now(tz).date().isoformat()
        delay = min(2.0, max(0.05, db.get_float("daily_auto_delay", 0.15)))
        user_ids = db.active_user_ids()
        paid = failed = skipped = 0
        log.info("daily auto reward started date=%s recipients=%s", reward_day, len(user_ids))
        for uid in user_ids:
            try:
                result = db.pay_auto_daily_reward(uid, reward_day)
                if result["status"] == "ok":
                    paid += 1
                    message = (db.get_setting("daily_reward_text", "🎁 جایزهٔ روزانه") +
                               f"\n\n🦄 {result['amount']:g} یونی به موجودی شما اضافه شد.")
                    try:
                        await bot.send_message(chat_id=uid, text=message)
                    except Exception as first_exc:
                        # متن مالک ممکن است HTML نامعتبر داشته باشد؛ یک‌بار به‌صورت متن ساده.
                        try:
                            await bot.send_message(chat_id=uid, text=message, parse_mode=None)
                        except Exception as exc:
                            # پرداخت معتبر می‌ماند حتی اگر تحویل پیام بلاک شده باشد؛ پول برنمی‌گردد.
                            log.warning("daily reward notice failed uid=%s first=%s retry=%s", uid,
                                        type(first_exc).__name__, type(exc).__name__)
                else:
                    skipped += 1
            except Exception:
                failed += 1
                log.exception("daily auto reward failed uid=%s", uid)
            await asyncio.sleep(delay)
        log.info("daily auto reward finished date=%s paid=%s skipped=%s failed=%s", reward_day, paid, skipped, failed)


async def settle_reaction_orders_once(bot, bridge_bot_id):
    """یک دور: صف را بعد از ری‌استارت ترمیم می‌کند، سفارش‌های تمام‌شده/منقضی را تسویه و یونیِ ناموفق‌ها را برمی‌گرداند."""
    import time as _t
    import member13_db as db
    db.bridge_close_expired(bridge_bot_id)
    pend = db.pending_reaction_orders(100)
    for o in pend:
        # درج idempotent: اگر بین کسر یونی و ورود به صف کرش شده باشد ترمیم می‌شود.
        db.bridge_enqueue(o["id"], bridge_bot_id, o["target_chat"], o["message_id"], o["reaction"],
                          bool(o["premium"]), int(o["quantity"]),
                          ttl=max(30, int(db.get_float("reaction_order_timeout", 600))))
        db.mark_reaction_order_running(o["id"])
        p = db.bridge_job_progress(o["id"])
        if not p:
            continue
        expired = int(p["job"]["expires_at"]) <= int(_t.time())
        finished = (p["queued"] == 0 and p["running"] == 0)
        if not (finished or expired):
            continue
        success = int(p["ok"])
        failed = int(p["failed"]) + int(p["queued"]) + int(p["running"])
        refund = round(float(o["unit_price"]) * max(0, int(o["quantity"]) - success), 6)
        report = f"success={success}; failed={failed}; queued={p['queued']}; running={p['running']}"
        settled = db.settle_reaction_order(o["id"], success, failed, refund, report)
        if settled.get("status") == "ok":
            msg = (f"📬 نتیجهٔ آگهی ری‌اکشن <code>{o['id']}</code>\n"
                   f"✅ موفق: {success} | ❌ ناموفق: {failed}\n"
                   f"🦄 هزینهٔ اولیه: {float(o['charged']):g} | بازگشت وجه: {refund:g}\n"
                   f"وضعیت: {settled.get('state')}")
            try:
                await bot.send_message(int(o["user_id"]), msg)
            except Exception as exc:
                log.warning("reaction result notice failed order=%s: %s", o["id"], exc)
    return bool(pend)


async def reaction_order_loop(bot):
    """سفارش‌های ری‌اکشن ناتمام را بعد از ری‌استارت ترمیم و تسویه می‌کند (فقط اگر پل ری‌اکشن مادر فعال باشد)."""
    if os.environ.get("SELF_REACTIONS_ENABLED", "0") != "1":
        return
    bridge_bot_id = int(os.environ.get("SELF_BRIDGE_BOT_ID", "0") or 0)
    if not bridge_bot_id:
        return
    while True:
        busy = False
        try:
            busy = await settle_reaction_orders_once(bot, bridge_bot_id)
        except asyncio.CancelledError:
            raise
        except Exception:
            log.exception("reaction order worker failed")
        await asyncio.sleep(8 if busy else 30)       # سفارشی در جریان نیست ← کم‌تر بیدار می‌شود


async def housekeeping_loop():
    """هر ۶ ساعت: آگهی‌های لغوشدهٔ قدیمی پاک می‌شود؛ هر ۱۰ دقیقه حالت‌های گفتگوی منقضی."""
    import member13_core as core
    import member13_db as db
    last = 0.0
    while True:
        try:
            core.fsm_purge()
            if asyncio.get_running_loop().time() - last > 6 * 3600:
                last = asyncio.get_running_loop().time()
                n = db.purge_cancelled(None, 24)
                if n:
                    log.info("purged %s cancelled ads", n)
        except asyncio.CancelledError:
            raise
        except Exception:
            log.exception("housekeeping failed")
        await asyncio.sleep(600)


async def repost_loop(bot):
    """هر ۲ دقیقه: آگهی‌های ممبرِ ناتمام که ≥ repost_minutes (پیش‌فرض ۶۰) از انتشارشان گذشته دوباره در کانال آگهی‌ها منتشر می‌شوند."""
    import member13_core as core
    import member13_db as db
    while True:
        await asyncio.sleep(120)
        try:
            mins = int(db.get_float("repost_minutes", 60))
            if mins <= 0 or not db.get_setting("receipt_channel_id", ""):
                continue
            for o in db.orders_due_repost(mins):
                await core.repost_receipt(bot, o["id"])
                await asyncio.sleep(1.5)
        except asyncio.CancelledError:
            raise
        except Exception:
            log.exception("repost loop failed")


async def mem_trim_loop():
    """هر ۵ دقیقه حافظهٔ آزاد‌شدهٔ پایتون را به سیستم‌عامل برمی‌گرداند (glibc malloc_trim) و gc سبک می‌زند."""
    try:
        import ctypes
        trim = ctypes.CDLL("libc.so.6").malloc_trim
    except Exception:
        return
    while True:
        await asyncio.sleep(300)
        try:
            gc.collect(1)
            trim(0)
        except Exception:
            return


async def post_init(app: Application):
    """Taskهای پس‌زمینه دقیقاً یک‌بار اینجا ساخته می‌شوند (جلوگیری از Task تکراری)."""
    import member13_core as core
    import member13_ton
    bot = app.bot
    tasks = [
        asyncio.create_task(member13_ton.poll_loop(bot), name="m13-ton"),
        asyncio.create_task(auto_daily_reward_loop(bot), name="m13-daily"),
        asyncio.create_task(reaction_order_loop(bot), name="m13-rx"),
        asyncio.create_task(core.traits_loop(bot), name="m13-traits"),
        asyncio.create_task(housekeeping_loop(), name="m13-hk"),
        asyncio.create_task(repost_loop(bot), name="m13-repost"),
        asyncio.create_task(__import__("member13_fake").fake_loop(bot), name="m13-fake"),
        asyncio.create_task(mem_trim_loop(), name="m13-trim"),
    ]
    app.bot_data["m13_tasks"] = tasks
    me = await bot.get_me()
    log.info("member13 started as @%s (python-telegram-bot)", me.username)


async def post_shutdown(app: Application):
    for t in app.bot_data.get("m13_tasks", []):
        t.cancel()
    await asyncio.gather(*app.bot_data.get("m13_tasks", []), return_exceptions=True)
    try:
        import member13_core as core
        s = core._HTTP.get("s")
        if s is not None and not s.closed:
            await s.close()
    except Exception:
        pass


def build_application():
    # ثبت Handlerها با import این ماژول‌ها انجام می‌شود؛ ترتیب import = اولویت: کاربر ← راهنما/دوستان ← مالک
    import member13_handlers as H
    import member13_ux  # noqa: F401
    import member13_admin  # noqa: F401
    import member13_quick  # noqa: F401
    import member13_fake  # noqa: F401
    import member13_advisor  # noqa: F401
    import member13_router as R

    app = (ApplicationBuilder().token(settings.BOT_TOKEN)
           .defaults(Defaults(parse_mode=ParseMode.HTML, link_preview_options=LinkPreviewOptions(is_disabled=True)))
           .concurrent_updates(16).connection_pool_size(8).get_updates_connection_pool_size(2)
           .job_queue(None)                       # بدون APScheduler: رم کمتر؛ زمان‌بندی‌ها با Task ساده
           .post_init(post_init).post_shutdown(post_shutdown).build())

    private = filters.ChatType.PRIVATE
    app.add_handler(TypeHandler(Update, R.ban_guard), group=-1)
    app.add_handler(CommandHandler("start", _wrap(H.start), filters=private))
    app.add_handler(CommandHandler(["panel", "menu", "cancel"], _wrap(H.cmd_panel), filters=private))
    app.add_handler(MessageHandler(filters.CONTACT & private, _wrap(H.got_contact)))
    app.add_handler(CallbackQueryHandler(R.dispatch_cb))
    app.add_handler(ChatMemberHandler(H.on_chat_member, ChatMemberHandler.CHAT_MEMBER))
    app.add_handler(ChatMemberHandler(H.on_my_chat_member, ChatMemberHandler.MY_CHAT_MEMBER))
    app.add_handler(MessageReactionHandler(H.on_reaction_count,
                                           message_reaction_types=getattr(MessageReactionHandler, "MESSAGE_REACTION_COUNT_UPDATED", 2)))
    app.add_handler(MessageHandler(private & ~filters.StatusUpdate.ALL, R.dispatch_msg))
    app.add_error_handler(R.on_error)
    return app


def _wrap(fn):
    import inspect
    import member13_router as R
    params = tuple(inspect.signature(fn).parameters)

    async def handler(update, context):
        return await R._call(fn, params, update, context)
    return handler


def main():
    if not settings.BOT_TOKEN or not settings.OWNER_ID:
        raise SystemExit("BOT_TOKEN و OWNER_ID لازم است.")
    import member13_db
    member13_db.init_db()
    app = build_application()
    gc.collect()
    gc.freeze()        # اشیای بلندمدتِ بعد از راه‌اندازی دیگر توسط GC اسکن نمی‌شوند
    app.run_polling(allowed_updates=ALLOWED_UPDATES, drop_pending_updates=False)


if __name__ == "__main__":
    main()
