/**
 * بازگشت‌پذیری ساقی‌پول (مرجع Python: retention.py) — ورود روزانه با استریک، شانس روزانه، صندوق مرموز، بلیت و قرعه‌کشی هفتگی،
 * لیگ ماهانه، کلکسیون، مینی‌گیم، کارهای خلاف، رویداد سراسری و شورای شهر.
 * حالت‌ها در kv (کلید `rt:*`)؛ هر جایزه با «claim» یکتا (INSERT ... DO NOTHING RETURNING) تا کلیک/ارسال تکراری دوبار پرداخت نشود.
 * هنوز منتقل نشده: تیم و رفاقت (team_*, friends_*) از همان فایل Python.
 * callback: rt:<uid>:<act>[:x]
 */
import { all, get, run, now, esc, rnd, btn, kb, panel, tehranDay, kvGet, kvSet, kvDel } from './kit.js';
import { featureGate, recordActivity } from './progression.js';
import { creditMoney, spendMoney } from './economy.js';
import { month, leagueRank, eventMeta, eventId, bumpWorld, WEEK } from './league_core.js';

const DAILY_REWARDS = [[20, 0, 0], [0, 4, 0], [30, 0, 0], [0, 6, 1], [50, 0, 1], [0, 10, 2], [150, 15, 3]]; // پول، XP، بلیت
const CHEST_DROPS = { common: [['money', 10, .5], ['xp', 5, .3], ['ticket', 1, .2]], rare: [['money', 40, .45], ['xp', 15, .3], ['card', 1, .25]], epic: [['money', 120, .35], ['ticket', 2, .25], ['item', 1, .25], ['card', 1, .15]], legendary: [['money', 500, .4], ['card', 1, .3], ['item', 2, .2], ['ticket', 5, .1]] };
const faN = n => Number(n).toLocaleString('en-US');
const jp = s => { try { return JSON.parse(s) || {}; } catch { return {}; } };
const rk = uid => `rt:${uid}`;
const claim = async k => (await all("INSERT INTO kv(k,v,until) VALUES(:k,'1',0) ON CONFLICT(k) DO NOTHING RETURNING k", { k: `rtc:${k}` })).length === 1;
const user = uid => get('SELECT id,name,level,money,tickets,common_chests FROM users WHERE id=:i', { i: uid });
const state = async uid => { const r = await kvGet(rk(uid)); return { cards: [], items: [], chests: { rare: 0, epic: 0, legendary: 0 }, dl: { date: '', streak: 0 }, ...(r || {}) }; };
const save = (uid, s) => kvSet(rk(uid), s, 0);
const locked = (u, key) => { const g = featureGate(u, key); return g.ok ? null : { ok: false, message: g.message }; };
const menuKb = uid => kb([btn('📅 ورود', `rt:${uid}:login`, 'success'), btn('🎰 شانس', `rt:${uid}:luck`)], [btn('📦 صندوق', `rt:${uid}:chest`), btn('🎟 بلیت', `rt:${uid}:tickets`)], [btn('🏅 لیگ', `rt:${uid}:league`), btn('🃏 کلکسیون', `rt:${uid}:coll`)], [btn('⚡ مینی‌گیم', `rt:${uid}:mini`), btn('🕶 خلاف', `rt:${uid}:crime`, 'danger')], [btn('🌎 رویداد', `rt:${uid}:event`), btn('🗳 شورا', `rt:${uid}:vote`)]);
async function pay(uid, { money = 0, xp = 0, ticket = 0, diamonds = 0, card = '', item = '' }, why) {
  if (money) await creditMoney(uid, money, `retention:${why}`);
  if (ticket) await run('UPDATE users SET tickets=tickets+:n WHERE id=:i', { n: ticket, i: uid });
  if (diamonds) await run('UPDATE users SET diamonds=diamonds+:n WHERE id=:i', { n: diamonds, i: uid });
  if (card || item) { const s = await state(uid); if (card) s.cards.push(card); if (item) s.items.push(item); s.cards = s.cards.slice(-200); s.items = s.items.slice(-200); await save(uid, s); }
  if (xp) await recordActivity(uid, why, 0, xp);
}
const back = uid => kb([btn('🔙 بازگشت', `rt:${uid}:menu`)]);

export async function retentionHub(uid) {
  return [panel('🎁 ورود، شانس و رویدادها', ['📅 <b>ورود</b> — جایزهٔ روزانه با استریک تا ۷ روز', '🎰 <b>شانس</b> — یک چرخش در روز', '📦 <b>صندوق</b> — صندوق مرموز', '🎟 <b>بلیت</b> — قرعه‌کشی هفتگی', '🏅 <b>لیگ</b> — رتبهٔ ماهانه با فعالیت', '🃏 <b>کلکسیون</b> — کارت‌های پیدا‌شده', '⚡ <b>مینی‌گیم</b> — جایزهٔ کوچک فوری (۵ بار در روز)', '🕶 <b>خلاف</b> — ریسک بالا، پاداش محدود', '🌎 <b>رویداد</b> — هدف جمعی همهٔ بازیکنان', '🗳 <b>شورا</b> — رأی‌گیری شهر']), menuKb(uid)];
}
export async function loginView(uid) {
  const u = await user(uid); if (!u) return { ok: false, message: 'پروفایل پیدا نشد.' }; const l = locked(u, 'daily'); if (l) return l;
  const d = String(tehranDay()), s = await state(uid);
  if (s.dl.date === d) return { ok: true, text: panel('📅 ورود امروز ثبت شده', [`🔥 استریک: <b>${s.dl.streak}</b> روز`, 'فردا جایزهٔ بعدی در انتظارت است.']), keyboard: back(uid) };
  if (!(await claim(`daily:${uid}:${d}`))) return { ok: false, message: 'ورود امروز ثبت شده.' };
  const s2 = await state(uid); s2.dl = { date: d, streak: s2.dl.date === String(Number(d) - 1) ? s2.dl.streak + 1 : 1 }; await save(uid, s2);
  const [money, xp, ticket] = DAILY_REWARDS[Math.min(6, s2.dl.streak - 1)];
  await pay(uid, { money, xp, ticket }, 'daily_login'); await recordActivity(uid, 'daily_login', 1, 0);
  return { ok: true, text: panel('📅 ورود روزانه', [`🔥 استریک: <b>${s2.dl.streak}</b> روز`, `🎁 پاداش: ${money ? `💰 +${faN(money)} ` : ''}${xp ? `⭐ +${xp} XP ` : ''}${ticket ? `🎟 +${ticket}` : ''}`]), keyboard: back(uid) };
}
export async function luckView(uid) {
  const u = await user(uid); if (!u) return { ok: false, message: 'پروفایل پیدا نشد.' }; const l = locked(u, 'luck'); if (l) return l;
  if (!(await claim(`luck:${uid}:${tehranDay()}`))) return { ok: true, text: panel('🎰 شانس روزانه', ['شانس امروزت را قبلاً امتحان کردی. فردا دوباره بیا!']), keyboard: back(uid) };
  const r = Math.random(); let desc;
  if (r < .48) { const m = rnd(5, 25); await pay(uid, { money: m, xp: 2 }, 'daily_luck'); desc = `💰 +${m} پول`; }
  else if (r < .78) { const x = rnd(4, 10); await pay(uid, { xp: x }, 'daily_luck'); desc = `⭐ +${x} XP`; }
  else if (r < .93) { await pay(uid, { ticket: 1, xp: 3 }, 'daily_luck'); desc = '🎟 ۱ بلیت'; }
  else if (r < .99) { await pay(uid, { item: 'قطعه پت', xp: 8 }, 'daily_luck'); desc = '🐾 قطعهٔ پت'; }
  else { await pay(uid, { card: `کارت شانس #${rnd(1, 100)}`, xp: 15 }, 'daily_luck'); desc = '🃏 کارت کمیاب'; }
  return { ok: true, text: panel('🎰 شانس روزانه', [`نتیجه: ${desc}`, 'فردا دوباره امتحان کن.']), keyboard: back(uid) };
}
export async function chestView(uid) {
  const u = await user(uid); if (!u) return { ok: false, message: 'پروفایل پیدا نشد.' }; const l = locked(u, 'mystery'); if (l) return l;
  const s = await state(uid); let tier = 'common';
  if (s.chests.legendary > 0) tier = 'legendary'; else if (s.chests.epic > 0) tier = 'epic'; else if (s.chests.rare > 0) tier = 'rare';
  if (tier === 'common') {
    if (Number(u.common_chests) > 0) { if (!(await all('UPDATE users SET common_chests=common_chests-1 WHERE id=:i AND common_chests>0 RETURNING id', { i: uid })).length) return { ok: false, message: 'صندوقی نیست.' }; }
    else if (!(await claim(`chest:${uid}:${tehranDay()}`))) return { ok: true, text: panel('📦 صندوق مرموز', ['صندوق امروزت را قبلاً باز کردی؛ با مأموریت و بازی صندوق بعدی پیدا کن.']), keyboard: back(uid) };
  } else { const s2 = await state(uid); if (s2.chests[tier] < 1) return { ok: false, message: 'صندوق نیست.' }; s2.chests[tier]--; await save(uid, s2); }
  let x = Math.random(), acc = 0, pick = CHEST_DROPS[tier].at(-1); for (const d of CHEST_DROPS[tier]) { acc += d[2]; if (x <= acc) { pick = d; break; } }
  const [typ, val] = pick; let desc;
  if (typ === 'money') { await pay(uid, { money: val, xp: 3 }, 'mystery_chest'); desc = `💰 +${faN(val)} پول`; }
  else if (typ === 'xp') { await pay(uid, { xp: val }, 'mystery_chest'); desc = `⭐ +${val} XP`; }
  else if (typ === 'ticket') { await pay(uid, { ticket: val, xp: 4 }, 'mystery_chest'); desc = `🎟 +${val} بلیت`; }
  else if (typ === 'card') { await pay(uid, { card: `کارت ${tier} #${rnd(1, 100)}`, xp: 8 }, 'mystery_chest'); desc = '🃏 کارت'; }
  else { await pay(uid, { item: `آیتم ${tier}`, xp: 6 }, 'mystery_chest'); desc = '🎁 آیتم'; }
  await recordActivity(uid, 'mystery_chest', 1, 0);
  return { ok: true, text: panel(`📦 صندوق ${tier.toUpperCase()}`, [`✨ پیدا کردی: ${desc}`]), keyboard: back(uid) };
}
export async function ticketsView(uid, enter = false) {
  const u = await user(uid); if (!u) return { ok: false, message: 'پروفایل پیدا نشد.' }; const l = locked(u, 'tickets'); if (l) return l;
  const wk = eventId(), mine = !!(await kvGet(`rt:lot:${wk}:${uid}`)), n = Number((await get("SELECT COUNT(*) AS n FROM kv WHERE k LIKE :p", { p: `rt:lot:${wk}:%` })).n || 0);
  let msg = '';
  if (enter) {
    if (mine) msg = 'این هفته قبلاً وارد قرعه‌کشی شده‌ای.';
    else if (!(await all('UPDATE users SET tickets=tickets-1 WHERE id=:i AND tickets>=1 RETURNING id', { i: uid })).length) msg = 'بلیت نداری.';
    else { await kvSet(`rt:lot:${wk}:${uid}`, 1, 0); msg = '🎟 وارد قرعه‌کشی هفته شدی!'; return ticketsView(uid).then(r => ({ ...r, message: msg })); }
  }
  const left = Number((await get('SELECT tickets FROM users WHERE id=:i', { i: uid })).tickets || 0);
  const last = await kvGet('rt:lot:last');
  return { ok: !msg || !enter, message: msg, text: panel('🎟 بلیت و قرعه‌کشی', [`بلیت تو: <b>${left}</b>`, `شرکت‌کنندهٔ این هفته: <b>${n}</b> نفر · وضعیت تو: ${mine ? '✅ ثبت‌شده' : '—'}`, `جایزه: <b>${faN(Math.max(100, n * 50))}</b> پول به یک برندهٔ تصادفی (پایان هفته)`, ...(last ? [`برندهٔ هفتهٔ قبل: ${esc(last.name)} — ${faN(last.prize)}`] : []), '', 'هر هفته با ۱ بلیت وارد قرعه‌کشی شو.']), keyboard: kb([btn('🎟 شرکت در قرعه‌کشی', `rt:${uid}:lot`, 'success')], [btn('🔙 بازگشت', `rt:${uid}:menu`)]) };
}
export async function leagueView(uid) {
  const u = await user(uid); if (!u) return { ok: false, message: 'پروفایل پیدا نشد.' }; const l = locked(u, 'league'); if (l) return l;
  const m = month(), rows = await all("SELECT k,CAST(v AS INTEGER) AS s FROM kv WHERE k LIKE :p ORDER BY s DESC LIMIT 10", { p: `lg:${m}:%` });
  const mine = Number((await get('SELECT CAST(v AS INTEGER) AS s FROM kv WHERE k=:k', { k: `lg:${m}:${uid}` }))?.s || 0);
  const rank = Number((await get("SELECT COUNT(*)+1 AS r FROM kv WHERE k LIKE :p AND CAST(v AS INTEGER)>:s", { p: `lg:${m}:%`, s: mine })).r);
  const names = {}; for (const r of rows) { const id = Number(r.k.split(':')[2]); names[id] = (await get('SELECT name FROM users WHERE id=:i', { i: id }))?.name || id; }
  return { ok: true, text: panel('🏅 لیگ بازیکنان', [`رده: <b>${leagueRank(mine)}</b>`, `امتیاز: <b>${mine}</b> · رتبه: <b>#${rank}</b> · فصل: <code>${m}</code>`, '', '🏆 <b>برترین‌ها</b>', ...(rows.length ? rows.map((r, i) => `${i + 1}. ${esc(names[Number(r.k.split(':')[2])])} — ${r.s}`) : ['هنوز کسی امتیازی ندارد.']), '', 'هر فعالیت در بازی امتیاز لیگ می‌دهد؛ هر ماه از صفر شروع می‌شود.']), keyboard: back(uid) };
}
export async function collectionView(uid) {
  const u = await user(uid); if (!u) return { ok: false, message: 'پروفایل پیدا نشد.' }; const l = locked(u, 'collection'); if (l) return l;
  const s = await state(uid), uniq = [...new Set(s.cards)];
  return { ok: true, text: panel('🃏 کلکسیون', [`پیشرفت: <b>${uniq.length}/100</b>`, '', ...(uniq.length ? uniq.slice(-20).map(c => `• ${esc(c)}`) : ['هنوز کارتی پیدا نکردی.']), ...(s.items.length ? ['', `🎁 آیتم‌ها: ${s.items.length}`] : [])]), keyboard: back(uid) };
}
export async function miniStart(uid) {
  const u = await user(uid); if (!u) return { ok: false, message: 'پروفایل پیدا نشد.' }; const l = locked(u, 'minigame'); if (l) return l;
  const used = Number((await kvGet(`rt:mini:${tehranDay()}:${uid}`)) || 0); if (used >= 5) return { ok: true, text: panel('⚡ مینی‌گیم', ['سهمیهٔ امروزت (۵ بار) تمام شد. فردا برگرد!']), keyboard: back(uid) };
  const games = ['🪙 شیر یا خط', '🔢 حدس عدد', '🃏 کارت شانس', '⚡ واکنش سریع', '🎯 هدف‌گیری'], g = games[rnd(0, 4)];
  await kvSet(`rt:minig:${uid}`, { ans: rnd(1, 3), t: now() }, 300);
  return { ok: true, text: panel(g, ['یک انتخاب بزن؛ جایزهٔ کوچک ولی فوری است.', `امروز: ${used}/۵`]), keyboard: kb([1, 2, 3].map(i => btn(['1️⃣', '2️⃣', '3️⃣'][i - 1], `rt:${uid}:mp:${i}`)), [btn('🔙 بازگشت', `rt:${uid}:menu`)]) };
}
export async function miniPick(uid, pick) {
  const st = await kvGet(`rt:minig:${uid}`); if (!st) return { ok: false, message: 'این مینی‌گیم تمام شده؛ دوباره شروع کن.' };
  if (!(await all('DELETE FROM kv WHERE k=:k RETURNING k', { k: `rt:minig:${uid}` })).length) return { ok: false, message: 'قبلاً انتخاب کرده‌ای.' };
  const dk = `rt:mini:${tehranDay()}:${uid}`; await all('INSERT INTO kv(k,v,until) VALUES(:k,\'1\',0) ON CONFLICT(k) DO UPDATE SET v=CAST(CAST(kv.v AS INTEGER)+1 AS TEXT) RETURNING v', { k: dk });
  const win = Number(pick) === st.ans; let d;
  if (win) { const m = rnd(8, 25); await pay(uid, { money: m, xp: 3 }, 'minigame'); d = `🎉 درست بود! 💰 +${m} و ⭐ +3 XP`; } else { await pay(uid, { xp: 1 }, 'minigame'); d = `😅 نشد؛ جواب ${st.ans} بود. ⭐ +1 XP`; }
  await recordActivity(uid, 'game_finish', 1, 0);
  return { ok: true, message: win ? 'برنده شدی!' : 'نشد!', text: panel('⚡ نتیجهٔ مینی‌گیم', [d]), keyboard: kb([btn('⚡ دوباره', `rt:${uid}:mini`, 'success')], [btn('🔙 بازگشت', `rt:${uid}:menu`)]) };
}
export async function crimeView(uid, pick = '') {
  const u = await user(uid); if (!u) return { ok: false, message: 'پروفایل پیدا نشد.' }; const l = locked(u, 'crime'); if (l) return l;
  const cd = Number((await kvGet(`rt:crime:${uid}`)) || 0);
  if (!pick) return cd > now() ? { ok: true, text: panel('🕶 کارهای خلاف', [`هنوز ${Math.max(1, Math.ceil((cd - now()) / 60))} دقیقه تا مأموریت بعدی مانده.`]), keyboard: back(uid) }
    : { ok: true, text: panel('🕶 کارهای خلاف', ['ریسک بالا، پاداش محدود.', 'موفقیت: پول و XP · شکست: جریمه و ۳۰ دقیقه انتظار.']), keyboard: kb([btn('🕶 جیب‌بری', `rt:${uid}:cr:pick`, 'danger'), btn('📦 حمل بار', `rt:${uid}:cr:cargo`)], [btn('🔙 بازگشت', `rt:${uid}:menu`)]) };
  if (cd > now()) return { ok: false, message: 'هنوز زمان مأموریت بعدی نرسیده.' };
  if (!(await all("INSERT INTO kv(k,v,until) VALUES(:k,:v,0) ON CONFLICT(k) DO UPDATE SET v=:v WHERE CAST(kv.v AS INTEGER)<=:n RETURNING k", { k: `rt:crime:${uid}`, v: String(now() + 1800), n: now() })).length) return { ok: false, message: 'هم‌زمان انجام شد.' };
  const p = pick === 'pick' ? .45 : .7, ok = Math.random() < p;
  if (ok) { const m = pick === 'pick' ? rnd(40, 120) : rnd(20, 60); await pay(uid, { money: m, xp: 5 }, 'crime'); return { ok: true, text: panel('🕶 موفق!', [`💰 +${m} · ⭐ +5 XP`, 'مأموریت بعدی ۳۰ دقیقه دیگر.']), keyboard: back(uid) }; }
  const fine = Math.min(Number(u.money), rnd(30, 60)); if (fine > 0) await spendMoney(uid, fine, 'retention:crime_fine');
  return { ok: true, text: panel('🚨 گیر افتادی!', [`جریمه: 💸 ${fine}`, 'مأموریت بعدی ۳۰ دقیقه دیگر.']), keyboard: back(uid) };
}
export async function eventView(uid) {
  const u = await user(uid); if (!u) return { ok: false, message: 'پروفایل پیدا نشد.' }; const l = locked(u, 'global_event'); if (l) return l;
  const ev = eventMeta(), prog = Math.min(ev.target, Number((await get('SELECT CAST(v AS INTEGER) AS n FROM kv WHERE k=:k', { k: `ge:${ev.id}` }))?.n || 0)), pct = Math.min(100, Math.floor(prog * 100 / ev.target)), left = Math.max(0, Math.ceil((ev.ends - now()) / 86400));
  const done = prog >= ev.target, got = await kvGet(`rt:ge:${ev.id}:${uid}`);
  return { ok: true, text: panel(`🌎 ${esc(ev.title)}`, [`پیشرفت شهر: <b>${faN(prog)}/${faN(ev.target)}</b> (${pct}٪)`, `زمان باقی‌مانده: ${left} روز`, '', done ? (got ? '✅ جایزه را گرفته‌ای.' : '🎉 هدف پر شد! جایزه را بگیر.') : 'هر فعالیت تو سهمی در جایزهٔ جمعی دارد.']), keyboard: kb(...(done && !got ? [[btn('🎁 دریافت جایزه', `rt:${uid}:geclaim`, 'success')]] : []), [btn('🔙 بازگشت', `rt:${uid}:menu`)]) };
}
export async function eventClaim(uid) {
  const ev = eventMeta(), prog = Number((await get('SELECT CAST(v AS INTEGER) AS n FROM kv WHERE k=:k', { k: `ge:${ev.id}` }))?.n || 0);
  if (prog < ev.target) return { ok: false, message: 'هدف هنوز پر نشده.' };
  if (!(await claim(`ge:${ev.id}:${uid}`))) return { ok: false, message: 'جایزه را قبلاً گرفته‌ای.' };
  await kvSet(`rt:ge:${ev.id}:${uid}`, 1, 0); await pay(uid, { money: 200, xp: 30, ticket: 1 }, 'global_event');
  return { ok: true, message: '🎁 +200 پول، +30 XP، +1 بلیت' };
}
const VOTES = [['مالیات غذا', ['۵٪', '۱۰٪', '۱۵٪']], ['ساعت کار بازار', ['صبح', 'عصر', 'شب']], ['بودجهٔ شهر', ['پارک', 'مدرسه', 'بیمارستان']]];
export async function voteView(uid, choose = -1) {
  const u = await user(uid); if (!u) return { ok: false, message: 'پروفایل پیدا نشد.' }; const l = locked(u, 'city_vote'); if (l) return l;
  const id = Math.floor(now() / (3 * 86400)), [title, opts] = VOTES[id % VOTES.length];
  if (choose >= 0 && choose < opts.length) { const r = await all("INSERT INTO kv(k,v,until) VALUES(:k,:v,0) ON CONFLICT(k) DO NOTHING RETURNING k", { k: `rt:vote:${id}:${uid}`, v: String(choose) }); if (!r.length) return { ...(await voteView(uid)), message: 'قبلاً رأی داده‌ای.' }; await recordActivity(uid, 'social', 1, 2); }
  const mine = await get('SELECT v FROM kv WHERE k=:k', { k: `rt:vote:${id}:${uid}` }), counts = [];
  for (let i = 0; i < opts.length; i++) counts.push(Number((await get('SELECT COUNT(*) AS n FROM kv WHERE k LIKE :p AND v=:v', { p: `rt:vote:${id}:%`, v: String(i) })).n || 0));
  return { ok: true, text: panel('🗳 شورای شهر', [esc(title), mine ? `✅ رأی تو: <b>${esc(opts[Number(mine.v)])}</b>` : 'انتخاب خود را ثبت کن (هر نفر یک رأی):', '', ...opts.map((o, i) => `${o}: <b>${counts[i]}</b> رأی`)]), keyboard: kb(opts.map((o, i) => btn(`${o} (${counts[i]})`, `rt:${uid}:vt:${i}`, mine ? '' : 'primary')), [btn('🔙 بازگشت', `rt:${uid}:menu`)]) };
}
/** قرعه‌کشی پایان هفته (از tick فراخوانی می‌شود؛ idempotent با claim) */
export async function retentionTick(send) {
  const prev = eventId() - 1; if (prev < 0 || !(await claim(`lotdraw:${prev}`))) return;
  const rows = await all('SELECT k FROM kv WHERE k LIKE :p', { p: `rt:lot:${prev}:%` }); if (!rows.length) return;
  const w = Number(rows[rnd(0, rows.length - 1)].k.split(':')[3]), prize = Math.max(100, rows.length * 50);
  await creditMoney(w, prize, 'retention:lottery'); const nm = (await get('SELECT name FROM users WHERE id=:i', { i: w }))?.name || String(w);
  await kvSet('rt:lot:last', { name: nm, prize }, 0); try { await send(w, `🎟 تبریک! برندهٔ قرعه‌کشی هفته شدی: 💰 +${faN(prize)}`); } catch { /* */ }
}
const WORDS = { 'ورود': loginView, 'ورودروزانه': loginView, 'ورود روزانه': loginView, 'شانس': luckView, 'صندوق': chestView, 'بلیت': uid => ticketsView(uid), 'لیگ': leagueView, 'کلکسیون': collectionView, 'مینی‌گیم': miniStart, 'مینی گیم': miniStart, 'خلاف': uid => crimeView(uid), 'رویداد': eventView, 'شورا': uid => voteView(uid) };
export const retentionWords = Object.keys(WORDS).concat(['جایزه', 'هدایا']);
export async function retentionCommand(uid, word) {
  if (word === 'جایزه' || word === 'هدایا') return retentionHub(uid);
  const f = WORDS[word]; if (!f) return null; const r = await f(uid); return r.text ? [r.text, r.keyboard] : [panel('🔒', [r.message || '—']), null];
}
export async function retentionCallback(q) {
  const [kind, owner, act, x] = String(q.data || '').split(':'); if (kind !== 'rt') return { handled: false };
  const uid = q.from.id; if (Number(owner) !== uid) return { handled: true, message: 'این پنل برای تو نیست.', alert: true };
  let r;
  switch (act) {
    case 'menu': { const [text, keyboard] = await retentionHub(uid); return { handled: true, text, keyboard }; }
    case 'login': r = await loginView(uid); break; case 'luck': r = await luckView(uid); break; case 'chest': r = await chestView(uid); break;
    case 'tickets': r = await ticketsView(uid); break; case 'lot': r = await ticketsView(uid, true); break; case 'league': r = await leagueView(uid); break; case 'coll': r = await collectionView(uid); break;
    case 'mini': r = await miniStart(uid); break; case 'mp': r = await miniPick(uid, x); break; case 'crime': r = await crimeView(uid); break; case 'cr': r = await crimeView(uid, x); break;
    case 'event': r = await eventView(uid); break; case 'geclaim': { const c = await eventClaim(uid); r = { ...(await eventView(uid)), message: c.message, ok: c.ok }; break; }
    case 'vote': r = await voteView(uid); break; case 'vt': r = await voteView(uid, Number(x)); break; default: return { handled: false };
  }
  return { handled: true, message: r.message || '', alert: r.ok === false, text: r.text, keyboard: r.keyboard };
}
