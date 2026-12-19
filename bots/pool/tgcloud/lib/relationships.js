/**
 * سیستم رابطه و ازدواج — پورت افزایشی از life.py.
 * هر دو طرف در یک UPDATE اتمیک و با compare-and-swap ذخیره می‌شوند؛
 * یک کاربر نمی‌تواند هم‌زمان در دو رابطه فعال باشد.
 */
import { all,get,now,esc,panel,btn,kb,kvGet,kvSet,kvDel,randomChars } from './kit.js';
import { recordActivity } from './progression.js';
import { auditLedger } from './economy.js';
const parse=s=>{try{return JSON.parse(s||'{}')||{};}catch{return {}; }};
const dateKey=()=>{const p=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const v=Object.fromEntries(p.map(x=>[x.type,x.value]));return `${v.year}-${v.month}-${v.day}`;};
async function user(uid){return get('SELECT id,name,money,relationship_state FROM users WHERE id=:i',{i:uid});}
const empty=s=>!s||!s.partner_id||s.status!=='active';
const pairState=(id,partner,kind,created)=>({id,partner_id:partner,kind,status:'active',love:0,trust:0,passion:0,xp:0,level:1,created_at:created,last_activity:created,cooldowns:{},daily:{},});
export async function createPair(a,b,kind='marriage'){
 a=Number(a);b=Number(b);if(!a||!b||a===b)return {ok:false,message:'انتخاب طرف رابطه نامعتبر است.'};
 const ua=await user(a),ub=await user(b);if(!ua||!ub)return {ok:false,message:'هر دو بازیکن باید ابتدا وارد بازی شده باشند.'};
 const sa=parse(ua.relationship_state),sb=parse(ub.relationship_state);
 if(!empty(sa)||!empty(sb))return {ok:false,message:'یکی از دو بازیکن در حال حاضر رابطه فعال دارد.'};
 const id=randomChars('abcdefghjkmnpqrstuvwxyz23456789',16),t=now(),na=pairState(id,b,kind,t),nb=pairState(id,a,kind,t);
 const rows=await all("UPDATE users SET relationship_state=CASE WHEN id=:a THEN :sa ELSE :sb END WHERE id IN (:a,:b) AND EXISTS(SELECT 1 FROM users WHERE id=:a AND relationship_state=:oa) AND EXISTS(SELECT 1 FROM users WHERE id=:b AND relationship_state=:ob) RETURNING id",{a,b,sa:JSON.stringify(na),sb:JSON.stringify(nb),oa:String(ua.relationship_state||'{}'),ob:String(ub.relationship_state||'{}')});
 return rows.length===2?{ok:true,id,message:'💞 رابطه با موفقیت آغاز شد؛ حالا با تعامل‌های روزانه پیوندتان را قوی‌تر کنید.'}:{ok:false,message:'وضعیت یکی از بازیکنان هم‌زمان تغییر کرد؛ دوباره امتحان کنید.'};
}
export async function propose(uid,target){
 const a=Number(uid),b=Number(target);if(!a||!b||a===b)return {ok:false,message:'برای خودت نمی‌توانی درخواست بفرستی.'};
 const ua=await user(a),ub=await user(b);if(!ua||!ub)return {ok:false,message:'هر دو بازیکن باید پروفایل بازی داشته باشند.'};
 if(!empty(parse(ua.relationship_state))||!empty(parse(ub.relationship_state)))return {ok:false,message:'یکی از شما در رابطه فعال است.'};
 const key=`rel:proposal:${b}`,t=now(),proposal={from:a,name:ua.name,created:t,expires:t+300};
 const inserted=await all('INSERT INTO kv(k,v,until) VALUES(:k,:v,:u) ON CONFLICT(k) DO UPDATE SET v=:v,until=:u WHERE kv.until<=:t RETURNING k',{k:key,v:JSON.stringify(proposal),u:t+300,t});
 if(!inserted.length)return {ok:false,message:'برای این بازیکن یک درخواست دیگر در انتظار پاسخ است.'};
 return {ok:true,message:`💌 درخواست رابطه برای ${esc(ub.name)} فرستاده شد؛ او ۵ دقیقه فرصت پاسخ دارد.`};
}
export async function acceptProposal(uid){
 const b=Number(uid),key=`rel:proposal:${b}`,p=await kvGet(key);
 if(!p||Number(p.expires)<=now())return {ok:false,message:'درخواست فعالی برای تو وجود ندارد یا منقضی شده است.'};
 const r=await createPair(Number(p.from),b,'marriage');
 if(r.ok)await kvDel(key);
 return r;
}
export async function rejectProposal(uid){
 const key=`rel:proposal:${Number(uid)}`,p=await kvGet(key);
 if(!p)return {ok:false,message:'درخواستی برای رد کردن وجود ندارد.'};
 await kvDel(key);return {ok:true,message:'درخواست رابطه رد شد.'};
}
export async function relationshipView(uid,name='بازیکن'){
 const u=await user(uid);if(!u)return [panel('💞 رابطه',['پروفایل پیدا نشد.']),kb([btn('🏠 منو',`q:${uid}:menu`,'')])];
 const s=parse(u.relationship_state);
 if(empty(s))return [panel('💞 رابطه من',['هنوز رابطه فعالی نداری.','برای درخواست، روی پیام بازیکن ریپلای کن و بنویس «خواستگاری».','طرف مقابل با فرمان «قبول» یا «رد» پاسخ می‌دهد.']),kb([btn('🏠 منو',`q:${uid}:menu`,'')])];
 const partner=await user(s.partner_id),lines=[`💞 همراه: <b>${esc(partner?.name||'بازیکن')}</b>`,`⭐ سطح رابطه: ${s.level}`,`❤️ عشق: ${s.love}/100`,`🤝 اعتماد: ${s.trust}/100`,`🔥 اشتیاق: ${s.passion}/100`,`✨ تجربه رابطه: ${s.xp}`,'','با تعامل‌های روزانه، سطح و کیفیت رابطه را بالا ببر.'];
 const rows=[[btn('💬 گفت‌وگو',`rel:${uid}:talk`,'primary'),btn('🌹 ابراز علاقه (۱۰۰)',`rel:${uid}:love`,'primary')],[btn('🌆 قرار (۲۰۰)',`rel:${uid}:date`,'success'),btn('✈️ سفر (۵۰۰)',`rel:${uid}:trip`,'success')],[btn('🎁 هدیه (۱۰۰)',`rel:${uid}:gift`,'primary'),btn('📅 تعامل روزانه',`rel:${uid}:daily`,'primary')],[btn('⚠️ پایان رابطه',`rel:${uid}:divorce`,'danger')],[btn('🏠 منو',`q:${uid}:menu`,'')]];
 return [panel(`💞 رابطه ${esc(name)}`,lines),kb(...rows)];
}
export async function relationshipAction(uid,action){
 const u=await user(uid);if(!u)return {ok:false,message:'پروفایل پیدا نشد.'};
 const sa=parse(u.relationship_state);if(empty(sa))return {ok:false,message:'رابطه فعالی نداری.'};
 const partner=await user(sa.partner_id);if(!partner)return {ok:false,message:'پروفایل همراه پیدا نشد.'};
 const sb=parse(partner.relationship_state);if(sb.id!==sa.id||Number(sb.partner_id)!==Number(uid))return {ok:false,message:'وضعیت دوطرفه رابطه هماهنگ نیست؛ به پشتیبانی اطلاع بده.'};
 const actions={
  talk:{cost:0,love:5,trust:3,passion:1,xp:3,text:'💬 گفت‌وگوی خوبی داشتید؛ رابطه گرم‌تر شد.'},
  love:{cost:100,love:10,trust:3,passion:5,xp:5,text:'🌹 ابراز علاقه انجام شد.'},
  date:{cost:200,love:15,trust:10,passion:10,xp:10,text:'🌆 قرار دونفره عالی بود.'},
  trip:{cost:500,love:25,trust:15,passion:20,xp:20,text:'✈️ سفر مشترک خاطره‌ساز شد.'},
  gift:{cost:100,love:12,trust:5,passion:15,xp:7,text:'🎁 هدیه با موفقیت تقدیم شد.'},
  daily:{cost:0,love:5,trust:5,passion:3,xp:5,text:'📅 تعامل روزانه ثبت شد.'}
 };
 const a=actions[action];if(!a)return {ok:false,message:'تعامل نامعتبر است.'};
 const t=now(),day=dateKey(),cool=Number(sa.cooldowns?.[uid])||0;
 if(action==='daily'&&sa.daily?.[uid]===day)return {ok:false,message:'تعامل روزانه را امروز انجام داده‌ای.'};
 if(action!=='daily'&&t-cool<30)return {ok:false,message:'برای تعامل بعدی کمی صبر کن.'};
 if(Number(u.money)<a.cost)return {ok:false,message:`برای این تعامل ${a.cost} پول لازم داری.`};
 const next={...sa,love:Math.min(100,sa.love+a.love),trust:Math.min(100,sa.trust+a.trust),passion:Math.min(100,sa.passion+a.passion),xp:sa.xp+a.xp,last_activity:t,cooldowns:{...(sa.cooldowns||{}),[uid]:t},daily:{...(sa.daily||{})}};
 if(action==='daily')next.daily[uid]=day;
 next.level=Math.min(100,Math.floor(next.xp/100)+1);
 const nextA=JSON.stringify({...next,partner_id:sa.partner_id}),nextB=JSON.stringify({...next,partner_id:Number(uid)});
 const rows=await all('UPDATE users SET relationship_state=CASE WHEN id=:a THEN :sa ELSE :sb END,money=CASE WHEN id=:a THEN money-:cost ELSE money END WHERE id IN (:a,:b) AND EXISTS(SELECT 1 FROM users WHERE id=:a AND relationship_state=:oa AND money>=:cost) AND EXISTS(SELECT 1 FROM users WHERE id=:b AND relationship_state=:ob) RETURNING id',{a:Number(uid),b:Number(sa.partner_id),sa:nextA,sb:nextB,cost:a.cost,oa:String(u.relationship_state||'{}'),ob:String(partner.relationship_state||'{}')});
 if(rows.length!==2)return {ok:false,message:'تعامل هم‌زمان انجام نشد؛ دوباره پنل را باز کن.'};
 if(a.cost)await auditLedger(uid,'money',-a.cost,`relationship_${action}`,sa.partner_id);
 try{await recordActivity(uid,'social',1,a.xp);}catch{}
 return {ok:true,message:`${a.text} · +${a.xp} XP رابطه${a.cost?` · -${a.cost} پول`:''}`};
}
export async function endRelationship(uid,confirm=false){
 if(!confirm)return {ok:false,confirm:true,message:'پایان رابطه برگشت‌پذیر نیست. آیا مطمئنی؟'};
 const u=await user(uid);if(!u)return {ok:false,message:'پروفایل پیدا نشد.'};
 const sa=parse(u.relationship_state);if(empty(sa))return {ok:false,message:'رابطه فعالی نداری.'};
 const partner=await user(sa.partner_id);if(!partner)return {ok:false,message:'پروفایل همراه پیدا نشد.'};
 const sb=parse(partner.relationship_state);
 const rows=await all("UPDATE users SET relationship_state='{}' WHERE id IN (:a,:b) AND EXISTS(SELECT 1 FROM users WHERE id=:a AND relationship_state=:oa) AND EXISTS(SELECT 1 FROM users WHERE id=:b AND relationship_state=:ob) RETURNING id",{a:Number(uid),b:Number(sa.partner_id),oa:String(u.relationship_state||'{}'),ob:String(partner.relationship_state||'{}')});
 return rows.length===2?{ok:true,message:'💔 رابطه پایان یافت.'}:{ok:false,message:'وضعیت رابطه تغییر کرده؛ دوباره تلاش کن.'};
}
export async function relationshipCallback(q){
 const [kind,owner,action]=String(q.data||'').split(':');if(kind!=='rel')return {handled:false};
 if(Number(owner)!==q.from.id)return {handled:true,message:'این پنل رابطه برای تو نیست.',alert:true};
 if(action==='divorce')return {handled:true,message:'پایان رابطه برگشت‌پذیر نیست. برای تأیید دوباره بزن.',text:'⚠️ تأیید پایان رابطه؟',keyboard:kb([btn('💔 بله، پایان بده',`rel:${owner}:divorce_confirm`,'danger'),btn('↩️ انصراف',`rel:${owner}:view`,'')])};
 if(action==='divorce_confirm'){const r=await endRelationship(q.from.id,true),[t,k]=await relationshipView(q.from.id,q.from.first_name);return {handled:true,message:r.message,alert:!r.ok,text:t,keyboard:k};}
 if(action==='view'){const [t,k]=await relationshipView(q.from.id,q.from.first_name);return {handled:true,text:t,keyboard:k};}
 const r=await relationshipAction(q.from.id,action),[t,k]=await relationshipView(q.from.id,q.from.first_name);
 return {handled:true,message:r.message,alert:!r.ok,text:t,keyboard:k};
}
