// پنل کاربران مالک: جست‌وجو با آیدی عددی/یوزرنیم، دیدن موجودی و افزایش/کسر تون و استارز (حتی برای خود مالک).
import * as W from '../wallet/core.js';
import { db } from 'sdk';
import { eq } from 'sdk/db';
import { factoryUsers } from '../../schema.js';
import { get, run } from '../wallet/sql.js';
import { guard, ownerOnly, err, audit, tell, esc, OWNER } from './guard.js';

async function resolve(q, actor) {
  if (String(q).trim() === 'me') return Number(actor);
  q = String(q || '').trim().replace(/^@/, '').replace(/^(?:https?:\/\/)?t\.me\//i, '');
  if (!q) err('آیدی عددی یا یوزرنیم را وارد کن.');
  if (/^\d{4,15}$/.test(q)) return Number(q);
  let u = null;
  try { u = (await db.select().from(factoryUsers).limit(5000).all()).find(x => String(x.username || '').toLowerCase() === q.toLowerCase()); } catch { /* جدول در دسترس نیست */ }
  if (!u) err('کاربری با این یوزرنیم پیدا نشد؛ آیدی عددی را بزن.');
  return Number(u.telegramId);
}
async function view(uid) {
  const u = await W.user(uid); let f = null;
  try { [f] = await db.select().from(factoryUsers).where(eq(factoryUsers.telegramId, String(uid))).limit(1).all(); } catch { /* اختیاری */ }
  if (!u && uid !== OWNER) err('این کاربر هنوز ربات را استارت نکرده است.');
  const b = await W.balances(uid);
  let g3 = 0; try { g3 = Number((await get('SELECT bal FROM g3_bal WHERE user_id=:u', { u: uid }))?.bal || 0); } catch { /* جدول نیست */ }
  const hist = (await W.history(uid, 8)).map(r => ({ at: String(r.created_at).slice(0, 16).replace('T', ' '), kind: r.kind, cur: r.cur, amount: r.amount > 0 ? W.human(r.cur, r.amount) : '-' + W.human(r.cur, -r.amount), plus: r.amount > 0 }));
  return { id: uid, username: f?.username || '', name: f?.firstName || '', ton: Number(b.ton) / W.NANO, stars: Number(b.stars), usd: Number(b.usd || 0) / 1e6, g3, banned: !!u?.banned, hist };
}
export async function userFind(ctx, _q, b) { const { uid } = await guard(ctx); ownerOnly(uid); return await view(await resolve(b.q, uid)); }
export async function userAdjust(ctx, _q, b) {
  const { uid: actor } = await guard(ctx, true); ownerOnly(actor);
  const target = await resolve(b.q, actor);
  const cur = String(b.cur || ''); if (!W.CURS.includes(cur) && cur !== 'usd' && cur !== 'g3') err('ارز نامعتبر است.');
  const raw = String(b.amount ?? '').trim(), minus = raw.startsWith('-');
  if (cur === 'g3') {
    const n = Math.floor(Number(minus ? raw.slice(1) : raw));
    if (!(n > 0)) err('مقدار را درست وارد کن (مثل 5 یا -2).');
    if (target !== OWNER && !(await W.user(target))) err('این کاربر هنوز ربات را استارت نکرده است.');
    if (minus) {
      const cur0 = Number((await get('SELECT bal FROM g3_bal WHERE user_id=:u', { u: target }))?.bal || 0);
      if (cur0 < n) err('موجودی 3G کاربر برای کسر کافی نیست.');
      await run('UPDATE g3_bal SET bal=bal-:n WHERE user_id=:u', { u: target, n });
    } else await run('INSERT INTO g3_bal(user_id,bal,earned) VALUES(:u,:n,0) ON CONFLICT(user_id) DO UPDATE SET bal=bal+:n', { u: target, n });
    await audit(actor, 'mini_admin_adjust', target, `g3 ${minus ? '-' : '+'}${n}`);
    if (target !== actor) await tell(target, `${minus ? '➖' : '➕'} موجودی 3G تو توسط مدیریت ${minus ? 'کم' : 'زیاد'} شد: <b>${n}</b>`);
    return { ok: true, user: await view(target) };
  }
  const units = W.toUnits(cur, minus ? raw.slice(1) : raw);
  if (!units) err('مقدار را درست وارد کن (مثل 5 یا -2).');
  if (target !== OWNER && !(await W.user(target))) err('این کاربر هنوز ربات را استارت نکرده است.');
  if (!(await W.adminAdjust(target, cur, minus ? -units : units, actor))) err('موجودی کاربر برای کسر کافی نیست.');
  await audit(actor, 'mini_admin_adjust', target, `${cur} ${minus ? '-' : '+'}${units}`);
  if (target !== actor) await tell(target, `${minus ? '➖' : '➕'} موجودی کیف پولت توسط مدیریت ${minus ? 'کم' : 'زیاد'} شد: <b>${esc(W.human(cur, units))}</b>`);
  return { ok: true, user: await view(target) };
}
