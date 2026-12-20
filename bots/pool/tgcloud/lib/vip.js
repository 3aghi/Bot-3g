/**
 * لابی نقش‌آفرینی ساقی‌پول (پورت vip_games.py): «جاسوس» و «مافیا شهروند» (۳ تا ۱۵ نفر، ورودی ۱ الماس).
 * نقش‌ها و عملیات شب در پیوی؛ بحث و رأی در گروه. مهلت‌ها با tick و هر تعامل بعدی بررسی می‌شود.
 * استخر ورودی‌ها (جمع الماس‌ها) بین برندگان تقسیم می‌شود؛ مالک/مدیر ربات رایگان بازی می‌کند.
 * ساده‌سازی نسبت به پایتون: نوبت‌های گفتار جداگانه و پاک‌کردن پیام خارج از نوبت ندارد (بحث آزاد تا شروع رأی‌گیری).
 */
import { all, get, run, now, esc, btn, kb, panel, tg, send, kvGet, kvSet, kvDel, randomChars } from './kit.js';
import { auditLedger } from './economy.js';
import { isAdmin } from './owner.js';

export const SPY_WORDS = [['کافه', 'اگر امروز وارد این مکان شوی، اولین چیزی که توجهت را جلب می‌کند چیست؟'], ['دریا', 'اگر این موضوع را در یک سفر ببینی، چه چیزی کنارش می‌بینی؟'], ['مدرسه', 'چه چیزی باعث می‌شود آدم‌ها در اینجا بیشتر حواسشان جمع باشد؟'], ['باران', 'اگر این اتفاق شروع شود، مردم معمولاً دنبال چه چیزی می‌گردند؟'], ['فرودگاه', 'وقتی اینجا هستی، چه چیزی را بیشتر از همه چک می‌کنی؟'], ['باغ وحش', 'در اینجا دیدن چه چیزی برایت جذاب‌تر است؟'], ['پیتزا', 'اگر این را سفارش بدهی، چه چیزی کنارش می‌خواهی؟'], ['سینما', 'چه چیزی می‌تواند تجربه اینجا را خراب کند؟'], ['بانک', 'وقتی وارد اینجا می‌شوی، معمولاً دنبال چه کاری هستی؟'], ['بیمارستان', 'کدام بخش اینجا معمولاً برای مردم مهم‌تر است؟'], ['هتل', 'قبل از ماندن در اینجا چه چیزی را بررسی می‌کنی؟'], ['فوتبال', 'در این موضوع کدام اتفاق می‌تواند همه را هیجان‌زده کند؟'], ['عروسی', 'در این مراسم چه چیزی معمولاً بیشتر دیده می‌شود؟'], ['رستوران', 'اگر اینجا باشی، چه چیزی می‌تواند انتخابت را عوض کند؟'], ['کتابخانه', 'در اینجا چه چیزی نباید مزاحم دیگران شود؟'], ['پارک', 'چه زمانی اینجا شلوغ‌تر می‌شود؟'], ['تاکسی', 'قبل از سوار شدن چه چیزی را ترجیح می‌دهی بدانی؟'], ['کنسرت', 'چه چیزی باعث می‌شود این تجربه بهتر شود؟'], ['بازار', 'در اینجا معمولاً دنبال چه چیزی می‌گردی؟'], ['ساحل', 'چه چیزی می‌تواند حال و هوای اینجا را عوض کند؟']];
const MAFIA = new Set(['پدرخوانده', 'مافیا', 'دکتر لکتر', 'مذاکره کننده']);
export const roleSet = n => {
  const m = Math.max(1, Math.ceil(n / 3)), mafia = ['پدرخوانده', ...Array(Math.max(0, m - 1)).fill('مافیا')];
  if (m >= 3) mafia[mafia.length - 1] = 'دکتر لکتر'; if (m >= 4) mafia[mafia.length - 1] = 'مذاکره کننده'; if (m >= 5) mafia[mafia.length - 2] = 'دکتر لکتر';
  const city = []; for (const r of ['دکتر', 'کارآگاه', 'تک تیر انداز', 'خبرنگار']) if (city.length < Math.max(0, n - m - 1)) city.push(r);
  while (city.length < n - m) city.push('شهروند ساده');
  return [...mafia, ...city].slice(0, n);
};
const HELP = { 'پدرخوانده': '👑 شات اصلی شب را انتخاب کن. استعلام کارآگاه روی تو منفی است.', 'مافیا': '🔫 همراه تیم مافیا هستی. اگر پدرخوانده زنده نباشد شات را انتخاب می‌کنی.', 'دکتر لکتر': '🩺 هر شب یکی از مافیا را نجات بده.', 'مذاکره کننده': '🤝 شهروند ساده را (پس از مرگ یکی از مافیا) به مافیا تبدیل کن.', 'شهروند ساده': '🏘️ در روز صحبت و رأی بده.', 'تک تیر انداز': '🎯 هر شب یک هدف انتخاب کن؛ شلیک اشتباه (به شهروند) خودت را هم می‌کشد.', 'کارآگاه': '🔎 هر شب یک نفر را استعلام کن؛ پدرخوانده منفی نشان داده می‌شود.', 'دکتر': '🩺 هر شب یک بازیکن را نجات بده.', 'خبرنگار': '📰 هر شب بررسی کن یک نفر مذاکره شده یا نه.' };
const ACTION = { 'تک تیر انداز': 'sniper', 'دکتر': 'doctor', 'دکتر لکتر': 'lecter', 'کارآگاه': 'detective', 'خبرنگار': 'reporter', 'مذاکره کننده': 'negotiate' };
const ACT_LABEL = { sniper: '🎯 شلیک', doctor: '🩺 نجات', lecter: '🩺 نجات مافیا', detective: '🔎 استعلام', reporter: '📰 بررسی', negotiate: '🤝 مذاکره', mafiashot: '🔫 شات مافیا' };
const nm = (id, p) => `<a href="tg://user?id=${id}">${esc(p?.name || 'بازیکن')}</a>`;
const TYPE = { spy: '🕵️ جاسوس', mafia: '🔫 مافیا شهروند' };
const gkey = g => `vg:${g}`, ckey = c => `vgc:${c}`;
const ld = g => kvGet(gkey(g)), sv = g => kvSet(gkey(g.id), g, 7200);
const alive = g => Object.entries(g.players).filter(([, p]) => p.alive !== false);
const pbuttons = (g, prefix, list, ex) => { const rows = []; let r = []; for (const [id, p] of list) { if (id === ex) continue; r.push(btn(String(p.name).slice(0, 18), `${prefix}:${id}`)); if (r.length === 2) { rows.push(r); r = []; } } if (r.length) rows.push(r); return rows; };
const dm = (uid, text, k) => send(uid, text, k);

// ── لابی ──
const lobbyText = g => panel(`${TYPE[g.type]} — لابی`, [`💎 ورودی: <b>${g.stake} الماس برای هر نفر</b>`, `👥 بازیکنان: <b>${Object.keys(g.players).length}/${g.max}</b>`, '', ...(Object.entries(g.players).map(([i, p]) => `• ${nm(i, p)}`)), ...(Object.keys(g.players).length ? [] : ['—'])], 'ظرفیت که کامل شد بازی خودکار شروع می‌شود؛ سازنده می‌تواند زودتر (از ۳ نفر) شروع کند. نقش‌ها در پیوی ربات می‌آید، پس همه باید ربات را استارت کرده باشند.');
const lobbyKb = g => kb([btn('➕ ورود', `vg:${g.id}:j`, 'success'), btn('🚪 خروج', `vg:${g.id}:l`)], [3, 6, 9, 12, 15].map(n => btn(`${n} نفر`, `vg:${g.id}:m:${n}`)), [btn('▶️ شروع', `vg:${g.id}:s`, 'success'), btn('🚫 لغو', `vg:${g.id}:x`, 'danger')]);
export const lobbyMenu = () => ({ text: panel('🎭 بازی‌های نقش‌آفرینی ساقی', ['🕵️ <b>جاسوس</b> — ۳ تا ۱۵ نفر؛ جاسوس کلمه را نمی‌داند', '🔫 <b>مافیا شهروند</b> — ۳ تا ۱۵ نفر؛ شب/روز با نقش‌های مخفی', '', '💎 ورودی هر بازیکن: <b>۱ الماس</b>؛ استخر بین برندگان تقسیم می‌شود.', '🗣 حرف‌زدن و رأی‌گیری در گروه؛ نقش‌ها و عملیات مخفی در پیوی ربات.'], 'برای ساخت لابی یکی را انتخاب کن.'), keyboard: kb([btn('🕵️ جاسوس', 'vg:new:c:spy', 'success'), btn('🔫 مافیا', 'vg:new:c:mafia', 'success')]) });
async function create(chat, uid, name, type) {
  if (await kvGet(ckey(chat))) return null;
  const id = randomChars('abcdefghjkmnpqrstuvwxyz23456789', 6);
  const g = { id, type, chat, by: uid, state: 'lobby', stake: 1, max: 15, players: { [uid]: { name, alive: true } }, exp: now() + 600 };
  await sv(g); await kvSet(ckey(chat), id, 7200); return g;
}
async function endGame(g, winners, text) {
  g.state = 'done'; await kvDel(gkey(g.id)); await kvDel(ckey(g.chat));
  const paying = Object.keys(g.players).filter(i => !(g.free || []).includes(i)), pot = paying.length * g.stake;
  const w = winners.filter(i => g.players[i]); const each = w.length ? Math.floor(pot / w.length) : 0;
  if (each > 0) for (const i of w) { await run('UPDATE users SET diamonds=diamonds+:a WHERE id=:i', { a: each, i: Number(i) }); await auditLedger(Number(i), 'diamonds', each, 'vip_prize'); }
  const roles = Object.entries(g.players).map(([i, p]) => `• ${nm(i, p)} — <b>${esc(p.role || (g.spies?.includes(i) ? 'جاسوس' : 'شهروند'))}</b>`);
  await send(g.chat, panel(`🏁 پایان ${TYPE[g.type]}`, [text, each ? `💎 جایزهٔ هر برنده: <b>${each}</b>` : '', '', '🎭 نقش‌ها:', ...roles]));
  for (const i of Object.keys(g.players)) await dm(i, `🏁 <b>${TYPE[g.type]} تمام شد.</b>\n${text}`);
}

async function start(g, uid) {
  const ids = Object.keys(g.players);
  if (ids.length < 3 || ids.length > 15) return { alert: '❌ تعداد بازیکن باید بین ۳ تا ۱۵ باشد.' };
  const blocked = []; for (const i of ids) if (!(await tg('sendChatAction', { chat_id: Number(i), action: 'typing' })).ok) blocked.push(i);
  if (blocked.length) return { alert: '⚠️ این بازیکنان هنوز ربات را در پیوی استارت نکرده‌اند: ' + blocked.map(i => g.players[i].name).join('، ') };
  g.free = []; const paid = [];
  for (const i of ids) {
    if (await isAdmin(Number(i))) { g.free.push(i); continue; }
    const r = await all('UPDATE users SET diamonds=diamonds-:s WHERE id=:i AND diamonds>=:s RETURNING id', { s: g.stake, i: Number(i) });
    if (!r.length) { for (const p of paid) await run('UPDATE users SET diamonds=diamonds+:s WHERE id=:i', { s: g.stake, i: Number(p) }); return { alert: `❌ ${g.players[i].name} الماس کافی ندارد.` }; }
    paid.push(i); await auditLedger(Number(i), 'diamonds', -g.stake, 'vip_stake');
  }
  g.state = 'playing'; g.exp = now() + 7200;
  if (g.type === 'spy') await startSpy(g); else await startMafia(g);
  return {};
}

// ── جاسوس ──
async function startSpy(g) {
  const ids = Object.keys(g.players), n = Math.max(1, Math.floor(ids.length / 3)), sh = [...ids].sort(() => Math.random() - 0.5);
  g.spies = sh.slice(0, n); const [word, q] = SPY_WORDS[Math.floor(Math.random() * SPY_WORDS.length)]; g.word = word; g.q = q; g.round = 1; g.phase = 'talk'; g.deadline = now() + 180;
  for (const i of ids) await dm(i, `🎭 <b>جاسوس شروع شد</b>\n\n${g.spies.includes(i) ? '🕵️ <b>تو جاسوسی.</b> کلمه برای تو ارسال نشده؛ از جواب بقیه بفهم موضوع چیست بدون اینکه لو بروی.' : `🧩 <b>کلمهٔ محرمانهٔ تو:</b> <code>${esc(word)}</code>\nاین کلمه را در گروه مستقیم نگو.`}`);
  await sv(g); await spyTalk(g);
}
const spyTalk = g => send(g.chat, panel(`🕵️ جاسوس — راند ${g.round} از ۳`, [`🗣 سؤال راند: <b>${esc(g.q)}</b>`, '', 'هر بازیکن زنده یک جواب کوتاه (بدون گفتن کلمه) در گروه بنویسد.', '👥 زنده‌ها: ' + alive(g).map(([i, p]) => nm(i, p)).join('، '), '⏱ تا ۳ دقیقه یا زدن دکمه، رأی‌گیری شروع می‌شود.']), kb([btn('🗳 شروع رأی‌گیری', `vg:${g.id}:sv`, 'success')]));
async function spyVoteStart(g) { g.phase = 'vote'; g.votes = {}; g.deadline = now() + 60; await sv(g); await send(g.chat, panel(`🗳 رأی‌گیری راند ${g.round}`, ['به کسی که بیشتر مشکوکی رأی بده؛ هر بازیکن زنده یک رأی.', '⏱ ۶۰ ثانیه']), kb(...pbuttons(g, `vg:${g.id}:sp`, alive(g)))); }
async function spyResolve(g) {
  const cnt = {}; for (const t of Object.values(g.votes || {})) cnt[t] = (cnt[t] || 0) + 1;
  const top = Math.max(0, ...Object.values(cnt)), cand = Object.keys(cnt).filter(k => cnt[k] === top);
  if (!cand.length) { g.round++; if (g.round > 3) return endGame(g, g.spies, '🕵️ <b>جاسوس برنده شد!</b> کسی رأی نداد.'); g.phase = 'talk'; g.q = SPY_WORDS[Math.floor(Math.random() * SPY_WORDS.length)][1]; g.deadline = now() + 180; await sv(g); return spyTalk(g); }
  const sus = cand[Math.floor(Math.random() * cand.length)]; g.players[sus].alive = false;
  const all_ = Object.keys(g.players), citizens = all_.filter(i => !g.spies.includes(i));
  if (g.spies.includes(sus)) return endGame(g, citizens, `🏆 <b>شهروندان برنده شدند!</b> جاسوس پیدا شد: ${nm(sus, g.players[sus])}`);
  if (alive(g).length <= 2 || g.round >= 3) return endGame(g, g.spies, `🕵️ <b>جاسوس برنده شد!</b> ${nm(sus, g.players[sus])} بی‌گناه بود.`);
  g.round++; g.phase = 'talk'; g.q = SPY_WORDS[Math.floor(Math.random() * SPY_WORDS.length)][1]; g.deadline = now() + 180; await sv(g);
  await send(g.chat, `🚪 ${nm(sus, g.players[sus])} از بازی خارج شد (جاسوس نبود).`); await spyTalk(g);
}

// ── مافیا ──
async function startMafia(g) {
  const ids = Object.keys(g.players), roles = roleSet(ids.length).sort(() => Math.random() - 0.5);
  ids.forEach((i, k) => { g.players[i].role = roles[k]; g.players[i].alive = true; });
  g.night = 1; g.day = 1;
  for (const i of ids) await dm(i, `🎭 <b>مافیا شروع شد</b>\nنقش تو: <b>${g.players[i].role}</b>\n${HELP[g.players[i].role]}${MAFIA.has(g.players[i].role) ? '\n\n👥 هم‌تیمی‌ها: ' + ids.filter(x => MAFIA.has(g.players[x].role) && x !== i).map(x => esc(g.players[x].name)).join('، ') : ''}`);
  await send(g.chat, panel('🔫 مافیا شهروند شروع شد', [`👥 ${ids.length} بازیکن · 🔫 ${ids.filter(i => MAFIA.has(g.players[i].role)).length} مافیا`, 'نقش‌ها در پیوی ارسال شد. شب اول شروع می‌شود…']));
  await night(g);
}
const alRole = (g, r) => alive(g).some(([, p]) => p.role === r);
const mActive = (g, p) => { if (p.role === 'پدرخوانده' || (p.role === 'مافیا' && !alRole(g, 'پدرخوانده'))) return 'mafiashot'; return ACTION[p.role] || null; };
async function night(g) {
  g.phase = 'night'; g.acts = {}; g.deadline = now() + 90;
  for (const [i, p] of alive(g)) { const a = mActive(g, p); if (a) await dm(i, `🌙 <b>شب ${g.night}</b>\nنقش: <b>${p.role}</b>\nعملیاتت را انتخاب کن (۹۰ ثانیه).`, kb([btn(ACT_LABEL[a], `vg:${g.id}:na:${a}`, 'primary')], [btn('⏭ رد شدن', `vg:${g.id}:nk`)])); }
  g.need = alive(g).filter(([, p]) => mActive(g, p)).map(([i]) => i);
  await sv(g); await send(g.chat, `🌙 <b>شب ${g.night} شد.</b> نقش‌های شب در پیوی عمل می‌کنند.`);
  if (!g.need.length) await resolveNight(g);
}
const mEnd = g => { const a = alive(g), m = a.filter(([, p]) => MAFIA.has(p.role)).length; return m === 0 || m >= a.length - m; };
async function resolveNight(g) {
  const P = g.players, kills = [], saves = new Set(); let nego = null;
  for (const [i, a] of Object.entries(g.acts)) {
    const role = P[i].role, t = a.target; if (!t || !P[t]) continue;
    if (a.action === 'mafiashot' && MAFIA.has(role)) kills.push(t);
    else if (a.action === 'sniper' && role === 'تک تیر انداز' && P[t].role !== 'پدرخوانده') { kills.push(t); if (!MAFIA.has(P[t].role)) kills.push(i); }
    else if (a.action === 'doctor' && role === 'دکتر') saves.add(t);
    else if (a.action === 'lecter' && role === 'دکتر لکتر' && MAFIA.has(P[t].role)) saves.add(t);
    else if (a.action === 'negotiate' && role === 'مذاکره کننده' && P[t].role === 'شهروند ساده') nego = t;
    else if (a.action === 'detective' && role === 'کارآگاه') await dm(i, `🔎 استعلام ${esc(P[t].name)}: <b>${P[t].role === 'پدرخوانده' ? 'منفی (شهروند)' : MAFIA.has(P[t].role) ? 'مافیا' : 'شهروند'}</b>`);
    else if (a.action === 'reporter' && role === 'خبرنگار') await dm(i, `📰 ${esc(P[t].name)}: <b>${P[t].negotiated ? 'مذاکره شده است' : 'مذاکره نشده'}</b>`);
  }
  const dead = []; for (const t of kills) { if (saves.has(t) || P[t].alive === false) continue; P[t].alive = false; dead.push(t); }
  if (nego && alRole(g, 'مذاکره کننده') && P[nego].alive !== false && Object.values(P).some(p => p.alive === false && MAFIA.has(p.role))) { P[nego].role = 'مافیا'; P[nego].negotiated = true; await dm(nego, '🤝 <b>مذاکره شدی.</b> از این لحظه عضو مافیا هستی.'); }
  if (mEnd(g)) return mafiaEnd(g);
  g.phase = 'day'; g.deadline = now() + 120; await sv(g);
  await send(g.chat, panel(`🌅 روز ${g.day} شروع شد`, [`💀 نتیجهٔ شب: ${dead.length ? dead.map(i => nm(i, P[i])).join('، ') : 'امشب کسی حذف نشد.'}`, '👥 زنده‌ها: ' + alive(g).map(([i, p]) => nm(i, p)).join('، '), '🗣 بحث آزاد؛ تا ۲ دقیقه یا زدن دکمه، رأی‌گیری شروع می‌شود.']), kb([btn('🗳 شروع رأی‌گیری', `vg:${g.id}:dv`, 'success')]));
}
async function dayVote(g) { g.phase = 'vote'; g.votes = {}; g.deadline = now() + 60; await sv(g); await send(g.chat, panel('🗳 رأی‌گیری روز', ['به کسی که فکر می‌کنی مافیاست رأی بده؛ هر بازیکن زنده یک رأی. ⏱ ۶۰ ثانیه']), kb(...pbuttons(g, `vg:${g.id}:dp`, alive(g)))); }
async function dayResolve(g) {
  const cnt = {}; for (const t of Object.values(g.votes || {})) cnt[t] = (cnt[t] || 0) + 1;
  const top = Math.max(0, ...Object.values(cnt)), cand = Object.keys(cnt).filter(k => cnt[k] === top);
  if (cand.length) { const t = cand[Math.floor(Math.random() * cand.length)]; g.players[t].alive = false; await send(g.chat, `🚪 ${nm(t, g.players[t])} از شهر خارج شد.\n🎭 نقش: <b>${g.players[t].role}</b>`); if (mEnd(g)) return mafiaEnd(g); }
  g.night++; g.day++; await night(g);
}
function mafiaEnd(g) { const m = alive(g).filter(([, p]) => MAFIA.has(p.role)).length, ids = Object.keys(g.players); return m === 0 ? endGame(g, ids.filter(i => !MAFIA.has(g.players[i].role)), '🏆 <b>شهروندان برنده شدند!</b>') : endGame(g, ids.filter(i => MAFIA.has(g.players[i].role)), '🔫 <b>مافیا برنده شد!</b>'); }

// ── مهلت‌ها ──
export async function check(g) {
  if (!g || g.state !== 'playing' || now() < (g.deadline || 0)) return false;
  g.deadline = now() + 1e6; await sv(g);
  if (g.type === 'spy') { g.phase === 'talk' ? await spyVoteStart(g) : await spyResolve(g); }
  else if (g.phase === 'night') await resolveNight(g); else if (g.phase === 'day') await dayVote(g); else await dayResolve(g);
  return true;
}
export async function vipTick() {
  for (const r of await all("SELECT k FROM kv WHERE k LIKE 'vg:%' AND k NOT LIKE 'vgc:%'")) { const g = await kvGet(r.k); if (!g) continue; if (g.state === 'lobby' && now() > g.exp) { await kvDel(r.k); await kvDel(ckey(g.chat)); await send(g.chat, '⌛ لابی منقضی شد.'); } else await check(g); }
}
export async function vipCommand(m) {
  const chat = m.chat.id; if (!(m.chat.type === 'group' || m.chat.type === 'supergroup')) return { text: '🎭 این بازی‌ها فقط داخل گروه هستند.' };
  return lobbyMenu();
}

export async function vipCallback(q) {
  const [, gid, act, a, b] = String(q.data).split(':'), uid = String(q.from.id), name = String(q.from.first_name || uid).slice(0, 30), chat = q.message?.chat?.id;
  const R = (message, alert = true, extra = {}) => ({ handled: true, message, alert, ...extra });
  if (gid === 'new') {
    if (!(await tg('getChatMember', { chat_id: chat, user_id: q.from.id })).ok) return R('خطا');
    const g = await create(chat, uid, name, a === 'mafia' ? 'mafia' : 'spy'); if (!g) return R('⚠️ در این گروه لابی فعال است.');
    return { handled: true, message: '', text: lobbyText(g), keyboard: lobbyKb(g) };
  }
  const g = await ld(gid); if (!g) return R('این بازی تمام شده یا منقضی شده است.');
  if (g.state === 'playing') await check(g);
  const lobbyView = async () => { await sv(g); return { handled: true, message: '', text: lobbyText(g), keyboard: lobbyKb(g) }; };
  if (act === 'j') { if (g.state !== 'lobby') return R('بازی شروع شده است.'); if (g.players[uid]) return R('قبلاً وارد شده‌ای.'); if (Object.keys(g.players).length >= g.max) return R('لابی پر است.'); g.players[uid] = { name, alive: true }; await run('INSERT OR IGNORE INTO users(id,name,calc,created_at) VALUES(:i,:n,:t,:t)', { i: Number(uid), n: name, t: now() });
    if (Object.keys(g.players).length >= g.max) { const r = await start(g, uid); if (r.alert) { await sv(g); return R(r.alert); } return { handled: true, message: 'بازی شروع شد', text: '▶️ بازی شروع شد.', keyboard: kb() }; } return lobbyView(); }
  if (act === 'l') { if (g.state !== 'lobby' || !g.players[uid]) return R('امکان خروج نیست.'); delete g.players[uid]; if (!Object.keys(g.players).length) { await kvDel(gkey(g.id)); await kvDel(ckey(g.chat)); return { handled: true, message: '', text: '🚫 لابی بسته شد.', keyboard: kb() }; } if (g.by === uid) g.by = Object.keys(g.players)[0]; return lobbyView(); }
  if (act === 'm') { if (g.state !== 'lobby' || uid !== g.by) return R('فقط سازنده.'); const n = Number(a); if (![3, 6, 9, 12, 15].includes(n) || n < Object.keys(g.players).length) return R('ظرفیت نامعتبر است.'); g.max = n; return lobbyView(); }
  if (act === 'x') { if (uid !== g.by && !(await isAdmin(Number(uid)))) return R('فقط سازنده.'); await kvDel(gkey(g.id)); await kvDel(ckey(g.chat)); return { handled: true, message: 'لغو شد', text: '🚫 بازی لغو شد.', keyboard: kb() }; }
  if (act === 's') { if (g.state !== 'lobby') return R('قبلاً شروع شده.'); if (uid !== g.by) return R('فقط سازنده می‌تواند شروع کند.'); const r = await start(g, uid); if (r.alert) return R(r.alert); return { handled: true, message: 'شروع شد', text: '▶️ بازی شروع شد.', keyboard: kb() }; }
  if (g.state !== 'playing') return R('بازی در حال اجرا نیست.');
  const me = g.players[uid]; if (!me || me.alive === false) return R('فقط بازیکن زنده.');
  if (act === 'sv' && g.type === 'spy' && g.phase === 'talk') { await spyVoteStart(g); return R('', false); }
  if (act === 'dv' && g.type === 'mafia' && g.phase === 'day') { await dayVote(g); return R('', false); }
  if (act === 'sp' && g.phase === 'vote') { if (a === uid || !g.players[a] || g.players[a].alive === false) return R('هدف نامعتبر.'); if (g.votes[uid]) return R('رأی تو ثبت شده.'); g.votes[uid] = a; await sv(g); if (Object.keys(g.votes).length >= alive(g).length) await spyResolve(g); return R('✅ رأی ثبت شد', false); }
  if (act === 'dp' && g.phase === 'vote') { if (a === uid || !g.players[a] || g.players[a].alive === false) return R('هدف نامعتبر.'); if (g.votes[uid]) return R('رأی تو ثبت شده.'); g.votes[uid] = a; await sv(g); if (Object.keys(g.votes).length >= alive(g).length) await dayResolve(g); return R('✅ رأی ثبت شد', false); }
  if (g.phase === 'night' && (act === 'na' || act === 'nt' || act === 'nk')) {
    if (!g.need.includes(uid)) return R('الان نوبت عملیات تو نیست.');
    if (g.acts[uid]) return R('عملیات تو ثبت شده.');
    if (act === 'na') return { handled: true, message: '', text: `🌙 هدف را انتخاب کن (${ACT_LABEL[a]}):`, keyboard: kb(...pbuttons(g, `vg:${g.id}:nt:${a}`, alive(g), a === 'mafiashot' || a === 'lecter' ? null : null).map(r => r)) };
    if (act === 'nt') { const [action, target] = [a, b]; if (!g.players[target]) return R('هدف نامعتبر.'); g.acts[uid] = { action, target }; }
    else g.acts[uid] = { action: 'skip' };
    await sv(g); if (g.need.every(i => g.acts[i])) await resolveNight(g);
    return { handled: true, message: '✅ ثبت شد', text: '✅ عملیات شب ثبت شد.', keyboard: kb() };
  }
  return R('', false);
}
