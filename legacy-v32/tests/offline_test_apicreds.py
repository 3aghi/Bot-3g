import asyncio, sys
import factory_wallet as W
import factory_apicreds as A
W.setting = lambda k, d="": "1"
HTML_APP = '<label>App api_id:</label><div><strong>1234567</strong></div><label>App api_hash:</label><div><span class="form-control">0123456789abcdef0123456789ABCDEF</span></div>'
HTML_NEW = '<form><input type="hidden" name="hash" value="zz99"></form>'
class Fake:
    created = False; has_app = False; closed = 0; codes = {"aB3x9Q"}
    def __init__(s): s.logged = False
    async def send(s, phone):
        if phone == "+10000000000": raise A.ApiErr("x")
        s.phone = phone
    async def login(s, code):
        if code not in Fake.codes: raise A.ApiErr("کد اشتباه است.")
    async def fetch(s):
        if Fake.has_app: return 1234567, "0123456789abcdef0123456789abcdef", False
        return 1234567, "0123456789abcdef0123456789abcdef", True
    async def close(s): Fake.closed += 1
ok = 0
def chk(c, m):
    global ok
    assert c, m; ok += 1
async def main():
    t = [1000.0]
    S = A.Service(Fake, clock=lambda: t[0])
    chk(A.norm_phone("۰۹۱۲") if False else A.norm_phone("00989121234567") == "+989121234567", "00 prefix")
    chk(A.norm_phone("+98 912-123 4567") == "+989121234567", "spaces")
    try: A.norm_phone("abc"); chk(False, "bad phone")
    except A.ApiErr: chk(True, "bad phone")
    chk(A.parse_app(HTML_APP) == (1234567, "0123456789abcdef0123456789abcdef"), "parse app")
    chk(A.parse_form_hash(HTML_NEW) == "zz99", "form hash")
    chk(A.parse_form_hash('<input value="q" name="hash">') == "q", "form hash rev")
    try: await S.verify(1, "aB3x9Q"); chk(False, "no sess")
    except A.ApiErr: chk(True, "no session")
    await S.send(1, "+989121234567")
    try: await S.verify(1, "bad!"); chk(False, "code fmt")
    except A.ApiErr: chk(True, "code format")
    try: await S.verify(1, "wrong1"); chk(False, "wrong")
    except A.ApiErr as e: chk("اشتباه" in str(e), "wrong code")
    r = await S.verify(1, "aB3x9Q")
    chk(r["api_id"] == 1234567 and len(r["api_hash"]) == 32 and r["created"], "result")
    chk(1 not in S.sess, "session dropped after success")
    await S.send(2, "+989121234567")
    for i in range(3):
        try: await S.verify(2, "nope12")
        except A.ApiErr: pass
    try: await S.verify(2, "nope12")
    except A.ApiErr as e: chk("دوباره شماره" in str(e), "lockout")
    chk(2 not in S.sess, "dropped after too many tries")
    # rate limit: user 2 has 1 send; 3 allowed per hour
    await S.send(2, "+989121234567"); await S.send(2, "+989121234567")
    try: await S.send(2, "+989121234567"); chk(False, "rate")
    except A.ApiErr: chk(True, "send rate limit")
    t[0] += 3700
    await S.send(2, "+989121234567"); chk(True, "limit window resets")
    t[0] += 700
    try: await S.verify(2, "aB3x9Q"); chk(False, "ttl")
    except A.ApiErr: chk(True, "session TTL")
    try: await S.send(3, "+10000000000"); chk(False, "portal err")
    except A.ApiErr: chk(3 not in S.sess, "failed send leaves no session")
    Fake.fail = True
    orig = Fake.fetch
    async def bad(s):
        if Fake.fail: raise A.ApiErr("شلوغ")
        return await orig(s)
    Fake.fetch = bad
    await S.send(5, "+989121234567")
    try: await S.verify(5, "aB3x9Q"); chk(False, "busy")
    except A.ApiErr: chk(5 in S.sess, "session kept when Telegram busy")
    Fake.fail = False; Fake.codes = set()
    r = await S.verify(5, "whatever"); chk(r["api_id"] == 1234567, "retry without new code")
    Fake.codes = {"aB3x9Q"}
    W.setting = lambda k, d="": "0"
    try: await S.send(4, "+989121234567"); chk(False, "off")
    except A.ApiErr: chk(True, "owner switch off")
    print("apicreds tests passed:", ok)
asyncio.run(main())
