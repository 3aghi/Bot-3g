// هستهٔ مدیریت گروه: متن فارسی، مدت، گروه/اشتراک، دسترسی‌ها، ارسال با حذف خودکار (پورت helpers/permissions/group_service).
import { all, get, run, now, esc, btn, kb, send, edit, answer, tg, getS, putS, kvGet, kvSet, kvDel, ownerId } from './kit.js';
export { all, get, run, now, esc, btn as B, kb as K, send, edit, answer, tg, getS, putS, kvGet, kvSet, kvDel, ownerId };

export const ANON_ID = 1087968824;
const FA = '۰۱۲۳۴۵۶۷۸۹', AR = '٠١٢٣٤٥٦٧٨٩';
export const enDigits = s => String(s ?? '').replace(/[۰-۹]/g, c => FA.indexOf(c)).replace(/[٠-٩]/g, c => AR.indexOf(c));
export const faDigits = v => String(v ?? '').replace(/\d/g, d => FA[d]);
export function normalize(text) {
  if (!text) return '';
  let t = String(text).replace(/[ً-ٰٟ‌‍]/g, m => (m === '‌' ? ' ' : ''));
  t = t.replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/ۀ/g, 'ه').replace(/ة/g, 'ه').replace(/أ|إ|ٱ/g, 'ا');
  return enDigits(t).replace(/\s+/g, ' ').trim().toLowerCase();
}
const UNITS = { s: 1, sec: 1, ثانیه: 1, m: 60, min: 60, دقیقه: 60, h: 3600, hr: 3600, ساعت: 3600, d: 86400, روز: 86400, w: 604800, هفته: 604800, mo: 2592000, ماه: 2592000 };
export const MIN_RESTRICT = 30, MAX_RESTRICT = 366 * 86400;
/** «50» = ۵۰ دقیقه؛ «2h»، «2 ساعت». خروجی: [seconds|null, rest[]] */
export function extractDuration(args) {
  if (!args.length) return [null, args];
  const a0 = enDigits(args[0]).trim();
  const fused = /^(\d+)\s*([a-zA-Zآ-ی]+)$/.exec(a0);
  if (fused && UNITS[fused[2].toLowerCase()]) return [Number(fused[1]) * UNITS[fused[2].toLowerCase()], args.slice(1)];
  if (/^\d+$/.test(a0)) {
    const u = args[1] ? UNITS[normalize(args[1])] : null;
    return u ? [Number(a0) * u, args.slice(2)] : [Number(a0) * 60, args.slice(1)];
  }
  return [null, args];
}
export function parseRestriction(args, tail = '', allowDuration = true) {
  let seconds = null, rest = args.filter(Boolean), error = null;
  if (allowDuration) { const [s, r] = extractDuration(rest); if (s !== null) { seconds = s; rest = r; } }
  if (seconds !== null) {
    if (seconds <= 0) { seconds = null; error = '⚠️ مدت باید بیشتر از صفر باشد؛ برای محدودیت دائمی عدد ننویسید.'; }
    else if (seconds > MAX_RESTRICT) { seconds = null; error = '⚠️ حداکثر مدت مجاز ۳۶۶ روز است؛ برای محدودیت دائمی عدد ننویسید.'; }
    else seconds = Math.max(seconds, MIN_RESTRICT);
  }
  const first = rest.join(' ').replace(/^[\s\-–—:،]+/, '').trim();
  const reason = [first, String(tail || '').trim()].filter(Boolean).join('\n').slice(0, 300) || null;
  return [seconds, reason, error];
}
export function fmtDuration(sec, parts = 3) {
  if (!sec) return 'دائمی';
  const u = [[86400, 'روز'], [3600, 'ساعت'], [60, 'دقیقه'], [1, 'ثانیه']], out = [];
  for (const [n, l] of u) { const q = Math.floor(sec / n); if (q) { out.push(`${faDigits(q)} ${l}`); sec -= q * n; } if (out.length >= parts) break; }
  return out.join(' و ') || `${faDigits(sec)} ثانیه`;
}
export const mention = u => `<a href="tg://user?id=${u.id ?? u.user_id}">${esc(`${u.first_name || ''} ${u.last_name || ''}`.trim() || u.username || String(u.id ?? u.user_id))}</a>`;
export const dayKey = (ts = now()) => new Date((ts + 12600) * 1000).toISOString().slice(0, 10); // Asia/Tehran (UTC+3:30)

// ── کاربر/گروه ──
export async function ensureUser(u) {
  if (!u || !u.id) return;
  await run('INSERT INTO users(user_id,first_name,last_name,username,is_bot,seen) VALUES(:i,:f,:l,:u,:b,:t) ON CONFLICT(user_id) DO UPDATE SET first_name=:f,last_name=:l,username=:u,seen=:t',
    { i: u.id, f: u.first_name || '', l: u.last_name || '', u: u.username || null, b: u.is_bot ? 1 : 0, t: now() });
}
export async function trialDays() { return Number(await getS('trial_days', '0')) || 0; }
export async function ensureGroup(chat, addedBy = null) {
  let g = await get('SELECT * FROM groups WHERE chat_id=:c', { c: chat.id });
  if (!g) {
    const t = now(), td = await trialDays();
    await run('INSERT OR IGNORE INTO groups(chat_id,title,username,chat_type,state,expires_at,installed_at,added_by,last_activity_at) VALUES(:c,:t,:u,:ty,:s,:e,:n,:a,:n)',
      { c: chat.id, t: chat.title || '', u: chat.username || null, ty: chat.type || 'supergroup', s: td > 0 ? 'ACTIVE' : 'INSTALLING', e: td > 0 ? t + td * 86400 : 0, n: t, a: addedBy });
    await run('INSERT OR IGNORE INTO gs(chat_id) VALUES(:c)', { c: chat.id });
    g = await get('SELECT * FROM groups WHERE chat_id=:c', { c: chat.id });
  } else if (chat.title && chat.title !== g.title) await run('UPDATE groups SET title=:t,username=:u WHERE chat_id=:c', { t: chat.title, u: chat.username || null, c: chat.id });
  return g;
}
export async function gsettings(chat_id) {
  let s = await get('SELECT * FROM gs WHERE chat_id=:c', { c: chat_id });
  if (!s) { await run('INSERT OR IGNORE INTO gs(chat_id) VALUES(:c)', { c: chat_id }); s = await get('SELECT * FROM gs WHERE chat_id=:c', { c: chat_id }); }
  return s;
}
const GS_COLS = new Set(['rules_text', 'warn_mute_threshold', 'warn_ban_threshold', 'warn_mute_seconds', 'warn_expire_days', 'confirm_moderation', 'auto_delete_commands', 'auto_delete_bot_seconds', 'maintenance_mode', 'raid_mode_until', 'admins_exempt', 'locks', 'captcha_enabled', 'captcha_timeout_seconds', 'force_join_enabled', 'delete_service_messages']);
export async function setGs(chat_id, kw) {
  await gsettings(chat_id);
  for (const [k, v] of Object.entries(kw)) { if (!GS_COLS.has(k)) throw new Error('bad column ' + k); await run(`UPDATE gs SET ${k}=:v WHERE chat_id=:c`, { v, c: chat_id }); }
}
/** فعال بودن گروه (اشتراک)؛ اگر منقضی شده باشد وضعیت به‌روز می‌شود. */
export async function isActive(g) {
  if (!g) return false;
  if (g.state === 'ACTIVE') {
    if (g.expires_at && g.expires_at < now()) { await run("UPDATE groups SET state='EXPIRED' WHERE chat_id=:c", { c: g.chat_id }); g.state = 'EXPIRED'; return false; }
    return true;
  }
  return false;
}
export async function subscribe(chat_id, days) {
  const g = await get('SELECT * FROM groups WHERE chat_id=:c', { c: chat_id });
  if (!g) return null;
  const base = g.state === 'ACTIVE' && g.expires_at > now() ? g.expires_at : now();
  const exp = days > 0 ? base + days * 86400 : 0;
  await run("UPDATE groups SET state='ACTIVE',expires_at=:e WHERE chat_id=:c", { e: exp, c: chat_id });
  return exp;
}

// ── دسترسی ──
export async function isBotAdmin(uid) { return uid === ownerId() || !!(await get('SELECT user_id FROM bot_admins WHERE user_id=:u', { u: uid })); }
export async function chatMember(chat_id, uid) {
  const key = `cm:${chat_id}:${uid}`, hit = await kvGet(key);
  if (hit) return hit;
  const r = await tg('getChatMember', { chat_id, user_id: uid });
  const v = r.ok ? { status: r.r.status, rights: r.r.status === 'administrator' ? r.r : null, is_member: r.r.is_member } : { status: 'unknown' };
  if (r.ok) await kvSet(key, v, 60);
  return v;
}
export const invalidateMember = (chat_id, uid) => kvDel(`cm:${chat_id}:${uid}`);
const RIGHT_FOR = { ban: 'can_restrict_members', unban: 'can_restrict_members', mute: 'can_restrict_members', 'users.manage': 'can_restrict_members', delete: 'can_delete_messages', settings: 'can_restrict_members', security: 'can_restrict_members', welcome: 'can_restrict_members', forcejoin: 'can_restrict_members' };
export const DEFAULT_GADMIN = ['ban', 'unban', 'mute', 'delete', 'users.manage'];
/** { ok, reason } — msg.anon: ادمین ناشناس (قابل راستی‌آزمایی نیست؛ مجاز فرض می‌شود). */
export async function check(chat_id, uid, perm, anon = false) {
  if (anon) return { ok: true };
  if (uid == null) return { ok: false, reason: 'کاربر مشخص نیست.' };
  if (await isBotAdmin(uid)) return { ok: true };
  const m = await chatMember(chat_id, uid);
  if (m.status === 'creator') return { ok: true };
  if (m.status === 'administrator' && (RIGHT_FOR[perm] ? m.rights[RIGHT_FOR[perm]] : false)) return { ok: true };
  const ga = await get('SELECT perms FROM gadmins WHERE k=:k', { k: `${chat_id}:${uid}` });
  if (ga) { try { if (JSON.parse(ga.perms).includes(perm)) return { ok: true }; } catch { /* نادیده */ } }
  return { ok: false, reason: 'این کار برای مدیران گروه است.' };
}
export async function isManager(chat_id, uid, anon = false) {
  if (anon) return true;
  if (uid == null) return false;
  if (await isBotAdmin(uid)) return true;
  const m = await chatMember(chat_id, uid);
  return m.status === 'creator' || m.status === 'administrator' || !!(await get('SELECT 1 AS x FROM gadmins WHERE k=:k', { k: `${chat_id}:${uid}` }));
}
export async function canTarget(chat_id, by, target, botId) {
  if (target === botId) return { ok: false, why: 'این عملیات روی خود ربات ممکن نیست.' };
  if (target === ownerId()) return { ok: false, why: 'مالک ربات قابل محدود شدن نیست.' };
  const tm = await chatMember(chat_id, target);
  if (tm.status === 'creator') return { ok: false, why: 'مالک گروه قابل محدود شدن نیست.' };
  const byOwner = by != null && (await isBotAdmin(by));
  const bm = by != null ? await chatMember(chat_id, by) : { status: 'unknown' };
  if ((tm.status === 'administrator' || (await get('SELECT 1 AS x FROM gadmins WHERE k=:k', { k: `${chat_id}:${target}` }))) && !(byOwner || bm.status === 'creator')) return { ok: false, why: 'مدیران را نمی‌توان محدود کرد.' };
  return { ok: true };
}
export function tgErrorFa(err) {
  const t = String(err || '').toLowerCase();
  if (t.includes('not enough rights') || t.includes('chat_admin_required') || t.includes('administrator rights')) return 'ربات دسترسی کافی ندارد؛ آن را ادمین کنید و دسترسی «محدود کردن/حذف پیام» بدهید.';
  if (t.includes("can't remove chat owner") || t.includes('user_is_owner')) return 'مالک گروه قابل محدود شدن نیست.';
  if (t.includes('user not found') || t.includes('participant_id_invalid')) return 'کاربر پیدا نشد.';
  if (t.includes('message to delete not found') || t.includes("can't be deleted")) return 'پیام قابل حذف نیست.';
  return 'خطای تلگرام: ' + String(err || '').slice(0, 100);
}

// ── ارسال با حذف خودکار (صف حذف؛ بدون cron روی تعامل‌ها اجرا می‌شود) ──
export async function reply(chat_id, text, o = {}) {
  const s = o.settings || (await gsettings(chat_id));
  const r = await send(chat_id, text, o.markup, { ...(o.reply_to ? { reply_parameters: { message_id: o.reply_to, allow_sending_without_reply: true } } : {}), ...(o.thread ? { message_thread_id: o.thread } : {}), ...(o.silent ? { disable_notification: true } : {}) });
  const sec = o.autoDelete === undefined ? (s.auto_delete_bot_seconds || 0) : o.autoDelete;
  if (r.ok && sec > 0) await run('INSERT INTO del_queue(chat_id,message_id,at) VALUES(:c,:m,:a)', { c: chat_id, m: r.r.message_id, a: now() + sec });
  return r;
}
export const scheduleDelete = (chat_id, message_id, sec) => run('INSERT INTO del_queue(chat_id,message_id,at) VALUES(:c,:m,:a)', { c: chat_id, m: message_id, a: now() + sec });
export async function sweep(limit = 40) {
  if (now() - (Number(await getS('_sweep_at', '0')) || 0) < 3) return 0;
  await putS('_sweep_at', now());
  const due = await all('SELECT id,chat_id,message_id FROM del_queue WHERE at<=:n ORDER BY at LIMIT :l', { n: now(), l: limit });
  for (const r of due) { await tg('deleteMessage', { chat_id: r.chat_id, message_id: r.message_id }); await run('DELETE FROM del_queue WHERE id=:i', { i: r.id }); }
  return due.length;
}
export async function stat(chat_id, metric) {
  const d = dayKey();
  if (!['messages', 'new_users', 'leaves', 'bans', 'mutes', 'warnings', 'commands'].includes(metric)) return;
  await run(`INSERT INTO stats(k,chat_id,day,${metric}) VALUES(:k,:c,:d,1) ON CONFLICT(k) DO UPDATE SET ${metric}=${metric}+1`, { k: `${chat_id}:${d}`, c: chat_id, d });
}

/** تحویل اشتراک خریداری‌شده از بازار مادر: { ref, days, uid } — ref = @یوزرنیم، لینک t.me/نام یا آیدی عددی گروه.
 *  ربات باید همان لحظه در گروه ادمین باشد؛ در غیر این صورت خطا می‌دهد و هزینه برمی‌گردد (بدون دخالت مالک). */
export async function deliver(p) {
  const days = Number(p.days), uid = Number(p.uid) || 0;
  let ref = String(p.ref || '').trim();
  if (!Number.isInteger(days) || days < 1 || days > 3660) throw new Error('مدت نامعتبر است.');
  if (/(?:t|telegram)\.me\/(?:\+|joinchat)/i.test(ref)) throw new Error('لینک دعوت خصوصی قابل شناسایی نیست؛ یوزرنیم عمومی گروه یا آیدی عددی (مثل -100123…) را بده.');
  const m = ref.match(/(?:https?:\/\/)?(?:t|telegram)\.me\/([A-Za-z0-9_]{4,})\/?$/i);
  if (m) ref = '@' + m[1];
  if (/^\d+$/.test(ref)) ref = '-100' + ref;
  if (!/^@[A-Za-z0-9_]{4,}$/.test(ref) && !/^-\d{5,}$/.test(ref)) throw new Error('یوزرنیم (@group) یا آیدی عددی گروه را درست وارد کن.');
  const c = await tg('getChat', { chat_id: ref });
  if (!c.ok) throw new Error('گروه پیدا نشد؛ ربات باید داخل گروه باشد و آیدی/یوزرنیم درست باشد.');
  const chat = c.r;
  if (chat.type !== 'group' && chat.type !== 'supergroup') throw new Error('این آیدی گروه نیست.');
  const me = await tg('getMe', {});
  if (!me.ok) throw new Error('ربات الان در دسترس نیست.');
  const mm = await tg('getChatMember', { chat_id: chat.id, user_id: me.r.id });
  if (!mm.ok || mm.r.status !== 'administrator') throw new Error('اول ربات مدیریت گروه را در همان گروه ادمین کن، بعد دوباره بخر.');
  await ensureGroup(chat, uid || null);
  const exp = await subscribe(chat.id, days);
  const left = exp ? Math.ceil((exp - now()) / 86400) : 0;
  try { await tg('sendMessage', { chat_id: chat.id, text: `✅ اشتراک مدیریت گروه فعال شد.\n⏳ اعتبار: ${left} روز.` }); } catch { /* بی‌اهمیت */ }
  return { chat_id: chat.id, title: chat.title || '', expires_at: exp };
}
