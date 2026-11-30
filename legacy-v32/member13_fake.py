"""ممبر فیک: سفارش از پنل SMM (API استاندارد v2) با بسته‌های ۱۰۰ / ۵۰۰ / ۱۰۰۰ و قیمت تعیین‌شده توسط مالک.

جریان کاربر: بسته ← آیدی/لینک کانال یا گروه ← تأیید ← ثبت در پنل. بازگشت وجه: خطای صریح پنل = بازگشت کامل؛
Partial = بازگشت سهم تحویل‌نشده؛ Cancelled = بازگشت کامل؛ پاسخ نامعلوم (تایم‌اوت) = نگه‌داشتن برای بررسی مالک (بدون بازگشت خودکار
تا سفارش دوبار حساب نشود). مالک آدرس/کلید/سرویس را در «تنظیم سفارش‌ها ← ممبر فیک» می‌گذارد.
"""
import asyncio
import html
import logging
import re

import member13_core as core
import member13_db as db
import member13_handlers as H
import member13_smm as smm
import member13_ui as ui
from member13_config import settings
from member13_router import cb, on_state
from member13_ui import b, kb, money, onoff, panel

log = logging.getLogger("member13.fake")
REVIEW_DAYS = 7


def enabled():
    return db.flag("fake_enabled") and smm.configured()


def packs():
    out = [int(x) for x in str(db.get_setting("fk_packs", "100,500,1000")).split(",") if x.strip().isdigit() and int(x) > 0]
    return out[:4] or [100, 500, 1000]


def price(n):
    return round(db.get_float(f"fk_price_{n}", 0), 6)


def norm_link(text):
    """(لینک کامل, یوزرنیم یا '') یا None."""
    t = (text or "").strip()
    if re.fullmatch(r"@[A-Za-z][A-Za-z0-9_]{3,31}", t):
        return "https://t.me/" + t[1:], t
    m = re.fullmatch(r"(?:https?://)?(?:t\.me|telegram\.me)/(\+[\w-]{6,}|joinchat/[\w-]+|[A-Za-z][A-Za-z0-9_]{3,31})/?", t, re.I)
    if not m:
        return None
    tail = m.group(1)
    return "https://t.me/" + tail, ("@" + tail if re.fullmatch(r"[A-Za-z][A-Za-z0-9_]{3,31}", tail) else "")


# ───────────────────────── کاربر ─────────────────────────
@cb(r"^fk:menu$")
async def fk_menu(c, bot, state):
    state.clear()
    if not enabled():
        return await c.answer("ممبر فیک فعلاً فعال نیست.", show_alert=True)
    if not await H.require_gate(c, bot):
        return
    pk = packs()
    lines = [f"🎭 <b>{n}</b> ممبر ← <b>{money(price(n))}🦄</b>" for n in pk]
    u = db.user(c.from_user.id)
    await core.edit(c, panel("🎭 ممبر فیک", f"🦄 موجودی تو: <b>{money(u['balance']) if u else 0}🦄</b>", "", *lines,
                             hint="برای بهتر شدن آمار کانال/گروه. این ممبرها فعال نیستند و ممکن است بعضی‌شان بعداً کم شوند. "
                                  "اگر کامل تحویل نشود، سهم تحویل‌نشده برمی‌گردد."),
                    kb([b(str(n), f"fk:p:{n}", "success") for n in pk], [b("🔙 برگشت", "order:new", "danger")]))
    await c.answer()


@cb(r"^fk:p:\d+$")
async def fk_pick(c, bot, state):
    n = int(c.data.split(":")[2])
    if n not in packs() or price(n) <= 0 or not enabled():
        return await c.answer("این بسته فعلاً موجود نیست.", show_alert=True)
    if not await H.require_gate(c, bot):
        return
    u = db.user(c.from_user.id)
    have = float(u["balance"]) if u else 0.0
    if have + 1e-9 < price(n):
        return await c.answer(f"❌ موجودی کافی نیست؛ {money(price(n) - have)}🦄 کم داری.\nاز «🎁 یونی بگیر» یونی جمع کن.", show_alert=True)
    state.clear()
    state.update_data(fk_n=n)
    state.set_state("fk_link")
    await core.edit(c, panel(f"🎭 {n} ممبر فیک", "آیدی یا لینک کانال/گروهت را بفرست.", "نمونه: <code>@mr3gi</code> یا <code>https://t.me/mr3gi</code>",
                             hint="لازم نیست ربات ادمین باشد؛ فقط کانال/گروه باید لینک عمومی (یا لینک دعوت) داشته باشد."),
                    ui.back("fk:menu", "🔙 برگشت"))
    await c.answer()


@on_state("fk_link")
async def fk_link(m, bot, state):
    d = state.get_data()
    n = int(d.get("fk_n") or 0)
    if not n:
        return await core.ans(m, "⌛ جلسه منقضی شد؛ دوباره شروع کن.", reply_markup=ui.back("fk:menu", "🔙 برگشت"))
    parsed = norm_link(m.text)
    if not parsed:
        return await core.ans(m, "❌ آیدی یا لینک معتبر نیست. نمونه: @mr3gi")
    link, uname = parsed
    title = uname or "کانال/گروه (لینک دعوت)"
    if uname:
        try:
            ch = await bot.get_chat(uname)
        except Exception:
            return await core.ans(m, "❌ چنین کانال یا گروه عمومی‌ای پیدا نشد. آیدی را دوباره بفرست.")
        if ch.type not in {"channel", "supergroup", "group"}:
            return await core.ans(m, "❌ فقط کانال یا گروه قابل قبول است.")
        if db.is_chat_blocked(str(ch.id)):
            return await core.ans(m, "🚫 این کانال/گروه توسط مدیریت مسدود شده است.")
        title = ch.title or uname
    state.update_data(fk_link=link, fk_title=title)
    state.set_state("fk_confirm")
    u = db.user(m.from_user.id)
    await core.ans(m, panel("🧾 تأیید ممبر فیک", f"🎯 مقصد: <b>{html.escape(title)}</b>", f"🎭 تعداد: <b>{n}</b>", f"🧾 هزینه: <b>{money(price(n))}🦄</b>",
                            f"🦄 موجودی تو: <b>{money(u['balance']) if u else 0}🦄</b>",
                            hint="با تأیید، یونی کم می‌شود و سفارش به سرویس‌دهنده می‌رود. معمولاً طی چند دقیقه تا چند ساعت تحویل می‌شود."),
                   reply_markup=kb([b("🟢 تأیید و ثبت", "fk:ok", "success"), b("🔴 لغو", "fk:menu", "danger")]))


async def _notify_owner(bot, text):
    try:
        await bot.send_message(settings.OWNER_ID, text)
    except Exception:
        pass


@cb(r"^fk:ok$", state="fk_confirm")
async def fk_ok(c, bot, state):
    d = state.get_data()
    n, link, title = int(d.get("fk_n") or 0), d.get("fk_link"), d.get("fk_title", "")
    if not n or not link or n not in packs() or not enabled():
        return await c.answer("جلسه منقضی شد؛ دوباره شروع کن.", show_alert=True)
    fid = db.fake_create(c.from_user.id, link, title, n, price(n))
    if fid is None:
        return await c.answer("❌ موجودی کافی نیست.", show_alert=True)
    state.clear()
    await c.answer("⏳ در حال ثبت سفارش…")
    ok, oid, err, definitive = await smm.add_order(link, n)
    if ok:
        db.fake_mark(fid, "submitted", provider_order=oid)
        db.audit(c.from_user.id, "fake_order", f"{fid}:{link} x{n} provider={oid}")
        return await core.edit(c, panel("✅ سفارش ثبت شد", f"شمارهٔ سفارش: <b>#{fid}</b>", f"🎭 {n} ممبر برای {html.escape(title)}",
                                        hint="وقتی تحویل کامل شود خبرت می‌کنم. اگر کامل نشود سهم تحویل‌نشده برمی‌گردد."),
                               kb([b("📋 سفارش‌های فیک من", "fk:mine", "primary")], [b("🏠 منو", "home", "danger")]))
    if definitive:
        db.fake_settle(fid, "failed", 1.0, err or "")
        await _notify_owner(bot, f"⚠️ ممبر فیک: پنل سفارش #{fid} را رد کرد: <code>{html.escape(str(err))}</code>\nموجودی/تنظیمات پنل SMM را بررسی کنید.")
        return await core.edit(c, panel("❌ ثبت نشد", "سرویس‌دهنده سفارش را نپذیرفت؛ هزینه کامل برگشت.", hint="کمی بعد دوباره تلاش کن."),
                               ui.back("fk:menu", "🔙 برگشت"))
    db.fake_mark(fid, "review", note="پاسخ نامعلوم از پنل")
    await _notify_owner(bot, f"⚠️ ممبر فیک #{fid}: پاسخ پنل نامعلوم بود (ممکن است ثبت شده باشد). در پنل SMM بررسی کنید؛ "
                             f"برای بازگشت وجه از «ادمین ← کاربر» دستی شارژ کنید. لینک: {html.escape(link)}")
    await core.edit(c, panel("⏳ سفارش در حال بررسی", f"شمارهٔ سفارش: <b>#{fid}</b>", "پاسخ سرویس‌دهنده واضح نبود؛ مدیر بررسی می‌کند و نتیجه اطلاع داده می‌شود."),
                    kb([b("🏠 منو", "home", "danger")]))


_ST = {"queued": "⏳", "submitted": "🔄", "review": "🔎", "done": "✅", "partial": "⚠️", "cancelled": "↩️", "failed": "❌"}


@cb(r"^fk:mine$")
async def fk_mine(c, state):
    state.clear()
    rows = db.fake_user_orders(c.from_user.id, 10)
    lines = [f"{_ST.get(o['status'], '•')} #{o['id']} · {o['quantity']} ممبر · {money(o['charged'])}🦄"
             + (f" (برگشت {money(o['refunded'])}🦄)" if float(o["refunded"] or 0) > 0 else "") for o in rows]
    await core.edit(c, panel("📋 سفارش‌های ممبر فیک", *(lines or ["هنوز سفارشی نداری."])),
                    kb([b("➕ سفارش جدید", "fk:menu", "success")], [b("🏠 منو", "home", "danger")]))
    await c.answer()


# ───────────────────────── پیگیری وضعیت ─────────────────────────
async def poll_once(bot):
    rows = db.fake_active(100)
    if not rows:
        return
    st = await smm.statuses([r["provider_order"] for r in rows])
    from datetime import datetime, timezone
    for r in rows:
        s = st.get(str(r["provider_order"]))
        if not s:
            try:
                age = (datetime.now(timezone.utc) - datetime.fromisoformat(r["created_at"])).days
            except ValueError:
                age = 0
            if age >= REVIEW_DAYS:
                db.fake_mark(r["id"], "review", note="وضعیت از پنل خوانده نشد")
                await _notify_owner(bot, f"⚠️ ممبر فیک #{r['id']} بیش از {REVIEW_DAYS} روز بی‌وضعیت مانده؛ دستی بررسی کنید.")
            continue
        ns = smm.norm(s.get("status"))
        qty = max(1, int(r["quantity"]))
        try:
            remains = int(float(s.get("remains", 0)))
        except (TypeError, ValueError):
            remains = 0
        text = None
        if ns in smm.DONE:
            if db.fake_settle(r["id"], "done", 0.0, "completed") is not None:
                text = f"✅ سفارش ممبر فیک #{r['id']} کامل تحویل شد."
        elif ns in smm.PARTIAL:
            refund = db.fake_settle(r["id"], "partial", remains / qty, f"partial remains={remains}")
            if refund is not None:
                text = f"⚠️ سفارش #{r['id']} فقط بخشی تحویل شد؛ <b>{money(refund)}🦄</b> برگشت."
        elif ns in smm.DEAD:
            refund = db.fake_settle(r["id"], "cancelled", 1.0, ns)
            if refund is not None:
                text = f"↩️ سفارش #{r['id']} توسط سرویس‌دهنده لغو شد؛ <b>{money(refund)}🦄</b> کامل برگشت."
        if text:
            try:
                await bot.send_message(r["user_id"], text)
            except Exception:
                pass


async def fake_loop(bot):
    while True:
        await asyncio.sleep(300)
        try:
            if smm.configured():
                await poll_once(bot)
        except asyncio.CancelledError:
            raise
        except Exception:
            log.exception("fake poll failed")


# ───────────────────────── مالک ─────────────────────────
def _screen():
    url = db.get_setting("smm_api_url", "")
    host = re.sub(r"^https?://", "", url).split("/")[0] if url else "—"
    key = db.get_setting("smm_api_key", "")
    pk = packs()
    text = panel("🎭 ممبر فیک (پنل SMM)",
                 f"وضعیت: <b>{onoff(db.flag('fake_enabled'))}</b> | آمادهٔ اجرا: <b>{'✅' if smm.configured() else '❌ تنظیمات ناقص'}</b>",
                 f"🔗 API: <code>{html.escape(host)}</code>", f"🔑 کلید: <b>{'✅ ثبت شده (••••' + html.escape(key[-4:]) + ')' if key else '❌'}</b>",
                 f"🆔 شمارهٔ سرویس: <b>{html.escape(db.get_setting('smm_service_id', '') or '—')}</b>",
                 "💰 قیمت‌ها: " + " | ".join(f"{n}→{money(price(n))}🦄" for n in pk),
                 hint="هر پنلی که API استاندارد v2 دارد (JustAnotherPanel و هم‌خانواده‌ها) کار می‌کند. «سرویس‌های تلگرام» ارزان‌ترین سرویس‌های عضو را با نرخ و حداقل/حداکثر نشان می‌دهد؛ "
                      "قیمت فروش را بالاتر از هزینهٔ پنل بگذار (۱۰۰۰ یونی ≈ ۱ TON طبق نرخ پیش‌فرض).")
    rows = [[b("📖 API را از کجا بگیرم؟ (راهنما + خرید)", "fk:guide", "success")],
            [b("🟢 روشن/خاموش", "fk:tog", "success" if db.flag("fake_enabled") else "danger")],
            [b("🔗 آدرس API", "fk:set:smm_api_url", "primary"), b("🔑 کلید API", "fk:set:smm_api_key", "primary")],
            [b("🆔 شمارهٔ سرویس", "fk:set:smm_service_id", "primary")]]
    rows.append([b(f"💰 قیمت {n}: {money(price(n))}", f"money:set:fk_price_{n}", "primary") for n in pk])
    rows += [[b("🔌 تست اتصال و موجودی پنل", "fk:bal", "success"), b("📋 سرویس‌های تلگرام", "fk:svc", "success")],
             [b("🔙 بازگشت", "admin:orderset", "danger")]]
    return text, kb(*rows)


@cb(r"^admin:fake$", admin=True)
async def admin_fake(c, state):
    state.clear()
    text, mk = _screen()
    await core.edit(c, text, mk)
    await c.answer()


SMM_SITE = "https://justanotherpanel.com"
SMM_API_URL = "https://justanotherpanel.com/api/v2"
GUIDE_TEXT = (
    "📖 <b>ممبر فیک از کجا و چطور؟</b>\n\n"
    "ممبر فیک را «پنل‌های SMM» می‌فروشند. تو در یکی از آن‌ها حساب می‌سازی، کمی شارژ می‌کنی و کلید API می‌گیری؛ "
    "ربات با همان کلید برای کاربرانت ممبر سفارش می‌دهد و تو با قیمت بالاتر می‌فروشی.\n\n"
    "<b>مراحل (۵ دقیقه):</b>\n"
    "1️⃣ دکمهٔ «🌐 سایت پنل» را بزن و ثبت‌نام کن.\n"
    "2️⃣ حساب را شارژ کن (با مبلغ کم شروع کن؛ روش پرداخت هر پنل فرق می‌کند).\n"
    "3️⃣ در سایت، بخش <b>Account</b> (حساب) ← <b>API</b>: کلید API را کپی کن.\n"
    "4️⃣ اینجا «⚡ آدرس API خودکار» را بزن (برای این پنل پر می‌شود) و «🔑 کلید API» را بفرست.\n"
    "5️⃣ «📋 سرویس‌های تلگرام» را بزن؛ سرویس ارزان و باکیفیت را انتخاب کن و شمارهٔ آن را در «🆔 شمارهٔ سرویس» بگذار.\n"
    "6️⃣ «🔌 تست اتصال و موجودی پنل» را بزن؛ اگر ✅ شد، «🟢 روشن» کن و قیمت فروش را بالاتر از هزینهٔ پنل بگذار.\n\n"
    "💡 هر پنل دیگری که «API v2» دارد هم کار می‌کند؛ آدرسش معمولاً <code>https://سایت-پنل/api/v2</code> است.\n"
    "⚠️ ممبر فیک ممکن است کمی کم شود؛ برای کاربر «بدون تضمین ماندگاری» بنویس و اول با تعداد کم تست کن."
)


@cb(r"^fk:guide$", admin=True)
async def fk_guide(c, state):
    state.clear()
    await core.edit(c, GUIDE_TEXT, kb([b("🌐 سایت پنل", url=SMM_SITE, style="success")],
                                      [b("⚡ آدرس API خودکار", "fk:autourl", "primary"), b("🔑 کلید API", "fk:set:smm_api_key", "primary")],
                                      [b("📋 سرویس‌های تلگرام", "fk:svc", "primary"), b("🔌 تست اتصال", "fk:bal", "primary")],
                                      [b("🔙 بازگشت", "admin:fake", "danger")]))
    await c.answer()


@cb(r"^fk:autourl$", admin=True)
async def fk_autourl(c, state):
    db.set_setting("smm_api_url", SMM_API_URL)
    await c.answer("✅ آدرس API ثبت شد؛ حالا کلید API را بفرست.", show_alert=True)
    await fk_guide(c, state)


@cb(r"^fk:tog$", admin=True)
async def fk_tog(c, state):
    db.set_setting("fake_enabled", "0" if db.flag("fake_enabled") else "1")
    await c.answer("ذخیره شد")
    await admin_fake(c, state)


_LABEL = {"smm_api_url": "آدرس API (مثل https://panel.com/api/v2)", "smm_api_key": "کلید API", "smm_service_id": "شمارهٔ سرویس (عدد)"}


@cb(r"^fk:set:(smm_api_url|smm_api_key|smm_service_id)$", admin=True)
async def fk_set(c, state):
    key = c.data.split(":")[2]
    state.clear()
    state.update_data(fk_key=key)
    state.set_state("fk_set")
    await core.edit(c, panel("✏️ " + _LABEL[key], hint="مقدار را بفرست. (پیام شما بعد از ذخیره پاک می‌شود)"), ui.back("admin:fake", "❌ انصراف"))
    await c.answer()


@on_state("fk_set", admin=True)
async def fk_set_value(m, state):
    key = state.get_data().get("fk_key")
    val = (m.text or "").strip()
    if key not in _LABEL or not val:
        return await core.ans(m, "❌ مقدار نامعتبر است.")
    if key == "smm_service_id":
        v = H.to_int(val)
        if v is None or v <= 0:
            return await core.ans(m, "❌ شمارهٔ سرویس باید عدد باشد.")
        val = str(v)
    if key == "smm_api_url":
        if not re.match(r"^(https?://)?[\w.-]+\.[a-z]{2,}(/\S*)?$", val, re.I):
            return await core.ans(m, "❌ آدرس معتبر نیست. نمونه: https://panel.com/api/v2")
        if not val.lower().startswith("http"):
            val = "https://" + val
    db.set_setting(key, val)
    db.audit(m.from_user.id, "fake_cfg", key)
    state.clear()
    try:
        await m.delete()
    except Exception:
        pass
    text, mk = _screen()
    await core.ans(m, "✅ ذخیره شد.\n\n" + text, reply_markup=mk)


@cb(r"^fk:bal$", admin=True)
async def fk_bal(c):
    if not db.get_setting("smm_api_url", "") or not db.get_setting("smm_api_key", ""):
        return await c.answer("اول آدرس و کلید API را وارد کن.", show_alert=True)
    await c.answer("⏳ در حال تست…")
    ok, info = await smm.balance()
    await core.reply(c, ("✅ اتصال برقرار است. موجودی پنل: <b>%s</b>" % html.escape(info)) if ok else ("❌ اتصال ناموفق: <code>%s</code>" % html.escape(str(info))),
                     reply_markup=ui.back("admin:fake", "🔙 بازگشت"))


@cb(r"^fk:svc$", admin=True)
async def fk_svc(c):
    if not db.get_setting("smm_api_url", "") or not db.get_setting("smm_api_key", ""):
        return await c.answer("اول آدرس و کلید API را وارد کن.", show_alert=True)
    await c.answer("⏳ در حال خواندن فهرست…")
    ok, res = await smm.telegram_member_services()
    if not ok:
        return await core.reply(c, "❌ " + html.escape(str(res)), reply_markup=ui.back("admin:fake", "🔙 بازگشت"))
    if not res:
        return await core.reply(c, "سرویس عضو تلگرام پیدا نشد؛ فهرست سرویس‌ها را در خود پنل ببین.", reply_markup=ui.back("admin:fake", "🔙 بازگشت"))
    lines = [f"<b>{html.escape(str(s.get('service')))}</b> — {html.escape(str(s.get('name', ''))[:60])}\n   نرخ هر ۱۰۰۰: {html.escape(str(s.get('rate')))} | min {s.get('min')} · max {s.get('max')}"
             + (" · ♻️ refill" if s.get("refill") else "") for s in res]
    await core.reply(c, panel("📋 سرویس‌های عضو تلگرام (ارزان‌ترین اول)", *lines,
                              hint="دنبال سرویسی با «refill» و «no drop» بگرد؛ ارزان‌ترین معمولاً بیشترین ریزش را دارد. شمارهٔ انتخابی را در «🆔 شمارهٔ سرویس» بگذار."),
                     reply_markup=ui.back("admin:fake", "🔙 بازگشت"))
