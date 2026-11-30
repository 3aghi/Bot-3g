// ورود/خروج اعضا، خوشامد، کپچا، جوین اجباری، ثبت عضو (پورت members/welcome/force_join/captcha).
import { all, get, run, now, esc, B, K, tg, kvGet, kvSet, kvDel, gsettings, reply, stat, mention, faDigits, ensureUser, isManager, isActive, setGs, scheduleDelete, getS, ownerId, invalidateMember, dayKey, answer } from './gm_core.js';
import { onJoinSecurity } from './gm_sec.js';
import { muteUser, unmuteUser, banUser, botIdOf } from './gm_mod.js';

export const VARIABLES = { '{name}': 'نام کامل (قابل لمس)', '{first_name}': 'نام (قابل لمس)', '{last_name}': 'نام خانوادگی', '{username}': 'یوزرنیم', '{id}': 'آیدی عددی', '{mention}': 'منشن (قابل لمس)', '{plain_name}': 'نام کامل (بدون لینک)', '{group}': 'نام گروه', '{count}': 'تعداد اعضا', '{date}': 'تاریخ', '{time}': 'ساعت' };
export const DEFAULT_WELCOME = '👋 سلام {mention}!\nبه گروه <b>{group}</b> خوش اومدی 🌹\nقوانین گروه رو رعایت کن.';

export async function touchMember(chat_id, u, { joined = false } = {}) {
  const k = `${chat_id}:${u.id}`, t = now();
  const ins = await all("INSERT OR IGNORE INTO members(k,chat_id,user_id,msgs,joined_at,last_seen,status) VALUES(:k,:c,:u,0,:j,:t,'member') RETURNING id", { k, c: chat_id, u: u.id, j: joined ? t : null, t });
  if (!ins.length) await run("UPDATE members SET last_seen=:t,status='member'" + (joined ? ',joined_at=:t' : '') + ' WHERE k=:k', { t, k });
  return ins.length > 0 || joined;
}
export async function countMsg(chat_id, uid) {
  await run("INSERT INTO members(k,chat_id,user_id,msgs,last_seen,status) VALUES(:k,:c,:u,1,:t,'member') ON CONFLICT(k) DO UPDATE SET msgs=msgs+1,last_seen=:t", { k: `${chat_id}:${uid}`, c: chat_id, u: uid, t: now() });
}
export async function renderWelcome(chat, u, text) {
  const cnt = await tg('getChatMemberCount', { chat_id: chat.id }), d = new Date(now() * 1000 + 12600000);
  const name = `${u.first_name || ''} ${u.last_name || ''}`.trim() || String(u.id);
  const link = n => `<a href="tg://user?id=${u.id}">${esc(n)}</a>`;
  const map = { '{name}': link(name), '{first_name}': link(u.first_name || name), '{last_name}': esc(u.last_name || ''), '{username}': u.username ? '@' + u.username : '', '{id}': String(u.id), '{mention}': link(name), '{plain_name}': esc(name), '{group}': esc(chat.title || ''), '{count}': cnt.ok ? faDigits(cnt.r) : '', '{date}': faDigits(d.toISOString().slice(0, 10)), '{time}': faDigits(d.toISOString().slice(11, 16)) };
  return Object.entries(map).reduce((t, [k, v]) => t.split(k).join(v), text);
}
export async function sendWelcome(chat, u) {
  const w = await get('SELECT * FROM welcome WHERE chat_id=:c', { c: chat.id });
  if (!w || !w.enabled) return;
  const text = await renderWelcome(chat, u, w.text || DEFAULT_WELCOME);
  const r = w.media_file_id && w.media_type ? await tg({ photo: 'sendPhoto', video: 'sendVideo', animation: 'sendAnimation' }[w.media_type] || 'sendPhoto', { chat_id: chat.id, [w.media_type]: w.media_file_id, caption: text.slice(0, 1024), parse_mode: 'HTML' })
    : await tg('sendMessage', { chat_id: chat.id, text, parse_mode: 'HTML', disable_web_page_preview: true });
  if (r.ok && w.auto_delete_seconds > 0) await scheduleDelete(chat.id, r.r.message_id, w.auto_delete_seconds);
}

// ── جوین اجباری ──
export const fjList = chat_id => all('SELECT * FROM fjoin WHERE chat_id=:c ORDER BY id', { c: chat_id });
export async function fjAdd(chat_id, ref) {
  if ((await fjList(chat_id)).length >= 4) return [false, '⚠️ حداکثر ۴ کانال.'];
  const g = await tg('getChat', { chat_id: /^-?\d+$/.test(ref) ? Number(ref) : ref });
  if (!g.ok) return [false, '⚠️ کانال پیدا نشد؛ یوزرنیم را درست بنویسید و ربات را در آن ادمین کنید.'];
  const me = await botIdOf(), mem = await tg('getChatMember', { chat_id: g.r.id, user_id: me });
  if (!mem.ok || !['administrator', 'creator'].includes(mem.r.status)) return [false, '⚠️ ربات باید در آن کانال ادمین باشد.'];
  const link = g.r.username ? `https://t.me/${g.r.username}` : (g.r.invite_link || '');
  await run('INSERT OR REPLACE INTO fjoin(k,chat_id,channel_id,title,link) VALUES(:k,:c,:ch,:t,:l)', { k: `${chat_id}:${g.r.id}`, c: chat_id, ch: String(g.r.id), t: g.r.title || g.r.username || String(g.r.id), l: link });
  await setGs(chat_id, { force_join_enabled: 1 });
  return [true, `✅ «${esc(g.r.title || '')}» به جوین اجباری اضافه شد و جوین اجباری روشن شد.`];
}
export async function fjMissing(chat_id, uid) {
  const out = [];
  for (const c of await fjList(chat_id)) { const r = await tg('getChatMember', { chat_id: Number(c.channel_id), user_id: uid }); if (r.ok && ['left', 'kicked'].includes(r.r.status)) out.push(c); }
  return out;
}
/** true ⇐ پیام کاربر به‌علت نداشتن عضویت حذف شد */
export async function forceJoinGuard(ctx) {
  const u = ctx.m.from; if (!u || ctx.anon || u.is_bot || !ctx.s.force_join_enabled) return false;
  if (await isManager(ctx.chat, u.id)) return false;
  const ok = await kvGet(`fjok:${ctx.chat}:${u.id}`); if (ok) return false;
  const miss = await fjMissing(ctx.chat, u.id);
  if (!miss.length) { await kvSet(`fjok:${ctx.chat}:${u.id}`, 1, 120); return false; }
  await tg('deleteMessage', { chat_id: ctx.chat, message_id: ctx.m.message_id });
  if (!(await kvGet(`fjn:${ctx.chat}:${u.id}`))) {
    await kvSet(`fjn:${ctx.chat}:${u.id}`, 1, 20);
    await reply(ctx.chat, `📢 ${mention(u)} برای ارسال پیام ابتدا در کانال(های) زیر عضو شو، بعد «عضو شدم» رو بزن:`, { autoDelete: 60, thread: ctx.thread,
      markup: K(...miss.filter(c => c.link).map(c => [B(`📢 ${c.title}`.slice(0, 40), null, 'primary', c.link)]), [B('✅ عضو شدم', `g:fj:${u.id}`, 'success')]) });
  }
  return true;
}
export async function fjCheckCb(q, chat) { // g:fj:<uid>
  const uid = Number(q.data.split(':')[2]);
  if (q.from.id !== uid) return ['این دکمه برای شما نیست.', true];
  const miss = await fjMissing(chat, uid);
  if (miss.length) return ['هنوز عضو نشده‌اید!', true];
  await kvSet(`fjok:${chat}:${uid}`, 1, 120); await tg('deleteMessage', { chat_id: chat, message_id: q.message.message_id });
  return ['✅ عضویت تأیید شد.', false];
}

// ── کپچا ──
async function startCaptcha(ctx, u, s) {
  const bot = await botIdOf();
  const m = await muteUser(ctx.chat, u.id, { by: bot, reason: 'کپچا' });
  const a = 2 + Math.floor(Math.random() * 8), b = 2 + Math.floor(Math.random() * 8), ans = a + b, opts = new Set([ans]);
  while (opts.size < 4) opts.add(Math.max(1, ans + Math.floor(Math.random() * 11) - 5));
  const arr = [...opts].sort(() => Math.random() - 0.5), until = now() + (s.captcha_timeout_seconds || 120);
  const r = await reply(ctx.chat, `🤖 ${mention(u)} برای تأیید انسان بودن، حاصل <b>${a} + ${b}</b> را انتخاب کن (${faDigits(s.captcha_timeout_seconds || 120)} ثانیه مهلت):`, { autoDelete: 0,
    markup: K(arr.map(o => B(String(o), `g:cp:${u.id}:${o}`, 'primary'))) });
  await run('INSERT OR REPLACE INTO captcha_pending(k,chat_id,user_id,answer,until,msg_id) VALUES(:k,:c,:u,:a,:t,:m)', { k: `${ctx.chat}:${u.id}`, c: ctx.chat, u: u.id, a: ans, t: until, m: r.ok ? r.r.message_id : null });
  return m.ok;
}
export async function captchaCb(q, chat, chatObj) { // g:cp:<uid>:<val>
  const [, , uid, val] = q.data.split(':'), p = await get('SELECT * FROM captcha_pending WHERE k=:k', { k: `${chat}:${uid}` });
  if (q.from.id !== Number(uid)) return ['این دکمه برای شما نیست.', true];
  if (!p) return ['⌛ منقضی شده.', true];
  if (Number(val) !== p.answer) return ['❌ اشتباه بود.', true];
  await run('DELETE FROM captcha_pending WHERE id=:i', { i: p.id });
  await unmuteUser(chat, q.from.id); await tg('deleteMessage', { chat_id: chat, message_id: q.message.message_id });
  await sendWelcome(chatObj, q.from);
  return ['✅ تأیید شد؛ خوش اومدی!', false];
}
/** منقضی‌شدن کپچا بدون cron: روی هر پیام/تعامل گروه اجرا می‌شود (حداکثر هر ۱۰ ثانیه برای هر گروه). */
export async function captchaSweep(chat_id) {
  const t = now(); if (await kvGet(`cps:${chat_id}`)) return; await kvSet(`cps:${chat_id}`, 1, 10);
  const due = await all('DELETE FROM captcha_pending WHERE chat_id=:c AND until<:t RETURNING *', { c: chat_id, t });
  const bot = await botIdOf();
  for (const p of due) { await banUser(chat_id, p.user_id, { by: bot, reason: 'عدم تأیید کپچا' }); await tg('unbanChatMember', { chat_id, user_id: p.user_id }); if (p.msg_id) await tg('deleteMessage', { chat_id, message_id: p.msg_id }); }
}

// ── رویدادهای عضو ──
export async function onNewMembers(ctx) {
  const m = ctx.m, bot = await botIdOf();
  for (const u of m.new_chat_members || []) {
    await ensureUser(u);
    if (u.id === bot) { await onBotAdded(ctx); continue; }
    const isNew = await touchMember(ctx.chat, u, { joined: true });
    if (!isNew) continue;
    await stat(ctx.chat, 'new_users');
    if (!ctx.active) continue;
    const invitedBy = m.from && m.from.id !== u.id ? m.from : null;
    if (await onJoinSecurity(ctx, u, invitedBy)) continue;
    if (!u.is_bot && ctx.s.captcha_enabled && !(await isManager(ctx.chat, u.id))) { await startCaptcha(ctx, u, ctx.s); continue; }
    await sendWelcome(ctx.m.chat, u);
  }
}
export async function onLeft(ctx) {
  const u = ctx.m.left_chat_member; if (!u) return;
  if (u.id === (await botIdOf())) { await run("UPDATE groups SET state='BOT_LEFT' WHERE chat_id=:c", { c: ctx.chat }); if (ownerId()) await tg('sendMessage', { chat_id: ownerId(), text: `⚫ ربات از گروه «${esc(ctx.m.chat.title || '')}» (<code>${ctx.chat}</code>) خارج/حذف شد.`, parse_mode: 'HTML' }); return; }
  await run("UPDATE members SET status='left' WHERE k=:k AND status='member'", { k: `${ctx.chat}:${u.id}` });
  await stat(ctx.chat, 'leaves'); await invalidateMember(ctx.chat, u.id);
}
async function onBotAdded(ctx) {
  const lines = ['👋 سلام! ربات مدیریت گروه به این گروه اضافه شد.', '⚠️ برای عملکرد کامل، ربات را «ادمین» کنید (حذف پیام، محدود کردن کاربران، پین، دعوت).'];
  const g = await get('SELECT state FROM groups WHERE chat_id=:c', { c: ctx.chat });
  if (g && g.state === 'BOT_LEFT') await run("UPDATE groups SET state='INSTALLING' WHERE chat_id=:c", { c: ctx.chat });
  lines.push(ctx.active ? 'برای باز کردن پنل بنویسید: «پنل»' : 'ℹ️ ربات هنوز در این گروه فعال نشده است؛ برای فعال‌سازی با مالک ربات تماس بگیرید.');
  await tg('sendMessage', { chat_id: ctx.chat, text: lines.join('\n') });
  if (ownerId()) await tg('sendMessage', { chat_id: ownerId(), parse_mode: 'HTML', text: `🆕 ربات به گروه «${esc(ctx.m.chat.title || '')}» اضافه شد.\n🆔 <code>${ctx.chat}</code>\n👤 توسط: ${ctx.m.from ? mention(ctx.m.from) : '—'}\nوضعیت: ${ctx.active ? '🟢 فعال' : '🟡 نیازمند فعال‌سازی'}` });
}
