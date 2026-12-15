import { onOwnerCallback, ownerMenu } from '../lib/owner_chat.js';
import { api, db } from 'sdk';
import { eq } from 'sdk/db';
import { childBots, factoryJobs } from '../schema.js';
import { isAllowed, isOwner } from '../lib/access.js';
import { homeText, homeKeyboard, backKb } from '../lib/ui.js';
import { editRich } from '../lib/emoji.js';
import { onFactoryCallback } from '../lib/factory_chat.js';
import { wideCallback } from '../lib/wide_chat.js';
import { clearState } from '../lib/factory.js';
import { sbCallback, sbAiCallback } from '../lib/sb/engine.js';
import { normQ } from '../lib/sb/kit.js';
import { plusCallback } from '../lib/sb/plus.js';
import { gateCallback } from '../lib/gate.js';
import { ckCallback } from '../lib/checks.js';
import { ldCallback } from '../lib/linkdoni.js';
import { getLang, setLang, LANGS } from '../lib/ui.js';
import { dueTick } from '../lib/sb/smart.js';
import * as WAL from '../lib/wallet/core.js';
import { decideWithdrawal } from '../lib/mini/wallet_routes.js';

async function edit(query,text,reply_markup) {
  const m=query.message;
  if(!m?.chat?.id || !m?.message_id) return;
  await editRich(m.chat.id,m.message_id,text,reply_markup);
}
export default async function(query) {
  if(!query?.id) return;
  if(/^(s:ai|sx:|sb:)/.test(String(query.data??''))) query=normQ(query); // پنل سلف از هر جایی (Business/گروه/اینلاین)
  const uid=String(query.from?.id??''), data=String(query.data??'');
  try { await dueTick(); } catch(e) { console.error('sb tick', e?.message||e); }
  try { if(await gateCallback(query)) return; } catch(e) { console.error('gate cb', e?.message||e); }
  if(data.startsWith('ck:')) { try { if(await ckCallback(query)) return; } catch(e) { console.error('check cb', e?.message||e); } }
  if(data.startsWith('lg:')) { try {
    const l=data.slice(3);
    if(l==='menu') { await api.answerCallbackQuery({callback_query_id:query.id}); return await api.sendMessage({chat_id:query.message?.chat?.id||uid,text:'🌐 Language · زبان · Язык',reply_markup:{inline_keyboard:[Object.entries(LANGS).map(([k,v])=>({text:v,callback_data:'lg:'+k}))]}}); }
    if(LANGS[l]) { await setLang(uid,l); await api.answerCallbackQuery({callback_query_id:query.id,text:'✅ '+LANGS[l]}); return await api.sendMessage({chat_id:query.message?.chat?.id||uid,text:l==='en'?'Language changed. Send /start.':l==='ru'?'Язык изменён. Отправьте /start.':'زبان تغییر کرد. /start را بفرست.'}); }
  } catch(e) { console.error('lang cb', e?.message||e); } }
  if(data.startsWith('ld:')) { try { if(await ldCallback(query)) return; } catch(e) { console.error('ld cb', e?.message||e); } }
  if(data.startsWith('s:ai')) { try { if(await sbAiCallback(query)) return; } catch(e) { console.error('sb ai cb', e?.message||e); } }
  if(data.startsWith('sx:')) { try { if(await plusCallback(query)) return; } catch(e) { console.error('sb plus cb', e?.message||e); } }
  if(data.startsWith('sb:')) { try { if(await sbCallback(query)) return; } catch(e) { console.error('sb cb', e?.message||e); } }
  if(!(await isAllowed(uid))) return api.answerCallbackQuery({callback_query_id:query.id,text:'❗️ دسترسی شما فعال نیست.',show_alert:true});
  if(await onFactoryCallback(query)) return;
  if(await wideCallback(query)) return;
  if(await onOwnerCallback(query)) return;
  try {
    if(data==='home') {
      await clearState(uid);
      const mine=await db.select().from(childBots).where(eq(childBots.ownerTelegramId,uid)).limit(500).all();
      let stats=null;
      if(isOwner(uid)) {
        const all=await db.select().from(childBots).limit(500).all();
        const jobs=await db.select().from(factoryJobs).where(eq(factoryJobs.state,'awaiting_provisioning')).limit(500).all();
        stats={total:all.length,pending:jobs.length};
      }
      { const lg=await getLang(query.from.id); await edit(query,homeText(query.from,mine.length,stats,lg),homeKeyboard(query.from,undefined,lg)); }
    } else if(/^mk:wd(ok|no):\d+$/.test(data)) {
      if(!isOwner(uid)) return api.answerCallbackQuery({callback_query_id:query.id,text:'فقط مالک کارخانه.',show_alert:true});
      const approve=data.startsWith('mk:wdok:');
      const w=await decideWithdrawal(Number(uid), parseInt(data.split(':')[2],10), approve);
      if(!w) return api.answerCallbackQuery({callback_query_id:query.id,text:'این درخواست قبلاً تعیین تکلیف شده.',show_alert:true});
      await api.answerCallbackQuery({callback_query_id:query.id,text:'✅ ثبت شد'});
      try { await api.editMessageReplyMarkup({chat_id:query.message.chat.id,message_id:query.message.message_id,reply_markup:{inline_keyboard:[]}}); } catch {}
      return;
    } else if(data==='help') {
      await edit(query,'{bolt} راهنمای کارخانه ساقی\n━━━━━━━━━━━━━━━━\n/start — پنل اصلی\n/factory — ساخت ربات\n/mybots — ربات‌های من\n\nساخت خودکار (بدون توکن) یا ساخت با توکن، هر دو از دکمهٔ «ساخت ربات».',backKb());
    } else if(data==='owner' && isOwner(uid)) {
      await edit(query,...(await ownerMenu()));
    } else {
      await api.answerCallbackQuery({callback_query_id:query.id,text:'این بخش هنوز منتقل نشده است.'});
      return;
    }
    await api.answerCallbackQuery({callback_query_id:query.id});
  } catch(error) {
    await api.answerCallbackQuery({callback_query_id:query.id,text:'خطای موقت؛ دوباره تلاش کن.',show_alert:true});
    throw error;
  }
}
