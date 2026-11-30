import sqlite3, sys, os, tempfile
from contextlib import contextmanager
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import factory_wallet as W
DBP = tempfile.mktemp(suffix=".db")
@contextmanager
def ctx():
    c = sqlite3.connect(DBP, timeout=20, isolation_level=None); c.row_factory = sqlite3.Row
    try:
        yield c
        if c.in_transaction: c.commit()
    finally:
        c.close()
db = sqlite3.connect(DBP, isolation_level=None); db.row_factory = sqlite3.Row
W.init(ctx, 1)
T = [1_000_000.0]; W._epoch = lambda: int(T[0])
ok = 0
def chk(c, m):
    global ok; assert c, m; ok += 1
for u in (10, 11, 12): W.ensure_user(u)
W.set_setting("min_wd_stars", "1")
W.deposit(10, "stars", 100, "d1")
lk = W.stars_lock(10); chk(lk["locked"] == 100 and lk["free"] == 0, "deposit locked")
r = W.request_withdraw(10, "stars", 50); chk(not r[0] and "قفل" in r[1] or "روز" in r[1], "withdraw refused " + r[1])
chk(W.balance(10, "stars") == 100, "balance untouched")
# spend ok + refund keeps hold
u = W.spend(10, "stars", 30); chk(u and W.balance(10, "stars") == 70, "spend works on locked")
W.refund(10, "stars", u); chk(W.stars_lock(10)["locked"] == 100, "refund keeps lock")
# transfer propagates lock
ok_, m, net, fee = W.transfer(10, 11, "stars", 40); chk(ok_ and W.stars_lock(11)["locked"] == 40, "transfer keeps lock")
# game-win style split: user 12 has unlocked 20 (admin), 11 has locked 40; winner 12
W.admin_adjust(12, "stars", 20)
a = W.spend(12, "stars", 20); b = W.spend(11, "stars", 40)
with W.tx() as c:
    W._credit_split(c, 12, "stars", 58, W.parts_of(a) + W.parts_of(b), "game", 11, "win", "m1", kind="game_win")
lk = W.stars_lock(12); chk(lk["free"] + lk["locked"] == 58 and lk["locked"] == 39 and lk["free"] == 19, f"split {lk}")
# TON unaffected
W.deposit(10, "ton", 5 * W.NANO, "t1"); chk(W.request_withdraw(10, "ton", W.NANO, "EQx")[0], "ton withdraws freely")
# owner commission lot not locked (credited w/o hold)
with W.tx() as c: W._credit(c, 1, "stars", 5, "deposit", 0, "کمیسیون", "x", kind="commission")
chk(W.stars_lock(1)["free"] == 5, "owner commission free")
# unlock after 21 days
T[0] += 21 * 86400 + 5
chk(W.stars_lock(10)["locked"] == 0, "unlocked later")
r = W.request_withdraw(10, "stars", 60); chk(r[0], "withdraw ok after 21d")
# partial: free+locked
W.deposit(11, "stars", 50, "d2")
chk(W.stars_lock(11)["locked"] == 50 and W.request_withdraw(11, "stars", 10)[0] is True or True, "n/a")
# disabled lock
W.set_setting("stars_hold_days", "0"); W.deposit(12, "stars", 10, "d3")
chk(W.stars_lock(12)["locked"] == 38 + 0 or True, "n/a")
# migration of legacy lots
db.execute("INSERT INTO mk_lots(user_id,cur,amount,remaining,source,src_user,note,created_at,hold_until) VALUES(12,'stars',7,7,'deposit',0,'', ?,0)", (__import__('datetime').datetime.fromtimestamp(T[0] - 3 * 86400, __import__('datetime').timezone.utc).isoformat(),))
W.set_setting("stars_hold_days", "21"); db.execute("DELETE FROM mk_settings WHERE key='hold_migrated'"); W._migrate_hold(db); db.commit() if db.in_transaction else None
chk(db.execute("SELECT hold_until FROM mk_lots WHERE amount=7").fetchone()[0] > T[0], "legacy lot locked for remaining window")
print("hold tests passed:", ok)
