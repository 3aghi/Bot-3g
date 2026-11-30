"""اندازه‌گیری واقعی RSS پروسه‌ها (برای مقایسهٔ ممبرگیر قدیمی و Member Getter 13 در شرایط یکسان).

اجرا روی سرور:  python3 tests/measure_ram.py <PID_قدیمی> <PID_جدید> [تعداد نمونه=6] [فاصله_ثانیه=10]
PID ربات‌ها را در «📄 لاگ/وضعیت» پنل مادر یا با  ps aux | grep main.py  ببینید. فقط VmRSS از /proc خوانده می‌شود.
برای مقایسهٔ عادلانه: هر دو ربات همان توکن‌نوع، همان تعداد کاربر/داده و هر دو در حالت Idle (بدون تعامل) باشند؛ بعد یک‌بار هم با چند /start.
"""
import statistics
import sys
import time


def rss_mb(pid):
    with open(f"/proc/{pid}/status") as f:
        for line in f:
            if line.startswith("VmRSS:"):
                return int(line.split()[1]) / 1024
    raise RuntimeError("VmRSS پیدا نشد")


def main():
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    pids = {"old": int(sys.argv[1]), "new": int(sys.argv[2])}
    n = int(sys.argv[3]) if len(sys.argv) > 3 else 6
    gap = float(sys.argv[4]) if len(sys.argv) > 4 else 10
    samples = {k: [] for k in pids}
    for i in range(n):
        for k, pid in pids.items():
            samples[k].append(rss_mb(pid))
        if i + 1 < n:
            time.sleep(gap)
    for k in pids:
        v = samples[k]
        print(f"{k:>3} pid={pids[k]}  min={min(v):.1f}MB  median={statistics.median(v):.1f}MB  max={max(v):.1f}MB")
    d = statistics.median(samples["new"]) - statistics.median(samples["old"])
    print(f"تفاوت میانه (جدید − قدیمی): {d:+.1f} MB")


if __name__ == "__main__":
    main()
