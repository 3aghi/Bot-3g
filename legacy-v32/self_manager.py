import asyncio, os, secrets, sqlite3, time
from pyrogram import Client
from pyrogram.errors import (SessionPasswordNeeded, PhoneCodeInvalid, PhoneCodeExpired, PasswordHashInvalid,
                             PhoneNumberInvalid)
import self_db as db
from self_utils import lite_client_kwargs
from self_db import log_error, log_activity
from self_engine import Engine


# وضعیت رنگیِ اکانت‌ها (فقط از روی اشتراک و سشن حساب می‌شود، نه از روی «موتور روشن است یا نه»):
#   🟢 اشتراک دارد · 🔵 اشتراک ندارد/منقضی (آماده‌به‌کار برای ری‌اکشن) · 🔴 سشن ندارد یا خراب است · ⛔ مسدود
ICON = {"green": "🟢", "blue": "🔵", "red": "🔴", "blocked": "⛔"}
DEAD_ERRORS = ("AuthKeyUnregistered", "SessionRevoked", "SessionExpired", "AuthKeyInvalid", "UserDeactivated", "UserDeactivatedBan",
               "AuthKeyDuplicated", "سشن نامعتبر")
BAD_SESSION_HOURS = 0.5          # سشنِ «باطل» نهایتاً نیم‌ساعت از چرخه بیرون می‌ماند (قبلاً ۶ ساعت؛ هر خطای گذرا اکانت را ساعت‌ها قرمز می‌کرد)


def free_mem_mb():
    """رم آزاد (MB) از cgroup یا /proc/meminfo؛ نامعلوم = None."""
    def rd(path):
        try:
            v = open(path).read().strip()
            return None if v == "max" else int(v)
        except Exception:
            return None
    lim = rd("/sys/fs/cgroup/memory.max") or rd("/sys/fs/cgroup/memory/memory.limit_in_bytes")
    cur = rd("/sys/fs/cgroup/memory.current") or rd("/sys/fs/cgroup/memory/memory.usage_in_bytes")
    if lim and cur is not None and lim < (1 << 50):
        return max(0, (lim - cur) // 1048576)
    try:
        for ln in open("/proc/meminfo"):
            if ln.startswith("MemAvailable:"):
                return int(ln.split()[1]) // 1024
    except Exception:
        pass
    return None


class Manager:
    def __init__(self, api_id, api_hash, bot, owner_id):
        self.api_id, self.api_hash, self.bot, self.owner_id = api_id, api_hash, bot, owner_id
        self.bot_username = ""
        self.engines = {}
        self.logins = {}     # aid -> {"client","phone","hash"}
        self.drafts = {}     # inline wizard drafts
        self.locks = {}
        self.rx_bad = {}     # aid -> زمان تا وقتی سشن خراب/لاگ‌اوت‌شده از چرخهٔ ری‌اکشن بیرون است
        self.fails = {}      # aid -> تعداد شکست پشت‌سرهم در بالا آوردن
        self.retry_at = {}   # aid -> زمان بازتلاش بعدی
        self.lbl_retry = {}  # aid -> زمان بازتلاش برچسب پلن (FloodWait)
        self._sp = {}        # aid -> (زمان, علت خراب‌بودن سشن) کش کوتاه
        self.down_n = {}     # aid -> تعداد دورهای پشت‌سرهمِ قطع‌بودن اتصال (برای ریستارت خودکار)

    # ---------------- roles
    def is_owner(self, uid):
        return uid == self.owner_id

    def is_admin(self, uid):
        return uid == self.owner_id or uid in db.list_admins()

    def new_draft(self, data):
        did = secrets.token_hex(4)
        data["ts"] = time.time()
        self.drafts[did] = data
        for k in [k for k, v in self.drafts.items() if time.time() - v["ts"] > 3600]:
            self.drafts.pop(k, None)
        return did

    def _lock(self, aid):
        return self.locks.setdefault(aid, asyncio.Lock())

    # ---------------- lifecycle
    async def start_existing(self):
        """بعد از ری‌استارت: هر اکانتِ دارای سشنِ معتبر به حالت قبلی‌اش برمی‌گردد (روشن = کامل؛ خاموش/منقضی = آماده‌به‌کار).
        پشت‌سرهم و با فاصله بالا می‌آیند (جهش رم/اتصال نداریم)؛ خطای یک اکانت بقیه را متوقف نمی‌کند."""
        asyncio.create_task(self._boot_all())
        asyncio.create_task(self.expiry_loop())

    async def _boot_all(self):
        """همهٔ اکانت‌ها خودکار بالا می‌آیند (بدون دخالت مالک): اول اکانت‌های دارای اشتراک، بعد بقیه (آماده‌به‌کار).
        کم‌کم و با کنترل رم آزاد بالا می‌آیند تا جهش رم/OOM کل ربات را نکُشد (کشته‌شدنِ ربات = قرمز شدن همهٔ اکانت‌ها)."""
        for rnd in range(3):
            todo = [a for a in db.list_accounts() if a["id"] not in self.engines]
            todo.sort(key=lambda a: (0 if db.sub_info(a["id"])["active"] else 1, a["id"]))
            for a in todo:
                aid = a["id"]
                if aid in self.engines:
                    continue
                try:
                    if self._run_mode(aid)[0]:
                        await self._wait_headroom()
                        ok, err = await self.start_account(aid)
                        if not ok:
                            self._fail(aid)
                            if rnd == 2:
                                log_error("startup", err, aid)
                except Exception as e:
                    log_error("startup", e, aid)
                await asyncio.sleep(0.3)
            if not any(self._run_mode(a["id"])[0] and a["id"] not in self.engines for a in db.list_accounts()):
                break
            await asyncio.sleep(20)
            for a in db.list_accounts():                  # دورهٔ بعد بدون انتظار backoff
                self.retry_at.pop(a["id"], None)

    async def _wait_headroom(self, need_mb=90, max_wait=40):
        """پیش از بالا آوردن هر اکانت، تا ۴۰ ثانیه صبر می‌کند که رم آزاد کافی باشد (نامعلوم = بدون انتظار)."""
        t = 0
        while t < max_wait:
            free = free_mem_mb()
            if free is None or free >= need_mb:
                return
            await asyncio.sleep(2)
            t += 2

    # شمارندهٔ شکست برای بازتلاش با فاصلهٔ فزاینده (مثلاً وقتی پردازش قبلی هنوز سشن را نگه داشته: AuthKeyDuplicated)
    def _fail(self, aid):
        n = self.fails.get(aid, 0) + 1
        self.fails[aid] = n
        self.retry_at[aid] = time.time() + min(120, 15 * (2 ** min(n, 3)))

    def has_session(self, aid):
        a = db.get_account(aid)
        return bool(a) and os.path.exists(os.path.join("sessions", a["session_name"] + ".session"))

    def session_problem(self, aid):
        """نسخهٔ کش‌دار (۶ ثانیه) تا منوها با صدها اکانت کند نشوند؛ بعد از حذف/ورود/قطع سشن کش پاک می‌شود."""
        now = time.time()
        hit = self._sp.get(aid)
        if hit and now - hit[0] < 6:
            return hit[1]
        val = self._session_problem(aid)
        self._sp[aid] = (now, val)
        return val

    def _session_problem(self, aid):
        """علت خراب‌بودن فایل سشن (رشته) یا None اگر سالم به‌نظر می‌رسد. فقط خواندن؛ چیزی تغییر نمی‌کند.
        «بدون سشن» = فایل نیست · «سشن خالی» = ۰ بایت · «سشن خراب» = SQLite معتبر نیست · «ورود ناتمام» = auth_key ندارد."""
        a = db.get_account(aid)
        if not a:
            return "اکانت پیدا نشد"
        path = os.path.join("sessions", a["session_name"] + ".session")
        if not os.path.exists(path):
            return "بدون سشن"
        try:
            if os.path.getsize(path) == 0:
                return "سشن خالی"
            with open(path, "rb") as f:
                if f.read(16)[:15] != b"SQLite format 3":
                    return "سشن خراب"
            con = sqlite3.connect(f"file:{path}?mode=ro", uri=True, timeout=2)
            try:
                try:
                    row = con.execute("SELECT auth_key, user_id FROM sessions LIMIT 1").fetchone()
                except sqlite3.OperationalError:
                    try:
                        row = con.execute("SELECT auth_key, 1 FROM sessions LIMIT 1").fetchone()
                    except sqlite3.OperationalError:
                        return None                     # ساختار ناشناخته (نسخهٔ دیگر کتابخانه) ← خراب حساب نمی‌کنیم
                if not row or not row[0] or not row[1]:
                    return "ورود ناتمام"                # احراز هویت کامل نشده؛ اگر بالا بیاید پایروگرام شمارهٔ تلفن می‌پرسد و گیر می‌کند
            finally:
                con.close()
        except sqlite3.DatabaseError:
            return "سشن خراب"
        except OSError:
            return None
        return None

    def is_dead_error(self, text):
        return any(k in (text or "") for k in DEAD_ERRORS)

    def junk_reason(self, aid):
        """«نخاله»: اکانتی که سشن ندارد، سشنش خراب/باطل است یا ثبتش ناقص مانده. (اکانتِ درحال ورود هرگز نخاله نیست.)"""
        if aid in self.logins:
            return None
        a = db.get_account(aid)
        if not a:
            return None
        why = self.session_problem(aid)
        if why:
            return why
        if aid not in self.engines and self.is_dead_error(a.get("last_error")) and not a.get("connected"):
            return "سشن باطل/لاگ‌اوت"
        return None

    def state_of(self, aid, a=None):
        """green | blue | red | blocked — منبع واحدِ رنگ در همهٔ پنل‌ها."""
        a = a or db.get_account(aid)
        if not a:
            return "red"
        if a["blocked"]:
            return "blocked"
        if aid not in self.logins and self.junk_reason(aid):
            return "red"
        return "green" if db.sub_info(aid)["active"] else "blue"

    def icon_of(self, aid, a=None):
        return ICON[self.state_of(aid, a)]

    def counts(self):
        """{'green','blue','red','blocked','up'} برای سرتیتر پنل‌ها."""
        c = {"green": 0, "blue": 0, "red": 0, "blocked": 0}
        for a in db.list_accounts():
            c[self.state_of(a["id"], a)] += 1
        c["up"] = len(self.engines)
        return c

    async def power_on_all(self, progress=None, concurrency=3):
        """روشن‌کردن همهٔ اکانت‌های دارای سشنِ سالم (دارای اشتراک ← سلف کامل 🟢 ؛ منقضی ← آماده‌به‌کار 🔵).
        → (روشن شد, [(شماره, علت)], خلاصهٔ علت‌ها {علت: تعداد})"""
        todo = [a for a in db.list_accounts() if not a["blocked"] and a["id"] not in self.logins and not self.junk_reason(a["id"])]
        todo.sort(key=lambda a: (0 if db.sub_info(a["id"])["active"] else 1, a["id"]))
        up, bad, done = 0, [], 0
        sem = asyncio.Semaphore(max(1, concurrency))

        async def one(a):
            nonlocal up, done
            aid = a["id"]
            async with sem:
                self.rx_bad.pop(aid, None); self.fails.pop(aid, None); self.retry_at.pop(aid, None)
                try:
                    await self._wait_headroom()
                    db.update_account(aid, enabled=1)
                    ok, err = await self.start_account(aid)      # اگر موتور با حالت درست نمی‌خواند (آماده‌به‌کار ← کامل) خودش بازسازی می‌شود
                except Exception as e:
                    ok, err = False, str(e)[:120]
                    log_error("all_on", e, aid)
                if ok:
                    up += 1
                else:
                    bad.append((a["phone"], err))
                done += 1
                if progress and (done % 5 == 0 or done == len(todo)):
                    try:
                        await progress(done, len(todo), up)
                    except Exception:
                        pass
                await asyncio.sleep(0.2)

        await asyncio.gather(*[one(a) for a in todo])
        why = {}
        for _, e in bad:
            k = (e or "نامشخص").split(":")[0][:40]
            why[k] = why.get(k, 0) + 1
        return up, bad, why

    def junk_list(self):
        """[(account, علت)] همهٔ نخاله‌ها."""
        out = []
        for a in db.list_accounts():
            r = self.junk_reason(a["id"])
            if r:
                out.append((a, r))
        return out

    async def purge_junk(self):
        """حذف کامل همهٔ نخاله‌ها (ردیف دیتابیس + فایل سشن + تنظیمات). → [(شماره, علت)] حذف‌شده‌ها"""
        gone = []
        for a, r in self.junk_list():
            try:
                await self.remove_account(a["id"])
                gone.append((a["phone"], r))
            except Exception as e:
                log_error("purge_junk", e, a["id"])
        return gone

    async def set_power(self, aid, on):
        """سوئیچ روشن/خاموش سلف. وضعیت در دیتابیس ذخیره می‌شود (بعد از ری‌استارت همان می‌ماند) و روی تاریخ انقضا اثری ندارد
        (اشتراک فقط با تاریخ واقعی انقضا حساب می‌شود). خاموش = سلف بسته، ولی اکانت برای ری‌اکشن در حالت آماده‌به‌کار می‌ماند."""
        db.update_account(aid, enabled=1 if on else 0)
        self.fails.pop(aid, None)
        self.retry_at.pop(aid, None)
        await self.stop_account(aid, "on" if on else "off")
        return await self.start_account(aid)

    def _can_run(self, aid):
        a = db.get_account(aid)
        if not a: return False, "حساب پیدا نشد"
        if a["blocked"]: return False, "حساب مسدود است"
        if not a["enabled"]: return False, "حساب خاموش است"
        if not db.sub_info(aid)["active"]: return False, "اشتراک منقضی است"
        return True, ""

    def mark_bad_session(self, aid, why):
        """سشن خراب/لاگ‌اوت‌شده: ثبت می‌شود و ۶ ساعت از چرخه خارج می‌ماند (حلقه گیر نمی‌کند)."""
        self.rx_bad[aid] = time.time() + BAD_SESSION_HOURS * 3600
        db.update_account(aid, connected=0, last_error=f"سشن نامعتبر: {why}")
        db.log_error("bad_session", why, aid)
        asyncio.get_running_loop().create_task(self.stop_account(aid, "bad_session"))

    def _run_mode(self, aid):
        """(مجاز؟, دلیل, آماده‌به‌کار؟)
        • روشن + اشتراک فعال → سلف کامل.
        • خاموش یا منقضی (ولی سشن معتبر و مسدود نشده) → «آماده‌به‌کار»: فقط ری‌اکشن (مالک/ممبرگیر حرفه‌ای) و دستور «سلف آن».
          با سوئیچ مالک «ری‌اکشن با اکانت‌های خاموش/منقضی» قابل غیرفعال‌کردن است."""
        ok, why = self._can_run(aid)
        if ok:
            return True, "", False
        a = db.get_account(aid)
        if a and not a["blocked"] and db.rx_expired_enabled() and self.rx_bad.get(aid, 0) <= time.time() and self.has_session(aid):
            return True, "", True
        return False, why, False

    def _listen(self, aid):
        """آماده‌به‌کارِ «خاموشِ دارای اشتراک»: برای شنیدن دستور «سلف آن» آپدیت می‌گیرد؛ منقضی‌ها بی‌آپدیت (سبک‌تر) می‌مانند."""
        a = db.get_account(aid)
        return bool(a) and not a["enabled"] and db.sub_info(aid)["active"]

    async def start_account(self, aid):
        async with self._lock(aid):
            ok, why, ro = self._run_mode(aid)
            listen = bool(ro and self._listen(aid))
            cur = self.engines.get(aid)
            if cur is not None:
                cur_ro = getattr(cur, "reaction_only", False)
                if (cur_ro and not ro) or (not cur_ro and ro) or (cur_ro and ro and getattr(cur, "listen", False) != listen):
                    await self._stop_locked(aid, "mode_change")           # تمدید/خاموش‌شدن/تغییر حالت → با حالت درست دوباره بالا می‌آید
                else:
                    return True, ""
            if not ok:
                return False, why
            a = db.get_account(aid)
            client = None
            try:
                client = Client(a["session_name"], api_id=self.api_id, api_hash=self.api_hash, workdir="sessions",
                                no_updates=bool(ro and not listen), **lite_client_kwargs())
                await asyncio.wait_for(client.start(), 120)          # سشنِ گیرکرده قفل اکانت را برای همیشه نگه ندارد
                eng = Engine(self, aid, client)
                await eng.start(reaction_only=ro, listen=listen)
                self.engines[aid] = eng
                me = eng.me
                try:
                    db.update_account(aid, user_id=me.id, username=me.username, first_name=me.first_name,
                                      last_name=me.last_name, connected=1, last_error="",
                                      last_seen=db.now_iso())
                except sqlite3.IntegrityError:
                    # همین اکانتِ تلگرام قبلاً با شمارهٔ دیگری ثبت شده (user_id تکراری)؛ شروع نباید به‌خاطر آن شکست بخورد
                    db.update_account(aid, username=me.username, first_name=me.first_name, last_name=me.last_name,
                                      connected=1, last_error="user_id تکراری: این اکانت قبلاً با شمارهٔ دیگری ثبت شده", last_seen=db.now_iso())
                db.set_started(aid, True)
                self.fails.pop(aid, None)
                self.retry_at.pop(aid, None)
                log_activity("start" if not ro else "start_standby", f"@{me.username or me.id}", aid)
                return True, ""
            except Exception as e:
                half = self.engines.pop(aid, None)         # موتورِ نیمه‌کاره در فهرست نماند (قبلاً «سبز ولی مرده» می‌ماند)
                if half is not None:
                    try:
                        await half.stop()
                    except Exception:
                        pass
                if client is not None:
                    try:
                        await client.stop()                # اتصال نیمه‌باز نماند (رم/سشن قفل‌شده)
                    except Exception:
                        pass
                db.update_account(aid, connected=0, last_error=str(e)[:300])
                log_error("start_account", e, aid)
                self._fail(aid)
                if type(e).__name__ in DEAD_ERRORS:
                    self.rx_bad[aid] = time.time() + BAD_SESSION_HOURS * 3600
                    db.update_account(aid, last_error=f"{type(e).__name__}: {str(e)[:150]}")
                return False, f"{type(e).__name__}: {str(e)[:160]}"

    async def _stop_locked(self, aid, reason="stop"):
        eng = self.engines.pop(aid, None)
        if eng:
            try:
                await eng.stop()
                await eng.client.stop()
            except Exception as e:
                log_error("stop_account", e, aid)
            db.set_started(aid, False)
        db.update_account(aid, connected=0)
        log_activity(reason, "", aid)

    async def stop_account(self, aid, reason="stop"):
        async with self._lock(aid):
            await self._stop_locked(aid, reason)

    async def restart_account(self, aid):
        await self.stop_account(aid, "restart")
        return await self.start_account(aid)

    async def remove_account(self, aid):
        self._sp.pop(aid, None)
        a = db.get_account(aid)
        await self.stop_account(aid, "delete")
        if a:
            for ext in (".session", ".session-journal"):
                try:
                    os.remove(os.path.join("sessions", a["session_name"] + ext))
                except OSError:
                    pass
        db.delete_account(aid)

    async def expiry_loop(self):
        """هر ۲۵–۶۰ ثانیه: (۱) تطبیق حالت هر اکانت با اشتراک/ON-OFF (۲) بازتلاش اکانت‌هایی که باید بالا باشند ولی نیستند
        (۳) ریستارت خودکار اتصال‌های افتاده (۴) همگام‌سازی برچسب پلن. اگر چیزی تغییر نکرده باشد کاری نمی‌کند."""
        while True:
            miss = any(a["id"] not in self.engines and self._run_mode(a["id"])[0] for a in db.list_accounts())
            await asyncio.sleep(25 if miss else 60)
            try:
                await self.supervise_once()
            except asyncio.CancelledError:
                raise
            except Exception as e:
                log_error("supervise", e)

    async def supervise_once(self):
        for aid in list(self.engines):
            try:
                eng = self.engines.get(aid)
                if not eng:
                    continue
                if not getattr(eng.client, "is_connected", True):          # اتصال افتاده: دو دور پشت‌سرهم → ریستارت خودکار
                    self.down_n[aid] = self.down_n.get(aid, 0) + 1
                    if self.down_n[aid] >= 2:
                        self.down_n.pop(aid, None)
                        log_activity("auto_heal", "disconnected", aid)
                        await self.stop_account(aid, "auto_heal")
                        await self.start_account(aid)
                        continue
                else:
                    self.down_n.pop(aid, None)
                active = db.sub_info(aid)["active"]
                ro = getattr(eng, "reaction_only", False)
                if not active and not ro:
                    try:
                        await eng.client.send_message("me", "⏳ اشتراک سلف شما به پایان رسید و سلف غیرفعال شد." + (" (برای ری‌اکشن آماده می‌ماند)" if db.rx_expired_enabled() else ""))
                    except Exception:
                        pass
                    await self.stop_account(aid, "expired")
                    await self.start_account(aid)
                else:
                    ok, _, want_ro = self._run_mode(aid)
                    if not ok:
                        await self.stop_account(aid, "mode_off")          # مسدود شد / سشن حذف شد
                    elif want_ro != ro or (want_ro and getattr(eng, "listen", False) != self._listen(aid)):
                        await self.start_account(aid)
            except Exception as e:
                log_error("expiry", e, aid)
        # اکانت‌هایی که باید بالا باشند ولی نیستند (خطای گذرا، سشن هنوز در دست پردازش قبلی، سوئیچ تازه روشن‌شده…)
        started = 0
        for a in db.list_accounts():
            aid = a["id"]
            if aid in self.engines or started >= 8 or self.retry_at.get(aid, 0) > time.time():
                continue
            if self._run_mode(aid)[0]:
                started += 1
                try:
                    await self._wait_headroom()
                    ok, err = await self.start_account(aid)
                    if not ok:
                        log_error("retry_start", err, aid)
                except Exception as e:
                    log_error("retry_start", e, aid)
                await asyncio.sleep(0.4)
        try:
            await self.sync_labels()
        except Exception as e:
            log_error("plan_label", e)

    async def sync_labels(self):
        """برچسب پلن (نام خانوادگیِ دلخواه مالک) را روی اکانت‌های متصل اعمال/برمی‌دارد. فقط وقتی تفاوت هست به تلگرام می‌رود."""
        for aid, eng in list(self.engines.items()):
            if self.lbl_retry.get(aid, 0) > time.time():
                continue
            want = db.desired_plan_label(aid)
            st = db.label_state(aid)
            applied = st[1] if st else ""
            if want == applied:
                continue
            try:
                if want:
                    await eng.client.update_profile(last_name=want)
                    db.set_label_state(aid, "", want)
                else:
                    db.set_label_state(aid, "", "")          # برچسب قبلی روی اکانت می‌ماند؛ نام قبلی ذخیره/بازگردانی نمی‌شود
                log_activity("plan_label", want or "removed", aid)
            except Exception as e:
                if type(e).__name__ == "FloodWait":
                    self.lbl_retry[aid] = time.time() + min(int(getattr(e, "value", 60) or 60) + 5, 3600)
                else:
                    self.lbl_retry[aid] = time.time() + 600
                    log_error("plan_label", e, aid)

    # ---------------- login (phone -> code -> optional 2FA)
    async def begin_login(self, phone, added_by):
        phone = "+" + phone.strip().replace("+", "").replace(" ", "").replace("-", "")
        old = db.get_account_by_phone(phone)
        if old:
            await self.stop_account(old["id"], "relogin")
            aid, session = old["id"], old["session_name"]
        else:
            session = "account_" + phone.replace("+", "")
            aid = db.add_account(phone, session, added_by)
        client = Client(session, api_id=self.api_id, api_hash=self.api_hash, workdir="sessions", **lite_client_kwargs())
        await client.connect()
        try:
            sent = await client.send_code(phone)
        except Exception:
            await client.disconnect()
            if not old:
                db.delete_account(aid)
            raise
        self.logins[aid] = {"client": client, "phone": phone, "hash": sent.phone_code_hash, "added_by": added_by, "new": not old}
        return aid

    async def finish_login(self, aid, code=None, password=None):
        st = self.logins.get(aid)
        if not st:
            raise RuntimeError("نشست ورود منقضی شده؛ دوباره شماره را بفرست.")
        client = st["client"]
        if password is not None:
            await client.check_password(password)
        else:
            await client.sign_in(st["phone"], st["hash"], "".join(ch for ch in code if ch.isdigit()))
        me = await client.get_me()
        await client.disconnect()
        self.logins.pop(aid, None)
        self._sp.pop(aid, None)
        db.update_account(aid, user_id=me.id, username=me.username, first_name=me.first_name,
                          last_name=me.last_name, connected=0, last_error="")
        if st.get("added_by"):                    # کد ورود را کسی وارد کرد که صاحب واقعی شماره است؛ مالکیت اکانت با او
            db.update_account(aid, added_by=int(st["added_by"]))
        log_activity("login", f"@{me.username or me.id}", aid)
        return db.get_account(aid)

    async def abort_login(self, aid):
        """کد اشتباه/منقضی: هیچ‌چیز ثبت نمی‌شود. ورود ناتمامِ یک اکانت تازه کاملاً پاک می‌شود (ردیف دیتابیس + فایل سشن)."""
        st = self.logins.pop(aid, None)
        if not st:
            return
        try:
            await st["client"].disconnect()
        except Exception:
            pass
        if st.get("new"):
            a = db.get_account(aid)
            if a and not a.get("user_id"):
                for ext in (".session", ".session-journal"):
                    try:
                        os.remove(os.path.join("sessions", a["session_name"] + ext))
                    except OSError:
                        pass
                db.delete_account(aid)

    async def cancel_login(self, aid):
        st = self.logins.pop(aid, None)
        if st:
            try:
                await st["client"].disconnect()
            except Exception:
                pass


# ====================================================================== owner tools
import random, re
from datetime import datetime, timezone

RX_STD = ("👍 👎 ❤️ 🔥 🥰 👏 😁 🤔 🤯 😱 🤬 😢 🎉 🤩 🤮 💩 🙏 👌 🕊 🤡 🥱 🥴 😍 🐳 ❤️‍🔥 🌚 🌭 💯 🤣 ⚡ 🍌 🏆 💔 🤨 😐 🍓 "
          "🍾 💋 🖕 😈 😴 😭 🤓 👻 👨‍💻 👀 🎃 🙈 😇 😨 🤝 ✍ 🤗 🫡 🎅 🎄 ☃ 💅 🤪 🗿 🆒 💘 🙉 🦄 😘 💊 🙊 😎 👾 🤷 😡").split()
# random mode avoids the negative ones
RX_RANDOM = [e for e in RX_STD if e not in ("👎", "🤬", "🤮", "💩", "🖕", "😡", "💔")]

_CODE_RE = re.compile(r"(?:code|کد)[^\d]{0,25}(\d{5,6})", re.I)


def parse_tg_link(s):
    s = (s or "").strip()
    m = re.search(r"(?:https?://)?(?:t\.me|telegram\.me)/c/(\d+)/(?:\d+/)?(\d+)", s)
    if m:
        return int("-100" + m.group(1)), int(m.group(2))
    m = re.search(r"(?:https?://)?(?:t\.me|telegram\.me)/([A-Za-z][A-Za-z0-9_]{3,})/(?:\d+/)?(\d+)", s)
    if m and m.group(1).lower() not in ("c", "s", "joinchat"):
        return m.group(1), int(m.group(2))
    return None


def _rx_reason(e):
    n = type(e).__name__
    return {"ReactionInvalid": "این ری‌اکشن در آن چت مجاز نیست", "ChannelPrivate": "اکانت به آن چت دسترسی ندارد",
            "UserNotParticipant": "اکانت عضو آن چت نیست", "PeerIdInvalid": "اکانت آن چت را نمی‌شناسد (عضو نیست)",
            "UsernameNotOccupied": "یوزرنیم نامعتبر", "MessageIdInvalid": "پیام پیدا نشد",
            "FloodWait": "محدودیت تلگرام", "ChatWriteForbidden": "اجازه‌ی ری‌اکشن ندارد"}.get(n, f"{n}: {str(e)[:60]}")


async def _react_one(client, target, msg_id, emoji):
    """Try the emoji as-is, then with/without the variation selector; numeric = custom emoji id."""
    if str(emoji).isdigit():
        variants = [int(emoji)]
    else:
        variants = [emoji, emoji.replace("\ufe0f", ""), emoji + "\ufe0f"]
    last = None
    for v in dict.fromkeys(variants):
        try:
            await client.send_reaction(target, msg_id, v)
            return
        except Exception as e:
            last = e
            if type(e).__name__ != "ReactionInvalid":
                break
    raise last


async def _react_all(self, target, msg_id, emoji=None):
    """React from EVERY connected account that owns a valid session — ON, OFF (standby) or expired.
    emoji=None -> a random (positive) reaction per account."""
    ok, bad = [], []
    await self.ensure_all_ready()          # اکانت‌های خاموش/آماده‌به‌کار که هنوز بالا نیامده‌اند، پیش از ری‌اکشن بالا می‌آیند
    for aid, eng in list(self.engines.items()):
        a = db.get_account(aid) or {}
        label = a.get("phone", str(aid))
        e = emoji or random.choice(RX_RANDOM)
        try:
            await _react_one(eng.client, target, msg_id, e)
            ok.append(label)
            log_activity("react", f"{target}/{msg_id} {e}", aid)
        except Exception as ex:
            if type(ex).__name__ == "FloodWait":
                await asyncio.sleep(min(getattr(ex, "value", 2), 20))
            bad.append((label, _rx_reason(ex)))
            log_error("react_all", ex, aid)
        await asyncio.sleep(random.uniform(1, 2.5))
    return ok, bad


async def _fetch_codes(self, aid):
    """Read Telegram's own service chat (777000) of that account and return the recent login codes.
    Works for a running self, and for a stopped one (a temporary session is opened and closed)."""
    eng = self.engines.get(aid)
    temp = None
    if eng:
        client = eng.client
    else:
        a = db.get_account(aid)
        if not a:
            raise RuntimeError("اکانت پیدا نشد")
        client = temp = Client(a["session_name"], api_id=self.api_id, api_hash=self.api_hash, workdir="sessions",
                               no_updates=True, **lite_client_kwargs())
        await client.start()
    try:
        out = []
        async for m in client.get_chat_history(777000, limit=10):
            t = m.text or ""
            mt = _CODE_RE.search(t)
            if mt:
                ts = m.date.timestamp()
                out.append({"code": mt.group(1), "ts": ts, "age": max(0, time.time() - ts)})
        return out[:3]
    finally:
        if temp:
            try:
                await temp.stop()
            except Exception:
                pass


async def _ensure_all_ready(self, limit=400):
    """هر اکانتِ دارای سشنِ معتبر و غیرمسدود را (حتی خاموش/منقضی/علامت‌خورده به‌عنوان سشن خراب) برای ری‌اکشن بالا می‌آورد.
    اگر واقعاً خراب باشد start_account دوباره آن را علامت می‌زند. نتیجه: (بالا آمد, نیامد[(شماره, علت)])"""
    up, fail = 0, []
    for a in db.list_accounts():
        aid = a["id"]
        if aid in self.engines or a["blocked"] or not self.has_session(aid) or aid in self.logins:
            continue
        self.rx_bad.pop(aid, None); self.fails.pop(aid, None); self.retry_at.pop(aid, None)
        try:
            ok, why, ro = self._run_mode(aid)
            if not ok:
                continue
            ok, err = await self.start_account(aid)
        except Exception as e:
            ok, err = False, str(e)[:120]
        if ok:
            up += 1
        else:
            fail.append((a["phone"], err))
        if up + len(fail) >= limit:
            break
        await asyncio.sleep(0.4)
    return up, fail


Manager.ensure_all_ready = _ensure_all_ready
Manager.react_all = _react_all
Manager.fetch_codes = _fetch_codes


async def _post_reactions(self, target, msg_id):
    """ری‌اکشن‌های موجود روی پست + ری‌اکشن‌های مجاز چت (شامل سفارشی/پریمیوم). با اولین اکانت روشن خوانده می‌شود.
    خروجی: [(برچسب, مقدار, تعداد)] ؛ مقدار برای ایموجی سفارشی = آیدی عددی."""
    out, seen = [], set()
    for eng in list(self.engines.values()):
        try:
            msg = await eng.client.get_messages(target, msg_id)
            for r in ((getattr(msg, "reactions", None) and msg.reactions.reactions) or []):
                cid = getattr(r, "custom_emoji_id", None)
                val = str(cid) if cid else getattr(r, "emoji", None)
                if val and val not in seen:
                    seen.add(val)
                    out.append(("💎" if cid else val, val, int(getattr(r, "count", 0) or 0)))
            try:
                chat = await eng.client.get_chat(target)
                av = getattr(chat, "available_reactions", None)
                for r in ((av and getattr(av, "reactions", None)) or []):
                    cid = getattr(r, "custom_emoji_id", None)
                    val = str(cid) if cid else getattr(r, "emoji", None)
                    if val and val not in seen:
                        seen.add(val)
                        out.append(("💎" if cid else val, val, 0))
            except Exception:
                pass
            cust = [int(v) for (_l, v, _c) in out if str(v).isdigit()]
            if cust:        # ایموجی جایگزین هر ری‌اکشن پرمیوم کنار 💎 نشان داده شود تا قابل تشخیص باشد
                try:
                    stk = await eng.client.get_custom_emoji_stickers(cust)
                    alt = {str(getattr(s, "custom_emoji_id", "")): (getattr(s, "emoji", "") or "") for s in (stk or [])}
                    out = [(("💎" + alt.get(str(v), "")) if str(v).isdigit() else l, v, c) for (l, v, c) in out]
                except Exception as e:
                    log_error("post_reactions_alt", e)
            return out
        except Exception as e:
            log_error("post_reactions", e)
    return out


Manager.post_reactions = _post_reactions


async def _cut_session(self, aid):
    """قطع کامل سشن سلف از اکانت: سلف خاموش، نشست روی تلگرام بسته (log_out) و فایل سشن پاک می‌شود. → (ok, پیام)"""
    a = db.get_account(aid)
    if not a:
        return False, "اکانت پیدا نشد"
    ok, msg = True, "سشن سلف روی تلگرام بسته و پاک شد؛ برای استفادهٔ دوباره باید دوباره با کد وارد شود."
    async with self._lock(aid):
        eng = self.engines.pop(aid, None)
        client, temp = None, False
        if eng:
            try:
                await eng.stop()
            except Exception as e:
                log_error("cut_stop", e, aid)
            client = eng.client
            db.set_started(aid, False)
        try:
            if client is None:
                client = Client(a["session_name"], api_id=self.api_id, api_hash=self.api_hash, workdir="sessions", no_updates=True, **lite_client_kwargs())
                temp = True
                await client.start()
            await client.log_out()
        except Exception as e:
            name = type(e).__name__
            if name in ("AuthKeyUnregistered", "SessionRevoked", "SessionExpired", "AuthKeyInvalid", "UserDeactivated"):
                msg = "این سشن از قبل باطل بود؛ فایل سشن پاک شد."
            else:
                ok, msg = False, f"بستن سشن روی تلگرام ممکن نشد ({name}: {str(e)[:100]}). سلف خاموش شد و فایل سشن پاک شد؛ در صورت نیاز از تنظیمات تلگرام ← دستگاه‌ها سشن را ببند."
            try:
                if client is not None:
                    await client.stop()
            except Exception:
                pass
    for ext in (".session", ".session-journal"):
        try:
            os.remove(os.path.join("sessions", a["session_name"] + ext))
        except OSError:
            pass
    self._sp.pop(aid, None)
    db.update_account(aid, enabled=0, connected=0, last_error="سشن توسط مالک قطع شد")
    log_activity("session_cut", "ok" if ok else "partial", aid)
    return ok, msg


Manager.cut_session = _cut_session
