/**
 * سیستم حیوانات ساقی‌پول — هستهٔ مستقل چهار حیوان مطابق pets.py و food_system.py.
 *
 * چهار ارز حیوانات کاملاً جدا از پول/بانک و از یکدیگرند.
 * وضعیت حیوان + کیف کوین آن در یک UPDATE شرطی ذخیره می‌شود تا callback تکراری
 * یا درخواست هم‌زمان نتواند یک جایزه/غذا را دوبار مصرف یا ایجاد کند.
 *
 * پیاده‌سازی فعلی: خانه حیوانات، صدای حیوان، XP، گرسنگی، کوین مستقل،
 * ارتقای زمان‌دار، غذای خام، پخت، فروش و غذا دادن.
 * مهارت‌های جانبی و رویدادهای گروهی در فاز بعدی منتقل می‌شوند.
 */
import { all,get,now,esc,btn,kb,panel } from './kit.js';
import { recordActivity } from './progression.js';
import { auditLedger } from './economy.js';

export const PETS={
 'سگ':{emoji:'🐕',sound:'هاپ',coin:'pet_dog_coin',base:2,trait:'قدرت و وفاداری',phrase:'هاپ هاپ! 🐕 وقت کبابه رفیق؛ سگ گرسنه حوصله دردسر نداره!'},
 'پیشی':{emoji:'🐈',sound:'میو',coin:'pet_cat_coin',base:2,trait:'چابکی و خوش‌شانسی',phrase:'میو میو... 😼 شیرمو بده تا دوباره رئیس خونه بشم!'},
 'کفتر':{emoji:'🕊️',sound:'پو',coin:'pet_pigeon_coin',base:1,trait:'سرعت و کشف',phrase:'پو پو! 🕊️ گندم آماده‌ست؟ پرواز بدون سوخت ممنوعه!'},
 'قورباغه':{emoji:'🐸',sound:'قور',coin:'pet_frog_coin',base:1,trait:'شانس و جهش',phrase:'قور قور! 🐸 ملخ منو بده تا یه پرش خفن بزنم!'}
};
const ORDER=Object.keys(PETS);
const FOOD={
 'سگ':[['گوشت خام','🥩',5,24,2],['استخوان','🦴',3,16,1],['مرغ','🍗',6,28,2],['جگر','🥩',5,25,2],['سوسیس','🌭',5,23,2],['کباب سگ','🍖',7,34,3],['استیک','🥩',9,42,4],['خوراک پروتئینی','🍲',8,38,4],['غذای شاهانه','🍱',11,52,5],['ضیافت سگ','🍖',14,68,6]],
 'پیشی':[['شیر','🥛',3,16,1],['ماهی','🐟',5,25,2],['مرغ گربه','🍗',5,24,2],['تن ماهی','🥫',6,30,3],['گوشت نرم','🥩',6,28,3],['سوپ ماهی','🥣',7,34,3],['خوراک ویژه','🍲',8,39,4],['ماهی سلطنتی','🐟',10,50,5],['ضیافت پیشی','🍱',12,60,6],['شام افسانه‌ای','🍣',15,75,7]],
 'کفتر':[['گندم','🌾',2,10,1],['دانه ذرت','🌽',3,13,1],['ارزن','🌾',3,14,1],['جو','🌾',3,15,1],['دانه ویژه','🌱',4,19,2],['خوراک پرنده','🥣',5,24,2],['دانه طلایی','🌾',7,34,3],['مخلوط سلطنتی','🥣',9,44,4],['غذای پروازی','🌾',11,54,5],['ضیافت کبوتر','🍱',14,68,6]],
 'قورباغه':[['ملخ','🦗',2,11,1],['مگس','🪰',2,10,1],['کرم','🪱',3,13,1],['جیرجیرک','🦗',4,17,2],['حشره ویژه','🪲',5,22,2],['خوراک جهشی','🥣',6,29,3],['ملخ طلایی','🦗',8,39,4],['ضیافت مردابی','🍲',10,49,5],['خوراک سلطنتی','🍱',12,60,6],['خوراک افسانه‌ای','🍱',16,80,8]]
};
const RARITIES=[['آشغال',1,.46,1],['معمولی',2,.30,1.8],['کمیاب',3,.15,3],['سلطنتی',4,.07,5],['افسانه‌ای',5,.02,8]];
const freshPet=()=>({level:1,xp:0,hunger:100,last_action:0,coin_balance:0,coin_claims:0,last_coin_claim:0,last_feed_time:0,feed_count:0,bond:0,mood:100,variant:1,skills:{},upgrade_state:{building:false,ready_at:0,target:1},foods:[]});
const freshState=()=>({pets:Object.fromEntries(ORDER.map(n=>[n,freshPet()]))});
const parse=s=>{try{const x=JSON.parse(s||'{}');return x&&typeof x==='object'?x:{};}catch{return {};}};
const stateOf=s=>{const x=parse(s);if(!x.pets)x.pets={};for(const n of ORDER){if(!x.pets[n])x.pets[n]=freshPet();else Object.assign(x.pets[n],{...freshPet(),...x.pets[n],upgrade_state:{...freshPet().upgrade_state,...(x.pets[n].upgrade_state||{})},foods:Array.isArray(x.pets[n].foods)?x.pets[n].foods:[]});}return x;};
async function userRow(uid){return get('SELECT id,name,money,pets_state,pet_dog_coin,pet_cat_coin,pet_pigeon_coin,pet_frog_coin FROM users WHERE id=:i',{i:uid});}
async function mutate(uid,fn){
 for(let attempt=0;attempt<6;attempt++){
  const u=await userRow(uid);if(!u)return {ok:false,code:'missing'};
  const old=String(u.pets_state||'{}'),st=stateOf(old),result=fn(st,u);
  if(result?.error)return {ok:false,code:result.error,message:result.message};
  const rows=await all('UPDATE users SET pets_state=:v WHERE id=:i AND pets_state=:old RETURNING id',{v:JSON.stringify(st),i:uid,old});
  if(rows.length)return {ok:true,result,u,old,state:st};
 }
 return {ok:false,code:'busy',message:'درخواست هم‌زمان است؛ دوباره امتحان کن.'};
}
const cdFor=level=>Math.max(2,Math.round(30-28*(Math.max(1,Math.min(30,level))-1)/29));
const xpNeed=level=>10+(level-1)*8;
const upgradeCost=level=>Math.round(120*1.55**(Math.max(1,level)-1));
const upgradeTime=level=>Math.round(10*1.2**Math.max(0,level-1)*60);
const coinReward=(name,p)=>PETS[name].base+Math.max(0,Math.floor((p.level-1)/3))+Number(p.skills?.coin_mastery||0);
const duration=s=>s>=3600?`${Math.floor(s/3600)} ساعت و ${Math.floor(s%3600/60)} دقیقه`:s>=60?`${Math.ceil(s/60)} دقیقه`:`${Math.max(1,s)} ثانیه`;
const rarity=(level)=>{
 const unlocked=RARITIES.filter(r=>r[1]<=Math.max(1,level));
 const weights=unlocked.map(r=>r[2]*(1+(level-r[1])*.15));
 let x=Math.random()*weights.reduce((a,b)=>a+b,0);
 for(let i=0;i<unlocked.length;i++){x-=weights[i];if(x<=0)return unlocked[i];}
 return unlocked.at(-1);
};
const newFood=(name,level)=>{
 const row=FOOD[name][Math.floor(Math.random()*FOOD[name].length)],r=rarity(level);
 const [foodName,emoji,weight,base,energy]=row;
 return {id:`${now()}-${Math.random().toString(36).slice(2,10)}`,target:name,name:foodName,emoji,weight,energy,rarity:r[0],rarity_level:r[1],raw_value:Math.max(1,Math.floor(base*r[1]))+weight,cooked_value:0,cook_until:0,cook_started:false,prepared:false,created_at:now()};
};
export async function petsMenu(uid,name='بازیکن'){
 const u=await userRow(uid);if(!u)return [panel('🐾 خانه حیوانات',['پروفایل پیدا نشد.']),kb([btn('🏠 منو',`q:${uid}:menu`,'')])];
 const st=stateOf(u.pets_state),lines=['چهار حیوان مستقل داری؛ هرکدام سطح، تجربه، گرسنگی و کوین مخصوص خودشان را دارند.',''];
 const rows=[];
 for(let i=0;i<ORDER.length;i+=2){const pair=ORDER.slice(i,i+2);rows.push(pair.map(n=>{const p=st.pets[n];return btn(`${PETS[n].emoji} ${n} · Lv.${p.level} · 🪙 ${Number(u[PETS[n].coin])||0}`,`p:${uid}:view:${n}`,'primary');}));}
 for(const n of ORDER){const p=st.pets[n];lines.push(`${PETS[n].emoji} <b>${n}</b> — سطح ${p.level} · سیری ${Math.floor(p.hunger)}٪ · کوین ${Number(u[PETS[n].coin])||0}`);}
 rows.push([btn('🏠 منو',`q:${uid}:menu`,'')]);
 return [panel(`🐾 خانه حیوانات ${esc(name)}`,lines),kb(...rows)];
}
export async function petView(uid,name){
 if(!PETS[name])return petsMenu(uid);
 const u=await userRow(uid);if(!u)return petsMenu(uid);
 const st=stateOf(u.pets_state),p=st.pets[name],t=now(),cd=Math.max(0,cdFor(p.level)-(t-Number(p.last_action||0)));
 const ready=p.upgrade_state.building?Math.max(0,Number(p.upgrade_state.ready_at)-t):0;
 const foods=p.foods.length,coin=Number(u[PETS[name].coin])||0;
 const lines=[`⭐ سطح: <b>${p.level}</b> · تجربه: <b>${p.xp}/${xpNeed(p.level)}</b>`,`❤️ پیوند: ${p.bond}% · 😊 حال: ${p.mood}%`,`🍖 سیری: ${Math.floor(p.hunger)}٪`,`🪙 کوین اختصاصی ${name}: <b>${coin}</b>`,`🎁 پاداش هر صدا: +${coinReward(name,p)} کوین`,`⏱ زمان انتظار صدا: ${cd?duration(cd):'آماده'}`,`📦 غذای خام/پخته: ${foods}/${10+Math.max(0,p.level-1)*5}`];
 if(ready)lines.push(`🏗 ارتقا در حال انجام: ${duration(ready)}`);
 else if(p.upgrade_state.building)lines.push('✅ ارتقا آمادهٔ تکمیل است.');
 const rows=[[btn(`${PETS[name].sound} صدا بزن`,`p:${uid}:sound:${name}`,'success'),btn('🍖 غذای حیوان',`p:${uid}:food:${name}`,'primary')]];
 rows.push([btn('⬆️ ارتقای حیوان',`p:${uid}:upgrade:${name}`,'primary'),btn('📦 آشپزخانه',`p:${uid}:kitchen:${name}`,'')]);
 if(p.upgrade_state.building&&ready===0)rows.push([btn('✅ تکمیل ارتقا',`p:${uid}:finish:${name}`,'success')]);
 rows.push([btn('↩️ خانه حیوانات',`p:${uid}:main`,'')]);
 return [panel(`${PETS[name].emoji} ${esc(name)} · ${PETS[name].trait}`,lines),kb(...rows)];
}
export async function petSound(uid,name,requestId=''){
 if(!PETS[name])return {ok:false,message:'حیوان نامعتبر است.'};
 const u=await userRow(uid);if(!u)return {ok:false,message:'بازیکن پیدا نشد.'};
 const st=stateOf(u.pets_state),p=st.pets[name],t=now(),left=cdFor(p.level)-(t-Number(p.last_action||0));
 if(requestId&&p.last_action_key===requestId)return {ok:false,message:'این فرمان قبلاً پردازش شده است.'};
 if(p.hunger<=0)return {ok:false,message:PETS[name].phrase};
 if(left>0)return {ok:false,message:`⏳ ${name} هنوز سرحال نشده؛ ${Math.ceil(left/60)} دقیقه دیگر دوباره صدایش کن.`};
 p.last_action=t;p.last_action_key=requestId||'';p.hunger=Math.max(0,p.hunger-20);
 const gain=3+Math.min(10,p.level);p.xp+=gain;
 const coins=coinReward(name,p);p.coin_balance=(Number(p.coin_balance)||0)+coins;p.coin_claims++;p.last_coin_claim=t;
 p.mood=Math.max(0,Math.min(100,p.mood+1));p.bond=Math.max(0,Math.min(100,p.bond+1));
 const col=PETS[name].coin;
 const rows=await all(`UPDATE users SET pets_state=:v,${col}=${col}+:gain WHERE id=:i AND pets_state=:old RETURNING ${col}`,{v:JSON.stringify(st),i:uid,old:String(u.pets_state||'{}'),gain:coins});
 if(!rows.length)return {ok:false,message:'⏳ حرکت هم‌زمان بود؛ دوباره امتحان کن.'};
  await auditLedger(uid,col,coins,`pet_sound_${name}`);
 try{await recordActivity(uid,'pet_action',1,0);}catch{}
 return {ok:true,message:`${PETS[name].phrase}\n✨ +${gain} تجربه ${name} · سیری ${Math.floor(p.hunger)}٪\n🪙 +${coins} کوین ${name}`};
}
export async function rawPetFood(uid,name,requestId=''){
 if(!PETS[name])return {ok:false,message:'حیوان نامعتبر است.'};
 const r=await mutate(uid,st=>{const p=st.pets[name],cap=10+Math.max(0,p.level-1)*5;if(requestId&&p.last_food_request===requestId)return {error:'duplicate',message:'این فرمان غذا قبلاً پردازش شده است.'};if(p.foods.length>=cap)return {error:'full',message:`📦 انبار غذای ${name} پر است (${cap}/${cap}).`};const item=newFood(name,p.level);p.foods.push(item);p.last_food_request=requestId||'';return {item};});
 return r.ok?{ok:true,message:`${r.result.item.emoji} ${r.result.item.name} با کیفیت ${r.result.item.rarity} به آشپزخانه ${name} اضافه شد.`}:{ok:false,message:r.message||'ساخت غذا انجام نشد.'};
}
export async function kitchenView(uid,name){
 if(!PETS[name])return petsMenu(uid);
 const u=await userRow(uid);if(!u)return petsMenu(uid);
 const p=stateOf(u.pets_state).pets[name],lines=[`🪙 موجودی کوین ${name}: ${Number(u[PETS[name].coin])||0}`,`📦 انبار: ${p.foods.length}/${10+Math.max(0,p.level-1)*5}`,''];
 const rows=[];
 for(const item of p.foods.slice(0,10)){
  const status=item.prepared?'پخته ✅':item.cook_started?(item.cook_until<=now()?'آماده تکمیل پخت':'در حال پخت'):'خام';
  lines.push(`${item.emoji} ${esc(item.name)} · ${item.rarity} · ارزش ${item.prepared?item.cooked_value:item.raw_value} · ${status}`);
  rows.push([btn(`${item.emoji} ${item.name}`,`pf:${uid}:view:${name}:${item.id}`,'primary')]);
 }
 if(!p.foods.length)lines.push('هنوز غذا نداری. از پنل حیوان، دستور غذای مخصوصش را بفرست.');
 rows.push([btn('↩️ بازگشت',`p:${uid}:view:${name}`,'')]);
 return [panel(`🍽️ آشپزخانه ${name}`,lines),kb(...rows)];
}
export async function foodItemView(uid,name,id){
 const u=await userRow(uid);if(!u||!PETS[name])return kitchenView(uid,name);
 const p=stateOf(u.pets_state).pets[name],it=p.foods.find(x=>x.id===id);
 if(!it)return kitchenView(uid,name);
 const value=it.prepared?it.cooked_value:it.raw_value,ready=it.cook_started&&it.cook_until<=now();
 const lines=[`${it.emoji} <b>${esc(it.name)}</b>`,`کیفیت: ${it.rarity} · وزن: ${it.weight}`,`وضعیت: ${it.prepared?'پخته':it.cook_started?(ready?'آماده تکمیل':'در حال پخت'):'خام'}`,`ارزش: ${value} کوین ${name}`,`انرژی غذا: +${it.energy}`];
 const rows=[];
 if(!it.prepared&&!it.cook_started)rows.push([btn('🍳 شروع پخت',`pf:${uid}:cook:${name}:${id}`,'success')]);
 else if(ready)rows.push([btn('✅ پایان پخت (۲ برابر ارزش)',`pf:${uid}:finish:${name}:${id}`,'success')]);
 if(it.prepared)rows.push([btn('🍽️ غذا دادن',`pf:${uid}:feed:${name}:${id}`,'success')]);
 rows.push([btn('💰 فروش غذا',`pf:${uid}:sell:${name}:${id}`,'primary')],[btn('↩️ آشپزخانه',`p:${uid}:kitchen:${name}`,'')]);
 return [panel('🍽️ جزئیات غذا',lines),kb(...rows)];
}
export async function petAction(uid,action,name,id=''){
 if(!PETS[name])return {ok:false,message:'حیوان نامعتبر است.'};
 const col=PETS[name].coin;
 if(action==='upgrade'){
  const u=await userRow(uid);if(!u)return {ok:false,message:'بازیکن پیدا نشد.'};
  const st=stateOf(u.pets_state),p=st.pets[name];
  if(p.upgrade_state.building&&p.upgrade_state.ready_at>now())return {ok:false,message:`⏳ ارتقا در حال انجام است؛ ${duration(p.upgrade_state.ready_at-now())} باقی مانده.`};
  if(p.upgrade_state.building&&p.upgrade_state.ready_at<=now()){p.level=Number(p.upgrade_state.target)||p.level+1;p.variant=Math.max(p.variant,Math.min(8,Math.floor((p.level-1)/5)+1));p.upgrade_state={building:false,ready_at:0,target:p.level};}
  const level=p.level,need=xpNeed(level),cost=upgradeCost(level),coins=Math.max(3,level*2),time=upgradeTime(level);
  if(p.xp<need)return {ok:false,message:`برای ارتقا ${need} تجربه لازم داری؛ فعلاً ${p.xp} داری.`};
  if(u.money<cost)return {ok:false,message:`برای ارتقا ${cost} پول لازم داری.`};
  if(Number(u[PETS[name].coin])<coins)return {ok:false,message:`برای ارتقا ${coins} کوین ${name} لازم داری.`};
  p.xp-=need;p.upgrade_state={building:true,started_at:now(),ready_at:now()+time,target:level+1};
  const rows=await all(`UPDATE users SET pets_state=:v,money=money-:cost,${PETS[name].coin}=${PETS[name].coin}-:coins WHERE id=:i AND pets_state=:old AND money>=:cost AND ${PETS[name].coin}>=:coins RETURNING id`,{v:JSON.stringify(st),cost,coins,i:uid,old:String(u.pets_state||'{}')});
  if(rows.length){await auditLedger(uid,'money',-cost,`pet_upgrade_${name}`);await auditLedger(uid,col,-coins,`pet_upgrade_${name}`);}
   return rows.length?{ok:true,message:`🏗 ارتقای ${name} شروع شد؛ ${duration(time)} زمان می‌برد. هزینه: ${cost} پول و ${coins} کوین اختصاصی.`}:{ok:false,message:'شرایط ارتقا هم‌زمان تغییر کرد؛ دوباره بررسی کن.'};
 }
 if(action==='finish'){
  const r=await mutate(uid,st=>{const p=st.pets[name],up=p.upgrade_state;if(!up.building)return {error:'none',message:'ارتقایی در جریان نیست.'};if(up.ready_at>now())return {error:'wait',message:`⏳ هنوز ${duration(up.ready_at-now())} باقی مانده.`};p.level=up.target;p.variant=Math.max(p.variant,Math.min(8,Math.floor((p.level-1)/5)+1));p.upgrade_state={building:false,ready_at:0,target:p.level};return {level:p.level};});
  return r.ok?{ok:true,message:`🎉 سطح ${name} به ${r.result.level} رسید؛ مرحله ظاهری ${Math.min(8,Math.floor((r.result.level-1)/5)+1)}.`}:{ok:false,message:r.message};
 }
 const u=await userRow(uid);if(!u)return {ok:false,message:'بازیکن پیدا نشد.'};
 const old=String(u.pets_state||'{}'),st=stateOf(old),p=st.pets[name],i=p.foods.findIndex(x=>x.id===id);
 if(i<0)return {ok:false,message:'این غذا دیگر در انبار نیست.'};
 const item=p.foods[i],t=now();
 if(action==='cook'){
  if(item.prepared)return {ok:false,message:'این غذا قبلاً پخته شده.'};
  if(item.cook_started){if(item.cook_until>t)return {ok:false,message:`⏳ ${duration(item.cook_until-t)} تا پایان پخت.`};item.prepared=true;item.cook_started=false;item.cook_until=0;item.cooked_value=item.raw_value*2;}
  else{
   const cost=Math.max(1,Math.round(item.weight*2+item.rarity_level*2)),secs=Math.max(15,Math.floor(20+item.weight*18+item.rarity_level*15-Math.max(0,p.level-1)*8));
   if(Number(u[col])<cost)return {ok:false,message:`برای پخت ${cost} کوین ${name} لازم داری.`};
   item.cook_started=true;item.cook_until=t+secs;
   const rows=await all(`UPDATE users SET pets_state=:v,${col}=${col}-:cost WHERE id=:i AND pets_state=:old AND ${col}>=:cost RETURNING id`,{v:JSON.stringify(st),cost,i:uid,old});
   if(rows.length)await auditLedger(uid,col,-cost,`pet_food_cook_${name}`);
    return rows.length?{ok:true,message:`🍳 پخت شروع شد؛ ${secs} ثانیه زمان می‌برد و ${cost} کوین هزینه داشت.`}:{ok:false,message:'موجودی یا وضعیت غذا تغییر کرده است.'};
  }
 }else if(action==='sell'){
  const value=item.prepared?item.cooked_value:item.raw_value;p.foods.splice(i,1);
  const rows=await all(`UPDATE users SET pets_state=:v,${col}=${col}+:value WHERE id=:i AND pets_state=:old RETURNING id`,{v:JSON.stringify(st),value,i:uid,old});
  if(rows.length)await auditLedger(uid,col,value,`pet_food_sell_${name}`);
   return rows.length?{ok:true,message:`💰 غذا فروخته شد؛ +${value} کوین ${name}.`}:{ok:false,message:'فروش هم‌زمان ناموفق بود.'};
 }else if(action==='feed'){
  if(!item.prepared)return {ok:false,message:'اول غذا را بپز؛ غذای خام برای خوردن در دسترس نیست.'};
  p.hunger=Math.min(100,p.hunger+item.energy);p.last_feed_time=t;p.bond=Math.min(100,p.bond+3);p.xp+=2;p.foods.splice(i,1);
 }else return {ok:false,message:'عملیات نامعتبر است.'};
 const rows=await all('UPDATE users SET pets_state=:v WHERE id=:i AND pets_state=:old RETURNING id',{v:JSON.stringify(st),i:uid,old});
 return rows.length?{ok:true,message:action==='feed'?`🍽️ ${item.name} به ${name} داده شد؛ سیری ${Math.floor(p.hunger)}٪ و +2 تجربه.`:'✅ غذا آماده شد؛ ارزش فروش دو برابر شد.'}:{ok:false,message:'وضعیت غذا تغییر کرده؛ دوباره باز کن.'};
}
export async function petCallback(q){
 const [kind,owner,action,name,id]=String(q.data||'').split(':');
 if(Number(owner)!==q.from.id)return {handled:true,message:'این پنل حیوانات برای تو نیست.',alert:true};
 if(kind==='p'&&action==='main'){const [t,k]=await petsMenu(q.from.id,q.from.first_name);return {handled:true,text:t,keyboard:k};}
 if(kind==='p'&&action==='view'){const [t,k]=await petView(q.from.id,name);return {handled:true,text:t,keyboard:k};}
 if(kind==='p'&&action==='kitchen'){const [t,k]=await kitchenView(q.from.id,name);return {handled:true,text:t,keyboard:k};}
 if(kind==='p'&&action==='food'){const r=await rawPetFood(q.from.id,name,q.id);const [t,k]=await petView(q.from.id,name);return {handled:true,message:r.message,text:t,keyboard:k};}
 if(kind==='p'&&['sound','upgrade','finish'].includes(action)){const r=action==='sound'?await petSound(q.from.id,name):await petAction(q.from.id,action,name);const [t,k]=await petView(q.from.id,name);return {handled:true,message:r.message,alert:!r.ok,text:t,keyboard:k};}
 if(kind==='pf'&&action==='view'){const [t,k]=await foodItemView(q.from.id,name,id);return {handled:true,text:t,keyboard:k};}
 if(kind==='pf'&&['cook','finish','sell','feed'].includes(action)){const r=await petAction(q.from.id,action==='finish'?'cook':action,name,id);const [t,k]=await kitchenView(q.from.id,name);return {handled:true,message:r.message,alert:!r.ok,text:t,keyboard:k};}
 return {handled:false};
}
