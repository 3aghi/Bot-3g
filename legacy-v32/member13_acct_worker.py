"""پروسهٔ کارگر کوتاه‌عمر برای کارهای Telethon (خواندن دونیت‌کنندگان استارز / گیفت و لول کاربر).

چرا جدا؟ کتابخانهٔ Telethon و اتصالش دهها مگابایت رم می‌گیرد و پایتون آن را به سیستم‌عامل پس نمی‌دهد.
اینجا هر کار در یک پروسهٔ جدا اجرا می‌شود و با پایانش «کل» رمش آزاد می‌شود؛ پروسهٔ اصلی ربات سبک می‌ماند.
ورودی: JSON از stdin {"op": "paid"|"traits", "args": [...]}؛ خروجی: یک خط بعد از نشانهٔ @@RESULT@@.
"""
import asyncio
import json
import sys


async def main():
    req = json.loads(sys.stdin.read())
    import member13_account as A
    fn = {"paid": A.paid_reactors_local, "traits": A.user_traits_local}[req["op"]]
    res = await fn(*req["args"])
    sys.stdout.write("\n@@RESULT@@" + json.dumps(res) + "\n")
    sys.stdout.flush()


if __name__ == "__main__":
    asyncio.run(main())
