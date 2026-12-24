// «لینکدونی»: ثبت گروه/کانال کاربر در کانال لینکدونی مالک. فقط با ربات کارخانه (بدون ربات فرزند).
// کاربر ربات کارخانه را ادمین گروهش می‌کند، لینک/آیدی را می‌دهد، ربات عکس و نام و تعداد عضو را می‌خواند و پست می‌گذارد.
// ایموجی پرمیوم: از بستهٔ تم انتخابی (زنانه/مردانه) خوانده می‌شود؛ اگر تلگرام نپذیرد، همان پست با ایموجی معمولی ارسال می‌شود.
import { api } from 'sdk';
import * as W from './wallet/core.js';
import { all, get, run, ret, nowIso } from './wallet/sql.js';
import { appUrl } from './access.js';
import { notice } from './notices.js';
import { g3Credit, g3Balance, g3Debit } from './mini/fun_engine.js';

const OWNER_ID = 7535343420;
export class LdError extends Error {}
export class PublishError extends Error {}
const bad = m => { throw new LdError(m); };

export const DEFAULTS = { 'ld:on': '0', 'ld:chat': '', 'ld:name': 'لینکدونی', 'ld:link': '', 'ld:theme': 'f', 'ld:ton': '0.05', 'ld:stars': '10', 'ld:g3': '0', 'ld:inv': '0', 'ld:pct': '10' };
export const PACKS = { f: 'CuteeeEmoji_by_TgEmodziBot', m: 'psycho_nft' };
export const THEME_FA = { f: 'زنانه 🌸', m: 'مردانه 🖤' };

export async function cfg() {
  const c = {};
  for (const [k, d] of Object.entries(DEFAULTS)) c[k.slice(3)] = String(await W.setting(k, d));
  c.theme = c.theme === 'm' ? 'm' : 'f';
  c.chats = [];
  try { const a = JSON.parse(String(await W.setting('ld:chats', '[]'))); if (Array.isArray(a)) c.chats = a.filter(x => x && x.id); } catch { /* خالی */ }
  c.gate = [];
  try { const g = JSON.parse(String(await W.setting('ld:gate', '[]'))); if (Array.isArray(g)) c.gate = g.filter(x => x && x.id); } catch { /* خالی */ }
  if (!c.chats.length && c.chat) c.chats = [{ id: c.chat, title: '', type: 'channel', link: c.link || '' }];
  return c;
}
export async function saveCfg(patch) {
  const out = {};
  if ('on' in patch) out['ld:on'] = patch.on ? '1' : '0';
  if ('chat' in patch) out['ld:chat'] = String(patch.chat || '').trim().slice(0, 64);
  if ('name' in patch) out['ld:name'] = String(patch.name || '').trim().slice(0, 40) || 'لینکدونی';
  if ('link' in patch) out['ld:link'] = String(patch.link || '').trim().slice(0, 200);
  if ('theme' in patch) out['ld:theme'] = patch.theme === 'm' ? 'm' : 'f';
  for (const k of ['g3', 'inv', 'pct']) if (k in patch) {
    const v = String(patch[k] ?? '').trim().replace(',', '.');
    if (v !== '' && !(Number(v) >= 0)) bad('عدد نامعتبر است.');
    out['ld:' + k] = v === '' ? '0' : String(Math.floor(Number(v)));
  }
  for (const cur of ['ton', 'stars']) if (cur in patch) {
    const v = String(patch[cur] ?? '').trim().replace(',', '.');
    if (v !== '' && !(Number(v) >= 0)) bad('قیمت نامعتبر است.');
    out['ld:' + cur] = v === '' ? '0' : v;
  }
  for (const [k, v] of Object.entries(out)) await W.setSetting(k, v);
  return cfg();
}

export const MAX_TARGETS = 10;
/** جوین اجباری مخصوص لینکدونی (جدا از بقیهٔ سیستم‌ها). */
export async function addGate(ref) {
  const chat = await checkChannel(ref);
  const c = await cfg();
  if (c.gate.some(x => String(x.id) === String(chat.id))) bad('این کانال قبلاً اضافه شده است.');
  if (c.gate.length >= 5) bad('حداکثر ۵ کانال برای جوین اجباری لینکدونی.');
  const link = await targetLink(chat);
  await W.setSetting('ld:gate', JSON.stringify([...c.gate, { id: String(chat.id), title: String(chat.title || '').slice(0, 80), link }]));
  return cfg();
}
export async function removeGate(id) {
  const c = await cfg();
  await W.setSetting('ld:gate', JSON.stringify(c.gate.filter(x => String(x.id) !== String(id))));
  return cfg();
}
/** کانال‌هایی از جوین اجباری که کاربر هنوز عضو نیست. */
export async function gateMissing(uid, c) {
  const out = [];
  for (const g of c.gate || []) {
    try { const m = await api.getChatMember({ chat_id: g.id, user_id: uid }); if (['left', 'kicked'].includes(m.status) || (m.status === 'restricted' && m.is_member === false)) out.push(g); }
    catch { /* ربات دسترسی ندارد؛ مانع نمی‌شویم */ }
  }
  return out;
}
const g3Add = (uid, n) => g3Credit(uid, n);
export async function g3Bal(uid) { return (await g3Balance(uid)).bal; }
const g3Spend = (uid, n) => g3Debit(uid, n);
/** دعوت لینکدونی: ثبت دعوت‌شونده؛ پاداش وقتی کاربر همهٔ کانال‌های جوین اجباری را عضو شد، یک بار پرداخت می‌شود. */
export async function inviteStart(inviter, invitee) {
  if (!inviter || inviter === invitee) return null;
  if (await W.setting(`ldi:${invitee}`, '')) return null;
  await W.setSetting(`ldi:${invitee}`, String(inviter));
  return inviter;
}
export async function inviteCheck(invitee) {
  const c = await cfg();
  const inviter = Number(await W.setting(`ldi:${invitee}`, '') || 0);
  if (!inviter) return { state: 'none' };
  if (await W.setting(`ldp:${invitee}`, '')) return { state: 'paid' };
  const miss = await gateMissing(invitee, c);
  if (miss.length) return { state: 'missing', miss };
  const reward = Number(c.inv) || 0;
  await W.setSetting(`ldp:${invitee}`, '1');
  if (reward > 0) await g3Add(inviter, reward);
  return { state: 'ok', inviter, reward };
}
async function targetLink(chat) {
  if (chat.username) return 'https://t.me/' + chat.username;
  let l = chat.invite_link || '';
  if (!l) { try { l = (await api.createChatInviteLink({ chat_id: chat.id, name: 'Linkdoni' })).invite_link; } catch { /* ربات حق دعوت ندارد */ } }
  return l || '';
}
/** گروه/کانالی را به مقصدهای لینکدونی اضافه می‌کند (تا ۱۰ تا). */
export async function addTarget(ref) {
  const chat = await checkChannel(ref);
  const c = await cfg();
  if (c.chats.some(x => String(x.id) === String(chat.id))) bad('این گروه/کانال قبلاً اضافه شده است.');
  if (c.chats.length >= MAX_TARGETS) bad(`حداکثر ${MAX_TARGETS} مقصد مجاز است.`);
  const list = [...c.chats, { id: String(chat.id), title: String(chat.title || '').slice(0, 120), type: chat.type, theme: c.theme, link: await targetLink(chat) }];
  await W.setSetting('ld:chats', JSON.stringify(list));
  await W.setSetting('ld:chat', String(list[0].id));
  return cfg();
}
export async function setTargetTheme(id, theme) {
  const c = await cfg();
  if (!c.chats.some(x => String(x.id) === String(id))) bad('مقصد پیدا نشد.');
  const list = c.chats.map(x => String(x.id) === String(id) ? { ...x, theme: theme === 'm' ? 'm' : 'f' } : x);
  await W.setSetting('ld:chats', JSON.stringify(list));
  return cfg();
}
export async function removeTarget(id) {
  const c = await cfg();
  const list = c.chats.filter(x => String(x.id) !== String(id));
  await W.setSetting('ld:chats', JSON.stringify(list));
  await W.setSetting('ld:chat', list.length ? String(list[0].id) : '');
  if (!list.length) await W.setSetting('ld:on', '0');
  return cfg();
}

/** کانال لینکدونی را اعتبارسنجی می‌کند (ربات باید آنجا ادمین باشد). */
export async function checkChannel(ref) {
  ref = String(ref || '').trim();
  const m = ref.match(/(?:t|telegram)\.me\/([A-Za-z0-9_]{4,})\/?$/i); if (m) ref = '@' + m[1];
  if (/^\d{5,}$/.test(ref)) ref = '-100' + ref;
  if (!/^@[A-Za-z0-9_]{4,}$/.test(ref) && !/^-\d{5,}$/.test(ref)) bad('یوزرنیم (@channel) یا آیدی عددی کانال را درست بده.');
  let chat; try { chat = await api.getChat({ chat_id: ref }); } catch { bad('کانال پیدا نشد؛ ربات کارخانه باید داخل آن باشد.'); }
  const me = await api.getMe();
  let mem; try { mem = await api.getChatMember({ chat_id: chat.id, user_id: me.id }); } catch { bad('ربات کارخانه به کانال دسترسی ندارد.'); }
  if (mem.status !== 'administrator' && mem.status !== 'creator') bad(`ربات کارخانه (@${me.username}) در کانال لینکدونی ادمین نیست.`);
  return chat;
}

// ---- ایموجی پرمیوم ----
const SLOT = { star: ['🌟', '⭐️', '✨'], name: ['📛', '🏷', '📝', '💬'], member: ['👥', '👤', '🫂'], link: ['🔗', '📎', '🌐'], join: ['🚪', '➡️', '✅'], add: ['➕', '📌'] };
// ایموجی معمولی هر تم (وقتی پرمیوم نباشد یا کاربر پرمیوم نداشته باشد). ایموجی‌های پرمیوم بسته دست‌نخورده می‌مانند.
export const THEME_EMO = {
  f: { star: '💫', name: '🎀', member: '💖', link: '🦋', about: '🌷' },
  m: { star: '💎', name: '🤠', member: '💪', link: '🔥', about: '🗞️' },
  // کانال‌ها: بدون ایموجی پرمیوم، با ایموجی ساده‌ی تم
  fc: { star: '🌺', name: '🍫', member: '💜', link: '🦋', about: '🌷', add: '🍭', join: '🍷' },
  mc: { star: '♟️', name: '🚬', member: '☕️', link: '🗿', about: '🖤', add: '🍾', join: '☕️' },
};
const themeEmo = (theme, slot) => (THEME_EMO[theme] || THEME_EMO.f)[slot] || SLOT[slot][0];
async function emojiMap(theme) {
  const key = 'ld:emo:' + theme;
  const cached = String(await W.setting(key, '')).trim();
  if (cached) { try { return JSON.parse(cached); } catch { /* دوباره می‌خوانیم */ } }
  try {
    const set = await api.getStickerSet({ name: PACKS[theme] });
    const list = (set.stickers || []).filter(s => s.custom_emoji_id).map(s => ({ e: s.emoji || '', id: s.custom_emoji_id }));
    if (list.length) { await W.setSetting(key, JSON.stringify(list.slice(0, 120))); return list.slice(0, 120); }
  } catch { /* بسته در دسترس نیست */ }
  return [];
}
/** تشخیص زنده: بستهٔ ایموجی هر تم خوانده می‌شود یا نه (برای نمایش در مدیریت). */
export async function packDiag() {
  const out = [];
  for (const t of Object.keys(PACKS)) {
    try { const set = await api.getStickerSet({ name: PACKS[t] }); const n = (set.stickers || []).filter(x => x.custom_emoji_id).length; out.push(`${THEME_FA[t] || t}: ${n ? n + ' ایموجی خوانده شد ✓' : 'بسته خالی/بدون ایموجی پرمیوم ✗'}`); }
    catch (e) { out.push(`${THEME_FA[t] || t}: خطا — ${String(e?.description || e?.message || e).slice(0, 100)}`); }
  }
  return out.join(' | ');
}
// جای‌نگهدار ایموجی سفارشی باید دقیقاً یک ایموجی باشد؛ اگر بسته چند ایموجی در فیلد emoji دارد فقط اولی.
const EMO_RE = /^(?:\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3|\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})*(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})*)*)/u;
export function firstEmoji(e) { const m = EMO_RE.exec(String(e || '')); return m ? m[0] : ''; }
function pick(list, slot, i) {
  for (const ch of SLOT[slot]) { const f = list.find(x => x.e === ch || x.e === ch.replace('️', '')); if (f) return f; }
  return list.length ? list[i % list.length] : null;
}
/** قطعه‌ها: رشته یا { slot } ← { text, entities } با offset بر حسب UTF-16. */
export function build(parts, list, theme = 'f') {
  let text = '', entities = [], i = 0;
  for (const p of parts) {
    if (typeof p === 'string') { text += p; continue; }
    if (p.bold !== undefined) { if (p.bold) entities.push({ type: 'bold', offset: text.length, length: p.bold.length }); text += p.bold; continue; }
    const f = pick(list, p.slot, i++), ch = f && f.e ? (firstEmoji(f.e) || themeEmo(theme, p.slot)) : themeEmo(theme, p.slot);
    if (f) entities.push({ type: 'custom_emoji', offset: text.length, length: ch.length, custom_emoji_id: f.id });
    text += ch;
  }
  return { text, entities, plain: parts.map(p => (typeof p === 'string' ? p : p.bold !== undefined ? p.bold : themeEmo(theme, p.slot))).join('') };
}

export function caption(c, info, list, target, theme = 'f') {
  const about = String(info.description || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  const parts = [{ slot: 'star' }, ' ', { bold: (target && target.title) || c.name }, ' ', { slot: 'star' }, '\n\n',
    { slot: 'name' }, ' 𝗡𝗔𝗠𝗘  ► ', info.title, '\n\n',
    { slot: 'member' }, ' 𝗠𝗘𝗠𝗕𝗘𝗥  ► ', String(info.members), '\n\n',
    { slot: 'link' }, ' 𝗟𝗜𝗡𝗞  ► ', info.link];
  if (about) parts.push('\n\n', themeEmo(theme, 'about') + ' 𝗔𝗕𝗢𝗨𝗧  ► ', about);
  const dl = (target && target.link) || c.link; if (dl) parts.push('\n\n', dl);
  return build(parts, list, theme);
}

async function motherLink() { const me = await api.getMe(); return `https://t.me/${me.username}?start=ld`; }

/** اطلاعات گروه/کانال کاربر را می‌خواند و اعتبارسنجی می‌کند. */
export async function readTarget(refRaw, uid = 0) {
  let ref = String(refRaw || '').trim();
  if (/(?:t|telegram)\.me\/(?:\+|joinchat)/i.test(ref)) bad('لینک خصوصی را تلگرام به ربات نمی‌دهد. ربات کارخانه را با دکمهٔ «افزودن به گروه/کانال» ادمین کن؛ گروهت خودکار در فهرست «گروه‌ها و کانال‌های تو» می‌آید و همان را انتخاب کن.');
  const m = ref.match(/(?:https?:\/\/)?(?:t|telegram)\.me\/([A-Za-z0-9_]{4,})\/?$/i); if (m) ref = '@' + m[1];
  if (/^\d{5,}$/.test(ref)) ref = '-100' + ref;
  if (!/^@[A-Za-z0-9_]{4,}$/.test(ref) && !/^-\d{5,}$/.test(ref)) bad('یوزرنیم (@group)، لینک t.me/… یا آیدی عددی را درست وارد کن.');
  let chat; try { chat = await api.getChat({ chat_id: ref }); } catch { bad('پیدا نشد؛ ربات کارخانه باید داخل گروه یا کانال باشد و آیدی درست باشد.'); }
  if (!['group', 'supergroup', 'channel'].includes(chat.type)) bad('این آیدی گروه یا کانال نیست.');
  const me = await api.getMe();
  let mem; try { mem = await api.getChatMember({ chat_id: chat.id, user_id: me.id }); } catch { bad('ربات کارخانه به آن دسترسی ندارد.'); }
  if (mem.status !== 'administrator' && mem.status !== 'creator') bad(`اول ربات کارخانه (@${me.username}) را در همان گروه/کانال ادمین کن، بعد دوباره ثبت کن.`);
  if (uid && uid !== OWNER_ID) {
    let um; try { um = await api.getChatMember({ chat_id: chat.id, user_id: uid }); } catch { bad('نتوانستم ادمین‌بودن تو را در آن گروه/کانال بررسی کنم.'); }
    if (um.status !== 'administrator' && um.status !== 'creator') bad('فقط مالک یا ادمین خود گروه/کانال می‌تواند آن را ثبت کند.');
  }
  let members = 0; try { members = await api.getChatMemberCount({ chat_id: chat.id }); } catch { /* نامشخص */ }
  let link = chat.username ? `https://t.me/${chat.username}` : chat.invite_link || '';
  if (!link) { try { link = (await api.createChatInviteLink({ chat_id: chat.id, name: 'Linkdoni' })).invite_link; } catch { bad('ربات برای ساخت لینک دعوت دسترسی ندارد؛ دسترسی «دعوت کاربر با لینک» را به ربات بده یا گروه را عمومی کن.'); } }
  return { id: chat.id, type: chat.type, title: chat.title || String(chat.id), description: chat.description || '', members, link, photo: chat.photo?.big_file_id || '' };
}

/** پست را در کانال لینکدونی می‌گذارد؛ شناسهٔ پیام را برمی‌گرداند. */
async function publishOne(c, info, target) {
  const theme = target.theme === 'm' ? 'm' : target.theme === 'f' ? 'f' : c.theme;
  if (!target.title || !target.link) { try { const ch = await api.getChat({ chat_id: target.id }); target = { ...target, title: target.title || ch.title || '', type: ch.type, link: target.link || await targetLink(ch) }; } catch { /* با نام پیش‌فرض */ } }
  const isCh = target.type === 'channel'; // کانال: ایموجی ساده؛ گروه: پرمیوم از طریق ربات
  const list = isCh ? [] : await emojiMap(theme);
  const cap = caption(c, info, list, target, isCh ? theme + 'c' : theme);
  const mk = (styled) => ({ inline_keyboard: [[{ text: info.type === 'channel' ? 'ورود به کانال' : 'ورود به گروه', url: info.link, ...(styled ? { style: 'success' } : {}) }], [{ text: 'ثبت لینک', url: mkLink, ...(styled ? { style: 'primary' } : {}) }]] });
  const mkLink = await motherLink();
  let kb = mk(true);
  const chat_id = target.id;
  const photoMsg = async (text, entities) => api.sendPhoto({ chat_id, photo: info.photo, caption: text, ...(entities.length ? { caption_entities: entities } : {}), reply_markup: kb });
  // عکس گروه از «پیش‌نمایش لینک» می‌آید (برای گروه‌های خصوصی و عمومی کار می‌کند)؛ نیاز به آپلود فایل ندارد.
  const textMsg = async (text, entities, preview = true) => api.sendMessage({ chat_id, text, ...(entities.length ? { entities } : {}), reply_markup: kb,
    link_preview_options: preview ? { url: info.link, prefer_large_media: true, show_above_text: true } : { is_disabled: true } });
  const tries = [];
  if (cap.entities.length) tries.push(['premium', () => textMsg(cap.text, cap.entities)]);
  tries.push(['plain', () => textMsg(cap.plain, [])]);
  if (info.photo) tries.push(['photo', () => photoMsg(cap.plain, [])]);
  tries.push(['text', () => textMsg(cap.plain, [], false)]);
  tries.push(['plain-buttons', () => { kb = mk(false); return textMsg(cap.plain, [], false); }]);
  let msg, last; const errs = [];
  for (const [name, t] of tries) { try { msg = await t(); break; } catch (e) { last = e; errs.push(`${name}: ${String(e?.message || e).slice(0, 140)}`); } }
  const dropped = msg && cap.entities.length && !(msg.entities || []).some(x => x.type === 'custom_emoji');
  if (dropped) errs.push('premium: تلگرام پیام را فرستاد ولی ایموجی پرمیوم را حذف کرد (entities برنگشت)');
  try { await W.setSetting('ld:lasterr', (target.title ? '[' + target.title + '] ' : '') + errs.join(' | ').slice(0, 380)); } catch { /* اختیاری */ }
  if (errs.length) await notice(msg ? 'warn' : 'error', 'لینکدونی' + (target.title ? ' ← ' + target.title : ''), errs.join(' | '));
  if (!msg) throw new PublishError(String(last?.message || last || 'unknown'));
  return msg.message_id;
}

/** پست را در همهٔ مقصدهای لینکدونی (تا ۱۰) می‌گذارد؛ اگر دست‌کم یکی موفق شد، شناسهٔ اولین پیام را برمی‌گرداند. */
export async function publish(c, info) {
  const targets = c.chats && c.chats.length ? c.chats : [{ id: c.chat, title: '', link: c.link }];
  let first = 0, last, ok = 0;
  for (const t of targets) {
    try { const id = await publishOne(c, info, t); ok++; if (!first) first = id; }
    catch (e) { last = e; }
  }
  if (!first) throw last || new PublishError('unknown');
  return { id: first, ok, total: targets.length };
}

export async function mine(uid) { return all('SELECT chat_id,title,members,link,created_at FROM ld_posts WHERE user_id=:u ORDER BY id DESC LIMIT 30', { u: uid }); }

/** ثبت کامل: اعتبارسنجی ← پرداخت ← پست؛ در شکست پرداخت برمی‌گردد. */
export async function register(uid, ref, cur) {
  const c = await cfg();
  if (c.on !== '1' || !c.chat) bad('لینکدونی فعلاً فعال نیست.');
  const isG3 = cur === 'g3';
  if (!isG3 && !W.CURS.includes(cur)) bad('ارز نامعتبر است.');
  const price = isG3 ? (Number(c.g3) || 0) : ((await W.toUnits(cur, c[cur] || '0')) || 0);
  if (isG3 && !(price > 0)) bad('پرداخت با 3G فعال نیست.');
  const info = await readTarget(ref, uid);
  let used = null;
  if (isG3) { if (!(await g3Spend(uid, price))) bad(`موجودی 3G کافی نیست؛ ${price} لازم است.`); used = true; }
  else if (price > 0) { used = await W.spend(uid, cur, price, `لینکدونی: ${info.title}`, `ld:${info.id}`); if (!used) bad(`موجودی کافی نیست؛ ${W.human(cur, price)} لازم است.`); }
  try {
    const pub = await publish(c, info), msgId = pub.id;
    await run('INSERT INTO ld_posts(chat_id,user_id,title,members,link,msg_id,created_at) VALUES(:c,:u,:t,:m,:l,:id,:at)', { c: info.id, u: uid, t: info.title.slice(0, 120), m: info.members, l: info.link, id: msgId, at: nowIso() });
    // سهم دعوت‌کننده (پیش‌فرض ۱۰٪) از پرداخت تونی/استارزی؛ پرداخت با 3G سهم ندارد.
    if (!isG3 && price > 0) {
      try {
        const inviter = Number(await W.setting(`ldi:${uid}`, '') || 0), pc = Math.min(50, Number(await W.setting('ld:pct', '10')) || 0);
        const share = Math.floor(price * pc / 100);
        if (inviter && inviter !== uid && share > 0) {
          await W.adminAdjust(inviter, cur, share, 0);
          try { await api.sendMessage({ chat_id: inviter, text: `💰 سهم ${pc}٪ دعوت لینکدونی: ${W.human(cur, share)} به کیف پولت اضافه شد.` }); } catch { /* بسته */ }
        }
      } catch (e) { console.error('ld commission', e?.message || e); }
    }
    return { chat_id: info.id, title: info.title, members: info.members, paid: price, posted: pub.ok, total: pub.total };
  } catch (e) {
    if (used) { try { if (isG3) await g3Add(uid, price); else await W.refund(uid, cur, used); } catch { /* مالک دستی */ } }
    if (e instanceof LdError) throw e;
    if (e instanceof PublishError) { bad(`ارسال پست در لینکدونی ناموفق بود: ${e.message.slice(0, 160)} — هزینه برگشت.`); }
    throw e;
  }
}

/** ربات کارخانه به گروه/کانالی اضافه یا از آن حذف شد (my_chat_member): برای فهرست «گروه‌های تو». */
export async function noteChat(u) {
  const chat = u?.chat, nm = u?.new_chat_member; if (!chat || !nm || !u.from) return;
  if (!['group', 'supergroup', 'channel'].includes(chat.type)) return;
  const admin = nm.status === 'administrator' || nm.status === 'creator';
  await run('INSERT INTO ld_known(chat_id,title,type,username,added_by,admin,updated_at) VALUES(:c,:t,:ty,:un,:by,:a,:at) ON CONFLICT(chat_id) DO UPDATE SET title=:t,type=:ty,username=:un,admin=:a,updated_at=:at' + (admin ? ',added_by=:by' : ''),
    { c: chat.id, t: String(chat.title || '').slice(0, 120), ty: chat.type, un: chat.username || '', by: u.from.id, a: admin ? 1 : 0, at: nowIso() });
}
/** چت دیده‌شده (پیام گروه، پست کانال، فوروارد پست کانال در پیوی) برای فهرست؛ ادمین‌بودن موقع نمایش بررسی می‌شود. */
export async function noteSeen(chat, by = 0) {
  if (!chat || !['group', 'supergroup', 'channel'].includes(chat.type)) return;
  await run('INSERT INTO ld_known(chat_id,title,type,username,added_by,admin,updated_at) VALUES(:c,:t,:ty,:un,:by,0,:at) ON CONFLICT(chat_id) DO UPDATE SET title=:t,type=:ty,username=:un,updated_at=:at' + (by ? ',added_by=CASE WHEN added_by=0 THEN :by ELSE added_by END' : ''),
    { c: chat.id, t: String(chat.title || '').slice(0, 120), ty: chat.type, un: chat.username || '', by: by || 0, at: nowIso() });
}
export async function knownOf(uid) {
  const rows = await all('SELECT chat_id,title,type FROM ld_known ORDER BY updated_at DESC LIMIT 30', {});
  let botId = 0; try { botId = (await api.getMe()).id; } catch { /* ادامه */ }
  const ok = async (r) => {
    try {
      const m = await api.getChatMember({ chat_id: r.chat_id, user_id: uid });
      if (m.status !== 'administrator' && m.status !== 'creator') return null;
      if (botId) { const b = await api.getChatMember({ chat_id: r.chat_id, user_id: botId }); if (b.status !== 'administrator' && b.status !== 'creator') return null; }
      return r;
    } catch { return null; }
  };
  return (await Promise.all(rows.map(ok))).filter(Boolean).slice(0, 20);
}

/** آزمایش زنده: چند روش ارسال ایموجی پرمیوم به پیوی مالک و کانال لینکدونی؛ نتیجه برای تشخیص علت. */
export async function emojiTest(ownerId) {
  const c = await cfg(); const list = await emojiMap(c.theme); const f = list[0];
  if (!f) return 'بستهٔ ایموجی خالی است.';
  const ph = firstEmoji(f.e) || '🌟';
  const out = [`placeholder=${JSON.stringify(f.e)}→${JSON.stringify(ph)} id=${f.id}`];
  const targets = [['PV', ownerId]]; if (c.chat) targets.push(['کانال', c.chat]);
  for (const [tn, chat_id] of targets) {
    const variants = [
      ['entities', { text: ph + ' تست', entities: [{ type: 'custom_emoji', offset: 0, length: ph.length, custom_emoji_id: f.id }] }],
      ['html', { text: `<tg-emoji emoji-id="${f.id}">${ph}</tg-emoji> تست`, parse_mode: 'HTML' }],
      ['entities+preview', { text: ph + ' تست https://t.me/telegram', entities: [{ type: 'custom_emoji', offset: 0, length: ph.length, custom_emoji_id: f.id }], link_preview_options: { url: 'https://t.me/telegram', prefer_large_media: true, show_above_text: true } }]
    ];
    for (const [vn, body] of variants) {
      try { const m = await api.sendMessage({ chat_id, ...body }); const ok = (m.entities || []).some(x => x.type === 'custom_emoji'); out.push(`${tn}/${vn}: ${ok ? '✓ پرمیوم' : '✗ حذف شد'}`); }
      catch (e) { out.push(`${tn}/${vn}: خطا ${String(e?.description || e?.message || e).slice(0, 90)}`); }
    }
  }
  const t = out.join(' | '); await notice('info', 'تست ایموجی', t); return t;
}

/* ───────── ثبت لینک از داخل ربات (PM) — بدون نیاز به مینی‌اپ؛ در حالت خصوصی ربات مادر هم کار می‌کند ───────── */
const hesc = s => String(s ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const ldB = (text, data, style) => ({ text, callback_data: data, ...(style ? { style } : {}) });
const ldSet = (u, o) => W.setSetting(`ldst:${u}`, o ? JSON.stringify({ ...o, exp: Math.floor(Date.now() / 1000) + 1800 }) : '');
async function ldGetState(u) { try { const v = JSON.parse(await W.setting(`ldst:${u}`, '') || 'null'); return v && v.exp >= Math.floor(Date.now() / 1000) ? v : null; } catch { return null; } }
/** «پست در چند جا می‌رود» — کاربر باید بداند پولش فقط برای یک کانال نیست. */
export function whereText(c) {
  const n = (c.chats || []).length;
  return n > 1 ? `پستت همزمان در <b>${n} گروه/کانال ${hesc(c.name)}</b> گذاشته می‌شود (هزینه یکی است، نمایش در همهٔ آن‌ها).` : `پستت در ${hesc(c.name)} گذاشته می‌شود.`;
}
/** فهرست کانال‌های لینکدونی در یک نقل‌قول کوچک (۱ تا ۱۰)؛ بیش از ۳ مورد جمع‌شونده است. */
export function whereList(c) {
  const t = (c.chats || []).slice(0, MAX_TARGETS); if (!t.length) return '';
  const un = x => { const m = /t\.me\/([A-Za-z0-9_]{4,})\/?$/.exec(x.link || ''); return m ? '@' + m[1] : /^@/.test(String(x.id)) ? String(x.id) : ''; };
  const lines = t.map((x, i) => `${i + 1}. ${un(x) ? hesc(un(x)) : (x.link ? `<a href="${hesc(x.link)}">${hesc(x.title || 'کانال')}</a>` : hesc(x.title || x.id))}`);
  return `<blockquote${t.length > 3 ? ' expandable' : ''}>${lines.join('\n')}</blockquote>`;
}
const hum = (cur, u) => (cur === 'g3' ? `${u} 3G` : W.human(cur, u));
const ldSend = (chat, text, rows) => api.sendMessage({ chat_id: chat, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, reply_markup: { inline_keyboard: rows || [] } });
async function ldPrices(c) {
  const out = [];
  for (const cur of W.CURS) { const u = (await W.toUnits(cur, c[cur] || '0')) || 0; if (u > 0) out.push([cur, u]); }
  if (Number(c.g3) > 0) out.push(['g3', Number(c.g3)]);
  return out;
}
export async function ldMenu(uid, chat) {
  const c = await cfg();
  if (c.on !== '1' || !(c.chats || []).length) return void await ldSend(chat, '🔗 لینکدونی فعلاً فعال نیست.', [[ldB('🏠 منو', 'home')]]);
  const known = await knownOf(uid).catch(() => []);
  await ldSet(uid, { step: 'menu', cands: known.map(k => String(k.chat_id)) });
  const pr = await ldPrices(c);
  const rows = known.slice(0, 8).map((k, i) => [ldB(`${k.type === 'channel' ? '📢' : '👥'} ${String(k.title || k.chat_id).slice(0, 40)}`, `ld:p:${i}`)]);
  rows.push([ldB('✍️ ارسال لینک یا آیدی', 'ld:t', 'primary')], [ldB('🎁 لینک دعوت من (3G)', 'ld:inv')], [ldB('📜 ثبت‌های من', 'ld:mine')], [ldB('🏠 منو', 'home')]);
  const bot = (await api.getMe().catch(() => ({}))).username || '';
  await ldSend(chat, `🔗 <b>ثبت در ${hesc(c.name)}</b>\n\nگروه یا کانالت را آگهی کن تا بقیه ببینند.\n${whereText(c)}\n${whereList(c)}\n${pr.length ? 'هزینه: ' + pr.map(([cur, u]) => hum(cur, u)).join(' یا ') : 'ثبت رایگان است.'}\n\n` +
    (known.length ? 'یکی از چت‌هایی که ربات را در آن‌ها ادمین کرده‌ای را بزن، یا لینک/آیدی را بفرست.' : `اول ${bot ? '@' + bot : 'ربات'} را در گروه/کانالت ادمین کن، بعد لینک (t.me/…) یا @آیدی را بفرست.`), rows);
}
async function ldPreview(uid, chat, ref) {
  const c = await cfg();
  let info; try { info = await readTarget(ref, uid); } catch (e) { if (e instanceof LdError) return void await ldSend(chat, '❗️ ' + hesc(e.message), [[ldB('⬅️ برگشت', 'ld:menu')]]); throw e; }
  const pr = await ldPrices(c);
  const un = /t\.me\/([A-Za-z0-9_]{4,})\/?$/.exec(info.link || '');
  await ldSet(uid, { step: 'confirm', ref: un ? '@' + un[1] : String(info.id) });
  const rows = (pr.length ? pr : [['ton', 0]]).map(([cur, u]) => [ldB(u ? `${cur === 'ton' ? '💎' : cur === 'g3' ? '🪙' : '⭐'} ثبت با ${hum(cur, u)}` : '✅ ثبت رایگان', `ld:b:${cur}`, 'success')]);
  rows.push([ldB('❌ لغو', 'ld:menu')]);
  await ldSend(chat, `🔗 <b>${hesc(info.title)}</b>\n${info.type === 'channel' ? '📢 کانال' : '👥 گروه'} · ${info.members} عضو\n\nثبت شود؟\n${whereText(c)}`, rows);
}
async function doRegister(uid, chat, ref, cur) {
  const c = await cfg(), price = cur === 'g3' ? 0 : (await W.toUnits(cur, c[cur] || '0')) || 0;
  // استارز کم است ← مستقیم فاکتور استارز (پرداخت از خود اکانت تلگرام)؛ بعد از پرداخت، ثبت خودکار ادامه می‌یابد.
  if (cur === 'stars' && price > 0) {
    const have = (await W.balance?.(uid, 'stars')) ?? (await W.user(uid))?.stars ?? 0;
    if (have < price) {
      const need = price - have;
      await ldSet(uid, { step: 'pay', ref, cur });
      try {
        await api.sendInvoice({ chat_id: chat, title: 'شارژ سریع برای لینکدونی ⭐', description: `${need} ⭐ کم داری؛ با زدن «پرداخت» همین الان از اکانت تلگرامت کم می‌شود و پستت خودکار منتشر می‌شود.`, payload: `dep:${uid}:${need}`, currency: 'XTR', prices: [{ label: 'شارژ', amount: need }], provider_token: '' });
        await ldSend(chat, `😅 موجودی ⭐ کیف پولت کم بود (${have} از ${price}).\nنگران نباش! فاکتور بالا فقط <b>${need} ⭐</b> است؛ بزن «پرداخت»، تلگرام از اکانتت کم می‌کند و پستت خودش در لینکدونی می‌پرد 🚀`, [[ldB('❌ لغو', 'ld:menu')]]);
      } catch (e) { await ldSet(uid, null); await ldSend(chat, '❗️ ساخت فاکتور استارز ممکن نشد؛ از کیف پول شارژ کن و دوباره بزن.', [[ldB('⬅️ برگشت', 'ld:menu')]]); }
      return;
    }
  }
  await ldSet(uid, null);
  try {
    const r = await register(uid, ref, cur);
    try { await run("INSERT INTO shop_orders(user_id,bot_id,product_id,title,cur,amount,field,status,result,trace,created_at,done_at) VALUES(:u,0,0,:t,:c,:a,:f,'delivered','پست در لینکدونی منتشر شد','[]',:at,:at)", { u: uid, t: 'لینکدونی: ' + r.title, c: cur, a: r.paid, f: String(r.chat_id), at: nowIso() }); } catch { /* فقط تاریخچه */ }
    try { await api.sendMessage({ chat_id: OWNER_ID, parse_mode: 'HTML', text: `🔗 ثبت جدید در لینکدونی: <b>${hesc(r.title)}</b> (${r.members} عضو) توسط <code>${uid}</code> — ${r.posted}/${r.total} مقصد` }); } catch { /* اختیاری */ }
    await ldSend(chat, `✅ <b>${hesc(r.title)}</b> ثبت شد${r.total > 1 ? ` و در <b>${r.posted} از ${r.total}</b> گروه/کانال لینکدونی منتشر شد` : ''}.${r.paid ? '\n' + hum(cur, r.paid) + ' از کیف پولت کم شد.' : ''}`, [[ldB('🔗 ثبت یکی دیگر', 'ld:menu')], [ldB('🏠 منو', 'home')]]);
  } catch (e) { await ldSend(chat, '❗️ ' + hesc(e instanceof LdError ? e.message : 'ثبت انجام نشد؛ کمی بعد دوباره تلاش کن.'), [[ldB('⬅️ برگشت', 'ld:menu')]]); if (!(e instanceof LdError)) console.error('ld pm', e?.message || e); }
}
/** بعد از شارژ موفق استارز: اگر کاربر وسط ثبت لینکدونی بود، ثبت ادامه پیدا می‌کند. */
export async function ldAfterDeposit(uid, chat) {
  const st = await ldGetState(uid); if (!st || st.step !== 'pay') return false;
  await doRegister(uid, chat, st.ref, st.cur === 'stars' ? 'stars' : 'ton'); return true;
}
/** مرحلهٔ دعوت‌شده: جوین اجباری لینکدونی ← پاداش دعوت‌کننده ← منوی لینکدونی. */
async function ldInviteStep(uid, chat) {
  const r = await inviteCheck(uid);
  if (r.state === 'missing') {
    const rows = r.miss.map(g => [{ text: '📢 ' + String(g.title || 'کانال').slice(0, 40), url: g.link || `https://t.me/${String(g.id).replace(/^@/, '')}` }]);
    rows.push([ldB('✅ عضو شدم', 'ld:chk', 'success')]);
    return void await ldSend(chat, '🔗 برای ورود به لینکدونی اول در کانال‌های زیر عضو شو، بعد «عضو شدم» را بزن.', rows);
  }
  if (r.state === 'ok') { try { await api.sendMessage({ chat_id: r.inviter, text: `🎁 یک نفر با لینک تو وارد لینکدونی شد${r.reward ? ` و ${r.reward} 3G گرفتی` : ''}.` }); } catch { /* بسته */ } }
  await ldMenu(uid, chat);
}
export async function ldCallback(q) {
  const uid = q.from.id, chat = q.message?.chat?.id || uid, d = String(q.data || '').split(':'), act = d[1] || 'menu';
  await api.answerCallbackQuery({ callback_query_id: q.id }).catch(() => {});
  if (act === 'menu') { await ldMenu(uid, chat); return true; }
  if (act === 't') { await ldSet(uid, { step: 'wait' }); await ldSend(chat, '✍️ لینک (t.me/…)، @آیدی یا آیدی عددی گروه/کانال را بفرست.\nربات باید در آن ادمین باشد.', [[ldB('⬅️ برگشت', 'ld:menu')]]); return true; }
  if (act === 'p') { const st = await ldGetState(uid), ref = st?.cands?.[Number(d[2])]; if (!ref) return await ldMenu(uid, chat), true; await ldPreview(uid, chat, ref); return true; }
  if (act === 'inv') {
    const c = await cfg(), bot = (await api.getMe().catch(() => ({}))).username || '', bal = await g3Bal(uid);
    await ldSend(chat, `🎁 <b>لینک دعوت لینکدونی</b>\n\nهر کسی با این لینک بیاید${(c.gate || []).length ? ' و در کانال‌های زیر عضو شود' : ''}${Number(c.inv) > 0 ? `، <b>${c.inv} 3G</b> می‌گیری` : ' (پاداش 3G هنوز تنظیم نشده)'}.\n3G را برای ثبت لینک خرج می‌کنی${Number(c.g3) > 0 ? ` (هر ثبت ${c.g3} 3G)` : ''}.\n\n<code>https://t.me/${bot}?start=ldr${uid}</code>\n\nموجودی 3G تو: <b>${bal}</b>`, [[ldB('⬅️ برگشت', 'ld:menu')]]); return true;
  }
  if (act === 'chk') { await ldInviteStep(uid, chat); return true; }
  if (act === 'mine') {
    const rows = await mine(uid);
    await ldSend(chat, rows.length ? '📜 <b>ثبت‌های تو</b>\n\n' + rows.map(r => `• ${hesc(r.title)} — ${r.members} عضو`).join('\n') : 'هنوز چیزی ثبت نکرده‌ای.', [[ldB('⬅️ برگشت', 'ld:menu')]]); return true;
  }
  if (act === 'b') {
    const st = await ldGetState(uid), cur = d[2] === 'stars' ? 'stars' : d[2] === 'g3' ? 'g3' : 'ton';
    if (!st || st.step !== 'confirm') { await ldMenu(uid, chat); return true; }
    await doRegister(uid, chat, st.ref, cur); return true;
  }
  return false;
}
/** /start ld و پیام متنی وقتی کاربر منتظر لینک است. true = مصرف شد. */
export async function ldMessage(message) {
  const from = message.from, chat = message.chat?.id;
  if (!from || message.chat?.type !== 'private') return false;
  const text = String(message.text || '').trim(), parts = text.split(/\s+/);
  if (parts[0].split('@')[0] === '/start' && /^ldr\d+$/.test(parts[1] || '')) {
    await W.ensureUser(from.id); await inviteStart(Number(parts[1].slice(3)), from.id).catch(() => {}); await ldInviteStep(from.id, chat); return true;
  }
  if (parts[0].split('@')[0] === '/start' && parts[1] === 'ld') { await W.ensureUser(from.id); await ldMenu(from.id, chat); return true; }
  if (!text || text.startsWith('/')) return false;
  if (/^\d{6,}:[\w-]{25,}$/.test(text)) return false; // توکن ربات برای ساخت ربات است
  const st = await ldGetState(from.id); if (!st || st.step !== 'wait') return false;
  await ldPreview(from.id, chat, text); return true;
}
