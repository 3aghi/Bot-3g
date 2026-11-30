"""تنظیمات Member Getter 13 (نسخهٔ PTB). همهٔ مقادیر از متغیرهای محیطی که ربات مادر می‌دهد خوانده می‌شود.

دیتابیس این نسخه کاملاً جدا از ممبرگیر قدیمی است (نام فایل پیش‌فرض: member13_market.db).
"""
import os
from dataclasses import dataclass


def _int(name, default=0):
    try:
        return int(os.getenv(name, "") or default)
    except ValueError:
        return default


@dataclass(frozen=True)
class Settings:
    BOT_TOKEN: str = os.getenv("BOT_TOKEN", "")
    OWNER_ID: int = _int("OWNER_ID", 0)
    DB_PATH: str = os.getenv("DB_PATH", "data/member13_market.db")
    SUPPORT_USERNAME: str = os.getenv("SUPPORT_USERNAME", "")
    WEBAPP_URL: str = os.getenv("WEBAPP_URL", "")


settings = Settings()
