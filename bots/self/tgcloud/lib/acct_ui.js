// پنل موتور زندهٔ اکانت: گروه‌های تحت نظر، دامنهٔ پاسخ خودکار، جوین اجباری PV، مکث سلف. فقط مالک.
import { ownerId, btn, kb, panel, send, edit, answer, kvSet, kvDel, getS, putS, esc } from './kit.js';
import { dialogs } from './tabchi.js';
import { watched, toggleWatch, pvGateCfg, SCOPES } from './acct.js';

const PAGE = 8, RANK = ['normal', 'pro', 'promax', 'vip'];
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
export async function pvView() {
  const g = await pvGateCfg();
  return [panel('🔒 جوین اجباری پیوی', [`وضعیت: ${g.on ? '🟢 روشن' : '⚪️ خاموش'}`, `کانال: ${g.chan ? esc(g.chan) : 'ثبت نشده'}`, 'هر کس در پیوی اکانتت پیام بدهد و عضو کانال نباشد، پیامش پاک می‌شود و لینک کانال را می‌گیرد. اکانت واردشده باید عضو کانال باشد؛ برای معافیت یک نفر در پیوی او بنویس: <code>معاف</code>.']),
    kb([btn(g.on ? '⏸ خاموش کن' : '▶️ روشن کن', 's:pvgt', g.on ? '' : 'success')], [btn('✏️ کانال', 's:pvgc', ''), btn('✏️ متن پیام', 's:pvgx', '')], [btn('بازگشت', 's:acc', '')])];
}
export async function acctCallback(q, deps) {
  const [, act, arg] = String(q.data || '').split(':');
  if (!['wg', 'wgx', 'arsc', 'pvg', 'pvgt', 'pvgc', 'pvgx', 'acp'].includes(act)) return false;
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
  if (['pvg', 'pvgt', 'pvgc', 'pvgx'].includes(act) && !hasTier(await deps.tierOf(q.from.id), 'pro')) { await answer(q, 'جوین اجباری پیوی از پلن Pro به بالاست.', true); return true; }
  if (act === 'pvg') { await answer(q); await show(pvView()); return true; }
  if (act === 'pvgt') {
    const g = await pvGateCfg();
    if (!g.on && !g.chan) { await answer(q, 'اول کانال را ثبت کن.', true); return true; }
    await putS('pv_on', g.on ? '0' : '1'); await answer(q); await show(pvView()); return true;
  }
  await kvSet(`st:${q.from.id}`, { a: act === 'pvgc' ? 'pvchan' : 'pvtext' }); await answer(q);
  await send(q.message.chat.id, act === 'pvgc' ? 'یوزرنیم کانال را بفرست (مثل @mychannel).' : 'متن پیام «اول عضو شو» را بفرست (برای پیش‌فرض بنویس: <code>پیش‌فرض</code>).');
  return true;
}
export async function acctMessage(m, state) {
  if (!state?.a || !['pvchan', 'pvtext'].includes(state.a) || m.from.id !== ownerId()) return false;
  const text = String(m.text || '').trim(); if (!text) return false;
  if (state.a === 'pvchan') {
    const mm = /^(?:https?:\/\/)?(?:t\.me\/)?@?([A-Za-z0-9_]{4,32})\/?$/.exec(text);
    if (!mm) { await send(m.chat.id, 'یوزرنیم معتبر بفرست (مثل @mychannel).'); return true; }
    await putS('pv_chan', mm[1]);
  } else await putS('pv_text', text === 'پیش‌فرض' ? '' : text.slice(0, 800));
  await kvDel(`st:${m.from.id}`);
  const [t, k] = await pvView(); await send(m.chat.id, t, k); return true;
}
