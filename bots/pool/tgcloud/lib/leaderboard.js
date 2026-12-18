/**
 * رتبه‌بندی‌های بازی — جایگزین تک‌رتبهٔ پولی با چند جدول مستقل.
 * داده‌های JSON حیوان/نبرد در Node مرتب می‌شوند تا وابستگی اجباری به JSON1 در SQLite نباشد.
 */
import { all,esc,panel,btn,kb } from './kit.js';
const TYPES={
 wealth:'💰 ثروت',level:'⭐ سطح',xp:'✨ تجربه',activity:'⚡ فعالیت',pets:'🐾 کوین حیوانات',petxp:'🐕 تجربه حیوانات',combat:'⚔️ کشتار',groups:'👥 گروه‌ها',clans:'🛡 اتحادها'
};
const parse=s=>{try{return JSON.parse(s||'{}')||{};}catch{return {}; }};
async function rowsFor(type){
 if(type==='groups')return (await all('SELECT title,points,weekly_points FROM pool_groups ORDER BY points DESC LIMIT 10')).map(x=>({name:x.title,score:Number(x.points)||0,sub:`این هفته ${x.weekly_points||0}`}));
 if(type==='clans')return (await all('SELECT name,xp,treasury_points FROM pool_clans ORDER BY xp DESC LIMIT 10')).map(x=>({name:x.name,score:Number(x.xp)||0,sub:`خزانه ${x.treasury_points||0}`}));
 const users=await all('SELECT id,name,money,bank,xp,level,activity_total,pet_dog_coin,pet_cat_coin,pet_pigeon_coin,pet_frog_coin,pets_state,life_state FROM users WHERE id>0');
 const out=users.map(u=>{
  const pets=parse(u.pets_state).pets||{},life=parse(u.life_state),stats=life.stats||{};
  const petXp=Object.values(pets).reduce((n,p)=>n+(Number(p.xp)||0),0);
  const values={wealth:Number(u.money||0)+Number(u.bank||0),level:Number(u.level)||1,xp:Number(u.xp)||0,activity:Number(u.activity_total)||0,pets:Number(u.pet_dog_coin||0)+Number(u.pet_cat_coin||0)+Number(u.pet_pigeon_coin||0)+Number(u.pet_frog_coin||0),petxp:petXp,combat:Number(stats.kills)||0};
  return {name:u.name||String(u.id),score:values[type]||0,sub:`شناسه ${u.id}`};
 }).sort((a,b)=>b.score-a.score).slice(0,10);
 return out;
}
export async function leaderboardView(uid,type='wealth'){
 if(!TYPES[type])type='wealth';
 const rows=await rowsFor(type),lines=rows.length?rows.map((x,i)=>`${i+1}. <b>${esc(x.name)}</b> · <code>${Number(x.score).toLocaleString('en-US')}</code> · ${esc(x.sub||'')}`):['هنوز داده‌ای برای این رتبه‌بندی وجود ندارد.'];
 const keys=Object.keys(TYPES),buttons=[];
 for(let i=0;i<keys.length;i+=3)buttons.push(keys.slice(i,i+3).map(k=>btn(TYPES[k]+(k===type?' ✓':''),`lb:${uid}:${k}`,k===type?'success':'')));
 buttons.push([btn('🏠 منو',`q:${uid}:menu`,'')]);
 return [panel(`🏆 رتبه‌بندی · ${TYPES[type]}`,lines),kb(...buttons)];
}
export async function leaderboardCallback(q){
 const [kind,owner,type]=String(q.data||'').split(':');if(kind!=='lb')return {handled:false};
 if(Number(owner)!==q.from.id)return {handled:true,message:'این رتبه‌بندی برای تو نیست.',alert:true};
 const [text,keyboard]=await leaderboardView(q.from.id,type);
 return {handled:true,text,keyboard};
}
