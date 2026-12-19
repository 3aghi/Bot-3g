/**
 * ساقی‌پول — جوین اجباری (اصلی + بخشی: ساقی/شهر/لابی/راهنما) و اخبار خودکار (معادل admin_forcejoin / admin_news پایتون).
 * جوین اجباری برای مالک/مدیر اعمال نمی‌شود؛ خطای API تلگرام (null) کاربر را مسدود نمی‌کند.
 */
import { all, get, run, now, esc, btn, kb, panel, tg, send, isMember, kvGet, kvSet, kvDel, ownerId } from './kit.js';

const KEY = 'pool_owner:';
const getS = async k => (await get('SELECT value FROM settings WHERE key=:k', { k: KEY + k }))?.value ?? '';
const putS = (k, v) => run('INSERT INTO settings(key,value) VALUES(:k,:v) ON CONFLICT(key) DO UPDATE SET value=:v', { k: KEY + k, v: String(v) });
const isRoot = uid => Number(uid) === Number(ownerId());
const back = (uid, to = 'main', label = '↩️ پنل') => btn(label, `o:${uid}:${to}`, 'danger');
export const SECTIONS = { global: '🌐 اصلی ربات', saqi: '🍶 ساقی', city: '🏙 شهر', lobby: '🎲 لابی/بازی‌ها', guide: '📚 راهنما' };
const chanUrl = c => (/^@/.test(c) ? `https://t.me/${c.slice(1)}` : /^https?:/.test(c) ? c : '');

export const joinSectionOfWord = word => {
  if (/^(ساقی|saqi|غذا|food|پول|موجودی|روزانه|daily)$/.test(word) || /^اسم ساقی /.test(word)) return 'saqi';
  if (/^شهر/.test(word)) return 'city';
  if (/^(سکه|تاس|دوئل|دزدی|بنگ|شلیک|حمله)/.test(word)) return 'lobby';
  if (/^(راهنما|help|راهنمای)/.test(word)) return 'guide';
  return null;
};
/** null = مجاز؛ وگرنه { text, keyboard } برای نمایش به کاربر */
export async function joinGate(uid, section) {
  const chans = [];
  const g = await getS('fj:global'); if (g) chans.push(g);
  if (section && section !== 'global') { const s = await getS('fj:' + section); if (s && !chans.includes(s)) chans.push(s); }
  const miss = [];
  for (const c of chans) {
    const ck = `jm:${uid}:${c}`; if (await kvGet(ck)) continue;
    const m = await isMember(c, uid);
    if (m === false) miss.push(c); else await kvSet(ck, 1, 90);
  }
  if (!miss.length) return null;
  return { text: panel('🔒 عضویت لازم است', ['برای استفاده از این بخش اول در کانال زیر عضو شو و بعد دوباره امتحان کن:', ...miss.map(esc)]), keyboard: kb(...miss.map(c => [btn('📣 عضویت در کانال', '', 'success', chanUrl(c) || 'https://t.me')])) };
}

// ── اخبار خودکار (tick میزبان) ──
const IV = [1, 3, 6, 12, 24];
async function newsCfg() { try { return { text: await getS('news:text'), on: (await getS('news:on')) === '1', iv: Number(await getS('news:iv')) || 6, pv: (await getS('news:pv')) !== '0', gr: (await getS('news:gr')) !== '0', ch: JSON.parse((await getS('news:ch')) || '[]'), last: Number(await getS('news:last')) || 0 }; } catch { return { text: '', on: false, iv: 6, pv: true, gr: true, ch: [], last: 0 }; } }
export async function newsTick() {
  const c = await newsCfg(); if (!c.on || !c.text) return false;
  let cur = await kvGet('news:cur');
  if (!cur) { if (now() - c.last < c.iv * 3600) return false; cur = { pv: -(2 ** 52), gr: 0, ch: 0 }; await putS('news:last', now()); }
  const tz = new Date(Date.now() + 12600000).getUTCHours(); if (tz < 8 && !cur.started) { await kvDel('news:cur'); await putS('news:last', now() - c.iv * 3600 + 1800); return false; }
  cur.started = 1;
  if (!cur.gdone && c.gr) { for (const r of await all('SELECT chat_id id FROM pool_groups LIMIT 60')) await send(r.id, c.text); cur.gdone = 1; }
  if (!cur.cdone && c.ch.length) { for (const ch of c.ch.slice(0, 10)) await send(ch, c.text); cur.cdone = 1; }
  if (c.pv) { const rows = await all('SELECT id FROM users WHERE id>:l ORDER BY id LIMIT 25', { l: cur.pv }); for (const r of rows) { await send(r.id, c.text); cur.pv = r.id; } if (rows.length === 25) { await kvSet('news:cur', cur, 7200); return true; } }
  await kvDel('news:cur'); return true;
}

// ── پنل‌ها ──
async function fjHome(uid) {
  const lines = []; for (const [k, v] of Object.entries(SECTIONS)) { const c = await getS('fj:' + k); lines.push(`${c ? '🟢' : '⚪'} ${v}: ${c ? esc(c) : 'خاموش'}`); }
  return [panel('🔒 جوین اجباری', lines, '🌐 اصلی = قبل از هر بخش · 🧩 بخشی = فقط همان بخش (اگر هر دو فعال باشند هر دو بررسی می‌شوند). ربات باید در کانال ادمین باشد.'),
    kb(...Object.entries(SECTIONS).map(([k, v]) => [btn(v, `o:${uid}:fjs:${k}`, 'primary')]), [btn('🗑 حذف همه', `o:${uid}:fjc`, 'danger')], [back(uid)])];
}
async function newsHome(uid) {
  const c = await newsCfg();
  return [panel('📰 اخبار خودکار', [`وضعیت: ${c.on ? '🟢 روشن' : '🔴 خاموش'} · هر ${c.iv} ساعت`, `هدف: ${c.pv ? '✅ پیوی ' : ''}${c.gr ? '✅ گروه‌ها ' : ''}${c.ch.length ? `✅ ${c.ch.length} کانال` : ''}`, `متن: ${c.text ? esc(c.text.slice(0, 200)) : '— ثبت نشده'}`], 'ارسال بین ساعت ۸ تا ۲۴ تهران و دسته‌ای انجام می‌شود.'),
    kb([btn(c.on ? '🟢 روشن (خاموش کن)' : '🔴 خاموش (روشن کن)', `o:${uid}:nwt:on`, c.on ? 'success' : 'danger'), btn('📝 متن خبر', `o:${uid}:nwi:text`)],
      [btn(`${c.pv ? '✅' : '▫️'} پیوی`, `o:${uid}:nwt:pv`), btn(`${c.gr ? '✅' : '▫️'} گروه‌ها`, `o:${uid}:nwt:gr`), btn('📣 کانال‌ها', `o:${uid}:nwi:ch`)],
      IV.map(h => btn(`${c.iv === h ? '✅ ' : ''}${h}س`, `o:${uid}:nwv:${h}`)), [btn('🗑 پاک‌کردن خبر', `o:${uid}:nwx`, 'danger')], [back(uid)])];
}
export const mainRows = uid => (isRoot(uid) ? [[btn('🔒 جوین اجباری', `o:${uid}:fj`, 'success'), btn('📰 اخبار', `o:${uid}:nw`, 'success')]] : []);
export const GUIDE = ['🔒 <b>جوین اجباری</b> (فقط مالک) — کانال اجباری برای کل ربات یا فقط ساقی/شهر/لابی/راهنما', '📰 <b>اخبار</b> (فقط مالک) — پیام خودکار هر چند ساعت به پیوی، گروه‌ها و کانال‌ها'];

export async function handle(uid, act, a) {
  if (!isRoot(uid)) return null;
  const ok = (message, view, alert = false) => ({ handled: true, message, ...(view ? { text: view[0], keyboard: view[1] } : {}), alert });
  if (act === 'fj') return ok('', await fjHome(uid));
  if (act === 'fjs') { if (!(a in SECTIONS)) return null; const c = await getS('fj:' + a); return ok('', [panel(SECTIONS[a], [c ? `کانال فعلی: ${esc(c)}` : 'خاموش']), kb([btn('✏️ ثبت/تغییر کانال', `o:${uid}:fji:${a}`, 'success')], c ? [btn('🗑 حذف', `o:${uid}:fjd:${a}`, 'danger')] : [], [back(uid, 'fj', '↩️ جوین اجباری')])]); }
  if (act === 'fji') { await kvSet(`os:${uid}`, { s: 'fj', sec: a }, 900); return ok('', [panel('✏️ کانال', ['@username کانال را بفرستید (ربات باید ادمین کانال باشد).']), kb([back(uid, 'fj', '❌ انصراف')])]); }
  if (act === 'fjd') { await putS('fj:' + a, ''); return ok('حذف شد', await fjHome(uid)); }
  if (act === 'fjc') { for (const k of Object.keys(SECTIONS)) await putS('fj:' + k, ''); return ok('همه حذف شد', await fjHome(uid)); }
  if (act === 'nw') return ok('', await newsHome(uid));
  if (act === 'nwt') { const k = { on: 'news:on', pv: 'news:pv', gr: 'news:gr' }[a]; if (!k) return null; const cur = k === 'news:on' ? (await getS(k)) === '1' : (await getS(k)) !== '0'; await putS(k, cur ? '0' : '1'); return ok('انجام شد', await newsHome(uid)); }
  if (act === 'nwv' && IV.includes(Number(a))) { await putS('news:iv', a); return ok('', await newsHome(uid)); }
  if (act === 'nwi') { await kvSet(`os:${uid}`, { s: 'nw', f: a }, 900); return ok('', [panel(a === 'text' ? '📝 متن خبر' : '📣 کانال‌های خبر', [a === 'text' ? 'متن خبر را بفرستید.' : 'کانال‌ها را با فاصله بفرستید (@a @b)؛ برای پاک‌کردن: حذف']), kb([back(uid, 'nw', '❌ انصراف')])]); }
  if (act === 'nwx') { await putS('news:text', ''); await putS('news:on', '0'); await kvDel('news:cur'); return ok('پاک شد', await newsHome(uid)); }
  return null;
}
export async function input(m, st) {
  const uid = m.from.id, text = String(m.text || '').trim(), say = (t, k) => send(m.chat.id, t, k);
  if (!isRoot(uid)) return false;
  if (st.s === 'fj') {
    const c = text.replace('https://t.me/', '@').replace(/\/$/, '');
    if (!/^@[A-Za-z][A-Za-z0-9_]{3,31}$/.test(c)) { await say('❌ آیدی کانال را به شکل @username بفرستید.'); return true; }
    const me = await tg('getMe', {}), mem = await tg('getChatMember', { chat_id: c, user_id: me.r?.id });
    if (!mem.ok || !['administrator', 'creator'].includes(mem.r.status)) { await say('❌ کانال پیدا نشد یا ربات در آن ادمین نیست.'); return true; }
    await putS('fj:' + st.sec, c); const [t, k] = await fjHome(uid); await say('✅ ثبت شد.\n' + t, k); return true;
  }
  if (st.s === 'nw') {
    if (st.f === 'text') await putS('news:text', text.slice(0, 3000));
    else await putS('news:ch', JSON.stringify(text === 'حذف' ? [] : text.split(/\s+/).filter(x => /^@[A-Za-z]\w{3,31}$/.test(x)).slice(0, 10)));
    const [t, k] = await newsHome(uid); await say('✅ ذخیره شد.\n' + t, k); return true;
  }
  return false;
}
