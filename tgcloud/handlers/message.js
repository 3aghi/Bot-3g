import { api, db } from 'sdk';
import { eq } from 'sdk/db';
import { factoryUsers, childBots, factoryJobs } from '../schema.js';
import { nowSeconds, safeText } from '../lib/access.js';
import { onFactoryMessage, kindsView, mineView } from '../lib/factory_chat.js';
import { onOwnerMessage } from '../lib/owner_chat.js';
import { clearState } from '../lib/factory.js';
import { isAllowed, isOwner, FACTORY_OWNER_ID } from '../lib/access.js';
import { accessGrants, bannedUsers, factorySettings, auditLog } from '../schema.js';
import { homeText, homeKeyboard } from '../lib/ui.js';
import * as WAL from '../lib/wallet/core.js';
import { walletCommand } from '../lib/owner_wallet.js';
import { wideMessage } from '../lib/wide_chat.js';
import { handleSuccessfulPayment } from '../lib/mini/payments.js';
import { runProbe } from '../lib/probe.js';
import { sendRich } from '../lib/emoji.js';
import { noteSeen } from '../lib/linkdoni.js';
import { sbMessage } from '../lib/sb/engine.js';
import { plusMessage } from '../lib/sb/plus.js';
import { gatePm } from '../lib/gate.js';
import { ckMessage } from '../lib/checks.js';
import { ldMessage } from '../lib/linkdoni.js';
import { getLang } from '../lib/ui.js';
import { dueTick } from '../lib/sb/smart.js';
import { appUrl, MINI_APP_TITLE } from '../lib/access.js';
import { backupAll, backupStatus, restoreBot, lastBackupAt } from '../lib/child_backup.js';
import { nodeStatus, nodeSet, nodeOff, nodeSetCap, nodeSetMax, moveBot, moveBack, onNode } from '../lib/host_remote.js';

async function countFor(table, column, value) {
  const rows = await db.select().from(table).where(eq(column, value)).limit(500).all();
  return rows.length;
}
async function send(chatId, text, reply_markup) {
  await sendRich(chatId, text, reply_markup);
}
export default async function(message) {
  const from=message?.from, chatId=message?.chat?.id;
  try { await dueTick(); } catch(e) { console.error('sb tick', e?.message||e); }
  if(!from || !chatId || from.is_bot) return;
  if(message.chat?.type && message.chat.type!=='private') { try { await noteSeen(message.chat, from.id); } catch {} return; }
  const fo=message.forward_origin; if(fo?.type==='channel' && fo.chat) { try { await noteSeen(fo.chat, from.id); } catch {} }
  try { if(await gatePm(message)) return; } catch(e) { console.error('gate pm', e?.message||e); }
  try { if(await ckMessage(message)) return; } catch(e) { console.error('check msg', e?.message||e); }
  try { if(await ldMessage(message)) return; } catch(e) { console.error('ld msg', e?.message||e); }
  try { if(await plusMessage(message)) return; } catch(e) { console.error('sb plus message', e?.message||e); }
  try { if(await sbMessage(message)) return; } catch(e) { console.error('sb message', e?.message||e); }
  if(message.successful_payment) { await handleSuccessfulPayment(message); return; }
  const telegramId=String(from.id), now=nowSeconds();
  const [known]=await db.select().from(factoryUsers).where(eq(factoryUsers.telegramId,telegramId)).limit(1).all();
  if(!known) await db.insert(factoryUsers).values({telegramId,username:safeText(from.username,64),firstName:safeText(from.first_name,100),role:isOwner(telegramId)?'owner':'user',status:'active',createdAt:now,updatedAt:now}).run();
  else if(isOwner(telegramId) && known.role!=='owner') await db.update(factoryUsers).set({role:'owner',updatedAt:now}).where(eq(factoryUsers.telegramId,telegramId)).run();
  const command=String(message.text||'').trim().split(/\s+/)[0].split('@')[0];
  if(command==='/start') { const m=/^ref_(\d{1,15})$/.exec(String(message.text||'').trim().split(/\s+/)[1]||''); await WAL.ensureUser(from.id, m?m[1]:null); }
  if(command==='/start' || command==='/panel' || command==='/cancel') {
    await clearState(telegramId);
    if(!(await isAllowed(telegramId))) return send(chatId,`{warn} دسترسی کارخانه برای شما فعال نیست.\nآیدی عددی شما: ${telegramId}\nبرای دریافت دسترسی با مالک کارخانه تماس بگیر.`);
    if(isOwner(telegramId) && command==='/start') {
      try { if(nowSeconds()-(await lastBackupAt())>43200) { const bs=(await db.select().from(childBots).limit(50).all()).filter(b=>b.deploymentRef); if(bs.length) await backupAll(bs.map(b=>b.deploymentRef)); } } catch(e) {}
    }
    const mine=await countFor(childBots,childBots.ownerTelegramId,telegramId);
    let stats=null;
    if(isOwner(telegramId)) {
      const all=await db.select().from(childBots).limit(500).all();
      const jobs=await db.select().from(factoryJobs).where(eq(factoryJobs.state,'awaiting_provisioning')).limit(500).all();
      stats={total:all.length,pending:jobs.length};
    }
    { const lg=await getLang(from.id); return send(chatId,homeText(from,mine,stats,lg),homeKeyboard(from,undefined,lg)); }
  }
  if(command==='/probe') {
    if(!isOwner(telegramId)) return;
    const arg=String(message.text||'').trim().split(/\s+/);
    await send(chatId,'🔬 در حال تشخیص روی سرور… (حدود ۱۰ تا ۲۰ ثانیه)');
    const text=await runProbe({token:arg[1]==='token'?(arg[2]||''):''});
    return api.sendMessage({chat_id:chatId,text,parse_mode:'HTML'});
  }
  if(command==='/setmenu') {
    if(!isOwner(telegramId)) return send(chatId,'{err} فقط مالک اصلی مجاز است.');
    try {
      await api.setChatMenuButton({menu_button:{type:'web_app',text:MINI_APP_TITLE,web_app:{url:appUrl()}}});
      return send(chatId,'{ok} دکمهٔ منوی ربات روی مینی‌اپ جدید تنظیم شد.');
    } catch(e) { return send(chatId,'{err} تنظیم دکمهٔ منو انجام نشد: '+String(e?.description||e?.message||e).slice(0,200)); }
  }
  if(command==='/user' || command==='/charge' || command==='/wipe_legacy') {
    if(!isOwner(telegramId)) return send(chatId,'{err} فقط مالک اصلی مجاز است.');
    const r = await walletCommand(command, String(message.text||'').trim().split(/\s+/).slice(1), telegramId);
    if(r.audit) await db.insert(auditLog).values({actorTelegramId:telegramId,action:'owner.charge',target:r.audit.target,detailJson:JSON.stringify(r.audit.detail),createdAt:now}).run();
    return send(chatId, r.text);
  }
  if(command==='/node' || command==='/move' || command==='/back') { // سرور سوم: فقط مالک
    if(!isOwner(telegramId)) return send(chatId,'{err} فقط مالک اصلی مجاز است.');
    try {
      const a=String(message.text||'').trim().split(/\s+/).slice(1);
      if(command==='/back') {
        const ids=a[0]==='all' ? (await db.select().from(childBots).limit(500).all()).filter(b=>b.deploymentRef&&b.kind!=='selfbot') : [{deploymentRef:a[0]}];
        const out=[]; for(const b of ids) { if(out.length>=3) break; if(!/^\d{5,15}$/.test(String(b.deploymentRef))||!(await onNode(b.deploymentRef))) continue; try { const r=await moveBack(b.deploymentRef); out.push(`{ok} ${r.id}: ${r.rows} ردیف به Cloudflare برگشت`); } catch(e) { out.push(`{err} ${b.deploymentRef}: ${String(e?.message||e).slice(0,120)}`); } }
        return send(chatId,out.join('\n')||'{ok} ربات روی سرور سوم برای برگرداندن نیست.');
      }
      if(command==='/move') {
        const ids=a[0]==='all' ? (await db.select().from(childBots).limit(500).all()).filter(b=>b.deploymentRef&&String(b.ownerTelegramId)===String(FACTORY_OWNER_ID)&&b.kind!=='selfbot') : [{deploymentRef:a[0]}];
        if(!ids.length||!/^\d{5,15}$/.test(String(ids[0].deploymentRef))) return send(chatId,'{warn} فرمت: /move شناسه‌ی_ربات  یا  /move all (ربات‌های مالک، غیر سلف؛ هر بار حداکثر ۳ تا)');
        const out=[]; for(const b of ids) { if(out.length>=3) break; if(await onNode(b.deploymentRef)) continue; try { const r=await moveBot(b.deploymentRef); out.push(`{ok} ${r.id}: ${r.rows} ردیف منتقل شد`); } catch(e) { out.push(`{err} ${b.deploymentRef}: ${String(e?.message||e).slice(0,120)}`); } }
        return send(chatId,out.join('\n')||'{ok} چیزی برای انتقال نیست (همه روی سرور سوم‌اند).');
      }
      if(a[0]==='set') { await nodeSet(a[1]||'',a[2]||''); return send(chatId,'{ok} سرور سوم ثبت شد. وضعیت: /node'); }
      if(a[0]==='off') { await nodeOff(); return send(chatId,'{ok} سرور سوم خاموش شد؛ ربات‌های جدید فقط روی Cloudflare ساخته می‌شوند.'); }
      if(a[0]==='max') { await nodeSetMax(a[1]); return send(chatId,'{ok} سقف تعداد ربات روی سرور سوم تنظیم شد.'); }
      if(a[0]==='cap') { await nodeSetCap(a[1]); return send(chatId,'{ok} سقف سرریز تنظیم شد.'); }
      const st=await nodeStatus();
      return send(chatId,`🖥 سرور سوم: ${st.configured?(st.up?'روشن ✅':'پاسخ نمی‌دهد ❌'):'تنظیم نشده'}\nآدرس: ${st.url||'—'}\nکل ربات‌ها: ${st.total}\nروی سرور سوم: ${st.bots}\nروی Cloudflare: ${st.cf}\nدرخواست امروز Cloudflare: ${st.cfToday} از سقف سرریز ${st.cap}\nثابت‌ماندن کد: ${st.stableH} ساعت (بعد از ۲۴ ساعت ربات‌ها خودکار به سرور سوم می‌روند، تا ${st.max} ربات؛ /node max N)\n\n&\n/back شناسه · /back all`);
    } catch(e) { return send(chatId,'{err} '+String(e?.message||e).slice(0,300)); }
  }
  if(command==='/backup' || command==='/restore') {
    if(!isOwner(telegramId)) return send(chatId,'{err} فقط مالک اصلی مجاز است.');
    try {
      if(command==='/restore') {
        const id=String(message.text||'').trim().split(/\s+/)[1]||'';
        if(!/^\d{5,15}$/.test(id)) return send(chatId,'{warn} فرمت: /restore شناسه‌ی_عددی_ربات (در /backup دیده می‌شود)');
        const r=await restoreBot(id);
        return send(chatId,`{ok} داده‌ی ربات ${id} برگردانده شد (${r.rows} ردیف).`);
      }
      const bots=(await db.select().from(childBots).limit(500).all()).filter(b=>b.deploymentRef);
      const res=await backupAll(bots.map(b=>b.deploymentRef));
      const st=await backupStatus();
      const lines=res.map(r=>r.ok?`{ok} ${r.bot_id}: ${r.rows} ردیف`:`{err} ${r.bot_id}: ${r.error}`);
      return send(chatId,'{ok} پشتیبان‌گیری در دیتابیس تلگرام\n'+(lines.join('\n')||'ربات فرزندی نیست.')+`\nنسخه‌های ذخیره‌شده: ${st.length}`);
    } catch(e) { return send(chatId,'{err} '+String(e?.message||e).slice(0,300)); }
  }
  if(command==='/factory' || command==='/bots') {
    if(!(await isAllowed(telegramId))) return send(chatId,'{warn} دسترسی شما به کارخانه فعال نیست.');
    return send(chatId,...kindsView());
  }
  if(command==='/mybots') {
    if(!(await isAllowed(telegramId))) return send(chatId,'{warn} دسترسی شما به کارخانه فعال نیست.');
    return send(chatId,...(await mineView(telegramId)));
  }
  if(command==='/help') return send(chatId,'راهنمای کارخانه ساقی\n/start یا /panel — پنل اصلی\n/factory — ساخت ربات\n/mybots — ربات‌های من\n/owner — پنل مالک (فقط مالک اصلی)');
  if(command==='/owner') {
    if(!isOwner(telegramId)) return send(chatId,'{err} این دستور فقط برای مالک اصلی کارخانه است.');
    const [bots,jobs,users,setting] = await Promise.all([
      db.select().from(childBots).limit(1000).all(), db.select().from(factoryJobs).limit(1000).all(),
      db.select().from(factoryUsers).limit(1000).all(), db.select().from(factorySettings).where(eq(factorySettings.key,'public_mode')).limit(1).all()
    ]);
    return send(chatId,`{diamond} پنل مالک اصلی کارخانه\n{user} مالک: ${FACTORY_OWNER_ID}\n{users} کاربران ثبت‌شده: ${users.length}\n{bot} ربات‌های ثبت‌شده: ${bots.length}\n{chart} درخواست‌ها: ${jobs.length}\n{link} حالت عمومی: ${(setting[0]?.value ?? '1')==='1'?'روشن':'خاموش'}\n\nدستورهای مالک:\n/public on یا /public off\n/grant آیدی\n/revoke آیدی\n/ban آیدی\n/unban آیدی`);
  }
  if(command==='/public' || command==='/grant' || command==='/revoke' || command==='/ban' || command==='/unban') {
    if(!isOwner(telegramId)) return send(chatId,'{err} فقط مالک اصلی مجاز است.');
    const args=String(message.text||'').trim().split(/\s+/); const action=command.slice(1); const target=args[1]||'';
    if(action==='public') {
      const value=args[1]==='on'?'1':args[1]==='off'?'0':null;
      if(value===null) return send(chatId,'استفاده: /public on یا /public off');
      await db.insert(factorySettings).values({key:'public_mode',value,updatedAt:now}).onConflictDoUpdate({target:factorySettings.key,set:{value,updatedAt:now}}).run();
      await db.insert(auditLog).values({actorTelegramId:telegramId,action:'factory.public_mode',target:value,detailJson:'{}',createdAt:now}).run();
      return send(chatId,`حالت عمومی کارخانه ${value==='1'?'روشن':'خاموش'} شد.`);
    }
    if(!/^\d{5,20}$/.test(target) || target===FACTORY_OWNER_ID) return send(chatId,'آیدی عددی معتبر بفرست.');
    if(action==='grant') await db.insert(accessGrants).values({telegramId:target,grantedBy:telegramId,createdAt:now}).onConflictDoUpdate({target:accessGrants.telegramId,set:{grantedBy:telegramId,createdAt:now}}).run();
    if(action==='revoke') await db.delete(accessGrants).where(eq(accessGrants.telegramId,target)).run();
    if(action==='ban') await db.insert(bannedUsers).values({telegramId:target,reason:'owner command',bannedBy:telegramId,createdAt:now}).onConflictDoUpdate({target:bannedUsers.telegramId,set:{reason:'owner command',bannedBy:telegramId,createdAt:now}}).run();
    if(action==='unban') await db.delete(bannedUsers).where(eq(bannedUsers.telegramId,target)).run();
    if(action==='ban' || action==='unban') await WAL.setBanned(target, action==='ban');
    await db.insert(auditLog).values({actorTelegramId:telegramId,action:`owner.${action}`,target,detailJson:'{}',createdAt:now}).run();
    return send(chatId,`عملیات ${action} برای ${target} انجام شد.`);
  }
  if(!(await isAllowed(telegramId))) return send(chatId,'{warn} دسترسی شما به کارخانه فعال نیست.');
  if(await onFactoryMessage(message)) return;
  if(await wideMessage(message)) return;
  if(await onOwnerMessage(message)) return;
  await send(chatId,'پیامت دریافت شد. برای پنل اصلی /start را بفرست.');
}
