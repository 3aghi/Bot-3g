"""کیف پول ربات مادر: موجودی TON (💎) و استارز (⭐) هر کاربر، با «ردیابی منشأ» پول.

اصل‌ها
• هر واریز/پاداش/انتقال یک «لات» می‌سازد (مقدار، منبع، از کدام کاربر). موجودی = مجموع باقی‌ماندهٔ لات‌ها.
• هر برداشت/خرج از قدیمی‌ترین لات‌ها کم می‌شود (FIFO) و «ردّ» مصرف ذخیره می‌شود؛
  برای برداشت، همین ردّ به مالک نشان داده می‌شود (این TON از کجا آمده: شارژ خودش، پاداش زیرمجموعه، انتقال…).
• TON به نانوتون (عدد صحیح) و استارز به عدد صحیح نگه‌داری می‌شود؛ هیچ خطای اعشاری‌ای وجود ندارد.
• همهٔ عملیات داخل یک تراکنش SQLite (BEGIN IMMEDIATE) انجام می‌شود؛ واریز تکراری (هش/شارژ) فقط یک‌بار اثر می‌کند.
"""
import json
import secrets
from contextlib import contextmanager

NANO = 10 ** 9
CURS = ("ton", "stars")
ICON = {"ton": "💎", "stars": "⭐"}
NAME = {"ton": "تون", "stars": "استارز"}
SOURCE_LABEL = {"deposit": "شارژ مستقیم", "referral": "پاداش زیرمجموعه", "transfer_in": "انتقال از کاربر",
                "refund": "بازگشت وجه", "admin": "شارژ مدیر", "restore": "بازگشت برداشت ردشده", "duel": "برد دوئل بمب", "game": "برد بازی"}
PLAN_DAYS = (1, 3, 7, 15, 30, 90, 120, 365)
KINDS = ("selfbot", "gifthunter", "groupmgr", "saghipool", "mediabot", "anonbot", "contest", "storebuilder", "gamebot", "ultrabot", "reactionbot", "member13", "uploader")
PRO_KINDS = ("selfbot", "member13", "uploader", "gamebot")           # این نوع‌ها سطح دارند (ممبرگیر: رایگان/کاری/سلطنتی؛ آپلودر و بازی: رایگان/پولی)
FREE_TIER_KINDS = ("member13", "uploader", "gamebot")          # سطح پایهٔ این نوع‌ها «رایگان» است: بدون قیمت ساخت/اشتراک
FREE_DAYS_DEFAULT = {"member13": "30"}       # ممبرگیر رایگان فقط یک ماه رایگان است؛ بعد باید «کاری» بخرد (۰ = دائمی)

DEFAULTS = {
    "public_mode": "1",                      # ربات مادر عمومی است
    "ton_address": "", "memo_prefix": "SBF", "toncenter_key": "",
    "ref_pct": "10",                         # پاداش دعوت‌کننده از هر شارژ زیرمجموعه (٪)
    "wd_fee_ton": "0", "wd_fee_stars": "0",  # کمیسیون برداشت (٪)
    "xf_fee_ton": "0", "xf_fee_stars": "0",  # کمیسیون انتقال بین کاربران (٪)
    "min_wd_ton": "1", "min_wd_stars": "50", "min_xf_ton": "0.1", "min_xf_stars": "1",
    "min_dep_ton": "0.05", "min_dep_stars": "1",
    "stars_hold_days": "21",                 # v32: استارز واریزی تا این‌قدر روز قابل برداشت نیست (ضد ریفاند تلگرام)؛ ۰ = بدون قفل
}
for _k in KINDS:
    DEFAULTS[f"build:{_k}:ton"] = "0"; DEFAULTS[f"build:{_k}:stars"] = "0"
for _k in PRO_KINDS:
    DEFAULTS[f"pro:{_k}:ton"] = "0"; DEFAULTS[f"pro:{_k}:stars"] = "0"
DEFAULTS["pro:selfbot_s:ton"] = "0"; DEFAULTS["pro:selfbot_s:stars"] = "0"       # سلف‌ساز نقره
DEFAULTS["pro:member13_s:ton"] = "0"; DEFAULTS["pro:member13_s:stars"] = "0"       # ممبرگیر کاری
for _k in FREE_TIER_KINDS:
    DEFAULTS[f"free_days:{_k}"] = FREE_DAYS_DEFAULT.get(_k, "0")
for _d in PLAN_DAYS:
    DEFAULTS[f"plan:{_d}:ton"] = "0"; DEFAULTS[f"plan:{_d}:stars"] = "0"

_DB = {"ctx": None, "owner": 0}

SCHEMA = """
CREATE TABLE IF NOT EXISTS mk_settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS mk_users(
  user_id INTEGER PRIMARY KEY, ref_by INTEGER, ton_wallet TEXT DEFAULT '', memo TEXT UNIQUE,
  banned INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS mk_lots(
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, cur TEXT NOT NULL, amount INTEGER NOT NULL,
  remaining INTEGER NOT NULL, source TEXT NOT NULL, src_user INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL, hold_until INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS idx_mk_lots_user ON mk_lots(user_id,cur,remaining,id);
CREATE TABLE IF NOT EXISTS mk_tx(
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, cur TEXT NOT NULL, amount INTEGER NOT NULL,
  kind TEXT NOT NULL, ref TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_mk_tx_user ON mk_tx(user_id,id);
CREATE TABLE IF NOT EXISTS mk_deposits(
  ref_id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, cur TEXT NOT NULL, amount INTEGER NOT NULL, memo TEXT DEFAULT '',
  created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS mk_coupons(
  code TEXT PRIMARY KEY, pct INTEGER NOT NULL, max_uses INTEGER NOT NULL DEFAULT 0, used INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS mk_coupon_uses(code TEXT NOT NULL, user_id INTEGER NOT NULL, ts TEXT NOT NULL, PRIMARY KEY(code, user_id));
CREATE TABLE IF NOT EXISTS mk_unmatched(ref_id TEXT PRIMARY KEY, amount INTEGER NOT NULL, comment TEXT, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS mk_withdrawals(
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, cur TEXT NOT NULL, amount INTEGER NOT NULL,
  fee INTEGER NOT NULL, net INTEGER NOT NULL, address TEXT DEFAULT '', status TEXT NOT NULL DEFAULT 'pending',
  trace TEXT NOT NULL DEFAULT '[]', created_at TEXT NOT NULL, decided_at TEXT);
"""


def init(db_ctx, owner_id):
    """db_ctx: تابع contextmanager که اتصال sqlite (با row_factory=Row) می‌دهد."""
    _DB["ctx"] = db_ctx
    _DB["owner"] = int(owner_id)
    with db_ctx() as c:
        c.executescript(SCHEMA)
        for k, v in DEFAULTS.items():
            c.execute("INSERT OR IGNORE INTO mk_settings(key,value) VALUES(?,?)", (k, v))
        try:
            c.execute("ALTER TABLE mk_lots ADD COLUMN hold_until INTEGER NOT NULL DEFAULT 0")
        except Exception:
            pass
        _migrate_hold(c)


def _epoch():
    import time
    return int(time.time())


def hold_days():
    try:
        return max(0, int(float(setting("stars_hold_days", "21"))))
    except Exception:
        return 21


def _migrate_hold(c):
    """یک‌بار: لات‌های استارزِ واریز/پاداش/انتقال که هنوز در بازهٔ قفل‌اند، از تاریخ ساخت خودشان قفل می‌شوند."""
    if c.execute("SELECT 1 FROM mk_settings WHERE key='hold_migrated'").fetchone():
        return
    from datetime import datetime
    days = hold_days()
    now = _epoch()
    owner = _DB["owner"]
    if days:
        for r in c.execute("SELECT id,created_at,note FROM mk_lots WHERE cur='stars' AND remaining>0 AND hold_until=0 AND user_id!=? AND source IN ('deposit','referral','transfer_in')", (owner,)).fetchall():
            if (r["note"] or "").startswith(("کمیسیون", "مالیات")):
                continue
            try:
                t = int(datetime.fromisoformat(r["created_at"]).timestamp()) + days * 86400
            except Exception:
                continue
            if t > now:
                c.execute("UPDATE mk_lots SET hold_until=? WHERE id=?", (t, r["id"]))
    c.execute("INSERT OR REPLACE INTO mk_settings(key,value) VALUES('hold_migrated','1')")


@contextmanager
def tx():
    """تراکنش اتمیک."""
    with _DB["ctx"]() as c:
        c.execute("BEGIN IMMEDIATE")
        try:
            yield c
        except Exception:
            c.rollback()
            raise


def _now():
    from datetime import datetime, timezone
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


# ───────────────────────── واحدها ─────────────────────────
def to_units(cur, x):
    """عدد کاربر (TON اعشاری / استارز صحیح) ← واحد داخلی. نامعتبر = None."""
    try:
        v = float(str(x).replace(",", ".").strip())
    except (TypeError, ValueError):
        return None
    if v != v or v in (float("inf"), float("-inf")) or v < 0:
        return None
    if cur == "ton":
        return int(round(v * NANO))
    return int(v) if v == int(v) else None


def ton_str(u):
    return f"{u / NANO:.3f}"


def fmt(cur, u, icon=True):
    s = ton_str(u) if cur == "ton" else str(int(u))
    return (ICON[cur] + s) if icon else s


def human(cur, u):
    """متن فارسی کامل: «۱.۶۹۰ 💎 تون» / «20 ⭐ استارز»."""
    return f"{ton_str(u) if cur == 'ton' else int(u)} {ICON[cur]}"


def header(uid):
    """نوار بالای منو: ⭐20 💎1.690"""
    b = balances(uid)
    return f"⭐{b['stars']} 💎{ton_str(b['ton'])}"


# ───────────────────────── تنظیمات ─────────────────────────
def setting(k, default=""):
    with _DB["ctx"]() as c:
        r = c.execute("SELECT value FROM mk_settings WHERE key=?", (k,)).fetchone()
    return r["value"] if r else DEFAULTS.get(k, default)


def set_setting(k, v):
    with _DB["ctx"]() as c:
        c.execute("INSERT INTO mk_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", (k, str(v)))


def price(key, cur):
    """قیمت یک کلید (build:/pro:/plan:) به واحد داخلی؛ ۰ = تعیین نشده."""
    v = setting(f"{key}:{cur}", "0")
    u = to_units(cur, v)
    return u or 0


def plan_prices(kind, days):
    """قیمت اشتراک یک مدت: {"ton": واحد داخلی, "stars": عدد}.
    اگر برای «همان نوع ربات» ردیف اختصاصی (plan:{kind}:{days}) ثبت شده باشد، کل همان ردیف ملاک است؛
    وگرنه قیمت عمومی مدت (plan:{days}) که ربات مادر از قبل استفاده می‌کرد. ۰ = تعیین نشده."""
    if kind:
        t, s = price(f"plan:{kind}:{days}", "ton"), price(f"plan:{kind}:{days}", "stars")
        if t or s:
            return {"ton": t, "stars": s}
    return {"ton": price(f"plan:{days}", "ton"), "stars": price(f"plan:{days}", "stars")}


def plan_price(kind, days, cur):
    return plan_prices(kind, days)[cur]


def plan_days_for(kind=None):
    """مدت‌هایی که برای این نوع ربات (اختصاصی یا عمومی) حداقل یک قیمت دارند."""
    return [d for d in PLAN_DAYS if any(plan_prices(kind, d).values())]


# ───────────────────────── پلن‌های هر ربات × هر سطح (قیمت و مدت جدا) ─────────────────────────
# مالک برای «هر نوع ربات» و «هر سطح آن» فهرست دلخواه (مدت + قیمت تون + قیمت استارز) می‌گذارد:
#   setting  tpl:<kind>:<tier>  = [{"d": 30, "ton": "1.5", "stars": "200"}, ...]
# قیمت هر ردیف «کل قیمت همان سطح برای همان مدت» است (هزینهٔ ساخت یک‌بارهٔ build:<kind> جدا و اضافه می‌شود).
# اگر فهرستی ثبت نشده باشد، رفتار قبلی (قیمت عمومی مدت‌ها + مابه‌التفاوت سطح) حفظ می‌شود.
TIER_ORDER = {"selfbot": ("normal", "silver", "pro"), "member13": ("normal", "silver", "pro"),
              "uploader": ("normal", "pro"), "gamebot": ("normal", "pro")}
MAX_PLAN_DAYS = 3650


def tiers_of(kind):
    return TIER_ORDER.get(kind, ("normal",))


def tier_pkey(kind, tier):
    """کلید قیمت سطح (مابه‌التفاوت نسخهٔ قدیمی)؛ سطح پایه = None."""
    if tier == "normal" or kind not in PRO_KINDS:
        return None
    return f"pro:{kind}_s" if tier == "silver" else f"pro:{kind}"


def tier_surcharge(kind, tier, cur):
    k = tier_pkey(kind, tier)
    return price(k, cur) if k else 0


def free_days(kind):
    """ممبرگیر رایگان: تعداد روزهای رایگان (۰ = دائمی)."""
    try:
        return max(0, min(MAX_PLAN_DAYS, int(float(setting(f"free_days:{kind}", "0") or 0))))
    except ValueError:
        return 0


def tier_plans_raw(kind, tier):
    """فهرست ثبت‌شده توسط مالک: [{"days","ton","stars"}] به واحد داخلی؛ خالی = ثبت نشده."""
    try:
        data = json.loads(setting(f"tpl:{kind}:{tier}", "") or "[]")
    except ValueError:
        return []
    out = []
    for it in data if isinstance(data, list) else []:
        try:
            d = int(it.get("d"))
        except (TypeError, ValueError, AttributeError):
            continue
        t, st = to_units("ton", it.get("ton") or 0) or 0, to_units("stars", it.get("stars") or 0) or 0
        if 1 <= d <= MAX_PLAN_DAYS and (t or st):
            out.append({"days": d, "ton": t, "stars": st})
    return sorted(out, key=lambda x: x["days"])


def set_tier_plans(kind, tier, items):
    """items: [{"days": 30, "ton": "1.5", "stars": "200"}]. نامعتبر: ValueError. فهرست خالی = پاک‌کردن (برگشت به رفتار قبلی)."""
    if kind not in KINDS or tier not in tiers_of(kind):
        raise ValueError("نوع ربات یا سطح نامعتبر است")
    if not isinstance(items, list) or len(items) > 24:
        raise ValueError("حداکثر ۲۴ مدت برای هر پلن")
    seen, out = set(), []
    for it in items:
        try:
            d = int(str((it or {}).get("days", "")).strip())
        except ValueError:
            raise ValueError("مدت باید عدد صحیح (روز) باشد")
        if not 1 <= d <= MAX_PLAN_DAYS:
            raise ValueError(f"مدت باید بین ۱ و {MAX_PLAN_DAYS} روز باشد")
        if d in seen:
            raise ValueError(f"مدت {d} روزه تکراری است")
        seen.add(d)
        row = {"d": d}
        for cur in CURS:
            row[cur] = norm_price(cur, (it or {}).get(cur, ""))
        if row["ton"] == "0" and row["stars"] == "0":
            raise ValueError(f"برای {d} روز حداقل یک قیمت (تون یا استارز) بگذار")
        out.append(row)
    out.sort(key=lambda x: x["d"])
    set_setting(f"tpl:{kind}:{tier}", json.dumps(out, ensure_ascii=False))


def plan_options(kind, tier, renew=False):
    """گزینه‌های مدت+قیمت برای این سطح: [{"days","ton","stars"}] (قیمت کل).
    • فهرست مالک (tpl) اولویت دارد.
    • وگرنه قیمت عمومی/اختصاصی مدت‌ها (قدیمی)؛ در خرید، مابه‌التفاوت سطح هم به هر مدت اضافه می‌شود (renew=False).
    • سطح رایگان (پایهٔ نوع‌های FREE_TIER_KINDS) هیچ گزینهٔ پولی ندارد."""
    if kind in FREE_TIER_KINDS and tier == "normal":
        return []
    raw = tier_plans_raw(kind, tier)
    if raw:
        return raw
    out = []
    for d in PLAN_DAYS:
        p = plan_prices(kind, d)
        if not any(p.values()):
            continue
        t, s_ = p["ton"], p["stars"]
        if not renew and kind in PRO_KINDS and tier != "normal":
            t, s_ = t + tier_surcharge(kind, tier, "ton"), s_ + tier_surcharge(kind, tier, "stars")
        out.append({"days": d, "ton": t, "stars": s_})
    return out


def plan_option(kind, tier, days, renew=False):
    for o in plan_options(kind, tier, renew):
        if o["days"] == int(days):
            return o
    return None


def quote(kind, tier, days):
    """قیمت قطعی ساخت: {cur: (units, ok)}. هزینهٔ ساخت + (گزینهٔ مدت | مابه‌التفاوت سطح).
    ok=False یعنی این انتخاب در آن ارز قیمت ندارد."""
    out = {}
    opts = plan_options(kind, tier)
    for cur in CURS:
        tot, ok = price(f"build:{kind}", cur), True
        if kind in FREE_TIER_KINDS and tier == "normal":
            out[cur] = (0, True)
            continue
        if opts:
            o = plan_option(kind, tier, days) if days else None
            v = o[cur] if o else 0
            tot = v          # v26: ساخت + اشتراک اولیه یک قیمت است؛ هزینهٔ ساخت جدا اضافه نمی‌شود
            ok = v > 0
        elif kind in PRO_KINDS and tier != "normal":
            v = tier_surcharge(kind, tier, cur)
            tot += v
            ok = v > 0
        out[cur] = (tot, ok)
    return out


def norm_price(cur, raw):
    """ورودی قیمت → رشتهٔ استاندارد برای ذخیره («0» = تعیین نشده). نامعتبر: ValueError."""
    s = str(raw if raw is not None else "").strip().replace(",", ".")
    if not s:
        return "0"
    u = to_units(cur, s)
    if u is None:
        raise ValueError("قیمت نامعتبر است" + (" (استارز باید عدد صحیح باشد)" if cur == "stars" else ""))
    if cur == "ton":
        if u > 1_000_000 * NANO:
            raise ValueError("قیمت بیش از حد بزرگ است")
        return ("%.9f" % (u / NANO)).rstrip("0").rstrip(".") or "0"
    if u > 100_000_000:
        raise ValueError("قیمت بیش از حد بزرگ است")
    return str(int(u))


def pct(key):
    try:
        return max(0.0, min(100.0, float(setting(key, "0"))))
    except ValueError:
        return 0.0


def fee_of(amount, percent):
    """کارمزد به‌صورت عدد صحیح، رو به بالا گرد نمی‌شود (کف)."""
    return int(amount * percent / 100.0)


# ───────────────────────── کاربران ─────────────────────────
def _new_memo(c):
    prefix = (setting("memo_prefix", "SBF") or "SBF").strip()
    for _ in range(20):
        code = "".join(secrets.choice("ABCDEFGHJKLMNPQRSTUVWXYZ23456789") for _ in range(6))
        memo = f"{prefix}-{code}"
        if not c.execute("SELECT 1 FROM mk_users WHERE memo=?", (memo,)).fetchone():
            return memo
    raise RuntimeError("memo generation failed")


def ensure_user(uid, ref=None):
    """کاربر را می‌سازد؛ دعوت‌کننده فقط هنگام ساخت (و فقط اگر خودش کاربر باشد و خود فرد نباشد) ثبت می‌شود. True = تازه ساخته شد."""
    uid = int(uid)
    with tx() as c:
        if c.execute("SELECT 1 FROM mk_users WHERE user_id=?", (uid,)).fetchone():
            return False
        ref = int(ref) if ref else None
        if ref and (ref == uid or not c.execute("SELECT 1 FROM mk_users WHERE user_id=?", (ref,)).fetchone()):
            ref = None
        c.execute("INSERT INTO mk_users(user_id,ref_by,memo,created_at) VALUES(?,?,?,?)", (uid, ref, _new_memo(c), _now()))
        return True


def user(uid):
    with _DB["ctx"]() as c:
        r = c.execute("SELECT * FROM mk_users WHERE user_id=?", (int(uid),)).fetchone()
    return dict(r) if r else None


def is_banned(uid):
    u = user(uid)
    return bool(u and u["banned"])


def set_banned(uid, v):
    ensure_user(uid)
    with _DB["ctx"]() as c:
        c.execute("UPDATE mk_users SET banned=? WHERE user_id=?", (1 if v else 0, int(uid)))


def set_wallet(uid, addr):
    ensure_user(uid)
    with _DB["ctx"]() as c:
        c.execute("UPDATE mk_users SET ton_wallet=? WHERE user_id=?", ((addr or "").strip(), int(uid)))


def user_by_memo(memo):
    with _DB["ctx"]() as c:
        r = c.execute("SELECT * FROM mk_users WHERE memo=?", ((memo or "").strip().upper(),)).fetchone()
    return dict(r) if r else None


# ───────────────────────── موجودی و لات‌ها ─────────────────────────
def balance(uid, cur):
    with _DB["ctx"]() as c:
        return int(c.execute("SELECT COALESCE(SUM(remaining),0) FROM mk_lots WHERE user_id=? AND cur=?", (int(uid), cur)).fetchone()[0])


def balances(uid):
    return {cur: balance(uid, cur) for cur in CURS}


def _credit(c, uid, cur, amt, source, src_user=0, note="", ref="", kind=None, hold=0):
    assert cur in CURS and amt > 0
    c.execute("INSERT INTO mk_lots(user_id,cur,amount,remaining,source,src_user,note,created_at,hold_until) VALUES(?,?,?,?,?,?,?,?,?)",
              (int(uid), cur, amt, amt, source, int(src_user), note[:200], _now(), int(hold)))
    c.execute("INSERT INTO mk_tx(user_id,cur,amount,kind,ref,note,created_at) VALUES(?,?,?,?,?,?,?)",
              (int(uid), cur, amt, kind or source, str(ref), note[:200], _now()))


def _debit(c, uid, cur, amt, kind, note="", ref="", free_only=False):
    """از لات‌ها کم می‌کند (ابتدا استارزِ قفل‌شده، بعد قدیمی‌ترین). خروجی: فهرست ردّ مصرف، یا None اگر موجودی کم است.
    free_only: فقط لات‌های بدون قفل (برای برداشت)."""
    assert cur in CURS and amt > 0
    now = _epoch()
    cond = " AND hold_until<=%d" % now if free_only else ""
    have = c.execute("SELECT COALESCE(SUM(remaining),0) FROM mk_lots WHERE user_id=? AND cur=?" + cond, (int(uid), cur)).fetchone()[0]
    if have < amt:
        return None
    need, used = amt, []
    for lot in c.execute("SELECT * FROM mk_lots WHERE user_id=? AND cur=? AND remaining>0" + cond +
                         " ORDER BY CASE WHEN hold_until>%d THEN 0 ELSE 1 END, hold_until DESC, id" % now, (int(uid), cur)).fetchall():
        if need <= 0:
            break
        take = min(need, lot["remaining"])
        c.execute("UPDATE mk_lots SET remaining=remaining-? WHERE id=?", (take, lot["id"]))
        used.append({"source": lot["source"], "src_user": lot["src_user"], "note": lot["note"], "taken": take, "hold": lot["hold_until"]})
        need -= take
    c.execute("INSERT INTO mk_tx(user_id,cur,amount,kind,ref,note,created_at) VALUES(?,?,?,?,?,?,?)",
              (int(uid), cur, -amt, kind, str(ref), note[:200], _now()))
    return used


def _restore(c, uid, cur, used, source="restore", kind="restore", ref=""):
    """لات‌های مصرف‌شده را با همان منشأ برمی‌گرداند (رد برداشت / شکست ساخت ربات)."""
    for u in used:
        c.execute("INSERT INTO mk_lots(user_id,cur,amount,remaining,source,src_user,note,created_at,hold_until) VALUES(?,?,?,?,?,?,?,?,?)",
                  (int(uid), cur, u["taken"], u["taken"], u["source"], u["src_user"], u.get("note", ""), _now(), int(u.get("hold", 0))))
    total = sum(u["taken"] for u in used)
    if total:
        c.execute("INSERT INTO mk_tx(user_id,cur,amount,kind,ref,note,created_at) VALUES(?,?,?,?,?,?,?)",
                  (int(uid), cur, total, kind, str(ref), "", _now()))
    return total


def _credit_split(c, uid, cur, net, parts, source, src_user=0, note="", ref="", kind=None):
    """net را به نسبت «قفل» ورودی‌ها پخش می‌کند تا برد/انتقال، قفل ۲۱ روزه را پاک نکند.
    parts: فهرست (hold_until, مقدار). مقدار صفر/خالی = بدون قفل."""
    groups = {}
    for h, a in parts:
        if a > 0:
            groups[int(h)] = groups.get(int(h), 0) + int(a)
    total = sum(groups.values())
    if cur != "stars" or total <= 0 or not any(h > 0 for h in groups):
        return _credit(c, uid, cur, net, source, src_user, note, ref, kind)
    left = net
    items = sorted(groups.items())
    for i, (h, a) in enumerate(items):
        share = left if i == len(items) - 1 else net * a // total
        share = min(share, left)
        if share > 0:
            _credit(c, uid, cur, share, source, src_user, note, ref, kind, hold=h)
            left -= share


def parts_of(used):
    return [(u.get("hold", 0), u["taken"]) for u in (used or [])]


def stars_lock(uid):
    """{free, locked, next_unlock(epoch|0), days}: بخش قابل‌برداشت و قفل استارز."""
    now = _epoch()
    with _DB["ctx"]() as c:
        r = c.execute("SELECT COALESCE(SUM(CASE WHEN hold_until>? THEN remaining ELSE 0 END),0) l, COALESCE(SUM(remaining),0) t, "
                      "MIN(CASE WHEN hold_until>? AND remaining>0 THEN hold_until END) n FROM mk_lots WHERE user_id=? AND cur='stars'", (now, now, int(uid))).fetchone()
    return {"free": int(r["t"] - r["l"]), "locked": int(r["l"]), "next_unlock": int(r["n"] or 0), "days": hold_days()}


def trace_lines(used, cur):
    """ردّ منشأ، تجمیع‌شده بر اساس (منبع، کاربر)."""
    agg = {}
    for u in used:
        k = (u["source"], int(u["src_user"]))
        agg[k] = agg.get(k, 0) + int(u["taken"])
    out = []
    for (src, who), amt in agg.items():
        label = SOURCE_LABEL.get(src, src)
        extra = f" (کاربر <code>{who}</code>)" if who else ""
        out.append(f"• {human(cur, amt)} — {label}{extra}")
    return out


# ───────────────────────── واریز (یک‌بار برای هر شناسه) ─────────────────────────
def deposit(uid, cur, amt, ref_id, memo=""):
    """واریز را یک‌بار ثبت می‌کند و ۱۰٪ (قابل تنظیم) به دعوت‌کنندهٔ او می‌دهد.
    خروجی: None اگر قبلاً ثبت شده؛ وگرنه {"bonus": (referrer_id, مقدار) یا None}."""
    uid, amt = int(uid), int(amt)
    ensure_user(uid)
    with tx() as c:
        if c.execute("INSERT OR IGNORE INTO mk_deposits(ref_id,user_id,cur,amount,memo,created_at) VALUES(?,?,?,?,?,?)",
                     (str(ref_id), uid, cur, amt, memo, _now())).rowcount != 1:
            return None
        hd = hold_days() if cur == "stars" else 0
        hold = _epoch() + hd * 86400 if hd else 0
        _credit(c, uid, cur, amt, "deposit", 0, "", ref_id, kind="deposit", hold=hold)
        bonus = None
        u = c.execute("SELECT ref_by FROM mk_users WHERE user_id=?", (uid,)).fetchone()
        p = pct("ref_pct")
        if u and u["ref_by"] and p > 0:
            b = fee_of(amt, p)
            if b > 0:
                _credit(c, u["ref_by"], cur, b, "referral", uid, f"شارژ {human(cur, amt)} توسط او", ref_id, kind="referral", hold=hold)
                bonus = (int(u["ref_by"]), b)
        return {"bonus": bonus}


def unmatched(ref_id, amt, comment):
    with _DB["ctx"]() as c:
        return c.execute("INSERT OR IGNORE INTO mk_unmatched(ref_id,amount,comment,created_at) VALUES(?,?,?,?)",
                         (str(ref_id), int(amt), (comment or "")[:80], _now())).rowcount == 1


def deposit_seen(ref_id):
    with _DB["ctx"]() as c:
        return c.execute("SELECT 1 FROM mk_deposits WHERE ref_id=?", (str(ref_id),)).fetchone() is not None


# ───────────────────────── خرج، انتقال، تنظیم دستی ─────────────────────────
def spend(uid, cur, amt, note="", ref=""):
    """کسر برای خرید. خروجی: ردّ مصرف (برای بازگرداندن در صورت شکست) یا None اگر موجودی کم است."""
    with tx() as c:
        return _debit(c, int(uid), cur, int(amt), "purchase", note, ref)


def refund(uid, cur, used):
    with tx() as c:
        return _restore(c, int(uid), cur, used, kind="refund")


def transfer(frm, to, cur, amt):
    """انتقال با کمیسیون مالک. خروجی: (ok, پیام, net, fee)."""
    frm, to, amt = int(frm), int(to), int(amt)
    if frm == to:
        return False, "نمی‌توانید به خودتان انتقال بدهید.", 0, 0
    if not user(to):
        return False, "گیرنده هنوز ربات را استارت نکرده است.", 0, 0
    if is_banned(to):
        return False, "حساب گیرنده مسدود است.", 0, 0
    mn = to_units(cur, setting(f"min_xf_{cur}", "0")) or 0
    if amt < max(mn, 1):
        return False, f"حداقل انتقال {human(cur, max(mn, 1))} است.", 0, 0
    fee = fee_of(amt, pct(f"xf_fee_{cur}"))
    net = amt - fee
    if net <= 0:
        return False, "مبلغ بعد از کمیسیون صفر می‌شود.", 0, 0
    with tx() as c:
        used = _debit(c, frm, cur, amt, "transfer_out", f"به {to}", to)
        if used is None:
            return False, "موجودی کافی نیست.", 0, 0
        origin = "؛ ".join(l.replace("<code>", "").replace("</code>", "").lstrip("• ") for l in trace_lines(used, cur))
        _credit_split(c, to, cur, net, parts_of(used), "transfer_in", frm, f"از {frm}: {origin}", frm, kind="transfer_in")
        if fee > 0 and _DB["owner"]:
            _credit(c, _DB["owner"], cur, fee, "deposit", 0, f"کمیسیون انتقال {frm}→{to}", f"xf{frm}", kind="commission")
    return True, "انجام شد.", net, fee


def admin_adjust(uid, cur, delta, by=0):
    """delta مثبت = شارژ مدیر، منفی = کسر. خروجی: True/False."""
    uid, delta = int(uid), int(delta)
    ensure_user(uid)
    with tx() as c:
        if delta > 0:
            _credit(c, uid, cur, delta, "admin", int(by), "", "", kind="admin_add")
            return True
        if delta < 0:
            return _debit(c, uid, cur, -delta, "admin_sub", "", "") is not None
    return False


# ───────────────────────── برداشت ─────────────────────────
def request_withdraw(uid, cur, amt, address=""):
    """خروجی: (ok, پیام, withdrawal_id). مبلغ همان لحظه از حساب کم می‌شود و ردّ منشأ ذخیره می‌شود."""
    uid, amt = int(uid), int(amt)
    mn = to_units(cur, setting(f"min_wd_{cur}", "0")) or 0
    if amt < max(mn, 1):
        return False, f"حداقل برداشت {human(cur, max(mn, 1))} است.", 0
    if cur == "ton" and not address:
        return False, "اول آدرس کیف پول TON خودتان را ثبت کنید.", 0
    fee = fee_of(amt, pct(f"wd_fee_{cur}"))
    net = amt - fee
    if net <= 0:
        return False, "مبلغ بعد از کمیسیون صفر می‌شود.", 0
    with tx() as c:
        used = _debit(c, uid, cur, amt, "withdraw_hold", "", "", free_only=(cur == "stars"))
        if used is None:
            if cur == "stars":
                lk = stars_lock(uid)
                if lk["locked"] > 0 and balance(uid, cur) >= amt:
                    left = max(1, -(-(lk["next_unlock"] - _epoch()) // 86400))
                    return False, (f"استارزِ واریزی تا {lk['days']} روز بعد از شارژ قابل برداشت نیست. قابل برداشت الان: {lk['free']}، قفل‌شده: {lk['locked']} "
                                   f"(اولین بخش حدود {left} روز دیگر آزاد می‌شود). در این مدت می‌توانی بازی کنی، ربات بسازی یا انتقال بدهی."), 0
            return False, "موجودی کافی نیست.", 0
        cur_ = c.execute("INSERT INTO mk_withdrawals(user_id,cur,amount,fee,net,address,trace,created_at) VALUES(?,?,?,?,?,?,?,?)",
                         (uid, cur, amt, fee, net, address, json.dumps(used, ensure_ascii=False), _now()))
        return True, "ثبت شد.", cur_.lastrowid


def withdrawal(wid):
    with _DB["ctx"]() as c:
        r = c.execute("SELECT * FROM mk_withdrawals WHERE id=?", (int(wid),)).fetchone()
    if not r:
        return None
    d = dict(r)
    d["trace"] = json.loads(d["trace"] or "[]")
    return d


def pending_withdrawals(limit=30):
    with _DB["ctx"]() as c:
        return [dict(r) for r in c.execute("SELECT * FROM mk_withdrawals WHERE status='pending' ORDER BY id LIMIT ?", (limit,)).fetchall()]


def decide_withdraw(wid, approve):
    """تأیید (پرداخت شد) یا رد (پول با همان منشأ برمی‌گردد). فقط یک‌بار. خروجی: رکورد یا None."""
    with tx() as c:
        r = c.execute("SELECT * FROM mk_withdrawals WHERE id=?", (int(wid),)).fetchone()
        if not r or r["status"] != "pending":
            return None
        if approve:
            c.execute("UPDATE mk_withdrawals SET status='paid',decided_at=? WHERE id=?", (_now(), int(wid)))
        else:
            _restore(c, r["user_id"], r["cur"], json.loads(r["trace"] or "[]"), kind="withdraw_reject", ref=wid)
            c.execute("UPDATE mk_withdrawals SET status='rejected',decided_at=? WHERE id=?", (_now(), int(wid)))
    return withdrawal(wid)


# ───────────────────────── گزارش‌ها ─────────────────────────
def history(uid, limit=10):
    with _DB["ctx"]() as c:
        return [dict(r) for r in c.execute("SELECT * FROM mk_tx WHERE user_id=? ORDER BY id DESC LIMIT ?", (int(uid), limit)).fetchall()]


def referral_stats(uid):
    with _DB["ctx"]() as c:
        n = c.execute("SELECT COUNT(*) FROM mk_users WHERE ref_by=?", (int(uid),)).fetchone()[0]
        earned = {cur: int(c.execute("SELECT COALESCE(SUM(amount),0) FROM mk_lots WHERE user_id=? AND cur=? AND source='referral'",
                                     (int(uid), cur)).fetchone()[0]) for cur in CURS}
    return {"count": n, "earned": earned}


def totals():
    with _DB["ctx"]() as c:
        t = {cur: int(c.execute("SELECT COALESCE(SUM(remaining),0) FROM mk_lots WHERE cur=?", (cur,)).fetchone()[0]) for cur in CURS}
        users = c.execute("SELECT COUNT(*) FROM mk_users").fetchone()[0]
        pend = c.execute("SELECT COUNT(*) FROM mk_withdrawals WHERE status='pending'").fetchone()[0]
        dep = {cur: int(c.execute("SELECT COALESCE(SUM(amount),0) FROM mk_deposits WHERE cur=?", (cur,)).fetchone()[0]) for cur in CURS}
    return {"balances": t, "users": users, "pending": pend, "deposits": dep}


# ───────────────────────── v26: کد تخفیف (ساخت ربات / اشتراک) ─────────────────────────
import re as _re
_CODE_RE = _re.compile(r"[A-Z0-9_-]{3,24}")


def norm_code(x):
    c = str(x or "").strip().upper().replace(" ", "")
    return c if _CODE_RE.fullmatch(c) else ""


def _coupon_problem(r, uid, c):
    if not r or not r["active"]:
        return "کد تخفیف نامعتبر است."
    if r["expires_at"] and r["expires_at"] < _now():
        return "این کد تخفیف منقضی شده است."
    if r["max_uses"] and r["used"] >= r["max_uses"]:
        return "ظرفیت این کد تخفیف تمام شده است."
    if c.execute("SELECT 1 FROM mk_coupon_uses WHERE code=? AND user_id=?", (r["code"], int(uid))).fetchone():
        return "این کد را قبلاً استفاده کرده‌ای."
    return ""


def coupon_check(code, uid):
    """درصد تخفیف کد برای این کاربر؛ در غیر این صورت ValueError با متن فارسی."""
    code = norm_code(code)
    if not code:
        raise ValueError("کد تخفیف نامعتبر است.")
    with _DB["ctx"]() as c:
        r = c.execute("SELECT * FROM mk_coupons WHERE code=?", (code,)).fetchone()
        bad = _coupon_problem(r, uid, c)
    if bad:
        raise ValueError(bad)
    return int(r["pct"])


def coupon_use(code, uid):
    """مصرف اتمیک کد (هر کاربر یک‌بار، با سقف تعداد). True/False."""
    code = norm_code(code)
    with tx() as c:
        r = c.execute("SELECT * FROM mk_coupons WHERE code=?", (code,)).fetchone()
        if _coupon_problem(r, uid, c):
            return False
        c.execute("INSERT INTO mk_coupon_uses(code,user_id,ts) VALUES(?,?,?)", (code, int(uid), _now()))
        c.execute("UPDATE mk_coupons SET used=used+1 WHERE code=?", (code,))
    return True


def coupon_release(code, uid):
    """اگر ساخت ناموفق شد، مصرف کد برگردانده می‌شود."""
    code = norm_code(code)
    with tx() as c:
        if c.execute("DELETE FROM mk_coupon_uses WHERE code=? AND user_id=?", (code, int(uid))).rowcount:
            c.execute("UPDATE mk_coupons SET used=MAX(used-1,0) WHERE code=?", (code,))


def apply_pct(units, pct):
    """مبلغ پس از تخفیف (کف‌گرد؛ تخفیف ۱۰۰٪ = رایگان)."""
    units, pct = int(units), max(0, min(100, int(pct)))
    return units - (units * pct) // 100


def coupon_list():
    with _DB["ctx"]() as c:
        return [dict(r) for r in c.execute("SELECT * FROM mk_coupons ORDER BY created_at DESC LIMIT 200")]


def coupon_save(code, pct, max_uses=0, expires_at="", active=True):
    code = norm_code(code)
    if not code:
        raise ValueError("کد باید ۳ تا ۲۴ حرف انگلیسی/عدد (می‌تواند - و _ داشته باشد) باشد.")
    try:
        pct, max_uses = int(pct), int(max_uses or 0)
    except (TypeError, ValueError):
        raise ValueError("درصد و تعداد باید عدد باشند.")
    if not 1 <= pct <= 100:
        raise ValueError("درصد تخفیف باید بین ۱ تا ۱۰۰ باشد.")
    if max_uses < 0 or max_uses > 10 ** 6:
        raise ValueError("تعداد مجاز نامعتبر است.")
    with tx() as c:
        old = c.execute("SELECT used,created_at FROM mk_coupons WHERE code=?", (code,)).fetchone()
        c.execute("INSERT OR REPLACE INTO mk_coupons(code,pct,max_uses,used,expires_at,active,created_at) VALUES(?,?,?,?,?,?,?)",
                  (code, pct, max_uses, old["used"] if old else 0, str(expires_at or ""), 1 if active else 0, old["created_at"] if old else _now()))
    return code


def coupon_delete(code):
    with tx() as c:
        c.execute("DELETE FROM mk_coupons WHERE code=?", (norm_code(code),))
        c.execute("DELETE FROM mk_coupon_uses WHERE code=?", (norm_code(code),))
