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
import {
  LEVEL_XP, MAX_LEVEL, FEATURE_REGISTRY, FEATURE_LABELS, featureGate, unlockedFeatures, nextUnlocks, levelForXpOn, scaledLevelXp, levelRewardFor, LEVEL_MILESTONES
} from './progression_rules.js';
import { econ, takeXp, refundXp, xpToday } from './economy_live.js';
import { ensureLevelMarker, settleLevelRewards, registerProgressView } from './level_rewards.js';

// قواعد (منحنی، قفل‌ها، پاداش) در progression_rules.js هستند؛ این‌جا برای سازگاری با import قبلی دوباره export می‌شوند.
export { LEVEL_XP, FEATURE_REGISTRY, FEATURE_LABELS, featureGate, unlockedFeatures, nextUnlocks };
export { settleLevelRewards, levelUpNotice, sendLevelUpNotice, setLevelUpNotifier } from './level_rewards.js';
void recordClanEvent;

const bar=pct=>'🟩'.repeat(Math.round(pct/10))+'⬜'.repeat(10-Math.round(pct/10));
export const xpForLevel = level => LEVEL_XP[Math.max(1,Math.min(MAX_LEVEL,Math.trunc(Number(level)||1)))-1];
export const levelForXp = xp => levelForXpOn(xp,LEVEL_XP);

/**
 * ثبت یک فعالیت و XP. تمام شمارنده‌ها و XP/level در یک دستور UPDATE تغییر می‌کنند
 * تا درخواست‌های هم‌زمان نتوانند XP یکدیگر را overwrite کنند.
 *
 * ضدفارمینگ: XP خام از takeXp می‌گذرد (ضریب مالک + سقف روزانهٔ هر منبع + سقف کل روز، اتمیک) و فقط مقدار مجاز اضافه می‌شود.
 * opts.token: شناسهٔ یکتای رویداد (مثلاً gameId) ⇒ ثبت تکراری همان رویداد هیچ اثری ندارد (مثل record_event در Python).
 * opts.uncapped: برای جایزهٔ مدیریتی؛ سقف و ضریب را رد می‌کند.
 * خروجی: ردیف تازه + { xp_granted, xp_capped, levelUp } که levelUp وقتی جایزهٔ ارتقا همین الان پرداخت شده پر است
 * (برای ارسال پیام: sendLevelUpNotice(uid, row.levelUp) یا setLevelUpNotifier).
 */
export async function recordActivity(uid,event,amount=1,xp=0,opts={}){
  const n=Math.max(0,Math.min(100000,Math.trunc(Number(amount)||0)));
  const raw=Math.max(0,Math.min(1000000,Math.trunc(Number(xp)||0)));
  const today=String(tehranDay());
  event=String(event||'unknown').replace(/[^a-zA-Z0-9_.-]/g,'_').slice(0,60)||'unknown';
  let tokenKey=null;
  if(opts&&opts.token!=null){
    tokenKey=`xpt:${uid}:${event}:${String(opts.token).replace(/[^a-zA-Z0-9_.:-]/g,'_').slice(0,80)}`;
    const fresh=await all("INSERT INTO kv(k,v,until) VALUES(:k,'1',:u) ON CONFLICT(k) DO NOTHING RETURNING k",{k:tokenKey,u:now()+14*86400});
    if(!fresh.length)return {id:uid,duplicate:true,xp_granted:0,levelUp:null};
  }
  const cfg=await econ();
  const gain=raw>0?(opts&&opts.uncapped?raw:await takeXp(uid,event,raw,cfg)):0;
  const curve=scaledLevelXp(cfg.level_xp_scale);
  if(gain>0)await ensureLevelMarker(uid); // نشانهٔ «سطح پرداخت‌شده» پیش از افزودن XP ثبت شود
  // یک متغیر :x برای کل جدول سطح‌ها (workerd حداکثر ۱۰۰ متغیر در هر دستور؛ نسخهٔ CASE برای هر سطح یک :x می‌خواست)
  const tbl='VALUES '+curve.slice(1).map((v,i)=>`(${i+2},${v})`).join(',');
  const sql=`UPDATE users SET
    xp=xp+:x,
    level=MAX(level,COALESCE((SELECT MAX(column1) FROM (${tbl}) WHERE column2<=xp+:x),level)),
    activity_total=activity_total+:n,
    activity_today=CASE WHEN activity_date=:d THEN activity_today+:n ELSE :n END,
    activity_date=:d
    WHERE id=:i RETURNING id,xp,level,activity_total,activity_today`;
  const rows=await all(sql,{x:gain,n,d:today,i:uid});
  if(!rows.length){
    if(gain>0&&!(opts&&opts.uncapped))await refundXp(uid,event,gain,cfg);
    if(tokenKey)await all('DELETE FROM kv WHERE k=:k RETURNING k',{k:tokenKey});
    return null;
  }
  // Event names are stored as counters to support mission progress and analytics.
  const tracked=[event,...(['daily_login','work','saqi_collect','farm_sell','factory_collect','home_chore'].includes(event)?['money']:[]),...(event==='social'?['girlfriend']:[])];
  for(const name of new Set(tracked)){
    const key=`activity:${uid}:${String(name).replace(/[^a-zA-Z0-9_.-]/g,'_').slice(0,60)}`;
    await all('INSERT INTO kv(k,v,until) VALUES(:k,:v,0) ON CONFLICT(k) DO UPDATE SET v=CAST(CAST(kv.v AS INTEGER)+:n AS TEXT),until=0',{k:key,v:String(n),n});
  }
  await progressMissions(uid,event,n);
  if(n>0)await bumpWorld(uid,n);
  if(gain>0) await progressMissions(uid,'xp',gain);
  const levelUp=gain>0?await settleLevelRewards(uid,{level:rows[0].level}):null;
  return {...rows[0],xp_granted:gain,xp_capped:raw>0&&gain<raw,levelUp};
}
export async function progressView(uid,name='بازیکن'){
  const u=await get('SELECT xp,level,activity_total,activity_today,activity_date FROM users WHERE id=:i',{i:uid});
  if(!u)return [panel('⭐ پیشرفت', ['هنوز پروفایلی ساخته نشده است.']),kb([btn('🏠 منو',`q:${uid}:menu`,'')])];
  const cfg=await econ(),curve=scaledLevelXp(cfg.level_xp_scale);
  const level=Math.max(1,Math.min(MAX_LEVEL,Number(u.level)||1)),xp=Math.max(0,Number(u.xp)||0);
  const base=curve[level-1],nextAt=level>=MAX_LEVEL?base:curve[level],cur=Math.max(0,xp-base),need=Math.max(1,nextAt-base),left=level>=MAX_LEVEL?0:Math.max(0,nextAt-xp);
  const pct=level>=MAX_LEVEL?100:Math.max(0,Math.min(100,Math.floor(cur/need*100)));
  const lvl={level};
  const next=nextUnlocks(lvl,5).map(x=>`🔒 ${x.label} — سطح ${x.level} (${x.level-level} سطح مانده)`);
  const unlocked=unlockedFeatures(lvl).map(k=>FEATURE_LABELS[k]||k);
  const used=await xpToday(uid),nr=level<MAX_LEVEL?levelRewardFor(level+1):null;
  const ms=Object.keys(LEVEL_MILESTONES).map(Number).find(L=>L>level);
  const rw=r=>[r.money?`💰 ${r.money.toLocaleString('en-US')}`:'',r.diamonds?`💎 ${r.diamonds}`:'',r.tickets?`🎟 ${r.tickets}`:'',r.chests?`📦 ${r.chests}`:''].filter(Boolean).join(' ');
  return [panel(`⭐ پیشرفت ${esc(name)}`,[
    `🏅 سطح: <b>${level}/${MAX_LEVEL}</b>`,
    `✨ XP: <b>${xp.toLocaleString('en-US')}</b> · تا سطح بعد: <b>${level>=MAX_LEVEL?'حداکثر':left.toLocaleString('en-US')}</b>`,
    bar(pct)+` ${pct}%`+(level>=MAX_LEVEL?'':` (${cur.toLocaleString('en-US')}/${need.toLocaleString('en-US')})`),
    `📆 XP امروز: ${used.toLocaleString('en-US')}${cfg.xp_daily_cap?' از '+cfg.xp_daily_cap.toLocaleString('en-US'):' (بدون سقف)'}`,
    nr&&cfg.level_rewards_on?`🎁 جایزهٔ سطح ${level+1}: ${rw({...nr,money:Math.round(nr.money*cfg.level_money_mult)})}`:null,
    ms&&cfg.level_rewards_on&&cfg.level_milestones_on?`🏆 جایزهٔ ویژهٔ سطح ${ms}: ${rw({money:0,diamonds:levelRewardFor(ms).diamonds,tickets:levelRewardFor(ms).tickets,chests:levelRewardFor(ms).chests})}`:null,
    `📊 فعالیت کل: ${Number(u.activity_total)||0}`,
    `📅 فعالیت امروز: ${u.activity_date===String(tehranDay())?Number(u.activity_today)||0:0}`,
    '', `🔓 امکانات بازشده (${unlocked.length}/${Object.keys(FEATURE_REGISTRY).length}):`,unlocked.join('، ')||'—',
    '', '🎯 بازشدنی‌های بعدی:',...(next.length?next:['🏆 همهٔ امکانات باز شده است.'])
  ].filter(x=>x!=null),'XP از فعالیت‌ها می‌آید و هر روز سقف دارد؛ جایزهٔ هر سطح فقط یک‌بار و خودکار پرداخت می‌شود.'),
  kb([btn('🗺 نقشهٔ سطح‌ها',`lv:${uid}:map:${Math.floor((level-1)/10)}`),btn('📈 اقتصاد',`lv:${uid}:eco`)],[btn('🏠 منو',`q:${uid}:menu`,'')])];
}
registerProgressView(progressView);
