// روتر اصلی ربات مدیریت گروه: پایپ‌لاین پیام، دستورات فارسی، کال‌بک‌ها، پنل مالک.
import { all, get, run, now, esc, B, K, tg, answer, kvGet, kvSet, kvDel, ownerId, ANON_ID, normalize, faDigits, enDigits, ensureUser, ensureGroup, gsettings, setGs, isActive, isBotAdmin, isManager, check, reply, sweep, stat, getS, putS } from './gm_core.js';
import { CMDS, confirmCb, botIdOf } from './gm_mod.js';
import { LOCKS, locksOf, listAdd, listDel, guards, onJoinSecurity } from './gm_sec.js';
import { touchMember, countMsg, onNewMembers, onLeft, forceJoinGuard, fjCheckCb, captchaCb, captchaSweep, fjAdd } from './gm_members.js';
import { homeView, groupCb, subscriptionCmd, ownerHome, ownerCb, broadcastStep } from './gm_panel.js';

const HELP = `📖 <b>راهنمای ربات مدیریت گروه</b>

👥 <b>کاربران</b> (ریپلای یا @یوزرنیم/آیدی):
بن [مدت] • سکوت [مدت] • حذف بن • حذف سکوت
اخطار • حذف اخطار [همه] • اخطارها • یادداشت
مدت: «سکوت 50» (دقیقه)، «سکوت 2h»، «سکوت 3 ساعت»؛ دلیل: خط دوم پیام یا بعد از «-»
🧹 حذف (ریپلای) • پاکسازی [تعداد] • تگ

🛡 <b>امنیت</b>: پنل ← مرکز امنیت
قفل لینک|عکس|استیکر|... • بازکردن … • کلمه ممنوع X • حذف کلمه X • لینک مجاز site.com • لینک ممنوع site.com

⚙️ <b>گروه</b>: قوانین • تنظیم قوانین متن • تنظیم خوشامد متن • افزودن کانال @x • تنظیم مدیر / حذف مدیر (ریپلای) • حالت تعمیر روشن|خاموش • آمار • پنل

👑 <b>اشتراک</b> (مالک/ادمین ربات): اشتراک فعال 30 • اشتراک نامحدود • اشتراک غیرفعال`;

const NAMES = [
  ['ban', ['بن', 'بن کن', 'اخراج دائم', 'بلاک']], ['mute', ['سکوت', 'سکوت کن', 'میوت']], ['unban', ['حذف بن', 'رفع بن', 'آنبن', 'حذف بلاک']], ['unmute', ['حذف سکوت', 'رفع سکوت', 'آنمیوت']],
  ['warn', ['اخطار', 'اخطار بده', 'هشدار']], ['unwarn', ['حذف اخطار', 'پاک کردن اخطار', 'رفع اخطار']], ['warnings', ['اخطارها', 'اخطار ها', 'لیست اخطار']], ['note', ['یادداشت']],
  ['del', ['حذف', 'حذف پیام', 'پاک']], ['purge', ['پاکسازی', 'پاک سازی']], ['tag', ['تگ', 'تگ همه']],
  ['rules', ['قوانین', 'قانون']], ['setrules', ['تنظیم قوانین', 'ثبت قوانین']], ['lock', ['قفل']], ['unlock', ['بازکردن', 'باز کردن', 'بازکن']],
  ['addadmin', ['تنظیم مدیر', 'افزودن مدیر']], ['deladmin', ['حذف مدیر']], ['maint', ['حالت تعمیر']], ['addch', ['افزودن کانال']], ['setwelcome', ['تنظیم خوشامد']],
  ['sub', ['اشتراک']], ['addword', ['کلمه ممنوع']], ['delword', ['حذف کلمه']], ['allowlink', ['لینک مجاز']], ['banlink', ['لینک ممنوع']], ['delbanlink', ['حذف لینک ممنوع']], ['delallow', ['حذف لینک مجاز']],
  ['panel', ['پنل', 'پنل مدیریت']], ['help', ['راهنما', 'کمک']], ['stats', ['آمار']]
].flatMap(([k, ns]) => ns.map(n => [normalize(n), k])).sort((a, b) => b[0].length - a[0].length);
const PERM = { ban: 'ban', mute: 'mute', unban: 'unban', unmute: 'mute', warn: 'users.manage', unwarn: 'users.manage', warnings: 'users.manage', note: 'users.manage', del: 'delete', purge: 'delete', tag: 'users.manage', lock: 'security', unlock: 'security', setrules: 'settings', maint: 'settings', addch: 'forcejoin', setwelcome: 'welcome', addword: 'security', delword: 'security', allowlink: 'security', banlink: 'security', delbanlink: 'security', delallow: 'security', addadmin: 'settings', deladmin: 'settings' };
const LOCKMAP = Object.fromEntries(LOCKS.flatMap(([k, l]) => { const w = normalize(l.replace(/[^\p{L}\p{N}\s]/gu, '')).trim(); return [[k, k], [w, k], ...w.split(' ').map(x => [x, k])]; }));

function matchCmd(text) {
  const first = text.split('\n')[0], t = normalize(first.replace(/^[\/!#]/, ''));
  for (const [n, k] of NAMES) if (t === n || t.startsWith(n + ' ')) {
    const rawWords = first.replace(/^[\/!#]/, '').trim().split(/\s+/), nWords = n.split(' ').length;
    return { key: k, args: rawWords.slice(nWords), tail: text.split('\n').slice(1).join('\n') };
  }
  return null;
}

async function runCmd(ctx, c) {
  const { key } = c, chat = ctx.chat, rep = (t, ad) => reply(chat, t, { reply_to: ctx.m.message_id, thread: ctx.thread, settings: ctx.s, ...(ad !== undefined ? { autoDelete: ad } : {}) });
  const bare = c.args.join(' ').trim(), rest = [...c.args, c.tail].join(' ').trim();
  if (key === 'help') return rep(HELP, 0);
  if (key === 'panel') { const [t, m] = await homeView(chat); return reply(chat, t, { markup: m, autoDelete: 0, thread: ctx.thread }); }
  if (key === 'stats') { const { VIEWS } = await import('./gm_panel.js'); const [t, m] = await VIEWS.st(chat); return reply(chat, t, { markup: m, autoDelete: 0, thread: ctx.thread }); }
  if (key === 'rules') return rep(ctx.s.rules_text ? `📜 <b>قوانین گروه</b>\n\n${esc(ctx.s.rules_text)}` : 'هنوز قوانینی ثبت نشده.', 0);
  if (key === 'setrules') { if (!rest) return rep('مثال: <code>تنظیم قوانین متن قوانین</code>', 15); await setGs(chat, { rules_text: (ctx.m.reply_to_message?.text && !bare ? ctx.m.reply_to_message.text : rest).slice(0, 3500) }); return rep('✅ قوانین ثبت شد.', 10); }
  if (key === 'lock' || key === 'unlock') {
    const k = LOCKMAP[normalize(bare)] || LOCKMAP[normalize(c.args[0] || '')];
    if (!k) return rep('قفل‌های ممکن: ' + LOCKS.map(([, l]) => l).join('، '), 20);
    const l = await locksOf(chat); key === 'lock' ? l.add(k) : l.delete(k);
    await setGs(chat, { locks: JSON.stringify(LOCKS.map(([x]) => x).filter(x => l.has(x))) }); return rep(`${key === 'lock' ? '🔒 قفل' : '🔓 بازشدن'} ${LOCKS.find(([x]) => x === k)[1]}`, 10);
  }
  if (key === 'addadmin' || key === 'deladmin') {
    const u = ctx.m.reply_to_message?.from; if (!u) return rep('↩️ روی پیام کاربر ریپلای کنید.', 10);
    const { DEFAULT_GADMIN } = await import('./gm_core.js'), k = `${chat}:${u.id}`;
    if (key === 'addadmin') { await run('INSERT OR REPLACE INTO gadmins(k,chat_id,user_id,perms) VALUES(:k,:c,:u,:p)', { k, c: chat, u: u.id, p: JSON.stringify(DEFAULT_GADMIN) }); return rep('✅ به‌عنوان مدیر ربات ثبت شد (بن، سکوت، حذف، مدیریت کاربران).', 10); }
    await run('DELETE FROM gadmins WHERE k=:k', { k }); return rep('✅ از مدیران ربات حذف شد.', 10);
  }
  if (key === 'maint') { const on = !/خاموش|off|غیرفعال/i.test(bare); await setGs(chat, { maintenance_mode: on ? 1 : 0 }); return rep(on ? '🛠 حالت تعمیر روشن شد (فقط مدیران).' : '✅ حالت تعمیر خاموش شد.', 10); }
  if (key === 'addch') { if (!bare) return rep('مثال: <code>افزودن کانال @username</code>', 15); const [, t] = await fjAdd(chat, c.args[0]); return rep(t, 20); }
  if (key === 'setwelcome') {
    const rep0 = ctx.m.reply_to_message, media = rep0 ? (rep0.photo ? ['photo', rep0.photo.at(-1).file_id] : rep0.video ? ['video', rep0.video.file_id] : rep0.animation ? ['animation', rep0.animation.file_id] : null) : null;
    if (!rest && !media) return rep('مثال: <code>تنظیم خوشامد سلام {mention}!</code> (ریپلای روی عکس/ویدیو = رسانه)', 15);
    await run('INSERT OR IGNORE INTO welcome(chat_id) VALUES(:c)', { c: chat });
    await run('UPDATE welcome SET enabled=1,text=:t,media_type=:mt,media_file_id=:mf WHERE chat_id=:c', { t: rest || null, mt: media ? media[0] : null, mf: media ? media[1] : null, c: chat });
    return rep('✅ خوشامد ثبت و روشن شد.', 10);
  }
  if (key === 'sub') { if (!(await isBotAdmin(ctx.uid))) return rep('⛔ فقط مالک/ادمین ربات.', 10); return subscriptionCmd(ctx, c.args); }
  if (['addword', 'delword', 'allowlink', 'banlink', 'delbanlink', 'delallow'].includes(key)) {
    const v = normalize(rest).replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, ''); if (!v) return rep('مقدار را بنویسید.', 10);
    const map = { addword: ['word_blacklist', 1], delword: ['word_blacklist', 0], allowlink: ['link_whitelist', 1], delallow: ['link_whitelist', 0], banlink: ['link_blacklist', 1], delbanlink: ['link_blacklist', 0] }[key];
    await (map[1] ? listAdd : listDel)(chat, map[0], v); return rep(map[1] ? `✅ «${esc(v)}» اضافه شد.` : `✅ «${esc(v)}» حذف شد.`, 10);
  }
  return null;
}

export async function onMessage(m) {
  await sweep();
  if (m.chat.type === 'private') return privateMsg(m);
  if (m.chat.type !== 'group' && m.chat.type !== 'supergroup') return;
  const chat = m.chat.id, anon = !!(m.from && m.from.id === ANON_ID) || !!(m.sender_chat && m.sender_chat.id === chat);
  const g = await ensureGroup(m.chat, m.from?.id), active = await isActive(g), s = await gsettings(chat);
  if (m.from) await ensureUser(m.from);
  const ctx = { m, chat, uid: anon ? null : m.from?.id, anon, thread: m.is_topic_message ? m.message_thread_id : undefined, g, s, active, botId: await botIdOf() };
  if (m.migrate_to_chat_id) { await run("UPDATE groups SET state='BOT_LEFT' WHERE chat_id=:c", { c: chat }); return; }
  if (m.new_chat_members) { await onNewMembers(ctx); if (s.delete_service_messages && active) await tg('deleteMessage', { chat_id: chat, message_id: m.message_id }); return; }
  if (m.left_chat_member) { await onLeft(ctx); if (s.delete_service_messages && active) await tg('deleteMessage', { chat_id: chat, message_id: m.message_id }); return; }
  if (!m.from || m.from.is_bot && !anon) return;
  const text = m.text || '';
  const c = text ? matchCmd(text) : null;
  if (!active) { // فقط اشتراک توسط مالک/ادمین ربات
    if (c && c.key === 'sub' && ctx.uid && (await isBotAdmin(ctx.uid))) { Object.assign(ctx, c); await runCmd(ctx, c); }
    return;
  }
  await captchaSweep(chat);
  const manager = await isManager(chat, ctx.uid, anon);
  if (s.maintenance_mode && !manager) return;
  if (!anon) { await touchMember(chat, m.from); await countMsg(chat, m.from.id); }
  await stat(chat, 'messages');
  if (await guards(ctx)) return;
  if (await forceJoinGuard(ctx)) return;
  if (!c) return;
  if (!manager) { if (c.key === 'rules' || c.key === 'help') { Object.assign(ctx, { args: c.args, tail: c.tail }); await runCmd(ctx, c); } return; }
  const perm = PERM[c.key];
  if (perm && !(await check(chat, ctx.uid, perm, anon)).ok) return reply(chat, '⛔ دسترسی لازم را ندارید.', { reply_to: m.message_id, autoDelete: 8, thread: ctx.thread });
  if (c.key === 'panel' || c.key === 'stats') { if (!(await check(chat, ctx.uid, 'settings', anon)).ok) return; }
  Object.assign(ctx, { args: c.args, tail: c.tail, cmd: c.key });
  await stat(chat, 'commands');
  const r = CMDS[c.key] ? await CMDS[c.key](ctx) : await runCmd(ctx, c);
  if (s.auto_delete_commands && !['del', 'purge'].includes(c.key)) await tg('deleteMessage', { chat_id: chat, message_id: m.message_id });
  return r;
}

async function privateMsg(m) {
  const uid = m.from.id; await ensureUser(m.from);
  const text = m.text || '';
  const admin = await isBotAdmin(uid);
  if (admin) {
    const st = await kvGet(`st:${uid}`);
    if (st && st.s === 'ba' && uid === ownerId() && /^\d{5,15}$/.test(enDigits(text.trim()))) { await run('INSERT OR IGNORE INTO bot_admins(user_id) VALUES(:u)', { u: Number(enDigits(text.trim())) }); await kvDel(`st:${uid}`); const [t, k] = await ownerHome(); return tg('sendMessage', { chat_id: uid, text: '✅ ادمین اضافه شد.\n\n' + t, parse_mode: 'HTML', reply_markup: k }); }
    if (st && st.s === 'bc' && !text.startsWith('/')) { await kvDel(`st:${uid}`); await kvSet('bc', { from: uid, mid: m.message_id, cursor: 0, ok: 0, bad: 0 }, 86400); return tg('sendMessage', { chat_id: uid, text: '📣 پیام ثبت شد. برای شروع ارسال به گروه‌های فعال بزن:', reply_markup: K([B('🚀 شروع ارسال', 'o:bcnx', 'success')], [B('❌ انصراف', 'o:h', 'danger')]) }); }
    if (/^\/(start|panel)/.test(text) || /^پنل/.test(normalize(text))) { const [t, k] = await ownerHome(); return tg('sendMessage', { chat_id: uid, text: t, parse_mode: 'HTML', reply_markup: k }); }
  }
  if (/^\/(start|help)/.test(text)) return tg('sendMessage', { chat_id: uid, parse_mode: 'HTML', text: '🛠 <b>ربات مدیریت گروه</b>\n\nمرا به گروهت اضافه کن و «ادمین» کن؛ بعد با مالک ربات برای فعال‌سازی اشتراک هماهنگ کن. داخل گروه بنویس «راهنما» یا «پنل».\n\n' + HELP });
}

export async function onCallback(q) {
  await sweep();
  const data = q.data || '', uid = q.from.id;
  if (data.startsWith('o:')) {
    if (data === 'o:bcnx') { if (!(await isBotAdmin(uid))) return answer(q, '⛔', true); const t = await broadcastStep(q), j = await kvGet('bc'); await answer(q); return tg('editMessageText', { chat_id: q.message.chat.id, message_id: q.message.message_id, text: t, reply_markup: j ? K([B('▶️ ادامه ارسال', 'o:bcnx', 'success')]) : K([B('🔙 پنل', 'o:h')]) }); }
    const v = await ownerCb(q); await answer(q);
    if (v) await tg('editMessageText', { chat_id: q.message.chat.id, message_id: q.message.message_id, text: v[0], parse_mode: 'HTML', reply_markup: v[1] });
    return;
  }
  if (!data.startsWith('g:') || !q.message || q.message.chat.type === 'private') return answer(q);
  const chat = q.message.chat.id, g = await get('SELECT * FROM groups WHERE chat_id=:c', { c: chat });
  if (!(await isActive(g))) return answer(q, '⛔ اشتراک این گروه فعال نیست.', true);
  const sec = data.split(':')[1], ctx = { chat, botId: await botIdOf() };
  await ensureUser(q.from);
  let res;
  if (sec === 'cf') res = [await confirmCb(q, ctx), false];
  else if (sec === 'fj') res = await fjCheckCb(q, chat);
  else if (sec === 'cp') res = await captchaCb(q, chat, q.message.chat);
  else res = await groupCb(q, chat);
  return answer(q, res ? (Array.isArray(res) ? res[0] : res) || undefined : undefined, res ? !!res[1] : false);
}
