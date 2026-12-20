/**
 * لابی بازی گروهی ساقی‌پول (مرجع Python: games.py) — شرط‌بندی چندنفره با تاس / چرخ شانس / عدد.
 * امنیت پول (ایرادهای نسخهٔ Python برطرف شده):
 *  - هر جایگاه با INSERT ... DO NOTHING رزرو می‌شود (ظرفیت اتمیک)؛ پول با UPDATE شرطی کم می‌شود (هرگز منفی نمی‌شود).
 *  - پایان/لغو فقط یک‌بار (claim `gl:fin:<id>`)؛ برای هر بازیکن claim `gl:out:<id>:<uid>` تعیین می‌کند «وارد بازی» یا «بازپرداخت».
 *  - لغو و انقضا (۱۰ دقیقه) همه را کامل پس می‌دهند؛ برنده فقط یک‌بار پول می‌گیرد؛ کارمزد ۵٪ از مجموع کسر می‌شود.
 * دستور: «لابی تاس|چرخ|عدد <مبلغ>» در گروه. callback: gl:<id>:join|go|cancel
 */
import { all, get, run, now, esc, rnd, btn, kb, panel, kvGet, kvSet } from './kit.js';
import { creditMoney, spendMoney } from './economy.js';
import { recordActivity } from './progression.js';

export const TYPES = { 'تاس': { key: 'dice', title: '🎲 تاس', how: 'هر نفر دو تاس می‌اندازد؛ مجموع بالاتر برنده است.' }, 'چرخ': { key: 'wheel', title: '🎡 چرخ شانس', how: 'یک برنده کاملاً تصادفی (شانس برابر) انتخاب می‌شود.' }, 'عدد': { key: 'number', title: '🔢 عدد', how: 'به هر نفر عددی ۱ تا ۱۰۰ می‌رسد؛ عدد بزرگ‌تر برنده است.' } };
export const MIN_STAKE = 10, MAX_STAKE = 5000, MAX_PLAYERS = 6, TTL = 600, FEE = 0.05;
const faN = n => Number(n).toLocaleString('en-US');
const claim = async k => (await all("INSERT INTO kv(k,v,until) VALUES(:k,'1',0) ON CONFLICT(k) DO NOTHING RETURNING k", { k })).length === 1;
const lobKb = id => kb([btn('✅ ورود به بازی', `gl:${id}:join`, 'success'), btn('▶️ شروع', `gl:${id}:go`, 'primary')], [btn('❌ لغو (سازنده)', `gl:${id}:cancel`, 'danger')]);

async function slots(id) {
  const rows = await all('SELECT k,v FROM kv WHERE k LIKE :p ORDER BY k', { p: `gl:slot:${id}:%` });
  return rows.map(r => { try { return JSON.parse(r.v); } catch { return null; } }).filter(Boolean);
}
async function refundOne(id, p, why) {
  if (!p.paid || !(await claim(`gl:out:${id}:${p.uid}`))) return false;
  await creditMoney(p.uid, p.stake, `lobby_refund:${why}`); return true;
}
function board(l, ps) {
  const T = Object.values(TYPES).find(t => t.key === l.type);
  return panel(`${T.title} — لابی باز`, [`💰 مبلغ ورودی: <b>${faN(l.stake)}</b> (کارمزد ۵٪ از مجموع)`, T.how, `👥 بازیکنان (${ps.filter(p => p.paid).length}/${MAX_PLAYERS}): ${ps.filter(p => p.paid).map(p => esc(p.name)).join('، ') || '—'}`, '', '✅ «ورود به بازی»: مبلغ از کیفت کم می‌شود و تا پایان بازی نگه داشته می‌شود.', '▶️ «شروع»: فقط سازنده (حداقل ۲ نفر). ❌ «لغو»: فقط سازنده؛ پول همه برمی‌گردد.', '⏱ اگر ۱۰ دقیقه شروع نشود، لابی خودکار بسته و پول‌ها پس داده می‌شود.']);
}
export async function lobbyHelp() {
  return panel('🎮 لابی بازی گروهی', ['دستور (فقط در گروه): <code>لابی تاس 100</code> · <code>لابی چرخ 50</code> · <code>لابی عدد 200</code>', `مبلغ ورودی ${MIN_STAKE} تا ${faN(MAX_STAKE)}؛ ۲ تا ${MAX_PLAYERS} نفر.`, 'برنده همهٔ مبلغ (منهای ۵٪ کارمزد) را می‌برد. لغو یا انقضا = بازگشت کامل پول.']);
}
export async function lobbyCreate(uid, name, chat, text) {
  const m = String(text).trim().match(/^لابی\s+(\S+)\s+(\d{1,7})$/); if (!m || !TYPES[m[1]]) return { ok: false, text: await lobbyHelp() };
  const stake = Number(m[2]); if (stake < MIN_STAKE || stake > MAX_STAKE) return { ok: false, text: panel('⚠️ مبلغ نامعتبر', [`مبلغ باید بین ${MIN_STAKE} و ${faN(MAX_STAKE)} باشد.`]) };
  const act = await all("SELECT k FROM kv WHERE k LIKE :p AND until>:n", { p: `gl:open:${chat}:%`, n: now() }); if (act.length >= 2) return { ok: false, text: panel('⚠️ لابی فعال', ['در این گروه دو لابی باز وجود دارد؛ اول آن‌ها را تمام کنید.']) };
  const id = Math.random().toString(36).slice(2, 8) + now().toString(36);
  const l = { id, chat: String(chat), owner: uid, type: TYPES[m[1]].key, stake, created: now(), exp: now() + TTL };
  await kvSet(`gl:l:${id}`, l, 0); await kvSet(`gl:open:${chat}:${id}`, 1, TTL + 60);
  const j = await join(id, uid, name); if (!j.ok) { await close(id, 'fail'); return { ok: false, text: panel('⚠️ ساخت لابی ناموفق', [j.message]) }; }
  const ps = await slots(id); return { ok: true, id, text: board(l, ps), keyboard: lobKb(id) };
}
async function join(id, uid, name) {
  const l = await kvGet(`gl:l:${id}`); if (!l) return { ok: false, message: 'این لابی دیگر وجود ندارد.' };
  if (await get("SELECT k FROM kv WHERE k=:k", { k: `gl:fin:${id}` })) return { ok: false, message: 'این لابی بسته شده است.' };
  if (now() > l.exp) return { ok: false, message: 'مهلت لابی تمام شده است.' };
  const cur = await slots(id); if (cur.some(p => p.uid === uid)) return { ok: false, message: 'قبلاً وارد شده‌ای.' };
  let n = 0;
  for (let i = 1; i <= MAX_PLAYERS; i++) { const k = `gl:slot:${id}:${i}`; if ((await all("INSERT INTO kv(k,v,until) VALUES(:k,:v,0) ON CONFLICT(k) DO NOTHING RETURNING k", { k, v: JSON.stringify({ uid, name, stake: l.stake, paid: false }) })).length === 1) { n = i; break; } }
  if (!n) return { ok: false, message: 'لابی پر است.' };
  const sk = `gl:slot:${id}:${n}`;
  // یک نفر نباید دو جایگاه بگیرد (درخواست هم‌زمان): اگر قبلی دارد این را آزاد کن
  const dup = (await slots(id)).filter(p => p.uid === uid); if (dup.length > 1) { await run('DELETE FROM kv WHERE k=:k', { k: sk }); return { ok: false, message: 'قبلاً وارد شده‌ای.' }; }
  if (!(await spendMoney(uid, l.stake, 'lobby_stake'))) { await run('DELETE FROM kv WHERE k=:k', { k: sk }); return { ok: false, message: `موجودی کافی نیست (لازم: ${faN(l.stake)}).` }; }
  await kvSet(sk, { uid, name, stake: l.stake, paid: true }, 0);
  if (await get('SELECT k FROM kv WHERE k=:k', { k: `gl:fin:${id}` })) { // هم‌زمان با بسته‌شدن: همان‌جا تعیین تکلیف می‌شود
    const refunded = await refundOne(id, { uid, stake: l.stake, paid: true }, 'late');
    if (refunded) return { ok: false, message: 'لابی همان لحظه بسته شد؛ پولت برگشت.' };
  }
  return { ok: true };
}
async function close(id, why) { await run('DELETE FROM kv WHERE k LIKE :p', { p: `gl:open:%:${id}` }); }
async function roll(type, ps) {
  const sc = ps.map(p => ({ ...p, s: type === 'dice' ? rnd(1, 6) + rnd(1, 6) : type === 'number' ? rnd(1, 100) : 0 }));
  if (type === 'wheel') return { winner: sc[rnd(0, sc.length - 1)], sc };
  let pool = sc; for (let g = 0; g < 20 && pool.length > 1; g++) { const top = Math.max(...pool.map(p => p.s)); pool = pool.filter(p => p.s === top); if (pool.length > 1) pool = pool.map(p => ({ ...p, s: type === 'dice' ? rnd(1, 6) + rnd(1, 6) : rnd(1, 100) })); }
  return { winner: pool[rnd(0, pool.length - 1)], sc };
}
/** پایان یک‌باره؛ خروجی: { text } */
async function settle(id, mode) {
  const l = await kvGet(`gl:l:${id}`); if (!l) return null;
  if (!(await claim(`gl:fin:${id}`))) return null; await close(id, mode);
  const all0 = (await slots(id)).filter(p => p.paid);
  if (mode !== 'go' || all0.length < 2) { let n = 0; for (const p of all0) if (await refundOne(id, p, mode)) n++; return { l, text: panel('↩️ لابی بسته شد', [mode === 'go' ? 'بازیکن کافی نبود.' : mode === 'expire' ? 'مهلت تمام شد.' : 'سازنده لغو کرد.', `💰 پول ${n} نفر کامل برگشت.`]), refunded: all0.map(p => p.uid) }; }
  const inn = []; for (const p of all0) if (await claim(`gl:out:${id}:${p.uid}`)) inn.push(p); // کسی که هم‌زمان بازپرداخت شده کنار می‌ماند
  if (inn.length < 2) { for (const p of inn) { await creditMoney(p.uid, p.stake, 'lobby_refund:few'); } return { l, text: panel('↩️ لابی بسته شد', ['بازیکن کافی نبود؛ پول‌ها برگشت.']) }; }
  const potTotal = inn.length * l.stake, fee = Math.floor(potTotal * FEE), prize = potTotal - fee;
  const { winner, sc } = await roll(l.type, inn);
  await creditMoney(winner.uid, prize, 'lobby_win');
  for (const p of inn) await recordActivity(p.uid, p.uid === winner.uid ? 'lobby_win' : 'lobby_play', 1, 3).catch(() => {});
  const T = Object.values(TYPES).find(t => t.key === l.type);
  return { l, text: panel(`${T.title} — نتیجه`, [...sc.map(p => `${p.uid === winner.uid ? '🏆' : '▫️'} ${esc(p.name)}${l.type === 'wheel' ? '' : `: <b>${p.s}</b>`}`), '', `🎉 برنده: <b>${esc(winner.name)}</b> — 💰 +${faN(prize)}`, `🏦 کارمزد: ${faN(fee)}`]), winner: winner.uid, prize };
}
export async function lobbyCallback(q) {
  const [kind, id, act] = String(q.data || '').split(':'); if (kind !== 'gl') return { handled: false };
  const uid = q.from.id, name = q.from.first_name || String(uid);
  const l = await kvGet(`gl:l:${id}`); if (!l) return { handled: true, message: 'این لابی تمام شده است.', alert: true };
  if (act === 'join') {
    const j = await join(id, uid, name); if (!j.ok) return { handled: true, message: j.message, alert: true };
    const ps = await slots(id); const t = board(l, ps);
    if (ps.filter(p => p.paid).length >= MAX_PLAYERS) { const r = await settle(id, 'go'); return { handled: true, message: 'ظرفیت کامل شد؛ بازی شروع شد!', text: r ? r.text : t }; }
    return { handled: true, message: 'وارد شدی ✅', text: t, keyboard: lobKb(id) };
  }
  if (uid !== l.owner) return { handled: true, message: 'فقط سازندهٔ لابی می‌تواند.', alert: true };
  if (act === 'go') { const r = await settle(id, 'go'); return r ? { handled: true, message: '', text: r.text } : { handled: true, message: 'این لابی قبلاً بسته شده.', alert: true }; }
  if (act === 'cancel') { const r = await settle(id, 'cancel'); return r ? { handled: true, message: 'لغو شد.', text: r.text } : { handled: true, message: 'این لابی قبلاً بسته شده.', alert: true }; }
  return { handled: false };
}
/** از tick صدا زده می‌شود: لابی‌های منقضی را می‌بندد و پول را پس می‌دهد */
export async function lobbyTick(send) {
  const rows = await all("SELECT k FROM kv WHERE k LIKE 'gl:l:%'"); const t = now();
  for (const r of rows) {
    const id = r.k.slice(5), l = await kvGet(r.k); if (!l || t <= l.exp + 5) continue;
    const fin = await get('SELECT k FROM kv WHERE k=:k', { k: `gl:fin:${id}` });
    if (!fin) { const s = await settle(id, 'expire'); if (s) { try { await send(l.chat, s.text); } catch { /* */ } } }
    if (t > l.exp + 86400) { await run("DELETE FROM kv WHERE k LIKE :a OR k LIKE :b OR k LIKE :c OR k=:d", { a: `gl:slot:${id}:%`, b: `gl:out:${id}:%`, c: `gl:fin:${id}`, d: r.k }); }
  }
}
export const lobbyMatch = word => /^لابی(\s|$)/.test(word);
export async function lobbyCommand(m, word) {
  if (!['group', 'supergroup'].includes(m.chat.type)) return { ok: false, text: panel('🎮 لابی', ['لابی فقط داخل گروه ساخته می‌شود.']) };
  if (word === 'لابی') return { ok: true, text: await lobbyHelp() };
  const u = await get('SELECT id,name FROM users WHERE id=:i', { i: m.from.id }); if (!u) return { ok: false, text: panel('⚠️', ['اول /start بزن.']) };
  return lobbyCreate(u.id, u.name, m.chat.id, word);
}
