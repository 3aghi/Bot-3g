"""سیستم سطح‌بندی کاربران ممبرگیر (۱ تا ۳۰).

شرط‌های سطح ۲ تا ۵ دقیقاً طبق خواستهٔ مالک است؛ سطح ۶ تا ۳۰ با همان الگو و با رشد تدریجی ساخته می‌شود
تا هر سطح سخت‌تر از قبلی باز شود. هدیهٔ یونی و درصد بونوس هر سطح در پنل مالک قابل ویرایش است.

شرط‌ها (همه «حداقل» هستند):
  daily    تعداد دفعاتی که کاربر دکمهٔ جایزهٔ روزانه را زده
  refs     تعداد دعوت‌شدهٔ فعال (عادی)
  joins    تعداد آگهی‌هایی که در آن‌ها شرکت کرده (عضویت / دونیت استارز)
  orders   تعداد سفارش‌های ثبت‌شده (ممبر + ری‌اکشن + استارز)
  ton      مجموع TON که برای شارژ یونی واریز کرده
  premium  تعداد دعوت‌شدهٔ پرمیوم تلگرام
"""
import math

MAX_LEVEL = 30
METRICS = ("daily", "refs", "joins", "orders", "ton", "premium")
LABELS = {
    "daily": "🎁 دریافت جایزهٔ روزانه",
    "refs": "👥 دعوت دوست (عادی)",
    "joins": "📢 شرکت در آگهی‌ها",
    "orders": "🛒 ثبت سفارش",
    "ton": "👛 شارژ با TON",
    "premium": "⭐ دعوت کاربر پرمیوم",
}
UNITS = {"daily": "بار", "refs": "نفر", "joins": "آگهی", "orders": "سفارش", "ton": "TON", "premium": "نفر"}

# سطح ۲ تا ۵: طبق متن مالک. «بیش از ۱۰» = ۱۱ ، «بالای ۷» = ۸ ، «بیش از ۱۰۰» = ۱۰۱ ، «بالای ۵۰» = ۵۱
_FIXED = {
    2: dict(daily=3, refs=2, joins=5, orders=1, ton=0, premium=0),
    3: dict(daily=5, refs=3, joins=12, orders=2, ton=0, premium=0),
    4: dict(daily=11, refs=10, joins=50, orders=8, ton=0, premium=0),
    5: dict(daily=20, refs=50, joins=101, orders=51, ton=1, premium=10),
}
_GIFT = {2: 10, 3: 30, 4: 50, 5: 60}
_PCT = {2: 0.05, 3: 0.12, 4: 0.24, 5: 0.30}
_GROWTH = {"daily": 1.12, "refs": 1.16, "joins": 1.16, "orders": 1.16, "ton": 1.13, "premium": 1.16}


def _nice(x):
    x = math.ceil(x)
    if x >= 1000:
        return int(round(x / 50.0) * 50)
    if x >= 200:
        return int(round(x / 10.0) * 10)
    if x >= 50:
        return int(round(x / 5.0) * 5)
    return int(x)


def _build():
    table = {1: {m: 0 for m in METRICS}}
    for n in range(2, MAX_LEVEL + 1):
        if n in _FIXED:
            table[n] = dict(_FIXED[n])
            continue
        k = n - 5
        row = {}
        for m in METRICS:
            base = _FIXED[5][m]
            v = base * (_GROWTH[m] ** k)
            row[m] = round(v, 1) if m == "ton" else _nice(v)
        # هر سطح باید از قبلی سخت‌تر (یا برابر) باشد
        for m in METRICS:
            row[m] = max(row[m], table[n - 1][m])
        table[n] = row
    return table


REQ = _build()


def default_gift(n):
    if n <= 1:
        return 0
    return _GIFT.get(n, 60 + 10 * (n - 5))


def default_pct(n):
    if n <= 1:
        return 0.0
    return _PCT.get(n, round(0.30 + 0.05 * (n - 5), 2))


def requirements(n):
    return REQ[max(1, min(int(n), MAX_LEVEL))]


def met(stats, n):
    """True اگر شرط‌های سطح n کامل باشد."""
    r = requirements(n)
    return all(float(stats.get(m, 0) or 0) + 1e-9 >= float(r[m]) for m in METRICS)


def level_for(stats):
    """بالاترین سطحی که همهٔ سطح‌های قبلش هم کامل شده باشند (پیوسته)."""
    lvl = 1
    for n in range(2, MAX_LEVEL + 1):
        if met(stats, n):
            lvl = n
        else:
            break
    return lvl


def progress(stats, n):
    """[(metric, have, need, ok)] برای نمایش شرط‌های سطح n (فقط شرط‌های غیرصفر)."""
    r = requirements(n)
    out = []
    for m in METRICS:
        need = r[m]
        if not need:
            continue
        have = float(stats.get(m, 0) or 0)
        out.append((m, have, need, have + 1e-9 >= float(need)))
    return out


def fmt_num(x):
    x = float(x)
    return str(int(x)) if abs(x - int(x)) < 1e-9 else f"{x:.2f}".rstrip("0").rstrip(".")
