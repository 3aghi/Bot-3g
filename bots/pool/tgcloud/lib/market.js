/**
 * بازار امن الماس بازیکن‌به‌بازیکن.
 * الماس فروشنده هنگام ثبت پیشنهاد escrow می‌شود؛ خرید/پرداخت/تحویل و لغو/بازپرداخت
 * با SQLite triggers در همان تراکنش تغییر وضعیت offer انجام می‌شود.
 * هر پیشنهاد فقط یک‌بار قابل تسویه است؛ قیمت، تعداد و مالکیت در DB بررسی می‌شود.
 */
import { all,run,now,esc,panel,btn,kb,randomChars } from './kit.js';
let ready=false;
async function ensureMarket(){
 if(ready)return;
 await run(`CREATE TRIGGER IF NOT EXISTS pool_market_reserve BEFORE INSERT ON pool_market_offers
 WHEN NEW.status='open'
 BEGIN
  SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM users WHERE id=NEW.seller_id) OR COALESCE((SELECT diamonds FROM users WHERE id=NEW.seller_id),0)<NEW.quantity THEN RAISE(ABORT,'market_insufficient_diamonds') END;
  UPDATE users SET diamonds=diamonds-NEW.quantity WHERE id=NEW.seller_id;
  INSERT INTO pool_ledger(id,user_id,currency,delta,reason,counterparty,created_at) VALUES(lower(hex(randomblob(10))),NEW.seller_id,'diamonds',-NEW.quantity,'market_escrow',0,CAST(strftime('%s','now') AS INTEGER));
 END;`);
 await run(`CREATE TRIGGER IF NOT EXISTS pool_market_settle BEFORE UPDATE OF status ON pool_market_offers
 WHEN OLD.status='open' AND NEW.status='sold'
 BEGIN
  SELECT CASE WHEN NEW.buyer_id IS NULL OR NEW.buyer_id=OLD.seller_id THEN RAISE(ABORT,'market_invalid_buyer') END;
  SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM users WHERE id=NEW.buyer_id) OR COALESCE((SELECT money FROM users WHERE id=NEW.buyer_id),0)<OLD.price THEN RAISE(ABORT,'market_insufficient_money') END;
  UPDATE users SET money=money-OLD.price,diamonds=diamonds+OLD.quantity WHERE id=NEW.buyer_id;
  UPDATE users SET money=money+OLD.price WHERE id=OLD.seller_id;
  INSERT INTO pool_ledger(id,user_id,currency,delta,reason,counterparty,created_at) VALUES(lower(hex(randomblob(10))),NEW.buyer_id,'money',-OLD.price,'market_buy',OLD.seller_id,CAST(strftime('%s','now') AS INTEGER));
  INSERT INTO pool_ledger(id,user_id,currency,delta,reason,counterparty,created_at) VALUES(lower(hex(randomblob(10))),NEW.buyer_id,'diamonds',OLD.quantity,'market_buy',OLD.seller_id,CAST(strftime('%s','now') AS INTEGER));
  INSERT INTO pool_ledger(id,user_id,currency,delta,reason,counterparty,created_at) VALUES(lower(hex(randomblob(10))),OLD.seller_id,'money',OLD.price,'market_sell',NEW.buyer_id,CAST(strftime('%s','now') AS INTEGER));
 END;`);
 await run(`CREATE TRIGGER IF NOT EXISTS pool_market_refund BEFORE UPDATE OF status ON pool_market_offers
 WHEN OLD.status='open' AND NEW.status IN ('cancelled','expired')
 BEGIN
  UPDATE users SET diamonds=diamonds+OLD.quantity WHERE id=OLD.seller_id;
  INSERT INTO pool_ledger(id,user_id,currency,delta,reason,counterparty,created_at) VALUES(lower(hex(randomblob(10))),OLD.seller_id,'diamonds',OLD.quantity,'market_refund',0,CAST(strftime('%s','now') AS INTEGER));
 END;`);
 ready=true;
}
async function expire(){
 await ensureMarket();
 await all("UPDATE pool_market_offers SET status='expired' WHERE status='open' AND expires_at<=:t",{t:now()});
}
export async function createDiamondOffer(uid,quantity,price){
 await ensureMarket();
 const q=Math.trunc(Number(quantity)||0),p=Math.trunc(Number(price)||0);
 if(q<1||q>100000||p<1||p>100000000)return {ok:false,message:'تعداد الماس یا قیمت نامعتبر است.'};
 const id=randomChars('ABCDEFGHJKLMNPQRSTUVWXYZ23456789',8),t=now();
 try{
  const rows=await all("INSERT INTO pool_market_offers(id,seller_id,quantity,price,status,buyer_id,created_at,expires_at) VALUES(:id,:s,:q,:p,'open',NULL,:t,:e) RETURNING id",{id,s:Number(uid),q,p,t,e:t+86400});
  return rows.length?{ok:true,id,message:`💎 پیشنهاد فروش ${q} الماس با قیمت کل ${p} پول ثبت شد. کد: <code>${id}</code> · اعتبار ۲۴ ساعت.`}:{ok:false,message:'ثبت پیشنهاد انجام نشد.'};
 }catch(e){return {ok:false,message:String(e).includes('market_insufficient_diamonds')?'الماس کافی نداری؛ الماس‌ها هنگام ثبت پیشنهاد در امانت بازار قفل می‌شوند.':'ثبت پیشنهاد ناموفق بود؛ موجودی یا وضعیت بازار را بررسی کن.'};}
}
export async function buyDiamondOffer(uid,id){
 await ensureMarket();await expire();
 try{
  const rows=await all("UPDATE pool_market_offers SET status='sold',buyer_id=:b WHERE id=:id AND status='open' AND expires_at>:t AND seller_id<>:b RETURNING id",{b:Number(uid),id:String(id).toUpperCase(),t:now()});
  return rows.length?{ok:true,message:'✅ خرید موفق شد؛ الماس‌ها تحویل و پول به فروشنده پرداخت شد.'}:{ok:false,message:'پیشنهاد دیگر فعال نیست، متعلق به خودت است یا خرید انجام نشد.'};
 }catch(e){return {ok:false,message:String(e).includes('market_insufficient_money')?'پول کافی برای خرید این پیشنهاد نداری.':'تسویه بازار انجام نشد؛ پیشنهاد همچنان در امانت باقی می‌ماند.'};}
}
export async function cancelDiamondOffer(uid,id){
 await ensureMarket();
 const rows=await all("UPDATE pool_market_offers SET status='cancelled' WHERE id=:id AND seller_id=:s AND status='open' RETURNING id",{id:String(id).toUpperCase(),s:Number(uid)});
 return rows.length?{ok:true,message:'پیشنهاد لغو شد و الماس‌های امانت‌گذاشته‌شده به کیف پول برگشت.'}:{ok:false,message:'پیشنهاد باز متعلق به تو پیدا نشد.'};
}
export async function marketView(uid){
 await expire();
 const rows=await all("SELECT o.id,o.seller_id,o.quantity,o.price,o.expires_at,u.name seller_name FROM pool_market_offers o LEFT JOIN users u ON u.id=o.seller_id WHERE o.status='open' ORDER BY o.created_at ASC LIMIT 20");
 const lines=rows.length?rows.map((x,i)=>`${i+1}. <b>${esc(x.seller_name||x.seller_id)}</b> · 💎 ${x.quantity} الماس · 💰 ${x.price} پول · کد <code>${x.id}</code>`):['فعلاً پیشنهاد بازی وجود ندارد.'];
 const buttons=[];
 for(const x of rows)buttons.push([Number(x.seller_id)===Number(uid)?btn(`لغو پیشنهاد ${x.id}`,`mk:${uid}:cancel:${x.id}`,'danger'):btn(`خرید ${x.quantity} الماس · ${x.price} پول`,`mk:${uid}:buy:${x.id}`,'success')]);
 buttons.push([btn('↻ تازه‌سازی',`mk:${uid}:view`,'primary'),btn('🏠 منو',`q:${uid}:menu`,'')]);
 return [panel('💎 بازار امن الماس',[
  'الماس فروشنده هنگام ثبت پیشنهاد در امانت قفل می‌شود.',
  'هنگام خرید، پول خریدار و الماس فروشنده در یک تراکنش SQLite جابه‌جا می‌شوند.',
  'برای فروش: بازار فروش تعداد قیمت‌کل',
  'پیشنهادها پس از ۲۴ ساعت منقضی و الماس‌ها خودکار بازگردانده می‌شوند.',
  '',...lines
 ]),kb(...buttons)];
}
export async function marketCommand(uid,text){
 const v=String(text||'').trim();
 if(v==='بازار'){const [t,k]=await marketView(uid);return {handled:true,text:t,keyboard:k};}
 const sell=v.match(/^بازار فروش\s+(\d+)\s+(\d+)$/);if(sell){const r=await createDiamondOffer(uid,sell[1],sell[2]);return {handled:true,message:r.message};}
 const cancel=v.match(/^بازار لغو\s+([A-Z2-9]{8})$/i);if(cancel){const r=await cancelDiamondOffer(uid,cancel[1]);return {handled:true,message:r.message};}
 const buy=v.match(/^بازار خرید\s+([A-Z2-9]{8})$/i);if(buy){const r=await buyDiamondOffer(uid,buy[1]);return {handled:true,message:r.message};}
 return {handled:false};
}
export async function marketCallback(q){
 const [kind,owner,action,id]=String(q.data||'').split(':');if(kind!=='mk')return {handled:false};
 if(Number(owner)!==q.from.id)return {handled:true,message:'این بازار برای تو نیست.',alert:true};
 const r=action==='buy'?await buyDiamondOffer(q.from.id,id):action==='cancel'?await cancelDiamondOffer(q.from.id,id):{ok:true};
 const [text,keyboard]=await marketView(q.from.id);
 return {handled:true,message:r.message||'',alert:!r.ok,text,keyboard};
}
