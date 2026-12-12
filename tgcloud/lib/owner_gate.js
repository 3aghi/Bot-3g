// پنل مالک در چت: «🔐 قفل ورود» (callback: gt:*). تنظیم در gate_cfg.js، اعمال در gate.js و میزبان فرزندها.
import { api } from 'sdk';
import { b, editRich, sendRich, lit } from './emoji.js';
import { isOwner } from './access.js';
import * as F from './factory.js';
import { loadCfg, saveCfg, TABS, anyActive, hasCond, loadChannels } from './gate_cfg.js';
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
  if (!isOwner(uid) || (await F.getState(uid))?.state !== 'gttag') return false;
  const text = String(message.text || '').trim();
  if (!text || text.startsWith('/')) { await F.clearState(uid); return false; }
  const c = await loadCfg(); c.tag = { on: true, text: text.slice(0, 40) }; c.on = true;
  await saveCfg(c); await F.clearState(uid);
  try { await pushChildGate(); } catch { /* فرزندها بعداً با هر تغییر */ }
  await sendRich(message.chat.id, ...(await gateView()));
  return true;
}
