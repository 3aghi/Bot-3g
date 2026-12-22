// پروفایل دو صفحه‌ای، تست گرایش، دوست‌یابی و بنفیت (پورت pfl.py).
import { all, get, run, now, esc, B, K, HOME_BTN, COIN, show, tell, answer, tg, user, setst, sdOf, inSession, blocked, on, Si, charge, add, bal, ptag, buyKb, noCoin, refundAmount, isAdmin, addBlock } from './core.js';
import * as chat from './chat.js';

export const GEN = { 1: '👨 مرد', 2: '👩 زن', 3: '⚧ دیگر' };
export const SEEK = { 1: '👨 آقایان', 2: '👩 خانم‌ها', 0: '🌈 همه' };
export const ORI = ['🔥 رابطه یک‌بار مصرف', '💞 رابطه بلندمدت بدون تعهد', '💬 چت داغ متنی', '🎧 تماس صوتی', '🎭 نقش‌آفرینی', '🌹 رمانتیک', '🧭 ماجراجو', '🤝 دوستی همراه با کشش'];
export const INTR = ['🎬 فیلم', '🎵 موسیقی', '🎮 گیم', '📚 کتاب', '✈️ سفر', '🏋️ ورزش', '🍳 آشپزی', '📸 عکاسی', '🎨 هنر', '💻 تکنولوژی', '🐾 حیوانات', '☕ کافه‌گردی'];
export const CITIES = ['تهران', 'مشهد', 'اصفهان', 'شیراز', 'تبریز', 'کرج', 'اهواز', 'قم'];
const RANGES = { a: [18, 25], b: [26, 35], c: [36, 50], d: [18, 99] };
export const QUIZ = [
  ['🌃 یه شب جمعه‌ست؛ دوست داری چی‌کار کنی؟', [['🧭 یه ماجراجویی ناگهانی', 6], ['🕯 یه شام دونفره و آروم', 5], ['💬 تا صبح چت با یه آدم جالب', 2], ['🎧 یه تماس طولانی با کسی که حرفش می‌چسبه', 3]]],
  ['💭 از یه رابطه ایده‌آل بیشتر چی می‌خوای؟', [['🔥 هیجان لحظه‌ای بدون دردسر', 0], ['🌙 ارتباط ثابت ولی بدون قید و بند', 1], ['🤝 اول دوستی، بعد ببینیم چی می‌شه', 7], ['🌹 عشق و تعهد', 5]]],
  ['✨ اولین چیزی که جذبت می‌کنه؟', [['😏 شیطنت و شوخ‌طبعی', 2], ['🎭 خلاقیت و بازی با خیال', 4], ['🗣 صدا و طرز حرف زدن', 3], ['🦁 جسارت و اعتماد‌به‌نفس', 6]]],
  ['⏳ وقتی با یکی خیلی خوب پیش می‌ره…', [['همون لحظه رو لذت می‌برم', 0], ['دوست دارم ادامه داشته باشه ولی آزاد', 1], ['دنبال شناخت عمیق‌ترم', 5], ['می‌شیم دوستای همراه', 7]]],
  ['🎬 کدوم جمله بیشتر شبیه توئه؟', [['«زندگی یه نمایشه، نقش‌هاش رو دوست دارم»', 4], ['«من آدم کلمه‌هام»', 2], ['«صدا رو بیشتر از عکس باور دارم»', 3], ['«هرچی پیش بیاد!»', 6]]],
  ['🗓 چقدر وقت برای یه رابطه می‌ذاری؟', [['فقط یه شب', 0], ['چند هفته تا چند ماه', 1], ['بلندمدت', 5], ['نمی‌دونم، با جریان می‌رم', 7]]]
];
export const ADULT = '🔞 این بخش فقط برای <b>۱۸ سال به بالا</b> است و رضایت دوطرفه و رعایت قوانین الزامی است.';
export const PAGE1 = ['fname', 'lname', 'gender', 'age', 'city', 'ptype', 'seek', 'arange'];
export const PAGE2 = ['quiz', 'intr', 'singer', 'movie', 'hobby', 'fant', 'bseek'];
const TXT_STEPS = { fname: 30, lname: 30, city: 30, ptype: 60, singer: 60, movie: 60, hobby: 60, fant: 300 };
const SKIPPABLE = ['fant', 'singer', 'movie', 'hobby'];

export const prof = uid => get('SELECT * FROM profiles WHERE uid=:u', { u: uid });
export const p1Done = p => !!(p && p.fname && p.lname && p.gender && p.age && p.city && p.ptype && p.seek >= 0);
export const p2Done = p => !!(p && p.ori);
export function needed(p, kind) {
  const g = k => (p ? p[k] : null), st = [];
  if (kind === 'dating') {
    for (const k of ['fname', 'lname', 'gender', 'age', 'city', 'ptype']) if (!g(k)) st.push(k);
    if (g('seek') == null || g('seek') < 0) st.push('seek', 'arange');
  } else for (const k of ['gender', 'age']) if (!g(k)) st.push(k);
  if (!g('ori')) st.push('quiz', 'intr', 'singer', 'movie', 'hobby', 'fant');
  if (kind === 'benefit' && (g('bseek') == null || g('bseek') < 0)) st.push('bseek');
  return st;
}
export async function setf(uid, kw) {
  await run('INSERT OR IGNORE INTO profiles(uid) VALUES(:u)', { u: uid });
  const ks = Object.keys(kw);
  await run(`UPDATE profiles SET ${ks.map(k => `${k}=:v_${k}`).join(',')} WHERE uid=:u`, { u: uid, ...Object.fromEntries(ks.map(k => [`v_${k}`, kw[k]])) });
}
const mtxt = (mask, lst) => lst.filter((_, i) => (mask >> i) & 1).join('، ') || '—';
const popcnt = n => { let c = 0; for (; n; n &= n - 1) c++; return c; };
const ov = (a, b) => popcnt(a & b);
export function quizMask(sc) {
  const top = sc.map((_, i) => i).sort((i, j) => (sc[j] - sc[i]) || (i - j));
  let m = 0; for (const i of top.slice(0, 3)) if (sc[i] > 0) m |= 1 << i;
  return m || 1;
}
export const card = (p, title = '💘') => `${title} <b>${esc(p.fname)} ${esc(p.lname.slice(0, 1))}.</b>\n🎂 سن: ${p.age} · ${GEN[p.gender] || ''}\n📍 ${esc(p.city)}\n✨ تایپ: ${esc(p.ptype)}`;

// ── موتور مرحله‌ای ──
function prompt(step, d) {
  const n = `<i>(${d.i + 1}/${d.s.length})</i> `, X = B('❌ انصراف', 'st:x'), SK = B('⏭ رد کردن', 'st:sk');
  switch (step) {
    case 'fname': return [n + '✍️ <b>اسم کوچکت</b> رو بنویس:', K([X])];
    case 'lname': return [n + '✍️ <b>فامیلی</b> رو بنویس (برای دیگران فقط حرف اولش دیده می‌شه):', K([X])];
    case 'gender': return [n + '⚧ <b>جنسیتت</b> چیه؟', K(Object.entries(GEN).map(([k, v]) => B(v, `st:g:${k}`)), [X])];
    case 'age': return [n + `🎂 <b>سنت</b> رو به عدد بنویس (۱۸ تا ۸۰):\n${ADULT}`, K([X])];
    case 'city': return [n + '📍 <b>شهر محل زندگیت</b> رو انتخاب کن یا اسمش رو بنویس:', K(...[0, 4].map(j => CITIES.slice(j, j + 4).map((c, i) => B(c, `st:c:${j + i}`))), [X])];
    case 'ptype': return [n + '✨ <b>تایپت</b> رو توی یک خط بنویس (مثلاً: مهربون، ورزشکار، اهل کافه):', K([X])];
    case 'seek': case 'bseek': return [n + (step === 'seek' ? '💘 دنبال چه کسی هستی؟' : '🔥 در بنفیت با چه کسی وصل بشی؟'), K(Object.entries(SEEK).map(([k, v]) => B(v, `st:k:${k}`)), [X])];
    case 'arange': return [n + '🎯 بازه سنی مورد علاقه‌ات؟', K([B('۱۸–۲۵', 'st:r:a'), B('۲۶–۳۵', 'st:r:b')], [B('۳۶–۵۰', 'st:r:c'), B('همه سنین', 'st:r:d')], [X])];
    case 'quiz': { const qi = d.qi || 0, [text, opts] = QUIZ[qi]; return [n + `🧪 <b>تست گرایش</b> — سوال ${qi + 1} از ${QUIZ.length}\n\n${text}`, K(...opts.map(([lbl], i) => [B(lbl, `st:q:${i}`)]), [X])]; }
    case 'intr': {
      const sel = d.sel || 0, rows = [];
      INTR.forEach((t, i) => { if (i % 2 === 0) rows.push([]); rows[rows.length - 1].push(B(((sel >> i) & 1 ? '✅ ' : '') + t, `st:t:${i}`)); });
      rows.push([B('✔️ تایید', 'st:ok', 'success'), X]);
      return [n + '🎯 <b>علاقه‌هات</b> رو انتخاب کن (چندتایی):', K(...rows)];
    }
    case 'singer': return [n + '🎤 <b>خواننده یا گروه مورد علاقه‌ت</b> کیه؟', K([SK, X])];
    case 'movie': return [n + '🎬 <b>فیلم یا سریال مورد علاقه‌ت</b> چیه؟', K([SK, X])];
    case 'hobby': return [n + '🎯 <b>سرگرمی اصلی‌ت</b> چیه؟', K([SK, X])];
    case 'fant': return [n + '🎭 <b>فانتزی‌ها/خواسته‌هات</b> رو کوتاه بنویس (حداکثر ۳۰۰ حرف). این بخش <b>کاملاً خصوصی</b> است و فقط برای جور کردن استفاده می‌شه و به هیچ‌کس نشان داده نمی‌شود:', K([SK, X])];
  }
  return ['؟', K([X])];
}
function fresh(d) { d.sel = 0; d.qi = 0; d.sc = Array(ORI.length).fill(0); delete d.seeded; delete d.done; }
export async function run_(c, steps, after) { const d = { s: steps, i: 0, a: after }; fresh(d); await setst(c.uid, 'st', d); return ask(c); }
async function ask(c) {
  const d = sdOf(await user(c.uid));
  if (!Array.isArray(d.s)) return show(c, '⌛ این مرحله منقضی شده.', K([HOME_BTN()]));
  const step = d.s[d.i];
  if (step === 'intr' && !d.seeded) { const p = await prof(c.uid); d.sel = (p && p.intr) || 0; d.seeded = 1; await setst(c.uid, 'st', d); }
  const [t, k] = prompt(step, d);
  return show(c, t, k);
}
async function advance(c, d) {
  d.i += 1; fresh(d);
  if (d.i >= d.s.length) {
    const after = d.a; await setst(c.uid);
    if (after === 'dating') return datingHome(c);
    if (after === 'benefit') return benefitHome(c);
    return profileShow(c, 1);
  }
  await setst(c.uid, 'st', d); return ask(c);
}
export async function stepText(c, r, m) {
  const d = sdOf(r);
  if (!Array.isArray(d.s)) { await setst(c.uid); return show(c, '⌛ این مرحله منقضی شده.', K([HOME_BTN()])); }
  const step = d.s[d.i], t = String(m.text || '').trim();
  if (step in TXT_STEPS && t) {
    const lim = TXT_STEPS[step];
    if (t.length > lim) return tell(c.chat, `⚠️ حداکثر ${lim} حرف. کوتاه‌تر بنویس.`);
    await setf(c.uid, { [step]: t }); return advance(c, d);
  }
  if (step === 'age') {
    if (!/^\d+$/.test(t)) return tell(c.chat, '⚠️ فقط عدد بنویس.');
    const a = Number(t);
    if (a < 18) { await setst(c.uid); return tell(c.chat, '🔞 متاسفیم، این بخش‌ها فقط برای ۱۸ سال به بالا است.\nبخش «لینک ناشناس» همچنان در دسترسته.', K([HOME_BTN()])); }
    if (a > 80) return tell(c.chat, '⚠️ سن معتبر وارد کن.');
    await setf(c.uid, { age: a }); return advance(c, d);
  }
  return tell(c.chat, '👆 لطفاً از دکمه‌های بالا استفاده کن یا پاسخ متنی بده.');
}
const quizText = mask => '🧪 <b>نتیجه تست گرایش تو</b>\n\n' + ORI.filter((_, i) => (mask >> i) & 1).map(x => '• ' + x).join('\n') + '\n\nبر اساس همین گرایش‌ها بهت آدم‌های هم‌سلیقه پیشنهاد می‌شه.';
export async function stepCb(c, r, parts) {
  const uid = c.uid, d = sdOf(r), act = parts[1];
  if (act === 'x') { await setst(uid); return show(c, '❌ لغو شد.', K([HOME_BTN()])); }
  if (r.state !== 'st' || !d.s) return show(c, '⌛ این مرحله منقضی شده.', K([HOME_BTN()]));
  const step = d.s[d.i], val = parts[2] || '';
  if (act === 'g' && step === 'gender' && ['1', '2', '3'].includes(val)) await setf(uid, { gender: +val });
  else if (act === 'c' && step === 'city' && /^\d+$/.test(val) && +val < CITIES.length) await setf(uid, { city: CITIES[+val] });
  else if (act === 'k' && ['seek', 'bseek'].includes(step) && ['0', '1', '2'].includes(val)) await setf(uid, { [step]: +val });
  else if (act === 'r' && step === 'arange' && val in RANGES) await setf(uid, { amin: RANGES[val][0], amax: RANGES[val][1] });
  else if (act === 'sk' && SKIPPABLE.includes(step)) { /* رد */ }
  else if (act === 't' && step === 'intr' && /^\d+$/.test(val)) { if (+val < INTR.length) { d.sel = (d.sel || 0) ^ (1 << +val); await setst(uid, 'st', d); } return ask(c); }
  else if (act === 'ok' && step === 'intr') await setf(uid, { intr: d.sel || 0 });
  else if (act === 'q' && step === 'quiz' && !d.done && /^\d+$/.test(val)) {
    const qi = d.qi || 0, opts = QUIZ[qi][1];
    if (+val >= opts.length) return;
    const sc = d.sc || Array(ORI.length).fill(0); sc[opts[+val][1]] += 1; d.sc = sc;
    if (qi + 1 < QUIZ.length) { d.qi = qi + 1; await setst(uid, 'st', d); return ask(c); }
    const mask = quizMask(sc); await setf(uid, { ori: mask }); d.done = 1; await setst(uid, 'st', d);
    return show(c, quizText(mask), K([B('▶️ ادامه', 'st:nx', 'success')], [B('🔁 تست دوباره', 'st:rt')]));
  } else if (act === 'rt' && step === 'quiz') { fresh(d); await setst(uid, 'st', d); return ask(c); }
  else if (act === 'nx' && step === 'quiz' && d.done) { /* ادامه */ }
  else return;
  return advance(c, d);
}

// ── نمایش پروفایل ──
export async function profileShow(c, page = 1) {
  const p = await prof(c.uid);
  if (!p || !(p1Done(p) || p2Done(p))) return show(c, '👤 هنوز پروفایلی نساختی.\nاز بخش دوست‌یابی یا بنفیت شروع کن 👇', K([B('💘 دوست‌یابی', 'd:h'), B('🔥 بنفیت', 'b:h')], [HOME_BTN()]));
  const t = page === 1
    ? `👤 <b>پروفایل من — صفحه ۱: دوست‌یابی</b>\n\nنام: ${esc(p.fname)} ${esc(p.lname)}\nجنسیت: ${GEN[p.gender] || '—'}\nسن: ${p.age || '—'}\nشهر: ${esc(p.city) || '—'}\nتایپ: ${esc(p.ptype) || '—'}\nدنبال: ${SEEK[p.seek] || '—'} · بازه سنی: ${p.amin}–${p.amax}\nوضعیت نمایش در دوست‌یابی: ${p.dating ? '🟢 فعال' : '🔴 غیرفعال'}`
    : `👤 <b>پروفایل من — صفحه ۲: گرایش‌ها و علاقه‌ها</b>\n\n🧪 گرایش‌ها (نتیجه تست): ${mtxt(p.ori, ORI)}\nعلاقه‌ها: ${mtxt(p.intr, INTR)}\n🎤 خواننده: ${esc(p.singer) || '—'}\n🎬 فیلم/سریال: ${esc(p.movie) || '—'}\n🎯 سرگرمی: ${esc(p.hobby) || '—'}\n🎭 فانتزی‌ها: ${esc(p.fant) || '—'}\nبنفیت با: ${SEEK[p.bseek] || '—'}\n\n🔒 این صفحه در دوست‌یابی نمایش داده نمی‌شود؛ فقط کسی که در «بنفیت» به تو وصل می‌شود گرایش‌ها و علاقه‌هایت را می‌بیند (فانتزی‌ها هرگز).`;
  const other = page === 1 ? 2 : 1;
  return show(c, t, K([B(`📄 صفحه ${other}`, `pf:v:${other}`)], [B('✏️ ویرایش صفحه ۱', 'pf:e1'), B('✏️ ویرایش صفحه ۲', 'pf:e2')], [B('🗑 حذف پروفایل', 'pf:del', 'danger'), HOME_BTN()]));
}
export async function profileCb(c, r, parts) {
  const act = parts[1];
  if (act === 'v') return profileShow(c, parts[2] === '2' ? 2 : 1);
  if (act === 'e1') return run_(c, PAGE1, 'prof');
  if (act === 'e2') return run_(c, PAGE2, 'prof');
  if (act === 'del') return show(c, '⚠️ پروفایل و همه اطلاعاتش حذف بشه؟', K([B('✅ بله، حذف کن', 'pf:del2', 'danger'), B('🔙 نه', 'pf:v:1')]));
  if (act === 'del2') { await run('DELETE FROM profiles WHERE uid=:u', { u: c.uid }); await run('DELETE FROM bqueue WHERE uid=:u', { u: c.uid }); return show(c, '🗑 پروفایل حذف شد.', K([HOME_BTN()])); }
}

// ── دوست‌یابی ──
export async function datingHome(c) {
  if (!(await on('dating'))) return show(c, '⛔ بخش دوست‌یابی فعلاً غیرفعال است.', K([HOME_BTN()]));
  const p = await prof(c.uid);
  if (needed(p, 'dating').length) return show(c, '💘 <b>دوست‌یابی</b>\n\nبا آدم‌هایی هم‌سلیقه با خودت آشنا شو و ناشناس چت کن.\nاول اطلاعاتت رو کامل می‌کنیم: مشخصات، یه <b>تست گرایش</b> کوتاه و علاقه‌ها.\n' + ADULT, K([B('📝 شروع', 'd:reg')], [HOME_BTN()]));
  if (!p.dpaid) return show(c, `💘 پروفایلت آماده است.\nبرای فعال‌سازی${await ptag('pr_dreg')} بزن:`, K([B('✅ فعال‌سازی', 'd:act', 'success')], [HOME_BTN()]));
  return show(c, '💘 <b>دوست‌یابی</b>\n\n' + card(p, '👤') + '\n\n<b>دکمه‌ها:</b>\n🔎 <b>جستجو</b> — پروفایل‌های مناسب رو یکی‌یکی ببین و درخواست چت بده\n👤 <b>پروفایل من</b> — ویرایش مشخصات\n🟢/🔴 — پروفایلت برای بقیه نمایش داده بشه یا نه\n\nچی می‌خوای؟', K([B(`🔎 جستجو${await ptag('pr_dview')}`, 'd:s')], [B('👤 پروفایل من', 'pf:v:1'), B(p.dating ? '🟢 فعال' : '🔴 غیرفعال', 'd:t')], [HOME_BTN()]));
}
const candidate = (me, mep) => get(`SELECT p.* FROM profiles p JOIN users u ON u.id=p.uid
  WHERE p.dating=1 AND u.banned=0 AND p.uid>:cur AND p.uid!=:uid AND p.age BETWEEN :amin AND :amax
  AND (:seek=0 OR p.gender=:seek) AND (p.seek=0 OR p.seek=:gender) AND :age BETWEEN p.amin AND p.amax
  AND p.uid NOT IN (SELECT target FROM blocks WHERE owner=:uid) AND p.uid NOT IN (SELECT owner FROM blocks WHERE target=:uid)
  ORDER BY p.uid LIMIT 1`, { cur: me.cur, uid: mep.uid, amin: mep.amin, amax: mep.amax, seek: mep.seek, gender: mep.gender, age: mep.age });
async function datingNext(c, r) {
  const mep = await prof(c.uid);
  if (!mep || needed(mep, 'dating').length || !mep.dpaid) return datingHome(c);
  let cd = await candidate(r, mep);
  if (!cd && r.cur) { await run('UPDATE users SET cur=0 WHERE id=:u', { u: c.uid }); cd = await candidate(await user(c.uid), mep); }
  if (!cd) return show(c, '😕 فعلاً کسی با فیلترهات پیدا نشد. بعداً دوباره سر بزن.', K([B('🔄 تلاش دوباره', 'd:s'), HOME_BTN()]));
  if (!(await charge(c.uid, 'pr_dview'))) return show(c, await noCoin(c.uid, 'pr_dview'), buyKb());
  await run('UPDATE users SET cur=:x WHERE id=:u', { x: cd.uid, u: c.uid });
  return show(c, card(cd), K([B('💌 درخواست چت' + await ptag('pr_dreq'), `d:rq:${cd.uid}`, 'success'), B('⏭ بعدی', 'd:s')], [B('🚩 گزارش', `d:rp:${cd.uid}`, 'danger'), B('🔙 دوست‌یابی', 'd:h')]));
}
export async function datingCb(c, r, parts) {
  const uid = c.uid, act = parts[1];
  if (act === 'h') return datingHome(c);
  if (!(await on('dating'))) return datingHome(c);
  if (act === 'reg') { const steps = needed(await prof(uid), 'dating'); return steps.length ? run_(c, steps, 'dating') : datingHome(c); }
  if (act === 'act') {
    const p = await prof(uid);
    if (!p || needed(p, 'dating').length) return datingHome(c);
    if (!p.dpaid) { if (!(await charge(uid, 'pr_dreg'))) return show(c, await noCoin(uid, 'pr_dreg'), buyKb()); await setf(uid, { dpaid: 1 }); }
    await setf(uid, { dating: 1 }); return datingHome(c);
  }
  if (act === 't') { const p = await prof(uid); if (p) await setf(uid, { dating: p.dating ? 0 : 1 }); return datingHome(c); }
  if (act === 's') return datingNext(c, r);
  if (act === 'rq') return datingRequest(c, r, +parts[2]);
  if (act === 'ac') return datingAccept(c, r, +parts[2], true);
  if (act === 'no') return datingAccept(c, r, +parts[2], false);
  if (act === 'rp') { await chat.report(uid, +parts[2], 'dating'); await answer(c.q, '🚩 گزارش ثبت شد و کاربر برای تو مخفی شد.', true); return datingNext(c, await user(uid)); }
}
async function datingRequest(c, r, tid) {
  const uid = c.uid, t = await user(tid), tp = await prof(tid);
  if (!t || t.banned || !tp || !tp.dating || (await blocked(tid, uid))) return answer(c.q, 'این پروفایل دیگر در دسترس نیست.', true);
  if (await inSession(uid)) return answer(c.q, 'اول چت جاریت رو تموم کن.', true);
  if (await inSession(tid)) return answer(c.q, 'این کاربر الان در چت دیگری است.', true);
  if (await get('SELECT 1 AS x FROM dreq WHERE k=:k', { k: `${uid}:${tid}` })) return answer(c.q, 'قبلاً درخواست دادی؛ منتظر پاسخ باش.', true);
  if (!(await charge(uid, 'pr_dreq'))) return show(c, await noCoin(uid, 'pr_dreq'), buyKb());
  const ins = await all('INSERT OR IGNORE INTO dreq(k,frm,dst,ts) VALUES(:k,:f,:d,:t) RETURNING id', { k: `${uid}:${tid}`, f: uid, d: tid, t: now() });
  if (!ins.length) { await add(uid, await refundAmount(uid, 'pr_dreq')); return answer(c.q, 'قبلاً درخواست دادی؛ منتظر پاسخ باش.', true); }
  const rid = ins[0].id, mep = await prof(uid);
  const sent = await tell(tid, '💌 <b>درخواست چت جدید</b>\n\n' + card(mep, '👤') + '\n\nقبول می‌کنی؟', K([B('✅ قبول', `d:ac:${rid}`, 'success'), B('❌ رد', `d:no:${rid}`, 'danger')]));
  if (!sent) { await run('DELETE FROM dreq WHERE id=:i', { i: rid }); await add(uid, await refundAmount(uid, 'pr_dreq')); return answer(c.q, 'ارسال نشد (کاربر ربات رو بلاک کرده).', true); }
  return show(c, '✅ درخواستت ارسال شد. اگه قبول کنه خبرت می‌کنم.', K([B('⏭ ادامه جستجو', 'd:s'), B('🔙 دوست‌یابی', 'd:h')]));
}
async function datingAccept(c, r, rid, ok) {
  const uid = c.uid, rq = await get('SELECT * FROM dreq WHERE id=:i AND dst=:u', { i: rid, u: uid });
  if (!rq) return show(c, '⌛ این درخواست منقضی شده.', K([HOME_BTN()]));
  const frm = rq.frm;
  if (!(await all('DELETE FROM dreq WHERE id=:i RETURNING id', { i: rid })).length) return show(c, '⌛ این درخواست منقضی شده.', K([HOME_BTN()]));
  if (!ok) { await add(frm, await refundAmount(frm, 'pr_dreq')); await tell(frm, `😔 درخواست چتت پذیرفته نشد. ${COIN} هزینه‌اش برگشت.`); return show(c, '❌ درخواست رد شد.', K([HOME_BTN()])); }
  if ((await inSession(uid)) || (await inSession(frm))) { await add(frm, await refundAmount(frm, 'pr_dreq')); return show(c, '⚠️ یکی از طرفین الان در چت دیگری است.', K([HOME_BTN()])); }
  const pa = await prof(frm), pb = await prof(uid);
  await show(c, '✅ قبول کردی.');
  return chat.begin(frm, uid, 'dating', `🎉 درخواستت پذیرفته شد!\n\n${card(pb, '👤')}\n\nحالا می‌تونید ناشناس چت کنید. با دکمه‌های پایین مدیریتش کن.`, `🎉 چت شروع شد!\n\n${card(pa, '👤')}\n\nهر پیامی بنویسی برای طرف مقابل می‌ره.`);
}

// ── بنفیت ──
export async function benefitHome(c) {
  if (!(await on('benefit'))) return show(c, '⛔ بخش بنفیت فعلاً غیرفعال است.', K([HOME_BTN()]));
  const p = await prof(c.uid);
  if (needed(p, 'benefit').length) return show(c, '🔥 <b>بنفیت</b>\n\nهم‌گرایش پیدا کن و کاملاً ناشناس و یک‌بارمصرف چت کن.\nاول یه <b>تست گرایش</b> کوتاه می‌دی و علاقه‌هات رو می‌گی تا بتونم درست وصلت کنم:\n' + ADULT, K([B('📝 شروع', 'b:set')], [HOME_BTN()]));
  const qin = await get('SELECT 1 AS x FROM bqueue WHERE uid=:u', { u: c.uid });
  const rows = qin ? [[B('❌ لغو انتظار', 'b:x', 'danger')]] : [[B(`🔥 پیدا کن${await ptag('pr_bjoin')}`, 'b:go')]];
  rows.push([B('🧪 تست و علاقه‌ها از نو', 'b:re'), HOME_BTN()]);
  return show(c, '🔥 <b>بنفیت</b>\n\n' + `🧪 گرایش‌هات: ${mtxt(p.ori, ORI)}\nوصل می‌شی به: ${SEEK[p.bseek]}\n\n` + (qin ? '⏳ توی صف انتظاری...' : 'آماده‌ای؟') + '\n\n<b>دکمه‌ها:</b>\n🔥 <b>پیدا کن</b> — وصل می‌شی به یه نفر هم‌گرایش؛ چت ناشناس و یک‌بارمصرف\n🧪 <b>تست و علاقه‌ها از نو</b> — گرایش و علاقه‌هات رو عوض کن\n\n' + ADULT, K(...rows));
}
function bcard(o, shared) {
  const lines = ['🔥 <b>همدم پیدا شد!</b>\n', `${GEN[o.gender] || ''} · 🎂 ${o.age}`];
  if (o.city) lines[lines.length - 1] += ` · 📍 ${esc(o.city)}`;
  lines.push(`🧪 گرایش‌ها: ${mtxt(o.ori, ORI)}`, `💞 مشترک: ${shared}`);
  if (o.intr) lines.push(`🎯 علاقه‌ها: ${mtxt(o.intr, INTR)}`);
  for (const [lab, k] of [['🎤 خواننده', 'singer'], ['🎬 فیلم/سریال', 'movie'], ['🏷 سرگرمی', 'hobby']]) if (o[k]) lines.push(`${lab}: ${esc(o[k])}`);
  lines.push('\nکاملاً ناشناس هستید؛ پیام بنویس. رعایت رضایت و احترام الزامی است.');
  return lines.join('\n');
}
export async function benefitGo(c, r) {
  const uid = c.uid, p = await prof(uid);
  if (await inSession(uid)) return show(c, '⚠️ تو الان در چت هستی. اول تمومش کن.', K([HOME_BTN()]));
  if (!p || needed(p, 'benefit').length || p.age < 18) return benefitHome(c);
  if (await get('SELECT 1 AS x FROM bqueue WHERE uid=:u', { u: uid })) return benefitHome(c);
  if (!(await charge(uid, 'pr_bjoin'))) return show(c, await noCoin(uid, 'pr_bjoin'), buyKb());
  let cands = await all(`SELECT p.* FROM bqueue b JOIN profiles p ON p.uid=b.uid JOIN users u ON u.id=p.uid
    WHERE b.uid!=:uid AND u.banned=0 AND (p.bseek=0 OR p.bseek=:gender) AND (p.ori & :ori)!=0
    AND p.uid NOT IN (SELECT target FROM blocks WHERE owner=:uid) AND p.uid NOT IN (SELECT owner FROM blocks WHERE target=:uid) ORDER BY b.ts LIMIT 30`, { uid, gender: p.gender, ori: p.ori });
  if (p.bseek > 0) cands = cands.filter(x => x.gender === p.bseek);
  const score = x => ov(x.ori, p.ori) * 3 + ov(x.intr, p.intr);
  cands.sort((a, b) => (score(b) - score(a)) || (a.uid - b.uid));
  let best = null;
  for (const cd of cands) { // رزرو اتمیک: فقط اگر هنوز در صف است
    if ((await all('DELETE FROM bqueue WHERE uid=:b RETURNING uid', { b: cd.uid })).length) { best = cd; break; }
  }
  if (!best) {
    await run('INSERT OR IGNORE INTO bqueue(uid,ts) VALUES(:u,:t)', { u: uid, t: now() });
    return show(c, '⏳ <b>توی صف قرار گرفتی.</b>\nهمین که یه نفر هم‌گرایش پیدا بشه خبرت می‌کنم (حداکثر ۳۰ دقیقه).', K([B('❌ لغو انتظار', 'b:x', 'danger')], [HOME_BTN()]));
  }
  await run('DELETE FROM bqueue WHERE uid=:u', { u: uid });
  const shared = mtxt(best.ori & p.ori, ORI);
  await show(c, '✅ وصل شدی!');
  return chat.begin(uid, best.uid, 'benefit', bcard(best, shared), bcard(p, shared));
}
export async function benefitCb(c, r, parts) {
  const uid = c.uid, act = parts[1];
  if (act === 'h') return benefitHome(c);
  if (!(await on('benefit'))) return benefitHome(c);
  if (act === 'set') { const s = needed(await prof(uid), 'benefit'); return run_(c, s.length ? s : PAGE2, 'benefit'); }
  if (act === 're') { const p = await prof(uid); return run_(c, ['gender', 'age'].filter(k => !(p && p[k])).concat(PAGE2), 'benefit'); }
  if (act === 'go') return benefitGo(c, r);
  if (act === 'x') { await run('DELETE FROM bqueue WHERE uid=:u', { u: uid }); return benefitHome(c); }
}
