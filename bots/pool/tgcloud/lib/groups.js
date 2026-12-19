/**
 * گروه و رقابت هفتگی — هستهٔ قابل توسعهٔ group_competition.py.
 * هر گروه یک JSON state با CAS دارد؛ سهم اعضا، مأموریت روزانه، امتیاز و خزانهٔ امتیازی
 * در یک رکورد نگهداری می‌شود. خزانه فعلاً امتیاز گروهی است، نه پول قابل برداشت.
 */
import { all,get,now,esc,panel,btn,kb } from './kit.js';
const parse=s=>{try{return JSON.parse(s||'{}')||{};}catch{return {}; }};
const dateKey=()=>{const p=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const v=Object.fromEntries(p.map(x=>[x.type,x.value]));return `${v.year}-${v.month}-${v.day}`;};
const weekKey=()=>{const d=new Date(Date.now()+0),p=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tehran',weekday:'short',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(d),v=Object.fromEntries(p.map(x=>[x.type,x.value]));const days={Mon:0,Tue:1,Wed:2,Thu:3,Fri:4,Sat:5,Sun:6};const date=new Date(Date.UTC(Number(v.year),Number(v.month)-1,Number(v.day)-days[v.weekday]));return date.toISOString().slice(0,10);};
const blank=(owner,t)=>({members:{[String(owner)]:{role:'founder',points:0,messages:0,events:{},joined_at:t}},treasury:{points:0},mission:{day:dateKey(),event:'messages',title:'۲۵ تعامل با ربات در گروه',target:25,progress:0,claimed:false}});
async function group(chat){return get('SELECT chat_id,title,owner_id,state,points,weekly_points,week_key,created_at FROM pool_groups WHERE chat_id=:c',{c:chat});}
export async function ensureGroup(chat,title,uid){
 const c=Number(chat),u=Number(uid),t=now(),week=weekKey();
 await all("INSERT INTO pool_groups(chat_id,title,owner_id,state,points,weekly_points,week_key,created_at) VALUES(:c,:title,:u,:state,0,0,:week,:t) ON CONFLICT(chat_id) DO UPDATE SET title=CASE WHEN pool_groups.title='' THEN :title ELSE pool_groups.title END",{c,title:String(title||'گروه ساقی‌پول'),u,state:JSON.stringify(blank(u,t)),week,t});
 for(let i=0;i<4;i++){
  const g=await group(c);if(!g)return null;const old=String(g.state||'{}'),s=parse(old);
  if(!s.members)s.members={};if(!s.treasury)s.treasury={points:0};
  if(!s.members[String(u)])s.members[String(u)]={role:Number(g.owner_id)===u?'founder':'member',points:0,messages:0,events:{},joined_at:t};
  if(!s.mission||s.mission.day!==dateKey())s.mission={day:dateKey(),event:'messages',title:'۲۵ پیام در گروه',target:25,progress:0,claimed:false};
  const rows=await all('UPDATE pool_groups SET state=:v WHERE chat_id=:c AND state=:old RETURNING chat_id',{v:JSON.stringify(s),c,old});
  if(rows.length)return await group(c);
 }
 return group(c);
}
async function mutate(chat,uid,fn){
 for(let i=0;i<6;i++){
  const g=await ensureGroup(chat,'گروه ساقی‌پول',uid);if(!g)return {ok:false,message:'گروه پیدا نشد.'};
  const old=String(g.state||'{}'),s=parse(old),m=s.members?.[String(uid)];
  const result=fn(s,g,m);if(result?.error)return {ok:false,message:result.message};
  const week=weekKey(),weekly=String(g.week_key||'')===week?Number(g.weekly_points)||0:0;
  const rows=await all('UPDATE pool_groups SET state=:v,points=points+:p,weekly_points=:wp,week_key=:week WHERE chat_id=:c AND state=:old RETURNING chat_id',{v:JSON.stringify(s),p:Number(result?.points)||0,wp:weekly+(Number(result?.points)||0),week,c:Number(chat),old});
  if(rows.length)return {ok:true,result,state:s,group:await group(chat)};
 }
 return {ok:false,message:'وضعیت گروه هم‌زمان تغییر کرد؛ دوباره امتحان کن.'};
}
const EVENT_POINTS={messages:1,work:3,farm_sell:3,game_win:5,pet_action:2,social:2,home_chore:2,factory_collect:3};
export async function recordGroupEvent(chat,uid,event='messages',amount=1,title=''){
 if(!chat||Number(chat)>=0)return {ok:false};
 const points=(EVENT_POINTS[event]||1)*Math.max(1,Math.min(10,Number(amount)||1));
 return mutate(chat,uid,(s,g,m)=>{
  const day=dateKey();if(!s.mission||s.mission.day!==day)s.mission={day,event:'messages',title:'۲۵ پیام در گروه',target:25,progress:0,claimed:false};
  m.points=(Number(m.points)||0)+points;m.events=m.events||{};m.events[event]=(Number(m.events[event])||0)+(Number(amount)||1);
  if(event==='messages')m.messages=(Number(m.messages)||0)+amount;
  if(event===s.mission.event&&!s.mission.claimed)s.mission.progress=Math.min(s.mission.target,s.mission.progress+amount);
  return {points};
 });
}
export async function groupView(chat,uid,title='گروه'){
 const g=await ensureGroup(chat,title,uid);if(!g)return [panel('👥 گروه',['این دستور فقط در گروه قابل استفاده است.']),kb([])];
 const s=parse(g.state),members=Object.values(s.members||{}),m=s.members[String(uid)]||{},level=Math.floor((Number(g.points)||0)/1000)+1,week=String(g.week_key||'')===weekKey()?Number(g.weekly_points)||0:0;
 return [panel(`👥 ${esc(g.title)}`,[`👑 بنیان‌گذار: ${g.owner_id}`,`👤 اعضای فعال ثبت‌شده: ${members.length}`,`⭐ سطح گروه: ${level}`,`🏆 امتیاز کل: ${Number(g.points)||0}`,`📅 امتیاز این هفته: ${week}`,`🎖 امتیاز مشارکت تو: ${Number(m.points)||0}`,`🪙 خزانه امتیازی: ${Number(s.treasury?.points)||0}`,'امتیاز گروهی پول واقعی یا موجودی قابل برداشت نیست.']),kb([btn('🎯 مأموریت گروهی',`gc:${uid}:mission`,'primary'),btn('🏆 رتبه گروه‌ها',`gc:${uid}:rank`,'primary')],[btn('🪙 خزانه امتیازی',`gc:${uid}:treasury`,'primary'),btn('👥 مشارکت اعضا',`gc:${uid}:members`,'primary')],[btn('🛡 مدیران گروه',`gc:${uid}:admins`,'')],[btn('↩️ منو',`q:${uid}:menu`,'')])];
}
export async function groupMissionView(chat,uid){
 const g=await ensureGroup(chat,'گروه ساقی‌پول',uid);if(!g)return groupView(chat,uid);
 const m=parse(g.state).mission||{},pct=Math.floor(100*(Number(m.progress)||0)/Math.max(1,Number(m.target)||1));
 return [panel('🎯 مأموریت روزانه گروه',[`📌 ${m.title||'مأموریت گروهی'}`,`پیشرفت: ${m.progress||0}/${m.target||25} · ${pct}٪`,m.claimed?'✅ جایزه امروز دریافت شده است.':m.progress>=m.target?'🎉 مأموریت کامل شد؛ جایزه را دریافت کنید.':'اعضای گروه با فعالیت روزانه پیشرفت را کامل می‌کنند.','🎁 جایزه: ۵۰۰ امتیاز خزانه + ۱۰۰ امتیاز مشارکت برای دریافت‌کننده.']),kb([btn(m.claimed?'دریافت‌شده':m.progress>=m.target?'🎁 دریافت جایزه':'🔒 هنوز کامل نشده',`gc:${uid}:claim`,m.progress>=m.target&&!m.claimed?'success':'')],[btn('↩️ گروه',`gc:${uid}:view`,'')])];
}
export async function claimGroupMission(chat,uid){
 const r=await mutate(chat,uid,(s,g,m)=>{
  const x=s.mission;if(!x||x.progress<x.target)return {error:true,message:'مأموریت گروه هنوز کامل نشده است.'};
  if(x.claimed)return {error:true,message:'جایزه امروز قبلاً دریافت شده است.'};
  x.claimed=true;s.treasury.points=(Number(s.treasury.points)||0)+500;m.points=(Number(m.points)||0)+100;return {points:500};
 });
 return r.ok?{ok:true,message:'🎉 ۵۰۰ امتیاز به خزانه و ۱۰۰ امتیاز به مشارکت تو اضافه شد.'}:r;
}
export async function groupRankView(chat,uid){
 const rows=await all('SELECT chat_id,title,points,weekly_points,week_key FROM pool_groups ORDER BY points DESC LIMIT 10');
 const lines=rows.length?rows.map((x,i)=>`${i+1}. ${esc(x.title)} · ${Number(x.points)||0} امتیاز · این هفته ${String(x.week_key||'')===weekKey()?Number(x.weekly_points)||0:0}`):['هنوز گروهی ثبت نشده است.'];
 return [panel('🏆 رتبه‌بندی گروه‌ها',lines),kb([btn('↩️ گروه من',`gc:${uid}:view`,'')])];
}
export async function groupMembersView(chat,uid){
 const g=await ensureGroup(chat,'گروه ساقی‌پول',uid),s=parse(g?.state),members=Object.entries(s.members||{}).sort((a,b)=>(b[1].points||0)-(a[1].points||0)).slice(0,15);
 const lines=members.map(([id,m],i)=>`${i+1}. ${id} · ${m.role} · ${m.points||0} امتیاز · ${m.messages||0} پیام`);
 return [panel('👥 مشارکت اعضا',lines.length?lines:['هنوز عضوی ثبت نشده است.']),kb([btn('↩️ گروه',`gc:${uid}:view`,'')])];
}
export async function groupTreasuryView(chat,uid){
 const g=await ensureGroup(chat,'گروه ساقی‌پول',uid),s=parse(g?.state);
 return [panel('🪙 خزانه امتیازی گروه',[`امتیاز خزانه: ${Number(s.treasury?.points)||0}`,'این خزانه فعلاً امتیازی است و به پول/الماس بازیکنان تبدیل نمی‌شود.','سیستم واریز/برداشت مالی تا زمان طراحی تراکنش چندرکوردی امن فعال نمی‌شود.']),kb([btn('↩️ گروه',`gc:${uid}:view`,'')])];
}
export async function groupCommand(chat,uid,text,title='گروه'){
 if(!chat||Number(chat)>=0)return {handled:true,message:'این دستور فقط در گروه تلگرام قابل استفاده است.'};
 const v=String(text||'').trim();
 if(v==='گروه') {const [t,k]=await groupView(chat,uid,title);return {handled:true,text:t,keyboard:k};}
 if(v==='ماموریت گروهی'){const [t,k]=await groupMissionView(chat,uid);return {handled:true,text:t,keyboard:k};}
 if(v==='رتبه گروه'){const [t,k]=await groupRankView(chat,uid);return {handled:true,text:t,keyboard:k};}
 if(v==='خزانه گروه'){const [t,k]=await groupTreasuryView(chat,uid);return {handled:true,text:t,keyboard:k};}
 const admin=v.match(/^گروه\\s+ادمین\\s*([+-])\\s*(\\d{4,20})$/);if(admin){const r=await setGroupAdmin(chat,uid,admin[2],admin[1]==='+');return {handled:true,message:r.ok?(admin[1]==='+'?'مدیر گروه اضافه شد.':'مدیر گروه حذف شد.'):r.message};}
 return {handled:false};
}
export async function setGroupAdmin(chat,uid,target,add=true){
 const g=await group(chat);if(!g)return {ok:false,message:'گروه ثبت نشده است.'};
 if(Number(g.owner_id)!==Number(uid))return {ok:false,message:'فقط بنیان‌گذار ثبت‌شده گروه می‌تواند مدیر تعیین کند.'};
 const targetId=String(Number(target));
 return mutate(chat,uid,(state,row)=>{
  const member=state.members?.[targetId];if(!member)return {error:true,message:'این کاربر هنوز در بازیِ این گروه ثبت نشده است.'};
  if(targetId===String(uid))return {error:true,message:'نقش بنیان‌گذار قابل تغییر نیست.'};
  if(add&&member.role==='admin')return {error:true,message:'این کاربر از قبل مدیر گروه است.'};
  if(!add&&member.role!=='admin')return {error:true,message:'این کاربر مدیر گروه نیست.'};
  member.role=add?'admin':'member';return {points:0};
 });
}
export async function groupAdminsView(chat,uid){
 const g=await ensureGroup(chat,'گروه ساقی‌پول',uid),s=parse(g?.state),list=Object.entries(s.members||{}).filter(([,m])=>m.role==='admin');
 const lines=[`بنیان‌گذار: ${g?.owner_id||'-'}`,...(list.length?list.map(([id])=>`• ${id}`):['مدیر اضافه‌ای ثبت نشده است.']),'برای افزودن: گروه ادمین + شناسه','برای حذف: گروه ادمین - شناسه'];
 return [panel('🛡 مدیران گروه',lines),kb([btn('↩️ گروه',`gc:${uid}:view`,'')])];
}
export async function groupCallback(q){
 const [kind,owner,action]=String(q.data||'').split(':');if(kind!=='gc')return {handled:false};
 if(Number(owner)!==q.from.id)return {handled:true,message:'این پنل گروه برای تو نیست.',alert:true};
 const chat=q.message?.chat?.id;if(!chat)return {handled:true,message:'گروه پیدا نشد.',alert:true};
 if(action==='claim'){const r=await claimGroupMission(chat,q.from.id),[t,k]=await groupMissionView(chat,q.from.id);return {handled:true,message:r.message,alert:!r.ok,text:t,keyboard:k};}
 const view=action==='mission'?groupMissionView:action==='rank'?groupRankView:action==='members'?groupMembersView:action==='treasury'?groupTreasuryView:action==='admins'?groupAdminsView:groupView;
 const [t,k]=await view(chat,q.from.id);return {handled:true,text:t,keyboard:k};
}
