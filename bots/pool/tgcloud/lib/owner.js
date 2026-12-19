/**
 * پنل مالک و مدیریت دسترسی — نسخهٔ افزایشی برای بازی JS.
 * عملیات مخرب (پاک‌سازی، ویرایش موجودی کاربران، reset) عمداً ارائه نمی‌شود.
 * مالک می‌تواند آمار، ledger، تنظیم نرخ سود بانک، توقف موقت اقتصاد و مدیران را ببیند/مدیریت کند.
 */
import { all,get,run,ownerId,esc,panel,btn,kb } from './kit.js';
import { mainRows, GUIDE_LINES, action as extAction } from './owner_ext.js';
const setting=async key=>{const r=await get('SELECT value FROM settings WHERE key=:k',{k:`pool_owner:${key}`});return r?.value??null;};
const put=async(key,value)=>run('INSERT INTO settings(key,value) VALUES(:k,:v) ON CONFLICT(key) DO UPDATE SET value=:v',{k:`pool_owner:${key}`,v:String(value)});
export const getBankRate=async()=>{const raw=await setting('bank_rate');if(raw===null)return .005;const n=Number(raw);return Number.isFinite(n)?Math.max(0,Math.min(.05,n)):.005;};
export const isEconomyFrozen=async()=>String(await setting('economy_frozen')||'0')==='1';
export async function admins(){try{const x=JSON.parse(await setting('admins')||'[]');return Array.isArray(x)?x.map(Number).filter(Number.isSafeInteger):[];}catch{return [];}}
export async function isAdmin(uid){return Number(uid)===Number(ownerId())||(await admins()).includes(Number(uid));}
export async function ownerView(uid,section='main'){
 if(!(await isAdmin(uid)))return [panel('🔒 دسترسی غیرمجاز',['این پنل فقط برای مالک یا مدیر ثبت‌شده است.']),kb([])];
 const root=Number(uid)===Number(ownerId()),rate=await getBankRate(),frozen=await isEconomyFrozen();
 if(section==='stats'){
  const r=await get('SELECT COUNT(*) users,COALESCE(SUM(money),0) money,COALESCE(SUM(bank),0) bank,COALESCE(SUM(diamonds),0) diamonds FROM users');
  return [panel('📊 آمار اقتصاد',[`👥 کاربران: ${Number(r?.users)||0}`,`💰 پول نقد: ${Number(r?.money)||0}`,`🏦 بانک: ${Number(r?.bank)||0}`,`💎 الماس: ${Number(r?.diamonds)||0}`,`📈 نرخ سود روزانه: ${(rate*100).toFixed(2)}٪`,`⛔ اقتصاد: ${frozen?'متوقف':'فعال'}`]),kb([btn('↩️ پنل',`o:${uid}:main`,'')])];
 }
 if(section==='ledger'){
  const rows=await all('SELECT user_id,currency,delta,reason,counterparty,created_at FROM pool_ledger ORDER BY created_at DESC LIMIT 12');
  const lines=rows.length?rows.map(x=>`• ${x.currency} ${Number(x.delta)>0?'+':''}${x.delta} · کاربر ${x.user_id} · ${esc(x.reason)} · ${x.created_at}`):['هنوز رکوردی ثبت نشده است.'];
  return [panel('🧾 دفتر حسابرسی',lines),kb([btn('↩️ پنل',`o:${uid}:main`,'')])];
 }
 if(section==='admins'){
  const list=await admins();
  return [panel('🛡 مدیران',[`مالک اصلی: ${ownerId()}`,...(list.length?list.map(x=>`• ${x}`):['مدیر اضافه‌ای ثبت نشده است.']),'برای افزودن: ادمین + شناسه','برای حذف: ادمین - شناسه','فقط مالک اصلی می‌تواند مدیر اضافه یا حذف کند.']),kb([btn('↩️ پنل',`o:${uid}:main`,'')])];
 }
 if(section==='settings'){
  return [panel('⚙️ تنظیمات اقتصاد',[`نرخ سود بانک: ${(rate*100).toFixed(2)}٪ در روز`,`وضعیت اقتصاد: ${frozen?'متوقف':'فعال'}`,'تغییر نرخ در گام‌های ۰٫۱ درصد انجام می‌شود.','توقف اقتصاد فقط عملیات اقتصادی بازیکنان را محدود می‌کند؛ مشاهده راهنما و پروفایل باقی می‌ماند.']),kb([btn('➕ نرخ +۰٫۱٪',`o:${uid}:rate_up`,'primary'),btn('➖ نرخ -۰٫۱٪',`o:${uid}:rate_down`,'primary')],[btn(frozen?'▶️ فعال‌سازی اقتصاد':'⏸ توقف اقتصاد',`o:${uid}:freeze`,frozen?'success':'danger')],[btn('↩️ پنل',`o:${uid}:main`,'')])];
 }
 return [panel('👑 مرکز کنترل ساقی‌پول',[
  `شناسه مالک: <code>${ownerId()}</code>`,
  `دسترسی فعلی: ${root?'مالک اصلی':'مدیر'}`,
  `وضعیت اقتصاد: ${frozen?'⛔ متوقف':'🟢 فعال'}`,
  `نرخ سود بانک: ${(rate*100).toFixed(2)}٪ روزانه`,
  'همهٔ تغییرات مالی در دفتر حسابرسی ثبت می‌شود.','',
  '📊 <b>آمار اقتصاد</b> — کل کاربران و پول','🧾 <b>دفتر حسابرسی</b> — آخرین حرکت‌های مالی','⚙️ <b>تنظیمات اقتصاد</b> — نرخ سود بانک و توقف اقتصاد','🛡 <b>مدیران</b> — فهرست مدیران',
  ...GUIDE_LINES
 ]),kb([btn('📊 آمار اقتصاد',`o:${uid}:stats`,'primary'),btn('🧾 دفتر حسابرسی',`o:${uid}:ledger`,'primary')],[btn('⚙️ تنظیمات اقتصاد',`o:${uid}:settings`,'primary'),btn('🛡 مدیران',`o:${uid}:admins`,'primary')],...mainRows(uid))];
}
export async function ownerCommand(uid,text){
 if(Number(uid)!==Number(ownerId()))return {handled:true,message:'فقط مالک اصلی می‌تواند مدیران را مدیریت کند.'};
 const m=String(text||'').trim().match(/^ادمین\s*([+-])\s*(\d{4,20})$/);
 if(!m)return {handled:false};
 const id=Number(m[2]);if(!Number.isSafeInteger(id)||id===Number(ownerId()))return {handled:true,message:'شناسه مدیر نامعتبر است.'};
 const list=await admins();
 if(m[1]==='+'){if(list.includes(id))return {handled:true,message:'این شناسه از قبل مدیر است.'};list.push(id);}
 else{if(!list.includes(id))return {handled:true,message:'این شناسه در فهرست مدیران نیست.'};}
 const next=m[1]==='+'?list:list.filter(x=>x!==id);await put('admins',JSON.stringify(next));
 return {handled:true,message:m[1]==='+'?`🛡 مدیر ${id} اضافه شد.`:`مدیر ${id} حذف شد.`};
}
export async function ownerCallback(q){
 const [kind,owner,action]=String(q.data||'').split(':');if(kind!=='o')return {handled:false};
 if(Number(owner)!==q.from.id||!(await isAdmin(q.from.id)))return {handled:true,message:'دسترسی این پنل برای تو فعال نیست.',alert:true};
 if(action==='freeze'){await put('economy_frozen',String((await isEconomyFrozen())?'0':'1'));const [t,k]=await ownerView(q.from.id,'settings');return {handled:true,message:'وضعیت اقتصاد تغییر کرد.',text:t,keyboard:k};}
 if(action==='rate_up'||action==='rate_down'){const next=Math.max(0,Math.min(.05,Math.round((await getBankRate()+(action==='rate_up'?.001:-.001))*1000)/1000));await put('bank_rate',next);const [t,k]=await ownerView(q.from.id,'settings');return {handled:true,message:`نرخ سود روزانه به ${(next*100).toFixed(2)}٪ تغییر کرد.`,text:t,keyboard:k};}
 if(!['main','stats','ledger','admins','settings'].includes(action)){const r=await extAction(q,String(q.data||'').split(':'));if(r.handled)return r;}
 const [t,k]=await ownerView(q.from.id,action);return {handled:true,text:t,keyboard:k};
}
