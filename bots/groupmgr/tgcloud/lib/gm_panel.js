// پنل گروه (دکمه‌ای) + پنل مالک در چت خصوصی + اشتراک.
import { all, get, run, now, esc, B, K, tg, kvGet, kvSet, kvDel, gsettings, setGs, reply, faDigits, check, isBotAdmin, ownerId, getS, putS, dayKey, subscribe, fmtDuration } from './gm_core.js';
import { FEATURES, LEVELS, LEVEL_FA, LOCKS, LINK_MODES, LINK_MODE_FA, loadSec, setFeature, setConfig, locksOf } from './gm_sec.js';
import { DEFAULT_WELCOME, VARIABLES } from './gm_members.js';

const next = (arr, v) => arr[(arr.indexOf(v) + 1) % arr.length];
const CH = { wm: ['warn_mute_threshold', [0, 2, 3, 5]], wb: ['warn_ban_threshold', [0, 3, 5, 10]], ws: ['warn_mute_seconds', [3600, 86400, 604800]], we: ['warn_expire_days', [0, 7, 30]], bd: ['auto_delete_bot_seconds', [0, 15, 30, 60, 300]], ct: ['captcha_timeout_seconds', [60, 120, 300]] };
const BACK = K => B('🔙 پنل', 'g:h', 'danger');
const onoff = v => (v ? '✅' : '⛔');

export async function homeView(chat_id) {
  const g = await get('SELECT * FROM groups WHERE chat_id=:c', { c: chat_id });
  const exp = g && g.expires_at ? `تا ${faDigits(new Date((g.expires_at + 12600) * 1000).toISOString().slice(0, 10))}` : (g && g.state === 'ACTIVE' ? 'نامحدود' : '—');
  return [`🛠 <b>پنل مدیریت گروه</b>\n\nوضعیت اشتراک: ${g && g.state === 'ACTIVE' ? '🟢 فعال' : '🔴 ' + (g ? g.state : '—')} (${exp})\n\nیک بخش را انتخاب کن:`,
    K([B('👥 مدیریت کاربران', 'g:u', 'primary'), B('🛡 مرکز امنیت', 'g:s', 'primary')], [B('👋 خوشامد', 'g:w', 'primary'), B('🚪 ورود و کپچا', 'g:j', 'primary')], [B('⚙️ تنظیمات', 'g:t'), B('📊 آمار', 'g:st')], [B('❌ بستن', 'g:x', 'danger')])];
}
async function usersView(chat) {
  const s = await gsettings(chat), n = async t => Number((await get(`SELECT COUNT(*) AS n FROM restr WHERE chat_id=:c AND kind='${t}' AND active=1 AND (until=0 OR until>:t)`, { c: chat, t: now() })).n);
  const v = x => (x ? faDigits(x) : 'خاموش');
  return [`👥 <b>مدیریت کاربران</b>\n\n🔨 بن فعال: ${faDigits(await n('ban'))} • 🔇 سکوت فعال: ${faDigits(await n('mute'))}\n\nدستورات: بن، سکوت، اخطار، حذف بن، حذف سکوت، حذف اخطار، اخطارها، یادداشت، پاکسازی، حذف پیام، تگ\nمدت به دقیقه: «سکوت 50» • دلیل: «سکوت 50 - دلیل» یا خط دوم پیام`,
    K([B(`🔇 سکوت خودکار در اخطار: ${v(s.warn_mute_threshold)}`, 'g:u:wm')], [B(`🔨 بن خودکار در اخطار: ${v(s.warn_ban_threshold)}`, 'g:u:wb')], [B(`⏱ مدت سکوت اخطار: ${fmtDuration(s.warn_mute_seconds, 1)}`, 'g:u:ws')],
      [B(`⌛ انقضای اخطار: ${s.warn_expire_days ? faDigits(s.warn_expire_days) + ' روز' : 'ندارد'}`, 'g:u:we')], [B(`${onoff(s.confirm_moderation)} تأیید قبل از بن/سکوت`, 'g:u:cf')], [BACK()])];
}
async function secView(chat) {
  const sec = await loadSec(chat), locks = await locksOf(chat), rows = [];
  for (const [k, label] of FEATURES) { const f = sec.feats[k]; rows.push([B(`${onoff(f.enabled)} ${label}`, `g:s:f:${k}`, f.enabled ? 'success' : 'danger'), B(LEVEL_FA[f.level], `g:s:l:${k}`)]); }
  for (let i = 0; i < LOCKS.length; i += 2) rows.push(LOCKS.slice(i, i + 2).map(([k, l]) => B(`${locks.has(k) ? '🔒' : '🔓'} ${l}`, `g:s:k:${k}`, locks.has(k) ? 'danger' : 'primary')));
  rows.push([B(`🔗 حالت ضدلینک: ${LINK_MODE_FA[sec.cfg.link_mode || 'all']}`.slice(0, 60), 'g:s:lm')], [BACK()]);
  return ['🛡 <b>مرکز امنیت</b>\n\nهر قابلیت را روشن کن و سطح را بزن: 🟢 کم = حذف پیام • 🟡 متوسط = حذف + اخطار • 🔴 زیاد = حذف + سکوت یک‌ساعته\n🔒 قفل‌ها بدون اخطار فقط پیام را حذف می‌کنند.\nفهرست‌ها با دستور: «کلمه ممنوع X»، «حذف کلمه X»، «لینک مجاز site.com»، «لینک ممنوع site.com»', K(...rows)];
}
async function welcomeView(chat) {
  const w = (await get('SELECT * FROM welcome WHERE chat_id=:c', { c: chat })) || { enabled: 0, text: null, auto_delete_seconds: 0 };
  return [`👋 <b>خوشامد</b>\n\nوضعیت: ${w.enabled ? '🟢 روشن' : '🔴 خاموش'}\nمتن فعلی:\n<blockquote>${esc(w.text || DEFAULT_WELCOME)}</blockquote>\nتغییر متن (ریپلای روی عکس/ویدیو هم رسانه را ثبت می‌کند):\n<code>تنظیم خوشامد متن شما</code>\n\nمتغیرها:\n` + Object.entries(VARIABLES).map(([k, v]) => `<code>${k}</code> — ${v}`).join('\n'),
    K([B(`${onoff(w.enabled)} خوشامد`, 'g:w:t', w.enabled ? 'success' : 'danger')], [B(`🗑 حذف خودکار: ${w.auto_delete_seconds ? faDigits(w.auto_delete_seconds) + ' ثانیه' : 'خاموش'}`, 'g:w:ad')], [B('♻️ متن پیش‌فرض', 'g:w:d')], [BACK()])];
}
async function joinView(chat) {
  const s = await gsettings(chat), ch = await all('SELECT * FROM fjoin WHERE chat_id=:c ORDER BY id', { c: chat });
  return [`🚪 <b>ورود و کپچا</b>\n\n🤖 کپچا (ریاضی ساده): ${s.captcha_enabled ? 'روشن' : 'خاموش'} — مهلت ${faDigits(s.captcha_timeout_seconds)} ثانیه؛ بعد از مهلت کاربر اخراج می‌شود\n📢 جوین اجباری: ${s.force_join_enabled ? 'روشن' : 'خاموش'}\n` + (ch.length ? ch.map((c, i) => `${faDigits(i + 1)}. ${esc(c.title)}`).join('\n') : 'کانالی تعریف نشده.') + '\n\nافزودن کانال (ربات باید در کانال ادمین باشد):\n<code>افزودن کانال @username</code>',
    K([B(`${onoff(s.captcha_enabled)} کپچا`, 'g:j:cp', s.captcha_enabled ? 'success' : 'danger'), B(`⏱ مهلت: ${faDigits(s.captcha_timeout_seconds)}ث`, 'g:j:ct')], [B(`${onoff(s.force_join_enabled)} جوین اجباری`, 'g:j:fj', s.force_join_enabled ? 'success' : 'danger')],
      ...ch.slice(0, 4).map(c => [B(`🗑 ${c.title}`.slice(0, 40), `g:j:d:${c.id}`, 'danger')]), [BACK()])];
}
async function setView(chat) {
  const s = await gsettings(chat), o = (k, l) => [B(`${onoff(s[k])} ${l}`, `g:t:${k}`, s[k] ? 'success' : 'danger')];
  return [`⚙️ <b>تنظیمات</b>\n\nقوانین: ${s.rules_text ? 'ثبت شده ✅' : 'ثبت نشده'} (دستور «تنظیم قوانین متن» و «قوانین»)\nمنطقه زمانی نمایش: Asia/Tehran`,
    K(o('maintenance_mode', 'حالت تعمیر (فقط مدیران)'), o('auto_delete_commands', 'حذف خودکار دستورات مدیران'), o('delete_service_messages', 'حذف پیام ورود/خروج'), o('admins_exempt', 'معافیت مدیران از امنیت'),
      [B(`🗑 حذف خودکار پاسخ ربات: ${s.auto_delete_bot_seconds ? faDigits(s.auto_delete_bot_seconds) + ' ثانیه' : 'خاموش'}`, 'g:t:bd')], [BACK()])];
}
async function statsView(chat) {
  const d = dayKey(), tot = await get('SELECT COALESCE(SUM(messages),0) m,COALESCE(SUM(new_users),0) n,COALESCE(SUM(leaves),0) l,COALESCE(SUM(bans),0) b,COALESCE(SUM(mutes),0) mu,COALESCE(SUM(warnings),0) w,COALESCE(SUM(commands),0) c FROM stats WHERE chat_id=:c', { c: chat });
  const td = (await get('SELECT * FROM stats WHERE k=:k', { k: `${chat}:${d}` })) || { messages: 0, new_users: 0, leaves: 0, bans: 0, mutes: 0, warnings: 0, commands: 0 };
  const top = await all('SELECT user_id,msgs FROM members WHERE chat_id=:c AND msgs>0 ORDER BY msgs DESC LIMIT 10', { c: chat });
  const names = []; for (const t of top) { const u = await get('SELECT * FROM users WHERE user_id=:i', { i: t.user_id }); names.push(`${faDigits(names.length + 1)}. ${esc(u ? `${u.first_name} ${u.last_name}`.trim() || u.username || t.user_id : t.user_id)} — ${faDigits(t.msgs)}`); }
  const line = x => `💬 ${faDigits(x.messages ?? x.m)} • 🆕 ${faDigits(x.new_users ?? x.n)} • 🚪 ${faDigits(x.leaves ?? x.l)} • 🔨 ${faDigits(x.bans ?? x.b)} • 🔇 ${faDigits(x.mutes ?? x.mu)} • ⚠️ ${faDigits(x.warnings ?? x.w)} • ⌨️ ${faDigits(x.commands ?? x.c)}`;
  return [`📊 <b>آمار گروه</b>\n\nامروز:\n${line(td)}\n\nکل:\n${line(tot)}\n\n🏆 فعال‌ترین‌ها:\n${names.join('\n') || '—'}`, K([B('🔄 به‌روزرسانی', 'g:st'), BACK()])];
}
export const VIEWS = { h: homeView, u: usersView, s: secView, w: welcomeView, j: joinView, t: setView, st: statsView };

/** callback گروه: g:<...>. خروجی: [متن پاسخ، alert] یا null */
export async function groupCb(q, chat) {
  const p = q.data.split(':'), sec = p[1], uid = q.from.id;
  if (sec === 'x') { await tg('deleteMessage', { chat_id: chat, message_id: q.message.message_id }); return null; }
  const perm = { u: 'users.manage', s: 'security', w: 'welcome', j: 'forcejoin', t: 'settings', st: 'settings', h: 'settings' }[sec];
  if (!perm) return null;
  if (!(await check(chat, uid, perm)).ok) return ['⛔ دسترسی ندارید.', true];
  const a = p[2];
  if (sec === 'u') {
    if (a in CH && ['wm', 'wb', 'ws', 'we'].includes(a)) { const s = await gsettings(chat); await setGs(chat, { [CH[a][0]]: next(CH[a][1], s[CH[a][0]]) }); }
    else if (a === 'cf') await setGs(chat, { confirm_moderation: (await gsettings(chat)).confirm_moderation ? 0 : 1 });
  } else if (sec === 's') {
    const sc = await loadSec(chat);
    if (a === 'f' && sc.feats[p[3]]) await setFeature(chat, p[3], !sc.feats[p[3]].enabled, sc.feats[p[3]].level);
    else if (a === 'l' && sc.feats[p[3]]) await setFeature(chat, p[3], sc.feats[p[3]].enabled, next(LEVELS, sc.feats[p[3]].level));
    else if (a === 'k' && LOCKS.some(([k]) => k === p[3])) { const l = await locksOf(chat); l.has(p[3]) ? l.delete(p[3]) : l.add(p[3]); await setGs(chat, { locks: JSON.stringify(LOCKS.map(([k]) => k).filter(k => l.has(k))) }); }
    else if (a === 'lm') await setConfig(chat, 'link_mode', next(LINK_MODES, sc.cfg.link_mode || 'all'));
  } else if (sec === 'w') {
    await run('INSERT OR IGNORE INTO welcome(chat_id) VALUES(:c)', { c: chat });
    if (a === 't') await run('UPDATE welcome SET enabled=1-enabled WHERE chat_id=:c', { c: chat });
    else if (a === 'd') await run('UPDATE welcome SET text=NULL,media_type=NULL,media_file_id=NULL WHERE chat_id=:c', { c: chat });
    else if (a === 'ad') { const w = await get('SELECT auto_delete_seconds FROM welcome WHERE chat_id=:c', { c: chat }); await run('UPDATE welcome SET auto_delete_seconds=:v WHERE chat_id=:c', { v: next([0, 30, 60, 300], w.auto_delete_seconds), c: chat }); }
  } else if (sec === 'j') {
    const s = await gsettings(chat);
    if (a === 'cp') await setGs(chat, { captcha_enabled: s.captcha_enabled ? 0 : 1 });
    else if (a === 'ct') await setGs(chat, { captcha_timeout_seconds: next(CH.ct[1], s.captcha_timeout_seconds) });
    else if (a === 'fj') { if (!s.force_join_enabled && !(await get('SELECT 1 AS x FROM fjoin WHERE chat_id=:c', { c: chat }))) return ['ابتدا حداقل یک کانال اضافه کنید.', true]; await setGs(chat, { force_join_enabled: s.force_join_enabled ? 0 : 1 }); }
    else if (a === 'd') await run('DELETE FROM fjoin WHERE id=:i AND chat_id=:c', { i: Number(p[3]), c: chat });
  } else if (sec === 't') {
    if (['maintenance_mode', 'auto_delete_commands', 'delete_service_messages', 'admins_exempt'].includes(a)) await setGs(chat, { [a]: (await gsettings(chat))[a] ? 0 : 1 });
    else if (a === 'bd') await setGs(chat, { auto_delete_bot_seconds: next(CH.bd[1], (await gsettings(chat)).auto_delete_bot_seconds) });
  }
  const [text, markup] = await VIEWS[sec](chat);
  const r = await tg('editMessageText', { chat_id: chat, message_id: q.message.message_id, text, parse_mode: 'HTML', reply_markup: markup, disable_web_page_preview: true });
  void r; return null;
}

// ── اشتراک (مالک/ادمین ربات) ──
export async function subscriptionCmd(ctx, args) {
  const a = args[0] || '', days = Number(String(args[1] || '').replace(/[۰-۹]/g, c => '۰۱۲۳۴۵۶۷۸۹'.indexOf(c))) || 0;
  const g = await get('SELECT * FROM groups WHERE chat_id=:c', { c: ctx.chat });
  if (a === 'فعال' || a === 'تمدید') { if (!days) return reply(ctx.chat, 'مثال: <code>اشتراک فعال 30</code>', { autoDelete: 15 }); const e = await subscribe(ctx.chat, days); return reply(ctx.chat, `✅ اشتراک فعال شد تا ${faDigits(new Date((e + 12600) * 1000).toISOString().slice(0, 10))}.`, { autoDelete: 0 }); }
  if (a === 'نامحدود') { await subscribe(ctx.chat, 0); return reply(ctx.chat, '✅ اشتراک نامحدود فعال شد.', { autoDelete: 0 }); }
  if (a === 'غیرفعال' || a === 'تعلیق') { await run("UPDATE groups SET state='SUSPENDED' WHERE chat_id=:c", { c: ctx.chat }); return reply(ctx.chat, '⛔ فعالیت ربات در این گروه تعلیق شد.', { autoDelete: 0 }); }
  return reply(ctx.chat, `📋 وضعیت اشتراک: ${g.state}` + (g.expires_at ? ` • انقضا: ${faDigits(new Date((g.expires_at + 12600) * 1000).toISOString().slice(0, 10))}` : '') + '\nفعال‌سازی: «اشتراک فعال 30» • «اشتراک نامحدود» • «اشتراک غیرفعال»', { autoDelete: 30 });
}

// ── پنل مالک (چت خصوصی) ──
export async function ownerHome() {
  const n = async s => Number((await get(s)).n), td = await getS('trial_days', '0');
  return [`👑 <b>پنل مالک ربات مدیریت گروه</b>\n\n👥 گروه‌ها: ${faDigits(await n('SELECT COUNT(*) AS n FROM groups'))} • 🟢 فعال: ${faDigits(await n("SELECT COUNT(*) AS n FROM groups WHERE state='ACTIVE'"))} • 🟡 نیازمند فعال‌سازی: ${faDigits(await n("SELECT COUNT(*) AS n FROM groups WHERE state='INSTALLING'"))} • 🔴 منقضی/تعلیق: ${faDigits(await n("SELECT COUNT(*) AS n FROM groups WHERE state IN ('EXPIRED','SUSPENDED')"))}\n👤 کاربران شناخته‌شده: ${faDigits(await n('SELECT COUNT(*) AS n FROM users'))}\n🎁 تریال گروه جدید: ${td === '0' ? 'خاموش' : faDigits(td) + ' روز'}`,
    K([B('👥 گروه‌ها', 'o:g:0', 'primary')], [B('🎁 تریال', 'o:tr'), B('🛡 ادمین‌های ربات', 'o:ba')], [B('📣 پیام همگانی به گروه‌ها', 'o:bc')])];
}
export async function ownerGroups(page) {
  const rows = await all('SELECT * FROM groups ORDER BY installed_at DESC LIMIT 8 OFFSET :o', { o: page * 8 }), total = Number((await get('SELECT COUNT(*) AS n FROM groups')).n);
  const st = { ACTIVE: '🟢', INSTALLING: '🟡', EXPIRED: '🔴', SUSPENDED: '⛔', BOT_LEFT: '⚫' };
  const nav = [page > 0 ? B('◀️', `o:g:${page - 1}`) : null, (page + 1) * 8 < total ? B('▶️', `o:g:${page + 1}`) : null].filter(Boolean);
  return [`👥 <b>گروه‌ها</b> (${faDigits(total)})`, K(...rows.map(g => [B(`${st[g.state] || '❔'} ${g.title || g.chat_id}`.slice(0, 40), `o:c:${g.chat_id}`)]), nav, [B('🔙 پنل', 'o:h', 'danger')])];
}
export async function ownerCard(chat) {
  const g = await get('SELECT * FROM groups WHERE chat_id=:c', { c: chat }); if (!g) return ['❌ گروه پیدا نشد.', K([B('🔙', 'o:g:0')])];
  return [`🏷 <b>${esc(g.title)}</b>\n🆔 <code>${g.chat_id}</code>\nوضعیت: ${g.state}\nانقضا: ${g.expires_at ? faDigits(new Date((g.expires_at + 12600) * 1000).toISOString().slice(0, 10)) : (g.state === 'ACTIVE' ? 'نامحدود' : '—')}`,
    K([B('✅ ۳۰ روز', `o:a:${chat}:30`, 'success'), B('✅ ۹۰ روز', `o:a:${chat}:90`, 'success'), B('✅ ۳۶۵ روز', `o:a:${chat}:365`, 'success')], [B('♾ نامحدود', `o:a:${chat}:0`), B('⛔ تعلیق', `o:x:${chat}`, 'danger')], [B('🔙 گروه‌ها', 'o:g:0')])];
}
export async function ownerCb(q) { // o:*
  const p = q.data.split(':'), a = p[1], uid = q.from.id;
  if (!(await isBotAdmin(uid))) return null;
  if (a === 'h') { await kvDel(`st:${uid}`); return ownerHome(); }
  if (a === 'g') return ownerGroups(Number(p[2]) || 0);
  if (a === 'c') return ownerCard(Number(p[2]));
  if (a === 'a') { await subscribe(Number(p[2]), Number(p[3])); return ownerCard(Number(p[2])); }
  if (a === 'x') { await run("UPDATE groups SET state='SUSPENDED' WHERE chat_id=:c", { c: Number(p[2]) }); return ownerCard(Number(p[2])); }
  if (a === 'tr') { const cur = Number(await getS('trial_days', '0')); await putS('trial_days', String(next([0, 3, 7, 14, 30], cur))); return ownerHome(); }
  if (a === 'ba') {
    if (uid !== ownerId()) return null;
    if (p[2] === 'd') await run('DELETE FROM bot_admins WHERE user_id=:u', { u: Number(p[3]) });
    if (p[2] === 'a') { await kvSet(`st:${uid}`, { s: 'ba' }, 900); return ['🛡 آیدی عددی ادمین جدید را بفرستید:', K([B('❌ انصراف', 'o:h', 'danger')])]; }
    const l = await all('SELECT user_id FROM bot_admins');
    return [`🛡 <b>ادمین‌های ربات</b>\nادمین‌های ربات می‌توانند اشتراک گروه‌ها را فعال/تمدید کنند.`, K(...l.map(x => [B(`🗑 ${x.user_id}`, `o:ba:d:${x.user_id}`, 'danger')]), [B('➕ افزودن', 'o:ba:a', 'success')], [B('🔙 پنل', 'o:h', 'danger')])];
  }
  if (a === 'bc') {
    if (p[2] === 'nx') return null;
    await kvSet(`st:${uid}`, { s: 'bc' }, 900); return ['📣 پیامی که برای همهٔ گروه‌های فعال ارسال شود را بفرستید:', K([B('❌ انصراف', 'o:h', 'danger')])];
  }
  return null;
}
export async function broadcastStep(q) { // o:bcgo:<from>:<mid>  یا ادامه با o:bcnx
  const uid = q.from.id;
  let j = await kvGet('bc');
  if (!j) return '📣 ارسال فعالی نیست.';
  const ids = await all("SELECT chat_id FROM groups WHERE state='ACTIVE' AND chat_id<:c ORDER BY chat_id DESC LIMIT 25", { c: j.cursor });
  for (const g of ids) { const r = await tg('copyMessage', { chat_id: g.chat_id, from_chat_id: j.from, message_id: j.mid }); r.ok ? j.ok++ : j.bad++; j.cursor = g.chat_id; }
  if (ids.length < 25) { await kvDel('bc'); return `📣 ارسال همگانی تمام شد.\n✅ موفق: ${j.ok} • ❌ ناموفق: ${j.bad}`; }
  await kvSet('bc', j, 86400); return `📣 در حال ارسال… ✅ ${j.ok} • ❌ ${j.bad}\n(هر دسته ۲۵ گروه است؛ برای ادامه دکمه را بزن)`;
}
