import { db, EndpointError } from 'sdk';
import { eq } from 'sdk/db';
import { childBots } from '../schema.js';

// The v32 self-maker is a Telegram user-account (MTProto) client, not a Bot API bot.
// Serverless currently documents Bot API + HTTP + SQLite in isolated invocations;
// it does not expose MTProto/TCP sessions or a persistent worker lifecycle.
export default async function(input, ctx) {
  const userId = String(ctx?.initData?.user?.id ?? '');
  if (!/^\d{5,20}$/.test(userId)) throw new EndpointError('احراز هویت تلگرام معتبر نیست.');
  const botId = Number(input?.botId);
  if (!Number.isSafeInteger(botId) || botId <= 0) throw new EndpointError('شناسهٔ سلف‌ساز نامعتبر است.');
  const [bot] = await db.select().from(childBots).where(eq(childBots.id, botId)).limit(1).all();
  if (!bot || bot.ownerTelegramId !== userId || bot.kind !== 'selfbot') throw new EndpointError('سلف‌ساز متعلق به شما پیدا نشد.');
  return {
    ok: false,
    state: 'blocked_by_runtime_capability',
    canStart: false,
    reason: 'نسخهٔ ۳۲ برای سلف از Pyrogram/Kurigram و MTProto، ورود شماره/کد/رمز دومرحله‌ای و فایل/رشتهٔ Session استفاده می‌کند. این قابلیت در Serverless فعلی API اجرایی MTProto یا پردازش دائمی ندارد؛ بنابراین دکمهٔ روشن‌کردن نباید موفقیت جعلی نشان دهد.',
    required: 'MTProto-compatible runtime or official Telegram Serverless support'
  };
}
