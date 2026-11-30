"""Mini App verification site (IP + device) for factory-built «استارز گیر» bots.

The mother owns the only public address, so it serves the page. A child bot opens it as a Telegram Mini App;
the page sends Telegram's signed initData (checked here with the CHILD bot token), the server reads the real
client IP from the proxy header and stores only keyed hashes in a small SQLite file the child bots read.
Two entry modes:
  • Mini App (needs a public HTTPS address): /v/<bot_id> — identity proved by Telegram's signed initData.
  • Signed link (works over plain HTTP, e.g. node1.waifly.com:25014): /t/<bot_id>/<uid>/<exp>/<sig> — the child bot
    signs the user's id with a per-bot key (HMAC); the page then records the visitor's IP hash + device id.
The port defaults to 25014 (Waifly allocation) when the platform gives no $PORT.
"""
import hashlib
import hmac
import json
import logging
import os
import sqlite3
import time
import urllib.parse

log = logging.getLogger("ipcheck")
DEFAULT_PORT = 25014
DEFAULT_HOST = "node1.waifly.com"
# Public HTTPS endpoint: Cloudflare Worker proxies requests to this Waifly service.
DEFAULT_PUBLIC_URL = "https://small-hall-bbd0.soroshsamad.workers.dev"
_S = {"db": None, "secret": b"", "root": b"", "token": None, "port": 0, "runner": None, "hits": {}}

PAGE = """<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>تأیید امنیتی</title>
<script src="https://telegram.org/js/telegram-web-app.js"></script>
<style>:root{color-scheme:light dark}body{margin:0;font-family:system-ui,Tahoma,sans-serif;background:var(--tg-theme-bg-color,#fff);color:var(--tg-theme-text-color,#111);
display:flex;min-height:100vh;align-items:center;justify-content:center;text-align:center;padding:24px;box-sizing:border-box}
.c{max-width:340px}.i{font-size:56px}.s{margin-top:12px;font-size:16px;line-height:1.8}.d{opacity:.65;font-size:13px;margin-top:10px}
button{margin-top:18px;padding:12px 22px;border:0;border-radius:12px;background:var(--tg-theme-button-color,#2a8af6);color:var(--tg-theme-button-text-color,#fff);font-size:15px}</style></head>
<body><div class="c"><div class="i" id="i">🛡</div><div class="s" id="s">در حال بررسی امنیتی…</div><div class="d" id="d">چند ثانیه صبر کن</div><button id="b" hidden>بستن و بازگشت به ربات</button></div>
<script>
const tg=window.Telegram&&Telegram.WebApp;if(tg){tg.ready();tg.expand&&tg.expand()}
const $=id=>document.getElementById(id);
function dev(){let v="";try{v=localStorage.getItem("sg_dev")||""}catch(e){}
if(!v){const m=document.cookie.match(/(?:^|; )sg_dev=([^;]+)/);v=m?m[1]:""}
if(!v){v=(crypto.randomUUID?crypto.randomUUID():String(Math.random()).slice(2)+Date.now())}
try{localStorage.setItem("sg_dev",v)}catch(e){}
document.cookie="sg_dev="+v+";max-age=31536000;path=/;SameSite=None;Secure";return v}
function h53(t,sd){let a=0xdeadbeef^sd,b=0x41c6ce57^sd;for(let i=0;i<t.length;i++){const c=t.charCodeAt(i);a=Math.imul(a^c,2654435761);b=Math.imul(b^c,1597334677)}
a=Math.imul(a^(a>>>16),2246822507)^Math.imul(b^(b>>>13),3266489909);b=Math.imul(b^(b>>>16),2246822507)^Math.imul(a^(a>>>13),3266489909);return (4294967296*(2097151&b)+(a>>>0)).toString(16).padStart(14,"0")}
async function sha(t){if(!(window.crypto&&crypto.subtle)){return h53(t,1)+h53(t,2)+h53(t,3)+h53(t,4)}const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(t));return Array.from(new Uint8Array(b)).map(x=>x.toString(16).padStart(2,"0")).join("")}
async function fp(){let c="";try{const cv=document.createElement("canvas"),x=cv.getContext("2d");x.textBaseline="top";x.font="14px Arial";x.fillText("sg-fp-é☃",2,2);c=cv.toDataURL()}catch(e){}
return sha([navigator.userAgent,navigator.language,screen.width+"x"+screen.height,screen.colorDepth,new Date().getTimezoneOffset(),navigator.hardwareConcurrency||0,c].join("|"))}
function done(ok,t,d){$("i").textContent=ok?"✅":"⛔";$("s").textContent=t;$("d").textContent=d||"";if(ok&&tg){$("b").hidden=false;$("b").onclick=()=>tg.close();setTimeout(()=>tg.close(),1800)}}
(async()=>{try{if(!tg||!tg.initData){return done(false,"این صفحه فقط از داخل ربات باز می‌شود.","")}
const r=await fetch(location.pathname+"/submit",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({initData:tg.initData,dev:dev(),fp:await fp()})});
const j=await r.json();if(j.ok){done(true,"تأیید شد","به ربات برگرد و «بررسی» را بزن.")}else{done(false,"تأیید انجام نشد",j.error||"")}}catch(e){done(false,"خطای اتصال","دوباره امتحان کن")}})();
</script></body></html>"""


PAGE_LINK = (PAGE.replace('<script src="https://telegram.org/js/telegram-web-app.js"></script>', "")
             .replace("const tg=window.Telegram&&Telegram.WebApp;if(tg){tg.ready();tg.expand&&tg.expand()}", "const tg=null;")
             .replace('document.cookie="sg_dev="+v+";max-age=31536000;path=/;SameSite=None;Secure";', 'document.cookie="sg_dev="+v+";max-age=31536000;path=/;SameSite=Lax";')
             .replace('if(!tg||!tg.initData){return done(false,"این صفحه فقط از داخل ربات باز می‌شود.","")}', '')
             .replace("body:JSON.stringify({initData:tg.initData,dev:dev(),fp:await fp()})", "body:JSON.stringify({dev:dev(),fp:await fp()})")
             .replace('if(ok&&tg){$("b").hidden=false;$("b").onclick=()=>tg.close();setTimeout(()=>tg.close(),1800)}', 'if(ok){$("d").textContent=(d||"")+" — می‌توانی این صفحه را ببندی."}'))


def child_key(bot_id):
    """کلید امضای اختصاصی هر ربات فرزند (به‌صورت متغیر محیطی به خود ربات داده می‌شود؛ ربات دیگری آن را ندارد)."""
    return hmac.new(_S["root"] or b"unset", f"ipkey:{int(bot_id)}".encode(), hashlib.sha256).hexdigest()


def link_sig(key, uid, exp):
    return hmac.new(key.encode(), f"{int(uid)}:{int(exp)}".encode(), hashlib.sha256).hexdigest()[:24]


def _conn():
    c = sqlite3.connect(_S["db"], timeout=10)
    c.row_factory = sqlite3.Row
    return c


def _init(db_path):
    _S["db"] = str(db_path)
    c = _conn()
    c.execute("CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT)")
    c.execute("""CREATE TABLE IF NOT EXISTS checks(bot_id INTEGER, user_id INTEGER, ip_hash TEXT, dev_hash TEXT, fp_hash TEXT,
                 created_at INTEGER, updated_at INTEGER, PRIMARY KEY(bot_id,user_id))""")
    c.execute("CREATE INDEX IF NOT EXISTS i_ip ON checks(bot_id,ip_hash)")
    c.execute("CREATE INDEX IF NOT EXISTS i_dev ON checks(bot_id,dev_hash)")
    c.commit()
    c.close()


def _h(kind, value):
    return hmac.new(_S["secret"], f"{kind}:{value}".encode(), hashlib.sha256).hexdigest()[:32]


def set_base(url):
    """Public https address shown to the children ('' clears it)."""
    url = (url or "").strip().rstrip("/")
    c = _conn()
    c.execute("INSERT INTO meta(key,value) VALUES('base_url',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", (url,))
    c.commit()
    c.close()


def default_base():
    """پیش‌فرض: PUBLIC_URL در محیط، وگرنه آدرس Waifly این سرویس (http://node1.waifly.com:25014).
    http بدون TLS است؛ برای همین تأیید با «لینک امضاشده» انجام می‌شود (Mini App به https نیاز دارد)."""
    d = os.getenv("PUBLIC_URL", "").strip().rstrip("/")
    # Telegram Mini Apps require HTTPS. Never silently select a plain-HTTP
    # PUBLIC_URL for the factory dashboard.
    if d.startswith("https://"):
        return d
    # Use the preconfigured HTTPS Worker URL; the service itself still binds
    # to Waifly's assigned PORT / 25014 and all bot processes remain here.
    return DEFAULT_PUBLIC_URL


def status(custom=""):
    """(running, base_url, port)"""
    base = (custom or default_base()).rstrip("/")
    return bool(_S["runner"]), base, _S["port"]


def verify_init_data(init_data, token, max_age=86400):
    """Telegram Mini App signature check. Returns the user dict or None."""
    try:
        pairs = dict(urllib.parse.parse_qsl(init_data, keep_blank_values=True))
        got = pairs.pop("hash", "")
        check = "\n".join(f"{k}={v}" for k, v in sorted(pairs.items()))
        key = hmac.new(b"WebAppData", token.encode(), hashlib.sha256).digest()
        if not got or not hmac.compare_digest(hmac.new(key, check.encode(), hashlib.sha256).hexdigest(), got):
            return None
        if time.time() - int(pairs.get("auth_date", "0")) > max_age:
            return None
        return json.loads(pairs.get("user", "{}"))
    except (ValueError, TypeError):
        return None


def client_ip(req):
    """The right-most X-Forwarded-For hop is the one added by OUR proxy (left parts can be forged by the visitor)."""
    xff = req.headers.get("X-Forwarded-For", "")
    ip = xff.split(",")[-1].strip() if xff else (req.remote or "")
    if ":" in ip:                                    # IPv6: one household/device gets a whole /64
        try:
            import ipaddress
            ip = str(ipaddress.ip_network(ip + "/64", strict=False).network_address)
        except ValueError:
            pass
    return ip


def record(bot_id, uid, ip, dev, fp):
    now = int(time.time())
    ip_h, dev_h, fp_h = _h("ip", ip), _h("dev", dev), _h("fp", fp)
    c = _conn()
    try:
        old = c.execute("SELECT * FROM checks WHERE bot_id=? AND user_id=?", (bot_id, uid)).fetchone()
        if old:
            c.execute("UPDATE checks SET ip_hash=?,updated_at=? WHERE bot_id=? AND user_id=?", (ip_h, now, bot_id, uid))
        else:
            # same browser fingerprint + same IP as an earlier account = same device even if the visitor cleared its storage
            twin = c.execute("SELECT dev_hash FROM checks WHERE bot_id=? AND fp_hash=? AND ip_hash=? AND user_id<>? ORDER BY created_at LIMIT 1", (bot_id, fp_h, ip_h, uid)).fetchone()
            c.execute("INSERT INTO checks(bot_id,user_id,ip_hash,dev_hash,fp_hash,created_at,updated_at) VALUES(?,?,?,?,?,?,?)",
                      (bot_id, uid, ip_h, twin["dev_hash"] if twin else dev_h, fp_h, now, now))
        c.execute("DELETE FROM checks WHERE updated_at<?", (now - 400 * 86400,))
        c.commit()
    finally:
        c.close()


async def start(get_token, db_path, secret, base="", factory_db_path=None, bots_dir=None, factory_token="", factory_owner_id=0):
    """get_token(bot_id) -> child bot token or ''. Starts only when the platform gives a $PORT."""
    from aiohttp import web
    port = int(os.getenv("PORT", "0") or 0) or DEFAULT_PORT
    _init(db_path)
    _S.update(secret=hashlib.sha256(b"ipcheck:" + secret.encode()).digest(), root=hashlib.sha256(b"ipkey-root:" + secret.encode()).digest(),
              token=get_token, port=port)
    set_base(base or default_base())

    def limited(ip):
        now = time.time()
        h = _S["hits"].setdefault(ip, [])
        h[:] = [t for t in h if now - t < 60]
        h.append(now)
        if len(_S["hits"]) > 5000:
            _S["hits"].clear()
        return len(h) > 30

    async def page(req):
        return web.Response(text=PAGE, content_type="text/html", headers={"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"})

    async def submit(req):
        ip = client_ip(req)
        if limited(ip):
            return web.json_response({"ok": False, "error": "تعداد درخواست زیاد است."}, status=429)
        try:
            bot_id = int(req.match_info["bot_id"])
            body = await req.json()
        except (ValueError, TypeError):
            return web.json_response({"ok": False, "error": "درخواست نامعتبر"}, status=400)
        token = _S["token"](bot_id)
        user = verify_init_data(str(body.get("initData", "")), token) if token else None
        if not user or not user.get("id"):
            return web.json_response({"ok": False, "error": "امضای تلگرام معتبر نیست؛ از داخل ربات باز کن."}, status=403)
        dev = str(body.get("dev", ""))[:80] or "none"
        fp = str(body.get("fp", ""))[:80] or "none"
        record(bot_id, int(user["id"]), ip, dev, fp)
        return web.json_response({"ok": True})

    async def health(req):
        return web.Response(text="ok")

    def _link_ok(req):
        """(bot_id, uid) اگر امضا و مهلت لینک درست باشد، وگرنه None."""
        try:
            bot_id, uid, exp = int(req.match_info["bot_id"]), int(req.match_info["uid"]), int(req.match_info["exp"])
        except (ValueError, KeyError):
            return None
        if exp < time.time():
            return None
        if not hmac.compare_digest(link_sig(child_key(bot_id), uid, exp), req.match_info["sig"]):
            return None
        return bot_id, uid

    async def page_link(req):
        ok = _link_ok(req)
        text = PAGE_LINK if ok else PAGE_LINK.replace("در حال بررسی امنیتی…", "این لینک نامعتبر یا منقضی است؛ از ربات دوباره دکمه را بزن.")
        return web.Response(text=text, content_type="text/html", headers={"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"})

    async def submit_link(req):
        ip = client_ip(req)
        if limited(ip):
            return web.json_response({"ok": False, "error": "تعداد درخواست زیاد است."}, status=429)
        ok = _link_ok(req)
        if not ok:
            return web.json_response({"ok": False, "error": "لینک نامعتبر یا منقضی است؛ از ربات دوباره دکمه را بزن."}, status=403)
        try:
            body = await req.json()
        except (ValueError, TypeError):
            return web.json_response({"ok": False, "error": "درخواست نامعتبر"}, status=400)
        record(ok[0], ok[1], ip, str(body.get("dev", ""))[:80] or "none", str(body.get("fp", ""))[:80] or "none")
        return web.json_response({"ok": True})

    app = web.Application(client_max_size=64 * 1024)
    app.router.add_get("/", health)
    app.router.add_get("/v/{bot_id}", page)
    app.router.add_post("/v/{bot_id}/submit", submit)
    app.router.add_get("/t/{bot_id}/{uid}/{exp}/{sig}", page_link)
    app.router.add_post("/t/{bot_id}/{uid}/{exp}/{sig}/submit", submit_link)
    # Main factory dashboard Mini App shares the existing public HTTPS service/port.
    if factory_db_path and bots_dir and factory_token:
        import factory_miniapp
        factory_miniapp.add_routes(app, factory_db_path, bots_dir, factory_token, verify_init_data, factory_owner_id)
    runner = web.AppRunner(app, access_log=None)
    await runner.setup()
    await web.TCPSite(runner, "0.0.0.0", port).start()
    _S["runner"] = runner
    return runner
