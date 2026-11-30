"""بخش کاربران Member Getter 13 (PTB): شروع، کسب درآمد، ثبت آگهی، کیف پول، دعوت، ری‌اکشن و استارز."""
import asyncio
import functools
import html
import logging
import math
import os
import random
import uuid

from telegram import ReplyKeyboardRemove

import member13_core as core
import member13_db as db
import member13_levels as LV
import member13_ui as ui
from member13_config import settings
from member13_core import reaction_target
from member13_router import cb, on_state, fallback_text
from member13_ui import b, kb, money, panel

log = logging.getLogger("member13")

PER_PAGE = 5
_DIG = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩٫٬", "01234567890123456789.,")



def num(text):
    return (text or "").translate(_DIG).strip()


def to_float(text):
    try:
        v = float(num(text))
    except ValueError:
        return None
    return v if math.isfinite(v) else None


def to_int(text):
    v = to_float(text)
    return int(v) if v is not None and v == int(v) else None


async def home_screen(bot, uid):
    u = db.user(uid)
    return ui.home_text(u, db.user_summary(uid)), ui.main_menu(core.is_admin(uid))


# ───────────────────────── شرایط ورود (گیت) ─────────────────────────
async def require_gate(c, bot):
    """اگر شرایط کامل نیست، پیام راهنما می‌فرستد و False برمی‌گرداند."""
    if not db.user(c.from_user.id):
        db.upsert_user(c.from_user)
    miss = await core.missing_gates(bot, c.from_user.id)
    if not miss:
        return True
    text, markup = await core.gate_prompt(bot, c.from_user.id, miss)
    await core.reply(c, text, reply_markup=markup)
    await c.answer()
    return False


@cb(r"^gate:check$")
async def gate_check(c, bot):
    miss = await core.missing_gates(bot, c.from_user.id)
    if miss:
        return await c.answer("هنوز همهٔ شرایط کامل نشده است.", show_alert=True)
    await core.settle_referral(bot, c.from_user.id)
    text, markup = await home_screen(bot, c.from_user.id)
    await core.edit(c, text, markup)
    await c.answer("✅ حساب شما فعال شد")


def _cap_challenge():
    """کپچای دکمه‌ای: بدون تایپ (مشکل ارقام فارسی/عربی ندارد) و پاسخ درست جایش تصادفی است."""
    a, d = random.randint(2, 9), random.randint(2, 9)
    ans = a + d
    opts = {ans}
    while len(opts) < 4:
        opts.add(max(1, ans + random.choice((-3, -2, -1, 1, 2, 3))))
    opts = list(opts)
    random.shuffle(opts)
    return a, d, ans, opts


async def _cap_show(c, state, wrong=False, tries=0):
    a, d, ans, opts = _cap_challenge()
    state.set_state("captcha")
    state.update_data(ans=ans, tries=tries)
    head = "❌ اشتباه بود؛ سؤال جدید:" if wrong else "🧩 برای ادامه این سؤال ساده را حل کن:"
    rows = [[b(str(o), f"cap:{o}", "primary") for o in opts]]
    await core.reply(c, f"{head}\n\nحاصل <b>{a} + {d}</b> چند می‌شود؟", reply_markup=kb(*rows))


@cb(r"^gate:captcha$")
async def gate_captcha(c, state):
    await _cap_show(c, state)
    await c.answer()


@cb(r"^cap:")
async def captcha_pick(c, state, bot):
    d = state.get_data()
    if d.get("ans") is None:
        await c.answer("این سؤال منقضی شده؛ دوباره بزن.", show_alert=True)
        return await _cap_show(c, state)
    try:
        val = int(c.data.split(":", 1)[1])
    except ValueError:
        return await c.answer()
    if val != d["ans"]:
        await c.answer("❌ اشتباه")
        return await _cap_show(c, state, wrong=True, tries=int(d.get("tries", 0)) + 1)
    state.clear()
    db.mark_verified(c.from_user.id, "captcha_verified")
    await core.settle_referral(bot, c.from_user.id)
    await c.answer("✅ تأیید شد")
    try:
        await c.message.delete()
    except Exception:
        pass
    miss = await core.missing_gates(bot, c.from_user.id)
    if miss:
        text, markup = await core.gate_prompt(bot, c.from_user.id, miss)
        return await core.reply(c, text, reply_markup=markup)
    text, markup = await home_screen(bot, c.from_user.id)
    await core.reply(c, text, reply_markup=markup)


@on_state("captcha")
async def captcha_answer(m, state, bot):
    await core.ans(m, "🧩 یکی از دکمه‌های جواب را بزن (تایپ لازم نیست).")


async def after_gate_step(m, bot):
    miss = await core.missing_gates(bot, m.from_user.id)
    if miss:
        text, markup = await core.gate_prompt(bot, m.from_user.id, miss)
        return await core.ans(m, text, reply_markup=markup)
    text, markup = await home_screen(bot, m.from_user.id)
    await core.ans(m, text, reply_markup=markup)


@cb(r"^gate:phone$")
async def gate_phone(c):
    await core.reply(c, "📱 برای تأیید شماره، دکمهٔ زیر را بزنید.", reply_markup=core.contact_keyboard())
    await c.answer()


async def got_contact(m, bot):
    if m.contact.user_id != m.from_user.id:
        return await core.ans(m, "❌ فقط شمارهٔ خودتان را با دکمه بفرستید.")
    db.mark_verified(m.from_user.id, "phone_verified")
    await core.settle_referral(bot, m.from_user.id)
    await core.ans(m, "✅ شماره تأیید شد.", reply_markup=ReplyKeyboardRemove())
    await after_gate_step(m, bot)


@cb(r"^gate:miniapp$")
async def gate_miniapp(c, bot):
    """دکمهٔ «باز کردم»: باز شدن لینک قابل تشخیص نیست؛ همین‌که کاربر برگردد و بزند، این مرحله رد شده حساب می‌شود."""
    if not db.user(c.from_user.id):
        db.upsert_user(c.from_user)
    if not core.miniapp_pass_ok(c.from_user.id):
        return await c.answer("اول دکمهٔ «باز کردن مینی‌اپ» را بزنید، بعد برگردید و «باز کردم» را بزنید.", show_alert=True)
    db.mark_verified(c.from_user.id, "gate_verified")
    await core.settle_referral(bot, c.from_user.id)
    miss = await core.missing_gates(bot, c.from_user.id)
    if miss:
        text, markup = await core.gate_prompt(bot, c.from_user.id, miss)
        await core.edit(c, text, markup)
        return await c.answer("✅ مینی‌اپ ثبت شد")
    text, markup = await home_screen(bot, c.from_user.id)
    await core.edit(c, text, markup)
    await c.answer("✅ حساب شما فعال شد")


# ───────────────────────── شروع و منوی اصلی ─────────────────────────
async def start(m, bot, state):
    state.clear()
    parts = (m.text or "").split(maxsplit=1)
    arg = parts[1].strip() if len(parts) > 1 else ""
    ref = None
    if arg.startswith("ref_") and arg[4:].isdigit():
        ref = int(arg[4:])
    new = db.upsert_user(m.from_user, ref)
    if new:
        reward = db.get_float("first_login_reward", 0)
        if reward > 0:
            db.add_balance(m.from_user.id, reward, "first_login")
        gift = f"🎁 هدیهٔ ورود: <b>+{money(reward)}🦄</b>\n" if reward > 0 else ""
        try:
            await core.send_fx(bot, m.chat_id, f"🎉 <b>خوش اومدی به ممبرگیر!</b>\n{gift}با <b>یونی</b> کانالت را رشد بده؛ یونی هم رایگان می‌گیری. بزن بریم 👇")
        except Exception:
            pass
    miss = await core.missing_gates(bot, m.from_user.id)
    if miss:
        text, markup = await core.gate_prompt(bot, m.from_user.id, miss)
        return await core.ans(m, text, reply_markup=markup)
    await core.settle_referral(bot, m.from_user.id)

    if arg.startswith("rep_") and arg[4:].isdigit():
        state.set_state("report")
        state.update_data(oid=int(arg[4:]))
        return await core.ans(m, panel("🚩 گزارش آگهی", f"آگهی <b>#{arg[4:]}</b>", hint="دلیل گزارش را بنویسید:"),
                              reply_markup=ui.back("home", "❌ انصراف"))
    if (arg.startswith("sad_") or arg.startswith("ad_")) and arg.split("_", 1)[1].isdigit():
        url = db.get_setting("receipt_channel_url", "")
        return await core.ans(m, panel("✅ شرایط ورود کامل شد", "حالا به کانال آگهی‌ها برگردید و دکمهٔ همان آگهی را بزنید."),
                              reply_markup=kb(*([[b("📣 کانال آگهی‌ها", url=url, style="primary")]] if url else []), [b("🏠 منو", "home", "danger")]))
    text, markup = await home_screen(bot, m.from_user.id)
    await core.ans(m, text, reply_markup=markup)


async def cmd_panel(m, bot, state):
    state.clear()
    if not db.user(m.from_user.id):
        db.upsert_user(m.from_user)
    text, markup = await home_screen(bot, m.from_user.id)
    await core.ans(m, text, reply_markup=markup)


@cb(r"^home$")
async def home(c, bot, state):
    state.clear()
    if not db.user(c.from_user.id):
        db.upsert_user(c.from_user)
    text, markup = await home_screen(bot, c.from_user.id)
    await core.edit(c, text, markup)
    await c.answer()


@cb(r"^noop$")
async def noop(c):
    await c.answer()


@cb(r"^support$")
async def support(c):
    sup = settings.SUPPORT_USERNAME
    if sup and not sup.startswith("@") and not sup.startswith("http"):
        sup = "@" + sup
    url = ui.support_url()
    text = panel("🆘 پشتیبانی", f"برای ارتباط با پشتیبانی روی دکمهٔ زیر بزنید." if url else "پشتیبانی هنوز تنظیم نشده است. با مالک ربات در ارتباط باشید.")
    await core.edit(c, text, kb(*([[b("🆘 ارتباط با پشتیبانی", url=url, style="success")]] if url else []), [b("🔙 بازگشت", "home", "danger")]))
    await c.answer()


# ───────────────────────── ممبرگیری رایگان (هاب) ─────────────────────────
async def render_free_hub(c, notice=None):
    uid = c.from_user.id
    open_total, star_total = 0, 0
    stars_on = db.flag("stars_enabled")
    u = db.user(uid)
    await core.edit(c, ui.free_hub_text(u, db.user_summary(uid), open_total, db.get_float("referral_reward", 1),
                                        star_ads=star_total, premium_bonus=db.get_float("referral_premium_bonus", 0),
                                        level_pct=db.level_pct_effective(int(u["level"] or 1)), stars_on=stars_on,
                                        daily_on=db.flag("daily_reward_enabled"), notice=notice,
                                        trait_hint=db.ref_rules_hint()),
                    ui.free_hub_kb(db.get_setting("receipt_channel_url", ""), stars_on, daily_done=db.daily_claimed_today(uid)))


@cb(r"^free:menu$")
async def free_menu(c, state):
    state.clear()
    if not db.user(c.from_user.id):
        db.upsert_user(c.from_user)
    await render_free_hub(c)
    await c.answer()


# ───────────────────────── دارایی‌ها (کیف پول) ─────────────────────────
KIND_LABEL = {
    "member_earning": "🟢 عضویت در آگهی", "referral": "👥 پاداش دعوت", "first_login": "🎁 هدیه ورود",
    "order_hold": "🛒 ثبت آگهی", "tax_burn": "🏛 مالیات (سوخت)", "fake_hold": "🎭 سفارش ممبر فیک", "fake_refund": "↩️ بازگشت وجه ممبر فیک", "order_refund": "↩️ بازگشت وجه آگهی", "admin_add": "➕ شارژ مدیر",
    "admin_sub": "➖ کسر مدیر", "transfer_out": "📤 انتقال به کاربر", "transfer_in": "📥 دریافت انتقال",
    "ton_topup": "🦄 شارژ با TON", "daily_reward": "🎁 جایزهٔ روزانه", "daily_auto_reward": "🎁 جایزهٔ روزانه (خودکار)",
    "referral_premium": "⭐ بونوس دعوت پرمیوم", "referral_traits": "🖼 پاداش ویژه (گیفت/لول دوست)", "level_gift": "🏅 هدیهٔ سطح", "level_bonus": "✨ بونوس سطح",
    "star_earning": "⭐ دونیت استارز", "star_ad_hold": "⭐ ثبت آگهی استارز", "star_ad_refund": "↩️ بازگشت وجه آگهی استارز",
    "star_ad_burn": "🔥 سوخت آگهی استارز", "order_burn": "🔥 سوخت آگهی",
    "reaction_order_hold": "👍 سفارش ری‌اکشن", "reaction_order_refund": "↩️ بازگشت وجه ری‌اکشن",
}


def wallet_kb():
    return kb([b("➕ افزایش دارایی", "wallet:inc", "success"), b("➖ مصرف دارایی", "wallet:use", "primary")],
              [b("🔙 بازگشت", "acct", "danger")])


@cb(r"^daily:claim$")
async def daily_reward_claim(c, bot):
    """دکمهٔ جایزهٔ روزانه مستقیم جایزه می‌دهد؛ همان صفحهٔ «یونی رایگان» به‌روز می‌شود و دکمهٔ اضافه‌ای نمی‌آید."""
    if not db.user(c.from_user.id):
        db.upsert_user(c.from_user)
    if not db.flag("daily_reward_enabled"):
        return await c.answer("جایزهٔ روزانه فعلاً غیرفعال است.", show_alert=True)
    result = db.claim_daily_reward(c.from_user.id)
    if result["status"] == "claimed":
        return await c.answer("امروز جایزه‌ات را گرفته‌ای؛ فردا دوباره بیا. 🎁", show_alert=True)
    if result["status"] == "disabled":
        return await c.answer("جایزهٔ روزانه فعلاً غیرفعال است.", show_alert=True)
    if result["status"] != "ok":
        return await c.answer("حساب پیدا نشد؛ یک بار /start بزن.", show_alert=True)
    total = result["amount"] + float(result.get("bonus", 0) or 0)
    note = f"🎉 جایزهٔ امروز: <b>+{money(total)}🦄</b> به موجودی‌ات اضافه شد."
    await render_free_hub(c, notice=note)
    await c.answer(f"🎉 +{money(total)}🦄 اضافه شد", show_alert=False)
    await core.announce_level(bot, c.from_user.id)


@cb(r"^wallet$")
async def wallet(c, state):
    state.clear()
    if not db.user(c.from_user.id):
        db.upsert_user(c.from_user)
    u = db.user(c.from_user.id)
    s = db.user_summary(c.from_user.id)
    tx = db.transactions(c.from_user.id, 8)
    lines = [f"🦄 موجودی: <b>{money(u['balance'])}🦄</b>",
             f"📈 درآمد کل: <b>{money(s['earned'])}🦄</b>", "", "<b>آخرین تراکنش‌ها</b>"]
    if tx:
        for t in tx:
            sign = "+" if t["amount"] >= 0 else "−"
            lines.append(f"{KIND_LABEL.get(t['kind'], t['kind'])}: <b>{sign}{money(abs(t['amount']))}🦄</b>  <code>{t['created_at'][5:10]}</code>")
    else:
        lines.append("هنوز تراکنشی ندارید.")
    await core.edit(c, panel("💰 دارایی‌ها", *lines, hint="➕ افزایش دارایی: شارژ با TON، یونی رایگان، دریافت انتقال\n"
                                                           "➖ مصرف دارایی: ثبت سفارش و انتقال به دوستان\n"
                                                           "🦄 یونی قابل برداشت نیست."), wallet_kb())
    await c.answer()


@cb(r"^wallet:inc$")
async def wallet_inc(c, state):
    """افزایش دارایی: شارژ با TON، یونی رایگان، دریافت انتقال."""
    import member13_ton
    state.clear()
    if not db.user(c.from_user.id):
        db.upsert_user(c.from_user)
    lines = []
    rows = []
    if member13_ton.enabled():
        lines.append(f"🦄 <b>شارژ با TON</b> — هر 1 TON = <b>{money(db.get_float('ton_rate', 1000))}🦄</b> (با ممو اختصاصی شما)")
        rows.append([b("🦄 شارژ با TON", "ton:info", "success")])
    lines.append("🎁 <b>یونی رایگان</b> — جایزهٔ روزانه، دعوت دوستان، عضویت در آگهی‌ها" + (" و دونیت استارز" if db.flag("stars_enabled") else ""))
    rows.append([b("🎁 کسب یونی رایگان", "free:menu", "success")])
    if db.flag("transfer_enabled"):
        lines.append(f"📥 <b>دریافت انتقال</b> — دوستانتان می‌توانند با آیدی عددی شما انتقال بدهند: <code>{c.from_user.id}</code>")
    rows.append([b("🔙 بازگشت", "wallet", "danger")])
    await core.edit(c, panel("➕ افزایش دارایی", *lines), kb(*rows))
    await c.answer()


@cb(r"^wallet:use$")
async def wallet_use(c, state):
    """مصرف دارایی: ثبت سفارش و انتقال."""
    state.clear()
    if not db.user(c.from_user.id):
        db.upsert_user(c.from_user)
    u = db.user(c.from_user.id)
    lines = [f"🦄 موجودی شما: <b>{money(u['balance'])}🦄</b>", "",
             "🛒 <b>ثبت سفارش</b> — ممبر یا ری‌اکشن برای کانال/پست شما"]
    rows = [[b("🛒 ثبت سفارش", "order:new", "success")]]
    if db.flag("transfer_enabled"):
        lines.append(f"🔄 <b>انتقال به کاربر</b> — کارمزد {money(db.get_float('transfer_fee_pct', 10))}٪")
        rows.append([b("🔄 انتقال به کاربر", "xfer:new", "primary")])
    rows.append([b("🔙 بازگشت", "wallet", "danger")])
    await core.edit(c, panel("➖ مصرف دارایی", *lines), kb(*rows))
    await c.answer()


# ───────────────────────── انتقال موجودی بین کاربران ─────────────────────────
@cb(r"^xfer:new$")
async def xfer_new(c, bot, state):
    state.clear()
    if not db.flag("transfer_enabled"):
        return await c.answer("انتقال موجودی غیرفعال است.", show_alert=True)
    if not await require_gate(c, bot):
        return
    fee, mn = db.get_float("transfer_fee_pct", 10), db.get_float("transfer_min", 1)
    u = db.user(c.from_user.id)
    if u["balance"] + 1e-9 < mn:
        return await c.answer(f"برای انتقال حداقل {money(mn)}🦄 موجودی لازم است.", show_alert=True)
    state.set_state("xfer_to")
    await core.edit(c, panel("🔄 انتقال موجودی", f"🦄 موجودی شما: <b>{money(u['balance'])}🦄</b>",
                             f"💸 کارمزد: <b>{money(fee)}٪</b> (از مبلغ، به‌صورت خودکار کم می‌شود)",
                             hint="آیدی عددی یا @username گیرنده را بفرستید (گیرنده باید ربات را استارت کرده باشد):"),
                    ui.back("acct", "❌ انصراف"))
    await c.answer()


@on_state("xfer_to")
async def xfer_to(m, state):
    r = db.find_user(m.text or "")
    if not r:
        return await core.ans(m, "❌ این کاربر در ربات پیدا نشد. باید قبلاً ربات را استارت کرده باشد.")
    if r["id"] == m.from_user.id:
        return await core.ans(m, "❌ نمی‌توانید به خودتان انتقال دهید.")
    if r["banned"]:
        return await core.ans(m, "❌ این کاربر قابل دریافت نیست.")
    state.update_data(to=r["id"], to_name=r["first_name"] or r["username"] or str(r["id"]))
    state.set_state("xfer_amount")
    u = db.user(m.from_user.id)
    await core.ans(m, panel("🦄 مبلغ انتقال", f"گیرنده: <b>{html.escape(r['first_name'] or str(r['id']))}</b>",
                         f"🦄 موجودی شما: <b>{money(u['balance'])}🦄</b> | حداقل: <b>{money(db.get_float('transfer_min', 1))}🦄</b>",
                         hint="مبلغ را (به 🦄) بفرستید:"), reply_markup=ui.back("acct", "❌ انصراف"))


@on_state("xfer_amount")
async def xfer_amount(m, state):
    a = to_float(m.text)
    mn, fee = db.get_float("transfer_min", 1), db.get_float("transfer_fee_pct", 10)
    u = db.user(m.from_user.id)
    if a is None or a <= 0:
        return await core.ans(m, "❌ مبلغ نامعتبر است. فقط عدد بفرستید.")
    if a + 1e-9 < mn:
        return await core.ans(m, f"❌ کمتر از حداقل انتقال ({money(mn)}🦄) است.")
    if a > u["balance"] + 1e-9:
        return await core.ans(m, "❌ موجودی کافی نیست.")
    d = state.get_data()
    f = round(a * fee / 100, 6)
    state.update_data(amount=a)
    await core.ans(m, panel("🧾 تأیید انتقال", f"گیرنده: <b>{html.escape(str(d['to_name']))}</b> (<code>{d['to']}</code>)",
                         f"📤 از موجودی شما کم می‌شود: <b>{money(a)}🦄</b>", f"💸 کارمزد ({money(fee)}٪): <b>{money(f)}🦄</b>",
                         f"📥 به گیرنده می‌رسد: <b>{money(a - f)}🦄</b>", hint="تأیید می‌کنید؟"),
                   reply_markup=kb([b("🟢 تأیید انتقال", "xfer:ok", "success"), b("🔴 لغو", "acct", "danger")]))


@cb(r"^xfer:ok$")
async def xfer_ok(c, bot, state):
    d = state.get_data()
    if not d.get("to") or not d.get("amount"):
        return await c.answer("جلسه منقضی شده؛ از اول شروع کنید.", show_alert=True)
    state.clear()
    if not db.flag("transfer_enabled"):
        return await c.answer("انتقال موجودی غیرفعال است.", show_alert=True)
    r = db.transfer(c.from_user.id, d["to"], d["amount"], db.get_float("transfer_fee_pct", 10))
    if not r["ok"]:
        msg = {"balance": "❌ موجودی کافی نیست.", "no_user": "❌ گیرنده پیدا نشد.", "banned": "❌ این کاربر قابل دریافت نیست.",
               "self": "❌ نمی‌توانید به خودتان انتقال دهید."}.get(r["code"], "❌ خطا")
        return await c.answer(msg, show_alert=True)
    db.audit(c.from_user.id, "transfer", f"{c.from_user.id}->{d['to']} {r['sent']} fee={r['fee']}")
    await core.edit(c, panel("✅ انتقال انجام شد", f"📤 {money(r['sent'])}🦄 از حساب شما کم شد", f"📥 {money(r['received'])}🦄 به گیرنده رسید (کارمزد {money(r['fee'])}🦄)"),
                    kb([b("👤 حساب من", "acct", "primary")], [b("🏠 منو", "home", "danger")]))
    await c.answer("✅ انجام شد")
    try:
        await bot.send_message(d["to"], panel("📥 دریافت انتقال", f"<b>{money(r['received'])}🦄</b> از طرف کاربر "
                                              f"{core.mention(c.from_user.id, c.from_user.first_name or c.from_user.username or '')} "
                                              f"(<code>{c.from_user.id}</code>) به موجودی شما اضافه شد."),
                               reply_markup=ui.back("home", "🏠 منو"))
    except Exception:
        pass


# ───────────────────────── خرید یونی ─────────────────────────
@cb(r"^buy:dia$")
async def buy_diamonds(c, bot, state):
    """مستقیم آدرس ولت + ممو اختصاصی؛ اگر شارژ TON خاموش بود همان صفحهٔ دارایی."""
    import member13_ton
    state.clear()
    if member13_ton.enabled() and db.get_setting("ton_address").strip():
        return await ton_info(c, bot)
    await c.answer("خرید یونی فعلاً فعال نیست؛ از «یونی رایگان» استفاده کنید.", show_alert=True)


@cb(r"^dep:hist$")
async def dep_hist(c):
    kinds = ("ton_topup", "admin_add", "transfer_in")
    rows = [t for t in db.transactions(c.from_user.id, 200) if t["kind"] in kinds][:15]
    lines = [f"{KIND_LABEL.get(t['kind'], t['kind'])}: <b>+{money(abs(t['amount']))}🦄</b>  <code>{str(t['created_at'])[:16].replace('T', ' ')}</code>"
             for t in rows] or ["هنوز واریزی ثبت نشده."]
    await core.edit(c, panel("📜 تراکنش‌های واریز", *lines, hint="واریز TON بعد از تأیید شبکه (۱ تا ۲ دقیقه) خودکار ثبت می‌شود."),
                    kb([b("🦄 خرید یونی", "buy:dia", "success")], [b("🔙 بازگشت", "acct", "danger")]))
    await c.answer()


# ───────────────────────── شارژ با TON ─────────────────────────
@cb(r"^ton:info$")
async def ton_info(c, bot):
    import member13_ton
    if not member13_ton.enabled():
        return await c.answer("شارژ با TON فعلاً غیرفعال است.", show_alert=True)
    if not await require_gate(c, bot):
        return
    rate, mn = db.get_float("ton_rate", 1000), db.get_float("ton_min", 0.01)
    addr = db.get_setting("ton_address").strip()
    if not db.user(c.from_user.id):
        db.upsert_user(c.from_user)
    memo = member13_ton.memo_for(c.from_user.id)
    text = panel("🦄 شارژ با TON",
                 f"💱 نرخ: هر <b>1 TON = {money(rate)}🦄</b>",
                 f"📉 حداقل واریز: <b>{money(mn)} TON</b> (سقف ندارد؛ هر مقدار حساب می‌شود)", "",
                 "۱) آدرس مقصد:", f"<code>{html.escape(addr)}</code>", "",
                 "۲) در قسمت کامنت (Comment/Memo) دقیقاً این <b>ممو اختصاصیِ شما در این ربات</b> را بنویسید:", f"<code>{memo}</code>",
                 hint="⚠️ فقط با همین ممو واریز شناسایی می‌شود (آیدی عددی کار نمی‌کند). ممو مخصوص شما و همین ربات است؛ "
                      "برای ربات دیگر از ممو همان ربات استفاده کنید.\n"
                      "بعد از واریز (۱ تا ۲ دقیقه) موجودی خودکار اضافه می‌شود؛ یا «🔄 بررسی پرداخت» را بزنید.")
    await core.edit(c, text, kb([b("✅ واریز کردم", "ton:check", "success"), b("📜 تراکنش‌های واریز", "dep:hist", "primary")],
                                [b("🔙 بازگشت", "acct", "danger")]))
    await c.answer()


@cb(r"^ton:check$")
async def ton_check(c, bot):
    import member13_ton
    if not member13_ton.enabled():
        return await c.answer("شارژ با TON غیرفعال است.", show_alert=True)
    if not db.user(c.from_user.id):
        db.upsert_user(c.from_user)
    before = db.user(c.from_user.id)["balance"]
    try:
        r = await member13_ton.check_now(bot, c.from_user.id)
    except Exception as e:
        log.warning("ton check failed: %s", e)
        return await c.answer("⚠️ اتصال به شبکهٔ TON موقتاً برقرار نشد؛ چند ثانیه بعد دوباره بزنید.\n(اگر تکرار شد به مالک خبر بدهید)", show_alert=True)
    if r is None:
        return await c.answer("چند ثانیه صبر کنید و دوباره بزنید.")
    after = db.user(c.from_user.id)["balance"]
    if after > before + 1e-9:
        return await c.answer(f"✅ {money(after - before)}🦄 به موجودی شما اضافه شد", show_alert=True)
    await c.answer("هنوز واریزی با ممو اختصاصی شما دیده نشده.\nمطمئن شوید آدرس و ممو درست است؛ بعد از تأیید شبکه (۱ تا ۲ دقیقه) دوباره بزنید.", show_alert=True)


# ───────────────────────── دعوت دوستان ─────────────────────────
@cb(r"^ref:menu$")
async def ref_menu(c, bot, state):
    state.clear()
    if not db.user(c.from_user.id):
        db.upsert_user(c.from_user)
    s = db.user_summary(c.from_user.id)
    link = f"https://t.me/{await core.bot_username(bot)}?start=ref_{c.from_user.id}"
    pb = db.get_float("referral_premium_bonus", 0)
    text = panel("👥 دعوت دوستان",
                 f"🎁 پاداش هر دوست فعال: <b>{money(db.get_float('referral_reward', 1))}🦄</b>",
                 f"⭐ پاداش اضافهٔ دعوتِ کاربر پرمیوم تلگرام: <b>+{money(pb)}🦄</b>" if pb > 0 else None,
                 f"✅ دوستان فعال: <b>{s['refs']}</b> از <b>{s['refs_all']}</b> دعوت‌شده" + (f" (⭐ پرمیوم: {s['refs_premium']})" if s.get("refs_premium") else ""),
                 *(["", "<b>🎁 پاداش ویژهٔ دوستان دارای گیفت یا لول تلگرامی</b>", db.ref_rules_text()] if (db.flag("ref_traits_enabled") and db.ref_rules()) else []),
                 "", "🔗 لینک اختصاصی شما:", f"<code>{link}</code>",
                 hint="🖼 «دریافت بنر» یک پیام آمادهٔ تبلیغاتی با لینک اختصاصی تو می‌دهد؛ فوروارد کن برای دوستان و گروه‌هایت.\nوقتی دوستت شرایط ورود را کامل کند، پاداش خودکار به موجودی‌ات اضافه می‌شود.")
    await core.edit(c, text, kb([b("🖼 دریافت بنر", "ref:banner", "success"), b("👥 دوستان من", "fr:list:0", "primary")],
                                 [b("🔙 بازگشت", "free:menu", "danger")]))
    await c.answer()


@cb(r"^claim:")
async def claim(c, bot):
    """دریافت پاداش. از کانال رسیدها و از داخل ربات کار می‌کند؛ نتیجه فقط روی صفحهٔ خود کاربر نشان داده می‌شود."""
    oid = int(c.data.split(":")[1])
    uid = c.from_user.id
    o = db.get_order(oid)
    if not o:
        return await c.answer("آگهی پیدا نشد.", show_alert=True)
    deep = f"https://t.me/{await core.bot_username(bot)}?start=ad_{oid}"
    if not db.user(uid):
        db.upsert_user(c.from_user)
    if await core.missing_gates(bot, uid):
        return await c.answer(url=deep)  # کاربر را برای تکمیل شرایط به ربات می‌برد
    if o["status"] != "open":
        return await c.answer("⛔ این آگهی بسته شده است.", show_alert=True)
    if o["buyer_id"] == uid:
        return await c.answer("این آگهی خودتان است.", show_alert=True)
    if db.worker_claimed(oid, uid):
        return await c.answer("✅ پاداش این آگهی را قبلاً گرفته‌اید.", show_alert=True)

    j = await core.is_joined(bot, o["target_chat_id"], uid)
    if j is None:
        return await c.answer("⚠️ فعلاً امکان بررسی عضویت نیست؛ کمی بعد دوباره تلاش کنید.", show_alert=True)
    if not j:
        return await c.answer("❌ هنوز عضو نشده‌اید.\nاول دکمهٔ «عضویت» را بزنید و جوین شوید، بعد «دریافت پاداش».", show_alert=True)

    r = db.claim_order(oid, uid, strict=db.flag("strict_join"))
    code = r["code"]
    if code == "not_via_link":
        return await c.answer("⏳ عضویت شما از طریق لینک این آگهی ثبت نشده.\nاگر همین حالا جوین شدید چند ثانیه بعد دوباره بزنید. "
                              "اگر از قبل عضو بوده‌اید پاداشی تعلق نمی‌گیرد.", show_alert=True)
    if code == "closed":
        return await c.answer("⛔ ظرفیت این آگهی تکمیل شد.", show_alert=True)
    if code == "already":
        return await c.answer("✅ پاداش این آگهی را قبلاً گرفته‌اید.", show_alert=True)
    if code != "ok":
        return await c.answer("خطا در ثبت؛ دوباره تلاش کنید.", show_alert=True)

    o2 = r["order"]
    bonus_txt = f"\n✨ بونوس سطح: +{money(r['bonus'])}🦄" if r.get("bonus", 0) > 0 else ""
    msg = (f"✅ عضویت تأیید شد\n🦄 {money(r['reward'])}🦄 به موجودی شما اضافه شد{bonus_txt}\n"
           f"💳 موجودی: {money(r['balance'])}🦄\n📊 آگهی #{oid}: {ui.filled(o2)}/{o2['quantity']}")
    await c.answer(msg, show_alert=True)
    try:
        await bot.send_message(uid, panel("✅ پاداش دریافت شد", f"🦄 <b>+{money(r['reward'])}🦄</b> برای عضویت در «{html.escape(o2['target_title'])}»",
                                          f"💳 موجودی شما: <b>{money(r['balance'])}🦄</b>"), reply_markup=ui.back("home", "🏠 منو"))
    except Exception:
        pass
    if r["done"]:
        await core.finish_order(bot, oid)
    else:
        core.schedule_card(bot, oid)
    await core.announce_level(bot, uid)


# ───────────────────────── گزارش ─────────────────────────
@cb(r"^ad:report:")
async def ad_report(c, state):
    oid = int(c.data.split(":")[2])
    state.set_state("report")
    state.update_data(oid=oid)
    await core.reply(c, panel("🚩 گزارش آگهی", f"آگهی <b>#{oid}</b>", hint="دلیل گزارش را بنویسید:"), reply_markup=ui.back("home", "❌ انصراف"))
    await c.answer()


@on_state("report")
async def report_text(m, bot, state):
    """گزارش ذخیره نمی‌شود؛ فقط یک پنل پیگیری به پیوی مالک می‌رود."""
    d = state.get_data()
    o = db.get_order(d.get("oid", 0))
    state.clear()
    if o and m.text:
        try:
            await bot.send_message(settings.OWNER_ID, f"🚩 گزارش روی آگهی <b>#{o['id']}</b> از <code>{m.from_user.id}</code>:\n{html.escape(m.text[:300])}",
                                   reply_markup=kb([b(f"👁 آگهی #{o['id']}", f"order:view:{o['id']}", "primary")],
                                                   [b("🚫 بلاک چت", f"admin:blockchat:{o['id']}", "danger")]))
        except Exception:
            pass
    await core.ans(m, "🚩 گزارش برای مدیریت ارسال شد. ممنون.", reply_markup=ui.back("home", "🏠 منو"))


# ───────────────────────── ثبت آگهی ─────────────────────────
@cb(r"^order:new$")
async def order_new(c, bot, state):
    """«ثبت سفارش»: ممبر، دونیت استارز و (اگر اکانت‌های سلف وصل باشند) ری‌اکشن معمولی و پرمیوم."""
    state.clear()
    if not await require_gate(c, bot):
        return
    rx_on = reactions_enabled()
    counts = None
    if rx_on:
        _, counts, _ = await _reaction_bridge_ready()
    stars_on = db.flag("stars_enabled")
    await core.edit(c, order_type_text(counts, rx_on, stars_on), order_type_kb(rx_on, stars_on))
    await c.answer()


@cb(r"^order:member$")
async def order_member(c, bot, state):
    state.clear()
    await _member_order_start(c, bot, state)


async def _member_order_start(c, bot, state):
    if not await require_gate(c, bot):
        return
    state.set_state("order_target")
    uname = await core.bot_username(bot)
    await core.edit(c, ui.ORDER_START, ui.add_bot_kb(uname, [[b("🔙 بازگشت", "home", "danger")]]))
    await c.answer()


async def proceed_target(bot, reply, state, uid, info):
    """بعد از مشخص شدن مقصد: ادمین بودن کاربر و ربات را چک می‌کند و به مرحلهٔ تعداد می‌رود."""
    state.update_data(target=info)
    if db.is_chat_blocked(info["id"]):
        await reply("🚫 این کانال/گروه توسط مدیریت مسدود شده و امکان ثبت آگهی برایش وجود ندارد.", reply_markup=ui.back("home"))
        return False
    if not await core.user_is_chat_admin(bot, info["id"], uid):
        await reply("❌ شما ادمین «%s» نیستید؛ فقط صاحب/ادمین کانال یا گروه می‌تواند برایش آگهی ثبت کند." % html.escape(info["title"]),
                    reply_markup=ui.back("home"))
        return False
    ok, why = await core.bot_admin_state(bot, info["id"])
    if not ok:
        await reply(ui.need_admin_text(info["title"], why),
                    reply_markup=ui.add_bot_kb(await core.bot_username(bot), [[b("🔄 بررسی مجدد", "order:recheck", "success")], [b("❌ انصراف", "home", "danger")]]))
        return False
    state.set_state("order_qty")
    u = db.user(uid)
    await reply(panel("🔢 تعداد ممبر", f"🎯 مقصد: <b>{html.escape(info['title'])}</b>",
                      f"🦄 موجودی شما: <b>{money(u['balance'])}🦄</b>",
                      f"حداقل: <b>{db.get_setting('member_min_qty', '5')}</b> | حداکثر: <b>{db.get_setting('member_max_qty', '100000')}</b>",
                      hint="چند ممبر می‌خواهید؟ (عدد بفرستید)"), reply_markup=ui.back("home", "❌ انصراف"))
    return True


@cb(r"^order:pick:")
async def order_pick(c, bot, state):
    chat_id = c.data.split(":", 2)[2]
    try:
        info = core.chat_info(await bot.get_chat(chat_id))
    except Exception:
        return await c.answer("این چت در دسترس نیست.", show_alert=True)
    await c.answer()
    await proceed_target(bot, functools.partial(core.reply, c), state, c.from_user.id, info)


@cb(r"^order:recheck$")
async def order_recheck(c, bot, state):
    info = (state.get_data()).get("target")
    if not info:
        return await c.answer("جلسه منقضی شده؛ از اول شروع کنید.", show_alert=True)
    ok, why = await core.bot_admin_state(bot, info["id"])
    if not ok:
        return await c.answer("❌ " + why + "\nربات را ادمین کنید و دوباره بزنید.", show_alert=True)
    await c.answer("✅ ربات ادمین است")
    await proceed_target(bot, functools.partial(core.reply, c), state, c.from_user.id, info)


@on_state("order_target")
async def order_target(m, bot, state):
    info, err = await core.resolve_target(bot, m)
    if not info:
        return await core.ans(m, "❌ " + err, reply_markup=ui.add_bot_kb(await core.bot_username(bot), [[b("❌ انصراف", "home", "danger")]]))
    await proceed_target(bot, functools.partial(core.ans, m), state, m.from_user.id, info)


@on_state("order_qty")
async def order_qty(m, state):
    q = to_int(m.text)
    mn, mx = int(db.get_float("member_min_qty", 5)), int(db.get_float("member_max_qty", 100000))
    if q is None or not mn <= q <= mx:
        return await core.ans(m, f"❌ تعداد باید عدد صحیح بین {mn} و {mx} باشد.")
    state.update_data(qty=q)
    state.set_state("order_price")
    notice = core.cancel_notice()
    await core.ans(m, panel("🦄 قیمت هر عضو", f"بین <b>{money(db.get_float('member_min_price', .1))}🦄</b> و <b>{money(db.get_float('member_max_price', 100))}🦄</b>",
                         notice or None, hint="هر کاربر برای عضو شدن چند 🦄 بگیرد؟ (عدد بفرستید)"), reply_markup=ui.back("home", "❌ انصراف"))


@on_state("order_price")
async def order_price(m, state):
    p = to_float(m.text)
    mn, mx = db.get_float("member_min_price", .1), db.get_float("member_max_price", 100)
    if p is None or not mn - 1e-9 <= p <= mx + 1e-9:
        return await core.ans(m, f"❌ قیمت باید بین {money(mn)}🦄 و {money(mx)}🦄 باشد.")
    state.update_data(price=p)
    state.set_state("order_desc")
    await core.ans(m, panel("📝 توضیحات", hint="یک توضیح کوتاه برای آگهی بنویسید، یا «-» بفرستید تا بدون توضیح ثبت شود."), reply_markup=ui.back("home", "❌ انصراف"))


@on_state("order_desc")
async def order_desc(m, state):
    desc = "" if (m.text or "").strip() == "-" else (m.text or "").strip()[:200]
    state.update_data(desc=desc)
    d = state.get_data()
    t = d["target"]
    total = round(d["qty"] * d["price"], 6)
    u = db.user(m.from_user.id)
    enough = u["balance"] + 1e-9 >= total
    lines = [f"🎯 مقصد: <b>{html.escape(t['title'])}</b>", f"🔢 تعداد: <b>{d['qty']}</b>", f"🦄 هر عضو: <b>{money(d['price'])}🦄</b>",
             f"🧾 هزینهٔ کل: <b>{money(total)}🦄</b>", f"🦄 موجودی شما: <b>{money(u['balance'])}🦄</b>"]
    if desc:
        lines.append(f"📝 {html.escape(desc)}")
    if core.cancel_notice():
        lines.append(core.cancel_notice())
    if enough:
        rows = [[b("🟢 تأیید و انتشار", "order:ok", "success"), b("🔴 لغو", "home", "danger")]]
        hint = "با تأیید، هزینه از موجودی کم می‌شود و لینک اختصاصی آگهی ساخته و منتشر می‌شود. آگهی تا زمانی که کامل نشود یا خودتان لغو نکنید در کانال می‌ماند."
    else:
        rows = [[b("❌ انصراف", "home", "danger")]]
        hint = f"❌ موجودی کافی نیست؛ <b>{money(total - u['balance'])}🦄</b> کم دارید. تعداد یا قیمت را کمتر کنید یا موجودی بگیرید."
    await core.ans(m, panel("🧾 تأیید آگهی", *lines, hint=hint), reply_markup=kb(*rows))


@cb(r"^order:ok$")
async def order_confirm(c, bot, state):
    d = state.get_data()
    if not d.get("target") or "desc" not in d:
        return await c.answer("جلسه منقضی شده؛ از اول شروع کنید.", show_alert=True)
    t = d["target"]
    if db.is_chat_blocked(t["id"]):
        return await c.answer("🚫 این کانال/گروه مسدود شده است.", show_alert=True)
    ok, why = await core.bot_admin_state(bot, t["id"])
    if not ok:
        return await c.answer("❌ " + why, show_alert=True)
    oid = db.create_order(c.from_user.id, t["id"], t["title"], t["username"], t["type"], d["desc"], d["qty"], d["price"], tax_pct=float(d.get("tax_pct", 0) or 0))
    if oid is None:
        return await c.answer("❌ موجودی کافی نیست.", show_alert=True)
    state.clear()
    try:
        link = await bot.create_chat_invite_link(t["id"], name=f"Ad #{oid}")
    except Exception as e:
        db.close_order(oid, "cancelled", "no_link")
        return await core.edit(c, panel("❌ ساخت لینک ناموفق بود", "هزینه به موجودی شما برگشت.",
                                        hint=f"ربات باید دسترسی «دعوت کاربران» داشته باشد.\n<code>{html.escape(str(e)[:120])}</code>"), ui.back("home"))
    db.set_order_card(oid, invite_link=link.invite_link)
    posted = await core.post_receipt(bot, oid)
    db.audit(c.from_user.id, "order_create", f"{oid}:{t['id']}:{d['qty']}x{d['price']}")
    total = d["qty"] * d["price"] * (1 + float(d.get("tax_pct", 0) or 0) / 100)
    await core.edit(c, panel("✅ آگهی ثبت شد", f"شمارهٔ آگهی: <b>#{oid}</b>", f"🧾 {money(total)}🦄 از موجودی کسر شد",
                             "📢 در کانال آگهی‌ها منتشر شد" if posted else "⚠️ کانال آگهی‌ها هنوز توسط مالک تنظیم نشده؛ آگهی منتشر نشد",
                             core.cancel_notice() or None,
                             hint="با تکمیل ظرفیت، لینک آگهی خودکار غیرفعال می‌شود."),
                    kb([b("📦 مشاهدهٔ آگهی", f"order:view:{oid}", "primary")], [b("🏠 منو", "home", "danger")]))
    await c.answer("✅ آگهی منتشر شد")
    await core.announce_level(bot, c.from_user.id)


# ───────────────────────── آگهی‌های من ─────────────────────────
ICON = {"open": "🟢", "done": "✅", "cancelled": "⛔"}


@cb(r"^order:mine$")
async def order_mine(c, state):
    state.clear()
    gone = db.purge_cancelled(c.from_user.id)
    note = f"🗑 {gone} آگهی لغوشده حذف شد." if gone else ""
    rows = db.user_orders(c.from_user.id)
    if not rows:
        return await core.edit(c, panel("📦 آگهی‌های ممبر من", *( [note] if note else []), "هنوز آگهی فعالی ندارید."),
                               kb([b("🛒 ثبت سفارش", "order:new", "success")], [b("🔙 بازگشت", "mine:hub", "danger")])) or await c.answer()
    btns = [[b(f"{ICON.get(o['status'], '•')} #{o['id']} · {ui.filled(o)}/{o['quantity']} · {o['target_title'][:14]}", f"order:view:{o['id']}", "primary")] for o in rows]
    await core.edit(c, panel("📦 آگهی‌های ممبر من", *( [note] if note else []), "برای مدیریت روی یک آگهی بزنید:"), kb(*btns, [b("🔙 بازگشت", "mine:hub", "danger")]))
    await c.answer()


def can_manage(o, uid):
    return o["buyer_id"] == uid or core.is_admin(uid)


@cb(r"^order:view:")
async def order_view(c, bot):
    o = db.get_order(int(c.data.split(":")[2]))
    if not o or not can_manage(o, c.from_user.id):
        return await c.answer("آگهی پیدا نشد.", show_alert=True)
    ref_ok = core.cancel_refund_ok(c.from_user.id, o["buyer_id"])
    extra = (f"\n🦄 باقی‌ماندهٔ آگهی: <b>{money(o['remaining'] * o['price_per_member'])}🦄</b> — " + ("برمی‌گردد در صورت لغو" if ref_ok else "🔥 در صورت لغو برنمی‌گردد")) if o["status"] == "open" else ""
    rows = []
    if o["status"] == "open":
        rows.append([b("❌ لغو آگهی", f"order:cancel:{o['id']}", "danger")])
    if core.is_admin(c.from_user.id):
        rows.append([b("🚫 بلاک این کانال/گروه", f"admin:blockchat:{o['id']}", "danger")])
    rows.append([b("🔙 بازگشت", "order:mine" if o["buyer_id"] == c.from_user.id else "admin:orders", "danger")])
    await core.edit(c, ui.order_text(o, with_steps=False) + extra, kb(*rows))
    await c.answer()


@cb(r"^order:cancel:")
async def order_cancel_ask(c):
    oid = int(c.data.split(":")[2])
    o = db.get_order(oid)
    if not o or not can_manage(o, c.from_user.id) or o["status"] != "open":
        return await c.answer("این آگهی قابل لغو نیست.", show_alert=True)
    await core.edit(c, panel("❌ لغو آگهی", f"آگهی <b>#{oid}</b> بسته می‌شود و لینکش غیرفعال می‌شود.",
                             (f"💸 بازگشت به موجودی: <b>{money(o['remaining'] * o['price_per_member'])}🦄</b>" if core.cancel_refund_ok(c.from_user.id, o["buyer_id"])
                              else f"🔥 <b>{money(o['remaining'] * o['price_per_member'])}🦄</b> برنمی‌گردد و می‌سوزد"), hint="مطمئنید؟"),
                    kb([b("🟢 بله، لغو شود", f"order:cancelok:{oid}", "danger"), b("🔙 نه", f"order:view:{oid}", "primary")]))
    await c.answer()


@cb(r"^order:cancelok:")
async def order_cancel(c, bot):
    oid = int(c.data.split(":")[2])
    o = db.get_order(oid)
    if not o or not can_manage(o, c.from_user.id):
        return await c.answer("آگهی پیدا نشد.", show_alert=True)
    refund = await core.cancel_order(bot, oid, f"cancel_by_{c.from_user.id}", refund_allowed=core.cancel_refund_ok(c.from_user.id, o["buyer_id"]))
    if refund is None:
        return await c.answer("این آگهی قبلاً بسته شده است.", show_alert=True)
    db.audit(c.from_user.id, "order_cancel", f"{oid} refund={refund}")
    await core.edit(c, panel("⛔ آگهی بسته شد", (f"💸 <b>{money(refund)}🦄</b> به موجودی صاحب آگهی برگشت." if refund > 0 else "🔥 یونی باقی‌مانده برنگشت."), "لینک آگهی غیرفعال شد."),
                    ui.back("order:mine" if o["buyer_id"] == c.from_user.id else "admin:orders"))
    await c.answer("✅ انجام شد")


# ───────────────────────── رویدادهای چت ─────────────────────────
def _link_match(stored, seen):
    if not stored or not seen:
        return False
    return stored == seen or (seen.endswith("...") and stored.startswith(seen[:-3]))


async def on_chat_member(update, context):
    """هر ورود از طریق لینک اختصاصی یک آگهی ثبت می‌شود تا فقط عضو واقعاً جدید پاداش بگیرد."""
    u = update.chat_member
    if u is None or u.new_chat_member.status not in core.MEMBER_STATUSES or not u.invite_link:
        return
    for o in db.open_orders_of_chat(u.chat.id):
        if _link_match(o["invite_link"], u.invite_link.invite_link):
            db.record_join(o["id"], u.new_chat_member.user.id)
            break


async def on_my_chat_member(update, context):
    u = update.my_chat_member
    if u is None:
        return
    bot = context.bot
    chat, st = u.chat, u.new_chat_member.status
    if chat.type == "private":
        if st == "kicked":
            db.set_inactive(chat.id)
        return
    typ = "channel" if chat.type == "channel" else "group"
    if db.is_chat_blocked(chat.id):
        return
    if st == "administrator":
        db.add_destination(chat.id, chat.title or "", ("@" + chat.username) if chat.username else "", typ)
        try:
            await bot.send_message(u.from_user.id, f"✅ ربات در «{html.escape(chat.title or '')}» ادمین شد. حالا می‌توانید برایش آگهی ثبت کنید.",
                                   reply_markup=kb([b("🛒 ثبت آگهی", "order:new", "success")]))
        except Exception:
            pass
        return
    db.disable_destination(chat.id)
    await core.close_orders_for_chat(bot, chat.id, "ربات از ادمینی این چت خارج شد؛ آگهی‌های باز لغو و وجه باقی‌مانده برگشت.")


# ───────────────────────── پیش‌فرض ─────────────────────────
@fallback_text
async def any_text(m, bot):
    if not db.user(m.from_user.id):
        db.upsert_user(m.from_user)
    text, markup = await home_screen(bot, m.from_user.id)
    await core.ans(m, text, reply_markup=markup)


# ───────────────────────── ثبت آگهی ری‌اکشن (عادی / پرمیوم) با اکانت‌های سلف ─────────────────────────
# منطق: کاربر لینک پست را می‌دهد ← یکی از اکانت‌های سلف ری‌اکشن‌های همان پست را می‌خواند ← کاربر یکی را انتخاب می‌کند
# ← تعداد ← تأیید ← یونی کسر می‌شود و هر اکانت سلف یک ری‌اکشن می‌زند؛ ناموفق‌ها خودکار برمی‌گردند.
# این بخش کاملاً اختیاری است: اگر سلفی وصل نباشد، ممبرگیر مثل قبل کار می‌کند.
PROBE_TIMEOUT = 25      # ثانیه؛ مهلت خواندن ری‌اکشن‌های پست توسط اکانت‌های سلف
_RX_BASIC = ["👍", "❤️", "🔥", "🎉", "👏", "😍", "😁", "🤩", "🙏", "💯", "🥰", "😢"]
_PROBE_FATAL = {
    "MessageNotFound": "پست پیدا نشد؛ لینک را بررسی کنید.",
    "MessageIdInvalid": "پست پیدا نشد؛ لینک را بررسی کنید.",
    "ChannelPrivate": "این کانال/گروه خصوصی است و حساب‌های ری‌اکشن به آن دسترسی ندارند.",
    "ChannelInvalid": "این کانال/گروه خصوصی است و حساب‌های ری‌اکشن به آن دسترسی ندارند.",
    "PeerIdInvalid": "حساب‌های ری‌اکشن این چت را نمی‌شناسند؛ پست باید در کانال/گروه عمومی باشد.",
    "UsernameNotOccupied": "کانال/گروهی با این یوزرنیم وجود ندارد.",
    "UsernameInvalid": "یوزرنیم لینک معتبر نیست.",
}


def reactions_enabled():
    """هر سه شرط: مالک کارخانه قابلیت را داده، سلفی وصل است، و مالک این ممبرگیر خرید ری‌اکشن را روشن گذاشته."""
    try:
        return (os.environ.get("SELF_REACTIONS_ENABLED", "0") == "1"
                and int(os.environ.get("SELF_BRIDGE_BOT_ID", "0") or 0) > 0 and db.flag("reaction_orders_enabled"))
    except Exception:
        return False


def rx_price10(premium):
    return db.get_float("reaction_premium_price_10", 3) if premium else db.get_float("reaction_price_10", 1)


def rx_price_line(premium):
    p = rx_price10(premium)
    return f"هر ۱۰ ری‌اکشن = <b>{money(p)}🦄</b> (هر ۱🦄 ≈ <b>{money(10 / p) if p > 0 else '—'}</b> ری‌اکشن)"


async def _reaction_bridge_ready():
    if os.environ.get("SELF_REACTIONS_ENABLED", "0") != "1":
        return False, None, "خرید ری‌اکشن فعلاً غیرفعال است."
    try:
        db.bridge_init()
        sbid = int(os.environ.get("SELF_BRIDGE_BOT_ID", "0") or 0)
        if not sbid:
            return False, None, "خرید ری‌اکشن فعلاً غیرفعال است."
        return True, db.bridge_worker_counts(sbid), ""
    except ImportError:
        return False, None, "خرید ری‌اکشن فعلاً غیرفعال است."
    except Exception:
        log.exception("reaction bridge check failed")
        return False, None, "سیستم ری‌اکشن موقتاً در دسترس نیست؛ کمی بعد دوباره تلاش کنید."


def _fake_on():
    try:
        import member13_fake
        return member13_fake.enabled()
    except Exception:
        return False


def order_type_text(counts=None, rx_on=True, stars_on=False):
    lines = ["👥 <b>خرید ممبر</b> — بسته‌های آماده (۱۰ / ۲۵ / ۱۰۰)، فقط آیدی کانالت را بده"]
    if rx_on or stars_on:
        lines.append("❤️ <b>خرید ری‌اکشن</b> — ساده، پرمیوم یا دونیت استارز؛ بسته‌های آماده")
    if _fake_on():
        lines.append("🎭 <b>ممبر فیک</b> — برای بهتر شدن آمار (۱۰۰ / ۵۰۰ / ۱۰۰۰)")
    if db.plan() != "free":
        lines.append("✍️ <b>ثبت آگهی دلخواه</b> — تعداد و قیمت را خودت تعیین کن")
    return panel("🚀 سفارش", "چه چیزی می‌خواهی؟", "", *lines, hint="بسته‌های آماده کم‌دکمه‌ترین راه‌اند.")


def order_type_kb(rx_on=True, stars_on=False):
    top = [b("👥 خرید ممبر", "qm:menu", "success")]
    if rx_on or stars_on:
        top.append(b("❤️ خرید ری‌اکشن", "qr:menu", "success"))
    second = ([b("🎭 ممبر فیک", "fk:menu", "primary")] if _fake_on() else []) + ([b("✍️ دلخواه", "order:custom", "primary")] if db.plan() != "free" else [])
    return kb(top, second, [b("🔙 بازگشت", "home", "danger")])


@cb(r"^order:rx$")
async def order_rx(c, bot, state):
    """«خرید ری‌اکشن»: سه دکمهٔ رنگی؛ هر کدام صفحهٔ شرایط و قوانین خودش را باز می‌کند."""
    state.clear()
    if not await require_gate(c, bot):
        return
    rx_on = reactions_enabled()
    stars_on = db.flag("stars_enabled")
    if not (rx_on or stars_on):
        return await c.answer("خرید ری‌اکشن فعلاً غیرفعال است.", show_alert=True)
    lines = ["نوع ری‌اکشن را انتخاب کن:", ""]
    rows = []
    if rx_on:
        lines += [f"👍 <b>ری‌اکشن معمولی</b> — {rx_price_line(False)}",
                  f"👑 <b>ری‌اکشن پرمیوم</b> — {rx_price_line(True)}"]
        rows.append([b("👍 ری‌اکشن معمولی", "rx:info:normal", "primary"), b("👑 ری‌اکشن پرمیوم", "rx:info:premium", "success")])
    if stars_on:
        lines.append(f"⭐ <b>ری‌اکشن استارز (دونیت)</b> — پاداش هر ⭐ را خودت تعیین می‌کنی (حداقل <b>{money(db.get_float('stars_min_reward', 1))}🦄</b>)")
        rows.append([b("⭐ ری‌اکشن استارز", "star:info", "danger")])
    rows.append([b("🔙 بازگشت", "order:new", "danger")])
    await core.edit(c, panel("🛍 خرید ری‌اکشن", *lines, hint="روی هر کدام بزن تا شرایط، قیمت و قوانینش را ببینی."), kb(*rows))
    await c.answer()


@cb(r"^rx:info:")
async def rx_info(c, state):
    premium = c.data.split(":")[2] == "premium"
    ok, counts, why = await _reaction_bridge_ready()
    if not ok or not reactions_enabled():
        return await c.answer("خرید ری‌اکشن فعلاً غیرفعال است.", show_alert=True)
    n = (counts or {}).get("total", 0)
    title = "👑 ری‌اکشن پرمیوم" if premium else "👍 ری‌اکشن معمولی"
    lines = [rx_price_line(premium), f"🟢 حساب‌های واقعیِ آنلاین: <b>{n}</b>", "",
             "<b>📋 شرایط و قوانین</b>",
             "• ری‌اکشن‌ها را <b>حساب‌های واقعی به‌صورت خودکار</b> می‌زنند؛ لازم نیست کاری بکنی.",
             "• هر حساب روی هر پست فقط یک ری‌اکشن می‌زند؛ پس بیشترین تعداد هر سفارش برابر تعداد حساب‌های آنلاین است.",
             "• پست باید در یک کانال/گروه <b>عمومی</b> باشد؛ لینک مستقیم پست را می‌فرستی (مثل <code>https://t.me/channelname/123</code>)."]
    if premium:
        lines.append("• ری‌اکشن‌های پرمیوم، ایموجی‌های ویژهٔ تلگرام پرمیوم هستند.")
    lines += ["• هزینه موقع تأیید از یونیت کم می‌شود؛ ری‌اکشن‌های ناموفق <b>خودکار برمی‌گردد</b>.",
              "• سفارش هر پست پس از ثبت قابل لغو نیست و نتیجه را برایت می‌فرستیم."]
    await core.edit(c, panel(title, *lines), kb([b("✅ ادامه و ثبت سفارش", f"rx:start:{'premium' if premium else 'normal'}", "success")],
                                               [b("🔙 بازگشت", "order:rx", "danger")]))
    await c.answer()


@cb(r"^star:info$")
async def star_info(c, state):
    if not db.flag("stars_enabled"):
        return await c.answer("این بخش فعلاً غیرفعال است.", show_alert=True)
    mn = money(db.get_float("stars_min_reward", 1))
    await core.edit(c, panel("⭐ ری‌اکشن استارز (دونیت)",
                             "<b>📋 شرایط و قوانین</b>",
                             "• شما <b>سفارش ثبت می‌کنید</b>؛ کاربران ربات روی پست کانال شما <b>به‌دلخواه خودشان</b> استارز دونیت می‌کنند و پاداش یونی می‌گیرند. <b>خودکار نیست</b> و فقط کسی که واقعاً بخواهد دونیت می‌کند.",
                             "• ربات باید ادمین کانال شما باشد و پست در همان کانال باشد.",
                             f"• تعداد ⭐ و پاداش هر ⭐ را خودتان تعیین می‌کنید (حداقل پاداش هر ⭐: <b>{mn}🦄</b>). پاداش بالاتر یعنی دونیت سریع‌تر.",
                             "• هزینه موقع ثبت از یونی شما کم می‌شود؛ باقی‌ماندهٔ آگهی ناتمام طبق قانون ربات برمی‌گردد یا سوخت می‌شود.",
                             "• استارزهای قبل از ثبت سفارش حساب نمی‌شوند."),
                    kb([b("✅ ادامه و ثبت سفارش", "star:new", "success")], [b("🔙 بازگشت", "order:rx", "danger")]))
    await c.answer()


@cb(r"^free:chan$")
async def free_chan(c):
    await c.answer("کانال آگهی‌ها هنوز توسط مالک تنظیم نشده؛ فعلاً از «آگهی‌ها در ربات» استفاده کن.", show_alert=True)


async def _probe_post(target_chat, message_id, timeout=None):
    """از اکانت‌های سلف می‌خواهد ری‌اکشن‌های پست را بخوانند. خروجی: dict | None (مهلت تمام شد / سلف در دسترس نبود)."""
    import json
    try:
        pid = db.bridge_probe_create(int(os.environ["SELF_BRIDGE_BOT_ID"]), target_chat, message_id)
    except Exception:
        log.exception("probe create failed")
        return None
    loop = asyncio.get_running_loop()
    end = loop.time() + (PROBE_TIMEOUT if timeout is None else timeout)
    while loop.time() < end:
        try:
            r = db.bridge_probe_get(pid)
        except Exception:
            return None
        if r and r["status"] in ("done", "failed"):
            try:
                return json.loads(r["result"] or "{}")
            except ValueError:
                return None
        if r and r["status"] == "expired":
            return None
        await asyncio.sleep(1)
    return None


@cb(r"^rx:buy$")
async def reaction_buy_legacy(c, state):
    await _rx_begin(c, state, False)


@cb(r"^rx:start:")
async def rx_start(c, state):
    await _rx_begin(c, state, c.data.split(":")[2] == "premium")


async def _rx_begin(c, state, premium):
    ok, counts, why = await _reaction_bridge_ready()
    if not ok:
        return await c.answer(why, show_alert=True)
    if not db.flag("reaction_orders_enabled"):
        return await c.answer("ثبت آگهی ری‌اکشن فعلاً توسط مالک خاموش است.", show_alert=True)
    if not await require_gate(c, c.get_bot()):
        return
    if int(counts.get("total", 0)) < 1:
        return await c.answer("الان هیچ حساب ری‌اکشنی آنلاین نیست؛ کمی بعد دوباره تلاش کنید.", show_alert=True)
    state.clear()
    state.set_state("reaction_link")
    state.update_data(premium=bool(premium), reaction_workers=counts)
    await core.edit(c, panel("👑 ری‌اکشن پرمیوم" if premium else "👍 ری‌اکشن معمولی",
                             f"🟢 حساب‌های واقعیِ آنلاین: <b>{counts['total']}</b>", rx_price_line(premium),
                             hint="لینک مستقیم پست را بفرستید؛ مثل <code>https://t.me/channelname/123</code>\n"
                                  "پست باید در یک کانال/گروه عمومی باشد."),
                    ui.back("order:new", "❌ انصراف"))
    await c.answer()


@on_state("reaction_link")
async def reaction_link_input(m, state):
    target = reaction_target(m.text)
    if not target:
        return await core.ans(m, "❌ لینک معتبر نیست. نمونه: https://t.me/channelname/123 یا https://t.me/c/123456/789")
    ok, counts, why = await _reaction_bridge_ready()
    if not ok:
        return await core.ans(m, "❌ " + why)
    d = state.get_data()
    premium = bool(d.get("premium"))
    wait = await core.ans(m, "⏳ در حال بررسی ری‌اکشن‌های این پست…")
    probe = await _probe_post(target[0], target[1])
    if probe and probe.get("error") in _PROBE_FATAL:
        try:
            await wait.edit_text("❌ " + _PROBE_FATAL[probe["error"]] + "\nلینک دیگری بفرستید یا انصراف دهید.")
        except Exception:
            await core.ans(m, "❌ " + _PROBE_FATAL[probe["error"]])
        return
    probe = probe if (probe and "error" not in probe) else {}
    state.update_data(target_link=(m.text or "").strip(), target_chat=target[0], message_id=target[1],
                            reaction_workers=counts, probe=probe)
    allowed = [e for e in (probe.get("allowed") or []) if e]
    if premium:
        custom = [x for x in (probe.get("custom") or []) if str(x.get("id", "")).isdigit()]
        state.update_data(custom_ids=[x["id"] for x in custom], custom_alts=[x.get("alt") or "🦄" for x in custom], choices=[])
        state.set_state("reaction_pick")
        if custom:
            lines = [f"<b>{i + 1}.</b> {html.escape(x.get('alt') or '👑')} — {x.get('count', 0)} بار روی پست" for i, x in enumerate(custom[:12])]
            rows = [[b(f"{i + 1}  {x.get('alt') or '👑'}", f"rx:pick:c:{i}", "success") for i, x in enumerate(custom[:12])][j:j + 4]
                    for j in range(0, min(len(custom), 12), 4)]
            txt = panel("👑 ری‌اکشن‌های پرمیومِ این پست", *lines, hint="شمارهٔ ری‌اکشن موردنظر را بزنید. یا خودِ ایموجی پرمیوم را برای من بفرستید.")
        else:
            rows = []
            txt = panel("👑 ری‌اکشن پرمیوم", "روی این پست ری‌اکشن پرمیومی دیده نشد.",
                        hint="خودِ ایموجی پرمیوم را برای من بفرستید (یا شناسهٔ عددی آن را). اگر چت اجازه ندهد، یونیِ ری‌اکشن‌های ناموفق برمی‌گردد.")
        return await core.ans(m, txt, reply_markup=kb(*rows, [b("🔴 لغو", "home", "danger")]))
    plain = [x["e"] for x in (probe.get("plain") or []) if x.get("e")]
    base = [e for e in _RX_BASIC if (not allowed or e in allowed)]
    choices = list(dict.fromkeys(plain + base))[:16] or _RX_BASIC[:8]
    state.update_data(choices=choices, custom_ids=[], custom_alts=[])
    state.set_state("reaction_pick")
    rows = [[b(e, f"rx:pick:p:{i}", "primary") for i, e in enumerate(choices)][j:j + 4] for j in range(0, len(choices), 4)]
    head = ("روی پست الان این ری‌اکشن‌ها هست: " + " ".join(plain[:10])) if plain else "ری‌اکشن موردنظر را انتخاب کنید:"
    await core.ans(m, panel("👍 انتخاب ری‌اکشن", head, hint="یکی را بزنید، یا هر ایموجیِ دیگری را بفرستید."),
                   reply_markup=kb(*rows, [b("🔴 لغو", "home", "danger")]))


@cb(r"^rx:pick:", state="reaction_pick")
async def rx_pick(c, state):
    try:
        _, _, typ, idx = c.data.split(":")
        idx = int(idx)
    except ValueError:
        return await c.answer("نامعتبر", show_alert=True)
    d = state.get_data()
    if typ == "c":
        ids, alts = d.get("custom_ids") or [], d.get("custom_alts") or []
        if not 0 <= idx < len(ids):
            return await c.answer("منقضی شده؛ دوباره لینک را بفرستید.", show_alert=True)
        state.update_data(reaction=ids[idx], premium=True, reaction_label=alts[idx] if idx < len(alts) else "🦄")
    else:
        ch = d.get("choices") or []
        if not 0 <= idx < len(ch):
            return await c.answer("منقضی شده؛ دوباره لینک را بفرستید.", show_alert=True)
        state.update_data(reaction=ch[idx], premium=False, reaction_label=ch[idx])
    await c.answer()
    await _rx_ask_qty(functools.partial(core.reply, c), state, c.from_user.id)


@on_state("reaction_pick")
async def rx_pick_typed(m, state):
    d = state.get_data()
    if d.get("premium"):
        value = num(m.text)
        for ent in (m.entities or []):
            et = getattr(getattr(ent, "type", None), "value", getattr(ent, "type", None))
            cid = getattr(ent, "custom_emoji_id", None)
            if et == "custom_emoji" and cid:
                value = str(cid)
                break
        if not value.isdigit() or len(value) > 22 or int(value) <= 0:
            return await core.ans(m, "❌ یک ایموجی پرمیوم بفرستید یا شناسهٔ عددی آن را وارد کنید.")
        state.update_data(reaction=value, premium=True, reaction_label="👑")
    else:
        e = (m.text or "").strip()
        if not e or len(e) > 12 or any(ch.isalnum() for ch in e.replace("️", "")):
            return await core.ans(m, "❌ فقط یک ایموجی بفرستید.")
        allowed = ((d.get("probe") or {}).get("allowed")) or []
        if allowed and e not in allowed and e.replace("️", "") not in [x.replace("️", "") for x in allowed]:
            return await core.ans(m, "❌ این ری‌اکشن در آن چت مجاز نیست. از دکمه‌ها یکی را انتخاب کنید.")
        state.update_data(reaction=e, premium=False, reaction_label=e)
    await _rx_ask_qty(functools.partial(core.ans, m), state, m.from_user.id)


async def _rx_ask_qty(send, state, uid):
    d = state.get_data()
    counts = d.get("reaction_workers") or {"total": 0}
    maximum = min(int(db.get_float("reaction_max_quantity", 50)), int(counts.get("total", 0)))
    u = db.user(uid)
    state.set_state("reaction_qty")
    await send(panel("🔢 تعداد ری‌اکشن",
                     f"ری‌اکشن: {html.escape(str(d.get('reaction_label') or d.get('reaction')))}",
                     rx_price_line(bool(d.get("premium"))),
                     f"🦄 موجودی شما: <b>{money(u['balance']) if u else 0}🦄</b>",
                     f"حداکثر: <b>{maximum}</b> (به‌اندازهٔ حساب‌های آنلاین)",
                     hint="تعداد را به عدد بفرستید. هر اکانت روی هر پست فقط یک ری‌اکشن می‌زند."),
               reply_markup=ui.back("home", "❌ انصراف"))


@on_state("reaction_qty")
async def reaction_quantity_input(m, state):
    qty = to_int(m.text)
    d = state.get_data()
    ok, counts, why = await _reaction_bridge_ready()
    if not ok:
        return await core.ans(m, "❌ " + why)
    maximum = min(int(db.get_float("reaction_max_quantity", 50)), int(counts.get("total", 0)))
    if qty is None or qty < 1 or qty > maximum:
        return await core.ans(m, f"❌ تعداد باید بین ۱ و {maximum} باشد. هر اکانت فقط یک بار روی یک پست واکنش می‌دهد.")
    premium = bool(d.get("premium"))
    unit = round(rx_price10(premium) / 10, 6)
    cost = round(unit * qty * (1 + db.get_float("reaction_tax_pct", 0) / 100), 6)
    u = db.user(m.from_user.id)
    enough = bool(u) and float(u["balance"]) + 1e-9 >= cost
    state.update_data(qty=qty, cost=cost, unit=unit)
    lines = [f"📎 پست: {html.escape(str(d.get('target_link', '')))}",
             f"نوع: {'پرمیوم 👑' if premium else 'معمولی 👍'} — ری‌اکشن: {html.escape(str(d.get('reaction_label') or d.get('reaction')))}",
             f"🔢 تعداد: <b>{qty}</b>", f"🧾 هزینهٔ کل: <b>{money(cost)}🦄</b>",
             f"🦄 موجودی شما: <b>{money(u['balance']) if u else 0}🦄</b>"]
    if enough:
        state.set_state("reaction_confirm")
        return await core.ans(m, panel("🧾 تأیید آگهی ری‌اکشن", *lines, hint="با تأیید، هزینه از موجودی کم می‌شود. ری‌اکشن‌های ناموفق خودکار برمی‌گردند."),
                              reply_markup=kb([b("🟢 تأیید و پرداخت", "rx:confirm", "success"), b("🔴 لغو", "home", "danger")]))
    await core.ans(m, panel("❌ موجودی کافی نیست", *lines, hint=f"{money(cost - (float(u['balance']) if u else 0))}🦄 کم دارید. تعداد را کمتر کنید (عدد جدید بفرستید) یا موجودی بگیرید."),
                   reply_markup=ui.back("home", "❌ انصراف"))


@cb(r"^rx:confirm$", state="reaction_confirm")
async def rx_confirm(c, state, bot):
    d = state.get_data()
    if not d.get("reaction") or not d.get("qty"):
        return await c.answer("جلسه منقضی شده؛ از اول شروع کنید.", show_alert=True)
    ok, counts, why = await _reaction_bridge_ready()
    if not ok:
        return await c.answer(why, show_alert=True)
    qty, premium = int(d["qty"]), bool(d.get("premium"))
    if qty > int(counts.get("total", 0)):
        return await c.answer("تعداد اکانت‌های آنلاین کم شد؛ تعداد کمتری انتخاب کنید.", show_alert=True)
    unit = round(rx_price10(premium) / 10, 6)
    rtax = db.get_float("reaction_tax_pct", 0)
    cost = round(unit * qty * (1 + rtax / 100), 6)
    oid = uuid.uuid4().hex[:16]
    result = db.create_reaction_order(c.from_user.id, oid, d["target_link"], d["target_chat"], d["message_id"], d["reaction"], premium, qty, unit, tax_pct=rtax)
    if result.get("status") == "insufficient":
        return await c.answer(f"یونی کافی نیست. هزینه: {money(cost)}🦄 | موجودی: {money(result['balance'])}🦄", show_alert=True)
    if result.get("status") != "ok":
        return await c.answer("ثبت سفارش ناموفق بود؛ موجودی تغییر نکرد.", show_alert=True)
    try:
        db.bridge_enqueue(oid, int(os.environ["SELF_BRIDGE_BOT_ID"]), d["target_chat"], d["message_id"], d["reaction"], premium, qty,
                          ttl=int(db.get_float("reaction_order_timeout", 600)))
        db.mark_reaction_order_running(oid)
    except Exception:
        log.exception("reaction enqueue failed")
        db.settle_reaction_order(oid, 0, qty, cost, "سفارش ثبت نشد؛ وجه کامل برگشت داده شد.")
        state.clear()
        return await core.edit(c, panel("❌ صف ری‌اکشن ساخته نشد", "تمام یونی‌ها برگشت داده شد."), ui.back("home", "🏠 منو"))
    db.audit(c.from_user.id, "reaction_order", f"{oid}:{d['target_chat']}/{d['message_id']} x{qty} premium={int(premium)} cost={cost}")
    state.clear()
    await core.edit(c, panel("✅ آگهی ری‌اکشن ثبت شد", f"شناسه: <code>{oid}</code>",
                             f"نوع: {'پرمیوم 👑' if premium else 'معمولی 👍'} | تعداد: <b>{qty}</b>", f"🧾 {money(cost)}🦄 از موجودی کسر شد",
                             hint="حساب‌ها در حال ارسال‌اند؛ نتیجه و بازگشت یونیِ موارد ناموفق بعد از پایان برایتان می‌آید."),
                    kb([b("📋 خریدهای ری‌اکشن من", "rx:mine", "primary")], [b("🏠 منو", "home", "danger")]))
    await c.answer("✅ ثبت شد")
    await core.announce_level(bot, c.from_user.id)


_RX_ICON = {"queued": "⏳", "running": "⏳", "done": "✅", "partial": "⚠️", "failed": "❌", "expired": "⌛"}


@cb(r"^rx:mine$")
async def rx_mine(c, state):
    state.clear()
    rows = db.user_reaction_orders(c.from_user.id, 10)
    lines = [f"{_RX_ICON.get(o['status'], '•')} {'👑' if o['premium'] else '👍'} {o['success_count']}/{o['quantity']} · {money(o['charged'])}🦄"
             + (f" (برگشت {money(o['refunded'])}🦄)" if float(o['refunded'] or 0) > 0 else "") for o in rows]
    await core.edit(c, panel("📋 خریدهای ری‌اکشن من", *(lines or ["هنوز آگهی ری‌اکشنی ثبت نکرده‌اید."])),
                    kb([b("➕ سفارش جدید", "order:new", "success")], [b("🔙 بازگشت", "mine:hub", "danger")]))
    await c.answer()


# ───────────────────────── حساب من، سفارش‌های من، سطح‌ها ─────────────────────────
def _pct_txt(p):
    return money(p) + "٪"


@cb(r"^acct$")
async def acct(c, bot, state):
    """«حساب من» = حساب + دارایی‌ها در یک صفحهٔ کوتاه."""
    state.clear()
    uid = c.from_user.id
    if not db.user(uid):
        db.upsert_user(c.from_user)
    await core.announce_level(bot, uid)            # پیشرفت سطح همین‌جا هم سنجیده می‌شود
    u = db.user(uid)
    s = db.user_summary(uid)
    link = f"https://t.me/{await core.bot_username(bot)}?start=ref_{uid}"
    lvl = int(u["level"] or 1)
    pct = db.level_pct_effective(lvl)
    buys = s["orders_all"] + s["star_ads"] + s["rx_orders"]
    lines = [f"🆔 <code>{uid}</code> | 👤 <b>{html.escape(u['first_name'] or '-')}</b>" + (f" | @{html.escape(u['username'])}" if u["username"] else ""),
             f"🏅 سطح <b>{lvl}</b>" + (f" (بونوس {_pct_txt(pct)})" if pct > 0 else "") + f" | 📅 <code>{(u['first_seen'] or '')[:10]}</code>",
             "",
             "<b>💰 دارایی</b>",
             f"🦄 موجودی: <b>{money(u['balance'])}🦄</b> | 📈 درآمد کل: <b>{money(s['earned'])}🦄</b>"]
    tx = db.transactions(uid, 3)
    for t in tx:
        sign = "+" if t["amount"] >= 0 else "−"
        lines.append(f"▫️ {KIND_LABEL.get(t['kind'], t['kind'])}: <b>{sign}{money(abs(t['amount']))}🦄</b>")
    lines += ["",
              f"🛍 خریدها: <b>{buys}</b> (آگهی فعال: {s['orders_open']}) | 👥 دوستان فعال: <b>{s['refs']}</b> از <b>{s['refs_all']}</b>",
              f"🔗 لینک دعوت: <code>{link}</code>"]
    await core.edit(c, panel("👤 حساب من", *lines),
                    kb([b("🛍 خریدهای من", "mine:hub", "primary"), b("👥 دوستان من", "fr:list:0", "primary")],
                       [b("🦄 خرید یونی", "buy:dia", "success")] + ([b("🔄 انتقال یونی", "xfer:new", "primary")] if db.flag("transfer_enabled") else []),
                       [b("🏅 سطح من", "lvl:me", "success")],
                       [b("🔙 بازگشت", "home", "danger")]))
    await c.answer()


@cb(r"^mine:hub$")
async def mine_hub(c, state):
    state.clear()
    s = db.user_summary(c.from_user.id)
    rows = [[b(f"📢 ممبر ({s['orders_all']})", "order:mine", "primary"),
             b(f"⭐ استارز ({s['star_ads']})", "star:mine", "primary")],
            [b(f"👍 ری‌اکشن ({s['rx_orders']})", "rx:mine", "primary"), b("➕ سفارش جدید", "order:new", "success")],
            [b("🔙 بازگشت", "acct", "danger")]]
    await core.edit(c, panel("🛍 خریدهای من", f"📢 آگهی‌های ممبر: <b>{s['orders_all']}</b> (فعال: {s['orders_open']})",
                             f"⭐ آگهی‌های استارز: <b>{s['star_ads']}</b>", f"👍 سفارش‌های ری‌اکشن: <b>{s['rx_orders']}</b>",
                             hint="یکی را انتخاب کن تا لیست و جزئیاتش را ببینی."), kb(*rows))
    await c.answer()


@cb(r"^lvl:me$")
async def lvl_me(c, bot, state):
    state.clear()
    uid = c.from_user.id
    if not db.user(uid):
        db.upsert_user(c.from_user)
    res = await core.announce_level(bot, uid)
    stats = (res or {}).get("stats") or db.level_stats(uid)
    lvl = db.get_level(uid)
    if not db.flag("levels_enabled"):
        return await core.edit(c, panel("🏅 سطح من", "سیستم سطح‌بندی فعلاً توسط مالک خاموش است."), ui.back("acct")) or await c.answer()
    pct = db.level_pct_effective(lvl)
    lines = [f"🏅 سطح فعلی: <b>{lvl}</b> از {LV.MAX_LEVEL}",
             f"✨ بونوس فعلی: <b>{_pct_txt(pct)}</b> روی هر یونیِ رایگان (روزانه، دعوت، آگهی، استارز)" if pct > 0
             else "✨ بونوس سطح از سطح ۲ شروع می‌شود."]
    if lvl < LV.MAX_LEVEL:
        n = lvl + 1
        lines += ["", f"<b>🎯 شرط‌های رسیدن به سطح {n}</b>",
                  f"🎁 هدیه: <b>{money(db.level_gift_value(n))}🦄</b> | ✨ بونوس: <b>{_pct_txt(db.level_pct_effective(n))}</b>"]
        for m, have, need, ok in LV.progress(stats, n):
            lines.append(f"{'✅' if ok else '⬜️'} {LV.LABELS[m]}: <b>{LV.fmt_num(have)}/{LV.fmt_num(need)}</b> {LV.UNITS[m]}")
    else:
        lines += ["", "🏆 به بالاترین سطح رسیده‌اید!"]
    await core.edit(c, panel("🏅 سطح من", *lines, hint="سطح‌ها با فعالیت باز می‌شوند و هیچ‌وقت کم نمی‌شوند؛ هر سطح یک بار هدیه می‌دهد."),
                    kb([b("📋 جدول همهٔ سطح‌ها", "lvl:list:0", "primary")],
                       [b("🎁 کسب یونی رایگان", "free:menu", "success"), b("🔙 بازگشت", "acct", "danger")]))
    await c.answer()


@cb(r"^lvl:list:")
async def lvl_list(c):
    page = max(0, int(c.data.split(":")[2]))
    per = 10
    start = 2 + page * per
    levels = list(range(start, min(start + per, LV.MAX_LEVEL + 1)))
    if not levels:
        return await c.answer()
    lines = []
    for n in levels:
        r = LV.requirements(n)
        need = " • ".join(f"{LV.LABELS[m].split(' ', 1)[1]} {LV.fmt_num(r[m])}" for m in LV.METRICS if r[m])
        lines.append(f"<b>سطح {n}</b> — 🎁 {money(db.level_gift_value(n))}🦄 | ✨ {_pct_txt(db.level_pct_effective(n))}\n   {need}")
    nav = []
    if page > 0:
        nav.append(b("◀️ قبلی", f"lvl:list:{page - 1}", "primary"))
    if start + per <= LV.MAX_LEVEL:
        nav.append(b("بعدی ▶️", f"lvl:list:{page + 1}", "primary"))
    await core.edit(c, panel("📋 جدول سطح‌ها", *lines, hint="همهٔ شرط‌های هر سطح باید هم‌زمان کامل باشد."),
                    kb(nav, [b("🔙 بازگشت", "lvl:me", "danger")]))
    await c.answer()


# ───────────────────────── آگهی دونیت استارز ─────────────────────────
# دونیت استارز: دکمهٔ «بررسی دونیت» روی کارت کانال آگهی‌ها؛ با اکانت وصل‌شده دیده می‌شود کاربر روی پست استارز داده یا نه.


@cb(r"^star:chk:")
async def star_check(c, bot):
    """دکمهٔ «بررسی دونیت» روی کارت کانال: اگر کاربر روی پست استارز داده باشد، یک‌بار پاداش می‌گیرد."""
    aid = int(c.data.split(":")[2])
    uid = c.from_user.id
    a = db.star_ad(aid)
    if not a:
        return await c.answer("آگهی پیدا نشد.", show_alert=True)
    if not db.user(uid):
        db.upsert_user(c.from_user)
    if await core.missing_gates(bot, uid):
        return await c.answer(url=f"https://t.me/{await core.bot_username(bot)}?start=sad_{aid}")
    res = await core.star_check_by_account(a, uid)
    code = res["code"]
    if code == "paid":
        note = f"✅ {res['give']} استارز دیده شد.\n🦄 +{money(res['amount'] + float(res.get('bonus', 0) or 0))}🦄 به موجودی‌ات اضافه شد."
        await c.answer(note, show_alert=True)
        await core.notify_star_owner_progress(bot, aid)
        return await core.announce_level(bot, uid)
    msgs = {
        "already": "✅ پاداش این آگهی را قبلاً گرفته‌اید؛ دوباره داده نمی‌شود.",
        "closed": "⛔ این آگهی بسته شده است.",
        "own": "این آگهی خودتان است.",
        "no_ad": "آگهی پیدا نشد.",
        "retry": "⚠️ ربات الان نتوانست پست را بخواند؛ چند ثانیه بعد دوباره «بررسی» را بزنید.",
        "noacct": "⚠️ بررسی دونیت فعلاً در دسترس نیست (اکانت ربات متصل نشده).",
        "none": ("⏳ دونیتی از طرف شما روی این پست دیده نشد.\n"
                 "• اول «رفتن به پست» را بزنید و استارز بدهید\n"
                 "• گزینهٔ «نام من مخفی بماند» باید خاموش باشد\n"
                 "چند ثانیه بعد دوباره «بررسی» را بزنید."),
    }
    await c.answer(msgs.get(code, "خطا؛ دوباره تلاش کنید."), show_alert=True)


async def on_reaction_count(update, context):
    """تلگرام مجموع ری‌اکشن‌های یک پست را (فقط وقتی ربات ادمین است) می‌فرستد؛ از آن شمارندهٔ استارز می‌خوانیم."""
    u = update.message_reaction_count
    if u is None:
        return
    paid = 0
    for r in (u.reactions or []):
        if getattr(getattr(r, "type", None), "type", None) == "paid":
            paid = max(paid, int(getattr(r, "total_count", 0) or 0))
    if paid <= 0:
        return
    for aid in db.star_seen(u.chat.id, u.message_id, paid):
        await core.settle_star_ad(context.bot, aid)


# ───── ثبت آگهی استارز (صاحب کانال)
@cb(r"^star:new$")
async def star_new(c, bot, state):
    state.clear()
    if not db.flag("stars_enabled"):
        return await c.answer("آگهی‌های استارز فعلاً غیرفعال است.", show_alert=True)
    if not await require_gate(c, bot):
        return
    state.set_state("star_link")
    uname = await core.bot_username(bot)
    await core.edit(c, panel("⭐ ثبت آگهی دونیت استارز",
                             "لینک مستقیم یک <b>پست کانالتان</b> را بفرستید؛ مثل <code>https://t.me/channelname/123</code>",
                             "کاربران روی آن پست استارز می‌دهند و از شما پاداش 🦄 می‌گیرند (فقط کانال، نه گروه).",
                             hint="⚠️ ربات باید <b>ادمین</b> کانال باشد، وگرنه تلگرام تعداد استارز را به ربات نمی‌دهد و تأیید دونیت ممکن نیست.\n"
                                  "شما هم باید ادمین کانال باشید."),
                    ui.add_bot_kb(uname, [[b("❌ انصراف", "order:new", "danger")]]))
    await c.answer()


async def star_prepare(bot, uid, link_text):
    """لینک پست کانال را بررسی می‌کند. خروجی: (خطا یا None, نشانهٔ دکمه یا None, داده‌ها یا None). مشترک بین ثبت دلخواه و سفارش سریع."""
    target = reaction_target(link_text)
    if not target:
        return "❌ لینک معتبر نیست. نمونه: https://t.me/channelname/123 یا https://t.me/c/123456/789", None, None
    try:
        ch = await bot.get_chat(target[0])
    except Exception:
        return "❌ کانال پیدا نشد. اگر خصوصی است ابتدا ربات را در آن ادمین کنید.", None, None
    if ch.type != "channel":
        return "❌ آگهی استارز فقط برای پست‌های «کانال» ممکن است.", None, None
    info = core.chat_info(ch)
    if db.is_chat_blocked(info["id"]):
        return "🚫 این کانال توسط مدیریت مسدود شده است.", None, None
    if not await core.user_is_chat_admin(bot, info["id"], uid):
        return "❌ شما ادمین این کانال نیستید؛ فقط ادمین کانال می‌تواند آگهی استارز ثبت کند.", None, None
    ok, why = await core.bot_is_admin(bot, info["id"])
    if not ok:
        return ui.need_admin_text(info["title"], why), "need_admin", None
    # شمارندهٔ فعلی استارزِ پست (اگر اکانت سلف وصل باشد) تا استارزهای قبلی به‌اشتباه دونیت حساب نشود
    baseline, known = 0, False
    rok, counts, _ = await _reaction_bridge_ready()
    if rok and int((counts or {}).get("total", 0)) > 0:
        probe = await _probe_post(target[0], target[1], timeout=12)
        if probe and "error" not in probe and probe.get("paid") is not None:
            try:
                baseline, known = int(probe["paid"]), True
            except (TypeError, ValueError):
                pass
    return None, None, dict(star_target=info, star_msg=target[1], star_link=(link_text or "").strip(), star_baseline=baseline, star_known=known)


@on_state("star_link")
async def star_link_input(m, bot, state):
    err, mark, data = await star_prepare(bot, m.from_user.id, m.text)
    if err:
        rm = ui.add_bot_kb(await core.bot_username(bot), [[b("❌ انصراف", "order:new", "danger")]]) if mark == "need_admin" else None
        return await core.ans(m, err, reply_markup=rm)
    info = data["star_target"]
    state.update_data(**data)
    state.set_state("star_qty")
    mn, mx = int(db.get_float("stars_min_qty", 1)), int(db.get_float("stars_max_qty", 1000))
    u = db.user(m.from_user.id)
    await core.ans(m, panel("🔢 تعداد استارز", f"📣 کانال: <b>{html.escape(info['title'])}</b>", f"🦄 موجودی شما: <b>{money(u['balance'])}🦄</b>",
                         f"حداقل: <b>{mn}</b> | حداکثر: <b>{mx}</b>", hint="چند استارز می‌خواهید روی این پست دریافت کنید؟ (عدد بفرستید)"),
                   reply_markup=ui.back("order:new", "❌ انصراف"))


@on_state("star_qty")
async def star_qty_input(m, state):
    q = to_int(m.text)
    mn, mx = int(db.get_float("stars_min_qty", 1)), int(db.get_float("stars_max_qty", 1000))
    if q is None or not mn <= q <= mx:
        return await core.ans(m, f"❌ تعداد باید عدد صحیح بین {mn} و {mx} باشد.")
    state.update_data(star_qty=q)
    state.set_state("star_price")
    mr = db.get_float("stars_min_reward", 1)
    await core.ans(m, panel("🦄 پاداش هر ⭐", f"حداقل پاداش مجاز: <b>{money(mr)}🦄</b> برای هر استارز",
                         core.cancel_notice() or None, hint="هر کاربر برای هر ⭐ چند 🦄 بگیرد؟ (عدد بفرستید)"),
                   reply_markup=ui.back("order:new", "❌ انصراف"))


@on_state("star_price")
async def star_price_input(m, state):
    p = to_float(m.text)
    mr = db.get_float("stars_min_reward", 1)
    if p is None or p + 1e-9 < mr or p > 100000:
        return await core.ans(m, f"❌ پاداش هر ⭐ باید حداقل {money(mr)}🦄 باشد.")
    state.update_data(star_price=p)
    state.set_state("star_desc")
    await core.ans(m, panel("📝 توضیحات", hint="یک توضیح کوتاه برای آگهی بنویسید، یا «-» بفرستید تا بدون توضیح ثبت شود."),
                   reply_markup=ui.back("order:new", "❌ انصراف"))


@on_state("star_desc")
async def star_desc_input(m, state):
    desc = "" if (m.text or "").strip() == "-" else (m.text or "").strip()[:200]
    state.update_data(star_desc=desc)
    d = state.get_data()
    t = d["star_target"]
    total = round(d["star_qty"] * d["star_price"], 6)
    u = db.user(m.from_user.id)
    enough = u["balance"] + 1e-9 >= total
    lines = [f"📣 کانال: <b>{html.escape(t['title'])}</b>", f"📎 پست: {html.escape(d['star_link'])}",
             f"⭐ تعداد استارز: <b>{d['star_qty']}</b>", f"🦄 پاداش هر ⭐: <b>{money(d['star_price'])}🦄</b>",
             f"🧾 هزینهٔ کل: <b>{money(total)}🦄</b>", f"🦄 موجودی شما: <b>{money(u['balance'])}🦄</b>"]
    if desc:
        lines.append(f"📝 {html.escape(desc)}")
    if not d.get("star_known"):
        lines.append("⚠️ ربات تعداد فعلیِ استارزِ پست را نمی‌تواند بخواند و فرض می‌کند پست <b>هنوز استارزی ندارد</b>. "
                     "اگر از قبل استارز دارد، آن‌ها هم دونیت حساب می‌شوند و پاداششان از یونی شما کم می‌شود.")
    if core.cancel_notice():
        lines.append(core.cancel_notice())
    if enough:
        rows = [[b("🟢 تأیید و انتشار", "star:ok", "success"), b("🔴 لغو", "home", "danger")]]
        hint = "با تأیید، هزینه از موجودی کم می‌شود. آگهی تا کامل شدن یا لغو توسط خودتان در کانال می‌ماند."
    else:
        rows = [[b("❌ انصراف", "home", "danger")]]
        hint = f"❌ موجودی کافی نیست؛ <b>{money(total - u['balance'])}🦄</b> کم دارید."
    await core.ans(m, panel("🧾 تأیید آگهی استارز", *lines, hint=hint), reply_markup=kb(*rows))


@cb(r"^star:ok$")
async def star_confirm(c, bot, state):
    d = state.get_data()
    if not d.get("star_target") or "star_desc" not in d:
        return await c.answer("جلسه منقضی شده؛ از اول شروع کنید.", show_alert=True)
    t = d["star_target"]
    if db.is_chat_blocked(t["id"]):
        return await c.answer("🚫 این کانال مسدود شده است.", show_alert=True)
    ok, why = await core.bot_is_admin(bot, t["id"])
    if not ok:
        return await c.answer("❌ " + why, show_alert=True)
    aid = db.star_ad_create(c.from_user.id, t["id"], t["title"], t["username"], d["star_msg"], d["star_link"], d["star_desc"],
                            d["star_qty"], d["star_price"], d.get("star_baseline", 0), tax_pct=float(d.get("star_tax", 0) or 0))
    if aid is None:
        return await c.answer("❌ موجودی کافی نیست.", show_alert=True)
    state.clear()
    posted = await core.post_star_receipt(bot, aid)
    db.audit(c.from_user.id, "star_ad_create", f"{aid}:{t['id']}/{d['star_msg']} {d['star_qty']}x{d['star_price']}")
    await core.edit(c, panel("✅ آگهی استارز ثبت شد", f"شمارهٔ آگهی: <b>#{aid}</b>",
                             f"🧾 {money(d['star_qty'] * d['star_price'] * (1 + float(d.get('star_tax', 0) or 0) / 100))}🦄 از موجودی کسر شد",
                             "📢 در کانال آگهی‌ها منتشر شد" if posted else "⚠️ کانال آگهی‌ها هنوز توسط مالک تنظیم نشده؛ آگهی منتشر نشد",
                             hint="هر کس استارز بدهد و ربات تعداد را ببیند، پاداشش از همین مبلغ پرداخت می‌شود. لغو آگهی = بازگشت باقی‌مانده."),
                    kb([b("⭐ مشاهدهٔ آگهی", f"star:mview:{aid}", "primary")], [b("🏠 منو", "home", "danger")]))
    await c.answer("✅ آگهی منتشر شد")
    await core.announce_level(bot, c.from_user.id)


@cb(r"^star:mine$")
async def star_mine(c, state):
    state.clear()
    rows = db.user_star_ads(c.from_user.id)
    if not rows:
        return await core.edit(c, panel("⭐ آگهی‌های استارز من", "هنوز آگهی استارز ثبت نکرده‌اید."),
                               kb([b("⭐ ثبت آگهی استارز", "star:new", "success")], [b("🔙 بازگشت", "mine:hub", "danger")])) or await c.answer()
    icon = {"open": "🟢", "done": "✅", "cancelled": "⛔"}
    btns = [[b(f"{icon.get(a['status'], '•')} #{a['id']} · {a['claimed']}/{a['stars']}⭐ · {a['chat_title'][:14]}", f"star:mview:{a['id']}", "primary")] for a in rows]
    await core.edit(c, panel("⭐ آگهی‌های استارز من", "برای مدیریت روی یک آگهی بزنید:"), kb(*btns, [b("🔙 بازگشت", "mine:hub", "danger")]))
    await c.answer()


def _star_manage(a, uid):
    return a["owner_id"] == uid or core.is_admin(uid)


@cb(r"^star:mview:")
async def star_mview(c):
    a = db.star_ad(int(c.data.split(":")[2]))
    if not a or not _star_manage(a, c.from_user.id):
        return await c.answer("آگهی پیدا نشد.", show_alert=True)
    extra = ""
    if a["status"] == "open":
        extra = f"\n🦄 باقی‌ماندهٔ آگهی: <b>{money((a['stars'] - a['claimed']) * a['reward'])}🦄</b> — " + ("برمی‌گردد در صورت لغو" if core.cancel_refund_ok(c.from_user.id, a["owner_id"]) else "🔥 در صورت لغو برنمی‌گردد")
    rows = []
    if a["status"] == "open":
        rows.append([b("❌ لغو و بازگشت وجه", f"star:cancel:{a['id']}", "danger")])
    rows.append([b("🔙 بازگشت", "star:mine" if a["owner_id"] == c.from_user.id else "admin:orders", "danger")])
    await core.edit(c, core.star_card_text(a) + extra, kb(*rows))
    await c.answer()


@cb(r"^star:cancel:")
async def star_cancel_ask(c):
    aid = int(c.data.split(":")[2])
    a = db.star_ad(aid)
    if not a or not _star_manage(a, c.from_user.id) or a["status"] != "open":
        return await c.answer("این آگهی قابل لغو نیست.", show_alert=True)
    await core.edit(c, panel("❌ لغو آگهی استارز", f"آگهی <b>#{aid}</b> بسته می‌شود.",
                             (f"💸 بازگشت به موجودی: <b>{money((a['stars'] - a['claimed']) * a['reward'])}🦄</b>" if core.cancel_refund_ok(c.from_user.id, a["owner_id"])
                              else f"🔥 <b>{money((a['stars'] - a['claimed']) * a['reward'])}🦄</b> برنمی‌گردد و می‌سوزد"), hint="مطمئنید؟"),
                    kb([b("🟢 بله، لغو شود", f"star:cancelok:{aid}", "danger"), b("🔙 نه", f"star:mview:{aid}", "primary")]))
    await c.answer()


@cb(r"^star:cancelok:")
async def star_cancel(c, bot):
    aid = int(c.data.split(":")[2])
    a = db.star_ad(aid)
    if not a or not _star_manage(a, c.from_user.id):
        return await c.answer("آگهی پیدا نشد.", show_alert=True)
    refund = await core.cancel_star_ad(bot, aid, f"cancel_by_{c.from_user.id}", refund_allowed=core.cancel_refund_ok(c.from_user.id, a["owner_id"]))
    if refund is None:
        return await c.answer("این آگهی قبلاً بسته شده است.", show_alert=True)
    db.audit(c.from_user.id, "star_ad_cancel", f"{aid} refund={refund}")
    await core.edit(c, panel("⛔ آگهی بسته شد", (f"💸 <b>{money(refund)}🦄</b> به موجودی صاحب آگهی برگشت." if refund > 0 else "🔥 یونی باقی‌مانده برنگشت.")),
                    ui.back("star:mine" if a["owner_id"] == c.from_user.id else "admin:orders"))
    await c.answer("✅ انجام شد")
