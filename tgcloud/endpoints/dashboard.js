import { db, eq, desc } from 'sdk/db';
import { childBots, walletAccounts } from '../schema.js';
// Telegram Serverless validates Mini App init data and supplies ctx.initData.
export default async function(_input, ctx) {
  const userId = String(ctx?.initData?.user?.id ?? '');
  if (!/^\d{1,20}$/.test(userId)) throw new Error('ورود معتبر تلگرام دریافت نشد.');
  const bots = await db.select().from(childBots).where(eq(childBots.ownerTelegramId,userId)).orderBy(desc(childBots.createdAt)).limit(100).all();
  const [wallet] = await db.select().from(walletAccounts).where(eq(walletAccounts.telegramId,userId)).limit(1).all();
  return {user:{id:userId,firstName:ctx.initData.user.first_name||''}, bots, wallet:{balance:wallet?.balance??0,currency:wallet?.currency??'COIN'}};
}
