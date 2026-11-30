"""Manager bot: owner/admin panel + minimal view for everyone else + inline host for self panels."""
import json, os, re, random, tempfile, time
from datetime import datetime, timezone
from pyrogram import filters
from pyrogram.enums import ParseMode
from pyrogram.errors import (SessionPasswordNeeded, PhoneCodeInvalid, PhoneCodeExpired, PasswordHashInvalid,
                             PhoneNumberInvalid, MessageNotModified, FloodWait)
from pyrogram.types import (InlineKeyboardMarkup as KB, InlineKeyboardButton as Bt, InlineQueryResultArticle,
                            InputTextMessageContent, ReplyKeyboardMarkup, ReplyKeyboardRemove, KeyboardButton)
from pyrogram.errors import UserNotParticipant
import self_db as db
import self_help as SH
from self_db import log_error
from self_utils import esc, fdate, fdur
import self_ui as ui
import self_ton
import asyncio
from datetime import timedelta
from self_manager import parse_tg_link, RX_STD, ICON
import self_extras as X

PLANS = [1, 7, 30, 90, 180, 365]
STATE = {}          # user_id -> {"step":..., ...}
PAGE = 8


def B(t, d, style=None):
    # Telegram Bot API supports primary=blue, success=green, danger=red.
    # Keep a graceful fallback for Pyrogram builds that do not expose the
    # new style field yet.
    if style is None:
        if any(x in t for x in ("🟢","▶️","✅","➕","🥰")):
            style = "success"
        elif any(x in t for x in ("🔴","❌","🗑","🚫","⛔","⚠️","🧹")):
            style = "danger"
        else:
            style = "primary"
    try:
        from pyrogram.enums import ButtonStyle
        style = getattr(ButtonStyle, str(style).upper(), None) or style
        return Bt(t, callback_data=d, style=style)
    except Exception:
        return Bt(t, callback_data=d)

BOT_TIER = os.environ.get("BOT_TIER", "pro")
TIER_NORMAL = BOT_TIER == "normal"      # 🥉 برنز: فقط مالک/ادمین اکانت می‌سازند، حداکثر ۱۰ اکانت، خصوصی، بدون قمار و اسکات گیفت
TIER_GOLD = BOT_TIER == "pro"           # 🥇 طلایی: همه‌چیز + پلن VIP؛ 🥈 نقره: اکانت نامحدود + حالت عمومی، بدون VIP
NORMAL_MAX_ACCOUNTS = 10
FA2EN = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
PUB_DAYS = db.PLAN_DAYS          # ۱ ۳ ۷ ۱۵ ۳۰ ۹۰ روزه
# تنظیمات قابل ویرایش مالک سلف‌ساز: (کلید, عنوان, نوع)
CFG_ITEMS = [("snow_daily", "🎁 برف روزانه", "int"), ("snow_invite_reward", "👥 پاداش دعوت", "int"),
             ("snow_fee_pct", "🏦 کمیسیون قمار ٪", "int"), ("snow_per_ton", "💎 برف برای هر ۱ TON", "int"),
             ("snow_ton_wallet", "👛 آدرس کیف TON", "text"), ("snow_transfer_fee", "🔁 کارمزد ارسال برف ٪", "int")]
# قیمت پلن‌ها (۴ پلن × ۶ مدت) در صفحهٔ جدا «💰 قیمت پلن‌ها» تنظیم می‌شود: کلید price:<n|p|m|v>:<روز>


async def snow_loop(bot):
    """بستن قمارهای برفِ تمام‌شده؛ از دیتابیس می‌خواند، پس بعد از ری‌استارت هم نتیجه می‌دهد."""
    db.snow_init_schema()
    while True:
        try:
            for g in db.snow_due_open_games(None):
                r = db.snow_settle_game(g["id"])
                if r.get("status") == "settled":
                    try:
                        w = await bot.get_users(int(r["winner_id"]))
                        who = f'<a href="tg://user?id={w.id}">{esc(w.first_name or str(w.id))}</a>'
                    except Exception:
                        who = f'<code>{r["winner_id"]}</code>'
                    msg = (f"🎉 قمار برف تمام شد\nبرنده: {who}\nجایزه: <b>{r['payout']}</b> ❄️ (کمیسیون {r['fee']})\n"
                           f"شرکت‌کنندگان: {r['players']}")
                elif r.get("status") == "refunded":
                    msg = f"↩️ قمار لغو شد؛ فقط {r.get('players', 0)} نفر آمدند و برف‌ها برگشت."
                else:
                    continue
                try:
                    await bot.send_message(int(g["chat_id"]), msg)
                except Exception as e:
                    log_error("snow_announce", e)
            await asyncio.sleep(2)
        except asyncio.CancelledError:
            raise
        except Exception as e:
            log_error("snow_loop", e)
            await asyncio.sleep(5)


def register(bot, mgr):
    # ------------------------------------------------------------ helpers
    def main_menu(uid):
        owner = mgr.is_owner(uid)
        accs = db.list_accounts()
        cn = mgr.counts()
        pub_ = db.get_config("public_mode", "0") == "1" and os.environ.get("ALLOW_PUBLIC_SELF", "0") == "1" and not TIER_NORMAL
        lines = ["⚙️ <b>پنل مالک سلف‌ساز</b>" if owner else "⚙️ <b>پنل ادمین سلف‌ساز</b>", "━━━━━━━━━━━━━━━",
                 f"📱 اکانت‌ها: <b>{len(accs)}</b> · {ICON['green']} اشتراک‌دار: <b>{cn['green']}</b> · {ICON['blue']} منقضی: <b>{cn['blue']}</b> · {ICON['red']} نخاله: <b>{cn['red']}</b>",
                 f"🏷 نوع ربات: <b>{'🥉 برنز' if TIER_NORMAL else '🥇 طلایی' if TIER_GOLD else '🥈 نقره'}</b> · حالت: <b>{'🌐 عمومی' if pub_ else '🔒 خصوصی'}</b>", "",
                 "📱 <b>اکانت‌ها</b> — لیست سشن‌ها؛ روشن/خاموش، اشتراک، پلن، کد ورود",
                 "➕ <b>افزودن اکانت</b> — ورود با شماره و کد",
                 "🔎 <b>جستجوی کاربر</b> — با آیدی، یوزرنیم، شماره یا نام",
                 "🏷 <b>پلن‌ها</b> — توضیح Normal / Pro / Pro Max / VIP"]
        kb = [[B("📱 اکانت‌ها", "m:al:0"), B("➕ افزودن اکانت", "m:add")],
              [B("🔎 جستجوی کاربر", "m:uf"), B("🏷 پلن‌ها", "m:plans")]]
        if owner:
            lines += ["🥰 <b>ری‌اکشن همه</b> — با لینک پست، همهٔ اکانت‌های دارای سشن (حتی خاموش/بی‌اشتراک) ری‌اکشن می‌زنند",
                      "📊 <b>آمار و لاگ</b> — آمار کلی، لاگ‌ها و خطاها",
                      "⚙️ <b>تنظیمات</b> — ادمین‌ها، پشتیبانی، جوین اجباری، بکاپ، اسکات گیفت"]
            kb.append([B("🥰 ری‌اکشن همه", "m:rx"), B("📊 آمار و لاگ", "m:stats")])
            kb.append([B("⚙️ تنظیمات", "m:set"), B("🚀 ابزار و هشدارها", "x:menu")])
            kb.append([B("🏠 پنل کاربری", "u:home")])
            lines.append("🚀 <b>ابزار و هشدارها</b> — هشدار انقضا، گزارش روزانه، بکاپ، پایش سلامت، تمدید گروهی، خروجی CSV")
        else:
            lines += ["📊 <b>آمار و لاگ</b> — آمار کلی، لاگ‌ها و خطاها"]
            kb.append([B("📊 آمار و لاگ", "m:stats"), B("🏠 پنل کاربری", "u:home")])
        return "\n".join(lines), KB(kb)

    def settings_view():
        gs = db.get_config("gift_scout_enabled", "1") == "1"
        lines = ["⚙️ <b>تنظیمات سلف‌ساز</b>", "━━━━━━━━━━━━━━━",
                 "👥 <b>ادمین‌ها</b> — افراد مجاز به افزودن/روشن/تمدید اکانت",
                 "📣 <b>پشتیبانی</b> — کانال پشتیبانی که کاربران می‌بینند",
                 "🔔 <b>جوین اجباری</b> — عضویت در کانال‌ها قبل از استفاده",
                 "📦 <b>بکاپ دیتابیس</b> — فایل دیتابیس همین ربات",
                 f"🤝 <b>اسکات گیفت</b> — کمک همهٔ اکانت‌ها به پیدا کردن گیفت: <b>{'🟢 روشن' if gs else '🔴 خاموش'}</b>"]
        kb = [[B("👥 ادمین‌ها", "m:adm"), B("📣 پشتیبانی", "m:sup")],
              [B("🔔 جوین اجباری", "m:jn"), B("📦 بکاپ دیتابیس", "m:bk")],
              [B("🤝 اسکات گیفت: " + ("خاموش کردن" if gs else "روشن کردن"), "m:gsc")]]
        if os.environ.get("ALLOW_PUBLIC_SELF", "0") == "1" and not TIER_NORMAL:
            pub_ = db.get_config("public_mode", "0") == "1"
            lines.append(f"🌐 <b>سلف‌ساز عمومی</b> — فروش سلف به کاربران با برف: <b>{'🌐 عمومی' if pub_ else '🔒 خصوصی'}</b>")
            kb.append([B("🌐 سلف‌ساز عمومی (برف و قیمت‌ها)", "m:pub")])
        kb.append([B("🔙 بازگشت", "m:home")])
        return "\n".join(lines), KB(kb)

    PLAN_DETAIL = {
        "normal": "ساعت کنار اسم · پاسخ خودکار (۳۰ در ساعت) · ری‌اکشن خودکار · عشق/دشمن/رفیق · خوشامد گروه · آمار · تاس · 🔒 سندر و آنالیز قفل",
        "pro": "همهٔ Normal + 🔍 آنالیز گروه (در «سندر و آنالیز») + 🔒 جوین اجباری پیوی · پاسخ خودکار ۵۰ در ساعت",
        "promax": "همهٔ Pro + 📨 سندر: ارسال و 🔁 فوروارد بنر/پیام + 📢 تبچی + 🔁 فوروارد خودکار پست کانال · پاسخ خودکار ۲۰۰ در ساعت",
        "vip": "همهٔ Pro Max + 💎 تشخیص Premium و Gift‌دار و ارسال به آن‌ها + 🎁 خرید خودکار گیفت NFT · پاسخ خودکار نامحدود (گیفت فقط در سلف‌سازِ طلایی؛ برای کاربران عمومی بعد از تأیید مالک)",
    }

    def plans_view(tier=None, owner_view=False):
        counts = {t: 0 for t in db.TIERS}
        for x in db.list_accounts():
            counts[db.tier_of(x["id"])] += 1
        if tier is None:
            lines = ["🏷 <b>پلن‌های سلف</b>", "━━━━━━━━━━━━━━━", "هر اکانت یک پلن دارد؛ پلن بالاتر همهٔ امکانات پایین‌تر را هم دارد.", ""]
            for t in db.TIERS:
                lines.append(f"<b>{db.TIER_TITLE[t]}</b> ({counts[t]} اکانت): {PLAN_DETAIL[t]}")
            lines.append("\n🔁 تغییر پلن یک اکانت: «📱 اکانت‌ها» ← اکانت ← «🔁 پلن».")
            kb = [[B("ℹ️ " + db.TIER_TITLE[t], f"m:plans:{t}") for t in db.TIERS[:2]], [B("ℹ️ " + db.TIER_TITLE[t], f"m:plans:{t}") for t in db.TIERS[2:]]]
            if owner_view:
                kb.append([B("🏷 برچسب نام پلن‌ها (نام خانوادگی)", "m:lbl")])
            kb.append([B("🔙 بازگشت", "m:home")])
            return "\n".join(lines), KB(kb)
        days = [d for d in PUB_DAYS if price_of(tier, d)]
        lines = [f"🏷 <b>پلن {db.TIER_TITLE[tier]}</b>", "━━━━━━━━━━━━━━━", PLAN_DETAIL[tier], "", f"📱 اکانت‌های این پلن: <b>{counts[tier]}</b>"]
        if days and os.environ.get("ALLOW_PUBLIC_SELF", "0") == "1":
            lines.append("💰 قیمت (برف): " + " · ".join(f"{d} روز {price_of(tier, d)}" for d in days))
        return "\n".join(lines), KB([[B("🔙 پلن‌ها", "m:plans")]])

    def labels_view(tier=None):
        """صفحهٔ مالک: متن اختصاصی هر پلن که روی «نام خانوادگی» اکانت‌های آن پلن نوشته می‌شود."""
        if tier is None:
            lines = ["🏷 <b>برچسب نام پلن‌ها</b>", "━━━━━━━━━━━━━━━",
                     "برای هر پلن یک متن دلخواه (فارسی، انگلیسی یا ایموجی) بگذار. وقتی اکانتی با آن پلن اشتراک فعال دارد، "
                     "این متن به‌جای <b>نام خانوادگی</b> حسابش در تلگرام نوشته می‌شود.",
                     "اگر اشتراک تمام شود، پلن عوض شود یا برچسب آن پلن خاموش شود، نام خانوادگی قبلیِ خودِ کاربر برمی‌گردد.", ""]
            for t in db.TIERS:
                txt, on = db.plan_label_cfg(t)
                lines.append(f"{'🟢' if on and txt else '⚪'} <b>{db.TIER_TITLE[t]}</b>: " + (f"«{esc(txt)}»" if txt else "— (متنی تعیین نشده)"))
            kb = [[B("✏️ " + db.TIER_TITLE[t], f"m:lblt:{t}") for t in db.TIERS[:2]], [B("✏️ " + db.TIER_TITLE[t], f"m:lblt:{t}") for t in db.TIERS[2:]],
                  [B("🔙 پلن‌ها", "m:plans")]]
            return "\n".join(lines), KB(kb)
        txt, on = db.plan_label_cfg(tier)
        lines = [f"🏷 <b>برچسب پلن {db.TIER_TITLE[tier]}</b>", "━━━━━━━━━━━━━━━",
                 f"متن فعلی: " + (f"«{esc(txt)}»" if txt else "— (تعیین نشده)"), f"وضعیت: {'🟢 روشن' if on else '⚪ خاموش'}",
                 f"اکانت‌های این پلن: <b>{sum(1 for x in db.list_accounts() if db.tier_of(x['id']) == tier)}</b>", "",
                 "فقط روی اکانت‌های دارای اشتراک فعال اعمال می‌شود؛ حداکثر ۶۴ نویسه. تغییرها تا یک دقیقهٔ بعد روی اکانت‌ها می‌نشیند."]
        kb = [[B("✏️ تعیین متن", f"m:lblset:{tier}"), B("🟢 روشن" if not on else "⚪ خاموش", f"m:lbltog:{tier}")]]
        if txt:
            kb.append([B("🗑 حذف متن", f"m:lbldel:{tier}")])
        kb.append([B("🔙 برچسب‌ها", "m:lbl")])
        return "\n".join(lines), KB(kb)

    def user_view(uid):
        acc = db.get_account_by_user(uid)
        sup = db.get_config("support_channel")
        lines = ["🤖 <b>سلف</b>"]
        if acc:
            s = db.sub_info(acc["id"])
            lines.append(f"⏳ زمان باقی‌مانده: <b>{fdur(s['left'])}</b>" if s["active"] else "⏳ اشتراک شما <b>منقضی شده</b>.")
        else:
            lines.append("اشتراک فعالی برای شما ثبت نشده.")
        kb = []
        if sup:
            lines.append(f"📣 کانال پشتیبانی: {esc(sup)}")
            url = sup if sup.startswith("http") else ("https://t.me/" + sup.lstrip("@") if sup.startswith("@") else None)
            if url:
                kb.append([Bt("📣 کانال پشتیبانی", url=url)])
        return "\n".join(lines), (KB(kb) if kb else None)

    ACCT_HELP = ("📖 <b>راهنمای اکانت (سشن)</b>\n\n"
                 "⏸/▶️ <b>خاموش/روشن</b> — سلف این اکانت را قطع یا وصل می‌کند\n"
                 "🔄 <b>ریستارت</b> — اتصال دوباره (وقتی قطع یا گیر کرده)\n"
                 "⏳ <b>اشتراک</b> — تمدید یا کاهش روزها؛ با تمام‌شدن، سلف خودکار خاموش می‌شود\n"
                 "📜 <b>لاگ و خطا</b> — رویدادها و خطاهای همین اکانت\n"
                 "🔁 <b>پلن</b> — Normal / Pro / Pro Max / VIP (توضیح در «🏷 پلن‌ها»)\n"
                 "🔑 <b>کد ورود</b> — آخرین کدهای تلگرام این اکانت برای وارد کردن در دستگاه جدید\n"
                 "💾 <b>بکاپ</b> — فایل تنظیمات اکانت (پاسخ‌ها، تبلیغ‌ها، ...)\n"
                 "🚫 <b>مسدود</b> — سلف خاموش و تا آزادسازی غیرفعال می‌شود\n"
                "🎨 <b>رنگ‌ها</b> — 🟢 اشتراک دارد · 🔵 منقضی (آماده‌به‌کار) · 🔴 نخاله (بدون سشن/خراب)\n"
                 "🗑 <b>حذف</b> — اکانت و همهٔ تنظیماتش پاک می‌شود (بازگشت‌ناپذیر)")

    def acct_text(a):
        aid = a["id"]
        s, st = db.sub_info(aid), db.get_stats(aid)
        eng = mgr.engines.get(aid)
        up = 0
        if st.get("started_at"):
            up = (datetime.now(timezone.utc) - db._parse(st["started_at"])).total_seconds()
        stt = mgr.state_of(aid, a)
        why = mgr.junk_reason(aid)
        status = {"blocked": "⛔ مسدود", "red": f"🔴 نخاله ({why})", "green": "🟢 اشتراک دارد", "blue": "🔵 منقضی (آماده‌به‌کار برای ری‌اکشن)"}[stt]
        selfstate = "—" if stt in ("red", "blocked") else ("بسته (فقط ری‌اکشن)" if (eng and getattr(eng, "reaction_only", False)) else "باز ✅" if eng else "در صف راه‌اندازی ⏳")
        name = " ".join(x for x in [a["first_name"], a["last_name"]] if x) or "-"
        tier = db.TIER_TITLE[db.tier_of(aid)]
        return (f"📱 <b>{esc(a['phone'])}</b>\n🏷 پلن: <b>{tier}</b>\n👤 {esc(name)} | @{esc(a['username'] or '-')}\n🆔 <code>{a['user_id'] or '-'}</code>\n"
                f"وضعیت: {status}\n🔌 اتصال: {'✅' if eng and eng.client.is_connected else '❌'} · سلف: {selfstate}\n"
                + (f"⚠️ آخرین خطا: <code>{esc((a['last_error'] or '')[:160])}</code>\n" if a.get("last_error") else "")
                + ""
                f"🗓 ساخت: {fdate(db._parse(a['created_at']))}\n🕓 آخرین فعالیت: {fdate(db._parse(st['last_activity'])) if st.get('last_activity') else '—'}\n"
                f"⏱ مدت روشن: {fdur(up)}\n\n💳 پلن: {esc(s['plan'])}\n🗓 شروع: {fdate(s['start'])}\n🗓 پایان: {fdate(s['expire'])}\n"
                f"⏳ باقی‌مانده: {s['days']} روز {'(منقضی)' if not s['active'] else ''}\n\n"
                f"📨 پیام: {st.get('messages_processed', 0)} | 📤 پاسخ/ارسال: {st.get('responses_sent', 0)}\n"
                f"👥 کاربران: {st.get('users_interacted', 0)} | ⚠️ خطا: {st.get('errors_count', 0)}\n🏷 نسخه: {st.get('version', 'XL-7.0')}")

    def acct_kb(a, uid):
        aid = a["id"]
        on = bool(a["enabled"])
        kb = [[B("⏸ خاموش" if on else "▶️ روشن", f"m:{'off' if on else 'on'}:{aid}"), B("🔄 ریستارت", f"m:rs:{aid}")],
              [B("⏳ اشتراک (تمدید/کاهش)", f"m:ext:{aid}"), B("📜 لاگ و خطا", f"m:lg:{aid}")]]
        if mgr.is_owner(uid):
            kb.append([B("🔁 پلن", f"m:tchg:{aid}"), B("🔑 کد ورود", f"m:cd:{aid}"), B("💾 بکاپ", f"m:abk:{aid}")])
            kb.append([B("✅ آزادسازی" if a["blocked"] else "🚫 مسدود", f"m:blk:{aid}"), B("🗑 حذف", f"m:delq:{aid}")])
        kb.append([B("📖 راهنما", f"m:ah:{aid}"), B("🔙 لیست", "m:al:0"), B("🏠 خانه", "m:home")])
        return KB(kb)

    async def show(cq, text, kb=None):
        try:
            await cq.edit_message_text(text, reply_markup=kb)
        except MessageNotModified:
            pass

    def code_text(a, codes):
        head = f"🔑 <b>کد ورود اکانت</b>\n📱 {esc(a['phone'])} | @{esc(a['username'] or '-')}\n\n"
        if not codes:
            return head + ("❌ هیچ کد ورودی در پیام‌های تلگرام این اکانت پیدا نشد.\n\n"
                           "ابتدا در تلگرام خودت (دستگاه/برنامه‌ی جدید) شماره‌ی این اکانت را وارد کن تا تلگرام کد بفرستد، "
                           "چند ثانیه صبر کن و دوباره «دریافت مجدد» را بزن.")
        lines = []
        for i, c in enumerate(codes):
            fresh = c["age"] < 300
            when = fdate(datetime.fromtimestamp(c["ts"], timezone.utc))
            state = "✅ تازه" if fresh else "⚠️ قدیمی (احتمالاً منقضی شده)"
            lines.append(f"{'👉 ' if i == 0 else ''}کد: <code>{c['code']}</code>\n🕓 {when} — {fdur(c['age'])} پیش — {state}")
        return (head + "\n\n".join(lines) + "\n\n📌 برای گرفتن کد جدید: اول در تلگرام درخواست ورود بده، بعد «دریافت مجدد».\n"
                "🔐 اگر اکانت رمز دومرحله‌ای دارد، همان رمز خودت را جدا وارد کن (از اینجا قابل دریافت نیست).\n"
                "⚠️ این کد را به هیچ‌کس نده.")

    _BG = set()                                  # نگه‌داشتن ارجاع تسک‌های پس‌زمینه (جلوگیری از جمع‌شدن توسط GC)
    _DEAD = ("AuthKeyUnregistered", "SessionRevoked", "SessionExpired", "AuthKeyInvalid", "UserDeactivated", "UserDeactivatedBan", "سشن نامعتبر")

    async def run_react(uid, target, msg_id, emoji):
        shown = emoji or "🎲 تصادفی"
        await bot.send_message(uid, f"⏳ آماده‌سازی اکانت‌ها و ری‌اکشن {shown} ...")
        try:
            ok, bad = await mgr.react_all(target, msg_id, emoji)
        except Exception as e:
            log_error("react_run", e)
            return await bot.send_message(uid, f"❌ خطا: {esc(str(e)[:200])}")
        txt = f"🥰 <b>نتیجه‌ی ری‌اکشن {shown}</b>\n✅ موفق: {len(ok)}\n❌ ناموفق: {len(bad)}"
        if bad:
            txt += "\n\n" + "\n".join(f"• {esc(l)}: {esc(r)}" for l, r in bad[:15])
            if len(bad) > 15:
                txt += f"\n… و {len(bad) - 15} مورد دیگر"
        await bot.send_message(uid, txt, reply_markup=KB([[B("🏠", "m:home")]]))

    def rx_keyboard():
        rows, row = [], []
        for i, e in enumerate(RX_STD):
            row.append(B(e, f"m:rxe:{i}"))
            if len(row) == 8:
                rows.append(row); row = []
        if row: rows.append(row)
        rows.append([B("🎲 تصادفی (هر اکانت یکی)", "m:rxe:r")])
        rows.append([B("❌ انصراف", "m:home")])
        return KB(rows)

    def export_account(aid):
        return json.dumps({
            "account": {k: v for k, v in (db.get_account(aid) or {}).items()},
            "settings": db.get_cfg(aid), "replies": db.list_rules(aid), "jobs": db.list_jobs(aid),
            "relations": db.list_relations(aid), "reactions": db.list_reactions(aid),
        }, ensure_ascii=False, indent=1, default=str)

    # ------------------------------------------------------------ messages
    @bot.on_message(filters.private & filters.incoming & ~filters.service)
    async def on_private(_, m):
        uid = m.from_user.id if m.from_user else 0
        if not mgr.is_admin(uid) and db.is_banned(uid):
            return await m.reply_text("⛔ شما از این ربات محروم شده‌اید.")
        if not mgr.is_admin(uid):
            if not public_on():
                if not await gate_join(uid, m.reply_text):
                    return
                t, kb = user_view(uid)
                return await m.reply_text(t, reply_markup=kb)
            return await public_private(m, uid)
        text = (m.text or "").strip()
        if mgr.is_owner(uid) and text.startswith("/snow"):
            return await m.reply_text(snow_owner_cmd(text))
        if text.startswith("/start") or text in ("/panel", "پنل", "/cancel"):
            _s0 = STATE.pop(uid, None)
            if _s0 and _s0.get("step") == "code":
                await mgr.abort_login(_s0["aid"])
            db.snow_init_schema()
            t, kb = main_menu(uid)      # مالک/ادمین پنل مخصوص خودشان را می‌بینند (دکمهٔ «🏠 پنل کاربری» آن را به پنل عادی می‌برد)
            return await m.reply_text(t, reply_markup=kb)
        st = STATE.get(uid)
        if st and st.get("step") == "gatead" and mgr.is_owner(uid) and (getattr(m, "forward_from_chat", None) or text):
            return await handle_state(m, uid, st, text)
        if not st or not text:
            t, kb = main_menu(uid)
            return await m.reply_text(t, reply_markup=kb)
        try:
            await handle_state(m, uid, st, text)
        except FloodWait as e:
            await m.reply_text(f"⏳ محدودیت تلگرام؛ {e.value} ثانیه بعد تلاش کن.")
        except Exception as e:
            log_error("bot_state", e)
            await m.reply_text(f"❌ خطا: {esc(str(e)[:200])}")

    async def handle_state(m, uid, st, text):
        step = st["step"]
        if step == "phone":
            try:
                aid = await mgr.begin_login(text, uid)
            except PhoneNumberInvalid:
                return await m.reply_text("❌ شماره نامعتبر است. مثال: +989120000000")
            STATE[uid] = {"step": "code", "aid": aid}
            return await m.reply_text("‼️ <b>اخطار قبل از وارد کردن کد</b>\n"
                                      "اگر کد را <b>پیوسته و بدون فاصله</b> بفرستید، تلگرام آن را منقضی می‌کند و ورود شکست می‌خورد.\n"
                                      "حتماً کد را <b>با فاصله بین رقم‌ها</b> بفرستید. نمونه: <code>2 4 5 6 7</code>\n\n"
                                      "📨 کد ورود به تلگرام آن اکانت ارسال شد؛ همین حالا با فاصله بفرستید.\n/cancel = انصراف")
        if step == "code":
            try:
                acc = await mgr.finish_login(st["aid"], code=text)
            except SessionPasswordNeeded:
                STATE[uid] = {"step": "password", "aid": st["aid"]}
                return await m.reply_text("🔐 رمز دو مرحله‌ای اکانت را بفرست:")
            except (PhoneCodeInvalid, PhoneCodeExpired):
                # کد اشتباه یا سوخته: هیچ‌چیز ثبت نمی‌شود و ربات مثل «تازه استارت‌شده» برمی‌گردد؛ شماره باید از اول وارد شود
                await mgr.abort_login(st["aid"])
                STATE.pop(uid, None)
                t, kb = main_menu(uid) if mgr.is_admin(uid) else public_home(uid)
                return await m.reply_text("❌ کد اشتباه یا منقضی بود و چیزی ثبت نشد.\n"
                                          "برای ورود دوباره، از اول شماره را وارد کن و این بار کد را <b>با فاصله بین رقم‌ها</b> بفرست (مثلاً <code>2 4 5 6 7</code>).\n\n" + t,
                                          reply_markup=kb)
            STATE.pop(uid, None)
            return await after_login(m, acc)
        if step == "password":
            try:
                acc = await mgr.finish_login(st["aid"], password=text)
            except PasswordHashInvalid:
                return await m.reply_text("❌ رمز اشتباه است.")
            STATE.pop(uid, None)
            return await after_login(m, acc)
        if step == "cfg" and mgr.is_owner(uid):
            key, label, kind = CFG_ITEMS[st["i"]]
            val = text.strip()
            if kind == "int":
                val = val.translate(FA2EN)
                if not val.isdigit():
                    return await m.reply_text("فقط عدد بفرست.")
                if key in ("snow_fee_pct", "snow_transfer_fee") and int(val) > 50:
                    return await m.reply_text("حداکثر ۵۰٪ است.")
            elif val == "-":
                val = ""
            if key == "snow_ton_wallet" and val:
                if not self_ton.valid_address(val):
                    return await m.reply_text("❌ آدرس TON معتبر نیست (۴۸ کاراکتر، شروع با UQ یا EQ).")
                db.set_config("snow_ton_since", int(time.time()) - 72 * 3600)     # واریزهای ۷۲ ساعت اخیر هم (فقط با ممو درست) بررسی می‌شوند
            db.set_config(key, val)
            STATE.pop(uid, None)
            t, kb = pub_panel()
            return await m.reply_text("✅ ذخیره شد.\n\n" + t, reply_markup=kb)
        if step == "ufind" and mgr.is_admin(uid):
            found = db.find_users(text)
            if not found:
                return await m.reply_text("❌ کاربری پیدا نشد. آیدی عددی، @یوزرنیم، شمارهٔ اکانت (مثل +98912…) یا نام را بفرست؛ /cancel = انصراف")
            STATE.pop(uid, None)
            if len(found) == 1:
                t, kb = user_page(found[0]["user_id"])
                return await m.reply_text(t, reply_markup=kb)
            return await m.reply_text(f"🔎 {len(found)} کاربر پیدا شد؛ یکی را انتخاب کن:", reply_markup=KB(
                [[B(f"{(r['name'] or r['username'] or r['user_id'])[:18]} · {r['user_id']}" + (f" · {r['phone']}" if r['phone'] else ""), f"m:ud:{r['user_id']}:0")] for r in found]
                + [[B("🏠", "m:home")]]))
        if step == "snowadj" and mgr.is_owner(uid):
            v = text.translate(FA2EN).strip()
            if not v.isdigit() or not 1 <= int(v) <= 10_000_000:
                return await m.reply_text("فقط یک عدد مثبت (۱ تا ۱۰٬۰۰۰٬۰۰۰) بفرست.")
            applied, bal = db.snow_owner_adjust(st["uid"], int(v) * (1 if st["sign"] == "+" else -1), uid)
            db.log_activity("snow_adjust", f"{applied:+d} for {st['uid']} by {uid}")
            STATE.pop(uid, None)
            t, kb = user_page(st["uid"], st.get("aid") or None)
            return await m.reply_text(f"✅ {'اضافه شد' if applied > 0 else 'کسر شد'}: <b>{abs(applied)}</b> ❄️ (موجودی جدید: {bal})" + ("" if applied else " — موجودی صفر بود") + "\n\n" + t, reply_markup=kb)
        if step == "daysadj" and mgr.is_admin(uid):
            v = text.translate(FA2EN).strip().replace("−", "-")
            if not re.fullmatch(r"[+-]?\d{1,4}", v) or int(v) == 0:
                return await m.reply_text("یک عدد صحیح بفرست (مثلاً 15 یا -3).")
            s_ = await apply_days(st["aid"], int(v), uid)
            STATE.pop(uid, None)
            t, kb = user_page(st["uid"], st["aid"])
            return await m.reply_text(f"✅ اشتراک {int(v):+d} روز شد؛ اکنون: {s_['days']} روز مانده.\n\n" + t, reply_markup=kb)
        if step == "lbl" and mgr.is_owner(uid):
            txt_ = text.strip()
            if not txt_ or len(txt_) > 64:
                return await m.reply_text("متن باید بین ۱ تا ۶۴ نویسه باشد.")
            db.set_plan_label(st["tier"], txt_)
            if str(db.get_setting(f"plan_lbl_on:{st['tier']}", "")) == "":
                db.set_setting(f"plan_lbl_on:{st['tier']}", "1")        # اولین‌بار که متن می‌گذارد روشن هم می‌شود
            STATE.pop(uid, None)
            asyncio.create_task(mgr.sync_labels())
            t, kb = labels_view(st["tier"])
            return await m.reply_text("✅ ذخیره شد.\n\n" + t, reply_markup=kb)
        if step == "price" and mgr.is_owner(uid):
            v = text.translate(FA2EN).strip()
            if not v.isdigit() or int(v) > 10_000_000:
                return await m.reply_text("فقط عدد بفرست (۰ = غیرفعال).")
            db.set_config(f"price:{db.TIER_CODE[st['tier']]}:{st['days']}", int(v))
            STATE.pop(uid, None)
            t, kb = price_panel(st["tier"])
            return await m.reply_text("✅ ذخیره شد.\n\n" + t, reply_markup=kb)
        if step == "xfer_to":
            found = [r for r in db.snow_find_users(text) if r["user_id"] != uid]
            if not found:
                return await m.reply_text("❌ کاربری با این مشخصات پیدا نشد. گیرنده باید ربات را استارت کرده باشد؛ آیدی عددی دقیق‌تر است.")
            if len(found) == 1:
                r = found[0]
                STATE[uid] = {"step": "xfer_amt", "to": r["user_id"], "to_name": r.get("name") or str(r["user_id"])}
                return await m.reply_text(f"👤 گیرنده: <b>{esc(r.get('name') or r['user_id'])}</b> (<code>{r['user_id']}</code>)\nمقدار برف را بفرست (موجودی تو: {db.snow_balance(uid)}):")
            return await m.reply_text("چند نفر پیدا شد؛ یکی را انتخاب کن:",
                                      reply_markup=KB([[B(f"{(r.get('name') or r['user_id'])[:20]} · {r['user_id']}", f"u:xto:{r['user_id']}")] for r in found[:6]]))
        if step == "xfer_amt":
            v = text.translate(FA2EN).strip()
            if not v.isdigit() or int(v) < 1:
                return await m.reply_text("فقط یک عدد مثبت بفرست.")
            amt, fee = int(v), int(v) * cfgi("snow_transfer_fee", 0) // 100
            if db.snow_balance(uid) < amt + fee:
                return await m.reply_text(f"برف کافی نداری؛ موجودی: {db.snow_balance(uid)}" + (f" (کارمزد {fee})" if fee else ""))
            STATE[uid] = {"step": "xfer_ok", "to": st["to"], "amt": amt}
            return await m.reply_text(f"🔁 ارسال <b>{amt}</b> ❄️ به <b>{esc(st['to_name'])}</b>" + (f"\n🏦 کارمزد: {fee}" if fee else "") + "\nتأیید می‌کنی؟",
                                      reply_markup=KB([[B("✅ تأیید و ارسال", "u:xok"), B("❌ انصراف", "u:home")]]))
        if step == "gatead" and mgr.is_owner(uid):
            res = await gate_add(m, text)
            if res.startswith("✅") or "قبلاً" in res:
                STATE.pop(uid, None)
                t, kb = await gate_panel()
                return await m.reply_text(res + "\n\n" + t, reply_markup=kb)
            return await m.reply_text(res)
        if step == "tonhash":
            if db.snow_ton_submit(st["oid"], uid, text):
                STATE.pop(uid, None)
                try:
                    await bot.send_message(mgr.owner_id, f"💎 پرداخت TON\nکاربر: <code>{uid}</code>\nسفارش #{st['oid']}\nرسید: <code>{esc(text[:200])}</code>",
                                           reply_markup=KB([[B("✅ تأیید", f"t:ok:{st['oid']}"), B("❌ رد", f"t:no:{st['oid']}")]]))
                except Exception as e:
                    log_error("ton_notify_owner", e)
                return await m.reply_text("✅ رسید ثبت شد؛ بعد از تأیید مالک برف اضافه می‌شود.")
            STATE.pop(uid, None)
            return await m.reply_text("این سفارش دیگر قابل ثبت رسید نیست.")
        if step == "rxlink" and mgr.is_owner(uid):
            tgt = parse_tg_link(text)
            if not tgt:
                return await m.reply_text("❌ لینک معتبر نیست. مثال:\n<code>https://t.me/channel/123</code> یا <code>https://t.me/c/123456789/45</code>")
            found = await mgr.post_reactions(tgt[0], tgt[1])
            STATE[uid] = {"step": "rxpick", "target": tgt[0], "msg": tgt[1], "found": [f[1] for f in found]}
            kb = rx_keyboard()
            head = "✅ پیام پیدا شد. ری‌اکشن را انتخاب کن.\n"
            if found:
                rows, row = [], []
                for i, (label, val, cnt) in enumerate(found[:24]):
                    row.append(B(label + (f" {cnt}" if cnt else ""), f"m:rxf:{i}"))
                    if len(row) == 4:
                        rows.append(row); row = []
                if row: rows.append(row)
                kb = KB(rows + kb.inline_keyboard)
                head += "👇 ری‌اکشن‌های موجود/مجاز روی این پست (💎 = سفارشی/پریمیوم) بالاست؛ بقیهٔ ایموجی‌ها پایین.\n"
            else:
                head += "ℹ️ ری‌اکشن‌های روی پست خوانده نشد (اکانتِ روشنی به آن چت دسترسی ندارد)؛ از لیست پایین انتخاب کن.\n"
            return await m.reply_text(head + "می‌توانی ایموجی یا آیدی عددی ایموجی پریمیوم را هم مستقیم بفرستی. "
                                      "هر اکانت اگر Telegram اجازه بدهد (حتی غیرپریمیوم برای ری‌اکشن‌های مجازِ چت) می‌زند؛ بقیه در گزارش می‌آیند.",
                                      reply_markup=kb)
        if step in ("rxpick", "rxemoji") and mgr.is_owner(uid):
            STATE.pop(uid, None)
            return asyncio.create_task(run_react(uid, st["target"], st["msg"], text.split()[0]))
        if step == "addadmin" and mgr.is_owner(uid):
            if not text.lstrip("-").isdigit():
                return await m.reply_text("آیدی عددی ادمین را بفرست.")
            db.add_admin(int(text), uid)
            STATE.pop(uid, None)
            return await m.reply_text("✅ ادمین اضافه شد.", reply_markup=KB([[B("👥 ادمین‌ها", "m:adm")]]))
        if step == "support" and mgr.is_owner(uid):
            db.set_config("support_channel", "" if text == "-" else text)
            STATE.pop(uid, None)
            return await m.reply_text("✅ کانال پشتیبانی ثبت شد.", reply_markup=KB([[B("🏠", "m:home")]]))

    async def after_login(m, acc):
        aid = acc["id"]
        if not mgr.is_admin(m.from_user.id) and acc.get("user_id") != m.from_user.id:
            await mgr.remove_account(aid)
            return await m.reply_text("⛔ این شماره مال حساب تلگرام دیگری است. سلف فقط روی <b>همان حسابی که با ربات چت می‌کند</b> فعال می‌شود؛ "
                                      "با خودِ حساب خودت وارد ربات شو و شمارهٔ همان را بفرست.")
        if not mgr.is_admin(m.from_user.id):
            t, kb = acc_user_view(acc)
            return await m.reply_text(f"✅ اکانت <b>{esc(acc['phone'])}</b> وصل شد. برای روشن شدن سلف یک پلن بخر.\n\n" + t, reply_markup=kb)
        kb = [[B(f"{d} روزه", f"m:extd:{aid}:{d}") for d in PLANS[:3]], [B(f"{d} روزه", f"m:extd:{aid}:{d}") for d in PLANS[3:]],
              [B("⏭ بدون اشتراک", f"m:a:{aid}")]]
        if mgr.is_owner(m.from_user.id):
            kb.insert(0, [B("Normal", f"m:tier:{aid}:normal"), B("Pro", f"m:tier:{aid}:pro")])
            kb.insert(1, [B("Pro Max", f"m:tier:{aid}:promax")] + ([B("⭐ VIP", f"m:tier:{aid}:vip")] if TIER_GOLD else []))
        await m.reply_text(f"✅ اکانت <b>{esc(acc['phone'])}</b> (@{esc(acc['username'] or '-')}) وصل شد.\n"
                           "پلن اشتراک را انتخاب کن تا سلف روشن شود.\n🏷 پلن فعلاً: Normal" + (" (با دکمه‌های بالا Normal/Pro/Pro Max/VIP را انتخاب کن)" if mgr.is_owner(m.from_user.id) else "") + ":", reply_markup=KB(kb))

    # ------------------------------------------------------------ قیمت پلن‌ها (مالک)
    def price_panel(tier=None):
        if tier is None:
            lines = ["💰 <b>قیمت پلن‌ها</b> (به برف)", "پلن را انتخاب کن تا قیمت هر مدت را تعیین کنی. قیمت ۰ یا خالی = آن مدت برای کاربران نمایش داده نمی‌شود.", ""]
            for t in db.TIERS:
                lines.append(f"• {db.TIER_TITLE[t]}: " + (" · ".join(f"{d}روز {price_of(t, d)}" for d in PUB_DAYS if price_of(t, d)) or "—"))
            kb = [[B(db.TIER_TITLE[t], f"m:pr:{t}") for t in db.TIERS[:2]], [B(db.TIER_TITLE[t], f"m:pr:{t}") for t in db.TIERS[2:]], [B("🔙", "m:pub")]]
            return "\n".join(lines), KB(kb)
        lines = [f"💰 <b>قیمت پلن {db.TIER_TITLE[tier]}</b> (برف)", ""]
        kb, row = [], []
        for d in PUB_DAYS:
            pr = price_of(tier, d)
            lines.append(f"• {d} روزه: <b>{pr or '—'}</b>")
            row.append(B(f"✏️ {d} روز", f"m:prset:{tier}:{d}"))
            if len(row) == 3:
                kb.append(row); row = []
        if row:
            kb.append(row)
        kb.append([B("🔙", "m:pr")])
        return "\n".join(lines), KB(kb)

    # ------------------------------------------------------------ جستجوی کاربر (پنل مالک)
    def user_page(uid, aid=None):
        db.snow_init_schema()
        rec = db.snow_user(uid) or {}
        accs = [x for x in db.accounts_of_user(uid) if x["user_id"] == uid or not x["user_id"]]
        sel = next((x for x in accs if x["id"] == aid), accs[0] if accs else None)
        name = rec.get("name") or (sel and (sel["first_name"] or "")) or str(uid)
        uname = rec.get("username") or (sel and sel["username"]) or ""
        owner = None
        lines = [f'👤 <a href="tg://user?id={uid}">{esc(name)}</a>',
                 f"🆔 <code>{uid}</code>" + (f" · @{esc(uname)}" if uname else ""),
                 f"❄️ برف: <b>{db.snow_balance(uid)}</b> · 👥 دعوت‌شده: <b>{db.snow_invited_count(uid)}</b>",
                 "🚫 <b>محروم از ربات</b>" if db.is_banned(uid) else "✅ دسترسی آزاد"]
        if rec.get("joined_at"):
            lines.append(f"📅 عضویت در ربات: {fdate(datetime.fromtimestamp(rec['joined_at'], timezone.utc))}")
        if not accs:
            lines.append("\n📱 هنوز اکانتی ندارد.")
        for x in accs:
            sinfo = db.sub_info(x["id"])
            on = mgr.icon_of(x["id"], x)
            mark = "👉 " if sel and x["id"] == sel["id"] else ""
            lines.append(f"\n{mark}📱 شماره اکانت: <code>{esc(x['phone'])}</code> {on}{' ⛔ مسدود' if x['blocked'] else ''}\n"
                         f"   🏷 پلن: <b>{db.TIER_TITLE[db.tier_of(x['id'])]}</b> · اشتراک: "
                         + (f"<b>{sinfo['days']} روز مانده</b> (تا {fdate(sinfo['expire'])})" if sinfo["active"] else "<b>منقضی</b>")
                         + f" · نام اشتراک: {esc(sinfo['plan'])}")
        kb = []
        if len(accs) > 1:
            kb.append([B(("👉 " if sel and x["id"] == sel["id"] else "") + x["phone"], f"m:ud:{uid}:{x['id']}") for x in accs[:3]])
        a_ = sel["id"] if sel else 0
        is_owner_ = True      # دکمه‌های حساس را پایین‌تر برای ادمین حذف می‌کنیم (در manager_cb هم دوباره چک می‌شود)
        kb.append([B("➖ کسر برف", f"m:uk:sn-:{uid}"), B("➕ افزودن برف", f"m:uk:sn+:{uid}")])
        if sel:
            kb.append([B("🔑 کد ورود", f"m:cd:{a_}"), B("🔁 پلن", f"m:uk:tier:{uid}:{a_}")])
            kb.append([B(f"➕{n} روز", f"m:uk:dx:{uid}:{a_}:{n}") for n in (1, 7, 30)] + [B("➖7 روز", f"m:uk:dx:{uid}:{a_}:-7"), B("✏️ دلخواه", f"m:uk:dc:{uid}:{a_}")])
            kb.append([B("⌛ منقضی کردن", f"m:uk:exp:{uid}:{a_}"), B("✂️ قطع سشن", f"m:uk:cutq:{uid}:{a_}")])
        kb.append([B("✅ آزاد کردن کاربر" if db.is_banned(uid) else "🚫 محروم کردن", f"m:uk:ban:{uid}")])
        kb.append([B("🔎 جستجوی دیگر", "m:uf"), B("🏠 خانه", "m:home")])
        return "\n".join(lines), KB(kb)

    OWNER_UK = {"sn-", "sn+", "tier", "tset", "cutq", "cut", "ban", "exp"}     # بقیه (روز اشتراک) برای ادمین هم آزاد است

    async def apply_days(aid, days, by):
        s_ = db.add_days(aid, days, f"{days} روزه" if days > 0 else None)
        db.log_activity("subscription", f"{days:+d} days by {by}", aid)
        if s_["active"]:
            await mgr.start_account(aid)                     # ON/OFF انتخابیِ کاربر دست‌نخورده می‌ماند
        else:
            await mgr.stop_account(aid, "expired")
            await mgr.start_account(aid)                     # آماده‌به‌کار برای ری‌اکشن (اگر سوئیچ روشن باشد)
        return s_

    # ------------------------------------------------------------ سلف‌ساز عمومی: برف، دروازه، خرید، قمار
    def public_on():
        """دو شرط: مالک مادر اجازه داده (ALLOW_PUBLIC_SELF) و مالک سلف‌ساز «عمومی» را روشن کرده."""
        return os.environ.get("ALLOW_PUBLIC_SELF", "0") == "1" and not TIER_NORMAL and db.get_config("public_mode", "0") == "1"

    def cfgi(key, default=0):
        try:
            return int(db.get_config(key, str(default)) or default)
        except ValueError:
            return default

    def cfg_label(key):
        for k, t, _ in CFG_ITEMS:
            if k == key:
                return t
        return key

    SNOW_ALIAS = {"daily": "snow_daily", "ref": "snow_invite_reward", "fee": "snow_fee_pct", "ton": "snow_per_ton"}

    def snow_owner_cmd(text):
        """/snow ← وضعیت | /snow daily|ref|fee|ton N | /snow grant <آیدی> <مبلغ>"""
        parts = text.split()
        if len(parts) == 4 and parts[1] == "grant" and parts[2].isdigit() and parts[3].isdigit():
            amt = int(parts[3])
            if not 1 <= amt <= 1000000:
                return "مبلغ باید بین ۱ تا ۱٬۰۰۰٬۰۰۰ باشد."
            db.snow_init_schema()
            db.snow_credit(int(parts[2]), amt, "owner_grant", f"grant:{parts[2]}:{time.time_ns()}")
            return f"✅ {amt} برف به {parts[2]} اضافه شد."
        if len(parts) == 3 and parts[1] in SNOW_ALIAS and parts[2].isdigit():
            if parts[1] == "fee" and int(parts[2]) > 50:
                return "کمیسیون حداکثر ۵۰٪ است."
            db.set_config(SNOW_ALIAS[parts[1]], int(parts[2]))
            return "✅ ذخیره شد."
        return ("فرمت: /snow daily N | /snow ref N | /snow fee N | /snow ton N | /snow grant آیدی مبلغ\n"
                "بقیهٔ تنظیمات (قیمت‌ها، دروازه، کیف TON) از «🌐 سلف‌ساز عمومی» در پنل.")

    def pub_panel():
        st = db.snow_stats()
        on = db.get_config("public_mode", "0") == "1"
        lines = ["🌐 <b>سلف‌ساز عمومی</b>", f"وضعیت: {'🟢 عمومی' if on else '🔒 خصوصی'}",
                 f"👥 کاربران: {st['users']} | ❄️ مجموع برف: {st['total']}",
                 f"⏳ در انتظار تأیید: VIP {st['vip_pending']}" + (f" | TON (قدیمی) {st['ton_pending']}" if st['ton_pending'] else ""),
                 "💎 خرید برف با TON: " + ("🟢 خودکار فعال" if self_ton.enabled() else "🔴 خاموش (نرخ و آدرس کیف TON را ثبت کنید)")
                 + (f" | آخرین اتصال: {self_ton.STATE['provider']}" if self_ton.STATE["ok"] else "")
                 + (f"\n🔴 خطای TON: {esc(self_ton.STATE['err'])}" if self_ton.STATE["err"] else ""),
                 f"🔖 پیشوند ممو این ربات: <code>{db.snow_memo_prefix()}</code> (هر کاربر ممو اختصاصی دارد؛ واریز بدون تأیید مالک و بر اساس نرخ شما شارژ می‌شود)", ""]
        for k, t, kind in CFG_ITEMS:
            v = db.get_config(k, "")
            lines.append(f"{t}: <code>{esc(v) if v else '—'}</code>")
        lines.append("💰 قیمت پلن‌ها: " + " | ".join(f"{db.TIER_TITLE[t]} {sum(1 for d_ in PUB_DAYS if price_of(t, d_) > 0)}/{len(PUB_DAYS)}" for t in db.TIERS))
        lines.append("\nقیمت ۰ یا خالی = آن گزینه برای کاربران نمایش داده نمی‌شود.")
        cap_on, ph_on = db.get_config("gate_captcha", "0") == "1", db.get_config("gate_phone", "0") == "1"
        lines += ["", "🔒/🌐 <b>حالت</b> — خصوصی (فقط شما) یا عمومی (کاربران با برف سلف می‌خرند)",
                  "💰 <b>قیمت پلن‌ها</b> — قیمت هر پلن و مدت به برف · 🧩 <b>کپچا</b> و 📱 <b>تأیید شماره</b> — ضد ربات برای کاربران جدید",
                  "⚡ <b>قمار</b> — فوری (برنده با اولین شرکت) یا ۶۰ ثانیه‌ای · پایین: مقادیر برف، کیف TON و کارمزدها"]
        kb = [[B("🔒 خصوصی کردن" if on else "🌐 عمومی کردن", "m:pubtog"), B("💰 قیمت پلن‌ها", "m:pr")],
              [B("🧩 کپچا: " + ("روشن" if cap_on else "خاموش"), "m:gate:captcha"), B("📱 تأیید شماره: " + ("روشن" if ph_on else "خاموش"), "m:gate:phone")],
              [B("⚡ قمار: " + ("فوری" if instant_mode() else "۶۰ ثانیه‌ای"), "m:gmode")]]
        row = []
        for i, (k, t, kind) in enumerate(CFG_ITEMS):
            row.append(B(t, f"m:cfg:{i}", "primary"))
            if len(row) == 2:
                kb.append(row); row = []
        if row:
            kb.append(row)
        kb.append([B("🔙 تنظیمات", "m:set")])
        return "\n".join(lines), KB(kb)

    # ---- جوین اجباری: لیست کانال‌ها (JSON) با وضعیت دسترسی ربات
    def gate_items():
        raw = db.get_config("gate_list", "")
        if raw:
            try:
                return [x for x in json.loads(raw) if x.get("ref")]
            except Exception:
                return []
        legacy = [c.strip() for c in db.get_config("gate_channels", "").split(",") if c.strip()]
        return [{"ref": c, "title": c, "link": ("https://t.me/" + c.lstrip("@")) if not c.lstrip("-").isdigit() else ""} for c in legacy]

    def gate_save(items):
        db.set_config("gate_list", json.dumps(items, ensure_ascii=False))

    def gate_on():
        return db.get_config("gate_join_on", "1") == "1" and bool(gate_items())

    def chat_target(ref):
        ref = str(ref)
        return int(ref) if ref.lstrip("-").isdigit() else ref

    async def bot_is_admin_in(ref):
        try:
            me = await bot.get_me()
            mem = await bot.get_chat_member(chat_target(ref), me.id)
            return str(getattr(mem, "status", "")).split(".")[-1].upper() in ("ADMINISTRATOR", "OWNER", "CREATOR")
        except Exception:
            return False

    WARNED = {}

    async def warn_owner_gate(ref, err):
        if time.time() - WARNED.get(ref, 0) < 3600:
            return
        WARNED[ref] = time.time()
        try:
            await bot.send_message(mgr.owner_id, f"⚠️ جوین اجباری برای <code>{esc(str(ref))}</code> کار نمی‌کند: ربات باید در آن کانال <b>ادمین</b> باشد.\n"
                                                 f"تا آن موقع کاربران بدون بررسی رد می‌شوند.\n<code>{esc(str(err)[:120])}</code>")
        except Exception:
            pass

    async def gate_missing(uid):
        """کانال‌هایی که کاربر هنوز عضوشان نیست."""
        missing = []
        if db.get_config("gate_join_on", "1") != "1":
            return missing
        for it in gate_items():
            try:
                mem = await bot.get_chat_member(chat_target(it["ref"]), uid)
                if str(getattr(mem, "status", "")).split(".")[-1].upper() in ("LEFT", "BANNED"):
                    missing.append(it)
            except UserNotParticipant:
                missing.append(it)
            except Exception as e:           # ربات در کانال ادمین نیست؛ کاربر قفل نمی‌شود ولی مالک خبردار می‌شود
                log_error("gate_join", e)
                await warn_owner_gate(it["ref"], e)
        return missing

    async def gate_join(uid, send):
        missing = await gate_missing(uid)
        if not missing:
            return True
        kb = [[Bt("📣 عضویت در " + (it.get("title") or str(it["ref"]))[:30], url=it["link"])] for it in missing if it.get("link")]
        kb.append([B("✅ عضو شدم، ادامه", "u:chk")])
        await send("📣 <b>برای استفاده از ربات اول در کانال‌های زیر عضو شو</b>\n"
                   + "\n".join("• " + esc(it.get("title") or str(it["ref"])) for it in missing)
                   + "\n\nبعد از عضویت دکمهٔ «عضو شدم» را بزن.", reply_markup=KB(kb))
        return False

    async def gate(uid, send):
        """True اگر کاربر همهٔ شرط‌ها را گذرانده؛ وگرنه صفحهٔ لازم را با send نشان می‌دهد."""
        if mgr.is_admin(uid):
            return True
        if not await gate_join(uid, send):
            return False
        rec = db.snow_user(uid) or {}
        if db.get_config("gate_captcha", "0") == "1" and not rec.get("captcha_ok"):
            a, b = random.randint(2, 9), random.randint(2, 9)
            ans = a + b
            opts = {ans}
            while len(opts) < 4:
                opts.add(random.randint(4, 20))
            opts = sorted(opts)
            random.shuffle(opts)
            STATE[uid] = {"step": "cap", "ans": ans}
            await send(f"🧩 برای اثبات انسان بودن: {a} + {b} = ؟", reply_markup=KB([[B(str(o), f"u:cap:{o}") for o in opts]]))
            return False
        if db.get_config("gate_phone", "0") == "1" and not rec.get("phone_ok"):
            await send("📱 برای ادامه، شمارهٔ خودت را با دکمهٔ زیر بفرست (فقط شمارهٔ همین حساب پذیرفته می‌شود).",
                       reply_markup=ReplyKeyboardMarkup([[KeyboardButton("📱 ارسال شمارهٔ من", request_contact=True)]],
                                                        resize_keyboard=True, one_time_keyboard=True))
            return False
        return True

    async def gate_panel():
        items = gate_items()
        on = db.get_config("gate_join_on", "1") == "1"
        lines = ["📣 <b>جوین اجباری</b>", f"وضعیت: {'🟢 روشن' if on else '🔴 خاموش'} | کانال‌ها: {len(items)}", ""]
        kb = []
        for i, it in enumerate(items):
            ok = await bot_is_admin_in(it["ref"])
            lines.append(f"{'✅' if ok else '⚠️'} {esc(it.get('title') or it['ref'])} — <code>{esc(str(it['ref']))}</code>" + ("" if ok else "  ← ربات ادمین نیست"))
            kb.append([B(f"🗑 حذف {(it.get('title') or str(it['ref']))[:22]}", f"m:jndel:{i}")])
        if not items:
            lines.append("هنوز کانالی اضافه نشده؛ کاربران بدون جوین وارد می‌شوند.")
        lines.append("\nℹ️ ربات باید در هر کانال <b>ادمین</b> باشد تا عضویت را بررسی کند. "
                     "کانال خصوصی: لینک دعوتش را بعد از آیدی بفرست، یا یک پیام از کانال فوروارد کن.")
        kb.insert(0, [B("🔴 خاموش کردن" if on else "🟢 روشن کردن", "m:jntog"), B("🔄 بررسی دوباره", "m:jn")])
        kb.insert(1, [B("➕ افزودن کانال", "m:jnadd")])
        kb.append([B("🔙 تنظیمات", "m:set")])
        return "\n".join(lines), KB(kb)

    async def gate_add(m, text):
        """ورودی: @یوزرنیم | لینک t.me/... | آیدی -100… (+ لینک دعوت اختیاری) | پیام فورواردشده از کانال."""
        link = ""
        ref = None
        fc = getattr(m, "forward_from_chat", None)
        if fc:
            ref = fc.id
        else:
            parts = (text or "").split()
            for p_ in parts:
                mt = re.search(r"(?:t\.me|telegram\.me)/\+([\w-]+)|(?:t\.me|telegram\.me)/joinchat/([\w-]+)", p_)
                if mt:
                    link = p_ if p_.startswith("http") else "https://" + p_
                    continue
                mt = re.search(r"(?:t\.me|telegram\.me)/([A-Za-z][\w]{3,})", p_)
                if mt and ref is None:
                    ref = "@" + mt.group(1)
                elif p_.startswith("@") and ref is None:
                    ref = p_
                elif re.fullmatch(r"-?\d{5,}", p_) and ref is None:
                    ref = int(p_) if p_.startswith("-") else int("-100" + p_)
            if ref is None and link:
                return "برای کانال خصوصی آیدی عددی (مثل <code>-1001234567890</code>) را هم بفرست یا یک پیامش را فوروارد کن."
        if ref is None:
            return "❌ فرمت نامعتبر. مثال: <code>@mychannel</code> یا <code>-1001234567890 https://t.me/+AbCdEf</code> یا یک پیام فورواردشده."
        try:
            chat = await bot.get_chat(chat_target(ref))
        except Exception as e:
            return f"❌ کانال پیدا نشد؛ ربات را در کانال ادمین کن و دوباره بفرست.\n<code>{esc(str(e)[:100])}</code>"
        uname = getattr(chat, "username", None)
        stored = ("@" + uname) if uname else str(chat.id)
        if not link:
            link = ("https://t.me/" + uname) if uname else (getattr(chat, "invite_link", "") or "")
            if not link:
                try:
                    link = await bot.export_chat_invite_link(chat.id)
                except Exception:
                    link = ""
        items = gate_items()
        if any(str(x["ref"]) == stored for x in items):
            return "این کانال قبلاً اضافه شده است."
        items.append({"ref": stored, "title": getattr(chat, "title", None) or stored, "link": link})
        gate_save(items)
        db.set_config("gate_join_on", "1")
        adm = await bot_is_admin_in(stored)
        return f"✅ «{esc(items[-1]['title'])}» اضافه شد." + ("" if adm else "\n⚠️ ربات هنوز در این کانال ادمین نیست؛ ادمینش کن تا عضویت بررسی شود.")

    async def after_gate_reward(uid):
        inviter = db.snow_pay_referral(uid, cfgi("snow_invite_reward", 0))
        if inviter:
            try:
                await bot.send_message(inviter, f"🎉 یک نفر با لینک تو وارد شد؛ {cfgi('snow_invite_reward')} ❄️ گرفتی.")
            except Exception:
                pass

    def group_help_text():
        fee = min(50, cfgi("snow_fee_pct", 10))
        if instant_mode():
            rules = ("۲) هر کس در گروه بنویسد <code>قمار برف 50</code> (یا <code>/bet 50</code>) یک قمار با ورودی ۵۰ ❄️ می‌سازد؛ مبلغ از موجودی خودش کم می‌شود "
                     "(نمی‌تواند بیشتر از دارایی‌اش باشد).\n"
                     "۳) اولین نفری که «شرکت» را بزند، <b>همان لحظه</b> برنده شانسی مشخص می‌شود و کل برف‌ها را می‌برد"
                     + (f" (منهای کمیسیون {fee}٪)" if fee else "") + ".\n")
        else:
            rules = ("۲) هر کس بنویسد <code>قمار برف 50</code> (یا <code>/bet 50</code>) یک قمارِ ۶۰ ثانیه‌ای می‌سازد؛ برف از حساب خودش کم می‌شود.\n"
                     "۳) بقیه با دکمهٔ «شرکت» وارد می‌شوند و بعد از ۶۰ ثانیه یک نفر شانسی همهٔ برف‌ها را می‌برد"
                     + (f" (منهای کمیسیون {fee}٪)" if fee else "") + "؛ کمتر از ۲ نفر = لغو و بازگشت برف.\n")
        return ("👥 <b>نصب ربات در گروه (قمار برف)</b>\n\n"
                "۱) ربات را به گروهت اضافه کن و <b>ادمینش کن</b> (تا پیام‌های گروه را ببیند).\n" + rules +
                "۴) در یک گروه هر تعداد قمار هم‌زمان می‌تواند باز باشد، ولی هر نفر هم‌زمان فقط در <b>یک</b> قمار.\n\n"
                "موجودی برف: در گروه بنویس <code>برف من</code>.\n"
                "برف را از «❄️ کیف پول برف» بگیر (دعوت دوستان، جایزهٔ روزانه یا خرید).")

    def group_help_kb():
        rows = []
        if mgr.bot_username:
            rows.append([Bt("➕ افزودن ربات به گروه", url=f"https://t.me/{mgr.bot_username}?startgroup=true&admin=invite_users")])
        rows.append([B("🔙", "u:home")])
        return KB(rows)

    def public_home(uid, name=""):
        db.snow_init_schema()
        name = name or (db.snow_user(uid) or {}).get("name", "")
        accs = db.accounts_of(uid)
        bal = db.snow_balance(uid)
        inv = db.snow_invited_count(uid)
        lines = ["❄️ <b>پنل سلف‌ساز</b>", "━━━━━━━━━━━━━━━",
                 f"👤 {esc(name) if name else 'کاربر'}  ·  🆔 <code>{uid}</code>",
                 f"❄️ موجودی برف: <b>{bal}</b>   ·   👥 دعوت‌شده: <b>{inv}</b>", ""]
        if accs:
            for a in accs:
                s_ = db.sub_info(a["id"])
                on = bool(a["enabled"]) and not a["blocked"] and s_["active"]
                tag = db.TIER_TITLE[db.tier_of(a["id"])]
                lines.append(f"📱 سلف شما ({tag}): {'🟢 روشن' if on else '🔵 خاموش'} — " + (f"⏳ {s_['days']} روز مانده" if s_["active"] else "⌛️ اشتراک تمام شده"))
        else:
            lines.append("📱 هنوز سلف روی حسابت فعال نیست؛ «فعال‌سازی سلف» را بزن.")
        daily, ref = cfgi("snow_daily"), cfgi("snow_invite_reward")
        tips = []
        if daily: tips.append(f"🎁 روزی {daily}❄️ رایگان")
        if ref: tips.append(f"👥 هر دعوت {ref}❄️")
        if tips:
            lines.append("\n" + "  |  ".join(tips))
        lines.append("\n💡 <b>❄️ کیف پول برف</b>: لینک دعوت، خرید برف، ارسال به دوستان و تراکنش‌ها\n"
                     "💡 با برف، اشتراک سلف را روی خود همین حساب فعال یا تمدید می‌کنی.")
        kb = []
        if accs:
            kb.append([B("📱 مدیریت سلف و خرید اشتراک", f"u:acc:{accs[0]['id']}")])
        if not accs:                                            # هر کاربر فقط یک سلف (روی خود حسابش)؛ اکانت‌های بیشتر فقط از پنل مالک/ادمین
            kb.append([B("🚀 فعال‌سازی سلف روی حساب من", "u:add")])
        row = [B("❄️ کیف پول برف", "u:snow")]
        if daily:
            row.append(B("🎁 برف روزانه", "u:daily"))
        kb.append(row)
        kb.append([B("🎰 قمار برف در گروه", "u:grp"), B("📖 راهنما", "u:help")])
        sup = db.get_config("support_channel")
        if sup:
            url = sup if sup.startswith("http") else ("https://t.me/" + sup.lstrip("@") if sup.startswith("@") else None)
            if url:
                kb.append([Bt("📣 کانال پشتیبانی", url=url)])
        if mgr.is_admin(uid):                                   # فقط مالک سلف‌ساز و ادمین‌هایش این دکمه را می‌بینند
            kb.append([B("⚙️ تنظیمات", "m:home")])
        return "\n".join(lines), KB(kb)

    HELP_PUB = ("📖 <b>راهنما</b>\n\n"
                "❄️ <b>برف</b> پول داخل ربات است: از دعوت دوستان، جایزهٔ روزانه، خرید با TON یا برد قمار به دست می‌آید.\n"
                "📱 با برف می‌توانی سلف را روی <b>خود همین حساب تلگرام</b> فعال یا تمدید کنی (روی حساب دیگران ممکن نیست).\n"
                "🏷 <b>پلن‌ها</b>:\n" + ui.PLAN_LADDER + "\n"
                "⭐ اشتراک VIP بعد از تأیید مالک فعال می‌شود؛ اگر رد شد برفت برمی‌گردد.\n"
                "🔁 برف را با آیدی عددی، @یوزرنیم یا نام برای کاربری که ربات را استارت کرده بفرست.\n"
                "🎰 در گروه: <code>قمار برف 50</code>")

    TX_NAMES = {"daily": "🎁 جایزهٔ روزانه", "referral": "👥 دعوت", "wager_entry": "🎰 ورود به قمار", "wager_win": "🏆 برد قمار",
                "wager_refund": "↩️ بازگشت قمار", "owner_grant": "🎁 هدیهٔ مالک", "ton_purchase": "💎 خرید TON"}

    def tx_name(r):
        if r.startswith("transfer_to:"):
            return "🔁 ارسال به " + r.split(":")[1]
        if r.startswith("transfer_from:"):
            return "📥 دریافت از " + r.split(":")[1]
        if r.startswith("plan") or r.startswith("vip"):
            return "🛒 خرید اشتراک"
        return TX_NAMES.get(r, r)

    def snow_menu(uid):
        inv = db.snow_invited_count(uid)
        lines = ["❄️ <b>برف</b>", f"موجودی: <b>{db.snow_balance(uid)}</b>", f"👥 دعوت‌شده‌ها: {inv}"]
        daily, ref, per_ton = cfgi("snow_daily"), cfgi("snow_invite_reward"), cfgi("snow_per_ton")
        if daily: lines.append(f"🎁 هر روز {daily} برف رایگان")
        if ref: lines.append(f"👥 هر دعوت: {ref} برف")
        lines.append(f"\n🔗 لینک دعوت تو:\n<code>https://t.me/{mgr.bot_username}?start=ref_{uid}</code>")
        kb = []
        if self_ton.enabled():
            kb.append([B(f"💎 خرید با TON (هر ۱ TON = {per_ton} برف)", "u:ton")])
        kb.append([B("🔁 ارسال برف", "u:send"), B("📜 تراکنش‌ها", "u:hist")])
        kb.append([B("🔙 بازگشت", "u:home")])
        return "\n".join(lines), KB(kb)

    def snow_for_show(ton, per):
        return int(round(ton * 1_000_000_000)) * int(per) // 1_000_000_000

    def price_of(tier, days):
        return cfgi(f"price:{db.TIER_CODE[tier]}:{days}")

    def priced_tiers():
        return [t for t in db.TIERS if (t != "vip" or TIER_GOLD) and any(price_of(t, d) > 0 for d in PUB_DAYS)]

    def acc_user_view(a):
        aid = a["id"]
        s = db.sub_info(aid)
        eng = bool(a["enabled"]) and s["active"] and not a["blocked"]
        lines = [f"📱 <b>{esc(a['phone'])}</b>", f"🏷 پلن: <b>{db.TIER_TITLE[db.tier_of(aid)]}</b>",
                 f"وضعیت: {'🟢 روشن' if eng else '🔵 خاموش'}",
                 f"⏳ {s['days']} روز مانده" if s["active"] else "⏳ اشتراک منقضی است", f"❄️ برف: {db.snow_balance(a['added_by'] or 0)}"]
        lines += ["", "▶️/⏸ <b>روشن/خاموش</b> — سلف روی حساب شما", "🛒 <b>خرید اشتراک</b> — خرید، تمدید یا ارتقای پلن با برف"]
        kb = [[B("⏸ خاموش کردن" if eng else "▶️ روشن کردن", f"u:{'off' if eng else 'on'}:{aid}")],
              [B("🛒 خرید / تمدید / ارتقا", f"u:pl:{aid}")],
              [B("🔙 بازگشت", "u:home")]]
        return "\n".join(lines), KB(kb)

    def plan_menu(a):
        aid = a["id"]
        tiers = priced_tiers()
        lines = ["🛒 <b>خرید اشتراک</b>", f"📱 {esc(a['phone'])} · پلن فعلی: <b>{db.TIER_TITLE[db.tier_of(aid)]}</b>", "", ui.PLAN_LADDER, "",
                 f"❄️ موجودی برف: <b>{db.snow_balance(a['added_by'] or 0)}</b>"]
        if not tiers:
            lines.append("\nهنوز مالک قیمتی برای پلن‌ها تعیین نکرده است.")
        kb = [[B(db.TIER_TITLE[t], f"u:pt:{aid}:{t}") for t in tiers[:2]], [B(db.TIER_TITLE[t], f"u:pt:{aid}:{t}") for t in tiers[2:]]]
        kb.append([B("🔙", f"u:acc:{aid}")])
        return "\n".join(lines), KB([r for r in kb if r])

    def tier_page(a, tier):
        aid = a["id"]
        lines = [f"🛒 <b>پلن {db.TIER_TITLE[tier]}</b>", f"📱 {esc(a['phone'])}",
                 f"❄️ موجودی برف: <b>{db.snow_balance(a['added_by'] or 0)}</b>",
                 "ℹ️ اگر پلن بالاتر از پلن فعلی‌ات را بخری، همان لحظه ارتقا پیدا می‌کنی (روزهای باقی‌مانده هم با پلن جدید حساب می‌شود)."
                 + ("\n⭐ VIP بعد از تأیید مالک فعال می‌شود؛ اگر رد شد برفت برمی‌گردد." if tier == "vip" else ""), ""]
        row, kb = [], []
        for d in PUB_DAYS:
            pr = price_of(tier, d)
            if pr:
                lines.append(f"• {d} روزه — <b>{pr}</b> ❄️")
                row.append(B(f"{d} روز — {pr}❄️", f"u:pb:{aid}:{tier}:{d}"))
                if len(row) == 2:
                    kb.append(row); row = []
        if row:
            kb.append(row)
        if not kb:
            lines.append("این پلن فعلاً قیمت ندارد.")
        kb.append([B("🔙", f"u:pl:{aid}")])
        return "\n".join(lines), KB(kb)

    async def public_private(m, uid):
        text = (m.text or "").strip()
        db.snow_init_schema()
        ref = None
        if text.startswith("/start ") and text.split(None, 1)[1].startswith("ref_"):
            tail = text.split(None, 1)[1][4:]
            ref = int(tail) if tail.isdigit() else None
        db.snow_register_user(uid, ref)
        db.snow_touch(uid, m.from_user.first_name if m.from_user else "", getattr(m.from_user, "username", "") if m.from_user else "")
        if m.contact:
            if m.contact.user_id == uid:
                db.snow_mark(uid, phone_ok=1)
                await m.reply_text("✅ شماره تأیید شد.", reply_markup=ReplyKeyboardRemove())
            else:
                return await m.reply_text("❌ فقط شمارهٔ خودت پذیرفته می‌شود.")
        if not await gate(uid, m.reply_text):
            return
        await after_gate_reward(uid)
        st = STATE.get(uid)
        if text.startswith("/start") or text in ("/panel", "پنل", "/cancel") or not st or not text:
            _s0 = STATE.pop(uid, None)
            if _s0 and _s0.get("step") == "code":
                await mgr.abort_login(_s0["aid"])
            t, kb = public_home(uid)
            return await m.reply_text(t, reply_markup=kb)
        try:
            await handle_state(m, uid, st, text)
        except FloodWait as e:
            await m.reply_text(f"⏳ محدودیت تلگرام؛ {e.value} ثانیه بعد تلاش کن.")
        except Exception as e:
            log_error("public_state", e)
            await m.reply_text(f"❌ خطا: {esc(str(e)[:200])}")

    async def public_cb(cq, d):
        uid = cq.from_user.id
        if not mgr.is_admin(uid) and db.is_banned(uid):
            return await cq.answer("⛔ شما از این ربات محروم شده‌اید.", show_alert=True)
        if not public_on() and not mgr.is_admin(uid):
            if d == "u:chk":                       # حالت خصوصی: فقط جوین اجباری
                if not await gate_join(uid, cq.message.reply_text):
                    return await cq.answer("هنوز عضو نشدی.", show_alert=True)
                t, kb = user_view(uid)
                return await show(cq, t, kb)
            return await cq.answer("این بخش فعال نیست.", show_alert=True)
        db.snow_init_schema()
        db.snow_register_user(uid)
        db.snow_touch(uid, cq.from_user.first_name, getattr(cq.from_user, "username", ""))
        p = d.split(":")[1:]
        a0 = p[0]
        if a0 == "cap":
            st = STATE.get(uid) or {}
            if st.get("step") == "cap" and p[1].isdigit() and int(p[1]) == st.get("ans"):
                STATE.pop(uid, None)
                db.snow_mark(uid, captcha_ok=1)
                await cq.answer("✅ درست بود")
            else:
                STATE.pop(uid, None)
                await cq.answer("❌ اشتباه بود؛ دوباره /start بزن.", show_alert=True)
                return
            a0 = "chk"
        if a0 == "chk":
            if not await gate(uid, cq.message.reply_text):
                return await cq.answer()
            await after_gate_reward(uid)
            t, kb = public_home(uid)
            return await show(cq, t, kb)
        if not await gate(uid, cq.message.reply_text):
            return await cq.answer()
        if a0 == "home":
            t, kb = public_home(uid)
            return await show(cq, t, kb)
        if a0 == "snow":
            t, kb = snow_menu(uid)
            return await show(cq, t, kb)
        if a0 == "grp":
            await cq.answer()
            return await show(cq, group_help_text(), group_help_kb())
        if a0 == "daily":
            ok, msg = db.snow_claim_daily(uid, cfgi("snow_daily"))
            await cq.answer(msg, show_alert=not ok)
            if ok:
                t, kb = snow_menu(uid)
                await show(cq, t, kb)
            return
        if a0 == "add":
            if db.accounts_of(uid):
                return await cq.answer("سلف شما قبلاً روی حسابت فعال شده است؛ از «📱 مدیریت سلف» استفاده کن.", show_alert=True)
            STATE[uid] = {"step": "phone"}
            await cq.answer()
            return await show(cq, "📱 شمارهٔ <b>همین حساب تلگرامی که الان با ربات چت می‌کنی</b> را با کد کشور بفرست (مثلاً <code>+989120000000</code>).\n"
                                  "⚠️ سلف فقط روی خودِ همین حساب فعال می‌شود؛ شمارهٔ حساب دیگر پذیرفته نمی‌شود.", KB([[B("❌ انصراف", "u:home")]]))
        if a0 == "inv":
            t, kb = snow_menu(uid)
            return await show(cq, t, kb)
        if a0 == "help":
            await cq.answer()
            return await show(cq, SH.INTRO + "\n\n❄️ <b>برف</b> پول داخل ربات است (دعوت دوستان، جایزهٔ روزانه، خرید با TON) و با آن سلف را روی <b>خود همین حساب</b> فعال یا تمدید می‌کنی.",
                              KB([[B(SH.TIER_BTN["normal"], "u:hp:normal:0"), B(SH.TIER_BTN["pro"], "u:hp:pro:0")],
                                  [B(SH.TIER_BTN["promax"], "u:hp:promax:0"), B(SH.TIER_BTN["vip"], "u:hp:vip:0")],
                                  [B("🔙", "u:home")]]))
        if a0 == "hp":
            tier, pg = p[1], int(p[2]) if len(p) > 2 and p[2].isdigit() else 0
            if tier not in SH.TIERS:
                return await cq.answer()
            pages = SH.plan_pages(tier)
            pg = max(0, min(pg, len(pages) - 1))
            nav = []
            if pg > 0: nav.append(B("◀️ قبلی", f"u:hp:{tier}:{pg - 1}"))
            if pg < len(pages) - 1: nav.append(B("بعدی ▶️", f"u:hp:{tier}:{pg + 1}"))
            await cq.answer()
            return await show(cq, pages[pg] + (f"\n\n— صفحهٔ {pg + 1}/{len(pages)} —" if len(pages) > 1 else ""),
                              KB(([nav] if nav else []) + [[B("🔙 پلن‌ها", "u:help")]]))
        if a0 == "hist":
            rows = db.snow_history(uid, 10)
            body = "\n".join(f"{'➕' if r['delta'] > 0 else '➖'} <b>{abs(r['delta'])}</b> — {tx_name(r['reason'])}" for r in rows) or "هنوز تراکنشی نداری."
            return await show(cq, f"📜 <b>۱۰ تراکنش آخر</b>\n\n{body}\n\n❄️ موجودی: <b>{db.snow_balance(uid)}</b>", KB([[B("🔙", "u:home")]]))
        if a0 == "send":
            STATE[uid] = {"step": "xfer_to"}
            await cq.answer()
            return await show(cq, "🔁 <b>ارسال برف</b>\nآیدی عددی، @یوزرنیم یا نام گیرنده را بفرست (گیرنده باید ربات را استارت کرده باشد).",
                              KB([[B("❌ انصراف", "u:home")]]))
        if a0 == "xto":
            rec = db.snow_user(int(p[1]))
            if not rec:
                return await cq.answer("کاربر پیدا نشد.", show_alert=True)
            STATE[uid] = {"step": "xfer_amt", "to": rec["user_id"], "to_name": rec.get("name") or str(rec["user_id"])}
            await cq.answer()
            return await show(cq, f"👤 گیرنده: <b>{esc(rec.get('name') or rec['user_id'])}</b> (<code>{rec['user_id']}</code>)\nمقدار برف را بفرست (موجودی تو: {db.snow_balance(uid)}):",
                              KB([[B("❌ انصراف", "u:home")]]))
        if a0 == "xok":
            st = STATE.get(uid) or {}
            if st.get("step") != "xfer_ok":
                return await cq.answer("این درخواست منقضی شده.", show_alert=True)
            STATE.pop(uid, None)
            ok, msg, got = db.snow_transfer(uid, st["to"], st["amt"], cfgi("snow_transfer_fee", 0))
            await cq.answer(("✅ " if ok else "⚠️ ") + msg, show_alert=True)
            if ok:
                try:
                    await bot.send_message(st["to"], f"📥 <b>{got}</b> ❄️ برف از طرف <a href=\"tg://user?id={uid}\">{esc(cq.from_user.first_name or uid)}</a> دریافت کردی.")
                except Exception:
                    pass
            t, kb = public_home(uid)
            return await show(cq, ("✅ ارسال شد.\n\n" if ok else "⚠️ " + msg + "\n\n") + t, kb)
        if a0 in ("acc", "on", "off", "buy", "vip", "pl", "pt", "pb"):
            a = db.get_account(int(p[1]))
            if not a or a["added_by"] != uid or (a["user_id"] and a["user_id"] != uid):
                return await cq.answer("فقط روی همین حساب تلگرام خودت می‌توانی سلف را فعال کنی.", show_alert=True)
            aid = a["id"]
            if a0 == "on":
                ok, err = await mgr.set_power(aid, True)
                await cq.answer("🟢 روشن شد" if ok else f"❌ {err}", show_alert=not ok)
            elif a0 == "off":
                await mgr.set_power(aid, False)                  # ذخیره در دیتابیس؛ اشتراک با تاریخ انقضا می‌گذرد، نه با روشن بودن
                await cq.answer("⏸ خاموش شد؛ با «سلف آن» یا دکمهٔ روشن دوباره فعال می‌شود")
            elif a0 in ("buy", "vip", "pb"):
                if a0 == "pb":
                    tier, days = p[2], int(p[3])
                else:                                      # دکمه‌های قدیمیِ پیام‌های قبلی
                    tier, days = ("vip" if a0 == "vip" else "normal"), int(p[2])
                if tier not in db.TIERS or days not in PUB_DAYS:
                    return await cq.answer("این پلن فعال نیست.", show_alert=True)
                price = price_of(tier, days)
                if price < 1:
                    return await cq.answer("این پلن فعال نیست.", show_alert=True)
                cur = db.tier_of(aid)
                if db.sub_info(aid)["active"] and db.tier_rank(cur) > db.tier_rank(tier):
                    return await cq.answer(f"پلن فعلی تو ({db.TIER_TITLE[cur]}) بالاتر از این پلن است؛ تا پایان اشتراک نمی‌شود پایین‌تر خرید.", show_alert=True)
                if tier == "vip":
                    ok, msg, rid = db.snow_request_vip(uid, aid, price, days)
                    await cq.answer(("✅ " if ok else "⚠️ ") + msg, show_alert=True)
                    if ok:
                        try:
                            await bot.send_message(mgr.owner_id, f"⭐ درخواست VIP\nکاربر: <code>{uid}</code>\nحساب: <code>{esc(a['phone'])}</code>\nمدت: {days} روز | مبلغ: {price} برف",
                                                   reply_markup=KB([[B("✅ تأیید", f"v:ok:{rid}"), B("❌ رد و بازگشت برف", f"v:no:{rid}")]]))
                        except Exception as e:
                            log_error("vip_notify_owner", e)
                else:
                    if not db.snow_buy_plan(uid, aid, price, days, f"{db.TIER_TITLE[tier]} {days}d", tier=tier):
                        return await cq.answer("برف کافی نداری.", show_alert=True)
                    await mgr.start_account(aid)
                    await cq.answer(f"✅ پلن {db.TIER_TITLE[tier]} ({days} روزه) فعال/تمدید شد", show_alert=True)
            a = db.get_account(aid)
            if a0 == "pl":
                t, kb = plan_menu(a)
            elif a0 == "pt":
                t, kb = tier_page(a, p[2] if p[2] in db.TIERS else "normal")
            else:
                t, kb = acc_user_view(a)
            return await show(cq, t, kb)
        if a0 == "ton":
            per = cfgi("snow_per_ton")
            if not self_ton.enabled():
                return await cq.answer("خرید با TON فعال نیست.", show_alert=True)
            db.snow_register_user(uid)
            memo = db.snow_user_memo(uid)
            txt = (f"💎 <b>خرید برف با TON</b> (خودکار)\n💱 نرخ: هر <b>1 TON = {per} ❄️</b>\n\n"
                   f"۱) به این آدرس واریز کن (هر مقدار):\n<code>{esc(db.get_config('snow_ton_wallet'))}</code>\n\n"
                   f"۲) در قسمت <b>کامنت/Memo</b> دقیقاً این ممو اختصاصی تو را بنویس:\n<code>{memo}</code>\n\n"
                   f"مثلاً با 0.42 TON ← {snow_for_show(0.42, per)} ❄️\n"
                   "بعد از تأیید شبکه (۱ تا ۲ دقیقه) برف <b>خودکار و بدون تأیید مالک</b> اضافه می‌شود.\n"
                   "⚠️ بدون این ممو واریز شناسایی نمی‌شود؛ ممو مخصوص تو و همین ربات است.")
            return await show(cq, txt, KB([[B("🔄 بررسی پرداخت", "u:tonchk")], [B("🔙", "u:snow")]]))
        if a0 == "tonchk":
            if not self_ton.enabled():
                return await cq.answer("خرید با TON فعال نیست.", show_alert=True)
            before = db.snow_balance(uid)
            try:
                r = await self_ton.check_now(bot, mgr.owner_id, uid)
            except Exception as e:
                log_error("ton_check", e)
                return await cq.answer("⚠️ اتصال به شبکهٔ TON موقتاً برقرار نشد؛ چند ثانیه بعد دوباره بزن.", show_alert=True)
            if r is None:
                return await cq.answer("چند ثانیه صبر کن و دوباره بزن.")
            after = db.snow_balance(uid)
            if after > before:
                return await cq.answer(f"✅ {after - before} برف اضافه شد.", show_alert=True)
            return await cq.answer("هنوز واریزی با ممو اختصاصی تو دیده نشد. بعد از تأیید شبکه (۱ تا ۲ دقیقه) دوباره بزن.", show_alert=True)
        await cq.answer()

    async def owner_vip_cb(cq, d):
        if not mgr.is_owner(cq.from_user.id):
            return await cq.answer("فقط مالک.", show_alert=True)
        _, act, rid = d.split(":")
        res = db.snow_resolve_vip(int(rid), act == "ok")
        if res["status"] == "missing":
            return await cq.answer("درخواست پیدا نشد.", show_alert=True)
        if res.get("again"):
            return await cq.answer("قبلاً بررسی شده است.", show_alert=True)
        if res["status"] == "approved":
            db.set_tier(res["account_id"], "vip")
            db.add_days(res["account_id"], int(res.get("days") or 30), "VIP")
            await mgr.start_account(res["account_id"])
            note = "⭐ درخواست VIP شما تأیید و فعال شد."
        else:
            note = f"❌ درخواست VIP رد شد و {res.get('refund', 0)} برف به حسابت برگشت."
        try:
            await bot.send_message(res["user_id"], note)
        except Exception:
            pass
        await cq.answer("انجام شد.")
        try:
            await cq.message.edit_text(cq.message.text + ("\n\n✅ تأیید شد" if res["status"] == "approved" else "\n\n❌ رد شد (برف برگشت)"))
        except Exception:
            pass

    async def owner_ton_cb(cq, d):
        if not mgr.is_owner(cq.from_user.id):
            return await cq.answer("فقط مالک.", show_alert=True)
        _, act, oid = d.split(":")
        res = db.snow_ton_resolve(int(oid), act == "ok")
        if res["status"] == "missing":
            return await cq.answer("سفارش پیدا نشد.", show_alert=True)
        if res.get("again"):
            return await cq.answer("قبلاً بررسی شده است.", show_alert=True)
        note = f"✅ پرداخت TON تأیید شد؛ {res['snow']} ❄️ اضافه شد." if res["status"] == "confirmed" else "❌ پرداخت TON تأیید نشد."
        try:
            await bot.send_message(res["user_id"], note)
        except Exception:
            pass
        await cq.answer("انجام شد.")
        try:
            await cq.message.edit_text(cq.message.text + ("\n\n✅ تأیید شد" if res["status"] == "confirmed" else "\n\n❌ رد شد"))
        except Exception:
            pass

    # ---- قمار برف در گروه (ربات سلف‌ساز؛ فقط در حالت عمومی)
    def instant_mode():
        return db.get_config("snow_game_mode", "instant") != "timed"

    def game_text(g, players, result=None):
        left = max(0, int(g["ends_at"]) - int(time.time()))
        fee = int(g["fee_pct"])
        head = (f"❄️ <b>قمار برف</b>\nورودی هر نفر: <b>{g['stake']}</b> برف" + (f" | 🏦 کمیسیون {fee}٪" if fee else "") + "\n"
                f"👥 شرکت‌کننده: <b>{players}</b> | 💰 استخر: <b>{players * int(g['stake'])}</b>\n")
        if result:
            return head + result
        if instant_mode():
            return head + "⚡️ اولین نفری که شرکت کند، همان لحظه برنده مشخص می‌شود و کل استخر (منهای کمیسیون) را می‌برد."
        return head + f"⏳ تا {left} ثانیهٔ دیگر؛ حداقل ۲ نفر. برنده شانسی است و کل استخر (منهای کمیسیون) را می‌برد."

    def mention(uid, name):
        return f'<a href="tg://user?id={uid}">{esc_html(name or uid)}</a>'

    def esc_html(x):
        return str(x).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")

    async def start_wager(m, stake):
        """هر کاربر با موجودی خودش قمار می‌سازد (سازنده خودکار وارد می‌شود)؛ در یک گروه هر تعداد قمار هم‌زمان ممکن است."""
        db.snow_init_schema()
        if TIER_NORMAL:
            return await m.reply_text("🎰 قمار برف در سلف‌سازِ «برنز» فعال نیست.")
        if not 1 <= stake <= 100000:
            return await m.reply_text("مبلغ هر نفر باید بین ۱ تا ۱۰۰٬۰۰۰ برف باشد.")
        try:
            gid = db.snow_create_game(0, m.chat.id, stake, fee_pct=min(50, cfgi("snow_fee_pct", 10)), duration=60,
                                      creator=m.from_user.id)
        except ValueError as e:
            return await m.reply_text(f"⚠️ {e}")
        g = db.snow_get_game(gid)
        await m.reply_text(game_text(g, 1) + f"\n🎲 سازنده: {mention(m.from_user.id, m.from_user.first_name)}",
                           reply_markup=KB([[B("❄️ شرکت در قمار", f"snowjoin:{gid}")]]))

    @bot.on_message(filters.group & filters.command(["bet", "snowbet", "mysnow"]), group=-1)
    async def on_group_cmd(_, m):
        """نسخهٔ دستوری (/bet 50) — حتی وقتی ربات ادمین نیست و حالت privacy روشن است کار می‌کند."""
        try:
            if not public_on() or not m.from_user or db.is_banned(m.from_user.id):
                return
            cmd = (m.command[0] if m.command else "").lower()
            if cmd == "mysnow":
                db.snow_init_schema()
                return await m.reply_text(f"❄️ موجودی برف تو: {db.snow_balance(m.from_user.id)}")
            arg = (m.command[1] if len(m.command) > 1 else "").translate(FA2EN)
            if not arg.isdigit():
                return await m.reply_text("فرمت: <code>/bet 50</code> یا <code>قمار برف 50</code>")
            await start_wager(m, int(arg))
        except Exception as e:
            log_error("group_cmd", e)

    @bot.on_message(filters.group & filters.text & ~filters.service)
    async def on_group_text(_, m):
        try:
            if not public_on() or not m.from_user or db.is_banned(m.from_user.id):
                return
            t = (m.text or "").strip().translate(FA2EN)
            if t in ("برف من", "موجودی برف"):
                db.snow_init_schema()
                return await m.reply_text(f"❄️ موجودی برف تو: {db.snow_balance(m.from_user.id)}")
            g = re.fullmatch(r"قمار برف\s+(\d+)", t)
            if not g:
                return
            await start_wager(m, int(g.group(1)))
        except Exception as e:
            log_error("group_wager", e)

    async def snow_join_cb(cq, d):
        if not public_on():
            return await cq.answer("غیرفعال است.", show_alert=True)
        db.snow_init_schema()
        if db.is_banned(cq.from_user.id):
            return await cq.answer("⛔ شما از این ربات محروم شده‌اید.", show_alert=True)
        gid = d.split(":", 1)[1]
        ok, msg = db.snow_join_game(gid, cq.from_user.id)
        await cq.answer(("✅ " if ok else "⚠️ ") + msg, show_alert=not ok)
        if not ok:
            return
        g = db.snow_get_game(gid)
        if not g:
            return
        n = db.snow_game_players(gid)
        if instant_mode() and n >= 2:
            res = db.snow_settle_game(gid, force=True)
            if res.get("status") == "settled":
                try:
                    u = await bot.get_users(res["winner_id"])
                    nm = mention(res["winner_id"], u.first_name)
                except Exception:
                    nm = mention(res["winner_id"], res["winner_id"])
                txt = game_text(g, n, f"🏆 برنده: {nm}\n💎 جایزه: <b>{res['payout']}</b> برف (کمیسیون {res['fee']})")
                try:
                    await cq.message.edit_text(txt)
                except Exception:
                    await bot.send_message(cq.message.chat.id, txt)
            return
        try:
            await cq.message.edit_text(game_text(g, n), reply_markup=cq.message.reply_markup)
        except Exception:
            pass

    # ------------------------------------------------------------ callbacks
    @bot.on_callback_query()
    async def on_cb(_, cq):
        try:
            d = cq.data or ""
            if d[:2] == "s:":
                return await ui.handle_self_cb(mgr, cq)
            if d[:2] == "d:":
                return await ui.handle_draft_cb(mgr, cq)
            if d[:2] == "u:":
                return await public_cb(cq, d)
            if d[:2] == "v:":
                return await owner_vip_cb(cq, d)
            if d[:2] == "t:":
                return await owner_ton_cb(cq, d)
            if d[:2] == "x:":
                if not mgr.is_owner(cq.from_user.id):
                    return await cq.answer("فقط مالک.", show_alert=True)
                return await X.handle(cq, mgr, bot, d.split(":")[1:], KB, B, show)
            if d.startswith("snowjoin:"):
                return await snow_join_cb(cq, d)
            if d[:2] != "m:":
                return await cq.answer()
            uid = cq.from_user.id
            if not mgr.is_admin(uid):
                return await cq.answer("دسترسی ندارید.", show_alert=True)
            await manager_cb(cq, uid, d.split(":")[1:])
        except Exception as e:
            log_error("callback", e)
            try:
                await cq.answer("❌ خطا: " + str(e)[:150], show_alert=True)
            except Exception:
                pass

    async def manager_cb(cq, uid, p):
        a0 = p[0]
        owner = mgr.is_owner(uid)
        if a0 == "home":
            STATE.pop(uid, None)
            t, kb = main_menu(uid)
            return await show(cq, t, kb)
        if a0 == "gsc" and owner:
            db.set_config("gift_scout_enabled", "0" if db.get_config("gift_scout_enabled", "1") == "1" else "1")
            await cq.answer("انجام شد")
            t, kb_ = settings_view()
            return await show(cq, t, kb_)
        if a0 == "set" and owner:
            await cq.answer()
            t, kb_ = settings_view()
            return await show(cq, t, kb_)
        if a0 == "plans":
            await cq.answer()
            t, kb_ = plans_view(p[1] if len(p) > 1 and p[1] in db.TIERS else None, owner_view=owner)
            return await show(cq, t, kb_)
        if a0 in ("lbl", "lblt", "lblset", "lbltog", "lbldel"):
            if not owner:
                return await cq.answer("فقط مالک.", show_alert=True)
            tier = p[1] if len(p) > 1 and p[1] in db.TIERS else None
            if a0 == "lblset" and tier:
                STATE[uid] = {"step": "lbl", "tier": tier}
                await cq.answer()
                return await show(cq, f"✏️ متن برچسب پلن <b>{db.TIER_TITLE[tier]}</b> را بفرست (فارسی/انگلیسی/ایموجی، حداکثر ۶۴ نویسه).\nمثلاً: <code>kduri</code> یا <code>🥉 سلف اقتصادی</code>",
                                  KB([[B("❌ انصراف", f"m:lblt:{tier}")]]))
            if a0 == "lbltog" and tier:
                txt_, on_ = db.plan_label_cfg(tier)
                if not txt_ and not on_:                                  # روشن کردن بدون متن بی‌معنی است
                    return await cq.answer("اول متن را تعیین کن.", show_alert=True)
                db.toggle_plan_label(tier)
                asyncio.create_task(mgr.sync_labels())
            if a0 == "lbldel" and tier:
                db.set_plan_label(tier, "")
                asyncio.create_task(mgr.sync_labels())
            await cq.answer()
            t, kb_ = labels_view(tier if a0 != "lbl" else None)
            return await show(cq, t, kb_)
        if a0 in ("jn", "jntog", "jnadd", "jndel") and not owner:
            return await cq.answer("فقط مالک.", show_alert=True)
        if a0 in ("jn", "jntog", "jnadd", "jndel"):
            if a0 == "jntog":
                db.set_config("gate_join_on", "0" if db.get_config("gate_join_on", "1") == "1" else "1")
            elif a0 == "jndel":
                items = gate_items()
                i = int(p[1])
                if 0 <= i < len(items):
                    items.pop(i)
                    gate_save(items)
            elif a0 == "jnadd":
                STATE[uid] = {"step": "gatead"}
                await cq.answer()
                return await show(cq, "➕ <b>افزودن کانال جوین اجباری</b>\nیکی از این‌ها را بفرست:\n• <code>@mychannel</code>\n• لینک <code>https://t.me/mychannel</code>\n"
                                      "• کانال خصوصی: <code>-1001234567890 https://t.me/+AbCdEf</code>\n• یا یک پیام از کانال را فوروارد کن.\n\n"
                                      "⚠️ اول ربات را در کانال <b>ادمین</b> کن.", KB([[B("❌ انصراف", "m:jn")]]))
            await cq.answer()
            t, kb = await gate_panel()
            return await show(cq, t, kb)
        if a0 in ("pr", "prset"):
            if not owner:
                return await cq.answer("فقط مالک.", show_alert=True)
            if os.environ.get("ALLOW_PUBLIC_SELF", "0") != "1":
                return await cq.answer("⛔ مالک مادر این قابلیت را برای این ربات فعال نکرده است.", show_alert=True)
            if a0 == "prset":
                tier, days = p[1], int(p[2])
                if tier not in db.TIERS or days not in PUB_DAYS:
                    return await cq.answer("نامعتبر", show_alert=True)
                STATE[uid] = {"step": "price", "tier": tier, "days": days}
                await cq.answer()
                return await show(cq, f"✏️ قیمت پلن <b>{db.TIER_TITLE[tier]}</b> برای <b>{days} روز</b> را به برف بفرست (۰ = غیرفعال).\nقیمت فعلی: {price_of(tier, days) or '—'}",
                                  KB([[B("❌ انصراف", f"m:pr:{tier}")]]))
            await cq.answer()
            t, kb = price_panel(p[1] if len(p) > 1 and p[1] in db.TIERS else None)
            return await show(cq, t, kb)
        if a0 == "uf":
            STATE[uid] = {"step": "ufind"}
            await cq.answer()
            return await show(cq, "🔎 <b>جستجوی کاربر</b>\nیکی از این‌ها را بفرست:\n• آیدی عددی\n• @یوزرنیم\n• شمارهٔ اکانت (مثل <code>+989120000000</code>)\n• بخشی از نام", KB([[B("❌ انصراف", "m:home")]]))
        if a0 == "ud":
            await cq.answer()
            t, kb = user_page(int(p[1]), int(p[2]) if len(p) > 2 and p[2].isdigit() and int(p[2]) else None)
            return await show(cq, t, kb)
        if a0 == "uk":
            act, tuid = p[1], int(p[2])
            taid = int(p[3]) if len(p) > 3 and p[3].lstrip("-").isdigit() else 0
            if act in OWNER_UK and not owner:
                return await cq.answer("فقط مالک.", show_alert=True)
            if taid and (not db.get_account(taid)):
                return await cq.answer("اکانت پیدا نشد.", show_alert=True)
            if act in ("sn-", "sn+"):
                STATE[uid] = {"step": "snowadj", "uid": tuid, "sign": act[-1], "aid": taid}
                await cq.answer()
                return await show(cq, f"{'➕ افزودن' if act == 'sn+' else '➖ کسر'} برف\nموجودی فعلی کاربر: <b>{db.snow_balance(tuid)}</b> ❄️\nمقدار را (عدد) بفرست:",
                                  KB([[B("❌ انصراف", f"m:ud:{tuid}:{taid}")]]))
            if act == "dc":
                STATE[uid] = {"step": "daysadj", "uid": tuid, "aid": taid}
                await cq.answer()
                return await show(cq, "✏️ تعداد روز را بفرست: عدد مثبت = افزایش، منفی = کاهش (مثلاً <code>15</code> یا <code>-3</code>)",
                                  KB([[B("❌ انصراف", f"m:ud:{tuid}:{taid}")]]))
            if act == "dx":
                s_ = await apply_days(taid, int(p[4]), uid)
                await cq.answer(f"✅ {int(p[4]):+d} روز؛ اکنون {s_['days']} روز")
            elif act == "exp":
                db.expire_now(taid)
                await mgr.stop_account(taid, "expired")
                await mgr.start_account(taid)
                db.log_activity("subscription", f"expired by {uid}", taid)
                await cq.answer("⌛ اشتراک منقضی و سلف خاموش شد")
            elif act == "tier":
                cur = db.tier_of(taid)
                await cq.answer()
                return await show(cq, f"🔁 <b>عوض کردن پلن</b>\nپلن فعلی: <b>{db.TIER_TITLE[cur]}</b>\n\n" + ui.PLAN_LADDER,
                                  KB([[B(("✅ " if t_ == cur else "") + db.TIER_TITLE[t_], f"m:uk:tset:{tuid}:{taid}:{t_}") for t_ in db.TIERS[:2]],
                                      [B(("✅ " if t_ == cur else "") + db.TIER_TITLE[t_], f"m:uk:tset:{tuid}:{taid}:{t_}") for t_ in db.TIERS[2:]],
                                      [B("🔙", f"m:ud:{tuid}:{taid}")]]))
            elif act == "tset":
                db.set_tier(taid, p[4])
                db.log_activity("tier", f"{p[4]} by {uid}", taid)
                await cq.answer(f"🏷 پلن: {db.TIER_TITLE[db.tier_of(taid)]}")
            elif act == "ban":
                if mgr.is_admin(tuid):
                    return await cq.answer("ادمین/مالک را نمی‌شود محروم کرد.", show_alert=True)
                now_ban = not db.is_banned(tuid)
                db.set_banned(tuid, now_ban)
                for x in db.accounts_of_user(tuid):
                    if x["user_id"] == tuid or not x["user_id"]:
                        db.update_account(x["id"], blocked=1 if now_ban else 0)
                        if now_ban:
                            await mgr.stop_account(x["id"], "blocked")
                db.log_activity("ban" if now_ban else "unban", f"user {tuid} by {uid}")
                await cq.answer("🚫 محروم شد (سلف‌های او هم خاموش شد)" if now_ban else "✅ آزاد شد (سلف‌ها را خودش یا مالک روشن کند)", show_alert=True)
            elif act == "cutq":
                await cq.answer()
                return await show(cq, "✂️ <b>قطع کامل سشن سلف</b>\nسلف خاموش می‌شود، نشست این اکانت روی تلگرام بسته (Log out) و فایل سشن پاک می‌شود؛ "
                                      "برای استفادهٔ دوباره باید دوباره با کد وارد شود. ادامه می‌دهی؟",
                                  KB([[B("✅ بله، قطع کن", f"m:uk:cut:{tuid}:{taid}"), B("❌ خیر", f"m:ud:{tuid}:{taid}")]]))
            elif act == "cut":
                await cq.answer("⏳ در حال قطع سشن...")
                ok, msg = await mgr.cut_session(taid)
                db.log_activity("session_cut", f"{'ok' if ok else 'fail'} by {uid}", taid)
                t, kb = user_page(tuid, taid)
                return await show(cq, ("✅ " if ok else "⚠️ ") + esc(msg) + "\n\n" + t, kb)
            else:
                return await cq.answer("نامعتبر", show_alert=True)
            t, kb = user_page(tuid, taid or None)
            return await show(cq, t, kb)
        if a0 == "gmode" and owner:
            db.set_config("snow_game_mode", "timed" if instant_mode() else "instant")
            a0 = "pub"
        if a0 in ("pub", "pubtog", "gate", "cfg") and not owner:
            return await cq.answer("فقط مالک.", show_alert=True)
        if a0 in ("pub", "pubtog", "gate", "cfg") and TIER_NORMAL:
            return await cq.answer("🥉 سلف‌سازِ برنز همیشه خصوصی است؛ برای حالت عمومی به «نقره» یا «طلایی» ارتقا بدهید.", show_alert=True)
        if a0 in ("pub", "pubtog", "gate", "cfg") and os.environ.get("ALLOW_PUBLIC_SELF", "0") != "1":
            return await cq.answer("⛔ مالک مادر این قابلیت را برای این ربات فعال نکرده است.", show_alert=True)
        if a0 == "pubtog":
            db.set_config("public_mode", "0" if db.get_config("public_mode", "0") == "1" else "1")
            db.snow_init_schema()
        if a0 == "gate":
            k = "gate_" + p[1]
            db.set_config(k, "0" if db.get_config(k, "0") == "1" else "1")
        if a0 == "cfg":
            i = int(p[1]); key, label, kind = CFG_ITEMS[i]
            STATE[uid] = {"step": "cfg", "i": i}
            await cq.answer()
            return await show(cq, f"✏️ مقدار جدید «{label}» را بفرست" + (" (عدد)" if kind == "int" else " (متن؛ «-» = پاک)"), KB([[B("❌ انصراف", "m:pub")]]))
        if a0 in ("pub", "pubtog", "gate"):
            t, kb = pub_panel()
            return await show(cq, t, kb)
        if a0 == "add":
            if TIER_NORMAL and len(db.list_accounts()) >= NORMAL_MAX_ACCOUNTS:
                return await cq.answer(f"سلف‌سازِ برنز حداکثر {NORMAL_MAX_ACCOUNTS} اکانت دارد؛ برای نامحدود، ربات را به «نقره» یا «طلایی» ارتقا بدهید.", show_alert=True)
            STATE[uid] = {"step": "phone"}
            await cq.answer()
            return await show(cq, "📱 شماره اکانت را با کد کشور بفرست (مثلاً <code>+989120000000</code>)", KB([[B("❌ انصراف", "m:home")]]))
        if a0 == "al":
            page = int(p[1])
            flt = p[2] if len(p) > 2 and p[2] in ("green", "blue", "red") else ""
            accs_all = db.list_accounts()
            cn = mgr.counts()
            accs = [a for a in accs_all if mgr.state_of(a["id"], a) == flt] if flt else accs_all
            chunk = accs[page * PAGE:(page + 1) * PAGE]
            kb = []
            for a in chunk:
                s = db.sub_info(a["id"])
                ic = mgr.icon_of(a["id"], a)
                nm = (a["first_name"] or a["username"] or "")[:14]
                kb.append([B(f"{ic} {a['phone']} {nm} | {s['days']}د" if s["active"] else f"{ic} {a['phone']} {nm} | منقضی", f"m:a:{a['id']}")])
            fs = f":{flt}" if flt else ""
            nav = []
            if page > 0: nav.append(B("⬅️", f"m:al:{page - 1}{fs}"))
            if (page + 1) * PAGE < len(accs): nav.append(B("➡️", f"m:al:{page + 1}{fs}"))
            if nav: kb.append(nav)
            kb.append([B(("• " if not flt else "") + f"همه {len(accs_all)}", "m:al:0"),
                       B(("• " if flt == "green" else "") + f"🟢 {cn['green']}", "m:al:0:green"),
                       B(("• " if flt == "blue" else "") + f"🔵 {cn['blue']}", "m:al:0:blue"),
                       B(("• " if flt == "red" else "") + f"🔴 {cn['red']}", "m:al:0:red")])
            if owner:
                kb.append([B("🟢 روشن‌کردن همه", "m:accon"), B("🧹 حذف نخاله‌ها", "m:acccl")])
            kb.append([B("➕ افزودن اکانت", "m:add"), B("🏠 خانه", "m:home")])
            await cq.answer()
            head = (f"📱 <b>اکانت‌ها (سشن‌ها)</b> — {len(accs)} اکانت" + (f" (فیلتر: {ICON[flt]})" if flt else "") +
                    f"\n🟢 اشتراک دارد: {cn['green']} · 🔵 منقضی: {cn['blue']} · 🔴 نخاله (بدون سشن/خراب): {cn['red']} · ⛔ مسدود: {cn['blocked']}\n"
                    f"🔌 متصل الان: {cn['up']} · «۱۲د» = روز اشتراک باقی‌مانده\nروی هر اکانت بزن تا مدیریتش کنی.")
            return await show(cq, head if accs_all else "هنوز اکانتی اضافه نشده؛ «➕ افزودن اکانت» را بزن.", KB(kb))
        if a0 == "accon" and owner:
            # همهٔ اکانت‌های دارای سشنِ سالم روشن می‌شوند: دارای اشتراک ← 🟢 سلف کامل ؛ منقضی ← 🔵 آماده‌به‌کار (برای ری‌اکشن)
            todo = [a for a in db.list_accounts() if not a["blocked"] and a["id"] not in mgr.logins and not mgr.junk_reason(a["id"])]
            if not todo:
                return await cq.answer("اکانتِ دارای سشنِ سالم پیدا نشد.", show_alert=True)
            await cq.answer(f"⏳ روشن‌کردن {len(todo)} اکانت شروع شد؛ نتیجه برایت ارسال می‌شود.", show_alert=True)
            try:
                prog = await bot.send_message(uid, f"⏳ روشن‌کردن اکانت‌ها… 0/{len(todo)}")
            except Exception:
                prog = None

            async def _progress(done, total, up):
                if prog:
                    try:
                        await prog.edit_text(f"⏳ روشن‌کردن اکانت‌ها… {done}/{total} (موفق: {up})")
                    except Exception:
                        pass

            async def _all_on():
                try:
                    up, bad, why = await mgr.power_on_all(_progress)
                except Exception as e:
                    log_error("all_on", e)
                    return await bot.send_message(uid, f"❌ خطا: {esc(str(e)[:200])}")
                cn = mgr.counts()
                txt = (f"🟢 <b>روشن‌کردن همه تمام شد</b>\n✅ روشن شد: {up}\n❌ ناموفق: {len(bad)}\n"
                       f"🟢 {cn['green']} · 🔵 {cn['blue']} · 🔴 {cn['red']}")
                if why:
                    txt += "\n\n<b>علت‌ها:</b>\n" + "\n".join(f"• {esc(k)}: {v}" for k, v in sorted(why.items(), key=lambda x: -x[1])[:6])
                if bad:
                    txt += "\n\n" + "\n".join(f"• {esc(str(ph))}: {esc(str(er)[:90])}" for ph, er in bad[:12])
                    if len(bad) > 12:
                        txt += f"\n… و {len(bad) - 12} مورد دیگر"
                try:
                    await bot.send_message(uid, txt, reply_markup=KB([[B("📱 اکانت‌ها", "m:al:0"), B("🏠", "m:home")]]))
                except Exception as e:
                    log_error("all_on_report", e)
            _BG.add(t := asyncio.create_task(_all_on())); t.add_done_callback(_BG.discard)
            return
        if a0 == "acccl" and owner:
            junk = mgr.junk_list()
            if not junk:
                return await cq.answer("نخاله‌ای پیدا نشد؛ همهٔ اکانت‌ها سشن سالم دارند ✅", show_alert=True)
            await cq.answer()
            sample = "\n".join(f"• {esc(a['phone'])} — {esc(r)}" for a, r in junk[:15]) + (f"\n… و {len(junk) - 15} مورد دیگر" if len(junk) > 15 else "")
            return await show(cq, f"🧹 <b>حذف نخاله‌ها</b>\n{len(junk)} اکانت سشن ندارند یا خراب‌اند (شمارهٔ اشتباه، ورود ناتمام، سشن پاک‌شده یا باطل):\n\n{sample}\n\n"
                                  "اکانت، سشن، اشتراک و تنظیمات این‌ها برای همیشه پاک می‌شود (اکانت‌های سالم دست نمی‌خورند). ادامه می‌دهی؟",
                              KB([[B("✅ بله، حذف شوند", "m:acclok"), B("❌ نه", "m:al:0")]]))
        if a0 == "acclok" and owner:
            gone = await mgr.purge_junk()
            await cq.answer(f"🧹 {len(gone)} نخاله حذف شد", show_alert=True)
            return await show(cq, f"🧹 {len(gone)} نخاله حذف شد.", KB([[B("📱 اکانت‌ها", "m:al:0"), B("🏠 خانه", "m:home")]]))
        if a0 == "stats":
            accs = db.list_accounts()
            act = sum(1 for a in accs if db.sub_info(a["id"])["active"])
            await cq.answer()
            return await show(cq, f"📊 <b>آمار و لاگ</b>\n━━━━━━━━━━━━━━━\n📱 کل اکانت‌ها: <b>{len(accs)}</b>\n🔌 متصل الان: <b>{len(mgr.engines)}</b>\n✅ اشتراک فعال: <b>{act}</b> · 🔴 نخاله: <b>{mgr.counts()['red']}</b>\n"
                                  f"⛔ مسدود: <b>{sum(1 for a in accs if a['blocked'])}</b>\n\n📜 <b>لاگ</b> — رویدادهای اخیر · ⚠️ <b>خطاها</b> — خطاهای اخیر",
                              KB([[B("📜 لاگ‌ها", "m:lg:0"), B("⚠️ خطاها", "m:er:0")], [B("🏠 خانه", "m:home")]]))
        if a0 in ("lg", "er"):
            aid = int(p[1]) or None
            rows = db.recent_logs(aid, 20) if a0 == "lg" else db.recent_errors(aid, 12)
            body = "\n".join(f"{fdate(db._parse(r[0]))} | {esc(r[1])} | {esc(str(r[2])[:80])}" for r in rows) or "خالی"
            await cq.answer()
            other = ("⚠️ خطاها", f"m:er:{aid or 0}") if a0 == "lg" else ("📜 لاگ", f"m:lg:{aid or 0}")
            return await show(cq, ("📜 <b>لاگ</b>\n" if a0 == "lg" else "⚠️ <b>خطاها</b>\n") + body[:3800],
                              KB([[B(*other)], [B("🔙 بازگشت", f"m:a:{aid}" if aid else "m:stats")]]))
        if a0 == "rx" and owner:
            STATE[uid] = {"step": "rxlink"}
            await cq.answer()
            return await show(cq, "🥰 <b>ری‌اکشن با همه‌ی اکانت‌ها</b>\nلینک پست کانال یا پیام گروه را بفرست:\n"
                                  "<code>https://t.me/channel/123</code>\n<code>https://t.me/c/123456789/45</code>\n\n"
                                  "همهٔ اکانت‌های دارای سشن معتبر (حتی خاموش یا بی‌اشتراک) ری‌اکشن می‌زنند و باید به آن چت دسترسی داشته باشند.", KB([[B("❌ انصراف", "m:home")]]))
        if a0 == "rxf" and owner:
            st = STATE.get(uid)
            if not st or st.get("step") != "rxpick":
                return await cq.answer("ابتدا لینک را بفرست.", show_alert=True)
            emoji = st["found"][int(p[1])]
            STATE.pop(uid, None)
            await cq.answer("ارسال شروع شد")
            return asyncio.create_task(run_react(uid, st["target"], st["msg"], emoji))
        if a0 == "rxe" and owner:
            st = STATE.get(uid)
            if not st or st.get("step") != "rxpick":
                return await cq.answer("ابتدا لینک را بفرست.", show_alert=True)
            emoji = None if p[1] == "r" else RX_STD[int(p[1])]
            STATE.pop(uid, None)
            await cq.answer("ارسال شروع شد")
            return asyncio.create_task(run_react(uid, st["target"], st["msg"], emoji))
        if a0 == "cl" and owner:
            page = int(p[1])
            accs = db.list_accounts()
            chunk = accs[page * PAGE:(page + 1) * PAGE]
            kb = [[B(f"🔑 {a['phone']} {(a['first_name'] or a['username'] or '')[:14]}", f"m:cd:{a['id']}")] for a in chunk]
            nav = []
            if page > 0: nav.append(B("⬅️", f"m:cl:{page - 1}"))
            if (page + 1) * PAGE < len(accs): nav.append(B("➡️", f"m:cl:{page + 1}"))
            if nav: kb.append(nav)
            kb.append([B("🏠", "m:home")])
            await cq.answer()
            return await show(cq, "🔑 <b>کد ورود</b>\nاکانتی را انتخاب کن تا آخرین کدهای ورودش را بفرستم:", KB(kb))
        if a0 == "cd" and owner:
            aid = int(p[1])
            a = db.get_account(aid)
            if not a:
                return await cq.answer("اکانت پیدا نشد", show_alert=True)
            await cq.answer("⏳ در حال خواندن پیام‌های تلگرام...")
            try:
                codes = await mgr.fetch_codes(aid)
                txt = code_text(a, codes)
            except Exception as e:
                log_error("fetch_code", e, aid)
                txt = f"❌ خواندن کد ممکن نشد: {esc(str(e)[:150])}\nممکن است سشن این اکانت منقضی شده باشد."
            db.log_activity("login_code_requested", f"by {uid}", aid)
            return await show(cq, txt, KB([[B("🔄 دریافت مجدد", f"m:cd:{aid}")], [B("🔙 اکانت", f"m:a:{aid}"), B("🏠", "m:home")]]))
        if a0 == "adm" and owner:
            ids = db.list_admins()
            kb = [[B(f"🗑 {i}", f"m:adel:{i}")] for i in ids] + [[B("➕ افزودن ادمین", "m:aadd")], [B("🔙 تنظیمات", "m:set")]]
            await cq.answer()
            return await show(cq, "👥 <b>ادمین‌ها</b>\nادمین‌ها می‌توانند اکانت اضافه/روشن/خاموش/تمدید کنند.\n" + ("\n".join(map(str, ids)) or "—"), KB(kb))
        if a0 == "aadd" and owner:
            STATE[uid] = {"step": "addadmin"}
            await cq.answer()
            return await show(cq, "آیدی عددی ادمین جدید را بفرست:", KB([[B("❌ انصراف", "m:adm")]]))
        if a0 == "adel" and owner:
            db.remove_admin(int(p[1]))
            await cq.answer("حذف شد")
            cq.data = "m:adm"
            return await manager_cb(cq, uid, ["adm"])
        if a0 == "sup" and owner:
            STATE[uid] = {"step": "support"}
            cur = db.get_config("support_channel") or "—"
            await cq.answer()
            return await show(cq, f"📣 کانال پشتیبانی فعلی: {esc(cur)}\nآیدی/لینک جدید را بفرست (مثلاً @mychannel). «-» = حذف", KB([[B("❌ انصراف", "m:set")]]))
        if a0 == "bk" and owner:
            await cq.answer("در حال ساخت بکاپ...")
            path = os.path.join(tempfile.gettempdir(), f"backup_{int(time.time())}.db")
            db.backup_db(path)
            await bot.send_document(uid, path, caption="📦 بکاپ دیتابیس")
            os.remove(path)
            return
        # account-level
        aid = int(p[1]) if len(p) > 1 and p[1].isdigit() else None
        a = db.get_account(aid) if aid else None
        if aid and not a:
            return await cq.answer("اکانت پیدا نشد", show_alert=True)
        if a0 == "a":
            await cq.answer()
            return await show(cq, acct_text(a), acct_kb(a, uid))
        if a0 == "ah":
            await cq.answer()
            return await show(cq, ACCT_HELP, KB([[B("🔙 بازگشت", f"m:a:{aid}")]]))
        if a0 == "on":
            ok, why = await mgr.set_power(aid, True)
            await cq.answer("🟢 روشن شد" if ok else "⚠️ " + why, show_alert=not ok)
        elif a0 == "off":
            await mgr.set_power(aid, False)                       # وضعیت در دیتابیس ذخیره می‌شود؛ با ری‌استارت همین می‌ماند
            await cq.answer("⏸ خاموش شد (برای ری‌اکشن آماده‌به‌کار می‌ماند)")
        elif a0 == "rs":
            db.update_account(aid, enabled=1)
            ok, why = await mgr.restart_account(aid)
            await cq.answer("🔄 ریستارت شد" if ok else "⚠️ " + why, show_alert=not ok)
        elif a0 == "ext":
            await cq.answer()
            kb = [[B(f"➕ {d} روز", f"m:extd:{aid}:{d}") for d in PLANS[:3]], [B(f"➕ {d} روز", f"m:extd:{aid}:{d}") for d in PLANS[3:]],
                  [B(f"➖ {d} روز", f"m:extd:{aid}:-{d}") for d in (1, 7, 30)], [B("🔙 بازگشت", f"m:a:{aid}")]]
            return await show(cq, f"⏳ <b>اشتراک {esc(a['phone'])}</b>\nباقی‌مانده: <b>{db.sub_info(aid)['days']} روز</b>\n➕ تمدید یا ➖ کاهش مدت را انتخاب کن:", KB(kb))
        elif a0 == "extd":
            days = int(p[2])
            s = db.add_days(aid, days, f"{days} روزه" if days > 0 else None)
            db.log_activity("subscription", f"{days:+d} days by {uid}", aid)
            if s["active"]:
                await mgr.start_account(aid)
            else:
                await mgr.stop_account(aid, "expired")
                await mgr.start_account(aid)                 # اگر سوئیچ «ری‌اکشن با خاموش/منقضی‌ها» روشن باشد، آماده‌به‌کار بالا می‌آید
            await cq.answer("✅ اعمال شد")
        elif a0 == "blk" and owner:
            newv = 0 if a["blocked"] else 1
            db.update_account(aid, blocked=newv)
            if newv:
                await mgr.stop_account(aid, "blocked")
            await cq.answer("🚫 مسدود شد" if newv else "✅ آزاد شد")
        elif a0 == "delq" and owner:
            await cq.answer()
            return await show(cq, f"⚠️ اکانت {esc(a['phone'])} و همه تنظیماتش حذف شود؟ (غیرقابل بازگشت)",
                              KB([[B("✅ حذف", f"m:delok:{aid}"), B("❌ خیر", f"m:a:{aid}")]]))
        elif a0 == "delok" and owner:
            await mgr.remove_account(aid)
            await cq.answer("🗑 حذف شد")
            return await manager_cb(cq, uid, ["al", "0"])
        elif a0 == "tier" and owner:
            db.set_tier(aid, p[2])
            db.log_activity("tier", f"{p[2]} by {uid}", aid)
            await cq.answer(f"🏷 پلن: {db.TIER_TITLE[db.tier_of(aid)]}")
        elif a0 == "tchg" and owner:
            await cq.answer()
            cur = db.tier_of(aid)
            return await show(cq, f"🔁 <b>عوض کردن پلن</b>\n📱 {esc(a['phone'])}\nپلن فعلی: <b>{db.TIER_TITLE[cur]}</b>\n\n" + ui.PLAN_LADDER,
                              KB([[B(("✅ " if t == cur else "") + db.TIER_TITLE[t], f"m:tier:{aid}:{t}") for t in db.TIERS[:2]],
                                  [B(("✅ " if t == cur else "") + db.TIER_TITLE[t], f"m:tier:{aid}:{t}") for t in db.TIERS[2:]],
                                  [B("🔙", f"m:a:{aid}")]]))
        elif a0 == "abk" and owner:
            await cq.answer("در حال ساخت بکاپ...")
            path = os.path.join(tempfile.gettempdir(), f"account_{aid}.json")
            with open(path, "w", encoding="utf-8") as f:
                f.write(export_account(aid))
            await bot.send_document(uid, path, caption=f"💾 بکاپ تنظیمات {a['phone']}")
            os.remove(path)
            return
        else:
            return await cq.answer("دسترسی ندارید.", show_alert=True)
        a = db.get_account(aid)
        if a:
            await show(cq, acct_text(a), acct_kb(a, uid))

    # ------------------------------------------------------------ inline host for self panels
    @bot.on_inline_query()
    async def on_inline(_, q):
        acc = db.get_account_by_user(q.from_user.id)
        eng = mgr.engines.get(acc["id"]) if acc else None
        res = []
        try:
            if not eng:
                txt, kb, title = "⛔ سلف شما فعال نیست یا اشتراک تمام شده.", None, "سلف فعال نیست"
            elif q.query == "panel":
                (txt, kb), title = await ui.render(eng, "home"), "پنل سلف"
            elif q.query == "lkd":
                (txt, kb), title = ui.linkdel_view(eng.aid), "حذف لینک‌ها"
            elif q.query.startswith("pgn:"):
                try:
                    txt, kb = eng.pg_notice_view(int(q.query[4:]))
                    title = "جوین اجباری"
                except ValueError:
                    txt, kb, title = "❔", None, "؟"
            elif q.query.startswith("draft:"):
                d = mgr.drafts.get(q.query[6:])
                if not d or d["aid"] != eng.aid:
                    txt, kb, title = "⛔ منقضی شده.", None, "منقضی"
                else:
                    (txt, kb), title = ui.draft_screen(d, q.query[6:]), "تنظیم"
            else:
                txt, kb, title = "❔", None, "؟"
            res = [InlineQueryResultArticle(id="r1", title=title, input_message_content=InputTextMessageContent(
                txt, parse_mode=ParseMode.HTML, disable_web_page_preview=True), reply_markup=kb)]
        except Exception as e:
            log_error("inline", e)
        await q.answer(res, cache_time=0, is_personal=True)
