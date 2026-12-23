/**
 * دعوت امن و ضدتقلب — CAPTCHA + حداقل ۳ کار موفق + سن حساب ۱۰ دقیقه + سقف ۵۰ پاداش روزانه.
 * پاداش referrer با SQLite trigger در همان تراکنش تغییر status پرداخت می‌شود؛
 * هر referred_id فقط یک ردیف دارد و هر انتقال فقط یک‌بار می‌تواند qualified شود.
 */
import { all,run,get,now,esc,panel,btn,kb,randomChars } from './kit.js';
import { isEconomyFrozen } from './owner.js';
let ready=false;
const dayKey=()=>{const p=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()),v=Object.fromEntries(p.map(x=>[x.type,x.value]));return `${v.year}-${v.month}-${v.day}`;};
// روی Telegram Serverless بدون trigger: اول وضعیت دعوت «قفل» می‌شود، بعد پاداش با دستور شرطی پرداخت می‌شود.
const serverless=()=>!!globalThis.__saghiServerless;
async function payReferral(uid,day){
 const rows=await all("UPDATE pool_referrals SET status='qualified',qualified_day=:day WHERE referred_id=:u AND status='verified' AND work_count>=3 AND created_at<=:cutoff AND COALESCE((SELECT referred_by FROM users WHERE id=:u),0)=0 RETURNING referrer_id",{day,u:uid,cutoff:now()-600});
 if(!rows.length)return false;
 const ref=Number(rows[0].referrer_id);
 const paid=await all('UPDATE users SET money=money+100,referral_count=referral_count+1,referral_daily_count=CASE WHEN referral_daily_date=:day THEN referral_daily_count+1 ELSE 1 END,referral_daily_date=:day WHERE id=:r AND (referral_daily_date<>:day OR referral_daily_count<50) RETURNING id',{day,r:ref});
 if(!paid.length){await all("UPDATE pool_referrals SET status='verified',qualified_day='' WHERE referred_id=:u AND status='qualified' RETURNING referred_id",{u:uid});return false;}
 await all('UPDATE users SET referred_by=:r WHERE id=:u RETURNING id',{r:ref,u:uid});
 await run("INSERT INTO pool_ledger(id,user_id,currency,delta,reason,counterparty,created_at) VALUES(:id,:r,'money',100,'referral_reward',:u,:t)",{id:randomChars('abcdefghijklmnopqrstuvwxyz0123456789',20),r:ref,u:uid,t:now()});
 return true;
}
async function ensureReferral(){
 if(ready||serverless())return;
 await run(`CREATE TRIGGER IF NOT EXISTS pool_referral_reward BEFORE UPDATE OF status ON pool_referrals
 WHEN OLD.status='verified' AND NEW.status='qualified'
 BEGIN
  SELECT CASE WHEN NEW.work_count<3 OR NEW.created_at>CAST(strftime('%s','now') AS INTEGER)-600 THEN RAISE(ABORT,'referral_not_qualified') END;
  SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM users WHERE id=NEW.referrer_id) THEN RAISE(ABORT,'referral_missing_referrer') END;
  SELECT CASE WHEN COALESCE((SELECT CASE WHEN referral_daily_date=NEW.qualified_day THEN referral_daily_count ELSE 0 END FROM users WHERE id=NEW.referrer_id),50)>=50 THEN RAISE(ABORT,'referral_daily_cap') END;
  SELECT CASE WHEN COALESCE((SELECT referred_by FROM users WHERE id=NEW.referred_id),0)<>0 THEN RAISE(ABORT,'referral_already_referred') END;
  UPDATE users SET money=money+100,referral_count=referral_count+1,referral_daily_count=CASE WHEN referral_daily_date=NEW.qualified_day THEN referral_daily_count+1 ELSE 1 END,referral_daily_date=NEW.qualified_day WHERE id=NEW.referrer_id;
  UPDATE users SET referred_by=NEW.referrer_id WHERE id=NEW.referred_id;
  INSERT INTO pool_ledger(id,user_id,currency,delta,reason,counterparty,created_at) VALUES(lower(hex(randomblob(10))),NEW.referrer_id,'money',100,'referral_reward',NEW.referred_id,CAST(strftime('%s','now') AS INTEGER));
 END;`);
 ready=true;
}
async function maybeQualify(uid){
 await ensureReferral();if(await isEconomyFrozen())return false;
 const r=await get("SELECT referred_id,referrer_id,status,created_at,work_count FROM pool_referrals WHERE referred_id=:u",{u:uid});
 if(!r||r.status!=='verified'||Number(r.work_count)<3||now()-Number(r.created_at)<600)return false;
 if(serverless())return payReferral(uid,dayKey());
 try{
  const rows=await all("UPDATE pool_referrals SET status='qualified',qualified_day=:day WHERE referred_id=:u AND status='verified' AND work_count>=3 AND created_at<=:cutoff RETURNING referred_id",{day:dayKey(),u:uid,cutoff:now()-600});
  return rows.length===1;
 }catch{return false;}
}
export async function beginReferral(uid,referrer){
 await ensureReferral();
 const u=await get('SELECT id,created_at,referred_by FROM users WHERE id=:i',{i:uid});
 const r=await get('SELECT id FROM users WHERE id=:i',{i:referrer});
 if(!u||!r)return {ok:false,message:'معرف یا بازیکن معتبر نیست.'};
 if(Number(uid)===Number(referrer))return {ok:false,message:'دعوت کردن خودت مجاز نیست.'};
 if(Number(u.referred_by)>0)return {ok:false,message:'برای این حساب قبلاً معرف ثبت شده است.'};
 const existing=await get('SELECT status FROM pool_referrals WHERE referred_id=:u',{u:uid});
 if(existing)return {ok:false,message:`دعوت قبلاً ثبت شده است؛ وضعیت: ${existing.status}.`};
 let cursor=Number(referrer);
 for(let i=0;i<20&&cursor;i++){
  if(cursor===Number(uid))return {ok:false,message:'چرخه دعوت شناسایی شد؛ این دعوت رد شد.'};
  const parent=await get("SELECT referrer_id FROM pool_referrals WHERE referred_id=:u AND status IN ('verified','qualified')",{u:cursor});
  cursor=parent?Number(parent.referrer_id):0;
 }
 const t=now(),a=1+Math.floor(Math.random()*9),b=1+Math.floor(Math.random()*9),answer=a+b;
 const opts=new Set([answer]);while(opts.size<4)opts.add(2+Math.floor(Math.random()*17));
 const options=[...opts].sort(()=>Math.random()-.5);
 const rows=await all("INSERT INTO pool_referrals(referred_id,referrer_id,status,created_at,verified_at,captcha_a,captcha_b,captcha_answer,attempts,work_count,qualified_day) VALUES(:u,:r,'pending',:t,0,:a,:b,:ans,0,0,'') RETURNING referred_id",{u:uid,r:referrer,t:Number(u.created_at)||t,a,b,ans:answer});
 if(!rows.length)return {ok:false,message:'ثبت دعوت انجام نشد.'};
 return {ok:true,text:panel('🧩 تأیید دعوت امن',[`برای ثبت دعوت باید این محاسبه ساده را حل کنی:`,`<b>${a} + ${b} = ?</b>`,'پس از CAPTCHA، حداقل ۳ بار کار موفق و گذشت ۱۰ دقیقه از ساخت حساب لازم است. دعوت خام پاداش ندارد.']),keyboard:kb(options.map(x=>btn(String(x),`rf:${uid}:${x}`,'primary')))};
}
export async function verifyReferralCaptcha(uid,answer){
 const r=await get("SELECT * FROM pool_referrals WHERE referred_id=:u",{u:uid});
 if(!r||r.status!=='pending')return {ok:false,message:'چالش CAPTCHA فعال نیست.'};
 if(Number(answer)===Number(r.captcha_answer)){
  const rows=await all("UPDATE pool_referrals SET status='verified',verified_at=:t WHERE referred_id=:u AND status='pending' RETURNING referred_id",{t:now(),u:uid});
  return rows.length?{ok:true,message:'✅ CAPTCHA درست بود. حالا ۳ بار دستور «کار» را با موفقیت انجام بده و ۱۰ دقیقه از ساخت حسابت بگذرد.'}:{ok:false,message:'چالش قبلاً پاسخ داده شده است.'};
 }
 const attempts=Number(r.attempts)+1,status=attempts>=3?'rejected':'pending';
 await all('UPDATE pool_referrals SET attempts=:a,status=:s WHERE referred_id=:u AND status=\'pending\'',{a:attempts,s:status,u:uid});
 return {ok:false,message:attempts>=3?'❌ سه بار پاسخ اشتباه؛ دعوت رد شد.':'❌ جواب اشتباه است؛ دوباره تلاش کن.',alert:true};
}
export async function recordReferralWork(uid){
 const rows=await all("UPDATE pool_referrals SET work_count=work_count+1 WHERE referred_id=:u AND status='verified' RETURNING work_count",{u:uid});
 if(!rows.length)return false;
 return maybeQualify(uid);
}
export async function referralView(uid){
 await maybeQualify(uid);
 const u=await get('SELECT referral_count,referral_daily_count,referral_daily_date FROM users WHERE id=:u',{u:uid});
 const refs=await all('SELECT referred_id,status,work_count,created_at FROM pool_referrals WHERE referrer_id=:u ORDER BY created_at DESC LIMIT 15',{u:uid});
 const lines=[`🔗 کد دعوت: <code>ref_${uid}</code>`,`لینک/شروع دعوت: <code>/start ref_${uid}</code>`,`👥 دعوت‌های تأییدشده: ${u?.referral_count||0}`,`🎁 پاداش امروز: ${u?.referral_daily_date===dayKey()?u.referral_daily_count:0}/50`,'پاداش هر دعوت معتبر: ۱۰۰ پول. دعوت خام هیچ پاداشی ندارد.','','آخرین دعوت‌ها:',...(refs.length?refs.map(x=>`• ${x.referred_id} · ${x.status} · کار ${x.work_count}/3`):['هنوز دعوتی ثبت نشده است.'])];
 return [panel('👥 دعوت دوستان امن',lines),kb([btn('🏠 منو',`q:${uid}:menu`,'')])];
}
export async function referralCallback(q){
 const [kind,owner,answer]=String(q.data||'').split(':');if(kind!=='rf')return {handled:false};
 if(Number(owner)!==q.from.id)return {handled:true,message:'این پنل دعوت برای تو نیست.',alert:true};
 if(answer==='view'){const [text,keyboard]=await referralView(q.from.id);return {handled:true,text,keyboard};}
 const r=await verifyReferralCaptcha(q.from.id,answer);
 return r.ok?{handled:true,message:r.message,alert:false,text:panel('✅ تأیید شد',['CAPTCHA درست بود. حالا ۳ بار کار موفق انجام بده و ۱۰ دقیقه از ساخت حسابت بگذرد.']),keyboard:kb([])}:{handled:true,message:r.message,alert:true};
}
