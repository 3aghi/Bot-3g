// ساقی‌پول — فقط هستهٔ اقتصادی: ساقی (درآمد غیرفعال، غذا، ارتقا)، پاداش روزانه، بانک، انتقال، برترین‌ها.
// پول فقط امتیاز داخل بازی است (نه خریدنی، نه قابل برداشت). بخش‌های بزرگ نسخهٔ ۳۲ (شهر، امپراتوری، لابی بازی‌ها، ماموریت، اتحاد) هنوز منتقل نشده.
import { ownerId, all, get, run, now, esc, btn, kb, panel, tg, send, edit, answer, kvGet, kvSet, posInt, tehranDay } from './kit.js';

// (قیمت پایه، رشد، ثانیهٔ پایه) — همان SAQI_UPGRADES نسخهٔ ۳۲
const UP = { power: [70, 1.52, 600, 'قدرت'], belly: [90, 1.50, 720, 'شکم'], speed: [110, 1.55, 900, 'سرعت'], quality: [130, 1.58, 1080, 'کیفیت'] };
const FOOD_EVERY = 3600, BANK_RATE = 0.005, DAILY = 20, STREAK = 5;
const rank = (u, k) => (k === 'belly' ? Math.floor((u.belly - 100) / 25) + 1 : u[k]);
const price = (u, k) => ({ cost: Math.round(UP[k][0] * UP[k][1] ** (rank(u, k) - 1)), sec: Math.round(UP[k][2] * 1.2 ** (rank(u, k) - 1)) });
const cap = u => Math.min(50000, 500 + u.power * 500 + u.speed * 250 + u.quality * 250 + 100);
const dur = s => (s >= 3600 ? `${Math.floor(s / 3600)} ساعت و ${Math.floor(s % 3600 / 60)} دقیقه` : s >= 60 ? `${Math.floor(s / 60)} دقیقه` : `${s} ثانیه`);

async function load(from) {
  const name = String(from.first_name || '').slice(0, 60);
  await run('INSERT INTO users(id,name,calc) VALUES(:i,:n,:t) ON CONFLICT(id) DO UPDATE SET name=:n', { i: from.id, n: name, t: now() });
  const u = await get('SELECT * FROM users WHERE id=:i', { i: from.id });
  // ارتقاهای تمام‌شده
  for (const k of Object.keys(UP)) {
    const st = await kvGet(`up:${u.id}:${k}`);
    if (st && st.at <= now()) { await run('DELETE FROM kv WHERE k=:k', { k: `up:${u.id}:${k}` }); u[k] = k === 'belly' ? u.belly + 25 : u[k] + 1; await run(`UPDATE users SET ${k}=:v WHERE id=:i`, { v: u[k], i: u.id }); }
  }
  // درآمد غیرفعال: ۱۰۰٪ شکم حدود ۳ ساعت دوام دارد
  const sec = Math.max(0, now() - u.calc), work = Math.min(sec, u.hunger * 108);
  const rate = 0.005 * u.power * (1 + 0.08 * (u.speed - 1)) * (1 + 0.06 * (u.quality - 1));
  u.unc = Math.max(u.unc, Math.min(cap(u), u.unc + work * rate));
  u.hunger = Math.max(0, Math.round((u.hunger - work / 108) * 100) / 100);
  u.calc = now();
  // سود بانک (روزانه، حداکثر ۳۰ روز عقب‌مانده)
  const day = tehranDay(), days = u.bank_day ? Math.min(30, day - u.bank_day) : 0;
  if (days > 0 && u.bank > 0) u.bank = Math.floor(u.bank * (1 + BANK_RATE) ** days);
  u.bank_day = day;
  await run('UPDATE users SET unc=:u,hunger=:h,calc=:c,bank=:b,bank_day=:d WHERE id=:i', { u: u.unc, h: u.hunger, c: u.calc, b: u.bank, d: day, i: u.id });
  return u;
}
async function saqiView(u) {
  const active = [];
  for (const k of Object.keys(UP)) { const st = await kvGet(`up:${u.id}:${k}`); if (st) active.push(`⏳ ${UP[k][3]}: ${dur(st.at - now())}`); }
  const cb = a => `q:${u.id}:${a}`;
  return [panel(`🧑‍🌾 پنل ${esc(u.saqi || 'ساقی')}`, [`🍗 شکم: ${u.hunger}/${u.belly}٪ (${dur(Math.round(u.hunger * 108))})`, `⚡️ قدرت ${u.power} · 🏃 سرعت ${u.speed} · 🎯 کیفیت ${u.quality}`, `💰 آمادهٔ برداشت: ${Math.floor(u.unc)} / ${cap(u)}`, `💵 کیف پول: ${u.money}`, ...active]),
    kb([btn('برداشت درآمد', cb('collect'), 'success'), btn('🍗 غذا', cb('food'))], ...Object.keys(UP).map(k => [btn(`ارتقای ${UP[k][3]} — ${price(u, k).cost} (${dur(price(u, k).sec)})`, cb(`up_${k}`))]))];
}
async function food(u) {
  if (now() - u.food < FOOD_EVERY) return `⏳ غذای بعدی ${dur(FOOD_EVERY - (now() - u.food))} دیگر.`;
  await run('UPDATE users SET hunger=belly,food=:t WHERE id=:i', { t: now(), i: u.id });
  return '🍗 شکم ساقی پر شد.';
}
async function daily(u) {
  const day = tehranDay();
  const streak = u.daily_key === day - 1 ? Math.min(7, u.streak + 1) : 1, gain = DAILY + STREAK * (streak - 1);
  const ok = await all('UPDATE users SET daily_key=:d,streak=:s,money=money+:g WHERE id=:i AND daily_key<>:d RETURNING id', { d: day, s: streak, g: gain, i: u.id });
  return ok.length ? `🎁 ${gain} پول گرفتی (روز ${streak}).` : '⏳ پاداش امروز را گرفته‌ای.';
}
const take = async (id, col, n) => (await all(`UPDATE users SET ${col}=${col}-:n WHERE id=:i AND ${col}>=:n RETURNING id`, { i: id, n })).length === 1;
const give = (id, col, n) => run(`UPDATE users SET ${col}=${col}+:n WHERE id=:i`, { i: id, n });
async function top() {
  const rows = await all('SELECT name,money+bank AS total FROM users ORDER BY total DESC,id LIMIT 10');
  return panel('🏆 برترین‌ها (کیف + بانک)', rows.map((r, i) => `${i + 1}) ${esc(r.name)} — ${r.total}`));
}
const HELP = ['ساقی — پنل ساقی', 'غذا — سیر کردن ساقی (هر ساعت)', 'پول — موجودی', 'روزانه — پاداش', 'واریز 100 / برداشت 100 — بانک (سود روزانه نیم درصد)', 'انتقال 50 — ریپلای روی دوستت', 'اسم ساقی … — نام‌گذاری', 'برترین — رتبه‌بندی'];

export async function onMessage(m) {
  if (!m.from || m.from.is_bot || !m.text) return;
  const chat = m.chat.id, text = m.text.trim().replace(/\s+/g, ' ');
  const say = (t, k) => send(chat, t, k, { reply_parameters: { message_id: m.message_id } });
  const word = text.replace(/^\//, '').split('@')[0];
  const [w, a1] = word.split(' ');
  if (m.chat.type === 'private' && (w === 'start' || w === 'help' || w === 'راهنما')) { await load(m.from); return void await send(chat, panel('💰 ساقی‌پول', HELP, 'می‌توانی من را به گروه اضافه کنی (ربات را ادمین کن تا دستورهای فارسی را ببیند).'), kb([btn('پنل ساقی', `q:${m.from.id}:panel`, 'success'), btn('🏆 برترین‌ها', `q:${m.from.id}:top`)])); }
  const rename = /^اسم ساقی (.{1,20})$/.exec(word), money = /^(واریز|برداشت|انتقال) (\S+)$/.exec(word);
  if (!rename && !money && !['ساقی', 'saqi', 'غذا', 'food', 'پول', 'موجودی', 'روزانه', 'daily', 'برترین', 'برترین‌ها', 'top', 'راهنما', 'help', 'هدیه‌مالک'].includes(word) && !(w === 'هدیه‌مالک' && a1)) return;
  const u = await load(m.from);
  if (word === 'ساقی' || word === 'saqi') { const [t, k] = await saqiView(u); return void await say(t, k); }
  if (word === 'غذا' || word === 'food') return void await say(await food(u));
  if (word === 'پول' || word === 'موجودی') return void await say(panel(`💰 ${esc(u.name)}`, [`کیف پول: ${u.money}`, `بانک: ${u.bank}`, `آمادهٔ برداشت ساقی: ${Math.floor(u.unc)}`]));
  if (word === 'روزانه' || word === 'daily') return void await say(await daily(u));
  if (word.startsWith('برترین') || word === 'top') return void await say(await top());
  if (word === 'راهنما' || word === 'help') return void await say(panel('💰 دستورها', HELP));
  if (rename) { await run('UPDATE users SET saqi=:s WHERE id=:i', { s: rename[1], i: u.id }); return void await say(`اسم ساقی شد: ${esc(rename[1])}`); }
  if (w === 'هدیه‌مالک') { const t = m.reply_to_message?.from, n = posInt(a1); if (u.id !== ownerId() || !t || t.is_bot || !n) return; await load(t); await give(t.id, 'money', n); return void await say(`🎁 ${n} پول به ${esc(t.first_name)} داده شد.`); }
  const n = posInt(money[2]);
  if (!n) return void await say('عدد درست بنویس.');
  if (money[1] === 'واریز') { if (!await take(u.id, 'money', n)) return void await say('پول کافی نداری.'); await give(u.id, 'bank', n); return void await say(`🏦 ${n} به بانک رفت.`); }
  if (money[1] === 'برداشت') { if (!await take(u.id, 'bank', n)) return void await say('موجودی بانک کافی نیست.'); await give(u.id, 'money', n); return void await say(`💵 ${n} از بانک برداشتی.`); }
  const t = m.reply_to_message?.from;
  if (!t || t.is_bot || t.id === u.id) return void await say('روی پیام گیرنده ریپلای کن: انتقال 50');
  await load(t);
  if (!await take(u.id, 'money', n)) return void await say('پول کافی نداری.');
  await give(t.id, 'money', n);
  await say(`✅ ${n} پول به ${esc(t.first_name)} رسید.`);
}

export async function onCallback(q) {
  const [kind, owner, act] = String(q.data || '').split(':');
  if (kind !== 'q') return void await answer(q);
  if (Number(owner) !== q.from.id) return void await answer(q, 'این پنل مال تو نیست.', true);
  let u = await load(q.from);
  if (act === 'top') { await answer(q); return void await edit(q, await top(), kb([btn('پنل ساقی', `q:${u.id}:panel`, 'success')])); }
  let note = '';
  if (act === 'collect') {
    const n = Math.floor(u.unc);
    if (n < 1) note = 'هنوز چیزی جمع نشده.';
    else if ((await all('UPDATE users SET money=money+:n,unc=unc-:n WHERE id=:i AND unc>=:n RETURNING id', { n, i: u.id })).length) note = `+${n} پول`;
  } else if (act === 'food') note = await food(u);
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
