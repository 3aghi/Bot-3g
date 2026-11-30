import { db, fetch, api, EndpointError } from 'sdk';
import { eq } from 'sdk/db';
import { childBots, auditLog } from '../schema.js';
import { nowSeconds, safeText } from '../lib/security.js';
import { findBotKind } from '../lib/catalog.js';

const TOKEN_RE = /^\d{5,15}:[A-Za-z0-9_-]{20,}$/;
const ID_RE = /^\d{5,20}$/;

// Link a user's Bot API bot without persisting its secret token.
// This verifies control of the token, not Serverless deployment readiness.
export default async function(input, ctx) {
  const userId = String(ctx?.initData?.user?.id ?? '');
  if (!ID_RE.test(userId)) throw new EndpointError('احراز هویت تلگرام معتبر نیست.');

  const ownerId = String(input?.ownerId ?? '').trim();
  if (!ID_RE.test(ownerId) || ownerId !== userId) {
    throw new EndpointError('آیدی عددی باید آیدی حساب تلگرامی باشد که همین مینی‌اپ را باز کرده است.');
  }
  const token = String(input?.token ?? '').trim();
  if (!TOKEN_RE.test(token)) throw new EndpointError('فرمت توکن ربات معتبر نیست.');
  const kind = findBotKind(input?.kind);
  if (!kind) throw new EndpointError('نوع ربات معتبر نیست.');
  if (kind.id === 'selfbot') throw new EndpointError('سلف‌ساز با توکن Bot API ساخته نمی‌شود؛ سلف نسخهٔ ۳۲ به ورود حساب کاربری و MTProto نیاز دارد.');

  let me;
  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/getMe`);
    const body = await response.json();
    if (!response.ok || !body?.ok || !body?.result?.is_bot) throw new Error('invalid token');
    me = body.result;
  } catch {
    throw new EndpointError('توکن تأیید نشد. از BotFather توکن تازه بگیر و دوباره امتحان کن.');
  }

  const factoryMe = await api.getMe();
  if (String(me.id) === String(factoryMe.id)) {
    throw new EndpointError('توکن ربات مادر کارخانه را نمی‌توان به‌عنوان ربات فرزند ثبت کرد.');
  }
  const existing = await db.select().from(childBots).where(eq(childBots.botUsername, String(me.username ?? ''))).limit(1).all();
  if (existing.length) throw new EndpointError('این ربات قبلاً در کارخانه ثبت شده است.');

  const now = nowSeconds();
  const displayName = safeText(input?.displayName || kind.name, 64);
  const config = {
    telegramBotId: String(me.id),
    username: String(me.username ?? ''),
    firstName: String(me.first_name ?? ''),
    tokenStored: false,
    serverlessStatus: 'not_enabled_or_not_linked',
    nextStep: 'enable_serverless_and_deploy_own_project'
  };
  const [row] = await db.insert(childBots).values({
    ownerTelegramId: userId,
    kind: kind.id,
    displayName,
    botUsername: String(me.username ?? ''),
    deploymentRef: null,
    status: 'token_verified_serverless_setup_required',
    configJson: JSON.stringify(config),
    createdAt: now,
    updatedAt: now
  }).returning().all();
  await db.insert(auditLog).values({
    actorTelegramId: userId,
    action: 'child_bot.token_verified_not_stored',
    target: String(row.id),
    detailJson: JSON.stringify({ kind: kind.id, botId: String(me.id), username: me.username ?? '' }),
    createdAt: now
  }).run();

  return {
    ok: true,
    bot: { id: row.id, username: me.username ?? '', telegramBotId: String(me.id), kind: kind.id },
    status: row.status,
    tokenStored: false,
    message: 'توکن معتبر است و ربات به حساب شما پیوند خورد. برای اجرای مستقل، Serverless همین ربات باید در BotFather فعال و پروژهٔ مخصوص آن با CLI Access خودش Deploy شود.'
  };
}
