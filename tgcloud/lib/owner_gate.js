// پنل مالک در چت: «🔐 قفل ورود» (callback: gt:*). تنظیم در gate.js، اعمال در gate.js و میزبان فرزندها.
import { api } from 'sdk';
import { b, editRich, sendRich, lit } from './emoji.js';
import { isOwner } from './access.js';
import * as F from './factory.js';
import { loadCfg, saveCfg, TABS, anyActive, hasCond, loadChannels, restrictOf, setRestrict, linkedAccounts, blockChecks, banCluster, freeUser, ticketGet, ticketClose, devsOf } from './gate.js';
import * as W from './wallet/core.js';
import { diagnose, pollIfDue } from './mini/ton_poll.js';
import { setting, setSetting } from './wallet/core.js';
import { pushChildGate } from './owner_gj.js';
import { joinErrors } from './gate.js';

const LINE = '━━━━━━━━━━━━━━━━';
const kb = rows => ({ inline_keyboard: rows });
const dot = v => (v ? '🟢' : '⚪️');
const tg = (on, label, data) => b(`${dot(on)} ${label}`, data, on ? 'success' : '');

export async function gateView() {
  const c = await loadCfg(), gj = await loadChannels(), tabsOn = Object.entries(c.scope.tabs).filter(([, v]) => v).map(([k]) => TABS[k]);
  const errs = Object.entries(joinErrors);
  const text = ['🔐 <b>قفل ورود</b>', LINE,
    'کاربر باید این شرط‌ها را کامل کند تا به بخش‌های انتخاب‌شده برسد. مالک کارخانه همیشه معاف است.', '',
    `وضعیت کلی: ${c.on ? '🟢 روشن' : '⚪️ خاموش'}${c.on && !anyActive(c) ? ' (هیچ شرطی روشن نیست)' : ''}`, '',
    '<b>شرط‌ها</b>',
    `🏷 تگ در نام: ${c.tag.on ? lit(c.tag.text) : 'خاموش'}`,
    `📢 جوین کانال: ${c.join.on ? 'روشن' : 'خاموش'} — ${gj.ch.length} کانال (فهرست در «جوین اجباری همگانی»)`,
    `🤖 کپچا: ${c.captcha.on ? 'روشن (یک‌بار برای هر کاربر)' : 'خاموش'}`,
    `📱 تأیید شماره: ${c.phone.on ? `روشن${c.phone.ir ? ' (فقط +98)' : ''}` : 'خاموش'}`,
    `📟 تأیید دستگاه: ${c.device.on ? `روشن — هر دستگاه یک‌بار، حداکثر ${c.device.max} حساب` : 'خاموش'} (فقط مینی‌اپ)`, '',
    '<b>کجا اعمال شود</b>',
    `💬 پیوی ربات مادر: ${c.scope.pm ? 'بله' : 'خیر'}`,
    `🧩 تب‌های مینی‌اپ: ${tabsOn.length ? tabsOn.join('، ') : 'هیچ‌کدام'}`,
    `🤖 ربات‌های فرزند: ${c.scope.child ? 'بله (تگ/کپچا/شماره/جوین)' : 'خیر'}`,
    ...(c.join.on && !gj.ch.length ? ['', '⚠️ جوین روشن است ولی کانالی ثبت نشده؛ از «جوین اجباری همگانی» اضافه کن.'] : []),
    ...(errs.length ? ['', '⚠️ ربات نتوانست عضویت این کانال‌ها را بخواند (ادمین نیست؟): ' + errs.map(([k]) => k).join('، ')] : [])].join('\n');
  return [text, kb([
    [b(c.on ? '🟢 قفل روشن است' : '⚪️ قفل خاموش است', 'gt:on', c.on ? 'success' : 'danger')],
    [tg(c.tag.on, 'تگ', 'gt:c:tag'), tg(c.join.on, 'جوین', 'gt:c:join'), tg(c.captcha.on, 'کپچا', 'gt:c:captcha')],
    [tg(c.phone.on, 'شماره', 'gt:c:phone'), tg(c.device.on, 'دستگاه', 'gt:c:device')],
    [b('✏️ متن تگ', 'gt:tagtxt', 'primary'), b(`🇮🇷 فقط ایران: ${c.phone.ir ? 'بله' : 'خیر'}`, 'gt:ir', c.phone.ir ? 'success' : ''), b(`📟 سقف: ${c.device.max}`, 'gt:max', 'primary')],
    [tg(c.scope.pm, 'پیوی ربات', 'gt:s:pm'), tg(c.scope.child, 'فرزندها', 'gt:s:child')],
    [b('🧩 تب‌های مینی‌اپ ▸', 'gt:tabs', 'primary'), b('📣 کانال‌ها', 'gj:menu', 'primary')],
    [b('⬅️ برگشت', 'ow:menu')]])];
}
async function tabsView() {
  const c = await loadCfg(), all = Object.values(c.scope.tabs).every(Boolean);
  return ['🧩 <b>قفل تب‌های مینی‌اپ</b>\n' + LINE + '\nتب‌های روشن فقط برای کسی باز می‌شوند که شرط‌ها را کامل کرده باشد.\n(پنل مدیریت همیشه آزاد است.)',
    kb([...Object.entries(TABS).map(([k, n]) => [tg(c.scope.tabs[k], n, `gt:t:${k}`)]), [b(all ? '⚪️ همه خاموش' : '🟢 همه روشن', 'gt:all', all ? 'danger' : 'success')], [b('⬅️ برگشت', 'gt:menu')]])];
}

export async function gateCallback(query) {
  const data = String(query.data || '');
  if (data.startsWith('fd:') || data.startsWith('tk:')) return fraudCallback(query);
  if (data === 'td:run') return tonDiagCallback(query);
  if (!data.startsWith('gt:') || !query.message) return false;
  const uid = String(query.from.id), chat = query.message.chat.id, mid = query.message.message_id;
  const ack = (text, alert = true) => api.answerCallbackQuery({ callback_query_id: query.id, ...(text ? { text, show_alert: alert } : {}) });
  if (!isOwner(uid)) { await ack('فقط مالک کارخانه.'); return true; }
  const [, act, arg] = data.split(':'), c = await loadCfg();
  let warn = '';
  if (act === 'on') { if (!c.on && !hasCond(c)) { await ack('اول حداقل یک شرط را روشن کن.'); return true; } c.on = !c.on; }
  else if (act === 'c') {
    if (arg === 'tag' && !c.tag.on && !c.tag.text) { await F.setState(uid, 'gttag', {}, 600); await editRich(chat, mid, '🏷 متنی را بفرست که باید در نام (نام یا فامیل) کاربر باشد؛ مثلاً <code>@SaghiBot</code>\nبرای انصراف /cancel'); await ack(); return true; }
    c[arg].on = !c[arg].on; if (c[arg].on && !c.on) c.on = true;
  } else if (act === 'ir') c.phone.ir = !c.phone.ir;
  else if (act === 'max') c.device.max = c.device.max >= 3 ? 1 : c.device.max + 1;
  else if (act === 's') c.scope[arg] = !c.scope[arg];
  else if (act === 't') c.scope.tabs[arg] = !c.scope.tabs[arg];
  else if (act === 'all') { const v = !Object.values(c.scope.tabs).every(Boolean); for (const k of Object.keys(TABS)) c.scope.tabs[k] = v; }
  else if (act === 'tagtxt') { await F.setState(uid, 'gttag', {}, 600); await editRich(chat, mid, '🏷 متن تگ را بفرست (مثلاً <code>@SaghiBot</code>). برای خاموش‌کردن /cancel'); await ack(); return true; }
  const n = await saveCfg(c);
  if (['on', 'c', 'ir', 's', 'all'].includes(act) || act === 'max') {
    try { await pushChildGate(); } catch (e) { if (n.scope.child) warn = String(e?.message || e).slice(0, 150); else warn = ''; }
  }
  await editRich(chat, mid, ...(act === 't' || act === 'all' || act === 'tabs' ? await tabsView() : await gateView()));
  await ack(warn ? `ذخیره شد، ولی فرزندها به‌روز نشدند: ${warn}` : '', !!warn);
  return true;
}
export async function gateMessage(message) {
  const uid = String(message.from.id);
  if (await fraudMessage(message)) return true;
  if (!isOwner(uid) || (await F.getState(uid))?.state !== 'gttag') return false;
  const text = String(message.text || '').trim();
  if (!text || text.startsWith('/')) { await F.clearState(uid); return false; }
  const c = await loadCfg(); c.tag = { on: true, text: text.slice(0, 40) }; c.on = true;
  await saveCfg(c); await F.clearState(uid);
  try { await pushChildGate(); } catch { /* فرزندها بعداً با هر تغییر */ }
  await sendRich(message.chat.id, ...(await gateView()));
  return true;
}

// ───── تنبیه متقلب‌ها و پاسخ به پیام کاربران (fd:*, tk:*) ─────
const html = (chat_id, text, reply_markup) => api.sendMessage({ chat_id, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, ...(reply_markup ? { reply_markup } : {}) });
const hesc = x => String(x ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const FD_ST = 'fd_owner_state';
const fdSet = (s, id = 0) => setSetting(FD_ST, JSON.stringify({ s, id, exp: Math.floor(Date.now() / 1000) + 900 }));
const fdGet = async () => { try { const v = JSON.parse(await setting(FD_ST, '') || 'null'); return v && v.exp >= Math.floor(Date.now() / 1000) ? v : null; } catch { return null; } };
const fdClear = () => setSetting(FD_ST, '');
async function fdPanel(uid) {
  const u = await W.user(uid);
  if (!u) return [`❗️ کاربر <code>${uid}</code> در ربات پیدا نشد.`, kb([[b('⬅️ پنل مالک', 'owner')]])];
  const r = await restrictOf(uid), link = await linkedAccounts(uid);
  const st = [u.banned ? '⛔️ مسدود از ربات (دارایی قفل)' : '', r.earn ? '🔒 تب درآمد بسته' : '', r.chk ? '🧾 ممنوع از فعال‌سازی چک' : ''].filter(Boolean);
  const text = [`🛡 <b>کاربر</b> <code>${uid}</code> — ${hesc(u.first_name || u.username || '')}`, LINE, `وضعیت: ${st.length ? st.join(' · ') : '✅ آزاد'}`, `💰 ${await W.header(uid)}`,
    `👥 حساب‌های هم‌دستگاه: ${link.length}${link.length ? '\n' + link.slice(0, 8).map(x => `<code>${x}</code>`).join(' ') : ''}`, `📟 دستگاه‌های ثبت‌شده: ${(await devsOf(uid)).length}`].join('\n');
  return [text, kb([
    [b('🚫 مسدود از ربات', `fd:ban:${uid}`, 'danger'), b('🔒 قفل تب درآمد', `fd:earn:${uid}`)],
    [b('🧾 فقط ممنوعیت چک (با دستگاه)', `fd:chk:${uid}`)],
    [b('👥 مسدود همهٔ اکانت‌ها و دارایی‌ها', `fd:all:${uid}`, 'danger')],
    [b('✅ رفع همهٔ محدودیت‌ها', `fd:free:${uid}`, 'success')],
    [b('⬅️ پنل مالک', 'owner')]])];
}
const tellUser = async (uid, text) => { try { await html(uid, text); } catch { /* بلاک */ } };
export async function fraudCallback(query) {
  const data = String(query.data || ''), chat = query.message?.chat?.id, mid = query.message?.message_id;
  const ack = (text, alert = false) => api.answerCallbackQuery({ callback_query_id: query.id, ...(text ? { text, show_alert: alert } : {}) });
  if (!isOwner(String(query.from.id))) { await ack('فقط مالک کارخانه.', true); return true; }
  const [pre, act, arg] = data.split(':'), id = Number(arg) || 0;
  const show = async uid => { const [t, k] = await fdPanel(uid); try { await api.editMessageText({ chat_id: chat, message_id: mid, text: t, parse_mode: 'HTML', reply_markup: k }); } catch { await html(chat, t, k); } };
  if (pre === 'tk') {
    const t = await ticketGet(id); if (!t) { await ack('پیام پیدا نشد.', true); return true; }
    if (act === 'r') { await fdSet('tkr', id); await ack(); await html(chat, `✉️ پاسخ پیام #${id} را بفرست (به کاربر <code>${t.uid}</code> می‌رسد). برای انصراف /cancel`); return true; }
    if (act === 'c') { await ticketClose(id, ''); await ack('بسته شد'); try { await api.editMessageReplyMarkup({ chat_id: chat, message_id: mid, reply_markup: { inline_keyboard: [[b('🛡 پنل کاربر', `fd:u:${t.uid}`)]] } }); } catch { /* */ } return true; }
    await ack(); return true;
  }
  if (act === 'ask') { await fdSet('fdid'); await ack(); await html(chat, '🛡 آیدی عددی کاربر را بفرست:'); return true; }
  if (!id) { await ack(); return true; }
  if (act === 'u') { await ack(); await show(id); return true; }
  if (act === 'ban') { await W.setBanned(id, true); await tellUser(id, '⛔️ حساب شما در ربات محدود شد. برای بررسی از داخل مینی‌اپ بخش «پیام به مدیر» را بزن.'); await ack('مسدود شد'); await show(id); return true; }
  if (act === 'earn') { await setRestrict(id, { earn: true }); await tellUser(id, '🔒 دسترسی شما به بخش درآمد محدود شد. برای بررسی از مینی‌اپ «پیام به مدیر» بفرست.'); await ack('تب درآمد بسته شد'); await show(id); return true; }
  if (act === 'chk') { await blockChecks(id, 'owner'); await tellUser(id, '🧾 فعال‌سازی چک برای شما محدود شد. برای بررسی از مینی‌اپ «پیام به مدیر» بفرست.'); await ack('ممنوعیت چک اعمال شد'); await show(id); return true; }
  if (act === 'all') { await ack(); await api.editMessageText({ chat_id: chat, message_id: mid, text: `⚠️ همهٔ اکانت‌های هم‌دستگاه کاربر <code>${id}</code> مسدود و دارایی‌هایشان قفل شود؟`, parse_mode: 'HTML', reply_markup: kb([[b('✅ بله، مسدود کن', `fd:ally:${id}`, 'danger'), b('نه', `fd:u:${id}`)]]) }); return true; }
  if (act === 'ally') { const all = await banCluster(id, 'owner'); for (const u of all) await tellUser(u, '⛔️ حساب شما در ربات محدود شد. برای بررسی از مینی‌اپ «پیام به مدیر» بفرست.'); await ack(`${all.length} حساب مسدود شد`, true); await show(id); return true; }
  if (act === 'free') { await freeUser(id); await tellUser(id, '✅ محدودیت‌های حساب شما برداشته شد.'); await ack('آزاد شد'); await show(id); return true; }
  await ack(); return true;
}
export async function fraudMessage(message) {
  const uid = String(message.from.id);
  if (!isOwner(uid) || message.chat?.type !== 'private') return false;
  const st = await fdGet(); if (!st) return false;
  const text = String(message.text || '').trim();
  if (!text || text === '/cancel') { await fdClear(); if (text) await html(message.chat.id, 'لغو شد.'); return !!text; }
  if (text.startsWith('/')) { await fdClear(); return false; }
  if (st.s === 'fdid') {
    const id = Number(text.replace(/\D/g, '')); if (!id) { await html(message.chat.id, '❗️ آیدی عددی بفرست.'); return true; }
    await fdClear(); const [t, k] = await fdPanel(id); await html(message.chat.id, t, k); return true;
  }
  if (st.s === 'tkr') {
    const t = await ticketGet(st.id); await fdClear(); if (!t) { await html(message.chat.id, 'پیام پیدا نشد.'); return true; }
    await tellUser(t.uid, `📨 <b>پاسخ مدیر</b>\n${hesc(text.slice(0, 1500))}`); await ticketClose(t.id, text);
    await html(message.chat.id, `✅ پاسخ برای کاربر <code>${t.uid}</code> فرستاده شد.`, kb([[b('🛡 پنل کاربر', `fd:u:${t.uid}`), b('✅ رفع محدودیت', `fd:free:${t.uid}`)]])); return true;
  }
  return false;
}

async function tonDiagCallback(query) {
  if (!isOwner(String(query.from.id))) { await api.answerCallbackQuery({ callback_query_id: query.id, text: 'فقط مالک کارخانه.', show_alert: true }); return true; }
  await api.answerCallbackQuery({ callback_query_id: query.id, text: 'در حال بررسی…' });
  let t; try { t = await diagnose(); } catch (e) { t = '❌ خطا در تشخیص: ' + hesc(e?.message || e); }
  let n = null; try { n = await pollIfDue(0); } catch { /* */ }
  await html(query.message.chat.id, `🔍 <b>تشخیص شارژ تون</b>\n${LINE}\n${t}\n${LINE}\nبررسی همین لحظه: ${n === null ? 'انجام نشد' : n + ' واریز جدید ثبت شد'}`, kb([[b('🔄 دوباره بررسی', 'td:run', 'success')], [b('⬅️ پنل مالک', 'owner')]]));
  return true;
}
