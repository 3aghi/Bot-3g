// رابط ربات مسابقه و قرعه‌کشی: کاربر + پنل مدیران + ویزارد ساخت کمپین + رویدادهای گروه.
import * as C from './ct_core.js';
import { btn, kb, panel, send, edit, answer, tg, esc, now, kvGet, kvSet, kvDel, gc, botUsername, getS, putS, all, get, run, randomChars, ownerId, rnd } from './kit.js';
const { AppErr, KINDS, STATUS_FA, CHAT_KINDS, RANKED, PERMS } = C;
const BACK = (d = 'h') => [btn('🔙 بازگشت', d, '')];
const fa = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
const fdt = t => t ? new Date((t + 12600) * 1000).toISOString().slice(0, 16).replace('T', ' ') : '—';
const mention = (uid, name) => `<a href="tg://user?id=${uid}">${esc(name || uid)}</a>`;
export function parseDuration(s) {
  const t = C.norm(s); const m = t.match(/^(\d+(?:\.\d+)?)\s*(d|h|m|روز|ساعت|دقیقه)?$/); if (!m) return 0;
  const n = Number(m[1]), u = m[2] || 'h'; return Math.round(n * ({ d: 86400, روز: 86400, h: 3600, ساعت: 3600, m: 60, دقیقه: 60 }[u]));
}
const st = uid => kvGet('st:' + uid), stSet = (uid, v) => kvSet('st:' + uid, v, 3600), stClear = uid => kvDel('st:' + uid);

// ── اجرای زمان‌بندی تنبل + قرعهٔ خودکار + اعلام ──
export async function janitor() {
  const t = now(), last = Number(await getS('_jan_at', '0')) || 0; if (t - last < 15) return;
  if (!(await all("INSERT INTO settings(key,value) VALUES('_jan_at',:t) ON CONFLICT(key) DO UPDATE SET value=:t WHERE CAST(settings.value AS INTEGER)=:l RETURNING key", { t: String(t), l: last })).length) return;
  for (const [ev, id] of await C.tick()) { const c = await C.campaign(id); if (ev === 'ended') await send(c.created_by, `⏰ کمپین «${esc(c.title)}» به‌پایان رسید.`); else await send(c.created_by, `▶️ کمپین «${esc(c.title)}» شروع شد.`); }
  if ((await C.G('auto_draw')) === '1') for (const id of await C.pendingAutoDraw()) if (await C.autodrawMark(id)) {
    try { const c = await C.campaign(id), r = await C.draw(ownerId(), id); await announce(c, r); } catch (e) { await send(ownerId(), `⚠️ قرعهٔ خودکار کمپین ${id} انجام نشد: ${esc(e.fa || e.message)}`); }
  }
  if (t % 50 === 0) { await gc(); }
}
async function announce(c, r) {
  const ws = r.winners.length ? r.winners.map(w => `${fa(w.rank)}. ${mention(w.uid, w.name)}`).join('\n') : 'شرکت‌کنندهٔ واجد شرایطی نبود.';
  const txt = (await C.G('result_template')).replace('{title}', esc(c.title)).replace('{winners}', ws).replace('{count}', fa(r.eligible)) + `\n\n🔎 راستی‌آزمایی: /start c${c.id}`;
  await send(c.created_by, txt); if (c.chat_id) await send(c.chat_id, txt);
  for (const w of r.winners) await send(w.uid, `🎉 تبریک! شما برندهٔ «${esc(c.title)}» شدید${c.prize ? `\n🎁 ${esc(c.prize)}` : ''}.`);
}

// ── نمایش کمپین ──
const cardText = async (c, uid) => {
  const n = Number((await get('SELECT COUNT(*) AS n FROM participants WHERE cid=:c', { c: c.id })).n), conds = [c.need_premium && '⭐ پریمیوم', c.need_phone && '📱 شمارهٔ تلفن', c.need_captcha && '🧩 کپچا', c.ticket_mode && '🎫 بلیت‌ها'].filter(Boolean);
  return panel(`${KINDS[c.kind]} — ${esc(c.title)}`, [c.descr && esc(c.descr), c.prize && `🎁 جایزه: ${esc(c.prize)}`, `🏆 تعداد برنده: ${fa(c.winners_n)}`, `📊 وضعیت: ${STATUS_FA[c.status]}`, c.starts > now() && `🕒 شروع: ${fdt(c.starts)}`, c.ends && `⏳ پایان: ${fdt(c.ends)}`, `👥 شرکت‌کننده: ${fa(n)}${c.capacity ? ' / ' + fa(c.capacity) : ''}`, conds.length && `📌 شرط‌ها: ${conds.join('، ')}`]);
};
async function userCard(uid, cid, inviter = 0) {
  const c = await C.campaign(cid), p = await get('SELECT * FROM participants WHERE k=:k', { k: `${cid}:${uid}` }), rows = [];
  let t = await cardText(c, uid);
  if (p) { t += `\n${'─'.repeat(8)}\n✅ شما شرکت کرده‌اید` + (RANKED.includes(c.kind) || c.kind === 'chat_lucky' ? ` — امتیاز: ${fa(p.points)}` : '') + (c.ticket_mode ? ` — بلیت: ${fa(p.tix)}` : ''); }
  if (c.status === 'running' || c.status === 'scheduled') { if (!p) rows.push([btn('✅ شرکت در کمپین', `j:${cid}:${inviter}`, 'success')]); else if (['skill', 'answer'].includes(c.kind) && !p.tries) rows.push([btn('✍️ ارسال پاسخ', `ans:${cid}`)]); }
  if (c.kind === 'referral' && p) { const u = await botUsername(); t += `\n🔗 لینک اختصاصی شما:\nhttps://t.me/${u}?start=r${cid}_${uid}`; }
  if (RANKED.includes(c.kind)) rows.push([btn('🏅 جدول امتیاز', `lb:${cid}`)]);
  if (c.status === 'ended') rows.push([btn('🏆 برندگان و راستی‌آزمایی', `wn:${cid}`)]);
  rows.push([btn('📜 قوانین', `ru:${cid}`, '')], BACK()); return [t, kb(...rows)];
}
async function homeUser(uid) {
  const list = await C.campaigns(['running', 'scheduled'], 20), rows = list.map(c => [btn(`${KINDS[c.kind].split(' ')[0]} ${c.title}`.slice(0, 60), `c:${c.id}`)]);
  if (await C.isStaff(uid)) rows.push([btn('🛠 پنل مدیریت', 'a:h', 'primary')]);
  return [(await C.G('welcome')) + (list.length ? '' : '\n\nفعلاً کمپین فعالی نیست.'), kb(...rows)];
}

// ── مسیر پیوستن ──
async function reqOk(c, uid) {
  for (const id of c.req_chats.split(',').filter(Boolean)) { const r = await tg('getChatMember', { chat_id: Number(id), user_id: uid }); if (!r.ok || ['left', 'kicked'].includes(r.r.status)) return id; }
  return true;
}
async function chatLinkBtn(id) { const r = await get('SELECT * FROM chats WHERE id=:i', { i: Number(id) }); return r && r.username ? btn('📢 ' + (r.title || r.username), '', null, `https://t.me/${r.username}`) : null; }
async function preJoin(c, q) {
  const uid = q.from.id;
  if (c.need_premium && !q.from.is_premium) return '⭐ این کمپین فقط برای کاربران تلگرام پریمیوم است.';
  if (c.need_phone && !(await C.phoneOk(uid))) { await send(uid, '📱 برای شرکت، شمارهٔ خودتان را با دکمهٔ زیر تأیید کنید (فقط شمارهٔ حساب خودتان پذیرفته می‌شود).', { keyboard: [[{ text: '📱 ارسال شماره', request_contact: true }]], resize_keyboard: true, one_time_keyboard: true }); return 'PENDING'; }
  if (c.need_captcha && !(await C.captchaOk(uid))) { const a = rnd(2, 9), b = rnd(2, 9); await kvSet('cap:' + uid, { a: a + b, cid: c.id }, 300); await send(uid, `🧩 کپچا: حاصل ${a} + ${b} چند می‌شود؟ (عدد را بفرستید)`); return 'PENDING'; }
  return '';
}
async function joinFlow(q, cid, inviter, ack) {
  const c = await C.campaign(cid), uid = q.from.id;
  if (!ack) return edit(q, `📜 <b>قوانین ${esc(c.title)}</b>\n\n${esc(c.rules)}\n\nبا ادامه، قوانین را می‌پذیرید.`, kb([btn('✅ می‌پذیرم و شرکت می‌کنم', `ja:${cid}:${inviter}`, 'success')], BACK(`c:${cid}`)));
  const pre = await preJoin(c, q); if (pre === 'PENDING') return answer(q, 'ادامهٔ مراحل را در پیام جدید انجام دهید.', true); if (pre) return answer(q, pre, true);
  const m = c.req_chats ? await reqOk(c, uid) : true;
  if (m !== true) { const btns = []; for (const id of c.req_chats.split(',').filter(Boolean)) { const b = await chatLinkBtn(id); if (b) btns.push([b]); } return edit(q, '⛔ ابتدا در چت‌های الزامی عضو شوید و دوباره تلاش کنید.', kb(...btns, [btn('🔄 بررسی دوباره', `ja:${cid}:${inviter}`)], BACK(`c:${cid}`))); }
  const r = await C.join(cid, uid, q.from.first_name || String(uid), { memberOk: m, rulesAck: true, inviter });
  const msg = { ok: '✅ ثبت‌نام شما انجام شد. موفق باشید!', dup: 'ℹ️ قبلاً شرکت کرده‌اید.', full: '⛔ ظرفیت تکمیل شده است.', closed: '⛔ کمپین بسته است.', not_started: '⏳ هنوز شروع نشده است.', no_rules: 'قوانین باید پذیرفته شود.', not_member: '⛔ عضویت لازم است.' }[r];
  await answer(q, msg, true); const [t, k] = await userCard(uid, cid); return edit(q, t, k);
}

// ── پنل مدیریت ──
async function aHome(uid) {
  const ps = await C.perms(uid), rows = [];
  if (ps.has('create')) rows.push([btn('➕ کمپین جدید', 'a:n', 'success')]); rows.push([btn('📋 کمپین‌ها', 'a:l:0')]);
  if (ps.has('create')) rows.push([btn('💬 چت‌های متصل', 'a:ch')]);
  if (ps.has('owner')) rows.push([btn('👥 مدیران', 'a:ad'), btn('⚙️ تنظیمات', 'a:set')]);
  rows.push([btn('🏠 صفحهٔ کاربر', 'h', '')]); return [panel('🛠 پنل مدیریت مسابقه', ['دسترسی‌های شما: ' + [...ps].map(p => PERMS[p] || 'مالک').join('، ')]), kb(...rows)];
}
async function aList(off) {
  const l = await C.campaigns(null, 8, off), rows = l.map(c => [btn(`#${c.id} ${c.title} · ${STATUS_FA[c.status]}`.slice(0, 60), `a:c:${c.id}`)]), nav = [];
  if (off) nav.push(btn('◀️', `a:l:${Math.max(0, off - 8)}`)); if (l.length === 8) nav.push(btn('▶️', `a:l:${off + 8}`));
  return [panel('📋 کمپین‌ها', [l.length ? null : 'کمپینی نیست.']), kb(...rows, nav, BACK('a:h'))];
}
async function aCard(uid, cid) {
  const c = await C.campaign(cid), ps = await C.perms(uid), rows = [], s = c.status;
  if (ps.has('create')) {
    if (['draft', 'paused'].includes(s)) rows.push([btn('▶️ شروع', `a:go:${cid}`, 'success')]); if (['running', 'scheduled'].includes(s)) rows.push([btn('⏸ توقف', `a:pa:${cid}`), btn('🏁 پایان', `a:en:${cid}`, 'danger')]);
    if (!['ended', 'cancelled'].includes(s)) rows.push([btn('✏️ ویرایش', `a:ed:${cid}`), btn('⚙️ شرط‌ها', `a:cd:${cid}`), btn('🗑 لغو', `a:cx:${cid}`, 'danger')]); rows.push([btn('📑 کپی', `a:cl:${cid}`, '')]);
  }
  if (ps.has('draw') && ['ended', 'running'].includes(s)) rows.push([btn('🎲 انتخاب برنده', `a:dr:${cid}`, 'success')]);
  if (s === 'ended' && ps.has('draw')) rows.push([btn('🏆 برندگان / جایگزینی', `a:wn:${cid}`)]);
  if (ps.has('review')) { if (c.kind === 'answer') rows.push([btn('📝 بررسی پاسخ‌ها', `a:rv:${cid}`)]); if (c.kind === 'referral') rows.push([btn('🕵️ دعوت‌های مشکوک', `a:rf:${cid}`)]); }
  if (ps.has('report')) rows.push([btn('📊 گزارش', `a:rp:${cid}`), btn('📥 CSV', `a:csv:${cid}`), btn('🧾 ممیزی', `a:au:${cid}`)]);
  rows.push([btn('🔗 لینک عمومی', `a:ln:${cid}`, '')], BACK('a:l:0')); return [await cardText(c, uid), kb(...rows)];
}
const KIND_ROWS = () => [...Object.entries(KINDS).map(([k, v]) => [btn(v, `a:nk:${k}`)]), BACK('a:h')];
const WIZ = { title: 'عنوان کمپین را بفرستید:', descr: 'توضیحات کمپین را بفرستید (یا «-» برای خالی):', prize: 'جایزه را بنویسید (یا «-»):', winners: 'تعداد برنده را بفرستید (۱ تا ۱۰۰):', dur: 'مدت کمپین را بفرستید، مثل 3d یا 12h یا 30m (برای بدون پایان «0»):', question: 'سؤال را بفرستید:', key: 'پاسخ درست را بفرستید:', refpts: 'امتیاز هر دعوت معتبر؟ (عدد، مثلاً 1):' };
function steps(kind) { return ['title', 'descr', 'prize', 'winners', 'dur', ...(kind === 'skill' ? ['question', 'key'] : kind === 'answer' ? ['question'] : kind === 'referral' ? ['refpts'] : [])]; }
async function wizNext(c, s) {
  const order = steps(s.d.kind), i = order.indexOf(s.step) + 1;
  if (i < order.length) { s.step = order[i]; await stSet(c.uid, s); return send(c.chat, WIZ[s.step]); }
  if (CHAT_KINDS.includes(s.d.kind)) { s.step = 'pickchat'; await stSet(c.uid, s); const ch = (await C.chats(true)).filter(x => x.linked); return send(c.chat, 'گروه این چالش را انتخاب کنید:', kb(...ch.map(x => [btn(x.title || x.id, `a:pc:${x.id}`)]), BACK('a:h'))); }
  return wizReq(c, s);
}
async function wizReq(c, s) {
  s.step = 'req'; s.d.req_chats = s.d.req_chats || []; await stSet(c.uid, s); const ch = (await C.chats(true)).filter(x => x.username);
  return send(c.chat, 'چت‌های الزامی (عضویت لازم) را انتخاب کنید یا «ساخت» را بزنید:', kb(...ch.map(x => [btn((s.d.req_chats.includes(x.id) ? '✅ ' : '▫️ ') + (x.title || x.id), `a:pr:${x.id}`, '')]), [btn('✔️ ساخت کمپین', 'a:mk', 'success')], BACK('a:h')));
}
async function wizText(c, m, s) {
  const t = (m.text || '').trim(), d = s.d; try {
    if (s.step === 'title') d.title = t; else if (s.step === 'descr') d.descr = t === '-' ? '' : t; else if (s.step === 'prize') d.prize = t === '-' ? '' : t;
    else if (s.step === 'winners') { d.winners_n = Number(C.norm(t)); if (!(d.winners_n >= 1 && d.winners_n <= 100)) throw new AppErr('عدد بین ۱ تا ۱۰۰ بفرستید.'); }
    else if (s.step === 'dur') { const x = C.norm(t) === '0' ? 0 : parseDuration(t); if (!x && C.norm(t) !== '0') throw new AppErr('فرمت نامعتبر؛ مثل 3d یا 12h.'); d.ends = x ? now() + x : 0; }
    else if (s.step === 'question') d.question = t; else if (s.step === 'key') d.answer_key = t; else if (s.step === 'refpts') { d.ref_points = Number(C.norm(t)); if (!(d.ref_points >= 0 && d.ref_points <= 1000)) throw new AppErr('عدد نامعتبر'); }
    else return false;
  } catch (e) { if (e instanceof AppErr) { await send(c.chat, '⚠️ ' + e.fa); return true; } throw e; }
  await wizNext(c, s); return true;
}
async function wizMake(c) {
  const s = await st(c.uid); if (!s || !s.d) return; const id = await C.campaignCreate(c.uid, s.d); await stClear(c.uid);
  const [t, k] = await aCard(c.uid, id); return edit(c.q, '✅ کمپین ساخته شد (پیش‌نویس). برای شروع از دکمهٔ «شروع» استفاده کنید.\n\n' + t, k);
}
async function winnersView(cid, admin) {
  const c = await C.campaign(cid), ws = await C.winners(cid, admin), d = await get('SELECT * FROM draws WHERE cid=:c AND active=1', { c: cid });
  return panel(`🏆 برندگان — ${esc(c.title)}`, [ws.length ? ws.map(w => `${fa(w.rank)}. ${mention(w.uid, w.name)}${w.status === 'replaced' ? ' ❌ (جایگزین‌شده: ' + esc(w.reason) + ')' : ''}`).join('\n') : 'هنوز برنده‌ای انتخاب نشده.', '', C.fairText(c, d)]);
}
async function stText(c, m, s) {
  const t = (m.text || '').trim();
  if (s.step === 'edit') { await C.campaignEdit(c.uid, s.cid, s.field, t); await stClear(c.uid); await send(c.chat, '✅ ذخیره شد.', kb(BACK(`a:c:${s.cid}`))); return true; }
  if (s.step === 'ans') { const r = await C.submitAnswer(s.cid, c.uid, t); await stClear(c.uid); await send(c.chat, { correct: '✅ پاسخ صحیح ثبت شد!', wrong: '❌ پاسخ نادرست بود.', saved: '✅ پاسخ شما ثبت شد و بررسی می‌شود.', already: 'قبلاً پاسخ داده‌اید.', closed: 'کمپین بسته است.', not_joined: 'ابتدا شرکت کنید.' }[r] || '—'); return true; }
  if (s.step === 'times') { const parts = t.split(/\s+/), [a, b, cap] = parts; const o = {}; if (a) o.winners_n = Number(C.norm(a)); const d = parseDuration(b || '0'); if (b && b !== '0') o.ends = now() + d; if (cap) o.capacity = Number(C.norm(cap)); await C.setTimes(c.uid, s.cid, o); await stClear(c.uid); await send(c.chat, '✅ ذخیره شد.', kb(BACK(`a:c:${s.cid}`))); return true; }
  if (s.step === 'adj') { const [u, d, ...r] = t.split(/\s+/); await C.adjustPoints(c.uid, s.cid, Number(u), Number(d), r.join(' ')); await stClear(c.uid); await send(c.chat, '✅ انجام شد.', kb(BACK(`a:c:${s.cid}`))); return true; }
  if (s.step === 'repl') { const [u, ...r] = t.split(/\s+/); const x = await C.replaceWinner(c.uid, s.cid, Number(u), r.join(' ')); await stClear(c.uid); const c2 = await C.campaign(s.cid); await send(c.chat, x.new ? `✅ جایگزین شد: ${mention(x.new.uid, x.new.name)}` : '✅ برنده برداشته شد؛ جایگزین واجدی نبود.'); if (x.new) await send(x.new.uid, `🎉 شما به‌عنوان جایگزین برندهٔ «${esc(c2.title)}» انتخاب شدید.`); return true; }
  if (s.step === 'bcast_admin') { const [u, ...p] = t.split(/\s+/); if (!/^\d{1,15}$/.test(C.norm(u || ''))) { await send(c.chat, '❌ آیدی عددی مدیر را بفرستید (مثل 12345678 بعد مجوزها).', kb(BACK('a:ad'))); return true; } await C.adminSet(c.uid, Number(C.norm(u)), p.filter(Boolean)); await stClear(c.uid); await send(c.chat, '✅ مدیر ثبت شد.', kb(BACK('a:ad'))); return true; }
  if (s.step === 'set') { if (!(await C.perms(c.uid)).has('owner')) { await stClear(c.uid); return true; } await C.setG(s.key, String(t).slice(0, 1000), c.uid); await stClear(c.uid); await send(c.chat, '✅ ذخیره شد.', kb(BACK('a:set'))); return true; }
  return false;
}
const SETK = { welcome: 'پیام خوش‌آمد', default_rules: 'قوانین پیش‌فرض', result_template: 'قالب نتیجه', join_button: 'متن دکمه', auto_draw: 'قرعهٔ خودکار (1/0)', retention_days: 'نگهداری داده (روز)', ref_cap_hour: 'سقف دعوت در ساعت' };
const EDF = { title: 'عنوان', descr: 'توضیحات', prize: 'جایزه', rules: 'قوانین', question: 'سؤال', image: 'تصویر' };

async function adminCb(c) {
  const q = c.q, p = q.data.split(':').slice(1), uid = c.uid, a = p[0];
  if (!(await C.isStaff(uid))) return answer(q, '⛔ دسترسی ندارید.', true);
  const show = (t, k) => edit(q, t, k), ok = async (m, d) => { await answer(q, m); const [t, k] = await aCard(uid, d); return show(t, k); };
  const cid = Number(p[1]);
  if (a === 'h') { await stClear(uid); const [t, k] = await aHome(uid); return show(t, k); }
  if (a === 'l') { const [t, k] = await aList(Number(p[1]) || 0); return show(t, k); }
  if (a === 'c') { const [t, k] = await aCard(uid, cid); return show(t, k); }
  if (a === 'n') { await C.need(uid, 'create'); return show('نوع کمپین را انتخاب کنید:', kb(...KIND_ROWS())); }
  if (a === 'nk') { await C.need(uid, 'create'); const kind = p[1]; if (!(kind in KINDS)) return answer(q); const s = { step: 'title', d: { kind } }; await stSet(uid, s); return send(c.chat, WIZ.title); }
  if (a === 'pc') { const s = await st(uid); if (!s) return answer(q); s.d.chat_id = Number(p[1]); await answer(q); return wizReq(c, s); }
  if (a === 'pr') { const s = await st(uid); if (!s) return answer(q); const id = Number(p[1]), l = s.d.req_chats; s.d.req_chats = l.includes(id) ? l.filter(x => x !== id) : [...l, id]; await stSet(uid, s); await answer(q); const ch = (await C.chats(true)).filter(x => x.username); return tg('editMessageReplyMarkup', { chat_id: c.chat, message_id: q.message.message_id, reply_markup: kb(...ch.map(x => [btn((s.d.req_chats.includes(x.id) ? '✅ ' : '▫️ ') + (x.title || x.id), `a:pr:${x.id}`, '')]), [btn('✔️ ساخت کمپین', 'a:mk', 'success')], BACK('a:h')) }); }
  if (a === 'mk') { await answer(q); return wizMake(c); }
  if (a === 'go') { const s = await C.start(uid, cid); return ok(s === 'running' ? '▶️ شروع شد' : '🕒 زمان‌بندی شد', cid); }
  if (a === 'pa') { await C.pause(uid, cid); return ok('⏸ متوقف شد', cid); }
  if (a === 'en') { return show('⚠️ پایان کمپین قطعی است. مطمئنید؟', kb([btn('🏁 بله، پایان', `a:enok:${cid}`, 'danger')], BACK(`a:c:${cid}`))); }
  if (a === 'enok') { await C.end(uid, cid); return ok('🏁 پایان یافت', cid); }
  if (a === 'cx') { return show('⚠️ کمپین لغو شود؟', kb([btn('🗑 بله، لغو', `a:cxok:${cid}`, 'danger')], BACK(`a:c:${cid}`))); }
  if (a === 'cxok') { await C.cancel(uid, cid); return ok('لغو شد', cid); }
  if (a === 'cl') { const n = await C.clone(uid, cid); return ok('کپی ساخته شد', n); }
  if (a === 'ln') { const u = await botUsername(); await answer(q); return send(c.chat, `🔗 https://t.me/${u}?start=c${cid}`); }
  if (a === 'ed') { return show('کدام بخش را ویرایش می‌کنید؟', kb(...Object.entries(EDF).map(([k, v]) => [btn(v, `a:ef:${cid}:${k}`)]), [btn('🔢 برنده/پایان/ظرفیت', `a:tm:${cid}`)], BACK(`a:c:${cid}`))); }
  if (a === 'ef') { await C.need(uid, 'create'); await stSet(uid, { step: 'edit', cid, field: p[2] }); await answer(q); return send(c.chat, `مقدار جدید «${EDF[p[2]]}» را بفرستید:`); }
  if (a === 'tm') { await C.need(uid, 'create'); await stSet(uid, { step: 'times', cid }); await answer(q); return send(c.chat, 'فرمت: «تعداد‌برنده مدت ظرفیت» مثل:\n2 3d 500\n(مدت 0 = بدون تغییر)'); }
  if (a === 'cd') { const c0 = await C.campaign(cid), r = f => btn(`${c0[f] ? '✅' : '▫️'} ${{ need_premium: 'فقط پریمیوم', need_phone: 'تأیید شماره', need_captcha: 'کپچا', ticket_mode: 'بلیت (وزن‌دهی دعوت)' }[f]}`, `a:ct:${cid}:${f}`, ''); return show('شرط‌های ورود (فقط پیش از شروع):', kb([r('need_premium')], [r('need_phone')], [r('need_captcha')], [r('ticket_mode')], BACK(`a:c:${cid}`))); }
  if (a === 'ct') { const c0 = await C.campaign(cid); await C.setCond(uid, cid, p[2], !c0[p[2]]); await answer(q); return adminCb({ ...c, q: { ...q, data: `a:cd:${cid}` } }); }
  if (a === 'dr') { return show('🎲 انتخاب برنده انجام شود؟ (یک‌بار؛ تغییر بعدی فقط با «جایگزین»)', kb([btn('🎲 بله', `a:drok:${cid}`, 'success')], BACK(`a:c:${cid}`))); }
  if (a === 'drok') { const c0 = await C.campaign(cid), r = await C.draw(uid, cid); await announce(c0, r); await answer(q, '🎲 انجام شد'); return show(await winnersView(cid, true), kb([btn('🔁 جایگزینی', `a:rpl:${cid}`)], BACK(`a:c:${cid}`))); }
  if (a === 'wn') { return show(await winnersView(cid, true), kb([btn('🔁 جایگزینی', `a:rpl:${cid}`)], BACK(`a:c:${cid}`))); }
  if (a === 'rpl') { await C.need(uid, 'draw'); await stSet(uid, { step: 'repl', cid }); await answer(q); return send(c.chat, 'فرمت: «uid دلیل» مثل:\n12345 عدم پاسخ‌گویی'); }
  if (a === 'rp') { const r = await C.report(uid, cid); return show(panel('📊 گزارش', [`شرکت‌کننده: ${fa(r.participants)}`, `واجد شرایط: ${fa(r.eligible)}`, `علامت‌خورده: ${fa(r.flagged)}`, `دعوت معتبر/نامعتبر: ${fa(r.valid_refs)}/${fa(r.invalid_refs)}`, r.pending_answers && `پاسخ در انتظار: ${fa(r.pending_answers)}`, `دفعات قرعه: ${fa(r.draws)}`]), kb([btn('✏️ تغییر امتیاز', `a:adj:${cid}`, '')], BACK(`a:c:${cid}`))); }
  if (a === 'adj') { await C.need(uid, 'review'); await stSet(uid, { step: 'adj', cid }); await answer(q); return send(c.chat, 'فرمت: «uid مقدار دلیل» مثل:\n12345 -2 تقلب'); }
  if (a === 'csv') { const t = await C.exportCsv(uid, cid); await answer(q); return tg('sendDocument', { chat_id: c.chat, document: { name: `campaign_${cid}.csv`, content: t } }).then(r => r.ok ? r : send(c.chat, '<pre>' + esc(t.slice(0, 3500)) + '</pre>')); }
  if (a === 'au') { let t; try { t = await C.drawAuditText(uid, cid); } catch (e) { t = e.fa || e.message; } await answer(q); return send(c.chat, esc(t) + (await C.snapshotOk(cid) ? '\n✅ snapshot سالم است.' : '')); }
  if (a === 'rv') { const l = await C.pendingReviews(cid, 5); await answer(q); if (!l.length) return send(c.chat, 'پاسخ در انتظاری نیست.'); for (const r of l) await send(c.chat, `👤 ${mention(r.uid, r.name)}\n${esc(r.ans)}`, kb([btn('✅ تأیید', `a:rvk:${cid}:${r.uid}:1`, 'success'), btn('❌ رد', `a:rvk:${cid}:${r.uid}:0`, 'danger')])); return; }
  if (a === 'rvk') { await C.review(uid, cid, Number(p[2]), p[3] === '1'); await answer(q, 'ثبت شد'); return tg('editMessageReplyMarkup', { chat_id: c.chat, message_id: q.message.message_id, reply_markup: kb() }); }
  if (a === 'rf') { const [top, bad] = await C.referralStats(uid, cid); return show(panel('🕵️ دعوت‌ها', [...top.map(r => `${r.inviter}: ✅${fa(r.ok)} ❌${fa(r.bad)}`), '— نامعتبرهای اخیر —', ...bad.map(r => `${r.invitee} ← ${r.inviter} (${r.reason})`)]), kb(...bad.slice(0, 5).map(r => [btn(`✔️ تأیید ${r.invitee}`, `a:rfv:${cid}:${r.invitee}`, '')]), BACK(`a:c:${cid}`))); }
  if (a === 'rfv') { await C.setReferralValid(uid, cid, Number(p[2]), true); await answer(q, 'تأیید شد'); return; }
  if (a === 'ch') { await C.need(uid, 'create'); const l = await C.chats(); return show(panel('💬 چت‌ها', ['ربات را در گروه/کانال ادمین کنید؛ در گروه دستور /linkchat را بفرستید.']), kb(...l.map(x => [btn(`${x.linked ? '✅' : '▫️'} ${x.title || x.id}`.slice(0, 60), `a:cl2:${x.id}`, '')]), BACK('a:h'))); }
  if (a === 'cl2') { const x = await get('SELECT linked FROM chats WHERE id=:i', { i: Number(p[1]) }); await C.chatLink(uid, Number(p[1]), !(x && x.linked)); await answer(q); return adminCb({ ...c, q: { ...q, data: 'a:ch' } }); }
  if (a === 'ad') { if (!(await C.perms(uid)).has('owner')) return answer(q, '⛔ فقط مالک', true); const l = await all('SELECT * FROM admins'); return show(panel('👥 مدیران', l.map(x => `${x.uid}: ${x.perms}`)), kb([btn('➕ افزودن/ویرایش', 'a:ada')], ...l.map(x => [btn(`🗑 ${x.uid}`, `a:add:${x.uid}`, 'danger')]), BACK('a:h'))); }
  if (a === 'ada') { await stSet(uid, { step: 'bcast_admin' }); await answer(q); return send(c.chat, `فرمت: «uid مجوزها» مثل:\n12345 create review report draw\nمجوزها: ${Object.keys(PERMS).join(' ')}`); }
  if (a === 'add') { await C.adminDel(uid, cid); await answer(q, 'حذف شد'); return adminCb({ ...c, q: { ...q, data: 'a:ad' } }); }
  if (a === 'set') { if (!(await C.perms(uid)).has('owner')) return answer(q, '⛔', true); return show(panel('⚙️ تنظیمات', Object.entries(SETK).map(([k, v]) => `${v}`)), kb(...Object.entries(SETK).map(([k, v]) => [btn(v, `a:sk:${k}`, '')]), BACK('a:h'))); }
  if (a === 'sk') { if (!(await C.perms(uid)).has('owner')) return answer(q, '⛔ فقط مالک', true); if (!SETK[p[1]]) return answer(q); await stSet(uid, { step: 'set', key: p[1] }); await answer(q); return send(c.chat, `مقدار جدید «${SETK[p[1]]}»:\n(فعلی: ${esc(String(await C.G(p[1])).slice(0, 500))})`); }
  return answer(q);
}

// ── ورودی‌های اصلی ──
export async function onCallback(q) {
  if (!q.message || !q.data) return answer(q);
  await janitor(); const c = { uid: q.from.id, chat: q.message.chat.id, q }, p = q.data.split(':');
  try {
    if (p[0] === 'a') return await adminCb(c);
    if (p[0] === 'h') { await stClear(c.uid); const [t, k] = await homeUser(c.uid); return edit(q, t, k); }
    if (p[0] === 'c') { const [t, k] = await userCard(c.uid, Number(p[1])); return edit(q, t, k); }
    if (p[0] === 'j' || p[0] === 'ja') return await joinFlow(q, Number(p[1]), Number(p[2]) || 0, p[0] === 'ja');
    if (p[0] === 'ru') { const x = await C.campaign(Number(p[1])); return edit(q, `📜 <b>قوانین</b>\n\n${esc(x.rules)}`, kb(BACK(`c:${x.id}`))); }
    if (p[0] === 'ans') { await stSet(c.uid, { step: 'ans', cid: Number(p[1]) }); const x = await C.campaign(Number(p[1])); await answer(q); return send(c.chat, `❓ ${esc(x.question)}\n\nپاسخ خود را بفرستید (فقط یک‌بار):`); }
    if (p[0] === 'lb') { const x = await C.campaign(Number(p[1])), l = await C.leaderboard(x.id); return edit(q, panel('🏅 جدول امتیاز', l.map((r, i) => `${fa(i + 1)}. ${esc(r.name)} — ${fa(r.points)}`)), kb(BACK(`c:${x.id}`))); }
    if (p[0] === 'wn') return edit(q, await winnersView(Number(p[1]), false), kb(BACK(`c:${p[1]}`)));
  } catch (e) { if (e instanceof AppErr) return answer(q, e.fa, true); throw e; }
  return answer(q);
}
export async function onMessage(m) {
  if (!m.chat || !m.from || m.from.is_bot) return; await janitor();
  const text = (m.text || '').trim();
  if (m.chat.type !== 'private') return groupMsg(m, text);
  const c = { uid: m.from.id, chat: m.chat.id, m };
  try {
    if (m.contact) { if (m.contact.user_id === c.uid) { await C.setPhone(c.uid); await send(c.chat, '✅ شماره تأیید شد؛ دوباره روی «شرکت در کمپین» بزنید.', { remove_keyboard: true }); } else await send(c.chat, '⛔ فقط شمارهٔ خودتان.'); return; }
    const mm = text.match(/^\/start(?:@\w+)?(?:\s+(.+))?$/);
    if (mm) {
      await stClear(c.uid); const a = mm[1] || '', r = a.match(/^r(\d+)_(\d+)$/), cc = a.match(/^c(\d+)$/);
      if (r || cc) { const [t, k] = await userCard(c.uid, Number((r || cc)[1]), r ? Number(r[2]) : 0).catch(e => [e.fa || '⛔', null]); return send(c.chat, t, k); }
      const [t, k] = await homeUser(c.uid); return send(c.chat, t, k);
    }
    if (/^\/privacy_delete(@\w+)?$/.test(text)) { await C.deleteUserData(c.uid); return send(c.chat, '✅ داده‌های شخصی شما حذف شد.'); }
    if (/^\/(panel|admin)(@\w+)?$/.test(text) && (await C.isStaff(c.uid))) { await stClear(c.uid); const [t, k] = await aHome(c.uid); return send(c.chat, t, k); }
    const cap = await kvGet('cap:' + c.uid); if (cap && /^\d+$/.test(C.norm(text))) { if (Number(C.norm(text)) === cap.a) { await kvDel('cap:' + c.uid); await C.setCaptcha(c.uid); return send(c.chat, '✅ تأیید شد؛ دوباره روی «شرکت در کمپین» بزنید.'); } return send(c.chat, '❌ نادرست.'); }
    const s = await st(c.uid);
    if (s) { if (s.step in WIZ && await wizText(c, m, s)) return; if (await stText(c, m, s)) return; }
    const [t, k] = await homeUser(c.uid); return send(c.chat, t, k);
  } catch (e) { if (e instanceof AppErr) return send(c.chat, '⚠️ ' + e.fa); throw e; }
}
async function groupMsg(m, text) {
  const uid = m.from.id;
  if (/^\/linkchat(@\w+)?$/.test(text) && (await C.isStaff(uid))) {
    const me = await botUsername(), b = await tg('getMe', {}), bm = b.ok ? await tg('getChatMember', { chat_id: m.chat.id, user_id: b.r.id }) : { ok: false };
    await C.chatSeen(m.chat.id, m.chat.title, m.chat.type, m.chat.username, bm.ok && ['administrator', 'creator'].includes(bm.r.status));
    try { await C.chatLink(uid, m.chat.id, true); return send(m.chat.id, '✅ این گروه به ربات مسابقه متصل شد.'); } catch (e) { return send(m.chat.id, '⚠️ ' + (e.fa || e.message)); }
  }
  if (m.text && !text.startsWith('/') && !m.new_chat_members && !m.left_chat_member) {
    const isAdm = await tg('getChatMember', { chat_id: m.chat.id, user_id: uid }).then(r => r.ok && ['administrator', 'creator'].includes(r.r.status)), c0 = await C.runningChatCampaign(m.chat.id);
    if (!c0) return; await C.chatMessage(m.chat.id, uid, m.from.first_name || String(uid), isAdm);
  }
}
export async function onMyChatMember(u) {
  const ch = u.chat, nm = u.new_chat_member; if (!ch || !nm || ch.type === 'private') return;
  await C.chatSeen(ch.id, ch.title, ch.type, ch.username, ['administrator', 'creator'].includes(nm.status));
}
