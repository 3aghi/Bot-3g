// موتور پایدار سرگرمی v32 برای Telegram Serverless؛ هیچ state حیاتی در حافظهٔ isolate نگه‌داری نمی‌شود.
import { all, get, run, ret, epoch, randomChars, sleep } from '../wallet/sql.js';

const EDGE=0.03, RATE=0.12, BET_SECS=5, CRASH_SHOW_SECS=3, MAX_CRASH=10000, HISTORY=20;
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
async function crashPoint(seed){
  const key=await globalThis.crypto.subtle.importKey('raw',new TextEncoder().encode(seed),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const sig=new Uint8Array(await globalThis.crypto.subtle.sign('HMAC',key,new TextEncoder().encode('crash')));
  let hex='';for(const b of sig)hex+=b.toString(16).padStart(2,'0');
  const r=parseInt(hex.slice(0,13),16)/Math.pow(16,13);
  const m=(1-EDGE)/(1-r);
  return Math.max(1,Math.min(MAX_CRASH,Math.floor(m*100)/100));
}
function token(){return randomChars('0123456789abcdef',32);}
async function locked(fn){
  const tok=token();let ok=false;
  for(let i=0;i<100;i++){
    const now=epoch();
    const rows=await ret("INSERT INTO fun_locks(key,token,until) VALUES('runtime',:t,:u) ON CONFLICT(key) DO UPDATE SET token=:t,until=:u WHERE fun_locks.until<:n RETURNING key",{t:tok,u:now+15,n:now});
    if(rows.length){ok=true;break;} await sleep(40);
  }
  if(!ok)throw new Error('سرگرمی مشغول است؛ دوباره تلاش کن.');
  try{return await fn();}finally{await run("DELETE FROM fun_locks WHERE key='runtime' AND token=:t",{t:tok});}
}
async function ensure(){
  for(const [k,v] of Object.entries(DEFAULTS))await run('INSERT OR IGNORE INTO mk_settings(key,value) VALUES(:k,:v)',{k,v});
  await run("INSERT OR IGNORE INTO fun_runtime(id,data,version,updated_at) VALUES(1,:d,0,:n)",{d:json({next_id:1,round:null,history:[],next_q:{},q_note:{}}),n:epoch()});
}
async function setting(k){const r=await get('SELECT value FROM mk_settings WHERE key=:k',{k});return r?.value??DEFAULTS[k]??'';}
async function put(k,v){await run('INSERT INTO mk_settings(key,value) VALUES(:k,:v) ON CONFLICT(key) DO UPDATE SET value=excluded.value',{k,v:String(v)});}
async function load(){const r=await get('SELECT data,version FROM fun_runtime WHERE id=1');return {s:JSON.parse(r?.data||'{}'),v:Number(r?.version||0)};}
async function save(s,v){const rows=await ret('UPDATE fun_runtime SET data=:d,version=version+1,updated_at=:n WHERE id=1 AND version=:v RETURNING version',{d:json(s),n:epoch(),v});if(!rows.length)throw new Error('تداخل درخواست سرگرمی؛ دوباره تلاش کن.');}
async function enabled(){return (await setting('fun_enabled'))==='1';}
async function getCoins(uid){
  const ep=num(await setting('fun_epoch')),grant=num(await setting('fun_grant')),on=await enabled();
  let r=await get('SELECT balance,epoch FROM fun_coins WHERE user_id=:u',{u:uid});
  if(!r||Number(r.epoch)!==ep){
    const bal=num(r?.balance)+(grant>0&&on?grant:0);
    await run('INSERT INTO fun_coins(user_id,balance,epoch) VALUES(:u,:b,:e) ON CONFLICT(user_id) DO UPDATE SET balance=excluded.balance,epoch=excluded.epoch',{u:uid,b:bal,e:ep});
    return bal;
  }
  return Number(r.balance);
}
async function addCoins(uid,delta){
  await run('INSERT OR IGNORE INTO fun_coins(user_id,balance,epoch) VALUES(:u,0,:e)',{u:uid,e:num(await setting('fun_epoch'))});
  await run('UPDATE fun_coins SET balance=MAX(balance+:d,0) WHERE user_id=:u',{u:uid,d:Math.trunc(delta)});
}
async function newRound(id,t0){const seed=token(),crash=await crashPoint(seed),end=t0+BET_SECS+flightSecs(crash);return {id,seed,hash:await digest('SHA-256',seed),crash,t_bet:t0,t_fly:t0+BET_SECS,t_end:end,t_next:end+CRASH_SHOW_SECS,bets:{},settled:false};}
async function makeRound(s,t0){
  const r=await newRound(s.next_id++,t0);
  for(const [key,q] of Object.entries(s.next_q||{})){
    delete s.next_q[key];
    const uid=Number(key);
    try{if(await getCoins(uid)<q.amount){s.q_note[key]='سکهٔ کافی برای شرط راند بعد نبود؛ شرط لغو شد.';continue;}
      await addCoins(uid,-q.amount);r.bets[key]={name:cleanName(q.name),amount:q.amount,cash:null,auto:q.auto};
    }catch{ /* شرط ناسالم در این راند اعمال نمی‌شود */ }
  }
  return r;
}
async function settle(s,r,force=false){
  if(!r||r.settled)return;
  r.settled=true;
  for(const [uid,b] of Object.entries(r.bets||{})){
    if(b.cash!==null)continue;
    if(force){await addCoins(Number(uid),b.amount);b.refund=true;continue;}
    const a=b.auto;
    if(a&&a<=r.crash&&a>=1.01){b.cash=a;await addCoins(Number(uid),Math.floor(b.amount*a));}
  }
  if(!force)s.history=([r.crash,...(s.history||[])]).slice(0,HISTORY);
}
async function advance(s,on,now){
  if(!on){if(s.round)await settle(s,s.round,true);s.round=null;s.next_q={};return null;}
  let r=s.round;
  if(!r||now>=r.t_next+60){if(r)await settle(s,r);s.round=await makeRound(s,r?r.t_next:now);r=s.round;}
  let guard=0;
  while(now>=r.t_next&&guard<200){await settle(s,r);s.round=await makeRound(s,r.t_next);r=s.round;guard++;}
  if(now>=r.t_end&&!r.settled)await settle(s,r);
  return r;
}
function checkedBet(amount,auto,max){
  const a0=String(amount??'').trim();if(!/^[+-]?\d+$/.test(a0))throw new Error('مبلغ شرط نامعتبر است.');
  const n=Number(a0);if(!Number.isSafeInteger(n)||n<1||n>max)throw new Error('مبلغ شرط باید بین ۱ تا '+max+' سکه باشد.');
  let a=null;if(auto!==null&&auto!==undefined&&auto!==''&&auto!==0&&auto!=='0'){
    a=Number(auto);if(!Number.isFinite(a)||a<1.01||a>MAX_CRASH)throw new Error('ضریب برداشت خودکار باید بین ۱.۰۱ و ۱۰۰۰۰ باشد.');a=floor2(a);
  }return [n,a];
}
async function maxBet(){return num(await setting('fun_max_bet'),1000)||1000;}
async function adminStateUnsafe(){
  const [stats]=await all('SELECT COUNT(*) AS players,COALESCE(SUM(balance),0) AS circulation FROM fun_coins');
  return {enabled:await enabled(),grant:num(await setting('fun_grant')),max_bet:await maxBet(),epoch:num(await setting('fun_epoch')),players:num(stats?.players),circulation:num(stats?.circulation)};
}
async function stateUnsafe(uid,nowSec=Date.now()/1000){
  const on=await enabled(),{s,v}=await load();const r=await advance(s,on,nowSec);let out={enabled:on,now:Math.floor(nowSec*1000),history:(s.history||[]).map(x=>Math.round(x*100)/100),max_bet:await maxBet(),phase:'off',bets:[]};
  if(uid!==undefined)out.coins=await getCoins(uid);
  if(!r){await save(s,v);return out;}
  const ph=phase(r,nowSec);Object.assign(out,{phase:ph,round:r.id,hash:r.hash,bet_end:Math.floor(r.t_fly*1000),fly_start:Math.floor(r.t_fly*1000),next_at:Math.floor(r.t_next*1000)});
  if(ph==='flying')out.mult=floor2(multAt(nowSec-r.t_fly));
  if(ph==='crashed')Object.assign(out,{crash:r.crash,seed:r.seed,mult:r.crash});
  const rows=Object.entries(r.bets||{}).map(([id,b])=>{let status='live',profit=null;if(b.refund){status='refunded';profit=0;}else if(b.cash!==null){status='won';profit=Math.floor(b.amount*b.cash)-b.amount;}else if(ph==='crashed'||r.settled){status='lost';profit=-b.amount;}return {name:b.name,amount:b.amount,cash:b.cash,status,profit,me:Number(id)===uid};});
  rows.sort((a,b)=>b.amount-a.amount);out.bets=rows.slice(0,40);out.bettors=rows.length;
  if(uid!==undefined&&r.bets?.[String(uid)]){const b=r.bets[String(uid)];out.my={amount:b.amount,cash:b.cash,auto:b.auto};}
  if(uid!==undefined&&s.next_q?.[String(uid)]){const q=s.next_q[String(uid)];out.next={amount:q.amount,auto:q.auto};}
  if(uid!==undefined&&s.q_note?.[String(uid)]){out.note=s.q_note[String(uid)];delete s.q_note[String(uid)];}
  await save(s,v);return out;
}
async function userAction(uid,kind,body={},user={},nowSec=Date.now()/1000){
  return locked(async()=>{
    await ensure();const on=await enabled();const {s,v}=await load();const r=await advance(s,on,nowSec);
    if(!r)throw new Error('سرگرمی فعلاً خاموش است.');
    if(kind==='bet'){
      if(phase(r,nowSec)!=='betting')throw new Error('زمان شرط‌بندی این راند تمام شد؛ راند بعد را صبر کن.');
      if(r.bets[String(uid)])throw new Error('برای این راند قبلاً شرط بسته‌ای.');
      const [amount,auto]=checkedBet(body.amount,body.auto,await maxBet());
      if(await getCoins(uid)<amount)throw new Error('سکهٔ سرگرمی کافی نیست.');
      await addCoins(uid,-amount);r.bets[String(uid)]={name:cleanName(user.first_name||user.username),amount,cash:null,auto};
    }else if(kind==='next'){
      if(body.cancel){delete s.next_q[String(uid)];}
      else {const [amount,auto]=checkedBet(body.amount,body.auto,await maxBet());if(await getCoins(uid)<amount)throw new Error('سکهٔ سرگرمی کافی نیست.');s.next_q[String(uid)]={name:user.first_name||user.username||'',amount,auto};delete s.q_note[String(uid)];}
    }else if(kind==='cashout'){
      if(phase(r,nowSec)!=='flying')throw new Error('الان نمی‌شود برداشت کرد.');
      const b=r.bets[String(uid)];if(!b||b.cash!==null)throw new Error('شرط فعالی برای برداشت نداری.');
      const m=floor2(multAt(nowSec-r.t_fly));if(m>=r.crash)throw new Error('دیر شد؛ موشک ترکید.');
      b.cash=m;await addCoins(uid,Math.floor(b.amount*m));
    }
    await save(s,v);
    return {ok:true,mult:kind==='cashout'?r.bets[String(uid)].cash:undefined,state:await stateUnsafe(uid,nowSec)};
  });
}
export async function funState(uid){return locked(async()=>{await ensure();return stateUnsafe(uid);});}
export async function funBet(uid,user,body){return userAction(uid,'bet',body,user);}
export async function funNext(uid,user,body){return userAction(uid,'next',body,user);}
export async function funCashout(uid){return userAction(uid,'cashout');}
export async function funAdminGet(){return locked(async()=>{await ensure();return adminStateUnsafe();});}
export async function funAdminPost(action,body={}){
 return locked(async()=>{await ensure();
  if(action==='toggle')await put('fun_enabled',body.on?'1':'0');
  else if(action==='event'){
    const [grant,mx]=[Number(body.grant),body.max_bet==null||body.max_bet===''?await maxBet():Number(body.max_bet)];
    if(!Number.isSafeInteger(grant)||!Number.isSafeInteger(mx)||grant<1||grant>1e9||mx<1||mx>1e9)throw new Error('مقدار هدیه و سقف شرط باید عدد مثبت باشد.');
    await put('fun_grant',grant);await put('fun_max_bet',mx);await put('fun_epoch',num(await setting('fun_epoch'))+1);await put('fun_enabled','1');
  }else if(action==='reset'){
    await run('DELETE FROM fun_coins');await put('fun_grant',0);await put('fun_epoch',num(await setting('fun_epoch'))+1);
    const {s,v}=await load();if(s.round)s.round.bets={};s.next_q={};s.q_note={};await save(s,v);
  }else throw new Error('عملیات نامعتبر است.');
  return adminStateUnsafe();
 });
}
