// کاتالوگ ساخت ربات و قیمت قطعی — انتقال منطق kind_catalog/make_quote از factory_minibuild.py v32.
import { remoteEnabled } from '../host_remote.js';
import * as F from '../factory.js';
import { guard, ownerOnly, err, audit } from './guard.js';
import * as W from '../wallet/core.js';
import { BOT_CATALOG } from '../catalog.js';
import { all, get } from '../wallet/sql.js';
import { FACTORY_OWNER_ID } from '../access.js';
async function isExempt(uid){return String(uid)===FACTORY_OWNER_ID||!!(await get('SELECT 1 AS x FROM access_grants WHERE telegramId=:u',{u:String(uid)}));}
async function isAllowed(uid){if(String(uid)===FACTORY_OWNER_ID)return true;if(await get('SELECT 1 AS x FROM banned_users WHERE telegramId=:u',{u:String(uid)}))return false;const s=await get("SELECT value FROM factory_settings WHERE key='public_mode'");return (s?.value??'1')==='1'||isExempt(uid);}

const DESC={
 selfbot:'سلف رسمی تلگرام: کاربر ربات را در تنظیمات به اکانتش وصل می‌کند (بدون شماره و کد). پاسخ خودکار، منشی، ساعت کنار نام و استایل متن. ورود اکانت (اختیاری، فقط سازنده) برای ساعت در نام و بیو. بعد از ساخت، Secretary Mode را در BotFather روشن کن.',
 member13:'ممبرگیری و فروشگاه با سطوح اشتراک.',
 gifthunter:'بازار گیفت تلگرام را می‌خواند و آگهی‌های زیر سقف قیمت تو را در کانالت پست می‌کند. ورود اکانت (API ID، شماره، کد) بعد از ساخت و داخل خود ربات انجام می‌شود.',
 groupmgr:'مدیریت کامل فارسی گروه: قفل‌ها، خوش‌آمد، آنتی‌اسپم و آمار.',
 saghipool:'نسخهٔ هسته: ساقی با درآمد و ارتقا، پاداش روزانه، بانک، انتقال و برترین‌ها. پول فقط داخل بازی است.',
 mediabot:'کتابخانهٔ فیلم، آهنگ و فایل: افزودن با ارسال فایل، جستجو، ژانر، علاقه‌مندی و اعلان.',
 anonbot:'لینک ناشناس، دوست‌یابی، نجوا و سکه.',
 contest:'مسابقه و قرعه‌کشی با شرط عضویت.',
 storebuilder:'بازارچهٔ چندفروشنده: فروشگاه و محصول دیجیتال، شارژ با Stars، امانت تا تحویل، اختلاف و برداشت دستی.',
 gamebot:'بازی سبک گروهی: امتیاز فعالیت، پاداش روزانه، شیرخط، دوئل، مسابقهٔ سریع و هدیهٔ گروهی. امتیاز مجازی است.',
 ultrabot:'دعوت دوستان، جمع‌کردن استارز و درخواست برداشت.',
 reactionbot:'ربات را ادمین کانالت کن تا روی هر پست تازه یک واکنش بزند.',
 uploader:'آپلود فایل و گرفتن لینک؛ جوین اجباری، کپچا و حذف خودکار.',
 talkbot:'ربات گپ‌زن گروه: به اعضا جواب می‌دهد، جوک و داستان و بیو و بازی دارد و گاهی دوستانه تگشان می‌کند. پاسخ‌ها از بانک ثبت‌شده می‌آید.'
};
const ORDER=['selfbot','member13','gifthunter','groupmgr','saghipool','mediabot','anonbot','contest','storebuilder','gamebot','ultrabot','reactionbot','uploader','talkbot'];
const TIER_NAME={normal:'پایه',silver:'نقره‌ای',pro:'حرفه‌ای'};
// خلاصهٔ هر نسخه (هماهنگ با قفل‌های واقعی داخل ربات)
const TIER_INFO={selfbot:{normal:'ساعت نام/بیو، پاسخ خودکار، منشی، روابط، خوشامد؛ سقف پاسخ ۳۰ در ساعت',silver:'همهٔ پایه + جوین اجباری PV، آنالیز گروه، تبچی و فوروارد کانال؛ سقف پاسخ ۲۰۰ در ساعت',pro:'همهٔ امکانات + خرید خودکار گیفت و Premium/Gift در آنالیز؛ پاسخ نامحدود'},
 member13:{normal:'رایگان: کارمزد ۲۰٪ و بسته‌های ثابت؛ بدون ابزار مدیریتی کامل',silver:'پولی: همهٔ ابزار مدیریت (ارسال همگانی، جوین، تنظیمات)، بدون کارمزد',pro:'حرفه‌ای: همه چیز + لول، فروش با استارز، سفارش ری‌اکشن، پاداش گیفت/لول و ورود اکانت'},
 uploader:{normal:'نسخهٔ پایه',pro:'نسخهٔ حرفه‌ای با امکانات کامل'},gamebot:{normal:'نسخهٔ پایه',pro:'نسخهٔ حرفه‌ای با امکانات کامل'}};
const unit=(cur,n)=>cur==='ton'?n/W.NANO:Math.trunc(n);
export async function catalog(uid,kind){
 const build={ton:unit('ton',await W.price('build:'+kind,'ton')),stars:unit('stars',await W.price('build:'+kind,'stars'))};
 const tiers=[],shared=!!(await W.sharedApi());
 for(const t of W.tiersOf(kind)){
  const free=W.FREE_TIER_KINDS.includes(kind)&&t==='normal';
  const options=free?[]:(await W.planOptions(kind,t)).map(o=>({days:o.days,ton:unit('ton',o.ton),stars:unit('stars',o.stars)}));
  const surcharge={ton:unit('ton',await W.tierSurcharge(kind,t,'ton')),stars:unit('stars',await W.tierSurcharge(kind,t,'stars'))};
  tiers.push({id:t,needs_api:W.accountNeed(kind,t)&&!shared,name:F.tierLabel(kind,t),info:(TIER_INFO[kind]||{})[t]||'',free,free_days:free?await W.freeDays(kind):0,surcharge,options});
 }
 const paid=tiers.filter(t=>!t.free);
 const priced=!!(build.ton||build.stars||paid.some(t=>t.options.length||t.surcharge.ton||t.surcharge.stars));
 const base=BOT_CATALOG.find(x=>x.id===kind);
 return {id:kind,name:base?.name||kind,desc:DESC[kind]||base?.description||'',needs_api:W.accountNeed(kind,'normal')&&!shared,needs_login:kind==='gifthunter'&&!(globalThis.__saghiHost?.()||remoteEnabled()),free_tier:W.FREE_TIER_KINDS.includes(kind),priced:priced||W.FREE_TIER_KINDS.includes(kind),build,tiers};
}
export async function quote(uid,kind,tier,days,coupon){
 if(!W.KINDS.includes(kind))throw new Error('این نوع ربات وجود ندارد.');
 if(await isExempt(uid))return {mode:'exempt',tier:'pro',days:0,totals:{}};
 const cat=await catalog(uid,kind),ids=cat.tiers.map(t=>t.id);
 tier=ids.includes(tier)?tier:(ids.includes('normal')?'normal':ids[0]);
 if(W.FREE_TIER_KINDS.includes(kind)&&tier==='normal')return {mode:'free',tier:'normal',days:await W.freeDays(kind),totals:{}};
 if(!cat.priced)return {mode:'free',tier:'normal',days:0,totals:{}};
 const plans=await W.planOptions(kind,tier);
 if(plans.length){days=Number.parseInt(days,10);if(!Number.isInteger(days)||!plans.some(x=>x.days===days))days=plans[0].days;}
 else days=0;
 const q=await W.quote(kind,tier,days);
 const out={mode:'paid',tier,days,totals:{ton:{units:q.ton[0],ok:q.ton[1]},stars:{units:q.stars[0],ok:q.stars[1]}}};
 if(coupon&&W.isWheelCode(W.normCode(coupon))){const off=await W.wheelCouponCheck(coupon,uid),t=out.totals.ton;t.before=t.units;t.units=Math.max(0,t.units-off);out.totals.stars.before=out.totals.stars.units;out.coupon={code:W.normCode(coupon),pct:0,fixed_ton:off/W.NANO};return out;}
 if(coupon){const pct=await W.couponCheck(coupon,uid);for(const cur of W.CURS){out.totals[cur].before=out.totals[cur].units;out.totals[cur].units=W.applyPct(out.totals[cur].units,pct);}out.coupon={code:W.normCode(coupon),pct};}
 return out;
}
export async function kindsGet(ctx){
 const {uid}=await guard(ctx);const kinds=[];
 for(const kind of ORDER)if(W.KINDS.includes(kind))kinds.push(await catalog(uid,kind));
 return {kinds,exempt:await isExempt(uid),allowed:await isAllowed(uid),wallet:(await W.balances(uid))&&{ton:unit('ton',(await W.balances(uid)).ton),stars:(await W.balances(uid)).stars}};
}
export async function quotePost(ctx,_q,b){
 const {uid}=await guard(ctx,true);
 try{return {ok:true,quote:await quote(uid,String(b.kind||''),b.tier,b.days,b.coupon)};}catch(e){err(e.message);}
}
export async function couponsGet(ctx){const {uid}=await guard(ctx);ownerOnly(uid);return {coupons:await W.couponList()};}
export async function couponPost(ctx,_q,b){
 const {uid}=await guard(ctx,true);ownerOnly(uid);
 try{if(b.delete)await W.couponDelete(b.code);else await W.couponSave(b.code,b.pct,b.max_uses||0,b.expires_at||'',b.active!==false);}
 catch(e){err(e.message);}
 await audit(uid,'coupon',null,String(b.code||'').slice(0,30));return {ok:true,coupons:await W.couponList()};
}
