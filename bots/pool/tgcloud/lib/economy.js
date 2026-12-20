/**
 * سرویس مالی پایهٔ ساقی‌پول.
 *
 * اصل طراحی: تغییر موجودی‌های دوطرفه باید در یک دستور SQL انجام شود؛
 * هرگز ابتدا از فرستنده کم و بعداً در یک درخواست جداگانه به گیرنده اضافه نکن.
 * Ledger یک ردپای حسابرسی append-only است و منبع موجودی فعلاً جدول users است.
 */
import { all,run,now,randomChars } from './kit.js';
import { econ } from './economy_live.js';
const ledgerId=()=>randomChars('0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ',20);
export async function auditLedger(uid,currency,delta,reason,counterparty=0){
  try{await run('INSERT INTO pool_ledger(id,user_id,currency,delta,reason,counterparty,created_at) VALUES(:id,:uid,:c,:d,:r,:cp,:t)',{id:ledgerId(),uid,c:currency,d:delta,r:String(reason).slice(0,80),cp:Number(counterparty)||0,t:now()});}
  catch{/* Balance operation already committed; audit failure is surfaced by health checks later. */}
}
export async function transferMoney(from,to,amount,reason='player_transfer'){
  const n=Math.trunc(Number(amount)||0),a=Number(from),b=Number(to);
  if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||a<=0||b<=0||a===b||n<=0)return {ok:false,code:'invalid'};
  const rows=await all(`UPDATE users SET money=CASE WHEN id=:a THEN money-:n ELSE money+:n END
    WHERE id IN (:a,:b)
      AND EXISTS(SELECT 1 FROM users WHERE id=:a AND money>=:n)
      AND EXISTS(SELECT 1 FROM users WHERE id=:b)
    RETURNING id,money`,{a,b,n});
  if(rows.length!==2)return {ok:false,code:'insufficient_or_missing'};
  await auditLedger(a,'money',-n,reason,b);await auditLedger(b,'money',n,reason,a);
  return {ok:true,amount:n};
}
export async function moveBank(uid,amount,direction){
  const n=Math.trunc(Number(amount)||0);if(!Number.isSafeInteger(n)||n<=0)return {ok:false,code:'invalid'};
  const i=Number(uid);
  if(direction==='deposit'){
    // سقف سپردهٔ هر نفر (تنظیم مالک؛ ۰ = بدون سقف) داخل همان UPDATE اتمیک بررسی می‌شود
    const cap=Number((await econ()).bank_deposit_cap)||0;
    const rows=await all('UPDATE users SET money=money-:n,bank=bank+:n WHERE id=:i AND money>=:n AND (:cap=0 OR bank+:n<=:cap) RETURNING id',{i,n,cap});
    if(!rows.length)return {ok:false,code:cap?'insufficient_or_cap':'insufficient'};
    await auditLedger(i,'money',-n,'bank_deposit');await auditLedger(i,'bank',n,'bank_deposit');
    return {ok:true,amount:n};
  }
  if(direction!=='withdraw')return {ok:false,code:'invalid'};
  const rows=await all('UPDATE users SET bank=bank-:n,money=money+:n WHERE id=:i AND bank>=:n RETURNING id',{i,n});
  if(!rows.length)return {ok:false,code:'insufficient'};
  await auditLedger(i,'money',n,'bank_withdraw');await auditLedger(i,'bank',-n,'bank_withdraw');
  return {ok:true,amount:n};
}
export async function spendMoney(uid,amount,reason='purchase'){
  const n=Math.trunc(Number(amount)||0);if(!Number.isSafeInteger(n)||n<=0)return false;
  const rows=await all('UPDATE users SET money=money-:n WHERE id=:i AND money>=:n RETURNING id',{i:Number(uid),n});
  if(!rows.length)return false;await auditLedger(Number(uid),'money',-n,reason);return true;
}
export async function creditMoney(uid,amount,reason='reward'){
  const n=Math.trunc(Number(amount)||0);if(!Number.isSafeInteger(n)||n<=0)return false;
  const rows=await all('UPDATE users SET money=money+:n WHERE id=:i RETURNING id',{i:Number(uid),n});
  if(!rows.length)return false;await auditLedger(Number(uid),'money',n,reason);return true;
}

// ── بستهٔ جایزه (پول/الماس/بلیت/صندوق) در یک UPDATE اتمیک + ثبت دفتر برای هر ارز ──
const BUNDLE_COLS={money:'money',diamonds:'diamonds',tickets:'tickets',chests:'common_chests'};
export async function grantBundle(uid,bundle,reason){
  const v={};for(const k of Object.keys(BUNDLE_COLS))v[k]=Math.max(0,Math.min(1e12,Math.trunc(Number(bundle?.[k])||0)));
  if(!Object.values(v).some(Boolean))return {ok:true,empty:true,granted:v};
  const rows=await all('UPDATE users SET money=money+:m,diamonds=diamonds+:d,tickets=tickets+:t,common_chests=common_chests+:c WHERE id=:i RETURNING id',{m:v.money,d:v.diamonds,t:v.tickets,c:v.chests,i:Number(uid)});
  if(!rows.length)return {ok:false,code:'missing'};
  for(const [k,col] of Object.entries(BUNDLE_COLS))if(v[k])await auditLedger(Number(uid),col,v[k],reason);
  return {ok:true,granted:v};
}
// مصرف ارز غیرپول (الماس/بلیت/صندوق) فقط با UPDATE شرطی
export async function spendCurrency(uid,col,amount,reason='purchase'){
  const n=Math.trunc(Number(amount)||0);if(!['diamonds','tickets','common_chests'].includes(col)||!Number.isSafeInteger(n)||n<=0)return false;
  const rows=await all(`UPDATE users SET ${col}=${col}-:n WHERE id=:i AND ${col}>=:n RETURNING id`,{i:Number(uid),n});
  if(!rows.length)return false;await auditLedger(Number(uid),col,-n,reason);return true;
}
