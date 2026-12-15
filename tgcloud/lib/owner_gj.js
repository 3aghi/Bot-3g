// جوین اجباری همگانی (gj:* پایتون): کانال‌ها روی همهٔ ربات‌های ممبرگیر ساخته‌شده اعمال می‌شود. ربات کارخانه باید در آن‌ها ادمین باشد.
import { api, db } from 'sdk';
import { eq } from 'sdk/db';
import { factorySettings, auditLog } from '../schema.js';
import { b, editRich, sendRich, lit } from './emoji.js';
import { isOwner } from './access.js';
import * as F from './factory.js';
import { loadCfg as loadGate, childPayload, loadChannels } from './gate.js';

const MAX = 3, LINE = '━━━━━━━━━━━━━━━━';
const kb = rows => ({ inline_keyboard: rows });
const now = () => Math.floor(Date.now() / 1000);

export async function loadGj() {
  const [r] = await db.select().from(factorySettings).where(eq(factorySettings.key, 'global_join')).limit(1).all();
  let d = {}; try { d = JSON.parse(r?.value || '{}'); } catch { d = {}; }
  return { on: !!d.on, ch: Array.isArray(d.ch) ? d.ch.slice(0, MAX) : [], ad: d.ad && d.ad.text ? d.ad : null };
}
// اول به میزبان ربات‌ها فرستاده می‌شود؛ اگر نرسد، ذخیره هم نمی‌شود تا پنل چیزی غیر از واقعیت نشان ندهد.
export async function saveGj(cfg, actor, action) {
  const h = F.host();
  if (!h?.setGlobalJoin) throw new F.FactoryError('میزبان ربات‌ها در دسترس نیست.');
  try { await h.setGlobalJoin({ ...cfg, g: childPayload(await loadGate()) }); } catch (e) { throw new F.FactoryError('میزبان ربات‌ها پاسخ نداد (شاید هنوز به‌روز نشده): ' + String(e?.message || e).slice(0, 100)); }
  const value = JSON.stringify(cfg), t = now();
  await db.insert(factorySettings).values({ key: 'global_join', value, updatedAt: t }).onConflictDoUpdate({ target: factorySettings.key, set: { value, updatedAt: t } }).run();
  await db.insert(auditLog).values({ actorTelegramId: String(actor), action, target: '', detailJson: '{}', createdAt: t }).run();
}

/** تنظیم «قفل ورود» برای فرزندها (تگ/کپچا/شماره/جوین) را همراه فهرست کانال‌ها به میزبان می‌فرستد. */
export async function pushChildGate() {
  const h = F.host();
  if (!h?.setGlobalJoin) throw new F.FactoryError('میزبان ربات‌ها در دسترس نیست.');
  try { await h.setGlobalJoin({ ...(await loadChannels()), g: childPayload(await loadGate()) }); }
  catch (e) { throw new F.FactoryError('میزبان ربات‌ها پاسخ نداد (شاید هنوز به‌روز نشده): ' + String(e?.message || e).slice(0, 100)); }
}

export async function gjView() {
  const cfg = await loadGj();
  const rows = [[b(cfg.on ? '🔴 خاموش کردن' : '🟢 روشن کردن', 'gj:toggle', cfg.on ? 'danger' : 'success')]];
  if (cfg.ch.length < MAX) rows.push([b('➕ افزودن کانال', 'gj:add', 'success')]);
  cfg.ch.forEach((c, i) => rows.push([b(`🗑 حذف ${String(c.title || c.chat_id).slice(0, 24)}`, `gj:del:${i}`, 'danger')]));
  rows.push([b(cfg.ad ? '📝 ویرایش تبلیغ آپلودر رایگان' : '📝 تبلیغ آپلودر رایگان', 'gj:ad')]); if (cfg.ad) rows.push([b('🗑 حذف تبلیغ', 'gj:adel', 'danger')]);
  rows.push([b('{back} بازگشت', 'ow:menu')]);
  return [`📣 جوین اجباری همگانی\n${LINE}\nوضعیت: ${cfg.on ? '🟢 روشن' : '⚫ خاموش'}\nکانال‌ها: ${cfg.ch.length}/${MAX}\n${cfg.ch.map(c => '• ' + lit(c.title || String(c.chat_id))).join('\n')}\n\nروی همهٔ ربات‌های ممبرگیر ساخته‌شده اعمال می‌شود. ربات کارخانه باید در این کانال‌ها ادمین باشد.`, kb(rows)];
}

export async function gjCallback(query) {
  const data = String(query.data || '');
  if (!data.startsWith('gj:') || !query.message) return false;
  const uid = String(query.from.id);
  const ack = (text, alert = true) => api.answerCallbackQuery({ callback_query_id: query.id, ...(text ? { text, show_alert: alert } : {}) });
  if (!isOwner(uid)) { await ack('فقط مالک کارخانه.'); return true; }
  const show = async () => editRich(query.message.chat.id, query.message.message_id, ...(await gjView()));
  const [, act, arg] = data.split(':');
  try {
    if (act === 'menu') { await F.clearState(uid); await show(); }
    else if (act === 'toggle') {
      const cfg = await loadGj();
      if (!cfg.on && !cfg.ch.length) { await ack('اول حداقل یک کانال اضافه کن.'); return true; }
      cfg.on = !cfg.on; await saveGj(cfg, uid, 'gj.toggle'); await show();
    } else if (act === 'del') {
      const cfg = await loadGj();
      cfg.ch.splice(Number(arg), 1); if (!cfg.ch.length) cfg.on = false;
      await saveGj(cfg, uid, 'gj.del'); await show();
    } else if (act === 'adel') { const cfg = await loadGj(); cfg.ad = null; await saveGj(cfg, uid, 'gj.adel'); await show(); }
    else if (act === 'ad') {
      await F.setState(uid, 'gjad', {}, 600);
      await editRich(query.message.chat.id, query.message.message_id, `📝 تبلیغ آپلودرهای رایگان\n${LINE}\nبعد از هر تحویل فایل در «همهٔ آپلودرهای رایگان» نشان داده می‌شود.\nخط اول: متن تبلیغ\nخط دوم (اختیاری): <code>متن دکمه | https://لینک</code>`, kb([[b('{back} بازگشت', 'gj:menu')]]));
    } else if (act === 'add') {
      await F.setState(uid, 'gjadd', {}, 600);
      await editRich(query.message.chat.id, query.message.message_id, `➕ کانال جوین اجباری\n${LINE}\n@username کانال، آیدی عددی (-100…) یا یک پیام فورواردشده از آن را بفرست.\nربات کارخانه باید در کانال ادمین باشد.`, kb([[b('{back} انصراف', 'gj:menu', 'danger')]]));
    }
    await ack();
  } catch (e) {
    if (!(e instanceof F.FactoryError)) throw e;
    await ack(e.message.slice(0, 190));
  }
  return true;
}

export async function gjMessage(message) {
  const uid = String(message.from.id);
  if (isOwner(uid) && (await F.getState(uid))?.state === 'gjad') {
    const lines = String(message.text || '').split('\n').map(x => x.trim()).filter(Boolean); if (!lines.length) return true;
    const [btn_, url] = (lines[1] || '').split('|').map(x => x.trim());
    if (url && !/^https?:\/\//.test(url)) { await sendRich(message.chat.id, '{warn} لینک دکمه باید با https:// شروع شود.'); return true; }
    const cfg = await loadGj(); cfg.ad = { text: lines[0].slice(0, 500), btn: url ? btn_ : '', url: url || '' };
    try { await saveGj(cfg, uid, 'gj.ad'); } catch (e) { if (!(e instanceof F.FactoryError)) throw e; await sendRich(message.chat.id, `{err} ${lit(e.message)}`); return true; }
    await F.clearState(uid); await sendRich(message.chat.id, ...(await gjView())); return true;
  }
  if (!isOwner(uid) || (await F.getState(uid))?.state !== 'gjadd') return false;
  const chat = message.chat.id, text = String(message.text || '').trim();
  const fwd = message.forward_origin?.chat || message.forward_from_chat;
  const ref = fwd ? fwd.id : /^-?\d{5,16}$/.test(text) ? Number(text) : /^@?[A-Za-z]\w{4,31}$/.test(text) ? '@' + text.replace(/^@/, '') : null;
  if (ref === null) { await sendRich(chat, '{warn} @username، آیدی عددی یا پیام فورواردشده بفرست.'); return true; }
  let info, url;
  try {
    info = await api.getChat({ chat_id: ref });
    const me = await api.getMe(), mem = await api.getChatMember({ chat_id: info.id, user_id: me.id });
    if (!['administrator', 'creator'].includes(mem.status)) { await sendRich(chat, '{err} ربات کارخانه در این کانال ادمین نیست؛ ادمینش کن و دوباره بفرست.'); return true; }
    url = info.username ? `https://t.me/${info.username}` : info.invite_link || (await api.createChatInviteLink({ chat_id: info.id, name: 'Global Join' })).invite_link;
  } catch (e) { await sendRich(chat, `{err} کانال پیدا نشد یا ربات به آن دسترسی ندارد.\n${lit(String(e?.description || e?.message || e).slice(0, 150))}`); return true; }
  const cfg = await loadGj();
  if (cfg.ch.some(c => String(c.chat_id) === String(info.id))) { await sendRich(chat, '{warn} این کانال قبلاً اضافه شده.'); return true; }
  if (cfg.ch.length >= MAX) { await sendRich(chat, `{warn} حداکثر ${MAX} کانال.`); return true; }
  cfg.ch.push({ chat_id: info.id, title: info.title || String(info.id), url }); cfg.on = true;
  try { await saveGj(cfg, uid, 'gj.add'); }
  catch (e) { if (!(e instanceof F.FactoryError)) throw e; await sendRich(chat, `{err} ${lit(e.message)}`); return true; }
  await F.clearState(uid);
  await sendRich(chat, ...(await gjView()));
  return true;
}
