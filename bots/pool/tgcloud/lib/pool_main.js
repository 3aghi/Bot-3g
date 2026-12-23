// ساقی‌پول JS — هستهٔ بازی، مزرعه، پیشرفت، مأموریت، دستاورد، حیوانات و اقتصاد پایه.
// این نسخه هنوز در حال مهاجرت از Python است؛ قابلیت‌های ناقص در راهنمای بازیکن صریحاً مشخص شده‌اند.
import { farmScreen, farmCallback } from './farm.js';
import { FULL_GUIDE, guideKeyboard } from './guide.js';
import { recordActivity, progressView } from './progression.js';
import { missionView, claimMission } from './missions.js';
import { achievementView, claimAchievement } from './achievements.js';
import { transferMoney, moveBank, auditLedger } from './economy.js';
import { petsMenu, petView, petSound, rawPetFood, petCallback } from './pets.js';
import { factoryView, factoryCallback } from './factory.js';
import { cityView } from './city.js';
import { relationshipView, propose, acceptProposal, rejectProposal, relationshipCallback } from './relationships.js';
import { ownerView, ownerCallback, ownerCommand, isAdmin, isEconomyFrozen, getBankRate } from './owner.js';
import { timerLines } from './timers.js';
import { vipCommand, vipCallback, vipTick } from './vip.js';
import { ccTally, ccCommand, ccInput, ccCallback, ccTick } from './cchal.js';
import { joinGate, joinSectionOfWord, newsTick } from './owner_more.js';
import { input as ownerInput, isBanned, featureOff, featureOfCallback, featureOfWord } from './owner_ext.js';
import { homeView, homeCallback } from './life.js';
import { shopMain, pharmacyView, bagView, arenaCallback, useMedicine, MED_ALIASES, fight } from './arena.js';
import { groupCommand, groupCallback, ensureGroup, recordGroupEvent } from './groups.js';
import { clanCommand, clanCallback } from './clans.js';
import { leaderboardView, leaderboardCallback } from './leaderboard.js';
import { marketCommand, marketCallback } from './market.js';
import { beginReferral, referralView, referralCallback, recordReferralWork } from './referrals.js';
import { propertyView, propertyCallback } from './property.js';
import { econ, bankInterest } from './economy_live.js';
import { levelsWords, levelsMatch, levelsCommand, levelsCallback, levelsTick, setLevelUpNotifier, sendLevelUpNotice } from './level_rewards.js';
import { lobbyCommand, lobbyCallback, lobbyTick, lobbyMatch } from './games_lobby.js';
import { retentionCommand, retentionCallback, retentionWords, retentionTick } from './retention.js';
import { ownerId, all, get, run, now, esc, btn, kb, panel, tg, send, edit, answer, kvGet, kvSet, posInt, tehranDay, randomChars } from './kit.js';

// (قیمت پایه، رشد، ثانیهٔ پایه) — همان SAQI_UPGRADES نسخهٔ ۳۲
const UP = { power: [70, 1.52, 600, 'قدرت'], belly: [90, 1.50, 720, 'شکم'], speed: [110, 1.55, 900, 'سرعت'], quality: [130, 1.58, 1080, 'کیفیت'] };
const FOOD_EVERY = 3600, BANK_RATE = 0.005, DAILY = 20, STREAK = 5;
const rank = (u, k) => (k === 'belly' ? Math.floor((u.belly - 100) / 25) + 1 : u[k]);
const price = (u, k) => ({ cost: Math.round(UP[k][0] * UP[k][1] ** (rank(u, k) - 1)), sec: Math.round(UP[k][2] * 1.2 ** (rank(u, k) - 1)) });
const cap = u => Math.min(50000, 500 + u.power * 500 + u.speed * 250 + u.quality * 250 + 100);
const dur = s => (s >= 3600 ? `${Math.floor(s / 3600)} ساعت و ${Math.floor(s % 3600 / 60)} دقیقه` : s >= 60 ? `${Math.floor(s / 60)} دقیقه` : `${s} ثانیه`);

async function load(from) {
  const name = String(from.first_name || '').slice(0, 60);
  await run('INSERT INTO users(id,name,calc,created_at) VALUES(:i,:n,:t,:t) ON CONFLICT(id) DO UPDATE SET name=:n,created_at=CASE WHEN users.created_at=0 THEN :t ELSE users.created_at END', { i: from.id, n: name, t: now() });
  // ارتقای تمام‌شده: فقط کسی که ردیف kv را واقعاً پاک کند ۱ واحد اضافه می‌کند (بدون دوبار شمردن)
  for (const k of Object.keys(UP)) {
    const st = await kvGet(`up:${from.id}:${k}`);
    if (st && st.at <= now() && (await all('DELETE FROM kv WHERE k=:k RETURNING k', { k: `up:${from.id}:${k}` })).length)
      await run(`UPDATE users SET ${k}=${k}+${k === 'belly' ? 25 : 1} WHERE id=:i`, { i: from.id });
  }
  const u = await get('SELECT * FROM users WHERE id=:i', { i: from.id });
  // درآمد غیرفعال (۱۰۰٪ شکم ≈ ۳ ساعت). به‌صورت «افزایشی» و با قفل روی calc اعمال می‌شود تا برداشت/غذای هم‌زمان خراب نشود.
  const sec = Math.max(0, now() - u.calc);
  // ساقیِ مرده درآمد غیرفعال ندارد (مثل نسخهٔ پایتون v18)
  let deadSaqi = false; try { deadSaqi = Number(JSON.parse(u.life_state || '{}').dead_until) > now(); } catch { /* */ }
  const work = deadSaqi ? 0 : Math.min(sec, u.hunger * 108);
  const rate = 0.005 * u.power * (1 + 0.08 * (u.speed - 1)) * (1 + 0.06 * (u.quality - 1));
  if (sec > 0 && (await all('UPDATE users SET unc=MAX(unc,MIN(:cap,unc+:g)),hunger=MAX(0,hunger-:dh),calc=:c WHERE id=:i AND calc=:old RETURNING id', { cap: cap(u), g: work * rate, dh: work / 108, c: now(), i: u.id, old: u.calc })).length) { /* اعمال شد */ }
  // سود بانک (روزانه، حداکثر ۳۰ روز عقب‌مانده)
  const day = tehranDay(), days = u.bank_day ? Math.min(30, day - u.bank_day) : 0, bankRate=await getBankRate();
  if (day !== u.bank_day) await run('UPDATE users SET bank=bank+:g,bank_day=:d WHERE id=:i AND bank_day=:old', { g: days > 0 ? await bankInterest(u.bank, days) : 0, d: day, i: u.id, old: u.bank_day });
  const r = await get('SELECT * FROM users WHERE id=:i', { i: u.id });
  r.hunger = Math.round(r.hunger * 100) / 100;
  return r;
}
// سرد کردن (cooldown) اتمیک: اگر مجاز بود زمان بعدی را ثبت می‌کند، وگرنه ثانیهٔ باقی‌مانده را برمی‌گرداند
async function cooldown(uid, key, sec) {
  // Single-statement compare-and-set: concurrent clicks cannot both pass a cooldown.
  const t=now(),k=`cd:${uid}:${key}`,until=t+sec;
  const rows=await all("INSERT INTO kv(k,v,until) VALUES(:k,:v,:u) ON CONFLICT(k) DO UPDATE SET v=:v,until=:u WHERE kv.until<=:t RETURNING k",{k,v:JSON.stringify({at:until}),u:until,t});
  if(rows.length)return 0;
  const st=await kvGet(k);return st&&st.at>t?st.at-t:1;
}
const secure = (a, b) => { try { const x = new Uint32Array(1); globalThis.crypto.getRandomValues(x); return a + (x[0] % (b - a + 1)); } catch { return a + Math.floor(Math.random() * (b - a + 1)); } };
const BET_MIN = 10, BET_MAX = 5000;
const betOf = s => { const n = posInt(s); return n && n >= BET_MIN && n <= BET_MAX ? n : null; };
const betErr = `مبلغ شرط باید بین ${BET_MIN} تا ${BET_MAX} باشد.`;
async function saqiView(u) {
  const active = [];
  for (const k of Object.keys(UP)) { const st = await kvGet(`up:${u.id}:${k}`); if (st) active.push(`⏳ ${UP[k][3]}: ${dur(st.at - now())}`); }
  const cb = a => `q:${u.id}:${a}`;
  return [panel(`🧑‍🌾 پنل ${esc(u.saqi || 'ساقی')}`, [`🍗 شکم: ${u.hunger}/${u.belly}٪ (${dur(Math.round(u.hunger * 108))})`, `⚡️ قدرت ${u.power} · 🏃 سرعت ${u.speed} · 🎯 کیفیت ${u.quality}`, `💰 آمادهٔ برداشت: ${Math.floor(u.unc)} / ${cap(u)}`, `💵 کیف پول: ${u.money}`, ...active, '', '<b>⏱ تایمرها</b>', ...(await timerLines(u))]),
    kb([btn('برداشت درآمد', cb('collect'), 'success'), btn('🍗 غذا', cb('food'))], [btn('🎁 روزانه', cb('daily')), btn('💼 کار', cb('work')), btn('🏆 برترین‌ها', cb('top'))], [btn('🏠 منو', cb('menu'), '')], ...Object.keys(UP).map(k => [btn(`ارتقای ${UP[k][3]} — ${price(u, k).cost} (${dur(price(u, k).sec)})`, cb(`up_${k}`))]))];
}
const SKIP_SEC = 600; // هر ۱۰ دقیقهٔ باقی‌مانده = ۱ الماس (diamond_skip_cost پایتون)
const foodWait = u => Math.max(0, FOOD_EVERY - (now() - Number(u.food || 0)));
const foodSkipCost = u => Math.max(1, Math.ceil(foodWait(u) / SKIP_SEC));
const foodKb = u => (foodWait(u) > 0 ? kb([btn(`💎 دریافت فوری (${foodSkipCost(u)} الماس)`, `q:${u.id}:foodskip`, 'success')]) : null);
// پرداخت الماس و سیر کردن در یک UPDATE شرطی (CAS روی زمان غذا) تا دوبار کلیک دوبار نگیرد
async function foodSkip(u) {
  const c = foodSkipCost(u);
  if (foodWait(u) <= 0) return food(u);
  const ok = await all('UPDATE users SET diamonds=diamonds-:c,hunger=belly,food=:t WHERE id=:i AND food=:f AND diamonds>=:c RETURNING id', { c, t: now(), i: u.id, f: u.food });
  if (!ok.length) return Number(u.diamonds) < c ? `💎 ${c} الماس لازم داری.` : '⏳ وضعیت غذا تغییر کرد؛ دوباره امتحان کن.';
  await auditLedger(u.id, 'diamonds', -c, 'food_skip');
  return `🍗 با ${c} الماس غذا فوری آماده شد و شکم ساقی پر شد.\n⏱ غذای بعدی: ۱ ساعت دیگر.`;
}
async function food(u) {
  if (now() - u.food < FOOD_EVERY) return `⏳ غذای بعدی ${dur(FOOD_EVERY - (now() - u.food))} دیگر.\n\n${(await timerLines(u)).join('\n')}`;
  await run('UPDATE users SET hunger=belly,food=:t WHERE id=:i', { t: now(), i: u.id });
  return '🍗 شکم ساقی پر شد.\n⏱ غذای بعدی: ۱ ساعت دیگر.';
}
async function daily(u) {
  const day = tehranDay();
  const streak = u.daily_key === day - 1 ? Math.min(7, u.streak + 1) : 1, gain = DAILY + STREAK * (streak - 1);
  const ok = await all('UPDATE users SET daily_key=:d,streak=:s,money=money+:g WHERE id=:i AND daily_key<>:d RETURNING id', { d: day, s: streak, g: gain, i: u.id });
  if (ok.length) {await auditLedger(u.id,'money',gain,'daily_reward');await recordActivity(u.id,'daily_login',1,5);}
  return ok.length ? `🎁 ${gain} پول گرفتی (روز ${streak}) · ⭐ +5 XP.` : '⏳ پاداش امروز را گرفته‌ای.';
}
const take = async (id, col, n, reason='game_bet') => {const rows=await all(`UPDATE users SET ${col}=${col}-:n WHERE id=:i AND ${col}>=:n RETURNING id`,{i:id,n});if(rows.length)await auditLedger(id,col,-n,reason);return rows.length===1;};
const give = async (id, col, n, reason='game_reward') => {const rows=await all(`UPDATE users SET ${col}=${col}+:n WHERE id=:i RETURNING id`,{i:id,n});if(rows.length)await auditLedger(id,col,n,reason);return rows.length===1;};
async function top() {
  const rows = await all('SELECT name,money+bank AS total FROM users ORDER BY total DESC,id LIMIT 10');
  return panel('🏆 برترین‌ها (کیف + بانک)', rows.map((r, i) => `${i + 1}) ${esc(r.name)} — ${r.total}`));
}
async function work(u) {
  const E = await econ(), w = await cooldown(u.id, 'work', E.work_cooldown); if (w) return `⏳ ${dur(w)} دیگر می‌توانی کار کنی.`;
  const g = Math.max(1, Math.round((secure(15, 40) + 2 * u.power) * E.work_reward_mult)); await give(u.id, 'money', g,'work_reward'); await recordActivity(u.id,'work',1,3); await recordReferralWork(u.id);
  return `💼 کار کردی و ${g} پول گرفتی.`;
}
const roll2 = () => secure(1, 6) + secure(1, 6);
// بازی‌های شرطی: ورودی/خروجی فقط پول داخل بازی است. لبهٔ خانه ۵٪ برای مهار تورم.
async function gameCmd(u, w, args, m, say) {
  if (w === 'سکه') {
    const side = args[0], bet = betOf(args[1]);
    if (!['شیر', 'خط'].includes(side) || !bet) return say(`فرمت: <code>سکه شیر 50</code> یا <code>سکه خط 50</code>\n${betErr}`);
    const wait = await cooldown(u.id, 'coin', 4); if (wait) return say('⏳ چند ثانیه صبر کن.');
    if (!await take(u.id, 'money', bet)) return say('پول کافی نداری.');
    const res = secure(0, 1) ? 'شیر' : 'خط';
    try { await recordActivity(u.id,'game_finish',1,2); } catch {}
    if (res !== side) return say(`🪙 ${res} آمد؛ ${bet} پول باختی.`);
    const win = Math.floor(bet * 1.9); await give(u.id, 'money', win);
    return say(`🪙 ${res} آمد! ${win} پول گرفتی (سود ${win - bet}).`);
  }
  if (w === 'تاس') {
    const bet = betOf(args[0]); if (!bet) return say(`فرمت: <code>تاس 50</code>\n${betErr}`);
    const wait = await cooldown(u.id, 'dice', 4); if (wait) return say('⏳ چند ثانیه صبر کن.');
    if (!await take(u.id, 'money', bet)) return say('پول کافی نداری.');
    const a = roll2(), b = roll2(), head = `🎲 تاس تو ${a} · تاس ساقی ${b}\n`;
    try { await recordActivity(u.id,'game_finish',1,2); await recordActivity(u.id,'dice_play',1,1); } catch {}
    if (a === b) { await give(u.id, 'money', bet); return say(head + 'مساوی شد؛ پولت برگشت.'); }
    if (a < b) return say(head + `${bet} پول باختی.`);
    const win = Math.floor(bet * 1.9); await give(u.id, 'money', win); return say(head + `بردی! ${win} پول گرفتی.`);
  }
  if (w === 'دزدی') {
    const t = m.reply_to_message?.from;
    if (!t || t.is_bot || t.id === u.id) return say('روی پیام کسی که می‌خواهی ازش بدزدی ریپلای کن و بنویس: دزدی');
    if (await kvGet(`safe:${t.id}`)) return say('این بازیکن تازه دزدیده شده و فعلاً در امان است.');
    const v = await load(t); if (v.money < 100) return say('جیبش خالی است؛ ارزش دزدی ندارد.');
    const wait = await cooldown(u.id, 'steal', 1800); if (wait) return say(`⏳ ${dur(wait)} دیگر می‌توانی دزدی کنی.`);
    if (secure(1, 100) <= 45) {
      const n = Math.min(500, Math.max(1, Math.floor(v.money * secure(5, 15) / 100)));
      if (!await take(t.id, 'money', n)) return say('دیر رسیدی؛ پولش را جابه‌جا کرد.');
      await give(u.id, 'money', n); await kvSet(`safe:${t.id}`, 1, 600);
      return say(`🥷 موفق شدی! ${n} پول از ${esc(t.first_name)} زدی.`);
    }
    const fine = Math.min(25, u.money);
    if (fine > 0 && await take(u.id, 'money', fine)) await give(t.id, 'money', fine);
    return say(`🚨 گیر افتادی! ${fine} پول جریمه شدی و به ${esc(t.first_name)} رسید.`);
  }
  if (w === 'دوئل') {
    const t = m.reply_to_message?.from, bet = betOf(args[0]);
    if (!t || t.is_bot || t.id === u.id || !bet) return say(`روی پیام حریف ریپلای کن: <code>دوئل 100</code>\n${betErr}`);
    if (u.money < bet) return say('پول کافی نداری.');
    const id = randomChars('abcdefghjkmnpqrstuvwxyz23456789', 8);
    await kvSet(`duel:${id}`, { a: u.id, an: u.name, b: t.id, bn: String(t.first_name || '').slice(0, 40), bet }, 600);
    return say(`⚔️ <b>${esc(u.name)}</b> ${esc(t.first_name)} را به دوئل ${bet} پولی دعوت کرد.\nهر کدام تاس می‌اندازند؛ بالاتر برنده است. ${esc(t.first_name)}، قبول می‌کنی؟ (تا ۱۰ دقیقه)`, kb([btn('✅ قبول', `d:${id}:y`, 'success'), btn('❌ رد', `d:${id}:n`, 'danger')]));
  }
  if (w === 'پروفایل') {
    const total = u.money + u.bank, rk = Number((await get('SELECT COUNT(*) AS n FROM users WHERE money+bank>:t', { t: total })).n) + 1;
    return say(panel(`👤 ${esc(u.name)}`, [`🏆 رتبه: ${rk}`, `💵 کیف: ${u.money} · 🏦 بانک: ${u.bank}`, `🧑‍🌾 ${esc(u.saqi || 'ساقی')}: قدرت ${u.power} · سرعت ${u.speed} · کیفیت ${u.quality} · شکم ${u.belly}٪`, `🔥 پاداش روزانهٔ پیاپی: ${u.streak} روز`]));
  }
}
async function duelAnswer(q) {
  const [, id, act] = String(q.data).split(':'), k = `duel:${id}`, d = await kvGet(k);
  if (!d) return void await answer(q, 'این دوئل تمام شده یا منقضی است.', true);
  if (q.from.id !== d.b && !(act === 'n' && q.from.id === d.a)) return void await answer(q, 'این دوئل مال تو نیست.', true);
  if (!(await all('DELETE FROM kv WHERE k=:k RETURNING k', { k })).length) return void await answer(q);
  if (act !== 'y') { await answer(q); return void await edit(q, `❌ دوئل ${esc(d.an)} و ${esc(d.bn)} لغو شد.`); }
  await load(q.from);
  if (!await take(d.b, 'money', d.bet)) return void await answer(q, 'پول کافی نداری.', true), await edit(q, `❌ ${esc(d.bn)} پول کافی نداشت؛ دوئل لغو شد.`);
  if (!await take(d.a, 'money', d.bet)) { await give(d.b, 'money', d.bet); return void await answer(q), await edit(q, `❌ ${esc(d.an)} دیگر پول کافی ندارد؛ دوئل لغو شد.`); }
  const ra = roll2(), rb = roll2(), pot = d.bet * 2, head = `⚔️ ${esc(d.an)} 🎲 ${ra}  ‹›  ${rb} 🎲 ${esc(d.bn)}\n`;
  try { await recordActivity(d.a,'game_finish',1,2); await recordActivity(d.b,'game_finish',1,2); if(ra!==rb) await recordActivity(ra>rb?d.a:d.b,'multiplayer_win',1,3); } catch {}
  await answer(q);
  if (ra === rb) { await give(d.a, 'money', d.bet); await give(d.b, 'money', d.bet); return void await edit(q, head + 'مساوی! پول هر دو برگشت.'); }
  const win = Math.floor(pot * 0.95), who = ra > rb ? [d.a, d.an] : [d.b, d.bn];
  await give(who[0], 'money', win);
  await edit(q, head + `🏆 برنده: <b>${esc(who[1])}</b> — ${win} پول`);
}
const STAKES = [10, 50, 100, 500, 1000];
async function menuView(u) {
  return [panel(`💰 ساقی‌پول — ${esc(u.name)}`, [`💵 کیف: ${u.money}  ·  🏦 بانک: ${u.bank}`, 'یکی از بخش‌ها را باز کن:']),
    kb([btn('🧑‍🌾 ساقی', `q:${u.id}:panel`, 'success'), btn('🌾 مزرعه', `q:${u.id}:farm`, 'success')],
      [btn('🎲 بازی‌ها', `q:${u.id}:games`), btn('🏦 بانک', `q:${u.id}:bank`)],
      [btn('🎁 روزانه', `q:${u.id}:daily`), btn('💼 کار', `q:${u.id}:work`), btn('🏆 برترین‌ها', `q:${u.id}:top`)],
      [btn('📊 رتبه‌بندی', `lb:${u.id}:wealth`), btn('🏡 املاک', `pr:${u.id}:view`)],
      [btn('👥 دعوت دوستان', `rf:${u.id}:view`), btn('💎 بازار الماس', `mk:${u.id}:view`)])];
}
async function gamesView(u, note = '') {
  const st = Number((await kvGet(`stk:${u.id}`)) || 50), c = a => `q:${u.id}:${a}`;
  return [panel('🎲 بازی‌ها', [`💵 کیف: ${u.money}  ·  شرط فعلی: <b>${st}</b>`, note || 'شرط را انتخاب کن و بازی کن (بردن = ۱٫۹ برابر).', 'دوئل و دزدی با ریپلای روی حریف: <code>دوئل 100</code> و <code>دزدی</code>']),
    kb(STAKES.map(n => btn(n === st ? `✔️ ${n}` : String(n), c(`st:${n}`), '')),
      [btn('🪙 شیر', c('bet:coin:شیر')), btn('🪙 خط', c('bet:coin:خط')), btn('🎲 تاس', c('bet:dice'))], [btn('🏠 منو', c('menu'), '')])];
}
async function bankView(u, note = '') {
  const c = a => `q:${u.id}:${a}`;
  return [panel('🏦 بانک', [`💵 کیف: ${u.money}  ·  🏦 بانک: ${u.bank}`, 'سود روزانه نیم درصد؛ هر زمان می‌توانی برداری.', note]),
    kb([btn('➕ ۱۰۰', c('dep:100'), 'success'), btn('➕ ۱۰۰۰', c('dep:1000'), 'success'), btn('➕ همه', c('dep:all'), 'success')],
      [btn('➖ ۱۰۰', c('wd:100')), btn('➖ ۱۰۰۰', c('wd:1000')), btn('➖ همه', c('wd:all'))], [btn('🏠 منو', c('menu'), '')])];
}
const GAMES = new Set(['سکه', 'تاس', 'دزدی', 'دوئل']);
// Additive SQLite migrations: keep existing players/data intact across deployments.
let poolSchemaPromise=null;
async function ensurePoolSchema(){
 if(globalThis.__saghiServerless)return; // جدول‌ها را schema.js می‌سازد
 if(!poolSchemaPromise)poolSchemaPromise=(async()=>{
  let cols=await all('PRAGMA table_info(users)');
  if(!cols.length)throw new Error('pool users table is not initialized');
  const required={
   relationship_state:"TEXT NOT NULL DEFAULT '{}'",
   life_state:"TEXT NOT NULL DEFAULT '{}'",
   created_at:'INTEGER NOT NULL DEFAULT 0',
   referral_count:'INTEGER NOT NULL DEFAULT 0',
   referral_daily_count:'INTEGER NOT NULL DEFAULT 0',
   referral_daily_date:"TEXT NOT NULL DEFAULT ''",
   property_state:"TEXT NOT NULL DEFAULT '{}'",
   referred_by:'INTEGER NOT NULL DEFAULT 0'
  };
  for(const [name,ddl] of Object.entries(required)){
   if(cols.some(x=>x.name===name))continue;
   try{await run(`ALTER TABLE users ADD COLUMN ${name} ${ddl}`);}
   catch(e){cols=await all('PRAGMA table_info(users)');if(!cols.some(x=>x.name===name))throw e;}
   cols=await all('PRAGMA table_info(users)');
  }
  await run('CREATE TABLE IF NOT EXISTS pool_cc_tally(chat_id INTEGER NOT NULL,user_id INTEGER NOT NULL,n INTEGER NOT NULL DEFAULT 0,name TEXT NOT NULL DEFAULT \'\',PRIMARY KEY(chat_id,user_id))');
  await run("CREATE TABLE IF NOT EXISTS pool_ledger(id TEXT PRIMARY KEY,user_id INTEGER NOT NULL,currency TEXT NOT NULL,delta INTEGER NOT NULL,reason TEXT NOT NULL,counterparty INTEGER NOT NULL DEFAULT 0,created_at INTEGER NOT NULL)");
  await run("CREATE TABLE IF NOT EXISTS pool_groups(chat_id INTEGER PRIMARY KEY,title TEXT NOT NULL,owner_id INTEGER NOT NULL,state TEXT NOT NULL DEFAULT '{}',points INTEGER NOT NULL DEFAULT 0,weekly_points INTEGER NOT NULL DEFAULT 0,week_key TEXT NOT NULL DEFAULT '',created_at INTEGER NOT NULL)");
  await run("CREATE TABLE IF NOT EXISTS pool_clans(clan_id TEXT PRIMARY KEY,name TEXT NOT NULL,leader_id INTEGER NOT NULL,state TEXT NOT NULL DEFAULT '{}',xp INTEGER NOT NULL DEFAULT 0,treasury_points INTEGER NOT NULL DEFAULT 0,created_at INTEGER NOT NULL)");
  await run("CREATE TABLE IF NOT EXISTS pool_market_offers(id TEXT PRIMARY KEY,seller_id INTEGER NOT NULL,quantity INTEGER NOT NULL,price INTEGER NOT NULL,status TEXT NOT NULL DEFAULT 'open',buyer_id INTEGER,created_at INTEGER NOT NULL,expires_at INTEGER NOT NULL)");
  await run("CREATE TABLE IF NOT EXISTS pool_referrals(referred_id INTEGER PRIMARY KEY,referrer_id INTEGER NOT NULL,status TEXT NOT NULL DEFAULT 'pending',created_at INTEGER NOT NULL,verified_at INTEGER NOT NULL DEFAULT 0,captcha_a INTEGER NOT NULL,captcha_b INTEGER NOT NULL,captcha_answer INTEGER NOT NULL,attempts INTEGER NOT NULL DEFAULT 0,work_count INTEGER NOT NULL DEFAULT 0,qualified_day TEXT NOT NULL DEFAULT '')");
 })().catch(e=>{poolSchemaPromise=null;throw e;});
 return poolSchemaPromise;
}

const HELP = ['منو — پنل اصلی بازی','سطح / پیشرفت — نمایش سطح، XP و قابلیت‌های بازشونده','ماموریت — ۳۰ مأموریت روزانه و جایزه','جایزه — ورود روزانه، شانس، صندوق، بلیت، لیگ، کلکسیون، مینی‌گیم، خلاف، رویداد و شورا','دستاوردها — نشان‌های بلندمدت','حیوانات — خانه چهار حیوان','هاپ / میو / پو / قور — صدای حیوان و دریافت کوین مخصوص','کباب / شیر / گندم / ملخ — دریافت غذای خام حیوان', 'مزرعه — کاشت و برداشت با دکمه', 'ساقی — پنل ساقی', 'غذا — سیر کردن ساقی (هر ساعت)', 'پول — موجودی', 'روزانه — پاداش', 'واریز 100 / برداشت 100 — بانک (سود روزانه نیم درصد)', 'انتقال 50 — ریپلای روی دوستت', 'اسم ساقی … — نام‌گذاری', 'برترین — رتبه‌بندی', 'پروفایل — وضعیت تو', 'کار — درآمد هر ۳۰ دقیقه', 'سکه شیر 50 — شرط‌بندی (برد ۱٫۹ برابر)', 'تاس 50 — تاس علیه ساقی', 'دوئل 100 — ریپلای روی حریف', 'دزدی — ریپلای روی کسی (ریسک دارد)'];

setLevelUpNotifier(sendLevelUpNotice);
export async function tick() { try { await newsTick(); await ccTick(); await vipTick(); await retentionTick(send); await levelsTick(send); await lobbyTick(send); } catch { /* */ } return 'idle'; }

export async function onMessage(m) {
  if (!m.from || m.from.is_bot || !m.text) return;
  await ensurePoolSchema();
  const chat = m.chat.id, text = m.text.trim().replace(/\s+/g, ' ');
  const say = (t, k) => send(chat, t, k, { reply_parameters: { message_id: m.message_id } });
  const word = text.replace(/^\//, '').split('@')[0];
  const [w, a1] = word.split(' ');
  const isGrp = m.chat.type === 'group' || m.chat.type === 'supergroup', admin = await isAdmin(m.from.id);
  // بن‌شده‌ها حتی در لابی/چالش گروه هم نادیده گرفته می‌شوند (قبلاً این بلوک قبل از بررسی بن بود)
  if (!admin && await isBanned(m.from.id)) return;
  if (m.chat.type === 'group' || m.chat.type === 'supergroup') {
    try { await ccTally(m); if (await ccInput(m)) return; } catch { /* */ }
    if (/^(لابی|جاسوس|مافیا|مافیا شهروند)$/.test(word)) { if (!admin && await featureOff('games')) return void await say('🔒 این بخش فعلاً توسط مدیریت غیرفعال است.'); const r = await vipCommand(m); return void await say(r.text, r.keyboard); }
    if (/^(چالش چت|چالش_چت|chat_challenge)$/.test(word)) { if (!admin && await featureOff('groups')) return void await say('🔒 این بخش فعلاً توسط مدیریت غیرفعال است.'); const r = await ccCommand(m); return void await say(r.text, r.keyboard); }
  }
  if (admin) { if (await ownerInput(m)) return; }
  else {
    const ft = featureOfWord(word); if (ft && await featureOff(ft)) return void await say('🔒 این بخش فعلاً توسط مدیریت غیرفعال است.');
    const js = joinSectionOfWord(word); if (js || ft) { const g = await joinGate(m.from.id, js); if (g) return void await say(g.text, g.keyboard); }
  }
  if(m.chat.type==='private'&&w==='start'&&a1?.startsWith('ref_')){const u=await load(m.from),ref=Number(a1.slice(4)),r=await beginReferral(u.id,ref);return void await send(chat,r.text||r.message,r.keyboard);}
  if (m.chat.type === 'private' && (w === 'start' || w === 'help' || w === 'راهنما')) { await load(m.from); return void await send(chat, panel('💰 ساقی‌پول', HELP, 'می‌توانی من را به گروه اضافه کنی (ربات را ادمین کن تا دستورهای فارسی را ببیند).'), kb([btn('پنل ساقی', `q:${m.from.id}:panel`, 'success'), btn('🏆 برترین‌ها', `q:${m.from.id}:top`)])); }
  const rename = /^اسم ساقی (.{1,20})$/.exec(word), money = /^(واریز|برداشت|انتقال) (\S+)$/.exec(word);
  if (!rename && !money && !retentionWords.includes(word) && !levelsMatch(word, w) && !lobbyMatch(word) && !['ساقی', 'saqi', 'غذا', 'food', 'پول', 'موجودی', 'تایمر', 'زمان', 'روزانه', 'daily', 'برترین', 'برترین‌ها', 'top', 'راهنما', 'راهنمای کامل', 'سطح', 'پیشرفت', 'ماموریت', 'مأموریت', 'دستاورد', 'دستاوردها', 'حیوانات', 'پت', 'شهر', 'شهر من', 'کارخانه', 'رابطه', 'خواستگاری', 'قبول', 'رد', 'طلاق', 'خانه', 'اسلحه‌فروشی', 'اسلحه فروشی', 'داروخانه', 'کیف', 'سلامت', 'استفاده', 'بنگ', 'شلیک', 'حمله', 'گروه', 'ماموریت گروهی', 'رتبه گروه', 'خزانه گروه', 'اتحاد', 'تحقیق اتحاد', 'رتبه اتحاد', 'ترک اتحاد', 'رتبه‌بندی', 'بازار', 'رفرال', 'املاک', 'ملک', 'اجاره', 'پنل', 'panel', 'کباب', 'شیر', 'گندم', 'ملخ', 'هاپ', 'میو', 'پو', 'قور', 'help', 'هدیه‌مالک', 'کار', 'پروفایل', 'منو', 'مزرعه', 'farm', 'menu', 'بازی‌ها', 'بانک'].includes(word) && !GAMES.has(w) && !/^ادمین\s*[+-]\s*\d{4,20}$/.test(word) && !(w === 'هدیه‌مالک' && a1) && !(w === 'استفاده' && a1) && !/^گروه\s+ادمین\s*[+-]\s*\d{4,20}$/.test(word) && !/^ساخت اتحاد\\s+.{3,24}$/.test(word) && !/^پیوستن\\s+[A-Z2-9]{8}$/i.test(word) && !/^بازار\\s+(فروش|خرید|لغو)\\s+\\d+\\s+\\d+$/.test(word) && !/^بازار\\s+(خرید|لغو)\\s+[A-Z2-9]{8}$/i.test(word)) return;
  const u = await load(m.from);
  if(m.chat.type==='group'||m.chat.type==='supergroup'){try{await ensureGroup(chat,m.chat.title,u.id);await recordGroupEvent(chat,u.id,'messages',1,m.chat.title);}catch{}}
  if (await isEconomyFrozen() && !(await isAdmin(u.id)) && (money || lobbyMatch(word) || GAMES.has(w) || ['کار','روزانه','daily','هاپ','میو','پو','قور','کباب','شیر','گندم','ملخ','استفاده','بنگ','شلیک','حمله'].includes(w) || ['بازار فروش','بازار خرید','بازار لغو'].some(x=>word.startsWith(x+' ')))) return void await say('⛔ اقتصاد بازی موقتاً توسط مالک متوقف شده است؛ مشاهده راهنما و پنل‌ها همچنان فعال است.');
  if (word === 'ساقی' || word === 'saqi') { const [t, k] = await saqiView(u); return void await say(t, k); }
  if (word === 'غذا' || word === 'food') return void await say(await food(u), foodKb(u));
  if (word === 'پول' || word === 'موجودی') return void await say(panel(`💰 ${esc(u.name)}`, [`کیف پول: ${u.money}`, `بانک: ${u.bank}`, `آمادهٔ برداشت ساقی: ${Math.floor(u.unc)} / ${cap(u)}`, '', '<b>⏱ تایمرها</b>', ...(await timerLines(u))]));
  if (word === 'تایمر' || word === 'زمان') return void await say(panel(`⏱ تایمرهای ${esc(u.name)}`, await timerLines(u)));
  if (word === 'روزانه' || word === 'daily') return void await say(await daily(u));
  if (word.startsWith('برترین') || word === 'top') return void await say(await top());
  if (lobbyMatch(word)) { const r = await lobbyCommand(m, word); return void await say(r.text, r.keyboard); }
  if (levelsMatch(word, w)) { const r = await levelsCommand({ uid: u.id, name: u.name, chatType: m.chat.type, word }); if (r) return void await say(r[0], r[1]); }
  if (retentionWords.includes(word)) { const r = await retentionCommand(u.id, word); if (r) return void await say(r[0], r[1]); }
  if (word === 'سطح' || word === 'پیشرفت') { const [t,k] = await progressView(u.id,u.name); return void await say(t,k); }
  if (word === 'ماموریت' || word === 'مأموریت') { const [t,k] = await missionView(u.id,u.name); return void await say(t,k); }
  if (word === 'دستاورد' || word === 'دستاوردها') { const [t,k] = await achievementView(u.id,u.name); return void await say(t,k); }
  if (word === 'حیوانات' || word === 'پت') { const [t,k]=await petsMenu(u.id,u.name); return void await say(t,k); }
  if(word==='کارخانه'){const [t,k]=await factoryView(u.id,u.name);return void await say(t,k);}
  if(word==='شهر'||word==='شهر من'){const [t,k]=await cityView(u.id,u.name);return void await say(t,k);}
  if(word==='رابطه'){const [t,k]=await relationshipView(u.id,u.name);return void await say(t,k);}
  if(word==='رتبه‌بندی'){const [t,k]=await leaderboardView(u.id);return void await say(t,k);}
  if(word==='رفرال'){const [t,k]=await referralView(u.id);return void await say(t,k);}
  if(word==='املاک'||word==='ملک'||word==='اجاره'){const [t,k]=await propertyView(u.id);return void await say(t,k);}
  if(word==='بازار'||word.startsWith('بازار فروش ')||word.startsWith('بازار خرید ')||word.startsWith('بازار لغو ')){const r=await marketCommand(u.id,word);if(r.text)return void await say(r.text,r.keyboard);return void await say(r.message||'فرمت: بازار فروش تعداد قیمت‌کل');}
  if(['اتحاد','تحقیق اتحاد','رتبه اتحاد','ترک اتحاد'].includes(word)||word.startsWith('ساخت اتحاد ')||word.startsWith('پیوستن ')){const r=await clanCommand(u.id,word);if(r.text)return void await say(r.text,r.keyboard);return void await say(r.message||'');}
  if(['گروه','ماموریت گروهی','رتبه گروه','خزانه گروه'].includes(word)||word.startsWith('گروه ادمین ')){const r=await groupCommand(chat,u.id,word,m.chat.title);if(r.text)return void await say(r.text,r.keyboard);return void await say(r.message||'');}
  if(word==='خانه'){const [t,k]=await homeView(u.id,u.name);return void await say(t,k);}
  if(['بنگ','شلیک','حمله'].includes(word)){const target=m.reply_to_message?.from;if(!target||target.is_bot||target.id===u.id)return void await say('🎯 روی پیام حریفت در گروه ریپلای کن و «بنگ»، «شلیک» یا «حمله» بنویس.');if(m.chat.type==='private')return void await say('🔫 نبرد فقط در گروه و با ریپلای روی حریف انجام می‌شود.');await load(target);const r=await fight(u.id,target.id,word==='بنگ'?'bang':word==='شلیک'?'shoot':'attack');return void await say(r.message);}
  if(word==='اسلحه‌فروشی'||word==='اسلحه فروشی'){const [t,k]=await shopMain(u.id,u.name);return void await say(t,k);}
  if(word==='داروخانه'){const [t,k]=await pharmacyView(u.id);return void await say(t,k);}
  if(word==='کیف'){const [t,k]=await bagView(u.id);return void await say(t,k);}
  if(word==='سلامت'){const [t,k]=await homeView(u.id,u.name);return void await say(t,k);}
  if(w==='استفاده'&&a1){const med=MED_ALIASES[word.slice('استفاده'.length).trim()]||word.slice('استفاده'.length).trim();const r=await useMedicine(u.id,med);return void await say(r.message);}
  if(word==='پنل'||word==='panel'){const [t,k]=await ownerView(u.id);return void await say(t,k);}
  if(word.startsWith('ادمین ')){const r=await ownerCommand(u.id,word);return void await say(r.message||'فرمت: ادمین + شناسه یا ادمین - شناسه');}
  if(word==='خواستگاری'){const target=m.reply_to_message?.from;if(!target||target.is_bot)return void await say('روی پیام یک بازیکن ریپلای کن و بنویس: خواستگاری');const r=await propose(u.id,target.id);return void await say(r.message);}
  if(word==='قبول'){const r=await acceptProposal(u.id);return void await say(r.message);}
  if(word==='رد'){const r=await rejectProposal(u.id);return void await say(r.message);}
  if(word==='طلاق'){const [t,k]=await relationshipView(u.id,u.name);return void await say(t,k);}
  const petSoundMap={'هاپ':'سگ','میو':'پیشی','پو':'کفتر','قور':'قورباغه'};
  if(petSoundMap[word]){const r=await petSound(u.id,petSoundMap[word],`${chat}:${m.message_id}`);return void await say(r.message);}
  const petFoodMap={'کباب':'سگ','شیر':'پیشی','گندم':'کفتر','ملخ':'قورباغه'};
  if(petFoodMap[word]){const r=await rawPetFood(u.id,petFoodMap[word],`${chat}:${m.message_id}`);return void await say(r.message);}
  if (word === 'راهنمای کامل') { for (let i = 0; i < FULL_GUIDE.length; i++) await say(FULL_GUIDE[i], i === FULL_GUIDE.length - 1 ? guideKeyboard(u.id) : null); return; }
  if (word === 'راهنما' || word === 'help') return void await say(panel('💰 دستورها', HELP));
  if (['منو', 'menu'].includes(word)) { const [t, k] = await menuView(u); return void await say(t, k); }
  if (['مزرعه', 'farm'].includes(word)) { const [t, k] = await farmScreen(u.id, u.name); return void await say(t, k); }
  if (word === 'بازی‌ها') { const [t, k] = await gamesView(u); return void await say(t, k); }
  if (word === 'بانک') { const [t, k] = await bankView(u); return void await say(t, k); }
  if (word === 'کار') return void await say(await work(u));
  if (GAMES.has(w) || word === 'پروفایل') return void await gameCmd(u, w, word.split(' ').slice(1), m, say);
  if (rename) { await run('UPDATE users SET saqi=:s WHERE id=:i', { s: rename[1], i: u.id }); return void await say(`اسم ساقی شد: ${esc(rename[1])}`); }
  if (w === 'هدیه‌مالک') { const t = m.reply_to_message?.from, n = posInt(a1); if (u.id !== ownerId() || !t || t.is_bot || !n) return; await load(t); await give(t.id, 'money', n); return void await say(`🎁 ${n} پول به ${esc(t.first_name)} داده شد.`); }
  if (!money) return void await say('فرمت دستور درست نیست؛ «راهنما» را بنویس.');
  const n = posInt(money[2]);
  if (!n) return void await say('عدد درست بنویس.');
  if (money[1] === 'واریز') { const r=await moveBank(u.id,n,'deposit'); return void await say(r.ok?`🏦 ${n} به بانک رفت.`:'پول کافی نداری.'); }
  if (money[1] === 'برداشت') { const r=await moveBank(u.id,n,'withdraw'); return void await say(r.ok?`💵 ${n} از بانک برداشتی.`:'موجودی بانک کافی نیست.'); }
  const t = m.reply_to_message?.from;
  if (!t || t.is_bot || t.id === u.id) return void await say('روی پیام گیرنده ریپلای کن: انتقال 50');
  await load(t);
  const moved=await transferMoney(u.id,t.id,n,'player_transfer');
  if(!moved.ok)return void await say(moved.code==='insufficient_or_missing'?'پول کافی نداری یا گیرنده در دسترس نیست.':'انتقال نامعتبر است.');
  await recordActivity(u.id,'transfer',1,1);
  await say(`✅ ${n} پول به ${esc(t.first_name)} رسید.`);
}

export async function onCallback(q) {
  await ensurePoolSchema();
  const [kind, owner, act, x, y] = String(q.data || '').split(':');
  if (kind !== 'o' && !(await isAdmin(q.from.id))) {
    if (await isBanned(q.from.id)) return void await answer(q, '🚫 دسترسی شما مسدود شده است.', true);
    const ft = featureOfCallback(kind, act); if (ft && await featureOff(ft)) return void await answer(q, '🔒 این بخش فعلاً توسط مدیریت غیرفعال است.', true);
    if (q.message?.chat?.type === 'private' || kind !== 'm') { const g = await joinGate(q.from.id, null); if (g) { await answer(q, '🔒 اول در کانال اجباری عضو شو.', true); return void await send(q.from.id, g.text, g.keyboard); } }
  }
  const frozenMutation =
    (kind==='m' && act==='claim') ||
    (kind==='h' && ['rest','chore','upgrade'].includes(act)) ||
    (kind==='arm' && ['bw','ba','bv','buy','use'].includes(act)) ||
    (kind==='mk' && ['buy','cancel'].includes(act)) ||
    (kind==='pr' && ['build','skip','collect'].includes(act)) ||
    (kind==='fc' && ['build','collect','skip','finish'].includes(act)) ||
    (kind==='p' && ['sound','food','upgrade','finish'].includes(act)) ||
    (kind==='pf' && ['cook','finish','sell','feed'].includes(act)) ||
    (kind==='rel' && ['talk','love','date','trip','gift','daily','divorce_confirm'].includes(act)) ||
    (kind==='f' && act!=='farm') ||
    (kind==='q' && ['dep','wd','bet','st'].includes(act)) ||
    (kind==='gl' && ['join','go'].includes(act));
  if(frozenMutation && await isEconomyFrozen() && !(await isAdmin(q.from.id)))return void await answer(q,'⛔ اقتصاد بازی موقتاً توسط مالک متوقف شده است.',true);
  if (kind === 'gl') { const r=await lobbyCallback(q); if(r.handled){await answer(q,r.message||'',!!r.alert);if(r.text)await edit(q,r.text,r.keyboard);return;} }
  if (kind === 'lv') { const r=await levelsCallback(q); if(r.handled){await answer(q,r.message||'',!!r.alert);if(r.text)await edit(q,r.text,r.keyboard);return;} }
  if (kind === 'rt') { const r=await retentionCallback(q); if(r.handled){await answer(q,r.message||'',!!r.alert);if(r.text)await edit(q,r.text,r.keyboard);return;} }
  if (kind === 'pr') { const r=await propertyCallback(q); if(r.handled){await answer(q,r.message||'',!!r.alert);if(r.text)await edit(q,r.text,r.keyboard);return;} }
  if (kind === 'rf') { const r=await referralCallback(q); if(r.handled){await answer(q,r.message||'',!!r.alert);if(r.text)await edit(q,r.text,r.keyboard);return;} }
  if (kind === 'mk') { const r=await marketCallback(q); if(r.handled){await answer(q,r.message||'',!!r.alert);if(r.text)await edit(q,r.text,r.keyboard);return;} }
  if (kind === 'lb') { const r=await leaderboardCallback(q); if(r.handled){await answer(q,r.message||'',!!r.alert);if(r.text)await edit(q,r.text,r.keyboard);return;} }
  if (kind === 'cl') { const r=await clanCallback(q); if(r.handled){await answer(q,r.message||'',!!r.alert);if(r.text)await edit(q,r.text,r.keyboard);return;} }
  if (kind === 'gc') { const r=await groupCallback(q); if(r.handled){await answer(q,r.message||'',!!r.alert);if(r.text)await edit(q,r.text,r.keyboard);return;} }
  if (kind === 'arm') { const r=await arenaCallback(q); if(r.handled){await answer(q,r.message||'',!!r.alert);if(r.text)await edit(q,r.text,r.keyboard);return;} }
  if (kind === 'h') { const r=await homeCallback(q); if(r.handled){await answer(q,r.message||'',!!r.alert);if(r.text)await edit(q,r.text,r.keyboard);return;} }
  if (kind === 'vg') { const r=await vipCallback(q); await answer(q,r.message||'',!!r.alert); if(r.text)await edit(q,r.text,r.keyboard); return; }
  if (kind === 'cc') { const r=await ccCallback(q); await answer(q,r.message||'',!!r.alert); if(r.text)await edit(q,r.text,r.keyboard); return; }
  if (kind === 'o') { const r=await ownerCallback(q); if(r.handled){await answer(q,r.message||'',!!r.alert);if(r.text)await edit(q,r.text,r.keyboard);return;} }
  if (kind === 'rel') { const r=await relationshipCallback(q); if(r.handled){await answer(q,r.message||'',!!r.alert);if(r.text)await edit(q,r.text,r.keyboard);return;} }
  if (kind === 'fc') { const r=await factoryCallback(q); if(r.handled){await answer(q,r.message||'',!!r.alert);if(r.text)await edit(q,r.text,r.keyboard);return;} }
  if (kind === 'p' || kind === 'pf') { const r=await petCallback(q); if(r.handled){await answer(q,r.message||'',!!r.alert);if(r.text)await edit(q,r.text,r.keyboard);return;} }
  if (kind === 'f') return void await farmCallback(q);
  if (kind === 'm') { if (Number(owner)!==q.from.id) return void await answer(q,'این مأموریت متعلق به تو نیست.',true); const r=await claimMission(q.from.id,x); await answer(q,r.message,!r.ok); if(r.ok) await recordActivity(q.from.id,'diamonds_earned',1,0); const [mt,mk]=await missionView(q.from.id,q.from.first_name||'بازیکن'); return void await edit(q,mt,mk); }
  if (kind === 'a') { if (Number(owner)!==q.from.id) return void await answer(q,'این دستاورد متعلق به تو نیست.',true); const r=await claimAchievement(q.from.id,x); await answer(q,r.message,!r.ok); const [at,ak]=await achievementView(q.from.id,q.from.first_name||'بازیکن'); return void await edit(q,at,ak); }
  if (kind === 'd') return void await duelAnswer(q);
  if (kind !== 'q') return void await answer(q);
  if (Number(owner) !== q.from.id) return void await answer(q, 'این پنل مال تو نیست.', true);
  let u = await load(q.from);
  if (act === 'top') { await answer(q); return void await edit(q, await top(), kb([btn('پنل ساقی', `q:${u.id}:panel`, 'success')])); }
  if (act === 'progress') { await answer(q); const [pt,pk] = await progressView(u.id,u.name); return void await edit(q,pt,pk); }
  if (act === 'missions') { await answer(q); const [mt,mk] = await missionView(u.id,u.name); return void await edit(q,mt,mk); }
  if (act === 'achievements') { await answer(q); const [at,ak] = await achievementView(u.id,u.name); return void await edit(q,at,ak); }
  if (act === 'pets') { await answer(q); const [pt,pk]=await petsMenu(u.id,u.name); return void await edit(q,pt,pk); }
  if (act === 'city') { await answer(q); const [ct,ck]=await cityView(u.id,u.name); return void await edit(q,ct,ck); }
  if (['menu', 'farm', 'games', 'bank', 'st', 'bet', 'dep', 'wd'].includes(act)) {
    let note = '', [t, k] = [];
    if (act === 'st' && STAKES.includes(Number(x))) await kvSet(`stk:${u.id}`, Number(x), 0);
    if (act === 'bet') {
      const stake = Number((await kvGet(`stk:${u.id}`)) || 50);
      { let out = ''; try { await gameCmd(u, x === 'coin' ? 'سکه' : 'تاس', x === 'coin' ? [y, String(stake)] : [String(stake)], q, t2 => { out = t2; return Promise.resolve(); }); } catch { out = 'خطا در بازی؛ دوباره امتحان کن.'; } note = out; }
      u = await load(q.from);
    }
    if (act === 'dep' || act === 'wd') {
      const n = x === 'all' ? (act === 'dep' ? u.money : u.bank) : Number(x), col = act === 'dep' ? 'money' : 'bank';
      if (n > 0) { const r=await moveBank(u.id,n,act==='dep'?'deposit':'withdraw'); note=r.ok?`${act === 'dep' ? '🏦' : '💵'} ${n} منتقل شد.`:'موجودی کافی نیست.'; } else note = 'موجودی کافی نیست.';
      u = await load(q.from);
    }
    await answer(q);
    if (act === 'farm') [t, k] = await farmScreen(u.id, u.name);
    else if (act === 'games' || act === 'st' || act === 'bet') [t, k] = await gamesView(u, note);
    else if (act === 'bank' || act === 'dep' || act === 'wd') [t, k] = await bankView(u, note);
    else [t, k] = await menuView(u);
    return void await edit(q, t, k);
  }
  let note = '';
  if (act === 'collect') {
    const n = Math.floor(u.unc);
    if (n < 1) note = 'هنوز چیزی جمع نشده.';
    else if ((await all('UPDATE users SET money=money+:n,unc=unc-:n WHERE id=:i AND unc>=:n RETURNING id', { n, i: u.id })).length) { note = `+${n} پول`; await recordActivity(u.id,'saqi_collect',1,2); }
  } else if (act === 'food') note = await food(u);
  else if (act === 'foodskip') note = await foodSkip(u);
  else if (act === 'daily') note = await daily(u);
  else if (act === 'work') note = await work(u);
  else if (act?.startsWith('up_') && UP[act.slice(3)]) {
    const k = act.slice(3), p = price(u, k);
    if (await kvGet(`up:${u.id}:${k}`)) note = 'این ارتقا در حال انجام است.';
    else if (!await take(u.id, 'money', p.cost)) note = `${p.cost} پول لازم داری.`;
    else { await kvSet(`up:${u.id}:${k}`, { at: now() + p.sec }, 0); note = `ارتقا شروع شد (${dur(p.sec)}).`; }
  }
  await answer(q, note);
  u = await load(q.from);
  const [t, k] = await saqiView(u); await edit(q, t, k);
}
