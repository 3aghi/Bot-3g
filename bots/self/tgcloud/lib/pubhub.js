// «🌐 سلف‌ساز عمومی» مثل pub_panel نسخهٔ پایتون: حالت عمومی/خصوصی، شارژ TON (روشن/خاموش با دلیل)، Gram، قیمت‌ها،
// کپچا، تأیید شماره، جوین اجباری کانال برای کاربران جدید. ربات خصوصی ← هیچ دروازه‌ای اجرا نمی‌شود.
import { ownerId, all, get, run, esc, btn, kb, panel, edit, answer, send, tg, flag, toggle, getS, putS, kvGet, kvSet, kvDel, isMember, rnd, toEn } from './kit.js';
import { tonOn, validAddr, COIN, CFG } from './gram.js';

const isOwner = uid => uid === ownerId();
const B = (t, d, s = '') => btn(t, d, s);
const onoff = v => (v ? '🟢 روشن' : '🔴 خاموش');
const items = async () => { try { const j = JSON.parse(await getS('gate_list', '[]')); return Array.isArray(j) ? j.filter(x => x && x.ref) : []; } catch { return []; } };

export async function hubView(note = null) {
  const pub = await flag('public'), cap = await flag('gate_captcha'), ph = await flag('gate_phone'), gj = await items();
  const per = Number(toEn(await getS('gram_per_ton', '0'))) || 0, wal = await getS('gram_wallet', ''), on = await tonOn();
  const why = on ? '' : (!per ? 'نرخ (Gram برای هر ۱ TON) هنوز گذاشته نشده' : !validAddr(wal) ? 'آدرس کیف TON هنوز گذاشته نشده یا معتبر نیست' : '');
  const n = async q => Number((await get(q)).n || 0);
  const [users, tot] = [await n('SELECT COUNT(*) AS n FROM gwallet'), await n('SELECT COALESCE(SUM(bal),0) AS n FROM gwallet')];
  const lines = [...(note ? [note, ''] : []),
    `وضعیت ربات: ${pub ? '🌐 <b>عمومی</b> (کاربران خودشان سلف می‌خرند)' : '🔒 <b>خصوصی</b> (فقط تو)'}`,
    `👥 کیف‌ها: <b>${users}</b> · ${COIN} در گردش: <b>${tot}</b>`,
    `💎 شارژ با TON: ${on ? '🟢 <b>روشن</b>' : '🔴 <b>خاموش</b>'}${why ? `\n⚠️ دلیل: ${why}` : ''}`,
    `🎁 روزانه: <code>${esc(await getS('gram_daily', '') || '—')}</code> · 👥 دعوت: <code>${esc(await getS('gram_ref', '') || '—')}</code> · 🔁 کارمزد: <code>${esc(await getS('gram_fee', '') || '—')}</code>٪`,
    `💱 نرخ: <code>${per || '—'}</code> Gram = ۱ TON · 👛 کیف: <code>${wal ? esc(wal.slice(0, 6) + '…' + wal.slice(-4)) : '—'}</code>`,
    `🧩 کپچا: ${onoff(cap)} · 📱 تأیید شماره: ${onoff(ph)} · 🔒 جوین اجباری: <b>${gj.length}</b> کانال`, '',
    '',
    '<b>راهنمای دکمه‌ها</b>',
    '🌐 <b>عمومی/خصوصی</b> — عمومی: هر کسی وارد ربات شود می‌تواند با Gram سلف بخرد. خصوصی: فقط تو.',
    '💰 <b>قیمت پلن‌ها</b> — قیمت هر پلن و مدت به Gram. قیمت ۰ یعنی آن گزینه فروخته نمی‌شود.',
    '🎁 <b>Gram روزانه</b> — هدیهٔ رایگان هر روز برای هر کاربر.',
    '👥 <b>پاداش دعوت</b> — Gram هدیه برای کسی که با لینکش آدم جدید بیاورد.',
    '🔁 <b>کارمزد انتقال</b> — درصدی که از انتقال Gram بین کاربران کم می‌شود.',
    '💎 <b>Gram برای هر ۱ TON</b> — نرخ شارژ. بدون این عدد شارژ TON خاموش است.',
    '👛 <b>آدرس کیف TON</b> — کیفی که کاربران TON را به آن می‌فرستند. بدون آن هم شارژ TON خاموش است.',
    '🧩 <b>کپچا</b> — کاربر جدید باید یک سؤال جمع ساده را جواب دهد.',
    '📱 <b>تأیید شماره</b> — کاربر جدید باید شمارهٔ خودش را بفرستد.',
    '🔒 <b>جوین اجباری</b> — کاربر باید در کانال‌هایی که اضافه می‌کنی عضو باشد.',
    '➕➖ <b>تعدیل Gram</b> — دادن یا گرفتن Gram از یک کاربر با آیدی.',
    '👑 <b>فروش VIP</b> — روشن: پلن VIP هم در فروشگاه می‌آید.',
    '📊 <b>آمار</b> — تعداد کیف‌ها و پرداخت‌ها.'];
  const cfgBtns = CFG.map(([k, l]) => B(l, `g:c:${k}`));
  const rows = [[B(pub ? '🔒 خصوصی کردن' : '🌐 عمومی کردن', 'p:pub', pub ? 'danger' : 'success'), B('💰 قیمت پلن‌ها', 'g:cp')]];
  for (let i = 0; i < cfgBtns.length; i += 2) rows.push(cfgBtns.slice(i, i + 2));
  rows.push([B(`🧩 کپچا: ${cap ? 'روشن' : 'خاموش'}`, 'p:cap'), B(`📱 تأیید شماره: ${ph ? 'روشن' : 'خاموش'}`, 'p:ph')],
    [B('🔒 جوین اجباری کانال‌ها', 'p:gj'), B('➕➖ تعدیل Gram', 'g:ca')],
    [B((await flag('gram_vip', '0')) ? '👑 فروش VIP: روشن' : '👑 فروش VIP: خاموش', 'g:cv'), B('📊 آمار', 'g:cs')], [B('🔙 پنل مالک', 's:own')]);
  return [panel('🌐 سلف‌ساز عمومی', lines), kb(...rows)];
}
async function gjView(note = null) {
  const l = await items();
  return [panel('🔒 جوین اجباری', [...(note ? [note, ''] : []), l.length ? l.map((x, i) => `${i + 1}) ${esc(x.title || x.ref)} — <code>${esc(x.ref)}</code>`).join('\n') : 'هنوز کانالی نیست.',
    '', 'ربات باید در هر کانال ادمین باشد تا عضویت را بسنجد. کاربر جدید تا عضو نشود جلو نمی‌رود.']),
  kb([B('➕ افزودن کانال', 'p:gja', 'success')], ...l.map((x, i) => [B(`🗑 ${i + 1}) ${String(x.title || x.ref).slice(0, 22)}`, `p:gjx:${i}`, 'danger')]), [B('🔙', 'p:hub')])];
}

/** دروازهٔ کاربر جدید در حالت عمومی. true = جلوی کاربر گرفته شد و پیام مناسب فرستاده شد. */
async function gate(uid, chat) {
  if (isOwner(uid) || globalThis.__saghiSub?.() || !(await flag('public'))) return false;
  const gj = await items();
  if (gj.length && !(await kvGet(`gj:${uid}`))) {
    const miss = [];
    for (const x of gj) if ((await isMember(x.ref, uid)) === false) miss.push(x);
    if (miss.length) {
      await send(chat, panel('🔒 عضویت در کانال', ['برای استفاده از ربات اول در کانال(ها) عضو شو، بعد «عضو شدم» را بزن:']),
        kb(...miss.map(x => [B(`📣 ${String(x.title || x.ref).slice(0, 26)}`, '', '', x.link || (String(x.ref).startsWith('@') ? 'https://t.me/' + x.ref.slice(1) : undefined))]), [B('✅ عضو شدم', 'p:chk', 'success')]));
      return true;
    }
    await kvSet(`gj:${uid}`, 1, 600);
  }
  if (await flag('gate_captcha') && !(await kvGet(`cp:${uid}`))) { await captcha(chat, uid); return true; }
  if (await flag('gate_phone') && !(await kvGet(`ph:${uid}`))) { await askPhone(chat); return true; }
  return false;
}
async function captcha(chat, uid) {
  const a = rnd(2, 9), b = rnd(2, 9), ans = a + b, set = new Set([ans]);
  while (set.size < 4) set.add(Math.max(1, ans + rnd(-5, 5)));
  await kvSet(`cap:${uid}`, ans, 300);
  const opts = [...set].sort(() => Math.random() - 0.5);
  await send(chat, panel('🧩 تأیید انسان بودن', [`حاصل <b>${a} + ${b}</b> چند می‌شود؟`]), kb(opts.map(o => B(String(o), `p:cap:${o}`))));
}
const askPhone = chat => send(chat, panel('📱 تأیید شماره', ['برای ادامه، دکمهٔ پایین را بزن تا شمارهٔ خودت فرستاده شود (فقط شمارهٔ خودت پذیرفته می‌شود).']),
  { keyboard: [[{ text: '📱 ارسال شمارهٔ من', request_contact: true }]], resize_keyboard: true, one_time_keyboard: true });

/** پیام خصوصی: شماره، افزودن کانال جوین اجباری، و دروازه. true = مصرف شد. */
export async function pubMessage(m, state) {
  const uid = m.from.id, chat = m.chat.id;
  if (m.contact && !isOwner(uid) && !globalThis.__saghiSub?.()) {
    if (m.contact.user_id !== uid) { await send(chat, '❌ فقط شمارهٔ خودت پذیرفته می‌شود.'); return true; }
    await kvSet(`ph:${uid}`, String(m.contact.phone_number || '').slice(-15), 0);
    await send(chat, '✅ شمارهٔ تو ثبت شد.', { remove_keyboard: true });
    if (await gate(uid, chat)) return true;
    return false; // ادامه به صفحهٔ خانه
  }
  if (state?.a === 'pj_add' && isOwner(uid)) {
    const t = String(m.text || '').trim().replace(/^https?:\/\/t\.me\//, '@');
    if (!/^@[A-Za-z0-9_]{4,32}$/.test(t) && !/^-100\d{5,}$/.test(t)) { await send(chat, '❌ @یوزرنیم کانال یا آیدی عددی (مثل -100123…) بفرست.'); return true; }
    await kvDel(`st:${uid}`);
    const r = await tg('getChat', { chat_id: t });
    if (!r.ok) { await send(chat, '❌ کانال پیدا نشد؛ ربات را در آن ادمین کن و دوباره بفرست.'); return true; }
    const mem = await isMember(t, uid), l = await items();
    if (l.length < 5 && !l.some(x => String(x.ref) === t)) l.push({ ref: t, title: String(r.r.title || t).slice(0, 40), link: r.r.username ? 'https://t.me/' + r.r.username : '' });
    await putS('gate_list', JSON.stringify(l));
    const [tx, k] = await gjView(mem === null ? '⚠️ ثبت شد ولی ربات ادمین نیست؛ تا ادمین نشود عضویت سنجیده نمی‌شود.' : '✅ ثبت شد.'); await send(chat, tx, k); return true;
  }
  if (isOwner(uid)) return false;
  return gate(uid, chat);
}
/** callbackها: p:* و دروازه برای بقیهٔ دکمه‌های کاربران. true = مصرف شد. */
export async function pubCallback(q) {
  const [p, act, a1] = String(q.data || '').split(':'), uid = q.from.id, show = async v => { const [t, k] = await v; await edit(q, t, k); };
  if (p !== 'p') return isOwner(uid) ? false : ((await gate(uid, q.message?.chat?.id || uid)) ? (await answer(q), true) : false);
  if (act === 'chk') { await kvDel(`gj:${uid}`); await answer(q); if (await gate(uid, q.message.chat.id)) return true; await send(q.message.chat.id, '✅ تأیید شد. /start'); return true; }
  if (act === 'cap' && a1 !== undefined) {
    const ans = Number(await kvGet(`cap:${uid}`) || 0);
    if (ans && Number(a1) === ans) { await kvSet(`cp:${uid}`, 1, 0); await kvDel(`cap:${uid}`); await answer(q, '✅'); if (await gate(uid, q.message.chat.id)) return true; await send(q.message.chat.id, '✅ تأیید شد. /start'); return true; }
    await answer(q, '❌ اشتباه بود؛ دوباره.', true); await captcha(q.message.chat.id, uid); return true;
  }
  if (!isOwner(uid)) { await answer(q, 'فقط مالک.', true); return true; }
  await answer(q);
  if (act === 'hub') return await show(hubView()), true;
  if (act === 'pub') { await toggle('public'); return await show(hubView('✅ حالت عوض شد.')), true; }
  if (act === 'cap') { await toggle('gate_captcha'); return await show(hubView()), true; }
  if (act === 'ph') { await toggle('gate_phone'); return await show(hubView()), true; }
  if (act === 'gj') return await show(gjView()), true;
  if (act === 'gja') { await kvSet(`st:${uid}`, { a: 'pj_add' }); await send(q.message.chat.id, 'یوزرنیم کانال را بفرست (مثل <code>@mychannel</code>)؛ ربات باید در آن ادمین باشد.'); return true; }
  if (act === 'gjx') { const l = await items(); l.splice(Number(a1), 1); await putS('gate_list', JSON.stringify(l)); return await show(gjView('✅ حذف شد.')), true; }
  return true;
}
