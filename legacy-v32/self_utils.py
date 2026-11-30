import os, re
from datetime import datetime, timezone
import pytz

TZ = pytz.timezone(os.environ.get("TIMEZONE", "Asia/Tehran"))

FONTS = {
    "normal": list("0123456789"),
    "bold": list("𝟎𝟏𝟐𝟑𝟒𝟓𝟔𝟕𝟖𝟗"),
    "mono": list("𝟶𝟷𝟸𝟹𝟺𝟻𝟼𝟽𝟾𝟿"),
    "circle": list("⓪①②③④⑤⑥⑦⑧⑨"),
    "double": list("𝟘𝟙𝟚𝟛𝟜𝟝𝟞𝟟𝟠𝟡"),
    "square": list("０１２３４５６７８９"),
    "fancy": list("𝟬𝟭𝟮𝟯𝟰𝟱𝟲𝟳𝟴𝟵"),
    "small": list("₀₁₂₃₄₅₆₇₈₉"),
    "persian": list("۰۱۲۳۴۵۶۷۸۹"),
}
FONT_TITLES = {"normal": "Normal", "bold": "Bold", "mono": "Mono", "circle": "Circle", "double": "Double",
               "square": "Square", "fancy": "Fancy", "small": "Small", "persian": "فارسی"}


_ALL_DIGITS = "".join("".join(v) for v in FONTS.values())
_CLOCK_TAIL = re.compile(r"\s*\|\s*[" + re.escape(_ALL_DIGITS) + r":\s]+$")


_DOT_TAIL = re.compile(r"\s*\|\s*(?:🟢|⚫️?|⚫)\s*$")


def parse_ref(text):
    """لینک/آیدی/یوزرنیم را به مرجع قابل‌استفادهٔ get_chat تبدیل می‌کند. → int | str | None
    t.me/c/<id>/<msg> ← -100<id> ؛ t.me/<username>[/<msg>] ← @username ؛ t.me/+hash ← همان لینک ؛ @user ؛ عدد."""
    t = (text or "").strip().split()[0] if (text or "").strip() else ""
    if not t:
        return None
    m = re.search(r"(?:https?://)?(?:t\.me|telegram\.me)/c/(\d+)", t)
    if m:
        return int("-100" + m.group(1))
    m = re.search(r"(?:https?://)?(?:t\.me|telegram\.me)/(\+[\w-]+|joinchat/[\w-]+)", t)
    if m:
        return "https://t.me/" + m.group(1)
    m = re.search(r"(?:https?://)?(?:t\.me|telegram\.me)/([A-Za-z][A-Za-z0-9_]{3,})", t)
    if m and m.group(1).lower() not in ("c", "s", "joinchat", "addlist"):
        return m.group(1)
    if re.fullmatch(r"@[A-Za-z][A-Za-z0-9_]{3,}", t):
        return t[1:]
    if re.fullmatch(r"-?\d{5,}", t):
        return int(t)
    return None


def strip_clock(name):
    """Remove legacy/current trailing clocks (HH:MM or old HH:MM:SS, any font) and the online dot."""
    value = _DOT_TAIL.sub("", name or "")
    # The older regex already handles both because it accepts repeated digit/colon
    # groups; keep it as the compatibility path for all installed font alphabets.
    return _CLOCK_TAIL.sub("", value).strip()


def stylize(s, font):
    d = FONTS.get(font, FONTS["bold"])
    return "".join(d[int(ch)] if ch.isdigit() else ch for ch in s)


def now_local():
    return datetime.now(TZ)


def to_local(dt):
    if dt is None:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(TZ)


def _g2j(gy, gm, gd):
    g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334]
    gy2 = gy + 1 if gm > 2 else gy
    days = 355666 + 365 * gy + (gy2 + 3) // 4 - (gy2 + 99) // 100 + (gy2 + 399) // 400 + gd + g_d_m[gm - 1]
    jy = -1595 + 33 * (days // 12053)
    days %= 12053
    jy += 4 * (days // 1461)
    days %= 1461
    if days > 365:
        jy += (days - 1) // 365
        days = (days - 1) % 365
    if days < 186:
        jm, jd = 1 + days // 31, 1 + days % 31
    else:
        jm, jd = 7 + (days - 186) // 30, 1 + (days - 186) % 30
    return jy, jm, jd


def fdate(dt):
    """Jalali date + time (local TZ)."""
    if not dt:
        return "-"
    d = to_local(dt)
    jy, jm, jd = _g2j(d.year, d.month, d.day)
    return f"{jy}/{jm:02d}/{jd:02d} {d.strftime('%H:%M')}"


def fdur(seconds):
    seconds = int(max(0, seconds))
    d, r = divmod(seconds, 86400)
    h, r = divmod(r, 3600)
    m = r // 60
    parts = []
    if d: parts.append(f"{d} روز")
    if h: parts.append(f"{h} ساعت")
    if m or not parts: parts.append(f"{m} دقیقه")
    return " و ".join(parts)


def esc(s):
    return str(s or "").replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


from self_texts import TEXTS, REL_TITLES, pick_text  # noqa: E402,F401


# ---- خوش‌آمد گروهی: جای‌نگه‌دار یکتا؛ فقط با str.replace (نه format) تا {} و < در نام‌ها مشکل نسازد ----
WELCOME_PLACEHOLDER = "{نام_کاربر}"


def render_welcome(template, users):
    """users: لیست (user_id, name). متن مالک escape می‌شود، سپس جای‌نگه‌دار با منشن HTML جایگزین می‌شود."""
    import html as _html
    mentions = "، ".join(f'<a href="tg://user?id={int(uid)}">{_html.escape(str(name or uid))}</a>' for uid, name in users)
    return _html.escape(template or "").replace(WELCOME_PLACEHOLDER, mentions)


def norm_chat(x):
    """آیدی/یوزرنیم چت را برای Pyrogram آماده می‌کند: رشتهٔ عددی («-100123») باید int شود وگرنه به‌عنوان یوزرنیم خوانده می‌شود."""
    import re as _re
    s = str(x).strip()
    if _re.fullmatch(r"-?\d+", s):
        return int(s)
    return s.lstrip("@")


def lite_client_kwargs():
    """تنظیمات سبک Client پایروگرام؛ فقط پارامترهایی که نسخهٔ نصب‌شده می‌شناسد (workers = تعداد نخ‌های اضافه، هندلرها async‌اند)."""
    try:
        import inspect
        from pyrogram import Client
        params = inspect.signature(Client.__init__).parameters
        return {"workers": 2} if "workers" in params else {}
    except Exception:
        return {}
