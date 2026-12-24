// پنل موتور زندهٔ اکانت: گروه‌های تحت نظر، دامنهٔ پاسخ خودکار، جوین اجباری PV، مکث سلف و آنالیز گروه.
// آنالیز مطابق legacy-v32/self_engine.py و self_ui.py: ۷ روز، تا ۱۰٬۰۰۰ پیام، ۳۰/۵۰/۱۰۰ عضو فعال، مرتب‌شده از جدیدترین.
import { meId } from './acct.js';
import { useAccount } from './account.js';
import { ownerId, btn, kb, panel, send, edit, answer, kvSet, kvGet, kvDel, getS, putS, esc, get, run } from './kit.js';
import { dialogs, resolveInput } from './tabchi.js';
import { reactAllAccounts, probePoolAccounts } from './accs.js';

/** خطای عملیات اکانت ← متن فارسی قابل‌فهم */
export function humanErr(e) {
  const t = String(e || ''), f = /FLOOD_WAIT_?(\d+)?/.exec(t);
  if (f) { const n = Number(f[1] || 0); return `تلگرام موقتاً سرعت را محدود کرده${n ? ` (حدود ${n >= 90 ? Math.ceil(n / 60) + ' دقیقه' : n + ' ثانیه'})` : ''}؛ بعد از چند لحظه دوباره امتحان کن.`; }
  const M = { TIMEOUT: 'تلگرام دیر جواب داد؛ دوباره امتحان کن.', CHANNEL_PRIVATE: 'به این گروه دسترسی نداری.', PEER_ID_INVALID: 'این چت پیدا نشد.', CHAT_ADMIN_REQUIRED: 'برای این کار باید ادمین باشی.', AUTH_KEY_UNREGISTERED: 'نشست اکانت باطل شده؛ دوباره وارد شو.', SESSION_REVOKED: 'نشست اکانت باطل شده؛ دوباره وارد شو.', USER_DEACTIVATED: 'اکانت غیرفعال شده.', PEER_FLOOD: 'تلگرام ارسال را موقتاً محدود کرده.' };
  for (const k of Object.keys(M)) if (t.includes(k)) return M[k];
  return t.slice(0, 120);
}
import { watched, toggleWatch, pvGateCfg, SCOPES } from './acct.js';

const PAGE = 8, RESULT_PAGE = 20, RANK = ['normal', 'pro', 'promax', 'vip'];
const ANALYSIS_LIMIT = 10000, ANALYSIS_COUNTS = [10, 30, 50, 100, 1000], ANALYSIS_KEY = 'analysis:last', SCAN_KEY = 'analysis:scan';
const short = (s, n) => (String(s).length > n ? String(s).slice(0, n - 1) + '…' : String(s));
export const hasTier = (cur, min) => RANK.indexOf(cur) >= RANK.indexOf(min);

export async function watchView(page) {
  const d = await dialogs(page === 0);
  if (!d) return [panel('🛰 گروه‌های تحت نظر', ['خواندن فهرست گروه‌ها ناموفق بود.']), kb([btn('بازگشت', 's:acc', '')])];
  const groups = d.filter(c => c.k !== 'ch'), on = new Set((await watched()).map(w => w.cid));
  const rows = groups.slice(page * PAGE, page * PAGE + PAGE).map((c, i) => [btn(`${on.has(c.id) ? '☑️' : '⬜️'} ${short(c.t || c.id, 30)}`, `s:wgx:${page * PAGE + i}`, '')]);
  const nav = [];
  if (page > 0) nav.push(btn('◀️', `s:wg:${page - 1}`, ''));
  if ((page + 1) * PAGE < groups.length) nav.push(btn('▶️', `s:wg:${page + 1}`, ''));
  if (nav.length) rows.push(nav);
  rows.push([btn('بازگشت', 's:acc', '')]);
  return [panel('🛰 گروه‌های تحت نظر', ['گروه‌هایی که سلف در آن‌ها زنده کار می‌کند: پاسخ خودکار، خوشامد، ری‌اکشن و دستورهای تو (حداکثر ۱۰).', 'دستور خوشامد را داخل خود گروه بنویس: <code>خوشامد تنظیم سلام {نام_کاربر}</code> · <code>خوشامد روشن</code> · <code>خوشامد خاموش</code>', `انتخاب‌شده: ${on.size}`]), kb(...rows)];
}
async function pvWarn(chan) {
  const r = await useAccount('memberMe', { chat: chan });
  if (!r.ok) return ['⚠️ بررسی عضویت اکانت در کانال ممکن نشد؛ یوزرنیم کانال را چک کن.'];
  return r.r.member ? [] : ['⚠️ اکانت واردشده عضو این کانال نیست؛ تا عضو نشود قفل کار نمی‌کند.'];
}
export async function pvView() {
  const g = await pvGateCfg(), nx = Number((await get('SELECT COUNT(*) AS n FROM pvx'))?.n || 0);
  return [panel('🔒 جوین اجباری پیوی', [`وضعیت: ${g.on ? '🟢 روشن' : '⚪️ خاموش'}`, `کانال: ${g.chan ? esc(g.chan) : 'ثبت نشده'}`, `✅ معافی‌ها: ${nx} نفر`, ...(g.chan ? await pvWarn(g.chan) : []), 'هر کس در پیوی اکانتت پیام بدهد و عضو کانال نباشد، پیامش پاک می‌شود و لینک کانال را می‌گیرد. اکانت واردشده باید عضو کانال باشد؛ برای معافیت یک نفر در پیوی او بنویس: <code>معاف</code>.']),
    kb([btn(g.on ? '⏸ خاموش کن' : '▶️ روشن کن', 's:pvgt', g.on ? '' : 'success')], [btn('✏️ کانال', 's:pvgc', ''), btn('✏️ متن پیام', 's:pvgx', '')], ...(nx ? [[btn('🧹 پاک کردن معافی‌ها', 's:pvgk', '')]] : []), [btn('بازگشت', 's:tools', '')])];
}
export async function analysisView(page = 0) {
  const has = !!(await kvGet(ANALYSIS_KEY))?.result;
  const d = await dialogs(page === 0), groups = (d || []).filter(c => c.k !== 'ch');
  const rows = [[btn('🔍 آنالیز با لینک/آیدی', 's:anask', 'success'), ...(has ? [btn('📋 آخرین نتیجه', 's:anres', '')] : [])]];
  for (const [i, c] of groups.slice(page * PAGE, page * PAGE + PAGE).entries()) rows.push([btn(short(c.t || c.id, 34), `s:anx:${page * PAGE + i}`, '')]);
  const nav = [];
  if (page > 0) nav.push(btn('◀️', `s:an:${page - 1}`, ''));
  if ((page + 1) * PAGE < groups.length) nav.push(btn('▶️', `s:an:${page + 1}`, ''));
  if (nav.length) rows.push(nav);
  rows.push([btn('🔙 بازگشت', 's:tabchi', '')]);
  return [panel('🔍 سندر و آنالیز', ['یکی از گروه‌های اکانتت را از فهرست بزن، یا «آنالیز با لینک/آیدی» را بزن و لینک، @یوزرنیم، آیدی یا یک پیام فورواردشده از گروه را بفرست.', '۱) فعال‌های ۷ روز گذشته (جدیدترین اول) • ۲) 📨 سندر ارسال/فوروارد همگانی (Pro Max) • ۳) 💎 تشخیص Premium و Gift‌دار (VIP)', '⚠️ خواندن تاریخچه ممکن است محدودیت موقت تلگرام بیاورد.', d ? `گروه‌های اکانت: ${groups.length}` : 'فهرست گروه‌ها خوانده نشد؛ با لینک/آیدی آنالیز کن.'].filter(Boolean)), kb(...rows)];
}
export const analysisHome = () => analysisView(0);
const when = ts => {
  const h = Math.max(0, Math.round((Date.now() / 1000 - Number(ts || 0)) / 3600));
  return h < 1 ? 'الان' : h < 48 ? `${h} ساعت پیش` : `${Math.round(h / 24)} روز پیش`;
};
async function analysisResult(page = 0) {
  const saved = await kvGet(ANALYSIS_KEY);
  if (!saved?.result) return [panel('📊 آنالیز گروه', ['نتیجه‌ای برای نمایش نیست؛ دوباره یک گروه را آنالیز کن.']), kb([btn('انتخاب گروه', 's:an:0', '')])];
  const { title, result, selected = 30, groupIndex = 0 } = saved;
  const total = Number(result.total || 0), days = Number(result.days || 7), top = Array.isArray(result.top) ? result.top : [];
  const visible = top.slice(0, selected), pages = Math.max(1, Math.ceil(visible.length / RESULT_PAGE));
  const p = Math.max(0, Math.min(Number(page) || 0, pages - 1));
  const lines = [
    `پیام‌های بررسی‌شده: ${total.toLocaleString('en-US')} · بازه: ${days} روز${result.partial ? ' (ناقص: تلگرام سرعت را محدود کرد؛ بعداً دوباره بزن)' : ''}`,
    `اعضای فعال شناسایی‌شده: ${top.length.toLocaleString('en-US')} · نمایش: ${Math.min(selected, top.length)} نفر`,
    'مرتب‌سازی: جدیدترین فعالیت در ابتدای فهرست',
    ''
  ];
  for (let i = p * RESULT_PAGE; i < Math.min((p + 1) * RESULT_PAGE, visible.length); i++) {
    const u = visible[i] || {};
    const name = esc(short(u.name || u.id || 'کاربر', 34));
    const username = u.username ? ` @${esc(u.username)}` : '';
    const count = Number(u.n ?? u.count ?? 0);
    lines.push(`${i + 1}. ${u.premium ? '💎 ' : ''}${name}${username} — ${count} پیام · ${when(u.last)}`);
  }
  if (!visible.length) lines.push('پیامی از اعضا پیدا نشد.');
  lines.push('', `صفحه ${p + 1} از ${pages}`);
  const cb = (n, st) => btn(`${selected === n ? '✔ ' : ''}${n} نفر`, `s:ann:${n}`, st);
  const countRows = [[cb(10, 'success'), cb(30, 'primary')], [cb(100, 'danger'), cb(50, 'danger')], [btn(`${selected === 1000 ? '✔ ' : ''}1000 (خطر از دست رفتن اکانت)`, 's:ann:1000', '')]];
  const scan = await kvGet(SCAN_KEY);
  const nav = [];
  if (p > 0) nav.push(btn('◀️ قبلی', `s:anp:${p - 1}`, ''));
  if (p + 1 < pages) nav.push(btn('بعدی ▶️', `s:anp:${p + 1}`, ''));
  const rows = [...countRows];
  if (nav.length) rows.push(nav);
  rows.push([btn('🔄 آنالیز دوباره', 's:anx:saved', '')]);
  rows.push([btn('📨 سندر ارسال', 's:bcast:send', ''), btn('🔁 سندر فوروارد', 's:bcast:fwd', '')]);
  rows.push([btn(scan ? '💎 نتیجه تشخیص Premium/Gift' : '💎 تشخیص Premium و Gift', 's:scanrun', '')], [btn('🔍 گروه دیگر', 's:an:0', '')]);
  return [panel(`📊 ${esc(title || 'گروه')}`, lines), kb(...rows)];
}
export async function analysisRunChat(c) {
  const r = await useAccount('analyze', { k: c.k, id: c.id, h: c.h, max: ANALYSIS_LIMIT, days: 7 });
  if (!r.ok) return [panel('📊 آنالیز', [`ناموفق: ${esc(humanErr(r.error))}`]), kb([btn('بازگشت', 's:an:0', '')])];
  await kvSet(ANALYSIS_KEY, { title: c.t || c.id, result: r.r, selected: 30, groupIndex: 'saved', chat: { k: c.k, id: c.id, h: c.h, t: c.t } }, 3600);
  return analysisResult(0);
}
export async function analysisRun(idx) {
  const d = await dialogs(false);
  const c = idx === 'saved' ? (await kvGet(ANALYSIS_KEY))?.chat : (d || []).filter(x => x.k !== 'ch')[idx];
  if (!c) return [panel('📊 آنالیز', ['فهرست منقضی شد؛ دوباره باز کن.']), kb([btn('بازگشت', 's:an:0', '')])];
  const r = await useAccount('analyze', { k: c.k, id: c.id, h: c.h, max: ANALYSIS_LIMIT, days: 7 });
  if (!r.ok) return [panel('📊 آنالیز', [`ناموفق: ${esc(humanErr(r.error))}`]), kb([btn('بازگشت', 's:an:0', '')])];
  await kvSet(ANALYSIS_KEY, { title: c.t || c.id, result: r.r, selected: 30, groupIndex: idx, chat: { k: c.k, id: c.id, h: c.h, t: c.t } }, 3600);
  return analysisResult(0);
}
async function analysisTargets() {
  const saved = await kvGet(ANALYSIS_KEY);
  if (!saved?.result?.top) return [];
  const top = saved.result.top;
  const me = String(await meId());
  return top.filter(u => String(u.id) !== me).slice(0, saved.selected || 30).map(u => Number(u.id)).filter(Number.isSafeInteger);
}
async function accountTargets(ids) {
  const saved = await kvGet(ANALYSIS_KEY);
  const byId = new Map((saved?.result?.top || []).map(u => [String(u.id), u]));
  return ids.map(uid => {
    const u = byId.get(String(uid));
    return u ? { uid: Number(uid), hash: String(u.hash || '') } : null;
  }).filter(Boolean);
}
async function scanResult() {
  const s = await kvGet(SCAN_KEY);
  if (!s) return analysisResult(0);
  const pr = s.premium || [], gf = s.gift || [], both = [...new Set([...pr, ...gf])];
  const lines = ['💎 نتیجه تشخیص کاربران', `بررسی‌شده: ${s.checked || 0} نفر`,
    `⭐ Telegram Premium: ${pr.length}`, `🎁 دارای گیفت عمومی: ${gf.length}`, `🎯 مجموع بدون تکرار: ${both.length}`];
  if (s.unknown) lines.push(`❔ ${s.unknown} نفر قابل تشخیص نبودند (حریم خصوصی یا محدودیت تلگرام).`);
  lines.push('', 'مخاطب را انتخاب کن و سپس پیام یا محتوای موردنظر را بفرست.');
  return [panel('💎 تشخیص Premium و Gift', lines),
    kb([btn(`💎 سندر ارسال به Premium (${pr.length})`, 's:sbc:pr:send'), btn(`🎁 سندر ارسال به Giftدار (${gf.length})`, 's:sbc:gf:send')],
       [btn(`🎯 سندر ارسال به هر دو (${both.length})`, 's:sbc:all:send')],
       [btn('🔁 سندر فوروارد به Premium', 's:sbc:pr:fwd'), btn('🔁 سندر فوروارد به Giftدار', 's:sbc:gf:fwd')],
       [btn('🔁 سندر فوروارد به هر دو', 's:sbc:all:fwd')], [btn('بازگشت', 's:anres')])];
}
async function startBroadcast(q, mode, ids, scan = false, tierOf = async () => 'normal') {
  if (!ids.length) { await answer(q, 'کاربری برای ارسال وجود ندارد.', true); return true; }
  const min = scan ? 'vip' : 'promax';
  if (!hasTier(await tierOf(q.from.id), min)) {
    await answer(q, scan ? 'تشخیص و ارسال هدفمند از پلن VIP است.' : 'سندر از پلن Pro Max به بالاست.', true); return true;
  }
  const turbo = Number((await kvGet(ANALYSIS_KEY))?.selected || 0) >= 1000, users = (await accountTargets(ids)).filter(u => u.hash && u.hash !== '0');
  if (!users.length) { await answer(q, 'برای این کاربران access hash قابل استفاده نیست؛ دوباره گروه را آنالیز کن.', true); return true; }
  if (!q.message) { // پنل داخل چت اکانت باز شده: پیام را همان‌جا بفرست (مثل پایتون)
    await kvSet('bcw', { mode, users, scan, turbo, ts: Date.now() }, 600); await answer(q);
    await edit(q, panel(mode === 'fwd' ? '🔁 سندر فوروارد' : '📨 سندر ارسال', [`${users.length} نفر انتخاب شد.`, mode === 'fwd' ? 'همین‌جا (در همین چت) پیامی را که می‌خواهی فوروارد شود بفرست یا روی آن ریپلای کن و «همین» بنویس.' : 'همین‌جا (در همین چت) پیام یا بنر را بفرست؛ برای کپی پیام قبلی روی آن ریپلای کن و «همین» بنویس.', '«لغو» = انصراف (۱۰ دقیقه فرصت داری).']), kb([btn('❌ لغو', 's:bcx', 'danger')]));
    return true;
  }
  await kvSet(`st:${q.from.id}`, { a: 'ac_bcast', mode, ids, users, scan, turbo, ts: Date.now() });
  await answer(q);
  await send(q.message.chat.id, mode === 'fwd'
    ? '🔁 پیام موردنظر را همین‌جا فوروارد کن یا روی پیام ریپلای کن و «همین» بفرست. «لغو» = انصراف.'
    : '📨 پیام یا رسانه‌ای را که باید به پیوی افراد برسد همین‌جا بفرست؛ برای کپی‌کردن پیام قبلی روی آن ریپلای کن و «همین» بفرست. «لغو» = انصراف.');
  return true;
}
export async function acctCallback(q, deps) {
  const [, act, arg, arg2] = String(q.data || '').split(':');
  if (['an', 'anl', 'anask', 'anx', 'anp', 'ann', 'anres', 'scanrun', 'scan', 'bcast', 'bcx', 'sbc', 'rxall'].includes(act)) {
    if (q.from.id !== ownerId()) { await answer(q, 'فقط سازندهٔ ربات.', true); return true; }
    if (['an','anl','anask','anx','anp','ann','anres'].includes(act) && !hasTier(await deps.tierOf(q.from.id), 'pro')) { await answer(q, 'آنالیز گروه از پلن Pro به بالاست.', true); return true; }
        if (act === 'scanrun') {
      if (!hasTier(await deps.tierOf(q.from.id), 'vip')) { await answer(q, 'تشخیص Premium و Gift فقط در پلن VIP فعال است.', true); return true; }
      const saved = await kvGet(ANALYSIS_KEY), ids = await analysisTargets();
      if (!saved?.result || !ids.length) { await answer(q, 'اول یک گروه را آنالیز کن.', true); return true; }
      await answer(q, `در حال بررسی ${ids.length} نفر…`);
      const rows = saved.result.top.map(u => [Number(u.id), { premium: !!u.premium }]).filter(([id]) => Number.isSafeInteger(id));
      const users = await accountTargets(ids);
      const r = await useAccount('scanUsers', { rows, uids: ids, users });
      if (!r.ok) { await send(q.message.chat.id, `تشخیص ناموفق: ${esc(humanErr(r.error))}`); return true; }
      await kvSet(SCAN_KEY, r.r, 3600); const [t,k] = await scanResult(); await edit(q,t,k); return true;
    }
    if (act === 'rxall') {
      await kvSet(`st:${q.from.id}`, { a: 'ac_rxlink' }, 300);
      await answer(q);
      await send(q.message.chat.id, '💟 لینک پست کانال یا گروه را بفرست.\nبعد از آن یک ایموجی معمولی انتخاب می‌کنی و همان واکنش از همهٔ اکانت‌های متصل ارسال می‌شود.\n«لغو» = انصراف.');
      return true;
    }
    if (act === 'anres') { await answer(q); const [t,k] = await analysisResult(0); await edit(q,t,k); return true; }
    if (act === 'bcx') { await kvDel('bcw'); await answer(q, 'لغو شد.'); const [t, k] = await analysisResult(0); await edit(q, t, k); return true; }
    if (act === 'bcast') { const ids = await analysisTargets(); return startBroadcast(q, arg === 'fwd' ? 'fwd' : 'send', ids, false, deps.tierOf); }
    if (act === 'sbc') {
      if (!hasTier(await deps.tierOf(q.from.id), 'vip')) { await answer(q, 'ارسال هدفمند به Premium/Giftدار فقط در پلن VIP است.', true); return true; }
      const s = await kvGet(SCAN_KEY); if (!s) { await answer(q, 'اول تشخیص را اجرا کن.', true); return true; }
      const ids = arg === 'pr' ? s.premium : arg === 'gf' ? s.gift : [...new Set([...(s.premium||[]), ...(s.gift||[])])];
      return startBroadcast(q, String(q.data).endsWith(':fwd') ? 'fwd' : 'send', ids, true, deps.tierOf);
    }
    if (act === 'an' || act === 'anl') { await answer(q); const [t, k] = await analysisView(Number(arg) || 0); await edit(q, t, k); return true; }
    if (act === 'anask') {
      await kvSet(`st:${q.from.id}`, { a: 'ac_anref' }, 180); await answer(q);
      await send(q.message.chat.id, '🔍 <b>گروه برای آنالیز</b>\nلینک گروه (یا لینک یک پیام داخلش)، @یوزرنیم، آیدی عددی یا یک پیام فورواردشده از گروه را همین حالا بفرست (تا ۳ دقیقه).\nفقط همین گروه خوانده می‌شود. «لغو» = انصراف'); return true;
    }
    if (act === 'anx') {
      await answer(q, 'در حال بررسی تاریخچهٔ گروه…');
      const [t, k] = await analysisRun(arg === 'saved' ? 'saved' : Number(arg)); await edit(q, t, k); return true;
    }
    if (act === 'ann') {
      const n = ANALYSIS_COUNTS.includes(Number(arg)) ? Number(arg) : 30;
      if (n === 1000 && arg2 !== 'y') {
        await answer(q);
        await edit(q, panel('⚠️ ارسال به ۱۰۰۰ نفر', ['این حالت <b>بدون هیچ مکث و محدودیتی</b> و تا جای ممکن همزمان به ۱۰۰۰ نفر می‌فرستد.', '🚨 <b>خطر: ممکن است تلگرام اکانتت را محدود، مسدود یا برای همیشه از بین ببرد.</b>', 'مسئولیت کامل با خودت است. مطمئنی؟']), kb([btn('✅ تأیید، ۱۰۰۰ نفر', 's:ann:1000:y', 'danger')], [btn('❌ انصراف', 's:anres', '')]));
        return true;
      }
      await answer(q);
      const saved = await kvGet(ANALYSIS_KEY);
      if (saved) await kvSet(ANALYSIS_KEY, { ...saved, selected: n }, 3600);
      const [t, k] = await analysisResult(0); await edit(q, t, k); return true;
    }
    await answer(q);
    const [t, k] = await analysisResult(Number(arg) || 0); await edit(q, t, k); return true;
  }
  if (!['wg', 'wgx', 'arsc', 'pvg', 'pvgt', 'pvgc', 'pvgx', 'pvgk', 'acp'].includes(act)) return false;
  if (q.from.id !== ownerId()) { await answer(q, 'فقط سازندهٔ ربات.', true); return true; }
  const show = async v => { const [t, k] = await v; await edit(q, t, k); };
  if (act === 'wg') { await answer(q); await show(watchView(Number(arg) || 0)); return true; }
  if (act === 'wgx') {
    const d = await dialogs(false); const groups = (d || []).filter(c => c.k !== 'ch'); const c = groups[Number(arg)];
    const e = c ? await toggleWatch(c) : 'فهرست منقضی شد.'; await answer(q, e, !!e); await show(watchView(Math.floor(Number(arg) / PAGE))); return true;
  }
  if (act === 'arsc') {
    const cur = await getS('ar_scope', 'all'), i = SCOPES.findIndex(s => s[0] === cur), nx = SCOPES[(i + 1) % SCOPES.length];
    await putS('ar_scope', nx[0]); await answer(q, `پاسخ خودکار: ${nx[1]}`); await show(deps.panel()); return true;
  }
  if (act === 'acp') { await putS('acl_paused', (await getS('acl_paused', '0')) === '1' ? '0' : '1'); await answer(q); await show(deps.panel()); return true; }
  if (['pvg', 'pvgt', 'pvgc', 'pvgx', 'pvgk'].includes(act) && !hasTier(await deps.tierOf(q.from.id), 'pro')) { await answer(q, 'جوین اجباری پیوی از پلن Pro به بالاست.', true); return true; }
  if (act === 'pvg') { await answer(q); await show(pvView()); return true; }
  if (act === 'pvgk') { await run('DELETE FROM pvx'); await answer(q, 'معافی‌ها پاک شد.'); await show(pvView()); return true; }
  if (act === 'pvgt') {
    const g = await pvGateCfg();
    if (!g.on && !g.chan) { await answer(q, 'اول کانال را ثبت کن.', true); return true; }
    await putS('pv_on', g.on ? '0' : '1'); await answer(q); await show(pvView()); return true;
  }
  await kvSet(`st:${q.from.id}`, { a: act === 'pvgc' ? 'pvchan' : 'pvtext' }); await answer(q);
  await send(q.message.chat.id, act === 'pvgc' ? 'یوزرنیم کانال را بفرست (مثل @mychannel).' : 'متن پیام «اول عضو شو» را بفرست (برای پیش‌فرض بنویس: پیش‌فرض).');
  return true;
}
export async function acctMessage(m, state) {
  if (!state?.a || !['pvchan', 'pvtext', 'ac_bcast', 'ac_anref', 'ac_rxlink', 'ac_rxemoji'].includes(state.a) || m.from.id !== ownerId()) return false;
  const text = String(m.text || '').trim();
  if (state.a === 'ac_rxlink') {
    if (/^(لغو|cancel)$/i.test(text)) { await kvDel(`st:${m.from.id}`); await send(m.chat.id, 'عملیات ری‌اکشن لغو شد.'); return true; }
    if (!/(?:t\.me|telegram\.me)\/(?:c\/\d+\/\d+|[A-Za-z][A-Za-z0-9_]{3,}\/\d+)/i.test(text)) {
      await send(m.chat.id, 'لینک معتبر یک پست تلگرام بفرست؛ مثل https://t.me/channel/123 یا https://t.me/c/123456/789.');
      return true;
    }
    const mt = /(?:t\\.me|telegram\\.me)\\/(?:c\\/(\\d+)|([A-Za-z][A-Za-z0-9_]{3,31}))\\/(\\d+)/i.exec(text);
    const chat = mt?.[1] ? '-100' + mt[1] : mt?.[2], msg = Number(mt?.[3]);
    let custom = [];
    if (chat && msg) { try { custom = (await probePoolAccounts(chat, msg)).custom || []; } catch { /* ایموجی معمولی همچنان قابل انتخاب است */ } }
    await kvSet(`st:${m.from.id}`, { a: 'ac_rxemoji', link: text, custom }, 300);
    const choices = custom.slice(0, 20).map((x, i) => `${i + 1}) 👑 ${String(x.alt || 'ایموجی سفارشی').slice(0, 18)} · ${x.count || 0}`);
    await send(m.chat.id, ['حالا ایموجی معمولی بفرست؛ یا شمارهٔ یکی از ری‌اکشن‌های سفارشیِ از قبل موجود روی پست را بفرست:', ...choices, 'برای لغو بنویس «لغو».'].join('\\n'));
    return true;
  }
  if (state.a === 'ac_rxemoji') {
    if (/^(لغو|cancel)$/i.test(text)) { await kvDel(`st:${m.from.id}`); await send(m.chat.id, 'عملیات ری‌اکشن لغو شد.'); return true; }
    const pick = /^(?:پرمیوم\\s*)?(\\d{1,2})$/i.exec(text);
    const chosen = pick ? state.custom?.[Number(pick[1]) - 1] : null;
    if (pick && !chosen?.id) { await send(m.chat.id, 'شمارهٔ ری‌اکشن پرمیوم معتبر نیست؛ یکی از شماره‌های فهرست را بفرست یا یک ایموجی معمولی انتخاب کن.'); return true; }
    await kvDel(`st:${m.from.id}`);
    await send(m.chat.id, '⏳ در حال ارسال واکنش از اکانت‌های متصل…');
    const r = await reactAllAccounts(state.link, chosen ? { custom: String(chosen.id) } : text);
    const lines = [`اکانت‌های بررسی‌شده: ${r.total}`, `✅ موفق: ${r.ok.length}`];
    for (const a of r.ok) lines.push(`• ${esc(a.label)}`);
    lines.push(`❌ ناموفق: ${r.failed.length}`);
    for (const a of r.failed) lines.push(`• ${esc(a.label)} — ${esc(a.error)}`);
    if (!r.total) lines.push('هیچ اکانت متصل و آماده‌ای پیدا نشد.');
    lines.push('', chosen ? 'ری‌اکشن سفارشیِ موجود روی پست امتحان شد؛ نتیجهٔ هر اکانت جداگانه گزارش شده.' : 'این عملیات فقط ایموجی معمولی فرستاد. واکنش پولی Stars در این بخش پشتیبانی نمی‌شود.');
    await send(m.chat.id, lines.join('\n'));
    return true;
  }
  if (state.a === 'ac_anref') {
    if (/^(لغو|cancel)$/i.test(text)) { await kvDel(`st:${m.from.id}`); const [t, k] = await analysisHome(); await send(m.chat.id, t, k); return true; }
    const c = await resolveInput(m); if (c.err) { await send(m.chat.id, '⚠️ ' + c.err); return true; }
    if (c.k === 'u') { await send(m.chat.id, 'آنالیز فقط برای گروه است.'); return true; }
    await kvDel(`st:${m.from.id}`); await send(m.chat.id, `⏳ در حال بررسی «${esc(c.t || c.id)}»… (ممکن است تا یک دقیقه طول بکشد)`);
    const [t, k] = await analysisRunChat(c); await send(m.chat.id, t, k); return true;
  }
  if (state.a === 'ac_bcast') {
    if (text === 'لغو') { await kvDel(`st:${m.from.id}`); await send(m.chat.id, 'ارسال لغو شد.'); return true; }
    let ref;
    if (state.mode === 'fwd') {
      const src = text === 'همین' && m.reply_to_message ? m.reply_to_message : m;
      ref = { chat_id: src.chat.id, message_id: src.message_id };
    } else {
      const src = text === 'همین' && m.reply_to_message ? m.reply_to_message : m;
      const stashed = await useAccount('stash', { chat_id: src.chat.id, message_id: src.message_id });
      if (!stashed.ok) { await send(m.chat.id, `ذخیره پیام ناموفق بود: ${esc(String(stashed.error).slice(0,100))}`); return true; }
      ref = { chat_id: stashed.r.chat_id, message_id: stashed.r.message_id };
    }
    await kvDel(`st:${m.from.id}`);
    await send(m.chat.id, `🚀 ارسال ${state.mode === 'fwd' ? 'فوروارد' : 'کپی'} به ${state.ids.length} نفر شروع شد. فاصله ارسال مطابق محدودیت‌های اکانت رعایت می‌شود.`);
    const r = await useAccount('broadcast', { mode: state.mode, ref, uids: state.ids, users: state.users || [], scan: !!state.scan, turbo: !!state.turbo });
    if (!r.ok) await send(m.chat.id, `ارسال ناموفق: ${esc(humanErr(r.error))}`);
    return true;
  }
  if (!text) return false;
  if (state.a === 'pvchan') {
    const mm = /^(?:https?:\/\/)?(?:t\.me\/)?@?([A-Za-z0-9_]{4,32})\/?$/.exec(text);
    if (!mm) { await send(m.chat.id, 'یوزرنیم معتبر بفرست (مثل @mychannel).'); return true; }
    await putS('pv_chan', mm[1]);
  } else await putS('pv_text', text === 'پیش‌فرض' ? '' : text.slice(0, 800));
  await kvDel(`st:${m.from.id}`);
  const [t, k] = await pvView(); await send(m.chat.id, t, k); return true;
}
