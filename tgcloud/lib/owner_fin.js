// «🏦 مدیریت مالی» ربات مادر در چت — معادل factory_market.py نسخهٔ ۳۲ (mk:*): آدرس ولت و ممو، کمیسیون‌ها، قیمت ساخت/سطح/اشتراک، برداشت‌ها.
import { api } from 'sdk';
import { b, editRich, sendRich, lit } from './emoji.js';
import { isOwner } from './access.js';
import * as F from './factory.js';
import * as W from './wallet/core.js';
import { decideWithdrawal } from './mini/wallet_routes.js';
import { validAddress } from './mini/guard.js';
import { NUM_KEYS, TEXT_KEYS, LABEL, isPriceKey, applySetting } from './wallet/owner_settings.js';
import { findBotKind } from './catalog.js';

const LINE = '━━━━━━━━━━━━━━━━';
const kb = rows => ({ inline_keyboard: rows });
const back = (to = 'mk:menu', t = '{back} بازگشت') => [b(t, to)];
const kindName = k => findBotKind(k)?.name || k;
const PRO_ITEMS = [['pro:selfbot_s', '🥈 سلف‌ساز نقره'], ['pro:selfbot', '🥇 سلف‌ساز طلایی'], ['pro:member13_s', '💼 ممبرگیر کاری'], ['pro:member13', '👑 ممبرگیر سلطنتی'], ['pro:uploader', '💳 آپلودر پولی'], ['pro:gamebot', '🎮 ربات بازی پولی']];
const GROUPS = {
  build: ['🏗 قیمت ساخت ربات', () => W.KINDS.map(k => [`build:${k}`, kindName(k)])],
  pro: ['👑 قیمت سطح‌ها (افزون بر قیمت ساخت)', () => PRO_ITEMS],
  plan: ['📅 قیمت اشتراک (مدت)', () => W.PLAN_DAYS.map(d => [`plan:${d}`, `${d} روزه`])]
};
const shown = async k => { const v = String(await W.setting(k, '')).trim(); if (k === 'toncenter_key') return v ? '••• تنظیم شده' : '—'; return v || '—'; };

async function menuView() {
  const t = await W.totals(), addr = String(await W.setting('ton_address', '')).trim();
  const pub = (await W.setting('public_mode', '1')) === '1';
  return [`{coin} مدیریت مالی\n${LINE}\n💎 موجودی کاربران: ${W.tonStr(t.balances.ton)}\n⭐ استارز: ${t.balances.stars}\n👥 کاربران کیف پول: ${t.users}\n📥 برداشت در انتظار: ${t.pending}\n👛 ولت دریافت شارژ: ${validAddress(addr) ? 'تنظیم شده ✅' : 'تنظیم نشده ⚠️'}`,
    kb([[b(`📥 برداشت‌ها (${t.pending})`, 'mk:wd', t.pending ? 'danger' : undefined)],
      [b('🏗 ساخت', 'mk:g:build', 'success'), b('👑 سطح‌ها', 'mk:g:pro', 'success'), b('📅 اشتراک', 'mk:g:plan', 'success')],
      [b('⚙️ ولت و کمیسیون', 'mk:g:gen'), b(pub ? '🌐 عمومی ← خصوصی' : '🔒 خصوصی ← عمومی', 'mk:pub')],
      [b('{back} پنل مالک', 'ow:menu')]])];
}
async function groupView(g) {
  const rows = [];
  if (g === 'gen') {
    for (const [k, n] of [...TEXT_KEYS, ...NUM_KEYS]) rows.push([b(`${n}: ${await shown(k)}`.slice(0, 60), `mk:e:${k}`)]);
    return [`{coin} ولت و کمیسیون\n${LINE}\nروی یک مورد بزن و مقدار جدید را بفرست.\n«آدرس ولت» همان آدرسی است که کاربران به آن تون شارژ می‌فرستند.`, kb([...rows, back()])];
  }
  const [title, items] = GROUPS[g];
  for (const [base, name] of items()) rows.push([b(`${name} | 💎 ${await W.setting(base + ':ton', '0')} | ⭐ ${await W.setting(base + ':stars', '0')}`.slice(0, 60), `mk:gi:${base}`)]);
  return [`${title}\n${LINE}\nروی یک مورد بزن و قیمت را عوض کن. قیمت ۰ = تعیین نشده/رایگان.`, kb([...rows, back()])];
}
async function pendingView() {
  const ws = await W.pendingWithdrawals(20);
  return [`📥 برداشت‌های در انتظار\n${LINE}\n${ws.length ? `تعداد: ${ws.length}` : 'موردی نیست.'}`, kb([...ws.map(w => [b(`#${w.id} · ${w.user_id} · ${W.human(w.cur, w.net)}`, `mk:wdv:${w.id}`, 'danger')]), back()])];
}
async function wdView(id) {
  const w = await W.withdrawal(id);
  if (!w) return ['{warn} پیدا نشد.', kb([back('mk:wd')])];
  const lines = [`📥 برداشت #${w.id}`, LINE, `کاربر: ${w.user_id}`, `مبلغ: ${W.human(w.cur, w.amount)} | کارمزد: ${W.human(w.cur, w.fee)} | خالص: ${W.human(w.cur, w.net)}`,
    w.cur === 'ton' ? `👛 آدرس: ${lit(w.address)}` : '🎁 نوع برداشت: گیفت استارز (گیفت را برای کاربر بفرست)', `وضعیت: ${w.status}`];
  return [lines.join('\n'), kb([...(w.status === 'pending' ? [[b('✅ پرداخت شد', `mk:wdok:${w.id}`, 'success'), b('❌ رد و بازگشت', `mk:wdno:${w.id}`, 'danger')]] : []), back('mk:wd')])];
}

export async function finCallback(query) {
  const data = String(query.data || '');
  if (!data.startsWith('mk:') || !query.message) return false;
  const uid = String(query.from.id), chat = query.message.chat.id, mid = query.message.message_id;
  if (!isOwner(uid)) { await api.answerCallbackQuery({ callback_query_id: query.id, text: 'فقط مالک کارخانه.', show_alert: true }); return true; }
  const show = (t, m) => editRich(chat, mid, t, m);
  const [, act, ...rest] = data.split(':'), arg = rest.join(':'); let toast = '';
  if (act === 'menu') await show(...(await menuView()));
  else if (act === 'g' && (arg === 'gen' || GROUPS[arg])) await show(...(await groupView(arg)));
  else if (act === 'gi') {
    const g = Object.keys(GROUPS).find(x => GROUPS[x][1]().some(([k]) => k === arg));
    if (!g) toast = 'نامعتبر';
    else await show(`${LINE}\n${lit(GROUPS[g][1]().find(([k]) => k === arg)[1])}\n💎 ${await W.setting(arg + ':ton', '0')} | ⭐ ${await W.setting(arg + ':stars', '0')}`, kb([[b('✏️ قیمت 💎', `mk:e:${arg}:ton`, 'success'), b('✏️ قیمت ⭐', `mk:e:${arg}:stars`, 'success')], back(`mk:g:${g}`)]));
  } else if (act === 'e') {
    if (!LABEL[arg] && !isPriceKey(arg)) toast = 'نامعتبر';
    else { await F.setState(uid, 'mkedit', { key: arg }, 600); await show(`✏️ ${lit(LABEL[arg] || arg)}\nمقدار فعلی: ${lit(await shown(arg))}\n\nمقدار جدید را بفرست. (برای پاک کردن متن: «-»)`, kb([back('mk:menu', '❌ انصراف')])); }
  } else if (act === 'pub') { const on = (await W.setting('public_mode', '1')) === '1'; await W.setSetting('public_mode', on ? '0' : '1'); await show(...(await menuView())); }
  else if (act === 'wd') await show(...(await pendingView()));
  else if (act === 'wdv') await show(...(await wdView(Number(arg))));
  else if (act === 'wdok' || act === 'wdno') {
    const w = await decideWithdrawal(Number(uid), Number(arg), act === 'wdok');
    toast = w ? (act === 'wdok' ? 'ثبت شد: پرداخت‌شده' : 'رد شد و برگشت خورد') : 'قبلاً تعیین تکلیف شده';
    await show(...(await pendingView()));
  } else toast = 'نامعتبر';
  await api.answerCallbackQuery({ callback_query_id: query.id, ...(toast ? { text: toast } : {}) });
  return true;
}

export async function finMessage(message) {
  const uid = String(message.from.id);
  if (!isOwner(uid)) return false;
  const st = await F.getState(uid);
  if (st?.state !== 'mkedit') return false;
  const text = String(message.text || '').trim(), chat = message.chat.id;
  if (!text || text.startsWith('/')) { await F.clearState(uid); return false; }
  const e = await applySetting(st.data.key, text);
  if (e) { await sendRich(chat, `{warn} ${lit(e)}`); return true; }
  await F.clearState(uid);
  if (st.data.key === 'toncenter_key' || st.data.key === 'ton_address') { try { await api.deleteMessage({ chat_id: chat, message_id: message.message_id }); } catch { /* ممکن است مجاز نباشد */ } }
  await sendRich(chat, '{ok} ذخیره شد.', kb([[b('🏦 مدیریت مالی', 'mk:menu')]]));
  return true;
}
export { menuView as finMenu, applySetting };
