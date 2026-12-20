// ربات سخنگو: خوشامد، تگ ادمین‌ها، جوین اجباری گروه/پیوی، مدیرهای ربات در گروه، شناخت اسم ربات، پاسخ به فحش، بازی‌های بیشتر
import { ai } from 'sdk';
import { all, get, run, now, esc, rnd, btn, kb, panel, tg, send, edit, answer, getS, putS, kvGet, kvSet, kvDel, toEn, isMember } from './kit.js';
import { TRUTHS18, DARES18, RIDDLES, WYR, FAL, WELCOMES, RETORTS, HEAVY, MILD } from './talk_data2.js';
import { isOwner, isMgr, pvGate, joinBtn, resolveTarget } from './talk_owner.js';

const B = (t, d, s = '', u) => btn(t, d, s, u);
const pick = a => a[rnd(0, a.length - 1)];
const norm = t => toEn(String(t || '')).toLowerCase().replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/[\u200c\u200d]/g, ' ').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
const fa = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
const gs = (chat, k, d = '') => getS(`g${chat}:${k}`, d);
const gp = (chat, k, v) => putS(`g${chat}:${k}`, v);
const jparse = (s, d) => { try { const v = JSON.parse(s); return v ?? d; } catch { return d; } };
export const mention = (id, name) => `<a href="tg://user?id=${id}">${esc(String(name || 'دوست من').slice(0, 40))}</a>`;
export const nameOf = u => [u?.first_name, u?.last_name].filter(Boolean).join(' ').trim() || u?.username || 'دوست من';

// ── اسم ربات: از نام نمایشی (مثلاً «لارا | 3aghi») با کمک هوش مصنوعی فهمیده می‌شود ──
const STOP = new Set(['ربات', 'بات', 'bot', 'سخنگو', 'گروه', 'من', 'تو']);
function heuristicName(first) {
  const seg = String(first || '').split(/[|｜\-–—•·\/\\،,:؛;()\[\]]/)[0] || '';
  return seg.replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
}
export async function botNames() {
  const c = jparse(await getS('bn', ''), null);
  if (c && now() - c.at < 3600) return c.names;
  const r = await tg('getMe', {}), first = r.ok ? String(r.r.first_name || '') : (c?.first || '');
  let names = c && c.first === first ? c.names : null;
  if (!names) {
    names = [];
    const h = heuristicName(first);
    try {
      const out = await ai({ system: 'نام نمایشی یک ربات تلگرام به تو داده می‌شود. فقط «اسم صدا زدن» کوتاه آن (یک یا دو کلمه، بدون ایموجی و بدون نام کاربری انگلیسی/برند) را بنویس و هیچ توضیحی نده. اگر اسم شخصی ندارد، فقط کلمهٔ - را بنویس.', max: 30, temperature: 0, messages: [{ role: 'user', text: first }] });
      const o = String(out || '').split('\n')[0].replace(/[«»"'`]/g, '').trim();
      if (o && o !== '-' && o.length <= 24) names.push(norm(o));
    } catch { /* هوش مصنوعی در دسترس نیست؛ همان روش ساده */ }
    if (h) names.push(norm(h));
    names = [...new Set(names.filter(x => x.length >= 2 && x.length <= 24 && !STOP.has(x)))];
  }
  await putS('bn', JSON.stringify({ at: now(), first, names }));
  return names;
}
/** اگر اسم ربات در متن بود، متن را بدون آن برمی‌گرداند؛ وگرنه null */
export async function nameHit(text) {
  const k = ` ${norm(text)} `, names = await botNames();
  for (const n of names) if (k.includes(` ${n} `) || k.includes(` ${n.replace(/ /g, '')} `)) return k.replace(` ${n} `, ' ').trim();
  return null;
}
export function insult(text, addressed) {
  const k = ` ${norm(text)} `.trim();
  if (HEAVY.test(k)) return 'heavy';
  if (addressed && MILD.test(k)) return 'mild';
  return null;
}
export const retort = () => pick(RETORTS);

// ── ادمین‌های ربات در گروه (علاوه بر ادمین‌های تلگرام) ──
const subs = async chat => jparse(await gs(chat, 'adms', '[]'), []);
export const isSub = async (chat, uid) => (await subs(chat)).includes(Number(uid));
export async function groupCmd(m, rl) {
  const k = norm(m.text), r = m.reply_to_message?.from;
  if (k !== 'افزودن مدیر' && k !== 'حذف مدیر') return false;
  if (rl !== 'creator') return true;
  if (!r || r.is_bot) { await send(m.chat.id, 'روی پیام همان شخص ریپلای کن و بنویس: «' + k + '»', null, { reply_parameters: { message_id: m.message_id } }); return true; }
  let a = await subs(m.chat.id); a = a.filter(x => x !== r.id); if (k === 'افزودن مدیر') a.push(r.id);
  await gp(m.chat.id, 'adms', JSON.stringify(a.slice(0, 20)));
  await send(m.chat.id, k === 'افزودن مدیر' ? `✅ ${mention(r.id, nameOf(r))} حالا مدیر ربات در این گروه است و می‌تواند تنظیمات را عوض کند.` : `✅ ${mention(r.id, nameOf(r))} از مدیرهای ربات حذف شد.`);
  return true;
}

// ── ورود ربات به گروه: تگ همهٔ ادمین‌ها + راهنما ──
export async function onBotJoined(chat, help) {
  const r = await tg('getChatAdministrators', { chat_id: chat });
  const list = r.ok ? (r.r || []).filter(a => !a.user.is_bot).slice(0, 25) : [];
  const tags = list.map(a => mention(a.user.id, nameOf(a.user))).join(' ');
  await send(chat, `${tags ? `👑 ادمین‌های عزیز: ${tags}\n\n` : ''}${help}\n\n<b>🎛 مالک گروه:</b> برای شخصی‌سازی (خوشامد، جوین اجباری، مدیر ربات، بازی ۱۸+) بنویس «پنل».`);
}

// ── خوشامد عضو تازه ──
export async function welcomeNew(m) {
  const chat = m.chat.id, us = (m.new_chat_members || []).filter(u => !u.is_bot).slice(0, 4); if (!us.length) return;
  if ((await gs(chat, 'wel', '1')) !== '1') return;
  const tags = us.map(u => mention(u.id, nameOf(u))).join('، '), custom = await gs(chat, 'wel_t', '');
  const body = custom ? custom.replace(/\{name\}/g, tags).replace(/\{group\}/g, esc(m.chat.title || '')) : `${tags}\n${pick(WELCOMES)}`;
  const jb = await joinBtn(), fj = jparse(await gs(chat, 'fj', ''), null);
  await send(chat, body + (fj ? `\n\n🔒 برای چت در این گروه باید عضو <b>${esc(fj.title)}</b> باشی.` : ''), kb(...(fj ? [[B('📢 عضویت', '', 'success', fj.url)]] : []), ...(jb ? [[B(jb.name, '', 'primary', jb.url)]] : [])));
}

// ── جوین اجباری گروه ──
/** true یعنی عضو است یا نمی‌شود چک کرد (در این حالت مانع نمی‌شویم) */
export async function joined(chat, uid) {
  const fj = jparse(await gs(chat, 'fj', ''), null); if (!fj) return true;
  const ck = await kvGet(`fjok:${chat}:${uid}`); if (ck) return true;
  const r = await isMember(fj.id, uid);
  if (r === null) { if (!(await kvGet(`fjerr:${chat}`))) { await kvSet(`fjerr:${chat}`, 1, 21600); const own = (await tg('getChatAdministrators', { chat_id: chat })).r?.find(a => a.status === 'creator'); if (own) await send(own.user.id, `⚠️ جوین اجباری گروه «${esc(chat)}» کار نمی‌کند: ربات دیگر ادمین ${esc(fj.title)} نیست یا آن کانال حذف شده. تا درست نشود مانعی ایجاد نمی‌شود.`); } return true; }
  if (r) await kvSet(`fjok:${chat}:${uid}`, 1, 120);
  return r;
}
export async function joinNotice(m) {
  const chat = m.chat.id, uid = m.from.id, fj = jparse(await gs(chat, 'fj', ''), null); if (!fj) return;
  await tg('deleteMessage', { chat_id: chat, message_id: m.message_id });
  if (await kvGet(`fjn:${chat}:${uid}`)) return; await kvSet(`fjn:${chat}:${uid}`, 1, 60);
  await send(chat, `🔒 ${mention(uid, nameOf(m.from))} برای چت در این گروه باید عضو <b>${esc(fj.title)}</b> باشی.\nبعد از عضویت دکمهٔ «عضو شدم» را بزن.`, kb([B('📢 عضویت', '', 'success', fj.url)], [B('✅ عضو شدم', `g:${chat}:xfc`)]));
}

// ── جوین اجباری پیوی (تنظیم مالک ربات) ──
export async function privateGate(uid) {
  if (await isMgr(uid)) return null;
  const g = await pvGate(); if (!g) return null;
  if (await kvGet(`pvok:${uid}`)) return null;
  const r = await isMember(g.id, uid);
  if (r === null || r) { if (r) await kvSet(`pvok:${uid}`, 1, 600); return null; }
  return [panel('🔒 عضویت لازم است', [`برای استفاده از ربات اول عضو <b>${esc(g.title)}</b> شو، بعد دکمهٔ «عضو شدم» را بزن.`]), kb([B('📢 عضویت', '', 'success', g.url)], [B('✅ عضو شدم', 'm:chk')])];
}

// ── پنل شخصی‌سازی گروه (مالک گروه / مدیرهای ربات) ──
const onoff = v => (v ? '🟢 روشن' : '🔴 خاموش');
export async function gpage(chat, rl, note = null) {
  const c = String(chat), wel = (await gs(chat, 'wel', '1')) === '1', a18 = (await gs(chat, 'a18', '0')) === '1', swr = (await gs(chat, 'swr', '1')) === '1', wt = await gs(chat, 'wel_t', '');
  const fj = jparse(await gs(chat, 'fj', ''), null), sb = await subs(chat);
  return [panel('🎛 شخصی‌سازی ربات در این گروه', [...(note ? [note, ''] : []), `👋 خوشامد: ${onoff(wel)} (${wt ? 'متن سفارشی' : 'پیش‌فرض'})`, `🔞 جرات‌حقیقت ۱۸+: ${onoff(a18)}`, `😡 جواب تند به فحش: ${onoff(swr)}`, `🔒 جوین اجباری: ${fj ? '🟢 ' + esc(fj.title) : '🔴 ندارد'}`, `👮 مدیرهای ربات: <b>${fa(sb.length)}</b> نفر`, '',
    '<b>راهنمای دکمه‌ها</b>', '👋 <b>خوشامد</b> — وقتی عضو تازه می‌آید ربات او را تگ و خوشامد می‌گوید.', '✏️ <b>متن خوشامد</b> — متن خودت را بفرست؛ <code>{name}</code> جای اسم عضو و <code>{group}</code> نام گروه است.', '🔞 <b>۱۸+</b> — دکمه‌های «حقیقت/جرات ۱۸+» فقط وقتی کار می‌کنند که روشن باشد (برای گروه بزرگسالان).',
    '😡 <b>فحش</b> — اگر کسی فحش بدهد یا به ربات توهین کند، ربات تند جواب می‌دهد.', '🔒 <b>جوین اجباری</b> — اعضا باید عضو کانال/گروهی که ثبت می‌کنی باشند وگرنه پیامشان پاک می‌شود. ربات باید ادمین آن کانال باشد.',
    '👮 <b>مدیر ربات</b> — (فقط مالک گروه) روی پیام کسی ریپلای کن و بنویس «افزودن مدیر» یا «حذف مدیر»؛ یا از همین‌جا با ✖️ حذف کن.']),
  kb([B(`👋 خوشامد: ${wel ? 'روشن' : 'خاموش'}`, `g:${c}:xw`), B('✏️ متن خوشامد', `g:${c}:xwt`)], ...(wt ? [[B('♻️ متن پیش‌فرض خوشامد', `g:${c}:xwr`)]] : []), [B(`🔞 ۱۸+: ${a18 ? 'روشن' : 'خاموش'}`, `g:${c}:xa`), B(`😡 فحش: ${swr ? 'روشن' : 'خاموش'}`, `g:${c}:xs`)],
    [B('🔒 تنظیم جوین اجباری', `g:${c}:xf`), ...(fj ? [B('✖️ حذف جوین اجباری', `g:${c}:xfr`, 'danger')] : [])], ...(rl === 'creator' ? sb.slice(0, 8).map(u => [B(`✖️ مدیر ${u}`, `g:${c}:xdr:${u}`)]) : []), [B('🔙 پنل گروه', `g:${c}:view`)])];
}
/** act از «x» شروع می‌شود؛ نتیجه: صفحه‌ای که باید نشان داده شود یا undefined */
export async function gcb(q, chat, rl, act, arg) {
  const flip = async (k, d) => gp(chat, k, (await gs(chat, k, d)) === '1' ? '0' : '1');
  if (act === 'xw') await flip('wel', '1'); else if (act === 'xa') await flip('a18', '0'); else if (act === 'xs') await flip('swr', '1');
  else if (act === 'xwr') await gp(chat, 'wel_t', '');
  else if (act === 'xwt' || act === 'xf') { await kvSet(`gst:${chat}:${q.from.id}`, { step: act === 'xwt' ? 'wt' : 'fj' }, 600); await answer(q); await send(chat, act === 'xwt' ? `✏️ ${mention(q.from.id, nameOf(q.from))} متن خوشامد را همین‌جا بفرست (می‌توانی از {name} و {group} استفاده کنی). برای انصراف بنویس «لغو».` : `🔒 ${mention(q.from.id, nameOf(q.from))} آدرس کانال یا گروه را بفرست (مثل @mychannel). ربات باید ادمین آن باشد. برای انصراف بنویس «لغو».`); return null; }
  else if (act === 'xfr') await gp(chat, 'fj', '');
  else if (act === 'xdr') { if (rl !== 'creator') { await answer(q, 'فقط مالک گروه.', true); return null; } await gp(chat, 'adms', JSON.stringify((await subs(chat)).filter(x => x !== Number(arg)))); }
  else if (act === 'xfc') {
    const r = await joined(chat, q.from.id); await answer(q, r ? '✅ عضویتت تأیید شد، می‌توانی چت کنی.' : 'هنوز عضو نشده‌ای ❌', true); return null;
  }
  await answer(q); return gpage(chat, rl, '✅ ذخیره شد.');
}
/** پیام متنی در حالتِ انتظار (متن خوشامد / آدرس کانال) */
export async function groupText(m, rl) {
  const chat = m.chat.id, st = await kvGet(`gst:${chat}:${m.from.id}`); if (!st) return false;
  const text = String(m.text || '').trim(), say = t => send(chat, t, null, { reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true } });
  if (!rl) return false;
  await kvDel(`gst:${chat}:${m.from.id}`);
  if (norm(text) === 'لغو') { await say('انصراف داده شد.'); return true; }
  if (st.step === 'wt') { await gp(chat, 'wel_t', text.slice(0, 600)); await say('✅ متن خوشامد ذخیره شد.'); return true; }
  const r = await resolveTarget(text);
  if (r.err) { await kvSet(`gst:${chat}:${m.from.id}`, st, 600); await say('❌ ' + r.err); return true; }
  await gp(chat, 'fj', JSON.stringify({ id: r.id, title: r.title, url: r.url })); await say(`✅ جوین اجباری روی «${esc(r.title)}» ثبت شد.`); return true;
}

// ── تگ گروهی با پنل ۱۰/۵۰/۱۰۰/۵۰۰ ──
export const tagPanelKb = () => kb([B('۱۰ نفر', 't:mt:10', 'success'), B('۵۰ نفر', 't:mt:50', 'success'), B('۱۰۰ نفر', 't:mt:100', 'primary'), B('۵۰۰ نفر', 't:mt:500', 'danger')]);
/** n عضو فعال اخیر را (در چند پیام) تگ می‌کند؛ پیام اول یک جمله دارد */
export async function massTag(chat, n, sentences) {
  const t = Math.floor(Date.now() / 1000);
  const adm = await tg('getChatAdministrators', { chat_id: chat }); // ادمین‌ها همیشه شناخته‌شده‌اند
  if (adm.ok) for (const a of Array.isArray(adm.r) ? adm.r : []) if (!a.user.is_bot) await run('INSERT INTO seen(k,chat_id,user_id,name,last) VALUES(:k,:c,:u,:n,:t) ON CONFLICT(k) DO NOTHING', { k: `${chat}:${a.user.id}`, c: chat, u: a.user.id, n: String(a.user.first_name || a.user.username || 'دوست').slice(0, 40), t: t - 86400 });
  const rows = await all('SELECT user_id,name FROM seen WHERE chat_id=:c ORDER BY last DESC LIMIT :n', { c: chat, n });
  if (!rows.length) { await send(chat, 'هنوز کسی را نمی‌شناسم؛ کمی گپ بزنید! 😅'); return 0; }
  for (let i = 0; i < rows.length; i += 40) {
    const part = rows.slice(i, i + 40).map(r => mention(r.user_id, String(r.name || 'دوست').slice(0, 12))).join(' ');
    await send(chat, (i === 0 ? `🏷 ${pick(sentences)}\n\n` : '') + part);
  }
  if (rows.length < n) await send(chat, `ℹ️ تلگرام لیست اعضا را به ربات نمی‌دهد؛ فقط <b>${rows.length}</b> نفر را می‌شناسم (کسانی که تا حالا در گروه حرف زده‌اند یا ادمین‌اند). هرچه بیشتر گپ بزنند، تگ کامل‌تر می‌شود.`);
  return rows.length;
}
// ── بازی‌های بیشتر ──
const RPS = { r: '✊ سنگ', p: '✋ کاغذ', s: '✌️ قیچی' };
export function rpsPlay(me) { const bot = pick(['r', 'p', 's']), w = me === bot ? 0 : (me === 'r' && bot === 's') || (me === 'p' && bot === 'r') || (me === 's' && bot === 'p') ? 1 : -1; return `${RPS[me]} (تو) ⚔️ ${RPS[bot]} (من)\n${w > 0 ? '🏆 تو بردی!' : w < 0 ? '🤖 من بردم! 😎' : '🤝 مساوی!'}`; }
export const rpsKb = chat => kb([B('✊ سنگ', 't:rps:r'), B('✋ کاغذ', 't:rps:p'), B('✌️ قیچی', 't:rps:s')]);
export const truthDareKb = () => kb([B('🤔 حقیقت', 't:truth', 'success'), B('😈 جرات', 't:dare', 'danger')], [B('🔞 حقیقت ۱۸+', 't:truth18', 'success'), B('🔞 جرات ۱۸+', 't:dare18', 'danger')]);
export const a18On = async chat => (await gs(chat, 'a18', '0')) === '1';
export const POOL18 = { truth18: TRUTHS18, dare18: DARES18 };
/** بازی‌های متنی؛ true اگر دستور بود */
export async function games(m, k, say) {
  const chat = m.chat.id;
  if (k === 'سنگ کاغذ قیچی' || k === 'سنگ کاغذ') { await say('✊✋✌️ انتخاب کن:', { reply_markup: rpsKb(chat) }); return true; }
  if (k === 'شیر یا خط' || k === 'سکه') { await say(`🪙 ${rnd(0, 1) ? 'شیر' : 'خط'} اومد!`); return true; }
  if (k === 'ترجیح میدی' || k === 'ترجیح می دی') { await say(pick(WYR)); return true; }
  if (k === 'فال' || k === 'فال بگیر') { await say(pick(FAL)); return true; }
  if (k === 'معما') { const [q, a] = pick(RIDDLES); await kvSet(`rd:${chat}`, { a: norm(a), c: 0 }, 900); await say(`🧩 <b>معما</b>\n${q}\n\nجواب را بنویس! (برای لو رفتن جواب: «جواب معما»)`); return true; }
  if (k === 'جواب معما') { const r = await kvGet(`rd:${chat}`); if (!r) return false; await kvDel(`rd:${chat}`); await say(`💡 جواب: <b>${esc(r.a)}</b>`); return true; }
  if (k === 'شیپ' || k === 'ship') {
    const rows = await all('SELECT user_id,name FROM seen WHERE chat_id=:c ORDER BY RANDOM() LIMIT 2', { c: chat });
    if (rows.length < 2) { await say('هنوز دو نفر رو نمی‌شناسم؛ کمی گپ بزنید! 😅'); return true; }
    await say(`💘 ${mention(rows[0].user_id, rows[0].name)} + ${mention(rows[1].user_id, rows[1].name)}\nمیزان عشق: <b>${fa(rnd(5, 100))}٪</b> ${pick(['😍', '🥰', '😏', '🔥', '😂'])}`); return true;
  }
  if (k === 'تگ') { await say('🏷 <b>تگ گروهی</b>\nچند نفر از اعضای فعال گروه تگ شوند؟ (فقط ادمین‌ها می‌توانند بزنند)\n🟢 ۱۰ و ۵۰ · 🔵 ۱۰۰ · 🔴 ۵۰۰', { reply_markup: tagPanelKb() }); return true; }
  if (k === 'یکی رو تگ کن' || k === 'تگ رندوم') {
    const s = await get('SELECT user_id,name FROM seen WHERE chat_id=:c ORDER BY RANDOM() LIMIT 1', { c: chat });
    if (!s) { await say('هنوز کسی رو نمی‌شناسم 😅'); return true; }
    return { tag: s };
  }
  if (/^(کی|کدوم یک)(\s|$)/.test(k) && k.split(' ').length >= 3) { const s = await get('SELECT user_id,name FROM seen WHERE chat_id=:c ORDER BY RANDOM() LIMIT 1', { c: chat }); if (s) { await say(`🧐 به نظرم ${mention(s.user_id, s.name)}!`); return true; } }
  if (/^(چند درصد|چقدر)(\s|$)/.test(k)) { await say(`📊 به نظر من <b>${fa(rnd(0, 100))}٪</b> ${pick(['😎', '🤔', '😂', '✨'])}`); return true; }
  const rd = await kvGet(`rd:${chat}`);
  if (rd && k && k === rd.a) { await kvDel(`rd:${chat}`); await say(`🎉 <b>${esc(nameOf(m.from))}</b> درست گفت! جواب: ${esc(rd.a)}`); return true; }
  return false;
}
export const HELP2 = ['🔞 <b>جرات حقیقت</b> — چهار دکمه: معمولی و ۱۸+ (۱۸+ را مالک گروه روشن می‌کند)', '✊ <b>سنگ کاغذ قیچی</b> — با ربات', '🪙 <b>شیر یا خط</b>', '🧩 <b>معما</b> — اولین جواب درست برنده است', '🔮 <b>فال</b>', '🤔 <b>ترجیح میدی</b>', '💘 <b>شیپ</b> — دو عضو تصادفی', '🏷 <b>تگ</b> — یک عضو تصادفی با یک جمله', '🧐 <b>کی ... ؟</b> — ربات یک نفر را معرفی می‌کند', '📊 <b>چند درصد ...</b>', '💬 ربات را با اسمش هم صدا بزن!'];
