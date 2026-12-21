// قیمت‌گذاری پنل مالک — انتقال pricing_state/pricing_save از factory_minibuild.py v32.
import * as W from '../wallet/core.js';
import { guard, ownerOnly, err, audit } from './guard.js';
import { withTx } from '../wallet/sql.js';
const ORDER=['selfbot','member13','gifthunter','groupmgr','saghipool','mediabot','anonbot','contest','storebuilder','gamebot','ultrabot','reactionbot','uploader','talkbot'];
const dol=c=>String(Number(c)/100);
const raw=async(key,cur)=>{const v=String(await W.setting(key+':'+cur,'0')).trim();if(['','0','0.0'].includes(v))return '';if(W.usdFlag)return cur==='ton'?'':dol(v);return v;};
const rowsOf=async(kind,tier)=>(await W.planOptions(kind,tier)).map(o=>({days:o.days,ton:o.ton&&!W.usdFlag?(o.ton/W.NANO).toFixed(9).replace(/0+$/,'').replace(/\.$/, ''):'',stars:o.stars?(W.usdFlag?dol(o.stars):String(Math.trunc(o.stars))):''}));
export async function pricingGet(ctx){
 const {uid}=await guard(ctx);ownerOnly(uid);const kinds=[];
 for(const k of ORDER){if(!W.KINDS.includes(k))continue;const tiers=[];
  for(const t of W.tiersOf(k)){const free=W.FREE_TIER_KINDS.includes(k)&&t==='normal';tiers.push({id:t,name:({normal:'پایه',silver:'نقره‌ای',pro:'حرفه‌ای'})[t]||t,free,free_days:free?await W.freeDays(k):0,custom:!!(await W.tierPlansRaw(k,t)).length,rows:free?[]:await rowsOf(k,t)});}
  kinds.push({id:k,name:k,pro:W.PRO_KINDS.includes(k),free_tier:W.FREE_TIER_KINDS.includes(k),build:{ton:await raw('build:'+k,'ton'),stars:await raw('build:'+k,'stars')},tiers});
 }
 const react={};for(const m of ['normal','premium','auto'])react[m]={ton:await raw('rx:'+m,'ton'),stars:await raw('rx:'+m,'stars')};
 return {kinds,react};
}
function allowedKeys(){const s=new Set();for(const k of ORDER){s.add('build:'+k);for(const d of W.PLAN_DAYS){s.add('plan:'+d);s.add('plan:'+k+':'+d);}}for(const m of ['normal','premium','auto'])s.add('rx:'+m);for(const k of W.PRO_KINDS){s.add('pro:'+k);s.add('pro:'+k+'_s');}return s;}
function validateRows(kind,tier,rows){
 if(!W.KINDS.includes(kind)||!W.tiersOf(kind).includes(tier))throw new Error('نوع ربات یا سطح نامعتبر است');
 if(W.FREE_TIER_KINDS.includes(kind)&&tier==='normal')throw new Error('سطح رایگان قیمت ندارد');
 if(!Array.isArray(rows)||rows.length>24)throw new Error('حداکثر ۲۴ مدت برای هر پلن');
 const seen=new Set(),out=[];
 for(const it of rows){const raw=String(it?.days??'').trim();if(!/^\d+$/.test(raw))throw new Error('مدت باید عدد صحیح (روز) باشد');const d=Number(raw);if(d<1||d>W.MAX_PLAN_DAYS)throw new Error('مدت اشتراک نامعتبر است');if(seen.has(d))throw new Error('مدت تکراری است');seen.add(d);const row={d};for(const cur of W.CURS)row[cur]=W.normPrice(cur,it?.[cur]??'');if(row.ton==='0'&&row.stars==='0')throw new Error(W.usdFlag ? 'برای هر مدت قیمت دلاری بگذار (حداقل یک قیمت)' : 'برای هر مدت حداقل یک قیمت بگذار');out.push(row);}
 return JSON.stringify(out.sort((a,b)=>a.d-b.d));
}
export async function pricingPost(ctx,_q,b){
 const {uid}=await guard(ctx,true);ownerOnly(uid);
 const items=b.items||[],plans=b.plans||[],frees=b.free_days||{};
 if(!Array.isArray(items)||!Array.isArray(plans)||!frees||typeof frees!=='object'||Array.isArray(frees)||!(items.length||plans.length||Object.keys(frees).length))err('چیزی برای ذخیره نیست.');
 if(items.length>100||plans.length>60)err('تعداد ردیف‌ها زیاد است.');
 const keys=allowedKeys(),writes=[];
 try{
  for(const it of items){const k=String(it?.key||'');if(!keys.has(k))throw new Error('کلید قیمت نامعتبر است.');for(const cur of W.CURS)writes.push([k+':'+cur,W.normPrice(cur,it?.[cur]??'')]);}
  for(const [k,v] of Object.entries(frees)){if(!W.FREE_TIER_KINDS.includes(k))throw new Error('این ربات نسخهٔ رایگان ندارد.');const n=Number(String(v||'0').trim());if(!Number.isInteger(n)||n<0||n>W.MAX_PLAN_DAYS)throw new Error('روزهای رایگان نامعتبر است.');writes.push(['free_days:'+k,String(n)]);}
  for(const p of plans)writes.push(['tpl:'+p.kind+':'+p.tier,validateRows(String(p.kind||''),String(p.tier||''),p.rows||[])]);
 }catch(e){err(e.message);}
 await withTx('mini_pricing',async t=>{for(const [k,v] of writes){const old=await W.setting(k,'');t.undo(()=>W.setSetting(k,old));await W.setSetting(k,v);}},writes.length+' settings');
 await audit(uid,'mini_pricing',null,writes.length+' keys');return {ok:true,state:await pricingGet(ctx)};
}
