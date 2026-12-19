/**
 * خانه، سلامت و استراحت — پورت بخش home از life.py.
 * سلامت به‌صورت lazy و بر اساس زمان بازسازی می‌شود؛ state با CAS ذخیره می‌شود.
 * هزینه خانه/کار خانه در همان UPDATE با state اعمال می‌شود تا retry موجودی را دوبار تغییر ندهد.
 */
import { all,get,now,esc,panel,btn,kb } from './kit.js';
import { recordActivity } from './progression.js';
import { auditLedger } from './economy.js';
const HOME_UPS={
 bed:{title:'🛏 تخت راحتی',effect:'بازسازی جان +۱۲٪ در هر سطح',base:120},
 tv:{title:'📺 سینمای خانگی',effect:'افزایش عشق قرارها و گفت‌وگو +۵٪ در هر سطح',base:150},
 cab:{title:'🗄 کمد دارو',effect:'تخفیف داروخانه ۳٪ در هر سطح',base:200},
 safe:{title:'🔐 گاوصندوق',effect:'کاهش غارت هنگام مرگ ۶٪ در هر سطح',base:250}
};
const maxHp=level=>100+5*(Math.max(1,Number(level)||1)-1);
const fresh=()=>({hp:null,hp_at:0,dead_until:0,protect_until:0,rest_until:0,cd:{},buffs:{},stats:{chores:0,kills:0,deaths:0,shots:0,hits:0,damage:0,loot:0},home:{bed:0,tv:0,cab:0,safe:0},weapons:[],equipped:null,ammo:{},ammo_pref:'std',vest:null,meds:{},last_kill:{}});
const parse=s=>{try{return JSON.parse(s||'{}')||{};}catch{return {}; }};
const merge=raw=>{const s=parse(raw),d=fresh();for(const [k,v] of Object.entries(d)){if(s[k]===undefined)s[k]=v;else if(v&&typeof v==='object'&&!Array.isArray(v))s[k]={...v,...(s[k]||{})};}return s;};
const upgradeCost=(key,level)=>Math.max(1,Math.round(HOME_UPS[key].base*1.6**level));
const dur=s=>s>=3600?`${Math.floor(s/3600)} ساعت و ${Math.floor(s%3600/60)} دقیقه`:s>=60?`${Math.ceil(s/60)} دقیقه`:`${Math.max(1,s)} ثانیه`;
async function user(uid){return get('SELECT id,name,level,money,diamonds,life_state,relationship_state FROM users WHERE id=:i',{i:uid});}
function regen(st,level,t){
 const mx=maxHp(level);
 if(st.hp===null||st.hp===undefined){st.hp=mx;st.hp_at=t;}
 if(st.dead_until){
  if(t>=st.dead_until){st.hp=Math.max(1,Math.floor(mx*.5));st.protect_until=Math.max(st.protect_until,st.dead_until+900);st.dead_until=0;st.hp_at=t;}
  else{st.hp=0;st.hp_at=t;return st;}
 }
 const from=Number(st.hp_at)||t,elapsed=Math.max(0,t-from);
 if(elapsed){
  let rate=mx*.006/60*(1+.12*(Number(st.home.bed)||0));
  if(Number(st.buffs.vitamin)>t)rate*=1.5;
  const restEnd=Number(st.rest_until)||0;
  let gain=0;
  if(restEnd>from){const restSec=Math.max(0,Math.min(t,restEnd)-from);gain+=restSec*rate*3;gain+=Math.max(0,elapsed-restSec)*rate;}
  else gain=elapsed*rate;
  st.hp=Math.min(mx,Math.floor(st.hp+gain));st.hp_at=t;
 }
 st.hp=Math.max(0,Math.min(mx,Math.floor(st.hp)));return st;
}
async function mutate(uid,fn){
 for(let attempt=0;attempt<6;attempt++){
  const u=await user(uid);if(!u)return {ok:false,message:'پروفایل پیدا نشد.'};
  const old=String(u.life_state||'{}'),s=merge(old),t=now();regen(s,Number(u.level)||1,t);
  const out=fn(s,u,t);if(out?.error)return {ok:false,message:out.message};
  const rows=await all('UPDATE users SET life_state=:v WHERE id=:i AND life_state=:old RETURNING id',{v:JSON.stringify(s),i:uid,old});
  if(rows.length)return {ok:true,result:out,state:s,user:u,old};
 }
 return {ok:false,message:'وضعیت خانه هم‌زمان تغییر کرد؛ دوباره امتحان کن.'};
}
async function persistRegen(uid){
 for(let i=0;i<4;i++){
  const u=await user(uid);if(!u)return null;
  const old=String(u.life_state||'{}'),s=merge(old);regen(s,Number(u.level)||1,now());
  const v=JSON.stringify(s);if(v===old)return {u,s};
  const rows=await all('UPDATE users SET life_state=:v WHERE id=:i AND life_state=:old RETURNING id',{v,i:uid,old});
  if(rows.length)return {u,s};
 }
 const u=await user(uid);return u?{u,s:merge(u.life_state)}:null;
}
export async function homeView(uid,name='بازیکن'){
 const data=await persistRegen(uid);if(!data)return [panel('🏠 خانه',['پروفایل پیدا نشد.']),kb([btn('🏠 منو',`q:${uid}:menu`,'')])];
 const {u,s}=data,lv=Number(u.level)||1,mx=maxHp(lv),comfort=Object.values(s.home).reduce((a,b)=>a+(Number(b)||0),0),rel=parse(u.relationship_state),partner=rel.partner_id?rel.partner_id:null;
 const dead=s.dead_until>now(),rest=s.rest_until>now(),hp=Math.floor(s.hp),pct=Math.floor(hp/mx*100);
 const bar='🟩'.repeat(Math.round(pct/10))+'⬜'.repeat(10-Math.round(pct/10));
 const lines=[`⭐ سطح: ${lv} · 🛋 راحتی خانه: ${comfort}/40`,`❤️ سلامتی: ${bar} <b>${hp}/${mx}</b>`,dead?`💀 زنده‌شدن تا ${dur(s.dead_until-now())}`:rest?`😴 استراحت تا ${dur(s.rest_until-now())}`:'🟢 وضعیت سلامت پایدار',`💞 رابطه: ${partner?'در رابطه':'مجرد'}`,`💰 پول: ${Number(u.money)||0} · 💎 الماس: ${Number(u.diamonds)||0}`,'','خانه چهار ارتقا دارد: تخت، سینمای خانگی، کمد دارو و گاوصندوق.'];
 const rows=[[btn('😴 استراحت ۴۵ دقیقه',`h:${uid}:rest`,'primary'),btn('🧹 کار خانه',`h:${uid}:chore`,'success')],[btn('🔧 ارتقای خانه',`h:${uid}:up`,'primary'),btn('💞 رابطه',`rel:${uid}:view`,'')],[btn('🐾 حیوانات',`q:${uid}:pets`),btn('🏙 شهر',`q:${uid}:city`,'')],[btn('🏠 منو',`q:${uid}:menu`,'')]];
 return [panel(`🏠 خانه ${esc(name)}`,lines),kb(...rows)];
}
export async function homeUpgradeView(uid,name='بازیکن'){
 const data=await persistRegen(uid);if(!data)return homeView(uid,name);
 const {s}=data,lines=[],rows=[];
 for(const [key,v] of Object.entries(HOME_UPS)){
  const level=Number(s.home[key])||0,cost=upgradeCost(key,level);
  lines.push(`${v.title}: سطح ${level}/10 · ${v.effect}`,level>=10?'حداکثر سطح باز شده.':`هزینه ارتقای بعدی: ${cost} پول`);
  if(level<10)rows.push([btn(`ارتقای ${v.title.split(' ').slice(1).join(' ')} · ${cost}`,`h:${uid}:upgrade:${key}`,'success')]);
 }
 rows.push([btn('↩️ خانه',`h:${uid}:main`,'')]);
 return [panel('🔧 ارتقای خانه',lines),kb(...rows)];
}
export async function homeAction(uid,action,key=''){
 if(action==='main'){const [t,k]=await homeView(uid);return {ok:true,text:t,keyboard:k};}
 if(action==='up'){const [t,k]=await homeUpgradeView(uid);return {ok:true,text:t,keyboard:k};}
 if(action==='rest'){
  const r=await mutate(uid,(s,u,t)=>{
   if(s.dead_until>t)return {error:true,message:'💀 ساقی مرده؛ ابتدا باید زنده شود.'};
   if(s.rest_until>t)return {error:true,message:`😴 در حال استراحت هستی؛ ${dur(s.rest_until-t)} باقی مانده.`};
   const left=Math.max(0,(Number(s.cd.rest)||0)-t);if(left)return {error:true,message:`⏳ استراحت بعدی تا ${dur(left)} دیگر.`};
   s.rest_until=t+2700;s.cd.rest=t+10800;return {message:'😴 استراحت ۴۵ دقیقه‌ای شروع شد؛ بازسازی جان سه برابر می‌شود.'};
  });
  const [text,keyboard]=await homeView(uid);return {...r,message:r.result?.message||'',text,keyboard};
 }
 if(action==='chore'){
  const u=await user(uid);if(!u)return {ok:false,message:'پروفایل پیدا نشد.'};
  const amount=Math.max(1,Math.floor((6+(Number(u.level)||1)*.9)*(.8+Math.random()*.6)));
  const old=String(u.life_state||'{}'),s=merge(old),t=now();regen(s,Number(u.level)||1,t);
  if(s.dead_until>t)return {ok:false,message:'💀 ساقی مرده.'};
  const left=Math.max(0,(Number(s.cd.chore)||0)-t);if(left)return {ok:false,message:`⏳ ${dur(left)} دیگر.`};
  const mx=maxHp(u.level);if(s.hp<mx*.1)return {ok:false,message:'🤕 جان کافی نداری؛ استراحت کن.'};
  s.hp=Math.max(1,s.hp-Math.max(2,Math.floor(mx*.04)));s.hp_at=t;s.cd.chore=t+1200;s.stats.chores=(Number(s.stats.chores)||0)+1;
  const rows=await all('UPDATE users SET money=money+:n,life_state=:v WHERE id=:i AND life_state=:old RETURNING id',{n:amount,v:JSON.stringify(s),i:uid,old});
  if(!rows.length)return {ok:false,message:'کار خانه هم‌زمان تغییر کرد؛ دوباره امتحان کن.'};
  await auditLedger(uid,'money',amount,'home_chore');
  try{await recordActivity(uid,'home_chore',1,1);}catch{}
  const [text,keyboard]=await homeView(uid);return {ok:true,message:`🧹 کار خانه انجام شد؛ +${amount} پول و کمی خستگی.`,text,keyboard};
 }
 if(action==='upgrade'){
  if(!HOME_UPS[key])return {ok:false,message:'ارتقای نامعتبر است.'};
  const u=await user(uid);if(!u)return {ok:false,message:'پروفایل پیدا نشد.'};
  const old=String(u.life_state||'{}'),s=merge(old),level=Number(s.home[key])||0;
  if(level>=10)return {ok:false,message:'این بخش به سطح ۱۰ رسیده است.'};
  const cost=upgradeCost(key,level);s.home[key]=level+1;
  const rows=await all('UPDATE users SET money=money-:cost,life_state=:v WHERE id=:i AND money>=:cost AND life_state=:old RETURNING id',{cost,v:JSON.stringify(s),i:uid,old});
  if(!rows.length)return {ok:false,message:`برای ارتقا ${cost} پول لازم داری یا وضعیت تغییر کرده است.`};
  await auditLedger(uid,'money',-cost,`home_upgrade_${key}`);
  const [text,keyboard]=await homeUpgradeView(uid);return {ok:true,message:`🏡 ${HOME_UPS[key].title} به سطح ${level+1} رسید.`,text,keyboard};
 }
 return {ok:false,message:'عملیات خانه نامعتبر است.'};
}
export async function homeCallback(q){
 const [kind,owner,action,key]=String(q.data||'').split(':');if(kind!=='h')return {handled:false};
 if(Number(owner)!==q.from.id)return {handled:true,message:'این خانه برای تو نیست.',alert:true};
 const r=await homeAction(q.from.id,action,key);
 return {handled:true,message:r.message||'',alert:!r.ok,text:r.text,keyboard:r.keyboard};
}

// Exported synchronization boundary for arena and other health-aware systems.
export async function syncLifeState(uid){const r=await persistRegen(uid);return r?.s||null;}
