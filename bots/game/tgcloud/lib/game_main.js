// ربات بازی سبک گروهی (هستهٔ game_bot نسخهٔ ۳۲). ارز فقط امتیاز داخلی است: نه خریدنی است و نه قابل برداشت.
import { ownerId, all, get, run, now, esc, rnd, btn, kb, panel, tg, send, edit, answer, getS, putS, flag, toggle, kvGet, kvSet, kvDel, posInt, tehranDay } from './kit.js';

import * as GO from './game_owner.js';
const D = { start: 50, daily: 20, streak: 5, streakMax: 7, msgCd: 20, perCoin: 10, flipMax: 500, flipPay: 190, duelMax: 1000, duelFee: 5, duelTtl: 60, raceCd: 120, racePrize: 10, lossCap: 1000, giftMax: 1000, giftSlots: 50 };
const SWITCH = { daily: 'پاداش روزانه', flip: 'شیر یا خط', duel: 'دوئل', race: 'مسابقهٔ سریع', gift: 'هدیهٔ گروهی', points: 'امتیاز فعالیت چت' };
const WORDS = { daily: 'روزانه', me: 'من', top: 'برترین‌ها', groups: 'گروه‌ها', flip: 'شیرخط', duel: 'دوئل', race: 'مسابقه', gift: 'هدیه', panel: 'تنظیمات', help: 'راهنما' };
const EN = { daily: 'daily', me: 'me', top: 'top', groups: 'groups', flip: 'flip', duel: 'duel', race: 'race', gift: 'gift', panel: 'panel', help: 'help' };
const WORD_RE = /^[\u0600-\u06FF\u200cA-Za-z0-9_]{1,20}$/;
export const norm = s => String(s || '').replace(/\u200c/g, '').replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[ـ]/g, '').toLowerCase();
const wordOf = async k => (await getS(`w_${k}`, '')) || WORDS[k];
async function words() { const o = {}; for (const k of Object.keys(WORDS)) o[k] = await wordOf(k); return o; }
// واژهٔ دستور → کلید دستور (واژهٔ سفارشی مالک، پیش‌فرض یا معادل انگلیسی)
async function cmdKey(cmd) {
  const c = norm(cmd), W = await words();
  for (const k of Object.keys(WORDS)) if (c === norm(W[k]) || c === EN[k] || (c === norm(WORDS[k]) && W[k] === WORDS[k])) return k;
  if (c === 'برترینها') return 'top'; if (c === 'گروهها') return 'groups';
  return '';
}
export function checkWord(key, val, cur) {
  const v = String(val || '').trim().replace(/^\//, '');
  if (!WORD_RE.test(v)) return { err: 'فقط حروف فارسی/انگلیسی و عدد، بدون فاصله، تا ۲۰ نویسه.' };
  const n = norm(v);
  for (const [k, w] of Object.entries(cur)) if (k !== key && (norm(w) === n || EN[k] === n)) return { err: 'این واژه برای دستور دیگری استفاده شده.' };
  return { v };
}
const FIELDS = { title: ['عنوان ربات', 40], cur: ['نام ارز', 20], emo: ['ایموجی ارز', 8] };
export function checkField(key, val) {
  const v = String(val || '').trim();
  if (!v || v.length > FIELDS[key][1] || /[<>]/.test(v)) return { err: `حداکثر ${FIELDS[key][1]} نویسه و بدون < >.` };
  return { v };
}
const on = async k => !(await flag(`off_${k}`));
const cur = async () => `${await getS('currency', 'کریستال')}${(await getS('cur_emoji', '')) ? ' ' + await getS('cur_emoji', '') : ''}`;
const mention = (id, name) => `<a href="tg://user?id=${id}">${esc(name || id)}</a>`;

async function user(from) {
  const name = String(from.first_name || '').slice(0, 60);
  await run('INSERT INTO users(id,name,coins) VALUES(:i,:n,:c) ON CONFLICT(id) DO UPDATE SET name=:n', { i: from.id, n: name, c: D.start });
  return get('SELECT * FROM users WHERE id=:i', { i: from.id });
}
const add = (id, n) => run('UPDATE users SET coins=coins+:n WHERE id=:i', { i: id, n });
const spend = async (id, n) => (await all('UPDATE users SET coins=coins-:n WHERE id=:i AND coins>=:n RETURNING id', { i: id, n })).length === 1;
async function lossRoom(id, bet) { const u = await get('SELECT lossd,lossk FROM users WHERE id=:i', { i: id }); return (u.lossk === tehranDay() ? u.lossd : 0) + bet <= D.lossCap; }
const addLoss = (id, n) => run('UPDATE users SET lossd=CASE WHEN lossk=:d THEN lossd+:n ELSE :n END, lossk=:d WHERE id=:i', { i: id, n, d: tehranDay() });
async function isAdmin(chat, uid) { if (uid === ownerId()) return true; const r = await tg('getChatMember', { chat_id: chat, user_id: uid }); return r.ok && ['administrator', 'creator'].includes(r.r?.status); }

async function daily(from) {
  if (!await on('daily')) return '⛔️ پاداش روزانه خاموش است.';
  const u = await user(from), day = tehranDay();
  if (u.daily_key === day) return '⏳ پاداش امروز را گرفته‌ای.';
  const streak = u.daily_key === day - 1 ? Math.min(u.streak + 1, D.streakMax) : 1;
  const gain = D.daily + D.streak * (streak - 1);
  const ok = await all('UPDATE users SET daily_key=:d,streak=:s,coins=coins+:g WHERE id=:i AND daily_key<>:d RETURNING coins', { i: u.id, d: day, s: streak, g: gain });
  return ok.length ? `🎁 ${gain} ${await cur()} گرفتی! (روز ${streak} پشت‌سرهم)` : '⏳ پاداش امروز را گرفته‌ای.';
}
async function profile(from) {
  const u = await user(from);
  const rank = (await get('SELECT COUNT(*)+1 AS r FROM users WHERE coins>:c', { c: u.coins })).r;
  return panel(`👤 ${esc(u.name)}`, [`💰 ${u.coins} ${await cur()}`, `⭐️ امتیاز فعالیت: ${u.pts}`, `🏅 رتبه: ${rank}`]);
}
async function topUsers() {
  const rows = await all('SELECT name,coins FROM users ORDER BY coins DESC LIMIT 10');
  return panel('🏆 برترین بازیکنان', rows.map((r, i) => `${i + 1}) ${esc(r.name)} — ${r.coins}`));
}
async function topGroups() {
  const rows = await all('SELECT title,pts FROM groups ORDER BY pts DESC LIMIT 10');
  return panel('👥 فعال‌ترین گروه‌ها', rows.map((r, i) => `${i + 1}) ${esc(r.title)} — ${r.pts}`));
}
const help = async () => { const W = await words(); return [`${W.daily} — پاداش روزانه`, `${W.me} — پروفایل`, `${W.top} / ${W.groups} — جدول‌ها`, `${W.flip} 50`, `${W.duel} 100 (ریپلای روی حریف)`, `${W.race} — سؤال سریع`, `${W.gift} 20 5 — (ادمین) ۵ نفر اول هرکدام ۲۰`, `${W.panel} — (ادمین) روشن/خاموش`]; };
const title = async () => esc(await getS('title', '')) || '🎮 ربات بازی';

async function points(m, u) {
  if (!await on('points')) return;
  const k = `${m.chat.id}:${u.id}`;
  const hit = await all('INSERT INTO gstat(k,gid,uid,pts,last) VALUES(:k,:g,:u,1,:t) ON CONFLICT(k) DO UPDATE SET pts=pts+1,last=:t WHERE gstat.last<=:cut RETURNING pts', { k, g: m.chat.id, u: u.id, t: now(), cut: now() - D.msgCd });
  if (!hit.length) return;
  await run('UPDATE groups SET pts=pts+1 WHERE id=:g', { g: m.chat.id });
  const a = await all('UPDATE users SET pts=pts+1,acc=acc+1 WHERE id=:i RETURNING acc', { i: u.id });
  if (a[0]?.acc >= D.perCoin) await run('UPDATE users SET acc=0,coins=coins+1 WHERE id=:i', { i: u.id });
}

async function groupMessage(m) {
  const chat = m.chat.id, from = m.from, text = String(m.text || '').trim();
  await GO.loadEco(D);
  if (await GO.banned(from.id, chat)) return;
  await run('INSERT INTO groups(id,title) VALUES(:i,:t) ON CONFLICT(id) DO UPDATE SET title=:t', { i: chat, t: String(m.chat.title || '').slice(0, 80) });
  const u = await user(from), g = await get('SELECT off FROM groups WHERE id=:i', { i: chat });
  const [raw, a1, a2] = text.split(/\s+/);
  const cmd = await cmdKey(String(raw || '').replace(/^\//, '').split('@')[0]);
  const say = t => send(chat, t, undefined, { reply_parameters: { message_id: m.message_id } });
  if (cmd === 'panel') { if (await isAdmin(chat, from.id)) await send(chat, panel('⚙️ بازی در این گروه', [g.off ? '⚪️ خاموش' : '🟢 روشن']), kb([btn(g.off ? 'روشن کردن' : 'خاموش کردن', 'gs', g.off ? 'success' : 'danger')])); return; }
  if (g.off) return;
  if (cmd && cmd !== 'panel' && (await getS('off_join_groups', '')) !== '1' && !(await GO.isBoss(from.id))) { const gt = await GO.joinGate(from.id, 'gj'); if (gt) return void await send(chat, gt[0], gt[1], { reply_parameters: { message_id: m.message_id } }); }
  const race = await kvGet(`race:${chat}`);
  if (race && text && posInt(text) === race.a) {
    await kvDel(`race:${chat}`);
    await add(from.id, D.racePrize);
    return void await say(`🏁 ${mention(from.id, from.first_name)} اولین پاسخ درست را داد و ${D.racePrize} ${esc(await cur())} گرفت!`);
  }
  if (cmd === 'daily') return void await say(await daily(from));
  if (cmd === 'me') return void await say(await profile(from));
  if (cmd === 'top') return void await say(await topUsers());
  if (cmd === 'groups') return void await say(await topGroups());
  if (cmd === 'help') return void await say(panel('🎮 دستورها', await help()));
  if (cmd === 'flip') {
    if (!await on('flip')) return;
    const bet = posInt(a1);
    if (!bet || bet > D.flipMax) return void await say(`مبلغ بین ۱ تا ${D.flipMax}. مثال: شیرخط 50`);
    if (await kvGet(`cd:flip:${from.id}`)) return void await say('⏳ کمی صبر کن.');
    if (!await lossRoom(from.id, bet)) return void await say('امروز به سقف باخت رسیده‌ای.');
    if (!await spend(from.id, bet)) return void await say('موجودی کافی نیست.');
    await kvSet(`cd:flip:${from.id}`, 1, 8);
    if (rnd(0, 1)) { const win = Math.floor(bet * D.flipPay / 100); await add(from.id, win); return void await say(`🪙 بردی! +${win - bet}`); }
    await addLoss(from.id, bet); return void await say(`🪙 باختی. -${bet}`);
  }
  if (cmd === 'duel') {
    if (!await on('duel')) return;
    const bet = posInt(a1), t = m.reply_to_message?.from;
    if (!bet || bet > D.duelMax || !t || t.is_bot || t.id === from.id) return void await say(`روی پیام حریف ریپلای کن: دوئل 100 (سقف ${D.duelMax})`);
    if (u.coins < bet) return void await say('موجودی کافی نیست.');
    await user(t);
    const [r] = await all('INSERT INTO duels(gid,a,b,bet,ts) VALUES(:g,:a,:b,:x,:t) RETURNING id', { g: chat, a: from.id, b: t.id, x: bet, t: now() });
    return void await send(chat, `⚔️ ${mention(from.id, from.first_name)} ← ${mention(t.id, t.first_name)}: دوئل سر ${bet} ${esc(await cur())} (${D.duelTtl} ثانیه مهلت)`, kb([btn('قبول', `d:a:${r.id}`, 'success'), btn('رد', `d:r:${r.id}`, 'danger')]));
  }
  if (cmd === 'race') {
    if (!await on('race') || await kvGet(`cd:race:${chat}`)) return;
    const x = rnd(2, 19), y = rnd(2, 19), z = rnd(2, 9);
    await kvSet(`cd:race:${chat}`, 1, D.raceCd); await kvSet(`race:${chat}`, { a: x + y * z }, 90);
    return void await send(chat, `🧠 <b>مسابقهٔ سریع!</b>\n${x} + ${y} × ${z} = ؟\n🏆 جایزه: ${D.racePrize} ${esc(await cur())}`);
  }
  if (cmd === 'gift') {
    if (!await on('gift') || !await isAdmin(chat, from.id)) return;
    const amount = posInt(a1), slots = posInt(a2);
    if (!amount || !slots || amount > D.giftMax || slots > D.giftSlots) return void await say(`مثال: هدیه 20 5 (سقف ${D.giftMax} و ${D.giftSlots} نفر)`);
    if (from.id !== ownerId() && !await spend(from.id, amount * slots)) return void await say('موجودی خودت برای این هدیه کافی نیست.');
    const [r] = await all('INSERT INTO gifts(gid,amount,remaining,ts) VALUES(:g,:a,:r,:t) RETURNING id', { g: chat, a: amount, r: slots, t: now() });
    return void await send(chat, `🎁 هدیهٔ گروهی: ${slots} نفر اول هرکدام ${amount} ${esc(await cur())}`, kb([btn('دریافت', `g:${r.id}`, 'success')]));
  }
  if (text) await points(m, u);
}

const menu = () => kb([btn('🎁 روزانه', 'm:daily', 'success'), btn('👤 من', 'm:me')], [btn('🏆 برترین‌ها', 'm:top'), btn('👥 گروه‌ها', 'm:groups')], [btn('❓ راهنما', 'm:help')]);
async function ownerView() {
  const n = (await get('SELECT COUNT(*) AS n FROM users')).n, g = (await get('SELECT COUNT(*) AS n FROM groups')).n;
  const rows = [];
  for (const [k, label] of Object.entries(SWITCH)) rows.push([btn(`${await on(k) ? '🟢' : '⚪️'} ${label}`, `o:sw:${k}`)]);
  return [panel('👑 پنل مالک', [`کاربران: ${n} · گروه‌ها: ${g}`, `نام ارز: ${esc(await cur())}`, ...GO.homeGuide], 'برای دیدن همهٔ پیام‌های گروه، ربات را ادمین کن یا در BotFather «Group Privacy» را خاموش کن.'), kb(...rows, [btn('✏️ دستورها', 'o:w')], ...GO.extraRows(), [btn('بازگشت', 'm:home')])];
}

async function wordsView() {
  const W = await words(), rows = [], lines = [];
  const lab = { daily: 'پاداش روزانه', me: 'پروفایل', top: 'برترین‌ها', groups: 'گروه‌ها', flip: 'شیرخط', duel: 'دوئل', race: 'مسابقه', gift: 'هدیه', panel: 'تنظیمات', help: 'راهنما' };
  let row = [];
  for (const k of Object.keys(WORDS)) { lines.push(`${lab[k]}: <b>${esc(W[k])}</b>`); row.push(btn(lab[k], `o:we:${k}`)); if (row.length === 2) { rows.push(row); row = []; } }
  if (row.length) rows.push(row);
  rows.push([btn('عنوان ربات', 'o:wf:title'), btn('نام ارز', 'o:wf:cur'), btn('ایموجی ارز', 'o:wf:emo')]);
  rows.push([btn('↩️ بازگردانی پیش‌فرض', 'o:wr', 'danger')], [btn('بازگشت', 'o:home')]);
  lines.push('', `عنوان: ${await title()}`, `ارز: ${esc(await cur())}`);
  return [panel('✏️ دستورها و واژه‌ها', lines, 'روی هر مورد بزن و واژهٔ تازه را بفرست. معادل انگلیسی (daily, me, ...) همیشه کار می‌کند.'), kb(...rows)];
}

export async function onMessage(m) {
  if (!m.from || m.from.is_bot) return;
  if (m.chat.type !== 'private') return groupMessage(m);
  const uid = m.from.id, text = String(m.text || '').trim();
  await GO.loadEco(D);
  if (await GO.banned(uid)) return;
  await user(m.from);
  const boss = await GO.isBoss(uid);
  if (!boss) { const gt = await GO.joinGate(uid); if (gt) return void await send(uid, gt[0], gt[1]); }
  if (boss && text && !text.startsWith('/') && await GO.ownerInput(m, D)) return;
  if (boss && text && !text.startsWith('/')) {
    const ed = await kvGet('st:ed');
    if (ed) {
      let r;
      if (WORDS[ed]) r = checkWord(ed, text, await words());
      else r = checkField(ed, text);
      if (r.err) return void await send(uid, `⚠️ ${r.err}\nدوباره بفرست.`);
      await kvDel('st:ed');
      if (WORDS[ed]) await putS(`w_${ed}`, r.v); else await putS({ title: 'title', cur: 'currency', emo: 'cur_emoji' }[ed], r.v);
      const [t, k2] = await wordsView(); return void await send(uid, `✅ ذخیره شد.\n\n${t}`, k2);
    }
  }
  const k = menu(); if (boss) k.inline_keyboard.push([btn('👑 پنل مالک', 'o:home', 'success')]);
  await send(uid, panel(await title(), [`من را به گروهت اضافه کن و «${await wordOf('help')}» را بنویس.`]), k);
}

export async function onCallback(q) {
  const uid = q.from.id, [kind, a, b] = String(q.data || '').split(':'), chat = q.message?.chat?.id;
  await GO.loadEco(D);
  if (await GO.banned(uid, chat)) return void await answer(q);
  await user(q.from);
  const boss = await GO.isBoss(uid);
  if (kind === 'm' && !boss) { if (a === 'chk') await kvDel(`jok:${uid}`); const gt = await GO.joinGate(uid); if (gt) { await answer(q, a === 'chk' ? 'هنوز عضو نشده‌ای ❌' : '', a === 'chk'); return void await edit(q, gt[0], gt[1]); } }
  if (kind === 'm') {
    await answer(q);
    const t = a === 'daily' ? await daily(q.from) : a === 'me' ? await profile(q.from) : a === 'top' ? await topUsers() : a === 'groups' ? await topGroups() : a === 'help' ? panel('🎮 دستورهای گروه', await help()) : panel(await title(), ['یک گزینه را انتخاب کن.']);
    const k = menu(); if (boss) k.inline_keyboard.push([btn('👑 پنل مالک', 'o:home', 'success')]);
    return void await edit(q, t, k);
  }
  if (kind === 'o') {
    if (!boss) return void await answer(q, 'فقط مالک.', true);
    await answer(q);
    if (a !== 'home' && a !== 'sw' && a !== 'w' && a !== 'we' && a !== 'wf' && a !== 'wr') { if (await GO.ownerCb(q, a, b, String(q.data).split(':')[3], D)) return; }
    await kvDel(`st:ow:${uid}`);
    if (a === 'w') { const [t, k] = await wordsView(); return void await edit(q, t, k); }
    if (a === 'we' && WORDS[b]) { await kvSet('st:ed', b); return void await send(uid, `واژهٔ تازه برای «${esc(await wordOf(b))}» را بفرست (یک کلمه، تا ۲۰ نویسه).`); }
    if (a === 'wf' && FIELDS[b]) { await kvSet('st:ed', b); return void await send(uid, `«${FIELDS[b][0]}» تازه را بفرست (تا ${FIELDS[b][1]} نویسه).`); }
    if (a === 'wr') { for (const k of Object.keys(WORDS)) await run('DELETE FROM settings WHERE key=:k', { k: `w_${k}` }); const [t, k] = await wordsView(); return void await edit(q, t, k); }
    if (a === 'sw' && SWITCH[b]) await toggle(`off_${b}`);
    const [t, k] = await ownerView(); return void await edit(q, t, k);
  }
  if (kind === 'gj') { await kvDel(`jok:${uid}`); const gt = await GO.joinGate(uid, 'gj'); return void await answer(q, gt ? 'هنوز عضو نشده‌ای ❌' : '✅ عضویتت تأیید شد؛ دوباره دستور را بنویس.', true); }
  if (kind === 'gs') {
    if (!await isAdmin(chat, uid)) return void await answer(q, 'فقط ادمین گروه.', true);
    const [r] = await all('UPDATE groups SET off=1-off WHERE id=:i RETURNING off', { i: chat });
    await answer(q, r?.off ? 'خاموش شد' : 'روشن شد');
    return void await edit(q, panel('⚙️ بازی در این گروه', [r?.off ? '⚪️ خاموش' : '🟢 روشن']), kb([btn(r?.off ? 'روشن کردن' : 'خاموش کردن', 'gs', r?.off ? 'success' : 'danger')]));
  }
  if (kind === 'd') {
    const d = await get('SELECT * FROM duels WHERE id=:i AND gid=:g', { i: Number(b), g: chat });
    if (!d || d.done) return void await answer(q, 'این دوئل تمام شده.', true);
    if (uid !== d.b && !(a === 'r' && uid === d.a)) return void await answer(q, 'این دوئل برای تو نیست.', true);
    if (!(await all('UPDATE duels SET done=1 WHERE id=:i AND done=0 RETURNING id', { i: d.id })).length) return void await answer(q);
    await answer(q);
    if (a === 'r') return void await edit(q, '🚫 دوئل لغو شد.');
    if (now() - d.ts > D.duelTtl) return void await edit(q, '⌛️ مهلت دوئل تمام شد.');
    if (!await lossRoom(d.a, d.bet) || !await lossRoom(d.b, d.bet)) return void await edit(q, 'یکی از دو نفر به سقف باخت امروز رسیده.');
    if (!await spend(d.a, d.bet)) return void await edit(q, 'موجودی دعوت‌کننده کافی نیست.');
    if (!await spend(d.b, d.bet)) { await add(d.a, d.bet); return void await edit(q, 'موجودی حریف کافی نیست.'); }
    const winner = rnd(0, 1) ? d.a : d.b, loser = winner === d.a ? d.b : d.a, prize = d.bet * 2 - Math.floor(d.bet * 2 * D.duelFee / 100);
    await add(winner, prize); await addLoss(loser, d.bet);
    const w = await get('SELECT name FROM users WHERE id=:i', { i: winner });
    return void await edit(q, `🏆 برنده: ${mention(winner, w?.name)} — ${prize} ${esc(await cur())}`);
  }
  if (kind === 'g') {
    const g = await get('SELECT * FROM gifts WHERE id=:i AND gid=:g', { i: Number(a), g: chat });
    if (!g || g.remaining < 1) return void await answer(q, 'تمام شد.', true);
    const k = `${g.id}:${uid}`;
    if (!(await all('INSERT INTO claims(k) VALUES(:k) ON CONFLICT(k) DO NOTHING RETURNING k', { k })).length) return void await answer(q, 'قبلاً گرفته‌ای.', true);
    const [r] = await all('UPDATE gifts SET remaining=remaining-1 WHERE id=:i AND remaining>0 RETURNING remaining', { i: g.id });
    if (!r) return void await answer(q, 'تمام شد.', true);
    await add(uid, g.amount); await answer(q, `+${g.amount} 🎉`, true);
    if (r.remaining === 0) await edit(q, '🎁 هدیه تمام شد.');
    return;
  }
  await answer(q);
}

export async function tick() { await GO.bcTick(); return 'idle'; }
