/**
 * املاک و اجاره — پورت city_property_menu/city_prop_unlock/skip/collect از features.py.
 * خرید/کسر پول، اتمام فوری/کسر الماس و برداشت اجاره هرکدام با CAS در یک UPDATE انجام می‌شوند.
 * قفل هر ملک بر اساس تعداد دعوت‌های qualified است؛ دعوت خام هیچ قفلی را باز نمی‌کند.
 */
import { all,get,now,esc,panel,btn,kb } from './kit.js';
import { auditLedger } from './economy.js';
const TIERS=[
 ['house_1','اتاق مجردی',10,25,100,10],
 ['house_2','اتاق با تخت دو نفره',20,60,250,20],
 ['house_3','آپارتمان نقلی',30,120,550,40],
 ['house_4','واحد دو خوابه شیک',40,250,1000,70],
 ['house_5','پنت‌هاوس وسط شهر',50,450,1800,120],
 ['house_6','ویلای ساحلی',60,750,3000,180],
 ['house_7','برج مسکونی لوکس',70,1200,5000,240],
 ['house_8','مجتمع تجاری بزرگ',80,1800,8000,300],
 ['house_9','هتل ۵ ستاره بین‌المللی',90,2500,12000,360],
 ['house_10','شهرک اختصاصی ساقی',100,4000,18000,480]
];
const parse=s=>{try{return JSON.parse(s||'{}')||{};}catch{return {}; }};
const fresh=()=>({buildings:[],construction:{},unclaimed_rent:0,last_rent_at:0,last_rent_collect:0});
const merge=raw=>({...fresh(),...parse(raw),construction:{...fresh().construction,...(parse(raw).construction||{})}});
const cap=(count,level)=>Math.min(100000,2000+count*3000+(Number(level)||1)*250);
async function user(uid){return get('SELECT id,name,level,money,diamonds,referral_count,property_state FROM users WHERE id=:i',{i:uid});}
async function sync(uid){
 for(let i=0;i<6;i++){
  const u=await user(uid);if(!u)return null;
  const old=String(u.property_state||'{}'),s=merge(old),t=now(),count=s.buildings.length;
  const oldTotal=s.buildings.reduce((n,id)=>n+(TIERS.find(x=>x[0]===id)?.[3]||0),0);
  if(oldTotal>0&&s.last_rent_at){
   const elapsed=Math.max(0,t-Number(s.last_rent_at)),earned=Math.floor(elapsed/3600*oldTotal),limit=cap(count,u.level);
   if(earned>0){s.unclaimed_rent=Math.min(limit,(Number(s.unclaimed_rent)||0)+earned);s.last_rent_at=t;s.last_rent_collect=t;}
  }
  const idx=count,st=s.construction[String(idx)];
  if(st?.building&&Number(st.ready_at)<=t){
   s.buildings.push(TIERS[idx][0]);s.construction[String(idx)]={building:false,ready_at:0,target:idx+1};
   // New rent tier begins now; never backdate the new property's hourly rate.
   s.last_rent_at=t;
  }
  if(!s.last_rent_at)s.last_rent_at=t;
  const v=JSON.stringify(s);if(v===old)return {u,s};
  const rows=await all('UPDATE users SET property_state=:v WHERE id=:i AND property_state=:old RETURNING id',{v,i:uid,old});
  if(rows.length)return {u:{...u,property_state:v},s};
 }
 return null;
}
export async function propertyView(uid){
 const d=await sync(uid);if(!d)return [panel('🏘 املاک',['پروفایل پیدا نشد.']),kb([])];
 const {u,s}=d,invites=Number(u.referral_count)||0,count=s.buildings.length,total=s.buildings.reduce((n,id)=>n+(TIERS.find(x=>x[0]===id)?.[3]||0),0),limit=cap(count,u.level),lines=[
  `👥 هم‌شهری‌های معتبر: ${invites}`,
  `🔑 املاک فعال: ${count}/10`,
  `⚡ درآمد اجاره: ${total.toLocaleString('en-US')} پول/ساعت`,
  `💰 کرایه آماده: ${Number(s.unclaimed_rent||0).toLocaleString('en-US')}/${limit.toLocaleString('en-US')} پول`,
  '', '🏢 املاک فعال:',...(count?s.buildings.map(id=>{const x=TIERS.find(t=>t[0]===id);return x?`• ${x[1]} · ${x[3]} پول/ساعت`:'';}):['هنوز ملکی فعال نکرده‌ای.'])
 ];
 const rows=[];
 if(count<TIERS.length){
  const x=TIERS[count],st=s.construction[String(count)];
  lines.push('',`🎯 ملک بعدی: ${x[1]}`,`نیاز: ${x[2]} هم‌شهری معتبر · هزینه: ${x[4]} پول · زمان: ${x[5]} دقیقه`);
  if(st?.building&&st.ready_at>now()){
   const rem=st.ready_at-now(),skip=Math.max(1,Math.ceil(rem/600));
   lines.push(`🏗 در حال ساخت · باقی‌مانده: ${Math.ceil(rem/60)} دقیقه · اتمام فوری: ${skip} الماس`);
   rows.push([btn(`💎 اتمام فوری · ${skip} الماس`,`pr:${uid}:skip:${count}`,'success')]);
  }else if(invites<x[2])lines.push(`🔒 برای بازکردن قفل ${x[2]-invites} دعوت معتبر دیگر لازم داری.`);
  else rows.push([btn(`🔓 ساخت ملک · ${x[4]} پول`,`pr:${uid}:build`,'primary')]);
 }else lines.push('🎉 تمام ۱۰ ملک را فعال کرده‌ای.');
 rows.push([btn('💵 برداشت کرایه',`pr:${uid}:collect`,'success'),btn('📜 دعوت‌های معتبر',`pr:${uid}:refs`,'')],[btn('↩️ شهر',`q:${uid}:city`,'')]);
 return [panel('🏘 مدیریت اجاره املاک',lines),kb(...rows)];
}
export async function propertyAction(uid,action,index){
 if(action==='view'){const [text,keyboard]=await propertyView(uid);return {ok:true,text,keyboard};}
 if(action==='build'){
  const d=await sync(uid);if(!d)return {ok:false,message:'پروفایل پیدا نشد.'};
  const {u,s}=d,idx=s.buildings.length,x=TIERS[idx];if(!x)return {ok:false,message:'تمام املاک فعال شده‌اند.'};
  if(Number(u.referral_count)<x[2])return {ok:false,message:`برای ${x[1]} به ${x[2]} دعوت معتبر نیاز داری.`};
  const st=s.construction[String(idx)];if(st?.building&&st.ready_at>now())return {ok:false,message:'ساخت ملک قبلی هنوز تمام نشده است.'};
  if(Number(u.money)<x[4])return {ok:false,message:`برای ساخت ${x[1]} به ${x[4]} پول نیاز داری.`};
  s.construction[String(idx)]={building:true,started_at:now(),ready_at:now()+x[5]*60,target:idx+1};
  const rows=await all('UPDATE users SET money=money-:cost,property_state=:v WHERE id=:i AND money>=:cost AND property_state=:old RETURNING id',{cost:x[4],v:JSON.stringify(s),i:uid,old:String(u.property_state||'{}')});
  if(!rows.length)return {ok:false,message:'ساخت ملک هم‌زمان تغییر کرد یا پول کافی نیست.'};
  await auditLedger(uid,'money',-x[4],'property_build');
  const [text,keyboard]=await propertyView(uid);return {ok:true,message:`🏗 ساخت ${x[1]} شروع شد؛ ${x[5]} دقیقه زمان می‌برد.`,text,keyboard};
 }
 if(action==='skip'){
  const d=await sync(uid);if(!d)return {ok:false,message:'پروفایل پیدا نشد.'};
  const {u,s}=d,idx=Number(index),st=s.construction[String(idx)];
  if(idx!==s.buildings.length||!st?.building)return {ok:false,message:'ساخت این ملک فعال نیست.'};
  const rem=Math.max(0,Number(st.ready_at)-now());if(rem<=0){const x=TIERS[idx];s.buildings.push(x[0]);s.construction[String(idx)]={building:false,ready_at:0,target:idx+1};const rows=await all('UPDATE users SET property_state=:v WHERE id=:i AND property_state=:old RETURNING id',{v:JSON.stringify(s),i:uid,old:String(u.property_state||'{}')});if(!rows.length)return {ok:false,message:'وضعیت ساخت تغییر کرده است.'};const [text,keyboard]=await propertyView(uid);return {ok:true,message:'ملک آماده شد.',text,keyboard};}
  const cost=Math.max(1,Math.ceil(rem/600));if(Number(u.diamonds)<cost)return {ok:false,message:`برای اتمام فوری ${cost} الماس لازم داری.`};
  s.buildings.push(TIERS[idx][0]);s.construction[String(idx)]={building:false,ready_at:0,target:idx+1};s.last_rent_at=now();
  const rows=await all('UPDATE users SET diamonds=diamonds-:cost,property_state=:v WHERE id=:i AND diamonds>=:cost AND property_state=:old RETURNING id',{cost,v:JSON.stringify(s),i:uid,old:String(u.property_state||'{}')});
  if(!rows.length)return {ok:false,message:'اتمام فوری ملک هم‌زمان انجام نشد.'};
  await auditLedger(uid,'diamonds',-cost,'property_build_skip');
  const [text,keyboard]=await propertyView(uid);return {ok:true,message:`⚡ ملک فوراً ساخته شد؛ ${cost} الماس مصرف شد.`,text,keyboard};
 }
 if(action==='collect'){
  const d=await sync(uid);if(!d)return {ok:false,message:'پروفایل پیدا نشد.'};
  const {u,s}=d,amount=Math.floor(Number(s.unclaimed_rent)||0);if(amount<=0)return {ok:false,message:'هنوز کرایه‌ای برای برداشت نداری.'};
  s.unclaimed_rent=0;
  const rows=await all('UPDATE users SET money=money+:amount,property_state=:v WHERE id=:i AND property_state=:old RETURNING id',{amount,v:JSON.stringify(s),i:uid,old:String(u.property_state||'{}')});
  if(!rows.length)return {ok:false,message:'برداشت کرایه هم‌زمان انجام نشد.'};
  await auditLedger(uid,'money',amount,'property_rent_claim');
  const [text,keyboard]=await propertyView(uid);return {ok:true,message:`💰 ${amount} پول کرایه دریافت کردی.`,text,keyboard};
 }
 if(action==='refs'){
  const refs=await all("SELECT referred_id FROM pool_referrals WHERE referrer_id=:u AND status='qualified' ORDER BY created_at DESC LIMIT 50",{u:uid});
  const [text,keyboard]=await propertyView(uid);
  return {ok:true,text:panel('📜 هم‌شهری‌های معتبر',[...(refs.length?refs.map((x,i)=>`${i+1}. ${x.referred_id}`):['هنوز دعوت معتبر نداری.'])]),keyboard};
 }
 return {ok:false,message:'عملیات ملک نامعتبر است.'};
}
export async function propertyCallback(q){
 const [kind,owner,action,index]=String(q.data||'').split(':');if(kind!=='pr')return {handled:false};
 if(Number(owner)!==q.from.id)return {handled:true,message:'این املاک برای تو نیست.',alert:true};
 const r=await propertyAction(q.from.id,action,index);
 return {handled:true,message:r.message||'',alert:!r.ok,text:r.text,keyboard:r.keyboard};
}
