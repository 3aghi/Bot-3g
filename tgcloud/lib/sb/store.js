// ذخیره‌گاه‌های سبک سلف کارخانه: یادآورها، مغز دوم، یادداشت هر مخاطب، صندوق پیام‌ها (دسته‌بندی/پیگیری). فقط به kit وابسته است.
import { ownerId, all, get, run, now, getS, putS } from './kit.js';

const isOwn = uid => Number(uid) === ownerId();
export const S = (uid, k, d = '') => getS(`${k}.${uid}`, d);
export const setS = (uid, k, v) => putS(`${k}.${uid}`, String(v));
export const flagOn = async (uid, k, d = '0') => (await S(uid, k, d)) === '1';
// ───── تنظیمات «ابزارهای بیشتر» (جدول sb_plus) ─────
export const getP = async uid => (await get('SELECT * FROM sb_plus WHERE uid=:u', { u: uid })) || { uid, anti: 0, welcome_on: 0, welcome: '', sched_on: 0, sched_from: 22, sched_to: 8, sched_text: '', alerts: '[]' };
export async function setP(uid, col, v) { // col فقط از ثابت‌های همین فایل
  await run('INSERT OR IGNORE INTO sb_plus(uid) VALUES(:u)', { u: uid });
  await run(`UPDATE sb_plus SET ${col}=:v WHERE uid=:u`, { v, u: uid });
}
export const alertsOf = p => { try { const a = JSON.parse(p.alerts || '[]'); return Array.isArray(a) ? a.map(String) : []; } catch { return []; } };
const FA = '۰۱۲۳۴۵۶۷۸۹';
const en = s => String(s ?? '').replace(/[۰-۹]/g, d => FA.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));

// ───── زمان‌یابی عبارت‌های فارسی: «فردا ساعت ۱۰»، «۲ ساعت دیگه»، «امشب»، «بعداً» ─────
const TZ = 12600e3;
export function parseWhen(text, nowMs = Date.now()) {
  const t = en(text), tz = nowMs + TZ;
  let m = /(\d{1,3})\s*(دقیقه|ساعت|روز)\s*(دیگه|دیگر|بعد)/.exec(t);
  if (m) return Math.floor((nowMs + Number(m[1]) * (m[2] === 'دقیقه' ? 60e3 : m[2] === 'ساعت' ? 3600e3 : 86400e3)) / 1000);
  const hm = /ساعت\s*(\d{1,2})(?::(\d{2}))?/.exec(t);
  let h = hm ? Number(hm[1]) : null; const mi = hm ? Number(hm[2] || 0) : 0;
  if (h != null && h > 23) return null;
  if (h != null && h < 12 && /(عصر|شب|بعدازظهر|بعد از ظهر|امشب)/.test(t)) h += 12;
  const day = /پس.?فردا/.test(t) ? 2 : /فردا/.test(t) ? 1 : 0;
  if (day || h != null || /(امشب|امروز|صبح|ظهر|عصر|شب)/.test(t)) {
    if (h == null) h = /امشب/.test(t) ? 20 : /صبح/.test(t) ? 9 : /ظهر/.test(t) ? 13 : /عصر/.test(t) ? 17 : /شب/.test(t) ? 21 : 10;
    const d = new Date(tz), start = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    let due = start + day * 86400e3 + h * 3600e3 + mi * 60e3;
    if (due <= tz && !day) due += 86400e3;
    return Math.floor((due - TZ) / 1000);
  }
  if (/(بعداً|بعدا(?!\s*ز))/.test(t)) return Math.floor((nowMs + 3 * 3600e3) / 1000);
  return null;
}
export const whenText = ts => { const d = new Date(ts * 1000 + TZ), p = n => String(n).padStart(2, '0'); return `${d.getUTCFullYear()}/${p(d.getUTCMonth() + 1)}/${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())} (تهران)`; };

// ───── یادآورها ─────
export async function addRem(uid, chat, name, text, due) {
  const n = (await get('SELECT COUNT(*) AS n FROM sb_rem WHERE uid=:u AND done=0', { u: uid })).n;
  if (!isOwn(uid) && n >= 50) return null;
  const r = await all('INSERT INTO sb_rem(uid,chat,name,text,due,done) VALUES(:u,:c,:n,:t,:d,0) RETURNING id', { u: uid, c: chat || 0, n: String(name || '').slice(0, 80), t: String(text).slice(0, 400), d: due });
  return r[0]?.id || 0;
}
export const remsOf = uid => all('SELECT id,name,text,due FROM sb_rem WHERE uid=:u AND done=0 ORDER BY due LIMIT 30', { u: uid });
export const delRem = (uid, id) => run('UPDATE sb_rem SET done=2 WHERE uid=:u AND id=:i', { u: uid, i: id });

// ───── مغز دوم ─────
const stop = new Set(['و', 'در', 'به', 'از', 'که', 'این', 'اون', 'آن', 'را', 'با', 'برای', 'چی', 'چه', 'بود', 'است', 'من', 'تو', 'یه', 'یک', 'the', 'a', 'an', 'is', 'of', 'to', 'and', 'what', 'was']);
export const tok = s => String(s || '').normalize('NFKD').replace(/\p{M}/gu, '').replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length >= 2 && !stop.has(w));
export async function brainAdd(uid, text) {
  const t = String(text || '').trim().slice(0, 2000); if (!t) return 0;
  if (!isOwn(uid) && (await get('SELECT COUNT(*) AS n FROM sb_brain WHERE uid=:u', { u: uid })).n >= 300) return -1;
  const r = await all('INSERT INTO sb_brain(uid,text,ts) VALUES(:u,:t,:n) RETURNING id', { u: uid, t, n: now() });
  return r[0]?.id || 0;
}
export const brainList = (uid, n = 10) => all('SELECT id,text,ts FROM sb_brain WHERE uid=:u ORDER BY id DESC LIMIT :n', { u: uid, n });
export const brainDel = (uid, id) => run('DELETE FROM sb_brain WHERE uid=:u AND id=:i', { u: uid, i: id });
export const brainCount = async uid => (await get('SELECT COUNT(*) AS n FROM sb_brain WHERE uid=:u', { u: uid })).n;
/** جستجوی امتیازی: هر کلمهٔ مشترک ۱ امتیاز، تازه‌تر کمی بهتر. */
export async function brainSearch(uid, query, n = 6) {
  const q = tok(query); if (!q.length) return [];
  const rows = await all('SELECT id,text,ts FROM sb_brain WHERE uid=:u ORDER BY id DESC LIMIT 1500', { u: uid });
  return rows.map((r, i) => { const w = new Set(tok(r.text)), low = r.text.toLowerCase(); let sc = 0; for (const x of q) sc += w.has(x) ? 2 : low.includes(x) ? 1 : 0; return { ...r, sc: sc + (sc ? Math.max(0, 0.5 - i / 3000) : 0) }; })
    .filter(r => r.sc > 0).sort((a, b) => b.sc - a.sc).slice(0, n);
}
/** جستجو در پیام‌های حافظه (sb_mem). */
export async function msgSearch(uid, query, n = 8) {
  const q = tok(query).slice(0, 3); if (!q.length) return [];
  const where = q.map((_, i) => `t LIKE :p${i}`).join(' AND '), p = { u: uid, n }; q.forEach((x, i) => { p['p' + i] = `%${x}%`; });
  let rows = await all(`SELECT chat,o,t,ts FROM sb_mem WHERE uid=:u AND ${where} ORDER BY id DESC LIMIT :n`, p);
  if (!rows.length && q.length > 1) rows = await all('SELECT chat,o,t,ts FROM sb_mem WHERE uid=:u AND t LIKE :p0 ORDER BY id DESC LIMIT :n', { u: uid, n, p0: `%${q[0]}%` });
  return rows;
}

// ───── یادداشت هر مخاطب ─────
export async function cnoteAdd(uid, chat, text) {
  const t = String(text || '').trim().slice(0, 300); if (!t) return false;
  const have = await all('SELECT id,text FROM sb_cnotes WHERE uid=:u AND chat=:c ORDER BY id DESC LIMIT 80', { u: uid, c: chat });
  if (have.some(x => x.text === t)) return true;
  if (!isOwn(uid) && have.length >= 30) await run('DELETE FROM sb_cnotes WHERE id=:i', { i: have.at(-1).id });
  await run('INSERT INTO sb_cnotes(uid,chat,text,ts) VALUES(:u,:c,:t,:n)', { u: uid, c: chat, t, n: now() }); return true;
}
export const cnotesOf = (uid, chat, n = 20) => all('SELECT text,ts FROM sb_cnotes WHERE uid=:u AND chat=:c ORDER BY id DESC LIMIT :n', { u: uid, c: chat, n });
export async function cnoteText(uid, chat) {
  const r = await cnotesOf(uid, chat, 20);
  return r.length ? 'یادداشت‌های مهم دربارهٔ این مخاطب:\n' + r.reverse().map(x => `- ${x.text}`).join('\n') : '';
}

// ───── صندوق: دسته‌بندی و پیگیری ─────
export const CATS = { urgent: '🚨 ضروری', friend: '👥 دوست و آشنا', biz: '💼 مشتری/کاری', spam: '🗑 تبلیغ/اسپم', need: '❓ نیازمند پاسخ', other: '💬 عادی' };
const SPAM = /(تخفیف ویژه|فروش ویژه|کد تخفیف|برنده شد|ثبت.?نام کنید|عضو (کانال|شوید|شو)\b|کلیک کنید|join now|click here|t\.me\/\+|casino|وام فوری|سود تضمین|درآمد دلاری|فالوور)/i;
const URGENT = /(فوری|ضروری|اورژانس|خیلی مهمه|هرچه سریع|زود جواب|urgent|asap|emergency)/i;
const BIZ = /(قیمت|سفارش|فاکتور|پروژه|همکاری|قرارداد|پرداخت|معامله|پیشنهاد|خرید|فروش|invoice|quote|offer|deal|proposal)/i;
export function classify(text, label = '') {
  const t = String(text || '');
  if (SPAM.test(t) || (/https?:\/\//.test(t) && /(کانال|عضو|فرصت|جایزه)/.test(t))) return 'spam';
  if (URGENT.test(t)) return 'urgent';
  if (label === 'friend' || label === 'biz') return label === 'biz' && !BIZ.test(t) && /[?؟]/.test(t) ? 'need' : label;
  if (BIZ.test(t)) return 'biz';
  if (/[?؟]/.test(t) || /(لطفاً|لطفا|میشه|می‌شه|می‌تونی|میتونی|کجایی|هستی\b)/.test(t)) return 'need';
  return 'other';
}
export const looksOffer = t => String(t || '').length >= 50 && /(پیشنهاد|همکاری|خرید|فروش|معامله|قرارداد|پروژه|سفارش|قیمت|offer|deal|proposal|partnership)/i.test(t);
export async function inboxIn(uid, chat, name, text) {
  const k = `${uid}:${chat}`, old = await get('SELECT label FROM sb_inbox WHERE k=:k', { k }), cat = classify(text, old?.label || '');
  const snip = String(text || '').slice(0, 160);
  await run('INSERT INTO sb_inbox(k,uid,chat,name,label,cat,last_in,last_out,snip,un,alerted) VALUES(:k,:u,:c,:nm,\'\',:cat,:t,0,:s,1,0) ON CONFLICT(k) DO UPDATE SET name=:nm,cat=:cat,last_in=:t,snip=:s,un=1,alerted=0', { k, u: uid, c: chat, nm: String(name || '').slice(0, 80), cat, t: now(), s: snip });
  return cat;
}
export const inboxOut = (uid, chat) => run('UPDATE sb_inbox SET last_out=:t,un=0,alerted=0 WHERE k=:k', { t: now(), k: `${uid}:${chat}` });
export async function setLabel(uid, chat, name, label) {
  await run('INSERT INTO sb_inbox(k,uid,chat,name,label,cat,last_in,last_out,snip,un,alerted) VALUES(:k,:u,:c,:nm,:l,:l,0,0,\'\',0,0) ON CONFLICT(k) DO UPDATE SET label=:l,cat=CASE WHEN :l<>\'\' THEN :l ELSE cat END', { k: `${uid}:${chat}`, u: uid, c: chat, nm: String(name || '').slice(0, 80), l: label });
}
