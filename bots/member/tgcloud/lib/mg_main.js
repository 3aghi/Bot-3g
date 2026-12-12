// روتر اصلی ممبرگیر.
import * as C from './mg_core.js';
import * as S from './mg_star.js';
import * as U from './mg_user.js';
import * as A from './mg_admin.js';
import { accountMessage, accountCallback, accountView, hasCreds } from './account.js';
import { edit } from './kit.js';
const { all, get, run, now, send, answer, getS, kvGet, kvSet } = C;

export async function janitor() {
  const t = now(), last = Number(await getS('_jan_at', '0')) || 0; if (t - last < 120) return;
  if (!(await all("INSERT INTO settings(key,value) VALUES('_jan_at',:t) ON CONFLICT(key) DO UPDATE SET value=:t WHERE CAST(settings.value AS INTEGER)=:l RETURNING key", { t: String(t), l: last })).length) return;
  for (const o of await all("SELECT id,expire_refund FROM orders WHERE status='open' AND expires_at>0 AND expires_at<=:t LIMIT 20", { t })) await C.cancelOrder(o.id, 'expired', '⏳ مهلت آگهی تمام شد.', !!o.expire_refund);
  await run('DELETE FROM kv WHERE until>0 AND until<:t', { t });
}
/** کار دوره‌ای میزبان (هر دقیقه): مهلت آگهی‌ها، شارژ خودکار TON، ادامهٔ ارسال همگانی. */
export async function tick() {
  try { await janitor(); } catch {}
  try { await U.tonPoll(); } catch {}
  try { await A.bcAuto(); } catch {}
  try { await S.starTick(); } catch {}
  return true;
}
export async function onReactionCount(u) { await S.onReactionCount(u); }
export async function onChatMember(u) { await C.recordJoin(u); }
export async function onMyChatMember(u) { await C.botChatChange(u); }
export async function onMessage(m) {
  if (!m.chat || m.chat.type !== 'private' || !m.from || m.from.is_bot) return;
  await janitor();
  const c = { uid: m.from.id, chat: m.chat.id, m }, text = (m.text || '').trim();
  if (await C.isBanned(c.uid)) return;
  if (await accountMessage(m)) return;
  if (m.contact) return U.onContact(c, m);
  if (/^\/start(\s|$)/.test(text)) return U.start(c, m);
  if (!(await C.user(c.uid))) await C.upsert(m.from);
  if (/^\/(panel|admin)(@\w+)?$/.test(text) && (await C.isAdmin(c.uid))) { await U.stClear(c.uid); const [t, k] = await A.homeView(); return send(c.chat, t, k); }
  if (/^\/(menu|home)(@\w+)?$/.test(text)) { const [t, k] = await U.homeScreen(c.uid); await U.stClear(c.uid); return send(c.chat, t, k); }
  if (await A.adminText(c, m)) return;
  if (m.text && (await S.starText_(c, m)) !== false) return;
  if ((await U.onText(c, m)) !== false) return;
  const [t, k] = await U.homeScreen(c.uid); return send(c.chat, t, k);
}
export async function onCallback(q) {
  if (!q.message || !q.data) return answer(q);
  await janitor();
  const c = { uid: q.from.id, chat: q.message.chat.id, q };
  const denied = C.planDenied(q.data); if (denied) return answer(q, denied, true);
  if (await accountCallback(q)) return;
  if (q.data === 'admin:acct') {
    if (q.from.id !== C.ownerId() || !(await hasCreds())) return answer(q, 'این بخش فقط برای مالک نسخهٔ حرفه‌ای است.', true);
    await answer(q); const [t, k] = await accountView('admin:home'); return edit(q, t, k);
  }
  if (q.data.startsWith('admin:')) return A.adminCb(c);
  if (!(await C.user(c.uid))) await C.upsert(q.from);
  if (q.data.startsWith('star:') && (await S.starCb(c))) return;
  if (!(await U.onCb(c))) return answer(q);
}
