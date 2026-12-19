/**
 * اسلحه‌فروشی، داروخانه و کیف مبارزه — پورت بخش shop/pharm/bag/use_item از arena.py.
 * موجودی تجهیزات در life_state canonical است؛ خرید و کسر پول/الماس در یک UPDATE اتمیک انجام می‌شود.
 * نبرد PvP و تسویه غنیمت در مرحلهٔ بعدی همین ماژول اضافه خواهد شد.
 */
import { all,get,now,esc,panel,btn,kb } from './kit.js';
import { syncLifeState } from './life.js';
import { recordActivity } from './progression.js';
import { auditLedger } from './economy.js';
const WEAPONS={
 knife:['🔪 چاقوی ضامن‌دار','none',90,0,2,10,18,.85],
 pistol:['🔫 کلت ۹ میلی‌متر','pistol',220,0,3,14,24,.78],
 revolver:['🔫 ریولور ۳۵۷','pistol',600,0,8,22,34,.74],
 smg:['🔫 مسلسل دستی','smg',1500,0,15,12,20,.70],
 shotgun:['🔫 ساچمه‌زنی','shell',3200,0,25,45,70,.60],
 rifle:['🔫 کلاش ۵٫۵','rifle',6500,0,35,30,46,.72],
 sniper:['🎯 اسنایپر','sniper',15000,0,50,90,130,.62],
 golden:['👑 دیزرت ایگل طلایی','pistol',0,45,20,40,60,.80]
};
const AMMO={pistol:['گلوله‌ی کلت',12,36],smg:['خشاب مسلسل',30,90],shell:['ساچمه',8,70],rifle:['گلوله‌ی کلاش',20,130],sniper:['گلوله‌ی اسنایپر',5,160]};
const AMMO_TYPES={std:['عادی',1,1],ap:['زرهی',2.2,1.05],exp:['انفجاری',3.5,1.4]};
const VESTS={light:['🦺 جلیقه‌ی سبک',.25,120,150,0,2],heavy:['🦺 ضدگلوله‌ی سنگین',.45,300,900,0,15],military:['🛡 جلیقه‌ی نظامی ۴',.60,600,4000,0,30],exo:['🛡 زره‌ی اگزو',.75,1500,0,40,20]};
const MEDS={
 pill:['💊 قرص مسکن','heal',12,35,0,1],bandage:['🩹 باند و چسب زخم','heal',20,60,0,1],syrup:['🧪 شربت تقویتی','heal',30,110,0,3],inject:['💉 آمپول ترمیم','heal',45,260,0,8],kit:['🧰 کیت کمک‌های اولیه','heal',70,700,0,15],adren:['⚡ آدرنالین','adren',15,450,0,10],revive:['❤️‍🔥 آمپول احیا','revive',35,1800,6,10],vitamin:['🍊 ویتامین','vit',0,300,0,5],viagra:['🔥 قرص تقویتی','viagra',0,500,0,12]
};
export const MED_ALIASES={'قرص':'pill','مسکن':'pill','باند':'bandage','چسب':'bandage','شربت':'syrup','آمپول':'inject','کیت':'kit','آدرنالین':'adren','احیا':'revive','ویتامین':'vitamin','قرص تقویتی':'viagra','تقویتی':'viagra'};
const maxHp=lv=>100+5*(Math.max(1,Number(lv)||1)-1);
const parse=s=>{try{return JSON.parse(s||'{}')||{};}catch{return {}; }};
const fresh=()=>({hp:null,hp_at:0,dead_until:0,protect_until:0,rest_until:0,cd:{},buffs:{},stats:{},home:{},weapons:[],equipped:null,ammo:{},ammo_pref:'std',vest:null,meds:{},last_kill:{}});
const merge=raw=>{const s=parse(raw),d=fresh();for(const [k,v] of Object.entries(d)){if(s[k]===undefined)s[k]=v;else if(v&&typeof v==='object'&&!Array.isArray(v))s[k]={...v,...(s[k]||{})};}return s;};
async function user(uid){return get('SELECT id,name,level,money,diamonds,life_state FROM users WHERE id=:i',{i:uid});}
async function mutate(uid,fn){
 for(let attempt=0;attempt<6;attempt++){
  const u=await user(uid);if(!u)return {ok:false,message:'پروفایل پیدا نشد.'};
  const old=String(u.life_state||'{}'),s=merge(old),out=fn(s,u);
  if(out?.error)return {ok:false,message:out.message};
  const rows=await all('UPDATE users SET life_state=:v WHERE id=:i AND life_state=:old RETURNING id',{v:JSON.stringify(s),i:uid,old});
  if(rows.length)return {ok:true,result:out,state:s,user:u};
 }
 return {ok:false,message:'کیف مبارزه هم‌زمان تغییر کرد؛ دوباره امتحان کن.'};
}
async function buy(uid,kind,id){
 const u=await user(uid);if(!u)return {ok:false,message:'پروفایل پیدا نشد.'};
 const old=String(u.life_state||'{}'),s=merge(old),lv=Number(u.level)||1;
 let money=0,diamonds=0,msg='';
 if(kind==='weapon'){
  const w=WEAPONS[id];if(!w)return {ok:false,message:'سلاح نامعتبر است.'};
  if(lv<w[4])return {ok:false,message:`🔒 این سلاح از سطح ${w[4]} باز می‌شود.`};
  if(s.weapons.includes(id))return {ok:false,message:'این سلاح را از قبل داری.'};
  money=w[2];diamonds=w[3];s.weapons.push(id);s.equipped=id;msg=`✅ ${w[0]} خریدی و فعال شد.`;
 }else if(kind==='ammo'){
  const a=AMMO[id];if(!a)return {ok:false,message:'نوع مهمات نامعتبر است.'};
  const pref=AMMO_TYPES[s.ammo_pref]?s.ammo_pref:'std';money=Math.floor(a[2]*AMMO_TYPES[pref][1]);
  const key=`${id}:${pref}`;s.ammo[key]=(Number(s.ammo[key])||0)+a[1];msg=`📦 ${a[1]} عدد ${a[0]} خریدی.`;
 }else if(kind==='vest'){
  const v=VESTS[id];if(!v)return {ok:false,message:'جلیقه نامعتبر است.'};
  if(lv<v[5])return {ok:false,message:`🔒 این جلیقه از سطح ${v[5]} باز می‌شود.`};
  money=v[3];diamonds=v[4];s.vest={id,dur:v[2]};msg=`🦺 ${v[0]} پوشیدی.`;
 }else if(kind==='med'){
  const m=MEDS[id];if(!m)return {ok:false,message:'داروی نامعتبر است.'};
  if(lv<m[5])return {ok:false,message:`🔒 این دارو از سطح ${m[5]} باز می‌شود.`};
  const discount=1-.03*(Number(s.home.cab)||0),price=Math.max(1,Math.floor(m[3]*discount));
  if(Number(u.money)<price&&m[4]&&Number(u.diamonds)>=m[4])diamonds=m[4];else money=price;
  s.meds[id]=(Number(s.meds[id])||0)+1;msg=`✅ ${m[0]} خریدی.`;
 }
 if(Number(u.money)<money||Number(u.diamonds)<diamonds)return {ok:false,message:money?`💸 ${money} پول لازم داری.`:`💎 ${diamonds} الماس لازم داری.`};
 const rows=await all('UPDATE users SET life_state=:v,money=money-:m,diamonds=diamonds-:d WHERE id=:i AND life_state=:old AND money>=:m AND diamonds>=:d RETURNING id',{v:JSON.stringify(s),m:money,d:diamonds,i:uid,old});
 if(!rows.length)return {ok:false,message:'خرید هم‌زمان انجام نشد؛ دوباره امتحان کن.'};
 if(money)await auditLedger(uid,'money',-money,`arena_${kind}_${id}`);if(diamonds)await auditLedger(uid,'diamonds',-diamonds,`arena_${kind}_${id}`);
 return {ok:true,message:msg};
}
export async function shopMain(uid,name='بازیکن'){
 const u=await user(uid);if(!u)return [panel('🔫 اسلحه‌فروشی',['پروفایل پیدا نشد.']),kb([])];
 return [panel('🔫 اسلحه‌فروشی شهر',[
  'برای ساقی‌ات سلاح، مهمات و جلیقه می‌خری. با ریپلای روی پیام حریف در گروه «بنگ»، «شلیک» یا «حمله» کن.',
  `⭐ سطح: ${u.level} · 💰 پول: ${u.money} · 💎 الماس: ${u.diamonds}`,
  'نبرد از سطح ۳ باز می‌شود؛ هر سلاح و جلیقه سطح مخصوص دارد.'
 ]),kb([btn('🔫 سلاح‌ها',`arm:shop:cat:w:${uid}`,'primary'),btn('📦 مهمات',`arm:shop:cat:a:${uid}`,'primary')],[btn('🦺 جلیقه‌ها',`arm:shop:cat:v:${uid}`,'primary'),btn('💊 داروخانه',`arm:pharm:main:${uid}`,'success')],[btn('🎒 کیف من',`arm:bag:main:${uid}`,'primary'),btn('🏠 خانه',`h:${uid}:main`,'')])];
}
export async function shopCategory(uid,cat){
 const u=await user(uid);if(!u)return shopMain(uid);
 const s=merge(u.life_state),lv=Number(u.level)||1,lines=[],rows=[];
 if(cat==='w'){
  for(const [id,w] of Object.entries(WEAPONS)){
   const own=s.weapons.includes(id),locked=lv<w[4];
   lines.push(`${w[0]} · ${w[2]||w[3]} ${w[3]?'الماس':'پول'} · Lv.${w[4]} · آسیب ${w[5]}–${w[6]} · دقت ${Math.round(w[7]*100)}٪${own?' · داری':''}`);
   if(own)rows.push([btn(`فعال‌سازی ${w[0].split(' ').slice(1).join(' ')}${s.equipped===id?' ✔️':''}`,`arm:shop:eq:${id}:${uid}`,'success')]);
   else if(!locked)rows.push([btn(`خرید ${w[0].split(' ').slice(1).join(' ')}`,`arm:shop:bw:${id}:${uid}`,'primary')]);
  }
 }else if(cat==='a'){
  const pref=AMMO_TYPES[s.ammo_pref]?s.ammo_pref:'std';
  for(const [id,a] of Object.entries(AMMO_TYPES))rows.push([btn(`مهمات ${a[0]}${pref===id?' ✔️':''}`,`arm:shop:at:${id}:${uid}`,'primary')]);
  lines.push(`نوع فعلی: ${AMMO_TYPES[pref][0]} · زرهی جذب جلیقه را نصف می‌کند؛ انفجاری آسیب بیشتر و دقت کمتر دارد.`);
  for(const [id,a] of Object.entries(AMMO)){const price=Math.floor(a[2]*AMMO_TYPES[pref][1]);lines.push(`${a[0]} ×${a[1]} · ${price} پول · موجودی: ${Number(s.ammo[id+':'+pref])||0}`);rows.push([btn(`خرید ${a[0]} ×${a[1]}`,`arm:shop:ba:${id}:${uid}`,'success')]);}
 }else{
  lines.push(s.vest? `جلیقه فعلی: ${VESTS[s.vest.id]?.[0]||s.vest.id} · دوام ${s.vest.dur}`:'جلیقه فعالی نداری.');
  for(const [id,v] of Object.entries(VESTS)){lines.push(`${v[0]} · ${v[3]||v[4]} ${v[4]?'الماس':'پول'} · جذب ${Math.round(v[1]*100)}٪ · دوام ${v[2]} · Lv.${v[5]}`);if(lv>=v[5])rows.push([btn(`خرید ${v[0]}`,`arm:shop:bv:${id}:${uid}`,'success')]);}
 }
 rows.push([btn('↩️ بازگشت',`arm:shop:main:${uid}`,'')]);
 return [panel(cat==='w'?'🔫 سلاح‌ها':cat==='a'?'📦 مهمات':'🦺 جلیقه‌ها',lines),kb(...rows)];
}
export async function pharmacyView(uid){
 const u=await user(uid);if(!u)return shopMain(uid);
 const s=merge(u.life_state),lv=Number(u.level)||1,lines=[],rows=[];
 for(const [id,m] of Object.entries(MEDS)){
  const price=Math.max(1,Math.floor(m[3]*(1-.03*(Number(s.home.cab)||0)))),locked=lv<m[5],have=Number(s.meds[id])||0;
  const priceText=m[4]&&Number(u.money)<price&&Number(u.diamonds)>=m[4]?`${m[4]} 💎`:`${price} پول`;
  const desc=m[1]==='heal'?`+${m[2]}٪ جان`:m[1]==='adren'? `+${m[2]}٪ جان و ۲۰ دقیقه دقت/جاخالی بیشتر`:m[1]==='revive'?'زنده‌کردن فوری با ۳۵٪ جان':m[1]==='vit'?'۲ ساعت بازسازی جان ۱٫۵ برابر':'۹۰ دقیقه اثر تقویتی';
  lines.push(`${m[0]} · ${priceText} · Lv.${m[5]} · ${desc} · موجودی ${have}`);
  if(!locked)rows.push([btn(`خرید ${m[0].split(' ').slice(1).join(' ')}`,`arm:pharm:buy:${id}:${uid}`,'success')]);
 }
 rows.push([btn('↩️ اسلحه‌فروشی',`arm:shop:main:${uid}`,'')]);
 return [panel('💊 داروخانه شهر',lines),kb(...rows)];
}
export async function bagView(uid){
 const u=await user(uid);if(!u)return shopMain(uid);
 const s=merge(u.life_state),lv=Number(u.level)||1,t=now(),mx=maxHp(lv),lines=[
  `❤️ جان: ${Math.floor(Number(s.hp)||mx)}/${mx}`,
  `🔫 سلاح فعال: ${s.equipped?WEAPONS[s.equipped]?.[0]||s.equipped:'نداری'}`,
  `🦺 جلیقه: ${s.vest?VESTS[s.vest.id]?.[0]||s.vest.id:'نداری'}`,
  `📊 آمار: ${s.stats.kills||0} کشتن / ${s.stats.deaths||0} مرگ · دقت ${s.stats.shots?Math.floor(100*(s.stats.hits||0)/s.stats.shots):0}٪`,
  `💰 غنیمت کل: ${s.stats.loot||0} پول`
 ];
 for(const [k,v] of Object.entries(s.ammo||{}))if(Number(v)>0)lines.push(`📦 ${k}: ${v}`);
 const rows=[];
 for(const [id,n] of Object.entries(s.meds||{}))if(Number(n)>0){lines.push(`${MEDS[id]?.[0]||id} ×${n}`);rows.push([btn(`استفاده ${MEDS[id][0].split(' ').slice(1).join(' ')}`,`arm:bag:use:${id}:${uid}`,'success')]);}
 for(const [k,label] of [['adren','آدرنالین'],['vitamin','ویتامین'],['viagra','تقویتی']])if(Number(s.buffs?.[k])>t)lines.push(`✨ ${label}: ${Math.ceil((s.buffs[k]-t)/60)} دقیقه`);
 rows.push([btn('💊 داروخانه',`arm:pharm:main:${uid}`,'primary'),btn('🔫 فروشگاه',`arm:shop:main:${uid}`,'primary')],[btn('↩️ منو',`q:${uid}:menu`,'')]);
 return [panel('🎒 کیف مبارزه',lines),kb(...rows)];
}
export async function useMedicine(uid,id){
 if(!MEDS[id])return {ok:false,message:'داروی نامعتبر است.'};
 const u=await user(uid);if(!u)return {ok:false,message:'پروفایل پیدا نشد.'};
 const old=String(u.life_state||'{}'),s=merge(old),m=MEDS[id],t=now(),lv=Number(u.level)||1,mx=maxHp(lv);
 if((Number(s.meds[id])||0)<=0)return {ok:false,message:'این دارو را نداری.'};
 const dead=Number(s.dead_until)>t;
 if(m[1]==='revive'){
  if(!dead)return {ok:false,message:'ساقی زنده است؛ آمپول احیا فقط برای مرده‌هاست.'};
  s.dead_until=0;s.hp=Math.max(1,Math.floor(mx*m[2]/100));s.hp_at=t;s.protect_until=t+600;s.meds[id]--;
 }else{
  if(dead)return {ok:false,message:'ساقی مرده؛ فقط آمپول احیا یا الماس کار می‌کند.'};
  if(m[1]==='heal'||m[1]==='adren'){
   if(s.hp>=mx&&m[1]==='heal')return {ok:false,message:'جانت کامل است؛ دارو هدر نمی‌رود.'};
   s.hp=Math.min(mx,s.hp+Math.floor(mx*m[2]/100));s.hp_at=t;
   if(m[1]==='adren')s.buffs.adren=t+1200;
  }else if(m[1]==='vit')s.buffs.vitamin=t+7200;
  else if(m[1]==='viagra')s.buffs.viagra=t+5400;
  s.meds[id]--;
 }
 const rows=await all('UPDATE users SET life_state=:v WHERE id=:i AND life_state=:old RETURNING id',{v:JSON.stringify(s),i:uid,old});
 return rows.length?{ok:true,message:`${m[0]} مصرف شد. جان: ${Math.floor(s.hp)}/${mx}`}:{ok:false,message:'مصرف هم‌زمان انجام نشد؛ دوباره امتحان کن.'};
}
export async function arenaAction(uid,scope,action,arg){
 if(scope==='shop'&&action==='main'){const [text,keyboard]=await shopMain(uid);return {ok:true,text,keyboard};}
 if(scope==='shop'&&action==='cat'){const [text,keyboard]=await shopCategory(uid,arg);return {ok:true,text,keyboard};}
 if(scope==='shop'&&action==='at'){const r=await mutate(uid,s=>{s.ammo_pref=AMMO_TYPES[arg]?arg:'std';return true;});const [text,keyboard]=await shopCategory(uid,'a');return {...r,text,keyboard};}
 if(scope==='shop'&&action==='eq'){
  const r=await mutate(uid,s=>{if(!s.weapons.includes(arg))return {error:true,message:'این سلاح را نداری.'};s.equipped=arg;return true;});
  const [text,keyboard]=await shopCategory(uid,'w');return {...r,text,keyboard,message:r.ok?'سلاح فعال شد.':r.message};
 }
 if(scope==='shop'&&['bw','ba','bv'].includes(action)){const r=await buy(uid,action==='bw'?'weapon':action==='ba'?'ammo':'vest',arg);const [text,keyboard]=await shopCategory(uid,action==='bw'?'w':action==='ba'?'a':'v');return {...r,text,keyboard};}
 if(scope==='pharm'&&action==='main'){const [text,keyboard]=await pharmacyView(uid);return {ok:true,text,keyboard};}
 if(scope==='pharm'&&action==='buy'){const r=await buy(uid,'med',arg);const [text,keyboard]=await pharmacyView(uid);return {...r,text,keyboard};}
 if(scope==='bag'&&action==='main'){const [text,keyboard]=await bagView(uid);return {ok:true,text,keyboard};}
 if(scope==='bag'&&action==='use'){const r=await useMedicine(uid,arg);const [text,keyboard]=await bagView(uid);return {...r,text,keyboard};}
 return {ok:false,message:'عملیات نامعتبر است.'};
}
export async function arenaCallback(q){
 const p=String(q.data||'').split(':'),scope=p[1],action=p[2],arg=p.length>4?p[3]:null,uid=Number(p.at(-1));
 if(p[0]!=='arm')return {handled:false};
 if(uid!==q.from.id)return {handled:true,message:'این کیف مبارزه برای تو نیست.',alert:true};
 const r=await arenaAction(uid,scope,action,arg);
 return {handled:true,message:r.message||'',alert:!r.ok,text:r.text,keyboard:r.keyboard};
}

/**
 * PvP واقعی و تسویه در یک UPDATE دوکاربره.
 * گلوله، جلیقه، HP، cooldown، آمار، مرگ و غنیمت هم‌زمان ذخیره می‌شوند.
 */
export async function fight(attacker,target,kind){
 const a=Number(attacker),b=Number(target),t=now();
 if(!a||!b||a===b)return {ok:false,message:'حریف نامعتبر است.'};
 if(!['bang','shoot','attack'].includes(kind))return {ok:false,message:'نوع نبرد نامعتبر است.'};
 await syncLifeState(a);await syncLifeState(b);
 const ua=await user(a),ub=await user(b);if(!ua||!ub)return {ok:false,message:'هر دو بازیکن باید پروفایل بازی داشته باشند.'};
 const la=Number(ua.level)||1,lb=Number(ub.level)||1;
 if(la<3)return {ok:false,message:'🔒 نبرد از سطح ۳ باز می‌شود.'};
 let A=merge(ua.life_state),B=merge(ub.life_state);
 if(A.dead_until>t)return {ok:false,message:'💀 ساقی خودت مرده است؛ ابتدا زنده‌اش کن.'};
 if(B.dead_until>t)return {ok:false,message:'⚰️ ساقی حریف مرده است.'};
 if(B.protect_until>t)return {ok:false,message:'🛡 حریف بعد از زنده‌شدن محافظت می‌شود.'};
 if(B.rest_until>t)return {ok:false,message:'😴 ساقی حریف در خانه استراحت می‌کند.'};
 const left=Math.max(0,(Number(A.cd.shoot)||0)-t);if(left)return {ok:false,message:`⏳ سلاحت داغ است؛ ${Math.ceil(left)} ثانیه صبر کن.`};
 const wid=A.equipped,w=WEAPONS[wid];if(!w||!A.weapons.includes(wid))return {ok:false,message:'🔫 سلاحی فعال نکرده‌ای؛ از اسلحه‌فروشی خرید و فعال کن.'};
 const cls=w[1],pref=AMMO_TYPES[A.ammo_pref]?A.ammo_pref:'std';
 let atype=pref,ammoKey=cls==='none'?'':`${cls}:${atype}`;
 if(cls!=='none'&&Number(A.ammo[ammoKey])<=0){
  const alt=Object.keys(AMMO_TYPES).find(x=>Number(A.ammo[`${cls}:${x}`])>0);
  if(!alt)return {ok:false,message:`🕳 مهمات نداری؛ از اسلحه‌فروشی ${AMMO[cls]?.[0]||'گلوله'} بخر.`};
  atype=alt;ammoKey=`${cls}:${atype}`;
 }
 const want={bang:1,shoot:1,attack:3}[kind],cd={bang:6,shoot:10,attack:25}[kind];
 const shots=cls==='none'?want:Math.min(want,Number(A.ammo[ammoKey])||0);
 if(cls!=='none')A.ammo[ammoKey]=Math.max(0,(Number(A.ammo[ammoKey])||0)-shots);
 if(A.protect_until>t)A.protect_until=0;
 const adren=Number(A.buffs.adren)>t,dodge=Number(B.buffs.adren)>t;
 let hits=0,total=0,absorbed=0,crit=false,vestBroke=false;
 for(let i=0;i<shots;i++){
  let acc=w[7]+(kind==='bang'?.10:kind==='attack'?-.12:0)+(la-lb)*.004+(adren?.10:0)-(dodge?.10:0)+(atype==='exp'?-.03:0);
  acc=Math.max(.15,Math.min(.95,acc));if(Math.random()>acc)continue;
  hits++;
  let dmg=Math.floor(w[5]+Math.random()*(w[6]-w[5]+1))*(1+.004*(la-1))*AMMO_TYPES[atype][2]*(kind==='bang'?.8:1);
  if(kind!=='bang'&&Math.random()<.12){dmg*=1.8;crit=true;}
  dmg=Math.floor(dmg);
  const v=B.vest;
  if(v&&v.dur>0&&VESTS[v.id]){
   const pct=VESTS[v.id][1]*(atype==='ap'?.5:1),ab=Math.min(dmg*pct,v.dur);
   v.dur=Math.round((v.dur-ab)*100)/100;dmg=Math.floor(dmg-ab);absorbed+=Math.floor(ab);
   if(v.dur<=0){B.vest=null;vestBroke=true;}
  }
  total+=dmg;
 }
 A.cd.shoot=t+cd[kind];A.stats.shots=(Number(A.stats.shots)||0)+shots;A.stats.hits=(Number(A.stats.hits)||0)+hits;A.stats.damage=(Number(A.stats.damage)||0)+total;
 let recoil=0;if(kind==='attack'&&shots){recoil=Math.max(1,Math.floor(maxHp(la)*.02));A.hp=Math.max(1,A.hp-recoil);A.hp_at=t;}
 B.hp=Math.max(0,B.hp-total);B.hp_at=t;
 let killed=false,hours=2+Math.floor(lb/25);
 if(hits&&B.hp<=0){killed=true;B.dead_until=t+hours*3600;B.hp=0;B.rest_until=0;B.stats.deaths=(Number(B.stats.deaths)||0)+1;A.stats.kills=(Number(A.stats.kills)||0)+1;}
 const recent=(t-(Number(A.last_kill[String(b)])||0))<3600;
 let loot=0;
 if(killed){A.last_kill[String(b)]=t;if(Object.keys(A.last_kill).length>20){const old=Object.entries(A.last_kill).sort((x,y)=>x[1]-y[1]).slice(0,5);for(const [k] of old)delete A.last_kill[k];}
  if(!recent){const safe=Math.max(0,Number(B.home.safe)||0);loot=Math.max(0,Math.floor(Math.min((Number(ub.money)||0)*.08,30+20*la)*(1-.06*safe)));if(loot)A.stats.loot=(Number(A.stats.loot)||0)+loot;}
 }
 const oa=String(ua.life_state||'{}'),ob=String(ub.life_state||'{}');
 const rows=await all('UPDATE users SET life_state=CASE WHEN id=:a THEN :sa ELSE :sb END,money=CASE WHEN id=:a THEN money+:loot WHEN id=:b THEN money-:loot ELSE money END WHERE id IN (:a,:b) AND EXISTS(SELECT 1 FROM users WHERE id=:a AND life_state=:oa) AND EXISTS(SELECT 1 FROM users WHERE id=:b AND life_state=:ob AND money>=:loot) RETURNING id',{a,b,sa:JSON.stringify(A),sb:JSON.stringify(B),loot,oa,ob});
 if(rows.length!==2)return {ok:false,message:'وضعیت مبارزه هم‌زمان تغییر کرد؛ دوباره امتحان کن.'};
 if(loot){await auditLedger(a,'money',loot,'pvp_loot',b);await auditLedger(b,'money',-loot,'pvp_loss',a);}
 if(killed)try{await recordActivity(a,'multiplayer_win',1,3);}catch{}
 const lines=[`⚔️ ${ua.name} با ${w[0]} به ${ub.name} حمله کرد.`,`مهمات: ${AMMO_TYPES[atype][0]} · شلیک: ${shots} · اصابت: ${hits}`];
 if(!hits)lines.push('💨 همه گلوله‌ها خطا رفتند.');
 else lines.push(`💥 آسیب: ${total} · جذب جلیقه: ${absorbed}${crit?' · 🎯 ضربه بحرانی':''}`);
 if(vestBroke)lines.push('🦺 جلیقه حریف شکست!');
 if(recoil)lines.push(`↩️ لگد سلاح ${recoil} جان از تو کم کرد.`);
 if(killed)lines.push(`☠️ ساقی حریف شکست خورد و ${hours} ساعت از بازی خارج شد.`,loot?`💰 غنیمت: ${loot} پول`:'💰 غنیمتی دریافت نشد (کشتن تکراری یا گاوصندوق).');
 else lines.push(`❤️ جان باقی‌مانده حریف: ${Math.floor(B.hp)}/${maxHp(lb)}`);
 return {ok:true,killed,loot,message:lines.join('\n')};
}
