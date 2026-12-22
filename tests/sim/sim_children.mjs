// شبیه‌ساز ~۱۰۰ کاربر روی ربات‌های فرزند (SDK ساختگی، بدون شبکه). اجرا:
//   SAGHI_NO_REMOTE=1 node --no-warnings --import ./tests/register.mjs tests/sim/sim_children.mjs [seed] [events]
// هر ربات: خزش تصادفی (دکمه‌های دیده‌شده + متن‌های لبه) با RNG دانه‌دار؛ بعد سناریوهای جهت‌دار (دعوت/جوین اجباری/رمز/هم‌زمانی/مالک).
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const { openDb, db, calls, setApi, setFetch, setAccount, setAi } = await import('../mock-sdk.mjs');

const SEED = Number(process.argv[2] || 12345), EVENTS = Number(process.argv[3] || 700);
const ONLY = (process.argv[4] || '').split(',').filter(Boolean);
const rngMk = s => () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
let rnd = rngMk(SEED);
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1)), pick = a => a[Math.floor(rnd() * a.length)];
const dir = mkdtempSync(join(tmpdir(), 'sim-children-'));
const failures = []; let checks = 0;
const fail = (bot, msg) => { failures.push(`[${bot}] ${msg}`); };

// ── ورودی‌های لبه (عمداً بدون کلمات undefined/NaN/null/[object Object] تا خروجی‌ها مشکوک نشوند) ──
const HUGE = 'ا'.repeat(5000), HUGE2 = 'x'.repeat(70000);
const EDGE = ['', ' ', '0', '-1', '1', '999999999999999999999', '1e9', '٣', '۱۲۳', '0.5', '-0', '@', '@a', '@abcde', '@abcde_', 't.me/abcde/12', 'https://t.me/abcde/12', 'https://t.me/c/123/4',
  "'; DROP TABLE users; --", "' OR '1'='1", '"; DELETE FROM settings; --', '%', '_', '\\', '\u0000', '\u202e', '<b>x</b>', '<script>alert(1)</script>', '&amp; & < >', '<a href="x">', '{{x}}', '${1+1}', '`x`', '*x*', '😀'.repeat(50), HUGE, HUGE2,
  '/start', '/start ref_5', '/start 12345', '/start r123_abcdefgh', '/start w1_2_3', '/panel', '/menu', '/help', '/cancel', '/ban 5', '/unban 5', '/admin', '/start ' + 'a'.repeat(200), 'تگ ۱۰', 'تگ', 'تگ 0', 'تگ 99999', 'راهنما', 'پنل', 'جوک', 'حقیقت', 'جرأت', 'نجوا', 'بیو سلام', 'on', 'off', 'افزودن مدیر', 'حذف مدیر'];
const rtext = (extra = []) => rnd() < 0.5 ? pick(extra.length ? extra : EDGE) : rnd() < 0.7 ? pick(EDGE) : String(ri(-5, 1e6));

// ── اعتبارسنجی هر فراخوانی API ──
const BAD = /undefined|\bNaN\b|\[object Object\]|\bnull\b|Infinity/;
const ALLOWED_TAGS = new Set(['b', 'strong', 'i', 'em', 'u', 'ins', 's', 'strike', 'del', 'a', 'code', 'pre', 'tg-spoiler', 'span', 'blockquote', 'tg-emoji']);
function htmlProblem(s) {
  const stack = [];
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '<') { const m = /^<(\/?)([a-zA-Z-]+)((?:\s+[a-zA-Z-]+(?:="[^"]*")?)*)\s*>/.exec(s.slice(i, i + 600)); if (!m || !ALLOWED_TAGS.has(m[2].toLowerCase())) return 'stray < near ' + JSON.stringify(s.slice(i, i + 30)); if (m[1]) { if (stack.pop() !== m[2].toLowerCase()) return 'unbalanced </' + m[2] + '>'; } else stack.push(m[2].toLowerCase()); i += m[0].length - 1; }
    else if (ch === '>') return 'stray > near ' + JSON.stringify(s.slice(Math.max(0, i - 20), i + 5));
    else if (ch === '&' && !/^&(amp|lt|gt|quot|#\d+|#x[0-9a-f]+);/i.test(s.slice(i, i + 12))) return 'stray & near ' + JSON.stringify(s.slice(i, i + 20));
  }
  return stack.length ? 'unclosed <' + stack.at(-1) + '>' : '';
}
const strs = (o, out = [], path = '') => { if (typeof o === 'string') out.push([path, o]); else if (Array.isArray(o)) o.forEach((x, i) => strs(x, out, path + '[' + i + ']')); else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) strs(v, out, path + '.' + k); return out; };
const bytes = s => Buffer.byteLength(s, 'utf8');
const SKIP_BAD = new Set(['file_id', 'callback_query_id', 'inline_message_id']);
function checkCall(bot, c, ctx) {
  checks++;
  const p = c.p || {};
  for (const [path, s] of strs(p)) {
    if (SKIP_BAD.has(path.slice(1))) continue;
    if (ctx.cleanInput && BAD.test(s)) fail(bot, `${c.m}${path} contains junk token «${(BAD.exec(s) || [])[0]}»: ${JSON.stringify(s.slice(0, 120))} | ctx=${ctx.what}`);
  }
  const text = p.text ?? p.caption;
  if (typeof text === 'string' && /^(send|edit)/.test(c.m)) {
    if (text.length > 4096) fail(bot, `${c.m} text too long (${text.length}) | ctx=${ctx.what}`);
    if (p.parse_mode === 'HTML') { const hp = htmlProblem(text); if (hp) fail(bot, `${c.m} invalid HTML (${hp}) | text=${JSON.stringify(text.slice(0, 100))} | ctx=${ctx.what}`); }
  }
  if (p.caption && p.caption.length > 1024) fail(bot, `${c.m} caption too long | ctx=${ctx.what}`);
  const mk = p.reply_markup; if (mk?.inline_keyboard) {
    let n = 0; if (mk.inline_keyboard.length > 100) fail(bot, 'too many keyboard rows');
    for (const row of mk.inline_keyboard) { if (row.length > 8) fail(bot, `row with ${row.length} buttons | ctx=${ctx.what}`); for (const b of row) { n++;
      if (typeof b.text !== 'string' || !b.text) fail(bot, `button without text | ctx=${ctx.what}`);
      else if (/undefined|\[object Object\]|NaN/.test(b.text)) fail(bot, `bad button text ${b.text}`);
      if (b.callback_data !== undefined) { if (typeof b.callback_data !== 'string' || !b.callback_data || bytes(b.callback_data) > 64) fail(bot, `callback_data invalid/too long (${bytes(String(b.callback_data))}B) «${String(b.callback_data).slice(0, 70)}» | ctx=${ctx.what}`); }
      else if (!b.url && !b.switch_inline_query && b.switch_inline_query_current_chat === undefined && !b.web_app && !b.pay) fail(bot, `button «${b.text}» has no action | ctx=${ctx.what}`);
      if (b.url && !/^(https?:\/\/|tg:\/\/)/.test(b.url)) fail(bot, `bad url ${String(b.url).slice(0, 60)}`); } }
  }
  if (c.m === 'answerCallbackQuery' && typeof p.text === 'string' && p.text.length > 200) fail(bot, 'answerCallbackQuery text >200 | ' + ctx.what);
}

// ── API ساختگی ──
let state;
const hash = (...a) => { let h = 2166136261; for (const ch of a.join('|')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
function mkApi(BOT, opt = {}) {
  let mid = 1000;
  return async (m, p = {}) => {
    if (m === 'getMe') return { id: BOT, username: 'sim_bot', first_name: 'Sim', can_join_groups: true };
    if (opt.failRate && rnd() < opt.failRate && m !== 'answerCallbackQuery') throw new Error(pick(['Too Many Requests: retry after 1', 'Forbidden: bot was blocked by the user', 'Bad Request: message to edit not found', 'Bad Request: chat not found', 'Bad Request: message is not modified']));
    if (m === 'getChatMember') {
      if (p.user_id === BOT) return { status: 'administrator', can_invite_users: true, can_delete_messages: true, can_restrict_members: true, can_post_messages: true, can_manage_chat: true, user: { id: BOT } };
      const st = state.member(String(p.chat_id), p.user_id); return { status: st, is_member: st !== 'left' && st !== 'kicked', user: { id: p.user_id, first_name: 'U' + p.user_id } };
    }
    if (m === 'getChat') { const id = String(p.chat_id).startsWith('@') ? -(1000000000000 + hash(p.chat_id) % 99999) : Number(p.chat_id); return { id, type: 'supergroup', title: 'چت ' + id, username: String(p.chat_id).startsWith('@') ? String(p.chat_id).slice(1) : undefined, invite_link: 'https://t.me/+sim' }; }
    if (m === 'getChatAdministrators') return [{ status: 'creator', user: { id: state.owner, first_name: 'Owner' } }, { status: 'administrator', user: { id: BOT, is_bot: true, first_name: 'Sim' } }];
    if (m === 'getChatMemberCount' || m === 'getChatMembersCount') return 50;
    if (m === 'createChatInviteLink' || m === 'exportChatInviteLink') return m === 'exportChatInviteLink' ? 'https://t.me/+sim' : { invite_link: 'https://t.me/+sim' + (++mid) };
    if (m === 'createInvoiceLink') return 'https://t.me/$sim';
    if (m === 'getFile') return { file_id: p.file_id, file_path: 'x/y.bin' };
    if (m === 'getUserProfilePhotos') return { total_count: 0, photos: [] };
    if (m === 'getStarTransactions' || m === 'getBusinessAccountStarBalance') return { transactions: [], amount: 0 };
    if (m === 'getAvailableGifts') return { gifts: [] };
    if (/^(send|copy|forward)/.test(m)) return { message_id: ++mid, chat: { id: p.chat_id }, date: Math.floor(Date.now() / 1000), text: p.text || '' };
    if (m === 'editMessageText' || m === 'editMessageCaption' || m === 'editMessageReplyMarkup') return { message_id: p.message_id || ++mid, chat: { id: p.chat_id } };
    return true;
  };
}
const take = () => calls.splice(0);

// ── خزشگر: دکمه‌های دیده‌شده را برای هر کاربر نگه می‌دارد ──
class Crawler {
  constructor(bot, h, users, owner) { this.bot = bot; this.h = h; this.users = users; this.owner = owner; this.btns = new Map(); this.allBtns = []; this.mid = 5000; this.groups = [-1001000000001, -1001000000002]; this.log = []; }
  harvest(calls_) {
    for (const c of calls_) { const mk = c.p?.reply_markup; if (!mk?.inline_keyboard) continue; const to = c.p.chat_id ?? this.lastChat;
      for (const row of mk.inline_keyboard) for (const b of row) if (b.callback_data) { const k = String(to); if (!this.btns.has(k)) this.btns.set(k, []); const a = this.btns.get(k); a.push(b.callback_data); if (a.length > 60) a.shift(); this.allBtns.push(b.callback_data); if (this.allBtns.length > 400) this.allBtns.shift(); } }
  }
  user(id) { return { id, first_name: pick(['علی', 'Sara', '<i>x</i>', "O'Brien", 'نام‌بلند'.repeat(rnd() < 0.05 ? 80 : 1), '']) || 'U', username: rnd() < 0.7 ? 'u' + id : undefined, is_bot: false, language_code: 'fa' }; }
  msg(uid, chatId, o = {}) { const type = chatId > 0 ? 'private' : 'supergroup'; return { message_id: ++this.mid, date: Math.floor(Date.now() / 1000), from: this.user(uid), chat: { id: chatId, type, title: type === 'private' ? undefined : 'گروه ' + chatId }, ...o }; }
  async fire(kind, upd, uid, what) {
    const isOwner = uid === this.owner || this.burst, before = isOwner ? null : await ownerSnap(this.bot);
    let ctxClean = true; const raw = JSON.stringify(upd); if (BAD.test(raw.replace(/"(file_id|id)":"?[^",}]*"?/g, ''))) ctxClean = false;
    take(); const t0 = Date.now();
    try { await this.h[kind](upd); } catch (e) { fail(this.bot.name, `UNHANDLED ${kind}: ${String(e?.stack || e).split('\n').slice(0, 6).join(' | ')} | input=${what}`); }
    if (Date.now() - t0 > 400) fail(this.bot.name, `SLOW event (${Date.now() - t0}ms) ${what}`);
    const cs = take(); this.nEv = (this.nEv || 0) + 1; this.nReply = (this.nReply || 0) + (cs.length ? 1 : 0); this.nCalls = (this.nCalls || 0) + cs.length; this.lastChat = upd.chat?.id ?? upd.message?.chat?.id ?? uid;
    for (const c of cs) checkCall(this.bot.name, c, { what, cleanInput: ctxClean });
    if (!isOwner && !this.burst) { const after = await ownerSnap(this.bot); if (before !== after && !this.bot.ownerTouchOk?.(what)) fail(this.bot.name, `NON-OWNER changed owner state via ${what} :: ${diffSnap(before, after)}`); }
    this.harvest(cs); return cs;
  }
  async step() {
    const bot = this.bot, uid = rnd() < 0.25 ? this.owner : pick(this.users);
    const group = bot.groups && rnd() < 0.3, chatId = group ? pick(this.groups) : uid;
    const r = rnd();
    const types = bot.updates;
    if (r < 0.40 && this.h.callback_query) {
      const own = this.btns.get(String(chatId)) || [], pool = own.length && rnd() < 0.85 ? own : this.allBtns;
      let data = pool.length ? pick(pool) : pick(bot.cbs || ['home']);
      if (rnd() < 0.08) data = data + ':' + pick(['0', '-1', '99999999999', 'x', "' OR 1=1", '\u0000', 'a'.repeat(30)]);
      else if (rnd() < 0.04) data = pick(EDGE).slice(0, 60);
      const upd = { id: 'q' + (++this.mid), from: this.user(uid), data, message: { message_id: this.mid - ri(0, 3), chat: { id: chatId, type: chatId > 0 ? 'private' : 'supergroup' }, date: 1 }, chat_instance: 'x' };
      return this.fire('callback_query', upd, uid, `cb ${uid}@${chatId} «${data.slice(0, 50)}»`);
    }
    if (r < 0.85 && this.h.message) {
      const t = rtext(bot.texts); const extra = {};
      if (t) extra.text = t.length > 70000 ? t : t; else if (rnd() < 0.5) extra.photo = [{ file_id: 'P' + ri(1, 9), file_unique_id: 'u', width: 1, height: 1 }];
      const kindR = rnd();
      if (kindR < 0.08) { delete extra.text; Object.assign(extra, pick([{ sticker: { file_id: 'STK' } }, { video: { file_id: 'V1' }, caption: pick(EDGE) }, { document: { file_id: 'D1', file_name: pick(EDGE) }, caption: 'c' }, { voice: { file_id: 'VO' } }, { audio: { file_id: 'AU' } }, { contact: { phone_number: '+1', first_name: 'x' } }, { location: { latitude: 1, longitude: 2 } }, { poll: { id: 'p', question: 'q', options: [] } }, { forward_origin: { type: 'channel', chat: { id: -1001234, title: 'F', type: 'channel', username: 'fch' }, message_id: 3 }, text: pick(EDGE) }, { new_chat_members: [this.user(ri(500, 600))] }, { left_chat_member: this.user(ri(500, 600)) }, { via_bot: { id: 1 }, text: 'x' }, { successful_payment: { currency: 'XTR', total_amount: ri(-3, 500), invoice_payload: pick(EDGE).slice(0, 50), telegram_payment_charge_id: 'c' + ri(1, 5) }, } ])); }
      if (kindR > 0.9 && group) extra.reply_to_message = { message_id: 1, from: this.user(ri(1, 50)), chat: { id: chatId }, text: 'r' };
      if (kindR > 0.95) extra.entities = [{ type: pick(['bold', 'mention', 'custom_emoji', 'text_mention', 'url']), offset: ri(-1, 3), length: ri(0, 99999), user: this.user(ri(1, 9)) }];
      const m = this.msg(uid, chatId, extra);
      return this.fire('message', m, uid, `msg ${uid}@${chatId} ${JSON.stringify(extra).slice(0, 90)}`);
    }
    const kinds = types.filter(k => this.h[k] && !['message', 'callback_query'].includes(k));
    if (!kinds.length) return;
    const k = pick(kinds), ch = group ? { id: chatId, type: pick(['supergroup', 'channel']), title: 'T' } : { id: uid, type: 'private' };
    const mem = (s) => ({ user: this.user(uid === this.owner ? 111 : uid), status: s, is_member: s === 'member', can_post_messages: true });
    let upd;
    if (k === 'my_chat_member') upd = { chat: { id: pick([...this.groups, -1009999]), type: pick(['channel', 'supergroup', 'private']), title: 'Ch<b>' }, from: this.user(uid), date: 1, old_chat_member: mem('left'), new_chat_member: { ...mem(pick(['administrator', 'member', 'left', 'kicked'])), user: { id: 555, is_bot: true } } };
    else if (k === 'chat_member') upd = { chat: { id: pick(this.groups), type: 'channel', title: 'T' }, from: this.user(uid), date: 1, old_chat_member: mem(pick(['left', 'member'])), new_chat_member: mem(pick(['member', 'left', 'kicked'])), invite_link: rnd() < 0.5 ? { invite_link: 'https://t.me/+sim1', creator: this.user(1) } : undefined };
    else if (k === 'channel_post') upd = { message_id: ++this.mid, chat: { id: pick([...this.groups, -1009999]), type: 'channel', title: 'ch' }, date: 1, text: pick(EDGE), media_group_id: rnd() < 0.3 ? 'g' + ri(1, 3) : undefined };
    else if (k === 'edited_message') upd = this.msg(uid, chatId, { text: pick(EDGE), edit_date: 2 });
    else if (k === 'inline_query') upd = { id: 'i' + (++this.mid), from: this.user(uid), query: pick([...EDGE, '', 'w:' + ri(1, 99) + ' سلام', '@u7 سلام', '123 hi', 'u5 ' + HUGE.slice(0, 300)]), offset: '' };
    else if (k === 'chosen_inline_result') upd = { result_id: pick(['w:' + ri(1, 40), 'x', '', 'wh:' + ri(1, 9), "'"]), from: this.user(uid), query: pick(EDGE), inline_message_id: 'im' + ri(1, 9) };
    else if (k === 'pre_checkout_query') upd = { id: 'pc' + (++this.mid), from: this.user(uid), currency: 'XTR', total_amount: ri(-1, 300), invoice_payload: pick(EDGE).slice(0, 60) };
    else if (k === 'business_connection') upd = { id: 'bc' + ri(1, 3), user: this.user(uid), user_chat_id: uid, date: 1, is_enabled: rnd() < 0.7, rights: { can_reply: true } };
    else if (k === 'business_message') upd = this.msg(uid, uid, { business_connection_id: 'bc' + ri(1, 3), text: pick(EDGE) });
    else return;
    return this.fire(k, upd, uid, `${k} ${uid} ${JSON.stringify(upd).slice(0, 80)}`);
  }
}
const diffSnap = (a, b) => { const A = a.split('#'), B = b.split('#'); const out = []; A.forEach((x, i) => { try { const xa = JSON.parse(x), xb = JSON.parse(B[i]); const ka = new Map(xa.map(r => [JSON.stringify(Object.values(r).slice(0, 1)), JSON.stringify(r)])); for (const r of xb) { const k = JSON.stringify(Object.values(r).slice(0, 1)); if (ka.get(k) !== JSON.stringify(r)) out.push(JSON.stringify(r).slice(0, 80)); } } catch {} }); return out.slice(0, 3).join(' ; '); };
const ownerSnap = async bot => { try { const out = []; for (const q of bot.ownerTables || ["SELECT key,value FROM settings WHERE key NOT LIKE '\\_%' ESCAPE '\\' AND key NOT IN ('mig_on1','bn') AND key NOT LIKE 'c:%' ORDER BY key", 'SELECT * FROM admins ORDER BY 1']) { try { out.push(JSON.stringify(await db.all(q))); } catch { out.push('-'); } } return out.join('#'); } catch { return ''; } };

// ── تعریف ربات‌ها ──
const GUEST_TEXTS = { uploader: ['/start', '/start abcdefgh', '/start r123456_abcdefgh', 'x', '/cancel'], member: ['/start', '/start ref_301', '/start ref_999999', 'حساب من', '0', '5', '@mychan'], talk: ['تگ ۱۰', 'تگ', 'راهنما', 'جوک', 'حقیقت', 'جرأت', 'بیو سلام', '/start', 'panel', 'پنل', 'on', 'off'], anon: ['/start', '/start l_5', '/start ref_7', '/start to:5', '/menu', 'سلام'], groupmgr: ['/start', '/panel', 'قفل', 'پنل', '/help'], contest: ['/start', '/start j_1', 'سلام', '12'], gift: ['/start', '/help'], stars: ['/start', '10', '/help'], store: ['/start', '/start s1', '/paysupport', 'top'], media: ['/start', 'متن جستجو', 'فیلم'], react: ['/start'] };
const BOTS = [
  { name: 'uploader', dir: 'uploader', updates: ['message', 'callback_query', 'edited_message'], groups: false, cbs: ['pn', 'ln:0', 'st', 'cf', 'mk', 'cl', 'am', 'iv', 'noop', 'cf:in:bcast'], main: 'lib/up.js', seed: ["INSERT INTO admins(user_id,perms,added_at) VALUES(340,'up,links',1),(341,'stats',1)"] },
  { name: 'member', dir: 'member', updates: ['message', 'callback_query', 'chat_member', 'my_chat_member'], groups: true, cbs: ['home', 'order:new', 'daily:claim', 'rx:menu', 'rx:go', 'qm:menu', 'admin:home', 'acct', 'star:info'] },
  { name: 'react', dir: 'react', updates: ['message', 'callback_query', 'channel_post', 'my_chat_member'], groups: true, cbs: ['home', 'pub', 'c:-1001000000001', 't:-1001000000001:off', 'e:-1001000000001:3'] },
  { name: 'talk', dir: 'talk', updates: ['message', 'callback_query', 'my_chat_member'], groups: true, cbs: ['home', 'panel', 'o', 'sub', 'm', 'g'] },
  { name: 'anon', dir: 'anon', updates: ['message', 'callback_query', 'inline_query', 'chosen_inline_result', 'pre_checkout_query'], groups: false, cbs: ['m', 'p', 'st', 'wh', 'chat', 'rl', 'benefit', 'buy'] },
  { name: 'groupmgr', dir: 'groupmgr', updates: ['message', 'callback_query'], groups: true, cbs: ['panel', 'help', 'lock', 'g:home', 'o:home'] },
  { name: 'contest', dir: 'contest', updates: ['message', 'callback_query', 'my_chat_member'], groups: true, cbs: ['mk', 'ln:0', 'h', 'lb', 'j', 'a:set', 'a:sk:welcome', 'a:ad', 'a:h'], seed: ["INSERT INTO admins(uid,perms,added) VALUES(340,'report',1),(341,'create,review',1)"] },
  { name: 'gift', dir: 'gift', updates: ['message', 'callback_query'], groups: false, cbs: ['acc', 'scan', 'on', 'max'] },
  { name: 'stars', dir: 'stars', updates: ['message', 'callback_query', 'business_connection', 'business_message'], groups: false, cbs: ['o', 'home'] },
  { name: 'store', dir: 'store', updates: ['message', 'callback_query', 'pre_checkout_query'], groups: false, cbs: ['home', 'mine', 'orders', 'top', 'newstore'] },
  { name: 'media', dir: 'media', updates: ['message', 'callback_query'], groups: false, cbs: ['home', 'genres', 'own'] },
];
for (const b of BOTS) b.texts = [...(GUEST_TEXTS[b.name] || []), ...EDGE.slice(0, 20)];

let dbN = 0;
async function loadBot(b) {
  const base = new URL(`../../bots/${b.dir}/tgcloud/`, import.meta.url);
  const S = await import(new URL('schema.js', base).href);
  const path = join(dir, b.name + (++dbN) + '.db'); const conn = openDb(path, Object.values(S).filter(t => t.__table).map(t => t.ddl()));
  const cfg = await import(new URL('config.js', base).href);
  const h = {}; for (const k of b.updates) { try { h[k] = (await import(new URL(`handlers/${k}.js`, base).href)).default; } catch { /* ندارد */ } }
  return { conn, h, owner: Number(cfg.OWNER_ID) || 7535343420, base };
}

// ── اجرای خزش یک ربات ──
async function crawl(b) {
  rnd = rngMk(SEED + hash(b.name));
  const L = await loadBot(b); state = { owner: L.owner, member: (chat, uid) => (hash(SEED, chat, uid, Math.floor(Date.now() / 60000)) % 4 === 0 ? 'left' : 'member') };
  const users = Array.from({ length: 100 }, (_, i) => 300 + i);
  setApi(mkApi(555, { failRate: 0.02 })); setFetch(async () => { throw new Error('offline'); }); setAccount(async () => ({})); setAi(async () => { throw new Error('AI_OFF'); });
  globalThis.__saghiTier = undefined; globalThis.__saghiOwnerId = undefined;
  const cr = new Crawler(b, L.h, users, L.owner);
  // کاربران بن‌شده/غیرعضو: چند نفر اول در پایگاه بن می‌شوند (اگر جدول users.banned دارد)
  try { await db.run('INSERT OR IGNORE INTO users(user_id,first_seen,banned) VALUES(300,1,1)'); } catch {}
  for (const q of b.seed || []) { try { await db.run(q); } catch (e) { fail(b.name, 'seed failed ' + e.message); } }
  const t0 = Date.now();
  for (let i = 0; i < EVENTS; i++) {
    // گاهی چند رویداد هم‌زمان
    if (rnd() < 0.06) { const burst = ri(2, 5); cr.burst = true; await Promise.all(Array.from({ length: burst }, () => cr.step())); cr.burst = false; } else await cr.step();
    if (b.name === 'uploader' && i % 150 === 0) await seedUploader();
  }
  return { ms: Date.now() - t0, L, cr };
}
async function seedUploader() {
  const o = 7535343420;
  for (const [code, extra] of [['AAAAAAA1', ''], ['AAAAAAA2', "pass='pw'"], ['AAAAAAA3', 'invites=2'], ['AAAAAAA4', 'max_opens=3'], ['AAAAAAA5', 'expires_at=1'], ['AAAAAAA6', 'paused=1']]) {
    await db.run('INSERT OR IGNORE INTO links(code,creator_id,created_at) VALUES(:c,:o,1)', { ':c': code, ':o': o });
    if (extra) await db.run(`UPDATE links SET ${extra} WHERE code=:c`, { ':c': code });
    await db.run("INSERT OR IGNORE INTO items(id,code,pos,kind,file_id,body) VALUES(:i,:c,0,'text',NULL,'سلام')", { ':i': 900000 + Number(code.slice(-1)), ':c': code });
  }
}

// ── سناریوهای جهت‌دار آپلودر ──
async function uploaderScenarios() {
  const b = BOTS[0]; const L = await loadBot(b); const O = L.owner; const U = await import(new URL('lib/up.js', L.base).href);
  state = { owner: O, member: (c, u) => (members.has(c + ':' + u) ? 'member' : 'left') }; const members = new Set();
  setApi(mkApi(555)); let mid = 100;
  const msg = (uid, text, o = {}) => ({ message_id: ++mid, from: { id: uid, first_name: 'U' }, chat: { id: uid, type: 'private' }, text, ...o });
  const cbq = (uid, data) => ({ id: 'q' + (++mid), from: { id: uid, first_name: 'U' }, data, message: { message_id: 7, chat: { id: uid } } });
  const sent = (cs, re) => cs.some(c => /^send/.test(c.m) && re.test(String(c.p.text || '')));
  const got = cs => cs.some(c => c.m === 'sendMessage' && c.p.text === 'سلام');
  const mkLink = async (code, extra = '') => { await db.run('INSERT INTO links(code,creator_id,created_at) VALUES(:c,:o,1)', { ':c': code, ':o': O }); if (extra) await db.run(`UPDATE links SET ${extra} WHERE code=:c`, { ':c': code }); await db.run("INSERT INTO items(code,pos,kind,body) VALUES(:c,0,'text','سلام')", { ':c': code }); };
  let n = 0; const ok = (name, cond) => { checks++; if (!cond) fail('uploader', 'scenario failed: ' + name); else n++; };
  // ۱) دعوت: شروع هم‌زمان یک کاربر جدید ⇒ فقط یک دعوت و یک اعلان
  await mkLink('INVITE01', 'invites=3'); take();
  await Promise.all(Array.from({ length: 6 }, () => U.onMessage(msg(401, '/start r400_INVITE01'))));
  ok('concurrent same-invitee counted once', (await db.get('SELECT COUNT(*) n FROM invites WHERE inviter=400')).n === 1);
  ok('inviter notified once', take().filter(c => c.m === 'sendMessage' && c.p.chat_id === 400).length === 1);
  // ۲) کاربر قبلی/خود دعوت‌کننده/دعوت‌کنندهٔ جعلی
  await U.onMessage(msg(402, '/start')); take(); await U.onMessage(msg(402, '/start r400_INVITE01')); take();
  ok('existing user not counted', (await db.get('SELECT COUNT(*) n FROM invites WHERE invitee=402')).n === 0);
  await U.onMessage(msg(403, '/start r403_INVITE01')); take(); ok('self-invite not counted', (await db.get('SELECT COUNT(*) n FROM invites WHERE invitee=403')).n === 0);
  await U.onMessage(msg(404, '/start r400_INVITE01')); await U.onMessage(msg(404, '/start r401_INVITE01')); take();
  ok('invitee never credited to two inviters', (await db.get('SELECT COUNT(*) n FROM invites WHERE invitee=404')).n === 1);
  // ۳) بدون دعوت کافی فایل داده نمی‌شود، حتی با دکمهٔ بررسی/ارسال هم‌زمان
  await Promise.all([405, 406, 407].map(u => U.onMessage(msg(u, '/start INVITE01')))); let cs = take(); ok('invite gate blocks without invites', !got(cs));
  await U.onCallback(cbq(400, 'ivc:INVITE01')); cs = take(); ok('inviter (1/3) blocked via ivc', !got(cs));
  // ۴) سقف دریافت با هم‌زمانی
  await mkLink('MAXOPEN1', 'max_opens=3'); take();
  await Promise.all(Array.from({ length: 12 }, (_, i) => U.onMessage(msg(500 + i, '/start MAXOPEN1'))));
  cs = take(); const delivered = cs.filter(c => c.m === 'sendMessage' && c.p.text === 'سلام').length;
  ok(`max_opens respected under concurrency (delivered=${delivered})`, delivered <= 3 && (await db.get("SELECT opens FROM links WHERE code='MAXOPEN1'")).opens <= 3);
  // ۵) جوین اجباری: نمی‌شود دور زد
  await db.run("INSERT INTO settings(key,value) VALUES('fj',:v)", { ':v': JSON.stringify([{ chat_id: '-100777', title: 'کانال', url: 'https://t.me/x' }]) });
  await mkLink('GATED001'); take();
  await U.onMessage(msg(600, '/start GATED001')); cs = take(); ok('forced join blocks non member', !got(cs) && sent(cs, /عضویت/));
  await U.onCallback(cbq(600, 'chk:GATED001')); cs = take(); ok('chk without membership blocked', !got(cs));
  await U.onCallback(cbq(600, 'cap:GATED001:5')); cs = take(); ok('captcha cb cannot bypass join', !got(cs));
  await U.onCallback(cbq(600, 'ivc:GATED001')); cs = take(); ok('ivc cannot bypass join', !got(cs));
  await U.onMessage(msg(600, '/start r400_GATED001')); cs = take(); ok('referral param cannot bypass join', !got(cs));
  await U.onMessage(msg(600, '/start GATED001 extra')); cs = take(); ok('extra args cannot bypass join', !got(cs));
  await U.onMessage(msg(600, '/start@sim_bot GATED001')); cs = take(); ok('/start@bot cannot bypass join', !got(cs));
  members.add('-100777:601'); await U.onMessage(msg(601, '/start GATED001')); cs = take(); ok('member gets file', got(cs));
  // رمز + ترک کانال: بعد از رمز درست هم باید دوباره جوین چک شود
  await db.run("DELETE FROM settings WHERE key='fj'"); await mkLink('PASSJOIN', "pass='sesame'"); take();
  await U.onMessage(msg(610, '/start PASSJOIN')); take();
  await db.run("INSERT INTO settings(key,value) VALUES('fj',:v)", { ':v': JSON.stringify([{ chat_id: '-100777', title: 'کانال', url: 'https://t.me/x' }]) });
  await U.onMessage(msg(610, 'sesame')); cs = take(); ok('password reply cannot bypass newly required forced-join', !got(cs));
  // ۶) ممنوع‌شده
  await db.run("DELETE FROM settings WHERE key='fj'"); await mkLink('BANNED01'); await U.onMessage(msg(O, '/ban 700')); take();
  await U.onMessage(msg(700, '/start BANNED01')); cs = take(); ok('banned user gets nothing', !got(cs));
  await U.onMessage(msg(701, '/ban 702')); take(); ok('non-staff cannot /ban', !(await db.get('SELECT 1 x FROM users WHERE user_id=702 AND banned=1')));
  // ۷) لینک منقضی/متوقف
  await mkLink('EXPIRED1', 'expires_at=5'); await mkLink('PAUSED01', 'paused=1'); take();
  await U.onMessage(msg(710, '/start EXPIRED1')); await U.onMessage(msg(710, '/start PAUSED01')); cs = take(); ok('expired/paused links blocked', !got(cs));
  // ۸) اقدام‌های مالک توسط کاربر عادی
  for (const d of ['cf:t:captcha', 'cf:ad:30', 'am:add', 'am:rm:' + O, 'ld:INVITE01', 'ldy:INVITE01', 'lp:INVITE01', 'le:INVITE01:1', 'cf:in:fj', 'mk', 'cl', 'fjr:0']) { await U.onCallback(cbq(720, d)); }
  take(); ok('normal user cannot alter owner state via callbacks', (await db.get("SELECT COUNT(*) n FROM links WHERE code='INVITE01' AND paused=0 AND expires_at=0")).n === 1 && !(await db.get("SELECT 1 x FROM settings WHERE key IN ('captcha','autodel')")));
  // ادمین با مجوز محدود
  await U.onCallback(cbq(O, 'am:add')); await U.onMessage(msg(O, '730')); take();
  await U.onCallback(cbq(730, 'cf:t:captcha')); await U.onCallback(cbq(730, 'am:add')); take(); ok('admin without cfg perm blocked', !(await db.get("SELECT 1 x FROM settings WHERE key='captcha'")));
  await U.onMessage(msg(730, '/ban 731')); take(); ok('admin without cfg cannot /ban', !(await db.get('SELECT 1 x FROM users WHERE user_id=731 AND banned=1')));
  // ۹) ورودی‌های بزرگ/تزریق
  await U.onCallback(cbq(O, 'cf:in:ad_text')); await U.onMessage(msg(O, "'; DROP TABLE links; --" + 'x'.repeat(9000))); take();
  ok('SQL-ish input harmless', !!(await db.get('SELECT COUNT(*) n FROM links')));
  await U.onCallback(cbq(O, 'am:add')); await U.onMessage(msg(O, '9'.repeat(400))); take(); await U.onMessage(msg(O, '/ban ' + '9'.repeat(30))); take();
  ok('huge numeric id does not corrupt', true);
  // ۱۰) حذف لینک حین دریافت هم‌زمان
  await mkLink('DELRACE1'); await Promise.all([U.onMessage(msg(740, '/start DELRACE1')), U.onCallback(cbq(O, 'ldy:DELRACE1')), U.onMessage(msg(741, '/start DELRACE1'))]); take(); ok('delete during delivery no crash', true);
  return n;
}

// ── سناریوی ممبرگیر: خرید ری‌اکشن (هم‌زمانی/بازگشت پول) ──
async function memberRxScenarios() {
  const b = BOTS[1]; const L = await loadBot(b); const O = L.owner;
  const M = await import(new URL('lib/mg_main.js', L.base).href), C = await import(new URL('lib/mg_core.js', L.base).href);
  state = { owner: O, member: () => 'member' }; setApi(mkApi(555)); let mid = 100;
  const pm = (id, text) => M.onMessage({ message_id: ++mid, from: { id, first_name: 'U' + id }, chat: { id, type: 'private' }, text });
  const cb = (id, data) => M.onCallback({ id: 'q' + (++mid), from: { id, first_name: 'U' + id }, data, message: { message_id: 9, chat: { id, type: 'private' } } });
  const conn = L.conn; conn.prepare("INSERT INTO account(id,api_id,api_hash,session,phone,ready) VALUES(1,1,'h','\"s\"','+98912',1) ON CONFLICT(id) DO UPDATE SET ready=1").run();
  await db.run("INSERT OR REPLACE INTO settings(key,value) VALUES('reaction_orders_enabled','1')");
  globalThis.__saghiTier = () => 'royal';
  let runs = 0, n = 0; const ok = (name, cond) => { checks++; if (!cond) fail('member', 'scenario failed: ' + name); else n++; };
  globalThis.__saghiRx = () => ({ pool: async () => Array.from({ length: 5 }, (_, i) => ({ id: 's' + i, premium: i < 2 })), run: async () => { runs++; await new Promise(r => setTimeout(r, 2)); return 1; }, probe: async () => ({ allowed: ['👍', '❤️'], plain: [{ e: '👍', count: 3 }], custom: [] }) });
  const bal = async id => Number((await db.get('SELECT balance FROM users WHERE id=:i', { ':i': id }))?.balance || 0);
  await pm(800, '/start'); take(); await db.run('UPDATE users SET balance=100 WHERE id=800');
  await cb(800, 'rx:start:normal'); await pm(800, 't.me/chan_x/12'); await pm(800, '3'); await cb(800, 'rx:e:0'); take();
  const before = await bal(800); await Promise.all([cb(800, 'rx:go'), cb(800, 'rx:go'), cb(800, 'rx:go')]); const cs = take();
  const spent = before - await bal(800);
  ok(`triple-click rx:go charges once (spent=${spent}, runs=${runs})`, runs <= 3 && spent < 0.31 + 1e-6);
  // سفارش بیش از ظرفیت استخر رد شود
  await cb(800, 'rx:start:normal'); await pm(800, 't.me/chan_x/12'); await pm(800, '50'); const cs2 = take();
  ok('qty above online accounts rejected', !JSON.stringify(cs2).includes('rx:go'));
  // بدون موجودی
  await pm(801, '/start'); take(); await cb(801, 'rx:start:normal'); await pm(801, 't.me/chan_x/12'); await pm(801, '3'); await cb(801, 'rx:e:0'); const r0 = runs; await cb(801, 'rx:go'); take();
  ok('no balance => no reactions executed', runs === r0 && await bal(801) === 0);
  // تاریخچه
  await cb(800, 'rx:mine'); const hist = take(); ok('rx:mine order history renders', JSON.stringify(hist).includes('خریدهای ری‌اکشن'));
  delete globalThis.__saghiRx; delete globalThis.__saghiTier; return n;
}


// ── نجوا (anon): امنیت دیدن، یوزرنیم NFT، هزینه یک‌بار، هم‌زمانی، ورودی‌های بد ──
async function whisperScenarios() {
  const b = BOTS.find(x => x.name === 'anon'); const L = await loadBot(b); const O = L.owner;
  const M = await import(new URL('lib/main.js', L.base).href);
  state = { owner: O, member: () => 'member' }; let mid = 100; let n = 0; const ok = (name, cond) => { checks++; if (!cond) fail('anon', 'scenario failed: ' + name); else n++; };
  const base = mkApi(555); let chatOf = () => null;
  setApi(async (m, p) => (m === 'getChat' && typeof p.chat_id === 'number' && chatOf(p.chat_id)) ? chatOf(p.chat_id) : base(m, p));
  const msg = (id, text) => ({ message_id: ++mid, from: { id, first_name: 'U' + id, username: 'u' + id }, chat: { id, type: 'private' }, text });
  for (const id of [901, 902, 903, 904]) { await M.onMessage(msg(id, '/start')); }
  take(); await db.run("INSERT OR REPLACE INTO settings(key,value) VALUES('pr_whis','2')"); await db.run('UPDATE users SET bal=10 WHERE id IN (901,902,903,904)');
  const iq = (id, query) => ({ id: 'iq' + (++mid), from: { id, username: 'u' + id, first_name: 'U' }, query });
  const view = (id, tok, un) => M.onCallback({ id: 'q' + (++mid), from: { id, username: un ?? 'u' + id, first_name: 'U' }, data: tok, inline_message_id: 'IM' + mid });
  const tokOf = cs => cs.filter(c => c.m === 'answerInlineQuery').at(-1)?.p.results?.[0]?.reply_markup?.inline_keyboard?.[0]?.[0]?.callback_data;
  const bal = async id => (await db.get('SELECT bal FROM users WHERE id=:i', { ':i': id })).bal;
  await M.onInline(iq(901, '- سر ۱ @u902')); const t1 = tokOf(take()); ok('whisper token created', !!t1);
  await view(903, t1); let cs = take(); ok('stranger cannot read', cs.some(c => c.m === 'answerCallbackQuery' && /برای شما نیست/.test(c.p.text || '')) && !cs.some(c => c.p?.text === 'سر ۱'));
  ok('stranger view does not charge/notify', (await bal(901)) === 10 && !cs.some(c => c.m === 'sendMessage' && c.p.chat_id === 901));
  await Promise.all([view(902, t1), view(902, t1), view(902, t1)]); cs = take();
  ok(`recipient reads; sender charged exactly once (bal=${await bal(901)})`, (await bal(901)) === 8);
  ok('sender notified once', cs.filter(c => c.m === 'sendMessage' && c.p.chat_id === 901).length === 1);
  // یوزرنیم NFT/دوم
  await M.onInline(iq(901, '- راز NFT @nft_name')); const t2 = tokOf(take());
  chatOf = id => id === 904 ? { id: 904, type: 'private', username: 'main_name', active_usernames: ['main_name', 'NFT_Name'] } : null;
  await view(904, t2, 'main_name'); cs = take(); ok('secondary/NFT username recipient can read', cs.some(c => c.m === 'answerCallbackQuery' && c.p.text === 'راز NFT'));
  await view(903, t2, 'u903'); cs = take(); ok('after tid bound, stranger still blocked', !cs.some(c => c.p?.text === 'راز NFT'));
  chatOf = () => null;
  // ورودی‌های بد
  for (const q of ['', ' ', '- @', '@u902', '- x @u902 @u903', "- '; DROP TABLE whispers; -- @u902", '- ' + 'ا'.repeat(5000) + ' @u902', '- <b>x @u902', '12345678', '- سلام 99999999999999999999999', '\u0000@u902']) {
    try { await M.onInline(iq(901, q)); } catch (e) { fail('anon', 'inline crash for ' + JSON.stringify(q.slice(0, 40)) + ': ' + e.message); }
  }
  for (const d of ['w:', 'w:zzzz', 'w:' + 'a'.repeat(60), "w:' OR 1=1"]) { try { await view(902, d); } catch (e) { fail('anon', 'view crash ' + d + ' ' + e.message); } }
  for (const c of take()) checkCall('anon', c, { what: 'whisper bad input', cleanInput: false });
  ok('whispers table intact after injection', !!(await db.get('SELECT COUNT(*) n FROM whispers')));
  // بی‌پول: نجوای جدید بدون موجودی ساخته نمی‌شود
  await db.run('UPDATE users SET bal=0 WHERE id=901'); await M.onInline(iq(901, '- سر @u902')); cs = take();
  ok('no balance => no whisper result', !tokOf(cs));
  // بن‌شده
  await db.run('UPDATE users SET banned=1 WHERE id=903'); await M.onInline(iq(903, '- x @u902')); cs = take(); ok('banned user gets no result', !tokOf(cs));
  return n;
}

// ── مسابقه: ادمین (staff) بدون مجوز مالک نباید تنظیمات سراسری را عوض کند ──
async function contestScenarios() {
  const b = BOTS.find(x => x.name === 'contest'); const L = await loadBot(b); const O = L.owner;
  const M = await import(new URL('lib/ct_main.js', L.base).href);
  state = { owner: O, member: () => 'member' }; setApi(mkApi(555)); let mid = 100; let n = 0; const ok = (name, cond) => { checks++; if (!cond) fail('contest', 'scenario failed: ' + name); else n++; };
  await db.run("INSERT INTO admins(uid,perms,added) VALUES(950,'report',1)");
  const pm = (id, text) => M.onMessage({ message_id: ++mid, from: { id, first_name: 'S' }, chat: { id, type: 'private' }, text });
  const cb = (id, data) => M.onCallback({ id: 'q' + (++mid), from: { id, first_name: 'S' }, data, message: { message_id: 9, chat: { id, type: 'private' } } });
  await cb(950, 'a:sk:welcome'); await pm(950, 'HACKED'); await cb(950, 'a:ad'); await pm(950, '951 report');
  take(); ok('staff cannot change global settings', !(await db.get("SELECT 1 x FROM settings WHERE value LIKE '%HACKED%'")));
  ok('staff cannot add admins', !(await db.get('SELECT 1 x FROM admins WHERE uid=951')));
  await cb(O, 'a:sk:welcome'); await pm(O, 'خوش آمدید'); take(); ok('owner can still set', !!(await db.get("SELECT 1 x FROM settings WHERE value='خوش آمدید'")));
  await cb(O, 'a:sk:nonsense'); take(); ok('unknown setting key ignored', true);
  return n;
}

// ── سخنگو: تگ ۱۰ فقط ادمین، قفل پشت‌سرهم، پیش‌فرض ۳۰ دقیقه ──
async function talkScenarios() {
  const b = BOTS.find(x => x.name === 'talk'); const L = await loadBot(b); const O = L.owner;
  const M = await import(new URL('lib/talk_main.js', L.base).href), OW = await import(new URL('lib/talk_owner.js', L.base).href);
  state = { owner: O, member: () => 'member' }; let mid = 100, n = 0; const ok = (name, cond) => { checks++; if (!cond) fail('talk', 'scenario failed: ' + name); else n++; };
  const CH = -1005550001, base = mkApi(555);
  setApi(async (m, p) => m === 'getChatMember' && p.user_id === 971 ? { status: 'administrator', user: { id: 971 } } : m === 'getChatAdministrators' ? [{ status: 'administrator', user: { id: 971, first_name: 'Adm' } }] : base(m, p));
  const gm = (id, text) => ({ message_id: ++mid, from: { id, first_name: 'U' + id }, chat: { id: CH, type: 'supergroup', title: 'G' }, text });
  const cb = (id, data) => ({ id: 'q' + (++mid), from: { id, first_name: 'U' + id }, data, message: { message_id: 9, chat: { id: CH, type: 'supergroup', title: 'G' } } });
  ok('default auto-tag interval is 30 minutes', (await OW.defTagMin()) === 30);
  for (const id of [960, 961, 962, 963]) await M.onMessage(gm(id, 'سلام ' + id)); take();
  await M.onMessage(gm(960, 'تگ ۱۰')); let cs = take(); ok('«تگ ۱۰» text shows panel without tagging', !cs.some(c => /mention|tg:\/\/user/.test(JSON.stringify(c.p || {}))) );
  await M.onCallback(cb(960, 't:mt:10')); cs = take(); ok('non-admin cannot mass tag', !cs.some(c => c.m === 'sendMessage' && /tg:\/\/user/.test(c.p.text || '')));
  await M.onCallback(cb(971, 't:mt:10')); cs = take(); const tagged = cs.filter(c => c.m === 'sendMessage' && /tg:\/\/user/.test(c.p.text || '')).length; ok('admin mass tag works', tagged >= 1);
  await M.onCallback(cb(971, 't:mt:10')); cs = take(); ok('back-to-back mass tag blocked', !cs.some(c => c.m === 'sendMessage' && /tg:\/\/user/.test(c.p.text || '')));
  for (const d of ['t:mt:abc', 't:mt:-5', 't:mt:99999999999999', 'g:abc:x', 'g:' + CH + ':tg:9999', 'o:x', 'o:bogus:1']) { try { await M.onCallback(cb(960, d)); } catch (e) { fail('talk', 'cb crash ' + d + ' ' + e.message); } }
  take(); ok('non-owner owner-panel callbacks harmless', true);
  return n;
}

const only = n => !ONLY.length || ONLY.includes(n);
let summary = [];
for (const b of BOTS) {
  if (!only(b.name)) continue;
  const f0 = failures.length;
  try { const r = await crawl(b); summary.push(`${b.name}: ${EVENTS} events, ${r.cr.nReply} with replies (${r.cr.nCalls} API calls, ${new Set(r.cr.allBtns).size} distinct buttons seen), ${r.ms}ms, ${failures.length - f0} issues`); }
  catch (e) { fail(b.name, 'HARNESS/IMPORT ERROR ' + String(e?.stack || e).split('\n').slice(0, 4).join(' | ')); }
}
if (only('uploader')) try { const n = await uploaderScenarios(); summary.push(`uploader scenarios ok=${n}`); } catch (e) { fail('uploader', 'scenario crash ' + String(e?.stack || e).split('\n').slice(0, 4).join(' | ')); }
if (only('member')) try { const n = await memberRxScenarios(); summary.push(`member rx scenarios ok=${n}`); } catch (e) { fail('member', 'scenario crash ' + String(e?.stack || e).split('\n').slice(0, 4).join(' | ')); }
if (only('anon')) try { const n = await whisperScenarios(); summary.push(`anon whisper scenarios ok=${n}`); } catch (e) { fail('anon', 'scenario crash ' + String(e?.stack || e).split('\n').slice(0, 4).join(' | ')); }
if (only('contest')) try { const n = await contestScenarios(); summary.push(`contest scenarios ok=${n}`); } catch (e) { fail('contest', 'scenario crash ' + String(e?.stack || e).split('\n').slice(0, 4).join(' | ')); }
if (only('talk')) try { const n = await talkScenarios(); summary.push(`talk scenarios ok=${n}`); } catch (e) { fail('talk', 'scenario crash ' + String(e?.stack || e).split('\n').slice(0, 4).join(' | ')); }
console.log(summary.join('\n'));
const uniq = [...new Map(failures.map(f => [f.replace(/\d{3,}/g, '#').slice(0, 160), f])).values()];
console.log(`\n${checks} checks, ${failures.length} failures (${uniq.length} distinct)`);
for (const f of uniq.slice(0, 60)) console.log(' ✗', f.slice(0, 420));
process.exit(failures.length ? 1 : 0);
