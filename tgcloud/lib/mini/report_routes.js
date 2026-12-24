// گزارش درآمد مالک Mini App؛ فقط از تراکنش‌ها و ربات‌های ثبت‌شدهٔ واقعی گزارش می‌دهد.
import { guard, ownerOnly, err, MiniError } from './guard.js';
import * as W from '../wallet/core.js';
import { all, get, run } from '../wallet/sql.js';
import { audit } from './guard.js';
import { host } from '../factory.js';
import { nodeStatus, nodeSet, nodeOff, nodeSetCap, moveBot, onNode } from '../host_remote.js';
import { HOST_URL, HOST_KEY } from '../host_remote.js';
import { FACTORY_OWNER_ID } from '../access.js';
import { api } from 'sdk';
import { sendMotherBackup, textFile } from '../daily_backup.js';
const labels={build:'ساخت ربات',renew:'تمدید اشتراک',tier:'ارتقای سطح',market:'بازار',wide:'ممبر گسترده',other:'سایر'};
function category(note,ref){const n=String(note||'');if(n.startsWith('build:'))return'build';if(n.startsWith('renew:'))return'renew';if(n.startsWith('tier:'))return'tier';if(n.startsWith('بازار:')||String(ref||'').startsWith('shop:'))return'market';if(String(ref)==='wide'||n.startsWith('سفارش گسترده'))return'wide';return'other';}
const conv=(cur,n)=>cur==='ton'?Number(n)/W.NANO:Number(n);
export async function report(ctx,_q,q){
 const {uid}=await guard(ctx);ownerOnly(uid);let days=Math.max(1,Math.min(90,Math.trunc(Number(q?.days)||30)));
 const since=new Date(Date.now()-days*86400000).toISOString();
 const tx=await all("SELECT cur,amount,kind,note,ref,created_at FROM mk_tx WHERE kind IN ('purchase','refund') AND created_at>=:s ORDER BY id",{s:since});
 const newUsers=Number((await get('SELECT COUNT(*) AS n FROM mk_users WHERE created_at>=:s',{s:since}))?.n||0);
 const depRows=await all('SELECT cur,COALESCE(SUM(amount),0) AS s FROM mk_deposits WHERE created_at>=:s GROUP BY cur',{s:since});
 const built=await all('SELECT kind,COUNT(*) AS n FROM child_bots WHERE createdAt>=:s GROUP BY kind',{s:Math.floor(Date.now()/1000)-days*86400});
 const cats={},daily={},kinds={},refunds={ton:0,stars:0},dep={ton:0,stars:0};
 for(const r of depRows)if(dep[r.cur]!==undefined)dep[r.cur]=Number(r.s);
 for(const r of tx){if(!['ton','stars'].includes(r.cur))continue;const day=String(r.created_at||'').slice(0,10);daily[day]??={ton:0,stars:0};
  if(r.kind==='refund'){refunds[r.cur]+=Number(r.amount);daily[day][r.cur]-=Number(r.amount);continue;}
  const val=-Number(r.amount),cat=category(r.note,r.ref);cats[cat]??={ton:0,stars:0};cats[cat][r.cur]+=val;daily[day][r.cur]+=val;
  if(cat==='build'){const k=String(r.note||'').split(':',2)[1]||'unknown';kinds[k]??={ton:0,stars:0};kinds[k][r.cur]+=val;}
 }
 const gross={ton:0,stars:0};for(const v of Object.values(cats)){gross.ton+=v.ton;gross.stars+=v.stars;}
 const series=[];for(let i=days-1;i>=0;i--){const d=new Date(Date.now()-i*86400000).toISOString().slice(0,10),v=daily[d]||{ton:0,stars:0};series.push({day:d,ton:conv('ton',v.ton),stars:v.stars});}
 return {days,gross:{ton:conv('ton',gross.ton),stars:gross.stars},refunds:{ton:conv('ton',refunds.ton),stars:refunds.stars},net:{ton:conv('ton',gross.ton-refunds.ton),stars:gross.stars-refunds.stars},
 deposits:{ton:conv('ton',dep.ton),stars:dep.stars},categories:Object.keys(labels).filter(k=>cats[k]).map(k=>({id:k,label:labels[k],ton:conv('ton',cats[k].ton),stars:cats[k].stars})),
 by_kind:Object.entries(kinds).map(([id,v])=>({id,name:id,ton:conv('ton',v.ton),stars:v.stars})),bots_built:built.map(r=>({id:r.kind,name:r.kind,n:Number(r.n)})),
 orders:{},market_available:false,new_users:newUsers,series};
}

/* وضعیت مالی کل: بدهی به کاربران، شارژ، برداشت، استیک، پول بلوکهٔ چک‌ها، جایزه‌ها. فقط خواندنی. */
const nz=async(sql,p)=>{try{return await all(sql,p)}catch{return []}};
const ownerMovable=async()=>{const out=[];for(const r of await all("SELECT deploymentRef FROM child_bots WHERE ownerTelegramId=:o AND kind!='selfbot' AND deploymentRef IS NOT NULL AND deploymentRef!=''",{o:String(FACTORY_OWNER_ID)}))if(!(await onNode(r.deploymentRef)))out.push(String(r.deploymentRef));return out};
/** سرور سوم (مینی‌اپ ← مدیریت ← سایر): وضعیت. کلید هرگز برگردانده نمی‌شود. */
export async function nodeInfo(ctx){
 const {uid}=await guard(ctx);ownerOnly(uid);
 return {...(await nodeStatus()),movable:(await ownerMovable()).length};
}
export async function nodeAct(ctx,_q,body){
 const {uid}=await guard(ctx,true);ownerOnly(uid);body=body||{};
 const a=String(body.a||'');
 try{
  if(a==='set')await nodeSet(String(body.url||'').trim(),String(body.key||'').trim());
  else if(a==='off')await nodeOff();
  else if(a==='cap')await nodeSetCap(body.n);
  else if(a==='move'){const ids=(await ownerMovable()).slice(0,3),out=[];for(const id of ids){try{const r=await moveBot(id);out.push({id,rows:r.rows})}catch(e){out.push({id,error:String(e?.message||e).slice(0,120)})}}await audit(uid,'node.move',null,{n:out.length});return {moved:out,left:(await ownerMovable()).length}}
  else err('عمل نامعتبر.');
 }catch(e){if(e&&e.status)throw e;err(String(e?.message||e).slice(0,200))}
 await audit(uid,'node.'+a,null,{});
 return {ok:true,...(await nodeStatus())};
}
/** آمار درخواست‌های Cloudflare (فقط همین میزبان؛ نه سرور تلگرام و نه سرور جدید). */
export async function reqStats(ctx){
 const {uid}=await guard(ctx);ownerOnly(uid);
 const h=host();
 if(!h||!h.reqStats)err('میزبان Cloudflare در دسترس نیست.');
 let raw;try{raw=await h.reqStats()}catch(e){err('آمار از Cloudflare گرفته نشد؛ کمی بعد دوباره تلاش کن.')}
 const days=Object.keys(raw||{}).sort().reverse();
 const bots={};for(const r of await all('SELECT deploymentRef,displayName,botUsername,kind FROM child_bots WHERE deploymentRef IS NOT NULL')){bots[String(r.deploymentRef)]={name:r.displayName||'',user:r.botUsername||'',kind:r.kind||''}}
 const sum=o=>Object.values(o||{}).reduce((a,b)=>a+(Number(b)||0),0);
 const dayRow=d=>({day:d,total:sum(raw[d])});
 const today=days[0]||null,t=today?raw[today]:{};
 const per={};for(const [k,n] of Object.entries(t)){const m=/^(bot|keeper):(\d+)$/.exec(k);if(!m)continue;const id=m[2],o=per[id]||(per[id]={id,hooks:0,keeper:0,...(bots[id]||{name:'ربات حذف‌شده',user:'',kind:''})});o[m[1]==='bot'?'hooks':'keeper']+=n}
 const botsOut=Object.values(per).map(o=>({...o,total:o.hooks+o.keeper})).sort((a,b)=>b.total-a.total).slice(0,30);
 const other={};for(const k of ['mother','mini','host','ipcheck','static','other','cron'])if(t[k])other[k]=t[k];
 return {today,total:sum(t),limit:100000,bots:botsOut,other,days:days.map(dayRow)};
}
export async function finance(ctx){
 const {uid}=await guard(ctx);ownerOnly(uid);
 const z=()=>({ton:0,stars:0}),R={owed:z(),deposits:z(),wd_paid:z(),wd_pending:z(),wd_fees:z(),staked:z(),escrow:z(),rewards:z(),users:0,wd_pending_n:0,kinds:[]};
 const add=(o,cur,v)=>{if(o[cur]!==undefined)o[cur]+=Number(v)||0};
 for(const r of await nz('SELECT cur,COALESCE(SUM(remaining),0) s FROM mk_lots GROUP BY cur'))add(R.owed,r.cur,r.s);
 for(const r of await nz('SELECT cur,COALESCE(SUM(amount),0) s FROM mk_deposits GROUP BY cur'))add(R.deposits,r.cur,r.s);
 for(const r of await nz('SELECT cur,status,COUNT(*) n,COALESCE(SUM(net),0) net,COALESCE(SUM(fee),0) fee FROM mk_withdrawals GROUP BY cur,status')){
  if(r.status==='paid'||r.status==='done'||r.status==='approved'){add(R.wd_paid,r.cur,r.net);add(R.wd_fees,r.cur,r.fee)}
  else if(r.status==='pending'){add(R.wd_pending,r.cur,r.net);R.wd_pending_n+=Number(r.n)||0}}
 R.staked.ton=Number((await nz("SELECT COALESCE(SUM(principal),0) s FROM mk_stakes WHERE status='active'"))[0]?.s)||0;
 for(const r of await nz("SELECT cur,COALESCE(SUM((n-used)*(act+ref)),0) s FROM mk_checks WHERE status='active' AND free=0 GROUP BY cur"))add(R.escrow,r.cur,r.s);
 for(const r of await nz("SELECT cur,kind,COALESCE(SUM(amount),0) s FROM mk_tx WHERE amount>0 AND kind IN ('referral','check','task','wheel','bonus','stake_profit','commission') GROUP BY cur,kind")){add(R.rewards,r.cur,r.s);}
 R.users=Number((await nz('SELECT COUNT(*) n FROM mk_users'))[0]?.n)||0;
 const cv=o=>({ton:o.ton/W.NANO,stars:o.stars});
 const out={users:R.users,wd_pending_n:R.wd_pending_n};
 for(const k of ['owed','deposits','wd_paid','wd_pending','wd_fees','staked','escrow','rewards'])out[k]=cv(R[k]);
 // موجودی لازم برای پرداخت: بدهی کاربران + برداشت‌های در انتظار؛ مالک باید مقایسه کند با کیف پول واقعی خودش.
 return out;
}

/* بازگردانی بکاپ: مینی‌اپ فایل JSON بکاپ را می‌خواند و جدول‌به‌جدول (دسته‌های ≤۳۰۰ ردیف) می‌فرستد. ردیف‌ها با کلید اصلی جایگزین/اضافه می‌شوند؛ چیزی حذف نمی‌شود. */
const SKIP=/^(sqlite_|_cf_|admin_audit|audit_log)/, KEEP_KEYS=new Set(['bk_lock','bk_day']);
export async function restoreChunk(ctx,_q,b){
 const {uid}=await guard(ctx,true);ownerOnly(uid);
 const t=String(b.table||''),cols=Array.isArray(b.cols)?b.cols.map(String):[],rows=Array.isArray(b.rows)?b.rows:[];
 if(!/^[A-Za-z0-9_]{1,60}$/.test(t)||SKIP.test(t))err('جدول مجاز نیست');
 const have=await all("SELECT name FROM sqlite_master WHERE type='table' AND name=:n",{n:t});
 if(!have.length)return {ok:true,skipped:true,n:0};
 const real=(await all(`SELECT name FROM pragma_table_info('${t}')`)).map(r=>r.name);
 const use=cols.map((c,i)=>[c,i]).filter(([c])=>real.includes(c));
 if(!use.length||rows.length>300)err('داده نامعتبر');
 const sql=`INSERT OR REPLACE INTO "${t}"(${use.map(([c])=>'"'+c+'"').join(',')}) VALUES(${use.map((_,i)=>':p'+i).join(',')})`;
 let n=0;
 for(const r of rows){
  if(!Array.isArray(r))continue;
  if(t==='mk_settings'&&KEEP_KEYS.has(String(r[cols.indexOf('key')])))continue;
  const p={};use.forEach(([,i],j)=>{const v=r[i];p['p'+j]=v&&typeof v==='object'?JSON.stringify(v):v});
  await run(sql,p);n++;
 }
 if(b.last)await audit(uid,'restore',t,`rows=${n}`);
 return {ok:true,n};
}

/* زبان کاربر (fa|en|ru) و تم سراسری (فقط مالک) */
export const LANGS = ['fa', 'en', 'ru'];
export const THEME_IDS = ['default', 'auto', 'winter', 'spring', 'summer', 'autumn', 'christmas', 'newyear', 'halloween', 'nowruz', 'yalda', 'valentine', 'ramadan'];
export async function langSave(ctx, _q, b) {
  const { uid } = await guard(ctx, true); const l = String(b.lang || '');
  if (!LANGS.includes(l)) err('زبان نامعتبر است');
  await W.setSetting('lang:' + uid, l); return { ok: true, lang: l };
}
export async function themeSave(ctx, _q, b) {
  const { uid } = await guard(ctx, true); ownerOnly(uid); const t = String(b.theme || '');
  if (!THEME_IDS.includes(t)) err('تم نامعتبر است');
  await W.setSetting('ui_theme', t); await audit(uid, 'theme', 0, t); return { ok: true, theme: t };
}

/** دریافت همه توکن‌ها و کلیدها (فقط مالک): به پیوی مالک، فایل متنی؛ اگر آپلود فایل نشد همان متن در چند پیام. هیچ کلیدی در پاسخ API برنمی‌گردد. */
const KEY_BATCH=25; // هر توکن یک درخواست بیرونی است؛ Cloudflare رایگان سقف ۵۰ درخواست در هر اجرا دارد.
async function sendSecret(chat,name,lines,caption){
 const text=lines.join('\n');
 try{await api.sendDocument({chat_id:chat,document:textFile(name,text),caption});return 'file'}
 catch(fileError){
  console.error('keys file',fileError?.message||fileError);
  try{
   let part='';const parts=[];
   for(const l of [caption,...lines]){const x=String(l).slice(0,3000);if(part&&part.length+x.length>3500){parts.push(part);part=''}part+=x+'\n'}
   if(part)parts.push(part);
   for(const p of parts)await api.sendMessage({chat_id:chat,text:p});
   return 'text';
  }catch(e){err('ارسال به پیوی ناموفق: '+String(e?.message||e).slice(0,150)+' (اول /start را در ربات مادر بزن)')}
 }
}
export async function keysExport(ctx){
 const {uid}=await guard(ctx,true);ownerOnly(uid);
 const day=new Date().toISOString().slice(0,10),chat=Number(uid);
 const sens=/(key|token|secret|hash|wallet|addr|^nd_|^ai_|url|api_|mnemonic)/i;
 const L=['# کلیدهای ربات مادر — '+day,'# بعد از استفاده این فایل را از چت پاک کن.','','host_url = '+HOST_URL,'host_key = '+HOST_KEY];
 let n=2;
 for(const t of ['mk_settings','factory_settings']){
  try{for(const r of await all('SELECT key,value FROM '+t)){if(sens.test(String(r.key))&&String(r.value||'').length>3){L.push(r.key+' = '+r.value);n++}}}catch(e){L.push('# خواندن '+t+' ناموفق')}
 }
 await sendSecret(chat,'keys_'+day+'.txt',L,'🔑 کلیدها و تنظیمات · '+n+' مورد');
 let ok=0,bad=0,left=0,why='';
 try{
  const where="FROM child_bots WHERE deploymentRef IS NOT NULL AND deploymentRef!='' AND id>:c";
  let cursor=Number((await get("SELECT value FROM mk_settings WHERE key='keys_cursor'"))?.value)||0;
  const list=c=>all("SELECT id,ownerTelegramId AS o,kind,botUsername AS u,deploymentRef AS d "+where+" ORDER BY id LIMIT "+KEY_BATCH,{c});
  let bots=await list(cursor);
  if(!bots.length&&cursor){cursor=0;bots=await list(0)}
  if(bots.length){
   const T=['# توکن ربات‌های ساخته‌شده با کارخانه — '+day,''];
   for(let i=0;i<bots.length;i+=5){
    await Promise.all(bots.slice(i,i+5).map(async b=>{
     const head='@'+(b.u||b.d)+' | '+b.kind+' | مالک '+b.o+' | ';
     // اول از تلگرام (ربات مدیریت‌شده)؛ اگر نشد از میزبان ربات‌ها که توکن را رمزشده نگه داشته.
     let tok='',reason='';
     try{const t=await api.getManagedBotToken({user_id:Number(b.d)});tok=typeof t==='string'?t:(t?.token||t?.result||'')}catch(e){reason='تلگرام: '+String(e?.message||e).slice(0,80)}
     if(!tok){try{const h=host();tok=(h?.token?await h.token(String(b.d)):'')||'';if(!tok)reason+=' | میزبان: توکنی ندارد'}catch(e){reason+=' | میزبان: '+String(e?.message||e).slice(0,80)}}
     if(tok){T.push(head+tok);ok++}else{bad++;why=why||reason;T.push(head+'(توکن دریافت نشد: '+reason+')')}
    }));
   }
   const last=Number(bots[bots.length-1].id);
   left=Number((await get("SELECT COUNT(*) AS n "+where,{c:last}))?.n||0);
   await sendSecret(chat,'bot_tokens_'+day+'.txt',T,'🤖 توکن ربات‌ها · '+ok+' موفق'+(bad?' · '+bad+' ناموفق ('+why.slice(0,150)+')':'')+(left?' · '+left+' مانده (دوباره بزن)':''));
   await W.setSetting('keys_cursor',String(left?last:0));
  }
 }catch(e){if(e instanceof MiniError)throw e;err('کلیدها فرستاده شد ولی توکن ربات‌ها نه: '+String(e?.message||e).slice(0,150))}
 await audit(uid,'keys.export',null,{n,ok,bad});
 return {ok:true,n,bots:ok,bad,left,why};
}
/** پاک‌سازی آزمایشی (فقط مالک): همهٔ تراکنش/موجودی/سفارش/کاربران و ربات‌های دیگران پاک می‌شود؛ ربات‌های مالک، توکن‌ها و تنظیمات می‌مانند. قبلش پشتیبان به پیوی مالک می‌رود. */
export async function wipeAll(ctx,_q,body){
 const {uid}=await guard(ctx,true);ownerOnly(uid);
 if(!body||body.confirm!==true)err('تأیید لازم است.');
 const O=String(FACTORY_OWNER_ID);
 try{await sendMotherBackup(Number(uid),'پشتیبان قبل از پاک‌سازی')}catch{}
 const full=['g3_claims','g3_bal','g3_cents','wallet_ledger','mk_lots','mk_tx','mk_deposits','mk_wd_campaigns','mk_wd_joins','mk_wd_links','mk_stakes','mk_coupon_uses','mk_wheel_state','mk_task_claims','mk_boost_orders','mk_boost_slots','mk_unmatched','mk_withdrawals','fun_runtime','fun_locks','fun_rate','pvp_settlements','pvp_matches','mk_locks','mk_ops','mk_rate','shop_orders','audit_log','factory_jobs','conversation_states','admin_notices','rx_auto','ld_entries','ld_posts','mk_fraud','mk_checks','mk_gifts','mk_gift_log','mk_gift_req','mk_check_claims','mk_check_dev','mk_check_refs','mk_tickets','mini_billboard_rentals','child_backup_chunks','child_backup_meta'];
 let t=0;
 for(const x of full){try{await run('DELETE FROM '+x);t++}catch{}}
 try{await run('UPDATE wallet_accounts SET balance=0')}catch{}
 for(const [x,c] of [['mk_users','user_id'],['factory_users','telegramId'],['wallet_accounts','telegramId']]){try{await run('DELETE FROM '+x+' WHERE CAST('+c+' AS TEXT)!=:o',{o:O})}catch{}}
 let bots=0,kept=0;
 for(const b of await all("SELECT id,deploymentRef AS d FROM child_bots WHERE ownerTelegramId!=:o",{o:O})){
  // اگر نابودی استقرار شکست خورد، ردیف را نگه دار (وگرنه ربات روی میزبان یتیم و توکنش گم می‌شود)؛ مالک می‌تواند دوباره بزند.
  if(b.d){try{await host().destroy(String(b.d))}catch{kept++;continue}}
  try{await run('DELETE FROM child_bots WHERE id=:i',{i:b.id});bots++}catch{}
 }
 await audit(uid,'wipe.all',null,{t,bots,kept});
 return {ok:true,tables:t,bots,kept};
}
