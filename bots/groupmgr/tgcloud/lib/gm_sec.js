// مرکز امنیت: ۱۲ قابلیت با سطح کم/متوسط/زیاد + قفل‌ها (پورت security_service). شمارنده‌ها در kv (پایدار بین درخواست‌ها).
import { all, get, run, now, kvGet, kvSet, tg, gsettings, isManager, reply, esc, mention } from './gm_core.js';
import { warnUser, muteUser, banUser, botIdOf } from './gm_mod.js';

export const FEATURES = [['anti_spam', '🚫 ضد اسپم'], ['anti_flood', '🌊 ضد فلود'], ['anti_link', '🔗 ضد لینک'], ['anti_ad', '📢 ضد تبلیغ'], ['anti_porn', '🔞 ضد پورن'], ['anti_bot', '🤖 ضد ربات'],
  ['anti_raid', '🚨 ضد حمله (Raid)'], ['mention_protection', '🏷 محافظت منشن'], ['join_protection', '🚪 محافظت ورود'], ['media_protection', '🖼 محافظت رسانه'], ['sticker_protection', '😀 محافظت استیکر'], ['forward_protection', '↪️ محافظت فوروارد']];
export const LEVELS = ['low', 'medium', 'high'];
export const LEVEL_FA = { low: '🟢 کم', medium: '🟡 متوسط', high: '🔴 زیاد' };
export const LOCKS = [['link', '🔗 لینک'], ['media', '🖼 عکس و ویدیو'], ['sticker', '😀 استیکر'], ['gif', '🎞 گیف'], ['voice', '🎙 ویس و ویدیو‌مسیج'], ['document', '📎 فایل'], ['forward', '↪️ فوروارد'], ['mention', '🏷 منشن (@)'], ['contact', '👤 مخاطب و موقعیت'], ['poll', '📊 نظرسنجی'], ['bot', '🤖 افزودن ربات']];
export const LINK_MODES = ['all', 'telegram', 'blacklist'];
export const LINK_MODE_FA = { all: 'همهٔ لینک‌ها ممنوع (به‌جز مجاز)', telegram: 'فقط لینک تلگرام مجاز', blacklist: 'فقط لینک‌های فهرست ممنوع' };
const FLOOD = { low: [10, 10], medium: [7, 10], high: [5, 10] }, SPAM_DUP = { low: 5, medium: 4, high: 3 }, MENTION_MAX = { low: 8, medium: 5, high: 3 };
const NEWBIE = { low: 600, medium: 3600, high: 86400 }, RAID = { low: [10, 60], medium: [7, 60], high: [5, 60] }, JOIN_MUTE = { low: 300, medium: 1800, high: 7200 };
const DEF_AD = ['تبلیغات', 'کانال ما', 'جوین شو', 'عضو شو', 'join us', 'جوین بده', 'کسب درآمد', 'فالو کن'], DEF_PORN = ['سکس', 'سوپر', 'کص', 'کیر', 'porn', 'xxx', 'sex', 'فیلم سوپر'];
const LINK_RE = /(?:https?:\/\/|www\.)[^\s]+|(?:[a-z0-9-]+\.)+(?:com|net|org|ir|me|io|co|info|xyz|club|top|site|online|link|app|tv|ly|gl|cc|biz|shop)(?:\/[^\s]*)?/i;
const TG_HOSTS = ['t.me', 'telegram.me', 'telegram.org', 'telegra.ph'];

export async function loadSec(chat_id) {
  const feats = Object.fromEntries(FEATURES.map(([k]) => [k, { enabled: false, level: 'medium' }]));
  for (const r of await all('SELECT feature,enabled,level FROM sec_features WHERE chat_id=:c', { c: chat_id })) if (feats[r.feature]) feats[r.feature] = { enabled: !!r.enabled, level: LEVELS.includes(r.level) ? r.level : 'medium' };
  const cfg = Object.fromEntries((await all('SELECT key,value FROM sec_config WHERE chat_id=:c', { c: chat_id })).map(r => [r.key, r.value]));
  const lists = {}; for (const r of await all('SELECT list_name,value FROM sec_lists WHERE chat_id=:c', { c: chat_id })) (lists[r.list_name] ||= new Set()).add(r.value);
  return { feats, cfg, lists };
}
export const setFeature = (chat_id, feature, enabled, level) => run('INSERT INTO sec_features(k,chat_id,feature,enabled,level) VALUES(:k,:c,:f,:e,:l) ON CONFLICT(k) DO UPDATE SET enabled=:e,level=:l', { k: `${chat_id}:${feature}`, c: chat_id, f: feature, e: enabled ? 1 : 0, l: level });
export const setConfig = (chat_id, key, value) => run('INSERT INTO sec_config(k,chat_id,key,value) VALUES(:k,:c,:key,:v) ON CONFLICT(k) DO UPDATE SET value=:v', { k: `${chat_id}:${key}`, c: chat_id, key, v: value });
export const listAdd = (chat_id, name, value) => run('INSERT OR IGNORE INTO sec_lists(k,chat_id,list_name,value) VALUES(:k,:c,:n,:v)', { k: `${chat_id}:${name}:${value}`, c: chat_id, n: name, v: value });
export const listDel = (chat_id, name, value) => run('DELETE FROM sec_lists WHERE k=:k', { k: `${chat_id}:${name}:${value}` });
export async function locksOf(chat_id) { try { return new Set(JSON.parse((await gsettings(chat_id)).locks || '[]')); } catch { return new Set(); } }

async function counter(key, windowSec, n = 1) { // تعداد رویداد در پنجرهٔ زمانی
  const t = now(), cur = ((await kvGet(key)) || []).filter(x => t - x < windowSec); for (let i = 0; i < n; i++) cur.push(t);
  await kvSet(key, cur, windowSec + 1); return cur.length;
}
const hostsOf = text => { const out = []; for (const m of String(text).matchAll(new RegExp(LINK_RE.source, 'gi'))) { try { out.push(new URL(/^https?:/i.test(m[0]) ? m[0] : 'http://' + m[0]).hostname.replace(/^www\./, '').toLowerCase()); } catch { /* نادیده */ } } return out; };
function contentOf(m) {
  if (m.photo || m.video) return 'media'; if (m.sticker) return 'sticker'; if (m.animation) return 'gif'; if (m.voice || m.video_note) return 'voice'; if (m.document) return 'document';
  if (m.contact || m.location || m.venue) return 'contact'; if (m.poll) return 'poll'; return 'text';
}
async function violate(ctx, reason, level) {
  await tg('deleteMessage', { chat_id: ctx.chat, message_id: ctx.m.message_id });
  const u = ctx.m.from; if (!u) return;
  const bot = await botIdOf();
  if (level === 'medium') await warnUser(ctx.chat, u.id, { by: bot, reason });
  else if (level === 'high') await muteUser(ctx.chat, u.id, { by: bot, reason, duration: 3600 });
  const k = `viol:${ctx.chat}:${u.id}`;
  if (!(await kvGet(k))) { await kvSet(k, 1, 30); await reply(ctx.chat, `🛡 پیام ${mention(u)} حذف شد: ${esc(reason)}`, { autoDelete: 10, thread: ctx.thread }); }
}
/** true ⇐ پیام مصرف شد (حذف/اقدام). */
export async function guards(ctx) {
  const m = ctx.m, u = m.from; if (!u || ctx.anon || u.is_bot) return false;
  const s = ctx.s;
  if (s.admins_exempt && (await isManager(ctx.chat, u.id))) return false;
  const text = String(m.text || m.caption || '').slice(0, 4096), locks = await locksOf(ctx.chat), kind = contentOf(m), sec = await loadSec(ctx.chat), F = sec.feats;
  const ents = m.entities || m.caption_entities || [];
  const hasLink = LINK_RE.test(text) || ents.some(e => e.type === 'url' || e.type === 'text_link');
  const fwd = !!m.forward_origin;
  // قفل‌ها
  if (locks.has('link') && hasLink) return (await violate(ctx, 'ارسال لینک ممنوع است', 'low'), true);
  if (locks.has('media') && kind === 'media') return (await violate(ctx, 'ارسال عکس/ویدیو ممنوع است', 'low'), true);
  if (locks.has('sticker') && kind === 'sticker') return (await violate(ctx, 'ارسال استیکر ممنوع است', 'low'), true);
  if (locks.has('gif') && kind === 'gif') return (await violate(ctx, 'ارسال گیف ممنوع است', 'low'), true);
  if (locks.has('voice') && kind === 'voice') return (await violate(ctx, 'ارسال ویس ممنوع است', 'low'), true);
  if (locks.has('document') && kind === 'document') return (await violate(ctx, 'ارسال فایل ممنوع است', 'low'), true);
  if (locks.has('forward') && fwd) return (await violate(ctx, 'فوروارد ممنوع است', 'low'), true);
  if (locks.has('mention') && ents.some(e => e.type === 'mention' || e.type === 'text_mention')) return (await violate(ctx, 'منشن ممنوع است', 'low'), true);
  if (locks.has('contact') && kind === 'contact') return (await violate(ctx, 'ارسال مخاطب/موقعیت ممنوع است', 'low'), true);
  if (locks.has('poll') && kind === 'poll') return (await violate(ctx, 'ارسال نظرسنجی ممنوع است', 'low'), true);
  // قابلیت‌ها
  const norm = text.toLowerCase(), lv = k => F[k].level;
  if (F.anti_link.enabled && hasLink) {
    const mode = sec.cfg.link_mode || 'all', hosts = hostsOf(text), white = sec.lists.link_whitelist || new Set(), black = sec.lists.link_blacklist || new Set();
    const inList = (set, h) => [...set].some(x => h === x || h.endsWith('.' + x));
    let bad = false;
    if (mode === 'all') bad = hosts.some(h => !inList(white, h)) || (!hosts.length && ents.some(e => e.type === 'text_link'));
    else if (mode === 'telegram') bad = hosts.some(h => !TG_HOSTS.includes(h) && !inList(white, h));
    else bad = hosts.some(h => inList(black, h));
    if (bad) return (await violate(ctx, 'ارسال لینک غیرمجاز', lv('anti_link')), true);
  }
  if (F.anti_ad.enabled && norm) { const kws = [...DEF_AD, ...(sec.lists.ad_keywords || [])]; if (kws.some(k => norm.includes(k.toLowerCase()))) return (await violate(ctx, 'تبلیغات ممنوع است', lv('anti_ad')), true); }
  if (F.anti_porn.enabled && norm) { const kws = [...DEF_PORN, ...(sec.lists.porn_keywords || [])]; if (kws.some(k => norm.includes(k.toLowerCase()))) return (await violate(ctx, 'محتوای نامناسب', lv('anti_porn')), true); }
  if (norm && sec.lists.word_blacklist) { const wl = sec.lists.word_whitelist || new Set(); if ([...sec.lists.word_blacklist].some(w => norm.includes(w.toLowerCase()) && ![...wl].some(x => norm.includes(x.toLowerCase())))) return (await violate(ctx, 'کلمهٔ ممنوع', 'medium'), true); }
  if (F.mention_protection.enabled && ents.filter(e => e.type === 'mention' || e.type === 'text_mention').length > MENTION_MAX[lv('mention_protection')]) return (await violate(ctx, 'منشن بیش از حد', lv('mention_protection')), true);
  if (F.forward_protection.enabled && fwd && !(await isManager(ctx.chat, u.id))) return (await violate(ctx, 'فوروارد مجاز نیست', lv('forward_protection')), true);
  if (F.anti_flood.enabled) { const [n, w] = FLOOD[lv('anti_flood')]; if ((await counter(`fl:${ctx.chat}:${u.id}`, w)) > n) return (await violate(ctx, 'ارسال پیام پشت‌سرهم (فلود)', lv('anti_flood')), true); }
  if (F.anti_spam.enabled && norm.length > 3) {
    const key = `dup:${ctx.chat}:${u.id}`, prev = (await kvGet(key)) || { t: '', n: 0 };
    const n = prev.t === norm ? prev.n + 1 : 1; await kvSet(key, { t: norm, n }, 60);
    if (n >= SPAM_DUP[lv('anti_spam')]) return (await violate(ctx, 'تکرار پیام (اسپم)', lv('anti_spam')), true);
  }
  if ((F.media_protection.enabled && (kind === 'media' || kind === 'document' || kind === 'gif')) || (F.sticker_protection.enabled && kind === 'sticker')) {
    const f = kind === 'sticker' ? 'sticker_protection' : 'media_protection', mem = await get('SELECT joined_at FROM members WHERE k=:k', { k: `${ctx.chat}:${u.id}` });
    if (mem && mem.joined_at && now() - mem.joined_at < NEWBIE[lv(f)]) return (await violate(ctx, 'کاربران تازه‌وارد مجاز به ارسال رسانه نیستند', 'low'), true);
  }
  return false;
}
/** ورود عضو جدید: ضد ربات، ضد ریید، محافظت ورود. true ⇐ کاربر حذف/اخراج شد. */
export async function onJoinSecurity(ctx, user, invitedBy) {
  const sec = await loadSec(ctx.chat), F = sec.feats, bot = await botIdOf();
  if (user.is_bot && F.anti_bot.enabled && !(invitedBy && (await isManager(ctx.chat, invitedBy.id)))) { await banUser(ctx.chat, user.id, { by: bot, reason: 'ضد ربات' }); await tg('unbanChatMember', { chat_id: ctx.chat, user_id: user.id }); return true; }
  const s = await gsettings(ctx.chat);
  if (F.anti_raid.enabled) {
    const [n, w] = RAID[F.anti_raid.level], c = await counter(`raid:${ctx.chat}`, w);
    if (c > n && s.raid_mode_until < now()) { await run('UPDATE gs SET raid_mode_until=:u WHERE chat_id=:c', { u: now() + 1800, c: ctx.chat }); await reply(ctx.chat, '🚨 حملهٔ ورود انبوه تشخیص داده شد؛ تا ۳۰ دقیقه ورود کاربران جدید مسدود است.', { autoDelete: 0 }); }
  }
  if ((await gsettings(ctx.chat)).raid_mode_until > now() && !user.is_bot) { await banUser(ctx.chat, user.id, { by: bot, reason: 'حالت ضد حمله' }); await tg('unbanChatMember', { chat_id: ctx.chat, user_id: user.id }); return true; }
  if (F.join_protection.enabled) await muteUser(ctx.chat, user.id, { by: bot, reason: 'محافظت ورود', duration: JOIN_MUTE[F.join_protection.level] });
  return false;
}
