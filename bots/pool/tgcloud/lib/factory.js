/**
 * کارخانه تولیدی — پورت factory_menu / factory_callback / _factory_income از features.py.
 * درآمد هر ساعت = factory_level * 10، ذخیره محدود و برداشت اتمیک.
 * ساخت و ارتقا با هزینه و زمان افزایشی انجام می‌شود؛ main فقط بعد از پایان زمان سطح را می‌گیرد.
 */
import { all,get,now,esc,panel,btn,kb } from './kit.js';
import { recordActivity } from './progression.js';
import { auditLedger } from './economy.js';
const parse=s=>{try{return JSON.parse(s||'{}')||{};}catch{return {}; }};
const costFor=level=>level===0?2000:Math.round(2000*1.6**level);
const timeFor=level=>level===0?3600:Math.round(3600*1.3**level);
const capFor=(level,playerLevel)=>Math.min(200000,3000+level*3000+playerLevel*500);
const skipCost=seconds=>Math.max(1,Math.ceil(Math.max(0,seconds)/21600));
async function row(uid){return get('SELECT id,name,level,money,diamonds,factory_level,factory_unclaimed,factory_last_income,factory_state FROM users WHERE id=:i',{i:uid});}
async function finalize(uid,u,state){
 if(!state.building||Number(state.ready_at)>now())return {u,state,done:false};
 const target=Math.max(1,Number(state.target)||Number(u.factory_level)+1);
 const next={building:false,started_at:0,ready_at:0,target};
 const r=await all('UPDATE users SET factory_level=:level,factory_state=:v,factory_last_income=:t WHERE id=:i AND factory_state=:old RETURNING id',{level:target,v:JSON.stringify(next),t:now(),i:uid,old:String(u.factory_state||'{}')});
 if(!r.length)return {u:await row(uid),state:parse((await row(uid))?.factory_state),done:false};
 return {u:await row(uid),state:next,done:true};
}
export async function syncFactoryIncome(uid){
 for(let attempt=0;attempt<5;attempt++){
  let u=await row(uid);if(!u)return null;
  const level=Number(u.factory_level)||0,t=now(),last=Number(u.factory_last_income)||0;
  if(level<=0){if(!last)await all('UPDATE users SET factory_last_income=:t WHERE id=:i AND factory_last_income=0',{t,i:uid});return u;}
  if(!last){await all('UPDATE users SET factory_last_income=:t WHERE id=:i AND factory_last_income=0',{t,i:uid});continue;}
  const elapsed=Math.max(0,t-last),earned=Math.floor(elapsed/3600*level*10);
  if(earned<=0)return u;
  const current=Math.max(0,Number(u.factory_unclaimed)||0),cap=capFor(level,Number(u.level)||1),credited=Math.min(earned,Math.max(0,cap-current));
  const r=await all('UPDATE users SET factory_unclaimed=:next,factory_last_income=:t WHERE id=:i AND factory_last_income=:last AND factory_unclaimed=:current RETURNING id',{next:current+credited,t,i:uid,last,current});
  if(r.length)return await row(uid);
 }
 return row(uid);
}
export async function factoryView(uid,name='بازیکن'){
 await syncFactoryIncome(uid);
 let u=await row(uid);if(!u)return [panel('🏭 کارخانه',['پروفایل پیدا نشد.']),kb([btn('🏠 منو',`q:${uid}:menu`,'')])];
 let state=parse(u.factory_state),done=await finalize(uid,u,state);
 if(done.done){u=done.u;state=done.state;}
 const level=Number(u.factory_level)||0,playerLevel=Number(u.level)||1,unclaimed=Number(u.factory_unclaimed)||0,cap=capFor(level,playerLevel);
 const lines=[],rows=[];
 if(state.building){
  const rem=Math.max(0,Number(state.ready_at)-now());
  lines.push(`🏗 سطح مقصد: ${state.target}`,`⏳ زمان باقی‌مانده: ${rem} ثانیه`,`💎 هزینه اتمام فوری: ${skipCost(rem)} الماس`);
  if(rem>0)rows.push([btn(`💎 اتمام فوری (${skipCost(rem)} الماس)`,`fc:${uid}:skip`,'success')]);
  else rows.push([btn('✅ تکمیل ساخت',`fc:${uid}:finish`,'success')]);
 }else if(level===0&&playerLevel<10){
  lines.push('🔒 کارخانه در سطح ۱۰ باز می‌شود.',`سطح فعلی تو: ${playerLevel}`,'پس از بازشدن، ساخت اولیه ۲۰۰۰ پول و یک ساعت زمان می‌خواهد.');
 }else{
  if(level===0)lines.push('🏭 کارخانه هنوز ساخته نشده است.','ساخت اولیه: ۲٬۰۰۰ پول و ۱ ساعت زمان.');
  else lines.push(`⭐ سطح کارخانه: <b>${level}</b>`,`⚙️ درآمد: <b>${level*10}</b> پول در ساعت`,`💰 درآمد آماده: <b>${unclaimed.toLocaleString('en-US')}/${cap.toLocaleString('en-US')}</b>`);
  if(level>0)lines.push(`⬆️ هزینه ارتقای بعدی: ${costFor(level).toLocaleString('en-US')} پول`,`⏱ زمان ارتقای بعدی: ${timeFor(level)} ثانیه`);
  if(unclaimed>0)rows.push([btn(`💵 برداشت ${unclaimed.toLocaleString('en-US')} پول`,`fc:${uid}:collect`,'success')]);
  rows.push([btn(level===0?'🏗 ساخت کارخانه (۲۰۰۰ پول)':'⬆️ ارتقای کارخانه',`fc:${uid}:build`,'primary')]);
 }
 rows.push([btn('🏙️ بازگشت به شهر',`q:${uid}:city`,'')]);
 return [panel(`🏭 کارخانه ${esc(name)}`,lines),kb(...rows)];
}
export async function factoryAction(uid,action){
 await syncFactoryIncome(uid);
 let u=await row(uid);if(!u)return {ok:false,message:'پروفایل پیدا نشد.'};
 let state=parse(u.factory_state),done=await finalize(uid,u,state);if(done.done){u=done.u;state=done.state;}
 const level=Number(u.factory_level)||0,playerLevel=Number(u.level)||1,t=now();
 if(action==='build'){
  if(level===0&&playerLevel<10)return {ok:false,message:'کارخانه از سطح ۱۰ باز می‌شود.'};
  if(state.building)return {ok:false,message:'ساخت یا ارتقای قبلی هنوز تمام نشده است.'};
  const cost=costFor(level),seconds=timeFor(level),next={building:true,started_at:t,ready_at:t+seconds,target:level+1};
  const r=await all('UPDATE users SET money=money-:cost,factory_state=:v WHERE id=:i AND money>=:cost AND factory_state=:old RETURNING id',{cost,v:JSON.stringify(next),i:uid,old:String(u.factory_state||'{}')});
   if(r.length)await auditLedger(uid,'money',-cost,level===0?'factory_build':'factory_upgrade');
  return r.length?{ok:true,message:`🏗 ساخت/ارتقای کارخانه شروع شد؛ ${cost.toLocaleString('en-US')} پول هزینه شد و ${seconds} ثانیه زمان می‌برد.`}:{ok:false,message:'پول کافی نیست یا وضعیت ساخت هم‌زمان تغییر کرده است.'};
 }
 if(action==='finish'){
  if(!state.building)return {ok:false,message:'ساختی در حال انجام نیست.'};
  if(state.ready_at>t)return {ok:false,message:`⏳ هنوز ${Math.ceil(state.ready_at-t)} ثانیه باقی مانده.`};
  const r=await finalize(uid,u,state);return r.done?{ok:true,message:`🎉 کارخانه به سطح ${r.u.factory_level} رسید.`}:{ok:false,message:'تکمیل ساخت هم‌زمان تغییر کرده؛ دوباره باز کن.'};
 }
 if(action==='skip'){
  if(!state.building)return {ok:false,message:'ساختی در حال انجام نیست.'};
  const rem=Math.max(0,state.ready_at-t);if(!rem)return factoryAction(uid,'finish');
  const cost=skipCost(rem),target=Number(state.target)||level+1,next={building:false,started_at:0,ready_at:0,target};
  const r=await all('UPDATE users SET diamonds=diamonds-:cost,factory_level=:target,factory_state=:v,factory_last_income=:t WHERE id=:i AND diamonds>=:cost AND factory_state=:old RETURNING id',{cost,target,v:JSON.stringify(next),t,i:uid,old:String(u.factory_state||'{}')});
   if(r.length)await auditLedger(uid,'diamonds',-cost,'factory_skip');
  return r.length?{ok:true,message:`⚡ کارخانه فوراً به سطح ${target} رسید؛ ${cost} الماس مصرف شد.`}:{ok:false,message:`برای اتمام فوری ${cost} الماس لازم داری یا وضعیت ساخت تغییر کرده است.`};
 }
 if(action==='collect'){
  const amount=Number(u.factory_unclaimed)||0;if(amount<=0)return {ok:false,message:'هنوز درآمدی برای برداشت نداری.'};
  const r=await all('UPDATE users SET money=money+factory_unclaimed,factory_unclaimed=0 WHERE id=:i AND factory_unclaimed=:amount RETURNING id',{i:uid,amount});
   if(r.length)await auditLedger(uid,'money',amount,'factory_collect');
  if(!r.length)return {ok:false,message:'برداشت هم‌زمان انجام شد؛ دوباره وضعیت را ببین.'};
  try{await recordActivity(uid,'factory_collect',1,1);}catch{}
  return {ok:true,message:`💵 ${amount.toLocaleString('en-US')} پول از کارخانه برداشت شد.`};
 }
 return {ok:false,message:'عملیات کارخانه نامعتبر است.'};
}
export async function factoryCallback(q){
 const [kind,owner,action]=String(q.data||'').split(':');
 if(kind!=='fc')return {handled:false};
 if(Number(owner)!==q.from.id)return {handled:true,message:'این پنل کارخانه برای تو نیست.',alert:true};
 const r=action==='view'?{ok:true,message:''}:await factoryAction(q.from.id,action),[t,k]=await factoryView(q.from.id,q.from.first_name||'بازیکن');
 return {handled:true,message:r.message,alert:!r.ok,text:t,keyboard:k};
}
