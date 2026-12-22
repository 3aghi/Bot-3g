// داده‌های مینی‌اپ اختصاصی ربات. initData را خود پلتفرم تأیید کرده است.
import { EndpointError } from 'sdk';
import { all, get, ownerId } from '../lib/kit.js';
import { flags, setFlag, syncMenu, TITLE, KIND } from '../lib/app_flags.js';

const count = async sql => { try { return Number((await get(sql))?.c || 0); } catch { return 0; } };

export default async function (input, ctx) {
  const u = ctx?.initData?.user;
  if (!u?.id) throw new EndpointError('از داخل تلگرام باز کن.');
  const isOwner = u.id === ownerId();
  if (input?.op === 'toggle') {
    if (!isOwner) throw new EndpointError('فقط مالک ربات.');
    await setFlag('owner', input.on ? 1 : 0);
    await syncMenu();
  }
  const f = await flags();
  const on = f.factory && f.owner;
  const out = { title: TITLE, owner: isOwner, factoryOff: !f.factory, on, name: u.first_name || '', username: '', link: '', stats: [] };
  if (!on) return out;
  try { out.username = (await get("SELECT value FROM settings WHERE key='_username'"))?.value || ''; } catch { /* */ }
  if (KIND === 'anon') {
    const r = (await all('SELECT code,bal,invites FROM users WHERE id=:u', { u: u.id }))[0];
    if (r) {
      out.stats.push(['سکه', Number(r.bal)], ['دعوت‌ها', Number(r.invites)], ['گفتگوهای ناشناس', await count(`SELECT COUNT(*) AS c FROM anon WHERE owner=${Number(u.id)}`)]);
      if (r.code && out.username) out.link = `https://t.me/${out.username}?start=${r.code}`;
    }
  }
  if (isOwner) out.stats.push(['کل کاربران ربات', await count('SELECT COUNT(*) AS c FROM users')]);
  return out;
}
