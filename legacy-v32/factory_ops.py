"""عملیات مستقل از تلگرام برای ربات مادر: بکاپ کامل، بازیابی، به‌روزرسانی سورس از گیت‌هاب، آمار سیستم.

* بکاپ: دیتابیس مادر + همهٔ دادهٔ ربات‌ها (دیتابیس‌ها، سشن‌ها، پوشهٔ data) + کپی سورس مادر، در یک zip.
  فایل‌های SQLite با API رسمی sqlite backup گرفته می‌شوند (حتی وقتی ربات روشن است و WAL دارد).
  اگر حجم از سقف تکه‌ها بیشتر شود، به چند تکه ‎.zip.001، ‎.002 … تقسیم می‌شود (بات‌ها فقط تا ۲۰MB دانلود می‌کنند).
* بازیابی: تکه‌ها به هم چسبانده، اعتبارسنجی و جایگزین می‌شوند؛ مسیر ربات‌ها با سرور جدید هماهنگ می‌شود.
"""
from __future__ import annotations

import io
import json
import os
import py_compile
import shutil
import sqlite3
import tempfile
import time
import urllib.request
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Callable, Iterable, Optional

FORMAT = "saghi-factory-backup"
VERSION = 2
PART_SIZE = 18 * 1024 * 1024
SQLITE_MAGIC = b"SQLite format 3\x00"
SKIP_DIRS = {"src", "__pycache__", "backups"}
SKIP_SUFFIX = (".log", ".log.1", ".pyc", "-wal", "-shm", "-journal")
SOURCE_EXT = (".py", ".zip", ".txt", ".md", ".json")


class OpsError(RuntimeError):
    pass


def _is_sqlite(p: Path) -> bool:
    try:
        with open(p, "rb") as f:
            return f.read(16) == SQLITE_MAGIC
    except OSError:
        return False


def sqlite_snapshot(src: Path, dst: Path) -> None:
    """کپی یکدست یک دیتابیس SQLite (بدون نیاز به خاموش‌کردن ربات)."""
    dst.parent.mkdir(parents=True, exist_ok=True)
    s = sqlite3.connect(f"file:{src}?mode=ro", uri=True, timeout=30)
    try:
        d = sqlite3.connect(dst)
        try:
            s.backup(d)
        finally:
            d.close()
    finally:
        s.close()


def _stage_bot_dir(base: Path, dest: Path) -> int:
    """فایل‌های دادهٔ یک ربات (بدون src و لاگ) را به پوشهٔ موقت می‌برد؛ تعداد فایل‌ها."""
    n = 0
    if not base.is_dir():
        return 0
    for root, dirs, files in os.walk(base):
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
        for name in files:
            if name.endswith(SKIP_SUFFIX):
                continue
            p = Path(root) / name
            rel = p.relative_to(base)
            out = dest / rel
            try:
                if _is_sqlite(p):
                    sqlite_snapshot(p, out)
                else:
                    out.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copy2(p, out)
                n += 1
            except (OSError, sqlite3.Error):
                continue
    return n


def _zip_dir(src: Path, zf: zipfile.ZipFile, prefix: str) -> None:
    for p in sorted(src.rglob("*")):
        if p.is_file():
            zf.write(p, f"{prefix}/{p.relative_to(src).as_posix()}")


def build_backup(db_path: Path, bots: list[dict], app_dir: Path, out_dir: Path, *, only_bot: Optional[int] = None,
                 note: str = "", bridge_db: Optional[Path] = None) -> Path:
    """zip کامل را می‌سازد و مسیرش را برمی‌دهد. only_bot: فقط یک ربات (بکاپ تکی)."""
    out_dir.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M")
    name = f"saghi_bot{only_bot}_{stamp}.zip" if only_bot else f"saghi_backup_{stamp}.zip"
    out = out_dir / name
    with tempfile.TemporaryDirectory(dir=out_dir) as tmp:
        t = Path(tmp)
        chosen = [b for b in bots if (only_bot is None or b["id"] == only_bot)]
        if only_bot is None:
            sqlite_snapshot(db_path, t / "factory.db")
            if bridge_db is not None and Path(bridge_db).is_file():
                sqlite_snapshot(Path(bridge_db), t / "self_reaction_bridge.db")
        info = []
        for b in chosen:
            base = Path(b["path"])
            n = _stage_bot_dir(base, t / "bots" / base.name)
            info.append({"id": b["id"], "kind": b["kind"], "username": b.get("username") or "", "dir": base.name, "files": n})
        manifest = {"format": FORMAT, "version": VERSION, "created_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                    "scope": "bot" if only_bot else "all", "note": note, "bots": info}
        (t / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding="utf-8")
        if only_bot:                                   # ردیف ربات (شامل توکن/سشن‌ها) برای ساخت دوباره
            (t / "bot_row.json").write_text(json.dumps(chosen[0] if chosen else {}, ensure_ascii=False), encoding="utf-8")
        with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
            for p in sorted(t.rglob("*")):
                if p.is_file():
                    zf.write(p, p.relative_to(t).as_posix())
            if only_bot is None:
                for p in sorted(app_dir.iterdir()):
                    if p.is_file() and p.suffix in SOURCE_EXT or p.name in ("Dockerfile", "Procfile"):
                        zf.write(p, f"source/{p.name}")
    return out


def split_parts(path: Path, size: int = PART_SIZE) -> list[Path]:
    """اگر فایل بزرگ‌تر از size باشد به تکه‌های .001 … تقسیم می‌شود؛ وگرنه همان فایل."""
    if path.stat().st_size <= size:
        return [path]
    parts = []
    with open(path, "rb") as f:
        i = 1
        while True:
            chunk = f.read(size)
            if not chunk:
                break
            p = path.with_name(f"{path.name}.{i:03d}")
            p.write_bytes(chunk)
            parts.append(p)
            i += 1
    path.unlink()
    return parts


def join_parts(files: Iterable[Path], dest: Path) -> Path:
    files = sorted(files, key=lambda p: p.name)
    if not files:
        raise OpsError("فایلی دریافت نشده است.")
    if len(files) == 1:
        shutil.copyfile(files[0], dest)
        return dest
    nums = [p.name.rsplit(".", 1)[-1] for p in files]
    if not all(n.isdigit() for n in nums) or [int(n) for n in nums] != list(range(1, len(nums) + 1)):
        raise OpsError("تکه‌ها کامل یا به‌ترتیب نیستند (باید .001 تا .00N همه باشند).")
    with open(dest, "wb") as out:
        for p in files:
            with open(p, "rb") as f:
                shutil.copyfileobj(f, out)
    return dest


def read_manifest(zpath: Path) -> dict:
    try:
        with zipfile.ZipFile(zpath) as zf:
            if zf.testzip() is not None:
                raise OpsError("فایل بکاپ خراب است.")
            m = json.loads(zf.read("manifest.json"))
            names = zf.namelist()
    except (zipfile.BadZipFile, KeyError, ValueError) as e:
        raise OpsError("این فایل بکاپ معتبر ربات مادر نیست.") from e
    if m.get("format") != FORMAT:
        raise OpsError("این فایل بکاپ معتبر ربات مادر نیست.")
    if m.get("scope") != "bot" and "factory.db" not in names:
        raise OpsError("بکاپ ناقص است (factory.db ندارد).")
    return m


def _safe_extract(zf: zipfile.ZipFile, dest: Path, prefixes: tuple[str, ...]) -> None:
    root = dest.resolve()
    for info in zf.infolist():
        n = info.filename
        if info.is_dir() or not n.startswith(prefixes) and n not in ("factory.db", "manifest.json", "bot_row.json", "self_reaction_bridge.db"):
            continue
        target = (dest / n).resolve()
        if root not in target.parents and target != root:
            raise OpsError("مسیر نامعتبر داخل بکاپ.")
        target.parent.mkdir(parents=True, exist_ok=True)
        with zf.open(info) as src, open(target, "wb") as out:
            shutil.copyfileobj(src, out)


def _pre_restore_safety_backup(db_path: Path, bots_dir: Path, work_dir: Path, bridge_db: Optional[Path] = None) -> Path:
    """Snapshot the current state before destructive restore; never overwrite an earlier safety copy."""
    work_dir.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S_%f")
    target = work_dir / f"pre_restore_safety_{stamp}.zip"
    with tempfile.TemporaryDirectory(dir=work_dir) as tmp:
        stage = Path(tmp)
        if db_path.is_file():
            sqlite_snapshot(db_path, stage / "factory.db")
        if bridge_db is not None and Path(bridge_db).is_file():
            sqlite_snapshot(Path(bridge_db), stage / "self_reaction_bridge.db")
        if bots_dir.is_dir():
            shutil.copytree(bots_dir, stage / "bots", dirs_exist_ok=True,
                            ignore=shutil.ignore_patterns("__pycache__", "*.pyc", "*.log", "*.log.1"))
        with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
            for item in sorted(stage.rglob("*")):
                if item.is_file():
                    zf.write(item, item.relative_to(stage).as_posix())
    # Verify the safety archive before proceeding with the destructive operation.
    with zipfile.ZipFile(target) as zf:
        bad = zf.testzip()
        if bad is not None:
            target.unlink(missing_ok=True)
            raise OpsError(f"تهیهٔ بکاپ ایمنی قبل از بازیابی ناموفق بود: {bad}")
    return target


def restore_full(zpath: Path, db_path: Path, bots_dir: Path, work_dir: Path, bridge_db: Optional[Path] = None) -> dict:
    """بازیابی کامل: دیتابیس مادر و دادهٔ همهٔ ربات‌ها جایگزین می‌شود. (قبلش باید همهٔ ربات‌ها خاموش باشند.)
    خروجی: manifest + تعداد ربات‌ها."""
    m = read_manifest(zpath)
    if m.get("scope") == "bot":
        raise OpsError("این بکاپِ تکی است؛ برای بازیابی کامل بکاپ کامل لازم است.")
    work_dir.mkdir(parents=True, exist_ok=True)
    # Restore deletes/replaces existing state, so preserve a rollback point first.
    safety_backup = _pre_restore_safety_backup(db_path, bots_dir, work_dir, bridge_db)
    with tempfile.TemporaryDirectory(dir=work_dir) as tmp:
        t = Path(tmp)
        with zipfile.ZipFile(zpath) as zf:
            _safe_extract(zf, t, ("bots/",))
        new_db = t / "factory.db"
        c = sqlite3.connect(new_db)
        try:
            c.row_factory = sqlite3.Row
            if c.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
                raise OpsError("دیتابیس داخل بکاپ سالم نیست.")
            if not c.execute("SELECT 1 FROM sqlite_master WHERE name='bots'").fetchone():
                raise OpsError("جدول ربات‌ها در بکاپ نیست.")
            bots_dir.mkdir(parents=True, exist_ok=True)
            fixed = []
            for r in c.execute("SELECT id, path FROM bots").fetchall():
                newp = str(bots_dir / Path(r["path"]).name)          # مسیر با سرور جدید هماهنگ می‌شود
                fixed.append((newp, r["id"]))
            c.executemany("UPDATE bots SET path=? WHERE id=?", fixed)
            c.execute("UPDATE bots SET status='stopped', pid=NULL")
            c.commit()
            keep = {Path(p).name for p, _ in fixed}
        finally:
            c.close()
        for sub in list(bots_dir.iterdir()) if bots_dir.exists() else []:
            if sub.is_dir():
                shutil.rmtree(sub, ignore_errors=True)
        src_root = t / "bots"
        restored = 0
        if src_root.is_dir():
            for d in src_root.iterdir():
                if d.name in keep and d.is_dir():
                    shutil.copytree(d, bots_dir / d.name)
                    restored += 1
        for name in keep:
            (bots_dir / name / "src").mkdir(parents=True, exist_ok=True)
        for suf in ("", "-wal", "-shm"):
            Path(str(db_path) + suf).unlink(missing_ok=True)
        shutil.copyfile(new_db, db_path)
        new_bridge = t / "self_reaction_bridge.db"
        if bridge_db is not None and new_bridge.is_file() and _is_sqlite(new_bridge):
            Path(bridge_db).parent.mkdir(parents=True, exist_ok=True)
            for suf in ("", "-wal", "-shm"):
                Path(str(bridge_db) + suf).unlink(missing_ok=True)
            shutil.copyfile(new_bridge, bridge_db)
    return {**m, "restored_dirs": restored, "bots_count": len(keep),
            "pre_restore_safety_backup": str(safety_backup),
            "summary": summarize_restored(bots_dir, keep)}


def _count(db: Path, sql: str):
    """یک عدد از دیتابیس ربات؛ اگر جدول/ستون نبود None (هیچ‌وقت خطا نمی‌دهد)."""
    try:
        c = sqlite3.connect(f"file:{db}?mode=ro", uri=True, timeout=5)
        try:
            r = c.execute(sql).fetchone()
            return r[0] if r and r[0] is not None else 0
        finally:
            c.close()
    except Exception:  # noqa: BLE001
        return None


def summarize_restored(bots_dir: Path, names) -> dict:
    """آمار بعد از ریستور: حساب‌های سلف، کاربران و مجموع الماس ممبرگیرها، و ربات‌هایی که داده‌شان نیامد."""
    out = {"self_accounts": 0, "member_users": 0, "member_diamonds": 0.0, "missing": [], "unreadable": []}
    for name in sorted(names):
        base = Path(bots_dir) / name
        if not base.is_dir() or not any(base.iterdir()):
            out["missing"].append(name)
            continue
        sdb, mdb = base / "self_bot.db", base / "member_market.db"
        if sdb.is_file():
            n = _count(sdb, "SELECT COUNT(*) FROM accounts")
            if n is None:
                out["unreadable"].append(name)
            else:
                out["self_accounts"] += int(n)
        if mdb.is_file():
            n = _count(mdb, "SELECT COUNT(*) FROM users")
            d = _count(mdb, "SELECT SUM(balance) FROM users")
            if n is None or d is None:
                out["unreadable"].append(name)
            else:
                out["member_users"] += int(n)
                out["member_diamonds"] += float(d)
    return out


# ───────────────────────── به‌روزرسانی سورس از گیت‌هاب ─────────────────────────
ALLOWED_SRC = (".py", ".zip", ".txt")


def _download(url: str, token: str = "", timeout: float = 45.0) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "saghi-factory", "Accept": "application/vnd.github+json"})
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    with urllib.request.urlopen(req, timeout=timeout) as r:  # noqa: S310
        data = r.read(60 * 1024 * 1024 + 1)
    if len(data) > 60 * 1024 * 1024:
        raise OpsError("حجم مخزن از ۶۰MB بیشتر است.")
    return data


def github_update(app_dir: Path, repo: str, branch: str, token: str, keep_dir: Path,
                  fetch: Callable[[str, str], bytes] = _download) -> dict:
    """آخرین سورس را از گیت‌هاب می‌گیرد، اعتبارسنجی می‌کند و فقط فایل‌های تغییرکرده را جایگزین می‌کند.
    خروجی: {changed: [...], main_changed: bool, requirements_changed: bool}. در خطا OpsError (هیچ فایلی عوض نمی‌شود)."""
    if "/" not in repo:
        raise OpsError("GITHUB_REPO باید به شکل owner/name باشد.")
    data = fetch(f"https://api.github.com/repos/{repo}/zipball/{branch}", token)
    try:
        zf = zipfile.ZipFile(io.BytesIO(data))
    except zipfile.BadZipFile as e:
        raise OpsError("پاسخ گیت‌هاب zip معتبر نبود (نام مخزن/شاخه/توکن را بررسی کنید).") from e
    new: dict[str, bytes] = {}
    for info in zf.infolist():
        parts = Path(info.filename).parts
        if info.is_dir() or len(parts) != 2 or ".." in parts:        # فقط فایل‌های سطح اول مخزن (ساختار تخت)
            continue
        if parts[1].endswith(ALLOWED_SRC) and not parts[1].startswith("."):
            new[parts[1]] = zf.read(info)
    if "main.py" not in new:
        raise OpsError("main.py در مخزن پیدا نشد؛ ساختار مخزن باید تخت باشد.")
    with tempfile.TemporaryDirectory() as tmp:                         # اعتبارسنجی قبل از هر تغییر
        for name, blob in new.items():
            p = Path(tmp) / name
            p.write_bytes(blob)
            if name.endswith(".py"):
                try:
                    py_compile.compile(str(p), doraise=True, cfile=str(p) + "c")
                except py_compile.PyCompileError as e:
                    raise OpsError(f"خطای نحوی در {name}: {str(e)[:150]}") from e
            elif name.endswith(".zip"):
                try:
                    with zipfile.ZipFile(p) as z:
                        if z.testzip() is not None:
                            raise OpsError(f"{name} خراب است.")
                except zipfile.BadZipFile as e:
                    raise OpsError(f"{name} zip معتبر نیست.") from e
    changed = []
    for name, blob in new.items():
        cur = app_dir / name
        if not cur.exists() or cur.read_bytes() != blob:
            changed.append(name)
    if changed:
        keep_dir.mkdir(parents=True, exist_ok=True)
        stamp = time.strftime("%Y%m%d_%H%M%S")
        for name in changed:
            cur = app_dir / name
            if cur.exists():
                shutil.copy2(cur, keep_dir / f"{stamp}_{name}")
        for name in changed:
            tmpf = app_dir / f".{name}.new"
            tmpf.write_bytes(new[name])
            os.replace(tmpf, app_dir / name)
    return {"changed": changed, "main_changed": "main.py" in changed, "requirements_changed": "requirements.txt" in changed}


# ───────────────────────── آمار سیستم ─────────────────────────
def dir_size(p: Path) -> int:
    total = 0
    for root, _d, files in os.walk(p):
        for f in files:
            try:
                total += (Path(root) / f).stat().st_size
            except OSError:
                pass
    return total


def human(n: float) -> str:
    for unit in ("B", "KB", "MB", "GB"):
        if n < 1024 or unit == "GB":
            return f"{n:.0f} {unit}" if unit == "B" else f"{n:.1f} {unit}"
        n /= 1024
    return f"{n:.1f} GB"


def rss_of(pid: int) -> int:
    """حافظهٔ مصرفی (بایت) از /proc؛ در نبود آن ۰."""
    try:
        for line in Path(f"/proc/{pid}/status").read_text().splitlines():
            if line.startswith("VmRSS:"):
                return int(line.split()[1]) * 1024
    except (OSError, ValueError):
        pass
    return 0


def disk(root: Path) -> tuple[int, int]:
    u = shutil.disk_usage(root)
    return u.used, u.total
