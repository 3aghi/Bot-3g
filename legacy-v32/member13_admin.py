"""پنل مالک/ادمین Member Getter 13 (PTB)."""
import asyncio
import html
import os

from telegram.error import Forbidden, RetryAfter

import member13_core as core
import member13_db as db
import member13_levels as LV
import member13_ui as ui
from member13_config import settings
from member13_handlers import num, to_float, to_int
from member13_router import cb, on_state
from member13_ui import b, kb, money, onoff, panel

def owner_only(c):
    return c.from_user.id == settings.OWNER_ID


async def show_home(c, state):
    state.clear()
    st = db.stats()
    await core.edit(c, ui.admin_text(st), ui.admin_menu(st))
    await c.answer()


@cb(r"^admin:home$", admin=True)
async def admin_home(c, state):
    await show_home(c, state)


@cb(r"^admin:stats$", admin=True)
async def stats(c, state):
    state.clear()
    s = db.stats()
    x = db.extra_stats()
    text = panel("📊 داشبورد",
                 f"👥 کاربران: <b>{s['users']}</b>", f"🟢 فعال یک ساعت اخیر: <b>{s['active1']}</b> | ۲۴ ساعت: <b>{s['active24']}</b>",
                 f"📦 کل آگهی‌ها: <b>{s['orders']}</b> (باز: {s['open']} | تکمیل: {s['done']})",
                 f"✅ عضویت‌های تأییدشده: <b>{s['joins']}</b>", f"🦄 مجموع پاداش پرداخت‌شده: <b>{money(s['paid'])}🦄</b>",
                 f"💳 مجموع موجودی کاربران: <b>{money(s['balance'])}🦄</b>",
                 f"📣 کانال/گروه‌های شناخته‌شده: <b>{s['groups']}</b>",
                 f"🦄 شارژ TON: <b>{money(s['ton_paid'])}🦄</b> | 🚫 مسدود: <b>{s['banned']}</b> کاربر، <b>{s['blocked']}</b> چت",
                 "",
                 f"⭐ کاربر پرمیوم: <b>{x['premium_users']}</b> | آگهی استارز باز: <b>{x['star_open']}</b> | پاداش استارز: <b>{money(x['star_paid'])}🦄</b>",
                 f"👍 سفارش ری‌اکشن: <b>{x['rx_orders']}</b>",
                 f"🏅 بالاترین سطح: <b>{x['top_level']}</b> | هدیه‌های سطح: <b>{money(x['level_gifts'])}🦄</b> | بونوس‌ها: <b>{money(x['level_bonus'])}🦄</b>",
                 "توزیع سطح: " + " ".join(f"L{l}:{n}" for l, n in db.level_distribution()[:12]))
    await core.edit(c, text, kb([b("🔄 به‌روزرسانی", "admin:stats", "success")], [b("🔙 بازگشت", "admin:home", "danger")]))
    await c.answer()


# ───────────────────────── کاربران ─────────────────────────
@cb(r"^admin:user$", admin=True)
async def user_ask(c, state):
    state.set_state("user_id")
    await core.edit(c, panel("👤 مدیریت کاربر", hint="آیدی عددی کاربر را بفرستید:"), ui.back("admin:home", "❌ انصراف"))
    await c.answer()


def user_card(uid):
    u = db.user(uid)
    if not u:
        return None, None
    s = db.user_summary(uid)
    text = panel(f"👤 کاربر {uid}",
                 f"نام: <b>{html.escape(u['first_name'] or '-')}</b> | @{html.escape(u['username'] or '-')}",
                 f"🦄 موجودی: <b>{money(u['balance'])}🦄</b> | درآمد کل: <b>{money(s['earned'])}🦄</b>",
                 f"✅ عضویت‌های تأییدشده: <b>{s['joined']}</b> | 📦 آگهی‌ها: <b>{s['orders_all']}</b>",
                 f"👥 دعوت فعال: <b>{s['refs']}</b>/{s['refs_all']} | دعوت‌کننده: <code>{u['referred_by'] or '-'}</code>",
                 f"📅 اولین ورود: <code>{(u['first_seen'] or '')[:10]}</code>",
                 "🚫 <b>مسدود است</b>" if u["banned"] else "✅ وضعیت: فعال")
    ban_btn = (b("✅ رفع مسدودی", f"admin:ban:{uid}:0", "success") if u["banned"] else b("🚫 مسدود کردن کاربر", f"admin:ban:{uid}:1", "danger"))
    return text, kb([b("➕ شارژ", f"admin:adj:{uid}:add", "success"), b("➖ کسر", f"admin:adj:{uid}:sub", "danger")],
                    [ban_btn], [b("🔙 بازگشت", "admin:home", "danger")])


@cb(r"^admin:ban:", admin=True)
async def ban_user(c, bot):
    _, _, uid, v = c.data.split(":")
    uid, v = int(uid), v == "1"
    if v and (uid == settings.OWNER_ID or db.is_admin(uid)):
        return await c.answer("مالک/ادمین را نمی‌شود مسدود کرد.", show_alert=True)
    if not db.set_banned(uid, v):
        return await c.answer("کاربر پیدا نشد.", show_alert=True)
    db.audit(c.from_user.id, "ban" if v else "unban", uid)
    text, markup = user_card(uid)
    await core.edit(c, text, markup)
    await c.answer("🚫 مسدود شد" if v else "✅ رفع مسدودی شد")
    try:
        await bot.send_message(uid, "🚫 دسترسی شما به ربات توسط مدیریت مسدود شد." if v else "✅ مسدودی حساب شما برداشته شد.")
    except Exception:
        pass


@on_state("user_id", admin=True)
async def user_show(m, state):
    uid = to_int(m.text)
    text, markup = user_card(uid) if uid else (None, None)
    if not text:
        return await core.ans(m, "❌ کاربری با این آیدی پیدا نشد.")
    state.clear()
    await core.ans(m, text, reply_markup=markup)


@cb(r"^admin:adj:", admin=True)
async def adjust_ask(c, state):
    _, _, uid, mode = c.data.split(":")
    state.set_state("adjust")
    state.update_data(uid=int(uid), mode=mode)
    await core.edit(c, panel("🦄 تغییر موجودی", f"کاربر: <code>{uid}</code>", hint=f"مبلغ {'شارژ' if mode == 'add' else 'کسر'} (به 🦄) را بفرستید:"),
                    ui.back("admin:home", "❌ انصراف"))
    await c.answer()


@on_state("adjust", admin=True)
async def adjust_do(m, bot, state):
    d = state.get_data()
    a = to_float(m.text)
    if a is None or a <= 0:
        return await core.ans(m, "❌ مبلغ نامعتبر است.")
    delta = a if d["mode"] == "add" else -a
    r = db.adjust_balance(d["uid"], delta, "admin_add" if delta > 0 else "admin_sub", m.from_user.id)
    if r is None:
        return await core.ans(m, "❌ کاربر پیدا نشد.")
    if r is False:
        return await core.ans(m, "❌ موجودی کاربر برای این کسر کافی نیست.")
    state.clear()
    db.audit(m.from_user.id, "balance_adjust", f"{d['uid']} {delta:+}")
    try:
        await bot.send_message(d["uid"], f"{'➕' if delta > 0 else '➖'} موجودی شما توسط مدیریت <b>{money(abs(delta))}🦄</b> {'افزایش' if delta > 0 else 'کاهش'} یافت.")
    except Exception:
        pass
    text, markup = user_card(d["uid"])
    await core.ans(m, "✅ انجام شد.\n\n" + text, reply_markup=markup)


# ───────────────────────── آگهی‌ها و گزارش‌ها ─────────────────────────
@cb(r"^admin:orders$", admin=True)
async def orders(c, state):
    state.clear()
    rows = db.recent_orders(10)
    if not rows:
        return await core.edit(c, panel("📦 آگهی‌ها", "هنوز آگهی‌ای ثبت نشده."), ui.back("admin:home")) or await c.answer()
    icon = {"open": "🟢", "done": "✅", "cancelled": "⛔"}
    btns = [[b(f"{icon.get(o['status'], '•')} #{o['id']} · {ui.filled(o)}/{o['quantity']} · {o['target_title'][:14]}", f"order:view:{o['id']}", "primary")] for o in rows]
    await core.edit(c, panel("📦 آخرین آگهی‌ها", "برای مشاهده/لغو روی آگهی بزنید:"), kb(*btns, [b("🔙 بازگشت", "admin:home", "danger")]))
    await c.answer()


# ───────────────────────── بلاک‌ها ─────────────────────────
@cb(r"^admin:blocks$", admin=True)
async def blocks(c, state):
    state.clear()
    rows = db.blocked_chats()[:15]
    lines = [f"• <code>{html.escape(r['chat_id'])}</code> {html.escape(r['title'] or '')}" for r in rows]
    btns = [[b(f"✅ رفع بلاک {(r['title'] or r['chat_id'])[:22]}", f"admin:unblock:{r['chat_id']}", "success")] for r in rows]
    st = db.stats()
    await core.edit(c, panel("🚫 بلاک‌ها", f"👤 کاربران مسدود: <b>{st['banned']}</b> (از «👤 کاربران» مدیریت می‌شود)",
                             f"📣 کانال/گروه‌های مسدود: <b>{st['blocked']}</b>", *lines,
                             hint="چت مسدود نمی‌تواند آگهی ثبت کند و آگهی‌های بازش لغو (با بازگشت وجه) می‌شود."),
                    kb([b("🚫 بلاک کانال/گروه", "admin:blockadd", "danger"), b("👤 مسدود کردن کاربر", "admin:user", "danger")], *btns,
                       [b("🔙 بازگشت", "admin:settings", "danger")]))
    await c.answer()


@cb(r"^admin:blockadd$", admin=True)
async def block_add(c, state):
    state.set_state("block_chat")
    await core.edit(c, panel("🚫 بلاک کانال/گروه", hint="@username، آیدی عددی یا یک پیام فورواردشده از آن کانال/گروه را بفرستید:"),
                    ui.back("admin:blocks", "❌ انصراف"))
    await c.answer()


@on_state("block_chat", admin=True)
async def block_do(m, bot, state):
    info, err = await core.resolve_target(bot, m)
    if not info:
        kind, val = core.parse_ref(m.text or "")
        if kind == "ref" and val.lstrip("-").isdigit():
            info = {"id": val, "title": ""}
        else:
            return await core.ans(m, "❌ " + err)
    n = await core.block_chat_and_close(bot, info["id"], info["title"])
    db.audit(m.from_user.id, "block_chat", info["id"])
    state.clear()
    await core.ans(m, f"🚫 «{html.escape(info['title'] or info['id'])}» مسدود شد. آگهی باز لغوشده: <b>{n}</b>", reply_markup=ui.back("admin:blocks"))


@cb(r"^admin:unblock:", admin=True)
async def unblock(c, state):
    db.unblock_chat(c.data.split(":", 2)[2])
    db.audit(c.from_user.id, "unblock_chat", c.data.split(":", 2)[2])
    await c.answer("رفع بلاک شد")
    await blocks(c, state)


@cb(r"^admin:blockchat:", admin=True)
async def block_from_order(c, bot):
    o = db.get_order(int(c.data.split(":")[2]))
    if not o:
        return await c.answer("آگهی پیدا نشد.", show_alert=True)
    n = await core.block_chat_and_close(bot, o["target_chat_id"], o["target_title"])
    db.audit(c.from_user.id, "block_chat", f"{o['target_chat_id']} via order {o['id']}")
    await c.answer(f"🚫 مسدود شد؛ {n} آگهی لغو شد", show_alert=True)


# ───────────────────────── TON و انتقال ─────────────────────────
@cb(r"^admin:fin$", admin=True)
async def fin(c, state):
    state.clear()
    import member13_ton
    addr = db.get_setting("ton_address").strip()
    on = db.flag("ton_enabled")
    rows = [
        [b(f"🦄 شارژ با TON: {onoff(on)}", "fin:toggle:ton_enabled", "success" if on else "danger")],
        [b("📮 آدرس TON من", "fin:addr", "primary"), b(f"💱 نرخ: {money(db.get_float('ton_rate', 1000))}🦄", "money:set:ton_rate", "primary")],
        [b(f"📉 حداقل واریز: {money(db.get_float('ton_min', 0.01))} TON", "money:set:ton_min", "primary"), b("📜 واریزهای اخیر", "fin:list", "primary")],
        [b(f"🔄 انتقال بین کاربران: {onoff(db.flag('transfer_enabled'))}", "fin:toggle:transfer_enabled", "success" if db.flag("transfer_enabled") else "danger")],
        [b(f"💸 کارمزد انتقال: {money(db.get_float('transfer_fee_pct', 10))}٪", "money:set:transfer_fee_pct", "primary"),
         b(f"🔄 حداقل انتقال: {money(db.get_float('transfer_min', 1))}🦄", "money:set:transfer_min", "primary")],
        [b("🔙 بازگشت", "admin:settings", "danger")]]
    state_line = "✅ فعال و آماده" if member13_ton.enabled() else ("⚠️ روشن است ولی آدرس معتبر ثبت نشده" if on else "❌ خاموش — کاربران فقط با دعوت دوستان و عضویت در آگهی‌ها یونی می‌گیرند")
    await core.edit(c, panel("🦄 TON و انتقال", f"وضعیت TON: <b>{state_line}</b>",
                             f"📮 آدرس: <code>{html.escape(addr) if addr else 'ثبت نشده'}</code>",
                             f"💱 هر 1 TON = <b>{money(db.get_float('ton_rate', 1000))}🦄</b> | سقف واریز ندارد",
                             ("🟢 آخرین اتصال موفق: " + member13_ton.STATE["provider"]) if member13_ton.STATE["ok"] else "⚪ هنوز اتصالی انجام نشده",
                             ("🔴 خطا: " + html.escape(member13_ton.STATE["err"])) if member13_ton.STATE["err"] else None,
                             f"🔖 پیشوند ممو این ربات: <code>{db.memo_prefix()}</code>",
                             hint="هر کاربر ممو اختصاصی خودش را دارد (مثل <code>" + db.memo_prefix() + "-XXXXXX</code>) و ربات فقط واریزهایی را پردازش می‌کند که ممویشان با پیشوند همین ربات شروع شود؛ "
                                  "پس می‌توانید یک کیف پول را برای چند ربات استفاده کنید. آدرس را فقط خودتان اینجا ثبت می‌کنید."),
                    kb(*rows))
    await c.answer()


@cb(r"^fin:toggle:", admin=True)
async def fin_toggle(c, state):
    import member13_ton
    key = c.data.split(":")[2]
    if key not in ("ton_enabled", "transfer_enabled"):
        return await c.answer("نامعتبر", show_alert=True)
    if key == "ton_enabled" and not db.flag(key):
        if not member13_ton.valid_address(db.get_setting("ton_address")):
            return await c.answer("اول آدرس TON خودتان را ثبت کنید.", show_alert=True)
        db.set_setting("ton_since", int(__import__("time").time()) - 72 * 3600)   # واریزهای ۷۲ ساعت اخیر هم بررسی می‌شوند (هر هش فقط یک‌بار)
    v = "0" if db.flag(key) else "1"
    db.set_setting(key, v)
    db.audit(c.from_user.id, "toggle", f"{key}={v}")
    await fin(c, state)


@cb(r"^fin:addr$", admin=True)
async def fin_addr(c, state):
    state.set_state("ton_addr")
    await core.edit(c, panel("📮 آدرس TON", f"فعلی: <code>{html.escape(db.get_setting('ton_address') or '-')}</code>",
                             hint="آدرس کیف پول TON خودتان را بفرستید (مثلاً از Tonkeeper؛ ۴۸ کاراکتر، شروع با UQ یا EQ):"),
                    ui.back("admin:fin", "❌ انصراف"))
    await c.answer()


@on_state("ton_addr", admin=True)
async def fin_addr_save(m, state):
    import member13_ton
    a = (m.text or "").strip()
    if not member13_ton.valid_address(a):
        return await core.ans(m, "❌ آدرس معتبر نیست. آدرس ۴۸ کاراکتری TON را کامل بفرستید.")
    db.set_setting("ton_address", a)
    db.set_setting("ton_since", int(__import__("time").time()) - 72 * 3600)
    db.audit(m.from_user.id, "set_ton_address", a[:8] + "…")
    state.clear()
    await core.ans(m, "✅ آدرس ثبت شد. حالا می‌توانید «شارژ با TON» را روشن کنید.", reply_markup=ui.back("admin:fin"))


@cb(r"^fin:list$", admin=True)
async def fin_list(c):
    rows = db.ton_recent(12)
    ic = {"paid": "✅", "unmatched": "❓"}
    lines = [f"{ic.get(r['status'], '•')} {r['ton']:g} TON · {money(r['usd'])}🦄 · <code>{r['user_id'] or '-'}</code> · <code>{html.escape((r['memo'] or '-')[:14])}</code>" for r in rows]
    await core.edit(c, panel("📜 واریزهای TON", *(lines or ["هنوز واریزی ثبت نشده."]), hint="❓ = واریز بدون کامنت معتبر؛ در صورت نیاز از «کاربران» دستی شارژ کنید."),
                    ui.back("admin:fin"))
    await c.answer()


# ───────────────────────── تنظیمات (ادمین، جوین اجباری، پشتیبانی، کیف پول) ─────────────────────────
@cb(r"^admin:settings$", admin=True)
async def settings_menu(c, state):
    state.clear()
    sup = ui.support_url()
    st = db.stats()
    await core.edit(c, panel("⚙️ تنظیمات",
                             f"👥 ادمین‌ها: <b>{len(db.admins())}</b> + مالک",
                             f"🔐 جوین اجباری: <b>{onoff(db.flag('join_required_enabled'))}</b> ({len(db.required_channels())} کانال)",
                             f"🆘 پشتیبانی: <code>{html.escape(sup) if sup else 'ثبت نشده'}</code>",
                             f"👛 کیف پول TON: <b>{'✅ فعال' if db.flag('ton_enabled') else '❌ خاموش'}</b>",
                             f"💱 ارز ربات: {ui.currency()[0]} {ui.currency()[1]}", "",
                             "👥 <b>ادمین‌ها</b> — افراد مجاز به پنل مدیریت · 🆘 <b>پشتیبانی</b> — دکمهٔ پشتیبانی کاربران",
                             "🛡 <b>شرایط ورود</b> — جوین اجباری کانال‌ها و کپچا/تأیید شماره",
                             "👛 <b>کیف پول و TON</b> — شارژ، نرخ، انتقال بین کاربران",
                             "🧾 <b>کانال رسید</b> — کانال انتشار آگهی‌ها · 🖼 <b>بنر دعوت</b> — تصویر لینک دعوت",
                             "🚫 <b>بلاک‌ها</b> — کاربران و چت‌های مسدود"),
                    kb([b("👥 ادمین‌ها", "admin:admins", "primary"), b("🆘 پشتیبانی", "admin:support", "primary")],
                       [b("🛡 شرایط ورود", "admin:gates", "primary"), b("👛 کیف پول و TON", "admin:fin", "success")],
                       [b("🧾 کانال رسید", "admin:receipt", "primary"), b("🖼 بنر دعوت", "admin:banner", "success")],
                       [b(f"🚫 بلاک‌ها ({st['banned']}/{st['blocked']})", "admin:blocks", "danger"), b("💱 تغییر ارز", "money:cur:toggle", "primary")],
                       [b("🔙 بازگشت", "admin:home", "danger")]))
    await c.answer()


@cb(r"^admin:support$", admin=True)
async def support_menu(c, state):
    state.clear()
    raw = db.get_setting("support_target", "")
    url = ui.support_url()
    await core.edit(c, panel("🆘 پشتیبانی", f"مقدار ثبت‌شده: <code>{html.escape(raw) if raw else '-'}</code>",
                             f"لینکی که دکمه باز می‌کند: <code>{html.escape(url) if url else 'ثبت نشده'}</code>",
                             hint="کاربر با زدن «🆘 پشتیبانی» مستقیم همین لینک/پروفایل باز می‌شود. می‌توانید @یوزرنیم، لینک کانال/گروه یا آیدی عددی بفرستید."),
                    kb([b("✏️ ثبت / تغییر", "support:set", "success"), b("🗑 حذف", "support:del", "danger")],
                       [b("🔙 بازگشت", "admin:settings", "danger")]))
    await c.answer()


@cb(r"^support:set$", admin=True)
async def support_set(c, state):
    state.set_state("support")
    await core.edit(c, panel("✏️ ثبت پشتیبانی", hint="یکی از این‌ها را بفرستید:\n• @یوزرنیم (کاربر، کانال یا گروه)\n• لینک t.me/…\n• آیدی عددی کاربر (پروفایل باز می‌شود)"),
                    ui.back("admin:support", "❌ انصراف"))
    await c.answer()


@on_state("support", admin=True)
async def support_save(m, state):
    raw = (m.text or "").strip()
    if not ui.support_url(raw):
        return await core.ans(m, "❌ نامعتبر است. @یوزرنیم، لینک t.me یا آیدی عددی بفرستید.")
    db.set_setting("support_target", raw)
    db.audit(m.from_user.id, "set_support", raw[:60])
    state.clear()
    await core.ans(m, "✅ ثبت شد. دکمهٔ پشتیبانی حالا همین لینک را باز می‌کند.", reply_markup=ui.back("admin:support"))


@cb(r"^support:del$", admin=True)
async def support_del(c, state):
    db.set_setting("support_target", "")
    await c.answer("حذف شد")
    await support_menu(c, state)


# ───────────────────────── کلیدهای عددی قابل ویرایش ─────────────────────────
EXTRA_KEYS = [("fk_price_100", "🎭 قیمت ۱۰۰ ممبر فیک (🦄)", "float"), ("fk_price_500", "🎭 قیمت ۵۰۰ ممبر فیک (🦄)", "float"),
              ("fk_price_1000", "🎭 قیمت ۱۰۰۰ ممبر فیک (🦄)", "float"),
              ("qm_price", "⚡ قیمت هر عضو (سفارش سریع)", "float"), ("qm_tax_pct", "🏛 مالیات ممبر (٪)", "float"),
              ("reaction_tax_pct", "🏛 مالیات ری‌اکشن (٪)", "float"), ("quick_star_price", "⚡ قیمت هر ⭐ (سفارش سریع)", "float"),
              ("star_tax_pct", "🏛 مالیات استارز (٪)", "float"), ("repost_minutes", "🔁 انتشار دوبارهٔ آگهی ۱۰۰+ (دقیقه؛ 0=خاموش)", "int"),
              ("ton_rate", "💱 نرخ هر 1 TON (🦄)", "float"), ("ton_min", "📉 حداقل واریز TON", "float"),
              ("reaction_price_10", "👍 قیمت ۱۰ ری‌اکشن عادی (🦄)", "float"),
              ("reaction_premium_price_10", "👑 قیمت ۱۰ ری‌اکشن پرمیوم (🦄)", "float"),
              ("reaction_max_quantity", "🔢 سقف تعداد ری‌اکشن هر سفارش", "int"),
              ("reaction_order_timeout", "⏳ مهلت سفارش ری‌اکشن (ثانیه)", "int"),
              ("stars_min_reward", "⭐ حداقل پاداش هر استارز (🦄)", "float"),
              ("stars_min_qty", "🔻 حداقل تعداد استارز هر آگهی", "int"),
              ("stars_max_qty", "🔺 حداکثر تعداد استارز هر آگهی", "int"),
              ("stars_claim_minutes", "⏳ مهلت هر ثبت‌نام دونیت (دقیقه)", "int")]

# هر کلید بعد از ذخیره به کدام صفحه برگردد
BACK_FOR = {"fk_price_100": "admin:fake", "fk_price_500": "admin:fake", "fk_price_1000": "admin:fake",
            "ton_rate": "admin:fin", "ton_min": "admin:fin", "transfer_fee_pct": "admin:fin", "transfer_min": "admin:fin",
            "member_min_price": "admin:os:member", "member_max_price": "admin:os:member", "member_min_qty": "admin:os:member",
            "member_max_qty": "admin:os:member", "reaction_price_10": "admin:os:rx", "reaction_max_quantity": "admin:os:rx",
            "reaction_order_timeout": "admin:os:rx", "reaction_premium_price_10": "admin:os:rxp",
            "stars_min_reward": "admin:os:stars", "stars_min_qty": "admin:os:stars", "stars_max_qty": "admin:os:stars",
            "stars_claim_minutes": "admin:os:stars",
            "qm_price": "admin:os:member", "qm_tax_pct": "admin:os:member", "repost_minutes": "admin:os:member",
            "reaction_tax_pct": "admin:os:rx", "quick_star_price": "admin:os:stars", "star_tax_pct": "admin:os:stars"}


def back_for(key):
    if key.startswith("lvl_"):
        return "admin:lvl:0"
    return BACK_FOR.get(key, "admin:money")


def key_meta(key):
    import re as _re
    m = _re.fullmatch(r"lvl_(gift|pct)_(\d{1,2})", key)
    if m and 2 <= int(m.group(2)) <= LV.MAX_LEVEL:
        return (f"{'🎁 هدیهٔ' if m.group(1) == 'gift' else '✨ درصد بونوس'} سطح {m.group(2)}", "float")
    return {k: (l, t) for k, l, t in ui.MONEY_KEYS + EXTRA_KEYS}.get(key)


@cb(r"^money:cur:toggle$", admin=True)
async def money_cur_toggle(c, state):
    cur = ui.currency()
    L = list(ui.CURRENCIES)
    nxt = L[(L.index(cur) + 1) % len(L)] if cur in L else L[0]
    db.set_setting("currency_pair", f"{nxt[0]}|{nxt[1]}")
    await c.answer("ذخیره شد")
    await settings_menu(c, state)


# ───────────────────────── تنظیم سفارش‌ها (ممبر، ری‌اکشن، پرمیوم، استارز) ─────────────────────────
def _vbtn(key, label, fmt=None, style="primary"):
    v = db.get_float(key)
    return b(f"{label}: {fmt(v) if fmt else money(v)}", f"money:set:{key}", style)


def _tog(key, label, screen):
    on = db.flag(key)
    return b(f"{label}: {onoff(on)}", f"flag:{key}:{screen}", "success" if on else "danger")


async def orderset_home(c, state):
    state.clear()
    rx_env = os.environ.get("SELF_REACTIONS_ENABLED", "0") == "1" and int(os.environ.get("SELF_BRIDGE_BOT_ID", "0") or 0) > 0
    await core.edit(c, panel("🛒 تنظیم سفارش‌ها",
                             f"👥 ممبر — قیمت {money(db.get_float('member_min_price'))} تا {money(db.get_float('member_max_price'))}🦄 | تعداد {db.get_setting('member_min_qty')} تا {db.get_setting('member_max_qty')}",
                             f"👍 ری‌اکشن معمولی — هر ۱۰ تا: {money(db.get_float('reaction_price_10'))}🦄",
                             f"👑 ری‌اکشن پرمیوم — هر ۱۰ تا: {money(db.get_float('reaction_premium_price_10'))}🦄",
                             f"⭐ دونیت استارز — {onoff(db.flag('stars_enabled'))} | حداقل پاداش هر ⭐: {money(db.get_float('stars_min_reward'))}🦄",
                             "🧩 اتصال ری‌اکشن به اکانت‌های سلف: " + ("فعال" if rx_env else "توسط مالک کارخانه فعال نشده"),
                             hint="هر نوع سفارش یک صفحهٔ جدا دارد؛ همهٔ قیمت‌ها و محدودیت‌ها همان‌جا تنظیم می‌شود."),
                    kb([b("👥 ممبر", "admin:os:member", "success")] + ([b("⭐ دونیت استارز", "admin:os:stars", "success")] if db.plan() == "royal" else []),
                       [b("👍 ری‌اکشن معمولی", "admin:os:rx", "primary"), b("👑 ری‌اکشن پرمیوم", "admin:os:rxp", "primary")] if db.plan() == "royal" else [],
                       ([b("🎭 ممبر فیک", "admin:fake", "success")] if db.plan() == "royal" else []) + [b("💡 تنظیم پیشنهادی", "admin:advice", "success")],
                       [b("💸 لغو آگهی توسط کاربر", "admin:expiry", "primary")],
                       [b("🔙 بازگشت", "admin:home", "danger")]))
    await c.answer()


@cb(r"^admin:orderset$", admin=True)
async def orderset_cb(c, state):
    await orderset_home(c, state)


async def os_member(c, state):
    state.clear()
    if db.plan() == "free":
        await core.edit(c, panel("⚡ قیمت ممبر (پلن رایگان)", f"🦄 قیمت هر عضو: <b>{money(db.get_float('qm_price'))}</b>",
                                 f"🏛 مالیات: <b>{money(db.FREE_TAX_PCT)}٪</b> (ثابت در پلن رایگان)",
                                 hint="بسته‌ها ۱۰/۲۵/۱۰۰ ثابت‌اند. برای آگهی دلخواه و تنظیم درصدها، پلن «پولی» لازم است."),
                        kb([_vbtn("qm_price", "⚡ قیمت هر عضو")], [b("🔙 بازگشت", "admin:home", "danger")]))
        return await c.answer()
    await core.edit(c, panel("👥 سفارش ممبر", "پاداش هر عضو را خود کاربر در بازهٔ زیر تعیین می‌کند:",
                             f"🦄 قیمت هر عضو: {money(db.get_float('member_min_price'))} تا {money(db.get_float('member_max_price'))}",
                             f"🔢 تعداد هر آگهی: {db.get_setting('member_min_qty')} تا {db.get_setting('member_max_qty')}",
                             "🛡 پاداش فقط برای عضو جدید از لینک آگهی: " + onoff(db.flag('strict_join'))),
                    kb([_vbtn("member_min_price", "📉 حداقل قیمت"), _vbtn("member_max_price", "📈 حداکثر قیمت")],
                       [_vbtn("member_min_qty", "🔻 حداقل تعداد", lambda v: str(int(v))), _vbtn("member_max_qty", "🔺 حداکثر تعداد", lambda v: str(int(v)))],
                       [_tog("strict_join", "🛡 فقط عضو جدید", "os:member")],
                       [_vbtn("qm_price", "⚡ قیمت هر عضو (سفارش سریع)"), _vbtn("qm_tax_pct", "🏛 مالیات ٪")],
                       [_vbtn("repost_minutes", "🔁 انتشار دوباره (دقیقه؛ 0=خاموش)", lambda v: str(int(v)))],
                       [b("💸 لغو آگهی توسط کاربر", "admin:expiry", "primary")],
                       [b("🔙 بازگشت", "admin:orderset", "danger")]))
    await c.answer()


async def os_rx(c, state):
    state.clear()
    await core.edit(c, panel("👍 ری‌اکشن معمولی", "ری‌اکشن‌ها را اکانت‌های سلف می‌زنند.",
                             f"قیمت هر ۱۰ ری‌اکشن: {money(db.get_float('reaction_price_10'))}🦄",
                             f"سقف تعداد هر سفارش: {int(db.get_float('reaction_max_quantity'))} | مهلت: {int(db.get_float('reaction_order_timeout'))} ثانیه",
                             "خرید ری‌اکشن (معمولی و پرمیوم): " + onoff(db.flag('reaction_orders_enabled'))),
                    kb([_tog("reaction_orders_enabled", "👍👑 خرید ری‌اکشن", "os:rx")],
                       [_vbtn("reaction_price_10", "💰 قیمت ۱۰ تا"), _vbtn("reaction_tax_pct", "🏛 مالیات ٪")],
                       [_vbtn("reaction_max_quantity", "🔢 سقف تعداد", lambda v: str(int(v))), _vbtn("reaction_order_timeout", "⏳ مهلت (ث)", lambda v: str(int(v)))],
                       [b("🔙 بازگشت", "admin:orderset", "danger")]))
    await c.answer()


async def os_rxp(c, state):
    state.clear()
    await core.edit(c, panel("👑 ری‌اکشن پرمیوم", "اکانت غیرپرمیوم هم ری‌اکشن پرمیومِ موجود روی پست را می‌زند.",
                             f"قیمت هر ۱۰ ری‌اکشن پرمیوم: {money(db.get_float('reaction_premium_price_10'))}🦄",
                             "خرید ری‌اکشن (معمولی و پرمیوم): " + onoff(db.flag('reaction_orders_enabled')),
                             hint="سقف تعداد و مهلت سفارش با ری‌اکشن معمولی مشترک است."),
                    kb([_tog("reaction_orders_enabled", "👍👑 خرید ری‌اکشن", "os:rxp")],
                       [_vbtn("reaction_premium_price_10", "💰 قیمت ۱۰ تا")],
                       [b("🔙 بازگشت", "admin:orderset", "danger")]))
    await c.answer()


async def os_stars(c, state):
    state.clear()
    import member13_account as acct
    ok, who = await acct.status()
    await core.edit(c, panel("⭐ دونیت استارز", "کاربر لینک پست کانالش را می‌دهد و برای هر ⭐ پاداش 🦄 تعیین می‌کند؛ دیگران استارز می‌دهند و پاداش می‌گیرند.",
                             f"وضعیت: {onoff(db.flag('stars_enabled'))}",
                             f"🦄 حداقل پاداش هر ⭐: {money(db.get_float('stars_min_reward'))}",
                             f"🔢 تعداد استارز هر آگهی: {int(db.get_float('stars_min_qty'))} تا {int(db.get_float('stars_max_qty'))}",
                             f"⏳ مهلت هر ثبت‌نام دونیت: {int(db.get_float('stars_claim_minutes'))} دقیقه",
                             f"👤 اکانت تشخیص دونیت: <b>{'✅ ' + html.escape(who) if ok else '❌ ' + html.escape(who)}</b>",
                             hint=("با اکانت وصل، ربات می‌بیند «چه کسی» استارز داده و به همان نفر (فقط یک‌بار و به اندازهٔ ثبت‌نامش) پاداش می‌دهد؛ کاربر باید «دونیت کردم» را بزند.\n"
                                   "دونیت‌کنندهٔ ناشناس (نام مخفی) دیده نمی‌شود."
                                   if ok else
                                   "⚠️ بدون اکانت، ربات فقط «مجموع» استارزِ پست را می‌بیند (و فقط اگر ادمین کانال باشد) نه اینکه چه کسی داده. برای دقت بیشتر یک اکانت وارد کنید.")),
                    kb([_tog("stars_enabled", "⭐ دونیت استارز", "os:stars")],
                       [b("👤 تغییر/ورود اکانت" if ok else "👤 ورود اکانت", "acct:start", "success")] + ([b("🗑 جدا کردن اکانت", "acct:logout", "danger")] if ok else []),
                       [_vbtn("stars_min_reward", "🦄 حداقل پاداش هر ⭐")],
                       [_vbtn("quick_star_price", "⚡ قیمت هر ⭐ (سفارش سریع)"), _vbtn("star_tax_pct", "🏛 مالیات ٪")],
                       [_vbtn("stars_min_qty", "🔻 حداقل استارز", lambda v: str(int(v))), _vbtn("stars_max_qty", "🔺 حداکثر استارز", lambda v: str(int(v)))],
                       [_vbtn("stars_claim_minutes", "⏳ مهلت ثبت‌نام (دقیقه)", lambda v: str(int(v)))],
                       [b("🔙 بازگشت", "admin:orderset", "danger")]))
    await c.answer()


SCREENS = {"os:member": os_member, "os:rx": os_rx, "os:rxp": os_rxp, "os:stars": os_stars}   # + "rules" پایین‌تر


@cb(r"^admin:os:", admin=True)
async def os_cb(c, state):
    fn = SCREENS.get(c.data[len("admin:"):])
    if not fn:
        return await c.answer("نامعتبر", show_alert=True)
    await fn(c, state)


FLAG_KEYS = {"stars_enabled", "reaction_orders_enabled", "strict_join", "levels_enabled", "daily_reward_enabled", "daily_auto_enabled", "ref_traits_enabled"}


@cb(r"^flag:", admin=True)
async def flag_toggle(c, state):
    _, key, screen = c.data.split(":", 2)
    if key not in FLAG_KEYS:
        return await c.answer("نامعتبر", show_alert=True)
    v = "0" if db.flag(key) else "1"
    db.set_setting(key, v)
    db.audit(c.from_user.id, "toggle", f"{key}={v}")
    await c.answer("روشن شد" if v == "1" else "خاموش شد")
    if key == "ref_traits_enabled" and v == "1":
        from datetime import datetime, timezone
        db.set_setting("ref_traits_since", datetime.now(timezone.utc).isoformat(timespec="seconds"))   # فقط دعوت‌های بعد از روشن شدن
    if key == "stars_enabled" and v == "1" and owner_only(c):
        import member13_account as acct
        if not acct.connected():
            return await core.edit(c, panel("👤 اکانت برای دونیت استارز",
                                            "برای اینکه ربات بفهمد <b>چه کسی</b> استارز داده و فقط به همان نفر یونی بدهد، یک اکانت تلگرام لازم است.",
                                            "اکانت از این به بعد پست‌ها را چک می‌کند؛ کاربر «دونیت کردم» را می‌زند و ربات خودکار پاداش می‌دهد.",
                                            hint="ترجیحاً یک اکانت جدا (نه اکانت شخصی‌تان) وارد کنید."),
                                   kb([b("👤 ورود اکانت", "acct:start", "success")], [b("⏭ بعداً", "admin:os:stars", "primary")]))
    if screen == "rules":
        return await rules_home(c, state)
    if screen == "money":
        return await money_menu(c, state)
    fn = SCREENS.get(screen)
    if fn:
        await fn(c, state)
    else:
        await money_menu(c, state)


# ───────────────────────── پاداش‌ها و سطح‌ها ─────────────────────────
@cb(r"^admin:money$", admin=True)
async def money_menu(c, state):
    state.clear()
    keys = ["referral_reward", "referral_premium_bonus", "first_login_reward", "daily_reward_amount"]
    if db.plan() == "free":
        keys = ["referral_reward", "first_login_reward"]
    elif db.plan() == "paid":
        keys = ["referral_reward", "first_login_reward", "daily_reward_amount"]
    meta = {k: l for k, l, _ in ui.MONEY_KEYS}
    rows = [[b(f"{meta[k]}: {money(db.get_float(k))}", f"money:set:{k}", "success" if i < 2 else "primary")] for i, k in enumerate(keys)]
    if db.plan() != "free":
        rows.append([_tog("daily_reward_enabled", "🎁 دریافت روزانه", "money"), b("📝 متن جایزه", "money:daily:text", "primary")])
    if db.plan() == "royal":
        rows.append([_tog("daily_auto_enabled", "📨 ارسال خودکار روزانه", "money")])
    if db.plan() == "royal":
        rows.append([_tog("levels_enabled", "🏅 سیستم سطح‌ها", "money"), b("📋 مدیریت سطح‌ها", "admin:lvl:0", "primary")])
        rows.append([b(f"🏅 ضریب درصد بونوس: ×{money(db.get_float('level_bonus_mult', 1))}", "money:set:level_bonus_mult", "primary")])
        rows.append([b("🖼 پاداش گیفت و لول دوستان", "admin:rules", "success")])
    rows.append([b("🔙 بازگشت", "admin:home", "danger")])
    await core.edit(c, panel("🎁 پاداش‌ها و سطح‌ها",
        "برای تغییر هر مقدار روی آن بزنید:",
        f"⭐ پاداش اضافهٔ دعوت کاربر پرمیوم: <b>{money(db.get_float('referral_premium_bonus'))}🦄</b> (۰ = خاموش)",
        f"🏅 سطح‌ها: {onoff(db.flag('levels_enabled'))} — ۳۰ سطح؛ هدیه و درصد بونوس هر سطح قابل ویرایش است",
        f"🎁 متن فعلی جایزه: {html.escape(db.get_setting('daily_reward_text', ''))}",
        hint="درصد بونوس هر سطح × «ضریب» محاسبه می‌شود (مثلاً ضریب ۱۰۰ یعنی ۰٫۰۵ به‌جای ۰٫۰۵٪، ۵٪ شود)."),
        kb(*rows))
    await c.answer()


@cb(r"^admin:lvl:", admin=True)
async def lvl_admin(c, state):
    state.clear()
    page = max(0, int(c.data.split(":")[2]))
    per = 10
    start = 2 + page * per
    levels = list(range(start, min(start + per, LV.MAX_LEVEL + 1)))
    if not levels:
        return await c.answer()
    mult = db.get_float("level_bonus_mult", 1)
    lines = [f"<b>L{n}</b> 🎁 {money(db.level_gift_value(n))}🦄 | ✨ {money(db.level_pct_raw(n))}٪" + (f" (×{money(mult)} = {money(db.level_pct_effective(n))}٪)" if mult != 1 else "") for n in levels]
    btns = [b(f"✏️ سطح {n}", f"lvl:edit:{n}", "primary") for n in levels]
    rows = [btns[i:i + 5] for i in range(0, len(btns), 5)]
    nav = []
    if page > 0:
        nav.append(b("◀️ قبلی", f"admin:lvl:{page - 1}", "primary"))
    if start + per <= LV.MAX_LEVEL:
        nav.append(b("بعدی ▶️", f"admin:lvl:{page + 1}", "primary"))
    await core.edit(c, panel("📋 مدیریت سطح‌ها", *lines, hint="شرط‌های سطح ثابت است؛ فقط هدیه و درصد بونوس هر سطح قابل تغییر است."),
                    kb(*rows, nav, [b("🔙 بازگشت", "admin:money", "danger")]))
    await c.answer()


@cb(r"^lvl:edit:", admin=True)
async def lvl_edit(c, state):
    n = int(c.data.split(":")[2])
    if not 2 <= n <= LV.MAX_LEVEL:
        return await c.answer("نامعتبر", show_alert=True)
    r = LV.requirements(n)
    need = " • ".join(f"{LV.LABELS[m]} {LV.fmt_num(r[m])}" for m in LV.METRICS if r[m])
    page = (n - 2) // 10
    await core.edit(c, panel(f"✏️ سطح {n}", f"شرط‌ها: {need}", f"🎁 هدیه: <b>{money(db.level_gift_value(n))}🦄</b>",
                             f"✨ درصد بونوس: <b>{money(db.level_pct_raw(n))}٪</b>"),
                    kb([b("🎁 تغییر هدیه", f"money:set:lvl_gift_{n}", "success"), b("✨ تغییر درصد", f"money:set:lvl_pct_{n}", "success")],
                       [b("🔙 بازگشت", f"admin:lvl:{page}", "danger")]))
    await c.answer()


@cb(r"^money:daily:toggle$", admin=True)
async def daily_reward_toggle(c, state):
    enabled = not db.flag("daily_reward_enabled")
    db.set_setting("daily_reward_enabled", "1" if enabled else "0")
    db.audit(c.from_user.id, "toggle", f"daily_reward_enabled={int(enabled)}")
    await c.answer("جایزهٔ روزانه روشن شد." if enabled else "جایزهٔ روزانه خاموش شد.")
    await money_menu(c, state)


@cb(r"^money:daily:auto:toggle$", admin=True)
async def daily_auto_reward_toggle(c, state):
    enabled = not db.flag("daily_auto_enabled")
    db.set_setting("daily_auto_enabled", "1" if enabled else "0")
    db.audit(c.from_user.id, "toggle", f"daily_auto_enabled={int(enabled)}")
    await c.answer("ارسال خودکار روزانه روشن شد؛ اجرا هر روز ساعت ۰۰:۰۵ تهران." if enabled else "ارسال خودکار روزانه خاموش شد.")
    await money_menu(c, state)


@cb(r"^money:daily:text$", admin=True)
async def daily_reward_text_ask(c, state):
    state.set_state("text")
    state.update_data(key="daily_reward_text")
    await core.edit(c, panel("📝 متن جایزهٔ روزانه",
        f"متن فعلی: {html.escape(db.get_setting('daily_reward_text', ''))}",
        hint="متن جدید را بفرستید. این متن هنگام دریافت جایزه به کاربر نمایش داده می‌شود؛ HTML را ساده نگه دارید." ),
        ui.back("admin:money", "❌ انصراف"))
    await c.answer()


@cb(r"^money:set:", admin=True)
async def money_ask(c, state):
    key = c.data.split(":")[2]
    meta = key_meta(key)
    if not meta:
        return await c.answer("نامعتبر", show_alert=True)
    if key.startswith("lvl_gift_"):
        cur = money(db.level_gift_value(int(key.rsplit("_", 1)[1])))
    elif key.startswith("lvl_pct_"):
        cur = money(db.level_pct_raw(int(key.rsplit("_", 1)[1])))
    else:
        cur = money(db.get_float(key))
    state.set_state("value")
    state.update_data(key=key)
    await core.edit(c, panel(meta[0], f"مقدار فعلی: <b>{cur}</b>", hint="مقدار جدید را بفرستید (عدد):"),
                    ui.back(back_for(key), "❌ انصراف"))
    await c.answer()


@on_state("value", admin=True)
async def money_save(m, state):
    key = (state.get_data())["key"]
    meta = key_meta(key)
    typ = meta[1]
    v = to_int(m.text) if typ == "int" else to_float(m.text)
    if v is None or v < 0:
        return await core.ans(m, "❌ عدد معتبر و غیرمنفی بفرستید." if typ == "float" else "❌ عدد صحیح و غیرمنفی بفرستید.")
    if key == "daily_reward_amount" and v < 0.1:
        return await core.ans(m, "❌ جایزهٔ روزانه باید حداقل ۰٫۱ یونی باشد.")
    if key in ("reaction_price_10", "reaction_premium_price_10") and v <= 0:
        return await core.ans(m, "❌ قیمت باید بیشتر از صفر باشد.")
    if key == "reaction_max_quantity" and not (1 <= v <= 100):
        return await core.ans(m, "❌ سقف تعداد باید بین ۱ تا ۱۰۰ باشد.")
    if key == "reaction_order_timeout" and not (60 <= v <= 3600):
        return await core.ans(m, "❌ مهلت باید بین ۶۰ تا ۳۶۰۰ ثانیه باشد.")
    if key == "transfer_fee_pct" and v > 90:
        return await core.ans(m, "❌ کارمزد باید بین ۰ تا ۹۰ باشد.")
    if key == "stars_min_reward" and v < 0.01:
        return await core.ans(m, "❌ حداقل پاداش هر ⭐ باید حداقل ۰٫۰۱ باشد.")
    if key in ("stars_min_qty", "stars_max_qty") and v < 1:
        return await core.ans(m, "❌ تعداد باید حداقل ۱ باشد.")
    if key == "stars_claim_minutes" and not (2 <= v <= 240):
        return await core.ans(m, "❌ مهلت باید بین ۲ تا ۲۴۰ دقیقه باشد.")
    if key == "level_bonus_mult" and v > 1000:
        return await core.ans(m, "❌ ضریب حداکثر ۱۰۰۰ است.")
    if key.startswith("lvl_pct_") and v > 100:
        return await core.ans(m, "❌ درصد حداکثر ۱۰۰ است.")
    db.set_setting(key, v)
    db.audit(m.from_user.id, "set_setting", f"{key}={v}")
    state.clear()
    await core.ans(m, f"✅ ذخیره شد: <b>{money(v)}</b>", reply_markup=ui.back(back_for(key)))


# ───────────────────────── شرایط ورود ─────────────────────────
GATE_FLAGS = [("join_required_enabled", "🔐 جوین اجباری"), ("captcha_enabled", "🧩 کپچا"), ("phone_enabled", "📱 تأیید شماره"),
              ("miniapp_enabled", "🔵 مینی‌اپ"), ("strict_join", "🛡 پاداش فقط برای عضو جدید از لینک آگهی")]


@cb(r"^admin:gates$", admin=True)
async def gates(c, state):
    state.clear()
    rows = [[b(f"{label}: {onoff(db.flag(key))}", f"gt:toggle:{key}", "success" if db.flag(key) else "danger")] for key, label in GATE_FLAGS]
    rows.append([b("📋 کانال‌های جوین اجباری", "admin:join", "primary"), b("🔗 لینک مینی‌اپ", "gt:url", "primary")])
    rows.append([b("🔙 بازگشت", "admin:settings", "danger")])
    await core.edit(c, panel("🛡 شرایط ورود", "برای روشن/خاموش کردن هر مورد روی آن بزنید.",
                             hint="«پاداش فقط برای عضو جدید از لینک آگهی» جلوی کسانی را می‌گیرد که از قبل عضو بوده‌اند."), kb(*rows))
    await c.answer()


@cb(r"^gt:toggle:", admin=True)
async def gate_toggle(c, state):
    key = c.data.split(":")[2]
    if key not in dict(GATE_FLAGS):
        return await c.answer("نامعتبر", show_alert=True)
    v = "0" if db.flag(key) else "1"
    db.set_setting(key, v)
    db.audit(c.from_user.id, "toggle", f"{key}={v}")
    await gates(c, state)


@cb(r"^gt:url$", admin=True)
async def miniapp_url_ask(c, state):
    state.set_state("text")
    state.update_data(key="miniapp_url")
    await core.edit(c, panel("🔗 لینک مینی‌اپ", f"فعلی: <code>{html.escape(db.get_setting('miniapp_url') or '-')}</code>",
                             hint="لینک را مثل لینک رفرال یک ربات دیگر بفرستید (مثلاً https://t.me/BotName?start=xxxx یا https://t.me/BotName/app?startapp=xxxx).\n"
                                  "کاربر با زدن دکمه لینک را باز می‌کند و همین‌که برگردد این مرحله را رد شده حساب می‌کنیم؛ نیازی به باز شدن کامل مینی‌اپ نیست."),
                    ui.back("admin:gates", "❌ انصراف"))
    await c.answer()


@on_state("text", admin=True)
async def text_save(m, state):
    key = (state.get_data())["key"]
    v = (m.text or "").strip()
    if key == "miniapp_url" and not v.startswith(("https://", "http://")):
        return await core.ans(m, "❌ لینک باید با https:// شروع شود.")
    db.set_setting(key, v)
    db.audit(m.from_user.id, "set_setting", f"{key}={v}")
    state.clear()
    await core.ans(m, "✅ ذخیره شد.", reply_markup=ui.back("admin:gates"))


@cb(r"^admin:join$", admin=True)
async def join_menu(c, state):
    state.clear()
    chans = db.required_channels()
    lines = [f"• #{r['id']} {html.escape(r['title'] or r['chat_id'])}" for r in chans]
    rows = [[b(f"🗑 حذف #{r['id']} — {(r['title'] or '')[:18]}", f"admin:joindel:{r['id']}", "danger")] for r in chans]
    await core.edit(c, panel("🔐 جوین اجباری", f"وضعیت: <b>{onoff(db.flag('join_required_enabled'))}</b>", *(lines or ["کانالی ثبت نشده."]),
                             hint="ربات باید در کانال‌های جوین اجباری عضو/ادمین باشد تا عضویت را بررسی کند."),
                    kb([b("➕ افزودن کانال", "admin:joinadd", "success")], *rows, [b("🔙 بازگشت", "admin:gates", "danger")]))
    await c.answer()


@cb(r"^admin:joindel:", admin=True)
async def join_del(c, state):
    db.remove_required(int(c.data.split(":")[2]))
    await c.answer("حذف شد")
    await join_menu(c, state)


@cb(r"^admin:joinadd$", admin=True)
async def join_add(c, state):
    state.set_state("join_target")
    await core.edit(c, panel("➕ افزودن جوین اجباری", hint="@username، آیدی عددی یا یک پیام فورواردشده از کانال را بفرستید.\n"
                                                          "ربات باید در آن کانال عضو یا ادمین باشد."), ui.back("admin:join", "❌ انصراف"))
    await c.answer()


@on_state("join_target", admin=True)
async def join_save(m, bot, state):
    info, err = await core.resolve_target(bot, m)
    if not info:
        return await core.ans(m, "❌ " + err)
    ok, _ = await core.bot_admin_state(bot, info["id"])
    try:
        st = (await bot.get_chat_member(info["id"], (await core.me(bot)).id)).status
    except Exception:
        st = "left"
    if st not in core.MEMBER_STATUSES:
        return await core.ans(m, "❌ ربات در این کانال/گروه نیست؛ ابتدا ربات را اضافه (ترجیحاً ادمین) کنید.")
    link = ("https://t.me/" + info["username"][1:]) if info["username"] else ""
    if not link and ok:
        try:
            link = (await bot.create_chat_invite_link(info["id"], name="Force Join")).invite_link
        except Exception:
            link = ""
    if not link:
        return await core.ans(m, "❌ برای کانال خصوصی ربات باید ادمین باشد تا لینک دعوت بسازد.")
    db.add_required(info["id"], info["title"], info["username"], link)
    db.set_setting("join_required_enabled", "1")
    db.audit(m.from_user.id, "add_required", info["id"])
    state.clear()
    await core.ans(m, f"✅ «{html.escape(info['title'])}» به جوین اجباری اضافه و جوین اجباری روشن شد.", reply_markup=ui.back("admin:join"))


# ───────────────────────── کانال رسید ─────────────────────────
@cb(r"^admin:receipt$", admin=True)
async def receipt(c, state):
    state.clear()
    cur = db.get_setting("receipt_channel_id")
    await core.edit(c, panel("🧾 کانال رسید", f"فعلی: <code>{html.escape(cur or 'ثبت نشده')}</code>",
                             hint="آگهی‌های جدید با دکمه‌های «عضویت / دریافت پاداش / ورود به ربات» در این کانال منتشر می‌شوند و شمارنده (مثلاً 3/50) خودکار به‌روز می‌شود."),
                    kb([b("➕ ثبت / تغییر کانال", "admin:receiptset", "success")], [b("🗑 حذف کانال رسید", "admin:receiptdel", "danger")], [b("🔙 بازگشت", "admin:settings", "danger")]))
    await c.answer()


@cb(r"^admin:receiptdel$", admin=True)
async def receipt_del(c, state):
    db.set_setting("receipt_channel_id", "")
    db.set_setting("receipt_channel_url", "")
    await c.answer("حذف شد")
    await receipt(c, state)


@cb(r"^admin:receiptset$", admin=True)
async def receipt_ask(c, state):
    state.set_state("receipt")
    await core.edit(c, panel("🧾 ثبت کانال رسید", hint="@username، آیدی عددی یا یک پیام فورواردشده از کانال را بفرستید.\nربات باید در آن کانال ادمین با دسترسی ارسال پیام باشد."),
                    ui.back("admin:receipt", "❌ انصراف"))
    await c.answer()


@on_state("receipt", admin=True)
async def receipt_save(m, bot, state):
    info, err = await core.resolve_target(bot, m)
    if not info:
        return await core.ans(m, "❌ " + err)
    try:
        cm = await bot.get_chat_member(info["id"], (await core.me(bot)).id)
    except Exception:
        return await core.ans(m, "❌ ربات در این کانال نیست؛ ابتدا ربات را ادمین کنید.")
    can_post = cm.status == "creator" or (cm.status == "administrator" and getattr(cm, "can_post_messages", True) is not False)
    if info["raw_type"] == "channel" and not can_post:
        return await core.ans(m, "❌ ربات باید در این کانال ادمین با دسترسی «ارسال پیام» باشد.")
    if cm.status not in core.MEMBER_STATUSES:
        return await core.ans(m, "❌ ربات در این چت نیست.")
    db.set_setting("receipt_channel_id", info["id"])
    url = ("https://t.me/" + info["username"][1:]) if info["username"] else ""
    if not url:
        try:
            url = (await bot.create_chat_invite_link(info["id"], name="Receipts")).invite_link
        except Exception:
            url = ""
    db.set_setting("receipt_channel_url", url)
    db.audit(m.from_user.id, "set_receipt", info["id"])
    state.clear()
    await core.ans(m, f"✅ کانال رسید «{html.escape(info['title'])}» ثبت شد.", reply_markup=ui.back("admin:receipt"))


# ───────────────────────── همگانی ─────────────────────────
@cb(r"^admin:broadcast$", admin=True)
async def broadcast_ask(c, state):
    state.set_state("broadcast")
    await core.edit(c, panel("📣 پیام همگانی", f"گیرندگان: <b>{len(db.active_user_ids())}</b> کاربر فعال",
                             hint="پیام را بفرستید (متن، عکس، ... هر چیزی)؛ همان‌طور که هست برای همه ارسال می‌شود."), ui.back("admin:home", "❌ انصراف"))
    await c.answer()


async def _broadcast(bot, admin_id, chat_id, msg_id):
    sent = failed = 0
    delay = max(db.get_float("broadcast_delay", 0.05), 0.03)
    for uid in db.active_user_ids():
        for _ in range(2):
            try:
                await bot.copy_message(uid, chat_id, msg_id)
                sent += 1
                break
            except RetryAfter as e:
                await asyncio.sleep(core.retry_secs(e))
            except Forbidden:
                db.set_inactive(uid)
                failed += 1
                break
            except Exception:
                failed += 1
                break
        await asyncio.sleep(delay)
    db.audit(admin_id, "broadcast", f"sent={sent} failed={failed}")
    try:
        await bot.send_message(admin_id, f"📣 ارسال همگانی تمام شد.\n✅ موفق: <b>{sent}</b> | ❌ ناموفق: <b>{failed}</b>")
    except Exception:
        pass


@on_state("broadcast", admin=True)
async def broadcast_go(m, bot, state):
    state.clear()
    core.spawn(_broadcast(bot, m.from_user.id, m.chat.id, m.message_id))
    await core.ans(m, "⏳ ارسال شروع شد؛ پایانش به شما اطلاع داده می‌شود.", reply_markup=ui.back("admin:home"))


# ───────────────────────── ادمین‌ها و لاگ ─────────────────────────
@cb(r"^admin:admins$", admin=True)
async def admins(c, state):
    if not owner_only(c):
        return await c.answer("فقط مالک اصلی.", show_alert=True)
    state.clear()
    rows = db.admins()
    btns = [[b(f"🗑 حذف {r['user_id']}", f"admin:admindel:{r['user_id']}", "danger")] for r in rows]
    await core.edit(c, panel("👥 ادمین‌ها", f"👑 مالک: <code>{settings.OWNER_ID}</code>", *[f"• <code>{r['user_id']}</code>" for r in rows]),
                    kb([b("➕ افزودن ادمین", "admin:adminadd", "success")], *btns, [b("🔙 بازگشت", "admin:settings", "danger")]))
    await c.answer()


@cb(r"^admin:adminadd$", admin=True)
async def admin_add(c, state):
    if not owner_only(c):
        return await c.answer("فقط مالک اصلی.", show_alert=True)
    state.set_state("add_admin")
    await core.edit(c, panel("➕ افزودن ادمین", hint="آیدی عددی کاربر را بفرستید:"), ui.back("admin:admins", "❌ انصراف"))
    await c.answer()


@on_state("add_admin", admin=True)
async def admin_add_do(m, state):
    uid = to_int(m.text)
    if m.from_user.id != settings.OWNER_ID or not uid or uid <= 0:
        return await core.ans(m, "❌ آیدی عددی معتبر بفرستید.")
    db.add_admin(uid, m.from_user.id)
    db.audit(m.from_user.id, "add_admin", uid)
    state.clear()
    await core.ans(m, "✅ ادمین اضافه شد.", reply_markup=ui.back("admin:admins"))


@cb(r"^admin:admindel:", admin=True)
async def admin_del(c, state):
    if not owner_only(c):
        return await c.answer("فقط مالک اصلی.", show_alert=True)
    uid = int(c.data.split(":")[2])
    db.del_admin(uid)
    db.audit(c.from_user.id, "del_admin", uid)
    await c.answer("حذف شد")
    await admins(c, state)


@cb(r"^admin:audit$", admin=True)
async def audit(c):
    rows = db.recent_audit(20)
    lines = [f"<code>{r['created_at'][5:16].replace('T', ' ')}</code> {r['actor_id']} · {html.escape(r['action'])} · {html.escape((r['details'] or '')[:40])}" for r in rows]
    await core.edit(c, panel("🧾 لاگ مدیریت", *(lines or ["لاگی نیست."])), ui.back("admin:home"))
    await c.answer()


# ───────────────────────── لغو آگهی توسط خود کاربر ─────────────────────────
async def show_expiry(c, state):
    state.clear()
    refund = db.flag("user_cancel_refund")
    rows = [[b(f"💸 یونی باقی‌مانده: {'برگردد به کاربر' if refund else 'بسوزد (برنگردد)'}", "expiry:refund", "success" if refund else "danger")],
            [b("🔙 بازگشت", "admin:orderset", "danger")]]
    await core.edit(c, panel("💸 لغو آگهی توسط کاربر",
                             "وقتی خودِ کاربر آگهی‌اش را لغو کند، یونیِ باقی‌مانده: " + ("<b>💸 به او برمی‌گردد</b>" if refund else "<b>🔥 برنمی‌گردد و می‌سوزد</b>"),
                             hint="آگهی‌ها حذف خودکار ندارند و تا کامل شدن یا لغو دستی در کانال می‌مانند. لغو توسط مدیر/مالک یا بسته شدن به‌خاطر بلاک کانال همیشه با بازگشت وجه است."),
                    kb(*rows))
    await c.answer()


@cb(r"^admin:expiry$", admin=True)
async def expiry_home(c, state):
    await show_expiry(c, state)


@cb(r"^expiry:refund$", admin=True)
async def expiry_refund(c, state):
    v = "0" if db.flag("user_cancel_refund") else "1"
    db.set_setting("user_cancel_refund", v)
    db.audit(c.from_user.id, "toggle", f"user_cancel_refund={v}")
    await show_expiry(c, state)


# ───────────────────────── اکانت ربات ممبرگیر (ورود با شماره و کد) ─────────────────────────
LOGINS = {}


async def _drop_login(uid):
    cl = LOGINS.pop(uid, None)
    if cl:
        try:
            await cl["client"].disconnect()
        except Exception:
            pass


@cb(r"^acct:start$", admin=True)
async def acct_start(c, state):
    if not owner_only(c):
        return await c.answer("فقط مالک اصلی می‌تواند اکانت وارد کند.", show_alert=True)
    import member13_account as acct
    state.clear()
    await _drop_login(c.from_user.id)
    if acct.has_creds():
        state.set_state("acct_phone")
        await core.edit(c, panel("👤 ورود اکانت", hint="شمارهٔ اکانت را با + و کد کشور بفرستید (مثل +989120000000)."), ui.back("admin:os:stars", "❌ انصراف"))
    else:
        state.set_state("acct_api_id")
        await core.edit(c, panel("👤 ورود اکانت — API ID",
                                 "از <code>my.telegram.org</code> ← API development tools یک برنامه بسازید و <b>API ID</b> و <b>API HASH</b> را بردارید.",
                                 hint="اول <b>API ID</b> (عدد) را بفرستید:"), ui.back("admin:os:stars", "❌ انصراف"))
    await c.answer()


@on_state("acct_api_id", admin=True)
async def acct_api_id_step(m, state):
    if m.from_user.id != settings.OWNER_ID:
        return state.clear()
    v = to_int(m.text)
    if not v or v <= 0:
        return await core.ans(m, "❌ API ID باید عدد باشد.")
    state.update_data(api_id=v)
    state.set_state("acct_api_hash")
    await core.ans(m, panel("👤 ورود اکانت — API HASH", hint="حالا <b>API HASH</b> (رشتهٔ ۳۲ حرفی) را بفرستید:"), reply_markup=ui.back("admin:os:stars", "❌ انصراف"))


@on_state("acct_api_hash", admin=True)
async def acct_api_hash_step(m, state):
    if m.from_user.id != settings.OWNER_ID:
        return state.clear()
    h = (m.text or "").strip()
    try:
        await m.delete()
    except Exception:
        pass
    import re as _re
    if not _re.fullmatch(r"[0-9a-fA-F]{32}", h):
        return await core.ans(m, "❌ API HASH باید ۳۲ حرف (۰-۹ و a-f) باشد.")
    state.update_data(api_hash=h)
    state.set_state("acct_phone")
    await core.ans(m, panel("👤 ورود اکانت", hint="شمارهٔ اکانت را با + و کد کشور بفرستید (مثل +989120000000)."), reply_markup=ui.back("admin:os:stars", "❌ انصراف"))


@on_state("acct_phone", admin=True)
async def acct_phone_step(m, state):
    if m.from_user.id != settings.OWNER_ID:
        return state.clear()
    import re as _re
    import member13_account as acct
    phone = _re.sub(r"[\s\-()]", "", num(m.text))
    if not _re.fullmatch(r"\+\d{8,15}", phone):
        return await core.ans(m, "❌ شماره را با + و کد کشور بفرستید (مثل +989120000000).")
    d = state.get_data()
    api_id, api_hash = (d.get("api_id"), d.get("api_hash")) if d.get("api_id") else acct.api_creds()
    await _drop_login(m.from_user.id)
    try:
        client, h = await acct.begin_login(api_id, api_hash, phone)
    except Exception as e:
        state.clear()
        return await core.ans(m, "❌ ارسال کد ناموفق: <code>%s</code>\nAPI ID/HASH و شماره را بررسی و دوباره شروع کنید." % html.escape(str(e)[:200]),
                              reply_markup=ui.back("admin:os:stars"))
    LOGINS[m.from_user.id] = {"client": client, "phone": phone, "hash": h, "api_id": api_id, "api_hash": api_hash}
    state.set_state("acct_code")
    await core.ans(m, panel("🔐 کد ورود", hint="کدی که تلگرام فرستاد را <b>با فاصله بین ارقام</b> بفرستید (مثلاً <code>1 2 3 4 5</code>) تا تلگرام آن را نبندد."),
                   reply_markup=ui.back("admin:os:stars", "❌ انصراف"))


async def _acct_done(m, state):
    import member13_account as acct
    cl = LOGINS.pop(m.from_user.id, None)
    state.clear()
    me = await acct.save_login(cl["client"], cl.get("api_id"), cl.get("api_hash"))
    db.audit(m.from_user.id, "acct_login", str(getattr(me, "id", "")))
    await core.ans(m, panel("✅ اکانت وصل شد", f"👤 {html.escape(acct.label())}",
                         hint="از این به بعد این اکانت پست‌های آگهی استارز را چک می‌کند و (در صورت روشن بودن) گیفت/لول دوستان دعوت‌شده را می‌خواند."),
                   reply_markup=kb([b("⭐ تنظیمات استارز", "admin:os:stars", "success")], [b("🔙 بازگشت", "admin:home", "danger")]))


@on_state("acct_code", admin=True)
async def acct_code_step(m, state):
    if m.from_user.id != settings.OWNER_ID:
        return state.clear()
    import re as _re
    cl = LOGINS.get(m.from_user.id)
    code = _re.sub(r"\D", "", num(m.text))
    try:
        await m.delete()
    except Exception:
        pass
    if not cl:
        state.clear()
        return await core.ans(m, "⌛ جلسهٔ ورود منقضی شد؛ دوباره شروع کنید.", reply_markup=ui.back("admin:os:stars"))
    if not (4 <= len(code) <= 7):
        return await core.ans(m, "❌ کد را با فاصله بین ارقام بفرستید (مثل 1 2 3 4 5).")
    from telethon.errors import PhoneCodeExpiredError, PhoneCodeInvalidError, SessionPasswordNeededError
    try:
        await cl["client"].sign_in(cl["phone"], code, phone_code_hash=cl["hash"])
    except SessionPasswordNeededError:
        state.set_state("acct_2fa")
        return await core.ans(m, panel("🔒 رمز دومرحله‌ای", hint="رمز دومرحله‌ای (2FA) اکانت را بفرستید. پیام پاک می‌شود."), reply_markup=ui.back("admin:os:stars", "❌ انصراف"))
    except PhoneCodeInvalidError:
        return await core.ans(m, "❌ کد اشتباه است؛ دوباره بفرستید.")
    except PhoneCodeExpiredError:
        await _drop_login(m.from_user.id)
        state.clear()
        return await core.ans(m, "⌛ کد منقضی شد؛ دوباره شروع کنید.", reply_markup=ui.back("admin:os:stars"))
    except Exception as e:
        await _drop_login(m.from_user.id)
        state.clear()
        return await core.ans(m, "❌ ورود ناموفق: <code>%s</code>" % html.escape(str(e)[:200]), reply_markup=ui.back("admin:os:stars"))
    await _acct_done(m, state)


@on_state("acct_2fa", admin=True)
async def acct_2fa_step(m, state):
    if m.from_user.id != settings.OWNER_ID:
        return state.clear()
    cl = LOGINS.get(m.from_user.id)
    pw = m.text or ""
    try:
        await m.delete()
    except Exception:
        pass
    if not cl:
        state.clear()
        return await core.ans(m, "⌛ جلسهٔ ورود منقضی شد؛ دوباره شروع کنید.", reply_markup=ui.back("admin:os:stars"))
    try:
        await cl["client"].sign_in(password=pw)
    except Exception as e:
        return await core.ans(m, "❌ رمز اشتباه است: <code>%s</code>\nدوباره بفرستید." % html.escape(str(e)[:120]))
    await _acct_done(m, state)


@cb(r"^acct:logout$", admin=True)
async def acct_logout(c, state):
    if not owner_only(c):
        return await c.answer("فقط مالک اصلی.", show_alert=True)
    import member13_account as acct
    await acct.logout()
    db.audit(c.from_user.id, "acct_logout", "")
    await c.answer("اکانت جدا شد")
    await os_stars(c, state)


# ───────────────────────── پاداش گیفت / NFT / لول زیرمجموعه ─────────────────────────
async def rules_home(c, state):
    state.clear()
    import member13_account as acct
    ok, who = await acct.status()
    on = db.flag("ref_traits_enabled")
    rows = db.ref_rules()
    lines = [f"وضعیت: <b>{onoff(on)}</b>", f"👤 اکانت کمکی: <b>{'✅ ' + html.escape(who) if ok else '❌ وصل نیست'}</b>", ""]
    lines.append(db.ref_rules_text() or "هنوز قانونی نساخته‌اید.")
    btns = [[b(f"🗑 {db.RULE_KINDS[r['kind']].split(' ', 1)[0]} {db.rule_range_txt(r)} ← {float(r['reward']):g}", f"rule:del:{r['id']}", "danger")] for r in rows]
    await core.edit(c, panel("🖼 پاداش گیفت و لول دوستان", *lines,
                             hint="وقتی دوستِ دعوت‌شده فعال شد، ربات گیفت‌ها و لول تلگرامی‌اش را می‌سنجد و این پاداش‌ها را (فقط یک‌بار) به دعوت‌کننده می‌دهد. "
                                  "در هر دسته بهترین قانونِ منطبق اعمال می‌شود و دسته‌ها با هم جمع می‌شوند.\n"
                                  "ربات اول از Bot API می‌خواند؛ اگر نشد از اکانت کمکی (کاربر باید یوزرنیم داشته باشد). گیفت‌های مخفی‌شده دیده نمی‌شوند."),
                    kb([_tog("ref_traits_enabled", "🖼 پاداش گیفت و لول", "rules")],
                       [b("➕ گیفت NFT", "rule:add:nft", "success"), b("➕ گیفت معمولی", "rule:add:gift", "success"), b("➕ لول", "rule:add:level", "success")],
                       *btns,
                       [b("👤 اکانت", "admin:os:stars", "primary"), b("🔙 بازگشت", "admin:money", "danger")]))
    await c.answer()


SCREENS["rules"] = rules_home


@cb(r"^admin:rules$", admin=True)
async def rules_cb(c, state):
    await rules_home(c, state)


@cb(r"^rule:add:", admin=True)
async def rule_add(c, state):
    kind = c.data.split(":")[2]
    if kind not in db.RULE_KINDS:
        return await c.answer("نامعتبر", show_alert=True)
    state.set_state("rule_lo")
    state.update_data(kind=kind)
    what = {"nft": "حداقل تعداد گیفت NFT", "gift": "حداقل تعداد گیفت معمولی", "level": "لولِ شروع (از چه لولی)"}[kind]
    await core.edit(c, panel(f"➕ قانون {db.RULE_KINDS[kind]}", hint=f"{what} را بفرستید (عدد):"), ui.back("admin:rules", "❌ انصراف"))
    await c.answer()


@on_state("rule_lo", admin=True)
async def rule_lo(m, state):
    v = to_int(m.text)
    if v is None or v < 0:
        return await core.ans(m, "❌ عدد صحیح و غیرمنفی بفرستید.")
    state.update_data(lo=v)
    state.set_state("rule_hi")
    d = state.get_data()
    what = "تا چه لولی" if d["kind"] == "level" else "حداکثر تعداد"
    await core.ans(m, panel("➕ سقف بازه", hint=f"{what}؟ (عدد) — برای «بدون سقف / به بالا» عدد <b>0</b> بفرستید."), reply_markup=ui.back("admin:rules", "❌ انصراف"))


@on_state("rule_hi", admin=True)
async def rule_hi(m, state):
    d = state.get_data()
    v = to_int(m.text)
    if v is None or v < 0 or (v and v < d["lo"]):
        return await core.ans(m, "❌ عدد صحیح بفرستید؛ ۰ یعنی بدون سقف، وگرنه نباید از شروعِ بازه کمتر باشد.")
    state.update_data(hi=v)
    state.set_state("rule_reward")
    await core.ans(m, panel("➕ مقدار پاداش", hint="پاداش دعوت‌کننده برای این بازه چند 🦄 باشد؟ (عدد)"), reply_markup=ui.back("admin:rules", "❌ انصراف"))


@on_state("rule_reward", admin=True)
async def rule_reward(m, state):
    v = to_float(m.text)
    if v is None or v <= 0 or v > 1000000:
        return await core.ans(m, "❌ عددی بزرگ‌تر از صفر بفرستید.")
    d = state.get_data()
    rid = db.ref_rule_add(d["kind"], d["lo"], d["hi"], v)
    db.audit(m.from_user.id, "rule_add", f"{rid}:{d['kind']}:{d['lo']}-{d['hi']}={v}")
    state.clear()
    await core.ans(m, f"✅ قانون ثبت شد: {db.RULE_KINDS[d['kind']]} — <b>{v:g}🦄</b>", reply_markup=kb([b("🖼 قانون‌ها", "admin:rules", "success")]))


@cb(r"^rule:del:", admin=True)
async def rule_del(c, state):
    db.ref_rule_del(int(c.data.split(":")[2]))
    db.audit(c.from_user.id, "rule_del", c.data.split(":")[2])
    await c.answer("حذف شد")
    await rules_home(c, state)
