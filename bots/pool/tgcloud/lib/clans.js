/**
 * اتحادهای چندگروهی — پایهٔ clan/research از world_systems.py.
 * خزانه در این نسخه امتیاز مشارکت است، نه پول/الماس؛ تراکنش مالی چندحسابی تا پیاده‌سازی امن فعال نمی‌شود.
 */
import { all,get,now,esc,panel,btn,kb,randomChars } from './kit.js';
const parse=s=>{try{return JSON.parse(s||'{}')||{};}catch{return {}; }};
const level=xp=>Math.max(1,Math.min(20,Math.floor(Math.sqrt(Math.max(0,Number(xp)||0)/1000))+1));
async function user(uid){return get('SELECT id,name,level FROM users WHERE id=:i',{i:uid});}
async function clan(id){return get('SELECT clan_id,name,leader_id,state,xp,treasury_points,created_at FROM pool_clans WHERE clan_id=:id',{id});}
export async function clanForUser(uid){
 const rows=await all('SELECT clan_id,name,leader_id,state,xp,treasury_points,created_at FROM pool_clans ORDER BY created_at ASC');
 for(const c of rows){const s=parse(c.state);if(s.members?.[String(uid)])return {...c,data:s};}
 return null;
}
async function mutate(id,fn){
 for(let i=0;i<6;i++){
  const c=await clan(id);if(!c)return {ok:false,message:'اتحاد پیدا نشد.'};
  const old=String(c.state||'{}'),s=parse(old),r=fn(s,c);
  if(r?.error)return {ok:false,message:r.message};
  const rows=await all('UPDATE pool_clans SET state=:v,xp=xp+:xp,treasury_points=treasury_points+:tp,leader_id=:leader WHERE clan_id=:id AND state=:old RETURNING clan_id',{v:JSON.stringify(s),xp:Number(r?.xp)||0,tp:Number(r?.tp)||0,leader:Number(r?.leader)||Number(c.leader_id),id,old});
  if(rows.length)return {ok:true,result:r,clan:await clan(id)};
 }
 return {ok:false,message:'اتحاد هم‌زمان تغییر کرد؛ دوباره امتحان کن.'};
}
export async function createClan(uid,name){
 const u=await user(uid);if(!u)return {ok:false,message:'ابتدا وارد بازی شو.'};
 if(Number(u.level)<10)return {ok:false,message:'ساخت اتحاد از سطح ۱۰ باز می‌شود.'};
 if(await clanForUser(uid))return {ok:false,message:'از قبل عضو یک اتحاد هستی.'};
 const n=String(name||'').trim().replace(/[<>]/g,'').slice(0,24);
 if(n.length<3)return {ok:false,message:'نام اتحاد باید حداقل ۳ حرف باشد.'};
 const id=randomChars('ABCDEFGHJKLMNPQRSTUVWXYZ23456789',8),t=now(),state={members:{[String(uid)]:{role:'leader',points:0,joined_at:t}},research:{economy:0,defense:0,agriculture:0,industry:0,welfare:0},created_at:t};
 const rows=await all('INSERT INTO pool_clans(clan_id,name,leader_id,state,xp,treasury_points,created_at) VALUES(:id,:name,:leader,:state,0,0,:t) RETURNING clan_id',{id,name:n,leader:uid,state:JSON.stringify(state),t});
 return rows.length?{ok:true,message:`👑 اتحاد «${esc(n)}» ساخته شد. کد اتحاد: <code>${id}</code>`,id}:{ok:false,message:'ساخت اتحاد انجام نشد؛ دوباره تلاش کن.'};
}
export async function joinClan(uid,id){
 const u=await user(uid);if(!u)return {ok:false,message:'ابتدا وارد بازی شو.'};
 if(Number(u.level)<5)return {ok:false,message:'عضویت در اتحاد از سطح ۵ باز می‌شود.'};
 if(await clanForUser(uid))return {ok:false,message:'از قبل عضو یک اتحاد هستی؛ ابتدا خارج شو.'};
 const c=await clan(String(id||'').toUpperCase());if(!c)return {ok:false,message:'کد اتحاد پیدا نشد.'};
 const cap=Math.min(50,10+Math.max(0,level(c.xp)-1)*2);
 return mutate(c.clan_id,(s)=>{
  if(s.members?.[String(uid)])return {error:true,message:'از قبل عضو این اتحاد هستی.'};
  if(Object.keys(s.members||{}).length>=cap)return {error:true,message:'ظرفیت اعضای اتحاد تکمیل است.'};
  s.members=s.members||{};s.members[String(uid)]={role:'member',points:0,joined_at:now()};return {xp:25,tp:25};
 });
}
export async function leaveClan(uid){
 const c=await clanForUser(uid);if(!c)return {ok:false,message:'عضو هیچ اتحادی نیستی.'};
 const ids=Object.keys(c.data.members||{}),members=c.data.members;
 return mutate(c.clan_id,(s,row)=>{
  delete s.members[String(uid)];
  let leader=Number(row.leader_id);
  if(leader===Number(uid)){
   const remaining=Object.entries(s.members).sort((a,b)=>(a[1].joined_at||0)-(b[1].joined_at||0));
   if(!remaining.length)return {delete:true,leader:0};
   const [next,m]=remaining[0];m.role='leader';leader=Number(next);
  }
  return {leader};
 }).then(async r=>{
  if(r.ok&&r.result?.delete){await all('DELETE FROM pool_clans WHERE clan_id=:id',{id:c.clan_id});return {ok:true,message:'اتحاد بدون عضو شد و حذف شد.'};}
  return r.ok?{ok:true,message:'از اتحاد خارج شدی.'}:r;
 });
}
const EVENT={work:2,farm_sell:3,factory_collect:4,pet_action:2,social:2,game_finish:3,multiplayer_win:5,home_chore:2,city_open:1};
export async function recordClanEvent(uid,event,amount=1){
 const c=await clanForUser(uid);if(!c)return false;
 const pts=(EVENT[event]||0)*Math.max(1,Math.min(10,Number(amount)||1));if(!pts)return false;
 const r=await mutate(c.clan_id,(s)=>{
  const m=s.members?.[String(uid)];if(!m)return {error:true,message:'عضو اتحاد نیستی.'};
  m.points=(Number(m.points)||0)+pts;m.events=m.events||{};m.events[event]=(Number(m.events[event])||0)+(Number(amount)||1);return {xp:pts,tp:pts};
 });
 return r.ok;
}
export async function clanView(uid){
 const c=await clanForUser(uid);if(!c)return [panel('🛡 اتحاد من',['هنوز عضو اتحادی نیستی.','برای ساخت: ساخت اتحاد نام','برای عضویت: پیوستن کد اتحاد','ساخت از سطح ۱۰ و عضویت از سطح ۵ باز می‌شود.']),kb([btn('🏠 منو',`q:${uid}:menu`,'')])];
 const s=c.data,m=s.members[String(uid)],members=Object.entries(s.members).sort((a,b)=>(b[1].points||0)-(a[1].points||0)).slice(0,10),lv=level(c.xp);
 return [panel(`🛡 اتحاد ${esc(c.name)}`,[`کد: <code>${c.clan_id}</code>`,`👑 رهبر: ${c.leader_id}`,`⭐ سطح اتحاد: ${lv}/20 · XP: ${c.xp}`,`👥 اعضا: ${Object.keys(s.members).length}/${Math.min(50,10+(lv-1)*2)}`,`🪙 خزانه امتیازی: ${c.treasury_points}`,`🎖 مشارکت تو: ${m.points||0}`,'','۱۰ مشارکت‌کننده برتر:',...members.map(([id,x],i)=>`${i+1}. ${id} · ${x.points||0} امتیاز`)]),kb([btn('🔬 پژوهش اتحاد',`cl:${uid}:research`,'primary'),btn('🏆 رتبه اتحادها',`cl:${uid}:rank`,'primary')],[btn('🚪 خروج از اتحاد',`cl:${uid}:leave`,'danger'),btn('🏠 منو',`q:${uid}:menu`,'')])];
}
const RESEARCH={economy:['💰 اقتصاد', 'افزایش امتیاز فعالیت مالی'],defense:['🛡 دفاع', 'کاهش آسیب در رویدادهای دفاعی'],agriculture:['🌾 کشاورزی','افزایش امتیاز مزرعه'],industry:['🏭 صنعت','افزایش امتیاز کارخانه'],welfare:['❤️ رفاه','افزایش امتیاز فعالیت اجتماعی']};
export async function clanResearchView(uid){
 const c=await clanForUser(uid);if(!c)return clanView(uid);
 const s=c.data,rows=[],lines=[`خزانه امتیازی: ${c.treasury_points}`];
 for(const [key,[title,desc]] of Object.entries(RESEARCH)){
  const lv=Number(s.research?.[key])||0,cost=(lv+1)*250;
  lines.push(`${title} · سطح ${lv}/5 · ${desc} · هزینه بعدی ${lv>=5?'حداکثر':cost+' امتیاز'}`);
  if(lv<5)rows.push([btn(`ارتقای ${title} · ${cost}`,`cl:${uid}:upgrade:${key}`,'success')]);
 }
 rows.push([btn('↩️ اتحاد',`cl:${uid}:view`,'')]);
 return [panel('🔬 پژوهش اتحاد',lines),kb(...rows)];
}
export async function upgradeClanResearch(uid,key){
 if(!RESEARCH[key])return {ok:false,message:'پژوهش نامعتبر است.'};
 const c=await clanForUser(uid);if(!c)return {ok:false,message:'عضو اتحادی نیستی.'};
 if(Number(c.leader_id)!==Number(uid))return {ok:false,message:'فقط رهبر اتحاد پژوهش را ارتقا می‌دهد.'};
 return mutate(c.clan_id,(s,row)=>{
  const lv=Number(s.research?.[key])||0,cost=(lv+1)*250;
  if(lv>=5)return {error:true,message:'این پژوهش به حداکثر سطح رسیده است.'};
  if(Number(row.treasury_points)<cost)return {error:true,message:`برای پژوهش ${cost} امتیاز خزانه لازم است.`};
  s.research[key]=lv+1;return {tp:-cost,xp:0};
 });
}
export async function clanRankView(uid){
 const rows=await all('SELECT clan_id,name,leader_id,xp,treasury_points FROM pool_clans ORDER BY xp DESC LIMIT 10');
 const lines=rows.length?rows.map((x,i)=>`${i+1}. ${esc(x.name)} · سطح ${level(x.xp)} · ${x.xp} XP · خزانه ${x.treasury_points}`):['هنوز اتحادی ثبت نشده است.'];
 return [panel('🏆 رتبه اتحادها',lines),kb([btn('↩️ اتحاد من',`cl:${uid}:view`,'')])];
}
export async function clanCallback(q){
 const [kind,owner,action,arg]=String(q.data||'').split(':');if(kind!=='cl')return {handled:false};
 if(Number(owner)!==q.from.id)return {handled:true,message:'این پنل اتحاد برای تو نیست.',alert:true};
 if(action==='leave'){const r=await leaveClan(q.from.id),[t,k]=await clanView(q.from.id);return {handled:true,message:r.message,alert:!r.ok,text:t,keyboard:k};}
 if(action==='upgrade'){const r=await upgradeClanResearch(q.from.id,arg),[t,k]=await clanResearchView(q.from.id);return {handled:true,message:r.message|| (r.ok?'پژوهش ارتقا یافت.':''),alert:!r.ok,text:t,keyboard:k};}
 const view=action==='research'?clanResearchView:action==='rank'?clanRankView:clanView;
 const [t,k]=await view(q.from.id);return {handled:true,text:t,keyboard:k};
}
export async function clanCommand(uid,text){
 const v=String(text||'').trim();
 if(v==='اتحاد'){const [t,k]=await clanView(uid);return {handled:true,text:t,keyboard:k};}
 if(v==='تحقیق اتحاد'){const [t,k]=await clanResearchView(uid);return {handled:true,text:t,keyboard:k};}
 if(v==='رتبه اتحاد'){const [t,k]=await clanRankView(uid);return {handled:true,text:t,keyboard:k};}
 if(v==='ترک اتحاد'){const r=await leaveClan(uid);return {handled:true,message:r.message};}
 const create=v.match(/^ساخت اتحاد\s+(.{3,24})$/);if(create){const r=await createClan(uid,create[1]);return {handled:true,message:r.message};}
 const join=v.match(/^پیوستن\s+([A-Z2-9]{8})$/i);if(join){const r=await joinClan(uid,join[1]);return {handled:true,message:r.message};}
 return {handled:false};
}
