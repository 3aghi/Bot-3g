// راهنمای سلف و ۴ پلن؛ متن و ساختار از self_help.py / r_help نسخهٔ پایتون (help_data.js تولیدشده از همان فایل)
import { btn, kb, panel, answer, edit, get, ownerId, now } from './kit.js';
import D from './help_data.js';
export const TIERS = ['normal', 'pro', 'promax', 'vip'];
const NAME = { normal: '🥉 Normal', pro: '🥈 Pro', promax: '🥇 Pro Max', vip: '👑 VIP' };
const TITLE = { normal: 'Normal', pro: 'Pro', promax: 'Pro Max', vip: '⭐ VIP' };
const rank = t => TIERS.indexOf(t);
const REMINDER = '📌 <b>یادآوری</b>: ابزارهای تبلیغاتی را با احترام به قوانین تلگرام و مخاطب استفاده کنید؛ پیام‌های مزاحم باعث ریپورت و محدودیت اکانت می‌شود.';
export function pages(tier, limit = 3400) {
  const blocks = [D.TIER_HEAD[tier], ...D.ORDER.filter(k => rank(D.F[k][0]) <= rank(tier)).map(k => D.F[k][1]), REMINDER];
  const out = []; let cur = '';
  for (const b of blocks) { if (cur && cur.length + b.length + 2 > limit) { out.push(cur); cur = b; } else cur = cur ? cur + '\n\n' + b : b; }
  return cur ? [...out, cur] : out;
}
async function subLine() {
  const u = await get('SELECT until FROM users WHERE uid=:u', { u: ownerId() });
  if (!u?.until) return '⏳ اشتراک: <b>بدون سقف</b>';
  const d = Math.ceil((u.until - now()) / 86400);
  return d > 0 ? `⏳ اشتراک: <b>${d} روز مانده</b> (تا ${new Date(u.until * 1000).toISOString().slice(0, 10)})` : '⏳ اشتراک: <b>منقضی شده</b>';
}
export async function helpMenu(cur = 'normal') {
  const rows = [[btn(NAME.normal, 's:help:p:normal:0', ''), btn(NAME.pro, 's:help:p:pro:0', '')], [btn(NAME.promax, 's:help:p:promax:0', ''), btn(NAME.vip, 's:help:p:vip:0', '')]];
  let row = [];
  for (const [k, t] of D.KEYS) { row.push(btn((rank(cur) >= rank(D.F[k][0]) ? '' : '🔒 ') + t, `s:help:f:${k}`, '')); if (row.length === 2) { rows.push(row); row = []; } }
  if (row.length) rows.push(row);
  rows.push([btn('🔙 بازگشت', 's:home', '')]);
  const txt = `${D.INTRO}\n\n🏷 پلن شما: <b>${TITLE[cur]}</b>\n${await subLine()}\n\nℹ️ در هر چتی بنویس <code>پنل</code> تا پنل باز شود؛ در ورودی متن، «لغو» را بفرست تا انصراف بدهی.`;
  return [txt, kb(...rows)];
}
export async function helpCallback(q, deps = {}) {
  const [, act, a1, a2, a3] = String(q.data || '').split(':');
  if (act !== 'help') return false;
  await answer(q);
  const cur = deps.tierOf ? await deps.tierOf(q.from.id) : 'normal';
  const tier = a1 === 'p' ? a2 : TIERS.includes(a1) ? a1 : '', pg = a1 === 'p' ? a3 : a2; // قالب قدیمی s:help:<tier>:<n> هم کار می‌کند
  if (TIERS.includes(tier)) {
    const ps = pages(tier), i = Math.max(0, Math.min(Number(pg) || 0, ps.length - 1)), nav = [];
    if (i > 0) nav.push(btn('◀️', `s:help:p:${tier}:${i - 1}`, '')); if (i < ps.length - 1) nav.push(btn('▶️', `s:help:p:${tier}:${i + 1}`, ''));
    await edit(q, `${ps[i]}\n\n🏷 پلن شما: <b>${TITLE[cur]}</b>${ps.length > 1 ? ` — صفحهٔ ${i + 1}/${ps.length}` : ''}`, kb(...(nav.length ? [nav] : []), [btn('🔙 بازگشت', 's:help', '')]));
    return true;
  }
  if (a1 === 'f' && D.F[a2]) {
    const need = D.F[a2][0], lock = rank(cur) >= rank(need) ? '' : `\n\n🔒 این قابلیت از پلن <b>${TITLE[need]}</b> به بالا باز است.`;
    await edit(q, `${D.F[a2][1]}${lock}\n\n${await subLine()}`, kb([btn('🔙 بازگشت', 's:help', '')]));
    return true;
  }
  const [t, k] = await helpMenu(cur); await edit(q, t, k);
  return true;
}
