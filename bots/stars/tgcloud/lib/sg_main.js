// روتر استارز گیر.
import * as C from './sg_core.js';
import * as U from './sg_user.js';
import * as A from './sg_owner.js';
import { answer, send, all, now, getS, putS, run, gc } from './kit.js';
export async function janitor() {
  const t = now(), last = Number(await getS('_jan_at', '0')) || 0; if (t - last < 60) return;
  if (!(await all("INSERT INTO settings(key,value) VALUES('_jan_at',:t) ON CONFLICT(key) DO UPDATE SET value=:t WHERE CAST(settings.value AS INTEGER)=:l RETURNING key", { t: String(t), l: last })).length) return;
  await C.sweepCampaigns(); await run('DELETE FROM kv WHERE until>0 AND until<:t', { t });
}
const ctxOf = (from, chat) => ({ uid: from.id, chat, from });
export async function onMessage(m) {
  if (!m.chat || m.chat.type !== 'private' || !m.from || m.from.is_bot) return; await janitor();
  const c = ctxOf(m.from, m.chat.id), text = (m.text || '').trim(); c.m = m;
  const u = await C.user(c.uid); if (u?.banned && !C.isOwner(c.uid)) return send(c.chat, '⛔ دسترسی تو به این ربات بسته شده است.');
  const st = /^\/start(?:@\w+)?(?:\s+(\S+))?$/.exec(text); if (st) return U.start(c, st[1] || '');
  if (!u) await C.upsertUser(m.from); else await run('UPDATE users SET last_seen=:t WHERE user_id=:i', { t: now(), i: c.uid });
  if (m.contact) return U.contact(c, m); if (m.chat_shared && await U.spChatShared(c, m)) return;
  if (/^\/(panel|admin)(@\w+)?$/.test(text) && C.isOwner(c.uid)) { await U.stClear(c.uid); const [t, k] = await A.homeView(); return send(c.chat, t, k); }
  if (/^\/(menu|home)(@\w+)?$/.test(text)) { await U.stClear(c.uid); return U.home(c); }
  if (await A.adminText(c, m)) return; if ((await U.onText(c, m)) !== false) return;
  const p = await U.accessProblem(c.uid); if (p) return send(c.chat, ...p); return U.home(c);
}
export async function onCallback(q) {
  if (!q.message || !q.data) return answer(q); await janitor(); const c = ctxOf(q.from, q.message.chat.id); c.q = q;
  if (!(await C.user(c.uid))) await C.upsertUser(q.from); const u = await C.user(c.uid); if (u.banned && !C.isOwner(c.uid)) return answer(q, '⛔ دسترسی بسته است.', true);
  const a = q.data.split(':')[0];
  if (a === 'o' || ['op', 'or'].includes(a)) { if (!C.isOwner(c.uid)) return answer(q, '⛔', true); q.data = a === 'o' ? q.data : 'o:' + q.data; return A.adminCb(c); }
  if ((await U.onCb(c)) === false) await answer(q);
}
export async function onBusinessConnection(bc) {
  if (!bc?.user || bc.user.id !== C.ownerId()) return;
  if (bc.is_enabled) { await putS('business_connection_id', bc.id); await C.notifyOwner('🔗 <b>حساب Business وصل شد ✅</b>' + (bc.rights?.can_transfer_and_upgrade_gifts ? '' : '\n⚠️ مجوز «انتقال و ارتقای گیفت‌ها» روشن نیست؛ انتقال خودکار NFT کار نمی‌کند.')); }
  else if ((await getS('business_connection_id', '')) === bc.id) { await putS('business_connection_id', ''); await C.notifyOwner('🔗 اتصال Business قطع شد؛ تحویل خودکار NFT غیرفعال است.'); }
}
export async function onBusinessMessage(msg) {
  if (!msg?.from || msg.from.id === C.ownerId()) return; const g = msg.unique_gift || msg.gift; if (!g) return;
  const w = await all("SELECT id FROM sponsors WHERE user_id=:u AND status='approved' AND gift_received=0 ORDER BY id LIMIT 1", { u: msg.from.id }); if (!w.length) return;
  const p = await C.activateSponsor(w[0].id, g.owned_gift_id || null); if (p) await C.notifyOwner(`🎁 گیفت اسپانسر #${w[0].id} رسید و در فروشگاه فعال شد.`);
}
