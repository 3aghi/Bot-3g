// Crash mini-game engine. Runtime and coin mutations use compensating transactions.
import { all, get, run, ret, epoch, randomChars, sleep, withTx } from '../wallet/sql.js';

const RATE=.06,BET_SECS=5,CRASH_SHOW_SECS=3,MAX_CRASH=10000,HISTORY=20;
const DEFAULTS={fun_enabled:'0',fun_grant:'0',fun_epoch:'0',fun_max_bet:'1000',fun_difficulty:'50'};
const EMOJI=/[\u{1F000}-\u{1FFFF}\u2600-\u27FF\u2B00-\u2BFF\u2190-\u21FF\uFE0F\u200D]/gu;
const cleanName=s=>String(s||'').replace(EMOJI,'').replace(/\s+/g,' ').trim().slice(0,14)||'کاربر';
const num=(v,d=0)=>{const n=Number(v);return Number.isFinite(n)?n:d;};
const floor2=x=>Math.floor(x*100)/100;
const multAt=t=>Math.exp(RATE*Math.max(0,t));
const flightSecs=c=>c>1?Math.log(c)/RATE:0;
const phase=(r,now)=>!r?'off':now<r.t_fly?'betting':now<r.t_end?'flying':'crashed';
const json=x=>JSON.stringify(x);

async function digest(algorithm,data){return [...new Uint8Array(await globalThis.crypto.subtle.digest(algorithm,new TextEncoder().encode(data)))].map(x=>x.toString(16).padStart(2,'0')).join('');}
// سختی d (۱ تا ۱۰۰) = درصد باخت کسی که می‌خواهد سکه‌اش دو برابر شود. d=50 یعنی شانس ×۲ دقیقاً ۵۰٪.
// احتمال رسیدن به ضریب x برابر x^-k است که k=-log2(1-d/100)؛ d=100 یعنی همیشه ×1.00.
export async function crashPoint(seed,difficulty=50){
 const key=await globalThis.crypto.subtle.importKey('raw',new TextEncoder().encode(seed),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const sig=new Uint8Array(await globalThis.crypto.subtle.sign('HMAC',key,new TextEncoder().encode('crash')));
 let hex='';for(const b of sig)hex+=b.toString(16).padStart(2,'0');
 const r=parseInt(hex.slice(0,13),16)/Math.pow(16,13),d=Math.max(1,Math.min(100,Number(difficulty)||50));
 if(d>=100)return 1;
 const k=-Math.log2(1-d/100),m=Math.pow(1-r,-1/k);
 return Math.max(1,Math.min(MAX_CRASH,Math.floor(m*100+1e-9)/100));
}

/* ───── سکهٔ 3G: با دقت ۰٫۰۱ و ذخیرهٔ عدد صحیح (صدم سکه) در g3_cents ───── */
// موجودی‌های قدیمی g3_bal (سکهٔ کامل) یک‌بار برای هر کاربر منتقل می‌شوند (OR IGNORE تکرار را بی‌اثر می‌کند).
export async function g3Ensure(){
 if(await get("SELECT 1 AS x FROM mk_settings WHERE key='g3_cents_done'"))return;
 await run('CREATE TABLE IF NOT EXISTS g3_bal(user_id INTEGER PRIMARY KEY, bal INTEGER NOT NULL DEFAULT 0, earned INTEGER NOT NULL DEFAULT 0)');
 await run('CREATE TABLE IF NOT EXISTS g3_cents(user_id INTEGER PRIMARY KEY, bal INTEGER NOT NULL DEFAULT 0, earned INTEGER NOT NULL DEFAULT 0)');
 await run('INSERT OR IGNORE INTO g3_cents(user_id,bal,earned) SELECT user_id,CAST(ROUND(bal*100) AS INTEGER),CAST(ROUND(earned*100) AS INTEGER) FROM g3_bal WHERE user_id NOT IN (SELECT user_id FROM g3_cents)');
 await run("INSERT OR IGNORE INTO mk_settings(key,value) VALUES('g3_cents_done','1')");
}
export const g3Cents=n=>Math.round(Number(n||0)*100);
export async function g3Balance(uid){await g3Ensure();const r=await get('SELECT bal,earned FROM g3_cents WHERE user_id=:u',{u:uid});return {bal:Number(r?.bal||0)/100,earned:Number(r?.earned||0)/100};}
export async function g3Credit(uid,coins,earned=coins){await g3Ensure();await run('INSERT INTO g3_cents(user_id,bal,earned) VALUES(:u,:b,:e) ON CONFLICT(user_id) DO UPDATE SET bal=bal+:b,earned=earned+:e',{u:uid,b:g3Cents(coins),e:g3Cents(earned)});}
/** کسر اتمیک؛ اگر موجودی کافی نباشد false. */
export async function g3Debit(uid,coins){await g3Ensure();const c=g3Cents(coins);return (await ret('UPDATE g3_cents SET bal=bal-:c WHERE user_id=:u AND bal>=:c RETURNING bal',{c,u:uid})).length>0;}
export async function g3Totals(){await g3Ensure();const r=await get('SELECT COUNT(*) AS n,COALESCE(SUM(bal),0) AS s FROM g3_cents WHERE bal>0');return {holders:Number(r?.n||0),total:Number(r?.s||0)/100};}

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
 await g3Ensure();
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
// سکهٔ بازی انفجار = سکهٔ 3G کاربر. داخل موتور همهٔ مبلغ‌ها «صدم سکه» (عدد صحیح) است.
async function getCents(t,uid){const r=await get('SELECT bal FROM g3_cents WHERE user_id=:u',{u:uid});return Number(r?.bal||0);}
const readCoins=async uid=>(await getCents(null,uid))/100;
async function addCents(t,uid,delta){
 const d=Math.trunc(delta);await run('INSERT OR IGNORE INTO g3_cents(user_id,bal,earned) VALUES(:u,0,0)',{u:uid});
 const rows=await ret('UPDATE g3_cents SET bal=bal+:d WHERE user_id=:u AND bal+:d>=0 RETURNING bal',{d,u:uid});
 if(!rows.length)throw new Error('سکهٔ 3G کافی نیست.');
 t.undo(()=>run('UPDATE g3_cents SET bal=bal-:d WHERE user_id=:u',{d,u:uid}));
 return Number(rows[0].bal);
}
// شرط‌های ثبت‌شده پیش از اعشاری شدن فقط amount (سکهٔ کامل) دارند.
const stakeC=b=>Number(b.c??Math.round(Number(b.amount)*100));
const winC=(c,m)=>Math.floor(c*Math.round(m*100)/100);
async function difficulty(){return Math.max(1,Math.min(100,Math.trunc(num(await setting('fun_difficulty'),50))||50));}
async function newRound(id,t0){
 const seed=token(),crash=await crashPoint(seed,await difficulty()),end=t0+BET_SECS+flightSecs(crash);
 return {id,seed,hash:await digest('SHA-256',seed),crash,t_bet:t0,t_fly:t0+BET_SECS,t_end:end,t_next:end+CRASH_SHOW_SECS,bets:{},settled:false};
}
async function makeRound(s,t0,t){
 const r=await newRound(s.next_id++,t0);
 for(const [key,q] of Object.entries(s.next_q||{})){
  delete s.next_q[key];const uid=Number(key),c=stakeC(q),auto=q.auto==null?null:Number(q.auto);
  if(!Number.isSafeInteger(uid)||uid<=0||!Number.isSafeInteger(c)||c<1||c>1e11||(auto!==null&&(!Number.isFinite(auto)||auto<1.01||auto>MAX_CRASH))){s.q_note[key]='شرط راند بعد نامعتبر بود و لغو شد.';continue;}
  if(await getCents(t,uid)<c){s.q_note[key]='سکهٔ کافی برای شرط راند بعد نبود؛ شرط لغو شد.';continue;}
  await addCents(t,uid,-c);
  r.bets[key]={name:cleanName(q.name),c,cash:null,auto};
 }
 return r;
}
async function settle(s,r,force,t){
 if(!r||r.settled)return;
 r.settled=true;
 for(const [uid,b] of Object.entries(r.bets||{})){
  if(b.cash!==null)continue;
  if(force){await addCents(t,Number(uid),stakeC(b));b.refund=true;continue;}
  const a=Number(b.auto);
  if(a&&a<=r.crash&&a>=1.01){b.cash=a;await addCents(t,Number(uid),winC(stakeC(b),a));}
 }
 if(!force)s.history=([r.crash,...(s.history||[])]).slice(0,HISTORY);
}
async function advance(s,on,now,t){
 if(!on){if(s.round){const ended=s.round;await settle(s,ended,true,t);const refunds=Object.fromEntries(Object.entries(ended.bets||{}).filter(([,b])=>b.refund).map(([id,b])=>[id,{round:ended.id,amount:stakeC(b)/100,at:Math.floor(now)}]));if(Object.keys(refunds).length){s.last_refunds={...(s.last_refunds||{}),...refunds};const ids=Object.keys(s.last_refunds);if(ids.length>200)s.last_refunds=Object.fromEntries(ids.slice(-200).map(id=>[id,s.last_refunds[id]]));}}s.round=null;s.next_q={};return null;}
 let r=s.round;
 if(!r||now>=r.t_next+60){if(r)await settle(s,r,false,t);s.round=await makeRound(s,r?r.t_next:now,t);r=s.round;}
 let guard=0;
 while(now>=r.t_next&&guard<200){await settle(s,r,false,t);s.round=await makeRound(s,r.t_next,t);r=s.round;guard++;}
 if(now>=r.t_end&&!r.settled)await settle(s,r,false,t);
 return r;
}
const latin=v=>String(v??'').replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/٫/g,'.').trim();
function checkedBet(amount,auto,max){
 const a0=latin(amount);if(!/^(\d+(\.\d{1,2})?|\.\d{1,2})$/.test(a0))throw new Error('مبلغ شرط نامعتبر است (تا دو رقم اعشار).');
 const c=Math.round(Number(a0)*100);if(!Number.isSafeInteger(c)||c<1||c>max*100)throw new Error('مبلغ شرط باید بین ۰٫۰۱ تا '+max+' سکهٔ 3G باشد.');
 let a=null;if(auto!==null&&auto!==undefined&&auto!==''&&auto!==0&&auto!=='0'){
  a=Number(latin(auto));if(!Number.isFinite(a)||a<1.01||a>MAX_CRASH)throw new Error('ضریب برداشت خودکار باید بین ۱.۰۱ و ۱۰۰۰۰ باشد.');a=floor2(a);
 }
 return [c,a];
}
async function maxBet(){return num(await setting('fun_max_bet'),1000)||1000;}
async function adminStateUnsafe(){
 const x=await g3Totals();
 return {enabled:await enabled(),max_bet:await maxBet(),difficulty:await difficulty(),players:x.holders,circulation:x.total};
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
  let status='live',profit=null;const c=stakeC(b);
  if(b.refund){status='refunded';profit=0;}
  else if(b.cash!==null){status='won';profit=(winC(c,b.cash)-c)/100;}
  else if(ph==='crashed'||r.settled){status='lost';profit=-c/100;}
  return {name:b.name,amount:c/100,cash:b.cash,status,profit,me:Number(id)===uid};
 });
 rows.sort((a,b)=>b.amount-a.amount);out.bets=rows.slice(0,40);out.bettors=rows.length;
 if(uid!==undefined&&r.bets?.[String(uid)]){const b=r.bets[String(uid)];out.my={amount:stakeC(b)/100,cash:b.cash,auto:b.auto};}
 if(uid!==undefined&&s.next_q?.[String(uid)]){const q=s.next_q[String(uid)];out.next={amount:stakeC(q)/100,auto:q.auto};}
 return out;
}
async function stateUnsafe(uid,nowSec,t,loaded){
 const on=await enabled(),l=loaded||await load(),s=l.s;
 await advance(s,on,nowSec,t);
 const coins=uid===undefined?undefined:(await getCents(t,uid))/100;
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
    const [c,auto]=checkedBet(body.amount,body.auto,await maxBet());
    if(await getCents(t,uid)<c)throw new Error('سکهٔ 3G کافی نیست.');
    await addCents(t,uid,-c);r.bets[String(uid)]={name:cleanName(user.first_name||user.username),c,cash:null,auto};
   }else if(kind==='next'){
    if(body.cancel)delete s.next_q[String(uid)];
    else{const [c,auto]=checkedBet(body.amount,body.auto,await maxBet());if(await getCents(t,uid)<c)throw new Error('سکهٔ 3G کافی نیست.');s.next_q[String(uid)]={name:user.first_name||user.username||'',c,auto};delete s.q_note[String(uid)];}
   }else if(kind==='cashout'){
    if(phase(r,nowSec)!=='flying')throw new Error('الان نمی‌شود برداشت کرد.');
    const b=r.bets[String(uid)];if(!b||b.cash!==null)throw new Error('شرط فعالی برای برداشت نداری.');
    const m=floor2(multAt(nowSec-r.t_fly));if(m>=r.crash)throw new Error('دیر شد؛ موشک ترکید.');
    b.cash=m;await addCents(t,uid,winC(stakeC(b),m));
   }
   const note=s.q_note?.[String(uid)];if(note)delete s.q_note[String(uid)];
   await save(s,l,t);
   const coins=(await getCents(t,uid))/100;
   const state=stateView(s,uid,nowSec,on,coins,note);state.max_bet=await maxBet();
   return {ok:true,mult:kind==='cashout'?r.bets[String(uid)].cash:undefined,state};
  },'fun game action');
 });
}
export async function funState(uid,nowSec=Date.now()/1000){
 return locked(async()=>{
  await ensure();const l=await load(),on=await enabled(),r=l.s.round;
  let need=!on?!!r||Object.keys(l.s.next_q||{}).length>0:!r||nowSec>=r.t_end||nowSec>=r.t_next;
  if(uid!==undefined){if(l.s.q_note?.[String(uid)])need=true;}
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
    const mx=Number(body.max_bet==null||body.max_bet===''?await maxBet():body.max_bet);
    if(!Number.isSafeInteger(mx)||mx<1||mx>1e9)throw new Error('سقف شرط باید عدد مثبت باشد.');
    const df=Number(body.difficulty==null||body.difficulty===''?await difficulty():latin(body.difficulty));
    if(!Number.isInteger(df)||df<1||df>100)throw new Error('درصد سختی باید عدد ۱ تا ۱۰۰ باشد.');
    await put(t,'fun_max_bet',mx);await put(t,'fun_difficulty',df);await put(t,'fun_enabled','1');
   }else if(action==='reset'){
    // فقط راندها پاک می‌شود؛ شرط‌های باز برمی‌گردد. موجودی 3G کاربران هرگز صفر نمی‌شود.
    const l=await load();await advance(l.s,false,Date.now()/1000,t);l.s.q_note={};l.s.history=[];l.s.last_refunds={};await save(l.s,l,t);
   }else throw new Error('عملیات نامعتبر است.');
   return adminStateUnsafe();
  },'fun admin action');
 });
}
