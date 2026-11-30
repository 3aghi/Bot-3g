import asyncio, gc, os, sys

# Pyrogram needs an event loop at import time on newer Python versions.
loop = asyncio.new_event_loop()
asyncio.set_event_loop(loop)

from pyrogram import Client, idle
from pyrogram.enums import ParseMode
import self_db as db
from self_manager import Manager
import self_botui as botui
import self_extras
from self_utils import lite_client_kwargs

BOT_TOKEN = os.environ.get("BOT_TOKEN", "")
API_ID = int(os.environ.get("API_ID", "0") or 0)
API_HASH = os.environ.get("API_HASH", "")
OWNER_ID = int(os.environ.get("OWNER_ID") or os.environ.get("ADMIN_ID") or 0)

if not (BOT_TOKEN and API_ID and API_HASH and OWNER_ID):
    sys.exit("BOT_TOKEN, API_ID, API_HASH and OWNER_ID (or ADMIN_ID) must be set.")


async def _mem_loop():
    """هر چند دقیقه حافظهٔ آزاد‌شدهٔ پایتون را به سیستم‌عامل برمی‌گرداند (glibc malloc_trim)؛ بی‌اثر روی رفتار ربات."""
    try:
        import ctypes
        trim = ctypes.CDLL("libc.so.6").malloc_trim
    except Exception:
        return
    while True:
        await asyncio.sleep(300)
        try:
            trim(0)
        except Exception:
            return


async def main():
    os.makedirs("sessions", exist_ok=True)
    db.init_db()
    for x in os.environ.get("ADMIN_IDS", "").split(","):
        if x.strip().isdigit() and int(x) != OWNER_ID:
            db.add_admin(int(x), OWNER_ID)
    bot = Client("manager_bot", api_id=API_ID, api_hash=API_HASH, bot_token=BOT_TOKEN, workdir="sessions",
                 parse_mode=ParseMode.HTML, **lite_client_kwargs())
    mgr = Manager(API_ID, API_HASH, bot, OWNER_ID)
    botui.register(bot, mgr)
    await bot.start()
    mgr.bot_username = (await bot.get_me()).username
    print(f"Manager bot @{mgr.bot_username} started")
    await mgr.start_existing()
    gc.collect()
    gc.freeze()                     # آبجکت‌های راه‌اندازی از چرخهٔ gc بیرون می‌روند (CPU کمتر)
    gc.set_threshold(50000, 20, 20)
    asyncio.create_task(_mem_loop())
    asyncio.create_task(botui.snow_loop(bot))
    asyncio.create_task(self_extras.loop(bot, mgr))        # هشدار انقضا، گزارش روزانه، بکاپ، پایش سلامت (مالک روشن/خاموش می‌کند)
    asyncio.create_task(botui.self_ton.ton_loop(bot, OWNER_ID))     # خرید برف با TON، خودکار با ممو اختصاصی
    try:
        await idle()
    finally:
        # خاموشی سریع: همهٔ اکانت‌ها هم‌زمان و با سقف ۱۲ ثانیه بسته می‌شوند تا پنل هاست (Stop/Restart) گیر نکند
        # (اکانت‌های آماده‌به‌کار زیاد شده‌اند؛ بستن پشت‌سرهم قبلاً می‌توانست از مهلت پنل بیشتر شود)
        try:
            await asyncio.wait_for(asyncio.gather(*[mgr.stop_account(a, "shutdown") for a in list(mgr.engines)],
                                                  return_exceptions=True), 12)
        except Exception:
            pass
        try:
            await asyncio.wait_for(bot.stop(), 4)
        except Exception:
            pass


if __name__ == "__main__":
    loop.run_until_complete(main())
