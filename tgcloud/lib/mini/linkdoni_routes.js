import * as LD from '../linkdoni.js';
import { guard, ownerOnly, err, audit, tell, esc, OWNER } from './guard.js';
import { api } from 'sdk';

const wrap = async fn => { try { return await fn(); } catch (e) { if (e instanceof LD.LdError) err(e.message); throw e; } };
const pub = c => ({ on: c.on === '1', name: c.name, link: c.link, theme: c.theme, ton: Number(c.ton) || 0, stars: Number(c.stars) || 0 });

/** کاربر: پیکربندی عمومی + ثبت‌های خودش. */
export async function ldGet(ctx) {
  const { uid } = await guard(ctx);
  const c = await LD.cfg();
  let bot = ''; try { bot = (await api.getMe()).username || ''; } catch { /* بی‌اهمیت */ }
  return { ...pub(c), ready: c.on === '1' && !!c.chat, bot, mine: await LD.mine(uid) };
}
export async function ldRegister(ctx, _q, b) {
  const { uid } = await guard(ctx, true);
  const cur = String(b.cur || '');
  const r = await wrap(() => LD.register(uid, String(b.ref || ''), cur));
  await audit(uid, 'mini_ld_register', r.chat_id, `${cur} ${r.paid}`);
  await tell(OWNER, `🔗 ثبت جدید در لینکدونی: <b>${esc(r.title)}</b> (${r.members} عضو) توسط <code>${uid}</code>`);
  return { ok: true, ...r };
}
/** مالک: تنظیمات. */
export async function ldAdminGet(ctx) { const { uid } = await guard(ctx); ownerOnly(uid); const c = await LD.cfg(); return { ...pub(c), chat: c.chat, themes: LD.THEME_FA }; }
export async function ldAdminSave(ctx, _q, b) {
  const { uid } = await guard(ctx, true); ownerOnly(uid);
  const patch = {};
  for (const k of ['on', 'name', 'link', 'theme', 'ton', 'stars']) if (k in b) patch[k] = b[k];
  if ('chat' in b) { const ch = await wrap(() => LD.checkChannel(b.chat)); patch.chat = String(ch.id); }
  const c = await wrap(() => LD.saveCfg(patch));
  if (c.on === '1' && !c.chat) err('اول کانال لینکدونی را ثبت کن.');
  await audit(uid, 'mini_ld_cfg', 0, Object.keys(patch).join(','));
  return { ok: true, ...pub(c), chat: c.chat };
}
