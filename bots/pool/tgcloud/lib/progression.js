/**
 * موتور پیشرفت ساقی‌پول — پورت افزایشی از core.py / retention.py نسخه Python.
 *
 * مسئولیت‌ها:
 * - منحنی XP و سطح ۱ تا ۱۰۰ (همان فرمول LEVEL_XP در Python)
 * - ثبت فعالیت و XP به شکل اتمیک در یک UPDATE
 * - قفل قابلیت‌ها با سطح و وابستگی‌ها (feature_gate در Python)
 * - نمایش پیشرفت و نزدیک‌ترین بازشدن‌ها
 *
 * نکته مهاجرت: این ماژول فقط ستون‌های جدید users را می‌خواند/می‌نویسد؛
 * هیچ موجودی پول، بانک یا کیف پولی را تغییر نمی‌دهد.
 */
import { all, get, now, tehranDay, esc, panel, btn, kb } from './kit.js';
import { progressMissions } from './missions.js';
import { recordClanEvent } from './clans.js';
import { bumpWorld } from './league_core.js';

import { LEVEL_XP } from './progression_rules.js';
export { LEVEL_XP };


export const FEATURE_REGISTRY = Object.freeze({
  life:{level:1,requires:[]}, saqi:{level:1,requires:[]}, daily:{level:1,requires:['life']},
  luck:{level:1,requires:['life']}, city:{level:1,requires:[]}, pet:{level:1,requires:['city']},
  games:{level:2,requires:[]}, minigame:{level:2,requires:['games']},
  daily_missions:{level:2,requires:['life']}, saqi_upgrade:{level:2,requires:['saqi']},
  bank:{level:3,requires:['city']}, friends:{level:3,requires:['city']}, shop:{level:3,requires:['city']},
  collection:{level:4,requires:['life']}, mystery:{level:4,requires:['life']},
  trade:{level:5,requires:['shop']}, tickets:{level:5,requires:['life']}, global_event:{level:5,requires:['life']},
  league:{level:6,requires:['games']}, advanced_pet:{level:7,requires:['pet']},
  crime:{level:8,requires:['life']}, club:{level:8,requires:['city']},
  factory:{level:10,requires:['city']}, union:{level:12,requires:['friends']},
  city_vote:{level:12,requires:['city']}, empire:{level:15,requires:['city']},
  advanced_economy:{level:18,requires:['trade','factory']}
});
export const FEATURE_LABELS = Object.freeze({
  life:'👤 زندگی من',saqi:'🥃 ساقی',daily:'📅 ورود روزانه',luck:'🎰 شانس روزانه',
  games:'🎮 بازی‌ها',minigame:'⚡ مینی‌گیم',daily_missions:'🎯 مأموریت روزانه',
  saqi_upgrade:'⬆️ ارتقای ساقی',bank:'🏦 بانک',friends:'🤝 رفیق / تیم',
  city:'🏙️ شهر من',shop:'🏪 مغازه',collection:'🃏 کلکسیون',pet:'🐾 حیوانات',
  mystery:'📦 صندوق مرموز',tickets:'🎟️ بلیت',global_event:'🌎 رویداد سراسری',
  league:'🏅 لیگ',advanced_pet:'🐾 پت پیشرفته',crime:'🕶️ سیستم خلاف',
  club:'🥂 کلاب',factory:'🏭 کارخانه',union:'🤝 اتحادیه',
  city_vote:'🗳️ شورای شهر',empire:'👑 امپراتوری',advanced_economy:'📈 اقتصاد پیشرفته',
  trade:'🔄 تجارت'
});
const MAX_LEVEL=100;
export const xpForLevel = level => LEVEL_XP[Math.max(1,Math.min(MAX_LEVEL,Math.trunc(Number(level)||1)))-1];
export function levelForXp(xp) {
  const n=Math.max(0,Math.trunc(Number(xp)||0)); let level=1;
  for(let i=2;i<=MAX_LEVEL;i++){if(n<xpForLevel(i))break;level=i;}
  return level;
}
export function featureGate(levelOrUser,key) {
  const user=typeof levelOrUser==='object'&&levelOrUser?levelOrUser:{level:Number(levelOrUser)||1};
  const row=FEATURE_REGISTRY[key];
  if(!row)return {ok:false,kind:'unknown',message:'این قابلیت هنوز در فهرست امکانات ثبت نشده است.'};
  const level=Math.max(1,Number(user.level)||1);
  if(level<row.level)return {ok:false,kind:'level',required:row.level,message:`این قابلیت در سطح ${row.level} باز می‌شود. سطح فعلی تو ${level} است.`};
  for(const dep of row.requires){const d=FEATURE_REGISTRY[dep];if(d&&level<d.level)return {ok:false,kind:'dependency',required:d.level,message:`ابتدا ${FEATURE_LABELS[dep]||dep} را باز کن (سطح ${d.level}).`};}
  return {ok:true,kind:'unlocked',message:''};
}
export function unlockedFeatures(user){return Object.keys(FEATURE_REGISTRY).filter(k=>featureGate(user,k).ok);}
export function nextUnlocks(user,limit=5){
  const level=Math.max(1,Number(user.level)||1);
  return Object.entries(FEATURE_REGISTRY).filter(([,v])=>v.level>level)
    .map(([key,v])=>({key,label:FEATURE_LABELS[key]||key,level:v.level,requires:v.requires}))
    .sort((a,b)=>a.level-b.level||a.label.localeCompare(b.label)).slice(0,Math.max(1,limit));
}

/**
 * ثبت یک فعالیت و XP. تمام شمارنده‌ها و XP/level در یک دستور UPDATE تغییر می‌کنند
 * تا درخواست‌های هم‌زمان نتوانند XP یکدیگر را overwrite کنند.
 */
export async function recordActivity(uid,event,amount=1,xp=0){
  const n=Math.max(0,Math.min(100000,Math.trunc(Number(amount)||0)));
  const gain=Math.max(0,Math.min(1000000,Math.trunc(Number(xp)||0)));
  const today=String(tehranDay());
  // یک متغیر :x برای کل جدول سطح‌ها (workerd حداکثر ۱۰۰ متغیر در هر دستور؛ نسخهٔ CASE برای هر سطح یک :x می‌خواست)
  const tbl='VALUES '+LEVEL_XP.slice(1).map((v,i)=>`(${i+2},${v})`).join(',');
  const sql=`UPDATE users SET
    xp=xp+:x,
    level=MAX(level,COALESCE((SELECT MAX(column1) FROM (${tbl}) WHERE column2<=xp+:x),level)),
    activity_total=activity_total+:n,
    activity_today=CASE WHEN activity_date=:d THEN activity_today+:n ELSE :n END,
    activity_date=:d
    WHERE id=:i RETURNING id,xp,level,activity_total,activity_today`;
  const rows=await all(sql,{x:gain,n,d:today,i:uid});
  if(!rows.length)return null;
  // Event names are stored as counters to support mission progress and analytics.
  const tracked=[event,...(['daily_login','work','saqi_collect','farm_sell','factory_collect','home_chore'].includes(event)?['money']:[]),...(event==='social'?['girlfriend']:[])];
  for(const name of new Set(tracked)){
    const key=`activity:${uid}:${String(name).replace(/[^a-zA-Z0-9_.-]/g,'_').slice(0,60)}`;
    await all('INSERT INTO kv(k,v,until) VALUES(:k,:v,0) ON CONFLICT(k) DO UPDATE SET v=CAST(CAST(kv.v AS INTEGER)+:n AS TEXT),until=0',{k:key,v:String(n),n});
  }
  await progressMissions(uid,event,n);
  if(n>0)await bumpWorld(uid,n);
  if(gain>0) await progressMissions(uid,'xp',gain);
  return rows[0];
}
export async function progressView(uid,name='بازیکن'){
  const u=await get('SELECT xp,level,activity_total,activity_today,activity_date FROM users WHERE id=:i',{i:uid});
  if(!u)return [panel('⭐ پیشرفت', ['هنوز پروفایلی ساخته نشده است.']),kb([btn('🏠 منو',`q:${uid}:menu`,'')])];
  const level=Math.max(1,Number(u.level)||1),xp=Math.max(0,Number(u.xp)||0),cur=xp-xpForLevel(level),need=level>=100?0:xpForLevel(level+1)-xpForLevel(level);
  const pct=level>=100?100:Math.max(0,Math.min(100,Math.floor(cur/Math.max(1,need)*100)));
  const bar='🟩'.repeat(Math.round(pct/10))+'⬜'.repeat(10-Math.round(pct/10));
  const next=nextUnlocks({level},5).map(x=>`🔒 ${x.label} — سطح ${x.level}`);
  const unlocked=unlockedFeatures({level}).map(k=>FEATURE_LABELS[k]||k);
  return [panel(`⭐ پیشرفت ${esc(name)}`,[
    `🏅 سطح: <b>${level}/100</b>`,
    `✨ XP: <b>${xp.toLocaleString('en-US')}</b> · تا سطح بعد: <b>${level>=100?'حداکثر':Math.max(0,xpForLevel(level+1)-xp).toLocaleString('en-US')}</b>`,
    bar+` ${pct}%`,
    `📊 فعالیت کل: ${Number(u.activity_total)||0}`,
    `📅 فعالیت امروز: ${u.activity_date===String(tehranDay())?Number(u.activity_today)||0:0}`,
    '', '🔓 امکانات بازشده:',unlocked.join('، ')||'—',
    '', '🎯 بازشدنی‌های بعدی:',...next
  ]),kb([btn('🏠 منو',`q:${uid}:menu`,'')])];
}
