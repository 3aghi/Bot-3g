// شکارچی گیفت: با اکانت خود مالک بازار فروش مجدد گیفت تلگرام را «فقط می‌خواند» و آگهی‌های ارزان را پست می‌کند.
// خرید خودکار و بازارهای بیرونی (Portal/Fragment) منتقل نشده.
import { ownerId, all, get, run, now, esc, btn, kb, panel, tg, send, edit, answer, getS, putS, flag, toggle, kvGet, kvSet, kvDel, posInt } from './kit.js';
import { accountView, accountCallback, accountMessage, useAccount, useExtra, extraAccounts, loggedIn, accountPurge } from './account.js';

const EVERY = 120, MIN_EVERY = 30, POSTS_PER_SCAN = 8;

export async function scan() {
  const max = Number(await getS('max', '0')), channel = await getS('channel', '');
  if (!max || !channel) return { ok: false, error: 'تنظیمات کامل نیست' };
  // اکانت اصلی + اسکنرهای اضافه به‌نوبت؛ هر اکانت همان نرخ قبل را دارد ولی پوشش k برابر سریع‌تر می‌شود
  const xs = await extraAccounts(), rr = Number(await getS('rr', '0')), slot = rr % (xs.length + 1);
  await putS('rr', (rr + 1) % 1000);
  const args = { max, cursor: Number(await getS('cursor', '0')) };
  const out = slot === 0 ? await useAccount('giftScan', args) : await useExtra(xs[slot - 1], 'giftScan', args);
  await putS('last_scan', now());
  if (!out.ok) { await putS('last_error', out.error); return out; }
  await putS('last_error', ''); await putS('cursor', out.r.cursor);
  let posted = 0;
  for (const g of out.r.items) {
    if (posted >= POSTS_PER_SCAN) break;
    const old = await get('SELECT stars FROM seen WHERE slug=:s', { s: g.slug });
    if (old && old.stars <= g.stars) continue;
    const r = await send(channel, `🎁 <b>${esc(g.title)}</b> #${g.num}\n💰 ${g.stars} ⭐️\nhttps://t.me/nft/${encodeURIComponent(g.slug)}`, undefined, { disable_web_page_preview: false });
    if (!r.ok) { await putS('last_error', 'ارسال به کانال ناموفق: ربات را ادمین کانال کن'); break; }
    await run('INSERT INTO seen(slug,stars,ts) VALUES(:s,:p,:t) ON CONFLICT(slug) DO UPDATE SET stars=:p,ts=:t', { s: g.slug, p: g.stars, t: now() });
    posted++;
  }
  await run('DELETE FROM seen WHERE ts<:c', { c: now() - 7 * 86400 });
  return { ok: true, posted, types: out.r.types };
}
export async function tick() {
  if (!await flag('on') || !await loggedIn()) return false;
  const k = 1 + (await extraAccounts()).length, gap = Math.max(MIN_EVERY, Math.floor(EVERY / k));
  if (now() - Number(await getS('last_scan', '0')) >= gap) await scan();
  return true;
}
export async function purge() { await accountPurge(); }
async function view() {
  const on = await flag('on'), max = await getS('max', ''), ch = await getS('channel', ''), err = await getS('last_error', '');
  const n = (await get('SELECT COUNT(*) AS n FROM seen')).n;
  return [panel('🎯 شکارچی گیفت', [`اکانت: ${await loggedIn() ? 'وصل ✅' : 'وصل نیست (برای خواندن بازار لازم است)'}`, `کانال: ${esc(ch || '—')}`, `سقف قیمت: ${max ? max + ' ⭐️' : '—'}`, `وضعیت: ${on ? '🟢 روشن' : '⚪️ خاموش'}`, `پست‌شده در ۷ روز: ${n}`, err ? `آخرین خطا: <code>${esc(err)}</code>` : null]),
    kb([btn('👤 اکانت', 'g:acc')], [btn('📢 کانال', 'g:channel'), btn('💰 سقف قیمت', 'g:max')], [btn(on ? 'خاموش' : 'روشن', 'g:on', on ? 'danger' : 'success'), btn('🔎 اسکن همین حالا', 'g:scan')])];
}
export async function onMessage(m) {
  if (m.chat?.type !== 'private' || !m.from) return;
  if (m.from.id !== ownerId()) return void await send(m.chat.id, 'این ربات شخصی است.');
  if (await accountMessage(m)) return;
  const text = String(m.text || '').trim(), st = await kvGet('st');
  if (st && text && !text.startsWith('/')) {
    if (st.a === 'max') { const n = posInt(text); if (!n || n > 10000000) return void await send(m.chat.id, 'یک عدد (Stars) بفرست.'); await putS('max', n); }
    else {
      const ch = '@' + text.replace(/^(https:\/\/t\.me\/|@)/, '');
      if (!/^@\w{4,32}$/.test(ch)) return void await send(m.chat.id, 'یوزرنیم کانال عمومی را بفرست (مثل @mychannel).');
      await putS('channel', ch);
    }
    await run('DELETE FROM seen');
  }
  await kvDel('st');
  const [t, k] = await view(); await send(m.chat.id, t, k);
}
export async function onCallback(q) {
  if (q.from.id !== ownerId()) return void await answer(q, 'این ربات شخصی است.', true);
  if (q.data === 'ac:logout') await putS('on', '0');
  if (await accountCallback(q)) return;
  const [, act] = String(q.data || '').split(':');
  const show = async v => { const [t, k] = await v; await edit(q, t, k); };
  if (act === 'acc') { await answer(q); return show(accountView('g:home')); }
  if (act === 'max' || act === 'channel') { await answer(q); await kvSet('st', { a: act }); return void await send(q.from.id, act === 'max' ? 'سقف قیمت به Stars را بفرست.' : 'یوزرنیم کانال را بفرست؛ ربات باید در آن ادمین باشد.'); }
  if (act === 'on') {
    if (!await flag('on') && !(await loggedIn() && await getS('max', '') && await getS('channel', ''))) return void await answer(q, 'اول اکانت، کانال و سقف قیمت را تنظیم کن.', true);
    await toggle('on');
  }
  if (act === 'scan') {
    if (!await loggedIn()) return void await answer(q, 'اول اکانت را وصل کن.', true);
    const r = await scan();
    await answer(q, r.ok ? `${r.posted} آگهی پست شد (${r.types} نوع زیر سقف).` : `ناموفق: ${r.error}`.slice(0, 190), true);
    return show(view());
  }
  await answer(q);
  return show(view());
}
