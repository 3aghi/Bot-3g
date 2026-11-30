"""اجرای سناریو روی factory_wallet.py اصلی نسخهٔ ۳۲ و چاپ خروجی JSON."""
import json, os, sqlite3, sys, time
_BASE=1_800_000_000.0
_OFF=[0.0]
_real=time.time
time.time=lambda: _BASE+_OFF[0]
from contextlib import contextmanager
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "legacy-v32"))
import factory_wallet as W
OWNER = 7535343420
path = sys.argv[2]
if os.path.exists(path): os.remove(path)
@contextmanager
def db():
    c = sqlite3.connect(path, timeout=30); c.row_factory = sqlite3.Row
    try:
        c.execute("PRAGMA journal_mode=WAL"); yield c; c.commit()
    finally: c.close()
W.init(db, OWNER)
ops = json.load(open(sys.argv[1], encoding="utf8"))
res = []
def norm(x):
    if isinstance(x, tuple): return [norm(i) for i in x]
    if isinstance(x, list): return [norm(i) for i in x]
    if isinstance(x, dict): return {k: (days_left(v) if k == "hold" else norm(v)) for k, v in x.items()}
    return x
def days_left(h):
    return round((h - time.time()) / 86400) if h else 0
for i, o in enumerate(ops):
    k = o["op"]
    try:
        if k == "tick": _OFF[0] += o["days"] * 86400; r = None
        elif k == "to_units": r = W.to_units(o["cur"], o["x"])
        elif k == "fmt": r = [W.ton_str(o["u"]), W.human("ton", o["u"]), W.human("stars", o["u"]), W.fmt("ton", o["u"], False)]
        elif k == "norm_price":
            try: r = W.norm_price(o["cur"], o["x"])
            except ValueError as e: r = "ERR:" + str(e)
        elif k == "setting_set": W.set_setting(o["k"], o["v"]); r = None
        elif k == "ensure": r = W.ensure_user(o["uid"], o["ref"])
        elif k == "deposit": r = W.deposit(o["uid"], o["cur"], o["amt"], o["ref"])
        elif k == "transfer": r = W.transfer(o["frm"], o["to"], o["cur"], o["amt"])
        elif k == "spend": r = W.spend(o["uid"], o["cur"], o["amt"], "n", "r")
        elif k == "refund":
            used = res[o["spend_idx"]]
            r = W.refund(o["uid"], ops[o["spend_idx"]]["cur"], used) if used else "skip"
        elif k == "adjust": r = W.admin_adjust(o["uid"], o["cur"], o["delta"], o["by"])
        elif k == "withdraw": r = W.request_withdraw(o["uid"], o["cur"], o["amt"], o["addr"])
        elif k == "decide":
            p = W.pending_withdrawals()
            if not p: r = "none"
            else:
                d = W.decide_withdraw(p[o["nth"] % len(p)]["id"], o["approve"])
                r = d and {kk: vv for kk, vv in d.items() if kk not in ("created_at", "decided_at")}
        elif k == "ban": W.set_banned(o["uid"], o["v"]); r = None
        elif k == "coupon_save":
            try: r = W.coupon_save(o["code"], o["pct"], o["max_uses"], o["expires"], o["active"])
            except ValueError as e: r = "ERR:" + str(e)
        elif k == "coupon_use": r = W.coupon_use(o["code"], o["uid"])
        elif k == "coupon_release": W.coupon_release(o["code"], o["uid"]); r = None
        elif k == "coupon_check":
            try: r = W.coupon_check(o["code"], o["uid"])
            except ValueError as e: r = "ERR:" + str(e)
        elif k == "coupon_delete": W.coupon_delete(o["code"]); r = None
        elif k == "unmatched": r = W.unmatched(o["ref"], o["amt"], o["comment"])
        elif k == "set_tier_plans":
            try: W.set_tier_plans(o["kind"], o["tier"], o["items"]); r = "ok"
            except ValueError as e: r = "ERR:" + str(e)
        elif k == "plans":
            r = {"opts": W.plan_options(o["kind"], o["tier"]), "renew": W.plan_options(o["kind"], o["tier"], True),
                 "quote": W.quote(o["kind"], o["tier"], o["days"]), "days": W.plan_days_for(o["kind"]), "free": W.free_days(o["kind"])}
        elif k == "query":
            lk = W.stars_lock(o["uid"]); lk["next_unlock"] = days_left(lk["next_unlock"])
            r = {"bal": W.balances(o["uid"]), "lock": lk, "hdr": W.header(o["uid"]), "ref": W.referral_stats(o["uid"]), "hist": [{kk: vv for kk, vv in h.items() if kk not in ("created_at", "id")} for h in W.history(o["uid"], 5)]}
        else: raise SystemExit("unknown op " + k)
    except Exception as e:
        r = "EXC:" + type(e).__name__
    res.append(norm(r))
c = sqlite3.connect(path); c.row_factory = sqlite3.Row
def rows(q, drop=()):
    return [{k: (days_left(v) if k == "hold_until" else v) for k, v in dict(r).items() if k not in drop} for r in c.execute(q)]
dump = {
    "users": rows("SELECT user_id,ref_by,ton_wallet,banned FROM mk_users ORDER BY user_id"),
    "lots": rows("SELECT * FROM mk_lots ORDER BY id", ("created_at",)),
    "tx": rows("SELECT * FROM mk_tx ORDER BY id", ("created_at",)),
    "deposits": rows("SELECT ref_id,user_id,cur,amount,memo FROM mk_deposits ORDER BY ref_id"),
    "coupons": rows("SELECT code,pct,max_uses,used,expires_at,active FROM mk_coupons ORDER BY code"),
    "coupon_uses": rows("SELECT code,user_id FROM mk_coupon_uses ORDER BY code,user_id"),
    "unmatched": rows("SELECT ref_id,amount,comment FROM mk_unmatched ORDER BY ref_id"),
    "withdrawals": [{**w, "trace": [{**t_, "hold": days_left(t_["hold"])} for t_ in json.loads(w["trace"])]} for w in rows("SELECT * FROM mk_withdrawals ORDER BY id", ("created_at", "decided_at"))],
    "settings": [r for r in rows("SELECT key,value FROM mk_settings WHERE key NOT IN ('hold_migrated') ORDER BY key") if W.DEFAULTS.get(r["key"]) != r["value"]]
}
for _r in dump["settings"]:
    if _r["key"].startswith("tpl:"): _r["value"] = json.loads(_r["value"])
dump["totals"] = W.totals()
print(json.dumps({"results": res, "dump": dump}, ensure_ascii=False, sort_keys=True))
