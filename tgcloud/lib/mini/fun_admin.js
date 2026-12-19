// APIهای بازی سرگرمی Mini App؛ معادل routeهای factory_fun.register در Python v32.
import { api } from 'sdk';
// توجه: Telegram Serverless از ایمپورت پویا پشتیبانی نمی‌کند («Not supported»).
import { setting } from '../wallet/core.js';
import { FACTORY_OWNER_ID } from '../access.js';
import { guard, ownerOnly, err, audit } from './guard.js';
import { funState, funBet, funNext, funCashout, funAdminGet, funAdminPost } from './fun_engine.js';
import { ret, epoch } from '../wallet/sql.js';

const gateCache=new Map(), gateErrors={};
async function rate(uid,limit=40,windowSec=10){const now=epoch();const [r]=await ret('INSERT INTO fun_rate(user_id,window_start,n) VALUES(:u,:n,1) ON CONFLICT(user_id) DO UPDATE SET n=CASE WHEN fun_rate.window_start<:cut THEN 1 ELSE fun_rate.n+1 END,window_start=CASE WHEN fun_rate.window_start<:cut THEN :n ELSE fun_rate.window_start END RETURNING n',{u:uid,n:now,cut:now-windowSec});return Number(r?.n||0)<=limit;}
function parseChannels(raw){
 const out=[];
 for(const line of String(raw||'').split(/[\n,;]+/)){
  const p=line.trim().split(/\s+/).filter(Boolean);if(!p.length)continue;
  const ref=p[0].replace(/^https?:\/\/t\.me\//i,'@').replace(/^t\.me\//i,'@').replace(/\/$/,'');
  if(!(ref.startsWith('@')||/^-?\d+$/.test(ref)))continue;
  let url=p.find(x=>/^https?:\/\//i.test(x))||'';
  if(!url&&ref.startsWith('@'))url='https://t.me/'+ref.slice(1);
  out.push({ref,url});
 }
 return out.slice(0,6);
}
const tagOk=(tag,u)=>!tag||((String(u?.first_name||'')+' '+String(u?.last_name||'')).toLowerCase().includes(tag.toLowerCase()));
async function gateCheck(uid,u,force=false){
 const channels=parseChannels(await setting('fun_gate_channels'));
 const tag=String(await setting('fun_gate_tag')||'').trim();
 if(uid===Number(FACTORY_OWNER_ID)||(!channels.length&&!tag))return {ok:true,tag:'',tag_ok:true,channels:[]};
 const cacheKey=JSON.stringify([uid,channels,tag,u?.first_name||'',u?.last_name||'']);
 const cached=gateCache.get(cacheKey),now=Date.now();
 if(cached&&!force&&now-cached.at<(cached.value.ok?45000:6000))return cached.value;
 const checked=[];
 for(const ch of channels){let joined=true;try{
  const ref=/^-?\d+$/.test(ch.ref)?Number(ch.ref):ch.ref;
  const m=await api.getChatMember({chat_id:ref,user_id:uid});
  const st=typeof m.status==='object'?(m.status.value||''):m.status;
  joined=['creator','administrator','member'].includes(st)||(st==='restricted'&&!!m.is_member);delete gateErrors[ch.ref];
 }catch(e){joined=false;gateErrors[ch.ref]=String(e?.name||'TelegramApiError');}
 checked.push({...ch,joined,error:joined?'':(gateErrors[ch.ref]||'')});
 }
 let tag_ok=tagOk(tag,u);
 if(!tag_ok){try{const ch=await api.getChat({chat_id:uid});tag_ok=tagOk(tag,ch);}catch{}}
 const value={ok:tag_ok&&checked.every(x=>x.joined),tag,tag_ok,channels:checked};
 if(gateCache.size>4000)gateCache.clear();gateCache.set(cacheKey,{at:now,value});return value;
}
export async function checkGate(uid,u,force=false){return gateCheck(uid,u,force);}
export async function gateAdminState(){
 return {channels:await setting('fun_gate_channels'),tag:await setting('fun_gate_tag'),errors:{...gateErrors}};
}
const blocked=g=>g.channels?.some(x=>x.error)?'بررسی عضویت کانال از سمت تلگرام ناموفق بود؛ چند لحظه صبر کن و «بررسی دوباره» را بزن. اگر ادامه داشت، به پشتیبانی پیام بده.':'برای ورود به سرگرمی: '+[g.channels?.some(x=>!x.joined)?'عضو کانال‌های اجباری شو':'',g.tag&&!g.tag_ok?'تگ '+g.tag+' را در نام اکانتت بگذار':''].filter(Boolean).join(' و ')+'.';
async function gated(uid,u){const g=await gateCheck(uid,u);if(!g.ok)err(blocked(g),403);return g;}
export async function funStateRoute(ctx){const {u,uid}=await guard(ctx);const g=await gateCheck(uid,u);if(!g.ok)return {enabled:(await setting('fun_enabled','0'))==='1',blocked:true,phase:'off',bets:[],history:[],gate:g};return funState(uid);}
export async function funBetRoute(ctx,_q,b){const {u,uid}=await guard(ctx,false);await gated(uid,u);if(!await rate(uid))err('درخواست‌ها زیاد است؛ کمی صبر کن.',429);try{return await funBet(uid,u,b);}catch(e){err(e.message);}}
export async function funNextRoute(ctx,_q,b){const {u,uid}=await guard(ctx,false);await gated(uid,u);if(!await rate(uid))err('درخواست‌ها زیاد است؛ کمی صبر کن.',429);try{return await funNext(uid,u,b);}catch(e){err(e.message);}}
export async function funCashRoute(ctx){const {u,uid}=await guard(ctx,false);await gated(uid,u);if(!await rate(uid))err('درخواست‌ها زیاد است؛ کمی صبر کن.',429);try{return await funCashout(uid);}catch(e){err(e.message);}}
export async function adminGet(ctx){const {uid}=await guard(ctx);ownerOnly(uid);return funAdminGet();}
export async function adminPost(ctx,_q,b){const {uid}=await guard(ctx,true);ownerOnly(uid);try{const s=await funAdminPost(String(b?.action||''),b||{});await audit(uid,'fun_'+String(b?.action||''),null,'');return {ok:true,...s};}catch(e){err(e.message);}}
