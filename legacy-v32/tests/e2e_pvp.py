"""تست سرتاسری: سرور واقعی aiohttp (موتورهای واقعی) + دو مرورگر Playwright با تأخیر شبکه. python3 tests/e2e_pvp.py"""
import asyncio, json, os, sys, tempfile, threading, time, sqlite3, types
from contextlib import contextmanager
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from playwright.sync_api import sync_playwright
import factory_wallet as W, factory_pvp as P, factory_miniui
import ui_test_v24 as U


import re, threading as _th
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
class HTTPErr(Exception):
    def __init__(s, code): s.code = code
class web:
    HTTPUnauthorized = lambda: HTTPErr(401)
    HTTPForbidden = lambda: HTTPErr(403)
class Resp:
    def __init__(s, body, status=200, ctype="application/json"): s.body, s.status, s.ctype = body, status, ctype
class Router:
    def __init__(s): s.routes = []
    def add_get(s, p, h): s.routes.append(("GET", p, h))
    def add_post(s, p, h): s.routes.append(("POST", p, h))
    def add_route(s, m, p, h): s.routes.append((m, p, h))
class Req:
    def __init__(s, h, path, mi, data, query=None): s.headers, s.path, s.match_info, s._d, s.query = h, path, mi, data, (query or {})
    async def json(s): return json.loads(s._d or "{}")
LOCK = _th.Lock()

DBP = os.path.join(tempfile.mkdtemp(), "e.db")
@contextmanager
def ctx():
    c = sqlite3.connect(DBP, timeout=20, isolation_level=None); c.row_factory = sqlite3.Row
    try:
        yield c
        if c.in_transaction: c.commit()
    except BaseException:
        if c.in_transaction: c.rollback()
        raise
    finally: c.close()
W.init(ctx, 1)
LAT = float(os.environ.get("LAT", "0.15"))
REQ = {}
def jr(o, status=200): return Resp(json.dumps(o, ensure_ascii=False).encode(), status)
def err(m, s=400): return jr({"error": m}, s)
H = types.SimpleNamespace(CTX=types.SimpleNamespace(W=W, M=types.SimpleNamespace(audit=lambda *a: None)), err=err, jr=jr)
def guard(req, write=False):
    raw = req.headers.get("Authorization", ""); uid = int(raw[4:].split("=")[-1] or 0) if raw.startswith("tma ") else 0
    if not uid: raise HTTPErr(401)
    W.ensure_user(uid); REQ.setdefault(uid, []).append(time.time()); return {"id": uid, "first_name": "P%d" % uid}, uid
async def body(req):
    try: return await req.json()
    except Exception: return {}
def owner_only(uid):
    if uid != 1: raise HTTPErr(403)
H.guard, H.body, H.owner_only = guard, body, owner_only
FX = U.fixtures(True)
async def page(req): return Resp(factory_miniui.HTML.encode(), 200, "text/html; charset=utf-8")
async def generic(req):
    p = req.path
    if p in FX:
        d = json.loads(json.dumps(FX[p])); uid = guard(req)[1]
        if p == "/api/mini/me": d["id"] = uid; d["is_factory_owner"] = uid == 1
        return jr(d)
    if p == "/api/mini/fun/state": return jr({"enabled": False, "phase": "off", "bets": [], "history": []})
    return jr({"error": "nf " + p}, 404)
PV = {}
def start_server():
    router = Router(); router.add_get("/app", page); PV["pvp"] = P.register(router, H); router.add_route("*", "/api/mini/{tail}", generic)
    def match(method, path):
        for m, pat, h in router.routes:
            if m not in (method, "*"): continue
            rx = "^" + re.sub(r"\{(\w+)\}", r"(?P<\1>[^/]+)", pat) + "$"
            mm = re.match(rx, path)
            if mm: return h, mm.groupdict()
        return None, {}
    class Hd(BaseHTTPRequestHandler):
        def log_message(self, *a): pass
        def _do(self, method):
            time.sleep(LAT / 2)
            path = self.path.split("?")[0]; n = int(self.headers.get("Content-Length", 0) or 0); data = self.rfile.read(n).decode() if n else ""
            h, mi = match(method, path)
            if not h: r = Resp(b"{}", 404)
            else:
                try:
                    with LOCK: r = asyncio.run(h(Req(self.headers, path, mi, data, dict(x.split("=", 1) for x in self.path.partition("?")[2].split("&") if "=" in x))))
                except HTTPErr as e: r = Resp(b"{}", e.code)
                except Exception as e:
                    import traceback; traceback.print_exc(); r = Resp(b"{}", 500)
            time.sleep(LAT / 2)
            self.send_response(r.status); self.send_header("Content-Type", r.ctype); self.send_header("Content-Length", str(len(r.body))); self.end_headers(); self.wfile.write(r.body)
        def do_GET(self): self._do("GET")
        def do_POST(self): self._do("POST")
    ThreadingHTTPServer(("127.0.0.1", 8765), Hd).serve_forever()
threading.Thread(target=start_server, daemon=True).start(); time.sleep(1.0)
pvp = PV["pvp"]; pvp.ensure()
for u in (1, 2, 3):
    W.ensure_user(u); W.admin_adjust(u, "stars", 500, 1); W.admin_adjust(u, "ton", 5 * W.NANO, 1)
for g in P.GAMES:
    W.set_setting(g + "_enabled", "1"); W.set_setting(g + "_price_stars", "10"); W.set_setting(g + "_price_ton", "0.1"); W.set_setting(g + "_tax", "2")
pvp._cfg.clear()
OUT = "/home/claude/work/tests/shots"; os.makedirs(OUT, exist_ok=True)
errors = []
def newpage(pw_ctx, uid):
    pg = pw_ctx.new_page()
    pg.on("pageerror", lambda e: errors.append("u%d pageerror: %s" % (uid, e)))
    pg.on("console", lambda m: errors.append("u%d console: %s" % (uid, m.text)) if m.type == "error" and "Failed to load" not in m.text and "ERR_" not in m.text else None)
    for pat in ("**/telegram.org/**", "**/unpkg.com/**", "**/toncenter.com/**"): pg.route(pat, lambda r: r.abort())
    pg.goto("http://127.0.0.1:8765/app#tgWebAppData=%d" % uid); pg.wait_for_selector(".bottom button"); return pg
def open_game(pg, g):
    pg.click('.bottom button[data-v="fun"]'); pg.wait_for_selector('[data-a="game"][data-v="%s"]' % g); pg.click('[data-a="game"][data-v="%s"]' % g)
def join(pg, cur):
    pg.wait_for_selector('[data-a="pvJoin"][data-v="%s"]' % cur); pg.click('[data-a="pvJoin"][data-v="%s"]' % cur)

def run(which):
    pw = sync_playwright().start()
    b = pw.chromium.launch(); mk = lambda: b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, locale="fa-IR")
    c1, c2 = mk(), mk(); p1, p2 = newpage(c1, 1), newpage(c2, 2)
    open_game(p1, which); open_game(p2, which)
    join(p1, "stars"); p1.wait_for_selector(".spin"); join(p2, "ton")
    for p in (p1, p2):
        p.wait_for_selector("#pvcv" if which != "chess" else "#chb", timeout=8000)
    t0 = time.time(); n0 = {u: len(REQ.get(u, [])) for u in (1, 2)}
    return b, p1, p2, t0, n0

def rate(t0, n0):
    dt = time.time() - t0; return {u: round((len(REQ[u]) - n0[u]) / dt, 2) for u in (1, 2)}

if __name__ == "__main__":
    which = sys.argv[1] if len(sys.argv) > 1 else "duel"
    b, p1, p2, t0, n0 = run(which)
    p1.wait_for_timeout(1500)
    if which == "duel":
        m = list(pvp.matches.values())[0]; x0 = m["eng"].p[0]["x"]
        pad = p1.locator("#pad").bounding_box(); cx, cy = pad["x"] + pad["width"] / 2, pad["y"] + pad["height"] / 2
        p1.mouse.move(cx + 55, cy); p1.mouse.down(); p1.mouse.up(); p1.wait_for_timeout(1500)       # لمس کوتاه پد: یک خانه
        print("tap pad right: x", x0, "->", m["eng"].p[0]["x"]); assert m["eng"].p[0]["x"] == x0 + 1
        p1.keyboard.down("ArrowRight"); p1.wait_for_timeout(1200); p1.keyboard.up("ArrowRight"); p1.keyboard.press("Space"); p2.keyboard.press("Space")
        p1.keyboard.down("ArrowDown"); p1.wait_for_timeout(2000); p1.keyboard.up("ArrowDown")
        m = list(pvp.matches.values())[0]; print("p1 server pos", m["eng"].p[0]["x"], m["eng"].p[0]["y"], "bombs", len(m["eng"].bombs))
        p1.wait_for_timeout(2500)
    elif which == "tank":
        m = list(pvp.matches.values())[0]; me = m["uids"].index(1); y0 = m["eng"].p[me]["y"]
        pad = p1.locator("#pad").bounding_box(); cx, cy = pad["x"] + pad["width"] / 2, pad["y"] + pad["height"] / 2
        p1.mouse.move(cx, cy - 55 if me == 0 else cy + 55); p1.mouse.down(); p1.mouse.up(); p1.wait_for_timeout(1800)
        print("tap pad forward: y", y0, "->", m["eng"].p[me]["y"]); assert abs(abs(m["eng"].p[me]["y"] - y0) - 1) < 1e-6
        p1.keyboard.down("ArrowUp"); p1.wait_for_timeout(1500); p1.keyboard.press("Space"); p2.keyboard.press("Space"); p1.wait_for_timeout(1500); p1.keyboard.up("ArrowUp")
        m = list(pvp.matches.values())[0]; print("tank p1 server pos", round(m["eng"].p[0]["x"], 2), round(m["eng"].p[0]["y"], 2), "bots", len(m["eng"].bots))
    else:
        m = list(pvp.matches.values())[0]; white = m["uids"][0]; wp = p1 if white == 1 else p2; bp = p2 if white == 1 else p1
        wp.click('.sq[data-v="52"]'); wp.click('.sq[data-v="36"]'); p1.wait_for_timeout(1800)
        print("chess moves", m["eng"].moves)
        bp.click('.sq[data-v="12"]'); bp.click('.sq[data-v="28"]'); p1.wait_for_timeout(1800); print("chess moves", m["eng"].moves)
    print("req/s", rate(t0, n0))
    p1.screenshot(path=f"{OUT}/{which}_p1.png"); p2.screenshot(path=f"{OUT}/{which}_p2.png")
    print("errors:", errors[:6]); b.close()
