// هستهٔ ربات چت ناشناس (پورت core.py): تنظیمات، کاربر، کیف ♥️، جوین اجباری، ابزار نمایش.
import { all, get, run, now, esc, btn, kb, send, edit, answer, tg, getS, putS, kvGet, kvSet, kvDel, botUsername, randomChars, ownerId } from './kit.js';
export { all, get, run, now, esc, send, answer, tg, kvGet, kvSet, kvDel, ownerId, botUsername };

export const COIN = '♥️';
export const B = btn;
export const K = kb;
export const HOME_BTN = () => B('🏠 منوی اصلی', 'm:h');
export const DEFAULTS = {
  on_link: '1', on_dating: '1', on_benefit: '1', on_whisper: '1',
  pr_link: '0', pr_dreg: '0', pr_dview: '0', pr_dreq: '0', pr_bjoin: '0', pr_whis: '0',
  welcome: '10', refbonus: '5', support: '', ton: '', on_ref: '1', lvl_step: '5', lvl_bonus: '10', ref_cap: '50',
  rate_star: '2', rate_ton: '0.01', buy_sizes: '10,50,100,500', banner_photo: '',
  banner_text: '🎭 چت ناشناس، دوست‌یابی و بنفیت!\n\n🔗 لینک ناشناس بگیر · 💘 دوست پیدا کن · 🤫 نجوا بفرست\n♥️ با دعوت دوستان رایگان ♥️ بگیر\n\n👇 از لینک من وارد شو:\n{link}'
};
export const PRICE_KEYS = [
  ['pr_link', '🔗 شروع پیام ناشناس به لینک دیگران'], ['pr_dreg', '💘 فعال‌سازی پروفایل دوست‌یابی (یک‌بار)'],
  ['pr_dview', '👀 دیدن هر پروفایل در دوست‌یابی'], ['pr_dreq', '💌 ارسال درخواست چت در دوست‌یابی'],
  ['pr_bjoin', '🔥 هر بار جستجوی همدم در بنفیت'], ['pr_whis', '🤫 ارسال هر نجوا'], ['welcome', '🎁 هدیه ورود کاربر جدید']
];
export const SECTIONS = [['link', '🔗 لینک ناشناس'], ['dating', '💘 دوست‌یابی'], ['benefit', '🔥 بنفیت'], ['whisper', '🤫 نجوا']];

export const S = k => getS(k, DEFAULTS[k] ?? '');
export const Si = async k => { const n = parseInt(await S(k), 10); return Number.isFinite(n) ? n : 0; };
export const Sf = async k => { const n = parseFloat(await S(k)); return Number.isFinite(n) ? n : 0; };
export const setS = (k, v) => putS(k, v);
export const on = async sec => (await S('on_' + sec)) === '1';

export const isOwner = uid => uid === ownerId();
export async function isAdmin(uid) { return uid === ownerId() || !!(await get('SELECT id FROM admins WHERE id=:u', { u: uid })); }

export const user = uid => get('SELECT * FROM users WHERE id=:u', { u: uid });
export async function makeCode() {
  for (;;) { const c = randomChars('0123456789abcdef', 8); if (!(await get('SELECT 1 AS x FROM users WHERE code=:c', { c }))) return c; }
}
/** کاربر را می‌سازد/به‌روز می‌کند. خروجی: [ردیف، تازه‌ساخته‌شده؟] */
export async function ensure(u, ref = 0) {
  const t = now(), r = await user(u.id);
  if (r) {
    if (t - (r.seen || 0) > 300) await run('UPDATE users SET seen=:t,name=:n WHERE id=:u', { t, n: String(u.first_name || '').slice(0, 60), u: u.id });
    return [r, false];
  }
  const ins = await all('INSERT OR IGNORE INTO users(id,name,code,bal,ref,joined,seen) VALUES(:u,:n,:c,:b,:r,:t,:t) RETURNING id',
    { u: u.id, n: String(u.first_name || '').slice(0, 60), c: await makeCode(), b: await Si('welcome'), r: ref, t });
  return [await user(u.id), ins.length > 0];
}
export const setst = (uid, st = '', d = null) => run('UPDATE users SET state=:s,sd=:d WHERE id=:u', { s: st, d: d != null ? JSON.stringify(d) : '', u: uid });
export const sdOf = row => { try { return row.sd ? JSON.parse(row.sd) : {}; } catch { return {}; } };
export const inSession = uid => get('SELECT peer,kind FROM sessions WHERE uid=:u', { u: uid });
export async function blocked(owner, target) { return !!(await get('SELECT 1 AS x FROM blocks WHERE k=:k', { k: `${owner}:${target}` })); }
export const addBlock = (owner, target) => run('INSERT OR IGNORE INTO blocks(k,owner,target) VALUES(:k,:o,:t)', { k: `${owner}:${target}`, o: owner, t: target });

// ── کیف ♥️ ──
export async function bal(uid) { const r = await get('SELECT bal FROM users WHERE id=:u', { u: uid }); return r ? r.bal : 0; }
export const add = (uid, n) => run('UPDATE users SET bal=MAX(0,bal+:n) WHERE id=:u', { n, u: uid });
/** هزینه را اتمیک (UPDATE گاردشده) کم می‌کند. ادمین/مالک و قیمت صفر رایگان است. */
export async function charge(uid, key) {
  const p = await Si(key);
  if (p <= 0 || (await isAdmin(uid))) return true;
  return (await all('UPDATE users SET bal=bal-:p WHERE id=:u AND bal>=:p RETURNING id', { p, u: uid })).length === 1;
}
export async function refundAmount(uid, key) { return (await isAdmin(uid)) ? 0 : await Si(key); }
export async function ptag(key) { const p = await Si(key); return p > 0 ? ` (${p} ${COIN})` : ''; }
export const buyKb = () => K([B(`🛒 خرید ${COIN}`, 's:h', 'primary')], [HOME_BTN()]);
export async function noCoin(uid, key) { return `❌ موجودی ${COIN} کافی نیست.\nهزینه این کار: <b>${await Si(key)}</b> ${COIN} · موجودی تو: <b>${await bal(uid)}</b> ${COIN}`; }

// ── نمایش ──
/** c = { uid, chat, q } ؛ اگر از دکمه آمده پیام قبلی ویرایش می‌شود وگرنه پیام تازه. */
export async function show(c, text, markup) {
  if (c.q && c.q.message) {
    const r = await edit(c.q, text, markup);
    if (r.ok || /not modified/i.test(r.err || '')) return r;
    await tg('deleteMessage', { chat_id: c.q.message.chat.id, message_id: c.q.message.message_id });
  }
  return send(c.chat, text, markup);
}
export async function tell(chat, text, markup) { const r = await send(chat, text, markup); return r.ok ? r.r : null; }
export const isForbidden = e => /forbidden|blocked|deactivated|chat not found/i.test(e || '');

// ── جوین اجباری ──
const cid = c => (/^-?\d+$/.test(String(c)) ? Number(c) : String(c));
export async function missing(uid) {
  if (await isAdmin(uid)) return [];
  const chans = await all('SELECT * FROM fjoin');
  if (!chans.length || (await kvGet(`joined:${uid}`))) return [];
  const miss = [];
  for (const c of chans) {
    const r = await tg('getChatMember', { chat_id: cid(c.chat), user_id: uid });
    if (r.ok && ['left', 'kicked'].includes(r.r.status)) miss.push(c);
  }
  if (!miss.length) await kvSet(`joined:${uid}`, 1, 600);
  return miss;
}
export async function gate(c) {
  const miss = await missing(c.uid);
  if (!miss.length) return false;
  const rows = miss.filter(x => x.link).map(x => [B(`📢 ${x.title || 'کانال'}`, null, 'primary', x.link)]);
  rows.push([B('✅ عضو شدم', 'm:chk', 'success')]);
  await show(c, '📢 برای استفاده از ربات اول در کانال(های) زیر عضو شو، بعد «عضو شدم» رو بزن:', K(...rows));
  return true;
}

// ── ضد فلود (کانتر در kv) ──
export async function flood(uid, n = 8, sec = 6) {
  const t = Date.now() / 1000, cur = ((await kvGet(`fl:${uid}`)) || []).filter(x => t - x < sec);
  cur.push(t); await kvSet(`fl:${uid}`, cur, sec + 1);
  return cur.length > n;
}
export const linkOf = async code => `https://t.me/${await botUsername()}?start=l_${code}`;
export const refLink = async uid => `https://t.me/${await botUsername()}?start=ref_${uid}`;
export async function sendBanner(uid) {
  const link = await refLink(uid);
  let text = await S('banner_text');
  text = text.includes('{link}') ? text.replace('{link}', link) : text + '\n\n' + link;
  const markup = K([B('🚀 ورود به ربات', null, 'primary', link)]), photo = await S('banner_photo');
  for (const pm of ['HTML', undefined]) {
    const r = photo ? await tg('sendPhoto', { chat_id: uid, photo, caption: text.slice(0, 1024), reply_markup: markup, ...(pm ? { parse_mode: pm } : {}) })
      : await tg('sendMessage', { chat_id: uid, text, reply_markup: markup, ...(pm ? { parse_mode: pm } : {}) });
    if (r.ok) break;
  }
  await tell(uid, '☝️ این بنر رو برای دوستانت، گروه‌ها و کانال‌ها بفرست؛ هر کس با لینک تو وارد شه، پاداشش برای توئه 🎁', K([B('🔙 دعوت دوستان', 's:ref')]));
}
export const rkb = (...rows) => ({ keyboard: rows.map(r => r.map(text => ({ text }))), resize_keyboard: true });
export const RM = { remove_keyboard: true };

/** تحویل ارز خریداری‌شده از بازار مادر: { uid, amount } → ♥️ به همان کاربر اضافه می‌شود (باید قبلاً ربات را استارت کرده باشد). */
export async function deliver(p) {
  const uid = Number(p.uid), n = Number(p.amount);
  if (!Number.isSafeInteger(uid) || uid <= 0 || !Number.isInteger(n) || n < 1 || n > 1_000_000) throw new Error('درخواست تحویل نامعتبر است.');
  if (!(await user(uid))) throw new Error('اول باید ربات چت ناشناس را استارت کنی؛ بعد دوباره بخر.');
  await add(uid, n);
  try { await send(uid, `🎉 ${n} ${COIN} به حسابت اضافه شد. موجودی: ${await bal(uid)} ${COIN}`); } catch { /* ربات مسدود */ }
  return { balance: await bal(uid) };
}
