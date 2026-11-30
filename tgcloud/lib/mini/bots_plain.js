// داده‌های واقعی ربات‌های ثبت‌شده برای Mini App؛ عملیات اجرا تا زمان اتصال provisioning صریحاً غیرفعال است.
import { all } from '../wallet/sql.js';
import { BOT_CATALOG } from '../catalog.js';
import { guard, ownerOnly, err } from './guard.js';
import { FACTORY_OWNER_ID } from '../access.js';

const byKind=Object.fromEntries(BOT_CATALOG.map(x=>[x.id,x]));
function view(row,uid){
 let cfg={};try{cfg=JSON.parse(row.configJson||'{}')}catch{}
 const actual=String(row.status||'draft');
 const running=actual==='running';
 const known=['running','stopped','error'].includes(actual);
 const status=known?actual:'error';
 return {id:row.id,kind:row.kind,kind_name:byKind[row.kind]?.name||row.kind,name:row.displayName||byKind[row.kind]?.name||'ربات',
  icon:'🤖',username:row.botUsername||'',status,status_label:running?'در حال اجرا':known?(status==='error'?'دارای خطا':'خاموش'):'نیازمند استقرار مستقل',
  created_at:row.createdAt,expires_at:null,left:'',mine:String(row.ownerTelegramId)===String(uid),owner_id:row.ownerTelegramId,
  tier:cfg.tier||'pro',deployment_status:actual,serverless_ready:!!row.deploymentRef};
}
async function owned(uid){
 if(String(uid)===FACTORY_OWNER_ID)return await all('SELECT * FROM child_bots ORDER BY createdAt DESC LIMIT 500');
 return await all('SELECT * FROM child_bots WHERE ownerTelegramId=:u ORDER BY createdAt DESC LIMIT 200',{u:String(uid)});
}
export async function overview(ctx){
 const {uid}=await guard(ctx);const rows=await owned(uid);
 return {bots:rows.length,running:rows.filter(x=>x.status==='running').length,groups:null,users:null,metrics_available:false};
}
export async function listBots(ctx){
 const {uid}=await guard(ctx);return {bots:(await owned(uid)).map(x=>view(x,uid))};
}
export async function botDetail(ctx,_q,_b,params){
 const {uid}=await guard(ctx);const id=Number(params.bot_id);
 if(!Number.isSafeInteger(id)||id<=0)err('شناسه نامعتبر است.');
 const row=(await owned(uid)).find(x=>Number(x.id)===id);if(!row)err('به این ربات دسترسی نداری.',403);
 const b=view(row,uid);return {...b,stats:{users:null,groups:null,channels:null,members:null,activity:null,items:[],groups_list:[],members_label:'اعضای چت‌ها'},
  plans:[],upgrades:[],free:false,expired:false,income_note:row.deploymentRef?'اتصال آمار اجرای مستقل هنوز پیاده‌سازی نشده است.':'این ربات هنوز به اجرای مستقل متصل نشده؛ وضعیت و آمار زنده قابل گزارش نیست.'};
}
export async function botAction(ctx,_q,_b,params){const {uid}=await guard(ctx,true);const id=Number(params.bot_id);const row=(await owned(uid)).find(x=>Number(x.id)===id);if(!row)err('به این ربات دسترسی نداری.',403);err('کنترل روشن/خاموش/ری‌استارت تا اتصال واقعی به deployment ربات فرزند فعال نمی‌شود؛ موفقیت جعلی گزارش نمی‌کنم.',501);}
export async function botRenew(ctx){await guard(ctx,true);err('تمدید اشتراک ربات فرزند تا انتقال کامل چرخهٔ اشتراک و provisioning فعال نمی‌شود.',501);}
export async function botUpgrade(ctx){await guard(ctx,true);err('ارتقای ربات فرزند تا انتقال کامل چرخهٔ اشتراک و provisioning فعال نمی‌شود.',501);}
