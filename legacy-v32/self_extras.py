"""امکانات تازهٔ پنل مالک سلف‌ساز (v21). همه با دکمه توسط مالک روشن/خاموش می‌شوند و تنظیمشان در دیتابیس خود سلف می‌ماند:
  ⏰ هشدار انقضا        — اشتراک ≤ ۳ روز مانده برای مالک (و برای صاحب اکانت اگر در ربات استارت کرده باشد)
  📊 گزارش روزانه       — خلاصهٔ 🟢/🔵/🔴 اکانت‌ها برای مالک
  💾 بکاپ خودکار        — نسخهٔ دیتابیس هر ۲۴ ساعت برای مالک
  🩺 پایش سلامت         — اکانتِ دارای سشنِ سالم که بالا نیست خودکار بالا می‌آید؛ نخاله‌ها (🔴) به مالک اعلام می‌شوند
  🧹 پاکسازی خودکار     — (پیش‌فرض خاموش) نخاله‌ها بدون پرسیدن حذف می‌شوند
ابزارها: 📤 خروجی CSV اکانت‌ها، 📅 تمدید گروهی، 🛠 ترمیم الان.
منطق‌ها خالص‌اند (بدون تلگرام) تا جدا تست شوند."""
import asyncio
import csv
import os
import sqlite3
import tempfile
import time

import self_db as db
from self_db import log_error
from self_manager import ICON

DAY = 86400
EXPIRY_DAYS = 3
FEATURES = {
    "x_expiry": ("⏰ هشدار انقضا", "اکانتی که اشتراکش ≤ ۳ روز مانده برای مالک اعلام می‌شود (روزی یک‌بار برای هر اکانت)", "1"),
    "x_report": ("📊 گزارش روزانه", "هر ۲۴ ساعت خلاصهٔ وضعیت 🟢 دارای اشتراک · 🔵 منقضی · 🔴 نخاله برای مالک", "1"),
    "x_backup": ("💾 بکاپ خودکار", "هر ۲۴ ساعت نسخهٔ دیتابیس سلف‌ساز برای مالک ارسال می‌شود", "0"),
    "x_health": ("🩺 پایش سلامت", "اکانتِ سالمی که بالا نیست خودکار بالا می‌آید؛ نخاله‌ها (حداکثر هر ۶ ساعت) اعلام می‌شوند", "1"),
    "x_autopurge": ("🧹 پاکسازی خودکار نخاله‌ها", "نخاله‌ها (بدون سشن/خراب) بدون پرسیدن حذف می‌شوند؛ فقط وقتی روشن کنی", "0"),
}


def on(key):
    return db.get_config(key, FEATURES[key][2]) == "1"


def due(last_ts, now, every):
    try:
        return now - float(last_ts or 0) >= every
    except (TypeError, ValueError):
        return True


def label(a):
    return f"{a['phone']}" + (f" @{a['username']}" if a.get("username") else "")


def expiring(accounts, sub_fn, days=EXPIRY_DAYS):
    """[(account, days_left)] برای اشتراک‌های فعالِ ≤ days روز مانده، کم‌ترین مانده اول."""
    out = []
    for a in accounts:
        s = sub_fn(a["id"])
        if s["active"] and s["days"] <= days:
            out.append((a, s["days"]))
    return sorted(out, key=lambda x: x[1])


def report_text(mgr):
    c = mgr.counts()
    accs = db.list_accounts()
    soon = len(expiring(accs, db.sub_info))
    return ("📊 <b>گزارش سلف‌ساز</b>\n━━━━━━━━━━━━━━━\n"
            f"📱 کل اکانت‌ها: <b>{len(accs)}</b> · متصل الان: <b>{c['up']}</b>\n"
            f"{ICON['green']} دارای اشتراک: <b>{c['green']}</b> · {ICON['blue']} منقضی: <b>{c['blue']}</b>\n"
            f"{ICON['red']} نخاله (بدون سشن/خراب): <b>{c['red']}</b> · {ICON['blocked']} مسدود: <b>{c['blocked']}</b>\n"
            f"⏰ نزدیک انقضا (≤{EXPIRY_DAYS} روز): <b>{soon}</b>")


def backup_copy():
    """نسخهٔ سازگار از دیتابیس (backup API؛ وسط نوشتن هم سالم است). خروجی: مسیر فایل موقت."""
    path = os.path.join(tempfile.gettempdir(), f"self_backup_{int(time.time())}.db")
    src = sqlite3.connect(db.DB_PATH)
    try:
        dst = sqlite3.connect(path)
        try:
            src.backup(dst)
        finally:
            dst.close()
    finally:
        src.close()
    return path


def csv_file(mgr):
    """فهرست همهٔ اکانت‌ها (شماره، یوزرنیم، رنگ وضعیت، روز مانده، پلن) → مسیر فایل CSV موقت (UTF-8 با BOM برای اکسل)."""
    path = os.path.join(tempfile.gettempdir(), f"self_accounts_{int(time.time())}.csv")
    names = {"green": "اشتراک‌دار", "blue": "منقضی", "red": "نخاله", "blocked": "مسدود"}
    with open(path, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(["phone", "username", "status", "days_left", "plan", "tier", "connected", "problem"])
        for a in db.list_accounts():
            st = mgr.state_of(a["id"], a)
            s = db.sub_info(a["id"])
            w.writerow([a["phone"], a["username"] or "", names[st], s["days"], s["plan"], db.TIER_TITLE[db.tier_of(a["id"])],
                        "1" if a["id"] in mgr.engines else "0", mgr.junk_reason(a["id"]) or ""])
    return path


async def _safe(coro):
    try:
        return await coro
    except Exception as e:
        log_error("self_extras", e)


async def bulk_extend(mgr, days, only_expired=False):
    """تمدید گروهی: days روز به همهٔ اکانت‌های غیرمسدودِ دارای سشنِ سالم (یا فقط منقضی‌ها). → تعداد."""
    n = 0
    for a in db.list_accounts():
        if a["blocked"] or mgr.junk_reason(a["id"]):
            continue
        if only_expired and db.sub_info(a["id"])["active"]:
            continue
        db.add_days(a["id"], days, f"{days} روزه")
        db.log_activity("subscription", f"bulk {days:+d} days", a["id"])
        try:
            await mgr.start_account(a["id"])
        except Exception as e:
            log_error("bulk_extend", e, a["id"])
        n += 1
    return n


async def tick(bot, mgr, now=None):
    """یک دور بررسی؛ قابل فراخوانی مستقیم در تست."""
    now = now or time.time()
    accs = db.list_accounts()
    owner = mgr.owner_id
    if on("x_expiry") and due(db.get_config("x_expiry_ts", "0"), now, 6 * 3600):
        db.set_config("x_expiry_ts", str(now))
        items = [(a, d) for a, d in expiring(accs, db.sub_info) if due(db.get_config(f"x_exp_w:{a['id']}", "0"), now, DAY)]
        if items:
            for a, _ in items:
                db.set_config(f"x_exp_w:{a['id']}", str(now))
            lines = [f"• {label(a)} — {d} روز" for a, d in items[:30]]
            await _safe(bot.send_message(owner, "⏰ <b>اشتراک نزدیک انقضا</b>\n" + "\n".join(lines)))
            for a, d in items:                       # صاحب اکانت (اگر کاربرِ عادی است و ربات را استارت کرده) هم خبردار شود
                uid = a.get("added_by")
                if uid and int(uid) != int(owner):
                    await _safe(bot.send_message(int(uid), f"⏰ اشتراک سلف اکانت <b>{label(a)}</b> {d} روز دیگر تمام می‌شود؛ برای تمدید به ربات سر بزن."))
    if on("x_health") and due(db.get_config("x_health_ts", "0"), now, 600):
        db.set_config("x_health_ts", str(now))
        down = [a for a in accs if not a["blocked"] and a["id"] not in mgr.engines and not mgr.junk_reason(a["id"]) and a["id"] not in mgr.logins]
        if down:                                   # بالا نیست ولی سالم است ← ترمیم خودکار
            for a in down[:10]:
                mgr.rx_bad.pop(a["id"], None); mgr.fails.pop(a["id"], None); mgr.retry_at.pop(a["id"], None)
                await _safe(mgr.start_account(a["id"]))
                await asyncio.sleep(0.3)
    if (on("x_health") or on("x_autopurge")) and due(db.get_config("x_junk_ts", "0"), now, 6 * 3600):
        junk = mgr.junk_list()
        if junk:
            db.set_config("x_junk_ts", str(now))
            if on("x_autopurge"):
                gone = await mgr.purge_junk()
                await _safe(bot.send_message(owner, f"🧹 <b>پاکسازی خودکار</b>: {len(gone)} نخاله حذف شد\n" + "\n".join(f"• {p} — {r}" for p, r in gone[:25])))
            else:
                await _safe(bot.send_message(owner, f"{ICON['red']} <b>{len(junk)} اکانت نخاله</b> (بدون سشن/خراب)\n" + "\n".join(f"• {label(a)} — {r}" for a, r in junk[:25])
                                             + "\n\nاز «📱 اکانت‌ها ← 🧹 حذف نخاله‌ها» پاکشان کن."))
    if on("x_report") and due(db.get_config("x_report_ts", "0"), now, DAY):
        db.set_config("x_report_ts", str(now))
        await _safe(bot.send_message(owner, report_text(mgr)))
    if on("x_backup") and due(db.get_config("x_backup_ts", "0"), now, DAY):
        db.set_config("x_backup_ts", str(now))
        p = None
        try:
            p = backup_copy()
            await _safe(bot.send_document(owner, p, caption="💾 بکاپ خودکار دیتابیس سلف‌ساز"))
        except Exception as e:
            log_error("self_extras_backup", e)
        finally:
            if p:
                try:
                    os.remove(p)
                except Exception:
                    pass


async def loop(bot, mgr):
    await asyncio.sleep(120)            # بعد از بالا آمدن اکانت‌ها
    while True:
        try:
            await tick(bot, mgr)
        except asyncio.CancelledError:
            raise
        except Exception as e:
            log_error("self_extras_loop", e)
        await asyncio.sleep(300)


# ───────────── پنل مالک ─────────────
def view(KB, B):
    lines = ["🚀 <b>ابزار و هشدارها</b>", "━━━━━━━━━━━━━━━"]
    rows = []
    for k, (title, desc, _d) in FEATURES.items():
        lines.append(f"{title}: <b>{'🟢 روشن' if on(k) else '🔴 خاموش'}</b>\n   {desc}")
        rows.append([B(f"{title}: " + ("خاموش کردن" if on(k) else "روشن کردن"), f"x:t:{k}", "danger" if on(k) else "success")])
    lines += ["", "📊 <b>گزارش الان</b> · 💾 <b>بکاپ الان</b> · 📤 <b>خروجی CSV</b> — همین حالا برایت می‌فرستد",
              "📅 <b>تمدید گروهی</b> — چند روز به همهٔ اکانت‌ها (یا فقط منقضی‌ها) یک‌جا",
              "🛠 <b>ترمیم الان</b> — همهٔ اکانت‌های سالمِ خاموش را روشن می‌کند"]
    rows.append([B("📊 گزارش الان", "x:now:report", "primary"), B("💾 بکاپ الان", "x:now:backup", "primary")])
    rows.append([B("📤 خروجی CSV", "x:now:csv", "primary"), B("🛠 ترمیم الان", "x:now:heal", "success")])
    rows.append([B("📅 تمدید گروهی", "x:bulk", "primary")])
    rows.append([B("🏠 خانه", "m:home", "danger")])
    return "\n".join(lines), KB(rows)


def bulk_view(KB, B):
    lines = ["📅 <b>تمدید گروهی</b>", "━━━━━━━━━━━━━━━",
             "به اکانت‌های دارای سشنِ سالم (غیرمسدود) روز اضافه می‌شود؛ نخاله‌ها و مسدودها شامل نیستند.", "",
             "«همه» = همهٔ اکانت‌ها · «فقط منقضی‌ها» = اکانت‌های 🔵"]
    rows = [[B(f"همه +{n} روز", f"x:bk:all:{n}", "success") for n in (7, 30)],
            [B(f"فقط منقضی‌ها +{n} روز", f"x:bk:exp:{n}", "primary") for n in (7, 30)],
            [B("🔙 بازگشت", "x:menu", "danger")]]
    return "\n".join(lines), KB(rows)


async def handle(cq, mgr, bot, parts, KB, B, show):
    """parts = d.split(":")[1:] ؛ فقط مالک (قبلاً بررسی شده)."""
    a = parts[0]
    if a == "menu":
        await cq.answer()
    elif a == "t" and len(parts) > 1 and parts[1] in FEATURES:
        db.set_config(parts[1], "0" if on(parts[1]) else "1")
        await cq.answer("انجام شد")
    elif a == "now" and len(parts) > 1:
        what = parts[1]
        if what == "report":
            await cq.answer()
            await bot.send_message(mgr.owner_id, report_text(mgr))
        elif what == "backup":
            await cq.answer("در حال ساخت بکاپ...")
            p = backup_copy()
            try:
                await bot.send_document(mgr.owner_id, p, caption="💾 بکاپ دیتابیس سلف‌ساز")
            finally:
                os.remove(p)
        elif what == "csv":
            await cq.answer("در حال ساخت فایل...")
            p = csv_file(mgr)
            try:
                await bot.send_document(mgr.owner_id, p, caption="📤 فهرست اکانت‌ها")
            finally:
                os.remove(p)
        elif what == "heal":
            await cq.answer("⏳ ترمیم شروع شد؛ نتیجه برایت ارسال می‌شود.", show_alert=True)

            async def _run():
                up, bad, why = await mgr.power_on_all()
                txt = f"🛠 <b>ترمیم تمام شد</b>\n✅ روشن/سالم: {up}\n❌ ناموفق: {len(bad)}"
                if why:
                    txt += "\n" + "\n".join(f"• {k}: {v}" for k, v in sorted(why.items(), key=lambda x: -x[1])[:6])
                await _safe(bot.send_message(mgr.owner_id, txt))
            task = asyncio.create_task(_run())
            _BG.add(task); task.add_done_callback(_BG.discard)
            return
        else:
            await cq.answer()
    elif a == "bulk":
        await cq.answer()
        t, k = bulk_view(KB, B)
        return await show(cq, t, k)
    elif a == "bk" and len(parts) > 2 and parts[1] in ("all", "exp") and parts[2].lstrip("-").isdigit():
        n = await bulk_extend(mgr, int(parts[2]), only_expired=parts[1] == "exp")
        await cq.answer(f"✅ {n} اکانت {int(parts[2]):+d} روز شد", show_alert=True)
        t, k = bulk_view(KB, B)
        return await show(cq, t, k)
    else:
        await cq.answer()
    t, k = view(KB, B)
    await show(cq, t, k)


_BG = set()
