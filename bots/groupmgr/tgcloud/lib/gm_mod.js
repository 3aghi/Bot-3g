// مدیریت کاربران: بن، سکوت، اخطار، یادداشت، پاکسازی، تگ (پورت moderation_service/handlers.moderation).
import { all, get, run, now, esc, B, K, send, tg, kvGet, kvSet, kvDel, ownerId, faDigits, fmtDuration, mention, tgErrorFa, canTarget, gsettings, reply, stat, parseRestriction, enDigits, invalidateMember } from './gm_core.js';

export const botIdOf = async () => { const v = await get("SELECT value FROM settings WHERE key='_bot_id'"); if (v) return Number(v.value); const r = await tg('getMe', {}); if (r.ok) { await run("INSERT OR REPLACE INTO settings(key,value) VALUES('_bot_id',:v)", { v: String(r.r.id) }); return r.r.id; } return 0; };
const ALL_PERMS = { can_send_messages: true, can_send_audios: true, can_send_documents: true, can_send_photos: true, can_send_videos: true, can_send_video_notes: true, can_send_voice_notes: true, can_send_polls: true, can_send_other_messages: true, can_add_web_page_previews: true, can_invite_users: true };
const NO_PERMS = Object.fromEntries(Object.keys(ALL_PERMS).map(k => [k, false]));
const fail = error => ({ ok: false, error });

export async function banUser(chat_id, uid, { by, reason = null, duration = null, anon = false }) {
  const bot = await botIdOf();
  if (by !== bot) { const c = await canTarget(chat_id, by, uid, bot); if (!c.ok) return fail('⛔ ' + c.why); }
  const until = duration ? now() + duration : 0;
  const r = await tg('banChatMember', { chat_id, user_id: uid, ...(until ? { until_date: until } : {}), revoke_messages: false });
  if (!r.ok) return fail('⛔ ' + tgErrorFa(r.err));
  await run("UPDATE restr SET active=0 WHERE chat_id=:c AND user_id=:u AND kind='ban'", { c: chat_id, u: uid });
  await run("INSERT INTO restr(chat_id,user_id,kind,until,reason,by_user,created_at) VALUES(:c,:u,'ban',:t,:r,:b,:n)", { c: chat_id, u: uid, t: until, r: reason, b: by, n: now() });
  await stat(chat_id, 'bans'); await invalidateMember(chat_id, uid);
  return { ok: true };
}
export async function unbanUser(chat_id, uid) {
  const r = await tg('unbanChatMember', { chat_id, user_id: uid, only_if_banned: true });
  if (!r.ok) return fail('⛔ ' + tgErrorFa(r.err));
  await run("UPDATE restr SET active=0 WHERE chat_id=:c AND user_id=:u AND kind='ban'", { c: chat_id, u: uid });
  return { ok: true };
}
export async function muteUser(chat_id, uid, { by, reason = null, duration = null }) {
  const bot = await botIdOf();
  if (by !== bot) { const c = await canTarget(chat_id, by, uid, bot); if (!c.ok) return fail('⛔ ' + c.why); }
  const until = duration ? now() + duration : 0;
  const r = await tg('restrictChatMember', { chat_id, user_id: uid, permissions: NO_PERMS, ...(until ? { until_date: until } : {}) });
  if (!r.ok) return fail('⛔ ' + tgErrorFa(r.err));
  await run("UPDATE restr SET active=0 WHERE chat_id=:c AND user_id=:u AND kind='mute'", { c: chat_id, u: uid });
  await run("INSERT INTO restr(chat_id,user_id,kind,until,reason,by_user,created_at) VALUES(:c,:u,'mute',:t,:r,:b,:n)", { c: chat_id, u: uid, t: until, r: reason, b: by, n: now() });
  await stat(chat_id, 'mutes');
  return { ok: true };
}
export async function unmuteUser(chat_id, uid) {
  const r = await tg('restrictChatMember', { chat_id, user_id: uid, permissions: ALL_PERMS });
  if (!r.ok) return fail('⛔ ' + tgErrorFa(r.err));
  await run("UPDATE restr SET active=0 WHERE chat_id=:c AND user_id=:u AND kind='mute'", { c: chat_id, u: uid });
  return { ok: true };
}
export async function countWarnings(chat_id, uid) {
  const s = await gsettings(chat_id);
  if (s.warn_expire_days > 0) await run('UPDATE warnings SET active=0 WHERE chat_id=:c AND user_id=:u AND active=1 AND created_at<:t', { c: chat_id, u: uid, t: now() - s.warn_expire_days * 86400 });
  return Number((await get('SELECT COUNT(*) AS n FROM warnings WHERE chat_id=:c AND user_id=:u AND active=1', { c: chat_id, u: uid })).n);
}
export async function warnUser(chat_id, uid, { by, reason = null }) {
  const bot = await botIdOf();
  if (by !== bot) { const c = await canTarget(chat_id, by, uid, bot); if (!c.ok) return fail('⛔ ' + c.why); }
  await run('INSERT INTO warnings(chat_id,user_id,by_user,reason,created_at) VALUES(:c,:u,:b,:r,:n)', { c: chat_id, u: uid, b: by, r: reason, n: now() });
  await stat(chat_id, 'warnings');
  const count = await countWarnings(chat_id, uid), s = await gsettings(chat_id);
  let action = null, action_error = null;
  if (s.warn_ban_threshold && count >= s.warn_ban_threshold) { const r = await banUser(chat_id, uid, { by: bot, reason: `رسیدن به ${count} اخطار` }); r.ok ? (action = 'ban') : (action_error = r.error); }
  else if (s.warn_mute_threshold && count === s.warn_mute_threshold) { const r = await muteUser(chat_id, uid, { by: bot, reason: `رسیدن به ${count} اخطار`, duration: s.warn_mute_seconds || null }); r.ok ? (action = 'mute') : (action_error = r.error); }
  return { ok: true, count, action, action_error };
}
export async function unwarnUser(chat_id, uid) {
  const w = await get('SELECT id FROM warnings WHERE chat_id=:c AND user_id=:u AND active=1 ORDER BY id DESC LIMIT 1', { c: chat_id, u: uid });
  if (!w) return fail('این کاربر اخطار فعالی ندارد.');
  await run('UPDATE warnings SET active=0 WHERE id=:i', { i: w.id });
  return { ok: true, remaining: await countWarnings(chat_id, uid) };
}

// ── هدف دستور ──
export async function resolveTarget(ctx, args) {
  const m = ctx.m, rep = m.reply_to_message;
  if (rep && rep.from && rep.from.id !== 1087968824 && !(rep.sender_chat && rep.sender_chat.id !== ctx.chat)) return [rep.from, args || []];
  for (const e of (m.entities || [])) if (e.type === 'text_mention' && e.user) return [e.user, (args || []).slice(1)];
  const a = (args || [])[0];
  if (a) {
    const t = enDigits(a);
    if (/^\d{6,}$/.test(t)) { const u = await get('SELECT * FROM users WHERE user_id=:i', { i: Number(t) }); return [u ? { id: u.user_id, first_name: u.first_name, last_name: u.last_name, username: u.username } : { id: Number(t), first_name: String(t) }, args.slice(1)]; }
    if (/^@[A-Za-z0-9_]{4,}$/.test(a)) { const u = await get('SELECT * FROM users WHERE lower(username)=:u', { u: a.slice(1).toLowerCase() }); if (u) return [{ id: u.user_id, first_name: u.first_name, last_name: u.last_name, username: u.username }, args.slice(1)]; }
  }
  return [null, args || []];
}
const NEED_TARGET = '↩️ روی پیام کاربر ریپلای کنید یا @یوزرنیم / آیدی عددی او را بنویسید.';
const durText = d => (d ? ` به مدت ${fmtDuration(d, 3)}` : ' (دائمی)');
const reasonText = r => (r ? `\n📝 دلیل: ${esc(r)}` : '');
const R = (ctx, text, autoDelete) => reply(ctx.chat, text, { reply_to: ctx.m.message_id, thread: ctx.thread, settings: ctx.s, ...(autoDelete !== undefined ? { autoDelete } : {}) });
async function getTarget(ctx) {
  const rep = ctx.m.reply_to_message;
  if (ctx.args[0] && !(rep && rep.from) && !(ctx.m.entities || []).some(e => e.type === 'text_mention') && /^\d{1,5}$/.test(enDigits(ctx.args[0]))) { await R(ctx, NEED_TARGET, 15); return [null, ctx.args]; }
  const [u, rest] = await resolveTarget(ctx, ctx.args);
  if (!u) await R(ctx, NEED_TARGET, 15);
  else if (u.id === ctx.botId) { await R(ctx, '🤖 این عملیات روی خود ربات ممکن نیست.', 10); return [null, rest]; }
  return [u, rest];
}

async function restrictCmd(ctx, kind) {
  const [u, rest] = await getTarget(ctx); if (!u) return;
  const [duration, reason, err] = parseRestriction(rest, ctx.tail);
  if (err) return R(ctx, err, 15);
  const label = kind === 'ban' ? 'بن' : 'سکوت';
  if (ctx.s.confirm_moderation) {
    const c = await canTarget(ctx.chat, ctx.uid, u.id, ctx.botId); if (!c.ok) return R(ctx, '⛔ ' + c.why, 15);
    const tok = Math.random().toString(36).slice(2, 10);
    await kvSet(`cfm:${tok}`, { kind, chat: ctx.chat, by: ctx.uid, u: u.id, d: duration, r: reason, n: mention(u) }, 600);
    return reply(ctx.chat, `${label} کردن ${mention(u)}${durText(duration)}؟` + reasonText(reason), { reply_to: ctx.m.message_id, autoDelete: 0, markup: K([B('✅ تأیید', `g:cf:y:${tok}`, 'success'), B('❌ لغو', `g:cf:n:${tok}`, 'danger')]) });
  }
  const res = kind === 'ban' ? await banUser(ctx.chat, u.id, { by: ctx.uid || ctx.botId, reason, duration }) : await muteUser(ctx.chat, u.id, { by: ctx.uid || ctx.botId, reason, duration });
  if (!res.ok) return R(ctx, res.error, 15);
  return R(ctx, `${kind === 'ban' ? '🔨' : '🔇'} ${mention(u)} ${label} شد${durText(duration)}.` + reasonText(reason));
}
export async function confirmCb(q, ctx) { // g:cf:y|n:<tok>
  const [, , yn, tok] = q.data.split(':'), p = await kvGet(`cfm:${tok}`);
  if (!p || p.chat !== ctx.chat) return 'منقضی شده.';
  if (yn === 'n') { await kvDel(`cfm:${tok}`); await tg('deleteMessage', { chat_id: ctx.chat, message_id: q.message.message_id }); return ''; }
  if (q.from.id !== p.by) return 'فقط درخواست‌دهنده می‌تواند تأیید کند.';
  await kvDel(`cfm:${tok}`);
  const res = p.kind === 'ban' ? await banUser(p.chat, p.u, { by: p.by, reason: p.r, duration: p.d }) : await muteUser(p.chat, p.u, { by: p.by, reason: p.r, duration: p.d });
  await tg('editMessageText', { chat_id: ctx.chat, message_id: q.message.message_id, parse_mode: 'HTML', text: res.ok ? `${p.kind === 'ban' ? '🔨' : '🔇'} ${p.n} ${p.kind === 'ban' ? 'بن' : 'سکوت'} شد${durText(p.d)}.` + reasonText(p.r) : res.error });
  return '';
}

export const CMDS = {
  ban: async ctx => restrictCmd(ctx, 'ban'),
  mute: async ctx => restrictCmd(ctx, 'mute'),
  unban: async ctx => { const [u] = await getTarget(ctx); if (!u) return; const r = await unbanUser(ctx.chat, u.id); return R(ctx, r.ok ? `✅ بن ${mention(u)} برداشته شد.` : r.error, r.ok ? undefined : 15); },
  unmute: async ctx => { const [u] = await getTarget(ctx); if (!u) return; const r = await unmuteUser(ctx.chat, u.id); return R(ctx, r.ok ? `🔊 سکوت ${mention(u)} برداشته شد.` : r.error, r.ok ? undefined : 15); },
  warn: async ctx => {
    const [u, rest] = await getTarget(ctx); if (!u) return;
    const [, reason] = parseRestriction(rest, ctx.tail, false);
    const r = await warnUser(ctx.chat, u.id, { by: ctx.uid || ctx.botId, reason });
    if (!r.ok) return R(ctx, r.error, 15);
    let t = `⚠️ به ${mention(u)} اخطار داده شد. (${faDigits(r.count)} اخطار فعال)` + reasonText(reason);
    if (r.action === 'ban') t += '\n🔨 به‌دلیل رسیدن به سقف اخطار بن شد.'; else if (r.action === 'mute') t += '\n🔇 به‌دلیل رسیدن به سقف اخطار سکوت شد.'; else if (r.action_error) t += '\n' + r.action_error;
    return R(ctx, t);
  },
  unwarn: async ctx => {
    const [u, rest] = await getTarget(ctx); if (!u) return;
    if (rest[0] === 'همه' || rest[0] === 'all') { const n = Number((await get('SELECT COUNT(*) AS n FROM warnings WHERE chat_id=:c AND user_id=:u AND active=1', { c: ctx.chat, u: u.id })).n); await run('UPDATE warnings SET active=0 WHERE chat_id=:c AND user_id=:u', { c: ctx.chat, u: u.id }); return R(ctx, `🧹 ${faDigits(n)} اخطار ${mention(u)} پاک شد.`); }
    const r = await unwarnUser(ctx.chat, u.id);
    return R(ctx, r.ok ? `✅ یک اخطار ${mention(u)} برداشته شد. (باقی‌مانده: ${faDigits(r.remaining)})` : r.error, r.ok ? undefined : 15);
  },
  warnings: async ctx => {
    let [u] = await resolveTarget(ctx, ctx.args); if (!u) u = ctx.m.from; if (!u) return R(ctx, NEED_TARGET, 15);
    await countWarnings(ctx.chat, u.id);
    const rows = await all('SELECT * FROM warnings WHERE chat_id=:c AND user_id=:u AND active=1 ORDER BY id', { c: ctx.chat, u: u.id });
    if (!rows.length) return R(ctx, `✅ ${mention(u)} اخطار فعالی ندارد.`);
    return R(ctx, `⚠️ اخطارهای ${mention(u)}: ${faDigits(rows.length)}\n` + rows.map(w => `• ${new Date(w.created_at * 1000).toISOString().slice(0, 10)}` + (w.reason ? ` — ${esc(w.reason)}` : '')).join('\n'));
  },
  note: async ctx => {
    const [u, rest] = await getTarget(ctx); if (!u) return;
    const text = rest.join(' ').trim() || ctx.tail.trim();
    if (!text) {
      const ns = await all('SELECT * FROM user_notes WHERE chat_id=:c AND user_id=:u ORDER BY id DESC LIMIT 10', { c: ctx.chat, u: u.id });
      return R(ctx, ns.length ? `📒 یادداشت‌های ${mention(u)}:\n` + ns.map(n => `• ${esc(n.note)}`).join('\n') : `📒 برای ${mention(u)} یادداشتی ثبت نشده. (یادداشت @کاربر متن)`);
    }
    await run('INSERT INTO user_notes(chat_id,user_id,note,by_user,created_at) VALUES(:c,:u,:n,:b,:t)', { c: ctx.chat, u: u.id, n: text.slice(0, 500), b: ctx.uid, t: now() });
    return R(ctx, '📒 یادداشت ثبت شد.', 10);
  },
  del: async ctx => {
    const rep = ctx.m.reply_to_message; if (!rep) return R(ctx, '↩️ روی پیامی که می‌خواهید حذف شود ریپلای کنید.', 10);
    for (const id of [rep.message_id, ctx.m.message_id]) await tg('deleteMessage', { chat_id: ctx.chat, message_id: id });
  },
  purge: async ctx => {
    const rep = ctx.m.reply_to_message, cur = ctx.m.message_id;
    let ids;
    if (rep) ids = Array.from({ length: cur - rep.message_id + 1 }, (_, i) => rep.message_id + i);
    else { const n = Math.min(100, Number(enDigits(ctx.args[0] || '')) || 0); if (!n) return R(ctx, '🧹 با ریپلای روی اولین پیام یا «پاکسازی تعداد» (مثلاً پاکسازی 20) استفاده کنید.', 12); ids = Array.from({ length: n + 1 }, (_, i) => cur - n + i); }
    ids = ids.filter(i => i > 0).slice(-100);
    const r = await tg('deleteMessages', { chat_id: ctx.chat, message_ids: ids });
    if (!r.ok) return R(ctx, '⛔ ' + tgErrorFa(r.err), 12);
    return reply(ctx.chat, `🧹 ${faDigits(ids.length)} پیام پاکسازی شد.`, { autoDelete: 8, thread: ctx.thread });
  },
  tag: async ctx => {
    const rows = await all('SELECT u.* FROM members m JOIN users u ON u.user_id=m.user_id WHERE m.chat_id=:c AND m.status=\'member\' AND u.is_bot=0 ORDER BY m.last_seen DESC LIMIT 300', { c: ctx.chat });
    if (!rows.length) return R(ctx, 'هنوز عضوی شناخته نشده (ربات فقط کاربرانی را می‌شناسد که پیام داده‌اند یا عضو شده‌اند).', 12);
    const target = ctx.m.reply_to_message ? ctx.m.reply_to_message.message_id : ctx.m.message_id;
    for (let i = 0; i < Math.min(rows.length, 60); i += 12) await reply(ctx.chat, '📣 ' + rows.slice(i, i + 12).map(mention).join(' '), { reply_to: target, silent: true, autoDelete: 0 });
  }
};
