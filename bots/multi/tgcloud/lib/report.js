// ثبت و پیگیری دستی گزارش تخلف؛ ارسال گزارش فقط از مسیر رسمی و با اقدام صاحب اکانت انجام می‌شود.
import { ownerId, all, get, run, now, esc, btn, kb, panel, answer, edit, send, kvSet, kvDel, kvGet } from './kit.js';

const REASONS = [
  ['extortion','اخاذی و تهدید'],
  ['scam','کلاهبرداری و جعل هویت'],
  ['private','انتشار اطلاعات یا تصاویر خصوصی'],
  ['violence','تهدید و خشونت'],
  ['other','سایر تخلفات جدی']
];
const validTarget = s => {
  const v=String(s||'').trim();
  if (v.length>300 || !/^https?:\/\/(?:t\.me|telegram\.me)\/[A-Za-z0-9_+./?=-]+$/i.test(v)) return '';
  return v;
};
const B=(t,d)=>btn(t,d,'');
const back=()=>[B('🔙 بازگشت','s:report')];

export async function reportHome() {
  const rows=await all('SELECT id,target,reason,status,ts FROM reports WHERE uid=:u ORDER BY id DESC LIMIT 8',{u:ownerId()});
  const names=Object.fromEntries(REASONS.map(x=>[x[0],x[1]]));
  const body=rows.length?rows.map(r=>`#${r.id} · ${names[r.reason]||r.reason} · ${r.status==='submitted'?'ثبت‌شده':'در انتظار اقدام'}\n${esc(r.target.slice(0,90))}`).join('\n\n'):'هنوز گزارشی ثبت نکرده‌ای.';
  return [panel('🛡 گزارش تخلف',[
    'لینک پست، کانال یا گروه را ثبت کن، نوع تخلف و توضیحات را مشخص کن و اکانتی را که می‌خواهی با آن بررسی کنی انتخاب کن.',
    '⚠️ ربات گزارش را به‌جای تو ارسال نمی‌کند؛ لینک را در تلگرام باز کن و از منوی Report گزارش رسمی را ثبت کن.',
    '', '📚 سوابق اخیر:', body
  ]),kb([B('➕ ثبت گزارش جدید','s:rpnew')],...[...rows.map(r=>[B(`🔎 گزارش #${r.id}`,`s:rpd:${r.id}`)]) ,back()])];
}
async function detail(id) {
  const r=await get('SELECT * FROM reports WHERE id=:i AND uid=:u',{i:Number(id),u:ownerId()});
  if(!r)return reportHome();
  const a=r.aid?await get('SELECT label,phone FROM accs WHERE aid=:a',{a:r.aid}):null;
  const reason=REASONS.find(x=>x[0]===r.reason)?.[1]||r.reason;
  const txt=panel(`🛡 گزارش #${r.id}`,[
    `🔗 لینک: ${esc(r.target)}`,
    `⚠️ نوع تخلف: ${reason}`,
    `📝 توضیحات: ${esc(r.notes||'—')}`,
    `📱 اکانت انتخابی: ${esc(a?.label||a?.phone|| (r.aid?'اکانت حذف‌شده':'انتخاب نشده'))}`,
    `📌 وضعیت: ${r.status==='submitted'?'ثبت‌شده توسط کاربر':'در انتظار ثبت رسمی'}`,
    '', 'برای ارسال گزارش: لینک را باز کن، منوی سه‌نقطه را بزن، Report را انتخاب کن و دلیل درست را مشخص کن.',
    'پس از ثبت در تلگرام، وضعیت این پرونده را دستی به‌روزرسانی کن.'
  ]);
  return [txt,kb([{text:'🔗 بازکردن لینک',url:r.target}], [btn('📖 راهنمای رسمی گزارش تلگرام', '', '', 'https://telegram.org/faq#q-what-if-i-see-illegal-content-on-telegram')], [B(r.status==='submitted'?'↩️ بازگشت به انتظار':'✅ گزارش را در تلگرام ثبت کردم',`s:rps:${r.id}`)],back())];
}
export async function reportCallback(q) {
  const [,act,arg]=String(q.data||'').split(':');
  if(!['report','rpnew','rpr','rpa','rpd','rps'].includes(act))return false;
  if(q.from.id!==ownerId()){await answer(q,'فقط مالک ربات.',true);return true;}
  if(act==='rpnew'){
    await kvSet(`st:${q.from.id}`,{a:'rp_target'},300);await answer(q);
    await send(q.message.chat.id,'لینک مستقیم پست، کانال یا گروه را بفرست (مثل https://t.me/channel/123). فقط لینک عمومی t.me پذیرفته می‌شود. «لغو» = انصراف.');
    return true;
  }
  if(act==='rpr'){
    const st=await kvGet(`rp:${q.from.id}`);
    const reason=REASONS.find(x=>x[0]===arg);
    if(!st?.target||!reason){await answer(q,'مرحله ثبت منقضی شده؛ دوباره شروع کن.',true);return true;}
    await kvSet(`rp:${q.from.id}`,{...st,reason:arg},300);
    await kvSet(`st:${q.from.id}`,{a:'rp_notes'},300);
    await answer(q);await send(q.message.chat.id,'توضیحات کوتاه و دقیق را بفرست (یا برای ردشدن از این مرحله بنویس: رد).');return true;
  }
  if(act==='rpa'){
    const st=await kvGet(`rp:${q.from.id}`);
    if(!st?.target||!st.reason){await answer(q,'مرحله ثبت منقضی شده.',true);return true;}
    const aid=Number(arg)||0;
    if(aid && !await get('SELECT aid FROM accs WHERE aid=:a AND ready=1 AND (until=0 OR until>:t)',{a:aid,t:now()})){await answer(q,'این اکانت آماده نیست.',true);return true;}
    const saved=await get('INSERT INTO reports(uid,aid,target,reason,notes,status,ts) VALUES(:u,:a,:t,:r,:n,:s,:ts) RETURNING id',{u:q.from.id,a:aid,t:st.target,r:st.reason,n:st.notes||'',s:'pending',ts:now()});
    await kvDel(`rp:${q.from.id}`);await kvDel(`st:${q.from.id}`);
    const id=Number(saved?.id||0);
    await answer(q,'پرونده ذخیره شد.');
    if(id){const [t,k]=await detail(id);await edit(q,t,k);}else{const [t,k]=await reportHome();await edit(q,t,k);}
    return true;
  }
  if(act==='rpd'){await answer(q);const [t,k]=await detail(arg);await edit(q,t,k);return true;}
  if(act==='rps'){
    const r=await get('SELECT id FROM reports WHERE id=:i AND uid=:u',{i:Number(arg),u:q.from.id});
    if(r)await run("UPDATE reports SET status=CASE WHEN status='submitted' THEN 'pending' ELSE 'submitted' END WHERE id=:i AND uid=:u",{i:Number(arg),u:q.from.id});
    await answer(q,'وضعیت به‌روزرسانی شد.');const [t,k]=await detail(arg);await edit(q,t,k);return true;
  }
  await answer(q);const [t,k]=await reportHome();await edit(q,t,k);return true;
}
export async function reportMessage(m,state){
  if(!state||!['rp_target','rp_notes'].includes(state.a)||m.from?.id!==ownerId())return false;
  const text=String(m.text||'').trim();
  if(/^(لغو|cancel)$/i.test(text)){await kvDel(`st:${m.from.id}`);await kvDel(`rp:${m.from.id}`);const [t,k]=await reportHome();await send(m.chat.id,t,k);return true;}
  if(state.a==='rp_target'){
    const target=validTarget(text);if(!target){await send(m.chat.id,'لینک معتبر عمومی t.me بفرست. نمونه: https://t.me/channel/123');return true;}
    await kvSet(`rp:${m.from.id}`,{target},300);await kvDel(`st:${m.from.id}`);
    const rows=REASONS.map(([id,label])=>[B(label,`s:rpr:${id}`)]);
    await send(m.chat.id,'نوع تخلف را انتخاب کن:',kb(...rows,[B('❌ لغو','s:report') ]));return true;
  }
  const st=await kvGet(`rp:${m.from.id}`);if(!st?.reason){await kvDel(`st:${m.from.id}`);return true;}
  await kvSet(`rp:${m.from.id}`,{...st,notes:/^(رد|skip|-)$/i.test(text)?'':text.slice(0,700)},300);
  await kvDel(`st:${m.from.id}`);
  const accs=await all("SELECT aid,label,phone FROM accs WHERE ready=1 AND session<>'' AND (until=0 OR until>:t) ORDER BY aid",{t:now()});
  const rows=accs.map(a=>[B(`📱 ${a.label||a.phone||'اکانت '+a.aid}`,`s:rpa:${a.aid}`)]);
  rows.push([B('بدون انتخاب اکانت', 's:rpa:0')], [B('❌ لغو','s:report')]);
  await send(m.chat.id,'اکانت موردنظر برای بررسی و ثبت دستی گزارش را انتخاب کن:',kb(...rows));return true;
}
