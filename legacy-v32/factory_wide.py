"""«گسترده» در ربات مادر: شبکهٔ توزیع ممبر با ربات‌های آپلودر.

• مالک «کانال اصلی» را ثبت می‌کند؛ هر کاربر یک لینک دعوت اختصاصی می‌گیرد و به‌ازای هر ۱۰۰۰ ممبرِ ماندگار TON می‌گیرد
  (نرخ را مالک تعیین می‌کند). اگر به ۱۰۰۰ نرسید، هر مضرب ۱۰۰ را جداگانه می‌تواند برداشت کند (سهمی).
• ربات‌های آپلودر «گسترده» را روشن می‌کنند: برای کاربرانشان یک جوین اجباری از کمپین‌های گسترده نشان می‌دهند و هر ورود
  از لینک آن ربات به حساب سازندهٔ ربات در کارخانه واریز می‌شود.
• کاربران با TON/⭐ مادر «ممبر گسترده» برای کانال خودشان سفارش می‌دهند (کمپین)؛ ورودها از همین ربات‌های آپلودر می‌آید.
بخش منطق (جدول‌ها، شمارش، برداشت) مستقل از aiogram است و جداگانه تست می‌شود؛ هندلرها در register() تعریف می‌شوند.
"""
import html
import logging
from datetime import datetime, timedelta, timezone

import factory_wallet as W

log = logging.getLogger("factory.wide")
PACKS = (100, 500, 1000)
DEFAULTS = {"wd:on": "0", "wd:chat": "", "wd:title": "", "wd:url": "", "wd:rate": "0.5", "wd:hold": "24", "wd:min_claim": "100",
            "wd:ord:ton:100": "0.1", "wd:ord:ton:500": "0.45", "wd:ord:ton:1000": "0.8",
            "wd:ord:stars:100": "20", "wd:ord:stars:500": "90", "wd:ord:stars:1000": "170"}

SCHEMA = """
CREATE TABLE IF NOT EXISTS wd_campaigns(
  id INTEGER PRIMARY KEY AUTOINCREMENT, chat_id TEXT NOT NULL, title TEXT DEFAULT '', url TEXT DEFAULT '',
  owner_uid INTEGER NOT NULL DEFAULT 0, target INTEGER NOT NULL DEFAULT 0, delivered INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active', cur TEXT DEFAULT '', paid INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS wd_links(
  id INTEGER PRIMARY KEY AUTOINCREMENT, campaign_id INTEGER NOT NULL, bot_id INTEGER NOT NULL DEFAULT 0,
  creator_uid INTEGER NOT NULL, invite_url TEXT NOT NULL, created_at TEXT NOT NULL,
  UNIQUE(campaign_id, bot_id, creator_uid));
CREATE INDEX IF NOT EXISTS idx_wd_links_url ON wd_links(invite_url);
CREATE TABLE IF NOT EXISTS wd_joins(
  id INTEGER PRIMARY KEY AUTOINCREMENT, campaign_id INTEGER NOT NULL, link_id INTEGER NOT NULL, creator_uid INTEGER NOT NULL,
  bot_id INTEGER NOT NULL DEFAULT 0, joiner_id INTEGER NOT NULL, joined_at TEXT NOT NULL, left_at TEXT DEFAULT NULL,
  paid INTEGER NOT NULL DEFAULT 0, UNIQUE(campaign_id, joiner_id));
CREATE INDEX IF NOT EXISTS idx_wd_joins_creator ON wd_joins(creator_uid, paid, left_at);
"""


def init(db_ctx=None):
    with W._DB["ctx"]() as c:
        c.executescript(SCHEMA)
        for k, v in DEFAULTS.items():
            c.execute("INSERT OR IGNORE INTO mk_settings(key,value) VALUES(?,?)", (k, v))
    W.SOURCE_LABEL["wide"] = "درآمد گسترده"


def _now():
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def S(k):
    return W.setting(k, DEFAULTS.get(k, ""))


def fnum(k, d=0.0):
    try:
        return float(S(k))
    except ValueError:
        return d


def enabled():
    return S("wd:on") == "1" and bool(S("wd:chat"))


# ───────────────────────── کمپین‌ها و لینک‌ها ─────────────────────────
def ensure_main_campaign():
    """کمپین کانال اصلی (بی‌پایان). با تغییر کانال، کمپین قبلی بسته و جدید ساخته می‌شود."""
    chat = S("wd:chat")
    if not chat:
        return None
    with W.tx() as c:
        r = c.execute("SELECT * FROM wd_campaigns WHERE owner_uid=0 AND status='active' ORDER BY id DESC LIMIT 1").fetchone()
        if r and r["chat_id"] == chat:
            return r["id"]
        c.execute("UPDATE wd_campaigns SET status='done' WHERE owner_uid=0 AND status='active'")
        return c.execute("INSERT INTO wd_campaigns(chat_id,title,url,owner_uid,target,created_at) VALUES(?,?,?,0,0,?)",
                         (chat, S("wd:title"), S("wd:url"), _now())).lastrowid


def create_campaign(owner_uid, chat_id, title, url, target, cur, paid):
    with W.tx() as c:
        return c.execute("INSERT INTO wd_campaigns(chat_id,title,url,owner_uid,target,cur,paid,created_at) VALUES(?,?,?,?,?,?,?,?)",
                         (str(chat_id), title, url, int(owner_uid), int(target), cur, int(paid), _now())).lastrowid


def active_campaigns():
    with W._DB["ctx"]() as c:
        return c.execute("SELECT * FROM wd_campaigns WHERE status='active' ORDER BY (owner_uid=0), id").fetchall()


def campaign(cid):
    with W._DB["ctx"]() as c:
        return c.execute("SELECT * FROM wd_campaigns WHERE id=?", (int(cid),)).fetchone()


def chats_active():
    return {r["chat_id"] for r in active_campaigns()}


def save_link(campaign_id, bot_id, creator_uid, url):
    with W.tx() as c:
        c.execute("INSERT OR IGNORE INTO wd_links(campaign_id,bot_id,creator_uid,invite_url,created_at) VALUES(?,?,?,?,?)",
                  (int(campaign_id), int(bot_id), int(creator_uid), url, _now()))
        return c.execute("SELECT * FROM wd_links WHERE campaign_id=? AND bot_id=? AND creator_uid=?",
                         (int(campaign_id), int(bot_id), int(creator_uid))).fetchone()


def get_link(campaign_id, bot_id, creator_uid):
    with W._DB["ctx"]() as c:
        return c.execute("SELECT * FROM wd_links WHERE campaign_id=? AND bot_id=? AND creator_uid=?",
                         (int(campaign_id), int(bot_id), int(creator_uid))).fetchone()


# ───────────────────────── شمارش ورود/خروج ─────────────────────────
def record_join(chat_id, joiner_id, invite_url):
    """ورود از لینک ثبت‌شده. خروجی: (campaign_id, creator_uid) یا None. هر کاربر در هر کمپین فقط یک‌بار حساب می‌شود."""
    if not invite_url:
        return None
    with W.tx() as c:
        ln = c.execute("SELECT l.*, k.chat_id, k.status, k.target, k.delivered FROM wd_links l JOIN wd_campaigns k ON k.id=l.campaign_id "
                       "WHERE l.invite_url=?", (invite_url,)).fetchone()
        if not ln or str(ln["chat_id"]) != str(chat_id) or ln["status"] != "active":
            return None
        if int(joiner_id) == int(ln["creator_uid"]):                  # سازنده با لینک خودش حساب نمی‌شود
            return None
        try:
            c.execute("INSERT INTO wd_joins(campaign_id,link_id,creator_uid,bot_id,joiner_id,joined_at) VALUES(?,?,?,?,?,?)",
                      (ln["campaign_id"], ln["id"], ln["creator_uid"], ln["bot_id"], int(joiner_id), _now()))
        except Exception:                                              # UNIQUE: قبلاً حساب شده
            return None
        c.execute("UPDATE wd_campaigns SET delivered=delivered+1 WHERE id=?", (ln["campaign_id"],))
        if ln["target"] and ln["delivered"] + 1 >= ln["target"]:
            c.execute("UPDATE wd_campaigns SET status='done' WHERE id=?", (ln["campaign_id"],))
        return ln["campaign_id"], ln["creator_uid"]


def record_leave(chat_id, joiner_id):
    """خروج: ورود حساب‌شده و پرداخت‌نشده دیگر قابل برداشت نیست (و در کمپین فعال از تحویل‌شده کم می‌شود)."""
    with W.tx() as c:
        rows = c.execute("SELECT j.id, j.campaign_id, j.paid, k.status FROM wd_joins j JOIN wd_campaigns k ON k.id=j.campaign_id "
                         "WHERE j.joiner_id=? AND k.chat_id=? AND j.left_at IS NULL", (int(joiner_id), str(chat_id))).fetchall()
        for r in rows:
            c.execute("UPDATE wd_joins SET left_at=? WHERE id=?", (_now(), r["id"]))
            if r["status"] == "active":
                c.execute("UPDATE wd_campaigns SET delivered=MAX(0,delivered-1) WHERE id=?", (r["campaign_id"],))
        return len(rows)


# ───────────────────────── درآمد و برداشت ─────────────────────────
def _hold_cut():
    return (datetime.now(timezone.utc) - timedelta(hours=fnum("wd:hold", 24))).replace(microsecond=0).isoformat()


def stats(uid):
    """{total, active, claimable, paid} — ماندگارها پس از مهلت نگه‌داری قابل برداشت‌اند."""
    with W._DB["ctx"]() as c:
        q = lambda sql, *a: c.execute(sql, a).fetchone()[0]
        return {"total": q("SELECT COUNT(*) FROM wd_joins WHERE creator_uid=?", uid),
                "active": q("SELECT COUNT(*) FROM wd_joins WHERE creator_uid=? AND left_at IS NULL", uid),
                "claimable": q("SELECT COUNT(*) FROM wd_joins WHERE creator_uid=? AND left_at IS NULL AND paid=0 AND joined_at<=?", uid, _hold_cut()),
                "paid": q("SELECT COUNT(*) FROM wd_joins WHERE creator_uid=? AND paid=1", uid)}


def per_bot(uid):
    with W._DB["ctx"]() as c:
        return c.execute("SELECT bot_id, COUNT(*) n, SUM(left_at IS NULL) alive FROM wd_joins WHERE creator_uid=? GROUP BY bot_id ORDER BY n DESC", (int(uid),)).fetchall()


def claim(uid):
    """بزرگ‌ترین مضرب min_claim از ورودی‌های قابل برداشت را به TON کیف پول تبدیل می‌کند. خروجی: (تعداد, nano) یا (0, 0)."""
    unit = max(1, int(fnum("wd:min_claim", 100)))
    rate_nano = int(round(fnum("wd:rate", 0) * W.NANO))
    with W.tx() as c:
        ids = [r["id"] for r in c.execute("SELECT id FROM wd_joins WHERE creator_uid=? AND left_at IS NULL AND paid=0 AND joined_at<=? ORDER BY id",
                                          (int(uid), _hold_cut())).fetchall()]
        n = (len(ids) // unit) * unit
        amt = n * rate_nano // 1000
        if n <= 0 or amt <= 0:
            return 0, 0
        c.executemany("UPDATE wd_joins SET paid=1 WHERE id=?", [(i,) for i in ids[:n]])
        W._credit(c, int(uid), "ton", amt, "wide", 0, f"{n} ممبر گسترده", f"wide:{n}", kind="wide_claim")
        return n, amt


# ───────────────────────── قیمت سفارش و سفارش ─────────────────────────
def order_price(n, cur):
    return W.to_units(cur, S(f"wd:ord:{cur}:{n}")) or 0


def refund_campaign(cid, by=0):
    """لغو کمپین پولی توسط مالک: سهم تحویل‌نشده به‌صورت لات بازگشت (source=refund) به خریدار برمی‌گردد."""
    with W.tx() as c:
        k = c.execute("SELECT * FROM wd_campaigns WHERE id=? AND status='active' AND owner_uid!=0", (int(cid),)).fetchone()
        if not k:
            return None
        left = max(0, k["target"] - k["delivered"])
        amt = (k["paid"] * left // k["target"]) if k["target"] and k["paid"] else 0
        c.execute("UPDATE wd_campaigns SET status='cancelled' WHERE id=?", (k["id"],))
        if amt > 0:
            W._credit(c, k["owner_uid"], k["cur"], amt, "refund", int(by), f"لغو کمپین #{k['id']}", str(k["id"]), kind="wide_refund")
        return {"campaign": dict(k), "refund": amt}


# ───────────────────────── انتخاب کمپین برای یک ربات آپلودر ─────────────────────────
def head_campaign():
    """سفارش پولیِ اول صف (نوبتی: کوچک‌ترین شماره‌ای که هنوز کامل نشده)."""
    for k in active_campaigns():
        if k["owner_uid"] and not (k["target"] and k["delivered"] >= k["target"]):
            return k
    return None


async def pick_for(bot, bot_id, creator_uid, end_uid, joined_fn, paid_only=False, main_only=False):
    """{title,url,paid} کمپینی که کاربرِ نهاییِ آن ربات باید عضو شود؛ None اگر لازم نیست.
    ترتیب: سفارش‌های پولی به‌نوبت (اولی تا پر نشود بعدی)، بعد کانال اصلی. joined_fn(bot, chat_id, uid) → True/False/None."""
    if main_only:
        ensure_main_campaign()
    for k in active_campaigns():
        if paid_only and not k["owner_uid"]:
            continue
        if main_only and k["owner_uid"]:
            continue
        if k["target"] and k["delivered"] >= k["target"]:
            continue
        with W._DB["ctx"]() as c:
            if c.execute("SELECT 1 FROM wd_joins WHERE campaign_id=? AND joiner_id=?", (k["id"], int(end_uid))).fetchone():
                continue
        if await joined_fn(bot, k["chat_id"], int(end_uid)) is not False:      # عضو است (یا نامعلوم) ← مزاحم نشو
            continue
        ln = get_link(k["id"], bot_id, creator_uid)
        if not ln:
            try:
                inv = await bot.create_chat_invite_link(k["chat_id"], name=f"b{bot_id}"[:32])
            except Exception as e:
                log.warning("wide link create failed for %s: %s", k["chat_id"], e)
                continue
            ln = save_link(k["id"], bot_id, creator_uid, inv.invite_link)
        return {"title": k["title"] or "کانال", "url": ln["invite_url"], "paid": bool(k["owner_uid"])}
    return None


async def free_missing(bot, bot_id, uid, joined_fn, base):
    """جوین اجباریِ ربات‌های رایگان: اگر سفارش گستردهٔ فعال هست فقط کانال سفارش اول صف (جوین مالک کنار می‌رود)؛
    وگرنه جوین‌های خود مالک (base) + همیشه کانال اصلی مالک. ورودیِ این مسیر به حساب کسی واریز نمی‌شود (creator=0)."""
    k = await pick_for(bot, bot_id, 0, uid, joined_fn, paid_only=True)
    if k:
        return [{"title": k["title"], "url": k["url"]}]
    out = list(base)
    if S("wd:chat"):
        m = await pick_for(bot, bot_id, 0, uid, joined_fn, main_only=True)
        if m:
            out.append({"title": m["title"], "url": m["url"]})
    return out


def personal_link_row(uid):
    cid = ensure_main_campaign()
    return get_link(cid, 0, uid) if cid else None


# ───────────────────────── رابط aiogram ─────────────────────────
def register(dp, h):
    """هندلرهای مادر: منوی کاربر، پنل مالک، شمارش ورود/خروج، سفارش. h = SimpleNamespace(btn,kb,panel,edit,owner_id,bot_rows)."""
    from aiogram import F
    from aiogram.fsm.context import FSMContext
    from aiogram.fsm.state import State, StatesGroup
    from aiogram.types import CallbackQuery, ChatMemberUpdated, Message

    btn, kb, panel, edit, OWNER = h.btn, h.kb, h.panel, h.edit, h.owner_id
    esc = lambda x: html.escape(str(x if x is not None else ""))

    class WD(StatesGroup):
        set_main = State(); edit_val = State(); order_chat = State()

    def back(to="wd:menu", text="🔙 بازگشت"):
        return kb([btn(text, to, "danger")])

    async def bot_can_invite(bot, chat_id):
        try:
            me = await bot.get_me()
            m = await bot.get_chat_member(chat_id, me.id)
        except Exception as e:
            return False, f"ربات به این چت دسترسی ندارد ({str(e)[:60]})"
        if m.status == "creator":
            return True, ""
        if m.status != "administrator" or not getattr(m, "can_invite_users", False):
            return False, "ربات باید ادمین با دسترسی «دعوت کاربران» باشد"
        return True, ""

    async def resolve_chat(bot, m):
        origin = getattr(m, "forward_origin", None)
        ch = (getattr(origin, "chat", None) or getattr(origin, "sender_chat", None)) if origin else None
        if ch is None:
            t = (m.text or "").strip()
            t = t.replace("https://t.me/", "@").replace("http://t.me/", "@").replace("t.me/", "@").rstrip("/")
            if not (t.startswith("@") or t.lstrip("-").isdigit()):
                return None, "آیدی (@username)، آیدی عددی یا یک پیام فورواردشده از کانال بفرست."
            try:
                ch = await bot.get_chat(t)
            except Exception:
                return None, "چنین کانال/گروهی پیدا نشد."
        if ch.type not in ("channel", "supergroup", "group"):
            return None, "فقط کانال یا گروه."
        url = f"https://t.me/{ch.username}" if getattr(ch, "username", None) else ""
        return {"id": str(ch.id), "title": ch.title or "", "url": url}, None

    # ───────────── منوی کاربر ─────────────
    def user_text(uid):
        s = stats(uid)
        rate, unit, hold = fnum("wd:rate"), int(fnum("wd:min_claim", 100)), S("wd:hold")
        return panel("🌐 گسترده — درآمد از ممبر",
                     f"💎 هر <b>۱۰۰۰</b> ممبرِ ماندگار = <b>{rate:g}</b> تون (هر مضرب <b>{unit}</b> هم جداگانه قابل برداشت است)",
                     f"👥 کل ورودی‌ها: <b>{s['total']}</b> | ماندگار: <b>{s['active']}</b> | پرداخت‌شده: <b>{s['paid']}</b>",
                     f"💰 قابل برداشت الان: <b>{s['claimable']}</b> ممبر (پس از {hold} ساعت ماندن)",
                     "", "1️⃣ «لینک من» را بگیر و در ربات آپلودرت به‌عنوان جوین اجباری بگذار (یا هر جای دیگر پخش کن).",
                     "2️⃣ هر ممبری که بیاید و بماند، پس از مهلت نگه‌داری به موجودی تو اضافه می‌شود.",
                     hint="هر کاربر فقط یک‌بار حساب می‌شود؛ ورودی که خارج شود پرداخت نمی‌شود.")

    def user_kb(uid):
        s = stats(uid)
        rows = [[btn("🔗 لینک من", "wd:link", "success"), btn(f"💰 برداشت ({s['claimable']})", "wd:claim", "success")],
                [btn("🤖 ربات‌های آپلودر من", "wd:bots", "primary"), btn("📈 سفارش ممبر گسترده", "wd:order", "primary")]]
        if uid == OWNER:
            rows.append([btn("⚙️ مدیریت گسترده (مالک)", "wd:own", "danger")])
        rows.append([btn("🏠 خانه", "home", "danger")])
        return kb(*rows)

    @dp.callback_query(F.data == "wd:menu")
    async def wd_menu(c: CallbackQuery, state: FSMContext):
        await state.clear()
        if not enabled() and c.from_user.id != OWNER:
            return await c.answer("گسترده فعلاً فعال نیست.", show_alert=True)
        W.ensure_user(c.from_user.id)
        await edit(c, user_text(c.from_user.id), user_kb(c.from_user.id))
        await c.answer()

    @dp.callback_query(F.data == "wd:link")
    async def wd_link(c: CallbackQuery):
        """لینک مخصوص برای کمپینِ اولِ صف (سفارش پولی اول، وگرنه کانال اصلی)."""
        if not enabled():
            return await c.answer("گسترده فعلاً فعال نیست.", show_alert=True)
        k = head_campaign()
        if k is None:
            k = campaign(ensure_main_campaign())
        ln = get_link(k["id"], 0, c.from_user.id)
        if not ln:
            ok, why = await bot_can_invite(c.bot, k["chat_id"])
            if not ok:
                return await c.answer("❌ " + why, show_alert=True)
            try:
                inv = await c.bot.create_chat_invite_link(k["chat_id"], name=f"u{c.from_user.id}"[:32])
            except Exception as e:
                return await c.answer("ساخت لینک ناموفق: " + str(e)[:80], show_alert=True)
            ln = save_link(k["id"], 0, c.from_user.id, inv.invite_link)
        title = k["title"] or "کانال"
        await edit(c, panel("🔗 لینک مخصوص شما", f"📣 کانال: <b>{esc(title)}</b>",
                            f"💎 هر ۱K ممبر = <b>{fnum('wd:rate'):g}</b> تون",
                            f"🔗 لینک مخصوص شما:\n<code>{esc(ln['invite_url'])}</code>",
                            hint="هر عضوی که از این لینک بیاید به حساب تو ثبت می‌شود. سفارش‌ها به‌نوبت پر می‌شوند؛ وقتی این کمپین پر شد دوباره «لینک من» را بزن تا لینک کمپین بعدی را بگیری."), back())
        await c.answer()

    @dp.callback_query(F.data == "wd:claim")
    async def wd_claim(c: CallbackQuery):
        n, amt = claim(c.from_user.id)
        if n <= 0:
            s = stats(c.from_user.id)
            return await c.answer(f"فعلاً چیزی برای برداشت نیست.\nحداقل {int(fnum('wd:min_claim', 100))} ممبر ماندگار لازم است (الان قابل برداشت: {s['claimable']}).", show_alert=True)
        await c.answer(f"✅ {n} ممبر ← {W.ton_str(amt)} 💎 به کیف پولت اضافه شد", show_alert=True)
        await edit(c, user_text(c.from_user.id), user_kb(c.from_user.id))

    @dp.callback_query(F.data == "wd:bots")
    async def wd_bots(c: CallbackQuery):
        uid = c.from_user.id
        names = h.bot_names(uid) if getattr(h, "bot_names", None) else {}
        lines = [f"🤖 {'@' + esc(names[r['bot_id']]) if r['bot_id'] in names else ('لینک شخصی' if not r['bot_id'] else '#' + str(r['bot_id']))}: <b>{r['n']}</b> ورودی ({r['alive'] or 0} ماندگار)"
                 for r in per_bot(uid)]
        await edit(c, panel("🤖 درآمد به تفکیک ربات", *(lines or ["هنوز ورودی‌ای ثبت نشده."]),
                            hint="در ربات آپلودرت «🌐 گسترده» را روشن کن؛ ورودی‌های آن ربات به حساب تو می‌آید."), back())
        await c.answer()

    # ───────────── سفارش ممبر گسترده ─────────────
    @dp.callback_query(F.data == "wd:order")
    async def wd_order(c: CallbackQuery, state: FSMContext):
        await state.clear()
        if not enabled():
            return await c.answer("گسترده فعلاً فعال نیست.", show_alert=True)
        rows, lines = [], []
        for n in PACKS:
            parts = [W.human(cur, p) for cur in W.CURS if (p := order_price(n, cur))]
            if parts:
                lines.append(f"👥 <b>{n}</b> ممبر ← " + " یا ".join(parts))
                rows.append([btn(f"{n} ممبر · {W.human(cur, p)}", f"wd:buy:{n}:{cur}", "success") for cur in W.CURS if (p := order_price(n, cur))])
        if not rows:
            return await c.answer("قیمت سفارش هنوز توسط مالک تعیین نشده.", show_alert=True)
        await edit(c, panel("📈 سفارش ممبر گسترده", *lines, "",
                            "ممبرها از ربات‌های آپلودر همکار می‌آیند (کاربران واقعی که برای دریافت فایل عضو می‌شوند).",
                            hint="سرعت تحویل به ترافیک ربات‌های آپلودر بستگی دارد و زمان دقیق تضمین نمی‌شود. ربات مادر باید در کانالت ادمین باشد."),
                   kb(*rows, [btn("🔙 بازگشت", "wd:menu", "danger")]))
        await c.answer()

    @dp.callback_query(F.data.regexp(r"^wd:buy:\d+:(ton|stars)$"))
    async def wd_buy(c: CallbackQuery, state: FSMContext):
        _, _, n, cur = c.data.split(":")
        n = int(n)
        price = order_price(n, cur)
        if n not in PACKS or not price:
            return await c.answer("این بسته فعلاً موجود نیست.", show_alert=True)
        if W.balance(c.from_user.id, cur) < price:
            return await c.answer(f"موجودی کافی نیست؛ {W.human(cur, price)} لازم است.", show_alert=True)
        await state.set_state(WD.order_chat)
        await state.update_data(n=n, cur=cur)
        me = await c.bot.get_me()
        await edit(c, panel(f"📈 {n} ممبر گسترده", "آیدی کانال/گروهت را بفرست (مثل @mychannel) یا یک پیام از آن فوروارد کن.",
                            f"⚠️ ربات @{esc(me.username)} باید در آن <b>ادمین با دسترسی دعوت کاربران</b> باشد.", hint="هزینه تا مرحلهٔ تأیید کم نمی‌شود."),
                   kb([btn("➕ افزودن به کانال", "", "success", url=f"https://t.me/{me.username}?startchannel=true&admin=invite_users+post_messages"),
                       btn("➕ افزودن به گروه", "", "success", url=f"https://t.me/{me.username}?startgroup=true&admin=invite_users")],
                      [btn("🔙 بازگشت", "wd:order", "danger")]))
        await c.answer()

    @dp.message(WD.order_chat)
    async def wd_order_chat(m: Message, state: FSMContext):
        info, err = await resolve_chat(m.bot, m)
        if not info:
            return await m.answer("❌ " + err)
        d = await state.get_data()
        try:
            mem = await m.bot.get_chat_member(info["id"], m.from_user.id)
            is_admin = mem.status in ("creator", "administrator")
        except Exception:
            is_admin = False
        if not is_admin:
            return await m.answer("❌ تو ادمین این کانال/گروه نیستی.")
        ok, why = await bot_can_invite(m.bot, info["id"])
        if not ok:
            return await m.answer("❌ " + why)
        n, cur = d["n"], d["cur"]
        price = order_price(n, cur)
        await state.update_data(chat=info, price=price)
        await m.answer(panel("🧾 تأیید سفارش", f"🎯 {esc(info['title'])}", f"👥 {n} ممبر", f"💰 هزینه: <b>{W.human(cur, price)}</b>",
                             hint="با تأیید، هزینه از کیف پول کم می‌شود و کمپین فعال می‌شود."),
                       reply_markup=kb([btn("🟢 تأیید و ثبت", "wd:ok", "success"), btn("🔴 لغو", "wd:menu", "danger")]))

    @dp.callback_query(F.data == "wd:ok")
    async def wd_ok(c: CallbackQuery, state: FSMContext):
        d = await state.get_data()
        if not d.get("chat"):
            return await c.answer("جلسه منقضی شد.", show_alert=True)
        used = W.spend(c.from_user.id, d["cur"], d["price"], note=f"سفارش گسترده {d['n']}", ref="wide")
        if used is None:
            return await c.answer("موجودی کافی نیست.", show_alert=True)
        await state.clear()
        try:
            cid = create_campaign(c.from_user.id, d["chat"]["id"], d["chat"]["title"], d["chat"]["url"], d["n"], d["cur"], d["price"])
        except Exception:
            W.refund(c.from_user.id, d["cur"], used)
            return await c.answer("ثبت ناموفق بود؛ هزینه برگشت.", show_alert=True)
        await edit(c, panel("✅ کمپین فعال شد", f"شمارهٔ کمپین: <b>#{cid}</b>", f"👥 {d['n']} ممبر برای {esc(d['chat']['title'])}",
                            hint="هر وقت تحویل کامل شود خبرت می‌کنم."), back("wd:menu", "🌐 گسترده"))
        await c.answer("✅ ثبت شد")
        try:
            await c.bot.send_message(OWNER, f"📈 کمپین گسترده #{cid}: {d['n']} ممبر برای «{esc(d['chat']['title'])}» (کاربر {c.from_user.id})")
        except Exception:
            pass

    # ───────────── پنل مالک ─────────────
    def own_screen():
        ks = active_campaigns()
        paid = [k for k in ks if k["owner_uid"]]
        text = panel("🌐 مدیریت گسترده",
                     f"وضعیت: <b>{'🟢 روشن' if S('wd:on') == '1' else '🔴 خاموش'}</b>",
                     f"📣 کانال اصلی: <b>{esc(S('wd:title')) or '—'}</b> <code>{esc(S('wd:chat'))}</code>",
                     f"💎 نرخ هر ۱۰۰۰ ممبر: <b>{fnum('wd:rate'):g}</b> تون | مهلت نگه‌داری: <b>{S('wd:hold')}</b> ساعت | حداقل برداشت: <b>{S('wd:min_claim')}</b>",
                     "💰 قیمت سفارش: " + " | ".join(f"{n}→{W.human('ton', order_price(n, 'ton'))}/{W.human('stars', order_price(n, 'stars'))}" for n in PACKS),
                     f"📣 کمپین‌های فعال: <b>{len(ks)}</b> (سفارشی: {len(paid)})",
                     hint="قیمت سفارش را بالاتر از پرداختی به ربات‌های همکار بگذار (۱۰۰ ممبر = ۱۰۰ × نرخ ÷ ۱۰۰۰ تون).")
        rows = [[btn("🟢/🔴 روشن/خاموش", "wd:o:tog", "success"), btn("📣 ثبت کانال اصلی", "wd:o:main", "primary")],
                [btn("💎 نرخ ۱۰۰۰", "wd:o:set:wd:rate", "primary"), btn("⏳ مهلت (ساعت)", "wd:o:set:wd:hold", "primary"), btn("📉 حداقل", "wd:o:set:wd:min_claim", "primary")]]
        for cur in W.CURS:
            rows.append([btn(f"{W.ICON[cur]} قیمت {n}", f"wd:o:set:wd:ord:{cur}:{n}", "primary") for n in PACKS])
        if paid:
            rows.append([btn(f"↩️ لغو کمپین #{k['id']} ({k['delivered']}/{k['target']})", f"wd:o:cancel:{k['id']}", "danger") for k in paid[:3]])
        rows.append([btn("📤 تبلیغ/جوین آپلودرهای رایگان", "up:o", "primary")])
        rows.append([btn("🔙 بازگشت", "wd:menu", "danger")])
        return text, kb(*rows)

    async def own_guard(c):
        if c.from_user.id != OWNER:
            await c.answer("فقط مالک.", show_alert=True)
            return False
        return True

    @dp.callback_query(F.data == "wd:own")
    async def wd_own(c: CallbackQuery, state: FSMContext):
        if not await own_guard(c):
            return
        await state.clear()
        t, k = own_screen()
        await edit(c, t, k)
        await c.answer()

    @dp.callback_query(F.data == "wd:o:tog")
    async def wd_tog(c: CallbackQuery, state: FSMContext):
        if not await own_guard(c):
            return
        if S("wd:on") != "1" and not S("wd:chat"):
            return await c.answer("اول کانال اصلی را ثبت کن.", show_alert=True)
        W.set_setting("wd:on", "0" if S("wd:on") == "1" else "1")
        await wd_own(c, state)

    @dp.callback_query(F.data == "wd:o:main")
    async def wd_main(c: CallbackQuery, state: FSMContext):
        if not await own_guard(c):
            return
        await state.set_state(WD.set_main)
        me = await c.bot.get_me()
        await edit(c, panel("📣 ثبت کانال اصلی", "آیدی کانال (@username) را بفرست یا یک پیام از آن فوروارد کن.",
                            f"ربات @{esc(me.username)} باید در آن ادمین (با دسترسی دعوت کاربران) باشد تا ورودی‌ها را بشمارد."), back("wd:own", "❌ انصراف"))
        await c.answer()

    @dp.message(WD.set_main)
    async def wd_main_in(m: Message, state: FSMContext):
        if m.from_user.id != OWNER:
            return
        info, err = await resolve_chat(m.bot, m)
        if not info:
            return await m.answer("❌ " + err)
        ok, why = await bot_can_invite(m.bot, info["id"])
        if not ok:
            return await m.answer("❌ " + why)
        W.set_setting("wd:chat", info["id"]); W.set_setting("wd:title", info["title"]); W.set_setting("wd:url", info["url"])
        ensure_main_campaign()
        await state.clear()
        t, k = own_screen()
        await m.answer("✅ کانال اصلی ثبت شد.\n\n" + t, reply_markup=k)

    @dp.callback_query(F.data.regexp(r"^wd:o:set:wd:[\w:]+$"))
    async def wd_set(c: CallbackQuery, state: FSMContext):
        if not await own_guard(c):
            return
        key = c.data[len("wd:o:set:"):]
        if key not in DEFAULTS or key in ("wd:on", "wd:chat", "wd:title", "wd:url"):
            return await c.answer("نامعتبر", show_alert=True)
        await state.set_state(WD.edit_val)
        await state.update_data(key=key)
        await edit(c, panel("✏️ مقدار جدید", f"<code>{esc(key)}</code> — فعلاً: <b>{esc(S(key))}</b>", hint="عدد را بفرست. (۰ برای قیمت سفارش = غیرفعال)"), back("wd:own", "❌ انصراف"))
        await c.answer()

    @dp.message(WD.edit_val)
    async def wd_set_in(m: Message, state: FSMContext):
        if m.from_user.id != OWNER:
            return
        key = (await state.get_data()).get("key")
        try:
            v = float((m.text or "").replace(",", ".").strip())
        except ValueError:
            return await m.answer("❌ عدد معتبر بفرست.")
        if v < 0 or (key in ("wd:min_claim", "wd:hold") and v < (1 if key == "wd:min_claim" else 0)) or (":stars:" in key and v != int(v)):
            return await m.answer("❌ مقدار مجاز نیست.")
        W.set_setting(key, f"{v:g}")
        await state.clear()
        t, k = own_screen()
        await m.answer("✅ ذخیره شد.\n\n" + t, reply_markup=k)

    @dp.callback_query(F.data.regexp(r"^wd:o:cancel:\d+$"))
    async def wd_cancel(c: CallbackQuery, state: FSMContext):
        if not await own_guard(c):
            return
        r = refund_campaign(int(c.data.split(":")[3]), by=c.from_user.id)
        if not r:
            return await c.answer("کمپین پیدا نشد.", show_alert=True)
        k = r["campaign"]
        await c.answer(f"لغو شد؛ {W.human(k['cur'], r['refund']) if r['refund'] else '۰'} برگشت.", show_alert=True)
        try:
            await c.bot.send_message(k["owner_uid"], f"↩️ کمپین گسترده #{k['id']} لغو شد و سهم تحویل‌نشده ({W.human(k['cur'], r['refund'])}) به کیف پولت برگشت.")
        except Exception:
            pass
        await wd_own(c, state)

    # ───────────── آپلودر رایگان: تبلیغ و جوین اجباری مالک ─────────────
    class UP(StatesGroup):
        ad_text = State(); ad_btn = State(); fj_add = State()

    def up_screen():
        u = up_cfg()
        text = panel("📤 آپلودرهای رایگان — تبلیغ و جوین اجباری",
                     "این تنظیمات فقط روی ربات‌های آپلودرِ <b>رایگان</b> اعمال می‌شود؛ ربات‌های پولی هیچ تبلیغی ندارند.",
                     f"📝 متن تبلیغ: <b>{esc(u['ad_text'][:80]) or '—'}</b>",
                     f"🔘 دکمه: <b>{esc(u['ad_btn']) or '—'}</b> → {esc(u['ad_url']) or '—'}",
                     f"📣 جوین اجباری: <b>{len(u['fj'])}</b> کانال" + "".join(f"\n   • {esc(x.get('title') or x['chat_id'])}" for x in u["fj"]),
                     hint="رایگان یا پولی بودن ساخت آپلودر از «🏦 مالی و قیمت‌ها ← 🏗 ساخت ← 📤 آپلودر» تعیین می‌شود (قیمت ۰ = رایگان).")
        rows = [[btn("📝 متن تبلیغ", "up:o:ad", "primary"), btn("🔘 دکمهٔ تبلیغ", "up:o:btn", "primary")],
                [btn("➕ کانال جوین اجباری", "up:o:fj", "success")]]
        if u["fj"]:
            rows.append([btn(f"🗑 {x.get('title') or x['chat_id']}"[:30], f"up:o:rm:{i}", "danger") for i, x in enumerate(u["fj"][:4])])
        if u["ad_text"]:
            rows.append([btn("🧹 حذف تبلیغ", "up:o:clr", "danger")])
        rows.append([btn("🔙 بازگشت", "wd:own", "danger")])
        return text, kb(*rows)

    @dp.callback_query(F.data == "up:o")
    async def up_menu(c: CallbackQuery, state: FSMContext):
        if not await own_guard(c):
            return
        await state.clear()
        t, k = up_screen()
        await edit(c, t, k)
        await c.answer()

    @dp.callback_query(F.data.in_({"up:o:ad", "up:o:btn", "up:o:fj"}))
    async def up_ask(c: CallbackQuery, state: FSMContext):
        if not await own_guard(c):
            return
        which = c.data.split(":")[2]
        await state.set_state({"ad": UP.ad_text, "btn": UP.ad_btn, "fj": UP.fj_add}[which])
        msg = {"ad": "متن تبلیغ را بفرست (HTML ساده مجاز نیست؛ متن عادی).",
               "btn": "دکمه را به شکل <code>متن | https://لینک</code> بفرست.",
               "fj": "آیدی کانال (@username) را بفرست یا یک پیام از آن فوروارد کن. ربات مادر باید در کانال ادمین باشد."}[which]
        await edit(c, panel("✏️ ورودی", msg), back("up:o", "❌ انصراف"))
        await c.answer()

    @dp.message(UP.ad_text)
    async def up_ad_in(m: Message, state: FSMContext):
        if m.from_user.id != OWNER:
            return
        W.set_setting("up:ad_text", (m.text or "")[:500]); await state.clear()
        t, k = up_screen(); await m.answer("✅ ذخیره شد.\n\n" + t, reply_markup=k)

    @dp.message(UP.ad_btn)
    async def up_btn_in(m: Message, state: FSMContext):
        if m.from_user.id != OWNER:
            return
        parts = [x.strip() for x in (m.text or "").split("|", 1)]
        if len(parts) != 2 or not parts[1].startswith(("https://", "http://")) or not parts[0]:
            return await m.answer("❌ قالب: <code>متن | https://لینک</code>")
        W.set_setting("up:ad_btn", parts[0][:40]); W.set_setting("up:ad_url", parts[1][:300]); await state.clear()
        t, k = up_screen(); await m.answer("✅ ذخیره شد.\n\n" + t, reply_markup=k)

    @dp.message(UP.fj_add)
    async def up_fj_in(m: Message, state: FSMContext):
        if m.from_user.id != OWNER:
            return
        info, err = await resolve_chat(m.bot, m)
        if not info:
            return await m.answer("❌ " + err)
        url = info["url"]
        if not url:
            try:
                url = (await m.bot.create_chat_invite_link(info["id"], name="uploader-fj")).invite_link
            except Exception:
                return await m.answer("❌ کانال خصوصی است و ربات نمی‌تواند لینک دعوت بسازد؛ ربات را ادمین کن.")
        lst = up_cfg()["fj"]
        if len(lst) >= 5:
            return await m.answer("❌ حداکثر ۵ کانال.")
        lst.append({"chat_id": info["id"], "title": info["title"], "url": url}); up_fj_save(lst); await state.clear()
        t, k = up_screen(); await m.answer("✅ اضافه شد.\n\n" + t, reply_markup=k)

    @dp.callback_query(F.data.regexp(r"^up:o:rm:\d+$"))
    async def up_rm(c: CallbackQuery, state: FSMContext):
        if not await own_guard(c):
            return
        lst = up_cfg()["fj"]; i = int(c.data.split(":")[3])
        if i < len(lst):
            lst.pop(i); up_fj_save(lst)
        await up_menu(c, state)

    @dp.callback_query(F.data == "up:o:clr")
    async def up_clr(c: CallbackQuery, state: FSMContext):
        if not await own_guard(c):
            return
        for k in ("up:ad_text", "up:ad_btn", "up:ad_url"):
            W.set_setting(k, "")
        await up_menu(c, state)

    # ───────────── شمارش ورود/خروج کانال‌های کمپین ─────────────
    @dp.chat_member()
    async def wd_member(ev: ChatMemberUpdated):
        try:
            if str(ev.chat.id) not in chats_active():
                return
            old, new = ev.old_chat_member.status, ev.new_chat_member.status
            uid = ev.new_chat_member.user.id
            in_ = lambda s, mem: s in ("member", "administrator", "creator") or (s == "restricted" and getattr(mem, "is_member", True))
            if not in_(old, ev.old_chat_member) and in_(new, ev.new_chat_member):
                inv = getattr(ev, "invite_link", None)
                record_join(ev.chat.id, uid, getattr(inv, "invite_link", "") if inv else "")
            elif in_(old, ev.old_chat_member) and not in_(new, ev.new_chat_member):
                record_leave(ev.chat.id, uid)
        except Exception:
            log.exception("wide member event failed")


# ───────────────────────── تنظیمات رباتهای آپلودر رایگان (تبلیغ/جوین اجباری مالک) ─────────────────────────
import json as _json

UP_DEFAULTS = {"up:ad_text": "", "up:ad_btn": "", "up:ad_url": "", "up:fj": "[]"}


def up_cfg():
    try:
        fj = _json.loads(W.setting("up:fj", "[]") or "[]")
    except ValueError:
        fj = []
    return {"ad_text": W.setting("up:ad_text", ""), "ad_btn": W.setting("up:ad_btn", ""), "ad_url": W.setting("up:ad_url", ""), "fj": fj}


def up_fj_save(lst):
    W.set_setting("up:fj", _json.dumps(lst, ensure_ascii=False))


def add_routes(app, bot, secret, get_bot, joined_fn):
    """مسیرهای محلی برای ربات‌های آپلودر: /up/cfg (تنظیمات و تبلیغ) و /up/check (جوین‌های اجباری مادر + کمپین گسترده)."""
    from aiohttp import web

    def _bot(req):
        if req.headers.get("X-GJ") != secret:
            return None, web.json_response({"error": "forbidden"}, status=403)
        try:
            r = get_bot(int(req.query.get("bot", "0")))
        except ValueError:
            r = None
        if not r or r["kind"] != "uploader":
            return None, web.json_response({"error": "bot"}, status=404)
        return r, None

    async def cfg(req):
        r, err = _bot(req)
        if err:
            return err
        free = (r["tier"] or "") == "normal"
        u = up_cfg()
        return web.json_response({"free": free, "wide": enabled(),
                                  "ad": {"text": u["ad_text"], "btn": u["ad_btn"], "url": u["ad_url"]} if free and u["ad_text"] else None})

    async def check(req):
        r, err = _bot(req)
        if err:
            return err
        try:
            uid = int(req.query.get("uid", "0"))
        except ValueError:
            return web.json_response({"error": "uid"}, status=400)
        missing = []
        if not uid:
            return web.json_response({"missing": []})
        if (r["tier"] or "") == "normal":                      # رایگان: صف سفارش‌ها یا کانال مالک
            base = []
            for ch in up_cfg()["fj"]:
                if await joined_fn(bot, ch["chat_id"], uid) is False:
                    base.append({"title": ch.get("title") or "کانال", "url": ch.get("url") or ""})
            try:
                missing = await free_missing(bot, r["id"], uid, joined_fn, base)
            except Exception:
                log.exception("free_missing failed")
                missing = base
        elif req.query.get("wide") == "1" and enabled():          # پولی: فقط اگر مالک گسترده را روشن کرده (درآمد به سازنده)
            try:
                k = await pick_for(bot, r["id"], r["created_by"], uid, joined_fn)
            except Exception:
                log.exception("wide pick failed")
                k = None
            if k:
                missing.append({"title": k["title"], "url": k["url"]})
        return web.json_response({"missing": missing})

    app.router.add_get("/up/cfg", cfg)
    app.router.add_get("/up/check", check)
