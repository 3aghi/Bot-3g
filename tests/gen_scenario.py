"""تولید سناریوی تصادفی ولی ثابت (seed) برای آزمون هم‌ارزی کیف پول پایتون/JS."""
import json, random, sys
R = random.Random(int(sys.argv[1]) if len(sys.argv) > 1 else 7)
N = int(sys.argv[2]) if len(sys.argv) > 2 else 600
OWNER = 7535343420
U = [OWNER, 101, 102, 103, 104, 105, 106]
ops = []
def add(**k): ops.append(k)
# ثابت‌ها / ورودی‌های حدی تبدیل واحد
for cur, x in [("ton","1"),("ton","0.1"),("ton","1,5"),("ton"," 2.000000001 "),("ton","0.0000000005"),("ton","0.0000000015"),("ton","-1"),("ton","abc"),("ton","1e3"),
               ("ton","۱٫۵"),("ton",""),("ton","nan"),("ton","inf"),("stars","5"),("stars","5.0"),("stars","5.5"),("stars","-3"),("stars","۱۲"),("stars","1e2"),("ton","0.0625"),("ton","0.1875")]:
    add(op="to_units", cur=cur, x=x)
for u in [0, 1, 62500000, 187500000, 1500000, 2500000, 1999999999, 123456789012]:
    add(op="fmt", u=u)
for cur, x in [("ton","1.5"),("ton","0.000000001"),("ton","1000000"),("ton","1000001"),("stars","7"),("stars","100000001"),("stars","1.5"),("ton",""),("ton","x")]:
    add(op="norm_price", cur=cur, x=x)
add(op="setting_set", k="ref_pct", v="10")
for i, u in enumerate(U):
    add(op="ensure", uid=u, ref=(U[1] if i > 1 else None))
add(op="ensure", uid=999, ref=101)          # کاربر تازه با دعوت‌کننده
add(op="ensure", uid=101, ref=102)          # تکراری؛ نباید رفرر عوض شود
add(op="ensure", uid=555, ref=555)          # خودش را دعوت کند
add(op="ensure", uid=556, ref=424242)       # دعوت‌کنندهٔ ناموجود
cp = []
for i in range(N):
    r = R.random()
    cur = R.choice(["ton", "stars"])
    def amt(c=None):
        c = c or cur
        return R.choice([1, 2, 5, 10, 50, 100, 777, 1000]) if c == "stars" else R.choice([10**8, 5*10**8, 10**9, 2*10**9, 15*10**8, 123456789, 10**10])
    if r < 0.18:
        add(op="deposit", uid=R.choice(U), cur=cur, amt=amt(), ref=f"d{R.randint(1, int(N*0.18))}")
    elif r < 0.32:
        a, b = R.sample(U, 2)
        add(op="transfer", frm=a, to=b, cur=cur, amt=amt())
    elif r < 0.40:
        add(op="spend", uid=R.choice(U), cur=cur, amt=amt())
    elif r < 0.44:
        sp = [j for j, o in enumerate(ops) if o["op"] == "spend"]
        if sp: add(op="refund", uid=ops[R.choice(sp)]["uid"], spend_idx=R.choice(sp))
    elif r < 0.50:
        add(op="adjust", uid=R.choice(U), cur=cur, delta=R.choice([-1, 1]) * amt(), by=OWNER)
    elif r < 0.60:
        add(op="withdraw", uid=R.choice(U), cur=cur, amt=amt(), addr=R.choice(["", "UQaddr1"]))
    elif r < 0.66:
        add(op="decide", nth=R.randint(0, 5), approve=R.random() < 0.5)
    elif r < 0.70:
        k = R.choice(["ref_pct", "xf_fee_ton", "xf_fee_stars", "wd_fee_ton", "wd_fee_stars", "min_wd_ton", "min_wd_stars", "min_xf_ton", "min_xf_stars", "stars_hold_days"])
        v = {"ref_pct": ["0", "5", "10", "33.3"], "xf_fee_ton": ["0", "2", "7.5"], "xf_fee_stars": ["0", "3", "10"], "wd_fee_ton": ["0", "1", "5"],
             "wd_fee_stars": ["0", "2"], "min_wd_ton": ["0", "0.5", "1"], "min_wd_stars": ["0", "10", "50"], "min_xf_ton": ["0", "0.1"], "min_xf_stars": ["0", "1", "5"],
             "stars_hold_days": ["0", "5", "21"]}[k]
        add(op="setting_set", k=k, v=R.choice(v))
    elif r < 0.74:
        add(op="ban", uid=R.choice(U[1:]), v=R.random() < 0.5)
    elif r < 0.80:
        code = R.choice(["OFF10", "VIP50", "FREE100", "bad code!", "XY"])
        add(op="coupon_save", code=code, pct=R.choice([10, 50, 100, 0, 101]), max_uses=R.choice([0, 1, 2]), expires=R.choice(["", "2000-01-01T00:00:00+00:00", "2999-01-01T00:00:00+00:00"]), active=R.random() < 0.9)
    elif r < 0.86:
        add(op="coupon_use", code=R.choice(["OFF10", "VIP50", "FREE100"]), uid=R.choice(U))
    elif r < 0.88:
        add(op="coupon_release", code=R.choice(["OFF10", "VIP50", "FREE100"]), uid=R.choice(U))
    elif r < 0.90:
        add(op="coupon_check", code=R.choice(["OFF10", "vip50", "FREE100", "nope"]), uid=R.choice(U))
    elif r < 0.92:
        add(op="coupon_delete", code=R.choice(["OFF10", "VIP50"]))
    elif r < 0.94:
        add(op="unmatched", ref=f"u{R.randint(1,20)}", amt=R.randint(1, 10**9), comment="x" * R.randint(0, 100))
    elif r < 0.96:
        k = R.choice(["selfbot", "member13", "uploader", "gamebot", "saghipool", "anonbot"])
        t = R.choice(["normal", "silver", "pro"])
        items = [{"days": R.choice([1, 7, 30, 90, "x", 4000, 0]), "ton": R.choice(["", "1.5", "0", "0.25"]), "stars": R.choice(["", "50", "0", "5.5"])} for _ in range(R.randint(0, 3))]
        add(op="set_tier_plans", kind=k, tier=t, items=items)
    elif r < 0.975:
        add(op="tick", days=R.choice([1, 3, 6, 10, 22]))
    elif r < 0.98:
        k = R.choice(["selfbot", "member13", "uploader", "gamebot", "saghipool"])
        t = R.choice(["normal", "silver", "pro"])
        for kk in ("plan:7:ton", "plan:30:stars", f"pro:{k}:ton", f"pro:{k}_s:stars", f"build:{k}:ton", f"plan:{k}:30:ton"):
            if R.random() < 0.3: add(op="setting_set", k=kk, v=R.choice(["0", "1", "2.5", "100", "20"]))
        add(op="plans", kind=k, tier=t, days=R.choice([0, 7, 30, 90]))
    else:
        add(op="query", uid=R.choice(U))
add(op="query", uid=OWNER)
json.dump(ops, sys.stdout, ensure_ascii=False)
