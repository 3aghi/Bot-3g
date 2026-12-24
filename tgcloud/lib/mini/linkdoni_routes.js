import * as LD from '../linkdoni.js';
import * as W from '../wallet/core.js';
import { guard, ownerOnly, err, audit, tell, esc, OWNER } from './guard.js';
import { api } from 'sdk';
import { ret, nowIso } from '../wallet/sql.js';

const wrap = async fn => { try { return await fn(); } catch (e) { if (e instanceof LD.LdError) err(e.message); throw e; } };
const pub = c => ({ on: c.on === '1', targets: (c.chats || []).map(x => ({ id: String(x.id), title: x.title || '', type: x.type || '', link: x.link || '', theme: x.theme === 'm' ? 'm' : (x.theme === 'f' ? 'f' : c.theme) })), max: LD.MAX_TARGETS, theme: c.theme, ton: Number(c.ton) || 0, stars: Number(c.stars) || 0, g3: Number(c.g3) || 0, inv: Number(c.inv) || 0, pct: Number(c.pct) || 0, gate: (c.gate || []).map(g => ({ id: String(g.id), title: g.title || '', link: g.link || '' })) });

/** کاربر: پیکربندی عمومی + ثبت‌های خودش. */
export async function ldGet(ctx) {
  const { uid } = await guard(ctx);
  const c = await LD.cfg();
  let bot = ''; try { bot = (await api.getMe()).username || ''; } catch { /* بی‌اهمیت */ }
  return { ...pub(c), ready: c.on === '1' && !!(c.chats || []).length, bot, g3bal: await LD.g3Bal(uid), invite: bot ? `https://t.me/${bot}?start=ldr${uid}` : '', mine: await LD.mine(uid), chats: await LD.knownOf(uid) };
}
export async function ldRegister(ctx, _q, b) {
  const { uid } = await guard(ctx, true);
  const cur = String(b.cur || '');
  const r = await wrap(() => LD.register(uid, String(b.ref || ''), cur));
  await audit(uid, 'mini_ld_register', r.chat_id, `${cur} ${r.paid}`);
  try { await ret("INSERT INTO shop_orders(user_id,bot_id,product_id,title,cur,amount,field,status,result,trace,created_at,done_at) VALUES(:u,0,0,:t,:c,:a,:f,'delivered','پست در لینکدونی منتشر شد','[]',:at,:at) RETURNING id", { u: uid, t: 'لینکدونی: ' + r.title, c: cur, a: r.paid, f: String(r.chat_id), at: nowIso() }); } catch { /* فقط تاریخچه */ }
  await tell(OWNER, `🔗 ثبت جدید در لینکدونی: <b>${esc(r.title)}</b> (${r.members} عضو) توسط <code>${uid}</code>`);
  return { ok: true, ...r };
}
/** مالک: تنظیمات. */
export async function ldAdminGet(ctx) { const { uid } = await guard(ctx); ownerOnly(uid); const c = await LD.cfg(); return { ...pub(c), chat: c.chat, themes: LD.THEME_FA, packs: await LD.packDiag(), last_err: String(await W.setting('ld:lasterr', '')) }; }
export async function ldAdminSave(ctx, _q, b) {
  const { uid } = await guard(ctx, true); ownerOnly(uid);
  const patch = {};
  for (const k of ['on', 'theme', 'ton', 'stars', 'g3', 'inv', 'pct']) if (k in b) patch[k] = b[k];
  await wrap(() => LD.saveCfg(patch)); // اول تنظیمات؛ تم پیش‌فرض برای مقصد تازه
  if (b.add) await wrap(() => LD.addTarget(b.add));
  if (b.settheme) await wrap(() => LD.setTargetTheme(b.settheme.id, b.settheme.theme));
  if (b.remove) await wrap(() => LD.removeTarget(b.remove));
  if (b.addgate) await wrap(() => LD.addGate(b.addgate));
  if (b.remgate) await wrap(() => LD.removeGate(b.remgate));
  const c = await wrap(() => LD.cfg());
  if (c.on === '1' && !c.chats.length) { await W.setSetting('ld:on', '0'); err('اول دست‌کم یک گروه یا کانال برای لینکدونی اضافه کن.'); }
  await audit(uid, 'mini_ld_cfg', 0, Object.keys(patch).join(','));
  return { ok: true, ...pub(c), chat: c.chat };
}

export async function ldEmojiTest(ctx) { const { uid } = await guard(ctx, true); ownerOnly(uid); return { result: await LD.emojiTest(uid) }; }
