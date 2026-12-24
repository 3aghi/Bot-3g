// ربات آپلودر — پورت کامل uploader_main.py/uploader_db.py نسخهٔ ۳۲ به Telegram Serverless.
import { all, get, run, now, esc, btn, kb, panel, send, edit, answer, tg, getS, putS, flag, toggle, kvGet, kvSet, kvDel, gc, botUsername, isMember, fmtSec, ownerId, randomChars, rnd } from './kit.js';
import { GJ_URL, GJ_SECRET, FACTORY_BOT_ID } from '../config.js';
import { fetch } from 'sdk';

export const PERMS = { up: '📤 آپلود فایل', links: '🔗 مدیریت لینک‌ها', cfg: '⚙️ تنظیمات', stats: '📊 آمار' };
export const MEDIA = { photo: 'sendPhoto', video: 'sendVideo', document: 'sendDocument', audio: 'sendAudio', voice: 'sendVoice', animation: 'sendAnimation', video_note: 'sendVideoNote', sticker: 'sendSticker' };
const NO_CAPTION = ['video_note', 'sticker'];
export const AUTODEL = [0, 30, 60, 300, 600, 1800];
export const MAX_ITEMS = 50;
const DEF = { fj: '[]', captcha: '0', autodel: '0', protect: '0', ad_text: '', ad_btn: '', ad_url: '', wide_on: '0', src_ch: '', timer_txt: 'فور بزن برای دوستانت', welcome: 'سلام 👋\nبرای دریافت فایل، لینک اختصاصی را باز کنید.' };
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
const factoryManaged = async () => (await S('factory_managed')) === '1';
async function fjList() { try { const v = JSON.parse(await S(await factoryManaged() ? 'factory_fj' : 'fj')); return Array.isArray(v) ? v : []; } catch { return []; } }
async function adConfig() { if (await factoryManaged()) return { text: await S('factory_ad_text'), btn: await S('factory_ad_btn'), url: await S('factory_ad_url') }; return { text: await S('ad_text'), btn: await S('ad_btn'), url: await S('ad_url') }; }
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
  await bcAuto();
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
  try { for (const x of ((await globalThis.__saghiGj?.(uid)) || [])) miss.push(x); } catch {}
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
const srcLine = src => (src ? `\n\nمنبع: ${src}` : '');
async function sendItem(chat_id, it, protect, src = '') {
  const ents = (() => { try { return JSON.parse(it.ents || '[]'); } catch { return []; } })();
  if (it.kind === 'text') return tg('sendMessage', { chat_id, text: it.body + srcLine(src), ...(ents.length ? { entities: ents } : {}), protect_content: protect, disable_web_page_preview: true });
  const p = { chat_id, [it.kind]: it.file_id, protect_content: protect };
  if (!NO_CAPTION.includes(it.kind) && (it.body || src)) { p.caption = ((it.body || '').slice(0, 1024 - srcLine(src).length) + srcLine(src)); if (ents.length) p.caption_entities = ents; }
  return tg(MEDIA[it.kind], p);
}
const HOURS = [[0, 'بدون انقضا'], [1, '۱ ساعت'], [24, '۱ روز'], [168, '۷ روز'], [720, '۳۰ روز']], MAXES = [0, 10, 50, 100, 500, 1000];
const day = () => new Date((now() + 12600) * 1000).toISOString().slice(0, 10);
/** بررسی وضعیت لینک؛ متن خطا یا null. */
function linkProblem(lk) {
  if (lk.paused) return '⏸ این لینک موقتاً غیرفعال است.';
  if (lk.expires_at && lk.expires_at <= now()) return '⌛ مهلت این لینک تمام شده است.';
  if (lk.max_opens && lk.opens >= lk.max_opens) return '🚫 ظرفیت دریافت این لینک تکمیل شده است.';
  return null;
}
async function deliverLink(uid, chat_id, code) {
  const lk = await get('SELECT * FROM links WHERE code=:c', { c: code });
  const items = lk ? await all('SELECT kind,file_id,body,ents FROM items WHERE code=:c ORDER BY pos', { c: code }) : [];
  if (!items.length) return send(chat_id, '❌ این لینک معتبر نیست یا حذف شده است.');
  const u0 = await get('SELECT banned FROM users WHERE user_id=:u', { u: uid });
  if (u0?.banned) return send(chat_id, '🚫 دسترسی شما مسدود شده است.');
  const prob = linkProblem(lk); if (prob) return send(chat_id, prob);
  if (lk.invites > 0 && lk.creator_id !== uid && !(await isStaff(uid))) {
    const have = (await get('SELECT COUNT(*) AS n FROM invites WHERE inviter=:u AND code=:c', { u: uid, c: code })).n;
    if (have < lk.invites) {
      const mine = `https://t.me/${await botUsername()}?start=r${uid}_${code}`;
      return send(chat_id, panel('👥 برای دریافت باید دوستانت را دعوت کنی', [`این فایل بعد از دعوت <b>${lk.invites}</b> نفر باز می‌شود.`, `✅ دعوت‌های تو تا الان: <b>${have}/${lk.invites}</b>`, '', '🔗 لینک اختصاصی تو (برای دوستانت بفرست):', `<code>${esc(mine)}</code>`], 'هر کس که برای اولین بار با لینک تو وارد ربات شود حساب می‌شود (کسی که قبلاً ربات را استارت زده حساب نمی‌شود).'),
        kb([btn('📤 ارسال برای دوستان', null, 'success', 'https://t.me/share/url?url=' + encodeURIComponent(mine) + '&text=' + encodeURIComponent('🎬 این فایل را از این ربات بگیر'))], [btn('🔄 بررسی دعوت‌ها', `ivc:${code}`, 'primary')]));
    }
  }
  if (lk.pass && !(await kvGet(`pwok:${uid}:${code}`))) { await kvSet(`pw:${uid}`, { code, n: 0 }, 600); return send(chat_id, '🔑 این لینک رمز دارد. رمز را بفرستید (لغو: /cancel):'); }
  // ادعای اتمیک یک «دریافت»: با درخواست‌های هم‌زمان هم از سقف نمی‌گذرد
  const claim = await all('UPDATE links SET opens=opens+1 WHERE code=:c AND (max_opens=0 OR opens<max_opens) RETURNING opens', { c: code });
  if (!claim.length) return send(chat_id, '🚫 ظرفیت دریافت این لینک تکمیل شده است.');
  const protect = lk.protect >= 0 ? !!lk.protect : await F('protect'), ids = [];
  const src = (await S('src_ch')).trim(), tmsg = (await S('timer_txt')).trim() || DEF.timer_txt;
  let plain = true;
  for (const it of items) { const r = await sendItem(chat_id, it, protect, src); if (r.ok) ids.push(r.r.message_id); if (!NO_CAPTION.includes(it.kind)) plain = false; }
  if (src && plain) { const r = await send(chat_id, `منبع: ${esc(src)}`); if (r.ok) ids.push(r.r.message_id); }
  const fresh = !(await get('SELECT 1 AS x FROM users WHERE user_id=:u AND deliveries>0', { u: uid }));
  await userTouch(uid); await run('UPDATE users SET deliveries=deliveries+1,last_seen=:t WHERE user_id=:u', { u: uid, t: now() });
  await run('INSERT INTO opens_day(day,n,users) VALUES(:d,1,:f) ON CONFLICT(day) DO UPDATE SET n=n+1,users=users+:f', { d: day(), f: fresh ? 1 : 0 });
  let mad = null; try { mad = await globalThis.__saghiAd?.(); } catch {}
  const cfg = { ad: mad };
  const ownAd = await adConfig();
  for (const [text, label, url] of [[ownAd.text, ownAd.btn, ownAd.url], [cfg.ad?.text || '', cfg.ad?.btn || '', cfg.ad?.url || '']]) {
    if (!text) continue;
    const r = await send(chat_id, esc(text), label && url ? kb([btn(label.slice(0, 40), null, 'success', url)]) : null);
    if (r.ok) ids.push(r.r.message_id);
  }
  const sec = lk.autodel >= 0 ? lk.autodel : Number(await S('autodel')) || 0;
  if (sec > 0 && ids.length) {
    const n = await send(chat_id, `⏱ این پیام‌ها پس از <b>${fmtSec(sec)}</b> حذف می‌شوند؛ ${esc(tmsg)}`);
    if (n.ok) ids.push(n.r.message_id);
    for (const id of ids) await run('INSERT INTO del_queue(chat_id,message_id,at) VALUES(:c,:m,:a)', { c: chat_id, m: id, a: now() + sec });
  }
  if (lk.max_opens && Number(claim[0].opens) === lk.max_opens) await send(lk.creator_id, `ℹ️ لینک <code>${esc(code)}</code> به سقف ${lk.max_opens} دریافت رسید و دیگر کار نمی‌کند.`);
  return ids;
}
/** صفحهٔ مدیریت یک لینک */
export async function linkDetail(code) {
  const l = await get('SELECT * FROM links WHERE code=:c', { c: code }); if (!l) return [panel('🔗 لینک', ['پیدا نشد.']), kb([btn('🔙 لینک‌ها', 'ln:0', 'danger')])];
  const n = (await get('SELECT COUNT(*) AS n FROM items WHERE code=:c', { c: code })).n, link = `https://t.me/${await botUsername()}?start=${code}`;
  const left = l.expires_at - now(), exp = l.expires_at ? (left > 0 ? (left >= 7200 ? `${Math.round(left / 3600)} ساعت دیگر` : `${Math.max(1, Math.round(left / 60))} دقیقه دیگر`) : 'منقضی شد') : 'ندارد';
  const text = panel(`🔗 ${esc(l.title || code)}`, [`<code>${esc(link)}</code>`, `📦 ${n} آیتم · 👁 ${l.opens}${l.max_opens ? ' / ' + l.max_opens : ''}`, `وضعیت: <b>${l.paused ? '⏸ غیرفعال' : '▶️ فعال'}</b>`, `⌛ انقضا: <b>${exp}</b>`,
    `🔑 رمز: <b>${l.pass ? 'دارد' : 'ندارد'}</b>`, `🔒 محافظت: <b>${l.protect < 0 ? 'طبق تنظیمات' : l.protect ? 'روشن' : 'خاموش'}</b>`, `👥 شرط دعوت: <b>${l.invites ? l.invites + ' نفر' : 'ندارد'}</b>`, `⏱ حذف خودکار: <b>${l.autodel < 0 ? 'طبق تنظیمات' : l.autodel ? fmtSec(l.autodel) : 'خاموش'}</b>`]);
  return [text, kb([btn(l.paused ? '▶️ فعال کن' : '⏸ غیرفعال کن', `lp:${code}`, l.paused ? 'success' : ''), btn('✏️ عنوان', `lt:${code}`)],
    [btn('🔑 رمز', `lw:${code}`), btn('🔒 محافظت', `lr:${code}`), btn('⏱ حذف خودکار', `la:${code}`)],
    [btn('👥 شرط دعوت', `li:${code}`)],
    HOURS.map(([h, t]) => btn(t, `le:${code}:${h}`)).slice(0, 3), HOURS.map(([h, t]) => btn(t, `le:${code}:${h}`)).slice(3),
    MAXES.slice(0, 3).map(m => btn(m ? `👁 سقف ${m}` : '👁 بی‌سقف', `lm:${code}:${m}`)), MAXES.slice(3).map(m => btn(`👁 سقف ${m}`, `lm:${code}:${m}`)),
    [btn('➕ افزودن آیتم', `lx:${code}`, 'success'), btn('📤 اشتراک', null, 'success', 'https://t.me/share/url?url=' + encodeURIComponent(link))],
    [btn('🗑 حذف', `ldc:${code}`, 'danger'), btn('🔙 لینک‌ها', 'ln:0')])];
}
export async function openLink(uid, chat_id, code, editQ = null) {
  const g = await gate(uid);
  if (g === null) return deliverLink(uid, chat_id, code);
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
  const guide = ['', '<b>دکمه‌ها:</b>', ...(p.has('links') ? ['🔗 <b>لینک‌ها</b> — لیست لینک‌های ساخته‌شده؛ رمز، محافظت، حذف خودکار و سقف بازدید هر لینک'] : []), ...(p.has('stats') ? ['📊 <b>آمار</b> — تعداد کاربر، بازدید و پربازدیدترین لینک‌ها'] : []), ...(p.has('cfg') ? ['⚙️ <b>تنظیمات</b> — کپچا، جوین اجباری، تبلیغ، خوشامد و پیام همگانی'] : []), ...(uid === ownerId() ? ['👮 <b>ادمین‌ها</b> — دسترسی هر ادمین را تعیین کن'] : [])];
  return [panel('📤 پنل آپلودر', ['هر پیامی (ویدیو، فایل، عکس، صوت، متن…) بفرستید؛ چند پیام پشت‌سرهم یک لینک می‌شوند.', ...guide], 'پس از فرستادن «🔗 ساخت لینک» را بزنید.'), kb(...rows)];
}
export async function cfgPanel() {
  const fj = await fjList(), ad = await adConfig(), managed = await factoryManaged(), sec = Number(await S('autodel')) || 0;
  const onoff = async k => ((await F(k)) ? '🟢 روشن' : '🔴 خاموش');
  const text = panel('⚙️ تنظیمات', [
    `🤖 کپچا: <b>${await onoff('captcha')}</b>`, `🔒 ضد فوروارد/ذخیره: <b>${await onoff('protect')}</b>`,
    `⏱ حذف خودکار: <b>${sec ? fmtSec(sec) : 'خاموش'}</b>`,
    `📣 جوین اجباری: <b>${fj.length}</b> کانال` + fj.map(x => `\n   • ${esc(x.title || x.chat_id)}`).join('') + (managed ? ' (مدیریت‌شده از ربات مادر)' : ''),
    `📝 تبلیغ بعد از فایل: <b>${esc(ad.text.slice(0, 60)) || '—'}</b>`, `🌐 گسترده: <b>${await onoff('wide_on')}</b>`,
    `📢 کانال منبع: <b>${esc((await S('src_ch')) || 'ثبت نشده')}</b>`, `💬 متن تایمر: <b>${esc((await S('timer_txt')) || DEF.timer_txt)}</b>`],
    [ '', '<b>دکمه‌ها:</b>', '📢 <b>کانال منبع</b> — زیر هر فایل «منبع: @کانال_شما» می‌آید؛ کاربر فایل را برای دوستانش می‌فرستد و آن‌ها عضو کانال می‌شوند', '💬 <b>متن تایمر</b> — جملهٔ کنار پیام حذف‌خودکار (پیش‌فرض: فور بزن برای دوستانت)', '🤖 <b>کپچا</b> — قبل از دریافت فایل، کاربر یک سؤال ساده جواب می‌دهد', '🔒 <b>محافظت</b> — جلوی فوروارد و ذخیرهٔ فایل را می‌گیرد', '⏱ <b>اعداد پایین‌تر</b> — فایل بعد از این مدت از چت کاربر پاک می‌شود', managed ? '🔒 <b>تبلیغ و جوین اجباری</b> — توسط مالک کارخانه از تب مدیریت بازار تنظیم می‌شود' : '➕ <b>کانال جوین اجباری</b> — کاربر باید عضو آن کانال باشد (🗑 برای حذف)', ...(managed ? [] : ['📝 <b>متن تبلیغ</b> و 🔘 <b>دکمهٔ تبلیغ</b> — پیامی که بعد از هر فایل می‌آید']), '👋 <b>متن خوشامد</b> — پیام /start', '🌐 <b>گسترده</b> — توضیح پایین', '📣 <b>ارسال همگانی</b> — یک پیام برای همهٔ کاربران ربات'].join('\n') + '\n\nگسترده: کاربران عضو کانال‌های همکار می‌شوند و درآمد آن به حساب کارخانهٔ سازندهٔ ربات می‌رود. ربات باید در کانال‌های جوین اجباری شما ادمین باشد.');
  const st = async k => ((await F(k)) ? 'success' : 'danger');
  const rows = [[btn('🤖 کپچا', 'cf:t:captcha', await st('captcha')), btn('🔒 محافظت', 'cf:t:protect', await st('protect'))],
    AUTODEL.slice(0, 3).map(s => btn((sec === s ? '✅ ' : '') + (s ? fmtSec(s) : 'خاموش'), `cf:ad:${s}`)),
    AUTODEL.slice(3).map(s => btn((sec === s ? '✅ ' : '') + fmtSec(s), `cf:ad:${s}`)),
    ...(managed ? [] : [[btn('➕ کانال جوین اجباری', 'cf:in:fj', 'success')]])
  ];
  if (fj.length && !managed) rows.push(fj.slice(0, 4).map((x, i) => btn(`🗑 ${x.title || x.chat_id}`.slice(0, 28), `fjr:${i}`, 'danger')));
  if (!managed) rows.push([btn('📝 متن تبلیغ', 'cf:in:ad_text'), btn('🔘 دکمهٔ تبلیغ', 'cf:in:ad_btn')]);
  rows.push([btn('👋 متن خوشامد', 'cf:in:welcome'), btn('🌐 گسترده', 'cf:t:wide_on', await st('wide_on'))], [btn('📢 کانال منبع', 'cf:in:src_ch'), btn('💬 متن تایمر', 'cf:in:timer_txt')], [btn('📣 ارسال همگانی به کاربران', 'cf:in:bcast')], [btn('🔙 پنل', 'pn', 'danger')]);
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
  const rows_ = await all(`SELECT l.code,l.opens,l.title,l.paused,(SELECT COUNT(*) FROM items i WHERE i.code=l.code) AS n FROM links l ${where} ORDER BY created_at DESC,rowid DESC LIMIT :l OFFSET :o`, p);
  const total = (await get(`SELECT COUNT(*) AS n FROM links ${where}`, wp)).n;
  const un = await botUsername();
  const lines = rows_.map(r => `${r.paused ? '⏸' : '•'} ${r.title ? '<b>' + esc(r.title) + '</b> ' : ''}<code>${esc(`https://t.me/${un}?start=${r.code}`)}</code>  (${r.n} آیتم · 👁 ${r.opens})`);
  const nav = [page > 0 ? btn('◀️', `ln:${page - 1}`) : null, (page + 1) * 8 < total ? btn('▶️', `ln:${page + 1}`) : null].filter(Boolean);
  return [panel(`🔗 لینک‌ها (${total})`, lines.length ? lines : ['لینکی نیست.']), kb(...rows_.map(r => [btn(`🔧 ${r.title || r.code}`.slice(0, 40), `lk:${r.code}`)]), nav, [btn('🔙 پنل', 'pn', 'danger')])];
}
const draftView = (n, inv = 0) => [panel('📥 پیش‌نویس', [`<b>${n}</b> پیام اضافه شد.`, `👥 شرط دعوت: <b>${inv ? inv + ' نفر' : 'ندارد'}</b>`], 'پیام‌های بیشتری بفرستید یا لینک را بسازید. «شرط دعوت» یعنی کاربر باید این تعداد دوست جدید (که قبلاً ربات را استارت نزده‌اند) بیاورد تا فایل را بگیرد.'), kb([btn(`👥 شرط دعوت: ${inv ? inv + ' نفر' : 'ندارد'}`, 'iv')], [btn('🔗 ساخت لینک', 'mk', 'success'), btn('🗑 لغو', 'cl', 'danger')])];
const draftViewFull = async (uid, n) => draftView(n, Number(await kvGet(`inv:${uid}`)) || 0);

const txt_eq = (a, b2) => String(a).trim() === String(b2).trim();
/** ارسال همگانی به کاربران ربات (دسته‌ای؛ ادامه با tick). برمی‌گرداند آیا کار باقی است. */
export async function bcAuto() {
  const j = await kvGet('bc'); if (!j) return false;
  const ids = await all('SELECT user_id FROM users WHERE banned=0 AND user_id>:c ORDER BY user_id LIMIT 40', { c: j.cursor });
  for (const u of ids) { const r = await tg('copyMessage', { chat_id: u.user_id, from_chat_id: j.from, message_id: j.mid }); r.ok ? j.ok++ : j.bad++; j.cursor = u.user_id; }
  if (ids.length < 40) { await kvDel('bc'); await send(j.from, `📣 ارسال همگانی تمام شد.\n✅ موفق: ${j.ok} • ❌ ناموفق: ${j.bad}`); return false; }
  await kvSet('bc', j, 86400); return true;
}

// ── هندلر پیام ──
export async function onMessage(m) {
  const uid = m.from?.id, chat = m.chat?.id;
  if (!uid || !chat || m.from.is_bot || m.chat.type !== 'private') return;
  await sweep();
  const text = m.text || '', cmd = text.startsWith('/') ? text.split(/\s+/)[0].split('@')[0] : '';
  if (cmd === '/start') {
    const known = await get('SELECT 1 AS x FROM users WHERE user_id=:u', { u: uid });
    await userTouch(uid);
    let arg = text.split(/\s+/)[1];
    const rm = /^r(\d{3,15})_([A-Za-z0-9]{8})$/.exec(arg || '');
    if (rm) {
      arg = rm[2]; const inviter = Number(rm[1]);
      if (!known && inviter !== uid && (await get('SELECT 1 AS x FROM links WHERE code=:c AND invites>0', { c: arg }))) {
        const ins = await all('INSERT OR IGNORE INTO invites(invitee,inviter,code,ts) VALUES(:i,:r,:c,:t) RETURNING invitee', { i: uid, r: inviter, c: arg, t: now() });
        if (ins.length) {
          const need = (await get('SELECT invites FROM links WHERE code=:c', { c: arg })).invites, have = (await get('SELECT COUNT(*) AS n FROM invites WHERE inviter=:u AND code=:c', { u: inviter, c: arg })).n;
          await send(inviter, have >= need ? '🎉 دعوت‌هایت کامل شد! حالا لینک فایل را دوباره باز کن یا «🔄 بررسی دعوت‌ها» را بزن.' : `✅ یک نفر با لینک تو وارد شد (${have}/${need}).`);
        }
      }
    }
    if (arg) return openLink(uid, chat, arg.slice(0, 24));
    if (await isStaff(uid)) { const [t, k] = await homePanel(uid); return send(chat, t, k); }
    return send(chat, esc(await S('welcome')));
  }
  const pw = await kvGet(`pw:${uid}`);
  if (pw && m.text && !cmd) {
    const lk = await get('SELECT pass FROM links WHERE code=:c', { c: pw.code });
    if (lk && txt_eq(m.text, lk.pass)) { await kvDel(`pw:${uid}`); await kvSet(`pwok:${uid}:${pw.code}`, 1, 3600); return openLink(uid, chat, pw.code); }
    if (pw.n >= 4) { await kvDel(`pw:${uid}`); return send(chat, '❌ رمز چند بار اشتباه بود. دوباره لینک را باز کنید.'); }
    await kvSet(`pw:${uid}`, { code: pw.code, n: pw.n + 1 }, 600); return send(chat, '❌ رمز اشتباه است؛ دوباره بفرستید.');
  }
  if (cmd === '/cancel' && pw) { await kvDel(`pw:${uid}`); return send(chat, '❌ لغو شد.'); }
  if (!(await isStaff(uid))) return;
  if ((cmd === '/ban' || cmd === '/unban') && (await permsOf(uid)).has('cfg')) {
    const id = Number((text.split(/\s+/)[1] || '').trim()); if (!Number.isSafeInteger(id) || id <= 0) return send(chat, `قالب: <code>${cmd} آیدی_عددی</code>`);
    await userTouch(id); await run('UPDATE users SET banned=:b WHERE user_id=:u', { u: id, b: cmd === '/ban' ? 1 : 0 });
    return send(chat, cmd === '/ban' ? `🚫 کاربر ${id} مسدود شد.` : `✅ کاربر ${id} آزاد شد.`);
  }
  if (cmd === '/panel') { const [t, k] = await homePanel(uid); return send(chat, t, k); }
  if (cmd === '/cancel') { await kvDel(`st:${uid}`); await run('DELETE FROM draft_items WHERE user_id=:u', { u: uid }); await kvDel(`dmsg:${uid}`); return send(chat, '❌ لغو شد.'); }
  const st = await kvGet(`st:${uid}`);
  if (st?.s === 'bcast' && !cmd) return handleInput(m, uid, 'bcast');
  if (st && m.text && !cmd) return handleInput(m, uid, st.s);
  if (!(await permsOf(uid)).has('up')) return;
  const it = extract(m);
  if (!it) return send(chat, '⚠️ این نوع پیام پشتیبانی نمی‌شود.');
  const n0 = (await get('SELECT COUNT(*) AS n FROM draft_items WHERE user_id=:u', { u: uid })).n;
  if (n0 >= MAX_ITEMS) return send(chat, `⚠️ حداکثر ${MAX_ITEMS} پیام در یک لینک.`);
  await run('INSERT INTO draft_items(user_id,mid,kind,file_id,body,ents,ts) VALUES(:u,:m,:k,:f,:b,:e,:ts)', { ts: now(), u: uid, m: m.message_id, k: it.kind, f: it.file_id, b: it.body, e: JSON.stringify(it.ents) });
  const n = (await get('SELECT COUNT(*) AS n FROM draft_items WHERE user_id=:u', { u: uid })).n;
  const [t, k] = await draftViewFull(uid, n), dm = await kvGet(`dmsg:${uid}`);
  if (dm) { const r = await tg('editMessageText', { chat_id: chat, message_id: dm.id, text: t, parse_mode: 'HTML', reply_markup: k }); if (r.ok || /not modified/i.test(r.err || '')) return; }
  const r = await send(chat, t, k);
  if (r.ok) await kvSet(`dmsg:${uid}`, { id: r.r.message_id }, 1800);
}

async function handleInput(m, uid, state) {
  const txt = (m.text || '').trim(), chat = m.chat.id;
  let ok = null;
  if (state === 'fj') {
    if (await factoryManaged()) return send(chat, 'این تنظیمات از مدیریت بازار ربات مادر کنترل می‌شود.');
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
  else if (state === 'timer_txt') { await putS('timer_txt', txt.trim() === 'حذف' ? '' : txt.slice(0, 200)); ok = '✅ ذخیره شد.'; }
  else if (state === 'src_ch') {
    let t = txt.trim().replace('https://t.me/', '@').replace('t.me/', '@').replace(/\/$/, '');
    if (t === 'حذف') { await putS('src_ch', ''); ok = '✅ کانال منبع پاک شد.'; }
    else {
      if (!/^@[A-Za-z][A-Za-z0-9_]{3,31}$/.test(t)) return send(chat, '❌ آیدی کانال را به شکل @username بفرستید (کانال باید عمومی باشد).');
      const g = await tg('getChat', { chat_id: t }); if (!g.ok) return send(chat, '❌ کانال پیدا نشد.');
      await putS('src_ch', t); ok = '✅ کانال منبع ثبت شد؛ زیر هر فایل «منبع: ' + esc(t) + '» می‌آید.';
    }
  }
  else if (state === 'welcome') { await putS('welcome', txt.slice(0, 500)); ok = '✅ ذخیره شد.'; }
  else if (state === 'ad_btn') {
    const parts = txt.split('|').map(x => x.trim()); const label = parts.shift(), url = parts.join('|').trim();
    if (!label || !/^https?:\/\//.test(url)) return send(chat, '❌ قالب: <code>متن | https://لینک</code>');
    await putS('ad_btn', label.slice(0, 40)); await putS('ad_url', url.slice(0, 300)); ok = '✅ ذخیره شد.';
  } else if (state === 'ltitle' || state === 'lpass') {
    const code = (await kvGet(`st:${uid}`))?.code;
    if (!code) { await kvDel(`st:${uid}`); return send(chat, '⌛ این مرحله منقضی شده؛ دوباره از «🔗 لینک‌ها» شروع کنید.'); }
    if (code) await run(`UPDATE links SET ${state === 'ltitle' ? 'title' : 'pass'}=:v WHERE code=:c`, { c: code, v: txt.slice(0, state === 'ltitle' ? 60 : 30) });
    await kvDel(`st:${uid}`); const [t, k] = await linkDetail(code); return send(chat, '✅ ذخیره شد.\n\n' + t, k);
  } else if (state === 'bcast') {
    await kvSet('bc', { from: chat, mid: m.message_id, cursor: 0, ok: 0, bad: 0 }, 86400); await kvDel(`st:${uid}`);
    await bcAuto(); return send(chat, '📣 ارسال شروع شد؛ گزارش پایان به شما می‌رسد.');
  } else if (state === 'am') {
    if (uid !== ownerId()) return;
    if (!/^\d{1,15}$/.test(txt)) return send(chat, '❌ آیدی عددی ادمین را بفرستید.');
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
    return deliverLink(uid, chat, code);
  }
  if (d.startsWith('cap:')) {
    const [, code, val] = d.split(':');
    const cp = await kvGet(`cap:${uid}`); await kvDel(`cap:${uid}`);
    if (!cp || !/^\d+$/.test(val || '') || Number(val) !== cp.ans) { await answer(c, '❌ اشتباه بود؛ دوباره.', true); const [t, k] = await captchaView(uid, code); return show(t, k); }
    await userTouch(uid); await run('UPDATE users SET captcha_ok=1 WHERE user_id=:u', { u: uid });
    await answer(c, '✅');
    return openLink(uid, chat, code, c);
  }
  if (d.startsWith('ivc:')) { await answer(c); return openLink(uid, chat, d.slice(4, 12)); }
  if (d === 'iv') { const seq = [0, 1, 2, 3, 5, 10, 20], cur = Number(await kvGet(`inv:${uid}`)) || 0; await kvSet(`inv:${uid}`, seq[(seq.indexOf(cur) + 1) % seq.length], 86400); await answer(c); const n = (await get('SELECT COUNT(*) AS n FROM draft_items WHERE user_id=:u', { u: uid })).n; return show(...(await draftViewFull(uid, n))); }
  if (d === 'noop') return answer(c, 'همین‌جا فایل یا متن را بفرستید 👇', true);
  if (!(await isStaff(uid))) return answer(c, 'دسترسی ندارید.', true);
  const p = await permsOf(uid);
  if (d === 'pn') { await kvDel(`st:${uid}`); await answer(c); return show(...(await homePanel(uid))); }
  if (d === 'mk') {
    const rows = await all('SELECT kind,file_id,body,ents FROM draft_items WHERE user_id=:u ORDER BY mid,id', { u: uid });
    if (!p.has('up') || !rows.length) return answer(c, 'چیزی برای ساخت نیست.', true);
    const add = await kvGet(`addto:${uid}`);
    if (add && (await get('SELECT 1 AS x FROM links WHERE code=:c', { c: add.code }))) {
      const at = (await get('SELECT COALESCE(MAX(pos),-1) AS m FROM items WHERE code=:c', { c: add.code })).m + 1;
      for (let i = 0; i < rows.length; i++) await run('INSERT INTO items(code,pos,kind,file_id,body,ents) VALUES(:c,:p,:k,:f,:b,:e)', { c: add.code, p: at + i, k: rows[i].kind, f: rows[i].file_id, b: rows[i].body, e: rows[i].ents });
      await run('DELETE FROM draft_items WHERE user_id=:u', { u: uid }); await kvDel(`dmsg:${uid}`); await kvDel(`addto:${uid}`); await answer(c, '✅ اضافه شد');
      return show(...(await linkDetail(add.code)));
    }
    const code = randomChars('abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', 8);
    try {
      for (let i = 0; i < rows.length; i++) await run('INSERT INTO items(code,pos,kind,file_id,body,ents) VALUES(:c,:p,:k,:f,:b,:e)', { c: code, p: i, k: rows[i].kind, f: rows[i].file_id, b: rows[i].body, e: rows[i].ents });
      await run('INSERT INTO links(code,creator_id,created_at,invites) VALUES(:c,:u,:t,:v)', { c: code, u: uid, t: now(), v: Number(await kvGet(`inv:${uid}`)) || 0 });
    } catch (e) { await run('DELETE FROM items WHERE code=:c', { c: code }); throw e; }
    await run('DELETE FROM draft_items WHERE user_id=:u', { u: uid }); await kvDel(`dmsg:${uid}`); await kvDel(`inv:${uid}`);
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
      `📦 آیتم‌ها: <b>${await g('SELECT COUNT(*) AS n FROM items')}</b>`, `🚫 مسدود: <b>${await g('SELECT COUNT(*) AS n FROM users WHERE banned=1')}</b>`,
      '', '📅 <b>۷ روز اخیر</b> (دریافت‌ها · کاربر تازه):', ...(await all('SELECT day,n,users FROM opens_day ORDER BY day DESC LIMIT 7')).map(r => `${r.day.slice(5)} → ${r.n} · ${r.users}`),
      '', '🏆 <b>پربازدیدترین لینک‌ها</b>:', ...(await all('SELECT code,title,opens FROM links ORDER BY opens DESC LIMIT 5')).map(r => `• ${esc(r.title || r.code)} → ${r.opens}`)]), kb([btn('🔙 پنل', 'pn', 'danger')]));
  }
  if (d.startsWith('ln:')) { if (!p.has('links')) return answer(c, 'دسترسی ندارید.', true); await answer(c); return show(...(await linksPanel(Number(d.slice(3)) || 0, uid))); }
  if (/^(lk|lp|lt|lw|lr|la|le|lm|lx|ldc|ldy|li):/.test(d)) {
    if (!p.has('links')) return answer(c, 'دسترسی ندارید.', true);
    const [k, code, v] = d.split(':'), l = await get('SELECT * FROM links WHERE code=:c', { c: code });
    if (!l) { await answer(c, 'لینک پیدا نشد', true); return show(...(await linksPanel(0, uid))); }
    if (k === 'lp') await run('UPDATE links SET paused=1-paused WHERE code=:c', { c: code });
    else if (k === 'le' && HOURS.some(h => String(h[0]) === v)) await run('UPDATE links SET expires_at=:e WHERE code=:c', { c: code, e: Number(v) ? now() + Number(v) * 3600 : 0 });
    else if (k === 'lm' && MAXES.includes(Number(v))) await run('UPDATE links SET max_opens=:m WHERE code=:c', { c: code, m: Number(v) });
    else if (k === 'li') { const seq = [0, 1, 2, 3, 5, 10, 20], i = seq.indexOf(l.invites); await run('UPDATE links SET invites=:a WHERE code=:c', { c: code, a: seq[(i + 1) % seq.length] }); }
    else if (k === 'lr') await run('UPDATE links SET protect=:p WHERE code=:c', { c: code, p: l.protect < 0 ? 1 : l.protect === 1 ? 0 : -1 });
    else if (k === 'la') { const seq = [-1, 0, 30, 60, 300, 600, 1800], i = seq.indexOf(l.autodel); await run('UPDATE links SET autodel=:a WHERE code=:c', { c: code, a: seq[(i + 1) % seq.length] }); }
    else if (k === 'lt' || k === 'lw') {
      if (k === 'lw' && l.pass) { await run("UPDATE links SET pass='' WHERE code=:c", { c: code }); }
      else { await kvSet(`st:${uid}`, { s: k === 'lt' ? 'ltitle' : 'lpass', code }, 1800); await answer(c); return show(panel(k === 'lt' ? '✏️ عنوان لینک' : '🔑 رمز لینک', [k === 'lt' ? 'عنوان را بفرستید (فقط برای خودتان نمایش داده می‌شود).' : 'رمز را بفرستید (حداکثر ۳۰ نویسه).']), kb([btn('❌ انصراف', `lk:${code}`, 'danger')])); }
    }
    else if (k === 'lx') { await kvSet(`addto:${uid}`, { code }, 1800); await answer(c); return show(panel('➕ افزودن آیتم', ['پیام‌هایی که می‌خواهید به این لینک اضافه شود را بفرستید، بعد «🔗 ساخت لینک» را بزنید.']), kb([btn('❌ انصراف', `lk:${code}`, 'danger')])); }
    else if (k === 'ldc') { await answer(c); return show(panel('🗑 حذف لینک', [`مطمئنید لینک <code>${esc(code)}</code> حذف شود؟ این کار برگشت ندارد.`]), kb([btn('✅ بله، حذف', `ldy:${code}`, 'danger'), btn('❌ نه', `lk:${code}`)])); }
    else if (k === 'ldy') { await run('DELETE FROM items WHERE code=:c', { c: code }); await run('DELETE FROM links WHERE code=:c', { c: code }); await answer(c, '🗑 حذف شد'); return show(...(await linksPanel(0, uid))); }
    await kvDel(`st:${uid}`); await answer(c); return show(...(await linkDetail(code)));
  }
  if (d.startsWith('ld:')) {
    if (!p.has('links')) return answer(c, 'دسترسی ندارید.', true);
    const code = d.slice(3);
    await run('DELETE FROM items WHERE code=:c', { c: code }); await run('DELETE FROM links WHERE code=:c', { c: code });
    await answer(c, '🗑 حذف شد'); return show(...(await linksPanel(0, uid)));
  }
  if (d === 'cf' || d.startsWith('cf:') || d.startsWith('fjr:')) {
    if (await factoryManaged() && (d.startsWith('fjr:') || ['fj','ad_text','ad_btn'].includes(d.slice(6)))) { await answer(q, 'این تنظیمات آپلودر رایگان از مدیریت بازار ربات مادر کنترل می‌شود.', true); return true; }
    if (!p.has('cfg')) return answer(c, 'دسترسی ندارید.', true);
    if (d.startsWith('cf:t:') && ['captcha', 'protect', 'wide_on'].includes(d.slice(5))) await toggle(d.slice(5), DEF[d.slice(5)]);
    else if (d.startsWith('cf:ad:') && /^\d+$/.test(d.slice(6)) && AUTODEL.includes(Number(d.slice(6)))) await putS('autodel', d.slice(6));
    else if (d.startsWith('cf:in:') && ['fj', 'ad_text', 'ad_btn', 'welcome', 'bcast', 'src_ch', 'timer_txt'].includes(d.slice(6))) {
      const s = d.slice(6); await kvSet(`st:${uid}`, { s }, 1800);
      const hint = { bcast: 'پیامی که باید برای همهٔ کاربران ربات فرستاده شود را بفرستید (هر نوع پیام).', fj: 'آیدی کانال (@username) را بفرستید یا از آن فوروارد کنید. ربات باید ادمین باشد.', ad_text: 'متن تبلیغ را بفرستید.', ad_btn: 'دکمه را به شکل «متن | https://لینک» بفرستید.', welcome: 'متن خوشامد را بفرستید.', src_ch: 'آیدی کانال خودتان را بفرستید (مثل @mychannel). زیر هر فایل «منبع: @mychannel» نوشته می‌شود تا کاربر و دوستانش با دیدنش عضو شوند. برای پاک‌کردن بنویسید: حذف', timer_txt: 'متنی که زیر پیام تایمر می‌آید را بفرستید. پیش‌فرض: «فور بزن برای دوستانت». برای بازگشت به پیش‌فرض بنویسید: حذف' }[s];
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


/** فرمان محدود میزبان کارخانه برای مدیریت شبکهٔ آپلودرهای گسترده. */
export async function deliver(p = {}) {
  if (p.adminWideState) return { wide_on: (await S('wide_on')) === '1' };
  if (Object.prototype.hasOwnProperty.call(p, 'adminWideSet')) {
    await putS('wide_on', p.adminWideSet ? '1' : '0');
    return { wide_on: (await S('wide_on')) === '1' };
  }
  if (p.adminGlobalConfig) {
    const g = p.adminGlobalConfig;
    const fj = Array.isArray(g.fj) ? g.fj.slice(0, 5) : [];
    await putS('factory_managed', '1');
    await putS('factory_ad_text', String(g.ad_text || '').slice(0, 500));
    await putS('factory_ad_btn', String(g.ad_btn || '').slice(0, 40));
    await putS('factory_ad_url', String(g.ad_url || '').slice(0, 300));
    await putS('factory_fj', JSON.stringify(fj));
    return { ok: true, managed: true, fj: fj.length };
  }
  throw new Error('BAD_UPLOADER_DELIVERY');
}
