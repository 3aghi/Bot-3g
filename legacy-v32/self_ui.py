"""Self panel (glass inline buttons) rendered by the manager bot for the account owner."""
import asyncio, time
from datetime import datetime, timezone
from pyrogram.types import InlineKeyboardMarkup as KB, InlineKeyboardButton as Bt
from pyrogram.errors import MessageNotModified
import self_db as db
from self_db import log_error
from self_utils import FONTS, FONT_TITLES, esc, fdate, fdur
from self_texts import REL_TITLES, GENDER_FA
import self_gifts

PER_PAGE = 8
MODE_TITLES = {"contains": "🔍 جستجو", "exact": "💬 معمولی", "reply_only": "↩️ ریپلای"}
LOC_TITLES = {"all": "🌐 همه‌جا", "groups": "👥 گروه‌ها", "pvs": "👤 پیوی‌ها", "chat": "📌 همین‌جا"}
TM_TITLES = {"selected": "🎯 انتخابی", "groups_all": "👥 همه گروه‌ها", "pv_all": "👤 همه پیوی‌ها", "both_all": "🌐 گروه‌ها + پیوی‌ها"}
INTERVALS = [(1, "1د"), (2, "2د"), (3, "3د"), (4, "4د"), (5, "5د"), (10, "10د"), (15, "15د"), (30, "30د"),
             (60, "1س"), (180, "3س"), (360, "6س"), (1440, "24س")]


import contextvars
_PANEL_AID = contextvars.ContextVar("panel_aid", default=0)


def B(t, d):
    a = _PANEL_AID.get()
    if a and d.startswith("s:") and "~" not in d:
        d = f"{d}~{a}"                       # panel owner tag: other users cannot use / hijack this panel
    return Bt(t, callback_data=d)


def short(s, n=26):
    s = (s or "").replace("\n", " ")
    return s if len(s) <= n else s[: n - 1] + "…"


def sub_block(aid):
    s = db.sub_info(aid)
    if not s["active"]:
        return "⏳ اشتراک: <b>منقضی شده</b>"
    return f"⏳ اشتراک: <b>{s['days']} روز مانده</b> (تا {fdate(s['expire'])})"


def back(to="home"):
    return [B("🔙 بازگشت", f"s:{to}")]


# هر مسیر/عمل کدام ویژگی را لازم دارد (پلن: Normal < Pro < Pro Max < VIP)
FEATURE_PATHS = {
    "analysis": {"an", "anres"},
    "scan": {"scan"},
    "pvgate": {"pvg"},
    "tabchi": {"ads", "fwds", "job", "jdelq", "modes", "int", "tg"},
    "gift": {"gift", "gspd", "gpick", "gdur", "gords", "gord", "glog"},
}
FEATURE_ACTS = {
    "analysis": {"anask", "ann"},
    "sender": {"bcast"},
    "scan": {"scanrun", "sbc"},
    "pvgate": {"pvgtog", "pvgset", "pvgclr"},
    "tabchi": {"jnew", "jtog", "jnow", "jbanner", "jname", "jintc", "jmode", "tgask", "tgdel", "jint", "srcask", "jdelok"},
    "gift": {"gq", "gcancel", "gspeed", "gspdset", "gbud", "gnew", "gtog", "gall", "gok", "gdurset", "gstop", "gqty", "gqtyc", "gext", "gdel"},
}
PATH_FEATURE = {x: f for f, xs in FEATURE_PATHS.items() for x in xs}
ACT_FEATURE = {x: f for f, xs in FEATURE_ACTS.items() for x in xs}
PLAN_LADDER = ("<b>Normal</b>: ساعت کنار اسم، پاسخ خودکار (۳۰ در ساعت)، ری‌اکشن، عشق/دشمن/رفیق، خوشامد گروه — 🔒 سندر و آنالیز\n"
               "<b>Pro</b>: + آنالیز گروه و جوین اجباری پیوی (پاسخ خودکار ۵۰ در ساعت)\n"
               "<b>Pro Max</b>: + سندر: ارسال/فوروارد بنر و پیام، و تبچی (پاسخ خودکار ۲۰۰ در ساعت)\n"
               "<b>⭐ VIP</b>: + تشخیص کاربران Premium و Gift‌دار و ارسال به آن‌ها، خرید خودکار گیفت (پاسخ خودکار نامحدود)")


async def r_lock(eng, p):
    feat = p[1] if len(p) > 1 and p[1] in db.FEATURE_MIN else "gift"
    need = db.TIER_TITLE[db.FEATURE_MIN[feat]]
    cur = db.TIER_TITLE[db.tier_of(eng.aid)]
    return (f"🔒 <b>{db.FEATURE_FA[feat]}</b> از پلن <b>{need}</b> به بالا باز است.\nپلن فعلی شما: <b>{cur}</b>\n\n"
            f"{PLAN_LADDER}\n\nبرای ارتقا از پنل خرید ربات سلف‌ساز، پلن بالاتر را بخرید."), KB([back()])


async def render(eng, path):
    p = path.split(":")
    aid = eng.aid
    _PANEL_AID.set(aid)
    name = p[0]
    feat = PATH_FEATURE.get(name)
    if feat and not db.can(aid, feat):
        return await r_lock(eng, ["lock", feat])
    fn = globals().get("r_" + name)
    if not fn:
        return await r_home(eng, p)
    return await fn(eng, p)


async def r_home(eng, p):
    me = eng.me
    txt = (f"🤖 <b>پنل سلف</b>\n👤 {esc(me.first_name)}\n{sub_block(eng.aid)}\n"
           f"🔌 وضعیت: {'🟢 روشن' if eng.client.is_connected else '🔴 قطع'} · 🏷 پلن: <b>{db.TIER_TITLE[db.tier_of(eng.aid)]}</b>")
    lk = lambda f: "" if db.can(eng.aid, f) else "🔒 "
    txt += ("\n\n🃏 <b>Auto AD</b>: تبلیغات، فوروارد کانال، سندر و آنالیز\n🎁 <b>Auto Nft</b>: خرید خودکار گیفت\n"
            "💬 <b>Auto chat</b>: پاسخ خودکار، عشق/دشمن/رفیق، ری‌اکشن\n💥 <b>Story</b>: ساعت یا وضعیت آنلاین کنار نام\n"
            "🧰 <b>Tools</b>: خوشامد گروه، جوین اجباری پیوی\n📚 <b>Halp</b>: راهنما و آمار\n🔒 = نیازمند پلن بالاتر")
    kb = [
        [B(lk("tabchi") + "🃏Auto AD | تبچی🃏", "s:tabchi"), B(lk("gift") + "🎁Auto Nft | خرید🎁", "s:gift")],
        [B("💬Auto chat | چت💬", "s:chat"), B("💥Story | وضعیت💥", "s:clk")],
        [B("🧰 ابزار ها | Tools 🧰", "s:tools"), B("📚 Halp | راهنما 📚", "s:help")],
    ]
    return txt, KB(kb)


async def r_chat(eng, p):
    n_r = len(db.list_rules(eng.aid))
    n_rel = sum(len(db.list_relations(eng.aid, r)) for r in REL_TITLES)
    n_rx = len(db.list_reactions(eng.aid))
    used, lim, _left = db.ar_usage(eng.aid)
    txt = ("💬 <b>Auto chat | چت</b>\n━━━━━━━━━━━━━━━\n"
           f"💬 <b>پاسخ خودکار</b> ({n_r}): به کلمه‌ها در گروه/پیوی جواب می‌دهد.\n"
           f"❤️ <b>عشق / دشمن / رفیق</b> ({n_rel}): برای هر نفر جملهٔ مخصوص.\n"
           f"🥰 <b>ری‌اکشن</b> ({n_rx}): روی همهٔ پیام‌های یک نفر ری‌اکشن می‌زند.\n\n"
           f"⏱ سقف پاسخ خودکار: <b>{'نامحدود' if lim is None else f'{used}/{lim} در ساعت'}</b>")
    return txt, KB([[B("💬 پاسخ خودکار", "s:rep:0")], [B("❤️ عشق/دشمن/رفیق", "s:rel"), B("🥰 ری‌اکشن", "s:rx")], back()])


async def r_tabchi(eng, p):
    lk = lambda f: "" if db.can(eng.aid, f) else "🔒 "
    txt = ("🃏 <b>Auto AD | تبچی</b>\n━━━━━━━━━━━━━━━\n"
           "📢 <b>تبلیغات</b>: بنر + مقصد + زمان‌بندی.\n🔁 <b>فوروارد کانال</b>: پست‌های جدید کانال را خودکار فوروارد می‌کند.\n"
           "🔍 <b>سندر و آنالیز</b>: فعال‌های یک گروه، ارسال/فوروارد همگانی و تشخیص Premium/Gift.\n\n🔒 = نیازمند پلن بالاتر")
    return txt, KB([[B(lk("tabchi") + "📢 تبلیغات", "s:ads"), B(lk("tabchi") + "🔁 فوروارد کانال", "s:fwds")],
                    [B(lk("analysis") + "🔍 سندر و آنالیز", "s:an:0")], back()])


async def r_tools(eng, p):
    lk = lambda f: "" if db.can(eng.aid, f) else "🔒 "
    n_w = len(db.list_welcomes(eng.aid))
    if eng.pg is None:
        eng.pg_reload()
    on = eng.pg["enabled"] and bool(eng.pg["chat_id"])
    txt = ("🧰 <b>ابزار ها | Tools</b>\n━━━━━━━━━━━━━━━\n"
           f"👋 <b>خوشامد گروه</b> ({n_w} گروه): با ورود هر عضو جدید او را تگ می‌کند.\n"
           f"🔒 <b>جوین اجباری پیوی</b> ({'🟢 روشن' if on else '🔴 خاموش'}): فقط اعضای کانالت می‌توانند در پیوی پیام بدهند.\n\n"
           "⌨️ <b>دستورها</b> (در هر چتی):\n• <code>سلف اف</code> / <code>سلف آن</code> — خاموش/روشن‌کردن سلف\n"
           "• <code>تاس 4</code> — تاسی که عدد دلخواه (۱ تا ۶) بیاید\n• <code>پنل</code> — باز کردن همین پنل")
    return txt, KB([[B("👋 خوشامد گروه", "s:wel"), B(lk("pvgate") + "🔒 جوین اجباری پیوی", "s:pvg")], back()])


async def r_rep(eng, p):
    page = int(p[1]) if len(p) > 1 else 0
    rules = db.list_rules(eng.aid)
    chunk = rules[page * PER_PAGE:(page + 1) * PER_PAGE]
    txt = ("💬 <b>پاسخ‌های خودکار</b>\n\nافزودن: <code>پاسخ 'سلام' سلام خوبی</code>\n"
           "حذف: <code>حذف پاسخ 'سلام'</code>\n(دستور را در هر چتی بفرست؛ بعد مکان و نوع را با دکمه انتخاب کن)\n\n")
    txt += "\n".join(f"{i}. «{esc(short(r['trigger_text'], 20))}» ← {esc(short(r['response_text'], 24))} "
                     f"[{MODE_TITLES.get(r['mode'], r['mode'])}|{LOC_TITLES.get(r['location_type'], '')}]"
                     for i, r in enumerate(chunk, page * PER_PAGE + 1)) if chunk else "هنوز پاسخی ثبت نشده."
    kb = [[B(f"🗑 {short(r['trigger_text'], 18)}", f"s:repdel:{r['id']}:{page}")] for r in chunk]
    nav = []
    if page > 0: nav.append(B("⬅️", f"s:rep:{page - 1}"))
    if (page + 1) * PER_PAGE < len(rules): nav.append(B("➡️", f"s:rep:{page + 1}"))
    if nav: kb.append(nav)
    kb.append(back("chat"))
    return txt, KB(kb)


async def _jobs_list(eng, kind):
    jobs = db.list_jobs(eng.aid, kind)
    title = "📢 <b>تبلیغات (تبچی)</b>" if kind == "ad" else "🔁 <b>فوروارد خودکار پست کانال</b>"
    hint = ("بنر بساز، مقصد و زمان را تعیین کن؛ سلف طبق زمان‌بندی ارسال می‌کند." if kind == "ad" else
            "کانال مبدا را با لینک/آیدی/فوروارد بده؛ هر پست جدید کانال به مقصدها فوروارد می‌شود.")
    txt = f"{title}\n{hint}\n\n" + ("\n".join(f"{'✅' if j['enabled'] else '⛔'} {esc(j['name'] or 'بدون نام')}" for j in jobs)
                                    if jobs else "هنوز موردی ساخته نشده.")
    kb = [[B(("• " if kind == "ad" else "") + "📢 تبلیغات", "s:ads"), B(("• " if kind == "fwd" else "") + "🔁 فوروارد کانال", "s:fwds")]]
    kb += [[B(f"{'✅' if j['enabled'] else '⛔'} {short(j['name'] or 'بدون نام', 24)}", f"s:job:{j['id']}")] for j in jobs]
    if len(jobs) < 10:
        kb.append([B("➕ تبلیغ جدید" if kind == "ad" else "➕ فوروارد جدید", f"s:jnew:{kind}")])
    kb.append(back("tabchi"))
    return txt, KB(kb)


async def r_ads(eng, p): return await _jobs_list(eng, "ad")
async def r_fwds(eng, p): return await _jobs_list(eng, "fwd")


def _target_text(job):
    m = job["target_mode"]
    if m == "selected":
        return f"{TM_TITLES[m]} ({len(db.job_targets(job['id']))} چت)"
    return TM_TITLES.get(m, m)


async def r_job(eng, p):
    job = db.get_job(int(p[1]))
    if not job or job["account_id"] != eng.aid:
        return await r_home(eng, p)
    lr = fdate(datetime.fromtimestamp(job["last_run"], timezone.utc)) if job["last_run"] else "—"
    st = "✅ روشن" if job["enabled"] else "⛔ خاموش"
    if job["kind"] == "ad":
        ban = ("📎 " + esc(short(job["text"], 45))) if job["src_msg"] else (
            esc(short(job["text"], 40)) if job["text"] else "ثبت نشده")
        txt = (f"📢 <b>{esc(job['name'] or 'تبلیغ')}</b>\n📝 بنر: {ban}\n🎯 مقصد: {_target_text(job)}\n"
               f"⏱ هر {job['interval_min']} دقیقه\nوضعیت: {st}\n🕓 آخرین ارسال: {lr}")
        kb = [[B("⏸ خاموش" if job["enabled"] else "▶️ روشن", f"s:jtog:{job['id']}"), B("🚀 ارسال فوری", f"s:jnow:{job['id']}")],
              [B("📝 بنر", f"s:jbanner:{job['id']}"), B("🎯 مقصد", f"s:modes:{job['id']}")],
              [B("⏱ زمان", f"s:int:{job['id']}"), B("✏️ نام", f"s:jname:{job['id']}")],
              [B("🗑 حذف", f"s:jdelq:{job['id']}"), B("🔙", "s:ads")]]
    else:
        src = "ثبت نشده"
        if job["source_chat"]:
            src = db.get_config(f"jsrc_title:{job['id']}", "") or str(job["source_chat"])
        txt = (f"🔁 <b>{esc(job['name'] or 'فوروارد')}</b>\n📡 کانال مبدا: {esc(src)}\n🎯 مقصد: {_target_text(job)}\nوضعیت: {st}")
        kb = [[B("⏸ خاموش" if job["enabled"] else "▶️ روشن", f"s:jtog:{job['id']}")],
              [B("📡 کانال مبدا", f"s:srcask:{job['id']}"), B("🎯 مقصد", f"s:modes:{job['id']}")],
              [B("✏️ نام", f"s:jname:{job['id']}"), B("🗑 حذف", f"s:jdelq:{job['id']}")],
              [B("🔙", "s:fwds")]]
    return txt, KB(kb)


async def r_jdelq(eng, p):
    j = db.get_job(int(p[1]))
    return "⚠️ حذف شود؟", KB([[B("✅ بله", f"s:jdelok:{p[1]}"), B("❌ خیر", f"s:job:{p[1]}")]])


async def r_modes(eng, p):
    jid = p[1]
    kb = [[B(t, f"s:jmode:{jid}:{m}")] for m, t in TM_TITLES.items()]
    kb.append([B("🔙", f"s:job:{jid}")])
    return "🎯 <b>مقصد ارسال</b>\nانتخابی = مقصدها را با لینک، آیدی یا فوروارد یک پیام اضافه می‌کنی (بدون اسکن همهٔ گفتگوها).\n«همه گروه‌ها/پیوی‌ها» فقط لحظهٔ ارسال گفتگوها را می‌خواند و بلافاصله رها می‌کند.", KB(kb)


async def r_int(eng, p):
    jid = p[1]
    rows = [B(t, f"s:jint:{jid}:{m}") for m, t in INTERVALS]
    kb = [rows[i:i + 4] for i in range(0, len(rows), 4)] + [[B("✍️ دلخواه (دقیقه)", f"s:jintc:{jid}")], [B("🔙", f"s:job:{jid}")]]
    return ("⏱ <b>فاصله ارسال</b>\nاز ۱ دقیقه به بالا هر عددی. فاصله‌ی خیلی کم با تعداد مقصد زیاد ممکن است "
            "تلگرام را محدود کند؛ بین هر ارسال چند ثانیه مکث می‌شود."), KB(kb)


async def r_tg(eng, p):
    jid = int(p[1])
    items = db.job_targets(jid)
    lines = [f"• {esc(short(t or str(c), 30))}" for c, t in items[:30]] or ["هنوز مقصدی اضافه نشده."]
    txt = (f"🎯 <b>مقصدهای ارسال</b> ({len(items)})\n\n" + "\n".join(lines) +
           "\n\n➕ دکمهٔ زیر را بزن و <b>لینک</b> گروه، <b>@یوزرنیم</b>، <b>آیدی عددی</b> یا یک <b>پیام فورواردشده</b> از آن چت را بفرست.")
    kb = [[B(f"🗑 {short(t or str(c), 24)}", f"s:tgdel:{jid}:{c}")] for c, t in items[:30]]
    kb.append([B("➕ افزودن مقصد", f"s:tgask:{jid}")])
    kb.append([B("🔙", f"s:job:{jid}")])
    return txt, KB(kb)


async def r_ask(eng, p):
    kind, jid = p[1], p[2]
    msgs = {"banner": "📝 <b>بنر</b> را همین حالا بفرست (تا ۳ دقیقه فرصت داری).\n"
                      "هر چیزی قبول است: متن با هر فرمت و نقل‌قول، عکس+کپشن، ویدیو، موزیک، ویس، فایل، استیکر...\n"
                      "دقیقاً با همان فرمت ارسال می‌شود. نسخه‌ای از آن در Saved Messages نگه داشته می‌شود.\n"
                      "💡 یا روی یک پیام (مثلاً پست کانال) ریپلای کن و بنویس <code>همین</code>.\n«لغو» = انصراف",
            "tgadd": "➕ <b>مقصد جدید</b>\nلینک گروه، @یوزرنیم، آیدی عددی یا یک پیام فورواردشده از آن چت را همین حالا بفرست (تا ۳ دقیقه). اکانت باید عضو آن چت باشد.\n«لغو» = انصراف",
            "srcset": "📡 <b>کانال مبدا</b>\nلینک کانال، @یوزرنیم، آیدی عددی یا یک پست فورواردشده از کانال را بفرست.\n«لغو» = انصراف",
            "anref": "🔍 <b>گروه برای آنالیز</b>\nلینک گروه (یا لینک یک پیام داخلش)، @یوزرنیم، آیدی عددی یا یک پیام فورواردشده از گروه را بفرست. فقط همان گروه خوانده می‌شود.\n«لغو» = انصراف",
            "interval": "⏱ عدد دقیقه را بفرست (مثلاً 4). حداقل ۱. «لغو» = انصراف",
            "jobname": "✏️ نام را بفرست. «لغو» = انصراف",
            "prefix": "🏷 متن دلخواه کنار ساعت را بفرست (مثلاً Ali یا 🔥 ALI 🔥). «لغو» = انصراف",
            "pvgate": (f"🔒 ابتدا ربات سلف‌ساز (@{eng.mgr.bot_username}) را در کانال یا گروهت <b>ادمین</b> کن، بعد <b>آیدی</b> (@username یا -100…) یا <b>لینک</b> کانال را همین حالا بفرست (یا یک پیام از آن کانال فوروارد کن).\n«لغو» = انصراف"),
            "gmin": "💰 <b>حداقل قیمت</b> را به ⭐ بفرست (عدد). اگر حداقلی نمی‌خواهی <code>0</code> بفرست.\n«لغو» = انصراف",
            "gmax": "💰 <b>نهایت خرید</b> را به ⭐ بفرست (عدد، مثلاً <code>380</code>).\nحداقل همیشه ۱۲۵⭐ است. سلف هر گیفتی از مجموعه‌های انتخابی که بین ۱۲۵ و این عدد باشد فوراً می‌خرد.\n«لغو» = انصراف",
            "gqmax": "⚡ <b>خرید فوری — نهایت خرید</b>\nحداکثر قیمتی که حاضری برای یک گیفت بدهی را به ⭐ بفرست (مثلاً <code>380</code>).\nسلف <b>همهٔ مجموعه‌ها</b> را می‌گردد و به‌محض دیدن هر گیفت استارزی بین ۱۲۵ تا این عدد، همان لحظه می‌خرد (حتی اگر فروشنده اشتباهی ارزان گذاشته باشد).\n«لغو» = انصراف",
            "giftnum": "🔢 یک عدد بفرست. «لغو» = انصراف",
            "bcast": ("📨 پیامی که می‌خواهی به پیوی افراد انتخاب‌شده <b>ارسال</b> شود را همین حالا بفرست (هر نوعی: متن، عکس، ویدیو، فایل...).\n"
                      "یا روی یک پیام ریپلای کن و بنویس <code>همین</code>.\n«لغو» = انصراف") if (eng.pending or {}).get("mode") != "fwd" else
                     ("🔁 پیامی که می‌خواهی به پیوی افراد انتخاب‌شده <b>فوروارد</b> شود را همین حالا بفرست یا فوروارد کن.\n"
                      "یا روی یک پیام ریپلای کن و بنویس <code>همین</code>.\n«لغو» = انصراف")}
    back_to = {"pvgate": "s:pvg", "prefix": "s:clk", "gmin": "s:gift", "gmax": "s:gift", "giftnum": "s:gift", "gqmax": "s:gift", "bcast": "s:anres", "anref": "s:an:0", "tgadd": f"s:tg:{jid}"}.get(kind, f"s:job:{jid}")
    txt = msgs[kind]
    d = eng.gdraft
    if kind in ("gmin", "gmax") and d and d.get("sel"):
        sel = [d["list"][i] for i in sorted(d["sel"])]
        txt = f"🎁 {_names_txt(sel, 5)}" + (f"\n💰 حداقل: {d['min']} ⭐" if kind == "gmax" else "") + "\n\n" + txt
    cancel = "s:gcancel" if kind in ("gmin", "gmax") else f"s:cancel:{back_to[2:]}"
    return txt, KB([[B("❌ انصراف", cancel)]])


async def r_an(eng, p):
    lk = lambda f: "" if db.can(eng.aid, f) else "🔒 "
    txt = ("🔍 <b>سندر و آنالیز</b>\n━━━━━━━━━━━━━━━\n"
           "۱) «🔍 آنالیز گروه» را بزن و <b>لینک</b>، @یوزرنیم، آیدی یا یک <b>پیام فورواردشده</b> از گروه را بفرست؛ فعال‌های ۷ روز گذشته نمایش داده می‌شوند.\n"
           f"۲) {lk('sender')}ارسال/فوروارد همگانی به پیوی فعال‌ها (Pro Max)\n"
           f"۳) {lk('scan')}تشخیص Premium و Gift‌دار و ارسال فقط به آن‌ها (VIP)\n\n"
           "فقط گروهی که می‌دهی خوانده می‌شود؛ چیزی از قبل ذخیره نمی‌شود.")
    kb = [[B("🔍 آنالیز گروه", "s:anask")]]
    if getattr(eng, "last_analysis", None):
        kb.append([B("📋 آخرین نتیجه", "s:anres")])
    kb.append(back("tabchi"))
    return txt, KB(kb)


AN_COUNTS = (30, 50, 100)


def an_targets(eng):
    """User ids of the last N active people of the analyzed group (most recent first), without myself."""
    res = getattr(eng, "last_analysis", None) or (None, 0, [])
    n = getattr(eng, "an_n", 30)
    return [uid for uid, _ in res[2] if uid != eng.me.id][:n]


async def r_anres(eng, p):
    res = getattr(eng, "last_analysis", None)
    if not res:
        return await r_home(eng, p)
    title, total, rows = res
    n = getattr(eng, "an_n", 30)
    lk = lambda f: "" if db.can(eng.aid, f) else "🔒 "
    lines = [f"🔍 <b>{esc(title)}</b>\n{total} پیام در ۷ روز گذشته | {len(rows)} کاربر فعال (جدیدترین اول)\n"]
    for i, (uid, e) in enumerate(rows[:n], 1):
        u = f" @{e['username']}" if e["username"] else ""
        lines.append(f"{i}. {'💎 ' if e.get('premium') else ''}{esc(short(e['name'], 20))}{u} — {e['count']}")
    lines.append(f"\n🎯 مخاطب ارسال همگانی: <b>{len(an_targets(eng))}</b> نفر (به پیوی)")
    kb = [[B(f"{'✔ ' if n == c else ''}{c} نفر", f"s:ann:{c}") for c in AN_COUNTS],
          [B(lk("sender") + "📨 ارسال همگانی", "s:bcast:send"), B(lk("sender") + "🔁 فوروارد همگانی", "s:bcast:fwd")],
          [B(lk("scan") + "💎 تشخیص Premium و Gift", "s:scanrun")],
          [B("🔙", "s:an:0")]]
    return "\n".join(lines), KB(kb)


async def r_scan(eng, p):
    sr = getattr(eng, "scan_res", None)
    if not sr:
        return await r_anres(eng, p)
    pr, gf = sr["premium"], sr["gift"]
    both = sorted(set(pr) | set(gf))
    lines = ["💎 <b>نتیجهٔ تشخیص</b>", f"بررسی‌شده: {sr['checked']} نفر",
             f"⭐ Telegram Premium: <b>{len(pr)}</b>", f"🎁 دارای گیفت: <b>{len(gf)}</b>", f"🎯 مجموع (بدون تکرار): <b>{len(both)}</b>"]
    if sr["unknown"]:
        lines.append(f"❔ {sr['unknown']} نفر قابل تشخیص نبودند (حریم خصوصی/محدودیت تلگرام).")
    lines.append("\nبنر یا پیام را برای کدام گروه بفرستم؟")
    kb = [[B(f"💎 Premium ({len(pr)})", "s:sbc:pr:send"), B(f"🎁 گیفت‌دار ({len(gf)})", "s:sbc:gf:send")],
          [B(f"🎯 هر دو ({len(both)})", "s:sbc:all:send")],
          [B(f"🔁 فوروارد به Premium", "s:sbc:pr:fwd"), B("🔁 فوروارد به گیفت‌دار", "s:sbc:gf:fwd")],
          [B("🔁 فوروارد به هر دو", "s:sbc:all:fwd")],
          [B("🔙", "s:anres")]]
    return "\n".join(lines), KB(kb)


async def r_rel(eng, p):
    kb = [[B(f"{t} ({len(db.list_relations(eng.aid, r))})", f"s:rell:{r}")] for r, t in REL_TITLES.items()]
    kb.append(back("chat"))
    return ("❤️ <b>عشق / دشمن / رفیق</b>\nروی پیام کاربر ریپلای کن و بفرست:\n<code>تنظیم عشق</code> | <code>تنظیم دشمن</code> | "
            "<code>تنظیم رفیق</code>\nحذف: <code>حذف عشق</code> | <code>حذف دشمن</code> | <code>حذف رفیق</code> (با ریپلای)"), KB(kb)


async def r_rell(eng, p):
    rel = p[1]
    items = db.list_relations(eng.aid, rel)[:20]
    g = GENDER_FA
    txt = f"{REL_TITLES[rel]}\n" + ("\n".join(f"• {esc(short(i['target_name'] or i['target_user_id'], 24))} ({g.get(i['target_gender'], '?')})"
                                             for i in items) if items else "لیست خالی است.")
    kb = [[B(f"🗑 {short(i['target_name'] or str(i['target_user_id']), 24)}", f"s:reldel:{rel}:{i['target_user_id']}")] for i in items]
    kb.append(back("rel"))
    return txt, KB(kb)


def _ago(ts):
    return fdur(time.time() - ts) + " پیش" if ts else "هنوز نه"


def _left(o):
    return fdur(max(0, o["expires_at"] - time.time()))


def _live(o):
    return o["status"] == "active" and o["expires_at"] > time.time()


def is_quick(o):
    return o["names"] == ["*"]


def quick_order(aid):
    """سفارش «خرید فوری» فعال این اکانت (یا None)."""
    return next((o for o in db.list_gift_orders(aid, live_only=True) if is_quick(o)), None)


def _names_txt(names, n=3):
    t = "، ".join(("🌐 همهٔ مجموعه‌ها" if x == "*" else f"{self_gifts.emoji_for(x)} {x}") for x in names[:n])
    return t + (f" +{len(names) - n}" if len(names) > n else "")


async def r_gift(eng, p):
    cfg = db.get_gift_cfg(eng.aid)
    orders = db.list_gift_orders(eng.aid)
    live = [o for o in orders if _live(o)]
    bought, spent, failed = db.gift_totals(eng.aid, cfg["budget_since"])
    g = eng.gifts
    speed = self_gifts.speed_label(cfg["gap_ms"])
    lines = ["🎁 <b>خرید خودکار گیفت NFT</b>",
             "فقط گیفت‌های NFT (آپگرید‌شده) از بازار دست‌دوم با ⭐ استارز.", "",
             f"📋 سفارش‌های فعال: <b>{len(live)}</b> از {self_gifts.MAX_ORDERS}",
             f"🚀 سرعت: <code>{speed}</code>",
             f"💰 بودجه: {str(cfg['budget']) + ' ⭐ (مصرف‌شده ' + str(spent) + ')' if cfg['budget'] else 'نامحدود'}",
             f"🧾 خرید موفق: {bought} | ناموفق: {failed}",
             f"🔎 آخرین بررسی: {_ago(g.last_scan)}" + (f" ({g.last_note})" if g.last_note else ""),
             f"⭐ موجودی: {g.last_balance if g.last_balance is not None else 'نامشخص'}",
             f"🤝 اسکات همهٔ اکانت‌ها: {'🟢 روشن' if g.scout_on() else '🔴 خاموش'} | اکانت‌های فعال: {g.scout_workers}"
             + (f" | کمک به {g.scout_helping} نفر" if g.scout_helping else "")
             + (f" | پیداشده برای شما: {g.scout_finds_in}" if g.scout_finds_in else "")]
    cs, nfresh = g.cheapest_seen()
    if cs:
        lines.append(f"📡 {nfresh} مجموعه در ۲ دقیقه اخیر بررسی شد | ارزان‌ترین آگهی دیده‌شده: {cs[1]} {cs[0]}⭐ ({cs[3]}ث پیش)")
    if g._flood_n:
        lines.append(f"⏱ محدودیت سرعت تلگرام (FloodWait): {g._flood_n} بار")
    if g.last_err:
        lines.append(f"⚠️ آخرین خطا: {esc(short(g.last_err, 90))}")
    lines.append("\n💡 هر گیفت هم‌بازه: ۱) همان لحظه لینک و قیمتش در Saved Messages می‌آید ۲) فوراً با ⭐ خود اکانت خریده می‌شود ۳) نتیجه (خرید یا علت شکست) هم می‌آید.")
    if not self_gifts.HAVE_RAW:
        lines.append("\n⚠️ کتابخانه‌ی نصب‌شده API بازار Resale را ندارد (باید kurigram نصب باشد).")
    q = quick_order(eng.aid)
    lines.insert(3, ("⚡ <b>خرید فوری: 🟢 روشن</b> — هر گیفت استارزی از ۱۲۵ تا <b>%d ⭐</b> در همهٔ مجموعه‌ها به‌محض دیده‌شدن خریده می‌شود" % q["max_price"])
                 if q else "⚡ خرید فوری: ⚪ خاموش")
    kb = [[B("⚡ خرید فوری: خاموش کردن" if q else "⚡ خرید فوری (همهٔ مجموعه‌ها)", "s:gq")],
          [B("➕ سفارش جدید", "s:gnew"), B(f"📋 سفارش‌ها ({len(live)})", "s:gords")],
          [B("🚀 سرعت", "s:gspeed"), B("💰 بودجه", "s:gbud")],
          [B("🧾 گزارش خریدها", "s:glog"), B("🔄 تازه‌سازی", "s:gift")],
          back()]
    return "\n".join(lines), KB(kb)


GP_PER = 16


async def r_gspd(eng, p):
    cfg = db.get_gift_cfg(eng.aid)
    cur = self_gifts.level_of(cfg["gap_ms"])[0]
    txt = ("🚀 <b>سرعت خرید خودکار گیفت</b>\n\n"
           f"سرعت فعلی: <code>{self_gifts.speed_bar(cur)}</code>\n\n"
           "• <b>۱۰۰٪</b> = بیشترین سرعت ممکن؛ برای اینکه از رقیب‌ها زودتر گیفتِ هم‌بازه را بخری.\n"
           "• <b>۲۰٪ و ۱۰٪</b> هم هنوز سریع‌اند ولی فشار کمتری روی اکانت می‌آورند.\n"
           "• اگر تلگرام «محدودیت سرعت» (FloodWait) داد، ربات خودکار موقتاً کندتر می‌شود و دوباره برمی‌گردد.\n\n"
           "💡 پیشنهاد: ۶۰٪ تا ۸۰٪ برای استفادهٔ روزمره، ۱۰۰٪ برای گیفت‌های خیلی داغ.")
    kb, row = [], []
    for pct, *_ in self_gifts.SPEED_LEVELS:
        row.append(B(("✅ " if pct == cur else "") + f"{pct}٪", f"s:gspdset:{pct}"))
        if len(row) == 5:
            kb.append(row); row = []
    kb.append([B("🔙 بازگشت", "s:gift")])
    return txt, KB(kb)


async def r_gpick(eng, p):
    d = eng.gdraft
    if not d:
        return await r_gift(eng, p)
    page = int(p[1]) if len(p) > 1 else 0
    names = d["list"]
    pages = max(1, (len(names) + GP_PER - 1) // GP_PER)
    page = max(0, min(page, pages - 1))
    chunk = list(enumerate(names))[page * GP_PER:(page + 1) * GP_PER]
    kb, row = [], []
    for i, n in chunk:
        t = ("✅ " if i in d["sel"] else "") + f"{self_gifts.emoji_for(n)} {short(n, 16)}"
        row.append(B(t, f"s:gtog:{i}:{page}"))
        if len(row) == 2:
            kb.append(row); row = []
    if row:
        kb.append(row)
    nav = []
    if page > 0: nav.append(B("◀️", f"s:gpick:{page - 1}"))
    nav.append(B(f"{page + 1}/{pages}", "s:noop"))
    if page + 1 < pages: nav.append(B("▶️", f"s:gpick:{page + 1}"))
    kb.append(nav)
    allsel = len(d["sel"]) == len(names)
    kb.append([B("☑️ برداشتن همه تیک‌ها" if allsel else "☑️ تیک همهٔ مجموعه‌ها", f"s:gall:{page}")])
    kb.append([B(f"✔️ تأیید ({len(d['sel'])})", "s:gok"), B("❌ انصراف", "s:gcancel")])
    txt = (f"🎁 <b>سفارش جدید — مجموعه‌ها</b>\nروی اسم هر مجموعه بزن تا ✅ بخورد (چند تا را می‌توانی انتخاب کنی)، بعد «تأیید».\n"
           f"انتخاب‌شده: <b>{len(d['sel'])}</b> از {len(names)}")
    return txt, KB(kb)


async def r_gdur(eng, p):
    d = eng.gdraft
    if not d or not d.get("sel") or not d.get("max"):
        return await r_gift(eng, p)
    sel = [d["list"][i] for i in sorted(d["sel"])]
    txt = (f"⏱ <b>مدت سفارش</b>\n{_names_txt(sel, 6)}\n💰 بازه: <b>{d['min']}–{d['max']} ⭐</b>\n\n"
           "سفارش چند ساعت فعال بماند؟ بعد از این مدت خودکار بسته می‌شود (مصرف سرور کمتر).")
    ds = self_gifts.DURATIONS
    kb = [[B(f"{h} ساعت", f"s:gdurset:{h}") for h in ds[i:i + 3]] for i in range(0, len(ds), 3)]
    kb.append([B("❌ انصراف", "s:gcancel")])
    return txt, KB(kb)


async def r_gords(eng, p):
    orders = db.list_gift_orders(eng.aid)
    ic = {"done": "✅", "expired": "⏳", "stopped": "⏹"}
    kb = []
    for o in orders[:15]:
        mark = "🟢" if _live(o) else ic.get(o["status"] if o["status"] != "active" else "expired", "⏳")
        t = f"{mark} #{o['id']} {_names_txt(o['names'], 1)} | {o['min_price']}–{o['max_price']}⭐"
        if _live(o):
            t += f" | {_left(o)}"
        kb.append([B(short(t, 56), f"s:gord:{o['id']}")])
    kb.append([B("➕ سفارش جدید", "s:gnew")])
    kb.append(back("gift"))
    return "📋 <b>سفارش‌های گیفت</b>\n🟢 فعال | ⏳ تمام‌شده‌ی مدت | ✅ کامل | ⏹ متوقف\n" + ("" if orders else "\nهنوز سفارشی نیست."), KB(kb)


async def r_gord(eng, p):
    o = db.get_gift_order(eng.aid, int(p[1]))
    if not o:
        return await r_gords(eng, p)
    st = {"active": "🟢 فعال" if _live(o) else "⏳ مدتش تمام شده", "done": "✅ کامل شد", "expired": "⏳ مدتش تمام شد", "stopped": "⏹ متوقف"}[o["status"]]
    txt = (f"📦 <b>سفارش #{o['id']}</b> — {st}\n" + "\n".join(("• 🌐 همهٔ مجموعه‌ها" if n == "*" else f"• {self_gifts.emoji_for(n)} {esc(n)}") for n in o["names"]) +
           f"\n\n💰 بازه: <b>{o['min_price']}–{o['max_price']} ⭐</b>\n🔢 خرید: <b>{o['bought']}/{'∞' if o['qty'] >= self_gifts.QUICK_QTY else o['qty']}</b>"
           + (f"\n⏳ زمان باقی‌مانده: <b>{_left(o)}</b>" if _live(o) and not is_quick(o) else ""))
    oid = o["id"]
    kb = [[B("⏹ توقف" if _live(o) else "▶️ فعال‌سازی (۳ ساعت)", f"s:gstop:{oid}")],
          [B(f"{n}{'✔' if n == o['qty'] else ''}", f"s:gqty:{oid}:{n}") for n in (1, 2, 3, 5, 10)] + [B("✏️", f"s:gqtyc:{oid}")],
          [B("⏱ +1س", f"s:gext:{oid}:1"), B("⏱ +3س", f"s:gext:{oid}:3"), B("⏱ +6س", f"s:gext:{oid}:6")],
          [B("🗑 حذف", f"s:gdel:{oid}")], back("gords")]
    return txt, KB(kb)


async def r_glog(eng, p):
    rows = db.recent_gift_log(eng.aid, 12)
    ic = {"bought": "✅", "failed": "❌", "skipped": "⏭", "error": "⚠️", "nobalance": "⭐", "found": "👀"}
    lines = ["🧾 <b>گزارش خریدها</b>"]
    for r in rows:
        lines.append(f"{ic.get(r['status'], '•')} {esc(r['title'] or '-')} #{r['num'] or '-'} | {r['price'] or 0}⭐ | {fdate(datetime.fromtimestamp(r['ts'], timezone.utc))}"
                     f"\n   <i>{esc(short(r['detail'], 60))}</i>")
    if not rows:
        lines.append("هنوز چیزی ثبت نشده.")
    return "\n".join(lines), KB([[B("🔄 تازه‌سازی", "s:glog")], back("gift")])


async def r_rx(eng, p):
    items = db.list_reactions(eng.aid)[:20]
    txt = ("🥰 <b>ری‌اکشن خودکار</b>\nروی پیام کاربر ریپلای کن: <code>ری اکشن 🥰</code>\nحذف: ریپلای + <code>حذف ری اکشن</code>\n\n"
           + ("\n".join(f"• {esc(short(i['target_name'] or i['target_user_id'], 24))} → {esc(i['reaction'])}" for i in items)
              if items else "لیست خالی است."))
    kb = [[B(f"🗑 {short(i['target_name'] or str(i['target_user_id']), 20)} {i['reaction']}", f"s:rxdel:{i['target_user_id']}")] for i in items]
    kb.append(back("chat"))
    return txt, KB(kb)


async def r_pvg(eng, p):
    if eng.pg is None:
        eng.pg_reload()
    pg = eng.pg
    on = pg["enabled"] and bool(pg["chat_id"])
    adm = await eng.pg_bot_is_admin(pg["chat_id"]) if pg["chat_id"] else False
    lines = ["🔒 <b>جوین اجباری پیوی</b>",
             f"وضعیت: {'🟢 روشن' if on else '🔴 خاموش'}",
             f"📣 کانال/گروه: " + (f"<b>{esc(short(pg['title'], 30))}</b> — <code>{pg['chat_id']}</code>" + ("" if adm else "\n⚠️ ربات سلف‌ساز در آن ادمین نیست؛ تا ادمین نشود قفل کار نمی‌کند") if pg["chat_id"] else "ثبت نشده"),
             f"✅ معافی‌ها: <b>{len(eng.pg_exempt)}</b> نفر"]
    if eng.pg_err:
        lines += ["", eng.pg_err]
        eng.pg_err = ""
    lines += ["",
              "وقتی روشن باشد، هر کس در پیوی به شما پیام بدهد و عضو کانال نباشد، پیامش از <b>هر دو طرف پاک</b> می‌شود و پیام «اول عضو شو» با لینک کانال می‌رود. "
              "این پیام برای هر نفر <b>ساعتی یک بار</b> ارسال می‌شود (پیام‌های پشت‌سرهم فقط پاک می‌شوند). با دکمهٔ «✅ معاف» روی همان پیام، آن شخص بدون عضویت هم می‌تواند چت کند. "
              "مخاطبین ذخیره‌شدهٔ شما هیچ‌وقت قفل نمی‌شوند.",
              "",
              f"<b>روش راه‌اندازی:</b> ۱) ربات سلف‌ساز (@{esc(eng.mgr.bot_username)}) را در کانال/گروه <b>ادمین</b> کن. ۲) «تنظیم کانال» را بزن و آیدی یا لینک کانال را بفرست."]
    kb = [[B("🔴 خاموش کردن" if on else "🟢 روشن کردن", "s:pvgtog"), B("📣 تنظیم کانال", "s:pvgset")]]
    if eng.pg_exempt:
        kb.append([B("🧹 پاک کردن معافی‌ها", "s:pvgclr")])
    kb.append(back("tools"))
    return "\n".join(lines), KB(kb)


async def r_wel(eng, p):
    items = db.list_welcomes(eng.aid)
    lines, kb = [], []
    for w in items[:20]:
        t = w.get("title") or str(w["chat_id"])
        lines.append(f"{'🟢' if w['enabled'] else '🔴'} {esc(short(t, 24))} — «{esc(short(w['text'], 30))}»")
        kb.append([B(("⏸ " if w["enabled"] else "▶️ ") + short(t, 16), f"s:weltog:{w['chat_id']}"), B("🗑", f"s:weldel:{w['chat_id']}")])
    kb.append(back("tools"))
    txt = ("👋 <b>خوشامد گروه</b>\nوقتی کسی وارد گروه شود، سلف او را تگ می‌کند و متنی که تنظیم کرده‌ای را می‌گوید.\n"
           "ℹ️ در گروه‌های بزرگ تلگرام ورود اعضا را فقط به ادمین‌ها نشان می‌دهد؛ اگر در گروهی پیام خوشامد نیامد، حساب را ادمین کن.\n\n"
           "در خود گروه بنویس:\n<code>خوشامد تنظیم سلام {نام_کاربر} خوش اومدی</code>\n"
           "<code>خوشامد روشن</code> | <code>خوشامد خاموش</code> | <code>خوشامد وضعیت</code>\n"
           "جای <code>{نام_کاربر}</code> نام و تگِ کاربر تازه‌وارد می‌آید.\n\n"
           + ("\n".join(lines) if lines else "هنوز برای هیچ گروهی تنظیم نشده."))
    return txt, KB(kb)


async def r_clk(eng, p):
    c = db.get_cfg(eng.aid)
    try:
        live = await eng.current_name()          # the name that is on the account RIGHT NOW
    except Exception:
        live = c["base_name"]
    base = live if not c["clock_enabled"] else (c["base_name"] or live)
    shown = c["custom_prefix"] or base
    from self_utils import stylize
    dot = c.get("clock_mode") == "dot"
    sample = f"{esc(shown)} | {'🟢' if dot else stylize('12:30', c['clock_font'])}"
    txt = (f"💥 <b>Story | وضعیت</b>\nوضعیت: {'✅ روشن' if c['clock_enabled'] else '⛔ خاموش'}\n"
           f"حالت: <b>{'🟢 آنلاین/آفلاین' if dot else '🕒 ساعت'}</b>\n"
           + ("" if dot else f"فونت: {FONT_TITLES.get(c['clock_font'])}\n") +
           f"\n👤 نام اصلی اکانت: <b>{esc(base) or '—'}</b>\n🏷 متن کنار نام: {esc(c['custom_prefix']) or 'همان نام اصلی'}\n\n"
           f"نمونه: <b>{sample}</b>\n"
           + ("وقتی در تلگرام آنلاینی 🟢 و وقتی آفلاینی ⚫️ کنار نام می‌آید (تغییر تا چند ده ثانیه تأخیر دارد)." if dot else
              "ساعت فقط در مرز هر دقیقه به‌روز می‌شود."))
    kb = [[B("⏸ خاموش" if c["clock_enabled"] else "▶️ روشن", "s:clkt")],
          [B(("• " if not dot else "") + "🕒 ساعت", "s:clkm:clock"), B(("• " if dot else "") + "🟢 آنلاین/آفلاین", "s:clkm:dot")],
          [B("🔤 فونت", "s:fonts"), B("🏷 متن کنار نام", "s:clkp")],
          [B("♻️ به‌روزرسانی نام اصلی", "s:clkpc")], back()]
    return txt, KB(kb)


async def r_fonts(eng, p):
    from self_utils import stylize
    cur = db.get_cfg(eng.aid)["clock_font"]
    kb, row = [], []
    for k in FONTS:
        row.append(B(("✅ " if k == cur else "") + stylize("12:30", k) + f" {FONT_TITLES[k]}", f"s:clkf:{k}"))
        if len(row) == 2: kb.append(row); row = []
    if row: kb.append(row)
    kb.append(back("clk"))
    return "🔤 فونت ساعت", KB(kb)


import self_help as SH

HELP_KEYS = {"story": "💥 وضعیت", "autoreply": "💬 پاسخ خودکار", "rel": "❤️ روابط", "reaction": "🥰 ری‌اکشن", "welcome": "👋 خوشامد", "cmds": "⌨️ دستورها",
             "analysis": "🔍 آنالیز", "pvgate": "🔒 جوین پیوی", "tabchi": "📢 تبچی", "fwd": "🔁 فوروارد", "sender": "📨 سندر", "scan": "💎 تشخیص", "gift": "🎁 گیفت NFT"}


async def r_help(eng, p):
    cur = db.tier_of(eng.aid)
    if len(p) > 2 and p[1] == "p" and p[2] in SH.TIERS:                 # راهنمای کامل یک پلن (چندصفحه‌ای)
        pages = SH.plan_pages(p[2])
        pg = max(0, min(int(p[3]) if len(p) > 3 and p[3].isdigit() else 0, len(pages) - 1))
        nav = []
        if pg > 0: nav.append(B("◀️", f"s:help:p:{p[2]}:{pg - 1}"))
        if pg < len(pages) - 1: nav.append(B("▶️", f"s:help:p:{p[2]}:{pg + 1}"))
        mark = f"\n\n🏷 پلن شما: <b>{db.TIER_TITLE[cur]}</b>" + (f" — صفحهٔ {pg + 1}/{len(pages)}" if len(pages) > 1 else "")
        return pages[pg] + mark, KB(([nav] if nav else []) + [back("help")])
    if len(p) > 2 and p[1] == "f" and p[2] in SH.F:
        need = SH.F[p[2]][0]
        lock = "" if SH._RANK[cur] >= SH._RANK[need] else f"\n\n🔒 این قابلیت از پلن <b>{SH.TIER_NAME[need]}</b> به بالا باز است."
        return SH.feature_text(p[2]) + lock + f"\n\n{sub_block(eng.aid)}", KB([back("help")])
    s = db.sub_info(eng.aid)
    st = db.get_stats(eng.aid)
    up = 0
    if st.get("started_at"):
        up = (datetime.now(timezone.utc) - db._parse(st["started_at"])).total_seconds()
    txt = (f"📚 <b>راهنما و آمار</b>\n\n«سلف» دستیار خودکار روی حساب خودتان است: جواب می‌دهد، تبلیغ می‌فرستد، گروه را خوشامد می‌گوید و کانال را رشد می‌دهد. "
           f"یک پلن را بزنید تا همهٔ قابلیت‌هایش را کامل ببینید، یا از لیست پایین یک قابلیت را جدا بخوانید (🔒 = پلن بالاتر).\n\n"
           f"🏷 پلن شما: <b>{db.TIER_TITLE[cur]}</b>\n🗓 شروع اشتراک: {fdate(s['start'])} · پایان: {fdate(s['expire'])} · ⏳ {s['days']} روز مانده\n\n"
           f"📨 پیام پردازش‌شده: {st.get('messages_processed', 0)} · 📤 ارسال/پاسخ: {st.get('responses_sent', 0)} · 👥 کاربران: {st.get('users_interacted', 0)}\n"
           f"⏱ مدت روشن (این نشست): {fdur(up)} · 🕓 آخرین فعالیت: {fdate(db._parse(st['last_activity'])) if st.get('last_activity') else '—'}\n\n"
           "ℹ️ در هر چتی بنویس <code>پنل</code> تا این پنل باز شود؛ در ورودی متن، «لغو» را بفرست تا انصراف بدهی.")
    kb = [[B(SH.TIER_BTN["normal"], "s:help:p:normal:0"), B(SH.TIER_BTN["pro"], "s:help:p:pro:0")],
          [B(SH.TIER_BTN["promax"], "s:help:p:promax:0"), B(SH.TIER_BTN["vip"], "s:help:p:vip:0")]]
    row = []
    for k, t in HELP_KEYS.items():
        lock = "" if SH._RANK[cur] >= SH._RANK[SH.F[k][0]] else "🔒 "
        row.append(B(lock + t, f"s:help:f:{k}"))
        if len(row) == 2: kb.append(row); row = []
    if row: kb.append(row)
    kb.append(back())
    return txt, KB(kb)


async def r_noop(eng, p):
    return await r_home(eng, p)


# ------------------------------------------------------------------ actions (mutations)
async def _apply(eng):
    try:
        await eng.apply_clock()
    except Exception as e:
        log_error("clock_apply", e, eng.aid)


async def act(eng, cq, p):
    """Returns (next_path, toast). p = path parts."""
    a, aid = p[0], eng.aid
    feat = ACT_FEATURE.get(a)
    if feat and not db.can(aid, feat):
        return f"lock:{feat}", f"🔒 از پلن {db.TIER_TITLE[db.FEATURE_MIN[feat]]} به بالا"
    if a == "noop":
        return None, None
    if a == "cancel":
        eng.pending = None
        return ":".join(p[1:]) or "home", None
    if a == "repdel":
        db.del_rule(aid, int(p[1]))
        return f"rep:{p[2]}", "🗑 حذف شد"
    if a == "jnew":
        n = len(db.list_jobs(aid, p[1])) + 1
        jid = db.add_job(aid, p[1], ("تبلیغ " if p[1] == "ad" else "فوروارد ") + str(n))
        return f"job:{jid}", "✅ ساخته شد"
    if a in ("jtog", "jnow", "jbanner", "jname", "jintc", "jmode", "tgask", "tgdel", "jint", "srcask", "jdelok"):
        job = db.get_job(int(p[1]))
        if not job or job["account_id"] != aid:
            return "home", "⚠️ پیدا نشد"
        jid = job["id"]
        if a == "jtog":
            if not job["enabled"]:
                if job["kind"] == "ad" and not (job["text"] or job["src_msg"]):
                    return f"job:{jid}", "⚠️ اول بنر را تنظیم کن"
                if job["kind"] == "fwd" and not job["source_chat"]:
                    return f"job:{jid}", "⚠️ اول کانال مبدا را انتخاب کن"
                if job["target_mode"] == "selected" and not db.job_targets(jid):
                    return f"job:{jid}", "⚠️ اول مقصد را انتخاب کن"
            upd = {}
            if job["kind"] == "fwd" and not job["enabled"]:
                try:   # only posts published from now on are forwarded
                    upd["last_msg"] = await eng._latest_id(job["source_chat"])
                except Exception as e:
                    log_error("fwd_baseline", e, aid)
            db.update_job(jid, enabled=0 if job["enabled"] else 1, last_run=0, **upd)
            return f"job:{jid}", None
        if a == "jnow":
            if job["kind"] != "ad" or not (job["text"] or job["src_msg"]):
                return f"job:{jid}", "⚠️ بنر تنظیم نشده"
            imid = cq.inline_message_id

            async def go():
                ok, bad = await eng.run_job(db.get_job(jid))
                try:
                    t, kb = await render(eng, f"job:{jid}")
                    await eng.mgr.bot.edit_inline_text(imid, t + f"\n\n✅ ارسال شد: {ok} | ❌ ناموفق: {bad}", reply_markup=kb)
                except Exception:
                    pass
            asyncio.create_task(go())
            return f"job:{jid}", "🚀 ارسال شروع شد"
        if a in ("jbanner", "jname", "jintc"):
            kind = {"jbanner": "banner", "jname": "jobname", "jintc": "interval"}[a]
            eng.pending = {"kind": kind, "job": jid, "imid": cq.inline_message_id, "back": f"job:{jid}", "ts": time.time()}
            return f"ask:{kind}:{jid}", None
        if a == "jmode":
            db.update_job(jid, target_mode=p[2])
            return (f"tg:{jid}:0" if p[2] == "selected" else f"job:{jid}"), None
        if a == "tgask":
            eng.pending = {"kind": "tgadd", "job": jid, "imid": cq.inline_message_id, "back": f"tg:{jid}", "ts": time.time()}
            return f"ask:tgadd:{jid}", None
        if a == "srcask":
            eng.pending = {"kind": "srcset", "job": jid, "imid": cq.inline_message_id, "back": f"job:{jid}", "ts": time.time()}
            return f"ask:srcset:{jid}", None
        if a == "tgdel":
            db.del_target(jid, int(p[2]))
            return f"tg:{jid}", "🗑 حذف شد"
        if a == "jint":
            db.update_job(jid, interval_min=int(p[2]))
            return f"job:{jid}", "✅"
        if a == "jdelok":
            db.delete_job(jid)
            return ("ads" if job["kind"] == "ad" else "fwds"), "🗑 حذف شد"
    if a == "anask":
        eng.pending = {"kind": "anref", "job": 0, "imid": cq.inline_message_id, "back": "an:0", "ts": time.time()}
        return "ask:anref:0", None
    if a == "ann":
        eng.an_n = int(p[1]) if int(p[1]) in AN_COUNTS else 30
        return "anres", None
    if a == "bcast":
        uids = an_targets(eng)
        if not uids:
            return "anres", "کاربری برای ارسال نیست"
        eng.pending = {"kind": "bcast", "mode": "fwd" if p[1] == "fwd" else "send", "uids": uids,
                       "imid": cq.inline_message_id, "back": "anres", "ts": time.time()}
        return "ask:bcast:0", None
    if a == "scanrun":
        uids = an_targets(eng)
        res = getattr(eng, "last_analysis", None)
        if not uids or not res:
            return "anres", "اول یک گروه را آنالیز کن"
        if getattr(eng, "_scan_busy", False):
            return "anres", "⏳ یک تشخیص هنوز در حال انجام است"
        eng._scan_busy = True
        try:
            await cq.answer(f"⏳ بررسی {len(uids)} نفر… حدود {int(len(uids) * 0.9) + 3} ثانیه")
            eng.scan_res = await eng.scan_users(res[2], uids)
        finally:
            eng._scan_busy = False
        db.log_activity("scan", f"{len(eng.scan_res['premium'])} premium, {len(eng.scan_res['gift'])} gift", aid)
        return "scan", "SKIP"
    if a == "sbc":
        sr = getattr(eng, "scan_res", None)
        if not sr:
            return "anres", "اول تشخیص را اجرا کن"
        grp = {"pr": sr["premium"], "gf": sr["gift"], "all": sorted(set(sr["premium"]) | set(sr["gift"]))}.get(p[1], [])
        if not grp:
            return "scan", "کاربری در این گروه نیست"
        eng.pending = {"kind": "bcast", "mode": "fwd" if p[2] == "fwd" else "send", "uids": list(grp), "scan": True,
                       "imid": cq.inline_message_id, "back": "scan", "ts": time.time()}
        return "ask:bcast:0", None
    if a == "reldel":
        db.del_relation(aid, int(p[2]), p[1])
        return f"rell:{p[1]}", "🗑 حذف شد"
    if a == "rxdel":
        db.del_reaction(aid, int(p[1]))
        return "rx", "🗑 حذف شد"
    if a == "gcancel":
        eng.gdraft = None
        eng.pending = None
        return "gift", None
    if a == "gspeed":
        return "gspd", None
    if a == "gspdset":
        lv = next((l for l in self_gifts.SPEED_LEVELS if l[0] == int(p[1])), None)
        if lv is None:
            return "gspd", "نامعتبر"
        db.set_gift_cfg(aid, gap_ms=lv[1])
        return "gspd", f"سرعت روی {lv[0]}٪ تنظیم شد"
    if a == "gbud":
        eng.pending = {"kind": "giftnum", "field": "budget", "imid": cq.inline_message_id, "back": "gift", "ts": time.time()}
        return "ask:giftnum:0", None
    if a == "gnew":
        if not self_gifts.HAVE_RAW:
            return "gift", "⚠️ کتابخانه پشتیبانی نمیکند"
        if len([o for o in db.list_gift_orders(aid, live_only=True)]) >= self_gifts.MAX_ORDERS:
            return "gift", f"⚠️ حداکثر {self_gifts.MAX_ORDERS} سفارش هم‌زمان؛ یکی را متوقف یا حذف کن"
        try:
            cols = await eng.gifts.collections()
        except Exception as e:
            log_error("gift_collections", e, aid)
            cols = []
        if not cols:
            return "gift", "⚠️ لیست مجموعه‌ها در دسترس نیست؛ کمی بعد دوباره تلاش کن"
        eng.gdraft = {"list": [n for n, _ in cols], "sel": set(), "min": 0, "max": 0}
        return "gpick:0", None
    if a == "gtog":
        d = eng.gdraft
        if d:
            i = int(p[1])
            d["sel"].symmetric_difference_update({i})
        return f"gpick:{p[2]}", None
    if a == "gall":
        d = eng.gdraft
        if d:
            d["sel"] = set() if len(d["sel"]) == len(d["list"]) else set(range(len(d["list"])))
        return f"gpick:{p[1]}", None
    if a == "gok":
        d = eng.gdraft
        if not d or not d["sel"]:
            return f"gpick:0", "⚠️ حداقل یک مجموعه را انتخاب کن"
        d["min"] = self_gifts.MIN_STARS                     # حداقل همیشه ۱۲۵ (زیر آن فروشی وجود ندارد)
        eng.pending = {"kind": "gmax", "imid": cq.inline_message_id, "back": "ask:gmax:0", "ts": time.time()}
        return "ask:gmax:0", None
    if a == "gq":                                          # خرید فوری: روشن/خاموش
        q = quick_order(aid)
        if q:
            db.update_gift_order(aid, q["id"], status="stopped")
            return "gift", "⚡ خرید فوری خاموش شد"
        if not self_gifts.HAVE_RAW:
            return "gift", "⚠️ کتابخانه پشتیبانی نمیکند"
        eng.pending = {"kind": "gqmax", "imid": cq.inline_message_id, "back": "gift", "ts": time.time()}
        return "ask:gqmax:0", None
    if a == "gdurset":
        d = eng.gdraft
        if not d or not d["sel"] or not d["max"]:
            return "gift", "⚠️ جلسه منقضی شده؛ دوباره شروع کن"
        if len(db.list_gift_orders(aid, live_only=True)) >= self_gifts.MAX_ORDERS:
            return "gift", f"⚠️ حداکثر {self_gifts.MAX_ORDERS} سفارش هم‌زمان"
        names = [d["list"][i] for i in sorted(d["sel"])]
        oid = db.add_gift_order(aid, names, d["min"], d["max"], int(p[1]))
        eng.gdraft = None
        db.log_activity("gift_order", f"#{oid} {len(names)} collections {d['min']}-{d['max']}", aid)
        return f"gord:{oid}", "✅ سفارش ثبت شد و همین حالا فعال است"
    if a in ("gstop", "gqty", "gqtyc", "gext", "gdel"):
        o = db.get_gift_order(aid, int(p[1]))
        if not o:
            return "gords", "⚠️ پیدا نشد"
        oid = o["id"]
        if a == "gstop":
            if _live(o):
                db.update_gift_order(aid, oid, status="stopped")
            else:
                if len(db.list_gift_orders(aid, live_only=True)) >= self_gifts.MAX_ORDERS:
                    return f"gord:{oid}", f"⚠️ حداکثر {self_gifts.MAX_ORDERS} سفارش هم‌زمان"
                db.update_gift_order(aid, oid, status="active", expires_at=int(time.time()) + 3 * 3600)
        elif a == "gqty":
            db.update_gift_order(aid, oid, qty=int(p[2]))
            if o["status"] == "done" and int(p[2]) > o["bought"]:
                db.update_gift_order(aid, oid, status="active", expires_at=max(o["expires_at"], int(time.time()) + 3600))
        elif a == "gqtyc":
            eng.pending = {"kind": "giftnum", "field": f"qty:{oid}", "imid": cq.inline_message_id, "back": f"gord:{oid}", "ts": time.time()}
            return "ask:giftnum:0", None
        elif a == "gext":
            base = max(o["expires_at"], int(time.time()))
            db.update_gift_order(aid, oid, expires_at=base + int(p[2]) * 3600,
                                 **({} if _live(o) else {"status": "active"}))
        elif a == "gdel":
            db.del_gift_order(aid, oid)
            return "gords", "🗑 حذف شد"
        return f"gord:{oid}", None
    if a == "pvgset":
        eng.pending = {"kind": "pvgate", "imid": cq.inline_message_id, "back": "pvg", "ts": time.time()}
        return "ask:pvgate:0", None
    if a == "pvgtog":
        if eng.pg is None:
            eng.pg_reload()
        pg = eng.pg
        if not pg["enabled"]:
            if not pg["chat_id"]:
                return "pvg", "⚠️ اول کانال را تنظیم کن"
            if not await eng.pg_bot_is_admin(pg["chat_id"]):
                return "pvg", "⛔ ربات سلف‌ساز در آن کانال ادمین نیست"
        db.set_pvgate(aid, enabled=0 if pg["enabled"] else 1)
        eng.pg_reload()
        return "pvg", None
    if a == "pvgclr":
        db.pvgate_exempt_clear(aid)
        eng.pg_reload()
        return "pvg", "🧹 پاک شد"
    if a == "weltog":
        w = db.get_welcome(aid, int(p[1]))
        if w:
            turning_on = not w["enabled"]
            db.set_welcome(aid, int(p[1]), enabled=1 if turning_on else 0)
        return "wel", None
    if a == "weldel":
        db.del_welcome(aid, int(p[1]))
        return "wel", "🗑 حذف شد"
    if a == "clkt":
        await eng.set_clock(not db.get_cfg(aid)["clock_enabled"])
        return "clk", None
    if a == "clks":
        # Legacy callback: harmlessly normalize the old flag without exposing it in UI.
        db.set_cfg(aid, clock_seconds=0)
        await _apply(eng)
        return "clk", "نمایش ثانیه حذف شده است"
    if a == "clkm":
        db.set_cfg(aid, clock_mode="dot" if p[1] == "dot" else "clock")
        eng.clock_last = None
        await _apply(eng)
        return "clk", None
    if a == "clkf":
        db.set_cfg(aid, clock_font=p[1])
        await _apply(eng)
        return "fonts", None
    if a == "clkp":
        eng.pending = {"kind": "prefix", "imid": cq.inline_message_id, "back": "clk", "ts": time.time()}
        return "ask:prefix:0", None
    if a == "clkpc":
        # re-read the real current name from Telegram and use it as the base name
        db.set_cfg(aid, custom_prefix="")
        await eng.sync_base_name()
        await _apply(eng)
        return "clk", "✅ نام اصلی به‌روز شد"
    return ":".join(p), None


async def _pg_verify(mgr, cq):
    """دکمهٔ «✅ تأیید» روی پیام جوین اجباری. صاحب اکانت → معافیت؛ خودِ کاربر → بررسی واقعی عضویت؛ بقیه → هیچ."""
    try:
        body, aid_s = cq.data.rsplit("~", 1)
        uid_x, aid = int(body.split(":")[2]), int(aid_s)
    except (ValueError, IndexError):
        return await cq.answer()
    acc = db.get_account(aid)
    eng = mgr.engines.get(aid)
    if not acc or not eng:
        return await cq.answer("این پیام دیگر معتبر نیست.", show_alert=True)
    presser = cq.from_user.id

    async def _edit(txt):
        try:
            await cq.edit_message_text(txt, reply_markup=None)
        except Exception:
            pass

    if acc.get("user_id") and presser == acc["user_id"]:                  # صاحب اکانت: معاف
        db.pvgate_exempt_add(aid, uid_x)
        eng.pg_exempt.add(uid_x)
        await cq.answer("✅ معاف شد؛ این شخص بدون عضویت هم می‌تواند پیام بدهد.", show_alert=True)
        return await _edit("✅ این کاربر از جوین اجباری معاف شد؛ می‌تواند پیام بدهد.")
    if presser != uid_x:
        return await cq.answer("این دکمه برای شخص دیگری است.", show_alert=True)
    if eng.pg is None:
        eng.pg_reload()
    if await eng.pg_is_member(uid_x, fresh=True):                          # عضویت واقعی، نه اعتماد به دکمه
        eng.pg_notice.pop(uid_x, None)
        await cq.answer("✅ تأیید شد")
        return await _edit("✅ <b>عضویت شما تأیید شد</b>\nحالا می‌توانید پیام بدهید 🌟")
    await cq.answer("❗ هنوز عضو کانال نیستی. اول از دکمهٔ «عضویت در کانال» عضو شو، بعد دوباره «تأیید» را بزن.", show_alert=True)


def linkdel_view(aid):
    """پیام تأیید «حذف لینک ها» (در Saved Messages): هیچ لینکی در متنش نیست تا خودش پاک نشود."""
    txt = ("🧹 <b>حذف لینک‌ها</b>\n\nهمهٔ پیام‌هایی که در «پیام‌های ذخیره‌شده» لینک دارند حذف می‌شوند "
           "(مثل لینک گیفت‌ها). بقیهٔ پیام‌ها و چت‌های دیگر دست‌نخورده می‌مانند.\n\nتأیید می‌کنی؟")
    return txt, KB([[Bt("✅ تأیید، همه حذف شود", callback_data=f"s:lkd:y~{aid}"), Bt("❌ رد", callback_data=f"s:lkd:n~{aid}")]])


async def _linkdel_cb(eng, cq, yes):
    if not yes:
        await cq.answer("لغو شد")
        try:
            await cq.edit_message_text("❌ حذف لینک‌ها لغو شد.", reply_markup=None)
        except Exception:
            pass
        return
    if getattr(eng, "_linkdel_busy", False):
        return await cq.answer("⏳ حذف قبلی هنوز در حال انجام است.", show_alert=True)
    eng._linkdel_busy = True
    await cq.answer("⏳ در حال حذف…")
    try:
        await cq.edit_message_text("⏳ در حال حذف لینک‌ها؛ چند لحظه صبر کن…", reply_markup=None)
    except Exception:
        pass
    try:
        n = await eng.delete_saved_links()
        res = f"✅ {n} پیام دارای لینک حذف شد." if n else "✅ پیامی با لینک پیدا نشد."
    except Exception as e:
        log_error("linkdel", e, eng.aid)
        res = "⚠️ حذف کامل نشد؛ کمی بعد دوباره امتحان کن."
    finally:
        eng._linkdel_busy = False
    try:
        await cq.edit_message_text(res, reply_markup=None)
    except Exception:
        try:
            await eng.client.send_message("me", res)
        except Exception:
            pass


async def handle_self_cb(mgr, cq):
    if (cq.data or "").startswith("s:pgv:"):
        return await _pg_verify(mgr, cq)
    eng = None
    acc = db.get_account_by_user(cq.from_user.id)
    if acc:
        eng = mgr.engines.get(acc["id"])
    if not eng:
        return await cq.answer("این پنل مخصوص صاحب اکانت است.", show_alert=True)
    data = cq.data
    if "~" in data:
        data, owner = data.rsplit("~", 1)
        if owner != str(acc["id"]):
            return await cq.answer("این پنل مال شما نیست؛ پنل خودتان را از ربات باز کنید.", show_alert=True)
    p = data.split(":")[1:]
    if p and p[0] == "lkd":                       # «حذف لینک ها»: تأیید/رد (فقط صاحب اکانت؛ بالا چک شد)
        return await _linkdel_cb(eng, cq, len(p) > 1 and p[1] == "y")
    if p and p[0] == "pgx":                       # دکمهٔ «معاف» روی پیام جوین اجباری پیوی (فقط صاحب اکانت)
        try:
            uid_x = int(p[1])
        except (IndexError, ValueError):
            return await cq.answer()
        db.pvgate_exempt_add(eng.aid, uid_x)
        eng.pg_exempt.add(uid_x)
        await cq.answer("✅ معاف شد؛ این شخص بدون عضویت هم می‌تواند پیام بدهد.", show_alert=True)
        try:
            await cq.edit_message_text("✅ این کاربر از جوین اجباری معاف شد؛ می‌تواند پیام بدهد.", reply_markup=None)
        except Exception:
            pass
        return
    nxt, toast = await act(eng, cq, p)
    if nxt is None:
        return await cq.answer()
    if toast != "SKIP":
        await cq.answer(toast or "")
    txt, kb = await render(eng, nxt)
    try:
        await cq.edit_message_text(txt, reply_markup=kb)
    except MessageNotModified:
        pass


# ------------------------------------------------------------------ drafts (reply wizard / relation gender)
def draft_screen(d, did):
    if d["kind"] == "reply":
        head = f"💬 پاسخ «{esc(short(d['trig'], 25))}» ← «{esc(short(d['resp'], 30))}»\n\n"
        if not d.get("loc"):
            kb = [[B(LOC_TITLES["all"], f"d:{did}:l:all"), B(LOC_TITLES["groups"], f"d:{did}:l:groups")],
                  [B(LOC_TITLES["pvs"], f"d:{did}:l:pvs"), B(LOC_TITLES["chat"], f"d:{did}:l:chat")]]
            return head + "📍 <b>کجا جواب بدهم؟</b>", KB(kb)
        kb = [[B("🔍 جستجو — هر پیامی که شامل کلمه باشد", f"d:{did}:m:contains")],
              [B("💬 معمولی — فقط خود کلمه، بدون ریپلای", f"d:{did}:m:exact")],
              [B("↩️ ریپلای — روی پیام من ریپلای کنند", f"d:{did}:m:reply_only")]]
        return head + "⚙️ <b>نوع تشخیص را انتخاب کن</b>", KB(kb)
    t = REL_TITLES[d["rel"]]
    return f"{t}\n👤 {esc(d['name'])}\n\nهدف <b>پسر</b> است، <b>دختر</b> یا <b>پت</b> 🐾؟", KB(
        [[B("👦 پسر", f"d:{did}:g:male"), B("👧 دختر", f"d:{did}:g:female")],
         [B("🐾 پت (عشق: دلبرانه | دشمن: حیوان‌وار)", f"d:{did}:g:pet")]])


async def handle_draft_cb(mgr, cq):
    p = cq.data.split(":")
    did = p[1]
    d = mgr.drafts.get(did)
    acc = db.get_account_by_user(cq.from_user.id)
    if not d or not acc or acc["id"] != d["aid"]:
        return await cq.answer("منقضی شده یا مخصوص شما نیست.", show_alert=True)
    aid = d["aid"]
    if p[2] == "l":
        d["loc"] = p[3]
        txt, kb = draft_screen(d, did)
        await cq.answer()
        return await cq.edit_message_text(txt, reply_markup=kb)
    if p[2] == "m":
        loc = d["loc"]
        db.add_rule(aid, d["trig"], d["resp"], loc, d["chat_id"] if loc == "chat" else None, p[3])
        mgr.drafts.pop(did, None)
        await cq.answer("✅ ثبت شد")
        return await cq.edit_message_text(
            f"✅ <b>پاسخ ثبت شد</b>\n«{esc(d['trig'])}» ← «{esc(d['resp'])}»\n{LOC_TITLES[loc]} | {MODE_TITLES[p[3]]}")
    if p[2] == "g":
        db.set_relation(aid, d["uid"], d["rel"], p[3], d["name"])
        db.log_activity("relation_set", f"{d['rel']} {d['uid']} {p[3]}", aid)
        mgr.drafts.pop(did, None)
        await cq.answer("✅ ثبت شد")
        return await cq.edit_message_text(f"✅ {REL_TITLES[d['rel']]} برای {esc(d['name'])} ثبت شد.")
