// پاداش ویژهٔ دعوت‌شده‌های دارای گیفت/NFT/لول تلگرام (معادل ref_rules/settle_traits پایتون). فقط نسخهٔ حرفه‌ای + اکانت واردشده.
import * as C from './mg_core.js';
import { useAccount, loggedIn } from './account.js';
// import نام‌دار (نه destructure) تا حلقهٔ import در بستهٔ Serverless مشکلی نسازد
import { all, get, run, now, esc, send, getS, putS, kvGet, kvSet, kvDel, money, B, K, P, F, user } from './mg_core.js';

export const KINDS = { nft: '🖼 گیفت NFT', gift: '🎁 گیفت معمولی', level: '🏅 لول تلگرام' };
export const MAX_TRIES = 4, RETRY_SEC = 1800;
export const rules = kind => all(kind ? 'SELECT * FROM ref_rules WHERE kind=:k ORDER BY lo,hi,id' : "SELECT * FROM ref_rules ORDER BY kind,lo,hi,id", kind ? { k: kind } : undefined);
export const rangeTxt = r => {
  const lo = Number(r.lo), hi = Number(r.hi);
  if (r.kind === 'level') return hi === lo ? `لول ${lo}` : hi <= 0 ? `لول ${lo} به بالا` : `لول ${lo} تا ${hi}`;
  return hi <= 0 ? `${lo}+` : hi === lo ? `${lo}` : `${lo} تا ${hi}`;
};
export async function addRule(kind, lo, hi, reward) {
  if (!KINDS[kind] || !(lo >= 0) || !(hi >= 0) || (hi > 0 && hi < lo) || !(reward > 0)) return null;
  const r = await all('INSERT INTO ref_rules(kind,lo,hi,reward,created_at) VALUES(:k,:l,:h,:r,:t) RETURNING id', { k: kind, l: Math.floor(lo), h: Math.floor(hi), r: reward, t: now() });
  return r[0]?.id ?? null;
}
export const delRule = id => run('DELETE FROM ref_rules WHERE id=:i', { i: id });
/** در هر دسته بهترین (بیشترین پاداش) قانون منطبق؛ دسته‌ها جمع می‌شوند. */
export async function matchRules(t) {
  const out = [];
  for (const kind of Object.keys(KINDS)) {
    const v = t[kind]; if (v === null || v === undefined) continue;
    let best = null;
    for (const r of await rules(kind)) if (v >= r.lo && (r.hi <= 0 || v <= r.hi) && (!best || r.reward > best.reward)) best = r;
    if (best && best.reward > 0) out.push([best, Number(best.reward)]);
  }
  return out;
}
export const enabled = async () => (await F('ref_traits_enabled')) && (await rules()).length > 0;
export async function rulesText() {
  const rs = await rules(); if (!rs.length) return '';
  const lines = [];
  for (const [k, l] of Object.entries(KINDS)) { const x = rs.filter(r => r.kind === k); if (x.length) { lines.push(`<b>${l}</b>`); for (const r of x) lines.push(`├ ${rangeTxt(r)} ← <b>${money(r.reward)}💎</b>`); } }
  return lines.join('\n');
}
export async function hint() { return (await enabled()) ? '🎁 اگر دوستتان گیفت (NFT یا معمولی) یا لول تلگرامی بالا داشته باشد پاداش ویژه هم می‌گیرید.' : ''; }

/** پرداخت یک‌بارهٔ پاداش‌ها؛ null اگر پیش‌تر پرداخت/بررسی شده. */
export async function payTraits(uid, t) {
  const u = await user(uid); if (!u || !u.referred_by) return null;
  await run('INSERT OR IGNORE INTO traits(user_id) VALUES(:u)', { u: uid });
  if (!(await all('UPDATE traits SET paid=1,json=:j,try_at=:t WHERE user_id=:u AND paid=0 RETURNING user_id', { j: JSON.stringify(t), t: now(), u: uid })).length) return null;
  const ref = u.referred_by, ms = await matchRules(t);
  if (!ms.length || !(await user(ref))) return [ref, 0, [], 0];
  let total = 0, bonus = 0;
  for (const [r, rw] of ms) { await C.addBal(ref, rw, 'referral_traits', `${uid}:${r.kind}`); bonus += await C.applyBonus(ref, rw, `traits:${uid}:${r.kind}`); total += rw; }
  return [ref, Math.round(total * 1e6) / 1e6, ms, Math.round(bonus * 1e6) / 1e6];
}
/** خواندن ویژگی‌ها با اکانت واردشده. null یعنی نشد (یوزرنیم ندارد/پیدا نشد). */
export async function collect(uid, username) {
  if (!username) return null;
  const r = await useAccount('userTraits', { username, uid });
  return r.ok ? { nft: r.r.nft ?? null, gift: r.r.gift ?? null, level: r.r.level ?? null } : null;
}
/** سنجش یک دعوت‌شده و پاداش به دعوت‌کننده. مجموع پاداش را برمی‌گرداند (۰ اگر چیزی نبود/هنوز منتظر). */
export async function settle(uid) {
  if (!(await enabled()) || !(await loggedIn())) return 0;
  const u = await user(uid); if (!u || !u.referred_by || !u.referral_paid) return 0;
  const since = Number(await getS('ref_traits_since', '0')); if (since && u.first_seen < since) return 0;
  await run('INSERT OR IGNORE INTO traits(user_id) VALUES(:u)', { u: uid });
  const row = await get('SELECT * FROM traits WHERE user_id=:u', { u: uid });
  if (row.paid || (row.tries > 0 && row.try_at > now() - RETRY_SEC)) return 0;
  await run('UPDATE traits SET tries=tries+1,try_at=:t WHERE user_id=:u', { t: now(), u: uid });
  const t = (await collect(uid, u.username || '')) || { nft: null, gift: null, level: null };
  const need = new Set((await rules()).map(r => r.kind));
  if ([...need].some(k => t[k] === null) && row.tries + 1 < MAX_TRIES) return 0;
  const r = await payTraits(uid, t); if (!r || r[1] <= 0) return 0;
  const [ref, total, ms, bonus] = r;
  const lines = [`🎁 دوستتان <a href="tg://user?id=${uid}">${esc(u.first_name || uid)}</a> ویژگی‌های ارزشمندی دارد و پاداش ویژه گرفتید:`, ...ms.map(([x, rw]) => `• ${KINDS[x.kind]} (${rangeTxt(x)}): <b>+${money(rw)}💎</b>`)];
  if (bonus > 0) lines.push(`🏅 بونوس سطح: <b>+${money(bonus)}💎</b>`);
  await send(ref, lines.join('\n')); await C.announceLevel(ref);
  return total;
}
/** سنجش‌های عقب‌افتادهٔ دعوت‌شده‌های یک دعوت‌کننده (بدون کرون: هنگام باز کردن منوی دعوت). */
export async function sweep(refId, limit = 2) {
  try {
    if (!(await enabled()) || !(await loggedIn())) return;
    const since = Number(await getS('ref_traits_since', '0'));
    const rows = await all('SELECT u.id FROM users u LEFT JOIN traits t ON t.user_id=u.id WHERE u.referred_by=:r AND u.referral_paid=1 AND u.first_seen>=:s AND COALESCE(t.paid,0)=0 AND COALESCE(t.try_at,0)<=:c ORDER BY u.id LIMIT :l', { r: refId, s: since, c: now() - RETRY_SEC, l: limit });
    for (const x of rows) await settle(x.id);
  } catch { /* بهترین‌تلاش */ }
}

// ── پنل مالک ──
export async function rulesView(note = null) {
  const on = await F('ref_traits_enabled'), t = await rulesText(), ok = await loggedIn(), rs = await rules();
  const rows = [[B(`${on ? '🟢' : '🔴'} پاداش گیفت/لول`, 'admin:rules:tog', on ? 'danger' : 'success')],
    [B('➕ NFT', 'admin:rules:add:nft'), B('➕ گیفت', 'admin:rules:add:gift'), B('➕ لول', 'admin:rules:add:level')]];
  for (const r of rs) rows.push([B(`🗑 ${KINDS[r.kind].slice(0, 2)} ${rangeTxt(r)} ← ${money(r.reward)}`, `admin:rules:del:${r.id}`, 'danger')]);
  rows.push([B('🔙 پنل', 'admin:home', 'danger')]);
  return [P('🎁 پاداش گیفت/لول دعوت‌شده‌ها', note, ok ? null : '⚠️ اکانت واردنشده؛ بدون اکانت ویژگی‌ها خوانده نمی‌شود (دکمهٔ «اکانت» در پنل).', t || 'هنوز قانونی نیست.', { hint: 'فقط دوستان جدید (بعد از روشن‌کردن) با یوزرنیم عمومی سنجیده می‌شوند؛ گیفت‌های مخفی دیده نمی‌شوند. پاداش یک‌بار پرداخت می‌شود.' }), K(...rows)];
}
export async function rulesCb(c, a, V) {
  const uid = c.uid;
  if (a[2] === 'tog' && !(await F('ref_traits_enabled')) && !(await loggedIn())) { await answer(c.q, '⚠️ اول اکانت را وصل کنید؛ بدون اکانت گیفت/لول خوانده نمی‌شود.', true); const [t, k] = await rulesView(); return V(t, k); }
  if (a[2] === 'tog') { const on = await F('ref_traits_enabled'); await putS('ref_traits_enabled', on ? '0' : '1'); if (!on && !Number(await getS('ref_traits_since', '0'))) await putS('ref_traits_since', now()); await C.audit(uid, 'flag', 'ref_traits_enabled'); }
  else if (a[2] === 'del') { await delRule(Number(a[3])); await C.audit(uid, 'rule_del', a[3]); }
  else if (a[2] === 'add' && KINDS[a[3]]) {
    await kvSet(`st:${uid}`, { s: 'arule', d: { kind: a[3] } }, 7200);
    const ex = a[3] === 'level' ? 'مثال: <code>10 0 5</code> یعنی لول ۱۰ به بالا ۵💎' : 'مثال: <code>3 0 4</code> یعنی ۳ گیفت یا بیشتر ۴💎';
    return V(P('➕ قانون ' + KINDS[a[3]], 'سه عدد بفرستید: <b>از  تا  پاداش</b> (تا=۰ یعنی بدون سقف)', ex), K([B('🔙', 'admin:rules', 'danger')]));
  }
  const [t, k] = await rulesView(); return V(t, k);
}
export async function rulesText_(c, m, st) {
  const n = String(m.text || '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).trim().split(/[\s,،]+/).map(Number);
  const id = n.length === 3 && n.every(Number.isFinite) ? await addRule(st.d.kind, n[0], n[1], n[2]) : null;
  if (!id) { await send(c.chat, '❌ سه عدد درست بفرستید: از  تا  پاداش (پاداش بزرگ‌تر از صفر).'); return true; }
  await kvDel(`st:${c.uid}`); await C.audit(c.uid, 'rule_add', `${st.d.kind}:${n.join('-')}`);
  const [t, k] = await rulesView('✅ قانون ذخیره شد.'); await send(c.chat, t, k); return true;
}
