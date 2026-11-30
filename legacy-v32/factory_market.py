"""بازار ربات مادر: کیف پول (💎 تون و ⭐ استارز)، شارژ، برداشت، انتقال، زیرمجموعه‌گیری و پنل مالی مالک.

از main.register می‌شود؛ هیچ‌چیز مستقیم از main وارد نمی‌شود (h = ابزارهای main).
"""
import asyncio
import html
import logging
import re
import time

from aiogram import F
from aiogram.fsm.context import FSMContext
from aiogram.fsm.state import State, StatesGroup
from aiogram.types import CallbackQuery, LabeledPrice, Message, PreCheckoutQuery

import factory_ton as T
import factory_wallet as W

log = logging.getLogger("factory.market")
POLL_EVERY = 20
IDLE_FN = None            # main.py تابع «مادر بیکار است؟» را اینجا می‌گذارد؛ بیکار ← پایش واریز کندتر (۹۰ ثانیه)
_last_manual = {}


class MK(StatesGroup):
    stars_amt = State(); wd_addr = State(); wd_amt = State(); xf_to = State(); xf_amt = State()
    edit_val = State(); adj_user = State(); adj_amt = State(); plans_txt = State()


def esc(x):
    return html.escape(str(x if x is not None else ""))


def day_label(d):
    return f"{d} روزه"


# برچسب کلیدهای قیمت‌گذاری (پنل مالک)
GROUPS = {
    "build": ("🏗 قیمت ساخت ربات", [(f"build:{k}", n) for k, n in
                                   (("selfbot", "🧩 سلف‌ساز"), ("gifthunter", "🎯 شکار گیفت"),
                                    ("groupmgr", "🛡 مدیریت گروه"), ("saghipool", "🎰 ساقی‌پول"),
                                    ("mediabot", "🎬 جستجوگر مدیا"), ("anonbot", "🕵️ چت ناشناس"), ("contest", "🎁 قرعه‌کشی"),
                                    ("storebuilder", "🛒 فروشگاه‌ساز"), ("gamebot", "🎮 ربات بازی"),
                                    ("ultrabot", "🌟 استارز گیر"), ("reactionbot", "❤️ شبکه ری‌اکشن"), ("member13", "🤖 ممبرگیر"), ("uploader", "📤 آپلودر"))]),
    "pro": ("👑 قیمت سطح‌ها (افزون بر قیمت ساخت)", [("pro:selfbot_s", "🥈 سلف‌ساز نقره"), ("pro:selfbot", "🥇 سلف‌ساز طلایی"),
                                                                  ("pro:member13_s", "💼 ممبرگیر کاری"), ("pro:member13", "👑 ممبرگیر سلطنتی"), ("pro:uploader", "💳 آپلودر پولی"), ("pro:gamebot", "💳 ربات بازی پولی")]),
    "plan": ("📅 قیمت اشتراک (مدت)", [(f"plan:{d}", day_label(d)) for d in W.PLAN_DAYS]),
}
NUM_KEYS = [("ref_pct", "👥 پاداش دعوت‌کننده از هر شارژ (٪)"),
            ("wd_fee_ton", "🏦 کمیسیون برداشت 💎 (٪)"), ("wd_fee_stars", "🏦 کمیسیون برداشت ⭐ (٪)"),
            ("xf_fee_ton", "🔁 کمیسیون انتقال 💎 (٪)"), ("xf_fee_stars", "🔁 کمیسیون انتقال ⭐ (٪)"),
            ("min_wd_ton", "📉 حداقل برداشت 💎"), ("min_wd_stars", "📉 حداقل برداشت ⭐"),
            ("min_xf_ton", "📉 حداقل انتقال 💎"), ("min_xf_stars", "📉 حداقل انتقال ⭐"),
            ("min_dep_ton", "📉 حداقل شارژ 💎"), ("min_dep_stars", "📉 حداقل شارژ ⭐")]
TEXT_KEYS = [("ton_address", "👛 آدرس ولت مالک (دریافت شارژ)"), ("memo_prefix", "🔖 پیشوند ممو"), ("toncenter_key", "🔑 کلید toncenter (اختیاری)")]
KEY_LABEL = {k: n for k, n in NUM_KEYS + TEXT_KEYS}
KIND_NAMES = {b.split(":")[1]: n for b, n in GROUPS["build"][1]}
TIER_NAMES = {"normal": "پایه / رایگان", "silver": "میانی (نقره‌ای / کاری)", "pro": "بالا (طلایی / سلطنتی / پولی)"}
for _k in W.FREE_TIER_KINDS:
    KEY_LABEL[f"free_days:{_k}"] = f"🎁 روزهای رایگان {KIND_NAMES.get(_k, _k)} (۰ = دائمی)"
for g, (_, items) in GROUPS.items():
    for base, name in items:
        for cur in W.CURS:
            KEY_LABEL[f"{base}:{cur}"] = f"{name} — {W.ICON[cur]}"


def register(dp, h):
    """h: SimpleNamespace(btn, kb, panel, edit, owner_id, home_cb) از main."""
    btn, kb, panel, edit, OWNER = h.btn, h.kb, h.panel, h.edit, h.owner_id

    async def guard(c):
        if W.is_banned(c.from_user.id):
            await c.answer("🚫 دسترسی شما مسدود شده است.", show_alert=True)
            return False
        W.ensure_user(c.from_user.id)
        return True

    async def owner_only(c):
        if c.from_user.id != OWNER:
            await c.answer("فقط مالک.", show_alert=True)
            return False
        return True

    def back(to="w:menu", text="🔙 بازگشت"):
        return kb([btn(text, to, "danger")])

    async def notify(bot, uid, text, markup=None):
        try:
            await bot.send_message(uid, text, reply_markup=markup)
        except Exception:
            pass

    # ───────────── کیف پول ─────────────
    def wallet_text(uid):
        b = W.balances(uid)
        r = W.referral_stats(uid)
        return panel("💰 کیف پول", f"💎 تون: <b>{W.ton_str(b['ton'])}</b>", f"⭐ استارز: <b>{b['stars']}</b>", "",
                     f"👥 زیرمجموعه‌ها: <b>{r['count']}</b> | پاداش دریافتی: <b>{W.fmt('ton', r['earned']['ton'])}</b> و <b>{W.fmt('stars', r['earned']['stars'])}</b>",
                     hint="با موجودی کیف پول، ربات می‌سازی و اشتراک می‌خری. شارژ: تون با ممو اختصاصی، استارز با پرداخت مستقیم.")

    def wallet_kb():
        return kb([btn("➕ شارژ", "w:dep", "success"), btn("💸 برداشت", "w:wd", "primary")],
                  [btn("🔁 انتقال به کاربر", "w:xf", "primary"), btn("👥 زیرمجموعه", "w:ref", "success")],
                  [btn("📜 تراکنش‌ها", "w:hist", "primary"), btn("👛 ولت من", "w:addr", "primary")],
                  [btn("🏠 خانه", "home", "danger")])

    @dp.callback_query(F.data == "w:menu")
    async def w_menu(c: CallbackQuery, state: FSMContext):
        if not await guard(c):
            return
        await state.clear()
        await edit(c, wallet_text(c.from_user.id), wallet_kb())
        await c.answer()

    # ── شارژ ──
    @dp.callback_query(F.data == "w:dep")
    async def w_dep(c: CallbackQuery, state: FSMContext):
        if not await guard(c):
            return
        await state.clear()
        await edit(c, panel("➕ شارژ کیف پول", "💎 <b>تون</b>: واریز به آدرس مالک با ممو اختصاصی تو؛ خودکار شارژ می‌شود.",
                            "⭐ <b>استارز</b>: هر مقدار دلخواه را همین‌جا بپرداز."),
                   kb([btn("💎 شارژ با تون", "w:dep:ton", "success"), btn("⭐ شارژ با استارز", "w:dep:stars", "success")], [btn("🔙 بازگشت", "w:menu", "danger")]))
        await c.answer()

    @dp.callback_query(F.data == "w:dep:ton")
    async def w_dep_ton(c: CallbackQuery):
        if not await guard(c):
            return
        addr = W.setting("ton_address").strip()
        if not T.valid_address(addr):
            return await c.answer("شارژ با تون هنوز توسط مالک تنظیم نشده است.", show_alert=True)
        u = W.user(c.from_user.id)
        mn = W.setting("min_dep_ton")
        await edit(c, panel("💎 شارژ با تون", "۱) به این آدرس هر مقدار تون بفرست:", f"<code>{esc(addr)}</code>", "",
                            "۲) در قسمت <b>کامنت / Memo</b> دقیقاً این ممو اختصاصی تو را بنویس:", f"<code>{esc(u['memo'])}</code>", "",
                            f"حداقل: <b>{esc(mn)}</b> تون",
                            hint="⚠️ بدون ممو یا با ممو اشتباه واریز شناسایی نمی‌شود. بعد از تأیید شبکه (۱ تا ۲ دقیقه) خودکار شارژ می‌شود؛ می‌توانی «بررسی پرداخت» را هم بزنی."),
                   kb([btn("🔄 بررسی پرداخت", "w:tonchk", "success")], [btn("🔙 بازگشت", "w:dep", "danger")]))
        await c.answer()

    @dp.callback_query(F.data == "w:tonchk")
    async def w_tonchk(c: CallbackQuery):
        if not await guard(c):
            return
        if time.time() - _last_manual.get(c.from_user.id, 0) < 5:
            return await c.answer("چند ثانیه صبر کن و دوباره بزن.")
        _last_manual[c.from_user.id] = time.time()
        before = W.balance(c.from_user.id, "ton")
        try:
            await poll_once(c.bot)
        except Exception:
            return await c.answer("⚠️ اتصال به شبکهٔ تون موقتاً برقرار نشد؛ کمی بعد دوباره بزن.", show_alert=True)
        after = W.balance(c.from_user.id, "ton")
        if after > before:
            return await c.answer(f"✅ {W.ton_str(after - before)} تون اضافه شد.", show_alert=True)
        await c.answer("هنوز واریزی با ممو تو دیده نشد؛ بعد از تأیید شبکه دوباره بزن.", show_alert=True)

    @dp.callback_query(F.data == "w:dep:stars")
    async def w_dep_stars(c: CallbackQuery, state: FSMContext):
        if not await guard(c):
            return
        await state.set_state(MK.stars_amt)
        await edit(c, panel("⭐ شارژ با استارز", f"چند ⭐ می‌خواهی شارژ کنی؟ (حداقل {esc(W.setting('min_dep_stars'))})", hint="یک عدد صحیح بفرست."), back("w:dep", "❌ انصراف"))
        await c.answer()

    @dp.message(MK.stars_amt)
    async def w_stars_amt(m: Message, state: FSMContext):
        n = W.to_units("stars", m.text or "")
        mn = W.to_units("stars", W.setting("min_dep_stars")) or 1
        if not n or n < mn or n > 100000:
            return await m.answer(f"❌ عدد صحیح بین {mn} و 100000 بفرست.")
        await state.clear()
        await m.answer_invoice(title="شارژ کیف پول", description=f"شارژ {n} ⭐ در کیف پول ربات مادر", payload=f"dep:{m.from_user.id}:{n}",
                               currency="XTR", prices=[LabeledPrice(label="شارژ", amount=n)], provider_token="")

    @dp.pre_checkout_query()
    async def pre_checkout(q: PreCheckoutQuery):
        ok = (q.invoice_payload or "").startswith("dep:") and not W.is_banned(q.from_user.id)
        await q.answer(ok=ok, error_message=None if ok else "پرداخت ممکن نیست.")

    @dp.message(F.successful_payment)
    async def paid(m: Message):
        sp = m.successful_payment
        if sp.currency != "XTR" or not sp.invoice_payload.startswith("dep:"):
            return
        uid = m.from_user.id
        res = W.deposit(uid, "stars", int(sp.total_amount), "st:" + sp.telegram_payment_charge_id)
        if res is None:
            return
        await m.answer(panel("✅ شارژ موفق", f"➕ <b>{sp.total_amount}</b> ⭐ به کیف پولت اضافه شد.", f"موجودی: {W.header(uid)}"),
                       reply_markup=kb([btn("💰 کیف پول", "w:menu", "success")], [btn("🏠 خانه", "home", "danger")]))
        await after_deposit(m.bot, uid, "stars", int(sp.total_amount), res)

    async def after_deposit(bot, uid, cur, amt, res):
        if res and res.get("bonus"):
            rid, b = res["bonus"]
            await notify(bot, rid, panel("🎁 پاداش زیرمجموعه", f"یکی از دوستانت کیف پولش را شارژ کرد.", f"➕ <b>{W.human(cur, b)}</b> به حساب تو اضافه شد."))
        try:
            await bot.send_message(OWNER, f"💰 شارژ: کاربر <code>{uid}</code> — {W.human(cur, amt)}")
        except Exception:
            pass

    # ── برداشت ──
    @dp.callback_query(F.data == "w:addr")
    async def w_addr(c: CallbackQuery, state: FSMContext):
        if not await guard(c):
            return
        u = W.user(c.from_user.id)
        await state.set_state(MK.wd_addr)
        await state.update_data(after="w:menu")
        await edit(c, panel("👛 ولت من", f"آدرس ثبت‌شده: <code>{esc(u['ton_wallet']) or '—'}</code>",
                            hint="برای برداشت تون، آدرس کیف پول TON خودت را بفرست (۴۸ نویسه، مثل UQ…)."), back("w:menu", "❌ انصراف"))
        await c.answer()

    @dp.message(MK.wd_addr)
    async def w_addr_save(m: Message, state: FSMContext):
        a = (m.text or "").strip()
        if not T.valid_address(a):
            return await m.answer("❌ آدرس معتبر نیست.")
        W.set_wallet(m.from_user.id, a)
        await state.clear()
        await m.answer("✅ ولت ثبت شد.", reply_markup=kb([btn("💸 برداشت", "w:wd", "success")], [btn("💰 کیف پول", "w:menu", "primary")]))

    @dp.callback_query(F.data == "w:wd")
    async def w_wd(c: CallbackQuery, state: FSMContext):
        if not await guard(c):
            return
        await state.clear()
        fe = lambda cur: W.setting(f"wd_fee_{cur}")
        await edit(c, panel("💸 برداشت", f"💎 تون — کمیسیون {esc(fe('ton'))}٪ | حداقل {esc(W.setting('min_wd_ton'))}",
                            f"⭐ استارز — کمیسیون {esc(fe('stars'))}٪ | حداقل {esc(W.setting('min_wd_stars'))}",
                            hint="درخواست به مالک می‌رسد و بعد از پرداخت اطلاع می‌دهیم. اگر رد شود، مبلغ برمی‌گردد."),
                   kb([btn("💎 برداشت تون", "w:wd:ton", "success"), btn("⭐ برداشت استارز", "w:wd:stars", "success")], [btn("🔙 بازگشت", "w:menu", "danger")]))
        await c.answer()

    @dp.callback_query(F.data.regexp(r"^w:wd:(ton|stars)$"))
    async def w_wd_cur(c: CallbackQuery, state: FSMContext):
        if not await guard(c):
            return
        cur = c.data.split(":")[2]
        u = W.user(c.from_user.id)
        if cur == "ton" and not T.valid_address(u["ton_wallet"] or ""):
            return await c.answer("اول از «👛 ولت من» آدرس کیف پول تون را ثبت کن.", show_alert=True)
        await state.set_state(MK.wd_amt)
        await state.update_data(cur=cur)
        await edit(c, panel(f"💸 برداشت {W.NAME[cur]}", f"موجودی: <b>{W.human(cur, W.balance(c.from_user.id, cur))}</b>",
                            hint="مقدار برداشت را بفرست."), back("w:wd", "❌ انصراف"))
        await c.answer()

    @dp.message(MK.wd_amt)
    async def w_wd_amt(m: Message, state: FSMContext):
        d = await state.get_data()
        cur = d["cur"]
        amt = W.to_units(cur, m.text or "")
        if not amt:
            return await m.answer("❌ مقدار نامعتبر است.")
        u = W.user(m.from_user.id)
        ok, msg, wid = W.request_withdraw(m.from_user.id, cur, amt, u["ton_wallet"] if cur == "ton" else "")
        if not ok:
            return await m.answer("❌ " + msg)
        await state.clear()
        w = W.withdrawal(wid)
        await m.answer(panel("✅ درخواست برداشت ثبت شد", f"شماره: <b>#{wid}</b>", f"مبلغ: <b>{W.human(cur, w['amount'])}</b> | کمیسیون: {W.human(cur, w['fee'])}",
                             f"دریافتی: <b>{W.human(cur, w['net'])}</b>", hint="بعد از پرداخت مالک به تو اطلاع می‌دهیم."),
                       reply_markup=kb([btn("💰 کیف پول", "w:menu", "primary")]))
        lines = [f"💸 <b>درخواست برداشت #{wid}</b>", f"👤 کاربر: <code>{m.from_user.id}</code>", f"💰 {W.human(cur, w['amount'])} | کمیسیون {W.human(cur, w['fee'])} | <b>پرداخت: {W.human(cur, w['net'])}</b>"]
        if cur == "ton":
            lines.append(f"👛 آدرس: <code>{esc(w['address'])}</code>")
        lines += ["", "🔎 <b>منشأ این مبلغ:</b>", *W.trace_lines(w["trace"], cur)]
        await notify(m.bot, OWNER, "\n".join(lines), kb([btn("✅ پرداخت شد", f"mk:wdok:{wid}", "success"), btn("❌ رد و بازگشت", f"mk:wdno:{wid}", "danger")]))

    # ── انتقال ──
    @dp.callback_query(F.data == "w:xf")
    async def w_xf(c: CallbackQuery, state: FSMContext):
        if not await guard(c):
            return
        await state.clear()
        await edit(c, panel("🔁 انتقال به کاربر", f"💎 کمیسیون {esc(W.setting('xf_fee_ton'))}٪ | ⭐ کمیسیون {esc(W.setting('xf_fee_stars'))}٪",
                            hint="گیرنده باید ربات را استارت کرده باشد. ارز را انتخاب کن."),
                   kb([btn("💎 تون", "w:xf:ton", "success"), btn("⭐ استارز", "w:xf:stars", "success")], [btn("🔙 بازگشت", "w:menu", "danger")]))
        await c.answer()

    @dp.callback_query(F.data.regexp(r"^w:xf:(ton|stars)$"))
    async def w_xf_cur(c: CallbackQuery, state: FSMContext):
        if not await guard(c):
            return
        await state.set_state(MK.xf_to)
        await state.update_data(cur=c.data.split(":")[2])
        await edit(c, panel("🔁 انتقال", hint="آیدی عددی گیرنده را بفرست."), back("w:xf", "❌ انصراف"))
        await c.answer()

    @dp.message(MK.xf_to)
    async def w_xf_to(m: Message, state: FSMContext):
        t = (m.text or "").strip()
        if not t.isdigit() or not W.user(int(t)):
            return await m.answer("❌ این آیدی پیدا نشد (گیرنده باید ربات را استارت کرده باشد).")
        await state.update_data(to=int(t))
        await state.set_state(MK.xf_amt)
        d = await state.get_data()
        await m.answer(panel("🔁 مقدار", f"گیرنده: <code>{t}</code>", f"موجودی: <b>{W.human(d['cur'], W.balance(m.from_user.id, d['cur']))}</b>", hint="مقدار انتقال را بفرست."))

    @dp.message(MK.xf_amt)
    async def w_xf_amt(m: Message, state: FSMContext):
        d = await state.get_data()
        cur = d["cur"]
        amt = W.to_units(cur, m.text or "")
        if not amt:
            return await m.answer("❌ مقدار نامعتبر است.")
        ok, msg, net, fee = W.transfer(m.from_user.id, d["to"], cur, amt)
        if not ok:
            return await m.answer("❌ " + msg)
        await state.clear()
        await m.answer(panel("✅ انتقال انجام شد", f"به: <code>{d['to']}</code>", f"مبلغ: {W.human(cur, amt)} | کمیسیون: {W.human(cur, fee)}", f"رسیده به گیرنده: <b>{W.human(cur, net)}</b>"),
                       reply_markup=kb([btn("💰 کیف پول", "w:menu", "primary")]))
        await notify(m.bot, d["to"], panel("📥 انتقال دریافت شد", f"از: <code>{m.from_user.id}</code>", f"➕ <b>{W.human(cur, net)}</b>"))

    # ── زیرمجموعه و تاریخچه ──
    @dp.callback_query(F.data == "w:ref")
    async def w_ref(c: CallbackQuery):
        if not await guard(c):
            return
        me = await c.bot.get_me()
        r = W.referral_stats(c.from_user.id)
        link = f"https://t.me/{me.username}?start=ref_{c.from_user.id}"
        await edit(c, panel("👥 زیرمجموعه‌گیری", f"هر کس با لینک تو وارد شود و کیف پولش را شارژ کند، <b>{esc(W.setting('ref_pct'))}٪</b> همان مبلغ به تو می‌رسد (به همان ارز).",
                            f"مثال: دوستت ۵۰۰ تون شارژ کند، تو ۵۰ تون می‌گیری.", "",
                            f"👥 زیرمجموعه‌ها: <b>{r['count']}</b>", f"🎁 پاداش تا الان: {W.fmt('ton', r['earned']['ton'])} | {W.fmt('stars', r['earned']['stars'])}", "",
                            "🔗 لینک اختصاصی تو:", f"<code>{link}</code>",
                            hint="لینک را در گروه‌ها و کانال‌هایت پخش کن."), back())
        await c.answer()

    @dp.callback_query(F.data == "w:hist")
    async def w_hist(c: CallbackQuery):
        if not await guard(c):
            return
        names = {"deposit": "شارژ", "referral": "پاداش زیرمجموعه", "transfer_in": "دریافت انتقال", "transfer_out": "انتقال", "purchase": "خرید",
                 "refund": "بازگشت وجه", "withdraw_hold": "برداشت", "withdraw_reject": "رد برداشت", "admin_add": "شارژ مدیر", "admin_sub": "کسر مدیر",
                 "commission": "کمیسیون"}
        rows = W.history(c.from_user.id, 12)
        lines = [f"{'➕' if r['amount'] > 0 else '➖'} <b>{W.human(r['cur'], abs(r['amount']))}</b> — {names.get(r['kind'], r['kind'])} <code>{r['created_at'][5:10]}</code>" for r in rows]
        await edit(c, panel("📜 تراکنش‌ها", *(lines or ["هنوز تراکنشی نداری."])), back())
        await c.answer()

    # ───────────── پنل مالی مالک ─────────────
    @dp.callback_query(F.data == "mk:menu")
    async def mk_menu(c: CallbackQuery, state: FSMContext):
        if not await owner_only(c):
            return
        await state.clear()
        t = W.totals()
        pub = W.setting("public_mode") == "1"
        await edit(c, panel("🏦 مدیریت مالی و بازار", f"👥 کاربران کیف پول: <b>{t['users']}</b>",
                            f"💰 مجموع موجودی کاربران: {W.fmt('ton', t['balances']['ton'])} | {W.fmt('stars', t['balances']['stars'])}",
                            f"📥 مجموع شارژها: {W.fmt('ton', t['deposits']['ton'])} | {W.fmt('stars', t['deposits']['stars'])}",
                            f"💸 برداشت در انتظار: <b>{t['pending']}</b>", f"🌐 ربات مادر: <b>{'عمومی (همه می‌سازند)' if pub else 'خصوصی (فقط افراد مجاز)'}</b>", "",
                            "📥 <b>برداشت‌ها</b> — تأیید یا رد درخواست‌ها · 👤 <b>کاربر</b> — موجودی و مسدودی",
                            "🏗 <b>ساخت</b> قیمت ساخت هر ربات · 👑 <b>سطح‌ها</b> قیمت حرفه‌ای/نقره/طلایی · 📅 <b>اشتراک</b> قیمت هر مدت",
                            "⚙️ <b>ولت و کمیسیون</b> — آدرس دریافت، پاداش دعوت، کارمزدها، حداقل‌ها",
                            hint="قیمت ۰ = رایگان / تعیین‌نشده."),
                   kb([btn(f"📥 برداشت‌ها ({t['pending']})", "mk:wd", "danger" if t["pending"] else "primary"), btn("👤 کاربر", "mk:user", "primary")],
                      [btn("🏗 ساخت", "mk:g:build", "success"), btn("👑 سطح‌ها", "mk:g:pro", "success"), btn("📅 اشتراک", "mk:g:plan", "success")],
                      [btn("🧩 پلن‌های هر ربات (مدت + قیمت)", "mk:pl", "success")],
                      [btn("⚙️ ولت و کمیسیون", "mk:g:gen", "primary"), btn("🌐 عمومی ← خصوصی" if pub else "🔒 خصوصی ← عمومی", "mk:pub", "primary")],
                      [btn("🏠 خانه", "home", "danger")]))
        await c.answer()

    @dp.callback_query(F.data == "mk:pub")
    async def mk_pub(c: CallbackQuery, state: FSMContext):
        if not await owner_only(c):
            return
        W.set_setting("public_mode", "0" if W.setting("public_mode") == "1" else "1")
        await mk_menu(c, state)

    @dp.callback_query(F.data.startswith("mk:g:"))
    async def mk_group(c: CallbackQuery, state: FSMContext):
        if not await owner_only(c):
            return
        await state.clear()
        g = c.data.split(":")[2]
        rows = []
        if g == "gen":
            title = "👛 ولت و کمیسیون‌ها"
            for k, n in TEXT_KEYS + NUM_KEYS:
                v = W.setting(k)
                shown = (v[:10] + "…") if k == "toncenter_key" and v else (v or "—")
                rows.append([btn(f"{n}: {shown}", f"mk:e:{k}", "primary")])
        else:
            title, items = GROUPS[g]
            for base, name in items:
                rows.append([btn(f"{name} | 💎 {W.setting(base + ':ton')} | ⭐ {W.setting(base + ':stars')}", f"mk:gi:{base}", "primary")])
        await edit(c, panel(title, hint="روی یک مورد بزن و مقدار جدید بفرست. قیمت ۰ = تعیین نشده/رایگان."), kb(*rows, [btn("🔙 بازگشت", "mk:menu", "danger")]))
        await c.answer()

    @dp.callback_query(F.data.startswith("mk:gi:"))
    async def mk_item(c: CallbackQuery):
        if not await owner_only(c):
            return
        base = c.data[len("mk:gi:"):]
        g = base.split(":")[0]
        await edit(c, panel(esc(KEY_LABEL.get(base + ":ton", base).rsplit(" — ", 1)[0]), f"💎 تون: <b>{esc(W.setting(base + ':ton'))}</b>", f"⭐ استارز: <b>{esc(W.setting(base + ':stars'))}</b>"),
                   kb([btn("✏️ قیمت 💎", f"mk:e:{base}:ton", "success"), btn("✏️ قیمت ⭐", f"mk:e:{base}:stars", "success")], [btn("🔙 بازگشت", f"mk:g:{g}", "danger")]))
        await c.answer()

    @dp.callback_query(F.data.startswith("mk:e:"))
    async def mk_edit(c: CallbackQuery, state: FSMContext):
        if not await owner_only(c):
            return
        key = c.data[len("mk:e:"):]
        if key not in W.DEFAULTS:
            return await c.answer("نامعتبر.", show_alert=True)
        await state.set_state(MK.edit_val)
        await state.update_data(key=key)
        await edit(c, panel("✏️ ویرایش", esc(KEY_LABEL.get(key, key)), f"مقدار فعلی: <code>{esc(W.setting(key)) or '—'}</code>",
                            hint="مقدار جدید را بفرست. (برای پاک کردن متن: «-»)"), back("mk:menu", "❌ انصراف"))
        await c.answer()

    @dp.message(MK.edit_val)
    async def mk_edit_save(m: Message, state: FSMContext):
        if m.from_user.id != OWNER:
            return await state.clear()
        key = (await state.get_data())["key"]
        v = (m.text or "").strip()
        if key in dict(TEXT_KEYS):
            if v == "-":
                v = ""
            if key == "ton_address" and v and not T.valid_address(v):
                return await m.answer("❌ آدرس TON معتبر نیست.")
            if key == "memo_prefix" and not re.fullmatch(r"[A-Za-z0-9]{2,8}", v):
                return await m.answer("❌ پیشوند باید ۲ تا ۸ حرف/عدد انگلیسی باشد.")
            v = v.upper() if key == "memo_prefix" else v
        else:
            cur = "stars" if key.endswith(":stars") or key.endswith("_stars") else "ton"
            try:
                f = float(v.replace(",", "."))
                assert f >= 0
            except Exception:
                return await m.answer("❌ عدد نامعتبر است.")
            if cur == "stars" and not (key.endswith("_pct") or "fee" in key) and f != int(f):
                return await m.answer("❌ استارز باید عدد صحیح باشد.")
            if ("fee" in key or key == "ref_pct") and f > 100:
                return await m.answer("❌ درصد حداکثر ۱۰۰ است.")
            v = v.replace(",", ".")
        W.set_setting(key, v)
        await state.clear()
        await m.answer("✅ ذخیره شد.", reply_markup=kb([btn("🏦 مدیریت مالی", "mk:menu", "primary")]))


    # ── پلن‌های هر ربات × هر سطح (مدت و قیمت دلخواه) ──
    def plans_text(kind, tier):
        rows = W.tier_plans_raw(kind, tier)
        if not rows:
            return "— (ثبت نشده؛ قیمت عمومی مدت‌ها استفاده می‌شود)"
        return "\n".join(f"• {o['days']} روز — 💎 {W.ton_str(o['ton'])} | ⭐ {o['stars']}" for o in rows)

    @dp.callback_query(F.data == "mk:pl")
    async def mk_plans(c: CallbackQuery, state: FSMContext):
        if not await owner_only(c):
            return
        await state.clear()
        ks = list(KIND_NAMES.items())
        rows = [[btn(n, f"mk:pk:{k}", "primary") for k, n in ks[i:i + 2]] for i in range(0, len(ks), 2)]
        await edit(c, panel("🧩 پلن‌های هر ربات", "اول نوع ربات را انتخاب کن؛ بعد سطح (پایه/میانی/بالا) و برای هر سطح مدت‌ها و قیمت‌های دلخواه را بنویس.",
                            "قیمت هر ردیف = قیمت کامل همان سطح برای همان مدت (جدا از «هزینهٔ ساخت» یک‌بارهٔ ربات).",
                            hint="هر ربات و هر سطحش مدت و قیمت مستقل دارد؛ دیگر قیمت عمومی مشترک نیست."),
                   kb(*rows, [btn("🔙 بازگشت", "mk:menu", "danger")]))
        await c.answer()

    @dp.callback_query(F.data.startswith("mk:pk:"))
    async def mk_plans_kind(c: CallbackQuery, state: FSMContext):
        if not await owner_only(c):
            return
        await state.clear()
        kind = c.data.split(":")[2]
        if kind not in KIND_NAMES:
            return await c.answer("نامعتبر.", show_alert=True)
        rows = [[btn(f"{TIER_NAMES[t] if len(W.tiers_of(kind)) > 1 else 'پلن‌ها'}", f"mk:pt:{kind}:{t}", "primary")] for t in W.tiers_of(kind)]
        if kind in W.FREE_TIER_KINDS:
            rows.append([btn(f"🎁 روزهای رایگان: {W.free_days(kind) or 'دائمی'}", f"mk:e:free_days:{kind}", "success")])
        await edit(c, panel(f"🧩 {KIND_NAMES[kind]}", "سطحی را برای ویرایش مدت/قیمت انتخاب کن." if len(W.tiers_of(kind)) > 1 else "پلن‌های این ربات را ویرایش کن."),
                   kb(*rows, [btn("🔙 بازگشت", "mk:pl", "danger")]))
        await c.answer()

    @dp.callback_query(F.data.startswith("mk:pt:"))
    async def mk_plans_tier(c: CallbackQuery, state: FSMContext):
        if not await owner_only(c):
            return
        await state.clear()
        _, _, kind, tier = c.data.split(":")
        if kind not in KIND_NAMES or tier not in W.tiers_of(kind):
            return await c.answer("نامعتبر.", show_alert=True)
        free = kind in W.FREE_TIER_KINDS and tier == "normal"
        await edit(c, panel(f"🧩 {KIND_NAMES[kind]} — {TIER_NAMES[tier]}", plans_text(kind, tier) if not free else "این سطح رایگان است؛ فقط «روزهای رایگان» را می‌توان تنظیم کرد.",
                            hint="«✏️ ویرایش» را بزن و هر مدت را در یک خط بنویس: روز، قیمت تون، قیمت استارز. مثال:\n30 1.5 200\n90 4 500\n(بدون یکی از قیمت‌ها = ۰)"),
                   kb(*([] if free else [[btn("✏️ ویرایش مدت‌ها و قیمت‌ها", f"mk:pe:{kind}:{tier}", "success"), btn("🗑 پاک‌کردن", f"mk:pd:{kind}:{tier}", "danger")]]),
                      [btn("🔙 بازگشت", f"mk:pk:{kind}", "danger")]))
        await c.answer()

    @dp.callback_query(F.data.startswith("mk:pd:"))
    async def mk_plans_del(c: CallbackQuery, state: FSMContext):
        if not await owner_only(c):
            return
        _, _, kind, tier = c.data.split(":")
        try:
            W.set_tier_plans(kind, tier, [])
        except ValueError as e:
            return await c.answer(str(e), show_alert=True)
        await c.answer("پاک شد.")
        await mk_plans_tier(c.model_copy(update={"data": f"mk:pt:{kind}:{tier}"}), state)

    @dp.callback_query(F.data.startswith("mk:pe:"))
    async def mk_plans_edit(c: CallbackQuery, state: FSMContext):
        if not await owner_only(c):
            return
        _, _, kind, tier = c.data.split(":")
        if kind not in KIND_NAMES or tier not in W.tiers_of(kind):
            return await c.answer("نامعتبر.", show_alert=True)
        await state.set_state(MK.plans_txt)
        await state.update_data(kind=kind, tier=tier)
        await edit(c, panel(f"✏️ {KIND_NAMES[kind]} — {TIER_NAMES[tier]}", "فهرست فعلی:", plans_text(kind, tier), "",
                            "فهرست جدید را بفرست؛ هر خط یک مدت: <code>روز تون استارز</code>",
                            "<code>30 1.5 200</code>\n<code>90 4 500</code>\n<code>7 0 40</code>  ← فقط استارز",
                            hint="فهرست قبلی کامل جایگزین می‌شود."), back(f"mk:pt:{kind}:{tier}", "❌ انصراف"))
        await c.answer()

    @dp.message(MK.plans_txt)
    async def mk_plans_save(m: Message, state: FSMContext):
        if m.from_user.id != OWNER:
            return await state.clear()
        d = await state.get_data()
        items = []
        for ln in (m.text or "").replace("،", " ").splitlines():
            ln = ln.strip()
            if not ln:
                continue
            parts = ln.split()
            if len(parts) < 2:
                return await m.answer("❌ هر خط باید «روز تون استارز» باشد. دوباره بفرست.")
            items.append({"days": parts[0], "ton": parts[1] if parts[1] != "-" else "0", "stars": parts[2] if len(parts) > 2 and parts[2] != "-" else "0"})
        try:
            W.set_tier_plans(d["kind"], d["tier"], items)
        except ValueError as e:
            return await m.answer(f"❌ {e}. دوباره بفرست.")
        await state.clear()
        await m.answer("✅ ذخیره شد.\n" + plans_text(d["kind"], d["tier"]), reply_markup=kb([btn("🔙 ادامه", f"mk:pt:{d['kind']}:{d['tier']}", "primary")]))

    # برداشت‌ها
    @dp.callback_query(F.data == "mk:wd")
    async def mk_wd(c: CallbackQuery):
        if not await owner_only(c):
            return
        ws = W.pending_withdrawals()
        btns = [[btn(f"#{w['id']} · {w['user_id']} · {W.human(w['cur'], w['net'])}", f"mk:wdv:{w['id']}", "danger")] for w in ws]
        await edit(c, panel("📥 برداشت‌های در انتظار", *(["موردی نیست."] if not ws else [f"تعداد: <b>{len(ws)}</b>"])), kb(*btns, [btn("🔙 بازگشت", "mk:menu", "danger")]))
        await c.answer()

    def wd_text(w):
        lines = [f"💸 <b>برداشت #{w['id']}</b> — {w['status']}", f"👤 <code>{w['user_id']}</code>",
                 f"💰 {W.human(w['cur'], w['amount'])} | کمیسیون {W.human(w['cur'], w['fee'])} | <b>پرداخت: {W.human(w['cur'], w['net'])}</b>"]
        if w["cur"] == "ton":
            lines.append(f"👛 <code>{esc(w['address'])}</code>")
        return "\n".join(lines + ["", "🔎 <b>منشأ:</b>", *W.trace_lines(w["trace"], w["cur"])])

    @dp.callback_query(F.data.startswith("mk:wdv:"))
    async def mk_wd_view(c: CallbackQuery):
        if not await owner_only(c):
            return
        w = W.withdrawal(int(c.data.split(":")[2]))
        if not w:
            return await c.answer("پیدا نشد.", show_alert=True)
        mk = kb([btn("✅ پرداخت شد", f"mk:wdok:{w['id']}", "success"), btn("❌ رد و بازگشت", f"mk:wdno:{w['id']}", "danger")], [btn("🔙 بازگشت", "mk:wd", "danger")]) if w["status"] == "pending" else back("mk:wd")
        await edit(c, wd_text(w), mk)
        await c.answer()

    @dp.callback_query(F.data.regexp(r"^mk:wd(ok|no):\d+$"))
    async def mk_wd_decide(c: CallbackQuery):
        if not await owner_only(c):
            return
        approve = c.data.startswith("mk:wdok:")
        w = W.decide_withdraw(int(c.data.split(":")[2]), approve)
        if not w:
            return await c.answer("این درخواست قبلاً تعیین تکلیف شده.", show_alert=True)
        await notify(c.bot, w["user_id"], panel("✅ برداشت پرداخت شد" if approve else "❌ برداشت رد شد",
                                               f"درخواست #{w['id']} — {W.human(w['cur'], w['net'] if approve else w['amount'])}",
                                               hint=None if approve else "مبلغ به کیف پولت برگشت."))
        await c.answer("✅ ثبت شد", show_alert=False)
        try:
            await c.message.edit_text(wd_text(w), reply_markup=None)
        except Exception:
            pass

    # مدیریت کاربر
    @dp.callback_query(F.data == "mk:user")
    async def mk_user(c: CallbackQuery, state: FSMContext):
        if not await owner_only(c):
            return
        await state.set_state(MK.adj_user)
        await edit(c, panel("👤 مدیریت کاربر", hint="آیدی عددی کاربر را بفرست."), back("mk:menu", "❌ انصراف"))
        await c.answer()

    @dp.message(MK.adj_user)
    async def mk_user_id(m: Message, state: FSMContext):
        if m.from_user.id != OWNER:
            return await state.clear()
        t = (m.text or "").strip()
        if not t.isdigit() or not W.user(int(t)):
            return await m.answer("❌ این کاربر در کیف پول ثبت نشده است.")
        await state.clear()
        await show_user(m, int(t))

    async def show_user(target, uid):
        u = W.user(uid)
        b = W.balances(uid)
        r = W.referral_stats(uid)
        await target.answer(panel("👤 کاربر", f"🆔 <code>{uid}</code> | وضعیت: {'🚫 مسدود' if u['banned'] else '✅ فعال'}",
                                  f"💎 {W.ton_str(b['ton'])} | ⭐ {b['stars']}", f"👛 <code>{esc(u['ton_wallet']) or '—'}</code>",
                                  f"دعوت‌کننده: <code>{u['ref_by'] or '—'}</code> | زیرمجموعه: {r['count']}"),
                           reply_markup=kb([btn("➕ شارژ 💎", f"mk:adj:{uid}:ton:1", "success"), btn("➖ کسر 💎", f"mk:adj:{uid}:ton:-1", "danger")],
                                           [btn("➕ شارژ ⭐", f"mk:adj:{uid}:stars:1", "success"), btn("➖ کسر ⭐", f"mk:adj:{uid}:stars:-1", "danger")],
                                           [btn("✅ آزاد کردن" if u["banned"] else "🚫 مسدود", f"mk:ban:{uid}", "danger")], [btn("🏦 مدیریت مالی", "mk:menu", "primary")]))

    @dp.callback_query(F.data.startswith("mk:ban:"))
    async def mk_ban(c: CallbackQuery):
        if not await owner_only(c):
            return
        uid = int(c.data.split(":")[2])
        if uid == OWNER:
            return await c.answer("مالک قابل مسدود شدن نیست.", show_alert=True)
        W.set_banned(uid, not W.is_banned(uid))
        await c.answer("انجام شد")
        await show_user(c.message, uid)

    @dp.callback_query(F.data.startswith("mk:adj:"))
    async def mk_adj(c: CallbackQuery, state: FSMContext):
        if not await owner_only(c):
            return
        _, _, uid, cur, sign = c.data.split(":")
        await state.set_state(MK.adj_amt)
        await state.update_data(uid=int(uid), cur=cur, sign=int(sign))
        await c.message.answer(panel("مقدار را بفرست", f"{'شارژ' if sign == '1' else 'کسر'} {W.NAME[cur]} برای <code>{uid}</code>"))
        await c.answer()

    @dp.message(MK.adj_amt)
    async def mk_adj_amt(m: Message, state: FSMContext):
        if m.from_user.id != OWNER:
            return await state.clear()
        d = await state.get_data()
        amt = W.to_units(d["cur"], m.text or "")
        if not amt:
            return await m.answer("❌ مقدار نامعتبر است.")
        ok = W.admin_adjust(d["uid"], d["cur"], amt * d["sign"], OWNER)
        await state.clear()
        await m.answer("✅ انجام شد." if ok else "❌ موجودی کاربر کافی نیست.", reply_markup=kb([btn("🏦 مدیریت مالی", "mk:menu", "primary")]))
        if ok:
            await notify(m.bot, d["uid"], f"{'➕' if d['sign'] > 0 else '➖'} مدیر {W.human(d['cur'], amt)} {'به کیف پولت اضافه' if d['sign'] > 0 else 'از کیف پولت کم'} کرد.")

    # ───────────── دریافت خودکار واریز تون ─────────────
    async def process_txs(bot, txs):
        prefix = (W.setting("memo_prefix") or "SBF").upper() + "-"
        min_ton = W.to_units("ton", W.setting("min_dep_ton")) or 0
        n = 0
        for tx_ in txs:
            p = T.parse_incoming(tx_)
            if not p:
                continue
            hsh, value, comment, _ut = p
            memo = comment.strip().upper()
            if not memo.startswith(prefix) or W.deposit_seen("ton:" + hsh):
                continue
            u = W.user_by_memo(memo)
            if not u or u["banned"] or value < min_ton:
                if W.unmatched("ton:" + hsh, value, comment):
                    await notify(bot, OWNER, f"💎 واریز بدون تطبیق/کمتر از حداقل: <b>{W.ton_str(value)}</b> تون\nکامنت: <code>{esc(comment[:60]) or '-'}</code>\nهش: <code>{hsh[:20]}…</code>\nدر صورت نیاز از «مدیریت کاربر» دستی شارژ کنید.")
                continue
            res = W.deposit(u["user_id"], "ton", value, "ton:" + hsh, memo)
            if res is None:
                continue
            n += 1
            await notify(bot, u["user_id"], panel("💎 شارژ موفق", f"واریز: <b>{W.ton_str(value)}</b> تون", f"موجودی: {W.header(u['user_id'])}"),
                         kb([btn("💰 کیف پول", "w:menu", "success")]))
            await after_deposit(bot, u["user_id"], "ton", value, res)
        return n

    async def poll_once(bot):
        addr = W.setting("ton_address").strip()
        if not T.valid_address(addr):
            return 0
        txs = await T.fetch_txs(addr, key=W.setting("toncenter_key"))
        return await process_txs(bot, txs)

    async def poll_loop(bot):
        while True:
            try:
                await poll_once(bot)
            except asyncio.CancelledError:
                raise
            except Exception as e:
                log.warning("ton poll failed: %s", e)
            try:
                import factory_shop
                await asyncio.to_thread(factory_shop.sync_groupmgr)
            except asyncio.CancelledError:
                raise
            except Exception as e:
                log.warning("groupmgr sync failed: %s", e)
            await asyncio.sleep(POLL_EVERY * (4.5 if (IDLE_FN and IDLE_FN()) else 1))

    return poll_loop
