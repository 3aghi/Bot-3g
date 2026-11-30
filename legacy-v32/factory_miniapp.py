"""Saghi Bot Factory Mini App v2 — wallet, transfers, deposits/withdrawals, member orders, referral and bot control.
All money operations reuse the atomic functions of factory_wallet / factory_wide / main (no duplicated logic)."""
from __future__ import annotations
import asyncio, json, sqlite3, time, urllib.parse
from pathlib import Path
import aiohttp
from aiohttp import web

from factory_miniui import HTML  # noqa: E402  (رابط کاربری در ماژول جدا؛ v24)

KIND_NAMES = {
 "member13":"ممبرگیر","selfbot":"سلف‌ساز","gifthunter":"شکار گیفت","groupmgr":"مدیریت گروه",
 "saghipool":"ساقی‌پول","mediabot":"جستجوگر مدیا","anonbot":"چت ناشناس","contest":"قرعه‌کشی",
 "storebuilder":"فروشگاه‌ساز","gamebot":"ربات بازی","ultrabot":"استارز گیر","reactionbot":"شبکه ری‌اکشن","uploader":"آپلودر"
}
ICONS = {"member13":"👥","selfbot":"🧩","gifthunter":"🎁","groupmgr":"🛡️","saghipool":"💰","mediabot":"🎬","anonbot":"🕵️","contest":"🏆","storebuilder":"🛒","gamebot":"🎮","ultrabot":"⭐","reactionbot":"❤️","uploader":"📤"}

def _connect(path):
    if not path or not Path(path).is_file(): return None
    try:
        c=sqlite3.connect(f"file:{Path(path).resolve()}?mode=ro",uri=True,timeout=2)
        c.row_factory=sqlite3.Row
        c.execute("PRAGMA query_only=ON")
        return c
    except Exception: return None

def _tables(c):
    if not c:return set()
    try:return {r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    except Exception:return set()

def _count(c, table, sql=None):
    if table not in _tables(c):return 0
    try:return int(c.execute(sql or f'SELECT COUNT(*) FROM "{table}"').fetchone()[0] or 0)
    except Exception:return 0

def _sum(c, sql):
    try:return int(c.execute(sql).fetchone()[0] or 0)
    except Exception:return 0

def _db_path(bot):
    base=Path(bot["path"])/"data"
    k=bot["kind"]
    files={"member13":"member13_market.db","selfbot":None,"gifthunter":"gifts.db","groupmgr":"bot.db","saghipool":"saghipooll.sqlite3","mediabot":"media_bot.sqlite3","anonbot":"bot.db","contest":"contest.db","storebuilder":"store.db","gamebot":"game.db","ultrabot":"ultra_rewards.sqlite3","reactionbot":"trn.sqlite3","uploader":"uploader.db"}
    return str(Path(bot["path"])/"self_bot.db") if k=="selfbot" else str(base/files.get(k,"bot.db"))

def _stats(bot):
    c=_connect(_db_path(bot)); t=_tables(c); k=bot["kind"]
    out={"users":0,"groups":0,"channels":0,"activity":0,"members":0,"chat_count_total":0,"members_label":"اعضای چت‌ها","items":[],"groups_list":[],"income_note":""}
    def add(label,val):out["items"].append({"label":label,"value":str(val)})
    try:
      if k=="saghipool":
        out["users"]=_count(c,"users");out["groups"]=_count(c,"activity_groups") or _count(c,"groups")
        out["chat_count_total"]=_count(c,"activity_groups") or out["groups"]
        out["members"]=_sum(c,"SELECT COALESCE(SUM(active_user_count),0) FROM activity_groups") if "activity_groups" in t else 0
        out["members_label"]="کاربران فعال ثبت‌شده در چت‌ها"
        out["channels"]=_count(c,"activity_groups","SELECT COUNT(*) FROM activity_groups WHERE CAST(chat_id AS TEXT) LIKE '-100%'") if "activity_groups" in t else 0
        out["activity"]=_count(c,"activity_events")
        if "activity_groups" in t:
          cols={r[1] for r in c.execute("PRAGMA table_info(activity_groups)")}
          cid="chat_id" if "chat_id" in cols else None
          title="title" if "title" in cols else None
          members="active_user_count" if "active_user_count" in cols else None
          activity="activity_count" if "activity_count" in cols else None
          if cid:
            q=f'SELECT "{cid}" AS chat_id'+(f',"{title}" AS title' if title else '')+(f',"{members}" AS members' if members else '')+(f',"{activity}" AS activity' if activity else '')+f' FROM activity_groups'+(f' ORDER BY "{activity}" DESC' if activity else '')+' LIMIT 12'
            for gr in c.execute(q):
              out["groups_list"].append({"chat_id":int(gr["chat_id"]),"title":(gr["title"] if title else None) or str(gr["chat_id"]),"members":int(gr["members"] or 0) if members else 0,"activity":int(gr["activity"] or 0) if activity else 0,"type":"چت"})
        add("رویدادهای ثبت‌شده",_count(c,"activity_events"));add("کاربران فعال ثبت‌شده",_count(c,"activity_users"))
        add("گردش دفترکل اقتصاد داخلی",_sum(c,"SELECT COALESCE(SUM(amount),0) FROM economy_ledger WHERE status='COMMITTED'") if "economy_ledger" in t else 0)
        out["income_note"]="گردش دفترکل ساقی‌پول مربوط به اقتصاد داخلی بازی است و درآمد نقدی یا TON محسوب نمی‌شود."
        add("گروه‌های دارای فعالیت",out["groups"])
      elif k=="groupmgr":
        out["users"]=_count(c,"users");out["groups"]=_count(c,"groups")
        out["chat_count_total"]=out["groups"]
        out["channels"]=_count(c,"groups","SELECT COUNT(*) FROM groups WHERE chat_type='channel'") if "groups" in t else 0
        if "groups" in t: out["groups"]-=out["channels"]
        out["activity"]=_sum(c,"SELECT COALESCE(SUM(messages),0) FROM daily_stats") if "daily_stats" in t else 0
        out["members"]=_count(c,"group_members")
        out["members_label"]="رکوردهای عضویت شناخته‌شده"
        add("رکورد عضویت شناخته‌شده",out["members"]);add("پیام‌های ثبت‌شده",out["activity"])
        add("مدیران ثبت‌شده",_count(c,"admins"))
        if "groups" in t:
          cols={r[1] for r in c.execute("PRAGMA table_info(groups)")}
          gid="chat_id" if "chat_id" in cols else "id" if "id" in cols else "group_id" if "group_id" in cols else None
          title="title" if "title" in cols else "name" if "name" in cols else None
          members="member_count" if "member_count" in cols else None
          chat_type="chat_type" if "chat_type" in cols else None
          if gid:
            order="updated_at" if "updated_at" in cols else gid
            q=f'SELECT "{gid}" AS gid'+(f',"{title}" AS title' if title else '')+(f',"{members}" AS members' if members else '')+(f',"{chat_type}" AS ctype' if chat_type else '')+f' FROM groups ORDER BY "{order}" DESC LIMIT 12'
            for gr in c.execute(q):
              out["groups_list"].append({"chat_id":int(gr["gid"]),"title":(gr["title"] if title else None) or str(gr["gid"]),"members":int(gr["members"] or 0) if members else 0,"activity":0,"type":"کانال" if chat_type and gr["ctype"]=="channel" else "گروه"})
        out["members"]=_sum(c,"SELECT COALESCE(SUM(member_count),0) FROM groups") if "groups" in t and "member_count" in {r[1] for r in c.execute("PRAGMA table_info(groups)")} else out["members"]
        out["members_label"]="مجموع اعضای ثبت‌شده در گروه‌ها (تکرار بین گروه‌ها ممکن است)"
        add("درآمد", "در این سورس درآمد مستقیم ثبت نمی‌شود؛ آمار گروه و فعالیت در دسترس است.")
      elif k=="uploader":
        out["users"]=_count(c,"users");out["groups"]=0;out["channels"]=0
        out["activity"]=_sum(c,"SELECT COALESCE(SUM(opens),0) FROM links") if "links" in t else 0
        add("لینک‌های ساخته‌شده",_count(c,"links"));add("دفعات بازشدن لینک‌ها",out["activity"])
        add("تحویل‌های انجام‌شده",_sum(c,"SELECT COALESCE(SUM(deliveries),0) FROM users") if "users" in t else 0)
        out["income_note"]="در سورس فعلی آپلودر سیستم ثبت پرداخت و درآمد مستقیم وجود ندارد؛ آمار لینک و تحویل نمایش داده می‌شود."
        add("درآمد مستقیم","در این مدل ثبت نمی‌شود.")
      elif k=="storebuilder":
        out["users"]=_count(c,"users");out["groups"]=0;out["channels"]=0
        out["activity"]=_count(c,"orders")
        add("فروشگاه‌ها",_count(c,"stores"));add("سفارش‌ها",_count(c,"orders"))
        out["income_note"]="مبالغ فروش با ارز داخلی 🛒 ثبت می‌شوند؛ این ارقام لزوماً درآمد نقدی یا TON نیستند."
        if "orders" in t:
          cols={r[1] for r in c.execute("PRAGMA table_info(orders)")}
          if "total" in cols:
            add("گردش فروش ثبت‌شده 🛒",_sum(c,"SELECT COALESCE(SUM(total),0) FROM orders WHERE status IN ('paid','shipped','delivered','completed')"))
            add("کارمزد ثبت‌شده 🛒",_sum(c,"SELECT COALESCE(SUM(fee_amount),0) FROM orders WHERE status IN ('paid','shipped','delivered','completed')"))
      elif k=="mediabot":
        out["users"]=_count(c,"users");out["groups"]=0;out["channels"]=0
        out["activity"]=_count(c,"search_history")+_count(c,"ext_log")
        add("عنوان‌های کتابخانه",_count(c,"media"));add("جستجوها",_count(c,"search_history"));add("دانلود/درخواست خارجی",_count(c,"ext_log"));add("فایل‌های ثبت‌شده",_count(c,"files"))
        out["income_note"]="درآمد مستقیم در دیتابیس این مدل ثبت نمی‌شود؛ آمار استفاده و جستجو نمایش داده می‌شود."
      elif k=="contest":
        out["users"]=_count(c,"participants");out["groups"]=_count(c,"chats","SELECT COUNT(*) FROM chats WHERE type='group'") if "chats" in t else 0
        out["channels"]=_count(c,"chats","SELECT COUNT(*) FROM chats WHERE type='channel'") if "chats" in t else 0
        out["activity"]=_count(c,"campaigns");add("کمپین‌ها",out["activity"]);add("شرکت‌کنندگان",out["users"]);add("قرعه‌کشی‌ها",_count(c,"draws"))
      elif k=="anonbot":
        out["users"]=_count(c,"users");out["groups"]=0;out["channels"]=0;out["activity"]=_count(c,"sessions")
        add("پروفایل‌ها",_count(c,"profiles"));add("جلسات ناشناس",out["activity"]);add("درخواست‌های دوستی",_count(c,"dreq"))
      elif k=="reactionbot":
        out["users"]=_count(c,"trn_users");out["groups"]=0;out["channels"]=_count(c,"trn_channels");out["activity"]=_count(c,"trn_posts")
        add("کانال‌های ثبت‌شده",out["channels"]);add("پست‌های پردازش‌شده",out["activity"]);add("رباتک‌های متصل",_count(c,"trn_reaction_bots"));add("کاربران رضایت‌داده",_sum(c,"SELECT COUNT(*) FROM trn_users WHERE consented=1") if "trn_users" in t else 0)
      elif k=="ultrabot":
        out["users"]=_count(c,"users");out["groups"]=0;out["channels"]=_count(c,"join_channels");out["activity"]=_count(c,"orders")
        add("دعوت‌ها",_count(c,"referrals"));add("سفارش‌ها",out["activity"]);add("کانال‌های شرط عضویت",out["channels"])
        if "ledger" in t:add("گردش دفترکل",_sum(c,"SELECT COALESCE(SUM(amount),0) FROM ledger"))
      elif k=="gifthunter":
        out["users"]=_count(c,"users");out["groups"]=0;out["channels"]=_count(c,"channels");out["activity"]=_count(c,"published_posts")
        add("گیفت‌های شناسایی‌شده",_count(c,"gifts"));add("لیستینگ‌های فعلی",_count(c,"gift_listings"));add("پست‌های منتشرشده",out["activity"]);add("دورهای اسکن",_count(c,"scanner_runs"))
      elif k=="gamebot":
        out["users"]=_count(c,"users");out["groups"]=_count(c,"groups");out["channels"]=0;out["activity"]=_count(c,"gstat")
        add("فعالیت‌های گروهی ثبت‌شده",out["activity"]);add("چالش‌ها",_count(c,"challenges"));add("هدیه‌های گروهی",_count(c,"gifts"))
      elif k=="member13":
        out["users"]=_count(c,"users");out["groups"]=0;out["channels"]=0;out["activity"]=_count(c,"orders")
        add("سفارش‌ها",out["activity"]);add("لینک‌ها",_count(c,"links"))
      elif k=="selfbot":
        out["users"]=_count(c,"accounts");out["groups"]=0;out["channels"]=0;out["activity"]=_count(c,"jobs")
        add("اکانت‌های ثبت‌شده",out["users"]);add("کارهای ثبت‌شده",out["activity"])
      else:
        add("وضعیت", "آمار اختصاصی هنوز تعریف نشده")
    finally:
      if c:c.close()
    return out

def _wallet_summary(factory_db_path, uid):
    c=_connect(factory_db_path)
    if not c:return {"ton":0,"stars":0,"history":[]}
    try:
        t=_tables(c)
        if "mk_lots" not in t:return {"ton":0,"stars":0,"history":[]}
        row={}
        for cur in ("ton","stars"):
            amount=_sum(c,"SELECT COALESCE(SUM(remaining),0) FROM mk_lots WHERE user_id=%d AND cur='%s'"%(int(uid),cur))
            row[cur]=round(amount/1_000_000_000,3) if cur=="ton" else amount
        hist=[]
        if "mk_tx" in t:
            for r in c.execute("SELECT cur,amount,kind,note,created_at FROM mk_tx WHERE user_id=? ORDER BY id DESC LIMIT 8",(int(uid),)):
                val=round(r["amount"]/1_000_000_000,3) if r["cur"]=="ton" else r["amount"]
                hist.append({"currency":r["cur"],"amount":val,"kind":r["kind"],"note":r["note"],"created_at":r["created_at"]})
        row["history"]=hist
        return row
    finally:c.close()

async def _live_chat_counts(bot, stats):
    """Best-effort live member counts and chat types via the child bot token; token never reaches the client."""
    token=bot.get("bot_token") or ""
    chats=stats.get("groups_list") or []
    if not token or not chats:return
    timeout=aiohttp.ClientTimeout(total=7)
    sem=asyncio.Semaphore(4)
    async with aiohttp.ClientSession(timeout=timeout) as session:
        async def one_chat(chat):
            cid=chat.get("chat_id")
            if not cid:return
            async with sem:
                try:
                    async with session.get(f"https://api.telegram.org/bot{token}/getChat",params={"chat_id":cid}) as r:
                        data=await r.json(content_type=None)
                        if r.status==200 and data.get("ok"):
                            result=data.get("result") or {}
                            typ=result.get("type")
                            chat["type"]={"channel":"کانال","group":"گروه","supergroup":"گروه","private":"خصوصی"}.get(typ,chat.get("type","چت"))
                            if result.get("title"):chat["title"]=result["title"]
                    async with session.get(f"https://api.telegram.org/bot{token}/getChatMemberCount",params={"chat_id":cid}) as r:
                        data=await r.json(content_type=None)
                        if r.status==200 and data.get("ok"):
                            chat["members"]=int(data.get("result") or 0)
                            chat["members_source"]="telegram"
                except Exception:
                    return
        await asyncio.gather(*(one_chat(g) for g in chats[:12]))
    if len(chats)==int(stats.get("chat_count_total") or 0):
        stats["members"]=sum(int(g.get("members") or 0) for g in chats)
        stats["members_label"]="مجموع اعضای واقعی چت‌ها (تکرار بین چت‌ها ممکن است)"
        stats["groups"]=sum(1 for g in chats if g.get("type")!="کانال")
        stats["channels"]=sum(1 for g in chats if g.get("type")=="کانال")
    for g in chats:
        g["member_label"]="تعداد کل اعضا (تلگرام)" if g.get("members_source")=="telegram" else "کاربران فعال/شناخته‌شده"



# ───────────────────────── Mini App v2: wallet / services / bots API ─────────────────────────
# Every money operation goes through the SAME atomic functions the bot menus use (factory_wallet / factory_wide / main).
# CTX is filled by main.py right before the web server starts.
import base64, html as _html, re, secrets
from types import SimpleNamespace

CTX = SimpleNamespace(M=None, bot=None, W=None, WD=None, T=None, SHOP=None, public_base=lambda: "", mother_username=lambda: "")

_RATE = {}
_ICON_B64 = "iVBORw0KGgoAAAANSUhEUgAAALQAAAC0CAIAAACyr5FlAAAElElEQVR4Xu3dzU0cTRSF4cYiAVYk4I1TIAwkknEATgaJdByDV6TgRUsjNExP162fW/fcep/19zHN1OvTzcjCD88/Xzbglh+8LThCHCAO2LEcYDlgx3KA5YAdywGWA3aP9v+lm6e3j25fK7XP99cp39+D58fn1NCFWysecdDEIKMrGRsHWTgYl8ioOMjC2YhE+sdBFhP1TaTz5xyUMVff979nHH2vDHU6nkKf20rHC0Iv7beYDstBGTG1n0trHO1XgHEaT6cpjsbXhoOWM6qPo+VV4an6pCrjqH49TFF3XpVxYAU1cdRliLkqTs0cR8VrIAjr2dnisH51RGM6QVscWIohDlN0CKv8HA1xYDWlcZTnhvgKT7M0DiyoKI7C0CCk5EyL4sCaiAOHzuMo2R8oOj3Z8ziwLOJAw20Fy2I5ULscp88skHb/fFkO1C4HVsZy4NDMX/sUwd8/z/cv49fvfxGuc4rl4jit4crVf79UKwvFYc3ipv2LLJJI/ji6NHE0J7kryRzHiCxuVpI1kbQ/rTiUceH5Wp4SLseUo0r5LJJtOaaUkXVCUsUxt4xdhGvoJU8ccU4lzpU0ShJHtPOIdj11MsQR8yRiXpWJfByRzyDytZXQjiP+ux//Cu8QjkPlfVe5zu9U49B6x7Wu9kI1DjiQjEPxD6LiNevFofgui354qhcH3IjFoTsbiuMhFgc8EQcOKcWhfk+Ru7MoxQFnMnHkmA2t8ZCJA/6IAykeSOGM5YD4cmR6GhV6JmU5IL4cmILlAMsBO5YDLAfsWA6wHLBjOcBywE5jOfL9RjaJ70gjDkxBHOCZA3YsB/SXQ+IJrpDK98JyQH850vxbBSqzsW0sB3IsB5yJPXMIbfJNWtcvFgc86cWh9YfvK7kr14tD9McWuTL4aQX3SC6H3Hgozob2cqi84yrX+Z3qcuziv+/xrzDzh2CR3/3I11ZCezki74d6GdrPHJE/QkhQRp44Qj1/5CgjVRxB+khTRrY4pveRqYxty/jPle8n5PybopJlscvw08pNnqfl+VqeHj1fzJnDhGTNYpc5jqtPQTreaHI3cZE/josuQ7JIFqssx5Wr0z2dk6VquLLQckx/bpWT9qcVtCMOHCIOHEr4zHH6jDlOsqdXlgPcVmDHcoDlgB3LAZYDdiwHWA7YsRxgOWDHcoDlgB3LAZYDdiwHDiX8+xzJ/lLFRCwHeOaAHcuB2uX4fH/lzUvs/vmyHKhdDqyM5QDLAbvz5eCZNKvTkz2PA8siDrQ9c5zuD+SUnCnLgbbl2Lai0KCiZDYy/x5StDPcVgpzQ3Dl52iIA6uxxVEeHWIynaAtDp5MpZnKqHwgtb4GIqg4NfNyYB2VcVRkiInqzqsyDh4+hNSVUfnMcVH9qnDTckb1y7FreW2M1ng6rXHQR1iNZWzb9vD886XXt/f09tHrS6FFexa7DsvBI0govcroHAe3mOk6ltH5tvIVtxhnfbPY9Xzm+I5EHIzIwiOOHYkMMi4LvzguqKSL0U1cjL2t3EcrhdxquDIzDgTX83MOJEMcOEQcIA7YsRxgOWDHcoDlgN1/fyMfBmMt/5gAAAAASUVORK5CYII="


def _limited(uid, limit=40, window=60):
    now = time.time()
    h = [t for t in _RATE.get(uid, []) if now - t < window]
    h.append(now)
    _RATE[uid] = h
    if len(_RATE) > 5000:
        _RATE.clear()
    return len(h) > limit


def _err(msg, status=400):
    return web.json_response({"error": msg}, status=status, dumps=lambda o: json.dumps(o, ensure_ascii=False))


def _jr(obj):
    return web.json_response(obj, dumps=lambda o: json.dumps(o, ensure_ascii=False))


_EMO = re.compile("[\U0001F000-\U0001FFFF☀-➿⬀-⯿←-⇿️‍]")


def _plain_tier(x):
    return _EMO.sub("", str(x or "")).strip()


def _esc(x):
    return _html.escape(str(x if x is not None else ""))


def _fmt_tx(r):
    return {"id": r["id"], "cur": r["cur"], "amount": r["amount"], "kind": r["kind"], "note": r["note"], "created_at": r["created_at"]}


def add_routes_v2(app, factory_db_path, bots_dir, factory_token, verify_init_data, factory_owner_id=0):
    OWNER = int(factory_owner_id or 0)

    def auth(req, max_age=86400):
        raw = req.headers.get("Authorization", "")
        init = raw[4:] if raw.startswith("tma ") else ""
        u = verify_init_data(init, factory_token, max_age=max_age) if init else None
        if not u or not u.get("id"):
            return None
        return u

    def guard(req, write=False):
        u = auth(req, 6 * 3600 if write else 86400)
        if not u:
            raise web.HTTPUnauthorized(text=json.dumps({"error": "احراز هویت تلگرام معتبر نیست؛ مینی‌اپ را دوباره از داخل ربات مادر باز کن."}, ensure_ascii=False), content_type="application/json")
        uid = int(u["id"])
        W = CTX.W
        if W is None:
            raise web.HTTPServiceUnavailable(text=json.dumps({"error": "سرویس هنوز آماده نیست."}, ensure_ascii=False), content_type="application/json")
        W.ensure_user(uid)
        if W.is_banned(uid):
            raise web.HTTPForbidden(text=json.dumps({"error": "حساب شما مسدود است."}, ensure_ascii=False), content_type="application/json")
        if write and _limited(uid):
            raise web.HTTPTooManyRequests(text=json.dumps({"error": "درخواست‌ها زیاد است؛ کمی صبر کن."}, ensure_ascii=False), content_type="application/json")
        return u, uid

    async def body(req):
        try:
            d = await req.json()
            return d if isinstance(d, dict) else {}
        except Exception:
            return {}

    def own_bot_row(uid, bid):
        M = CTX.M
        r = M.one("SELECT * FROM bots WHERE id=?", (bid,))
        if not r or not M.can_manage(uid, r):
            return None
        return r

    async def tell(uid, text, markup=None):
        try:
            await CTX.bot.send_message(int(uid), text, reply_markup=markup)
        except Exception:
            pass

    def owned(uid):
        c = sqlite3.connect(f"file:{Path(factory_db_path).resolve()}?mode=ro", uri=True, timeout=3)
        c.row_factory = sqlite3.Row
        try:
            cols = "id,kind,owner_id,created_by,bot_token,username,status,path,created_at,expires_at,tier"
            if OWNER == int(uid):
                rs = c.execute(f"SELECT {cols} FROM bots ORDER BY id DESC").fetchall()
            else:
                rs = c.execute(f"SELECT {cols} FROM bots WHERE owner_id=? OR created_by=? ORDER BY id DESC", (uid, uid)).fetchall()
            return [dict(r) for r in rs]
        finally:
            c.close()

    def fmt_bot(b, uid=0):
        left = ""
        try:
            left = CTX.M.left_text(b) if CTX.M else ""
        except Exception:
            pass
        return {"id": b["id"], "kind": b["kind"], "kind_name": KIND_NAMES.get(b["kind"], b["kind"]), "name": KIND_NAMES.get(b["kind"], "ربات"),
                "icon": ICONS.get(b["kind"], "🤖"), "username": b["username"], "status": b["status"], "created_at": b["created_at"], "expires_at": b["expires_at"], "left": left,
                "mine": int(b["owner_id"]) == int(uid) or int(b["created_by"] or 0) == int(uid), "owner_id": b["owner_id"],
                "tier": (b["tier"] if "tier" in b.keys() else "pro") or "pro"}

    async def page(req):
        return web.Response(text=HTML, content_type="text/html", headers={"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"})

    # v26: اسکریپت رسمی تلگرام از همین سرور خودت سرو می‌شود تا به دسترسی کاربر به telegram.org وابسته نباشیم
    # (کش ۲۴ ساعته؛ اگر telegram.org از سرور هم در دسترس نبود، یک نسخهٔ حداقلیِ سازگار برمی‌گردد).
    _TG = {"data": b"", "ts": 0.0}
    _SHIM = (b"(function(){if(window.Telegram&&window.Telegram.WebApp)return;var p=new URLSearchParams(location.hash.slice(1)),th={};"
             b"try{th=JSON.parse(p.get('tgWebAppThemeParams')||'{}')}catch(x){}"
             b"function post(e,d){try{if(window.TelegramWebviewProxy)TelegramWebviewProxy.postEvent(e,JSON.stringify(d||{}));"
             b"else if(window.parent!==window)parent.postMessage(JSON.stringify({eventType:e,eventData:d||{}}),'*')}catch(x){}}"
             b"var bg=(th.bg_color||'#000000').replace('#','');var l=parseInt(bg.substr(0,2),16)*.3+parseInt(bg.substr(2,2),16)*.59+parseInt(bg.substr(4,2),16)*.11;"
             b"var bb=[];window.Telegram={WebView:{receiveEvent:function(e){if(e==='back_button_pressed')bb.forEach(function(f){try{f()}catch(x){}})}},"
             b"WebApp:{initData:p.get('tgWebAppData')||'',colorScheme:l>140?'light':'dark',themeParams:th,platform:'unknown',version:'6.0',"
             b"ready:function(){post('web_app_ready')},expand:function(){post('web_app_expand')},close:function(){post('web_app_close')},"
             b"setHeaderColor:function(c){post('web_app_set_header_color',{color:c})},setBackgroundColor:function(c){post('web_app_set_background_color',{color:c})},"
             b"setBottomBarColor:function(){},onEvent:function(){},offEvent:function(){},"
             b"BackButton:{show:function(){post('web_app_setup_back_button',{is_visible:true})},hide:function(){post('web_app_setup_back_button',{is_visible:false})},onClick:function(f){bb.push(f)}},"
             b"HapticFeedback:{impactOccurred:function(){},notificationOccurred:function(){}},"
             b"showConfirm:function(m,cb){cb&&cb(window.confirm(m))},openInvoice:function(u,cb){cb&&cb('failed')},"
             b"openTelegramLink:function(u){location.href=u}}}})();")

    async def tg_js(req):
        now = time.time()
        if not _TG["data"] or now - _TG["ts"] > 86400:
            try:
                async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=8)) as ses:
                    async with ses.get("https://telegram.org/js/telegram-web-app.js") as r:
                        body_ = await r.read()
                        if r.status == 200 and len(body_) > 2000:
                            _TG["data"], _TG["ts"] = body_, now
                        else:
                            raise RuntimeError(f"status {r.status}")
            except Exception:
                _TG["ts"] = now - 86400 + 300          # ۵ دقیقهٔ دیگر دوباره تلاش می‌کنیم
        data = _TG["data"] or _SHIM
        return web.Response(body=data, content_type="application/javascript", charset="utf-8",
                            headers={"Cache-Control": "public, max-age=3600" if _TG["data"] else "no-store", "X-Content-Type-Options": "nosniff"})

    async def overview(req):
        _, uid = guard(req)
        bs = owned(uid)
        tot = {"bots": len(bs), "running": sum(b["status"] == "running" for b in bs), "groups": 0, "users": 0}
        for b in bs:
            st = _stats(b)
            tot["groups"] += st["groups"]
            tot["users"] += st["users"]
        return _jr(tot)

    async def botlist(req):
        _, uid = guard(req)
        return _jr({"bots": [fmt_bot(b, uid) for b in owned(uid)]})

    async def botdetail(req):
        _, uid = guard(req)
        try:
            bid = int(req.match_info["bot_id"])
        except ValueError:
            return _err("شناسه نامعتبر")
        b = next((b for b in owned(uid) if int(b["id"]) == bid), None)
        if not b:
            return _err("به این ربات دسترسی نداری.", 403)
        x = fmt_bot(b, uid)
        x["stats"] = _stats(b)
        await _live_chat_counts(b, x["stats"])
        x["status_label"] = {"running": "در حال اجرا", "stopped": "خاموش", "error": "دارای خطا"}.get(b["status"], b["status"])
        W = CTX.W
        tier = x["tier"]
        x["free"] = b["kind"] in W.FREE_TIER_KINDS and tier == "normal"
        x["free_days"] = W.free_days(b["kind"]) if x["free"] else 0
        x["tier_name"] = _plain_tier(CTX.M.tier_label(b["kind"], tier)) if b["kind"] in W.PRO_KINDS else ""
        x["plans"] = bot_plans(b["kind"], tier)
        x["upgrades"] = bot_upgrades(b)
        x["expired"] = bool(b["expires_at"]) and b["expires_at"] <= CTX.M.now()
        return _jr(x)

    # ───── profile / wallet ─────
    def wallet_state(uid):
        W = CTX.W
        u = W.user(uid) or {}
        b = W.balances(uid)
        hist = [_fmt_tx(r) for r in W.history(uid, 40)]
        with W._DB["ctx"]() as c:
            wds = [{"id": r["id"], "cur": r["cur"], "amount": r["amount"], "fee": r["fee"], "net": r["net"], "address": r["address"], "status": r["status"],
                    "created_at": r["created_at"]} for r in c.execute("SELECT * FROM mk_withdrawals WHERE user_id=? ORDER BY id DESC LIMIT 20", (uid,)).fetchall()]
        addr = W.setting("ton_address").strip()
        return {
            "balances": {"ton": b["ton"] / W.NANO, "stars": b["stars"]},
            "memo": u.get("memo", ""), "ton_wallet": u.get("ton_wallet", ""), "lock": W.stars_lock(uid),
            "history": hist, "withdrawals": wds,
            "deposit": {"ton_address": addr if CTX.T.valid_address(addr) else "", "min_ton": W.setting("min_dep_ton"), "min_stars": W.setting("min_dep_stars")},
            "limits": {"xf_fee_ton": W.pct("xf_fee_ton"), "xf_fee_stars": W.pct("xf_fee_stars"), "wd_fee_ton": W.pct("wd_fee_ton"), "wd_fee_stars": W.pct("wd_fee_stars"),
                       "min_xf_ton": W.setting("min_xf_ton"), "min_xf_stars": W.setting("min_xf_stars"), "min_wd_ton": W.setting("min_wd_ton"), "min_wd_stars": W.setting("min_wd_stars")},
        }

    async def me(req):
        u, uid = guard(req)
        W = CTX.W
        st = wallet_state(uid)
        ref = W.referral_stats(uid)
        mu = CTX.mother_username() or ""
        return _jr({"id": uid, "first_name": u.get("first_name", ""), "username": u.get("username", ""), "mother_username": mu,
                    "is_factory_owner": OWNER == uid, "wallet": {"ton": st["balances"]["ton"], "stars": st["balances"]["stars"], "history": st["history"][:8]},
                    "memo": st["memo"], "ton_wallet": st["ton_wallet"],
                    "ref_link": f"https://t.me/{mu}?start=ref_{uid}" if mu else "", "ref_count": ref["count"],
                    "ref_earned": {"ton": ref["earned"]["ton"] / W.NANO, "stars": ref["earned"]["stars"]}, "ref_pct": W.pct("ref_pct")})

    async def wallet_get(req):
        _, uid = guard(req)
        return _jr(wallet_state(uid))

    async def wallet_address(req):
        _, uid = guard(req, True)
        d = await body(req)
        a = str(d.get("address", "")).strip()
        if a and not CTX.T.valid_address(a):
            return _err("آدرس کیف پول تون معتبر نیست.")
        CTX.W.set_wallet(uid, a)
        return _jr({"ok": True, "ton_wallet": a})

    async def transfer(req):
        u, uid = guard(req, True)
        W = CTX.W
        d = await body(req)
        cur = d.get("cur")
        if cur not in W.CURS:
            return _err("ارز نامعتبر است.")
        amt = W.to_units(cur, d.get("amount", ""))
        if not amt:
            return _err("مبلغ نامعتبر است." + (" (استارز باید عدد صحیح باشد)" if cur == "stars" else ""))
        to_raw = str(d.get("to", "")).strip()
        if re.fullmatch(r"\d{1,15}", to_raw):
            to = int(to_raw)
        else:
            tu = W.user_by_memo(to_raw)
            to = int(tu["user_id"]) if tu else 0
        if not to:
            return _err("گیرنده پیدا نشد. آیدی عددی تلگرام یا «کد کیف پول» او را وارد کن.")
        ok, msg, net, fee = W.transfer(uid, to, cur, amt)
        if not ok:
            return _err(msg)
        CTX.M.audit(uid, "mini_transfer", None, f"{cur} {amt} -> {to}")
        sender = u.get("first_name") or str(uid)
        await tell(to, f"📥 <b>دریافت انتقال</b>\n{_esc(sender)} برایت <b>{W.human(cur, net)}</b> فرستاد.")
        return _jr({"ok": True, "net": net / W.NANO if cur == "ton" else net, "fee": fee / W.NANO if cur == "ton" else fee, "wallet": wallet_state(uid)["balances"]})

    async def deposit_stars(req):
        _, uid = guard(req, True)
        W = CTX.W
        d = await body(req)
        n = W.to_units("stars", d.get("amount", ""))
        mn = W.to_units("stars", W.setting("min_dep_stars")) or 1
        if not n or n < mn or n > 100000:
            return _err(f"یک عدد صحیح بین {mn} تا 100000 وارد کن.")
        from aiogram.types import LabeledPrice
        try:
            link = await CTX.bot.create_invoice_link(title="شارژ کیف پول", description=f"شارژ {n} ⭐ در کیف پول ربات مادر", payload=f"dep:{uid}:{n}",
                                                      currency="XTR", prices=[LabeledPrice(label="شارژ", amount=n)], provider_token="")
        except Exception as e:
            return _err("ساخت فاکتور ناموفق بود: " + str(e)[:80])
        return _jr({"link": link})

    async def withdraw(req):
        u, uid = guard(req, True)
        W, M = CTX.W, CTX.M
        d = await body(req)
        cur = d.get("cur")
        if cur not in W.CURS:
            return _err("ارز نامعتبر است.")
        amt = W.to_units(cur, d.get("amount", ""))
        if not amt:
            return _err("مبلغ نامعتبر است.")
        usr = W.user(uid) or {}
        addr = (usr.get("ton_wallet") or "") if cur == "ton" else "🎁 گیفت"
        if cur == "ton" and not CTX.T.valid_address(addr):
            return _err("اول کیف پول تون خودت را به مینی‌اپ وصل کن.")
        ok, msg, wid = W.request_withdraw(uid, cur, amt, addr)
        if not ok:
            return _err(msg)
        w = W.withdrawal(wid)
        lines = [f"💸 <b>درخواست برداشت #{wid}</b> (مینی‌اپ)", f"👤 کاربر: <code>{uid}</code> {_esc(u.get('first_name', ''))}",
                 f"💰 {W.human(cur, w['amount'])} | کمیسیون {W.human(cur, w['fee'])} | <b>پرداخت: {W.human(cur, w['net'])}</b>"]
        lines.append(f"👛 آدرس: <code>{_esc(w['address'])}</code>" if cur == "ton" else "🎁 نوع برداشت: <b>گیفت استارز</b> (گیفت را برای کاربر بفرست)")
        lines += ["", "🔎 <b>منشأ این مبلغ:</b>", *W.trace_lines(w["trace"], cur)]
        mk = M.kb([M.btn("✅ پرداخت شد", f"mk:wdok:{wid}", "success"), M.btn("❌ رد و بازگشت", f"mk:wdno:{wid}", "danger")])
        await tell(OWNER, "\n".join(lines), mk)
        M.audit(uid, "mini_withdraw", None, f"{cur} {amt}")
        return _jr({"ok": True, "id": wid, "wallet": wallet_state(uid)})

    # ───── referral / income ─────
    async def income(req):
        _, uid = guard(req)
        W, WD = CTX.W, CTX.WD
        with W._DB["ctx"]() as c:
            rows = c.execute("SELECT source,cur,COALESCE(SUM(amount),0) s FROM mk_lots WHERE user_id=? AND source IN ('referral','wide','transfer_in','refund','admin') GROUP BY source,cur", (uid,)).fetchall()
            dep = c.execute("SELECT cur,COALESCE(SUM(amount),0) s FROM mk_deposits WHERE user_id=? GROUP BY cur", (uid,)).fetchall()
            wdp = c.execute("SELECT cur,COALESCE(SUM(net),0) s FROM mk_withdrawals WHERE user_id=? AND status='paid' GROUP BY cur", (uid,)).fetchall()
            earn_tx = [_fmt_tx(r) for r in c.execute("SELECT * FROM mk_tx WHERE user_id=? AND kind IN ('referral','wide_claim','transfer_in','deposit','withdraw_hold','withdraw_reject') ORDER BY id DESC LIMIT 40", (uid,)).fetchall()]
        conv = lambda cur, v: v / W.NANO if cur == "ton" else v
        by_source = {}
        for r in rows:
            by_source.setdefault(r["source"], {"ton": 0, "stars": 0})[r["cur"]] = conv(r["cur"], r["s"])
        ref = W.referral_stats(uid)
        out = {"by_source": by_source, "source_labels": W.SOURCE_LABEL,
               "deposited": {r["cur"]: conv(r["cur"], r["s"]) for r in dep}, "withdrawn": {r["cur"]: conv(r["cur"], r["s"]) for r in wdp},
               "ref": {"count": ref["count"], "earned_ton": ref["earned"]["ton"] / W.NANO, "earned_stars": ref["earned"]["stars"], "pct": W.pct("ref_pct")},
               "tx": earn_tx}
        try:
            out["wide"] = WD.stats(uid) | {"per_bot": [{"bot_id": r["bot_id"], "n": r["n"], "alive": r["alive"] or 0} for r in WD.per_bot(uid)]}
        except Exception:
            out["wide"] = None
        return _jr(out)

    # ───── wide (member orders + earning links) ─────
    async def bot_can_invite(chat_id):
        try:
            me_ = await CTX.bot.get_me()
            m = await CTX.bot.get_chat_member(chat_id, me_.id)
        except Exception as e:
            return False, f"ربات به این چت دسترسی ندارد ({str(e)[:60]})"
        if m.status == "creator":
            return True, ""
        if m.status != "administrator" or not getattr(m, "can_invite_users", False):
            return False, "ربات باید ادمین با دسترسی «دعوت کاربران» باشد"
        return True, ""

    async def wide_get(req):
        _, uid = guard(req)
        W, WD = CTX.W, CTX.WD
        if not WD.enabled():
            return _jr({"enabled": False})
        k = WD.head_campaign()
        if k is None:
            try:
                k = WD.campaign(WD.ensure_main_campaign())
            except Exception:
                k = None
        link = ""
        if k:
            ln = WD.get_link(k["id"], 0, uid)
            link = ln["invite_url"] if ln else ""
        packs = [{"n": n, "ton": WD.order_price(n, "ton") / W.NANO, "stars": WD.order_price(n, "stars")} for n in WD.PACKS if WD.order_price(n, "ton") or WD.order_price(n, "stars")]
        with W._DB["ctx"]() as c:
            mine = [{"id": r["id"], "title": r["title"], "target": r["target"], "delivered": r["delivered"], "status": r["status"], "cur": r["cur"], "created_at": r["created_at"]}
                    for r in c.execute("SELECT * FROM wd_campaigns WHERE owner_uid=? ORDER BY id DESC LIMIT 20", (uid,)).fetchall()]
        s = WD.stats(uid)
        rate = WD.fnum("wd:rate")
        return _jr({"enabled": True, "packs": packs, "link": link, "channel": (k["title"] if k else ""), "rate": rate, "unit": int(WD.fnum("wd:min_claim", 100)),
                    "hold": WD.S("wd:hold"), "stats": s, "campaigns": mine,
                    "x": 0})

    async def wide_link(req):
        _, uid = guard(req, True)
        WD = CTX.WD
        if not WD.enabled():
            return _err("گسترده فعلاً فعال نیست.")
        k = WD.head_campaign() or WD.campaign(WD.ensure_main_campaign())
        ln = WD.get_link(k["id"], 0, uid)
        if not ln:
            ok, why = await bot_can_invite(k["chat_id"])
            if not ok:
                return _err(why)
            try:
                inv = await CTX.bot.create_chat_invite_link(k["chat_id"], name=f"u{uid}"[:32])
            except Exception as e:
                return _err("ساخت لینک ناموفق: " + str(e)[:80])
            ln = WD.save_link(k["id"], 0, uid, inv.invite_link)
        return _jr({"link": ln["invite_url"]})

    async def wide_claim(req):
        _, uid = guard(req, True)
        n, amt = CTX.WD.claim(uid)
        if n <= 0:
            s = CTX.WD.stats(uid)
            return _err(f"فعلاً چیزی برای برداشت نیست؛ حداقل {int(CTX.WD.fnum('wd:min_claim', 100))} ممبر ماندگار لازم است (الان قابل برداشت: {s['claimable']}).")
        return _jr({"ok": True, "members": n, "ton": amt / CTX.W.NANO})

    async def wide_order(req):
        u, uid = guard(req, True)
        W, WD = CTX.W, CTX.WD
        d = await body(req)
        if not WD.enabled():
            return _err("گسترده فعلاً فعال نیست.")
        try:
            n = int(d.get("n"))
        except (TypeError, ValueError):
            return _err("بسته نامعتبر است.")
        cur = d.get("cur")
        if n not in WD.PACKS or cur not in W.CURS:
            return _err("بسته یا ارز نامعتبر است.")
        price = WD.order_price(n, cur)
        if not price:
            return _err("این بسته فعلاً موجود نیست.")
        if W.balance(uid, cur) < price:
            return _err(f"موجودی کافی نیست؛ {W.human(cur, price)} لازم است.")
        t = str(d.get("chat", "")).strip().replace("https://t.me/", "@").replace("http://t.me/", "@").replace("t.me/", "@").rstrip("/")
        if not (t.startswith("@") or t.lstrip("-").isdigit()):
            return _err("آیدی کانال/گروه را به شکل @username یا آیدی عددی بفرست.")
        try:
            ch = await CTX.bot.get_chat(t)
        except Exception:
            return _err("چنین کانال/گروهی پیدا نشد.")
        if ch.type not in ("channel", "supergroup", "group"):
            return _err("فقط کانال یا گروه.")
        try:
            mem = await CTX.bot.get_chat_member(ch.id, uid)
            is_admin = mem.status in ("creator", "administrator")
        except Exception:
            is_admin = False
        if not is_admin:
            return _err("تو ادمین این کانال/گروه نیستی.")
        ok, why = await bot_can_invite(ch.id)
        if not ok:
            return _err(why)
        used = W.spend(uid, cur, price, note=f"سفارش گسترده {n}", ref="wide")
        if used is None:
            return _err("موجودی کافی نیست.")
        url = f"https://t.me/{ch.username}" if getattr(ch, "username", None) else ""
        try:
            cid = WD.create_campaign(uid, ch.id, ch.title or "", url, n, cur, price)
        except Exception:
            W.refund(uid, cur, used)
            return _err("ثبت ناموفق بود؛ هزینه برگشت.")
        CTX.M.audit(uid, "mini_wide_order", None, f"{n} {cur}")
        await tell(OWNER, f"📈 کمپین گسترده #{cid} (مینی‌اپ): {n} ممبر برای «{_esc(ch.title)}» (کاربر {uid})")
        return _jr({"ok": True, "id": cid, "wallet": wallet_state(uid)["balances"]})

    # ───── bots: control / renew ─────
    def bot_plans(kind=None, tier="normal"):
        """گزینه‌های تمدید همین سطح (فهرست مالک؛ وگرنه قیمت عمومی مدت‌ها). سطح رایگان تمدید ندارد."""
        W = CTX.W
        return [{"days": o["days"], "ton": o["ton"] / W.NANO, "stars": int(o["stars"])} for o in W.plan_options(kind, tier, True)]

    def bot_upgrades(row):
        """سطح‌های بالاتر قابل خرید: [{tier,name,options:[{days,ton,stars}]}] (legacy: یک گزینه با days=0 = مابه‌التفاوت)."""
        W, M = CTX.W, CTX.M
        out = []
        try:
            targets = M.upgrade_targets(row) if row["kind"] in W.PRO_KINDS else []
        except Exception:
            targets = []
        cur_t = M.tier_of(row)
        for t, n in targets:
            if W.tier_plans_raw(row["kind"], t):
                opts = [{"days": o["days"], "ton": o["ton"] / W.NANO, "stars": int(o["stars"])} for o in W.plan_options(row["kind"], t)]
            else:
                diff = {c: max(0, M.tier_price(row["kind"], t, c) - (M.tier_price(row["kind"], cur_t, c) if cur_t != "normal" else 0)) for c in W.CURS}
                opts = [{"days": 0, "ton": diff["ton"] / W.NANO, "stars": int(diff["stars"])}] if any(diff.values()) else []
            if opts:
                out.append({"tier": t, "name": _plain_tier(n), "info": M.TIER_INFO.get(row["kind"], {}).get(t, ""), "options": opts})
        return out

    async def bot_action(req):
        _, uid = guard(req, True)
        M = CTX.M
        try:
            bid = int(req.match_info["bot_id"])
        except ValueError:
            return _err("شناسه نامعتبر")
        r = own_bot_row(uid, bid)
        if not r:
            return _err("به این ربات دسترسی نداری.", 403)
        act = (await body(req)).get("action")
        if act == "start":
            ok, msg = await M.start_checked(bid)
        elif act == "stop":
            await M.stop_child(bid)
            ok, msg = True, ""
        elif act == "restart":
            await M.stop_child(bid)
            ok, msg = await M.start_checked(bid)
        else:
            return _err("عملیات نامعتبر است.")
        M.audit(uid, f"mini_{act}", bid, "")
        fresh = M.one("SELECT status,expires_at FROM bots WHERE id=?", (bid,))
        return _jr({"ok": bool(ok), "message": msg or "", "status": fresh["status"] if fresh else "", "left": M.left_text(fresh) if fresh else ""})

    async def bot_renew(req):
        _, uid = guard(req, True)
        W, M = CTX.W, CTX.M
        try:
            bid = int(req.match_info["bot_id"])
        except ValueError:
            return _err("شناسه نامعتبر")
        r = own_bot_row(uid, bid)
        if not r:
            return _err("به این ربات دسترسی نداری.", 403)
        d = await body(req)
        cur = d.get("cur")
        try:
            days = int(d.get("days"))
        except (TypeError, ValueError):
            return _err("پلن نامعتبر است.")
        tier = M.tier_of(r)
        if r["kind"] in W.FREE_TIER_KINDS and tier == "normal":
            return _err("نسخهٔ رایگان تمدید ندارد؛ برای ادامه نسخهٔ پولی را بخر (ارتقا).")
        opt = W.plan_option(r["kind"], tier, days, True) if cur in W.CURS else None
        if not opt:
            return _err("پلن یا ارز نامعتبر است.")
        price = opt[cur]
        if not price:
            return _err("این پلن در این ارز قیمت ندارد.")
        used = W.spend(uid, cur, price, f"renew:{bid}:{days}")
        if used is None:
            return _err(f"موجودی کافی نیست؛ {W.human(cur, price)} لازم است.")
        M.extend_expiry(bid, days)
        M.audit(uid, "renew", bid, f"{days}d {cur} (mini)")
        ok, msg = (await M.start_checked(bid)) if (r["desired"] == "run" or r["status"] != "running") else (True, "")
        fresh = M.one("SELECT * FROM bots WHERE id=?", (bid,))
        return _jr({"ok": True, "started": bool(ok), "message": msg or "", "left": M.left_text(fresh), "wallet": wallet_state(uid)["balances"]})

    async def bot_upgrade(req):
        _, uid = guard(req, True)
        W, M = CTX.W, CTX.M
        try:
            bid = int(req.match_info["bot_id"])
        except ValueError:
            return _err("شناسه نامعتبر")
        r = own_bot_row(uid, bid)
        if not r:
            return _err("به این ربات دسترسی نداری.", 403)
        d = await body(req)
        tier, cur = str(d.get("tier", "")), d.get("cur")
        try:
            days = int(d.get("days") or 0)
        except (TypeError, ValueError):
            return _err("مدت نامعتبر است.")
        if r["kind"] not in W.PRO_KINDS or cur not in W.CURS or tier not in [t for t, _ in M.upgrade_targets(r)]:
            return _err("ارتقا ممکن نیست.")
        cur_t = M.tier_of(r)
        if W.tier_plans_raw(r["kind"], tier):
            opt = W.plan_option(r["kind"], tier, days)
            price = opt[cur] if opt else 0
        else:
            days = 0
            full = M.tier_price(r["kind"], tier, cur)
            price = full - (M.tier_price(r["kind"], cur_t, cur) if cur_t != "normal" else 0)
            if not full:
                price = 0
        if price <= 0:
            return _err("این ارتقا در این ارز قیمت ندارد.")
        used = W.spend(uid, cur, price, f"tier:{bid}:{tier}:{days}")
        if used is None:
            return _err(f"موجودی کافی نیست؛ {W.human(cur, price)} لازم است.")
        M.run("UPDATE bots SET tier=? WHERE id=?", (tier, bid))
        if days:
            M.extend_expiry(bid, days)
        elif r["kind"] in W.FREE_TIER_KINDS and cur_t == "normal" and r["expires_at"]:
            M.run("UPDATE bots SET expires_at='' WHERE id=?", (bid,))
        M.audit(uid, "upgrade_tier", bid, f"{tier} {days}d {cur} (mini)")
        fresh = M.one("SELECT * FROM bots WHERE id=?", (bid,))
        ok, msg = True, ""
        if fresh and fresh["status"] == "running":
            await M.stop_child(bid, user_request=False)    # با سطح جدید دوباره بالا می‌آید
        fresh = M.one("SELECT * FROM bots WHERE id=?", (bid,))
        if fresh and not M.is_expired(fresh):
            ok, msg = await M.start_checked(bid)
            fresh = M.one("SELECT * FROM bots WHERE id=?", (bid,))
        return _jr({"ok": True, "started": bool(ok), "message": msg or "", "left": M.left_text(fresh), "tier": tier,
                    "wallet": wallet_state(uid)["balances"]})

    # ───── owner panel ─────
    def owner_only(uid):
        if uid != OWNER:
            raise web.HTTPForbidden(text=json.dumps({"error": "فقط مالک کارخانه."}, ensure_ascii=False), content_type="application/json")

    async def admin_get(req):
        _, uid = guard(req)
        owner_only(uid)
        W = CTX.W
        t = W.totals()
        pend = []
        for w in W.pending_withdrawals(50):
            full = W.withdrawal(w["id"])
            pend.append({"id": w["id"], "user_id": w["user_id"], "cur": w["cur"], "amount": w["amount"] / W.NANO if w["cur"] == "ton" else w["amount"],
                         "fee": w["fee"] / W.NANO if w["cur"] == "ton" else w["fee"], "net": w["net"] / W.NANO if w["cur"] == "ton" else w["net"],
                         "address": w["address"], "created_at": w["created_at"],
                         "trace": [re.sub(r"<[^>]+>", "", l) for l in W.trace_lines(full["trace"], w["cur"])]})
        return _jr({"totals": {"ton": t["balances"]["ton"] / W.NANO, "stars": t["balances"]["stars"], "users": t["users"], "pending": t["pending"],
                               "dep_ton": t["deposits"]["ton"] / W.NANO, "dep_stars": t["deposits"]["stars"]}, "pending": pend, "hold_days": W.hold_days()})

    async def admin_hold(req):
        _, uid = guard(req, True)
        owner_only(uid)
        d = await body(req)
        try:
            n = int(float(d.get("days")))
        except (TypeError, ValueError):
            return _err("عدد نامعتبر است.")
        if not 0 <= n <= 90:
            return _err("بین ۰ تا ۹۰ روز.")
        CTX.W.set_setting("stars_hold_days", str(n))
        return _jr({"ok": True, "hold_days": n})

    async def admin_decide(req):
        _, uid = guard(req, True)
        owner_only(uid)
        W = CTX.W
        try:
            wid = int(req.match_info["wid"])
        except ValueError:
            return _err("شناسه نامعتبر")
        approve = bool((await body(req)).get("approve"))
        w = W.decide_withdraw(wid, approve)
        if not w:
            return _err("این درخواست قبلاً تعیین تکلیف شده.")
        await tell(w["user_id"], ("✅ <b>برداشت پرداخت شد</b>\n" if approve else "❌ <b>برداشت رد شد</b>\n") +
                   f"درخواست #{w['id']} — {W.human(w['cur'], w['net'] if approve else w['amount'])}" + ("" if approve else "\nمبلغ به کیف پولت برگشت."))
        CTX.M.audit(uid, "mini_wd_ok" if approve else "mini_wd_no", None, str(wid))
        return _jr({"ok": True})

    # ───── ton connect manifest / icon ─────
    async def manifest(req):
        base = (CTX.public_base() or "").rstrip("/")
        return web.json_response({"url": base, "name": "Saghi Bot Factory", "iconUrl": base + "/app/icon.png"},
                                 headers={"Access-Control-Allow-Origin": "*", "Cache-Control": "no-store"})

    async def icon(req):
        return web.Response(body=base64.b64decode(_ICON_B64), content_type="image/png", headers={"Cache-Control": "public, max-age=86400", "Access-Control-Allow-Origin": "*"})

    # ───── market (بازار): products of the OWNER's own bots ─────
    def window_view(w):
        k = w["kind"]
        w = dict(w)
        w["name"] = KIND_NAMES.get(k, k)
        w["icon"] = ICONS.get(k, "🤖")
        return w

    async def market_get(req):
        _, uid = guard(req)
        S = CTX.SHOP
        return _jr({"windows": [window_view(w) for w in S.market(OWNER, uid)], "orders": S.my_orders(uid),
                    "wallet": wallet_state(uid)["balances"], "tiers": {"order": list(S.TIERS), "fa": S.TIER_FA}, "days": list(S.DAYS)})

    async def market_buy(req):
        u, uid = guard(req, True)
        S, W = CTX.SHOP, CTX.W
        d = await body(req)
        try:
            pid = int(d.get("product_id"))
            acc = int(d.get("account_id")) if d.get("account_id") not in (None, "") else None
        except (TypeError, ValueError):
            return _err("درخواست نامعتبر است.")
        try:
            o = S.buy(OWNER, uid, pid, d.get("cur"), acc, d.get("field", ""))
        except S.ShopError as e:
            return _err(str(e))
        CTX.M.audit(uid, "mini_shop_buy", o["bot_id"], f"{o['title']} {o['cur']} {o['amount']}")
        if o["status"] == "delivered":
            await tell(uid, f"✅ <b>خرید انجام شد</b>\n{_esc(o['title'])}\n{_esc(o['result'])}")
        elif o.get("bot_kind") == "groupmgr":
            await tell(uid, f"✅ <b>پرداخت انجام شد</b>\n{_esc(o['title'])}\nحالا ربات مدیریت گروه را در گروهت <b>ادمین</b> کن؛ اشتراک خودکار فعال می‌شود (تا ۳ روز مهلت؛ بعدش پول برمی‌گردد).")
        else:
            who = f"{_esc(u.get('first_name', ''))} (<code>{uid}</code>)"
            extra = f"\n📝 {_esc(o['field'])}" if o["field"] else ""
            await tell(OWNER, f"🛒 <b>سفارش جدید #{o['id']}</b>\n{_esc(o['title'])}\n👤 {who}{extra}\n💰 {W.human(o['cur'], int(o['amount'] * W.NANO) if o['cur'] == 'ton' else o['amount'])}\n\nاز مینی‌اپ ← مدیریت ← بازار تحویل بده.")
        return _jr({"ok": True, "order": o, "wallet": wallet_state(uid)["balances"]})

    def admin_market_state():
        S = CTX.SHOP
        bots = []
        for b in S.owner_bots(OWNER):
            ps = S.products(b["id"], only_active=False)
            item = {"bot_id": b["id"], "kind": b["kind"], "name": KIND_NAMES.get(b["kind"], b["kind"]), "icon": ICONS.get(b["kind"], "🤖"),
                    "username": b.get("username") or "", "products": [p for p in ps if p["delivery"] != "selfbot"]}
            if b["kind"] == "selfbot":
                item["grid"] = {f"{p['tier']}:{p['days']}": {"ton": p["ton"], "stars": p["stars"]} for p in ps if p["delivery"] == "selfbot"}
                item["vip_allowed"] = S.vip_allowed(b)
                item["snow"] = S.snow_prices(b)
            if b["kind"] == "groupmgr":
                item["gm"] = S.gm_grid(b["id"])
            bots.append(item)
        orders = S.pending_orders()
        return {"bots": bots, "orders": orders, "tiers": list(S.TIERS), "tier_fa": S.TIER_FA, "days": list(S.DAYS), "gm_days": list(S.GM_DAYS)}

    async def admin_market_get(req):
        _, uid = guard(req)
        owner_only(uid)
        return _jr(admin_market_state())

    def _own_bot(bid):
        S = CTX.SHOP
        b = S.bot_row(bid)
        return b if b and int(b["owner_id"]) == OWNER else None

    async def admin_market_product(req):
        _, uid = guard(req, True)
        owner_only(uid)
        S = CTX.SHOP
        d = await body(req)
        try:
            bid = int(d.get("bot_id"))
        except (TypeError, ValueError):
            return _err("ربات نامعتبر است.")
        if not _own_bot(bid):
            return _err("فقط ربات‌های خودِ مالک در بازار می‌آیند.", 403)
        try:
            if d.get("delete"):
                S.delete_product(bid, int(d.get("id")))
            else:
                S.upsert_product(bid, int(d["id"]) if d.get("id") else None, d.get("title"), d.get("descr"), d.get("ton"), d.get("stars"),
                                 d.get("prompt", ""), bool(d.get("active", True)))
        except S.ShopError as e:
            return _err(str(e))
        return _jr({"ok": True, "state": admin_market_state()})

    async def admin_market_selfgrid(req):
        _, uid = guard(req, True)
        owner_only(uid)
        S = CTX.SHOP
        d = await body(req)
        try:
            bid = int(d.get("bot_id"))
        except (TypeError, ValueError):
            return _err("ربات نامعتبر است.")
        b = _own_bot(bid)
        if not b or b["kind"] != "selfbot":
            return _err("این ربات سلف‌ساز مالک نیست.", 403)
        try:
            grid = d.get("grid") or {}
            S.set_self_grid(bid, {k: {"ton": (v or {}).get("ton"), "stars": (v or {}).get("stars")} for k, v in grid.items()})
            S.set_snow_prices(b, grid)          # قیمت دکمه‌های داخل خود ربات سلف هم‌گام می‌شود
        except S.ShopError as e:
            return _err(str(e))
        return _jr({"ok": True, "state": admin_market_state()})

    async def admin_market_daysgrid(req):
        _, uid = guard(req, True)
        owner_only(uid)
        S = CTX.SHOP
        d = await body(req)
        try:
            bid = int(d.get("bot_id"))
        except (TypeError, ValueError):
            return _err("ربات نامعتبر است.")
        b = _own_bot(bid)
        if not b or b["kind"] != "groupmgr":
            return _err("این ربات مدیریت گروهِ مالک نیست.", 403)
        try:
            S.set_days_grid(bid, d.get("grid") or {})
        except S.ShopError as e:
            return _err(str(e))
        return _jr({"ok": True, "state": admin_market_state()})

    async def admin_market_order(req):
        _, uid = guard(req, True)
        owner_only(uid)
        S, W = CTX.SHOP, CTX.W
        try:
            oid = int(req.match_info["oid"])
        except ValueError:
            return _err("شناسه نامعتبر")
        done = bool((await body(req)).get("done"))
        o = S.decide_order(oid, done)
        if not o:
            return _err("این سفارش قبلاً تعیین تکلیف شده.")
        await tell(o["user_id"], ("✅ <b>سفارشت تحویل داده شد</b>\n" if done else "↩️ <b>سفارش رد شد و مبلغ به کیف پولت برگشت</b>\n") + _esc(o["title"]))
        CTX.M.audit(uid, "mini_order_done" if done else "mini_order_refund", o["bot_id"], str(oid))
        return _jr({"ok": True, "state": admin_market_state()})

    r = app.router
    r.add_get("/app", page)
    r.add_get("/app/tg.js", tg_js)
    r.add_get("/app/", page)
    r.add_get("/api/mini/me", me)
    r.add_get("/api/mini/overview", overview)
    r.add_get("/api/mini/bots", botlist)
    r.add_get("/api/mini/bots/{bot_id}", botdetail)
    r.add_get("/tonconnect-manifest.json", manifest)
    r.add_get("/app/icon.png", icon)
    r.add_get("/api/mini/wallet", wallet_get)
    r.add_post("/api/mini/wallet/address", wallet_address)
    r.add_post("/api/mini/transfer", transfer)
    r.add_post("/api/mini/deposit/stars", deposit_stars)
    r.add_post("/api/mini/withdraw", withdraw)
    r.add_get("/api/mini/income", income)
    r.add_get("/api/mini/wide", wide_get)
    r.add_post("/api/mini/wide/link", wide_link)
    r.add_post("/api/mini/wide/claim", wide_claim)
    r.add_post("/api/mini/wide/order", wide_order)
    r.add_post("/api/mini/bots/{bot_id}/action", bot_action)
    r.add_post("/api/mini/bots/{bot_id}/renew", bot_renew)
    r.add_post("/api/mini/bots/{bot_id}/upgrade", bot_upgrade)
    r.add_get("/api/mini/market", market_get)
    r.add_post("/api/mini/market/buy", market_buy)
    r.add_get("/api/mini/admin/market", admin_market_get)
    r.add_post("/api/mini/admin/market/product", admin_market_product)
    r.add_post("/api/mini/admin/market/selfgrid", admin_market_selfgrid)
    r.add_post("/api/mini/admin/market/order/{oid}", admin_market_order)
    r.add_post("/api/mini/admin/market/daysgrid", admin_market_daysgrid)
    r.add_get("/api/mini/admin", admin_get)
    r.add_post("/api/mini/admin/hold", admin_hold)
    r.add_post("/api/mini/admin/withdraw/{wid}", admin_decide)
    # v24: ساخت ربات، ورود اکانت، قیمت‌گذاری ربات‌سازی، گزارش درآمد (ماژول جدا)
    try:
        import factory_minibuild
        factory_minibuild.register(r, SimpleNamespace(guard=guard, body=body, err=_err, jr=_jr, tell=tell, wallet_state=wallet_state, CTX=CTX,
                                                      OWNER=OWNER, owner_only=owner_only, KIND_NAMES=KIND_NAMES))
    except Exception:
        import logging
        logging.getLogger("miniapp").exception("factory_minibuild could not be registered (v24 features disabled)")
    # v24: خرید ری‌اکشن (معمولی/پرمیوم/خودکار) با اکانت‌های سلف همهٔ سلف‌سازها
    try:
        import factory_react
        def get_rx():
            if getattr(CTX, "RX", None) is None:          # CTX.M/W بعد از ساخت اپ پر می‌شود؛ پس تنبل ساخته می‌شود
                CTX.RX = factory_react.React(CTX, CTX.M.ROOT / "self_reaction_bridge.db", tell=tell)
            return CTX.RX

        async def react_get(req):
            _, uid = guard(req)
            return _jr(get_rx().state(uid))

        async def react_probe(req):
            _, uid = guard(req, True)
            d = await body(req)
            if _limited(uid, 12, 60):
                return _err("درخواست‌ها زیاد است؛ یک دقیقه صبر کن.", 429)
            try:
                res = await get_rx().inspect(d.get("target"), d.get("mode"))
            except factory_react.ReactError as e:
                return _err(str(e))
            return _jr({"ok": True, **res})

        async def react_order(req):
            _, uid = guard(req, True)
            d = await body(req)
            try:
                res = await get_rx().order(uid, d.get("mode"), d.get("target"), d.get("count"), d.get("posts"), d.get("cur"), d.get("emoji"))
            except factory_react.ReactError as e:
                return _err(str(e))
            CTX.M.audit(uid, "mini_react_order", None, f"{res['mode']} #{res['id']}")
            return _jr({"ok": True, **res, "wallet": wallet_state(uid)["balances"]})
        r.add_get("/api/mini/react", react_get)
        r.add_post("/api/mini/react/probe", react_probe)
        r.add_post("/api/mini/react/order", react_order)

        async def _rx_start(_app):
            try:
                get_rx().start()
            except Exception:
                import logging
                logging.getLogger("miniapp").exception("react loop not started")
        app.on_startup.append(_rx_start)
    except Exception:
        import logging
        logging.getLogger("miniapp").exception("factory_react could not be registered")


add_routes = add_routes_v2
