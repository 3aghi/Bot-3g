"""متن و کیبوردهای ربات ممبرگیر. هر «پنل» = متن + دکمه‌ها، همه از همین‌جا ساخته می‌شوند."""
import html
import os
import re

from telegram import InlineKeyboardButton, InlineKeyboardMarkup

LINE = "━━━━━━━━━━━━━━━━"


def esc(s):
    return html.escape(str(s if s is not None else ""))


def money(x):
    s = f"{float(x):.4f}".rstrip("0").rstrip(".")
    return s or "0"


CURRENCIES = (("🦄", "یونی"), ("💎", "الماس"), ("🪙", "سکه"), ("⚡", "انرژی"), ("💵", "دلار"))
DEFAULT_CUR = CURRENCIES[0]


def currency():
    """(آیکون, نام) ارز فعلی؛ مالک از پنل تنظیمات عوضش می‌کند. مقدار قدیمی/نامعتبر ← پیش‌فرض 🦄 یونی."""
    try:
        import member13_db as _db
        v = _db.get_setting("currency_pair", "")
        if "|" in v:
            ic, nm = v.split("|", 1)
            if ic and nm:
                return ic, nm
    except Exception:
        pass
    return DEFAULT_CUR


def icon_fix(text):
    """متن‌های ربات با 🦄 و «یونی» نوشته شده‌اند؛ اگر مالک ارز دیگری انتخاب کرده باشد، هنگام ارسال جایگزین می‌شود."""
    ic, nm = currency()
    if (ic, nm) == DEFAULT_CUR:
        return text
    return str(text).replace(DEFAULT_CUR[0], ic).replace(DEFAULT_CUR[1], nm)


def _probe_style():
    """آیا نسخهٔ نصب‌شدهٔ PTB پارامتر style (دکمهٔ رنگی Bot API 9.4) را مستقیم می‌شناسد؟"""
    try:
        InlineKeyboardButton("x", callback_data="x", style="primary")
        return True
    except TypeError:
        return False


STYLE_NATIVE = _probe_style()
STYLES_ON = os.environ.get("BUTTON_STYLES", "1") != "0"


def b(text, data=None, style="primary", url=None):
    """ساخت دکمهٔ اینلاین رنگی (primary/success/danger). اگر PTB نصب‌شده style را نشناسد، از api_kwargs استفاده می‌شود."""
    text = icon_fix(text)
    kw = {}
    if STYLES_ON and style:
        if STYLE_NATIVE:
            kw["style"] = style
        else:
            kw["api_kwargs"] = {"style": style}
    if url is not None:
        return InlineKeyboardButton(text, url=url, **kw)
    return InlineKeyboardButton(text, callback_data=data, **kw)


def kb(*rows):
    return InlineKeyboardMarkup([list(r) for r in rows if r])


def panel(title, *lines, hint=None):
    out = [f"<b>{title}</b>", LINE]
    out += [l for l in lines if l is not None]
    if hint:
        out += [LINE, hint]
    return icon_fix("\n".join(out))


def bar(done, total, width=10):
    total = max(int(total), 1)
    n = round(width * min(done, total) / total)
    return "▰" * n + "▱" * (width - n) + f" {int(100 * min(done, total) / total)}%"


def back(data="home", text="🔙 بازگشت"):
    return kb([b(text, data, "danger")])


# ───────────────────────── پشتیبانی ─────────────────────────
def support_url(raw=None):
    """لینک دکمهٔ پشتیبانی. ورودی می‌تواند @یوزرنیم، لینک t.me، لینک کامل یا آیدی عددی کاربر باشد."""
    if raw is None:
        try:
            import member13_db as _db
            raw = _db.get_setting("support_target", "")
        except Exception:
            raw = ""
        if not raw:
            raw = os.environ.get("SUPPORT_USERNAME", "")
    t = str(raw or "").strip()
    if not t:
        return ""
    if re.fullmatch(r"\d{5,15}", t):
        return f"tg://user?id={t}"
    if t.startswith(("http://", "https://", "tg://")):
        return t
    t = re.sub(r"^(?:t\.me|telegram\.me)/", "", t, flags=re.I).lstrip("@")
    return f"https://t.me/{t}" if re.fullmatch(r"[A-Za-z0-9_]{4,32}", t) else ""


def support_button():
    url = support_url()
    return b("🆘 پشتیبانی", url=url, style="danger") if url else b("🆘 پشتیبانی", "support", "danger")


def _lvl(u):
    try:
        return int(u["level"] or 1)
    except Exception:
        return 1


# ───────────────────────── منوی اصلی ─────────────────────────
def main_menu(is_admin=False):
    """چیدمان: سفارش | یونی بگیر ← پشتیبانی | راهنما ← حساب من (برای مدیر: حساب من | پنل مدیریت)."""
    last = [b("👤 حساب من", "acct", "primary")]
    if is_admin:
        last.append(b("⚙️ پنل مدیریت", "admin:home", "primary"))
    return kb(
        [b("🚀 سفارش", "order:new", "success"), b("🎁 یونی بگیر", "free:menu", "success")],
        [support_button(), b("📘 راهنما", "help:0", "primary")],
        last,
    )


def next_step(u, s):
    """«قدم بعدی» برای کاربر؛ یک جملهٔ ساده بر اساس وضعیتش تا گیج نشود."""
    bal = float(u["balance"] or 0)
    if s.get("orders_open") or s.get("rx_orders"):
        return "📊 سفارش فعال داری؛ پیشرفتش را از «حساب من ← سفارش‌ها» ببین."
    if bal <= 0:
        return "👉 قدم اول: دکمهٔ «🎁 یونی بگیر» را بزن و چند یونی رایگان جمع کن."
    return "👉 قدم بعدی: با یونی‌هایت «🚀 سفارش» را بزن و ممبر یا ری‌اکشن بگیر."


def home_text(u, s, open_ads=None):
    name = esc(u["first_name"] or "دوست من")
    return panel(
        "🦄 ممبرگیر",
        f"👋 سلام <b>{name}</b>",
        f"🦄 یونی تو: <b>{money(u['balance'])}</b>   🏅 سطح <b>{_lvl(u)}</b>",
        "",
        next_step(u, s),
        "",
        "ساده است: <b>یونی بگیر</b> ← <b>یونی خرج کن</b> ← کانالت رشد می‌کند 🚀",
        hint="🤔 گیج شدی؟ «📘 راهنما» را بزن.")


def free_hub_text(u, s, open_ads, reward, receipt_url="", star_ads=0, premium_bonus=0.0, level_pct=0.0, stars_on=False, daily_on=True, notice=None, trait_hint=""):
    lines = ([notice, ""] if notice else []) + [f"🦄 موجودی شما: <b>{money(u['balance'])}🦄</b>", "",
                                                  "با یونی رایگان می‌توانی برای کانال یا گروهت ممبر و ری‌اکشن سفارش بدهی. راه‌های گرفتنش:", ""]
    lines.append("📣 <b>آگهی‌ها در کانال</b> — وارد کانال آگهی‌ها شو؛ در هر آگهی عضو شو (یا استارز بده) و دکمهٔ «دریافت پاداش / بررسی» را بزن")
    inv = f"👥 <b>دعوت دوستان</b> — هر دوست فعال <b>{money(reward)}🦄</b>"
    if premium_bonus > 0:
        inv += f" (دوست پرمیوم: <b>+{money(premium_bonus)}🦄</b> بیشتر)"
    if trait_hint:
        inv += f"\n   {trait_hint}"
    lines.append(inv)
    if daily_on:
        lines.append("🎁 <b>یونی روزانه</b> — هر روز یک بار بزن و یونی بگیر")
    if level_pct > 0:
        lines += ["", f"🏅 سطح شما <b>{_lvl(u)}</b> است: روی همهٔ این راه‌ها <b>{money(level_pct)}٪</b> بونوس می‌گیرید."]
    return panel("🎁 یونی رایگان", *lines, hint="💡 یونی فقط برای ثبت سفارش خرج می‌شود و قابل برداشت نیست.")


def free_hub_kb(receipt_url="", stars_on=False, daily_done=False):
    """ردیف اول: آگهی‌ها در ربات | آگهی‌ها در کانال. ردیف دوم: دعوت دوستان | یونی روزانه. دکمهٔ دونیت جدا نیست؛ دونیت‌ها داخل آگهی‌ها هستند."""
    try:
        import member13_db as _db
        daily = _db.flag("daily_reward_enabled")
    except Exception:
        daily = False
    chan = b("📣 آگهی‌ها در کانال", url=receipt_url, style="primary") if receipt_url else b("📣 آگهی‌ها در کانال", "free:chan", "primary")
    rows = [[chan]]
    second = [b("👥 دعوت دوستان", "ref:menu", "success")]
    if daily:
        second.append(b("✅ امروز گرفتی" if daily_done else "🎁 یونی روزانه", "daily:claim", "primary" if daily_done else "success"))
    rows.append(second)
    rows.append([b("🏠 منو", "home", "danger")])
    return kb(*rows)


# ───────────────────────── کارت آگهی ─────────────────────────
STATUS_LINE = {
    "open": "🟢 <b>فعال</b>",
    "done": "✅ <b>تکمیل شد</b> — لینک این آگهی غیرفعال شد",
    "cancelled": "⛔ <b>بسته شد</b> — لینک این آگهی غیرفعال شد",
}


def filled(o):
    return int(o["quantity"]) - int(o["remaining"])


def fa_deadline(o):
    from datetime import datetime, timezone
    try:
        left = (datetime.fromisoformat(o["expires_at"]) - datetime.now(timezone.utc)).total_seconds() / 60
    except Exception:
        return ""
    return "کمتر از یک دقیقه دیگر" if left < 1 else f"حدود {duration_fa(max(1, round(left)))} دیگر"


def duration_fa(mins):
    mins = int(mins)
    if mins % 1440 == 0:
        return f"{mins // 1440} روز"
    if mins % 60 == 0:
        return f"{mins // 60} ساعت"
    if mins > 60:
        return f"{mins // 60} ساعت و {mins % 60} دقیقه"
    return f"{mins} دقیقه"


def order_text(o, with_steps=True):
    kind = "کانال" if (o["target_type"] or "") == "channel" else "گروه"
    f = filled(o)
    lines = [
        f"🎯 {kind}: <b>{esc(o['target_title'])}</b>",
        f"🦄 پاداش هر عضو: <b>{money(o['price_per_member'])}🦄</b>",
        f"👥 پیشرفت: <b>{f}/{o['quantity']}</b>",
        bar(f, o["quantity"]),
    ]
    if o["description"]:
        lines.append(f"📝 {esc(o['description'])}")
    lines.append(STATUS_LINE.get(o["status"], o["status"]))
    hint = None
    if with_steps and o["status"] == "open":
        hint = ("① روی «عضویت» بزنید و جوین شوید\n"
                "② برگردید و «دریافت پاداش» را بزنید\n"
                "💡 فقط با دکمهٔ عضویتِ همین آگهی پاداش می‌گیرید.")
    return panel(f"📢 آگهی عضویت #{o['id']}", *lines, hint=hint)


def order_card_kb(o, bot_username, in_bot=False, back_to=None):
    """چیدمان دو‌تا‌دوتا. in_bot=False: کارت داخل کانال رسیدها (دکمه‌های لینک‌دار). in_bot=True: داخل چت ربات."""
    rows = []
    if o["status"] == "open":
        top = []
        if o["invite_link"]:
            top.append(b("🟢 عضویت در " + ("کانال" if o["target_type"] == "channel" else "گروه"),
                         url=o["invite_link"], style="success"))
        top.append(b("🦄 دریافت پاداش", f"claim:{o['id']}", "primary"))
        rows.append(top)
        second = []
        if not in_bot and bot_username:
            second.append(b("🤖 ورود به ربات", url=f"https://t.me/{bot_username}?start=ad_{o['id']}", style="primary"))
        if in_bot:
            second.append(b("🚩 گزارش", f"ad:report:{o['id']}", "danger"))
            if back_to:
                second.append(b("🔙 بازگشت", back_to, "danger"))
        elif bot_username:
            second.append(b("🚩 گزارش", url=f"https://t.me/{bot_username}?start=rep_{o['id']}", style="danger"))
        rows.append(second)
    else:
        if not in_bot and bot_username:
            rows.append([b("🤖 ورود به ربات", url=f"https://t.me/{bot_username}", style="primary")])
        if in_bot and back_to:
            rows.append([b("🔙 بازگشت", back_to, "danger")])
    return kb(*rows)


# ───────────────────────── سفارش (ثبت آگهی) ─────────────────────────
def add_bot_kb(bot_username, extra_rows=()):
    rows = []
    if bot_username:
        rows.append([b("➕ افزودن به کانال", url=f"https://t.me/{bot_username}?startchannel=true&admin=invite_users+post_messages", style="success"),
                     b("➕ افزودن به گروه", url=f"https://t.me/{bot_username}?startgroup=true&admin=invite_users", style="success")])
    rows += list(extra_rows)
    return kb(*rows)


ORDER_START = panel(
    "👥 خرید ممبر",
    "کانال یا گروهی که می‌خواهید ممبر بگیرد را بفرستید:",
    "• <code>@username</code> یا لینک عمومی",
    "• آیدی عددی (مثل <code>-1001234567890</code>)",
    "• یا یک پیام از کانالتان را همین‌جا <b>فوروارد</b> کنید",
    "",
    "<b>📋 سیستم چطور کار می‌کند؟</b>",
    "1️⃣ ربات باید <b>ادمین</b> آن کانال/گروه باشد (دسترسی «دعوت کاربران») و شما هم ادمین آن باشید؛ آگهی برای همان ثبت می‌شود.",
    "2️⃣ بعد تعداد ممبر و پاداش هر عضو را تعیین می‌کنید؛ هزینهٔ کل همان لحظه از یونی شما کم می‌شود.",
    "3️⃣ آگهی شما با لینک اختصاصی در ربات و کانال آگهی‌ها نمایش داده می‌شود و کاربران واقعی با عضو شدن، پاداش می‌گیرند.",
    "4️⃣ با تکمیل ظرفیت، آگهی و لینکش خودکار بسته می‌شود.",
    hint="💡 پاداش بالاتر = عضویت سریع‌تر. آگهی ناتمام طبق قانون ربات (حذف خودکار/بازگشت یونی) که هنگام ثبت می‌بینید بسته می‌شود.")


def need_admin_text(title, why):
    return panel("🤖 ربات ادمین نیست", f"مقصد: <b>{esc(title)}</b>", f"❌ {why}",
                 hint="ربات را در این کانال/گروه <b>ادمین</b> کنید (دسترسی «دعوت کاربران» لازم است)، "
                      "سپس «بررسی مجدد» را بزنید.")


# ───────────────────────── مدیریت ─────────────────────────
def onoff(v):
    return "✅ روشن" if v else "❌ خاموش"


def _db_tier():
    try:
        import member13_db as _db
        return _db.tier()
    except Exception:
        return "pro"


def admin_menu(st):
    pl = _db_tier()
    if pl == "normal":          # پلن رایگان: پنل خیلی محدود
        return kb(
            [b("📊 داشبورد", "admin:stats", "primary"), b("👤 کاربران", "admin:user", "primary")],
            [b("⚡ قیمت ممبر", "admin:os:member", "success"), b("🎁 پاداش‌ها", "admin:money", "success")],
            [b("📦 آگهی‌ها", "admin:orders", "primary"), b("🧾 کانال آگهی‌ها", "admin:receipt", "primary")],
            [b("🧾 لاگ مدیریت", "admin:audit", "primary"), b("🏠 منوی کاربری", "home", "danger")])
    return kb(
        [b("📊 داشبورد", "admin:stats", "primary"), b("👤 کاربران", "admin:user", "primary")],
        [b("🛒 تنظیم سفارش‌ها", "admin:orderset", "success"), b("🎁 پاداش‌ها و سطح‌ها", "admin:money", "success")],
        [b("📦 آگهی‌ها", "admin:orders", "primary")],
        [b("⚙️ تنظیمات", "admin:settings", "primary"), b("📣 پیام همگانی", "admin:broadcast", "primary")],
        [b("🧾 لاگ مدیریت", "admin:audit", "primary"), b("🏠 منوی کاربری", "home", "danger")])


def admin_text(st):
    return panel(
        "⚙️ پنل مالک ممبرگیری رایگان",
        f"👥 کاربران: <b>{st['users']}</b> | فعال ۲۴ساعت: <b>{st['active24']}</b>",
        f"📦 آگهی باز: <b>{st['open']}</b> | تکمیل‌شده: <b>{st['done']}</b>",
        f"✅ عضویت‌های تأییدشده: <b>{st['joins']}</b> | پرداختی به اعضا: <b>{money(st['paid'])}🦄</b>",
        f"💳 مجموع موجودی کاربران: <b>{money(st['balance'])}🦄</b> | 🦄 شارژ TON: <b>{money(st['ton_paid'])}🦄</b>",
        f"🚫 کاربر مسدود: <b>{st['banned']}</b> | چت مسدود: <b>{st['blocked']}</b>",
        hint=({"normal": "🆓 پلن رایگان: فقط ممبرگیریِ بسته‌ای (۱۰/۲۵/۱۰۰) با مالیات ثابت ۲۰٪؛ دسترسی‌های مالک محدود است. برای امکانات بیشتر ربات را «پولی» یا «سلطنتی» کنید.\n",
                   "silver": "💳 پلن پولی: ممبرگیری کامل با آگهی دلخواه و تنظیم همهٔ درصدها؛ ری‌اکشن، استارز، لول و ممبر فیک فقط در «سلطنتی».\n"}.get(_db_tier(), ""))
             + "🛒 تنظیم سفارش‌ها: ممبر، ری‌اکشن، پرمیوم، استارز\n🎁 پاداش‌ها: دعوت، روزانه، سطح‌ها\n⚙️ تنظیمات: ادمین، جوین اجباری، پشتیبانی، کیف پول")


# کلیدهای عددیِ قابل ویرایش: (کلید, عنوان, نوع)
MONEY_KEYS = [
    ("referral_reward", "👥 پاداش هر دعوت (🦄)", "float"),
    ("referral_premium_bonus", "⭐ پاداش اضافهٔ دعوتِ کاربر پرمیوم (🦄)", "float"),
    ("first_login_reward", "🎁 پاداش ورود (🦄)", "float"),
    ("daily_reward_amount", "🎁 مقدار جایزهٔ روزانه (🦄)", "float"),
    ("level_bonus_mult", "🏅 ضریب درصد بونوس سطح‌ها", "float"),
    ("transfer_fee_pct", "💸 کارمزد انتقال (٪)", "float"),
    ("transfer_min", "🔄 حداقل مبلغ انتقال (🦄)", "float"),
    ("member_min_price", "📉 حداقل قیمت هر عضو (🦄)", "float"),
    ("member_max_price", "📈 حداکثر قیمت هر عضو (🦄)", "float"),
    ("member_min_qty", "🔻 حداقل تعداد آگهی ممبر", "int"),
    ("member_max_qty", "🔺 حداکثر تعداد آگهی ممبر", "int"),
]
