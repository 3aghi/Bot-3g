// ربات آپلودر — پورت کامل uploader_main.py/uploader_db.py نسخهٔ ۳۲ به Telegram Serverless.
import { all, get, run, now, esc, btn, kb, panel, send, edit, answer, tg, getS, putS, flag, toggle, kvGet, kvSet, kvDel, gc, botUsername, isMember, fmtSec, ownerId, randomChars, rnd } from './kit.js';
import { GJ_URL, GJ_SECRET, FACTORY_BOT_ID } from '../config.js';
import { fetch } from 'sdk';

export const PERMS = { up: '📤 آپلود فایل', links: '🔗 مدیریت لینک‌ها', cfg: '⚙️ تنظیمات', stats: '📊 آمار' };
export const MEDIA = { photo: 'sendPhoto', video: 'sendVideo', document: 'sendDocument', audio: 'sendAudio', voice: 'sendVoice', animation: 'sendAnimation', video_note: 'sendVideoNote', sticker: 'sendSticker' };
const NO_CAPTION = ['video_note', 'sticker'];
export const AUTODEL = [0, 30, 60, 300, 600, 1800];
export const MAX_ITEMS = 50;
const DEF = { fj: '[]', captcha: '0', autodel: '0', protect: '0', ad_text: '', ad_btn: '', ad_url: '', wide_on: '0', welcome: 'سلام 👋\nبرای دریافت فایل، لینک اختصاصی را باز کنید.' };
const S = async k => getS(k, DEF[k] ?? '');
const F = k => flag(k, DEF[k] ?? '0');

// ── دسترسی‌ها ──
export async function adminPerms(uid) {
  const r = await get('SELECT perms FROM admins WHERE user_id=:u', { u: uid });
  return r ? new Set(r.perms.split(',').filter(p => p in PERMS)) : null;
}
export async function permsOf(uid) { return uid === ownerId() ? new Set(Object.keys(PERMS)) : ((await adminPerms(uid)) || new Set()); }
export async function isStaff(uid) { return uid === ownerId() || (await adminPerms(uid)) !== null; }
async function adminSet(uid, perms) {
  const v = [...perms].filter(p => p in PERMS).sort().join(',');
  await run('INSERT INTO admins(user_id,perms,added_at) VALUES(:u,:p,:t) ON CONFLICT(user_id) DO UPDATE SET perms=:p', { u: uid, p: v, t: now() });
}
async function togglePerm(uid, perm) {
  const cur = await adminPerms(uid);
  if (!cur || !(perm in PERMS)) return;
  cur.has(perm) ? cur.delete(perm) : cur.add(perm);
  await adminSet(uid, cur);
}
async function fjList() { try { const v = JSON.parse(await S('fj')); return Array.isArray(v) ? v : []; } catch { return []; } }
const fjSave = l => putS('fj', JSON.stringify(l));

// ── اتصال به مادر (گسترده) ──
async function motherGet(path, params = {}) {
  if (!(GJ_URL && GJ_SECRET && FACTORY_BOT_ID)) return null;
  try {
    const qs = new URLSearchParams({ bot: FACTORY_BOT_ID, ...params }).toString();
    const r = await fetch(`${GJ_URL}${path}?${qs}`, { headers: { 'X-GJ': GJ_SECRET }, signal: AbortSignal.timeout(4000) });
    return await r.json();
  } catch { return null; }
}

// ── پاکسازی حذف خودکار (بدون cron: روی هر تعامل با ربات اجرا می‌شود) ──
export async function sweep(limit = 40) {
  const gap = Number(await getS('_sweep_at', '0'));
  if (now() - gap < 3) return 0;
  await putS('_sweep_at', now());
  const due = await all('SELECT id,chat_id,message_id FROM del_queue WHERE at<=:n ORDER BY at LIMIT :l', { n: now(), l: limit });
  for (const r of due) { await tg('deleteMessage', { chat_id: r.chat_id, message_id: r.message_id }); await run('DELETE FROM del_queue WHERE id=:i', { i: r.id }); }
  if (Math.random() < 0.05) await gc();
  return due.length;
}

/** کار دوره‌ای میزبان (هر دقیقه): حذف خودکار فایل‌های رسیده‌سررسید و پاک‌کردن پیش‌نویس‌های رهاشده. */
export async function tick() {
  const due = await all('SELECT id,chat_id,message_id FROM del_queue WHERE at<=:n ORDER BY at LIMIT 100', { n: now() });
  for (const r of due) { await tg('deleteMessage', { chat_id: r.chat_id, message_id: r.message_id }); await run('DELETE FROM del_queue WHERE id=:i', { i: r.id }); }
  await run('DELETE FROM draft_items WHERE ts>0 AND ts<:t', { t: now() - 1800 });
  return true;
}
/** ویرایش پیامِ پیش‌نویس (کپشن/متن/فایل) قبل از ساخت لینک، آیتم ذخیره‌شده را عوض می‌کند. */
export async function onEdited(m) {
  if (!m?.from || !(await permsOf(m.from.id)).has('up')) return;
  const it = extract(m); if (!it) return;
  await run('UPDATE draft_items SET kind=:k,file_id=:f,body=:b,ents=:e WHERE user_id=:u AND mid=:m', { u: m.from.id, m: m.message_id, k: it.kind, f: it.file_id, b: it.body, e: JSON.stringify(it.ents) });
}

// ── شرایط دریافت ──
export async function gate(uid) {
  if (await isStaff(uid)) return null;
  const miss = [];
  for (const ch of await fjList()) if ((await isMember(ch.chat_id, uid)) === false) miss.push({ title: ch.title || 'کانال', url: ch.url || '' });
  const m = await motherGet('/up/check', { uid: String(uid), wide: (await F('wide_on')) ? '1' : '0' });
  for (const x of (m?.missing || [])) miss.push(x);
  if (miss.length) return ['join', miss];
  if ((await F('captcha')) && !(await userCaptchaOk(uid))) return ['captcha', null];
  return null;
}
const userTouch = uid => run('INSERT OR IGNORE INTO users(user_id,first_seen) VALUES(:u,:t)', { u: uid, t: now() });
async function userCaptchaOk(uid) { const r = await get('SELECT captcha_ok FROM users WHERE user_id=:u', { u: uid }); return !!(r && r.captcha_ok); }

export const joinView = (miss, code) => [
  panel('📣 عضویت لازم است', ['برای دریافت فایل ابتدا در کانال‌های زیر عضو شوید و بعد «✅ عضو شدم» را بزنید.'], 'اگر عضو شده‌اید و هنوز پیام می‌دهد، چند ثانیه صبر کنید و دوباره بزنید.'),
  kb(...miss.filter(m => m.url).map(m => [btn(`📣 ${m.title}`.slice(0, 40), null, 'primary', m.url)]), [btn('✅ عضو شدم', `chk:${code}`, 'success')])
];
export async function captchaView(uid, code) {
  const a = rnd(2, 9), b = rnd(2, 9), ans = a + b, opts = new Set([ans]);
  while (opts.size < 4) opts.add(Math.max(1, ans + rnd(-5, 5)));
  const arr = [...opts].sort((x, y) => Math.random() - 0.5);
  await kvSet(`cap:${uid}`, { ans }, 600);
  return [panel('🤖 تأیید انسان بودن', [`حاصل <b>${a} + ${b}</b> چند می‌شود؟`]), kb(arr.map(o => btn(String(o), `cap:${code}:${o}`, 'primary')))];
}

// ── استخراج و ارسال ──
export function extract(m) {
  for (const k of Object.keys(MEDIA)) {
    const v = m[k];
    if (v) {
      const fid = k === 'photo' ? v[v.length - 1].file_id : v.file_id;
      return NO_CAPTION.includes(k) ? { kind: k, file_id: fid, body: '', ents: [] } : { kind: k, file_id: fid, body: m.caption || '', ents: m.caption_entities || [] };
    }
  }
  if (m.text) return { kind: 'text', file_id: null, body: m.text, ents: m.entities || [] };
  return null;
}
async function sendItem(chat_id, it, protect) {
  const ents = (() => { try { return JSON.parse(it.ents || '[]'); } catch { return []; } })();
  if (it.kind === 'text') return tg('sendMessage', { chat_id, text: it.body, ...(ents.length ? { entities: ents } : {}), protect_content: protect, disable_web_page_preview: true });
  const p = { chat_id, [it.kind]: it.file_id, protect_content: protect };
  if (!NO_CAPTION.includes(it.kind) && it.body) { p.caption = it.body; if (ents.length) p.caption_entities = ents; }
  return tg(MEDIA[it.kind], p);
}
export async function deliver(uid, chat_id, code) {
  const lk = await get('SELECT code FROM links WHERE code=:c', { c: code });
  const items = lk ? await all('SELECT kind,file_id,body,ents FROM items WHERE code=:c ORDER BY pos', { c: code }) : [];
  if (!items.length) return send(chat_id, '❌ این لینک معتبر نیست یا حذف شده است.');
  const protect = await F('protect'), ids = [];
  for (const it of items) { const r = await sendItem(chat_id, it, protect); if (r.ok) ids.push(r.r.message_id); }
  await run('UPDATE links SET opens=opens+1 WHERE code=:c', { c: code });
  await userTouch(uid); await run('UPDATE users SET deliveries=deliveries+1 WHERE user_id=:u', { u: uid });
  const cfg = await motherGet('/up/cfg') || {};
  for (const [text, label, url] of [[await S('ad_text'), await S('ad_btn'), await S('ad_url')], [cfg.ad?.text || '', cfg.ad?.btn || '', cfg.ad?.url || '']]) {
    if (!text) continue;
    const r = await send(chat_id, esc(text), label && url ? kb([btn(label.slice(0, 40), null, 'success', url)]) : null);
    if (r.ok) ids.push(r.r.message_id);
  }
  const sec = Number(await S('autodel')) || 0;
  if (sec > 0 && ids.length) {
    const n = await send(chat_id, `⏱ این پیام‌ها پس از <b>${fmtSec(sec)}</b> حذف می‌شوند؛ آن‌ها را ذخیره یا فوروارد کنید.`);
    if (n.ok) ids.push(n.r.message_id);
    for (const id of ids) await run('INSERT INTO del_queue(chat_id,message_id,at) VALUES(:c,:m,:a)', { c: chat_id, m: id, a: now() + sec });
  }
  return ids;
}
export async function openLink(uid, chat_id, code, editQ = null) {
  const g = await gate(uid);
  if (g === null) return deliver(uid, chat_id, code);
  const [text, markup] = g[0] === 'join' ? joinView(g[1], code) : await captchaView(uid, code);
  if (editQ) { const r = await edit(editQ, text, markup); if (r.ok) return r; }
  return send(chat_id, text, markup);
}

// ── پنل‌ها ──
export async function homePanel(uid) {
  const p = await permsOf(uid), rows = [];
  if (p.has('up')) rows.push([btn('📤 فایل/متن بفرست تا لینک بگیری', 'noop', 'success')]);
  rows.push([p.has('links') ? btn('🔗 لینک‌ها', 'ln:0') : null, p.has('stats') ? btn('📊 آمار', 'st') : null].filter(Boolean));
  if (p.has('cfg')) rows.push([btn('⚙️ تنظیمات', 'cf')]);
  if (uid === ownerId()) rows.push([btn('👮 ادمین‌ها', 'am')]);
  return [panel('📤 پنل آپلودر', ['هر پیامی (ویدیو، فایل، عکس، صوت، متن…) بفرستید؛ چند پیام پشت‌سرهم یک لینک می‌شوند.'], 'پس از فرستادن «🔗 ساخت لینک» را بزنید.'), kb(...rows)];
}
export async function cfgPanel() {
  const fj = await fjList(), sec = Number(await S('autodel')) || 0;
  const onoff = async k => ((await F(k)) ? '🟢 روشن' : '🔴 خاموش');
  const text = panel('⚙️ تنظیمات', [
    `🤖 کپچا: <b>${await onoff('captcha')}</b>`, `🔒 ضد فوروارد/ذخیره: <b>${await onoff('protect')}</b>`,
    `⏱ حذف خودکار: <b>${sec ? fmtSec(sec) : 'خاموش'}</b>`,
    `📣 جوین اجباری: <b>${fj.length}</b> کانال` + fj.map(x => `\n   • ${esc(x.title || x.chat_id)}`).join(''),
    `📝 تبلیغ بعد از فایل: <b>${esc((await S('ad_text')).slice(0, 60)) || '—'}</b>`, `🌐 گسترده: <b>${await onoff('wide_on')}</b>`],
    'گسترده: کاربران عضو کانال‌های همکار می‌شوند و درآمد آن به حساب کارخانهٔ سازندهٔ ربات می‌رود. ربات باید در کانال‌های جوین اجباری شما ادمین باشد.');
  const st = async k => ((await F(k)) ? 'success' : 'danger');
  const rows = [[btn('🤖 کپچا', 'cf:t:captcha', await st('captcha')), btn('🔒 محافظت', 'cf:t:protect', await st('protect'))],
    AUTODEL.slice(0, 3).map(s => btn((sec === s ? '✅ ' : '') + (s ? fmtSec(s) : 'خاموش'), `cf:ad:${s}`)),
    AUTODEL.slice(3).map(s => btn((sec === s ? '✅ ' : '') + fmtSec(s), `cf:ad:${s}`)),
    [btn('➕ کانال جوین اجباری', 'cf:in:fj', 'success')]];
  if (fj.length) rows.push(fj.slice(0, 4).map((x, i) => btn(`🗑 ${x.title || x.chat_id}`.slice(0, 28), `fjr:${i}`, 'danger')));
  rows.push([btn('📝 متن تبلیغ', 'cf:in:ad_text'), btn('🔘 دکمهٔ تبلیغ', 'cf:in:ad_btn')],
    [btn('👋 متن خوشامد', 'cf:in:welcome'), btn('🌐 گسترده', 'cf:t:wide_on', await st('wide_on'))], [btn('🔙 پنل', 'pn', 'danger')]);
  return [text, kb(...rows)];
}
export async function adminsPanel() {
  const lst = (await all('SELECT user_id,perms FROM admins ORDER BY added_at')).map(r => [r.user_id, new Set(r.perms.split(',').filter(p => p in PERMS))]);
  const lines = lst.map(([u, ps]) => `• <code>${u}</code>: ` + ([...ps].sort().map(p => PERMS[p].split(' ')[0]).join(' ') || 'بدون دسترسی'));
  const rows = lst.slice(0, 6).map(([u, ps]) => [...Object.keys(PERMS).map(p => btn(`${ps.has(p) ? '✅' : '▫️'} ${PERMS[p].split(' ')[0]}`, `am:p:${u}:${p}`, ps.has(p) ? 'success' : 'primary')), btn('🗑', `am:rm:${u}`, 'danger')]);
  rows.push([btn('➕ افزودن ادمین', 'am:add', 'success')], [btn('🔙 پنل', 'pn', 'danger')]);
  return [panel('👮 ادمین‌ها', lines.length ? lines : ['ادمینی نیست.'], 'دسترسی هر ادمین را با دکمه‌ها روشن/خاموش کنید.'), kb(...rows)];
}
export async function linksPanel(page, uid) {
  const all_ = uid === ownerId() || (await permsOf(uid)).has('links');
  const where = all_ ? '' : 'WHERE creator_id=:u', wp = all_ ? {} : { u: uid }, p = { ...wp, l: 8, o: page * 8 };
  const rows_ = await all(`SELECT l.code,l.opens,(SELECT COUNT(*) FROM items i WHERE i.code=l.code) AS n FROM links l ${where} ORDER BY created_at DESC,rowid DESC LIMIT :l OFFSET :o`, p);
  const total = (await get(`SELECT COUNT(*) AS n FROM links ${where}`, wp)).n;
  const un = await botUsername();
  const lines = rows_.map(r => `• <code>${esc(`https://t.me/${un}?start=${r.code}`)}</code>  (${r.n} آیتم · 👁 ${r.opens})`);
  const nav = [page > 0 ? btn('◀️', `ln:${page - 1}`) : null, (page + 1) * 8 < total ? btn('▶️', `ln:${page + 1}`) : null].filter(Boolean);
  return [panel(`🔗 لینک‌ها (${total})`, lines.length ? lines : ['لینکی نیست.']), kb(...rows_.map(r => [btn(`🗑 حذف ${r.code}`, `ld:${r.code}`, 'danger')]), nav, [btn('🔙 پنل', 'pn', 'danger')])];
}
const draftView = n => [panel('📥 پیش‌نویس', [`<b>${n}</b> پیام اضافه شد.`], 'پیام‌های بیشتری بفرستید یا لینک را بسازید.'), kb([btn('🔗 ساخت لینک', 'mk', 'success'), btn('🗑 لغو', 'cl', 'danger')])];

// ── هندلر پیام ──
export async function onMessage(m) {
  const uid = m.from?.id, chat = m.chat?.id;
  if (!uid || !chat || m.from.is_bot || m.chat.type !== 'private') return;
  await sweep();
  const text = m.text || '', cmd = text.startsWith('/') ? text.split(/\s+/)[0].split('@')[0] : '';
  if (cmd === '/start') {
    await userTouch(uid);
    const arg = text.split(/\s+/)[1];
    if (arg) return openLink(uid, chat, arg.slice(0, 24));
    if (await isStaff(uid)) { const [t, k] = await homePanel(uid); return send(chat, t, k); }
    return send(chat, esc(await S('welcome')));
  }
  if (!(await isStaff(uid))) return;
  if (cmd === '/panel') { const [t, k] = await homePanel(uid); return send(chat, t, k); }
  if (cmd === '/cancel') { await kvDel(`st:${uid}`); await run('DELETE FROM draft_items WHERE user_id=:u', { u: uid }); await kvDel(`dmsg:${uid}`); return send(chat, '❌ لغو شد.'); }
  const st = await kvGet(`st:${uid}`);
  if (st && m.text && !cmd) return handleInput(m, uid, st.s);
  if (!(await permsOf(uid)).has('up')) return;
  const it = extract(m);
  if (!it) return send(chat, '⚠️ این نوع پیام پشتیبانی نمی‌شود.');
  const n0 = (await get('SELECT COUNT(*) AS n FROM draft_items WHERE user_id=:u', { u: uid })).n;
  if (n0 >= MAX_ITEMS) return send(chat, `⚠️ حداکثر ${MAX_ITEMS} پیام در یک لینک.`);
  await run('INSERT INTO draft_items(user_id,mid,kind,file_id,body,ents,ts) VALUES(:u,:m,:k,:f,:b,:e,:ts)', { ts: now(), u: uid, m: m.message_id, k: it.kind, f: it.file_id, b: it.body, e: JSON.stringify(it.ents) });
  const n = (await get('SELECT COUNT(*) AS n FROM draft_items WHERE user_id=:u', { u: uid })).n;
  const [t, k] = draftView(n), dm = await kvGet(`dmsg:${uid}`);
  if (dm) { const r = await tg('editMessageText', { chat_id: chat, message_id: dm.id, text: t, parse_mode: 'HTML', reply_markup: k }); if (r.ok || /not modified/i.test(r.err || '')) return; }
  const r = await send(chat, t, k);
  if (r.ok) await kvSet(`dmsg:${uid}`, { id: r.r.message_id }, 1800);
}

async function handleInput(m, uid, state) {
  const txt = (m.text || '').trim(), chat = m.chat.id;
  let ok = null;
  if (state === 'fj') {
    const o = m.forward_origin; let ch = o?.chat || o?.sender_chat || m.forward_from_chat || null;
    if (!ch) {
      const t = txt.replace('https://t.me/', '@').replace('t.me/', '@').replace(/\/$/, '');
      if (!t.startsWith('@')) return send(chat, '❌ آیدی کانال را به شکل @username بفرستید یا از کانال فوروارد کنید.');
      const g = await tg('getChat', { chat_id: t });
      if (!g.ok) return send(chat, '❌ کانال پیدا نشد یا ربات به آن دسترسی ندارد: ' + esc(g.err.slice(0, 80)));
      ch = g.r;
    }
    const me = await tg('getMe', {});
    const mem = await tg('getChatMember', { chat_id: ch.id, user_id: me.r?.id });
    if (!mem.ok) return send(chat, '❌ کانال پیدا نشد یا ربات به آن دسترسی ندارد: ' + esc(mem.err.slice(0, 80)));
    if (!['administrator', 'creator'].includes(mem.r.status)) return send(chat, '❌ ربات باید در آن کانال ادمین باشد.');
    let url = ch.username ? `https://t.me/${ch.username}` : '';
    if (!url) { const l = await tg('createChatInviteLink', { chat_id: ch.id }); if (!l.ok) return send(chat, '❌ ساخت لینک دعوت ممکن نشد.'); url = l.r.invite_link; }
    const lst = await fjList();
    if (lst.length >= 5) return send(chat, '❌ حداکثر ۵ کانال.');
    lst.push({ chat_id: String(ch.id), title: ch.title || '', url }); await fjSave(lst);
    ok = '✅ کانال اضافه شد.';
  } else if (state === 'ad_text') { await putS('ad_text', txt.slice(0, 500)); ok = '✅ ذخیره شد.'; }
  else if (state === 'welcome') { await putS('welcome', txt.slice(0, 500)); ok = '✅ ذخیره شد.'; }
  else if (state === 'ad_btn') {
    const parts = txt.split('|').map(x => x.trim()); const label = parts.shift(), url = parts.join('|').trim();
    if (!label || !/^https?:\/\//.test(url)) return send(chat, '❌ قالب: <code>متن | https://لینک</code>');
    await putS('ad_btn', label.slice(0, 40)); await putS('ad_url', url.slice(0, 300)); ok = '✅ ذخیره شد.';
  } else if (state === 'am') {
    if (uid !== ownerId()) return;
    if (!/^-?\d+$/.test(txt)) return send(chat, '❌ آیدی عددی ادمین را بفرستید.');
    await adminSet(Number(txt), new Set(['up', 'links'])); ok = '✅ ادمین اضافه شد (آپلود و لینک‌ها).';
  }
  await kvDel(`st:${uid}`);
  const [t, k] = state === 'am' ? await adminsPanel() : await cfgPanel();
  return send(chat, ok + '\n\n' + t, k);
}

// ── هندلر دکمه‌ها ──
export async function onCallback(c) {
  const uid = c.from?.id, d = String(c.data || '');
  if (!uid || !c.message) return;
  await sweep();
  const show = (t, k) => edit(c, t, k), chat = c.message.chat.id;
  if (d.startsWith('chk:')) {
    await answer(c);
    const code = d.slice(4);
    if (await gate(uid)) return openLink(uid, chat, code, c);
    await tg('deleteMessage', { chat_id: chat, message_id: c.message.message_id });
    return deliver(uid, chat, code);
  }
  if (d.startsWith('cap:')) {
    const [, code, val] = d.split(':');
    const cp = await kvGet(`cap:${uid}`); await kvDel(`cap:${uid}`);
    if (!cp || !/^\d+$/.test(val || '') || Number(val) !== cp.ans) { await answer(c, '❌ اشتباه بود؛ دوباره.', true); const [t, k] = await captchaView(uid, code); return show(t, k); }
    await userTouch(uid); await run('UPDATE users SET captcha_ok=1 WHERE user_id=:u', { u: uid });
    await answer(c, '✅');
    return openLink(uid, chat, code, c);
  }
  if (d === 'noop') return answer(c, 'همین‌جا فایل یا متن را بفرستید 👇', true);
  if (!(await isStaff(uid))) return answer(c, 'دسترسی ندارید.', true);
  const p = await permsOf(uid);
  if (d === 'pn') { await kvDel(`st:${uid}`); await answer(c); return show(...(await homePanel(uid))); }
  if (d === 'mk') {
    const rows = await all('SELECT kind,file_id,body,ents FROM draft_items WHERE user_id=:u ORDER BY mid,id', { u: uid });
    if (!p.has('up') || !rows.length) return answer(c, 'چیزی برای ساخت نیست.', true);
    const code = randomChars('abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', 8);
    try {
      for (let i = 0; i < rows.length; i++) await run('INSERT INTO items(code,pos,kind,file_id,body,ents) VALUES(:c,:p,:k,:f,:b,:e)', { c: code, p: i, k: rows[i].kind, f: rows[i].file_id, b: rows[i].body, e: rows[i].ents });
      await run('INSERT INTO links(code,creator_id,created_at) VALUES(:c,:u,:t)', { c: code, u: uid, t: now() });
    } catch (e) { await run('DELETE FROM items WHERE code=:c', { c: code }); throw e; }
    await run('DELETE FROM draft_items WHERE user_id=:u', { u: uid }); await kvDel(`dmsg:${uid}`);
    const link = `https://t.me/${await botUsername()}?start=${code}`;
    await answer(c, '✅ ساخته شد');
    return show(panel('🔗 لینک آماده شد', [`<code>${esc(link)}</code>`, `📦 ${rows.length} آیتم`], 'هر کس این لینک را باز کند همین محتوا را می‌گیرد.'),
      kb([btn('📤 اشتراک‌گذاری', null, 'success', 'https://t.me/share/url?url=' + encodeURIComponent(link))], [btn('🔙 پنل', 'pn', 'danger')]));
  }
  if (d === 'cl') { await run('DELETE FROM draft_items WHERE user_id=:u', { u: uid }); await kvDel(`dmsg:${uid}`); await answer(c, 'لغو شد'); return show(...(await homePanel(uid))); }
  if (d === 'st') {
    if (!p.has('stats')) return answer(c, 'دسترسی ندارید.', true);
    const g = async (s, q) => Number((await get(s, q)).n);
    await answer(c);
    return show(panel('📊 آمار', [`👥 کاربران: <b>${await g('SELECT COUNT(*) AS n FROM users')}</b> (امروز ${await g('SELECT COUNT(*) AS n FROM users WHERE first_seen>:t', { t: now() - 86400 })})`,
      `🔗 لینک‌ها: <b>${await g('SELECT COUNT(*) AS n FROM links')}</b>`, `👁 بازدید کل: <b>${await g('SELECT COALESCE(SUM(opens),0) AS n FROM links')}</b>`,
      `📦 آیتم‌ها: <b>${await g('SELECT COUNT(*) AS n FROM items')}</b>`]), kb([btn('🔙 پنل', 'pn', 'danger')]));
  }
  if (d.startsWith('ln:')) { if (!p.has('links')) return answer(c, 'دسترسی ندارید.', true); await answer(c); return show(...(await linksPanel(Number(d.slice(3)) || 0, uid))); }
  if (d.startsWith('ld:')) {
    if (!p.has('links')) return answer(c, 'دسترسی ندارید.', true);
    const code = d.slice(3);
    await run('DELETE FROM items WHERE code=:c', { c: code }); await run('DELETE FROM links WHERE code=:c', { c: code });
    await answer(c, '🗑 حذف شد'); return show(...(await linksPanel(0, uid)));
  }
  if (d === 'cf' || d.startsWith('cf:') || d.startsWith('fjr:')) {
    if (!p.has('cfg')) return answer(c, 'دسترسی ندارید.', true);
    if (d.startsWith('cf:t:') && ['captcha', 'protect', 'wide_on'].includes(d.slice(5))) await toggle(d.slice(5), DEF[d.slice(5)]);
    else if (d.startsWith('cf:ad:') && /^\d+$/.test(d.slice(6)) && AUTODEL.includes(Number(d.slice(6)))) await putS('autodel', d.slice(6));
    else if (d.startsWith('cf:in:') && ['fj', 'ad_text', 'ad_btn', 'welcome'].includes(d.slice(6))) {
      const s = d.slice(6); await kvSet(`st:${uid}`, { s }, 1800);
      const hint = { fj: 'آیدی کانال (@username) را بفرستید یا از آن فوروارد کنید. ربات باید ادمین باشد.', ad_text: 'متن تبلیغ را بفرستید.', ad_btn: 'دکمه را به شکل «متن | https://لینک» بفرستید.', welcome: 'متن خوشامد را بفرستید.' }[s];
      await answer(c); return show(panel('✏️ ورودی', [hint]), kb([btn('❌ انصراف', 'cf', 'danger')]));
    } else if (d.startsWith('fjr:') && /^\d+$/.test(d.slice(4))) { const l = await fjList(); const i = Number(d.slice(4)); if (i < l.length) { l.splice(i, 1); await fjSave(l); } }
    await kvDel(`st:${uid}`); await answer(c); return show(...(await cfgPanel()));
  }
  if (d === 'am' || d.startsWith('am:')) {
    if (uid !== ownerId()) return answer(c, 'فقط مالک.', true);
    if (d === 'am:add') { await kvSet(`st:${uid}`, { s: 'am' }, 1800); await answer(c); return show(panel('➕ ادمین جدید', ['آیدی عددی کاربر را بفرستید.']), kb([btn('❌ انصراف', 'am', 'danger')])); }
    if (d.startsWith('am:p:')) { const [, , u, perm] = d.split(':'); await togglePerm(Number(u), perm); }
    else if (d.startsWith('am:rm:')) await run('DELETE FROM admins WHERE user_id=:u', { u: Number(d.slice(6)) });
    await kvDel(`st:${uid}`); await answer(c); return show(...(await adminsPanel()));
  }
  return answer(c);
}
