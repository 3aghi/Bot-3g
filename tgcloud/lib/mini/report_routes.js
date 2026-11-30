// گزارش درآمد مالک Mini App؛ فقط از تراکنش‌ها و ربات‌های ثبت‌شدهٔ واقعی گزارش می‌دهد.
import { guard, ownerOnly } from './guard.js';
import * as W from '../wallet/core.js';
import { all, get } from '../wallet/sql.js';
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
