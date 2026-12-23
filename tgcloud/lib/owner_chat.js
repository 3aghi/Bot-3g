// پنل مالک در چت ربات مادر: دسترسی، حالت عمومی، مسدودی‌ها، ممیزی، آمار و پشتیبان (معادل access:/audit/stats/bk: پایتون).
import { api, db } from 'sdk';
import { eq, desc } from 'sdk/db';
import { accessGrants, bannedUsers, factorySettings, auditLog, factoryUsers, childBots, factoryJobs } from '../schema.js';
import { b, editRich, sendRich, lit } from './emoji.js';
import { isOwner, FACTORY_OWNER_ID } from './access.js';
import { backupAll, backupStatus } from './child_backup.js';
import { sendMotherBackup } from './daily_backup.js';
import * as F from './factory.js';
import { findBotKind } from './catalog.js';
import { finCallback, finMessage } from './owner_fin.js';
import { gjCallback, gjMessage } from './owner_gj.js';
import { gateCallback, gateMessage } from './owner_gate.js';
import { opsCallback, opsPanelRows } from './owner_ops.js';

const LINE = '━━━━━━━━━━━━━━━━';
const kb = rows => ({ inline_keyboard: rows });
const now = () => Math.floor(Date.now() / 1000);
const back = (to = 'ow:menu') => [b('{back} بازگشت', to)];
const fmt = t => new Date(t * 1000).toLocaleString('fa-IR', { dateStyle: 'short', timeStyle: 'short' });
const setting = async k => (await db.select().from(factorySettings).where(eq(factorySettings.key, k)).limit(1).all())[0]?.value;
const put = (k, v) => db.insert(factorySettings).values({ key: k, value: v, updatedAt: now() }).onConflictDoUpdate({ target: factorySettings.key, set: { value: v, updatedAt: now() } }).run();
const log = (actor, action, target) => db.insert(auditLog).values({ actorTelegramId: String(actor), action, target: String(target ?? ''), detailJson: '{}', createdAt: now() }).run();

export async function ownerMenu() {
  const [bots, jobs, users] = await Promise.all([db.select().from(childBots).limit(2000).all(), db.select().from(factoryJobs).limit(500).all(), db.select().from(factoryUsers).limit(5000).all()]);
  const pub = (await setting('public_mode')) === '1';
  return [`{hammer} پنل مالک کارخانه\n${LINE}\n{users} کاربران: ${users.length}\n{bot} ربات‌ها: ${bots.length} (روشن: ${bots.filter(x => x.status === 'running').length})\n{chart} درخواست‌های ساخت: ${jobs.length}\n{link} حالت عمومی: ${pub ? 'روشن' : 'خاموش'}\n\nبرداشت‌ها و قیمت‌ها در مینی‌اپ (تب مدیریت).`, kb([
    [b('{user} دسترسی‌ها', 'ow:acc'), b('{err} مسدودی‌ها', 'ow:bans')],
    [b(pub ? '{moon} خاموش‌کردن حالت عمومی' : '{ok} روشن‌کردن حالت عمومی', 'ow:pub', pub ? 'danger' : 'success')],
    [b('{chart} آمار', 'ow:stats'), b('{eyes} ممیزی', 'ow:audit')],
    [b('{coin} مدیریت مالی', 'mk:menu', 'success'), b('{coin} پشتیبان‌گیری', 'ow:bk')],
    [b('🔐 قفل ورود', 'gt:menu', 'success'), b('📣 جوین اجباری همگانی', 'gj:menu')],
    [b('🛡 تقلب و تنبیه کاربر', 'fd:ask', 'danger'), b('🔍 تست شارژ گرام', 'td:run')],
    [b('🧩 سلف ربات کارخانه', 'sb:own')],
    ...opsPanelRows(),
    [b('{fire} پنل اصلی', 'home')]])];
}
async function accessView() {
  const rows = await db.select().from(accessGrants).limit(30).all();
  const list = rows.map(r => [b(`❌ ${r.telegramId}`, `ow:accdel:${r.telegramId}`)]);
  return [`{user} دسترسی‌های ویژه\n${LINE}\n${rows.length ? 'برای حذف دسترسی، روی آیدی بزن.' : 'کسی دسترسی ویژه ندارد.'}\n(در حالت خصوصی فقط مالک و این افراد می‌توانند ربات بسازند.)`, kb([[b('{plus} افزودن با آیدی عددی', 'ow:accadd', 'success')], ...list, back()])];
}
async function bansView() {
  const rows = await db.select().from(bannedUsers).limit(30).all();
  const list = rows.map(r => [b(`♻️ رفع مسدودی ${r.telegramId}`, `ow:unban:${r.telegramId}`)]);
  return [`{err} مسدودی‌ها\n${LINE}\n${rows.length ? '' : 'کسی مسدود نیست.'}`, kb([[b('{plus} مسدود کردن با آیدی عددی', 'ow:banadd', 'danger')], ...list, back()])];
}
async function auditView() {
  const rows = await db.select().from(auditLog).orderBy(desc(auditLog.id)).limit(15).all();
  return [`{eyes} آخرین رویدادها\n${LINE}\n${rows.map(r => `• ${fmt(r.createdAt)} — ${lit(r.action)} ${lit(r.target || '')} (${lit(r.actorTelegramId)})`).join('\n') || 'رویدادی ثبت نشده.'}`, kb([back()])];
}
async function statsView() {
  const bots = await db.select().from(childBots).limit(2000).all(), by = {};
  for (const x of bots) by[x.kind] = (by[x.kind] || 0) + 1;
  const users = (await db.select().from(factoryUsers).limit(5000).all()).length;
  return [`{chart} آمار کارخانه\n${LINE}\n{users} کاربران: ${users}\n{bot} ربات‌ها: ${bots.length}\n\n${Object.entries(by).map(([k, n]) => `• ${findBotKind(k)?.name || k}: ${n}`).join('\n') || 'رباتی نیست.'}`, kb([back()])];
}

const isOwnerData = d => /^ow:/.test(d);
export async function onOwnerCallback(query) {
  if (await finCallback(query)) return true;
  if (await gateCallback(query)) return true;
  if (await gjCallback(query)) return true;
  if (await opsCallback(query)) return true;
  const data = String(query.data || '');
  if (!isOwnerData(data) || !query.message) return false;
  const uid = String(query.from.id), chat = query.message.chat.id, mid = query.message.message_id;
  const show = (text, markup) => editRich(chat, mid, text, markup);
  if (!isOwner(uid)) { await api.answerCallbackQuery({ callback_query_id: query.id, text: 'فقط مالک کارخانه.', show_alert: true }); return true; }
  const [, act, arg] = data.split(':'); let toast = '';
  if (act === 'menu') await show(...(await ownerMenu()));
  else if (act === 'acc') await show(...(await accessView()));
  else if (act === 'accdel') { await db.delete(accessGrants).where(eq(accessGrants.telegramId, arg)).run(); await log(uid, 'access.revoke', arg); await show(...(await accessView())); }
  else if (act === 'accadd' || act === 'banadd') { await F.setState(uid, act, {}, 600); await show(`{plus} آیدی عددی کاربر را بفرست (فقط عدد).\nبرای انصراف /cancel`, kb([back(act === 'accadd' ? 'ow:acc' : 'ow:bans')])); }
  else if (act === 'bans') await show(...(await bansView()));
  else if (act === 'unban') { await db.delete(bannedUsers).where(eq(bannedUsers.telegramId, arg)).run(); await log(uid, 'user.unban', arg); await show(...(await bansView())); }
  else if (act === 'pub') { const on = (await setting('public_mode')) === '1'; await put('public_mode', on ? '0' : '1'); await log(uid, 'factory.public_mode', on ? '0' : '1'); await show(...(await ownerMenu())); }
  else if (act === 'audit') await show(...(await auditView()));
  else if (act === 'stats') await show(...(await statsView()));
  else if (act === 'bk') {
    const bots = (await db.select().from(childBots).limit(500).all()).filter(x => x.deploymentRef);
    const res = bots.length ? await backupAll(bots.map(x => x.deploymentRef)) : [], st = await backupStatus();
    const lines = res.map(r => (r.ok ? `{ok} ${r.bot_id}: ${r.rows} ردیف` : `{err} ${r.bot_id}: ${lit(r.error)}`));
    await show(`{coin} پشتیبان‌گیری در دیتابیس تلگرام\n${LINE}\n${lines.join('\n') || 'ربات فرزندی نیست.'}\n\nنسخه‌های ذخیره‌شده: ${st.length}\n\n🗄 هر روز ساعت ۰۰:۰۰ (تهران) فایل پشتیبان مادر و فرزندها خودکار به پیوی تو می‌آید (با اولین فعالیت ربات بعد از نیمه‌شب).`, kb([[b('📤 ارسال فایل پشتیبان به پیوی', 'ow:bknow', 'success')], back()]));
  } else if (act === 'bknow') {
    await api.answerCallbackQuery({ callback_query_id: query.id, text: 'در حال ساخت فایل… چند لحظه' });
    try { const d = await sendMotherBackup(Number(uid), '(دستی)'); await sendRich(chat, `{ok} ${d.tables} جدول · ${d.rows} ردیف به پیوی فرستاده شد.`); }
    catch (e) { await sendRich(chat, `{err} ${lit(String(e?.message || e).slice(0, 160))}`); }
    return true;
  } else toast = 'نامعتبر';
  await api.answerCallbackQuery({ callback_query_id: query.id, ...(toast ? { text: toast } : {}) });
  return true;
}

/** پیام متنی در حالت افزودن دسترسی/مسدودی. */
export async function onOwnerMessage(message) {
  if (await finMessage(message)) return true;
  if (await gateMessage(message)) return true;
  if (await gjMessage(message)) return true;
  const uid = String(message.from.id);
  if (!isOwner(uid)) return false;
  const st = await F.getState(uid);
  if (st?.state !== 'accadd' && st?.state !== 'banadd') return false;
  const text = String(message.text || '').trim(), chat = message.chat.id;
  if (!/^\d{5,20}$/.test(text) || text === FACTORY_OWNER_ID) { await sendRich(chat, '{warn} آیدی عددی معتبر بفرست (فقط عدد).'); return true; }
  if (st.state === 'accadd') {
    await db.insert(accessGrants).values({ telegramId: text, grantedBy: uid, createdAt: now() }).onConflictDoUpdate({ target: accessGrants.telegramId, set: { grantedBy: uid, createdAt: now() } }).run();
    await log(uid, 'access.grant', text);
    await F.clearState(uid); await sendRich(chat, ...(await accessView()));
  } else {
    await db.insert(bannedUsers).values({ telegramId: text, reason: '', bannedBy: uid, createdAt: now() }).onConflictDoUpdate({ target: bannedUsers.telegramId, set: { bannedBy: uid, createdAt: now() } }).run();
    await log(uid, 'user.ban', text);
    await F.clearState(uid); await sendRich(chat, ...(await bansView()));
  }
  return true;
}
