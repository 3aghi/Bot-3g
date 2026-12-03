// ابزارهای دسته‌جمعی مالک در چت (معادل upd:*, bulk:*, ipc:* پایتون).
import { api } from 'sdk';
import { all, run } from './wallet/sql.js';
import { b, editRich, lit } from './emoji.js';
import { isOwner } from './access.js';
import * as F from './factory.js';
import { HOST_URL } from './host_remote.js';

const LINE = '━━━━━━━━━━━━━━━━';
const kb = rows => ({ inline_keyboard: rows });
const now = () => Math.floor(Date.now() / 1000);
const MAX = 300, GAP = 60;
let lastRun = 0;
const allBots = async () => (await all('SELECT id,botUsername,deploymentRef,status FROM child_bots LIMIT 2000')).filter(x => x.deploymentRef);
const audit = (uid, action, detail) => run('INSERT INTO audit_log(actorTelegramId,action,target,detailJson,createdAt) VALUES(:a,:x,:t,:d,:c)', { a: String(uid), x: action, t: '', d: JSON.stringify(detail || {}), c: now() }).catch(() => {});

export const opsPanelRows = () => [[b('🔄 به‌روزرسانی همه', 'upd:ask', 'success'), b('▶️ روشن کردن خاموش‌ها', 'bulk:start', 'success')], [b('🔁 ری‌استارت خطادارها', 'bulk:err', 'danger'), b('🌐 تشخیص IP', 'ipc:menu', 'primary')]];

async function runBulk(rows, label) {
  const h = F.host(); if (!h) throw new F.FactoryError('میزبان ربات‌ها در دسترس نیست.');
  let ok = 0; const bad = [];
  for (const r of rows.slice(0, MAX)) {
    try { await h.start(r.deploymentRef); await run("UPDATE child_bots SET status='running',updatedAt=:t WHERE id=:i", { t: now(), i: r.id }); ok++; }
    catch (e) { bad.push(`@${r.botUsername || r.deploymentRef}: ${String(e?.message || e).slice(0, 50)}`); }
  }
  return `{ok} ${label}: ${ok} ربات انجام شد${bad.length ? `\n{err} ناموفق (${bad.length}):\n${bad.slice(0, 8).map(lit).join('\n')}` : ''}${rows.length > MAX ? `\n(فقط ${MAX} ربات اول بررسی شد.)` : ''}`;
}

export async function opsCallback(query) {
  const data = String(query.data || '');
  if (!/^(upd|bulk|ipc):/.test(data) || !query.message) return false;
  const uid = String(query.from.id), chat = query.message.chat.id, mid = query.message.message_id;
  const show = (t, m) => editRich(chat, mid, t, m), ack = (text, alert = false) => api.answerCallbackQuery({ callback_query_id: query.id, ...(text ? { text, show_alert: alert } : {}) });
  if (!isOwner(uid)) { await ack('فقط مالک کارخانه.', true); return true; }
  const back = [b('{back} پنل مالک', 'ow:menu')];
  try {
    if (data === 'upd:ask') {
      const run = (await allBots()).filter(x => x.status === 'running').length;
      await show(`🔄 به‌روزرسانی همه\n${LINE}\nکد ربات‌ها با هر دیپلوی روی Cloudflare عوض می‌شود. این دکمه ${run} ربات روشن را یکی‌یکی «راه‌اندازی دوباره» می‌کند تا نسخهٔ تازه و تنظیمات جدید را بگیرند.\n\nشروع شود؟`, kb([[b('✅ شروع', 'upd:go', 'success')], [b('{back} انصراف', 'ow:menu', 'danger')]]));
    } else if (data === 'upd:go' || data === 'bulk:start' || data === 'bulk:err') {
      if (Date.now() / 1000 - lastRun < GAP) { await ack('عملیات قبلی تازه انجام شد؛ یک دقیقه بعد دوباره امتحان کن.', true); return true; }
      lastRun = Date.now() / 1000;
      const bots = await allBots();
      const rows = data === 'upd:go' ? bots.filter(x => x.status === 'running') : data === 'bulk:start' ? bots.filter(x => x.status === 'stopped') : bots.filter(x => x.status === 'error' || x.status === 'failed');
      const label = data === 'upd:go' ? 'به‌روزرسانی' : data === 'bulk:start' ? 'روشن شدن' : 'ری‌استارت';
      await ack('⏳ شروع شد…');
      const text = rows.length ? await runBulk(rows, label) : '{ok} رباتی برای این کار نبود.';
      await audit(uid, 'ops.' + data.replace(':', '.'), { n: rows.length });
      await show(`${text}`, kb([back])); return true;
    } else if (data === 'ipc:menu' || data === 'ipc:auto' || data === 'ipc:set') {
      await show(`🌐 تشخیص IP\n${LINE}\nتأیید IP/دستگاه برای ربات‌های استارز‌گیر از طریق مینی‌اپ و میزبان انجام می‌شود:\n<code>${HOST_URL}/ipcheck</code>\n\nفقط هش (IP+کلید) نگه داشته می‌شود. آدرس دستی لازم نیست؛ در ربات استارز‌گیر «شرایط ورود ← تأیید IP/دستگاه» را روشن کن.`, kb([back]));
    }
  } catch (e) { await ack(String(e?.message || e).slice(0, 150), true); return true; }
  await ack(); return true;
}
