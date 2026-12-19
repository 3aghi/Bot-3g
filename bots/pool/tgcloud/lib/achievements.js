/**
 * دستاوردها — پورت achievements.py ادغام‌شده در missions.py.
 * دستاوردها نمایشی‌اند و جایزهٔ پول/الماس ندارند؛ اقتصاد فقط از مسیرهای مشخص مأموریت پاداش می‌دهد.
 */
import { all,get,esc,panel,btn,kb } from './kit.js';
const CATALOG=[
  ['first_money','💰 اولین پول','اولین بار پول بگیر','money',1],
  ['first_win','🏆 اولین برد','یک بازی چندنفره را ببر','multiplayer_win',1],
  ['dice_25','🎲 استاد تاس','۲۵ بار تاس بازی کن','dice_play',25],
  ['games_50','🎮 بازیکن ثابت','۵۰ بازی را کامل کن','game_finish',50],
  ['diamonds_10','💎 شکارچی الماس','۱۰ الماس جمع کن','diamonds_earned',10],
  ['pet_10','🐾 دوست حیوانات','۱۰ بار با حیوانات تعامل کن','pet_action',10],
  ['trade_10','📈 معامله‌گر','۱۰ معامله انجام بده','trade',10]
];
const count=async(uid,event)=>{
  const r=await get('SELECT v FROM kv WHERE k=:k',{k:`activity:${uid}:${event}`});
  return Math.max(0,Number(r?.v)||0);
};
const claimed=async(uid,id)=>!!(await get('SELECT k FROM kv WHERE k=:k',{k:`achievement:claimed:${uid}:${id}`}));
export async function achievementView(uid,name='بازیکن'){
  const lines=['هر دستاورد فقط یک‌بار ثبت می‌شود. دستاوردها نمایشی‌اند و پاداش ارزی جداگانه ندارند.',''];
  const rows=[];
  for(const [id,title,desc,event,target] of CATALOG){
    const n=Math.min(target,await count(uid,event)),done=await claimed(uid,id);
    lines.push(`${title} — ${desc}`,done?'✅ ثبت شد':`📊 ${n}/${target}`,'');
    if(n>=target&&!done)rows.push([btn(`🏅 ثبت ${title}`,`a:${uid}:claim:${id}`,'success')]);
  }
  rows.push([btn('🏠 منو',`q:${uid}:menu`,'')]);
  return [panel(`🏆 دستاوردهای ${esc(name)}`,lines),kb(...rows)];
}
export async function claimAchievement(uid,id){
  const item=CATALOG.find(x=>x[0]===id);if(!item)return {ok:false,message:'دستاورد نامعتبر است.'};
  if(await count(uid,item[3])<item[4])return {ok:false,message:'هنوز شرط این دستاورد کامل نشده است.'};
  const rows=await all("INSERT INTO kv(k,v,until) VALUES(:k,'1',0) ON CONFLICT(k) DO NOTHING RETURNING k",{k:`achievement:claimed:${uid}:${id}`});
  return rows.length?{ok:true,message:'🏅 دستاورد با موفقیت ثبت شد؛ این نشان فقط یک‌بار قابل ثبت است.'}:{ok:false,message:'این دستاورد قبلاً ثبت شده است.'};
}
