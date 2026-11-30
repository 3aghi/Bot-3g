"""تجربهٔ کاربری Member Getter 13: دوستان (صفحه‌به‌صفحه)، راهنمای هوشمند و بنر دعوت.

- «راهنمایی» بر اساس وضعیت واقعی ربات ساخته می‌شود: بخشی که مالک خاموش کرده در راهنما نیامده است.
- متن‌ها هیچ‌جا اسمی از «سلف» نمی‌برند.
"""
import html

import member13_core as core
import member13_db as db
import member13_ui as ui
from member13_router import cb, on_state
from member13_ui import b, kb, money, panel

FR_PER_PAGE = 8


def _name(r):
    return (r["first_name"] or r["username"] or str(r["id"]))


# ───────────────────────── دوستان من ─────────────────────────
def _friend_label(r):
    flags = ("✅" if r["referral_paid"] else "⏳") + (" ⭐" if r["is_premium"] else "") + (f" 🏅{r['level']}" if int(r["level"] or 1) > 1 else "")
    return f"{flags} {_name(r)[:18]}" + (f" · {money(r['earned'])}🦄" if float(r["earned"] or 0) > 0 else "")


@cb(r"^fr:list:")
async def friends_list(c, state):
    await _render_friends(c, state, int(c.data.split(":")[2]))


@cb(r"^ref:list$")
async def friends_legacy(c, state):
    await _render_friends(c, state, 0)             # سازگاری با دکمه‌های قدیمی


async def _render_friends(c, state, page):
    state.clear()
    uid = c.from_user.id
    page = max(0, page)
    rows, total = db.referrals_page(uid, page * FR_PER_PAGE, FR_PER_PAGE)
    pages = max((total + FR_PER_PAGE - 1) // FR_PER_PAGE, 1)
    if not rows and page > 0:
        page = pages - 1
        rows, total = db.referrals_page(uid, page * FR_PER_PAGE, FR_PER_PAGE)
    s = db.user_summary(uid)
    btns = [[b(_friend_label(r), f"fr:view:{r['id']}:{page}", "success" if r["referral_paid"] else "primary")] for r in rows]
    nav = []
    if page > 0:
        nav.append(b("◀️ قبلی", f"fr:list:{page - 1}", "primary"))
    if pages > 1:
        nav.append(b(f"{page + 1}/{pages}", "noop", "primary"))
    if page + 1 < pages:
        nav.append(b("بعدی ▶️", f"fr:list:{page + 1}", "primary"))
    text = panel("👥 دوستان من",
                 f"✅ فعال: <b>{s['refs']}</b> | ⏳ در انتظار: <b>{max(total - s['refs'], 0)}</b> | کل: <b>{total}</b>" if total else "هنوز کسی را دعوت نکرده‌ای.",
                 hint="روی نام هر دوست بزن تا پروفایل و یونیی که از او گرفته‌ای را ببینی.\n✅ فعال  ⏳ در انتظار تکمیل شرایط  ⭐ پرمیوم  🏅 سطح" if total
                 else "لینک دعوتت را بین دوستان و گروه‌هایت پخش کن؛ برای ساخت پیام آماده «دریافت بنر» را بزن.")
    await core.edit(c, text, kb(*btns, nav, [b("🖼 دریافت بنر", "ref:banner", "success"), b("🔙 بازگشت", "acct", "danger")]))
    await c.answer()


@cb(r"^fr:view:")
async def friend_view(c):
    _, _, fid, page = c.data.split(":")
    r = db.referral_of(c.from_user.id, int(fid))
    if not r:
        return await c.answer("این دوست پیدا نشد.", show_alert=True)
    link = f'<a href="tg://user?id={r["id"]}">{html.escape(_name(r))}</a>'
    lines = [f"👤 {link}" + (f" | @{html.escape(r['username'])}" if r["username"] else ""),
             f"🆔 <code>{r['id']}</code>",
             f"📅 عضویت: <code>{(r['first_seen'] or '')[:10]}</code> | آخرین بازدید: <code>{(r['last_seen'] or '')[:10]}</code>",
             f"📌 وضعیت: {'✅ فعال (پاداشش پرداخت شده)' if r['referral_paid'] else '⏳ هنوز شرایط ورود را کامل نکرده'}",
             f"⭐ پرمیوم تلگرام: <b>{'بله' if r['is_premium'] else 'خیر'}</b>",
             f"🏅 سطح در ربات: <b>{r['level']}</b>",
             f"🦄 یونیی که از او گرفته‌ای: <b>{money(r['earned'])}🦄</b>"]
    await core.edit(c, panel("👥 پروفایل دوست", *lines), kb([b("🔴 بازگشت به لیست", f"fr:list:{page}", "danger")]))
    await c.answer()


# ───────────────────────── بنر دعوت ─────────────────────────
def banner_text(link):
    custom = db.get_setting("banner_text", "").strip()
    body = custom or ("🦄 <b>ربات ممبرگیر و ری‌اکشن</b>\n\n"
                      "✅ با عضویت در کانال‌ها و دعوت دوستان <b>یونی رایگان</b> بگیر\n"
                      "✅ با یونی برای کانال یا گروهت <b>ممبر واقعی</b> و <b>ری‌اکشن</b> بخر\n"
                      "🎁 هر روز جایزهٔ روزانه داری\n\n"
                      "همین الان شروع کن 👇")
    return f"{body}\n\n🔗 {link}"


@cb(r"^ref:banner$")
async def ref_banner(c, bot):
    uid = c.from_user.id
    link = f"https://t.me/{await core.bot_username(bot)}?start=ref_{uid}"
    markup = kb([b("🚀 ورود به ربات", url=link, style="success")])
    text = banner_text(link)
    photo = db.get_setting("banner_photo", "")
    try:
        if photo:
            await bot.send_photo(uid, photo, caption=text[:1024], reply_markup=markup)
        else:
            await bot.send_message(uid, text, reply_markup=markup)
    except Exception:
        await bot.send_message(uid, text, reply_markup=markup)
    await bot.send_message(uid, "👆 این بنر آمادهٔ توست؛ آن را <b>فوروارد</b> کن برای دوستان و گروه‌هایت. هر کس از لینک تو وارد شود و شرایط را کامل کند، پاداشش به حساب تو می‌آید.",
                           reply_markup=ui.back("ref:menu", "🔙 بازگشت"))
    await c.answer()


# ───────────────────────── راهنمایی هوشمند ─────────────────────────
def ref_reward_text():
    """متن پاداش دعوت که با گزینه‌های فعال (پرمیوم، گیفت، لول) تغییر می‌کند."""
    base = db.get_float("referral_reward", 1)
    parts = [f"هر دوست فعال <b>{money(base)}🦄</b>"]
    pb = db.get_float("referral_premium_bonus", 0)
    if pb > 0:
        parts.append(f"اگر پرمیوم تلگرام باشد <b>+{money(pb)}🦄</b> بیشتر")
    rules = db.ref_rules() if db.flag("ref_traits_enabled") else []
    if rules:
        best = {}
        for r in rules:
            best[r["kind"]] = max(best.get(r["kind"], 0), float(r["reward"]))
        names = {"nft": "گیفت NFT", "gift": "گیفت", "level": "لول تلگرامی"}
        for k, v in best.items():
            parts.append(f"اگر {names.get(k, db.RULE_KINDS.get(k, k))} داشته باشد تا <b>+{money(v)}🦄</b> بیشتر")
    return "؛ ".join(parts)


def help_pages():
    """فهرست (عنوان, متن) صفحه‌ها؛ فقط بخش‌های فعال ربات."""
    import member13_handlers as H
    import member13_ton
    stars_on = db.flag("stars_enabled")
    rx_on = H.reactions_enabled()
    daily_on = db.flag("daily_reward_enabled")
    ref_reward = money(db.get_float("referral_reward", 1))
    pages = []

    pages.append(("🚀 شروع سریع", [
        "<b>سه قدم تا رشد کانالت:</b>",
        "",
        "1️⃣ <b>یونی بگیر 🎁</b> — در چند کانال عضو شو، دوستانت را دعوت کن" + (" و جایزهٔ روزانه را بردار" if daily_on else "") + ".",
        "2️⃣ <b>یونی خرج کن 🚀</b> — «🚀 سفارش» را بزن، کانالت را بده، تعداد را بگو.",
        "3️⃣ <b>نتیجه را ببین 📊</b> — کاربران واقعی عضو می‌شوند و پیشرفت را همین‌جا می‌بینی.",
        "",
        "<b>🔥 سریع‌ترین راه یونی گرفتن</b>",
        f"👥 دعوت دوستان: {ref_reward_text()}. از «یونی بگیر ← دعوت» بنر آمادهات را بگیر و در گروه‌ها و استوری پخش کن.",
        "",
        "💡 یونی فقط برای سفارش خرج می‌شود و قابل برداشت نیست. هر جا گیج شدی، دکمهٔ «🏠 منو» همیشه آنجاست."]))

    free = ["<b>📢 آگهی‌ها در ربات</b>: لیست آگهی‌های باز. روی آگهی بزن ← «عضویت» ← برگرد و «دریافت پاداش».",
            "<b>📣 آگهی‌ها در کانال</b>: همین آگهی‌ها در کانال آگهی‌ها هم هستند؛ هر جا رسیدی، همان‌جا اقدام کن."]
    if stars_on:
        free.append("⭐ بعضی آگهی‌ها <b>دونیت</b> هستند: اگر خواستی روی پست دونیت می‌کنی و پاداش می‌گیری؛ کاملاً به‌دلخواه توست.")
    free.append("<b>👥 دعوت دوستان</b>: لینک و بنر اختصاصی تو؛ هر دوست فعال پاداش دارد.")
    if daily_on:
        free.append("<b>🎁 یونی روزانه</b>: روزی یک بار دکمه را بزن.")
    free += ["", "⚠️ فقط با دکمهٔ عضویتِ همان آگهی پاداش می‌گیری؛ اگر قبلاً عضو بوده‌ای پاداشی نیست. بعد از گرفتن پاداش، از کانال لفت نده."]
    pages.append(("🎁 یونی رایگان", free))

    pages.append(("👥 خرید ممبر", [
        "1️⃣ «🚀 سفارش» ← «خرید ممبر».",
        "2️⃣ لینک، @یوزرنیم یا آیدی کانال/گروه را بفرست (یا یک پیام از آن فوروارد کن).",
        "3️⃣ ربات باید در آن کانال/گروه <b>ادمین</b> باشد و تو هم ادمین باشی؛ آگهی برای همان ثبت می‌شود.",
        "4️⃣ تعداد و پاداش هر عضو را تعیین کن؛ هزینه از یونیت کم می‌شود.",
        "5️⃣ آگهی با لینک اختصاصی منتشر می‌شود و کاربران واقعی عضو می‌شوند.",
        "",
        core.cancel_notice() or "با تکمیل ظرفیت، آگهی خودکار بسته می‌شود.",
        "💡 پاداش بالاتر یعنی عضویت سریع‌تر."]))

    if rx_on:
        pages.append(("🛍 خرید ری‌اکشن", [
            "«🚀 سفارش» ← «خرید ری‌اکشن».",
            f"👍 <b>معمولی</b>: {H.rx_price_line(False)}",
            f"👑 <b>پرمیوم</b>: {H.rx_price_line(True)}",
            "",
            "• ری‌اکشن‌ها را <b>حساب‌های واقعی به‌صورت خودکار</b> می‌زنند.",
            "• لینک مستقیم پست را بفرست؛ پست باید در کانال/گروه عمومی باشد.",
            "• هر حساب روی هر پست یک ری‌اکشن می‌زند؛ ناموفق‌ها خودکار برمی‌گردد."]))
    if stars_on:
        pages.append(("⭐ ری‌اکشن استارز (دونیت)", [
            "«🚀 سفارش» ← «خرید ری‌اکشن» ← «استارز».",
            "• تو سفارش را ثبت می‌کنی؛ کاربران <b>به‌دلخواه خودشان</b> روی پست کانالت دونیت می‌کنند و پاداش یونی می‌گیرند؛ خودکار نیست.",
            f"• پاداش هر ⭐ را خودت تعیین می‌کنی (حداقل {money(db.get_float('stars_min_reward', 1))}🦄).",
            "• ربات باید ادمین کانالت باشد؛ استارزهای قبل از ثبت سفارش حساب نمی‌شوند."]))

    acct = ["<b>👤 حساب من</b>: موجودی، درآمد، آخرین تراکنش‌ها، لینک دعوت.",
            "<b>🛍 خریدهای من</b>: همهٔ آگهی‌ها و سفارش‌هایت؛ از همین‌جا مدیریت یا لغو می‌کنی.",
            "<b>👥 دوستان من</b>: لیست صفحه‌به‌صفحهٔ دوستانت؛ روی هر نام بزن تا پروفایل و یونیی که از او گرفته‌ای را ببینی."]
    if member13_ton.enabled():
        acct.append(f"<b>🦄 شارژ</b>: «حساب من» ← «شارژ و تراکنش‌ها» ← شارژ با TON؛ هر 1 TON = {money(db.get_float('ton_rate', 1000))}🦄 و با ممو اختصاصی خودت واریز کن تا خودکار شارژ شود.")
    if db.flag("transfer_enabled"):
        acct.append(f"<b>🔄 انتقال</b>: می‌توانی با آیدی عددی به کاربر دیگر یونی بدهی (کارمزد {money(db.get_float('transfer_fee_pct', 10))}٪).")
    if db.flag("levels_enabled"):
        acct.append("<b>🏅 سطح</b>: با فعالیت سطحت بالا می‌رود و هدیه و بونوس می‌گیری.")
    pages.append(("👤 حساب، دوستان و شارژ", acct))
    return pages


def help_kb(i, n):
    nav = []
    if i > 0:
        nav.append(b("◀️ قبلی", f"help:{i - 1}", "primary"))
    nav.append(b(f"{i + 1}/{n}", "noop", "primary"))
    if i + 1 < n:
        nav.append(b("بعدی ▶️", f"help:{i + 1}", "primary"))
    return kb(nav, [b("🏠 منو", "home", "danger")])


@cb(r"^help:")
async def help_page(c, state):
    state.clear()
    pages = help_pages()
    i = max(0, min(int(c.data.split(":")[1]), len(pages) - 1))
    title, lines = pages[i]
    await core.edit(c, panel(f"📘 راهنما — {title}", *lines), help_kb(i, len(pages)))
    await c.answer()


# ───────────────────────── مدیریت بنر (مالک/ادمین) ─────────────────────────
@cb(r"^admin:banner$", admin=True)
async def admin_banner(c, state):
    state.clear()
    has_photo = bool(db.get_setting("banner_photo", ""))
    has_text = bool(db.get_setting("banner_text", "").strip())
    await core.edit(c, panel("🖼 بنر دعوت",
                             f"🖼 عکس: <b>{'✅ تنظیم شده' if has_photo else 'ندارد (فقط متن)'}</b>",
                             f"📝 متن: <b>{'✏️ سفارشی' if has_text else 'پیش‌فرض'}</b>",
                             hint="کاربر با «دریافت بنر» یک پیام آماده با لینک اختصاصی خودش می‌گیرد. عکس را تنظیم نکنی فقط متن می‌رود. لینک کاربر خودکار زیر متن اضافه می‌شود."),
                    kb([b("🖼 تنظیم عکس", "banner:photo", "success"), b("📝 تنظیم متن", "banner:text", "success")],
                       [b("🗑 حذف عکس", "banner:delphoto", "danger"), b("♻️ متن پیش‌فرض", "banner:deltext", "danger")],
                       [b("👁 پیش‌نمایش", "banner:preview", "primary")],
                       [b("🔙 بازگشت", "admin:settings", "danger")]))
    await c.answer()


@cb(r"^banner:photo$", admin=True)
async def banner_photo_ask(c, state):
    state.set_state("banner_photo")
    await core.edit(c, panel("🖼 عکس بنر", hint="یک عکس بفرست (به‌صورت Photo، نه فایل)."), ui.back("admin:banner", "❌ انصراف"))
    await c.answer()


@on_state("banner_photo", admin=True)
async def banner_photo_save(m, state):
    if not m.photo:
        return await core.ans(m, "❌ لطفاً یک عکس بفرست.")
    db.set_setting("banner_photo", m.photo[-1].file_id)
    db.audit(m.from_user.id, "banner_photo", "set")
    state.clear()
    await core.ans(m, "✅ عکس بنر ثبت شد.", reply_markup=ui.back("admin:banner"))


@cb(r"^banner:text$", admin=True)
async def banner_text_ask(c, state):
    state.set_state("banner_text")
    await core.edit(c, panel("📝 متن بنر", hint="متن را بفرست (HTML ساده مجاز است). باید توضیح دهد کاربرِ دعوت‌شده وارد چه محیطی می‌شود. لینک اختصاصی هر کاربر خودکار زیرش اضافه می‌شود. حداکثر ۹۰۰ نویسه."),
                    ui.back("admin:banner", "❌ انصراف"))
    await c.answer()


@on_state("banner_text", admin=True)
async def banner_text_save(m, state):
    if not m.text:
        return
    t = (m.text_html or m.text or "").strip()
    if not t or len(t) > 900:
        return await core.ans(m, "❌ متن خالی یا بیش از ۹۰۰ نویسه است.")
    db.set_setting("banner_text", t)
    db.audit(m.from_user.id, "banner_text", "set")
    state.clear()
    await core.ans(m, "✅ متن بنر ثبت شد.", reply_markup=ui.back("admin:banner"))


@cb(r"^banner:delphoto$", admin=True)
async def banner_delphoto(c, state):
    db.set_setting("banner_photo", "")
    await c.answer("عکس حذف شد؛ بنر فقط متن می‌ماند.")
    await admin_banner(c, state)


@cb(r"^banner:deltext$", admin=True)
async def banner_deltext(c, state):
    db.set_setting("banner_text", "")
    await c.answer("متن پیش‌فرض برگشت.")
    await admin_banner(c, state)


@cb(r"^banner:preview$", admin=True)
async def banner_preview(c, bot):
    await ref_banner(c, bot)
