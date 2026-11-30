"""ربات آپلودر — python-telegram-bot، سبک و مستقل.

مالک/ادمین هر محتوایی (ویدیو، فایل، عکس، صوت، متن…) می‌فرستد ← لینک می‌گیرد؛ هر کس لینک را باز کند همان محتوا را دریافت می‌کند.
امکانات: جوین اجباری، کپچا، حذف خودکار (ماندگار)، تبلیغ/بنر بعد از فایل، ادمین با دسترسی‌های جدا، آمار، اتصال به مادر (گسترده).
فقط به sqlite3 و کتابخانهٔ PTB وابسته است؛ اتصال به مادر با urllib (بدون aiohttp) برای رم کمتر.
"""
import asyncio
import html
import json
import logging
import os
import random
import time
import urllib.parse
import urllib.request

import uploader_db as db

logging.basicConfig(level=logging.WARNING, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logging.getLogger("uploader").setLevel(logging.INFO)
for _n in ("httpx", "httpcore", "telegram", "telegram.ext"):
    logging.getLogger(_n).setLevel(logging.WARNING)
log = logging.getLogger("uploader")

TOKEN = os.getenv("BOT_TOKEN", "")
OWNER = int(os.getenv("OWNER_ID", "0") or 0)
USERNAME = os.getenv("BOT_USERNAME", "")
GJ_URL, GJ_SECRET, FACTORY_BOT_ID = os.getenv("GJ_URL", ""), os.getenv("GJ_SECRET", ""), os.getenv("FACTORY_BOT_ID", "")
STYLES_ON = os.getenv("BUTTON_STYLES", "1") == "1"
LINE = "━━━━━━━━━━━━━━━━"
MEDIA_KINDS = ("photo", "video", "document", "audio", "voice", "animation", "video_note", "sticker")
NO_CAPTION = ("video_note", "sticker")
AUTODEL_CHOICES = (0, 30, 60, 300, 600, 1800)
DRAFT, ST, CAP = {}, {}, {}           # حافظهٔ موقت: پیش‌نویس ارسال، حالت ورودی متن، پاسخ کپچا (همه با TTL)
TTL = 1800
MAX_ITEMS = 50

from telegram import InlineKeyboardButton, InlineKeyboardMarkup


def _probe_style():
    """آیا PTB نصب‌شده پارامتر style را می‌شناسد؟ وگرنه از api_kwargs استفاده می‌شود."""
    try:
        InlineKeyboardButton("x", callback_data="x", style="primary")
        return True
    except TypeError:
        return False
    except Exception:
        return False


_NATIVE = _probe_style()

esc = html.escape


def btn(text, data=None, style="primary", url=None):
    kw = {}
    if STYLES_ON and style:
        if _NATIVE:
            kw["style"] = style
        else:
            kw["api_kwargs"] = {"style": style}
    return InlineKeyboardButton(text, url=url, **kw) if url else InlineKeyboardButton(text, callback_data=data, **kw)


def kb(*rows):
    return InlineKeyboardMarkup([list(r) for r in rows if r])


def panel(title, *lines, hint=None):
    out = [f"<b>{title}</b>", LINE] + [x for x in lines if x is not None]
    if hint:
        out += [LINE, hint]
    return "\n".join(out)


def _gc():
    now = time.time()
    for d in (DRAFT, ST, CAP):
        for k in [k for k, v in d.items() if now - v.get("ts", 0) > TTL]:
            d.pop(k, None)


# ───────────────────────── دسترسی‌ها ─────────────────────────
def perms_of(uid):
    if uid == OWNER:
        return set(db.PERMS)
    return db.admin_perms(uid) or set()


def can(uid, perm):
    return perm in perms_of(uid)


def is_staff(uid):
    return uid == OWNER or db.admin_perms(uid) is not None


# ───────────────────────── اتصال به مادر ─────────────────────────
_MC = {"cfg": (0, {})}


def _mother_get(path, **params):
    if not (GJ_URL and GJ_SECRET and FACTORY_BOT_ID):
        return None
    try:
        url = f"{GJ_URL}{path}?{urllib.parse.urlencode({'bot': FACTORY_BOT_ID, **params})}"
        with urllib.request.urlopen(urllib.request.Request(url, headers={"X-GJ": GJ_SECRET}), timeout=4) as r:
            return json.loads(r.read().decode())
    except Exception:
        return None


async def mother_cfg():
    ts, v = _MC["cfg"]
    if time.time() - ts < 60:
        return v
    v = await asyncio.to_thread(_mother_get, "/up/cfg") or {}
    _MC["cfg"] = (time.time(), v)
    return v


async def mother_missing(uid, wide):
    d = await asyncio.to_thread(_mother_get, "/up/check", uid=str(uid), wide="1" if wide else "0")
    return list((d or {}).get("missing") or [])


# ───────────────────────── شرایط دریافت ─────────────────────────
async def joined(bot, chat_id, uid):
    """True/False؛ اگر استعلام ممکن نبود None (کاربر را بی‌دلیل مسدود نمی‌کنیم)."""
    try:
        m = await bot.get_chat_member(chat_id, uid)
    except Exception as e:
        t = str(e).lower()
        return False if ("participant_id_invalid" in t or "user not found" in t) else None
    return m.status in ("member", "administrator", "creator") or (m.status == "restricted" and getattr(m, "is_member", True) is not False)


async def gate(bot, uid, code):
    """None اگر آزاد است؛ وگرنه ('join', [{title,url}]) یا ('captcha', None)."""
    if is_staff(uid):
        return None
    miss = []
    for ch in db.fj_list():
        if await joined(bot, ch["chat_id"], uid) is False:
            miss.append({"title": ch.get("title") or "کانال", "url": ch.get("url") or ""})
    miss += await mother_missing(uid, db.flag("wide_on"))
    if miss:
        return "join", miss
    if db.flag("captcha") and not db.user_captcha_ok(uid):
        return "captcha", None
    return None


def join_view(miss, code):
    rows = [[btn(f"📣 {m['title']}"[:40], url=m["url"], style="primary")] for m in miss if m.get("url")]
    rows.append([btn("✅ عضو شدم", f"chk:{code}", "success")])
    return panel("📣 عضویت لازم است", "برای دریافت فایل ابتدا در کانال‌های زیر عضو شوید و بعد «✅ عضو شدم» را بزنید.",
                 hint="اگر عضو شده‌اید و هنوز پیام می‌دهد، چند ثانیه صبر کنید و دوباره بزنید."), kb(*rows)


def captcha_view(uid, code):
    a, b = random.randint(2, 9), random.randint(2, 9)
    ans = a + b
    opts = {ans}
    while len(opts) < 4:
        opts.add(max(1, ans + random.randint(-5, 5)))
    opts = sorted(opts)
    random.shuffle(opts)
    CAP[uid] = {"ans": ans, "ts": time.time()}
    return panel("🤖 تأیید انسان بودن", f"حاصل <b>{a} + {b}</b> چند می‌شود؟"), kb([btn(str(o), f"cap:{code}:{o}", "primary") for o in opts])


# ───────────────────────── ارسال محتوا ─────────────────────────
def extract(m):
    """(kind, file_id, body) از پیام مالک/ادمین؛ None اگر پشتیبانی نمی‌شود. body = متن/کپشن با قالب HTML."""
    for k in MEDIA_KINDS:
        v = getattr(m, k, None)
        if v:
            fid = v[-1].file_id if k == "photo" else v.file_id
            return k, fid, (getattr(m, "caption_html", None) or getattr(m, "caption", None) or "") if k not in NO_CAPTION else ""
    t = getattr(m, "text_html", None) or getattr(m, "text", None)
    if t:
        return "text", None, t
    return None


async def send_item(bot, chat_id, kind, file_id, body, protect):
    if kind == "text":
        return await bot.send_message(chat_id, body, protect_content=protect, parse_mode="HTML")
    fn = getattr(bot, "send_" + kind)
    kw = {"protect_content": protect}
    if kind not in NO_CAPTION and body:
        kw.update(caption=body, parse_mode="HTML")
    return await fn(chat_id, file_id, **kw)


async def deliver(bot, uid, chat_id, code):
    lk = db.link_get(code)
    items = db.link_items(code) if lk else []
    if not items:
        return await bot.send_message(chat_id, "❌ این لینک معتبر نیست یا حذف شده است.")
    protect = db.flag("protect")
    ids = []
    for it in items:
        try:
            m = await send_item(bot, chat_id, it["kind"], it["file_id"], it["body"], protect)
            ids.append(m.message_id)
        except Exception as e:
            log.warning("send failed (%s): %s", it["kind"], str(e)[:80])
        await asyncio.sleep(0.04)
    db.link_open(code)
    db.user_delivered(uid)
    cfg = await mother_cfg()
    for text, label, url in ((db.get("ad_text"), db.get("ad_btn"), db.get("ad_url")),
                             ((cfg.get("ad") or {}).get("text", ""), (cfg.get("ad") or {}).get("btn", ""), (cfg.get("ad") or {}).get("url", ""))):
        if text:
            try:
                m = await bot.send_message(chat_id, esc(text), reply_markup=kb([btn(label[:40], url=url, style="success")]) if label and url else None,
                                           parse_mode="HTML")
                ids.append(m.message_id)
            except Exception:
                pass
    sec = int(db.get("autodel") or 0)
    if sec > 0 and ids:
        try:
            n = await bot.send_message(chat_id, f"⏱ این پیام‌ها پس از <b>{fmt_sec(sec)}</b> حذف می‌شوند؛ آن‌ها را ذخیره یا فوروارد کنید.", parse_mode="HTML")
            ids.append(n.message_id)
        except Exception:
            pass
        db.del_schedule(chat_id, ids, sec)
    return ids


def fmt_sec(s):
    return f"{s} ثانیه" if s < 60 else f"{s // 60} دقیقه"


async def autodel_loop(bot):
    while True:
        try:
            due = db.del_due()
            for r in due:
                try:
                    await bot.delete_message(r["chat_id"], r["message_id"])
                except Exception:
                    pass
                await asyncio.sleep(0.03)
            if due:
                db.del_done([r["id"] for r in due])
            _gc()
        except asyncio.CancelledError:
            raise
        except Exception:
            log.exception("autodel loop")
        await asyncio.sleep(8)


async def open_link(bot, uid, chat_id, code, edit_msg=None):
    """نقطهٔ ورود دریافت: شرایط ← کپچا ← ارسال."""
    g = await gate(bot, uid, code)
    if g is None:
        return await deliver(bot, uid, chat_id, code)
    text, markup = join_view(g[1], code) if g[0] == "join" else captcha_view(uid, code)
    if edit_msg is not None:
        try:
            return await edit_msg.edit_text(text, reply_markup=markup, parse_mode="HTML")
        except Exception:
            pass
    return await bot.send_message(chat_id, text, reply_markup=markup, parse_mode="HTML")


# ───────────────────────── پنل ─────────────────────────
def home_panel(uid):
    p = perms_of(uid)
    rows = []
    if "up" in p:
        rows.append([btn("📤 فایل/متن بفرست تا لینک بگیری", "noop", "success")])
    rows.append([x for x in (btn("🔗 لینک‌ها", "ln:0", "primary") if "links" in p else None,
                             btn("📊 آمار", "st", "primary") if "stats" in p else None) if x])
    if "cfg" in p:
        rows.append([btn("⚙️ تنظیمات", "cf", "primary")])
    if uid == OWNER:
        rows.append([btn("👮 ادمین‌ها", "am", "primary")])
    text = panel("📤 پنل آپلودر", "هر پیامی (ویدیو، فایل، عکس، صوت، متن…) بفرستید؛ چند پیام پشت‌سرهم یک لینک می‌شوند.",
                 hint="پس از فرستادن «🔗 ساخت لینک» را بزنید.")
    return text, kb(*rows)


def cfg_panel():
    fj = db.fj_list()
    sec = int(db.get("autodel") or 0)
    onoff = lambda k: "🟢 روشن" if db.flag(k) else "🔴 خاموش"
    text = panel("⚙️ تنظیمات",
                 f"🤖 کپچا: <b>{onoff('captcha')}</b>", f"🔒 ضد فوروارد/ذخیره: <b>{onoff('protect')}</b>",
                 f"⏱ حذف خودکار: <b>{fmt_sec(sec) if sec else 'خاموش'}</b>",
                 f"📣 جوین اجباری: <b>{len(fj)}</b> کانال" + "".join(f"\n   • {esc(x.get('title') or x['chat_id'])}" for x in fj),
                 f"📝 تبلیغ بعد از فایل: <b>{esc(db.get('ad_text')[:60]) or '—'}</b>",
                 f"🌐 گسترده: <b>{onoff('wide_on')}</b>",
                 hint="گسترده: کاربران عضو کانال‌های همکار می‌شوند و درآمد آن به حساب کارخانهٔ سازندهٔ ربات می‌رود. ربات باید در کانال‌های جوین اجباری شما ادمین باشد.")
    rows = [[btn("🤖 کپچا", "cf:t:captcha", "success" if db.flag("captcha") else "danger"), btn("🔒 محافظت", "cf:t:protect", "success" if db.flag("protect") else "danger")],
            [btn(("✅ " if sec == s else "") + (fmt_sec(s) if s else "خاموش"), f"cf:ad:{s}", "primary") for s in AUTODEL_CHOICES[:3]],
            [btn(("✅ " if sec == s else "") + fmt_sec(s), f"cf:ad:{s}", "primary") for s in AUTODEL_CHOICES[3:]],
            [btn("➕ کانال جوین اجباری", "cf:in:fj", "success")]]
    if fj:
        rows.append([btn(f"🗑 {x.get('title') or x['chat_id']}"[:28], f"fjr:{i}", "danger") for i, x in enumerate(fj[:4])])
    rows += [[btn("📝 متن تبلیغ", "cf:in:ad_text", "primary"), btn("🔘 دکمهٔ تبلیغ", "cf:in:ad_btn", "primary")],
             [btn("👋 متن خوشامد", "cf:in:welcome", "primary"), btn("🌐 گسترده", "cf:t:wide_on", "success" if db.flag("wide_on") else "danger")],
             [btn("🔙 پنل", "pn", "danger")]]
    return text, kb(*rows)


def admins_panel():
    lst = db.admins()
    lines = [f"• <code>{u}</code>: " + (" ".join(db.PERMS[p].split()[0] for p in sorted(ps)) or "بدون دسترسی") for u, ps in lst]
    text = panel("👮 ادمین‌ها", *(lines or ["ادمینی نیست."]), hint="دسترسی هر ادمین را با دکمه‌ها روشن/خاموش کنید.")
    rows = []
    for u, ps in lst[:6]:
        rows.append([btn(f"{'✅' if p in ps else '▫️'} {db.PERMS[p].split()[0]}", f"am:p:{u}:{p}", "success" if p in ps else "primary") for p in db.PERMS] + [btn("🗑", f"am:rm:{u}", "danger")])
    rows += [[btn("➕ افزودن ادمین", "am:add", "success")], [btn("🔙 پنل", "pn", "danger")]]
    return text, kb(*rows)


def links_panel(page, uid):
    rows_, total = db.links_page(page * 8, 8, None if uid == OWNER or can(uid, "links") else uid)
    lines, rows = [], []
    for r in rows_:
        link = f"https://t.me/{USERNAME}?start={r['code']}"
        lines.append(f"• <code>{esc(link)}</code>  ({r['n']} آیتم · 👁 {r['opens']})")
        rows.append([btn(f"🗑 حذف {r['code']}", f"ld:{r['code']}", "danger")])
    nav = []
    if page > 0:
        nav.append(btn("◀️", f"ln:{page - 1}", "primary"))
    if (page + 1) * 8 < total:
        nav.append(btn("▶️", f"ln:{page + 1}", "primary"))
    return panel(f"🔗 لینک‌ها ({total})", *(lines or ["لینکی نیست."])), kb(*rows, nav, [btn("🔙 پنل", "pn", "danger")])


def draft_view(n):
    return (panel("📥 پیش‌نویس", f"<b>{n}</b> پیام اضافه شد.", "✏️ کپشن/متن (یا خود فایل) همان پیام را می‌توانید ویرایش کنید؛ هنگام ساخت لینک آخرین نسخه ذخیره می‌شود.",
                  hint="پیام‌های بیشتری بفرستید یا لینک را بسازید."),
            kb([btn("🔗 ساخت لینک", "mk", "success"), btn("🗑 لغو", "cl", "danger")]))


# ───────────────────────── هندلرها ─────────────────────────
async def on_start(update, context):
    m, uid = update.effective_message, update.effective_user.id
    db.user_touch(uid)
    args = getattr(context, "args", None) or []
    if args:
        return await open_link(context.bot, uid, m.chat_id, args[0][:24])
    if is_staff(uid):
        t, k = home_panel(uid)
        return await m.reply_text(t, reply_markup=k, parse_mode="HTML")
    await m.reply_text(esc(db.get("welcome")), parse_mode="HTML")


async def on_panel(update, context):
    uid = update.effective_user.id
    if not is_staff(uid):
        return
    t, k = home_panel(uid)
    await update.effective_message.reply_text(t, reply_markup=k, parse_mode="HTML")


async def on_cancel(update, context):
    uid = update.effective_user.id
    DRAFT.pop(uid, None); ST.pop(uid, None)
    await update.effective_message.reply_text("❌ لغو شد.")


async def on_message(update, context):
    """پیام خصوصی: ورودی متن (تنظیمات) یا افزودن به پیش‌نویس لینک."""
    m, uid = update.effective_message, update.effective_user.id
    if m is None or not is_staff(uid):
        return
    st = ST.get(uid)
    if st and getattr(m, "text", None) and not m.text.startswith("/"):
        return await handle_input(context.bot, m, uid, st["s"])
    if not can(uid, "up"):
        return
    it = extract(m)
    if it is None:
        return await m.reply_text("⚠️ این نوع پیام پشتیبانی نمی‌شود.")
    d = DRAFT.setdefault(uid, {"items": [], "msg": None, "ts": 0})
    if len(d["items"]) >= MAX_ITEMS:
        return await m.reply_text(f"⚠️ حداکثر {MAX_ITEMS} پیام در یک لینک.")
    d["items"].append((m.message_id,) + tuple(it))
    d["ts"] = time.time()
    t, k = draft_view(len(d["items"]))
    if d["msg"]:                       # آلبوم/چند پیام: همان پیام وضعیت ویرایش می‌شود تا اسپم نشود
        try:
            return await context.bot.edit_message_text(t, chat_id=m.chat_id, message_id=d["msg"], reply_markup=k, parse_mode="HTML")
        except Exception:
            pass
    sent = await m.reply_text(t, reply_markup=k, parse_mode="HTML")
    d["msg"] = sent.message_id


async def on_edited(update, context):
    """مالک/ادمین پیام پیش‌نویس را ویرایش کرد (کپشن، متن یا حتی خود فایل) ← آخرین نسخه جایگزین می‌شود."""
    m, uid = update.edited_message or update.effective_message, update.effective_user.id
    d = DRAFT.get(uid)
    if m is None or not d or not can(uid, "up"):
        return
    it = extract(m)
    if it is None:
        return
    for i, old in enumerate(d["items"]):
        if old[0] == m.message_id:
            d["items"][i] = (m.message_id,) + tuple(it)
            d["ts"] = time.time()
            if d.get("msg"):
                t, k = draft_view(len(d["items"]))
                try:
                    await context.bot.edit_message_text(t, chat_id=m.chat_id, message_id=d["msg"], reply_markup=k, parse_mode="HTML")
                except Exception:
                    pass
            return


async def handle_input(bot, m, uid, state):
    txt = (m.text or "").strip()
    ok_msg = None
    if state == "fj":
        origin = getattr(m, "forward_origin", None)
        ch = (getattr(origin, "chat", None) or getattr(origin, "sender_chat", None)) if origin else None
        try:
            if ch is None:
                t = txt.replace("https://t.me/", "@").replace("t.me/", "@").rstrip("/")
                if not t.startswith("@"):
                    return await m.reply_text("❌ آیدی کانال را به شکل @username بفرستید یا از کانال فوروارد کنید.")
                ch = await bot.get_chat(t)
            me = await bot.get_me()
            mem = await bot.get_chat_member(ch.id, me.id)
            if mem.status not in ("administrator", "creator"):
                return await m.reply_text("❌ ربات باید در آن کانال ادمین باشد.")
            url = f"https://t.me/{ch.username}" if getattr(ch, "username", None) else (await bot.create_chat_invite_link(ch.id)).invite_link
        except Exception as e:
            return await m.reply_text("❌ کانال پیدا نشد یا ربات به آن دسترسی ندارد: " + esc(str(e)[:80]))
        lst = db.fj_list()
        if len(lst) >= 5:
            return await m.reply_text("❌ حداکثر ۵ کانال.")
        lst.append({"chat_id": str(ch.id), "title": ch.title or "", "url": url})
        db.fj_save(lst)
        ok_msg = "✅ کانال اضافه شد."
    elif state == "ad_text":
        db.put("ad_text", txt[:500]); ok_msg = "✅ ذخیره شد."
    elif state == "welcome":
        db.put("welcome", txt[:500]); ok_msg = "✅ ذخیره شد."
    elif state == "ad_btn":
        parts = [x.strip() for x in txt.split("|", 1)]
        if len(parts) != 2 or not parts[0] or not parts[1].startswith(("https://", "http://")):
            return await m.reply_text("❌ قالب: <code>متن | https://لینک</code>", parse_mode="HTML")
        db.put("ad_btn", parts[0][:40]); db.put("ad_url", parts[1][:300]); ok_msg = "✅ ذخیره شد."
    elif state == "am":
        if uid != OWNER:
            return
        if not txt.lstrip("-").isdigit():
            return await m.reply_text("❌ آیدی عددی ادمین را بفرستید.")
        db.admin_set(int(txt), {"up", "links"}); ok_msg = "✅ ادمین اضافه شد (آپلود و لینک‌ها)."
    ST.pop(uid, None)
    t, k = admins_panel() if state == "am" else cfg_panel()
    await m.reply_text(ok_msg + "\n\n" + t, reply_markup=k, parse_mode="HTML")


async def on_callback(update, context):
    c = update.callback_query
    uid, d, bot = c.from_user.id, c.data or "", context.bot

    async def show(t, k):
        try:
            await c.edit_message_text(t, reply_markup=k, parse_mode="HTML")
        except Exception:
            pass

    # ── دریافت کاربر نهایی ──
    if d.startswith("chk:"):
        await c.answer()
        if await gate(bot, uid, d[4:]):
            return await open_link(bot, uid, c.message.chat_id, d[4:], edit_msg=c.message)
        return await _del_and_deliver(bot, uid, c, d[4:])
    if d.startswith("cap:"):
        _, code, val = d.split(":")
        cp = CAP.pop(uid, None)
        if not cp or not val.isdigit() or int(val) != cp["ans"]:
            await c.answer("❌ اشتباه بود؛ دوباره.", show_alert=True)
            t, k = captcha_view(uid, code)
            return await show(t, k)
        db.user_set_captcha(uid)
        await c.answer("✅")
        return await open_link(bot, uid, c.message.chat_id, code, edit_msg=c.message)
    if d == "noop":
        return await c.answer("همین‌جا فایل یا متن را بفرستید 👇", show_alert=True)

    # ── مدیریت ──
    if not is_staff(uid):
        return await c.answer("دسترسی ندارید.", show_alert=True)
    p = perms_of(uid)
    if d == "pn":
        ST.pop(uid, None)
        await c.answer()
        return await show(*home_panel(uid))
    if d == "mk":
        dr = DRAFT.get(uid)
        if "up" not in p or not dr or not dr["items"]:
            return await c.answer("چیزی برای ساخت نیست.", show_alert=True)
        code = db.link_create(uid, [tuple(x[1:]) for x in dr["items"]])
        DRAFT.pop(uid, None)
        link = f"https://t.me/{USERNAME}?start={code}"
        await c.answer("✅ ساخته شد")
        return await show(panel("🔗 لینک آماده شد", f"<code>{esc(link)}</code>", f"📦 {len(dr['items'])} آیتم",
                                hint="هر کس این لینک را باز کند همین محتوا را می‌گیرد."),
                          kb([btn("📤 اشتراک‌گذاری", url="https://t.me/share/url?url=" + urllib.parse.quote(link), style="success")], [btn("🔙 پنل", "pn", "danger")]))
    if d == "cl":
        DRAFT.pop(uid, None)
        await c.answer("لغو شد")
        return await show(*home_panel(uid))
    if d == "st":
        if "stats" not in p:
            return await c.answer("دسترسی ندارید.", show_alert=True)
        s = db.stats()
        await c.answer()
        return await show(panel("📊 آمار", f"👥 کاربران: <b>{s['users']}</b> (امروز {s['today']})", f"🔗 لینک‌ها: <b>{s['links']}</b>",
                                f"👁 بازدید کل: <b>{s['opens']}</b>", f"📦 آیتم‌ها: <b>{s['items']}</b>"), kb([btn("🔙 پنل", "pn", "danger")]))
    if d.startswith("ln:"):
        if "links" not in p:
            return await c.answer("دسترسی ندارید.", show_alert=True)
        await c.answer()
        return await show(*links_panel(int(d[3:] or 0), uid))
    if d.startswith("ld:"):
        if "links" not in p:
            return await c.answer("دسترسی ندارید.", show_alert=True)
        db.link_del(d[3:])
        await c.answer("🗑 حذف شد")
        return await show(*links_panel(0, uid))
    if d == "cf" or d.startswith(("cf:", "fjr:")):
        if "cfg" not in p:
            return await c.answer("دسترسی ندارید.", show_alert=True)
        if d.startswith("cf:t:") and d[5:] in ("captcha", "protect", "wide_on"):
            db.toggle(d[5:])
        elif d.startswith("cf:ad:") and d[6:].isdigit() and int(d[6:]) in AUTODEL_CHOICES:
            db.put("autodel", d[6:])
        elif d.startswith("cf:in:") and d[6:] in ("fj", "ad_text", "ad_btn", "welcome"):
            ST[uid] = {"s": d[6:], "ts": time.time()}
            hint = {"fj": "آیدی کانال (@username) را بفرستید یا از آن فوروارد کنید. ربات باید ادمین باشد.", "ad_text": "متن تبلیغ را بفرستید.",
                    "ad_btn": "دکمه را به شکل «متن | https://لینک» بفرستید.", "welcome": "متن خوشامد را بفرستید."}[d[6:]]
            await c.answer()
            return await show(panel("✏️ ورودی", hint), kb([btn("❌ انصراف", "cf", "danger")]))
        elif d.startswith("fjr:") and d[4:].isdigit():
            lst = db.fj_list()
            if int(d[4:]) < len(lst):
                lst.pop(int(d[4:])); db.fj_save(lst)
        ST.pop(uid, None)
        await c.answer()
        return await show(*cfg_panel())
    if d == "am" or d.startswith("am:"):
        if uid != OWNER:
            return await c.answer("فقط مالک.", show_alert=True)
        if d == "am:add":
            ST[uid] = {"s": "am", "ts": time.time()}
            await c.answer()
            return await show(panel("➕ ادمین جدید", "آیدی عددی کاربر را بفرستید."), kb([btn("❌ انصراف", "am", "danger")]))
        if d.startswith("am:p:"):
            _, _, u, perm = d.split(":")
            db.toggle_perm(int(u), perm)
        elif d.startswith("am:rm:"):
            db.admin_del(int(d[6:]))
        ST.pop(uid, None)
        await c.answer()
        return await show(*admins_panel())
    await c.answer()


async def _del_and_deliver(bot, uid, c, code):
    try:
        await c.message.delete()
    except Exception:
        pass
    return await deliver(bot, uid, c.message.chat_id, code)


async def on_error(update, context):
    log.error("handler error: %s", context.error)


# ───────────────────────── اجرا ─────────────────────────
async def post_init(app):
    global USERNAME
    db.connect()
    if not USERNAME:
        try:
            USERNAME = (await app.bot.get_me()).username or ""
        except Exception:
            pass
    app.bot_data["tasks"] = [asyncio.create_task(autodel_loop(app.bot))]


def build_app():
    from telegram.constants import ParseMode
    from telegram.ext import (ApplicationBuilder, CallbackQueryHandler, CommandHandler, Defaults, MessageHandler, filters)
    app = (ApplicationBuilder().token(TOKEN).defaults(Defaults(parse_mode=ParseMode.HTML)).concurrent_updates(8).post_init(post_init).build())
    private = filters.ChatType.PRIVATE
    app.add_handler(CommandHandler("start", on_start, filters=private))
    app.add_handler(CommandHandler("panel", on_panel, filters=private))
    app.add_handler(CommandHandler("cancel", on_cancel, filters=private))
    app.add_handler(CallbackQueryHandler(on_callback))
    app.add_handler(MessageHandler(private & filters.UpdateType.EDITED_MESSAGE, on_edited))
    app.add_handler(MessageHandler(private & filters.UpdateType.MESSAGE & ~filters.COMMAND, on_message))
    app.add_error_handler(on_error)
    return app


def main():
    if not TOKEN:
        raise SystemExit("BOT_TOKEN missing")
    app = build_app()
    app.run_polling(allowed_updates=["message", "edited_message", "callback_query"], drop_pending_updates=False)


if __name__ == "__main__":
    main()
