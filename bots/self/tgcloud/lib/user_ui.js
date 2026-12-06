// پنل کاربر در پیوی ربات سلف‌ساز (کنترل «ربات»، نه سشن): مثل public_home نسخهٔ پایتون، با Gram به جای برف.
// دو مدل: «سلف با شماره» (کامل) و «سلف بدون ورود» (Business، قابلیت کمتر با ۴ پلن). قیمت هر مدل/پلن/مدت را مالک می‌گذارد.
import { ownerId, all, get, now, esc, btn, kb, panel, answer, edit, flag, getS } from './kit.js';
import { bal, wallet, COIN, TIER_LABEL, PRICE_DAYS, price, pricedTiers, MODELS } from './gram.js';

const RANK = ['normal', 'pro', 'promax', 'vip'];
export const hasTier = (cur, min) => RANK.indexOf(cur) >= RANK.indexOf(min);
/** حداقل پلن لازم برای هر قابلیت «سلف بدون ورود» */
export const BIZ_MIN = { ar: 'normal', away: 'pro', clock: 'promax', style: 'promax', ai: 'vip' };
export const BIZ_LADDER = [
  '🥉 <b>Normal</b>: روشن/خاموش، پاسخ خودکار (۳۰ در ساعت)',
  '🥈 <b>Pro</b>: + منشی خودکار (پاسخ ۵۰ در ساعت)',
  '🥇 <b>Pro Max</b>: + ساعت کنار نام و استایل متن (۲۰۰ در ساعت)',
  '👑 <b>VIP</b>: + هوش مصنوعی در پیوی (بدون سقف)'].join('\n');
export const NUM_LADDER = [
  '🥉 <b>Normal</b>: ساعت کنار اسم، پاسخ خودکار، ری‌اکشن، عشق/دشمن/رفیق، خوشامد گروه',
  '🥈 <b>Pro</b>: + آنالیز گروه و جوین اجباری پیوی',
  '🥇 <b>Pro Max</b>: + سندر (ارسال/فوروارد همگانی) و تبچی',
  '👑 <b>VIP</b>: + تشخیص Premium/Gift‌دار و خرید خودکار گیفت'].join('\n');

const left = until => (!until ? 'بدون سقف' : until > now() ? `${Math.ceil((until - now()) / 86400)} روز مانده` : 'منقضی');
const paid = u => !!u?.allowed && (!u.until || u.until > now());

export async function userHome(uid, name = '') {
  const pub = await flag('public');
  const u = await get('SELECT allowed,until,tier FROM users WHERE uid=:u', { u: uid });
  const [accs, s] = [await all('SELECT aid,phone,tier,until,ready FROM accs WHERE uid=:u ORDER BY aid', { u: uid }), await get('SELECT conn,enabled FROM selfs WHERE uid=:u', { u: uid })];
  const w = await wallet(uid, name), hasBiz = paid(u) && !!s?.conn;
  if (!pub && !paid(u) && !accs.length) {
    return [panel('🧩 سلف‌ساز', ['این ربات خصوصی است.', `آیدی عددی تو: <code>${uid}</code>`, 'برای فعال شدن، آیدی را برای مالک ربات بفرست.']), kb(...(await supportBtns()))];
  }
  const lines = [`👤 ${esc(name || 'کاربر')} · 🆔 <code>${uid}</code>`, `💎 موجودی ${COIN}: <b>${w.bal}</b> · 👥 دعوت‌شده: <b>${w.invited}</b>`, ''];
  if (accs.length) for (const a of accs) lines.push(`📱 …${esc(String(a.phone).slice(-4))} (${TIER_LABEL[a.tier] || a.tier}): ${a.ready ? '🟢' : '🔴'} ${left(a.until)}`);
  if (paid(u)) lines.push(`🧩 سلف بدون ورود (${TIER_LABEL[u.tier] || u.tier}): ${s?.conn ? (s.enabled ? '🟢 روشن' : '⚪️ خاموش') : '⚠️ هنوز به اکانت وصل نیست'} — ${left(u.until)}`);
  if (!accs.length && !paid(u)) lines.push('هنوز سلفی نداری؛ یکی از دو مدل را فعال کن.');
  const rows = [];
  if (pub) rows.push([btn('🚀 سلف با شماره (کامل)', 's:aa', 'success'), btn('🧩 سلف بدون ورود', 's:ubiz')]);
  if (hasBiz || (paid(u) && !s?.conn)) rows.push([btn('🧩 پنل سلف بدون ورود', 's:biz', 'success')]);
  if (accs.length) rows.push([btn('📱 اکانت‌های من (پنل هر اکانت)', 's:mya')]);
  rows.push([btn('💎 کیف پول Gram', 'g:w'), btn('🎁 Gram روزانه', 'g:d')], [btn('📖 راهنما', 's:uhelp')], ...(await supportBtns()));
  return [panel('🧩 پنل سلف‌ساز', lines), kb(...rows)];
}
async function supportBtns() {
  const v = await getS('support', ''), url = /^@/.test(v) ? 'https://t.me/' + v.slice(1) : /^https?:/.test(v) ? v : '';
  return url ? [[btn('📣 پشتیبانی', '', '', url)]] : [];
}
export async function bizPlans() {
  const tiers = await pricedTiers('b'), lines = ['«سلف بدون ورود» از طریق Telegram Business کار می‌کند؛ نیازی به شماره و کد ندارد، ولی قابلیت‌ها کمتر است.', '', BIZ_LADDER, ''];
  const rows = [];
  for (const t of tiers) { const bs = []; for (const d of PRICE_DAYS) { const p = await price(t, d, 'b'); if (p) bs.push(btn(`${TIER_LABEL[t].slice(3)} ${d} روز · ${p}💎`, `g:b:${t}:${d}`)); } for (let i = 0; i < bs.length; i += 2) rows.push(bs.slice(i, i + 2)); }
  if (!rows.length) lines.push('هنوز مالک قیمتی برای این مدل نگذاشته است.');
  return [panel(MODELS.b, lines), kb(...rows, [btn('💎 کیف پول Gram', 'g:w'), btn('🔙', 's:home', 'danger')])];
}
export async function userHelp() {
  const l = ['📖 <b>راهنما</b>', '', `💎 <b>Gram</b> پول داخل همین ربات است: روزانه رایگان، دعوت دوستان، شارژ با TON یا هدیهٔ مالک.`, '',
    `<b>${MODELS.n}</b> (کامل): شماره و کد ورود را می‌دهی، سلف روی همان اکانت کار می‌کند و با نوشتن «پنل» در هر چتِ آن اکانت پنلش باز می‌شود.`, NUM_LADDER, '',
    `<b>${MODELS.b}</b> (کم‌قابلیت): از تلگرام ← Business ← Chatbots به ربات وصل می‌شود، بدون شماره.`, BIZ_LADDER, '', '🔼 پلن بالاتر = قابلیت‌های بیشتر باز می‌شود. مدت و قیمت هر پلن را مالک مشخص کرده است.'];
  return [l.join('\n'), kb([btn('🔙', 's:home', 'danger')])];
}
/** callbackهای s:ubiz / s:uhelp */
export async function userCallback(q) {
  const [, act] = String(q.data || '').split(':');
  if (!['ubiz', 'uhelp'].includes(act)) return false;
  await answer(q); const [t, k] = act === 'ubiz' ? await bizPlans() : await userHelp(); await edit(q, t, k); return true;
}
