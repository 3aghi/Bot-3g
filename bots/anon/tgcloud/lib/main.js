// روتر اصلی ربات چت ناشناس (پورت main.py): /start، لینک ناشناس، منو، پیام‌ها و دکمه‌ها.
import { all, get, run, now, esc, B, K, HOME_BTN, COIN, show, tell, answer, tg, user, ensure, setst, sdOf, inSession, blocked, addBlock, on, Si, charge, add, bal, ptag, buyKb, noCoin, refundAmount, isAdmin, S, gate, flood, linkOf, kvDel, kvGet, kvSet, RM, isForbidden, botUsername, ownerId } from './core.js';
import * as chat from './chat.js';
import * as pf from './prof.js';
import * as shop from './shop.js';
import * as wh from './whisper.js';
import * as panel from './panel.js';

export async function homeKb(uid) {
  const lab = async (sec, text) => ((await on(sec)) ? text : '⛔ ' + text.split(' ').slice(1).join(' '));
  const rows = [[B('🔗 لینک ناشناس من', 'm:link')], [B(await lab('dating', '💘 دوست‌یابی'), 'd:h'), B(await lab('benefit', '🔥 بنفیت'), 'b:h')],
    [B(await lab('whisper', '🤫 نجوا'), 'm:wh'), B('👤 پروفایل من', 'pf:v:1')], [B(`${COIN} کیف پول و خرید`, 's:h', 'success')]];
  const sup = (await S('support')).replace(/^@/, '');
  if (sup) rows.push([B('🆘 پشتیبانی', null, 'primary', `https://t.me/${sup}`)]);
  if (await isAdmin(uid)) rows.push([B('🛠 پنل مدیریت', 'p:h', 'danger')]);
  return K(...rows);
}
export async function home(c, note = '') {
  const r = await user(c.uid);
  if (r && r.state !== 'chat') await setst(c.uid);
  return show(c, (note ? note + '\n\n' : '') + `🎭 <b>به ربات چت ناشناس خوش اومدی!</b>\n\n<b>دکمه‌ها:</b>\n🔗 <b>لینک ناشناس من</b> — لینک اختصاصی بگیر؛ بقیه ناشناس بهت پیام می‌دن و جواب می‌دی\n💘 <b>دوست‌یابی</b> — با پروفایل و جستجو با آدم‌های هم‌سلیقه آشنا شو\n🔥 <b>بنفیت</b> — هم‌گرایش پیدا کن و یک‌بارمصرف ناشناس چت کن\n🤫 <b>نجوا</b> — پیام مخفی در گروه و کانال (فقط مخاطب می‌بیند)\n👤 <b>پروفایل من</b> — مشخصات و عکس خودت\n${COIN} <b>کیف پول و خرید</b> — موجودی و خرید سکه\n\nموجودی: <b>${await bal(c.uid)}</b> ${COIN}`, await homeKb(c.uid));
}

// ── لینک ناشناس ──
async function openLink(c, code) {
  const o = await get('SELECT id,banned FROM users WHERE code=:c', { c: code });
  if (!o || o.banned) return tell(c.chat, '❌ این لینک معتبر نیست.', K([HOME_BTN()]));
  if (o.id === c.uid) return tell(c.chat, '😄 این لینک خودته! بده به بقیه تا بهت پیام ناشناس بفرستن.', K([B('🔗 لینک من', 'm:link'), HOME_BTN()]));
  if (!(await on('link'))) return tell(c.chat, '⛔ بخش لینک ناشناس فعلاً غیرفعال است.', K([HOME_BTN()]));
  if (await blocked(o.id, c.uid)) return tell(c.chat, '🚫 امکان ارسال پیام به این کاربر وجود ندارد.');
  await setst(c.uid, `to:${o.id}`, { paid: 0 });
  if (await gate(c)) return;
  return linkPrompt(c);
}
const linkPrompt = async c => { const to = Number(String((await user(c.uid)).state).slice(3)), gr = to ? await kvGet(`lg:${to}`) : null; return show(c, (gr ? `💬 ${esc(gr)}\n\n` : '') + '✍️ <b>پیامت رو بنویس</b> (متن، عکس، ویس، ویدیو، استیکر... هرچی!)\nکاملاً ناشناس می‌رسه 🎭 تا وقتی «پایان» نزنی پیام‌هات به همین نفر می‌رسه.' + (await ptag('pr_link')), K([B('🏁 پایان', 'm:h', 'danger')])); };
async function linkSend(c, r, m) {
  const uid = c.uid, oid = +r.state.slice(3), d = sdOf(r), o = await user(oid);
  if (!o || o.banned || !(await on('link'))) { await setst(uid); return tell(c.chat, '❌ ارسال ممکن نیست.', K([HOME_BTN()])); }
  if (await blocked(oid, uid)) { await setst(uid); return tell(c.chat, '🚫 امکان ارسال پیام به این کاربر وجود ندارد.'); }
  if (await flood(uid)) return;
  let paid = 0;
  if (!d.paid) {
    if (!(await charge(uid, 'pr_link'))) return tell(c.chat, await noCoin(uid, 'pr_link'), buyKb());
    paid = await refundAmount(uid, 'pr_link'); await setst(uid, r.state, { paid: 1 });
  }
  await run('INSERT OR IGNORE INTO anon(k,owner,visitor) VALUES(:k,:o,:v)', { k: `${oid}:${uid}`, o: oid, v: uid });
  const pid = (await get('SELECT id FROM anon WHERE k=:k', { k: `${oid}:${uid}` })).id;
  const cp = await tg('copyMessage', { chat_id: oid, from_chat_id: uid, message_id: m.message_id, reply_markup: K([B('↩️ پاسخ به پیام ناشناس', `r:${pid}`), B('🚫 بلاک', `x:${pid}`, 'danger')]) });
  if (!cp.ok) {
    await add(uid, paid); await setst(uid, r.state, { paid: 0 });
    return tell(c.chat, isForbidden(cp.err) ? '⚠️ این کاربر ربات رو بلاک کرده و پیام نرسید.' : '⚠️ ارسال نشد، دوباره تلاش کن.');
  }
  await tg('setMessageReaction', { chat_id: c.chat, message_id: m.message_id, reaction: [{ type: 'emoji', emoji: '👌' }] });
}
async function replySend(c, r, m) {
  const uid = c.uid, pid = +r.state.slice(3), a = await get('SELECT * FROM anon WHERE id=:i', { i: pid });
  if (!a || ![a.owner, a.visitor].includes(uid)) { await setst(uid); return; }
  const tgt = uid === a.owner ? a.visitor : a.owner;
  if (await blocked(tgt, uid)) { await setst(uid); return tell(c.chat, '🚫 امکان ارسال پیام وجود ندارد.', K([HOME_BTN()])); }
  if (await flood(uid)) return;
  const cp = await tg('copyMessage', { chat_id: tgt, from_chat_id: uid, message_id: m.message_id, reply_markup: K([B('↩️ پاسخ', `r:${pid}`), B('🚫 بلاک', `x:${pid}`, 'danger')]) });
  if (cp.ok) await tg('setMessageReaction', { chat_id: c.chat, message_id: m.message_id, reaction: [{ type: 'emoji', emoji: '👌' }] });
  else if (isForbidden(cp.err)) await tell(c.chat, '⚠️ طرف مقابل ربات رو بلاک کرده.');
}
async function anonCb(c, r, parts) {
  const uid = c.uid, act = parts[0], pid = +parts[1], a = await get('SELECT * FROM anon WHERE id=:i', { i: pid });
  if (!a || ![a.owner, a.visitor].includes(uid)) return answer(c.q, '⌛ منقضی شده.', true);
  const other = uid === a.owner ? a.visitor : a.owner;
  if (act === 'x') { await addBlock(uid, other); return answer(c.q, '🚫 بلاک شد؛ دیگه نمی‌تونه پیام بده.', true); }
  if (await inSession(uid)) return answer(c.q, 'اول چت جاری رو تموم کن.', true);
  if (await blocked(other, uid)) return answer(c.q, '🚫 امکان ارسال پیام وجود ندارد.', true);
  await setst(uid, `rp:${pid}`); await answer(c.q);
  return tell(c.chat, '✍️ <b>پاسخت رو بنویس</b>؛ هر چند پیام خواستی بفرست.', K([B('✅ پایان پاسخ', 'm:h', 'success')]));
}
async function myLink(c) {
  const r = await user(c.uid), link = await linkOf(r.code), nb = Number((await get('SELECT COUNT(*) AS n FROM blocks WHERE owner=:o', { o: c.uid })).n);
  return show(c, `🔗 <b>لینک ناشناس تو</b>\n\n<code>${link}</code>\n\nاین لینک رو توی بیو، چنل یا استوری بذار تا بقیه ناشناس بهت پیام بدن و بتونی جوابشون رو بدی.\n\n<b>دکمه‌ها:</b>\n📤 <b>اشتراک‌گذاری</b> — لینک رو برای دوستات بفرست\n🔄 <b>لینک جدید</b> — لینک قبلی باطل می‌شه و یکی تازه می‌گیری\n🚫 <b>بلاک‌شده‌ها</b> — کسانی که بلاک کردی؛ از اینجا آزادشون کن\n✏️ <b>متن خوشامد لینک</b> — پیامی که فرستنده بالای صفحهٔ نوشتن می‌بینه`,
    K([B('📤 اشتراک‌گذاری لینک', null, 'primary', `https://t.me/share/url?url=${encodeURIComponent(link)}`)], [B('🔄 لینک جدید', 'm:rl'), B(`🚫 بلاک‌شده‌ها (${nb})`, 'm:ub')], [B('✏️ متن خوشامد لینک', 'm:gr')], [HOME_BTN()]));
}
async function whisperInfo(c) {
  const un = await botUsername();
  return show(c, `🤫 <b>نجوا</b>\n\nتوی هر گروه، سوپرگروه یا کانالی بنویس:\n<code>@${un} - متن پیام @یوزرنیم</code>\n\nبعد روی نتیجه بزن تا ارسال شه. فقط گیرنده با دکمه «👁 نمایش» می‌تونه متن رو روی صفحه‌ش ببینه.\n• بار اول یوزرنیم یا آیدی عددی لازمه\n• دفعات بعد فقط <code>@${un} متن</code> بنویس؛ منوی کسانی که قبلاً براشون نجوا فرستادی میاد\n• در کانال هم کار می‌کنه (مثلاً مدیر به مدیر دیگه)` + (await ptag('pr_whis')),
    K([{ text: '🤫 امتحان کن', switch_inline_query: ' - سلام @' }], [HOME_BTN()]));
}

// ── نگهبان (بدون cron: روی تعامل‌ها حداکثر هر ۱۲۰ ثانیه) ──
export async function janitor() {
  const t = now(), last = Number(await S('_jan_at')) || 0;
  if (t - last < 120) return;
  const claim = await all("INSERT INTO settings(key,value) VALUES('_jan_at',:t) ON CONFLICT(key) DO UPDATE SET value=:t WHERE CAST(settings.value AS INTEGER)=:l RETURNING key", { t: String(t), l: last });
  if (!claim.length) return;
  const old = await all('DELETE FROM bqueue WHERE ts<:t RETURNING uid', { t: t - 1800 });
  for (const o of old) await tell(o.uid, '⌛ زمان انتظار در صف بنفیت تموم شد. دوباره امتحان کن.', K([B('🔥 بنفیت', 'b:h'), HOME_BTN()]));
  await run('DELETE FROM dreq WHERE ts<:t', { t: t - 3 * 86400 });
  await run("UPDATE pays SET status=3 WHERE kind='ton' AND status=0 AND ts<:t", { t: t - 172800 });
  await wh.purge();
  await run('DELETE FROM kv WHERE until>0 AND until<:t', { t });
}

/** کار دوره‌ای (هر دقیقه با آلارم میزبان): شارژ خودکار TON، نگهبان، ادامهٔ ارسال همگانی. */
export async function tick() {
  try { await shop.pollIfDue(20); } catch {}
  try { await janitor(); } catch {}
  try { if (await kvGet('bc')) await panel.broadcastStep(null); } catch {}
  return true;
}

// ── پیام‌ها ──
export async function onMessage(m) {
  if (!m || !m.from || m.from.is_bot) return;
  if (m.chat.type !== 'private') { if (m.via_bot && m.reply_to_message) return wh.bindReply(m); if (m.reply_to_message && /^(\/?(نجوا|whisper)(@\w+)?)\s/i.test(String(m.text || ''))) return wh.fromReply(m); return; }
  await janitor();
  if (m.successful_payment) { await ensure(m.from); return shop.onPaid(m); }
  const u = m.from, c = { uid: u.id, chat: m.chat.id, q: null }, text = String(m.text || '');
  const cmd = text.startsWith('/') ? text.split(/\s+/)[0].split('@')[0] : '';
  if (cmd === '/start') {
    const arg = text.split(/\s+/)[1] || '', ref = arg.startsWith('ref_') && /^\d+$/.test(arg.slice(4)) ? +arg.slice(4) : 0;
    const [r, created] = await ensure(u, ref && ref !== u.id ? ref : 0);
    if (r.banned) return;
    if (await isAdmin(u.id) && !(await kvGet('inl_chk'))) { await kvSet('inl_chk', 1, 86400); const me = await tg('getMe', {}); if (me.ok && !me.r.supports_inline_queries) await tell(c.chat, '⚠️ حالت اینلاین ربات خاموش است و «نجوا» کار نمی‌کند. در BotFather: /setinline را بزن و ربات را انتخاب کن.'); }
    if (created && ref && ref !== u.id) await shop.creditRef(ref, u.id);
    if (await inSession(u.id)) return tell(c.chat, '⚠️ تو الان در چت هستی. با «🛑 پایان چت» تمومش کن.');
    if (arg.startsWith('l_')) return openLink(c, arg.slice(2));
    if (arg === 'buy') { if (await gate(c)) return; return shop.shopHome(c); }
    if (await gate(c)) return;
    return home(c);
  }
  const [r] = await ensure(u);
  if (r.banned) return;
  if (cmd && cmd !== '/menu' && cmd !== '/help') return; // دستور ناشناخته به‌عنوان پیام ناشناس ارسال نشود
  if (cmd === '/menu' || cmd === '/help') {
    if (await inSession(u.id)) return tell(c.chat, '⚠️ در چت هستی؛ با «🛑 پایان چت» تمومش کن.');
    if (await gate(c)) return;
    return home(c);
  }
  const st = r.state;
  if (await inSession(u.id)) {
    if (text === chat.BTN_END) return chat.end(u.id);
    if (text === chat.BTN_REP) { const s = await inSession(u.id); await chat.report(u.id, s.peer, s.kind); await chat.end(u.id); return tell(c.chat, '🚩 گزارش ثبت شد و چت بسته شد. ممنون.'); }
    if (text === chat.BTN_NEXT) { const s = await inSession(u.id); if (s.kind === 'benefit') { await chat.end(u.id); return pf.benefitGo(c, await user(u.id)); } }
    return chat.relay(m);
  }
  if (st === 'chat') await setst(u.id);
  if (chat.CHAT_BTNS.includes(text)) return tell(c.chat, 'چت فعالی نداری.', RM);
  if (st === 'gr') { await setst(u.id); const t = (m.text || '').trim().slice(0, 200); if (t === 'حذف') await kvDel(`lg:${u.id}`); else if (t) await kvSet(`lg:${u.id}`, t, 3650 * 86400); return myLink(c); }
  if (st === 'st') return pf.stepText(c, r, m);
  if (st.startsWith('to:')) return linkSend(c, r, m);
  if (st.startsWith('rp:')) return replySend(c, r, m);
  if (st.startsWith('buy:')) return shop.buyAmount(c, r, m);
  if (st.startsWith('pn:') && (await isAdmin(u.id))) return panel.onInput(c, r, m);
  return home(c);
}

// ── دکمه‌ها ──
export async function onCallback(q) {
  if (!q.from) return;
  try { await route(q); } finally { await answer(q); }
}
async function route(q) {
  const d = String(q.data || '');
  if (d.startsWith('w:')) return wh.view(q);        // ممکن است از پیام اینلاین باشد (بدون message)
  if (!q.message) return;
  await janitor();
  const u = q.from, c = { uid: u.id, chat: q.message.chat.id, q };
  let [r] = await ensure(u);
  if (r.banned) return;
  const parts = d.split(':'), k = parts[0];
  if (k === 'm') return menuCb(c, r, parts);
  if (k === 'r' || k === 'x') return anonCb(c, r, parts);
  if (['d', 'b', 'pf', 'st'].includes(k) && (await gate(c))) return;
  if (k === 'st') return pf.stepCb(c, r, parts);
  if (k === 'pf') return pf.profileCb(c, r, parts);
  if (k === 'd') return pf.datingCb(c, r, parts);
  if (k === 'b') return pf.benefitCb(c, r, parts);
  if (k === 's') return shop.shopCb(c, r, parts);
  if (k === 'p' && (await isAdmin(u.id))) return panel.cb(c, r, parts);
}
async function menuCb(c, r, parts) {
  const uid = c.uid, act = parts[1];
  if (act === 'chk') {
    await kvDel(`joined:${uid}`);
    if (await gate(c)) return answer(c.q, 'هنوز عضو نشدی!', true);
    await answer(c.q);
    return r.state.startsWith('to:') ? linkPrompt(c) : home(c);
  }
  if (act === 'h') return (await inSession(uid)) ? null : home(c);
  if (act === 'link') return (await on('link')) ? myLink(c) : show(c, '⛔ بخش لینک ناشناس فعلاً غیرفعال است.', K([HOME_BTN()]));
  if (act === 'rl') { await run('UPDATE users SET code=:c WHERE id=:u', { c: await (await import('./core.js')).makeCode(), u: uid }); return myLink(c); }
  if (act === 'ub') {
    const bl = await all('SELECT id FROM blocks WHERE owner=:o ORDER BY id LIMIT 20', { o: uid });
    if (!bl.length) return myLink(c);
    return show(c, `🚫 <b>بلاک‌شده‌ها</b> (${bl.length})\n\nهویت فرستنده‌ها پنهان می‌ماند؛ هر کدام را جدا آزاد کن یا همه را.`,
      K(...bl.map((x, i) => [B(`🔓 آزاد کردن #${i + 1}`, `m:uu:${x.id}`)]), [B('🔓 آزاد کردن همه', 'm:ua', 'danger')], [B('🔙 بازگشت', 'm:link')]));
  }
  if (act === 'uu') { await run('DELETE FROM blocks WHERE id=:i AND owner=:o', { i: Number(parts[2]) || 0, o: uid }); await answer(c.q, 'آزاد شد'); return menuCb(c, r, ['m', 'ub']); }
  if (act === 'ua') { await run('DELETE FROM blocks WHERE owner=:o', { o: uid }); await answer(c.q, 'همه آزاد شدند'); return myLink(c); }
  if (act === 'gr') { await setst(uid, 'gr'); await answer(c.q); const cur = await kvGet(`lg:${uid}`); return show(c, `✏️ <b>متن خوشامد لینک</b>\n\nاین متن بالای صفحهٔ «پیامت رو بنویس» به کسی که لینکت را باز می‌کند نشان داده می‌شود (حداکثر ۲۰۰ نویسه).\nفعلی: ${cur ? esc(cur) : '—'}\n\nمتن جدید را بفرست. برای حذف بنویس «حذف».`, K([B('🔙 بازگشت', 'm:link')])); }
  if (act === 'wh') return (await on('whisper')) ? whisperInfo(c) : show(c, '⛔ بخش نجوا فعلاً غیرفعال است.', K([HOME_BTN()]));
}
export async function onInline(iq) { await janitor(); return wh.onInline(iq); }
export const onChosen = cr => wh.onChosen(cr);
export const onPreCheckout = q => shop.onPreCheckout(q);
