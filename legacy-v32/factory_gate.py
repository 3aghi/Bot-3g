"""شرط ورود به بخش «سرگرمی» (v30): عضویت اجباری در کانال‌ها + داشتن تگ در نام.

مالک در تب «سرگرمی» پنل مدیریت تعیین می‌کند:
• کانال‌ها (هر خط: @username یا آیدی عددی -100…؛ اختیاری: لینک دعوت بعد از آن).  ربات مادر باید در آن‌ها ادمین باشد.
• تگ (مثلاً @mr3gi): کاربر باید آن را در نام یا نام‌خانوادگی اکانت تلگرامش بگذارد.
اگر هر دو خالی باشند شرطی نیست. نتیجه برای ۴۵ ثانیه کش می‌شود (ناموفق ۶ ثانیه) تا ربات تلگرام زیر فشار نرود.
خطای API تلگرام (مثلاً ربات ادمین کانال نیست) باعث قفل‌شدن کاربران نمی‌شود: آن کانال نادیده گرفته می‌شود و مالک در پنل هشدار می‌بیند.
"""
from __future__ import annotations

import logging
import re
import time

log = logging.getLogger("gate")
OK_TTL, BAD_TTL = 45.0, 6.0


def parse_channels(raw: str):
    out = []
    for line in re.split(r"[\n,;]+", raw or ""):
        parts = line.strip().split()
        if not parts:
            continue
        ref = parts[0].replace("https://t.me/", "@").replace("http://t.me/", "@").replace("t.me/", "@").rstrip("/")
        if not (ref.startswith("@") or ref.lstrip("-").isdigit()):
            continue
        url = next((p for p in parts[1:] if p.startswith("http")), "")
        if not url and ref.startswith("@"):
            url = "https://t.me/" + ref[1:]
        out.append({"ref": ref, "url": url})
    return out[:6]


class Gate:
    def __init__(self, CTX, clock=time.time):
        self.CTX, self.clock = CTX, clock
        self.cache: dict = {}
        self.errors: dict = {}

    def _setting(self, k, d=""):
        try:
            return self.CTX.W.setting(k, d) or ""
        except Exception:
            return d

    def conf(self):
        return {"channels": parse_channels(self._setting("fun_gate_channels")), "tag": self._setting("fun_gate_tag").strip()}

    def active(self):
        c = self.conf()
        return bool(c["channels"] or c["tag"])

    @staticmethod
    def tag_ok(tag, u):
        if not tag:
            return True
        name = ((u or {}).get("first_name") or "") + " " + ((u or {}).get("last_name") or "")
        return tag.lower() in name.lower()

    async def check(self, uid, u, force=False):
        """→ dict(ok, tag, tag_ok, channels=[{ref,url,joined}]). ok=True وقتی همهٔ شرط‌ها برقرار است."""
        c = self.conf()
        try:
            if uid == self.CTX.W._DB.get("owner"):
                return {"ok": True, "tag": "", "tag_ok": True, "channels": []}
        except Exception:
            pass
        if not c["channels"] and not c["tag"]:
            return {"ok": True, "tag": "", "tag_ok": True, "channels": []}
        now = self.clock()
        key = (uid, self._setting("fun_gate_channels"), c["tag"], (u or {}).get("first_name"), (u or {}).get("last_name"))
        hit = self.cache.get(key)
        if hit and not force and now - hit[0] < (OK_TTL if hit[1]["ok"] else BAD_TTL):
            return hit[1]
        chans = []
        for ch in c["channels"]:
            joined = True
            try:
                ref = int(ch["ref"]) if ch["ref"].lstrip("-").isdigit() else ch["ref"]
                mem = await self.CTX.bot.get_chat_member(ref, uid)
                st = getattr(mem, "status", "")
                st = getattr(st, "value", st)
                joined = st in ("creator", "administrator", "member") or (st == "restricted" and bool(getattr(mem, "is_member", False)))
                self.errors.pop(ch["ref"], None)
            except Exception as e:                      # ربات ادمین نیست / کانال اشتباه است ← کاربر را قفل نکن
                joined = True
                self.errors[ch["ref"]] = type(e).__name__
                log.warning("gate: cannot check %s: %s", ch["ref"], type(e).__name__)
            chans.append({"ref": ch["ref"], "url": ch["url"], "joined": joined})
        tag_ok = self.tag_ok(c["tag"], u)
        if not tag_ok:                                  # initDataِ مینی‌اپ تا باز شدن دوباره قدیمی می‌ماند؛ نام تازه را از تلگرام بپرس
            try:
                ch = await self.CTX.bot.get_chat(uid)
                tag_ok = self.tag_ok(c["tag"], {"first_name": getattr(ch, "first_name", "") or "", "last_name": getattr(ch, "last_name", "") or ""})
            except Exception:
                pass
        res = {"ok": tag_ok and all(x["joined"] for x in chans), "tag": c["tag"], "tag_ok": tag_ok, "channels": chans}
        if len(self.cache) > 4000:
            self.cache.clear()
        self.cache[key] = (now, res)
        return res

    def admin_state(self):
        return {"channels": self._setting("fun_gate_channels"), "tag": self._setting("fun_gate_tag"), "errors": dict(self.errors)}

    def admin_set(self, d):
        if "channels" in d:
            raw = str(d.get("channels") or "").strip()
            if len(raw) > 600:
                raise ValueError("متن کانال‌ها خیلی بلند است.")
            self.CTX.W.set_setting("fun_gate_channels", raw)
        if "tag" in d:
            tag = str(d.get("tag") or "").strip()
            if len(tag) > 40 or "\n" in tag:
                raise ValueError("تگ نامعتبر است.")
            self.CTX.W.set_setting("fun_gate_tag", tag)
        self.cache.clear()


_inst: dict = {}


def get(CTX):
    g = _inst.get(id(CTX))
    if g is None:
        g = _inst[id(CTX)] = Gate(CTX)
    return g


def blocked_text(g):
    parts = []
    if g.get("channels") and not all(x["joined"] for x in g["channels"]):
        parts.append("عضو کانال‌های اجباری شو")
    if g.get("tag") and not g.get("tag_ok"):
        parts.append(f"تگ {g['tag']} را در نام اکانتت بگذار")
    return "برای ورود به سرگرمی: " + " و ".join(parts) + "." if parts else ""
