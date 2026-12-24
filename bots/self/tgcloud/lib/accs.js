// افزودن اکانت با شماره (پلن ← مدت ← شماره ← کد) و فهرست چنداکانتهٔ مالک (تا ۱۲ اکانت، هرکدام aid).
// «کد ورود» و «فهرست همهٔ اکانت‌ها» فقط برای سلف‌سازِ ساختهٔ مالک اصلی کارخانه فعال است (globalThis.__saghiFactory).
import { account } from 'sdk';
import { ownerId, all, get, run, now, esc, btn, kb, panel, edit, answer, send, tg, kvGet, kvSet, kvDel, toEn, putS } from './kit.js';
import { price, bal, debit, credit, COIN, PRICE_DAYS } from './gram.js';
import { accountRow, useAccount } from './account.js';

export const MAX_ACCS = Infinity; // مالک: بدون سقف
const TIERS = ['normal', 'pro', 'promax', 'vip'];
const NAME = { normal: '🥉 Normal', pro: '🥈 Pro', promax: '🥇 Pro Max', vip: '👑 VIP' };
const DAY = 86400, TTL = 900;
const DEAD = /NOT_LOGGED_IN|NO_SESSION|AUTH_KEY_UNREGISTERED|SESSION_REVOKED|SESSION_EXPIRED|USER_DEACTIVATED/;
export const isFactory = () => !!globalThis.__saghiFactory?.();
const isOwner = uid => uid === ownerId();

/** کد ورود را از دو قالب می‌خواند: «5 5 2 7 5» (فاصله/خط تیره/نقطه) یا «73837»؛ ارقام فارسی هم پذیرفته می‌شود. null اگر کد معتبر نیست. */
export function normCode(text) {
  const t = toEn(text).trim();
  if (!t || /[^\d\s\-–—_.,·]/.test(t)) return null;
  const d = t.replace(/\D/g, '');
  return d.length === 5 || d.length === 6 ? d : null;
}
export const CODE_WARN = '⚠️ <b>کد را درست بفرست تا تلگرام باطلش نکند:</b>\nیا با <b>فاصله یا خط تیره</b> بین رقم‌ها (مثل <code>5 5 6 2 6</code> یا <code>5-5-6-2-6</code>)\nیا با <b>ارقام فارسی</b> (مثل <code>۵۵۶۲۶</code>).\nکد بدون فاصله و انگلیسی را مستقیم نفرست؛ ربات خودش آن را به‌هم می‌چسباند.';

const dayTxt = d => (d ? `${d} روز` : 'بدون سقف');
const cred = async () => { const r = await get('SELECT api_id,api_hash FROM account WHERE id=1'); return r && r.api_id && r.api_hash ? { apiId: r.api_id, apiHash: r.api_hash } : null; };
const left = a => (!a.until ? 'بدون سقف' : a.until <= now() ? 'منقضی' : `${Math.ceil((a.until - now()) / DAY)} روز`);
const icon = a => (!a.ready ? '🔴' : a.until && a.until <= now() ? '🔵' : '🟢');
const mask = p => String(p || '').replace(/(\+\d{2})\d+(\d{3})$/, '$1…$2');

// ── مرحله ۱: پلن ── (مالک: رایگان؛ کاربر عادی: با Gram)
export function planStep(back = 's:own') {
  return [panel('➕ افزودن اکانت', ['پلن را انتخاب کن:', '🥉 Normal · 🥈 Pro · 🥇 Pro Max · 👑 VIP']),
    kb(TIERS.slice(0, 2).map(t => btn(NAME[t], `s:aap:${t}`)), TIERS.slice(2).map(t => btn(NAME[t], `s:aap:${t}`)), [btn('🔙 برگشت', back)])];
}
// ── مرحله ۲: مدت ──
export async function daysStep(uid, tier) {
  const owner = isOwner(uid), opts = owner ? [7, 30, 90, 180, 365, 0] : [];
  if (!owner) for (const d of PRICE_DAYS) if (await price(tier, d, 'n')) opts.push(d);
  if (!opts.length) return [panel('❌ فروشی نیست', ['برای این پلن قیمتی ثبت نشده.']), kb([btn('🔙 پلن‌ها', 's:oa')])];
  const row = async d => btn(owner ? dayTxt(d) : `${dayTxt(d)} · ${await price(tier, d, 'n')}💎`, `s:aad:${tier}:${d}`);
  const bs = []; for (const d of opts) bs.push(await row(d));
  return [panel(`⏳ مدت — ${NAME[tier]}`, [owner ? 'اکانتی که مالک اضافه کند رایگان است و محدودیت‌های مالک سلف‌ساز را دارد.' : `هزینه از موجودی ${COIN} کم می‌شود (پس از ورود موفق).`, 'مدت را انتخاب کن:']),
    kb(bs.slice(0, 3), bs.slice(3), [btn('🔙 پلن‌ها', 's:oa')])];
}

/** موتور مستقل این اکانت را (دوباره) راه می‌اندازد؛ نشست زندهٔ موتور را بازنویسی نمی‌کند. */
export async function startSub(a) {
  const api = globalThis.__saghiSubApi?.(), c = await cred();
  if (!api || !c || !a.ready || !a.session) return false;
  try {
    const me = await useAcc(a, 'me'); if (!me.ok) return false;
    const fresh = await get('SELECT session FROM accs WHERE aid=:i', { i: a.aid });
    await api.start(a.aid, { ...c, phone: a.phone, session: fresh?.session || a.session, tier: a.tier, until: a.until, me: Number(me.r.id), holder: a.uid, ai: !!a.by_owner });
    await kvSet(`subon:${a.aid}`, 1, 21600); return true;
  } catch (e) { console.error('startSub', a.aid, e?.message || e); return false; }
}
export async function ensureSubs() {
  if (!globalThis.__saghiSubApi?.()) return;
  const rows = await all("SELECT * FROM accs WHERE ready=1 AND session<>'' LIMIT 40");
  if (await kvGet('ensure_ts')) return; // حداکثر هر ۲ دقیقه
  await kvSet('ensure_ts', 1, 120);
  const api = globalThis.__saghiSubApi?.();
  for (const a of rows) {
    let h = null; try { h = await api.health(a.aid); } catch { h = null; }
    if (h && h.on && (!api.ver || h.ver === api.ver)) { await kvSet(`subon:${a.aid}`, 1, 21600); continue; }
    await kvDel(`subon:${a.aid}`); await startSub(a); // خاموش یا از نسخهٔ قدیمی ← خودکار از سر
  }
}
/** عملیات روی اکانت: از موتور خودش (نشست زنده آنجاست)، وگرنه از نشست ذخیره‌شده. */
async function viaSub(a, op, args = {}) {
  const api = globalThis.__saghiSubApi?.();
  if (api && await kvGet(`subon:${a.aid}`)) {
    try {
      const r = await api.deliver(a.aid, { acct: { op, args } });
      if (r?.ok) return { ok: true, r: r.r };
      const error = String(r?.error || 'ERR');
      // موتور فرعی ممکن است روشن باشد ولی نشست داخل آن هنوز وارد نشده باشد؛ از نشست ذخیره‌شده استفاده کن.
      if (!/NOT_LOGGED_IN|NO_SESSION|AUTH_KEY_UNREGISTERED|SESSION_REVOKED|SESSION_EXPIRED/i.test(error)) return { ok: false, error };
      await kvDel(`subon:${a.aid}`);
    } catch { await kvDel(`subon:${a.aid}`); }
  }
  const fallback = await useAcc(a, op, args);
  if (fallback.ok && api) { try { await startSub(a); } catch { /* عملیات از نشست ذخیره‌شده انجام شد */ } }
  return fallback;
}
// فراخوان عملیات روی یک اکانت ذخیره‌شده
async function useAcc(a, op, args = {}) {
  const c = await cred(); if (!c) return { ok: false, error: 'NO_API' };
  try {
    const out = await account(op, { ...c, session: a.session ? JSON.parse(a.session) : '', ...args });
    if (out.session) await run('UPDATE accs SET session=:s WHERE aid=:i', { s: JSON.stringify(out.session), i: a.aid });
    return { ok: true, r: out };
  } catch (e) {
    const error = String(e?.code || e?.message || e);
    if (DEAD.test(error)) await run("UPDATE accs SET session='',ready=0 WHERE aid=:i", { i: a.aid });
    return { ok: false, error };
  }
}

export async function listView() {
  const rows = await all('SELECT aid,uid,phone,ready,tier,until,by_owner FROM accs ORDER BY aid');
  return [panel(`📱 اکانت‌ها (${rows.length})`, [rows.length ? '🟢 فعال · 🔵 منقضی · 🔴 قطع‌شده — با انتخاب هر اکانت می‌توانی «کد ورود» بگیری.' : 'هنوز اکانتی نیست؛ «➕ افزودن اکانت» را بزن.']),
    kb(...rows.map(a => [btn(`${icon(a)} ${a.aid} · ${mask(a.phone)} · ${NAME[a.tier] || NAME.normal} · ${left(a)}`, `s:acd:${a.aid}`)]),
      [btn('➕ افزودن اکانت', 's:oa', 'success'), btn('👥 کاربران', 's:olu:0')], [btn('🔙 پنل', 's:own')])];
}
export async function cardView(aid, note = null) {
  const a = await get('SELECT * FROM accs WHERE aid=:i', { i: aid });
  if (!a) return [panel('❌ پیدا نشد', []), kb([btn('🔙', 's:ol:0')])];
  return [panel(`${icon(a)} اکانت ${a.aid}`, [...(note ? [note, ''] : []), `📞 شماره: <code>${esc(a.phone)}</code>`, `🏷 پلن: <b>${NAME[a.tier] || NAME.normal}</b> · ⏳ <b>${left(a)}</b>`,
    `👤 صاحب: <code>${a.uid}</code>${a.by_owner ? ' · اضافه‌شده توسط مالک (رایگان)' : ''}`, `🔌 وضعیت: <b>${a.ready ? 'متصل' : 'قطع (دوباره اضافه کن)'}</b>`]),
    kb([btn('🎛 پنل اکانت', `s:acpn:${aid}`, 'success'), btn('🔑 کد ورود', `s:acode:${aid}`)], [btn('➕ ۳۰ روز', `s:acx:${aid}:30`), btn('➕ ۹۰ روز', `s:acx:${aid}:90`)], [btn('🗑 حذف', `s:acdel:${aid}`, 'danger'), btn('🔙 فهرست', 's:ol:0')])];
}

async function restart(uid, why) {
  await kvDel(`ad:${uid}`);
  const [t, k] = planStep(isOwner(uid) ? 's:own' : 's:home');
  await send(uid, `${why}\n\n🔄 فرایند از اول شروع شد.`); await send(uid, t, k);
}

/** callbackهای s:aa* و s:ac* و s:oa؛ true اگر مربوط بود. */
export async function accsCallback(q) {
  const [, act, a1, a2] = String(q.data || '').split(':');
  if (!['oa', 'aa', 'aap', 'aad', 'ol', 'acd', 'acode', 'acx', 'acdel', 'acdely', 'acpn', 'mya'].includes(act)) return false;
  const uid = q.from.id, owner = isOwner(uid), fac = isFactory() && owner;
  if (act === 'mya' || act === 'acpn') { // صاحب اکانت (یا مالک سلف‌ساز اصلی) پنل اکانت را می‌گیرد
    const row = act === 'acpn' ? await get('SELECT * FROM accs WHERE aid=:i', { i: Number(a1) }) : null;
    if (act === 'acpn' && (!row || (row.uid !== uid && !fac))) { await answer(q, 'این اکانت مال تو نیست.', true); return true; }
    await answer(q);
    if (act === 'mya') { const mine = await all('SELECT aid,phone,tier,until,ready FROM accs WHERE uid=:u ORDER BY aid', { u: uid }); await edit(q, panel('📱 اکانت‌های من', [mine.length ? 'یکی را انتخاب کن تا پنل کنترلش بیاید.' : 'هنوز اکانتی نداری.']), kb(...mine.map(a => [btn(`${icon(a)} ${mask(a.phone)} · ${NAME[a.tier] || NAME.normal}`, `s:acpn:${a.aid}`)]), [btn('🔌 افزودن اکانت', 's:aa', 'success'), btn('🔙', 's:home')])); return true; }
    try { await globalThis.__saghiSubApi?.()?.deliver(row.aid, { panel: uid }); } catch (e) { await send(uid, `❌ موتور اکانت آماده نیست؛ چند ثانیه بعد دوباره بزن. (${String(e?.message || e).slice(0, 60)})`); }
    return true;
  }
  if (act === 'ol' && !fac) return false; // برای سایر مالک‌ها فهرست قدیمی کاربران
  if (['ol', 'acd', 'acode', 'acx', 'acdel', 'acdely'].includes(act) && !fac) { await answer(q, 'فقط مالک سلف‌ساز اصلی.', true); return true; }
  if (act === 'oa' && !owner) return false;
  await answer(q);
  const show = async v => { const [t, k] = await v; await edit(q, t, k); };
  if (act === 'oa' || act === 'aa') { await kvDel(`ad:${uid}`); await show(planStep(owner ? 's:own' : 's:home')); }
  else if (act === 'aap' && TIERS.includes(a1)) await show(daysStep(uid, a1));
  else if (act === 'aad' && TIERS.includes(a1)) {
    const days = Math.trunc(Number(a2)); if (!Number.isFinite(days) || days < 0 || days > 3650) return true;
    if (!owner) { const p = await price(a1, days, 'n'); if (!p) return true; if (await bal(uid) < p) { await send(uid, `❌ موجودی کافی نیست؛ لازم: ${p} ${COIN}`); return true; } }
    if (!(await cred())) { await send(uid, '❌ API این ربات هنوز از کارخانه نیامده؛ کمی بعد دوباره امتحان کن.'); return true; }
    const cnt = Number((await get('SELECT COUNT(*) AS n FROM accs WHERE ready=1')).n || 0);
    if (owner && cnt >= MAX_ACCS) { await send(uid, `❌ سقف ${MAX_ACCS} اکانت پر است؛ یکی را حذف کن.`); return true; }
    await kvSet(`ad:${uid}`, { step: 'phone', tier: a1, days }, TTL);
    await send(uid, `📞 <b>شمارهٔ اکانت</b> را با کد کشور بفرست (مثل <code>+98912…</code>).\nپلن: ${NAME[a1]} · مدت: ${dayTxt(days)}`, kb([btn('انصراف', 's:aax', 'danger')]));
  }
  else if (act === 'ol') await show(listView());
  else if (act === 'acd') await show(cardView(Number(a1)));
  else if (act === 'acode') {
    const a = await get('SELECT * FROM accs WHERE aid=:i AND ready=1', { i: Number(a1) });
    if (!a) { await send(uid, 'اکانت متصل نیست.'); return true; }
    const out = await viaSub(a, 'lastcode');
    if (!out.ok) { await send(uid, `❌ گرفتن کد نشد: <code>${esc(out.error.slice(0, 80))}</code>`); return true; }
    const r = out.r, ago = r.date ? Math.max(0, now() - r.date) : 0;
    await send(uid, r.code ? `🔑 کد ورود اکانت ${a.aid} (<code>${esc(a.phone)}</code>):\n<code>${esc(r.code)}</code>\n⏱ ${ago < 120 ? `${ago} ثانیه پیش` : `${Math.round(ago / 60)} دقیقه پیش`}${ago > 600 ? '\n⚠️ قدیمی است؛ اول در تلگرام درخواست ورود بزن، بعد دوباره دکمه را بزن.' : ''}` : '❌ هنوز کدی در چت تلگرام این اکانت نیست؛ اول در تلگرام روی شماره درخواست ورود بزن.', kb([btn('🔄 دوباره', `s:acode:${a.aid}`), btn('🔙 اکانت', `s:acd:${a.aid}`)]));
  }
  else if (act === 'acx') { const d = Number(a2); if (d > 0 && d <= 365) { await run('UPDATE accs SET until=MAX(until,:n)+:d WHERE aid=:i AND until>0', { n: now(), d: d * DAY, i: Number(a1) }); await kvDel(`subon:${a1}`); const na = await get('SELECT * FROM accs WHERE aid=:i', { i: Number(a1) }); if (na) await startSub(na); await show(cardView(Number(a1), `✅ ${d} روز اضافه شد.`)); } }
  else if (act === 'acdel') await edit(q, `🗑 اکانت ${a1} حذف شود؟ نشست از تلگرام هم بسته می‌شود.`, kb([btn('✅ بله', `s:acdely:${a1}`, 'danger'), btn('❌ نه', `s:acd:${a1}`)]));
  else if (act === 'acdely') {
    const a = await get('SELECT * FROM accs WHERE aid=:i', { i: Number(a1) });
    if (a?.ready) await viaSub(a, 'logout');
    try { await globalThis.__saghiSubApi?.()?.stop(Number(a1)); } catch { /* */ }
    await kvDel(`subon:${a1}`); await run('DELETE FROM accs WHERE aid=:i', { i: Number(a1) }); await show(listView());
  }
  return true;
}
/** s:aax = انصراف از مراحل افزودن */
export async function accsCancel(q) {
  if (String(q.data) !== 's:aax') return false;
  await answer(q); await kvDel(`ad:${q.from.id}`); await send(q.from.id, 'لغو شد. /start'); return true;
}

/** پیام‌های مراحل شماره/کد/رمز. true اگر مصرف شد. */
export async function accsMessage(m) {
  if (m.chat?.type !== 'private' || !m.from) return false;
  const uid = m.from.id, st = await kvGet(`ad:${uid}`);
  if (!st) return false;
  const text = String(m.contact?.phone_number || m.text || '').trim();
  if (text.startsWith('/')) { await kvDel(`ad:${uid}`); return false; }
  try { await tg('deleteMessage', { chat_id: m.chat.id, message_id: m.message_id }); } catch { /* نادیده */ }
  const c = await cred(); if (!c) return void await restart(uid, '❌ API در دسترس نیست.') || true;
  const call = async (op, args) => { try { const out = await account(op, { ...c, session: st.session || '', ...args }); return { ok: true, r: out }; } catch (e) { return { ok: false, error: String(e?.code || e?.message || e) }; } };
  if (st.step === 'phone') {
    const phone = '+' + toEn(text).replace(/\D/g, '');
    if (phone.length < 9) { await send(uid, 'شماره درست نیست؛ با کد کشور بفرست (مثل +98912…).'); return true; }
    const dup = await get('SELECT aid FROM accs WHERE phone=:p AND ready=1', { p: phone });
    if (dup) { await restart(uid, '❌ این شماره قبلاً اضافه شده.'); return true; }
    const out = await call('sendCode', { phone });
    if (!out.ok) { await restart(uid, `❌ ارسال کد نشد: <code>${esc(out.error.slice(0, 60))}</code>`); return true; }
    await kvSet(`ad:${uid}`, { ...st, step: 'code', phone, hash: out.r.hash, session: out.r.session || '' }, TTL);
    await send(uid, `✅ کد به تلگرام <code>${esc(phone)}</code> فرستاده شد.\nکد را بفرست.\n\n${CODE_WARN}`, kb([btn('انصراف', 's:aax', 'danger')])); return true;
  }
  if (st.step === 'code') {
    const code = normCode(text);
    if (!code) { await restart(uid, '❌ کد معتبر نبود (باید ۵ رقم باشد).'); return true; }
    const out = await call('signIn', { phone: st.phone, hash: st.hash, code });
    if (out.ok) return await finish(uid, { ...st, session: out.r.session || st.session }), true;
    if (out.error === 'SESSION_PASSWORD_NEEDED') { await kvSet(`ad:${uid}`, { ...st, step: 'password', session: out.r?.session || st.session }, TTL); await send(uid, '🔐 <b>رمز دومرحله‌ای</b> اکانت را بفرست.', kb([btn('انصراف', 's:aax', 'danger')])); return true; }
    await restart(uid, out.error === 'PHONE_CODE_EXPIRED' ? '❌ کد منقضی شد.' : '❌ کد درست نبود.'); return true;
  }
  if (st.step === 'password') {
    const out = await call('password', { password: String(m.text || '') });
    if (out.ok) return await finish(uid, { ...st, session: out.r.session || st.session }), true;
    await restart(uid, '❌ رمز درست نبود.'); return true;
  }
  return false;
}

async function finish(uid, st) {
  const owner = isOwner(uid), cost = owner ? 0 : await price(st.tier, st.days, 'n');
  const logout = async () => { try { await account('logout', { ...(await cred()), session: st.session }); } catch { /* نادیده */ } };
  if (!owner && !cost) { await logout(); return restart(uid, '❌ قیمت این پلن ثبت نشده؛ ورود لغو شد.'); }
  // هویت اکانت = آیدی عددی تلگرام (نه شماره/یوزرنیم): اکانت تکراری با هر شماره‌ای رد می‌شود. بررسی پیش از کسر هزینه.
  let tgid = 0;
  try { const me = await account('me', { ...(await cred()), session: st.session }); tgid = Number(me?.id || me?.r?.id || 0); } catch { /* بدون آیدی هم ادامه */ }
  if (tgid) for (const o of await all('SELECT aid FROM accs WHERE ready=1')) if (Number(await kvGet(`accid:${o.aid}`) || 0) === tgid) { await logout(); return restart(uid, '❌ این اکانت (با همین آیدی عددی) قبلاً اضافه شده است.'); }
  if (!owner && await debit(uid, cost, 'acct', `${st.tier}:${st.days}`) === null) { await logout(); return restart(uid, `❌ موجودی ${COIN} کافی نبود؛ ورود لغو شد.`); }
  const until = st.days ? now() + st.days * DAY : 0, sess = st.session ? JSON.stringify(st.session) : '';
  let row;
  try { row = await get('INSERT INTO accs(uid,phone,session,ready,tier,until,by_owner,ts) VALUES(:u,:p,:s,1,:t,:un,:b,:n) RETURNING aid', { u: uid, p: st.phone, s: sess, t: st.tier, un: until, b: owner ? 1 : 0, n: now() }); } catch (e) { row = null; console.error('accs insert', e?.message || e); }
  if (!row) {
    if (!owner) await credit(uid, cost, 'acct_refund', `${uid}:${now()}`);
    await logout();
    return restart(uid, '❌ ذخیرهٔ اکانت ناموفق بود' + (owner ? '.' : `؛ ${cost} ${COIN} برگشت.`));
  }
  if (tgid) await kvSet(`accid:${row.aid}`, tgid, 31536000 * 5);
  // اشتراک این اکانت فقط در accs است (جدا از «سلف بدون ورود» که در users می‌ماند)
  // موتور مستقل همین اکانت (تنظیمات، گروه‌ها، پاسخ‌ها و پنل خودش)
  { const na = await get('SELECT * FROM accs WHERE aid=:i', { i: row.aid }); if (na) await startSub(na); }
  await kvDel(`ad:${uid}`);
  await send(uid, `✅ اکانت ${esc(st.phone)} وصل و سلف ${NAME[st.tier]} (${dayTxt(st.days)}) فعال شد${owner ? ' (رایگان، مالک)' : ` — ${cost} ${COIN} کسر شد`}.\nشناسه: ${row.aid}`, kb([btn('🏠 منو', owner ? 's:own' : 's:home')]));
}
const reactionDelay = ms => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Apply a standard emoji or a custom emoji already present on the post from connected accounts.
 * Each account resolves the post link with its own session/access hash.
 * Paid Star reactions are not supported here.
 */
export async function reactAllAccounts(link, reactionInput) {
  if (!globalThis.__saghiSub?.()) await ensureSubs().catch(() => {});
  const target = String(link || '').trim();
  const custom = String(reactionInput?.custom || '').trim();
  const reaction = String(reactionInput?.emoji ?? reactionInput ?? '').trim();
  if (!target || (!custom && (!reaction || reaction.length > 16 || /\s/.test(reaction)))) {
    return { total: 0, ok: [], failed: [{ account: '—', error: 'لینک و یک ایموجی معتبر لازم است.' }] };
  }
  const rows = await all("SELECT * FROM accs WHERE ready=1 AND session<>'' ORDER BY aid");
  const ok = [], failed = [];
  const primary = await accountRow();
  if (primary?.ready) {
    const r = await useAccount('reactLink', { link: target, ...(custom ? { custom } : { emoji: reaction }) });
    if (r.ok) ok.push({ aid: 'main', label: String(primary.phone || 'اکانت اصلی') });
    else failed.push({ aid: 'main', label: String(primary.phone || 'اکانت اصلی'), error: String(r.error || 'خطای نامشخص').slice(0, 100) });
    await reactionDelay(1200);
  }
  for (const a of rows) {
    const label = String(a.phone || a.aid);
    const r = await viaSub(a, 'reactLink', { link: target, ...(custom ? { custom } : { emoji: reaction }) });
    if (r.ok) ok.push({ aid: a.aid, label });
    else failed.push({ aid: a.aid, label, error: String(r.error || 'خطای نامشخص').slice(0, 100) });
    await reactionDelay(1200);
  }
  return { total: rows.length + (primary?.ready ? 1 : 0), ok, failed };
}

/** خواندن اطلاعات پک با اولین نشست سالم. */
export async function stickerPackInfo(pack) {
  if (!globalThis.__saghiSub?.()) await ensureSubs().catch(() => {});
  const primary = await accountRow();
  if (primary?.ready) {
    const r = await useAccount('stickerPackInfo', { pack });
    if (r.ok) return r.r;
  }
  const rows = await all("SELECT * FROM accs WHERE ready=1 AND session<>'' ORDER BY aid");
  for (const a of rows) {
    const r = await viaSub(a, 'stickerPackInfo', { pack });
    if (r.ok) return r.r;
  }
  throw new Error('NO_ACCOUNT_CAN_READ_STICKER_PACK');
}

/** همهٔ نشست‌های متصل را به گروه اضافه می‌کند؛ خطای هر حساب جداگانه ثبت می‌شود. */
export async function joinStickerGroupAll(group) {
  if (!globalThis.__saghiSub?.()) await ensureSubs().catch(() => {});
  const primary = await accountRow(), rows = await all("SELECT * FROM accs WHERE ready=1 AND session<>'' ORDER BY aid");
  const ok = [], failed = [];
  if (primary?.ready) {
    const r = await useAccount('stickerJoin', { group });
    (r.ok ? ok : failed).push({ slot: 'main', label: String(primary.phone || 'اکانت اصلی'), title: r.ok ? String(r.r?.title || '') : '', chat_id: r.ok ? String(r.r?.chat_id || '') : '', error: r.ok ? '' : String(r.error || 'ERROR').slice(0, 100) });
    await reactionDelay(1200);
  }
  for (const a of rows) {
    const r = await viaSub(a, 'stickerJoin', { group });
    (r.ok ? ok : failed).push({ slot: String(a.aid), label: String(a.phone || a.aid), title: r.ok ? String(r.r?.title || '') : '', chat_id: r.ok ? String(r.r?.chat_id || '') : '', error: r.ok ? '' : String(r.error || 'ERROR').slice(0, 100) });
    await reactionDelay(1200);
  }
  return { total: rows.length + (primary?.ready ? 1 : 0), ok, failed };
}

/** ورود یک اکانت مشخص به گروه؛ هویت اکانت به مشتری نمایش داده نمی‌شود. */
export async function joinStickerGroupSlot(slot, group) {
  if (!globalThis.__saghiSub?.()) await ensureSubs().catch(() => {});
  if (String(slot) === 'main') {
    const primary = await accountRow();
    if (!primary?.ready) throw new Error('MAIN_ACCOUNT_NOT_READY');
    const r = await useAccount('stickerJoin', { group });
    if (!r.ok) throw new Error(r.error || 'STICKER_JOIN_FAILED');
    return r.r;
  }
  const a = await get("SELECT * FROM accs WHERE aid=:i AND ready=1 AND session<>''", { i: Number(slot) });
  if (!a) throw new Error('ACCOUNT_SLOT_NOT_READY');
  const r = await viaSub(a, 'stickerJoin', { group });
  if (!r.ok) throw new Error(r.error || 'STICKER_JOIN_FAILED');
  return r.r;
}

/** خروج فقط همان اکانت تخصیص‌یافته از گروه همان سفارش. */
export async function leaveStickerGroupSlot(slot, group) {
  if (!globalThis.__saghiSub?.()) await ensureSubs().catch(() => {});
  if (String(slot) === 'main') {
    const primary = await accountRow();
    if (!primary?.ready) throw new Error('MAIN_ACCOUNT_NOT_READY');
    const r = await useAccount('stickerLeave', { group });
    if (!r.ok) throw new Error(r.error || 'STICKER_LEAVE_FAILED');
    return r.r;
  }
  const a = await get("SELECT * FROM accs WHERE aid=:i AND ready=1 AND session<>''", { i: Number(slot) });
  if (!a) throw new Error('ACCOUNT_SLOT_NOT_READY');
  const r = await viaSub(a, 'stickerLeave', { group });
  if (!r.ok) throw new Error(r.error || 'STICKER_LEAVE_FAILED');
  return r.r;
}

/** ارسال یک استیکر از پک توسط نشست مشخص. */
export async function sendStickerFromSlot(slot, pack, group) {
  if (String(slot) === 'main') {
    const primary = await accountRow();
    if (!primary?.ready) throw new Error('MAIN_ACCOUNT_NOT_READY');
    const r = await useAccount('stickerSend', { pack, group });
    if (!r.ok) throw new Error(r.error || 'STICKER_SEND_FAILED');
    return r.r;
  }
  const a = await get('SELECT * FROM accs WHERE aid=:i AND ready=1 AND session<>\'\'', { i: Number(slot) });
  if (!a) throw new Error('ACCOUNT_SLOT_NOT_READY');
  const r = await viaSub(a, 'stickerSend', { pack, group });
  if (!r.ok) throw new Error(r.error || 'STICKER_SEND_FAILED');
  return r.r;
}

/** تعداد و وضعیت حساب‌های آمادهٔ استخر؛ حساب اصلی و همهٔ اکانت‌های فرعی مالک. */
export async function poolReadyInfo() {
  const primary = await accountRow();
  const rows = await all("SELECT * FROM accs WHERE ready=1 AND session<>'' ORDER BY aid");
  return { ready: !!primary?.ready || rows.length > 0, count: rows.length + (primary?.ready ? 1 : 0), slots: [...(primary?.ready ? ['main'] : []), ...rows.map(a => String(a.aid))] };
}

/** خواندن واکنش‌های موجود پست از هر نشست در دسترس؛ نتیجهٔ اولین نشست موفق کافی است. */
export async function probePoolAccounts(chat, msg) {
  if (!globalThis.__saghiSub?.()) await ensureSubs().catch(() => {});
  const primary = await accountRow();
  if (primary?.ready) {
    const r = await useAccount('reactions', { chat: String(chat), msg: Number(msg) });
    if (r.ok) return { ...r.r, via: 'main' };
  }
  const rows = await all("SELECT * FROM accs WHERE ready=1 AND session<>'' ORDER BY aid");
  for (const a of rows) {
    const r = await viaSub(a, 'reactions', { chat: String(chat), msg: Number(msg) });
    if (r.ok) return { ...r.r, via: a.aid };
  }
  throw new Error('NO_ACCOUNT_CAN_READ_POST');
}

/** اجرای یک واکنش از حساب اصلی و تمام اکانت‌های متصل؛ custom فقط شناسهٔ ایموجی موجود روی پست است. */
export async function reactPoolAccounts(chat, msg, reaction, slot = '') {
  if (!globalThis.__saghiSub?.()) await ensureSubs().catch(() => {});
  const args = { chat: String(chat), msg: Number(msg), ...(reaction?.custom ? { custom: String(reaction.custom) } : { emoji: String(reaction?.emoji || '') }) };
  const rows = await all("SELECT * FROM accs WHERE ready=1 AND session<>'' ORDER BY aid");
  const primary = await accountRow(), ok = [], failed = [];
  if ((!slot || slot === 'main') && primary?.ready) {
    const r = await useAccount('react', args);
    (r.ok ? ok : failed).push({ aid: 'main', error: r.ok ? '' : String(r.error || 'ERROR').slice(0, 100) });
  }
  for (const a of rows) {
    if (slot && slot !== String(a.aid)) continue;
    const r = await viaSub(a, 'react', args);
    (r.ok ? ok : failed).push({ aid: a.aid, error: r.ok ? '' : String(r.error || 'ERROR').slice(0, 100) });
  }
  return { total: rows.length + (primary?.ready ? 1 : 0), ok, failed };
}
