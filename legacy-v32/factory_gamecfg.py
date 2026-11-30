"""ویرایش واژه‌ها و دستورهای «ربات بازی» از داخل کارخانه (config.json داخل data همان ربات).
ربات بازی فایل را با تغییر زمان فایل خودش دوباره می‌خواند؛ بنابراین نیازی به ری‌استارت نیست.
منطق اعتبارسنجی عیناً با app/config.py ربات بازی یکی است."""
import json
import os
import re
from pathlib import Path

# (کلید، پیش‌فرض، برچسب)
COMMANDS = [
    ("daily", "روزانه", "پاداش روزانه"), ("me", "من", "پروفایل"), ("top", "برترین‌ها", "برترین بازیکنان"),
    ("groups", "گروه‌ها", "رقابت گروه‌ها"), ("flip", "شیرخط", "شیر یا خط"), ("duel", "دوئل", "دوئل"),
    ("race", "مسابقه", "مسابقهٔ سریع"), ("gift", "هدیه", "هدیهٔ گروهی"), ("challenge", "چالش", "چالش چت"),
    ("panel", "تنظیمات", "تنظیمات گروه"), ("help", "راهنما", "راهنما"),
]
CMD_KEYS = {k for k, _d, _l in COMMANDS}
FIELDS = [("bot_title", "عنوان ربات", 40), ("currency_name", "نام ارز", 20), ("currency_emoji", "نماد ارز", 8)]
WORD_RE = re.compile(r"^[\u0600-\u06FF\u200cA-Za-z0-9_ ]{1,20}$")


def norm(s):
    return (s or "").replace("ي", "ی").replace("ك", "ک").replace("‌", " ").replace("_", " ").strip().lower()


def default_config():
    return {"bot_title": "بازی کوچولو", "currency_name": "کریستال", "currency_emoji": "🔮",
            "commands": {k: d for k, d, _l in COMMANDS}}


def config_path(bot_path) -> Path:
    return Path(bot_path) / "data" / "config.json"


def load(bot_path) -> dict:
    cfg = default_config()
    try:
        raw = json.loads(config_path(bot_path).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return cfg
    if isinstance(raw, dict):
        for k, _l, hi in FIELDS:
            v = str(raw.get(k, "")).strip()
            if v and len(v) <= hi and "<" not in v and ">" not in v:
                cfg[k] = v
        if isinstance(raw.get("commands"), dict):
            for k, w in raw["commands"].items():
                if k in CMD_KEYS and WORD_RE.match(str(w).strip()) and not str(w).strip().startswith("/"):
                    cfg["commands"][k] = str(w).strip()
    return cfg


def items(cfg):
    """فهرست قابل‌ویرایش: [(شناسه، برچسب، مقدار)] — شناسه برای callback کوتاه است."""
    out = [(f"f{i}", lab, cfg[k]) for i, (k, lab, _hi) in enumerate(FIELDS)]
    out += [(f"c{i}", "دستور «" + lab + "»", cfg["commands"][k]) for i, (k, _d, lab) in enumerate(COMMANDS)]
    return out


def set_item(cfg, item_id: str, value: str):
    """مقدار جدید را اعمال می‌کند؛ در خطا ValueError با پیام فارسی."""
    value = (value or "").strip()
    cfg = json.loads(json.dumps(cfg))
    kind, idx = item_id[0], int(item_id[1:])
    if kind == "f":
        key, lab, hi = FIELDS[idx]
        if not value or len(value) > hi or "<" in value or ">" in value:
            raise ValueError(f"«{lab}» باید ۱ تا {hi} نویسه باشد و شامل < یا > نباشد.")
        cfg[key] = value
        return cfg
    key, _d, lab = COMMANDS[idx]
    if not WORD_RE.match(value) or value.startswith("/"):
        raise ValueError("فقط حروف فارسی/انگلیسی، عدد و فاصله؛ حداکثر ۲۰ نویسه؛ بدون «/» در ابتدا.")
    nv = norm(value)
    for k2, w2 in cfg["commands"].items():
        if k2 != key and norm(w2) == nv:
            raise ValueError(f"کلمهٔ «{value}» قبلاً برای دستور دیگری استفاده شده است.")
    cfg["commands"][key] = value
    return cfg


def save(bot_path, cfg) -> None:
    p = config_path(bot_path)
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_suffix(".tmp")
    tmp.write_text(json.dumps(cfg, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp, p)
