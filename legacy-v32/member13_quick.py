"""سفارش سریع: بسته‌های آماده برای ممبر، ری‌اکشن و دونیت استارز (کمترین تعداد دکمه برای کاربر).

این ماژول فقط «جلوی» فلوهای موجود است: داده‌ها را با همان کلیدهایی پر می‌کند که تأییدکننده‌های قبلی
(order:ok / rx:confirm / star:ok) می‌خوانند؛ پس ثبت، کسر یونی، انتشار و بازگشت وجه همان منطق آزمایش‌شده را دارند.
قیمت و مالیات (٪) را مالک تعیین می‌کند. مالیات از موجودی کم می‌شود ولی به عضوها/دونیت‌کنندگان نمی‌رسد (سوخت) و برنمی‌گردد.
"""
import html
import logging

import member13_core as core
import member13_db as db
import member13_handlers as H
import member13_ui as ui
from member13_core import reaction_target
from member13_router import cb, on_state
from member13_ui import b, kb, money, panel

log = logging.getLogger("member13.quick")


def packs(key, default):
    out = []
    for x in str(db.get_setting(key, default) or default).replace("،", ",").split(","):
        x = x.strip()
        if x.isdigit() and int(x) > 0:
            out.append(int(x))
    return out[:4] or [int(x) for x in default.split(",")]


def tax(key):
    return max(0.0, db.get_float(key, 0))


def with_tax(pool, pct):
    return round(pool * (1 + pct / 100), 6)


def member_cost(n):
    return with_tax(n * db.get_float("qm_price", 1), tax("qm_tax_pct"))


def rx_cost(n, premium):
    return with_tax(H.rx_price10(premium) / 10 * n, tax("reaction_tax_pct"))


def star_cost(n):
    return with_tax(n * db.get_float("quick_star_price", 1), tax("star_tax_pct"))


def balance(uid):
    u = db.user(uid)
    return float(u["balance"]) if u else 0.0


def tax_line(pct):
    return f"🏛 مالیات: <b>{money(pct)}٪</b> (سوخت می‌شود)" if pct > 0 else None


def short_msg(need, have):
    return f"موجودی کافی نیست؛ {money(need - have)}🦄 کم داری.\nاز «🎁 یونی بگیر» یونی جمع کن."


def row_of(prefix, values):
    return [b(str(v), f"{prefix}{v}", "success") for v in values]


def bottom(back):
    return [b("🔙 برگشت", back, "danger")] + ([b("✍️ دلخواه", "order:custom", "primary")] if db.plan() != "free" else [])


# ───────────────────────── پنل «دلخواه» ─────────────────────────
@cb(r"^order:custom$")
async def order_custom(c, bot, state):
    state.clear()
    if not await H.require_gate(c, bot):
        return
    rows = [[b("👥 ممبر (تعداد و قیمت دلخواه)", "order:member", "success")]]
    if H.reactions_enabled():
        rows.append([b("❤️ ری‌اکشن (تعداد دلخواه)", "order:rx", "primary")])
    if db.flag("stars_enabled"):
        rows.append([b("⭐ دونیت استارز (تعداد و پاداش دلخواه)", "star:new", "primary")])
    rows.append([b("🔙 برگشت", "order:new", "danger")])
    await core.edit(c, panel("✍️ ثبت آگهی دلخواه",
                             "اینجا همه‌چیز دست خودته: <b>تعداد</b> و <b>قیمت</b> را خودت تعیین می‌کنی (در محدودهٔ مجاز).",
                             "👥 ممبر — پاداش هر عضو را تو می‌گذاری",
                             "⭐ استارز — پاداش هر دونیت را تو می‌گذاری",
                             hint="سریع‌تر می‌خواهی؟ برگرد و از بسته‌های آماده استفاده کن."), kb(*rows))
    await c.answer()


# ───────────────────────── ممبر ─────────────────────────
@cb(r"^qm:menu$")
async def qm_menu(c, bot, state):
    state.clear()
    if not await H.require_gate(c, bot):
        return
    pk = packs("qm_packs", "10,25,100")
    pct = tax("qm_tax_pct")
    mins = int(db.get_float("repost_minutes", 60))
    lines = [f"👥 <b>{n}</b> ممبر ← <b>{money(member_cost(n))}🦄</b>" for n in pk]
    lines += ["", tax_line(pct) or None]
    if mins > 0:
        lines.append(f"🔁 آگهی‌های ۱۰۰ ممبر و بالاتر تا کامل شدن هر {mins} دقیقه دوباره در کانال آگهی‌ها منتشر می‌شود.")
    await core.edit(c, panel("👥 خرید ممبر", f"🦄 موجودی تو: <b>{money(balance(c.from_user.id))}🦄</b>", "", *lines,
                             hint="تعداد را بزن؛ بعد فقط آیدی کانال یا گروهت را می‌فرستی."),
                    kb(row_of("qm:p:", pk), bottom("order:new")))
    await c.answer()


@cb(r"^qm:p:\d+$")
async def qm_pick(c, bot, state):
    n = int(c.data.split(":")[2])
    if n not in packs("qm_packs", "10,25,100"):
        return await c.answer("این بسته دیگر موجود نیست.", show_alert=True)
    if not await H.require_gate(c, bot):
        return
    cost = member_cost(n)
    have = balance(c.from_user.id)
    if have + 1e-9 < cost:
        return await c.answer("❌ " + short_msg(cost, have), show_alert=True)
    state.clear()
    state.update_data(qm_n=n)
    state.set_state("qm_target")
    uname = await core.bot_username(bot)
    await core.edit(c, panel(f"🎯 کانال یا گروه برای {n} ممبر",
                             "آیدی کانال یا گروهت را بفرست. نمونه: <code>@mr3gi</code>",
                             f"⚠️ ربات باید در آن <b>ادمین</b> باشد: @{uname}" if uname else "⚠️ ربات باید در آن <b>ادمین</b> باشد.",
                             "👇 با دکمه‌های زیر کانال یا گروه‌های خودت را بیاور و ربات را با یک لمس ادمین کن.",
                             hint="✅ اگر ربات از قبل ادمین است، فقط آیدی یا لینک را بفرست."),
                    ui.add_bot_kb(uname, [[b("🔙 برگشت", "qm:menu", "danger")]]))
    await c.answer()


async def _qm_check(bot, reply, state, uid, info):
    """مقصد را بررسی می‌کند و صفحهٔ تأیید را نشان می‌دهد. True اگر همه‌چیز درست بود."""
    d = state.get_data()
    n = int(d.get("qm_n") or 0)
    if not n:
        await reply("⌛ جلسه منقضی شد؛ دوباره شروع کن.", reply_markup=ui.back("qm:menu", "🔙 برگشت"))
        return False
    state.update_data(target=info)
    uname = await core.bot_username(bot)
    if db.is_chat_blocked(info["id"]):
        await reply("🚫 این کانال/گروه توسط مدیریت مسدود شده است.", reply_markup=ui.back("qm:menu", "🔙 برگشت"))
        return False
    if not await core.user_is_chat_admin(bot, info["id"], uid):
        await reply("❌ تو ادمین «%s» نیستی؛ فقط ادمین می‌تواند برایش ممبر بخرد." % html.escape(info["title"]),
                    reply_markup=ui.add_bot_kb(uname, [[b("🔙 برگشت", "qm:menu", "danger")]]))
        return False
    ok, why = await core.bot_admin_state(bot, info["id"])
    if not ok:
        await reply(ui.need_admin_text(info["title"], why),
                    reply_markup=ui.add_bot_kb(uname, [[b("🔄 بررسی مجدد", "qm:recheck", "success")], [b("🔙 برگشت", "qm:menu", "danger")]]))
        return False
    price, pct = db.get_float("qm_price", 1), tax("qm_tax_pct")
    pool = round(n * price, 6)
    cost = with_tax(pool, pct)
    have = balance(uid)
    # همان کلیدهایی که order:ok می‌خواند
    state.update_data(qty=n, price=price, desc="", tax_pct=pct)
    state.set_state("qm_confirm")
    lines = [f"✅ ربات در <b>{html.escape(info['title'])}</b> ادمین است.", "",
             f"👥 تعداد ممبر: <b>{n}</b>", f"💰 پاداش ممبرها: <b>{money(pool)}🦄</b>"]
    if pct > 0:
        lines.append(f"🏛 مالیات {money(pct)}٪: <b>{money(cost - pool)}🦄</b> (سوخت)")
    lines += [f"🧾 جمع: <b>{money(cost)}🦄</b>", f"🦄 موجودی تو: <b>{money(have)}🦄</b>"]
    if have + 1e-9 < cost:
        await reply(panel("❌ موجودی کافی نیست", *lines, hint=short_msg(cost, have)), reply_markup=ui.back("qm:menu", "🔙 برگشت"))
        return False
    await reply(panel("🧾 تأیید سفارش", *lines, core.cancel_notice() or None,
                      hint="با تأیید، یونی کم می‌شود و آگهی در کانال آگهی‌ها منتشر می‌شود."),
                reply_markup=kb([b("🟢 تأیید و ثبت", "order:ok", "success"), b("🔴 لغو", "qm:menu", "danger")]))
    return True


@on_state("qm_target")
async def qm_target(m, bot, state):
    info, err = await core.resolve_target(bot, m)
    uname = await core.bot_username(bot)
    if not info:
        return await core.ans(m, "❌ " + err, reply_markup=ui.add_bot_kb(uname, [[b("🔙 برگشت", "qm:menu", "danger")]]))
    import functools
    await _qm_check(bot, functools.partial(core.ans, m), state, m.from_user.id, info)


@cb(r"^qm:recheck$")
async def qm_recheck(c, bot, state):
    import functools
    info = state.get_data().get("target")
    if not info:
        return await c.answer("جلسه منقضی شد؛ دوباره شروع کن.", show_alert=True)
    ok, why = await core.bot_admin_state(bot, info["id"])
    if not ok:
        return await c.answer("❌ " + why + "\nربات را ادمین کن و دوباره بزن.", show_alert=True)
    await c.answer("✅ ربات ادمین است")
    await _qm_check(bot, functools.partial(core.reply, c), state, c.from_user.id, info)


# ───────────────────────── ری‌اکشن ─────────────────────────
def _rx_types():
    return H.reactions_enabled(), db.flag("stars_enabled")


@cb(r"^qr:menu$")
async def qr_menu(c, bot, state):
    state.clear()
    if not await H.require_gate(c, bot):
        return
    rx_on, stars_on = _rx_types()
    if not (rx_on or stars_on):
        return await c.answer("خرید ری‌اکشن فعلاً غیرفعال است.", show_alert=True)
    if not rx_on:                       # فقط استارز فعال است
        return await qs_menu(c, bot, state)
    pk = packs("qr_packs", "10,50,100")
    lines = [f"❤️ <b>{n}</b> ری‌اکشن ← ساده <b>{money(rx_cost(n, False))}🦄</b> · پرمیوم <b>{money(rx_cost(n, True))}🦄</b>" for n in pk]
    pct = tax("reaction_tax_pct")
    if stars_on:
        sp = packs("qs_packs", "1,5,20")
        lines += ["", "⭐ <b>استارز</b> (دونیت روی پست): " + " · ".join(f"{n}⭐ ← <b>{money(star_cost(n))}🦄</b>" for n in sp)]
    await core.edit(c, panel("❤️ خرید ری‌اکشن", f"🦄 موجودی تو: <b>{money(balance(c.from_user.id))}🦄</b>", "", *lines, "", tax_line(pct) or None,
                             hint="تعداد را بزن؛ بعد نوع ری‌اکشن را انتخاب می‌کنی."),
                    kb(row_of("qr:n:", pk), bottom("order:new")))
    await c.answer()


@cb(r"^qr:n:\d+$")
async def qr_count(c, bot, state):
    n = int(c.data.split(":")[2])
    if n not in packs("qr_packs", "10,50,100"):
        return await c.answer("این بسته دیگر موجود نیست.", show_alert=True)
    rx_on, stars_on = _rx_types()
    state.clear()
    state.update_data(qr_n=n)
    row, lines = [], []
    if rx_on:
        row.append(b("👑 پرمیوم", "qr:t:premium", "success"))
        row.append(b("👍 ساده", "qr:t:simple", "primary"))
        lines += [f"👑 <b>پرمیوم</b> — <b>{money(rx_cost(n, True))}🦄</b> (ری‌اکشن پرمیوم باید از قبل روی پست باشد)",
                  f"👍 <b>ساده</b> — <b>{money(rx_cost(n, False))}🦄</b>"]
    if stars_on:
        row.append(b("⭐ استارز", "qs:menu", "danger"))
        lines.append("⭐ <b>استارز</b> — دونیت واقعی روی پستت؛ پاداش دونیت‌کننده‌ها با یونی")
    await core.edit(c, panel(f"🎯 {n} ری‌اکشن؛ چطوری؟", "ری‌اکشن چطوری می‌خوای؟", "", *lines),
                    kb(row, [b("🔙 برگشت", "qr:menu", "danger")]))
    await c.answer()


def _grid(prefix, items, per=4):
    return [[b(str(x), f"{prefix}{i}", "primary") for i, x in enumerate(items)][j:j + per] for j in range(0, len(items), per)]


@cb(r"^qr:t:(simple|premium)$")
async def qr_type(c, bot, state):
    mode = c.data.split(":")[2]
    d = state.get_data()
    n = int(d.get("qr_n") or 0)
    if not n:
        return await c.answer("جلسه منقضی شد؛ دوباره شروع کن.", show_alert=True)
    ok, counts, why = await H._reaction_bridge_ready()
    if not ok:
        return await c.answer(why, show_alert=True)
    if not db.flag("reaction_orders_enabled"):
        return await c.answer("خرید ری‌اکشن فعلاً توسط مالک خاموش است.", show_alert=True)
    total = int((counts or {}).get("total", 0))
    if total < 1:
        return await c.answer("الان هیچ حساب ری‌اکشنی آنلاین نیست؛ کمی بعد دوباره تلاش کن.", show_alert=True)
    maxq = min(int(db.get_float("reaction_max_quantity", 50)), total)
    if n > maxq:
        return await c.answer(f"الان فقط {maxq} حساب آنلاین است؛ بسته‌ای کوچک‌تر انتخاب کن.", show_alert=True)
    premium = mode == "premium"
    cost, have = rx_cost(n, premium), balance(c.from_user.id)
    if have + 1e-9 < cost:                                  # موجودی همین‌جا (قبل از ادامه) بررسی می‌شود
        return await c.answer("❌ " + short_msg(cost, have), show_alert=True)
    state.update_data(qr_mode=mode, premium=premium, reaction_workers=counts)
    if premium:
        state.set_state("qr_link")
        return await _ask_link(c, "👑 ری‌اکشن پرمیوم", "لینک پستی را بفرست که <b>ری‌اکشن پرمیوم از قبل رویش هست</b>.", n)
    state.update_data(qr_choices=list(H._RX_BASIC))
    state.set_state("qr_pick_simple")
    await core.edit(c, panel(f"👍 {n} ری‌اکشن ساده", "کدام ری‌اکشن را می‌خواهی؟"),
                    kb(*_grid("qr:e:", H._RX_BASIC), [b("🔙 برگشت", f"qr:n:{n}", "danger")]))
    await c.answer()


async def _ask_link(c, title, first_line, n):
    await core.edit(c, panel(title, first_line, "مثل: <code>https://t.me/channelname/123</code>",
                             hint="پست باید در یک کانال یا گروه عمومی باشد."),
                    ui.back(f"qr:n:{n}", "🔙 برگشت"))
    await c.answer()


@cb(r"^qr:e:\d+$")
async def qr_emoji(c, state):
    d = state.get_data()
    ch = d.get("qr_choices") or []
    i = int(c.data.split(":")[2])
    if not d.get("qr_n") or not 0 <= i < len(ch):
        return await c.answer("منقضی شد؛ دوباره شروع کن.", show_alert=True)
    state.update_data(reaction=ch[i], reaction_label=ch[i], premium=False)
    state.set_state("qr_link")
    await _ask_link(c, f"{ch[i]} لینک پست", "لینک مستقیم پستی را بفرست که ری‌اکشن را روی آن بزنیم.", d["qr_n"])


async def _rx_confirm_panel(send, state, uid):
    d = state.get_data()
    n, premium = int(d["qr_n"]), bool(d.get("premium"))
    cost, have = rx_cost(n, premium), balance(uid)
    pct = tax("reaction_tax_pct")
    lines = [f"📎 پست: {html.escape(str(d.get('target_link', '')))}",
             f"نوع: {'پرمیوم 👑' if premium else 'ساده 👍'} — ری‌اکشن: {html.escape(str(d.get('reaction_label') or d.get('reaction')))}",
             f"🔢 تعداد: <b>{n}</b>"]
    if pct > 0:
        lines.append(f"🏛 مالیات: <b>{money(pct)}٪</b>")
    lines += [f"🧾 جمع: <b>{money(cost)}🦄</b>", f"🦄 موجودی تو: <b>{money(have)}🦄</b>"]
    if have + 1e-9 < cost:
        return await send(panel("❌ موجودی کافی نیست", *lines, hint=short_msg(cost, have)), reply_markup=ui.back("qr:menu", "🔙 برگشت"))
    state.update_data(qty=n)
    state.set_state("reaction_confirm")
    await send(panel("🧾 تأیید ری‌اکشن", *lines, hint="با تأیید، یونی کم می‌شود و ری‌اکشن‌ها ارسال می‌شوند. ری‌اکشن‌های ناموفق خودکار برمی‌گردند."),
               reply_markup=kb([b("🟢 تأیید و ارسال", "rx:confirm", "success"), b("🔴 لغو", "qr:menu", "danger")]))


@on_state("qr_link")
async def qr_link(m, bot, state):
    import functools
    d = state.get_data()
    target = reaction_target(m.text)
    if not target:
        return await core.ans(m, "❌ لینک معتبر نیست. نمونه: https://t.me/channelname/123")
    ok, counts, why = await H._reaction_bridge_ready()
    if not ok:
        return await core.ans(m, "❌ " + why)
    await core.ans(m, "⏳ در حال بررسی پست…")
    probe = await H._probe_post(target[0], target[1])
    if probe and probe.get("error") in H._PROBE_FATAL:
        return await core.ans(m, "❌ " + H._PROBE_FATAL[probe["error"]] + "\nلینک دیگری بفرست.")
    probe = probe if (probe and "error" not in probe) else {}
    state.update_data(target_link=(m.text or "").strip(), target_chat=target[0], message_id=target[1], probe=probe)
    if d.get("qr_mode") == "premium":
        custom = [x for x in (probe.get("custom") or []) if str(x.get("id", "")).isdigit()]
        if not custom:
            msg = ("❌ روی این پست هنوز ری‌اکشن پرمیومی نیست.\nری‌اکشن پرمیوم باید از قبل روی پست باشد؛ اول یکی روی پست بزن، بعد لینک را دوباره بفرست."
                   if probe else "❌ ری‌اکشن‌های این پست خوانده نشد؛ کمی بعد دوباره لینک را بفرست.")
            return await core.ans(m, msg)
        state.update_data(custom_ids=[x["id"] for x in custom[:12]], custom_alts=[x.get("alt") or "👑" for x in custom[:12]])
        state.set_state("qr_pick_premium")
        alts = [x.get("alt") or "👑" for x in custom[:12]]
        lines = [f"<b>{i + 1}.</b> {html.escape(a)} — {x.get('count', 0)} بار روی پست" for i, (a, x) in enumerate(zip(alts, custom))]
        rows = [[b(f"{i + 1}  {a}", f"qr:pc:{i}", "success") for i, a in enumerate(alts)][j:j + 4] for j in range(0, len(alts), 4)]
        return await core.ans(m, panel("👑 کدام ری‌اکشن پرمیوم؟", *lines), reply_markup=kb(*rows, [b("🔴 لغو", "qr:menu", "danger")]))
    allowed = [e for e in (probe.get("allowed") or []) if e]
    e = d.get("reaction", "")
    if allowed and e not in allowed and e.replace("\ufe0f", "") not in [x.replace("\ufe0f", "") for x in allowed]:
        choices = [x for x in H._RX_BASIC if x in allowed] or allowed[:12]
        state.update_data(qr_choices=choices)
        state.set_state("qr_pick_simple")
        return await core.ans(m, panel("⚠️ این ری‌اکشن در آن چت مجاز نیست", "یکی از ری‌اکشن‌های مجاز را انتخاب کن:"),
                              reply_markup=kb(*_grid("qr:e:", choices), [b("🔴 لغو", "qr:menu", "danger")]))
    await _rx_confirm_panel(functools.partial(core.ans, m), state, m.from_user.id)


@cb(r"^qr:pc:\d+$")
async def qr_pick_custom(c, state):
    import functools
    d = state.get_data()
    ids, alts = d.get("custom_ids") or [], d.get("custom_alts") or []
    i = int(c.data.split(":")[2])
    if not d.get("qr_n") or not 0 <= i < len(ids):
        return await c.answer("منقضی شد؛ دوباره لینک را بفرست.", show_alert=True)
    state.update_data(reaction=ids[i], reaction_label=alts[i] if i < len(alts) else "👑", premium=True)
    await c.answer()
    await _rx_confirm_panel(functools.partial(core.reply, c), state, c.from_user.id)


# ───────────────────────── استارز ─────────────────────────
@cb(r"^qs:menu$")
async def qs_menu(c, bot, state):
    if not db.flag("stars_enabled"):
        return await c.answer("دونیت استارز فعلاً غیرفعال است.", show_alert=True)
    if not await H.require_gate(c, bot):
        return
    state.clear()
    pk = packs("qs_packs", "1,5,20")
    lines = [f"⭐ <b>{n}</b> استارز ← <b>{money(star_cost(n))}🦄</b>" for n in pk]
    await core.edit(c, panel("⭐ دونیت استارز روی پست کانالت",
                             f"🦄 موجودی تو: <b>{money(balance(c.from_user.id))}🦄</b>", "", *lines, "", tax_line(tax("star_tax_pct")) or None,
                             hint="کاربران ربات به‌دلخواه روی پستت استارز می‌دهند و پاداش یونی می‌گیرند."),
                    kb(row_of("qs:p:", pk), bottom("qr:menu" if H.reactions_enabled() else "order:new")))
    await c.answer()


@cb(r"^qs:p:\d+$")
async def qs_pick(c, bot, state):
    n = int(c.data.split(":")[2])
    if n not in packs("qs_packs", "1,5,20"):
        return await c.answer("این بسته دیگر موجود نیست.", show_alert=True)
    cost, have = star_cost(n), balance(c.from_user.id)
    if have + 1e-9 < cost:
        return await c.answer("❌ " + short_msg(cost, have), show_alert=True)
    state.clear()
    state.update_data(qs_n=n)
    state.set_state("qs_link")
    uname = await core.bot_username(bot)
    await core.edit(c, panel(f"⭐ {n} استارز", "لینک مستقیم یک <b>پست کانالت</b> را بفرست.", "مثل: <code>https://t.me/channelname/123</code>",
                             hint="⚠️ ربات باید در آن کانال <b>ادمین</b> باشد و تو هم ادمین باشی."),
                    ui.add_bot_kb(uname, [[b("🔙 برگشت", "qs:menu", "danger")]]))
    await c.answer()


@on_state("qs_link")
async def qs_link(m, bot, state):
    d = state.get_data()
    n = int(d.get("qs_n") or 0)
    if not n:
        return await core.ans(m, "⌛ جلسه منقضی شد؛ دوباره شروع کن.", reply_markup=ui.back("qs:menu", "🔙 برگشت"))
    err, mark, data = await H.star_prepare(bot, m.from_user.id, m.text)
    if err:
        rm = ui.add_bot_kb(await core.bot_username(bot), [[b("🔙 برگشت", "qs:menu", "danger")]]) if mark == "need_admin" else None
        return await core.ans(m, err, reply_markup=rm)
    price, pct = db.get_float("quick_star_price", 1), tax("star_tax_pct")
    pool = round(n * price, 6)
    cost = with_tax(pool, pct)
    have = balance(m.from_user.id)
    state.update_data(**data, star_qty=n, star_price=price, star_desc="", star_tax=pct)
    t = data["star_target"]
    lines = [f"📣 کانال: <b>{html.escape(t['title'])}</b>", f"📎 پست: {html.escape(data['star_link'])}", f"⭐ تعداد: <b>{n}</b>",
             f"🦄 پاداش هر ⭐: <b>{money(price)}🦄</b>"]
    if pct > 0:
        lines.append(f"🏛 مالیات {money(pct)}٪: <b>{money(cost - pool)}🦄</b> (سوخت)")
    lines += [f"🧾 جمع: <b>{money(cost)}🦄</b>", f"🦄 موجودی تو: <b>{money(have)}🦄</b>"]
    if not data.get("star_known"):
        lines.append("⚠️ ربات تعداد فعلیِ استارزِ پست را نمی‌تواند بخواند و فرض می‌کند پست هنوز استارزی ندارد.")
    if have + 1e-9 < cost:
        return await core.ans(m, panel("❌ موجودی کافی نیست", *lines, hint=short_msg(cost, have)), reply_markup=ui.back("qs:menu", "🔙 برگشت"))
    state.set_state("qs_confirm")
    await core.ans(m, panel("🧾 تأیید آگهی استارز", *lines, hint="با تأیید، یونی کم می‌شود و آگهی منتشر می‌شود."),
                   reply_markup=kb([b("🟢 تأیید و انتشار", "star:ok", "success"), b("🔴 لغو", "qs:menu", "danger")]))
