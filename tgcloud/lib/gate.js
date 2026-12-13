// قفل ورود: تگ در نام، جوین کانال، کپچا، تأیید شماره، تأیید دستگاه (یک‌بار برای هر دستگاه).
// اعمال: پیوی ربات مادر، تب‌های مینی‌اپ و (با فرمان به میزبان) ربات‌های فرزند. مالک کارخانه همیشه معاف است.
import { api } from 'sdk';
import { all, get, run, ret, epoch } from './wallet/sql.js';
import { setting, setSetting, setBanned } from './wallet/core.js';
import { FACTORY_OWNER_ID } from './access.js';
import { sendRich, editRich } from './emoji.js';

// تنظیم «قفل ورود» (شرط‌های ورود به ربات/مینی‌اپ/فرزندها). فقط داده و نرمال‌سازی؛ بدون وابستگی به بقیهٔ ماژول‌ها.

export const TABS = { home: 'خانه و کیف پول', build: 'ربات‌سازی', market: 'بازار', fun: 'سرگرمی', earn: 'درآمد' };
export const DEFAULT_CFG = () => ({
  on: false,
  tag: { on: false, text: '' },
  join: { on: false },
  captcha: { on: false },
  phone: { on: false, ir: false },
  device: { on: false, max: 1 },
  scope: { pm: false, child: false, tabs: Object.fromEntries(Object.keys(TABS).map(k => [k, false])) }
});
const bool = v => v === true || v === 1 || v === '1';
export function normalize(raw) {
  const d = DEFAULT_CFG(), r = raw && typeof raw === 'object' ? raw : {};
  d.on = bool(r.on);
  d.tag = { on: bool(r.tag?.on) && !!String(r.tag?.text || '').trim(), text: String(r.tag?.text || '').trim().slice(0, 40) };
  d.join = { on: bool(r.join?.on) };
  d.captcha = { on: bool(r.captcha?.on) };
  d.phone = { on: bool(r.phone?.on), ir: bool(r.phone?.ir) };
  d.device = { on: bool(r.device?.on), max: Math.min(5, Math.max(1, Number(r.device?.max) || 1)) };
  d.scope.pm = bool(r.scope?.pm); d.scope.child = bool(r.scope?.child);
  for (const k of Object.keys(TABS)) d.scope.tabs[k] = bool(r.scope?.tabs?.[k]);
  return d;
}
export async function loadCfg() {
  let raw = {}; try { raw = JSON.parse(await setting('gate_cfg', '{}')); } catch { raw = {}; }
  return normalize(raw);
}
export async function saveCfg(cfg) { const n = normalize(cfg); await setSetting('gate_cfg', JSON.stringify(n)); return n; }
/** آنچه به ربات‌های فرزند (Cloudflare) فرستاده می‌شود. کانال‌ها همان فهرست «جوین اجباری همگانی» است. */
export function childPayload(cfg) {
  if (!cfg.on || !cfg.scope.child) return null;
  const p = { tag: cfg.tag.on ? cfg.tag.text : '', cap: cfg.captcha.on, ph: cfg.phone.on, phir: cfg.phone.ir, jn: cfg.join.on };
  return p.tag || p.cap || p.ph || p.jn ? p : null;
}
export const hasCond = cfg => cfg.tag.on || cfg.join.on || cfg.captcha.on || cfg.phone.on || cfg.device.on;
export const anyActive = cfg => cfg.on && hasCond(cfg);

/** فهرست کانال‌های «جوین اجباری همگانی» (همان factory_settings.global_join)؛ با SQL خام تا بدون ORM هم کار کند. */
export async function loadChannels() {
  let d = {}; try { d = JSON.parse((await get("SELECT value FROM factory_settings WHERE key='global_join'"))?.value || '{}'); } catch { d = {}; }
  return { on: !!d.on, ch: Array.isArray(d.ch) ? d.ch.slice(0, 3) : [], ad: d.ad && d.ad.text ? d.ad : null };
}

const isOwnerId = id => String(id) === String(FACTORY_OWNER_ID);
let ready = false;
async function ensure() {
  if (ready) return;
  await run('CREATE TABLE IF NOT EXISTS mk_gate(uid INTEGER PRIMARY KEY, cap INTEGER NOT NULL DEFAULT 0, phone TEXT NOT NULL DEFAULT \'\', ts INTEGER NOT NULL DEFAULT 0)');
  await run('CREATE TABLE IF NOT EXISTS mk_gate_dev(dev TEXT NOT NULL, uid INTEGER NOT NULL, ts INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(dev,uid))');
  ready = true;
}
const nameOf = u => `${u?.first_name || ''} ${u?.last_name || ''}`.trim();
const cleanDev = d => (/^[A-Za-z0-9_-]{8,64}$/.test(String(d || '')) ? String(d) : '');

// ───── عضویت کانال‌ها (کش ۴۵ ثانیه؛ اگر ربات نتواند بررسی کند، کاربر گیر نمی‌افتد) ─────
const joinCache = new Map();
export const joinErrors = {};
async function joinState(uid, force) {
  const gj = await loadChannels(), out = [];
  for (const ch of gj.ch) {
    const key = `${uid}:${ch.chat_id}`, hit = joinCache.get(key), t = Date.now();
    let joined;
    if (hit && !force && t - hit.at < (hit.v ? 45000 : 5000)) joined = hit.v;
    else {
      try {
        const m = await api.getChatMember({ chat_id: ch.chat_id, user_id: Number(uid) });
        const st = typeof m.status === 'object' ? (m.status.value || '') : m.status;
        joined = ['creator', 'administrator', 'member'].includes(st) || (st === 'restricted' && !!m.is_member); delete joinErrors[ch.chat_id];
      } catch (e) { joined = true; joinErrors[ch.chat_id] = String(e?.description || e?.message || e).slice(0, 80); }
      if (joinCache.size > 4000) joinCache.clear(); joinCache.set(key, { at: t, v: joined });
    }
    out.push({ title: ch.title || 'کانال', url: ch.url, joined });
  }
  return out;
}

// ───── ارزیابی شرط‌ها ─────
/** فهرست شرط‌های برآورده‌نشده. user = { id, first_name, last_name }؛ dev = شناسهٔ دستگاه (فقط مینی‌اپ). */
export async function needFor(cfg, user, { dev = '', force = false, where = 'pm' } = {}) {
  await ensure();
  const uid = Number(user.id), need = [], row = (await get('SELECT cap,phone FROM mk_gate WHERE uid=:u', { u: uid })) || { cap: 0, phone: '' };
  if (cfg.tag.on) { const ok = nameOf(user).toLowerCase().includes(cfg.tag.text.toLowerCase()); if (!ok) need.push({ k: 'tag', text: cfg.tag.text }); }
  if (cfg.join.on) { const js = await joinState(uid, force); if (js.some(c => !c.joined)) need.push({ k: 'join', channels: js }); }
  if (cfg.captcha.on && !row.cap) need.push({ k: 'captcha' });
  if (cfg.phone.on) { const p = String(row.phone || ''); if (!p || (cfg.phone.ir && !p.startsWith('98'))) need.push({ k: 'phone', ir: cfg.phone.ir }); }
  if (cfg.device.on && where === 'app') {
    const d = cleanDev(dev), ok = d ? !!(await get('SELECT 1 AS x FROM mk_gate_dev WHERE dev=:d AND uid=:u', { d, u: uid })) : !!(await get('SELECT 1 AS x FROM mk_gate_dev WHERE uid=:u', { u: uid }));
    if (!ok) need.push({ k: 'device' });
  }
  return need;
}
/** scope: 'pm' | 'child' | نام تب. خروجی: [] یعنی آزاد. */
export async function scopeNeed(scope, user, opts = {}) {
  if (isOwnerId(user?.id)) return [];
  const cfg = await loadCfg();
  if (!anyActive(cfg)) return [];
  if (scope === 'pm' ? !cfg.scope.pm : !cfg.scope.tabs[scope]) return [];
  return needFor(cfg, user, { ...opts, where: scope === 'pm' ? 'pm' : 'app' });
}

// ───── کپچا (سؤال ریاضی ساده با ۴ گزینه) ─────
const rnd = n => { const b = new Uint32Array(1); globalThis.crypto.getRandomValues(b); return b[0] % n; };
export async function newCaptcha(uid) {
  const a = 2 + rnd(8), b = 2 + rnd(8), op = rnd(2) ? '+' : '×', ans = op === '+' ? a + b : a * b;
  const opts = new Set([ans]); while (opts.size < 4) opts.add(Math.max(1, ans + rnd(9) - 4));
  const list = [...opts].sort(() => rnd(2) - 0.5);
  await setSetting(`gcap:${uid}`, `${ans}:${epoch() + 300}`);
  return { q: `${a} ${op} ${b} = ?`, opts: list };
}
export async function checkCaptcha(uid, a) {
  const [ans, exp] = String(await setting(`gcap:${uid}`, '')).split(':');
  await setSetting(`gcap:${uid}`, '');
  return !!ans && Number(exp) >= epoch() && Number(a) === Number(ans);
}
/** پاسخ درست ← کپچا تأیید می‌شود (+ اتصال دستگاه با سقف تعداد حساب). خروجی: { ok, error } */
export async function passCaptcha(user, a, dev = '') {
  await ensure();
  const uid = Number(user.id);
  if (!await checkCaptcha(uid, a)) return { ok: false, error: 'جواب درست نبود؛ سؤال تازه آمد.' };
  const cfg = await loadCfg(), d = cleanDev(dev);
  if (cfg.device.on && d) {
    const has = await get('SELECT 1 AS x FROM mk_gate_dev WHERE dev=:d AND uid=:u', { d, u: uid });
    if (!has) {
      const n = (await get('SELECT COUNT(*) AS n FROM mk_gate_dev WHERE dev=:d', { d })).n;
      if (n >= cfg.device.max) return { ok: false, error: `این دستگاه قبلاً برای ${n} حساب تأیید شده (سقف ${cfg.device.max}).`, device: true };
      await run('INSERT INTO mk_gate_dev(dev,uid,ts) VALUES(:d,:u,:t)', { d, u: uid, t: epoch() });
    }
  }
  await run('INSERT INTO mk_gate(uid,cap,ts) VALUES(:u,1,:t) ON CONFLICT(uid) DO UPDATE SET cap=1,ts=:t', { u: uid, t: epoch() });
  return { ok: true };
}
/** شمارهٔ تأییدشدهٔ کاربر (رشتهٔ خالی = ندارد). */
export async function phoneOf(uid) { await ensure(); return String((await get('SELECT phone FROM mk_gate WHERE uid=:u', { u: Number(uid) }))?.phone || ''); }
/** شمارهٔ تأییدشده (فقط وقتی contact.user_id همان فرستنده باشد). */
export async function setPhone(uid, phone) {
  await ensure();
  const p = String(phone || '').replace(/\D/g, '').slice(0, 16);
  if (p.length < 7) return false;
  await run('INSERT INTO mk_gate(uid,phone,ts) VALUES(:u,:p,:t) ON CONFLICT(uid) DO UPDATE SET phone=:p,ts=:t', { u: Number(uid), p, t: epoch() });
  return true;
}

// ───── پیوی ربات مادر ─────
const LABEL = { tag: 'تگ در نام', join: 'عضویت کانال', captcha: 'کپچا', phone: 'تأیید شماره', device: 'تأیید دستگاه' };
function cardText(need) {
  return ['🔐 <b>برای ادامه این شرط‌ها را کامل کن</b>', '━━━━━━━━━━━━━━━━',
    ...need.map(n => n.k === 'tag' ? `🏷 «${n.text}» را به نام اکانتت اضافه کن (نام یا فامیل).`
      : n.k === 'join' ? `📢 عضو کانال‌ها شو: ${n.channels.filter(c => !c.joined).map(c => c.title).join('، ')}`
      : n.k === 'captcha' ? '🤖 سؤال زیر را جواب بده.'
      : n.k === 'phone' ? `📱 شمارهٔ خودت را با دکمهٔ «ارسال شماره» بفرست${n.ir ? ' (شمارهٔ ایران)' : ''}.`
      : '📟 این دستگاه را (داخل مینی‌اپ) تأیید کن.')].join('\n');
}
async function cardKb(uid, need) {
  const rows = [];
  for (const n of need) {
    if (n.k === 'join') for (const c of n.channels.filter(x => !x.joined)) if (c.url) rows.push([{ text: `📢 ${String(c.title).slice(0, 24)}`, url: c.url, style: 'primary' }]);
    if (n.k === 'captcha') { const c = await newCaptcha(uid); rows.push([{ text: `🧮 ${c.q}`, callback_data: 'gu:n' }], c.opts.map(o => ({ text: String(o), callback_data: `gu:a:${o}`, style: 'primary' }))); }
  }
  rows.push([{ text: '🔄 بررسی دوباره', callback_data: 'gu:r', style: 'success' }]);
  return { inline_keyboard: rows };
}
async function showCard(chatId, uid, need, edit) {
  const text = cardText(need), kb = await cardKb(uid, need);
  if (edit) { try { await editRich(edit.chat, edit.mid, text, kb); return; } catch { /* پیام عوض نشده/قدیمی */ } }
  await sendRich(chatId, text, kb);
  if (need.some(n => n.k === 'phone')) await api.sendMessage({ chat_id: chatId, text: '📱 برای تأیید شماره روی دکمهٔ پایین بزن:', reply_markup: { keyboard: [[{ text: '📱 ارسال شماره', request_contact: true }]], resize_keyboard: true, one_time_keyboard: true } });
}
const ok = chatId => api.sendMessage({ chat_id: chatId, text: '✅ همه‌چیز تأیید شد. حالا /start بزن.', reply_markup: { remove_keyboard: true } });

/** از handler پیام؛ true یعنی پیام همین‌جا مصرف شد (گیت بسته یا شمارهٔ دریافتی). */
export async function gatePm(message) {
  const from = message.from, chatId = message.chat.id;
  if (isOwnerId(from.id) || message.successful_payment) return false;
  const cfg = await loadCfg();
  if (message.contact && cfg.on && cfg.phone.on) {
    if (Number(message.contact.user_id) !== Number(from.id)) { await api.sendMessage({ chat_id: chatId, text: '❗️ فقط شمارهٔ خودت را بفرست (دکمهٔ «ارسال شماره»).' }); return true; }
    await setPhone(from.id, message.contact.phone_number);
    const need = await scopeNeed('pm', from, { force: true });
    if (!need.length) await ok(chatId); else await showCard(chatId, from.id, need);
    return true;
  }
  if (!cfg.scope.pm) return false;
  const need = await scopeNeed('pm', from);
  if (!need.length) return false;
  await showCard(chatId, from.id, need);
  return true;
}
/** از handler callback؛ true یعنی مصرف شد. */
export async function gateCallback(query) {
  const data = String(query.data || ''), from = query.from, m = query.message;
  if (!from || !m?.chat?.id) return false;
  const answer = (text, alert) => api.answerCallbackQuery({ callback_query_id: query.id, ...(text ? { text, show_alert: !!alert } : {}) });
  if (data.startsWith('gu:')) {
    if (data === 'gu:n') { await answer(); return true; }
    let msg = '';
    if (data.startsWith('gu:a:')) { const r = await passCaptcha(from, data.slice(5)); if (!r.ok) msg = r.error; }
    const need = await scopeNeed('pm', from, { force: true });
    await answer(msg, !!msg);
    if (!need.length) { try { await editRich(m.chat.id, m.message_id, '✅ همه‌چیز تأیید شد. حالا /start بزن.'); } catch { /* */ } }
    else await showCard(m.chat.id, from.id, need, { chat: m.chat.id, mid: m.message_id });
    return true;
  }
  if (m.chat.type !== 'private' || query._o || isOwnerId(from.id)) return false;
  const need = await scopeNeed('pm', from);
  if (!need.length) return false;
  await answer('اول شرط‌های ورود را کامل کن.', true);
  await showCard(m.chat.id, from.id, need);
  return true;
}

// ───── مینی‌اپ ─────
/** وضعیت همهٔ تب‌ها برای رابط (یک درخواست). */
export async function miniStatus(user, { dev = '', force = false } = {}) {
  const cfg = await loadCfg(), tabs = {};
  if (!anyActive(cfg) || isOwnerId(user.id)) return { on: false, tabs, need: [], labels: LABEL, tabNames: TABS };
  const need = await needFor(cfg, user, { dev, force, where: 'app' });
  for (const k of Object.keys(TABS)) tabs[k] = { on: cfg.scope.tabs[k], ok: !cfg.scope.tabs[k] || !need.length };
  return { on: true, tabs, need: need.map(n => (n.k === 'join' ? { k: 'join', channels: n.channels } : n)), labels: LABEL, tabNames: TABS, deviceMax: cfg.device.max };
}

// ───── محدودیت کاربران متقلب، گزارش تقلب، تیکت پشتیبانی ─────
let rReady = false;
async function rEnsure() {
  if (rReady) return;
  await run('CREATE TABLE IF NOT EXISTS mk_restrict(uid INTEGER PRIMARY KEY, earn INTEGER NOT NULL DEFAULT 0, chk INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT \'\', ts INTEGER NOT NULL DEFAULT 0)');
  await run('CREATE TABLE IF NOT EXISTS mk_restrict_dev(dev TEXT PRIMARY KEY, uid INTEGER NOT NULL, ts INTEGER NOT NULL DEFAULT 0)');
  await run('CREATE TABLE IF NOT EXISTS mk_fraud(id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER NOT NULL, other INTEGER NOT NULL DEFAULT 0, kind TEXT NOT NULL, ref INTEGER NOT NULL DEFAULT 0, ts INTEGER NOT NULL DEFAULT 0)');
  await run('CREATE TABLE IF NOT EXISTS mk_tickets(id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER NOT NULL, text TEXT NOT NULL, status TEXT NOT NULL DEFAULT \'open\', reply TEXT NOT NULL DEFAULT \'\', ts INTEGER NOT NULL DEFAULT 0)');
  await run('CREATE TABLE IF NOT EXISTS mk_check_dev(check_id INTEGER NOT NULL, dev TEXT NOT NULL, user_id INTEGER NOT NULL, PRIMARY KEY(check_id,dev))');
  rReady = true;
}
export const RESTRICT_MSG = 'دسترسی شما محدود شده است. برای رفع محدودیت از بخش «پیام به مدیر» در مینی‌اپ پیام بده.';
export async function restrictOf(uid) { await rEnsure(); const r = await get('SELECT earn,chk,note FROM mk_restrict WHERE uid=:u', { u: Number(uid) }); return { earn: !!r?.earn, chk: !!r?.chk, note: r?.note || '' }; }
export async function setRestrict(uid, patch) {
  await rEnsure(); uid = Number(uid); const cur = await restrictOf(uid);
  const n = { earn: patch.earn ?? cur.earn, chk: patch.chk ?? cur.chk, note: patch.note ?? cur.note };
  await run('INSERT INTO mk_restrict(uid,earn,chk,note,ts) VALUES(:u,:e,:c,:n,:t) ON CONFLICT(uid) DO UPDATE SET earn=:e,chk=:c,note=:n,ts=:t', { u: uid, e: n.earn ? 1 : 0, c: n.chk ? 1 : 0, n: String(n.note).slice(0, 200), t: epoch() });
}
export async function devBlocked(dev) { await rEnsure(); const d = cleanDev(dev); return !!d && !!(await get('SELECT 1 AS x FROM mk_restrict_dev WHERE dev=:d', { d })); }
export async function devsOf(uid) {
  await rEnsure(); uid = Number(uid);
  const a = await all('SELECT dev FROM mk_check_dev WHERE user_id=:u UNION SELECT dev FROM mk_gate_dev WHERE uid=:u', { u: uid });
  return a.map(r => r.dev);
}
/** حساب‌های هم‌دستگاه (از روی شناسهٔ دستگاه‌های ثبت‌شده)، تا دو سطح، حداکثر ۶۰ حساب. */
export async function linkedAccounts(uid) {
  await rEnsure(); const seen = new Set([Number(uid)]); let front = [Number(uid)];
  for (let d = 0; d < 2 && front.length && seen.size < 60; d++) {
    const next = [];
    for (const u of front) for (const dev of await devsOf(u)) {
      const o = await all('SELECT user_id AS u FROM mk_check_dev WHERE dev=:d UNION SELECT uid AS u FROM mk_gate_dev WHERE dev=:d', { d: dev });
      for (const r of o) { const x = Number(r.u); if (!seen.has(x) && seen.size < 60) { seen.add(x); next.push(x); } }
    }
    front = next;
  }
  seen.delete(Number(uid)); return [...seen];
}
/** فقط ممنوعیت چک: برای خود کاربر و همهٔ دستگاه‌هایش (حتی با اکانت یا سرور/IP دیگر روی همان دستگاه). */
export async function blockChecks(uid, note = '') {
  await setRestrict(uid, { chk: true, note });
  for (const dev of await devsOf(uid)) await run('INSERT INTO mk_restrict_dev(dev,uid,ts) VALUES(:d,:u,:t) ON CONFLICT(dev) DO UPDATE SET uid=:u,ts=:t', { d: dev, u: Number(uid), t: epoch() });
}
/** مسدودی کامل کاربر و همهٔ اکانت‌های هم‌دستگاه؛ بانِ کیف پول = دارایی‌ها هم قفل می‌شوند (برداشت/انتقال/خرج ممکن نیست). */
export async function banCluster(uid, note = '') {
  const all2 = [Number(uid), ...(await linkedAccounts(uid))];
  for (const u of all2) { await setBanned(u, true); await blockChecks(u, note); await setRestrict(u, { earn: true }); }
  return all2;
}
/** رفع همهٔ محدودیت‌های یک کاربر (فقط خودش؛ دستگاه‌هایی که برای او بسته شده‌اند هم باز می‌شوند). */
export async function freeUser(uid) {
  await rEnsure(); uid = Number(uid);
  await setBanned(uid, false); await run('DELETE FROM mk_restrict WHERE uid=:u', { u: uid }); await run('DELETE FROM mk_restrict_dev WHERE uid=:u', { u: uid });
}
/** ثبت و اعلام شک به تقلب به مالک (تکراری برای همان کاربر/نوع/چک ارسال نمی‌شود). */
export async function reportFraud(uid, other, kind, ref = 0) {
  try {
    await rEnsure();
    if (await get('SELECT 1 AS x FROM mk_fraud WHERE uid=:u AND kind=:k AND ref=:r', { u: Number(uid), k: kind, r: Number(ref) })) return;
    await run('INSERT INTO mk_fraud(uid,other,kind,ref,ts) VALUES(:u,:o,:k,:r,:t)', { u: Number(uid), o: Number(other) || 0, k: kind, r: Number(ref), t: epoch() });
    const what = kind === 'dev' ? 'همان دستگاه' : 'همان شبکه (IP)';
    await api.sendMessage({ chat_id: Number(FACTORY_OWNER_ID), parse_mode: 'HTML', text: `⚠️ <b>شک به تقلب</b>\nکاربر <code>${Number(uid)}</code> برای چک #${Number(ref)} با ${what}${other ? ` که قبلاً با کاربر <code>${Number(other)}</code> استفاده شده` : ' با حساب دیگری'} تلاش کرد.`,
      reply_markup: { inline_keyboard: [[{ text: '🛡 پنل کاربر', callback_data: `fd:u:${Number(uid)}`, style: 'danger' }, ...(other ? [{ text: '🛡 حساب قبلی', callback_data: `fd:u:${Number(other)}` }] : [])]] } });
  } catch { /* گزارش اختیاری است */ }
}
export async function ticketAdd(uid, text) {
  await rEnsure(); uid = Number(uid);
  const n = (await get("SELECT COUNT(*) AS n FROM mk_tickets WHERE uid=:u AND status='open'", { u: uid })).n;
  if (n >= 3) throw new Error('سه پیام باز داری؛ تا پاسخ مدیر صبر کن.');
  const t = String(text || '').trim().slice(0, 1000); if (t.length < 5) throw new Error('پیام را کامل‌تر بنویس.');
  const [r] = await ret("INSERT INTO mk_tickets(uid,text,ts) VALUES(:u,:t,:ts) RETURNING id", { u: uid, t, ts: epoch() });
  return { id: Number(r.id), text: t };
}
export const ticketGet = async id => { await rEnsure(); return await get('SELECT * FROM mk_tickets WHERE id=:i', { i: Number(id) || 0 }); };
export async function ticketClose(id, reply = '') { await rEnsure(); await run("UPDATE mk_tickets SET status='closed', reply=:r WHERE id=:i", { i: Number(id), r: String(reply).slice(0, 1000) }); }
