"""بازار مینی‌اپ — محصولات ربات‌هایی که «مالک کارخانه» خودش ساخته.

• قیمت‌ها را مالک تعیین می‌کند (تون/استارز)؛ مشتری با موجودی کیف پول ربات مادر می‌خرد.
• سلف‌ساز: تحویل خودکار — اشتراک و پلن اکانتِ خودِ کاربر (۴ پلن × ۶ مدت) روی دیتابیس همان ربات اعمال می‌شود.
• بقیهٔ ربات‌ها: تحویل با تأیید مالک (سفارش ثبت می‌شود، مالک اطلاع می‌گیرد، تحویل یا بازگشت وجه).
  (ربات‌هایی مثل ساقی‌پول دادهٔ کاربر را داخل حافظهٔ پروسهٔ خودشان نگه می‌دارند؛ نوشتن مستقیم در دیتابیسشان امن نیست.)
همهٔ پرداخت‌ها از factory_wallet.spend/refund می‌گذرند (اتمیک، با ردّ منشأ پول).
"""
from __future__ import annotations

import json
import logging
import sqlite3
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

import factory_wallet as W

log = logging.getLogger("factory_shop")

TIERS = ("normal", "pro", "promax", "vip")
TIER_TITLE = {"normal": "Normal", "pro": "Pro", "promax": "Pro Max", "vip": "⭐ VIP"}
TIER_FA = {"normal": "معمولی", "pro": "پرو", "promax": "پرو مکس", "vip": "VIP"}
DAYS = (1, 3, 7, 15, 30, 90)
GM_DAYS = (10, 30, 60, 120, 365)      # مدت‌های ربات مدیریت گروه (تحویل با تأیید مالک)

SCHEMA = """
CREATE TABLE IF NOT EXISTS shop_products(
  id INTEGER PRIMARY KEY AUTOINCREMENT, bot_id INTEGER NOT NULL, code TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL, descr TEXT NOT NULL DEFAULT '', ton INTEGER NOT NULL DEFAULT 0, stars INTEGER NOT NULL DEFAULT 0,
  prompt TEXT NOT NULL DEFAULT '', delivery TEXT NOT NULL DEFAULT 'manual', active INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_shop_prod_bot ON shop_products(bot_id);
CREATE TABLE IF NOT EXISTS shop_orders(
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, bot_id INTEGER NOT NULL, product_id INTEGER NOT NULL,
  title TEXT NOT NULL, cur TEXT NOT NULL, amount INTEGER NOT NULL, field TEXT NOT NULL DEFAULT '', account_id INTEGER,
  status TEXT NOT NULL, result TEXT NOT NULL DEFAULT '', trace TEXT NOT NULL DEFAULT '[]', created_at TEXT NOT NULL, done_at TEXT);
CREATE INDEX IF NOT EXISTS idx_shop_ord_user ON shop_orders(user_id, id);
CREATE INDEX IF NOT EXISTS idx_shop_ord_status ON shop_orders(status, id);
"""


def _now():
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def _c():
    return W._DB["ctx"]()


def init():
    with _c() as c:
        c.executescript(SCHEMA)


class ShopError(Exception):
    pass


# ───────────────────────── ربات‌های مالک ─────────────────────────
def owner_bots(owner_id):
    """فقط ربات‌هایی که خودِ مالک کارخانه ساخته؛ نه ربات‌های فرعی کاربران."""
    with _c() as c:
        return [dict(r) for r in c.execute("SELECT * FROM bots WHERE owner_id=? ORDER BY id", (int(owner_id),)).fetchall()]


def bot_row(bot_id):
    with _c() as c:
        r = c.execute("SELECT * FROM bots WHERE id=?", (int(bot_id),)).fetchone()
    return dict(r) if r else None


def _is_owner_bot(bot, owner_id):
    return bool(bot) and int(bot["owner_id"]) == int(owner_id)


# ───────────────────────── محصولات ─────────────────────────
def _prod(r, human=False):
    d = dict(r)
    d["ton"] = d["ton"] / W.NANO
    parts = d["code"].split(":")
    if d["delivery"] == "selfbot" and len(parts) == 3:
        d["tier"], d["days"] = parts[1], int(parts[2])
    return d


def products(bot_id, only_active=True):
    with _c() as c:
        q = "SELECT * FROM shop_products WHERE bot_id=?" + (" AND active=1" if only_active else "") + " ORDER BY sort,id"
        return [_prod(r) for r in c.execute(q, (int(bot_id),)).fetchall()]


def product(pid):
    with _c() as c:
        r = c.execute("SELECT * FROM shop_products WHERE id=?", (int(pid),)).fetchone()
    return dict(r) if r else None


def upsert_product(bot_id, pid, title, descr, ton, stars, prompt="", active=True):
    title = str(title or "").strip()[:80]
    if not title:
        raise ShopError("عنوان محصول را بنویس.")
    tn = W.to_units("ton", ton) if str(ton or "").strip() else 0
    st = W.to_units("stars", stars) if str(stars or "").strip() else 0
    if tn is None or st is None:
        raise ShopError("قیمت نامعتبر است (استارز باید عدد صحیح باشد).")
    if not tn and not st:
        raise ShopError("حداقل یک قیمت (تون یا استارز) بگذار.")
    with _c() as c:
        if pid:
            r = c.execute("SELECT * FROM shop_products WHERE id=? AND bot_id=?", (int(pid), int(bot_id))).fetchone()
            if not r:
                raise ShopError("محصول پیدا نشد.")
            if r["delivery"] == "selfbot":
                raise ShopError("پلن‌های سلف از بخش «جدول قیمت سلف» ویرایش می‌شوند.")
            c.execute("UPDATE shop_products SET title=?,descr=?,ton=?,stars=?,prompt=?,active=? WHERE id=?",
                      (title, str(descr or "")[:400], tn, st, str(prompt or "")[:120], 1 if active else 0, int(pid)))
            return int(pid)
        cur = c.execute("INSERT INTO shop_products(bot_id,title,descr,ton,stars,prompt,delivery,active,created_at) VALUES(?,?,?,?,?,?,'manual',?,?)",
                        (int(bot_id), title, str(descr or "")[:400], tn, st, str(prompt or "")[:120], 1 if active else 0, _now()))
        return cur.lastrowid


def delete_product(bot_id, pid):
    with _c() as c:
        c.execute("DELETE FROM shop_products WHERE id=? AND bot_id=?", (int(pid), int(bot_id)))


def set_self_grid(bot_id, grid):
    """grid: {"promax:30": {"ton": "1.2", "stars": "150"}, ...}. خالی = حذف آن پلن از بازار."""
    for key, v in (grid or {}).items():
        try:
            tier, days = key.split(":")
            days = int(days)
        except ValueError:
            raise ShopError("کلید پلن نامعتبر است.")
        if tier not in TIERS or days not in DAYS:
            raise ShopError("پلن یا مدت نامعتبر است.")
        v = v or {}
        tn = W.to_units("ton", v.get("ton")) if str(v.get("ton") or "").strip() else 0
        st = W.to_units("stars", v.get("stars")) if str(v.get("stars") or "").strip() else 0
        if tn is None or st is None:
            raise ShopError(f"قیمت {TIER_FA[tier]} {days} روزه نامعتبر است.")
        code = f"self:{tier}:{days}"
        title = f"سلف {TIER_FA[tier]} — {days} روز"
        with _c() as c:
            r = c.execute("SELECT id FROM shop_products WHERE bot_id=? AND code=?", (int(bot_id), code)).fetchone()
            if not tn and not st:
                if r:
                    c.execute("DELETE FROM shop_products WHERE id=?", (r["id"],))
            elif r:
                c.execute("UPDATE shop_products SET ton=?,stars=?,title=?,active=1 WHERE id=?", (tn, st, title, r["id"]))
            else:
                c.execute("INSERT INTO shop_products(bot_id,code,title,ton,stars,delivery,sort,created_at) VALUES(?,?,?,?,?,'selfbot',?,?)",
                          (int(bot_id), code, title, tn, st, TIERS.index(tier) * 100 + DAYS.index(days), _now()))


GM_DESCR = "بعد از خرید، ربات مدیریت گروه را در گروهت ادمین کن؛ اشتراک بدون تأیید مالک خودکار فعال می‌شود."
GM_PROMPT = "یوزرنیم یا آیدی گروه (اختیاری)"
GM_WAIT_DAYS = 3
GM_DDL = """CREATE TABLE IF NOT EXISTS factory_inbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT, ref TEXT NOT NULL UNIQUE, buyer_id INTEGER NOT NULL,
  group_ref TEXT NOT NULL DEFAULT '', days INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending',
  chat_id INTEGER, result TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, done_at INTEGER)"""


def gm_db_path(bot):
    return str(Path(bot["path"]) / "data" / "bot.db")


def gm_enqueue(bot, oid, uid, group_ref, days):
    """ثبت سفارش در صندوق ربات مدیریت گروه (خودِ ربات هر چند ثانیه می‌خواند و فعال می‌کند)."""
    path = gm_db_path(bot)
    if not Path(path).exists():
        raise ShopError("ربات مدیریت گروه هنوز راه‌اندازی نشده؛ بعداً امتحان کن.")
    c = sqlite3.connect(path, timeout=10)
    try:
        c.execute("PRAGMA busy_timeout=10000")
        c.execute(GM_DDL)
        c.execute("INSERT OR IGNORE INTO factory_inbox(ref,buyer_id,group_ref,days,status,created_at) VALUES(?,?,?,?,'pending',?)",
                  (f"o{oid}", int(uid), group_ref or "", int(days), int(time.time())))
        c.commit()
    finally:
        c.close()


def sync_groupmgr():
    """خریدهای مدیریت گروه: فعال شد → delivered؛ ۳ روز بدون ادمین‌شدن یا خطا → لغو و بازگشت وجه."""
    with _c() as c:
        rows = c.execute("SELECT o.* FROM shop_orders o JOIN shop_products p ON p.id=o.product_id WHERE o.status='paid' AND p.code LIKE 'gm:%'").fetchall()
    for r in rows:
        bot = bot_row(r["bot_id"])
        if not bot:
            continue
        try:
            c2 = sqlite3.connect(gm_db_path(bot), timeout=10)
            c2.row_factory = sqlite3.Row
            try:
                x = c2.execute("SELECT status,result,created_at FROM factory_inbox WHERE ref=?", (f"o{r['id']}",)).fetchone()
                st, res = (x["status"], x["result"]) if x else (None, "")
                if x and st == "pending" and (time.time() - x["created_at"]) / 86400 >= GM_WAIT_DAYS:
                    c2.execute("UPDATE factory_inbox SET status='cancelled' WHERE ref=?", (f"o{r['id']}",))
                    c2.commit()
                    st = "cancelled"
            finally:
                c2.close()
        except Exception as e:
            log.warning("gm sync order %s: %s", r["id"], e)
            continue
        if st == "done":
            with _c() as c:
                c.execute("UPDATE shop_orders SET status='delivered',result=?,done_at=? WHERE id=? AND status='paid'", ("فعال شد: " + (res or ""), _now(), r["id"]))
        elif st in ("failed", "cancelled"):
            with _c() as c:
                n = c.execute("UPDATE shop_orders SET status='refunded',result=?,done_at=? WHERE id=? AND status='paid'",
                              ("ربات در مهلت ۳ روز ادمین نشد؛ پول برگشت" if st == "cancelled" else "فعال‌سازی ناموفق؛ پول برگشت", _now(), r["id"])).rowcount
            if n == 1:
                W.refund(r["user_id"], r["cur"], json.loads(r["trace"] or "[]"))


def set_days_grid(bot_id, grid):
    """قیمت مدت‌های ربات مدیریت گروه: grid = {"30": {"ton": "1", "stars": "100"}}؛ خالی = حذف. محصول دستی با درخواست «لینک گروه»."""
    for key, v in (grid or {}).items():
        try:
            days = int(key)
        except (TypeError, ValueError):
            raise ShopError("مدت نامعتبر است.")
        if days not in GM_DAYS:
            raise ShopError("مدت نامعتبر است.")
        v = v or {}
        tn = W.to_units("ton", v.get("ton")) if str(v.get("ton") or "").strip() else 0
        st = W.to_units("stars", v.get("stars")) if str(v.get("stars") or "").strip() else 0
        if tn is None or st is None:
            raise ShopError(f"قیمت {days} روزه نامعتبر است (استارز باید عدد صحیح باشد).")
        code, title = f"gm:{days}", f"مدیریت گروه — {days} روز"
        with _c() as c:
            r = c.execute("SELECT id FROM shop_products WHERE bot_id=? AND code=?", (int(bot_id), code)).fetchone()
            if not tn and not st:
                if r:
                    c.execute("DELETE FROM shop_products WHERE id=?", (r["id"],))
            elif r:
                c.execute("UPDATE shop_products SET ton=?,stars=?,title=?,descr=?,prompt=?,active=1 WHERE id=?", (tn, st, title, GM_DESCR, GM_PROMPT, r["id"]))
            else:
                c.execute("INSERT INTO shop_products(bot_id,code,title,descr,ton,stars,prompt,delivery,sort,created_at) VALUES(?,?,?,?,?,?,?,'manual',?,?)",
                          (int(bot_id), code, title, GM_DESCR,
                           tn, st, GM_PROMPT, 1000 + GM_DAYS.index(days), _now()))


def gm_grid(bot_id):
    return {p["code"].split(":")[1]: {"ton": p["ton"], "stars": p["stars"]} for p in products(bot_id, only_active=False) if str(p["code"]).startswith("gm:")}


SNOW_CODE = {"normal": "n", "pro": "p", "promax": "m", "vip": "v"}


def snow_prices(bot):
    """قیمت‌های «برف» دکمه‌های داخل خود ربات سلف: {"normal:7": "50"}."""
    out = {}
    try:
        c = _self_conn(bot)
    except Exception:
        return out
    try:
        for t, code in SNOW_CODE.items():
            for d in DAYS:
                r = c.execute("SELECT value FROM bot_config WHERE key=?", (f"price:{code}:{d}",)).fetchone()
                if r and str(r[0]).strip() not in ("", "0"):
                    out[f"{t}:{d}"] = str(r[0]).strip()
    except sqlite3.Error:
        pass
    finally:
        c.close()
    return out


def set_snow_prices(bot, grid):
    """قیمت دکمه‌های داخل ربات سلف را هم‌گام می‌کند (فقط مقادیرِ تغییرکرده؛ خالی = حذف قیمت). همان کلید price:<n|p|m|v>:<days>."""
    cur = snow_prices(bot)
    todo = []
    for key, v in (grid or {}).items():
        if not isinstance(v, dict) or "snow" not in v:
            continue
        try:
            tier, days = key.split(":")
            days = int(days)
        except ValueError:
            raise ShopError("کلید پلن نامعتبر است.")
        if tier not in TIERS or days not in DAYS:
            raise ShopError("پلن یا مدت نامعتبر است.")
        raw = str(v.get("snow") or "").strip()
        if raw and (not raw.isdigit() or int(raw) > 10 ** 9):
            raise ShopError(f"قیمت برف {TIER_FA[tier]} {days} روزه باید عدد صحیح باشد.")
        if raw == cur.get(key, ""):
            continue
        todo.append((f"price:{SNOW_CODE[tier]}:{days}", raw))
    if not todo:
        return
    c = _self_conn(bot)
    try:
        for k, raw in todo:
            if raw:
                c.execute("INSERT OR REPLACE INTO bot_config(key,value) VALUES(?,?)", (k, raw))
            else:
                c.execute("DELETE FROM bot_config WHERE key=?", (k,))
        c.commit()
    except sqlite3.Error as e:
        raise ShopError("خطا در دیتابیس ربات سلف: " + str(e)[:80])
    finally:
        c.close()


# ───────────────────────── سلف‌ساز: اکانت‌ها و اعمال پلن ─────────────────────────
def self_db_path(bot):
    return str(Path(bot["path"]) / "self_bot.db")


def _self_conn(bot):
    p = self_db_path(bot)
    if not Path(p).exists():
        raise ShopError("دیتابیس ربات سلف هنوز ساخته نشده است.")
    c = sqlite3.connect(p, timeout=20, isolation_level=None)
    c.row_factory = sqlite3.Row
    c.execute("PRAGMA busy_timeout=20000")
    return c


def _parse(s):
    try:
        d = datetime.fromisoformat(str(s).replace("Z", "+00:00"))
        return d if d.tzinfo else d.replace(tzinfo=timezone.utc)
    except Exception:
        return datetime.now(timezone.utc)


def vip_allowed(bot):
    return (bot.get("tier") or "pro") == "pro"


def self_accounts(bot, uid):
    try:
        c = _self_conn(bot)
    except ShopError:
        return []
    try:
        rows = c.execute("SELECT * FROM accounts WHERE user_id=? OR added_by=? ORDER BY id", (int(uid), int(uid))).fetchall()
        out = []
        now = datetime.now(timezone.utc)
        for a in rows:
            s = c.execute("SELECT * FROM subscriptions WHERE account_id=?", (a["id"],)).fetchone()
            exp = _parse(s["expire_date"]) if s else None
            left = max(0, int((exp - now).total_seconds())) if exp else 0
            ph = str(a["phone"] or "")
            tier = (a["tier"] if "tier" in a.keys() else "normal") or "normal"
            out.append({"id": a["id"], "phone": (ph[:4] + "•••" + ph[-3:]) if len(ph) > 8 else ph, "username": a["username"] or "",
                        "name": " ".join(x for x in (a["first_name"], a["last_name"]) if x), "tier": tier if tier in TIERS else "normal",
                        "active": left > 0, "days_left": (left + 86399) // 86400})
        return out
    finally:
        c.close()


def apply_self_plan(bot, uid, account_id, tier, days):
    """همان معنای add_days + set_tier سلف‌ساز، اتمیک روی دیتابیس همان ربات."""
    if tier not in TIERS or int(days) not in DAYS:
        raise ShopError("پلن نامعتبر است.")
    if tier == "vip" and not vip_allowed(bot):
        raise ShopError("پلن VIP در این سلف‌ساز مجاز نیست.")
    c = _self_conn(bot)
    try:
        c.execute("BEGIN IMMEDIATE")
        a = c.execute("SELECT * FROM accounts WHERE id=? AND (user_id=? OR added_by=?)", (int(account_id), int(uid), int(uid))).fetchone()
        if not a:
            c.execute("ROLLBACK")
            raise ShopError("این اکانت متعلق به تو نیست.")
        s = c.execute("SELECT * FROM subscriptions WHERE account_id=?", (a["id"],)).fetchone()
        now = datetime.now(timezone.utc)
        exp = _parse(s["expire_date"]) if s else now
        start = s["start_date"] if s else now.isoformat()
        cur_tier = (a["tier"] or "normal") if "tier" in a.keys() else "normal"
        if exp > now and cur_tier in TIERS and TIERS.index(tier) < TIERS.index(cur_tier):
            c.execute("ROLLBACK")
            raise ShopError(f"اشتراک فعلی ({TIER_FA[cur_tier]}) بالاتر از این پلن است؛ بعد از انقضا یا پلن بالاتر بخر.")
        if exp < now:
            exp, start = now, now.replace(microsecond=0).isoformat()
        new = (exp + timedelta(days=int(days))).replace(microsecond=0).isoformat()
        c.execute("""INSERT INTO subscriptions(account_id,start_date,expire_date,plan_name,status) VALUES(?,?,?,?,'active')
                     ON CONFLICT(account_id) DO UPDATE SET start_date=excluded.start_date, expire_date=excluded.expire_date,
                     plan_name=excluded.plan_name, status='active'""", (a["id"], start, new, TIER_TITLE[tier]))
        c.execute("UPDATE accounts SET tier=? WHERE id=?", (tier, a["id"]))
        c.execute("COMMIT")
        return new
    except sqlite3.Error as e:
        try:
            c.execute("ROLLBACK")
        except Exception:
            pass
        raise ShopError("خطا در دیتابیس ربات سلف: " + str(e)[:80])
    finally:
        c.close()


# ───────────────────────── بازار ─────────────────────────
def market(owner_id, uid):
    wins = []
    for b in owner_bots(owner_id):
        ps = products(b["id"])
        w = {"bot_id": b["id"], "kind": b["kind"], "username": b.get("username") or "", "status": b.get("status"), "products": ps}
        if b["kind"] == "selfbot":
            w["accounts"] = self_accounts(b, uid)
            w["vip_allowed"] = vip_allowed(b)
        wins.append(w)
    return wins


def my_orders(uid, limit=30):
    with _c() as c:
        rows = c.execute("SELECT * FROM shop_orders WHERE user_id=? ORDER BY id DESC LIMIT ?", (int(uid), limit)).fetchall()
    return [_order(r) for r in rows]


def _order(r):
    d = dict(r)
    d["amount"] = d["amount"] / W.NANO if d["cur"] == "ton" else d["amount"]
    d.pop("trace", None)
    return d


def buy(owner_id, uid, pid, cur, account_id=None, field=""):
    """خرید. خروجی: دیکشنری سفارش. در هر شکست قبل از تحویل، پول برمی‌گردد."""
    if cur not in W.CURS:
        raise ShopError("ارز نامعتبر است.")
    p = product(pid)
    if not p or not p["active"]:
        raise ShopError("این محصول در دسترس نیست.")
    bot = bot_row(p["bot_id"])
    if not _is_owner_bot(bot, owner_id):
        raise ShopError("این ربات در بازار نیست.")
    price = int(p["ton"] if cur == "ton" else p["stars"])
    if price <= 0:
        raise ShopError("این محصول با این ارز فروخته نمی‌شود.")
    field = str(field or "").strip()[:300]
    tier = days = None
    if p["delivery"] == "selfbot":
        parts = p["code"].split(":")
        tier, days = parts[1], int(parts[2])
        if not account_id:
            raise ShopError("اول اکانت سلف خودت را انتخاب کن.")
        accs = {a["id"]: a for a in self_accounts(bot, uid)}
        a = accs.get(int(account_id))
        if not a:
            raise ShopError("این اکانت متعلق به تو نیست.")
        if a["active"] and TIERS.index(tier) < TIERS.index(a["tier"]):
            raise ShopError(f"اشتراک فعلی ({TIER_FA[a['tier']]}) بالاتر از این پلن است.")
        if tier == "vip" and not vip_allowed(bot):
            raise ShopError("پلن VIP در این سلف‌ساز مجاز نیست.")
    elif str(p["code"]).startswith("gm:"):
        days = int(str(p["code"]).split(":")[1])
    elif p["prompt"] and not field:
        raise ShopError(f"«{p['prompt']}» را وارد کن.")
    used = W.spend(uid, cur, price, f"بازار: {p['title']}", f"shop:{p['id']}")
    if used is None:
        raise ShopError(f"موجودی کافی نیست؛ {W.human(cur, price)} لازم است.")
    with _c() as c:
        oid = c.execute("INSERT INTO shop_orders(user_id,bot_id,product_id,title,cur,amount,field,account_id,status,trace,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                        (int(uid), p["bot_id"], p["id"], p["title"], cur, price, field, int(account_id) if account_id else None,
                         "paid", json.dumps(used), _now())).lastrowid
    if p["delivery"] == "selfbot":
        try:
            exp = apply_self_plan(bot, uid, account_id, tier, days)
        except Exception as e:
            W.refund(uid, cur, used)
            with _c() as c:
                c.execute("UPDATE shop_orders SET status='failed',result=?,done_at=? WHERE id=?", (str(e)[:200], _now(), oid))
            raise ShopError(str(e) if isinstance(e, ShopError) else "تحویل ناموفق بود؛ هزینه برگشت.")
        with _c() as c:
            c.execute("UPDATE shop_orders SET status='delivered',result=?,done_at=? WHERE id=?", (f"تا {exp[:10]}", _now(), oid))
    if str(p["code"]).startswith("gm:"):
        try:
            gm_enqueue(bot, oid, uid, field, days)
        except Exception as e:
            W.refund(uid, cur, used)
            with _c() as c:
                c.execute("UPDATE shop_orders SET status='failed',result=?,done_at=? WHERE id=?", (str(e)[:200], _now(), oid))
            raise ShopError(str(e) if isinstance(e, ShopError) else "ثبت سفارش ناموفق بود؛ هزینه برگشت.")
        with _c() as c:
            c.execute("UPDATE shop_orders SET result=? WHERE id=?", ("منتظر ادمین‌شدن ربات در گروه؛ خودکار فعال می‌شود", oid))
    with _c() as c:
        row = c.execute("SELECT * FROM shop_orders WHERE id=?", (oid,)).fetchone()
    o = _order(row)
    o["bot_kind"] = bot["kind"]
    return o


def pending_orders(limit=50):
    with _c() as c:
        rows = c.execute("SELECT * FROM shop_orders WHERE status='paid' AND product_id NOT IN (SELECT id FROM shop_products WHERE code LIKE 'gm:%') ORDER BY id LIMIT ?", (limit,)).fetchall()
    return [_order(r) for r in rows]


def decide_order(oid, done):
    """done=True → تحویل شد؛ False → رد و بازگشت وجه. فقط یک‌بار؛ اتمیک."""
    with _c() as c:
        r = c.execute("SELECT * FROM shop_orders WHERE id=?", (int(oid),)).fetchone()
        if not r:
            return None
        new = "delivered" if done else "refunded"
        n = c.execute("UPDATE shop_orders SET status=?,done_at=? WHERE id=? AND status='paid'", (new, _now(), int(oid))).rowcount
        if n != 1:
            return None
    if not done:
        W.refund(r["user_id"], r["cur"], json.loads(r["trace"] or "[]"))
    return _order(r) | {"status": new}
