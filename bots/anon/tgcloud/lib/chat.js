// جلسه‌های چت ناشناس دونفره (دوست‌یابی و بنفیت) + گزارش (پورت chat.py).
import { all, get, run, now, tg, tell, inSession, setst, user, rkb, RM, K, HOME_BTN, isForbidden, flood, addBlock } from './core.js';

export const BTN_END = '🛑 پایان چت', BTN_NEXT = '⏭ نفر بعدی', BTN_REP = '🚩 گزارش';
export const KB_D = rkb([BTN_END, BTN_REP]), KB_B = rkb([BTN_END, BTN_NEXT], [BTN_REP]);
export const CHAT_BTNS = [BTN_END, BTN_NEXT, BTN_REP];

export async function begin(a, b, kind, textA, textB) {
  const t = now();
  for (const [u, p] of [[a, b], [b, a]]) {
    await run('INSERT OR REPLACE INTO sessions(uid,peer,kind,ts) VALUES(:u,:p,:k,:t)', { u, p, k: kind, t });
    await setst(u, 'chat');
  }
  const k = kind === 'benefit' ? KB_B : KB_D;
  await tell(a, textA, k); await tell(b, textB, k);
}
export async function end(uid, byUser = true) {
  const s = await inSession(uid);
  if (!s) { const u = await user(uid); if (u && u.state === 'chat') await setst(uid); return null; }
  await run('DELETE FROM sessions WHERE uid IN (:a,:b)', { a: uid, b: s.peer });
  await setst(uid); await setst(s.peer);
  const home = K([HOME_BTN()]);
  await tell(uid, '🛑 چت تموم شد.', RM); await tell(uid, 'برای ادامه از منو استفاده کن 👇', home);
  if (byUser) { await tell(s.peer, '🛑 طرف مقابل چت رو تموم کرد.', RM); await tell(s.peer, 'برای ادامه از منو استفاده کن 👇', home); }
  return [s.peer, s.kind];
}
export async function relay(m) {
  const uid = m.from.id, s = await inSession(uid);
  if (!s) { await setst(uid); return false; }
  if (await flood(uid, 12, 6)) return true;
  const r = await tg('copyMessage', { chat_id: s.peer, from_chat_id: uid, message_id: m.message_id, protect_content: true });
  if (!r.ok) {
    if (isForbidden(r.err)) { await end(uid, false); await tell(uid, '⚠️ طرف مقابل ربات رو بلاک کرده؛ چت بسته شد.'); }
    else await tell(uid, '⚠️ این پیام ارسال نشد.');
  }
  return true;
}
export async function report(frm, target, kind) {
  await run('INSERT INTO reports(frm,target,kind,ts) VALUES(:f,:t,:k,:n)', { f: frm, t: target, k: kind, n: now() });
  await addBlock(frm, target);
  return Number((await get('SELECT COUNT(*) AS n FROM reports WHERE target=:t', { t: target })).n);
}
