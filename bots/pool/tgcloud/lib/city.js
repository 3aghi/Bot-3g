/**
 * شهر من — هاب جهان بازی. ساختمان‌ها و امکانات قفل‌شده بر اساس سطح نمایش داده می‌شوند.
 * این مرحله کارخانه را کامل وصل می‌کند؛ کافه/کلاب/املاک/مارکت در ماژول‌های بعدی.
 */
import { timersById } from './timers.js';
import { get,esc,panel,btn,kb } from './kit.js';
import { factoryView } from './factory.js';
import { recordActivity } from './progression.js';
const FEATURES=[['🏘 املاک','املاک',2],['☕ کافه','کافه',2],['🏦 بانک','بانک',3],['🛒 مارکت','مارکت',4],['📈 ترید','ترید',5],['🐾 حیوانات','حیوانات',6],['💞 روابط','روابط',7],['🥂 کلاب','کلاب',8],['🏭 کارخانه','کارخانه',10],['🌍 جهان','جهان',10],['👑 امپراتوری','امپراتوری',15]];
export async function cityView(uid,name='بازیکن'){
 const u=await get('SELECT level,factory_level,factory_unclaimed FROM users WHERE id=:i',{i:uid});
 if(!u)return [panel('🏙️ شهر من',['پروفایل پیدا نشد.']),kb([btn('🏠 منو',`q:${uid}:menu`,'')])];
 try{await recordActivity(uid,'city_open',1,0);}catch{}
 const level=Number(u.level)||1,lines=[`⭐ سطح بازیکن: <b>${level}</b>`,`🏭 سطح کارخانه: ${Number(u.factory_level)||0} · درآمد آماده: ${Number(u.factory_unclaimed)||0} پول`,'','🧭 امکانات شهر بر اساس سطح باز می‌شوند:'];
 const rows=[];
 for(let i=0;i<FEATURES.length;i+=2){
  const pair=FEATURES.slice(i,i+2).map(([label,key,req])=>btn(level>=req?label:`🔒 ${key} · Lv.${req}`,key==='کارخانه'&&level>=req?`fc:${uid}:view`:`q:${uid}:city`,level>=req?'primary':''));
  rows.push(pair);
 }
 rows.push([btn('🏠 منو',`q:${uid}:menu`,'')]);
 const tl=await timersById(uid);
 return [panel(`🏙️ شهر ${esc(name)}`,[...lines,'','<b>⏱ تایمرها</b>',...tl,'',...FEATURES.map(([label,key,req])=>level>=req?`✅ ${label}`:`🔒 ${key}: سطح ${req}`)]),kb(...rows)];
}
