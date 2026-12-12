// درآمد و معرفی دوستان — پورت SQLهای income در factory_miniapp.py v32.
import { guard } from './guard.js';
import * as W from '../wallet/core.js';
import { all } from '../wallet/sql.js';
const conv=(cur,n)=>cur==='ton'?Number(n)/W.NANO:Number(n);
export async function income(ctx){
 const {uid}=await guard(ctx);
 const rows=await all("SELECT source,cur,COALESCE(SUM(amount),0) AS s FROM mk_lots WHERE user_id=:u AND source IN ('referral','wide','transfer_in','refund','admin','stake_profit','check') GROUP BY source,cur",{u:uid});
 const deposits=await all('SELECT cur,COALESCE(SUM(amount),0) AS s FROM mk_deposits WHERE user_id=:u GROUP BY cur',{u:uid});
 const withdrawals=await all("SELECT cur,COALESCE(SUM(net),0) AS s FROM mk_withdrawals WHERE user_id=:u AND status='paid' GROUP BY cur",{u:uid});
 const tx=(await W.history(uid,40)).filter(r=>['referral','wide_claim','transfer_in','deposit','withdraw_hold','withdraw_reject','stake_lock','stake_return','stake_profit'].includes(r.kind))
  .map(r=>({id:r.id,cur:r.cur,amount:r.amount,kind:r.kind,note:r.note,created_at:r.created_at}));
 const by_source={};for(const r of rows){by_source[r.source]??={ton:0,stars:0};by_source[r.source][r.cur]=conv(r.cur,r.s);}
 const dep={ton:0,stars:0},wd={ton:0,stars:0};for(const r of deposits)dep[r.cur]=conv(r.cur,r.s);for(const r of withdrawals)wd[r.cur]=conv(r.cur,r.s);
 const ref=await W.referralStats(uid);
 return {by_source,source_labels:W.SOURCE_LABEL,deposited:dep,withdrawn:wd,
  ref:{count:ref.count,earned_ton:ref.earned.ton/W.NANO,earned_stars:ref.earned.stars,pct:await W.pct('ref_pct')},
  tx,wide:null};
}
