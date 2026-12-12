// چک‌ها در پیوی ربات (دکمه‌ای): فهرست، فعال‌سازی، ساخت مرحله‌ای، لغو. لینک: /start chk<id>_<دعوت‌کننده>
import { api } from 'sdk';
import * as C from './checks.js';
import * as W from './wallet/core.js';
import { setPhone } from './gate.js';
import { MINI_APP_URL } from './app.js';
import { epoch } from './wallet/sql.js';
// حالت گفت‌وگوی چک در mk_settings (SQL خام)؛ مستقل از حالت‌های دیگر ربات.
const setState = (u, state, data, ttl = 1800) => W.setSetting(`ckst:${u}`, JSON.stringify({ state, data, exp: epoch() + ttl }));
const clearState = u => W.setSetting(`ckst:${u}`, '');
async function getState(u) { try { const v = JSON.parse(await W.setting(`ckst:${u}`, '') || 'null'); return v && v.exp >= epoch() ? v : null; } catch { return null; } }
import { esc } from './mini/guard.js';
import { FACTORY_OWNER_ID } from './access.js';

const kb = rows => ({ inline_keyboard: rows });
const B = (text, data, style) => ({ text, callback_data: data, ...(style ? { style } : {}) });
const html = (chat_id, text, reply_markup) => api.sendMessage({ chat_id, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, ...(reply_markup ? { reply_markup } : {}) });
async function show(q, text, reply_markup) {
  const m = q?.message;
  if (m?.chat?.id && m?.message_id) { try { await api.editMessageText({ chat_id: m.chat.id, message_id: m.message_id, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, ...(reply_markup ? { reply_markup } : {}) }); return; } catch { /* پیام عوض نشده/قدیمی */ } }
  await html(m?.chat?.id || q.from.id, text, reply_markup);
}
const money = (cur, v) => C.fmtMoney(cur, v);
const botLink = async (id, uid) => `https://t.me/${(await api.getMe()).username}?start=chk${id}_${uid}`;
const parseStart = t => { const m = /^\/start(?:@\w+)?\s+chk(\d{1,12})(?:_(\d{1,15}))?$/.exec(String(t || '').trim()); return m ? { id: Number(m[1]), ref: Number(m[2] || 0) } : null; };

function condLine(c) {
  const p = [];
  if (c.channels.length) p.push(`📢 عضویت در ${c.channels.length} کانال`);
  if (c.cap) p.push('🧮 کپچا');
  if (c.phone) p.push('📱 تأیید شماره');
  if (c.dev) p.push('📟 یک‌بار برای هر دستگاه (داخل مینی‌اپ)');
  if (c.ipc) p.push('🌐 کپچای IP (یک شبکه = یک حساب؛ داخل مینی‌اپ)');
  return p.length ? p.join(' · ') : 'بدون شرط';
}
function cardText(c) {
  return [`🧾 <b>چک #${c.id}</b>${c.title ? ' — ' + esc(c.title) : ''}${c.free ? ' · رسمی' : ''}`, '━━━━━━━━━━━━━━━━',
    c.act ? `🎁 جایزهٔ فعال‌سازی: <b>${money(c.cur, c.act)}</b>` : '', c.ref ? `👥 جایزهٔ دعوت (به دعوت‌کننده): <b>${money(c.cur, c.ref)}</b>` : '',
    `📊 ظرفیت: ${c.used} از ${c.n} (${c.left} باقی)`, `✅ شرط‌ها: ${condLine(c)}`, c.status !== 'active' ? `⛔️ وضعیت: ${c.status === 'done' ? 'تکمیل' : 'لغو شده'}` : ''].filter(Boolean).join('\n');
}
async function showCheck(q, id, ref, uid) {
  const r = await C.getCheck(id);
  if (!r) return show(q, '❗️ چک پیدا نشد.', kb([[B('⬅️ چک‌ها', 'ck:menu')]]));
  const c = C.view(r, uid), rows = [];
  if (c.status === 'active' && c.left > 0 && !c.mine) rows.push([B(await C.hasClaimed(id, uid) ? '✅ فعال کرده‌ای' : '🎁 فعال‌سازی', `ck:c:${id}:${ref || 0}`, 'success')]);
  if (c.status === 'active') rows.push([B('🔗 لینک دعوت من', `ck:l:${id}`)]);
  if ((c.dev || c.ipc) && MINI_APP_URL) rows.push([{ text: '📟 باز کردن مینی‌اپ', web_app: { url: MINI_APP_URL } }]);
  if (c.mine && c.status === 'active') rows.push([B('🗑 لغو و برگشت باقی‌مانده', `ck:x:${id}`, 'danger')]);
  rows.push([B('⬅️ چک‌ها', 'ck:menu')]);
  return show(q, cardText(c), kb(rows));
}
async function menu(q, uid) {
  const list = await C.listActive(uid, 10);
  const rows = list.map(c => [B(`🧾 #${c.id} · ${c.act ? money(c.cur, c.act) : ''}${c.ref ? ' +' + money(c.cur, c.ref) : ''} · ${c.left} باقی${c.claimed ? ' ✅' : ''}`, `ck:v:${c.id}`)]);
  rows.push([B('➕ ساخت چک', 'ck:new', 'success'), B('📋 چک‌های من', 'ck:mine')], [B('⬅️ خانه', 'home')]);
  return show(q, `🧾 <b>چک‌ها</b>\nبا فعال‌سازی چک‌های زیر جایزه بگیر، یا چک خودت را بساز.\n${list.length ? '' : '\nهنوز چک فعالی نیست.'}`, kb(rows));
}
async function mine(q, uid) {
  const list = await C.listMine(uid, 12);
  const rows = list.map(c => [B(`#${c.id} · ${c.used}/${c.n} · ${c.status === 'active' ? 'فعال' : c.status === 'done' ? 'تکمیل' : 'لغو'}`, `ck:v:${c.id}`)]);
  rows.push([B('⬅️ چک‌ها', 'ck:menu')]);
  return show(q, `📋 <b>چک‌های من</b>${list.length ? '' : '\nهنوز چکی نساخته‌ای.'}`, kb(rows));
}

// ───── فعال‌سازی ─────
async function doClaim(q, id, ref, a) {
  const uid = q.from.id;
  let r;
  try { r = await C.claim(uid, id, { ref, a, viaPm: true }); } catch (e) { if (e instanceof C.CkErr) return api.answerCallbackQuery({ callback_query_id: q.id, text: e.message, show_alert: true }); throw e; }
  if (r.ok) {
    const c = r.check, cv = x => (c.cur === 'ton' ? x / W.NANO : x);
    await api.answerCallbackQuery({ callback_query_id: q.id, text: `🎉 ${money(c.cur, cv(r.paid.act))} به کیف پولت اضافه شد` });
    if (r.paid.refUser && r.paid.ref > 0) { try { await html(r.paid.refUser, `🎁 <b>جایزهٔ دعوت چک #${c.id}</b>\nیک نفر با لینک تو چک را فعال کرد؛ <b>${money(c.cur, cv(r.paid.ref))}</b> به کیف پولت اضافه شد.`); } catch { /* بلاک */ } }
    return show(q, `🎉 <b>چک #${c.id} فعال شد</b>\n${r.paid.act ? `${money(c.cur, cv(r.paid.act))} به کیف پولت اضافه شد.` : ''}`, kb([[B('🔗 لینک دعوت من (جایزهٔ دعوت)', `ck:l:${c.id}`)], [B('⬅️ چک‌ها', 'ck:menu')]]));
  }
  await api.answerCallbackQuery({ callback_query_id: q.id, ...(r.error ? { text: r.error, show_alert: true } : {}) });
  const rows = [], lines = [`🧾 <b>برای فعال‌سازی چک #${r.check.id}</b> این شرط‌ها را کامل کن:`, '━━━━━━━━━━━━━━━━'];
  for (const n of r.need) {
    if (n.k === 'join') { lines.push('📢 عضو کانال‌ها شو و «بررسی دوباره» را بزن.'); for (const ch of n.channels.filter(x => !x.joined)) if (ch.url) rows.push([{ text: `📢 ${String(ch.title).slice(0, 26)}`, url: ch.url, style: 'primary' }]); }
    else if (n.k === 'phone') { lines.push('📱 شمارهٔ خودت را با دکمهٔ «ارسال شماره» بفرست.'); await setState(uid, 'ck_phone', { id }, 900); await api.sendMessage({ chat_id: q.from.id, text: '📱 برای تأیید شماره روی دکمهٔ پایین بزن:', reply_markup: { keyboard: [[{ text: '📱 ارسال شماره', request_contact: true }]], resize_keyboard: true, one_time_keyboard: true } }); }
    else if (n.k === 'ip') { lines.push('🌐 این چک «کپچای IP» دارد (یک شبکه = یک حساب)؛ از داخل مینی‌اپ فعالش کن.'); if (MINI_APP_URL) rows.push([{ text: '📟 باز کردن مینی‌اپ', web_app: { url: MINI_APP_URL } }]); }
    else if (n.k === 'device') { lines.push('📟 این چک «یک‌بار برای هر دستگاه» است؛ از داخل مینی‌اپ فعالش کن.'); if (MINI_APP_URL) rows.push([{ text: '📟 باز کردن مینی‌اپ', web_app: { url: MINI_APP_URL } }]); }
    else if (n.k === 'captcha') { lines.push(`🧮 سؤال: <b>${esc(n.q)}</b>`); rows.push(n.opts.map(o => B(String(o), `ck:a:${id}:${ref || 0}:${o}`, 'primary'))); }
  }
  rows.push([B('🔄 بررسی دوباره', `ck:c:${id}:${ref || 0}`, 'success')], [B('⬅️ چک', `ck:v:${id}:${ref || 0}`)]);
  return show(q, lines.join('\n'), kb(rows));
}

// ───── ساخت مرحله‌ای ─────
const draftText = async (d, uid) => {
  const cur = d.cur, n = d.n, A = W.toUnits(cur, d.act) || 0, R = W.toUnits(cur, d.ref) || 0, total = n * (A + R), owner = String(uid) === String(FACTORY_OWNER_ID);
  const bal = await W.balance(uid, cur), disp = x => (cur === 'ton' ? x / W.NANO : x);
  return [`🧾 <b>چک جدید</b> (${cur === 'ton' ? 'تون' : 'استارز'})`, '━━━━━━━━━━━━━━━━', `👥 تعداد نفرات: <b>${n}</b>`, `🎁 جایزهٔ فعال‌سازی: <b>${money(cur, d.act)}</b>`, `👥 جایزهٔ دعوت: <b>${money(cur, d.ref)}</b>${Number(d.ref) ? '' : ' (بدون دعوت)'}`,
    `📢 کانال‌ها: ${d.channels.length ? d.channels.length + ' مورد' : 'ندارد'}`, `🧮 کپچا: ${d.cap ? 'روشن' : 'خاموش'} · 📱 شماره: ${d.phone ? 'روشن' : 'خاموش'} · 📟 دستگاه: ${d.dev ? 'روشن' : 'خاموش'} · 🌐 IP: ${d.ipc ? 'روشن' : 'خاموش'} · 👁 نمایش عمومی: ${d.pub ? 'بله' : 'خیر'}`,
    '', owner ? '💰 چک مالک رایگان است (از موجودی کم نمی‌شود).' : `💰 مبلغ بلوکه‌شده: <b>${money(cur, disp(total))}</b> (موجودی آزاد: ${money(cur, disp(bal))})`,
    'اگر کسی دعوت نشده باشد سهم دعوت به خودت برمی‌گردد؛ با لغو چک باقی‌مانده هم برمی‌گردد.'].join('\n');
};
const draftKb = d => kb([[B(`🧮 کپچا ${d.cap ? '✅' : '▫️'}`, 'ck:t:cap'), B(`📱 شماره ${d.phone ? '✅' : '▫️'}`, 'ck:t:phone')], [B(`📟 دستگاه ${d.dev ? '✅' : '▫️'}`, 'ck:t:dev'), B(`🌐 IP ${d.ipc ? '✅' : '▫️'}`, 'ck:t:ipc')], [B(`👁 عمومی ${d.pub ? '✅' : '▫️'}`, 'ck:t:pub')],
  [B('📢 افزودن کانال‌ها', 'ck:ch'), B('🧹 پاک کردن کانال‌ها', 'ck:chx')], [B('✅ ساخت چک', 'ck:go', 'success')], [B('❌ انصراف', 'ck:menu')]]);
async function loadDraft(uid) { const s = await getState(uid); return s && s.state === 'ck_draft' ? s.data : null; }
async function showDraft(q, uid, d) { await setState(uid, 'ck_draft', d, 1800); return show(q, await draftText(d, uid), draftKb(d)); }

export async function ckCallback(q) {
  const data = String(q.data || ''); if (!data.startsWith('ck:')) return false;
  const uid = q.from.id, p = data.split(':');
  const ans = (text, alert) => api.answerCallbackQuery({ callback_query_id: q.id, ...(text ? { text, show_alert: !!alert } : {}) });
  try {
    switch (p[1]) {
      case 'menu': await clearState(uid); await ans(); await menu(q, uid); return true;
      case 'mine': await ans(); await mine(q, uid); return true;
      case 'v': await ans(); await showCheck(q, Number(p[2]), Number(p[3] || 0), uid); return true;
      case 'c': await doClaim(q, Number(p[2]), Number(p[3] || 0), null); return true;
      case 'a': await doClaim(q, Number(p[2]), Number(p[3] || 0), p[4]); return true;
      case 'l': { await ans(); await html(uid, `🔗 <b>لینک دعوت تو برای چک #${p[2]}</b>\nهر کسی با این لینک چک را فعال کند، جایزهٔ دعوت به تو می‌رسد:\n${await botLink(p[2], uid)}`); return true; }
      case 'x': await ans(); await show(q, `🗑 چک #${p[2]} لغو شود؟ باقی‌ماندهٔ پول به کیف پولت برمی‌گردد.`, kb([[B('✅ بله، لغو', `ck:xy:${p[2]}`, 'danger'), B('نه', `ck:v:${p[2]}`)]])); return true;
      case 'xy': { try { const r = await C.cancelCheck(uid, Number(p[2])); await ans('لغو شد'); await show(q, `🗑 چک #${p[2]} لغو شد.${r.free ? '' : '\nبرگشت به کیف پول: ' + money(r.cur, r.cur === 'ton' ? r.back / W.NANO : r.back)}`, kb([[B('⬅️ چک‌ها', 'ck:menu')]])); } catch (e) { if (!(e instanceof C.CkErr)) throw e; await ans(e.message, true); } return true; }
      case 'new': await ans(); await show(q, '🧾 <b>ساخت چک</b>\nپول چک از کیف پول تو بلوکه می‌شود. ارز را انتخاب کن:', kb([[B('💎 تون', 'ck:nc:ton'), B('⭐ استارز', 'ck:nc:stars')], [B('⬅️ چک‌ها', 'ck:menu')]])); return true;
      case 'nc': { const cur = p[2] === 'stars' ? 'stars' : 'ton'; await setState(uid, 'ck_nums', { cur }, 1800); await ans(); await show(q, `🧾 سه عدد را در یک پیام بفرست (با فاصله):\n<b>تعداد نفرات ⎵ جایزهٔ فعال‌سازی ⎵ جایزهٔ دعوت</b>\n\nمثال: <code>${cur === 'ton' ? '100 0.01 0.03' : '100 1 3'}</code>\nجایزهٔ دعوت را ۰ بگذار تا فقط فعال‌سازی داشته باشد.`, kb([[B('❌ انصراف', 'ck:menu')]])); return true; }
      case 't': { const d = await loadDraft(uid); if (!d) { await ans('زمان ساخت تمام شد؛ دوباره شروع کن.', true); return true; } d[p[2]] = !d[p[2]]; await ans(); await showDraft(q, uid, d); return true; }
      case 'ch': { const d = await loadDraft(uid); if (!d) { await ans('زمان ساخت تمام شد.', true); return true; } await setState(uid, 'ck_chan', d, 1800); await ans(); await show(q, `📢 کانال‌ها را بفرست (هر کدام در یک خط، حداکثر ${C.MAX_CH}): @نام یا لینک t.me\nربات باید در همهٔ آن‌ها <b>ادمین</b> باشد.`, kb([[B('⬅️ بازگشت', 'ck:back')]])); return true; }
      case 'chx': { const d = await loadDraft(uid); if (!d) { await ans('زمان ساخت تمام شد.', true); return true; } d.channels = []; await ans('پاک شد'); await showDraft(q, uid, d); return true; }
      case 'back': { const s = await getState(uid); const d = s && (s.state === 'ck_draft' || s.state === 'ck_chan') ? s.data : null; await ans(); if (d) await showDraft(q, uid, d); else await menu(q, uid); return true; }
      case 'go': {
        const d = await loadDraft(uid); if (!d) { await ans('زمان ساخت تمام شد؛ دوباره شروع کن.', true); return true; }
        try {
          const { check, total } = await C.createCheck(uid, d); await clearState(uid); await ans('✅ ساخته شد');
          await show(q, `✅ <b>چک #${check.id} ساخته شد</b>\nمبلغ بلوکه‌شده: ${money(check.cur, check.cur === 'ton' ? total / W.NANO : total)}\n\nلینک چک (برای اشتراک):\n${await botLink(check.id, uid)}`, kb([[B('📋 چک‌های من', 'ck:mine')], [B('⬅️ چک‌ها', 'ck:menu')]]));
        } catch (e) { if (!(e instanceof C.CkErr)) throw e; await ans(e.message.slice(0, 190), true); }
        return true;
      }
      default: await ans(); return true;
    }
  } catch (e) { console.error('ck cb', e?.message || e); try { await ans('خطای موقت؛ دوباره تلاش کن.', true); } catch { /* */ } return true; }
}

/** پیام‌های پیوی: لینک /start chk…، عددهای ساخت، فهرست کانال‌ها، شمارهٔ تماس. true = مصرف شد. */
export async function ckMessage(message) {
  const from = message.from, chat = message.chat?.id;
  if (!from || message.chat?.type !== 'private') return false;
  const sp = parseStart(message.text);
  if (sp) {
    const r = await C.getCheck(sp.id);
    if (!r) { await html(chat, '❗️ چک پیدا نشد.'); return true; }
    const c = C.view(r, from.id), rows = [];
    if (c.status === 'active' && c.left > 0 && !c.mine) rows.push([B(await C.hasClaimed(sp.id, from.id) ? '✅ فعال کرده‌ای' : '🎁 فعال‌سازی', `ck:c:${sp.id}:${sp.ref}`, 'success')]);
    rows.push([B('🧾 همهٔ چک‌ها', 'ck:menu')]);
    await html(chat, cardText(c), kb(rows)); return true;
  }
  const text = String(message.text || '').trim();
  if (message.contact) {
    const s = await getState(from.id); if (!s || s.state !== 'ck_phone') return false;
    if (Number(message.contact.user_id) !== Number(from.id)) { await html(chat, '❗️ فقط شمارهٔ خودت را بفرست (دکمهٔ «ارسال شماره»).'); return true; }
    await setPhone(from.id, message.contact.phone_number); await clearState(from.id);
    await api.sendMessage({ chat_id: chat, text: '✅ شمارهٔ تو ثبت شد؛ حالا دوباره دکمهٔ «فعال‌سازی» چک را بزن.', reply_markup: { remove_keyboard: true } }); return true;
  }
  if (!text || text.startsWith('/')) return false;
  const s = await getState(from.id); if (!s) return false;
  if (s.state === 'ck_nums') {
    const cur = s.data.cur, parts = text.split(/\s+/);
    const n = W.toUnits('stars', parts[0]), act = W.toUnits(cur, parts[1]), ref = W.toUnits(cur, parts[2] ?? '0');
    if (parts.length < 2 || !n || n > C.MAX_N || act === null || ref === null || act + ref <= 0) { await html(chat, `❗️ فرمت درست نیست. مثال: <code>${cur === 'ton' ? '100 0.01 0.03' : '100 1 3'}</code>\n(تعداد حداکثر ${C.MAX_N}؛ جایزهٔ فعال‌سازی و دعوت نباید هر دو صفر باشند.)`); return true; }
    const d = { cur, n, act: parts[1], ref: parts[2] ?? '0', cap: false, phone: false, dev: false, ipc: false, pub: true, channels: [] };
    await setState(from.id, 'ck_draft', d, 1800); await html(chat, await draftText(d, from.id), draftKb(d)); return true;
  }
  if (s.state === 'ck_chan') {
    const d = s.data; const list = text.split(/[\n,]+/).map(x => x.trim()).filter(Boolean);
    try { await C.checkChannels(list); } catch (e) { if (!(e instanceof C.CkErr)) throw e; await html(chat, '❗️ ' + esc(e.message)); return true; }
    d.channels = [...new Set([...(d.channels || []), ...list])].slice(0, C.MAX_CH);
    await setState(from.id, 'ck_draft', d, 1800); await html(chat, await draftText(d, from.id), draftKb(d)); return true;
  }
  return false;
}
