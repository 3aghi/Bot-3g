// تنظیمات مدیریتی PVP و gate — پورت ساختار admin_state/admin_ai/admin_sys از factory_pvp.py v32.
import * as W from '../wallet/core.js';
import { all, withTx } from '../wallet/sql.js';
import { gateAdminState } from './fun_admin.js';
import { err, audit } from './guard.js';

const GAMES={
 duel:{title:'دوئل بمب',secs:150,lo:60,hi:600,label:'حداکثر زمان بازی (ثانیه)'},
 tank:{title:'نبرد تانک',secs:150,lo:60,hi:600,label:'حداکثر زمان بازی (ثانیه)'},
 chess:{title:'شطرنج',secs:600,lo:60,hi:3600,label:'زمان هر بازیکن (ثانیه)'}
};
const DEFAULTS={
 duel_enabled:'0',duel_price_stars:'10',duel_price_ton:'0',duel_tax:'2',duel_secs:'150',
 tank_enabled:'0',tank_price_stars:'10',tank_price_ton:'0',tank_tax:'2',tank_secs:'150',
 chess_enabled:'0',chess_price_stars:'10',chess_price_ton:'0',chess_tax:'2',chess_secs:'600',
 pvp_queue_on:'1',pvp_link_on:'1',pvp_link_tax:'3',pvp_link_min_stars:'10',pvp_link_min_ton:'0.1',
 pvp_ai_on:'0',pvp_ai_bots:'[]',pvp_ai_wait_min:'5',pvp_ai_wait_max:'14',pvp_ai_pnl_stars:'0',pvp_ai_pnl_ton:'0'
};
const num=(v,d)=>{const n=Number(String(v??'').replace(',','.'));return Number.isFinite(n)?n:d;};
const bool=v=>v===true||v===1||v==='1'||v==='true';
const fmt=(cur,v)=>cur==='ton'?(Number(v)/W.NANO).toFixed(3).replace(/0+$/,'').replace(/\.$/,''):String(Math.trunc(v));
const clean=s=>String(s||'').replace(/[\u{1F000}-\u{1FFFF}\u2600-\u27FF]/gu,'').replace(/\s+/g,' ').trim().slice(0,14)||'کاربر';
async function ensure(){for(const [k,v] of Object.entries(DEFAULTS))await W.setSetting(k,await W.setting(k,v));}
async function raw(key){return W.setting(key,DEFAULTS[key]??'');}
async function setMany(pairs,label='PVP admin settings'){if(!pairs.length)return;return withTx('pvp_admin_settings',async t=>{for(const [k,v] of pairs){const old=await W.setting(k,'');t.undo(()=>W.setSetting(k,old));await W.setSetting(k,String(v));}},label);}
function parseBots(raw){let arr=[];try{arr=JSON.parse(raw||'[]')}catch{};const seen=new Set();return (Array.isArray(arr)?arr:[]).flatMap(b=>{try{const id=Number(b.id),skillRaw=Number(b.skill),accRaw=Number(b.acc);if(!Number.isSafeInteger(id)||id<1||seen.has(id)||!Number.isFinite(skillRaw)||!Number.isFinite(accRaw))return [];seen.add(id);const skill=Math.max(0,Math.min(100,Math.trunc(skillRaw))),acc=Math.max(0,Math.min(100,Math.trunc(accRaw))),games=[...new Set((Array.isArray(b.games)?b.games:[]).filter(g=>GAMES[g]))];return [{id,name:clean(b.name),skill,acc,games,on:!(b.on===false||b.on===0||b.on==='0'||b.on==='false')}];}catch{return [];}});}
async function gameState(){
 const out={};
 for(const [g,spec] of Object.entries(GAMES)){
  const [stats]=await all("SELECT SUM(CASE WHEN status='done' THEN 1 ELSE 0 END) AS matches, SUM(CASE WHEN status='done' AND winner IS NOT NULL THEN 1 ELSE 0 END) AS decided, SUM(CASE WHEN status='burned' THEN 1 ELSE 0 END) AS burned, COALESCE(SUM(tax_stars),0) AS ts, COALESCE(SUM(tax_ton),0) AS tt, SUM(CASE WHEN status='queued' THEN 1 ELSE 0 END) AS waiting, SUM(CASE WHEN status='active' THEN 1 ELSE 0 END) AS playing FROM pvp_matches WHERE game=:g",{g});
  out[g]={title:spec.title,enabled:await raw(g+'_enabled')==='1',price_stars:await raw(g+'_price_stars'),price_ton:await raw(g+'_price_ton'),tax:await raw(g+'_tax'),secs:await raw(g+'_secs'),secs_label:spec.label,matches:Number(stats?.matches||0),decided:Number(stats?.decided||0),burned:Number(stats?.burned||0),tax_total:{stars:fmt('stars',stats?.ts||0),ton:fmt('ton',stats?.tt||0)},waiting:Number(stats?.waiting||0),playing:Number(stats?.playing||0)};
 }
 return out;
}
async function sysState(){
 const [links]=await all("SELECT COUNT(*) AS n FROM pvp_matches WHERE status='queued' AND link IS NOT NULL");
 return {queue_on:await raw('pvp_queue_on')==='1',link_on:await raw('pvp_link_on')==='1',link_tax:await raw('pvp_link_tax'),link_min_stars:await raw('pvp_link_min_stars'),link_min_ton:await raw('pvp_link_min_ton'),links_open:Number(links?.n||0)};
}
async function gateState(){return gateAdminState();}
export async function adminGet(){await ensure();return {games:await gameState(),sys:await sysState(),gate:await gateState()};}
export async function adminAiGet(){
 await ensure();const pnlraw={stars:num(await raw('pvp_ai_pnl_stars'),0),ton:num(await raw('pvp_ai_pnl_ton'),0)};
 const configuredOn=await raw('pvp_ai_on')==='1',active=await all("SELECT p2 FROM pvp_matches WHERE status='active' AND p2<0"),busy=new Set(active.map(x=>Math.abs(Number(x.p2))));
  return {on:configuredOn,configured_on:configuredOn,wait_min:await raw('pvp_ai_wait_min'),wait_max:await raw('pvp_ai_wait_max'),bots:parseBots(await raw('pvp_ai_bots')).map(b=>({...b,busy:busy.has(b.id)})),pnl:{stars:fmt('stars',pnlraw.stars),ton:fmt('ton',pnlraw.ton)},pnl_raw:pnlraw,games:Object.fromEntries(Object.entries(GAMES).map(([k,v])=>[k,v.title]))};
}
function numeric(d,k,lo,hi,integer=false){if(d[k]===undefined||String(d[k]).trim()==='')return null;const n=Number(String(d[k]).replace(',','.'));if(!Number.isFinite(n)||n<lo||n>hi||(integer&&!Number.isInteger(n)))throw new Error('مقدار '+k+' نامعتبر است؛ باید بین '+lo+' و '+hi+' باشد.');return n;}
export async function adminPost(uid,d){
 await ensure();const game=String(d.game||''),action=String(d.action||'');
 if(game==='gate'){
  const pairs=[];if('channels'in d){const x=String(d.channels||'').trim();if(x.length>600)throw new Error('متن کانال‌ها خیلی بلند است.');pairs.push(['fun_gate_channels',x]);}
  if('tag'in d){const x=String(d.tag||'').trim();if(x.length>40||x.includes('\n'))throw new Error('تگ نامعتبر است.');pairs.push(['fun_gate_tag',x]);}await setMany(pairs,'PVP membership gate settings');
 }else if(game==='sys'){
  if(action==='toggle_queue')await W.setSetting('pvp_queue_on',bool(d.on)?'1':'0');
  else if(action==='toggle_link')await W.setSetting('pvp_link_on',bool(d.on)?'1':'0');
  else if(action==='set'){
   const pairs=[];for(const [k,lo,hi] of [['link_tax',0,30],['link_min_stars',1,100000,true],['link_min_ton',0.001,1000,false]]){const n=numeric(d,k,lo,hi,k==='link_min_stars');if(n!==null)pairs.push(['pvp_'+k,n]);}await setMany(pairs,'PVP link settings');
  }else if(action!=='')throw new Error('عملیات نامعتبر.');
 }else if(GAMES[game]){
  if(action==='toggle')await W.setSetting(game+'_enabled',bool(d.on)?'1':'0');
  else if(action==='set'){
   const spec=GAMES[game];
   const pairs=[];for(const [k,lo,hi,integer] of [['price_stars',0,100000,true],['price_ton',0,1000,false],['tax',0,30,false],['secs',spec.lo,spec.hi,true]]){const n=numeric(d,k,lo,hi,integer);if(n!==null)pairs.push([game+'_'+k,n]);}await setMany(pairs,'PVP game settings');
  }else throw new Error('عملیات نامعتبر.');
 }else throw new Error('بازی یا بخش مدیریتی نامعتبر است.');
 await audit(uid,'pvp_'+game+'_'+action,null,'');
 return adminGet();
}
export async function adminAiPost(uid,d){
 await ensure();const action=String(d.action||'');
 if(action==='settings'){
  const lo=numeric(d,'wait_min',1,120),hi=numeric(d,'wait_max',1,120);
  if(lo===null||hi===null||lo>hi)throw new Error('زمان انتظار باید بین ۱ تا ۱۲۰ ثانیه و کمینه ≤ بیشینه باشد.');
  const on=d.on===true||d.on===1||d.on==='1'||d.on==='true';if(on&&!parseBots(await raw('pvp_ai_bots')).some(b=>b.on&&b.games.length))throw new Error('برای روشن‌کردن حریف هوشمند، حداقل یک حریف فعال با یک بازی انتخاب‌شده بساز.');await setMany([['pvp_ai_on',on?'1':'0'],['pvp_ai_wait_min',lo],['pvp_ai_wait_max',hi]],'PVP AI settings');
 }else if(action==='save'){
  const name=String(d.name||'').trim();if(name.length<2)throw new Error('نام حریف را بنویس (مثل یک کاربر واقعی).');
  const skill=numeric(d,'skill',0,100,true),acc=numeric(d,'acc',0,100,true);if(skill===null||acc===null)throw new Error('درصد هوش و دقت را عدد بده.');
  const games=(Array.isArray(d.games)?d.games:[]).filter(g=>GAMES[g]);if(!games.length)throw new Error('حداقل یک بازی را انتخاب کن.');
  const arr=parseBots(await raw('pvp_ai_bots')),id=d.id==null?Math.max(0,...arr.map(x=>x.id))+1:Number(d.id);if(!Number.isSafeInteger(id)||id<1)throw new Error('شناسهٔ حریف نامعتبر است.');
  if(d.id!=null){const b=arr.find(x=>x.id===id);if(!b)throw new Error('این حریف وجود ندارد.');Object.assign(b,{name:clean(name),skill,acc,games,on:d.on===undefined?true:bool(d.on)});}
  else{if(arr.length>=60)throw new Error('حداکثر ۶۰ حریف.');arr.push({id:Math.max(0,...arr.map(x=>x.id))+1,name:clean(name),skill,acc,games,on:true});}
  const pairs=[['pvp_ai_bots',JSON.stringify(arr)]];if(!arr.some(b=>b.on&&b.games.length))pairs.push(['pvp_ai_on','0']);await setMany(pairs,'PVP AI roster save');
 }else if(action==='delete'){const id=Number(d.id);if(!Number.isSafeInteger(id)||id<1)throw new Error('شناسهٔ حریف نامعتبر است.');const arr=parseBots(await raw('pvp_ai_bots')).filter(x=>x.id!==id),pairs=[['pvp_ai_bots',JSON.stringify(arr)]];if(!arr.some(b=>b.on&&b.games.length))pairs.push(['pvp_ai_on','0']);await setMany(pairs,'PVP AI opponent delete');}
 else if(action==='delete_all')await setMany([['pvp_ai_bots','[]'],['pvp_ai_on','0']],'PVP AI roster clear');
 else if(action==='reset_pnl')await setMany([['pvp_ai_pnl_stars','0'],['pvp_ai_pnl_ton','0']],'PVP AI PnL reset');
 else throw new Error('عملیات نامعتبر.');
 await audit(uid,'pvp_ai_'+action,null,'');return adminAiGet();
}
