// پل ری‌اکشن (فقط پلن حرفه‌ای): سفارش ری‌اکشن با 💎؛ اجرا با اکانت‌های سلف روشن (استخر DO سراسری).
import * as C from './mg_core.js';
// import نام‌دار (نه destructure) تا حلقهٔ import در بستهٔ Serverless مشکلی نسازد
import { send, answer, esc, money, B, K, P, spend, addBal, getS, kvGet, kvSet, kvDel, F, S, all, run, now } from './mg_core.js';
const LINK = /^(?:https?:\/\/)?(?:t\.me|telegram\.me)\/(?:c\/(\d+)|([A-Za-z][A-Za-z0-9_]{3,31}))\/(\d+)(?:\?.*)?$/;
const EMOJI = ['👍', '❤️', '🔥', '🎉', '👏', '😍', '😁', '🤩'];
const ICON = { running: '⏳', done: '✅', partial: '⚠️', failed: '❌' };
const st = uid => kvGet(`rx:${uid}`), stSet = (uid, v) => kvSet(`rx:${uid}`, v, 1800), stDel = uid => kvDel(`rx:${uid}`);
const rx = () => globalThis.__saghiRx?.() || null;
export const rxClear = uid => stDel(uid);
export const rxOn = async () => C.plan() === 'royal' && (await F('reaction_orders_enabled')) && !!rx();
const price10 = async t => t === 'premium' ? Math.max(0, parseFloat(await S('reaction_premium_price_10')) || 3) : Math.max(0, parseFloat(await S('reaction_price_10')) || 1);
const maxQty = async () => Math.max(1, Math.round(parseFloat(await S('reaction_max_quantity')) || 50));
const taxPct = async () => Math.max(0, parseFloat(await S('reaction_tax_pct')) || 0);
export const costOf = async (n, t) => Math.round((n / 10) * (await price10(t)) * (1 + (await taxPct()) / 100) * 1e6) / 1e6;
const back = K([B('🔙 بازگشت', 'home', 'danger')]);

/** «خرید ری‌اکشن»: انتخاب نوع (معمولی / پرمیوم / استارز)؛ هر کدام صفحهٔ شرایط خودش را دارد. */
export async function rxTypeMenu(c) {
  await answer(c.q);
  if (!(await rxOn())) return answer(c.q, 'خرید ری‌اکشن فعلاً غیرفعال است.', true);
  const lines = ['نوع ری‌اکشن را انتخاب کن:', '',
    `👍 <b>ری‌اکشن معمولی</b> — هر ۱۰ تا <b>${money(await price10('normal'))}💎</b>`,
    `👑 <b>ری‌اکشن پرمیوم</b> — هر ۱۰ تا <b>${money(await price10('premium'))}💎</b>`];
  return C.edit(c.q, P('🛍 خرید ری‌اکشن', ...lines, { hint: 'ری‌اکشن‌های پولی Stars در این بخش وجود ندارند.' }),
    K([B('👍 ری‌اکشن معمولی', 'rx:info:normal', 'primary'), B('👑 ری‌اکشن پرمیوم', 'rx:info:premium', 'success')],
      [B('📋 خریدهای ری‌اکشن من', 'rx:mine', 'primary')], [B('🔙 بازگشت', 'order:new', 'danger')]));
}
async function poolOf(t) { return await rx().pool().catch(() => []); }
export async function rxInfo(c, t) {
  await answer(c.q); const n = (await poolOf(t)).length, prem = t === 'premium';
  return C.edit(c.q, P(prem ? '👑 ری‌اکشن پرمیوم' : '👍 ری‌اکشن معمولی', `هر <b>۱۰</b> ری‌اکشن = <b>${money(await price10(t))}💎</b>`, `🟢 حساب‌های آنلاین: <b>${n}</b>`, '', '<b>📋 شرایط و قوانین</b>',
    '• ری‌اکشن‌ها را حساب‌های واقعی خودکار می‌زنند؛ لازم نیست کاری بکنی.', '• هر حساب روی هر پست فقط یک ری‌اکشن می‌زند؛ پس بیشترین تعداد هر سفارش برابر تعداد حساب‌های آنلاین است.', '• لینک پست عمومی یا خصوصیِ قابل‌دسترسی برای یکی از اکانت‌های سلف را بفرست.', ...(prem ? ['• فقط ایموجی سفارشی‌ای انتخاب می‌شود که از قبل روی همین پست وجود دارد؛ حساب‌های عادی هم برای ثبت آن امتحان می‌شوند.'] : []),
    '• هزینه موقع تأیید کم می‌شود؛ ری‌اکشن‌های ناموفق خودکار برمی‌گردد.'), K([B('✅ ادامه و ثبت سفارش', `rx:start:${t}`, 'success')], [B('🔙 بازگشت', 'rx:menu', 'danger')]));
}
async function rxMenu(c, t) {
  await answer(c.q); const n = (await poolOf(t)).length;
  if (!n) return answer(c.q, 'فعلاً حساب آماده‌ای برای این نوع نیست؛ کمی بعد تلاش کن.', true);
  await kvSet(`rx:${c.uid}`, { s: 'link', t }, 1800);
  return C.edit(c.q, P(t === 'premium' ? '👑 ری‌اکشن پرمیوم' : '👍 ری‌اکشن معمولی', `هر <b>۱۰</b> ری‌اکشن = <b>${money(await price10(t))}💎</b>`, `🤖 حساب آمادهٔ همین لحظه: <b>${n}</b>`, { hint: 'لینک پست کانال عمومی را بفرستید، مثل t.me/channel/12' }), K([B('🔙 بازگشت', `rx:info:${t}`, 'danger')]));
}
export async function rxText(c, m) {
  const s = await st(c.uid); if (!s) return false; const text = (m.text || '').trim();
  if (s.s === 'link') {
    const l = text.match(LINK); if (!l) { await send(c.chat, '❌ لینک پست درست نیست. نمونه: t.me/channel/12 یا t.me/c/123456/12', back); return true; }
    const chat = l[1] ? '-100' + l[1] : l[2], msg = Number(l[3]);
    let probe; try { probe = await rx().probe(chat, msg); } catch (e) { await send(c.chat, `❌ نتوانستم ری‌اکشن‌های پست را بخوانم: ${esc(e?.message || e)}`, back); return true; }
    if (s.t === 'premium') {
      const custom = (probe?.custom || []).filter(x => x.id);
      if (!custom.length) { await send(c.chat, '❌ این پست ری‌اکشن سفارشیِ قابل‌استفاده ندارد؛ باید دست‌کم یک ایموجی سفارشی روی پست موجود/مجاز باشد.', back); return true; }
      await stSet(c.uid, { s: 'pemoji', t: s.t, chat, msg, custom });
      const rows = custom.slice(0, 20).map((x, i) => [B(`👑 ${String(x.alt || 'ایموجی سفارشی').slice(0, 18)} · ${x.count || 0}`, `rx:pc:${i}`)]);
      await send(c.chat, P('👑 انتخاب ری‌اکشن پرمیوم', 'یکی از ایموجی‌های سفارشیِ موجود یا مجاز روی همین پست را انتخاب کن.'), K(...rows, [B('🔙 بازگشت', 'rx:info:premium', 'danger')]));
      return true;
    }
    const plain = (probe?.plain || []).filter(x => x.e);
    if (!plain.length) { await send(c.chat, '❌ برای این پست ری‌اکشن معمولیِ مجازی پیدا نشد.', back); return true; }
    await stSet(c.uid, { s: 'qty', t: s.t, chat, msg, plain });
    await send(c.chat, P('🔢 تعداد', `بین <b>۱</b> و <b>${await maxQty()}</b> بفرستید.`), back); return true;
  }
  if (s.s === 'qty') {
    const n = /^\d{1,6}$/.test(text) ? Number(text) : 0, mx = Math.min(await maxQty(), (await poolOf(s.t)).length); if (n < 1 || n > mx) { await send(c.chat, `❌ عدد بین ۱ و ${mx} (به‌اندازهٔ حساب‌های آنلاین).`, back); return true; }
    const cost = await costOf(n, s.t);
    if (s.t === 'premium') {
      await stSet(c.uid, { ...s, s: 'ok', qty: n, cost });
      return send(c.chat, P('🧾 تأیید ری‌اکشن پرمیوم', `ایموجی: <b>${esc(s.e || 'ایموجی سفارشی')}</b>`, `تعداد: <b>${n}</b>`, `هزینه: <b>${money(cost)}💎</b>`), K([B('🟢 تأیید و اجرا', 'rx:go', 'success')], [B('🔴 لغو', 'home', 'danger')]));
    }
    await stSet(c.uid, { ...s, s: 'emoji', qty: n, cost }); const opts = (s.plain || []).slice(0, 32);
    const rows = []; for (let i = 0; i < opts.length; i += 4) rows.push(opts.slice(i, i + 4).map((x, j) => B(x.e, `rx:e:${i + j}`)));
    await send(c.chat, P('😀 انتخاب ری‌اکشن', `هزینه: <b>${money(cost)}💎</b>`, 'فقط گزینه‌های مجاز همین پست نمایش داده شده‌اند.'), K(...rows, [B('🔙 بازگشت', 'order:new', 'danger')])); return true;
  }
  return false;
}
export async function rxCb(c) {
  const d = c.q.data; if (!d.startsWith('rx:')) return false;
  if (d === 'rx:menu') { await rxTypeMenu(c); return true; }
  if (d === 'rx:mine') { await answer(c.q); await rxMine(c); return true; }
  if (!(await rxOn())) { await answer(c.q, 'این بخش فقط در نسخهٔ حرفه‌ای فعال است.', true); return true; }
  { const m = /^rx:(info|start):(normal|premium)$/.exec(d); if (m) { await (m[1] === 'info' ? rxInfo(c, m[2]) : rxMenu(c, m[2])); return true; } }
  if (d.startsWith('rx:pc:')) {
    const s = await st(c.uid), i = Number(d.split(':')[2]), item = s?.custom?.[i];
    if (!s || s.s !== 'pemoji' || !item?.id) { await answer(c.q, 'این انتخاب منقضی شده؛ دوباره لینک پست را بفرست.', true); return true; }
    await stSet(c.uid, { ...s, s: 'qty', customId: String(item.id), e: String(item.alt || 'ایموجی سفارشی') });
    await answer(c.q);
    return C.edit(c.q, P('🔢 تعداد ری‌اکشن', `ایموجی انتخاب‌شده: <b>${esc(item.alt || '👑 سفارشی')}</b>`, `حداکثر حساب آماده: <b>${Math.min(await maxQty(), (await poolOf('premium')).length)}</b>`), K([B('🔙 بازگشت', 'rx:info:premium', 'danger')]));
  }
  if (d === 'rx:go') {
    // ادعای اتمیک حالت سفارش: چند لمس هم‌زمان «تأیید» فقط یک‌بار اجرا می‌شود (قبلاً هر کدام جدا پول کم می‌کرد)
    const got = await all('DELETE FROM kv WHERE k=:k RETURNING v,until', { k: `rx:${c.uid}` });
    let s2 = null; try { s2 = got[0] && (!got[0].until || got[0].until >= now()) ? JSON.parse(got[0].v) : null; } catch { s2 = null; }
    if (!s2 || s2.s !== 'ok') { await answer(c.q, 'جلسه منقضی شده یا سفارش قبلاً ثبت شده؛ از اول شروع کن.', true); return true; }
    const pool = await poolOf(s2.t), qty = Number(s2.qty) || 0;
    if (qty < 1 || pool.length < qty) { await stSet(c.uid, s2); await answer(c.q, 'تعداد حساب‌های آنلاین کم شد؛ تعداد کمتری انتخاب کن.', true); return true; }
    const cost = await costOf(qty, s2.t);
    if (!(await spend(c.uid, cost))) { await stSet(c.uid, s2); await answer(c.q, '💎 موجودی کافی نیست.', true); return true; }
    const ref = `${s2.chat}/${s2.msg}`;
    await C.tx(c.uid, -cost, 'reaction', ref); await answer(c.q, '⏳ در حال اجرا…');
    let oid; try { oid = (await all('INSERT INTO reaction_orders(user_id,target,reaction,premium,quantity,charged,status,created_at) VALUES(:u,:t,:r,:p,:q,:c,\'running\',:n) RETURNING id', { u: c.uid, t: ref, r: s2.e, p: s2.t === 'premium' ? 1 : 0, q: qty, c: cost, n: now() }))[0]?.id; } catch { oid = null; }
    if (!oid) { await addBal(c.uid, cost, 'reaction_refund', ref); return C.edit(c.q, P('❌ ثبت سفارش نشد', `💸 برگشت: <b>${money(cost)}💎</b>`), K([B('🏠 منو', 'home', 'danger')])); }
    let ok = 0; const selected = pool.slice(0, qty); for (let i = 0; i < selected.length; i++) { const p = selected[i]; try { await rx().run(p.id, { chat: s2.chat, msg: s2.msg, slot: p.slot, ...(s2.t === 'premium' ? { custom: String(s2.customId) } : { emoji: s2.e }) }); ok++; } catch { /* حساب ناموفق؛ بقیه ادامه می‌دهند */ } if (i + 1 < selected.length) await new Promise(resolve => setTimeout(resolve, 1200)); }
    const refund = Math.round(cost * (qty - ok) / qty * 1e6) / 1e6; if (refund > 0) await addBal(c.uid, refund, 'reaction_refund', ref);
    if (oid) await run('UPDATE reaction_orders SET success=:s,refunded=:r,status=:t WHERE id=:i', { s: ok, r: refund > 0 ? refund : 0, t: ok === qty ? 'done' : ok ? 'partial' : 'failed', i: oid });
    return C.edit(c.q, P(ok ? '✅ انجام شد' : '❌ اجرا نشد', `${s2.e} زده شد: <b>${ok}</b> از <b>${qty}</b>`, refund > 0 ? `💸 برگشت: <b>${money(refund)}💎</b>` : ''), K([B('📋 خریدهای ری‌اکشن من', 'rx:mine', 'primary')], [B('🏠 منو', 'home', 'danger')]));
  }
  const s = await st(c.uid), a = d.split(':');
  if (a[1] === 'e' && s?.s === 'emoji' && s.plain?.[Number(a[2])]?.e) {
    const e = s.plain[Number(a[2])].e; await stSet(c.uid, { ...s, s: 'ok', e }); await answer(c.q);
    return C.edit(c.q, P('🧾 تأیید', `پست: <b>${esc(s.chat)}/${s.msg}</b>`, `${e} × <b>${s.qty}</b>`, `💰 <b>${money(await costOf(s.qty, s.t))}💎</b>`), K([B('🟢 تأیید و اجرا', 'rx:go', 'success'), B('🔴 لغو', 'home', 'danger')]));
  }
  await answer(c.q); return true;
}

/** «خریدهای ری‌اکشن من»: ۱۰ سفارش آخر کاربر با وضعیت و بازگشت وجه. */
async function rxMine(c) {
  const rows = await all('SELECT * FROM reaction_orders WHERE user_id=:u ORDER BY id DESC LIMIT 10', { u: c.uid });
  const lines = rows.map(o => `${ICON[o.status] || '•'} ${o.premium ? '👑' : '👍'} ${esc(o.reaction)} ${o.success}/${o.quantity} · ${money(o.charged)}💎` + (o.refunded > 0 ? ` (برگشت ${money(o.refunded)}💎)` : ''));
  return C.edit(c.q, P('📋 خریدهای ری‌اکشن من', ...(lines.length ? lines : ['هنوز سفارش ری‌اکشنی ثبت نکرده‌ای.'])), K([B('➕ سفارش جدید', 'rx:menu', 'success')], [B('🔙 بازگشت', 'home', 'danger')]));
}
