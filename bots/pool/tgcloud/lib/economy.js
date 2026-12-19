/**
 * سرویس مالی پایهٔ ساقی‌پول.
 *
 * اصل طراحی: تغییر موجودی‌های دوطرفه باید در یک دستور SQL انجام شود؛
 * هرگز ابتدا از فرستنده کم و بعداً در یک درخواست جداگانه به گیرنده اضافه نکن.
 * Ledger یک ردپای حسابرسی append-only است و منبع موجودی فعلاً جدول users است.
 */
import { all,run,now,randomChars } from './kit.js';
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
  let sql;
  if(direction==='deposit')sql='UPDATE users SET money=money-:n,bank=bank+:n WHERE id=:i AND money>=:n RETURNING id';
  else if(direction==='withdraw')sql='UPDATE users SET bank=bank-:n,money=money+:n WHERE id=:i AND bank>=:n RETURNING id';
  else return {ok:false,code:'invalid'};
  const rows=await all(sql,{i:Number(uid),n});
  if(!rows.length)return {ok:false,code:'insufficient'};
  await auditLedger(Number(uid),'money',direction==='deposit'?-n:n,`bank_${direction}`);
  await auditLedger(Number(uid),'bank',direction==='deposit'?n:-n,`bank_${direction}`);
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
