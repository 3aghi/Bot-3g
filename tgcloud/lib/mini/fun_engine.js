// Crash mini-game engine. Runtime and coin mutations use compensating transactions.
import { all, get, run, ret, epoch, randomChars, sleep, withTx } from '../wallet/sql.js';

const EDGE=.03,RATE=.12,BET_SECS=5,CRASH_SHOW_SECS=3,MAX_CRASH=10000,HISTORY=20;
const DEFAULTS={fun_enabled:'0',fun_grant:'0',fun_epoch:'0',fun_max_bet:'1000'};
const EMOJI=/[\u{1F000}-\u{1FFFF}\u2600-\u27FF\u2B00-\u2BFF\u2190-\u21FF\uFE0F\u200D]/gu;
const cleanName=s=>String(s||'').replace(EMOJI,'').replace(/\s+/g,' ').trim().slice(0,14)||'کاربر';
const num=(v,d=0)=>{const n=Number(v);return Number.isFinite(n)?n:d;};
const floor2=x=>Math.floor(x*100)/100;
const multAt=t=>Math.exp(RATE*Math.max(0,t));
const flightSecs=c=>c>1?Math.log(c)/RATE:0;
const phase=(r,now)=>!r?'off':now<r.t_fly?'betting':now<r.t_end?'flying':'crashed';
const json=x=>JSON.stringify(x);

async function digest(algorithm,data){return [...new Uint8Array(await globalThis.crypto.subtle.digest(algorithm,new TextEncoder().encode(data)))].map(x=>x.toString(16).padStart(2,'0')).join('');}
export async function crashPoint(seed){
 const key=await globalThis.crypto.subtle.importKey('raw',new TextEncoder().encode(seed),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const sig=new Uint8Array(await globalThis.crypto.subtle.sign('HMAC',key,new TextEncoder().encode('crash')));
 let hex='';for(const b of sig)hex+=b.toString(16).padStart(2,'0');
 const r=parseInt(hex.slice(0,13),16)/Math.pow(16,13),m=(1-EDGE)/(1-r);
 return Math.max(1,Math.min(MAX_CRASH,Math.floor(m*100)/100));
}
function token(){return randomChars('0123456789abcdef',32);}
async function locked(fn){
 const tok=token();let ok=false;
 for(let i=0;i<100;i++){
  const now=epoch();
  const rows=await ret("INSERT INTO fun_locks(key,token,until) VALUES('runtime',:t,:u) ON CONFLICT(key) DO UPDATE SET token=:t,until=:u WHERE fun_locks.until<:n RETURNING key",{t:tok,u:now+15,n:now});
  if(rows.length){ok=true;break;}await sleep(40);
 }
 if(!ok)throw new Error('سرگرمی مشغول است؛ دوباره تلاش کن.');
 try{return await fn();}finally{await run("DELETE FROM fun_locks WHERE key='runtime' AND token=:t",{t:tok});}
}
async function ensure(){
 for(const [k,v] of Object.entries(DEFAULTS))await run('INSERT OR IGNORE INTO mk_settings(key,value) VALUES(:k,:v)',{k,v});
 await run("INSERT OR IGNORE INTO fun_runtime(id,data,version,updated_at) VALUES(1,:d,0,:n)",{d:json({next_id:1,round:null,history:[],next_q:{},q_note:{}}),n:epoch()});
}
async function setting(k){const r=await get('SELECT value FROM mk_settings WHERE key=:k',{k});return r?.value??DEFAULTS[k]??'';}
async function put(t,k,v){
 const old=await get('SELECT value FROM mk_settings WHERE key=:k',{k});
 t.undo(()=>old?run('UPDATE mk_settings SET value=:v WHERE key=:k',{k,v:old.value}):run('DELETE FROM mk_settings WHERE key=:k',{k}));
 await run('INSERT INTO mk_settings(key,value) VALUES(:k,:v) ON CONFLICT(key) DO UPDATE SET value=excluded.value',{k,v:String(v)});
}
async function load(){
 const r=await get('SELECT data,version,updated_at FROM fun_runtime WHERE id=1');
 return {s:JSON.parse(r?.data||'{}'),v:Number(r?.version||0),raw:r?.data||'{}',updatedAt:Number(r?.updated_at||0)};
}
async function save(s,loaded,t){
 const rows=await ret('UPDATE fun_runtime SET data=:d,version=version+1,updated_at=:n WHERE id=1 AND version=:v RETURNING version',{d:json(s),n:epoch(),v:loaded.v});
 if(!rows.length)throw new Error('تداخل درخواست سرگرمی؛ دوباره تلاش کن.');
 t.undo(()=>run('UPDATE fun_runtime SET data=:d,version=:v,updated_at=:u WHERE id=1 AND version=:next',{d:loaded.raw,v:loaded.v,u:loaded.updatedAt,next:loaded.v+1}));
}
async function enabled(){return (await setting('fun_enabled'))==='1';}
async function getCoins(t,uid){
 const ep=num(await setting('fun_epoch')),grant=num(await setting('fun_grant')),on=await enabled();
 const r=await get('SELECT balance,epoch FROM fun_coins WHERE user_id=:u',{u:uid});
 if(!r){
  const bal=grant>0&&on?grant:0;
  t.undo(()=>run('DELETE FROM fun_coins WHERE user_id=:u',{u:uid}));
  await run('INSERT OR IGNORE INTO fun_coins(user_id,balance,epoch) VALUES(:u,:b,:e)',{u:uid,b:bal,e:ep});
  return bal;
 }
 if(Number(r.epoch)!==ep){
  const bal=num(r.balance)+(grant>0&&on?grant:0);
  t.undo(()=>run('UPDATE fun_coins SET balance=:b,epoch=:e WHERE user_id=:u',{u:uid,b:r.balance,e:r.epoch}));
  await run('UPDATE fun_coins SET balance=:b,epoch=:e WHERE user_id=:u',{u:uid,b:bal,e:ep});
  return bal;
 }
 return Number(r.balance);
}
async function readCoins(uid){const r=await get('SELECT balance FROM fun_coins WHERE user_id=:u',{u:uid});return Number(r?.balance||0);}
async function needsCoinSync(uid){
 const ep=num(await setting('fun_epoch')),r=await get('SELECT epoch FROM fun_coins WHERE user_id=:u',{u:uid});
 return !r||Number(r.epoch)!==ep;
}
async function addCoins(t,uid,delta){
 const old=await getCoins(t,uid),next=Math.max(0,old+Math.trunc(delta));
 t.undo(()=>run('UPDATE fun_coins SET balance=:b WHERE user_id=:u',{u:uid,b:old}));
 await run('UPDATE fun_coins SET balance=:b WHERE user_id=:u',{u:uid,b:next});
 return next;
}
async function newRound(id,t0){
 const seed=token(),crash=await crashPoint(seed),end=t0+BET_SECS+flightSecs(crash);
 return {id,seed,hash:await digest('SHA-256',seed),crash,t_bet:t0,t_fly:t0+BET_SECS,t_end:end,t_next:end+CRASH_SHOW_SECS,bets:{},settled:false};
}
async function makeRound(s,t0,t){
 const r=await newRound(s.next_id++,t0);
 for(const [key,q] of Object.entries(s.next_q||{})){
  delete s.next_q[key];const uid=Number(key),amount=Number(q.amount),auto=q.auto==null?null:Number(q.auto);
  if(!Number.isSafeInteger(uid)||uid<=0||!Number.isSafeInteger(amount)||amount<1||amount>1e9||(auto!==null&&(!Number.isFinite(auto)||auto<1.01||auto>MAX_CRASH))){s.q_note[key]='شرط راند بعد نامعتبر بود و لغو شد.';continue;}
  const coins=await getCoins(t,uid);
  if(coins<amount){s.q_note[key]='سکهٔ کافی برای شرط راند بعد نبود؛ شرط لغو شد.';continue;}
  await addCoins(t,uid,-amount);
  r.bets[key]={name:cleanName(q.name),amount,cash:null,auto};
 }
 return r;
}
async function settle(s,r,force,t){
 if(!r||r.settled)return;
 r.settled=true;
 for(const [uid,b] of Object.entries(r.bets||{})){
  if(b.cash!==null)continue;
  if(force){await addCoins(t,Number(uid),b.amount);b.refund=true;continue;}
  const a=Number(b.auto);
  if(a&&a<=r.crash&&a>=1.01){b.cash=a;await addCoins(t,Number(uid),Math.floor(b.amount*a));}
 }
 if(!force)s.history=([r.crash,...(s.history||[])]).slice(0,HISTORY);
}
async function advance(s,on,now,t){
 if(!on){if(s.round){const ended=s.round;await settle(s,ended,true,t);const refunds=Object.fromEntries(Object.entries(ended.bets||{}).filter(([,b])=>b.refund).map(([id,b])=>[id,{round:ended.id,amount:Number(b.amount)||0,at:Math.floor(now)}]));if(Object.keys(refunds).length){s.last_refunds={...(s.last_refunds||{}),...refunds};const ids=Object.keys(s.last_refunds);if(ids.length>200)s.last_refunds=Object.fromEntries(ids.slice(-200).map(id=>[id,s.last_refunds[id]]));}}s.round=null;s.next_q={};return null;}
 let r=s.round;
 if(!r||now>=r.t_next+60){if(r)await settle(s,r,false,t);s.round=await makeRound(s,r?r.t_next:now,t);r=s.round;}
 let guard=0;
 while(now>=r.t_next&&guard<200){await settle(s,r,false,t);s.round=await makeRound(s,r.t_next,t);r=s.round;guard++;}
 if(now>=r.t_end&&!r.settled)await settle(s,r,false,t);
 return r;
}
function checkedBet(amount,auto,max){
 const a0=String(amount??'').trim();if(!/^[+-]?\d+$/.test(a0))throw new Error('مبلغ شرط نامعتبر است.');
 const n=Number(a0);if(!Number.isSafeInteger(n)||n<1||n>max)throw new Error('مبلغ شرط باید بین ۱ تا '+max+' سکه باشد.');
 let a=null;if(auto!==null&&auto!==undefined&&auto!==''&&auto!==0&&auto!=='0'){
  a=Number(auto);if(!Number.isFinite(a)||a<1.01||a>MAX_CRASH)throw new Error('ضریب برداشت خودکار باید بین ۱.۰۱ و ۱۰۰۰۰ باشد.');a=floor2(a);
 }
 return [n,a];
}
async function maxBet(){return num(await setting('fun_max_bet'),1000)||1000;}
async function adminStateUnsafe(){
 const [stats]=await all('SELECT COUNT(*) AS players,COALESCE(SUM(balance),0) AS circulation FROM fun_coins');
 return {enabled:await enabled(),grant:num(await setting('fun_grant')),max_bet:await maxBet(),epoch:num(await setting('fun_epoch')),players:num(stats?.players),circulation:num(stats?.circulation)};
}
function stateView(s,uid,nowSec,on,coins,note){
 const r=s.round,out={enabled:on,now:Math.floor(nowSec*1000),history:(s.history||[]).map(x=>Math.round(x*100)/100),max_bet:0,phase:'off',bets:[]};
 if(coins!==undefined)out.coins=coins;
 if(note)out.note=note;
 if(uid!==undefined&&s.last_refunds?.[String(uid)])out.refund=s.last_refunds[String(uid)];
 if(!r)return out;
 const ph=on?phase(r,nowSec):'off';
 Object.assign(out,{phase:ph,round:r.id,hash:r.hash,bet_end:Math.floor(r.t_fly*1000),fly_start:Math.floor(r.t_fly*1000),next_at:Math.floor(r.t_next*1000)});
 if(ph==='flying')out.mult=floor2(multAt(nowSec-r.t_fly));
 if(ph==='crashed')Object.assign(out,{crash:r.crash,seed:r.seed,mult:r.crash});
 const rows=Object.entries(r.bets||{}).map(([id,b])=>{
  let status='live',profit=null;
  if(b.refund){status='refunded';profit=0;}
  else if(b.cash!==null){status='won';profit=Math.floor(b.amount*b.cash)-b.amount;}
  else if(ph==='crashed'||r.settled){status='lost';profit=-b.amount;}
  return {name:b.name,amount:b.amount,cash:b.cash,status,profit,me:Number(id)===uid};
 });
 rows.sort((a,b)=>b.amount-a.amount);out.bets=rows.slice(0,40);out.bettors=rows.length;
 if(uid!==undefined&&r.bets?.[String(uid)]){const b=r.bets[String(uid)];out.my={amount:b.amount,cash:b.cash,auto:b.auto};}
 if(uid!==undefined&&s.next_q?.[String(uid)]){const q=s.next_q[String(uid)];out.next={amount:q.amount,auto:q.auto};}
 return out;
}
async function stateUnsafe(uid,nowSec,t,loaded){
 const on=await enabled(),l=loaded||await load(),s=l.s;
 await advance(s,on,nowSec,t);
 const coins=uid===undefined?undefined:await getCoins(t,uid);
 const note=uid===undefined?null:s.q_note?.[String(uid)];
 if(note)delete s.q_note[String(uid)];
 const out=stateView(s,uid,nowSec,on,coins,note);out.max_bet=await maxBet();
 await save(s,l,t);return out;
}
async function userAction(uid,kind,body={},user={},nowSec=Date.now()/1000){
 return locked(async()=>{
  await ensure();
  return withTx('fun_action',async t=>{
   const on=await enabled(),l=await load(),s=l.s,r=await advance(s,on,nowSec,t);
   if(!r)throw new Error('سرگرمی فعلاً خاموش است.');
   if(kind==='bet'){
    if(phase(r,nowSec)!=='betting')throw new Error('زمان شرط‌بندی این راند تمام شد؛ راند بعد را صبر کن.');
    if(r.bets[String(uid)])throw new Error('برای این راند قبلاً شرط بسته‌ای.');
    const [amount,auto]=checkedBet(body.amount,body.auto,await maxBet());
    if(await getCoins(t,uid)<amount)throw new Error('سکهٔ سرگرمی کافی نیست.');
    await addCoins(t,uid,-amount);r.bets[String(uid)]={name:cleanName(user.first_name||user.username),amount,cash:null,auto};
   }else if(kind==='next'){
    if(body.cancel)delete s.next_q[String(uid)];
    else{const [amount,auto]=checkedBet(body.amount,body.auto,await maxBet());if(await getCoins(t,uid)<amount)throw new Error('سکهٔ سرگرمی کافی نیست.');s.next_q[String(uid)]={name:user.first_name||user.username||'',amount,auto};delete s.q_note[String(uid)];}
   }else if(kind==='cashout'){
    if(phase(r,nowSec)!=='flying')throw new Error('الان نمی‌شود برداشت کرد.');
    const b=r.bets[String(uid)];if(!b||b.cash!==null)throw new Error('شرط فعالی برای برداشت نداری.');
    const m=floor2(multAt(nowSec-r.t_fly));if(m>=r.crash)throw new Error('دیر شد؛ موشک ترکید.');
    b.cash=m;await addCoins(t,uid,Math.floor(b.amount*m));
   }
   const note=s.q_note?.[String(uid)];if(note)delete s.q_note[String(uid)];
   await save(s,l,t);
   const coins=await getCoins(t,uid);
   const state=stateView(s,uid,nowSec,on,coins,note);state.max_bet=await maxBet();
   return {ok:true,mult:kind==='cashout'?r.bets[String(uid)].cash:undefined,state};
  },'fun game action');
 });
}
export async function funState(uid,nowSec=Date.now()/1000){
 return locked(async()=>{
  await ensure();const l=await load(),on=await enabled(),r=l.s.round;
  let need=!on?!!r||Object.keys(l.s.next_q||{}).length>0:!r||nowSec>=r.t_end||nowSec>=r.t_next;
  if(uid!==undefined){if(await needsCoinSync(uid))need=true;if(l.s.q_note?.[String(uid)])need=true;}
  if(!need){const coins=uid===undefined?undefined:await readCoins(uid),out=stateView(l.s,uid,nowSec,on,coins,null);out.max_bet=await maxBet();return out;}
  return withTx('fun_state',t=>stateUnsafe(uid,nowSec,t,l),'fun game state advance');
 });
}
export async function funBet(uid,user,body,nowSec){return userAction(uid,'bet',body,user,nowSec);}
export async function funNext(uid,user,body,nowSec){return userAction(uid,'next',body,user,nowSec);}
export async function funCashout(uid,nowSec){return userAction(uid,'cashout',{}, {},nowSec);}
export async function funAdminGet(){return locked(async()=>{await ensure();return adminStateUnsafe();});}
export async function funAdminPost(action,body={}){
 return locked(async()=>{
  await ensure();
  return withTx('fun_admin',async t=>{
   if(action==='toggle'){
    const on=body.on===true||body.on===1||body.on==='1'||body.on==='true';await put(t,'fun_enabled',on?'1':'0');
    if(!on){const l=await load();await advance(l.s,false,Date.now()/1000,t);await save(l.s,l,t);}
   }else if(action==='event'){
    const [grant,mx]=[Number(body.grant),body.max_bet==null||body.max_bet===''?await maxBet():Number(body.max_bet)];
    if(!Number.isSafeInteger(grant)||!Number.isSafeInteger(mx)||grant<1||grant>1e9||mx<1||mx>1e9)throw new Error('مقدار هدیه و سقف شرط باید عدد مثبت باشد.');
    await put(t,'fun_grant',grant);await put(t,'fun_max_bet',mx);await put(t,'fun_epoch',num(await setting('fun_epoch'))+1);await put(t,'fun_enabled','1');
   }else if(action==='reset'){
    const oldCoins=await all('SELECT user_id,balance,epoch FROM fun_coins');
    t.undo(async()=>{await run('DELETE FROM fun_coins');for(const c of oldCoins)await run('INSERT INTO fun_coins(user_id,balance,epoch) VALUES(:u,:b,:e)',{u:c.user_id,b:c.balance,e:c.epoch});});
    await run('DELETE FROM fun_coins');await put(t,'fun_grant',0);await put(t,'fun_epoch',num(await setting('fun_epoch'))+1);
    const l=await load();l.s.round=null;l.s.next_q={};l.s.q_note={};l.s.history=[];l.s.last_refunds={};await save(l.s,l,t);
   }else throw new Error('عملیات نامعتبر است.');
   return adminStateUnsafe();
  },'fun admin action');
 });
}
