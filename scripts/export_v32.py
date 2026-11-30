#!/usr/bin/env python3
"""خروجی گرفتن از دیتابیس کیف پول v32 (SQLite) برای واردکردن در نسخهٔ Serverless.
استفاده:  python3 scripts/export_v32.py /مسیر/factory.db  v32_wallet_export.json
فقط جدول‌های mk_* خوانده می‌شود؛ دیتابیس اصلی دست نمی‌خورد (فقط‌خواندنی باز می‌شود)."""
import json, sqlite3, sys
TABLES = ["mk_settings", "mk_users", "mk_lots", "mk_tx", "mk_deposits", "mk_coupons", "mk_coupon_uses", "mk_unmatched", "mk_withdrawals"]
if len(sys.argv) != 3:
    sys.exit(__doc__)
c = sqlite3.connect(f"file:{sys.argv[1]}?mode=ro", uri=True); c.row_factory = sqlite3.Row
out = {"format": "saghi-v32-wallet-export", "tables": {}, "manifest": {}}
for t in TABLES:
    try:
        rows = [dict(r) for r in c.execute(f"SELECT * FROM {t}")]
    except sqlite3.OperationalError:
        rows = []
    if t == "mk_settings":
        rows = [r for r in rows if r["key"] != "hold_migrated"]
    out["tables"][t] = rows
    out["manifest"][t] = len(rows)
out["manifest"]["sum_remaining"] = {cur: int(c.execute("SELECT COALESCE(SUM(remaining),0) FROM mk_lots WHERE cur=?", (cur,)).fetchone()[0]) for cur in ("ton", "stars")}
json.dump(out, open(sys.argv[2], "w", encoding="utf8"), ensure_ascii=False)
print("تعداد ردیف‌ها:", {k: v for k, v in out["manifest"].items()})
