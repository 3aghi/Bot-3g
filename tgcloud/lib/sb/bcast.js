// ارسال انبوه با دستور هوش مصنوعی («دستیار این پست کانال را برای ۵۰ نفر از پیوی‌هام بفرست»). دست‌نویس؛ مولد نباید بازتولیدش کند.
// صادقانه: Business فقط به پیوی‌هایی اجازهٔ پیام می‌دهد که در ۲۴ ساعت اخیر پیام داده‌اند؛ گروه/کانال از این راه قابل‌دسترس نیست.
// همیشه پیش‌نمایش + تأیید مالک؛ ارسال دسته‌ای (۲۵ تا در هر نوبت) و ادامه با dueTick چون سرور تایمر ندارد.
import { ai } from './ai_sdk.js';
import { ownerId, all, get, now, esc, btn, kb, tg, send, kvGet, kvSet, kvDel, answer, edit } from './kit.js';
import { faNum } from './vars.js';

const DAY = 86400, BATCH = 25;
const maxFor = uid => (Number(uid) === ownerId() ? 200 : 30);
const jparse = t => { const m = String(t).match(/\{[\s\S]*\}/); if (!m) return null; try { return JSON.parse(m[0]); } catch { return null; } };

async function candidates(uid) {
  return all("SELECT p.chat AS chat,p.name AS name,p.last_ts AS ts,COALESCE(i.cat,'other') AS cat FROM sb_peers p LEFT JOIN sb_inbox i ON i.k=p.k WHERE p.uid=:u AND p.chat>0 AND p.chat<>:u AND p.mute=0 ORDER BY p.last_ts DESC LIMIT 300", { u: uid });
}
const CATFA = { friend: 'دوست', biz: 'کاری', urgent: 'ضروری', need: 'نیازمند', spam: 'اسپم', other: 'عادی' };

/** انتخاب گیرنده‌ها: «همه»، دسته (دوست/کاری…) یا شرط آزاد که هوش مصنوعی روی اسم‌ها اعمال می‌کند (مثلاً «پسرها»؛ حدسی است). */
async function pick(uid, who, rows) {
  const w = String(who || 'همه').trim();
  if (/^(همه|all|\*|هر کس|همهٔ پیوی‌ها)$/i.test(w) || !w) return rows;
  const cat = Object.entries(CATFA).find(([, fa]) => w.includes(fa) && /(دوست|کاری|ضروری|مشتری)/.test(w));
  if (cat && !/پسر|دختر|آقا|خانم/.test(w)) return rows.filter(r => r.cat === cat[0]);
  const list = rows.slice(0, 200).map((r, i) => `${i}) ${r.name || '؟'} [${CATFA[r.cat] || ''}]`).join('\n');
  const raw = await ai({ system: 'از فهرست مخاطب‌ها، فقط آن‌هایی را انتخاب کن که با شرط کاربر می‌خوانند (شرط‌هایی مثل جنسیت را از روی اسم حدس بزن؛ اگر مطمئن نیستی نیاور). فقط JSON: {"idx":[شماره‌ها]}', messages: [{ role: 'user', text: `شرط: ${w.slice(0, 120)}\n\n${list}` }], max: 700, temperature: 0 });
  const j = jparse(raw), idx = Array.isArray(j?.idx) ? j.idx.map(Number).filter(n => Number.isInteger(n) && n >= 0 && n < Math.min(200, rows.length)) : [];
  return [...new Set(idx)].map(i => rows[i]);
}

/** لینک/ارجاع به پست کانال → { link, text } یا null */
async function resolvePost(uid, post) {
  const p = typeof post === 'string' ? { ref: post } : (post || {});
  const ref = String(p.ref || p.link || '').trim();
  let chat = 0, uname = '', mid = Number(p.mid) || 0;
  let m = /t\.me\/c\/(\d+)\/(\d+)/.exec(ref);
  if (m) { chat = -Number('100' + m[1]); mid = Number(m[2]); }
  else if ((m = /(?:t\.me\/|@)([A-Za-z][A-Za-z0-9_]{3,31})(?:\/(\d+))?/.exec(ref))) {
    uname = m[1]; if (m[2]) mid = Number(m[2]);
    const g = await tg('getChat', { chat_id: '@' + uname }); if (!g.ok || !g.r?.id) return null; chat = g.r.id;
  } else if (!ref) { // «پست جدید کانال» بدون لینک: تازه‌ترین پست کانال‌های شناخته‌شده
    const r = await get('SELECT p.chat,p.mid,p.text,c.uname FROM sb_posts p JOIN sb_chans c ON c.chat=p.chat AND c.uid=:u ORDER BY p.id DESC LIMIT 1', { u: uid });
    if (!r) return null;
    return { link: r.uname ? `https://t.me/${r.uname}/${r.mid}` : `https://t.me/c/${String(r.chat).replace(/^-100/, '')}/${r.mid}`, text: r.text };
  } else return null;
  if (!uname) uname = (await get('SELECT uname FROM sb_chans WHERE uid=:u AND chat=:c', { u: uid, c: chat }))?.uname || '';
  const row = mid ? await get('SELECT mid,text FROM sb_posts WHERE chat=:c AND mid=:m ORDER BY id DESC LIMIT 1', { c: chat, m: mid }) : await get('SELECT mid,text FROM sb_posts WHERE chat=:c ORDER BY id DESC LIMIT 1', { c: chat });
  mid = mid || row?.mid || 0; if (!mid) return null;
  return { link: uname ? `https://t.me/${uname}/${mid}` : `https://t.me/c/${String(chat).replace(/^-100/, '')}/${mid}`, text: row?.text || '' };
}

/** از runAssistant صدا زده می‌شود. خروجی: متنی که به گزارش مالک اضافه می‌شود. */
export async function planBroadcast(uid, spec) {
  const conn = (await get('SELECT conn FROM sb_selfs WHERE uid=:u', { u: uid }))?.conn;
  if (!conn) return '⚠️ برای ارسال انبوه، اتصال Business لازم است.';
  let body = String(spec?.text || '').trim().slice(0, 1500), pv = '';
  if (spec?.post) {
    const r = await resolvePost(uid, spec.post);
    if (!r) return '🔗 کدام پست؟ لینک پست (مثل t.me/نام_کانال/123) را بده تا بروم ببینم. اگر بگویی «پست جدید»، ربات باید ادمین کانال باشد.';
    body = `${body ? body + '\n\n' : ''}${r.link}`; pv = r.text ? `\n📰 پست: ${esc(r.text.slice(0, 160))}` : '';
  }
  if (!body) return '✍️ متن یا پستی که باید بفرستم را مشخص کن.';
  const rows = await candidates(uid);
  if (!rows.length) return '👥 هنوز مخاطبی ندارم (پیوی‌ها بعد از اولین پیامشان ثبت می‌شوند).';
  let chosen;
  try { chosen = await pick(uid, spec?.who, rows); } catch { return '⚠️ هوش مصنوعی الان جواب نداد؛ دوباره امتحان کن.'; }
  const lim = Math.min(maxFor(uid), Math.max(1, Number(spec?.limit) || 50));
  const fresh = chosen.filter(r => r.ts >= now() - DAY), stale = chosen.length - fresh.length, ids = fresh.slice(0, lim);
  if (!ids.length) return chosen.length ? `⚠️ ${faNum(chosen.length)} نفر پیدا شدند ولی هیچ‌کدام در ۲۴ ساعت اخیر پیام نداده‌اند؛ تلگرام به سلف اجازهٔ پیام به آن‌ها را نمی‌دهد.` : '⚠️ کسی با این شرط پیدا نشد.';
  await kvSet(`bc:${uid}`, { ids: ids.map(r => ({ c: r.chat, n: (r.name || '').slice(0, 40) })), body }, 1800);
  await send(uid, `📣 <b>ارسال گروهی — منتظر تأیید تو</b>\n👥 ${faNum(ids.length)} نفر: ${ids.slice(0, 12).map(r => esc(r.name || '؟')).join('، ')}${ids.length > 12 ? ' …' : ''}${stale ? `\n⏳ ${faNum(stale)} نفر دیگر بیش از ۲۴ ساعت ساکت‌اند و تلگرام اجازهٔ پیام به آن‌ها را نمی‌دهد (کنار گذاشته شدند).` : ''}\n\n<blockquote>${esc(body.slice(0, 600))}</blockquote>${pv}\n\n${/پسر|دختر|آقا|خانم/.test(String(spec?.who)) ? '⚠️ انتخاب بر اساس حدس از روی اسم است؛ فهرست را نگاه کن.\n' : ''}با تأیید، ${faNum(Math.min(BATCH, ids.length))} پیام همین حالا می‌رود و بقیه با فعالیت بعدی ربات.`,
    kb([btn('✅ بفرست', 'sx:bc:y', 'success'), btn('❌ لغو', 'sx:bc:n', 'danger')]));
  return `📣 پیش‌نویس ارسال برای ${faNum(ids.length)} نفر در پیوی ربات منتظر تأیید توست.`;
}

async function pump(uid, st) {
  const batch = st.rest.slice(0, BATCH); st.rest = st.rest.slice(BATCH);
  for (const r of batch) {
    const res = await tg('sendMessage', { business_connection_id: st.conn, chat_id: Number(r.c), text: st.body });
    if (res.ok) st.ok++; else { st.fail++; if (st.bad.length < 5) st.bad.push(r.n || r.c); }
  }
  if (!st.rest.length) { await kvDel(`bcq:${uid}`); await send(uid, `📣 <b>ارسال گروهی تمام شد</b>\n✅ ${faNum(st.ok)} موفق${st.fail ? ` · ❌ ${faNum(st.fail)} ناموفق (${st.bad.map(esc).join('، ')}…)` : ''}`); }
  else await kvSet(`bcq:${uid}`, st, 6 * 3600);
}
export async function bcastCallback(q, arg) {
  const uid = q.from.id, p = await kvGet(`bc:${uid}`); await kvDel(`bc:${uid}`);
  if (arg === 'n') { await answer(q, 'لغو شد'); await edit(q, '📣 ارسال گروهی لغو شد.', kb()); return true; }
  if (!p) { await answer(q, 'پیش‌نویس منقضی شده؛ دوباره دستور بده.', true); return true; }
  const conn = (await get('SELECT conn FROM sb_selfs WHERE uid=:u', { u: uid }))?.conn;
  if (!conn) { await answer(q, 'اتصال Business نیست.', true); return true; }
  await answer(q, 'در حال ارسال…');
  const st = { conn, body: p.body, rest: p.ids, ok: 0, fail: 0, bad: [] }; const total = p.ids.length;
  await pump(uid, st);
  await edit(q, `📣 ارسال شروع شد: ${faNum(total - st.rest.length)} از ${faNum(total)}${st.rest.length ? ' (بقیه با فعالیت بعدی ربات)' : ' — تمام شد'}`, kb());
  return true;
}
/** از dueTick: ادامهٔ صف‌های ارسال انبوه */
export async function bcastTick() {
  for (const r of await all("SELECT k FROM sb_kv WHERE k LIKE 'bcq:%' LIMIT 5")) {
    const uid = Number(r.k.slice(4)), st = await kvGet(r.k); if (!uid || !st?.rest?.length) { await kvDel(r.k); continue; }
    await pump(uid, st);
  }
}
