// بخش‌های «تنظیمات»، «آمار و لاگ» و «ری‌اکشن همه» پنل مالک (هم‌تراز m:set / m:stats / m:rx نسخهٔ پایتون).
import { ownerId, get, all, esc, btn, kb, panel, edit, answer, send, flag, toggle, getS, putS, kvGet, kvSet, kvDel, now, toEn } from './kit.js';
import { useAccount, loggedIn } from './account.js';

const isOwner = uid => uid === ownerId();
const ADM = async () => String(await getS('admins', '')).split(',').map(Number).filter(Boolean);
export const isAdminUid = async uid => isOwner(uid) || (await ADM()).includes(uid);
const EMOJI = ['👍', '❤️', '🔥', '🎉'];
const NO_ACC = '⚠️ اکانتی به این ربات وصل نیست؛ اول از «اکانت» وارد شو.';
const RX_ERR = { NOT_LOGGED_IN: NO_ACC, PREMIUM_ACCOUNT_REQUIRED: '❌ برای ری‌اکشن پرمیوم، اکانت وصل‌شده باید تلگرام پرمیوم داشته باشد.', REACTION_INVALID: '❌ این ری‌اکشن روی آن پست مجاز نیست.', MESSAGE_NOT_FOUND: '❌ پست پیدا نشد.' };
const rxErr = e => RX_ERR[Object.keys(RX_ERR).find(k => String(e).includes(k))] || `❌ ${esc(String(e || 'ناموفق').slice(0, 80))}`;

/** انتخاب ری‌اکشن: معمولی‌ها به‌اضافهٔ ری‌اکشن‌های پرمیومی که همین حالا روی پست هست. */
async function rxChoose(chatId, uid, chat, msg) {
  const out = await useAccount('reactions', { chat, msg }).catch(x => ({ ok: false, error: String(x?.message || x) }));
  if (!out.ok && /NOT_LOGGED_IN|MESSAGE_NOT_FOUND/.test(String(out.error))) return void await send(chatId, rxErr(out.error));
  const custom = (out.ok ? out.r.custom || [] : []).slice(0, 12).map(c => String(c.id));
  await kvSet(`st:${uid}`, { a: 'rx_go', chat, msg, custom });
  const plain = [EMOJI.map((e, i) => btn(e, `s:rxe:${i}`))];
  const rows = icons => custom.reduce((r, id, i) => { if (i % 3 === 0) r.push([]); r[r.length - 1].push({ ...btn(`پرمیوم ${i + 1}`, `s:rxc:${i}`), ...(icons ? { icon_custom_emoji_id: id } : {}) }); return r; }, []);
  const list = custom.length ? '\n\nپرمیوم‌های روی پست: ' + custom.map((id, i) => `${i + 1}) <tg-emoji emoji-id="${esc(id)}">⭐</tg-emoji>`).join('  ') : '';
  const sent = await send(chatId, 'ری‌اکشن را انتخاب کن:' + list, kb(...plain, ...rows(true)));
  // اگر ربات اجازهٔ ایموجی پرمیوم نداشت، همان فهرست بدون آیکون فرستاده می‌شود
  if (!sent.ok && custom.length) await send(chatId, 'ری‌اکشن را انتخاب کن (پرمیوم‌ها به ترتیبِ روی پست‌اند):', kb(...plain, ...rows(false)));
}

export async function settingsView() {
  const gs = await flag('gift_scout', '1'), sup = await getS('support', ''), adm = await ADM();
  return [panel('⚙️ تنظیمات سلف‌ساز', [
    `👥 <b>ادمین‌ها</b> — افراد مجاز به افزودن/روشن/تمدید اکانت: <b>${adm.length}</b>`,
    `📣 <b>پشتیبانی</b> — کانال/آیدی پشتیبانی که کاربران می‌بینند: <b>${sup ? esc(sup) : '— (ندارد)'}</b>`,
    `🤝 <b>اسکات گیفت</b> — کمک اکانت‌ها به پیدا کردن گیفت: <b>${gs ? '🟢 روشن' : '🔴 خاموش'}</b>`]),
  kb([btn('👥 ادمین‌ها', 's:adm'), btn('📣 پشتیبانی', 's:sup')], [btn('🤝 اسکات گیفت: ' + (gs ? 'خاموش کردن' : 'روشن کردن'), 's:gsc')], [btn('🔙 بازگشت', 's:own')])];
}
async function adminsView() {
  const adm = await ADM();
  return [panel('👥 ادمین‌ها', [adm.length ? adm.map(i => `• <code>${i}</code>`).join('\n') : 'هنوز ادمینی ثبت نشده.', '', 'ادمین می‌تواند فهرست اکانت‌ها را ببیند و روشن/خاموش و تمدید کند؛ تنظیمات و حذف فقط با مالک است.']),
    kb(...adm.map(i => [btn(`🗑 حذف ${i}`, `s:admdel:${i}`, 'danger')]), [btn('➕ افزودن ادمین', 's:admadd', 'success')], [btn('🔙 تنظیمات', 's:set')])];
}
async function supportView() {
  const sup = await getS('support', '');
  return [panel('📣 پشتیبانی', [`مقدار فعلی: <b>${sup ? esc(sup) : '— (ندارد)'}</b>`, 'کاربران در پنل کاربری این را می‌بینند (مثل @channel یا https://t.me/…).']),
    kb([btn('✏️ تعیین', 's:supset'), ...(sup ? [btn('🗑 حذف', 's:supdel', 'danger')] : [])], [btn('🔙 تنظیمات', 's:set')])];
}
export async function statsView() {
  const n = async (q, p) => Number((await get(q, p))?.n || 0), t = now();
  const rows = [['کل کاربران ربات', await n('SELECT COUNT(*) AS n FROM users')], ['اشتراک‌دار فعال', await n('SELECT COUNT(*) AS n FROM users WHERE allowed=1 AND (until=0 OR until>:t)', { t })],
    ['منقضی', await n('SELECT COUNT(*) AS n FROM users WHERE allowed=1 AND until>0 AND until<=:t', { t })], ['متصل به Business', await n("SELECT COUNT(*) AS n FROM selfs WHERE conn<>''")],
    ['پاسخ خودکار روشن', await n('SELECT COUNT(*) AS n FROM selfs WHERE ar_on=1')], ['ساعت روشن', await n('SELECT COUNT(*) AS n FROM selfs WHERE clock_on=1')]];
  const tiers = await all('SELECT tier,COUNT(*) AS n FROM users WHERE allowed=1 GROUP BY tier');
  return [panel('📊 آمار و لاگ', [...rows.map(([a, b]) => `• ${a}: <b>${b}</b>`), '', '🏷 پلن‌ها: ' + (tiers.length ? tiers.map(x => `${x.tier || 'normal'}=${x.n}`).join(' · ') : '—')]),
    kb([btn('🔄 تازه‌سازی', 's:stats')], [btn('🔙 پنل', 's:own')])];
}
export async function rxCard() {
  return [panel('🥰 ری‌اکشن', ['لینک پست کانال عمومی را بفرست (مثل t.me/channel/12)؛ اکانت واردشده روی آن ری‌اکشن می‌زند. ری‌اکشن‌های پرمیومِ روی پست هم نمایش داده می‌شود (زدنشان اکانت پرمیوم می‌خواهد).', (await loggedIn()) ? '✅ اکانت متصل است.' : NO_ACC]),
    kb([btn('✏️ ارسال لینک', 's:rxl')], [btn('🔙 پنل', 's:own')])];
}

const ACTS = ['set', 'adm', 'admadd', 'admdel', 'sup', 'supset', 'supdel', 'gsc', 'stats', 'rx', 'rxl', 'rxe', 'rxc'];
export async function setCallback(q) {
  const [, act, a1, a2] = String(q.data || '').split(':');
  if (!ACTS.includes(act) || String(q.data).split(':')[0] !== 's') return false;
  if (!isOwner(q.from.id)) { await answer(q, 'فقط مالک.', true); return true; }
  await answer(q); const uid = q.from.id, show = async v => { const [t, k] = await v; await edit(q, t, k); };
  if (act === 'set') await show(settingsView());
  else if (act === 'adm') await show(adminsView());
  else if (act === 'admadd') { await kvSet(`st:${uid}`, { a: 'adm_add' }); await send(q.message.chat.id, 'آیدی عددی ادمین جدید را بفرست:'); }
  else if (act === 'admdel') { await putS('admins', (await ADM()).filter(i => i !== Number(a1)).join(',')); await show(adminsView()); }
  else if (act === 'sup') await show(supportView());
  else if (act === 'supset') { await kvSet(`st:${uid}`, { a: 'sup_set' }); await send(q.message.chat.id, 'کانال یا آیدی پشتیبانی را بفرست (مثل @mychannel):'); }
  else if (act === 'supdel') { await putS('support', ''); await show(supportView()); }
  else if (act === 'gsc') { await toggle('gift_scout', '1'); await show(settingsView()); }
  else if (act === 'stats') await show(statsView());
  else if (act === 'rx') await show(rxCard());
  else if (act === 'rxl') { await kvSet(`st:${uid}`, { a: 'rx_link' }); await send(q.message.chat.id, 'لینک پست را بفرست (t.me/channel/12):'); }
  else if (act === 'rxe' || act === 'rxc') {
    const s = await kvGet(`st:${uid}`); const e = act === 'rxe' ? EMOJI[Number(a1)] : s?.custom?.[Number(a1)];
    if (s?.a !== 'rx_go' || !e) return true; await kvDel(`st:${uid}`);
    const out = await useAccount('react', { chat: s.chat, msg: s.msg, ...(act === 'rxe' ? { emoji: e } : { custom: e }) }).catch(x => ({ ok: false, error: String(x?.message || x) }));
    await send(q.message.chat.id, out.ok ? (act === 'rxe' ? `✅ ${e} زده شد.` : '✅ ری‌اکشن پرمیوم زده شد.') : rxErr(out.error));
  }
  return true;
}
export async function setMessage(m, state) {
  if (!['adm_add', 'sup_set', 'rx_link'].includes(state?.a) || !isOwner(m.from.id)) return false;
  const t = toEn(String(m.text || '')).trim(), uid = m.from.id;
  if (state.a === 'adm_add') {
    if (!/^\d{5,12}$/.test(t)) { await send(m.chat.id, '❌ آیدی عددی بفرست.'); return true; }
    await kvDel(`st:${uid}`); const l = await ADM(); if (!l.includes(Number(t))) l.push(Number(t)); await putS('admins', l.join(','));
    const [x, k] = await adminsView(); await send(m.chat.id, '✅ ادمین اضافه شد.\n\n' + x, k); return true;
  }
  if (state.a === 'sup_set') {
    if (!/^(@[A-Za-z][A-Za-z0-9_]{3,31}|https?:\/\/t\.me\/\S+)$/.test(t)) { await send(m.chat.id, '❌ مثل @mychannel یا لینک t.me بفرست.'); return true; }
    await kvDel(`st:${uid}`); await putS('support', t); const [x, k] = await supportView(); await send(m.chat.id, x, k); return true;
  }
  const l = t.match(/^(?:https?:\/\/)?(?:t\.me|telegram\.me)\/([A-Za-z][A-Za-z0-9_]{3,31})\/(\d+)/);
  if (!l) { await send(m.chat.id, '❌ لینک پست درست نیست. نمونه: t.me/channel/12'); return true; }
  await rxChoose(m.chat.id, uid, l[1], Number(l[2])); return true;
}
