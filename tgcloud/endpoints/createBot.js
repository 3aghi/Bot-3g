import { db } from 'sdk/db';
import { factoryJobs, auditLog } from '../schema.js';
import { findBotKind } from '../lib/catalog.js';
import { nowSeconds, safeText } from '../lib/security.js';
// IMPORTANT: this creates a reviewed provisioning job, not a live child bot.
// A Serverless deployment is bound to one BotFather bot/database. Child deployment automation
// requires a separate authorized provisioning workflow and is intentionally not faked here.
export default async function(input, ctx) {
  const userId = String(ctx?.initData?.user?.id ?? '');
  if (!/^\d{1,20}$/.test(userId)) throw new Error('احراز هویت تلگرام نامعتبر است.');
  const kind = findBotKind(input?.kind);
  if (!kind) throw new Error('نوع ربات معتبر نیست.');
  if (kind.id === 'selfbot') throw new Error('سلف‌ساز نسخهٔ ۳۲ به MTProto نیاز دارد و در Serverless فعلی قابل روشن‌کردن نیست.');
  const now = nowSeconds();
  const payload = {displayName:safeText(input?.displayName || kind.name,64)};
  const [job] = await db.insert(factoryJobs).values({ownerTelegramId:userId,kind:kind.id,state:'awaiting_provisioning',payloadJson:JSON.stringify(payload),createdAt:now,updatedAt:now}).returning().all();
  await db.insert(auditLog).values({actorTelegramId:userId,action:'child_bot.provision_requested',target:String(job.id),detailJson:JSON.stringify({kind:kind.id}),createdAt:now}).run();
  return {ok:true,jobId:job.id,state:job.state,message:'درخواست ثبت شد؛ ایجاد و استقرار ربات فرزند تا اتصال مجاز زیرساخت جداگانه انجام نمی‌شود.'};
}
