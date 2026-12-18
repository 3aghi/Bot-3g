/**
 * مأموریت‌های روزانه — پورت مستقیم ساختار مرکزی missions.py.
 * 53 فعالیت پایه × 12 سبک = 636 تعریف مأموریت؛ هر بازیکن روزانه 30 مورد می‌گیرد.
 * انتخاب برای هر بازیکن/روز deterministic است، سطح و سقف هدف بررسی می‌شود،
 * فقط مأموریت فعال پیشرفت می‌کند و Claim با یک UPDATE شرطی، پاداش را دقیقاً یک‌بار می‌دهد.
 */
import { all, get, now, tehranDay, esc, panel, btn, kb } from './kit.js';
import { LEVEL_XP } from './progression_rules.js';
import { auditLedger } from './economy.js';

const BASE = [["💰 ۳ بار پول بگیر","money",3,1],["💰 ۵ بار پول بگیر","money",5,1],["💰 ۸ بار پول بگیر","money",8,1],["💰 ۱۲ بار پول بگیر","money",12,1],["💰 ۱۵ بار پول بگیر","money",15,1],["💰 ۲۰ بار پول بگیر","money",20,1],["🎮 ۱ بازی را کامل کن","game_finish",1,1],["🎮 ۲ بازی را کامل کن","game_finish",2,1],["🎮 ۳ بازی را کامل کن","game_finish",3,1],["🎮 ۵ بازی را کامل کن","game_finish",5,1],["🎮 ۸ بازی را کامل کن","game_finish",8,1],["🎲 ۳ بار تاس بازی کن","dice_play",3,1],["🎲 ۵ بار تاس بازی کن","dice_play",5,1],["🎲 ۸ بار تاس بازی کن","dice_play",8,1],["🎲 ۱۲ بار تاس بازی کن","dice_play",12,1],["🍔 ۱ غذای کافه بخور","food_eat",1,1],["🍔 ۲ غذای کافه بخور","food_eat",2,1],["🍔 ۳ غذای کافه بخور","food_eat",3,1],["🍔 ۵ غذای کافه بخور","food_eat",5,1],["🏙️ ۱ بار شهر من را باز کن","city_open",1,1],["🏙️ ۲ بار شهر من را باز کن","city_open",2,1],["🐾 ۲ بار با حیوانات تعامل کن","pet_action",2,1],["🐾 ۳ بار با حیوانات تعامل کن","pet_action",3,1],["🐾 ۵ بار با حیوانات تعامل کن","pet_action",5,1],["🐾 ۸ بار با حیوانات تعامل کن","pet_action",8,1],["💸 ۱ انتقال پول موفق انجام بده","transfer",1,1],["💸 ۲ انتقال پول موفق انجام بده","transfer",2,1],["💎 ۱ انتقال الماس موفق انجام بده","diamond_transfer",1,1],["📈 ۱ معامله Trade کامل کن","trade",1,1],["📈 ۲ معامله Trade کامل کن","trade",2,1],["📈 ۳ معامله Trade کامل کن","trade",3,1],["📈 ۵ معامله Trade کامل کن","trade",5,1],["👥 ۱ بازیکن را وارد لابی کن","lobby_join",1,1],["👥 ۲ بازیکن را وارد لابی کن","lobby_join",2,1],["🏆 ۱ برد چندنفره بگیر","multiplayer_win",1,1],["🏆 ۲ برد چندنفره بگیر","multiplayer_win",2,1],["🏆 ۳ برد چندنفره بگیر","multiplayer_win",3,1],["🔥 ۱ زنجیره برد تاس کامل کن","dice_chain",1,1],["💖 ۱ تعامل دوست‌دختر انجام بده","girlfriend",1,1],["💖 ۲ تعامل دوست‌دختر انجام بده","girlfriend",2,1],["🏪 ۱ خرید از مغازه انجام بده","buy",1,1],["🏪 ۲ خرید از مغازه انجام بده","buy",2,1],["🏪 ۱ فروش در مغازه انجام بده","sell",1,1],["🏪 ۲ فروش در مغازه انجام بده","sell",2,1],["🎫 ۱ رویداد را کامل کن","event",1,1],["🎫 ۲ فعالیت رویداد انجام بده","event",2,1],["🤝 ۱ تعامل اجتماعی انجام بده","social",1,1],["🤝 ۲ تعامل اجتماعی انجام بده","social",2,1],["⭐ ۱۵ XP کسب کن","xp",15,1],["⭐ ۳۰ XP کسب کن","xp",30,1],["⭐ ۵۰ XP کسب کن","xp",50,1],["🎟️ ۱ بلیت به دست بیاور","ticket",1,1],["🎟️ ۲ بلیت به دست بیاور","ticket",2,1]];
const STYLES = ['تمرین روزانه','چالش سریع','چالش پیوسته','🗺 پیشرفت','هدف امروز','مرحله مهارتی','چالش دقیق','ماموریت ویژه','رکورد روزانه','هدف طلایی','چالش حرفه‌ای','مسیر پاداش'];
const EVENT_LEVEL = {money:1,game_finish:1,dice_play:1,lobby_join:1,multiplayer_win:1,dice_chain:1,transfer:1,diamond_transfer:1,girlfriend:1,xp:1,mission:2,city_open:3,buy:3,sell:3,food_eat:3,social:3,trade:5,event:5,ticket:5,pet_action:6,pet:6};
export const MISSION_POOL = Object.freeze(BASE.flatMap(([title,event,target,reward])=>STYLES.map((style,i)=>({
  title:`${title} — ${style}`,event,target:Math.max(1,Math.round(target*(1+Math.floor(i/4)*0.5))),
  reward,min_level:(EVENT_LEVEL[event]||1)+(i>=8?1:0)+(i>=10?1:0)
}))));
export const MISSION_CATALOG_SIZE = MISSION_POOL.length;
export const DAILY_MISSION_COUNT = 30;
const targetCap = level => Math.min(250,8+level*4+Math.max(0,level-5)*8);
const tehranDate = () => {
  const p=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
  const v=Object.fromEntries(p.map(x=>[x.type,x.value])); return `${v.year}-${v.month}-${v.day}`;
};
const hash = s => {let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;};
const rngFor = seed => {let x=hash(seed)||1;return ()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296;};};
function pick(uid,date,level){
  const pool=MISSION_POOL.filter(m=>level>=m.min_level&&m.target<=targetCap(level));
  const rnd=rngFor(`${uid}:${date}:mission-catalog-v3`);
  for(let i=pool.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]];}
  const chosen=[],seen=new Set();
  for(const m of pool){if(seen.has(m.event))continue;chosen.push(m);seen.add(m.event);if(chosen.length>=DAILY_MISSION_COUNT)break;}
  if(chosen.length<DAILY_MISSION_COUNT){for(const m of pool){if(chosen.length>=DAILY_MISSION_COUNT)break;if(!chosen.includes(m))chosen.push(m);}}
  return chosen.slice(0,DAILY_MISSION_COUNT).map((m,i)=>({
    id:`${date}:catalog:${i}:${hash(JSON.stringify(m)).toString(16)}`,
    title:m.title,event:m.event,target:m.target,progress:0,reward:1,claimed:false,
    unlocked:i===0,min_level:m.min_level,chain:m.event==='dice_chain'?{dice:0,win:0}:undefined
  }));
}
const parseState = raw => {try{const x=JSON.parse(raw||'{}');return x&&typeof x==='object'?x:{};}catch{return {};}};
async function readUser(uid){return get('SELECT id,name,xp,level,mission_state,diamonds,tickets,common_chests FROM users WHERE id=:i',{i:uid});}
export async function ensureDailyMissions(uid){
  for(let attempt=0;attempt<5;attempt++){
    const u=await readUser(uid);if(!u)return null;
    const state=parseState(u.mission_state),date=tehranDate();
    if(state.date===date&&Array.isArray(state.missions)&&state.missions.length===DAILY_MISSION_COUNT)return state;
    const next={date,missions:pick(uid,date,Math.max(1,Number(u.level)||1))};
    const old=String(u.mission_state||'{}'),value=JSON.stringify(next);
    const changed=await all('UPDATE users SET mission_state=:v WHERE id=:i AND mission_state=:old RETURNING id',{v:value,i:uid,old});
    if(changed.length)return next;
  }
  throw new Error('mission state changed repeatedly; retry the action');
}
export async function progressMissions(uid,event,amount=1){
  const n=Math.max(0,Math.min(100000,Math.trunc(Number(amount)||0)));if(!n)return false;
  const aliases=['daily_login','work','saqi_collect','farm_sell','factory_collect','home_chore'].includes(event)?['money']:[];
  if(event==='social')aliases.push('girlfriend');
  const events=[event,...aliases,...(event==='farm_sell'?['sell']:[])];
  for(let attempt=0;attempt<5;attempt++){
    const u=await readUser(uid);if(!u)return false;
    const state=parseState(u.mission_state),date=tehranDate();
    if(state.date!==date||!Array.isArray(state.missions)||state.missions.length!==DAILY_MISSION_COUNT){await ensureDailyMissions(uid);continue;}
    const next=JSON.parse(JSON.stringify(state));let changed=false;
    for(const m of next.missions){
      if(!m.unlocked||m.claimed)continue;
      if(events.includes(m.event)){const before=m.progress;m.progress=Math.min(m.target,m.progress+n);changed ||= m.progress!==before;}
      if(m.event==='dice_chain'){
        m.chain=m.chain||{dice:0,win:0};
        if(event==='dice_play')m.chain.dice=Math.min(3,m.chain.dice+n);
        if(event==='multiplayer_win')m.chain.win=1;
        const v=m.chain.dice>=3&&m.chain.win?1:0;changed ||= m.progress!==v;m.progress=v;
      }
    }
    if(!changed)return false;
    const old=String(u.mission_state||'{}'),value=JSON.stringify(next);
    if((await all('UPDATE users SET mission_state=:v WHERE id=:i AND mission_state=:old RETURNING id',{v:value,i:uid,old})).length)return true;
  }
  return false;
}
export async function missionView(uid,name='بازیکن'){
  const state=await ensureDailyMissions(uid);if(!state)return [panel('🎯 مأموریت‌ها',['پروفایل بازیکن پیدا نشد.']),kb([btn('🏠 منو',`q:${uid}:menu`,'')])];
  const u=await readUser(uid),ms=state.missions,active=ms.find(m=>m.unlocked&&!m.claimed),done=ms.filter(m=>m.claimed).length;
  const lines=[`📅 ${state.date}`,`🏅 پیشرفت روزانه: ${done}/30`,''];
  if(active){
    lines.push(`🎯 <b>${esc(active.title)}</b>`,`پیشرفت: <b>${active.progress}/${active.target}</b>`,active.progress>=active.target?'🎁 آماده دریافت جایزه است.':'با انجام فعالیت‌های بازی پیشرفت کن.');
    lines.push('🎁 جایزه: 💎 ۱ الماس · 💰 ۲۰ پول · ⭐ ۵ XP · 🎟️ ۱ بلیت');
  }else lines.push('🏆 همهٔ ۳۰ مأموریت امروز تکمیل شده‌اند!');
  lines.push('',`💎 الماس: ${Number(u.diamonds)||0} · 🎟️ بلیت: ${Number(u.tickets)||0}`,'هر بار فقط یک مأموریت فعال است؛ با دریافت جایزه، مأموریت بعدی باز می‌شود.');
  const rows=[];
  if(active&&active.progress>=active.target)rows.push([btn('🎁 دریافت جایزه',`m:${uid}:claim:${ms.indexOf(active)}`,'success')]);
  rows.push([btn('🔄 تازه‌سازی',`q:${uid}:missions`),btn('🏠 منو',`q:${uid}:menu`,'')]);
  return [panel(`🎯 مأموریت‌های ${esc(name)}`,lines),kb(...rows)];
}
export async function claimMission(uid,index){
  const state=await ensureDailyMissions(uid),u=await readUser(uid);
  if(!state||!u)return {ok:false,message:'بازیکن پیدا نشد.'};
  const i=Number(index),m=state.missions[i];
  if(!Number.isInteger(i)||!m)return {ok:false,message:'ماموریت نامعتبر است.'};
  if(m.claimed)return {ok:false,message:'این جایزه قبلاً دریافت شده است.'};
  if(!m.unlocked)return {ok:false,message:'این مأموریت هنوز باز نشده است.'};
  if(m.progress<m.target)return {ok:false,message:'هنوز مأموریت کامل نشده است.'};
  const next=JSON.parse(JSON.stringify(state));next.missions[i].claimed=true;
  if(i+1<next.missions.length)next.missions[i+1].unlocked=true;
  const allDone=next.missions.every(x=>x.claimed),old=String(u.mission_state||'{}'),value=JSON.stringify(next);
  const cases=LEVEL_XP.slice(1).map((v,i)=>({v,level:i+2})).reverse().map(({v,level})=>`WHEN xp+5 >= ${v} THEN ${level}`).join(' ');
  const sql=`UPDATE users SET money=money+20,diamonds=diamonds+1,xp=xp+5,
    level=CASE ${cases} ELSE level END,tickets=tickets+1,
    common_chests=common_chests+${allDone?1:0},mission_state=:v
    WHERE id=:i AND mission_state=:old RETURNING money,diamonds,xp,level,tickets,common_chests`;
  const rows=await all(sql,{v:value,i:uid,old});
  if(!rows.length)return {ok:false,message:'وضعیت مأموریت هم‌زمان تغییر کرد؛ دوباره امتحان کن.'};
  await auditLedger(uid,'money',20,'daily_mission_reward');await auditLedger(uid,'diamonds',1,'daily_mission_reward');
  return {ok:true,message:'🎉 مأموریت کامل شد! 💎 +1 · 💰 +20 · ⭐ +5 XP · 🎟️ +1'+(allDone?' · 📦 صندوق معمولی +1':'')};
}
