// سلف رسمی: ربات از تنظیمات تلگرام (اتمیشن چت / Business) به اکانت کاربر وصل می‌شود؛ بدون شماره، کد ورود یا session.
// معادل بخش‌های مجاز self_engine.py نسخهٔ ۳۲: پاسخ خودکار، منشی، ساعت کنار نام، استایل متن.
// آنالیز گروه، تشخیص Premium/Gift و سندر در acct_ui.js؛ تبچی در tabchi.js پیاده‌سازی شده‌اند.
import { planTier, ownerId, all, get, run, now, esc, btn, kb, panel, tg, send, edit, answer, flag, toggle, kvGet, kvSet, kvDel, getS, putS } from './kit.js';

import { gfTick, gfCallback, gfMessage } from './gifts.js';
import { helpCallback, helpMenu } from './help.js';
import { acctTick, SCOPES, MODE_T, LOC_T, ruleMode, ruleKb } from './acct.js';
import { aiCallback, aiMessage, aiBizNote, aiBizReply, aiPendingCb } from './ai_self.js';
import { acctCallback, acctMessage, consentMessage, hasTier } from './acct_ui.js';
import { pyMessage } from './py_panel.js';
import { tbMenu, tbTick, tbCallback, tbMessage } from './tabchi.js';
import { gramCallback, gramMessage, referral as gramRef, walletView } from './gram.js';
import { ownerCallback, ownerMessage, ownerMenu, toolsView } from './owner_ui.js';
import { accsMessage, ensureSubs, usePoolAccount } from './accs.js';
import { pyHome, pyCallback, initPy } from './py_panel.js';
import { userHome, userCallback, bizPlans, BIZ_MIN } from './user_ui.js';
import { REL_TEXTS } from './rel_texts.js';
import { accountView, accountCallback, accountMessage, useAccount, loggedIn, accountPurge, accountRow, hasCreds } from './account.js';
import { reportCallback, reportMessage } from './report.js';

// پلن‌ها مثل self_help.py نسخهٔ ۳۲؛ سقف پاسخ خودکار در ساعت: Normal ۳۰ · Pro ۵۰ · Pro Max ۲۰۰ · VIP نامحدود
export const TIERS = ['normal', 'pro', 'promax', 'vip'];
export const TIER_NAME = { normal: '🥉 Normal', pro: '🥈 Pro', promax: '🥇 Pro Max', vip: '👑 VIP' };
export const TIER_CAP = { normal: 30, pro: 50, promax: 200, vip: 1e9 };
export const HOUR_CAP = TIER_CAP.normal;
export async function tierOf(uid) {
  if (uid === ownerId()) { const t = planTier(); return t === 'normal' ? 'normal' : t === 'silver' ? 'promax' : 'vip'; } // پلن ربات ساخته‌شده؛ خالی/نامشخص = VIP
  const r = await get('SELECT tier FROM users WHERE uid=:u', { u: uid });
  return TIERS.includes(r?.tier) ? r.tier : 'normal';
}
const AWAY_GAP = 6 * 3600;        // منشی برای هر نفر حداکثر هر ۶ ساعت یک‌بار
const MAX_REPLIES = 40;
const CLOCK_BATCH = 40;           // سقف درخواست در هر دقیقه روی میزبان
const STYLES = [['', 'خاموش'], ['bold', 'درشت'], ['italic', 'کج'], ['code', 'تک‌فاصله'], ['blockquote', 'نقل‌قول']];
const SUFFIX = /\s*\|\s*[0-9۰-۹\u{1D7CE}-\u{1D7D7}]{2}:[0-9۰-۹\u{1D7CE}-\u{1D7D7}]{2}$/u;
const HEAD_SUFFIX = /^\|\s*[0-9۰-۹\u{1D7CE}-\u{1D7D7}]{2}:[0-9۰-۹\u{1D7CE}-\u{1D7D7}]{2}$/u;
const FONTS = [['0123456789', 'اعداد انگلیسی'], ['۰۱۲۳۴۵۶۷۸۹', 'اعداد فارسی'], [Array.from('𝟎𝟏𝟐𝟑𝟒𝟓𝟔𝟕𝟖𝟗').join(''), 'Bold'], [Array.from('𝟶𝟷𝟸𝟹𝟺𝟻𝟼𝟽𝟾𝟿').join(''), 'Mono'], [Array.from('⓪①②③④⑤⑥⑦⑧⑨').join(''), 'Circle'], [Array.from('𝟘𝟙𝟚𝟛𝟜𝟝𝟞𝟟𝟠𝟡').join(''), 'Double'], [Array.from('０１２３４５６７８９').join(''), 'Square'], [Array.from('𝟬𝟭𝟮𝟯𝟰𝟱𝟲𝟳𝟴𝟵').join(''), 'Fancy'], [Array.from('₀₁₂₃₄₅₆₇₈₉').join(''), 'Small']];
const fontize = (t, i) => { const set = Array.from(FONTS[i]?.[0] || FONTS[0][0]); return String(t).replace(/\d/g, d => set[Number(d)]); };

const isOwner = uid => uid === ownerId();
export async function allowed(uid) {
  if (isOwner(uid)) return true;
  const r = await get('SELECT allowed,until FROM users WHERE uid=:u', { u: uid });
  return !!r?.allowed && (!r.until || r.until > now());
}
const rightsOf = s => { try { return JSON.parse(s.rights || '{}'); } catch { return {}; } };
const selfOf = uid => get('SELECT * FROM selfs WHERE uid=:u', { u: uid });
const upd = (uid, col, v) => run(`UPDATE selfs SET ${col}=:v WHERE uid=:u`, { v, u: uid }); // col فقط از ثابت‌های همین فایل
const clockText = () => { const d = new Date(Date.now() + 12600 * 1000); return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`; }; // تهران

async function setName(s, time) {
  const first = s.first_name || '‌';
  const last = time ? `${s.last_name ? s.last_name + ' ' : ''}| ${time}` : s.last_name;
  return tg('setBusinessAccountName', { business_connection_id: s.conn, first_name: first.slice(0, 64), last_name: String(last || '').slice(-64) });
}

// ───── اتصال ─────
async function saveConnection(bc) {
  const uid = bc.user.id, old = await selfOf(uid);
  const first = String(bc.user.first_name || ''), last = String(bc.user.last_name || '').replace(SUFFIX, '').replace(HEAD_SUFFIX, '');
  const v = { u: uid, c: bc.is_enabled ? bc.id : '', r: JSON.stringify(bc.rights || {}), f: first, l: last };
  if (!old) await run('INSERT INTO selfs(uid,conn,rights,first_name,last_name) VALUES(:u,:c,:r,:f,:l)', v);
  else if (old.clock_on) await run('UPDATE selfs SET conn=:c,rights=:r WHERE uid=:u', { u: uid, c: v.c, r: v.r }); // نام پایه را وقتی ساعت روشن است عوض نکن
  else await run('UPDATE selfs SET conn=:c,rights=:r,first_name=:f,last_name=:l WHERE uid=:u', v);
  return selfOf(uid);
}
export async function onBusinessConnection(bc) {
  if (!bc?.user || Number(bc.user.id) !== Number(ownerId())) return;
  const uid = bc.user.id;
  await saveConnection(bc);
  const chat = bc.user_chat_id || uid;
  if (!bc.is_enabled) return void await send(chat, '🔌 اتصال سلف قطع شد.');
  if (!await allowed(uid)) return void await send(chat, `🔒 اتصال ثبت شد ولی هنوز اشتراک نداری. آیدی تو: <code>${uid}</code>\nآن را برای مالک ربات بفرست.`);
  await send(chat, '✅ سلف به اکانتت وصل شد. تنظیمات: /start' + (bc.rights?.can_reply ? '' : '\n⚠️ مجوز «پاسخ دادن» روشن نیست؛ پاسخ خودکار کار نمی‌کند.'));
}

// ───── پیام‌های اکانت متصل ─────
async function selfByConn(conn) {
  const s = await get('SELECT * FROM selfs WHERE conn=:c', { c: conn });
  if (s) return s;
  const r = await tg('getBusinessConnection', { business_connection_id: conn });
  return r.ok && r.r?.user && r.r.is_enabled ? saveConnection(r.r) : null;
}
async function underCap(s) {
  const h = Math.floor(now() / 3600);
  if (s.hour !== h) { await run('UPDATE selfs SET hour=:h,sent=1 WHERE uid=:u', { h, u: s.uid }); return true; }
  const r = await all('UPDATE selfs SET sent=sent+1 WHERE uid=:u AND sent<:cap RETURNING sent', { u: s.uid, cap: TIER_CAP[await tierOf(s.uid)] });
  return r.length === 1;
}
const reply = (s, msg, text) => tg('sendMessage', { business_connection_id: s.conn, chat_id: msg.chat.id, text, reply_parameters: { message_id: msg.message_id } });


// ───── دستورهای متنی صاحب اکانت داخل چت‌های متصل (معادل _on_outgoing در self_engine.py) ─────
const FA_DIG = t => String(t).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
const RE_REPLY = /^پاسخ\s+['"«“‘](.+?)['"»”’]\s+([\s\S]+)$/;
const RE_DELREPLY = /^حذف\s+پاسخ\s+['"«“‘](.+?)['"»”’]\s*$/;
const RE_DICE = /^تاس\s*([1-6۱-۶])$/;
const POWER_ON = ['سلف آن', 'سلف ان', 'سلف فعال'], POWER_OFF = ['سلف اف', 'سلف خاموش'];
const REL_SET = { 'تنظیم عشق': 'love', 'تنظیم دشمن': 'enemy', 'تنظیم رفیق': 'friend' }, REL_DEL = { 'حذف عشق': 'love', 'حذف دشمن': 'enemy', 'حذف رفیق': 'friend' };
const GENDERS = { 'پسر': 'male', 'دختر': 'female', 'پت': 'pet' };
const REL_FA = { love: 'عشق', enemy: 'دشمن', friend: 'رفیق' };
const DICE_TRIES = 15;
const delMsgs = (s, ids) => tg('deleteBusinessMessages', { business_connection_id: s.conn, message_ids: ids });
const note = (s, t) => send(s.uid, t); // گزارش به پیوی صاحب اکانت با ربات (اگر ربات را استارت کرده باشد)
export function pickRel(rel, gender, last) {
  const pool = gender === 'pet' ? (rel === 'enemy' ? REL_TEXTS['enemy:pet'] : REL_TEXTS['pet:male']) : (REL_TEXTS[`${rel}:${gender}`] || REL_TEXTS[`${rel}:male`] || ['🙂']);
  let t = '';
  for (let i = 0; i < 6; i++) { t = pool[Math.floor(Math.random() * pool.length)]; if (t !== last) break; }
  return t;
}
async function ownerCommand(s, msg) {
  const text = String(msg.text || '').trim();
  if (!text) return false;
  const del = () => delMsgs(s, [msg.message_id]);
  if (POWER_ON.includes(text) || POWER_OFF.includes(text)) {
    const on = POWER_ON.includes(text);
    await upd(s.uid, 'enabled', on ? 1 : 0); await del();
    if (!on) { await restore(s); await upd(s.uid, 'clock_on', 0); }
    await note(s, on ? '🟢 سلف روشن شد.' : '⚪️ سلف خاموش شد.'); return true;
  }
  if (['پنل', '/panel', 'panel'].includes(text)) {
    await del(); const [t, k] = await bizHome(s.uid);
    const r = await tg('sendMessage', { business_connection_id: s.conn, chat_id: msg.chat.id, text: t, parse_mode: 'HTML', disable_web_page_preview: true, reply_markup: k });
    if (!r.ok) { await send(s.uid, t, k); await note(s, 'پنل در پیوی ربات فرستاده شد.'); }
    return true;
  }
  const mr = s.enabled ? RE_REPLY.exec(text) : null;
  if (mr) {
    const n = (await get('SELECT COUNT(*) AS n FROM replies WHERE uid=:u', { u: s.uid })).n;
    await del();
    if (n >= MAX_REPLIES) return await note(s, `حداکثر ${MAX_REPLIES} پاسخ.`), true;
    await run('INSERT INTO replies(uid,keyword,answer) VALUES(:u,:k,:a)', { u: s.uid, k: mr[1].trim().toLowerCase().slice(0, 100), a: mr[2].trim().slice(0, 1000) });
    await note(s, `✅ پاسخ «${esc(mr[1].trim())}» ثبت شد.`); return true;
  }
  const md = RE_DELREPLY.exec(text);
  if (md) {
    const k = md[1].trim().toLowerCase();
    const c = (await get('SELECT COUNT(*) AS n FROM replies WHERE uid=:u AND keyword=:k', { u: s.uid, k })).n;
    await run('DELETE FROM replies WHERE uid=:u AND keyword=:k', { u: s.uid, k }); await del();
    await note(s, c ? `🗑 ${c} پاسخ برای «${esc(md[1].trim())}» حذف شد.` : `پاسخی با متن «${esc(md[1].trim())}» پیدا نشد.`); return true;
  }
  const dm = RE_DICE.exec(text);
  if (dm) {
    const want = Number(FA_DIG(dm[1]));
    await del();
    const wrong = []; let got = false;
    for (let i = 0; i < DICE_TRIES && !got; i++) {
      const r = await tg('sendDice', { business_connection_id: s.conn, chat_id: msg.chat.id, emoji: '🎲' });
      if (!r.ok) break;
      if (r.r?.dice?.value === want) got = true; else wrong.push(r.r.message_id);
    }
    if (wrong.length) await delMsgs(s, wrong.slice(0, 100));
    if (!got) await note(s, `⚠️ عدد ${want} نیامد؛ دوباره امتحان کن.`);
    return true;
  }
  const setKey = Object.keys(REL_SET).find(k => text === k || text.startsWith(k + ' ')), delKey = Object.keys(REL_DEL).find(k => text === k);
  if (setKey || delKey) {
    const target = msg.reply_to_message?.from;
    await del();
    if (!target || target.is_bot) return await note(s, '⚠️ این دستور را باید روی پیام یک کاربر «ریپلای» کنی.'), true;
    if (delKey) {
      const c = (await get('SELECT COUNT(*) AS n FROM rels WHERE uid=:u AND target=:t AND rel=:r', { u: s.uid, t: target.id, r: REL_DEL[delKey] })).n;
      await run('DELETE FROM rels WHERE uid=:u AND target=:t AND rel=:r', { u: s.uid, t: target.id, r: REL_DEL[delKey] });
      return await note(s, c ? '✅ از لیست حذف شد.' : 'این کاربر در آن لیست نبود.'), true;
    }
    const rel = REL_SET[setKey], gender = GENDERS[text.slice(setKey.length).trim()] || 'male';
    const n = (await get('SELECT COUNT(*) AS n FROM rels WHERE uid=:u', { u: s.uid })).n;
    if (n >= 100) return await note(s, 'حداکثر ۱۰۰ رابطه.'), true;
    await run('DELETE FROM rels WHERE uid=:u AND target=:t AND rel=:r', { u: s.uid, t: target.id, r: rel });
    await run('INSERT INTO rels(uid,target,rel,gender,name) VALUES(:u,:t,:r,:g,:n)', { u: s.uid, t: target.id, r: rel, g: gender, n: String(target.first_name || '').slice(0, 60) });
    await note(s, `✅ ${esc(target.first_name || '')} حالا «${REL_FA[rel]}» (${Object.keys(GENDERS).find(k => GENDERS[k] === gender)}) است. برای تغییر جنسیت بنویس: ${setKey} دختر / پسر / پت`); return true;
  }
  return false;
}
async function relReply(s, msg) {
  const rows = await all('SELECT rel,gender FROM rels WHERE uid=:u AND target=:t', { u: s.uid, t: msg.from.id });
  if (!rows.length) return false;
  const k = `rel:${s.uid}:${msg.from.id}`;
  const hit = await all('INSERT INTO away_seen(k,ts) VALUES(:k,:t) ON CONFLICT(k) DO UPDATE SET ts=:t WHERE away_seen.ts<:cut RETURNING k', { k, t: now(), cut: now() - 15 });
  if (hit.length && await underCap(s)) { const r = rows[Math.floor(Math.random() * rows.length)]; await reply(s, msg, pickRel(r.rel, r.gender, '')); }
  return true;
}

export async function onBusinessMessage(msg) {
  if (!msg?.business_connection_id || !msg.from || msg.sender_business_bot) return; // پیام خود ربات دوباره پردازش نشود
  const s = await selfByConn(msg.business_connection_id);
  if (!s || !await allowed(s.uid)) return;
  await aiBizNote(s, msg); // حافظهٔ کوتاه گفتگو برای فهم سطح رابطه
  if (!s.enabled && !(msg.from.id === s.uid && POWER_ON.includes(String(msg.text || '').trim()))) return; // فقط «سلف آن» وقتی خاموش است کار می‌کند
  const rights = rightsOf(s);
  if (msg.from.id === s.uid) { // پیام خروجی خود کاربر → دستورها یا استایل
    if (rights.can_reply && !msg.entities?.length && await ownerCommand(s, msg)) return;
    if (s.style && msg.text && !msg.entities?.length && !msg.reply_markup && rights.can_reply)
      await tg('editMessageText', { business_connection_id: s.conn, chat_id: msg.chat.id, message_id: msg.message_id, text: msg.text, entities: [{ type: s.style, offset: 0, length: msg.text.length }] });
    return;
  }
  if (msg.from.is_bot || !rights.can_reply) return;
  if (await relReply(s, msg)) return;
  const body = String(msg.text || msg.caption || '').trim().toLowerCase();
  if (s.ar_on && body) {
    const rows = await all('SELECT keyword,answer,exact FROM replies WHERE uid=:u', { u: s.uid });
    const hits = rows.filter(r => (r.exact ? body === r.keyword : body.includes(r.keyword)));
    if (hits.length) { if (await underCap(s)) await reply(s, msg, hits[Math.floor(Math.random() * hits.length)].answer); return; }
  }
  if (s.enabled && msg.chat.type === 'private' && await aiBizReply(s, msg, t => reply(s, msg, t), () => underCap(s))) return;
  if (s.away_on && s.away_text) {
    const k = `${s.uid}:${msg.chat.id}`;
    const hit = await all('INSERT INTO away_seen(k,ts) VALUES(:k,:t) ON CONFLICT(k) DO UPDATE SET ts=:t WHERE away_seen.ts<:cut RETURNING k', { k, t: now(), cut: now() - AWAY_GAP });
    if (hit.length && await underCap(s)) await reply(s, msg, s.away_text);
  }
}

// ───── ساعت با اکانت اختیاری مالک: نام و/یا بیو (بدون نیاز به Business) ─────
const fx = async () => (await get('SELECT * FROM acfx WHERE id=1')) || (await run('INSERT INTO acfx(id) VALUES(1)'), get('SELECT * FROM acfx WHERE id=1'));
const withTime = (base, time, max) => `${base ? base.slice(0, max - 8) + ' ' : ''}| ${time}`;
async function fxApply(f, time) {
  const args = {};
  const pre = await getS('fx_prefix', '');
  if (f.name_on) { args.first = f.first_name || '-'; args.last = time ? withTime(pre || f.last_name, time, 64) : f.last_name; }
  if (f.bio_on) args.about = time ? withTime(f.about, time, 70) : f.about;
  return Object.keys(args).length ? useAccount('profile', args) : { ok: true };
}
async function fxToggle(col) {
  const f = await fx(), turningOn = !f[col];
  if (turningOn) { // مقدار فعلی را نگه دار تا بعداً برگردد
    const read = await useAccount(col === 'name_on' ? 'me' : 'about');
    if (!read.ok) return read.error;
    if (col === 'name_on') await run('UPDATE acfx SET first_name=:f,last_name=:l WHERE id=1', { f: read.r.first, l: String(read.r.last).replace(SUFFIX, '').replace(HEAD_SUFFIX, '') });
    else await run('UPDATE acfx SET about=:a WHERE id=1', { a: String(read.r.about).replace(SUFFIX, '').replace(HEAD_SUFFIX, '') });
  } else {
    const back = await fxApply({ ...f, name_on: col === 'name_on' ? 1 : 0, bio_on: col === 'bio_on' ? 1 : 0 }, '');
    if (!back.ok) return back.error;
  }
  await run(`UPDATE acfx SET ${col}=:v,last='' WHERE id=1`, { v: turningOn ? 1 : 0 });
  if (turningOn) await fxTick();
  return null;
}
async function fxTick() {
  const f = await fx();
  if (!(f.name_on || f.bio_on) || !await loggedIn()) return false;
  const dot = (await getS('fx_mode', 'clock')) === 'dot' && f.name_on;
  let t;
  if (dot) { // حالت آنلاین/آفلاین: 🟢 / ⚫️ (حداقل ۲۰ ثانیه بین دو تغییر، مثل پایتون)
    const me = await useAccount('me'); if (!me.ok) return 'fast';
    t = me.r.online ? '🟢' : '⚫️';
    if (f.last !== t && Date.now() - Number(HOTFX.ts || 0) < 20000) return 'fast';
  } else t = fontize(clockText(), Number(await getS('fx_font', '0')));
  if (f.last !== t && (await fxApply(f, t)).ok) { HOTFX.ts = Date.now(); await run('UPDATE acfx SET last=:t WHERE id=1', { t }); }
  return dot ? 'fast' : true;
}
const HOTFX = { ts: 0 };
async function fxStop() { const f = await fx(); if (f.last) { await fxApply(f, ''); await run("UPDATE acfx SET last='' WHERE id=1"); } }
// ───── موتور زندهٔ اکانت (acct.js): نظرسنجی PV/گروه‌ها، دستورهای مالک، خوشامد، ری‌اکشن، جوین اجباری ─────
async function aclTick() { ownerTier = await tierOf(ownerId()); return acctTick({ pickRel, cap: () => TIER_CAP[ownerTier] ?? TIER_CAP.normal, openPanel: async () => { const [t, k] = await accountPanel(); await send(ownerId(), t, k); } }); }
let ownerTier = 'vip';
async function accountPanel() {
  // هر موتور زیرمجموعه متعلق به یک اکانت متصل است؛ پنل کامل آن اکانت باید Sender و Tabchi را هم نشان دهد.
  if (globalThis.__saghiSub?.()) return accountPanelLegacy();
  const ok = await loggedIn();
  if (!ok) {
    const [t0, k] = await accountView('s:home');
    k.inline_keyboard.push([btn('🔗 اتصال با Business (بدون شماره)', 's:biz')]);
    return [t0, k];
  }
  initPy({ tierOf, fx, fxToggle, fonts: FONTS });
  return pyHome();
}
async function accountPanelLegacy() {
  const [f, acc, tr] = [await fx(), await accountRow(), await tierOf(ownerId())];
  const aclOn = await flag('acl_on', '1'), paused = (await getS('acl_paused', '0')) === '1', pool = (await getS('rx_pool', '1')) !== '0';
  const n = async q => Number((await get(q)).n || 0);
  const [nr, nw, nt, ng] = [await n('SELECT COUNT(*) AS n FROM replies'), await n('SELECT COUNT(*) AS n FROM wgroups'), await n('SELECT COUNT(*) AS n FROM tjobs WHERE enabled=1'), await n('SELECT COUNT(*) AS n FROM gorders WHERE enabled=1')];
  const on = v => (v ? '🟢' : '⚪️'), capTxt = TIER_CAP[tr] >= 1e9 ? 'نامحدود' : TIER_CAP[tr];
  const lock = min => (hasTier(tr, min) ? '' : ' 🔒');
  const lines = [
    `📱 اکانت: 🟢 متصل <code>…${esc(String(acc.phone || '').slice(-4))}</code>`,
    `🏷 پلن: <b>${TIER_NAME[tr]}</b> · پاسخ در ساعت: ${capTxt}`,
    `${on(aclOn && !paused)} سلف${paused ? ' (مکث)' : ''} · ${on(f.name_on)} ساعت نام · ${on(f.bio_on)} ساعت بیو`,
    `💬 پاسخ‌ها: ${nr} · 🛰 گروه تحت نظر: ${nw} · 🃏 تبچی: ${nt} · 🎁 سفارش گیفت: ${ng}`,
    '', '⌨️ دستورها (در هر چت، پیام خودت): <code>پاسخ \'کلمه\' متن</code> · <code>تنظیم عشق</code> (روی ریپلای) · <code>تاس 4</code> · <code>سلف اف</code>/<code>سلف آن</code>',
    '🔒 = نیاز به پلن بالاتر. اکانت شخصی ممکن است از طرف تلگرام محدود شود؛ مسئولیت استفاده با خودت است.'];
  const rows = [
    [btn(aclOn ? '🟢 شنود پیام‌ها: روشن' : '⚪️ شنود پیام‌ها: خاموش', 's:acl', aclOn ? 'success' : ''), btn(paused ? '▶️ ادامهٔ سلف' : '⏸ مکث سلف', 's:acp', '')],
    [btn('💬 پاسخ‌های خودکار', 's:ar', ''), btn('✏️ خوشامد پیوی', 's:aclw', '')],
    [btn(`${on(f.name_on)} ساعت کنار نام`, 's:fx:name_on', ''), btn(`${on(f.bio_on)} ساعت در بیو`, 's:fx:bio_on', '')],
    [btn('🔤 فونت: ' + FONTS[Number(await getS('fx_font', '0'))][1], 's:fxf', ''), btn((pool ? '🟢' : '⚪️') + ' استخر ری‌اکشن بازار', 's:rxp', '')],
    [btn('🛰 گروه‌های تحت نظر', 's:wg:0', ''), btn('🔒 جوین اجباری PV' + lock('pro'), 's:pvg', '')],
    [btn('🃏 تبچی و فوروارد' + lock('promax'), 's:tb', ''), btn('📊 آنالیز گروه' + lock('pro'), 's:an:0', '')],
    [btn('🎁 خرید خودکار گیفت' + lock('vip'), 's:gf', ''), btn('📖 راهنما و پلن‌ها', 's:help', '')],
    [btn('🤖 هوش مصنوعی', 's:ai', ''), btn('👤 اکانت و خروج', 's:aci', '')],
    [btn('🔗 Business', 's:biz', '')],
    [btn('💎 کیف پول Gram', 'g:w', ''), btn('🛒 تمدید پلن', 'g:sh', '')],
    [btn('👑 مدیریت مالک', 's:own', 'success')]];
  return [panel('🧩 پنل سلف', lines), kb(...rows)];
}

// ───── پایش اشتراک (معادل self_extras.py: هشدار انقضا، گزارش روزانه، CSV، تمدید گروهی) ─────
const DAY = 86400, EXPIRY_DAYS = 3;
const daysLeft = u => Math.ceil((u - now()) / DAY);
/** کاربران دارای اشتراک زمان‌دار: [{uid,name,until,days}] کم‌ترین مانده اول */
export async function expiringUsers(days = EXPIRY_DAYS) {
  const rows = await all('SELECT uid,name,until FROM users WHERE allowed=1 AND until>:n ORDER BY until LIMIT 500', { n: now() });
  return rows.map(r => ({ ...r, days: daysLeft(r.until) })).filter(r => r.days <= days);
}
export async function reportText() {
  const t = now();
  const active = (await get('SELECT COUNT(*) AS n FROM users WHERE allowed=1 AND (until=0 OR until>:t)', { t })).n;
  const expired = (await get('SELECT COUNT(*) AS n FROM users WHERE allowed=1 AND until>0 AND until<=:t', { t })).n;
  const linked = (await get("SELECT COUNT(*) AS n FROM selfs WHERE conn<>''")).n;
  const soon = (await expiringUsers()).length;
  return panel('📊 گزارش سلف‌ساز', [`🟢 دارای اشتراک: ${active}`, `🔵 منقضی: ${expired}`, `🔗 متصل به اکانت: ${linked}`, `⏰ تا ${EXPIRY_DAYS} روز دیگر منقضی: ${soon}`]);
}
export async function csvText() {
  const rows = await all('SELECT u.uid,u.name,u.allowed,u.until,(SELECT COUNT(*) FROM selfs s WHERE s.uid=u.uid AND s.conn<>\'\') AS linked FROM users u WHERE u.allowed=1 ORDER BY u.until LIMIT 60');
  const q = v => `"${String(v ?? '').replace(/"/g, '""').replace(/[<>&]/g, '')}"`;
  return ['uid,name,days_left,linked', ...rows.map(r => [r.uid, q(r.name), r.until ? daysLeft(r.until) : '∞', r.linked].join(','))].join('\n');
}
/** همهٔ کاربران دارای اشتراک زمان‌دار را n روز تمدید می‌کند؛ تعداد را برمی‌گرداند. */
export async function extendAll(n) {
  const rows = await all('SELECT uid,until FROM users WHERE allowed=1 AND until>0');
  for (const r of rows) await run('UPDATE users SET until=:u WHERE uid=:i', { u: Math.max(r.until, now()) + n * DAY, i: r.uid });
  return rows.length;
}
const FEATURE = { x_expiry: ['⏰ هشدار انقضا', '1'], x_report: ['📊 گزارش روزانه', '1'] };
const featOn = async k => (await getS(k, FEATURE[k][1])) === '1';
async function jobs() {
  const owner = ownerId(), t = now();
  const timed = await get('SELECT uid FROM users WHERE allowed=1 AND until>:n LIMIT 1', { n: t });
  if (!timed) return false;
  if (owner && await featOn('x_expiry') && t - Number(await getS('x_expiry_last', '0')) >= DAY) {
    await putS('x_expiry_last', t);
    const list = await expiringUsers();
    if (list.length) {
      await send(owner, panel('⏰ اشتراک‌های نزدیک به پایان', list.slice(0, 30).map(r => `• <code>${r.uid}</code> ${esc(r.name)} — ${r.days} روز`)));
      for (const r of list.slice(0, 30)) await send(r.uid, `⏰ اشتراک سلف تو ${r.days} روز دیگر تمام می‌شود. برای تمدید به مالک ربات پیام بده.`);
    }
  }
  if (owner && await featOn('x_report') && t - Number(await getS('x_report_last', '0')) >= DAY) {
    await putS('x_report_last', t);
    await send(owner, await reportText());
  }
  return true;
}


// ───── ارسال از کانال/پیام به پیوی کاربران خودِ ربات (فقط کسانی که ربات را استارت کرده‌اند) ─────
const BC_BATCH = 25;
async function bcStep() {
  const j = await kvGet('bc:job');
  if (!j) return false;
  const users = await all('SELECT uid FROM users WHERE uid>:o ORDER BY uid LIMIT :n', { o: j.last, n: BC_BATCH });
  for (const u of users) {
    const r = await tg('copyMessage', { chat_id: u.uid, from_chat_id: j.from, message_id: j.mid });
    if (r.ok) j.sent++; else j.fail++;
    j.last = u.uid;
  }
  if (users.length < BC_BATCH) { await kvDel('bc:job'); if (ownerId()) await send(ownerId(), `📣 ارسال تمام شد: ${j.sent} موفق، ${j.fail} ناموفق (مسدود‌کرده یا ربات را ترک کرده).`); return false; }
  await kvSet('bc:job', j, 86400);
  return true;
}

// ───── ساعت (میزبان هر دقیقه صدا می‌زند) ─────
export async function tick() {
  if (globalThis.__saghiSub?.()) { // موتور یک اکانت: پایان اشتراک ⇒ خاموش
    const u = await get('SELECT until FROM users WHERE uid=:u', { u: ownerId() });
    if (u?.until && u.until < now()) { await putS('acl_on', '0'); return false; }
  }
  // هر بخش جدا؛ خطای یکی نباید پایش «پنل/دستورها» را قطع کند
  const safe = async (name, f) => { try { return await f(); } catch (e) { console.error('tick', name, e?.message || e); return false; } };
  // بعد از هر آپدیت (نسخهٔ تازه): وضعیت پایش پاک می‌شود تا اکانت بدون هیچ کاری از نو شروع کند
  const ver = String(globalThis.__saghiSubApi?.()?.ver || '');
  if (ver && (await getS('eng_ver', '')) !== ver) { await putS('eng_ver', ver); await putS('acl_state', ''); await kvDel('acl_wait'); await kvDel('acl_errnote'); }
  const acc = await safe('fx', fxTick), acl = await safe('acl', aclTick), tb = await safe('tb', tbTick), gf = await safe('gf', gfTick);
  if (!globalThis.__saghiSub?.()) await safe('subs', ensureSubs); // موتور اکانت‌های دیگر؛ هرگز پایش اکانت اصلی را معطل/قطع نکند
  const subs = (await jobs()) | 0, bcAgain = await bcStep();
  const rows = await all("SELECT * FROM selfs WHERE clock_on=1 AND conn<>'' ORDER BY clock_last LIMIT :n", { n: CLOCK_BATCH });
  const t = clockText();
  for (const s of rows) {
    if (!s.enabled || !rightsOf(s).can_edit_name || !await allowed(s.uid)) { await restore(s); await upd(s.uid, 'clock_on', 0); continue; }
    if (s.clock_last === t) continue;
    const r = await setName(s, t);
    if (r.ok) await upd(s.uid, 'clock_last', t);
  }
  if (acl === 'turbo') return 'turbo';
  if (acl === 'fast' || tb === 'fast' || gf === 'fast') return 'fast';
  if (acl === 'idle') return 'idle';
  return acc || bcAgain || !!subs || !!(await get("SELECT uid FROM selfs WHERE clock_on=1 AND conn<>'' LIMIT 1"));
}
async function restore(s) { if (s.conn && s.clock_last) await setName(s, ''); await upd(s.uid, 'clock_last', ''); }
export async function purge() { await accountPurge(); }
/** پیش از خاموش/حذف شدن ربات: نام‌ها به حالت اول برگردند. */
export async function cleanup() { await fxStop(); for (const s of await all("SELECT * FROM selfs WHERE clock_last<>'' LIMIT :n", { n: CLOCK_BATCH })) await restore(s); }

// ───── پنل داخل ربات ─────
const guideText = async () => {
  const me = await tg('getMe', {});
  const u = me.ok ? me.r.username : '';
  return [panel('🔗 وصل کردن سلف به اکانت', [
    '۱) تنظیمات تلگرام ← «Chat Automation» (یا Telegram Business ← Chatbots)',
    `۲) نام ربات را بنویس: <code>@${esc(u)}</code>`,
    '۳) چت‌هایی که سلف در آن‌ها کار کند را انتخاب کن و مجوزهای «پاسخ دادن» و «ویرایش نام» را روشن کن',
    'نیازی به شماره، کد ورود یا رمز نیست.'
  ]), me.ok && me.r.can_connect_to_business === false];
};
// داشبورد ریشهٔ مالک: پنل عملیاتی سلف + پنل کامل مدیریت کاربران/اشتراک‌ها در همان /start.
// /start مالک = پنل کنترل ربات (کاربران، پلن‌ها، اکانت‌ها). پنل خودِ هر اکانت جدا است (دستور «پنل» در تلگرامِ همان اکانت، یا دکمهٔ 🎛 در کارت اکانت).
async function ownerDashboard() {
  const [t, k] = await ownerMenu();
  const rows = [...(k?.inline_keyboard || [])];
  rows.push([btn('📱 انتخاب اکانت برای Sender و تبچی', 's:ol:0', 'success')]);
  rows.push([btn((await loggedIn()) ? '🎛 پنل اکانت اصلی' : '🔑 اتصال اکانت اصلی', 's:acc')]);
  return [t, kb(...rows)];
}
async function home(uid) {
  if (globalThis.__saghiSub?.()) { initPy({ tierOf, fx, fxToggle, fonts: FONTS }); return pyHome(); }
  if (isOwner(uid)) return ownerDashboard();
  return userHome(uid);
}
async function supportRow() { const v = await getS('support', ''); const u = /^@/.test(v) ? 'https://t.me/' + v.slice(1) : /^https?:/.test(v) ? v : ''; return [btn('📱 اکانت‌های من', 's:mya'), ...(u ? [btn('📣 پشتیبانی', '', '', u)] : [])]; }
async function bizHome(uid) {
  if (!await allowed(uid)) return bizPlans();
  const s = await selfOf(uid), owner = isOwner(uid) ? [btn('👑 مدیریت مالک', 's:own', 'success'), btn('🔑 اتصال اکانت', 's:acc')] : null;
  if (!s?.conn) {
    const [t, off] = await guideText();
    return [t + (off && isOwner(uid) ? '\n\n⚠️ <b>مالک:</b> در BotFather برای این ربات «Secretary Mode» (حالت منشی/Business) را روشن کن؛ وگرنه تلگرام اجازهٔ اتصال نمی‌دهد.' : ''), kb(...(isOwner(uid) ? [[btn('🔑 اتصال اکانت (روش اصلی سلف)', 's:acc', 'success')]] : []), [btn('🔄 بررسی اتصال', 's:home')], owner)];
  }
  const r = rightsOf(s), n = (await get('SELECT COUNT(*) AS n FROM replies WHERE uid=:u', { u: uid })).n;
  const on = v => (v ? '🟢' : '⚪️');
  const style = STYLES.find(x => x[0] === s.style)?.[1] || 'خاموش';
  const warn = [!r.can_reply ? '⚠️ مجوز «پاسخ دادن» روشن نیست.' : null, s.clock_on && !r.can_edit_name ? '⚠️ مجوز «ویرایش نام» روشن نیست.' : null];
  const tr = await tierOf(uid), lk = m => (isOwner(uid) || hasTier(tr, BIZ_MIN[m]) ? '' : '🔒 '), capTxt = TIER_CAP[tr] >= 1e9 ? 'نامحدود' : TIER_CAP[tr];
  return [panel('🧩 پنل سلف', [`🏷 پلن: ${TIER_NAME[tr]} (پاسخ در ساعت: ${capTxt})`, `${on(s.enabled)} سلف`, `${on(s.ar_on)} پاسخ خودکار (${n} مورد)`, `${on(s.away_on)} منشی`, `${on(s.clock_on)} ساعت کنار نام`, `✍️ استایل متن: ${style}`, ...warn]),
    kb([btn(s.enabled ? 'خاموش کردن سلف' : 'روشن کردن سلف', 's:t:enabled', s.enabled ? 'danger' : 'success')],
      [btn('💬 پاسخ‌های خودکار', 's:ar'), btn(s.ar_on ? 'خاموشی پاسخ' : 'روشنی پاسخ', 's:t:ar_on')],
      [btn(lk('away') + (s.away_on ? 'منشی: خاموش کن' : 'منشی: روشن کن'), 's:t:away_on'), btn(lk('away') + '📝 متن منشی', 's:away')],
      [btn(lk('clock') + (s.clock_on ? 'ساعت: خاموش کن' : '🕐 ساعت: روشن کن'), 's:clock'), btn(lk('style') + '✍️ استایل', 's:style')],
      [btn(lk('ai') + '🤖 هوش مصنوعی', 's:ai'), btn('💎 کیف پول Gram', 'g:w')],
      [btn('🛒 تمدید / ارتقای پلن', 's:ubiz'), ...(isOwner(uid) ? [] : [btn('🔙 پنل ربات', 's:home', 'danger')])],
      owner)];
}
async function arView(uid, page = 0) {
  const all_ = await all('SELECT id,keyword,answer,exact,mode,loc FROM replies WHERE uid=:u ORDER BY id', { u: uid }), PP = 8, rows = all_.slice(page * PP, page * PP + PP);
  const nav = []; if (page > 0) nav.push(btn('⬅️', `s:ar:${page - 1}`)); if ((page + 1) * PP < all_.length) nav.push(btn('➡️', `s:ar:${page + 1}`));
  return [panel('💬 پاسخ‌های خودکار', rows.map((r, i) => `${page * PP + i + 1}) <b>${esc(r.keyword)}</b> ← ${esc(r.answer.slice(0, 40))} [${MODE_T[ruleMode(r)]}|${LOC_T[r.loc] || LOC_T.all}]`), `افزودن: <code>پاسخ 'سلام' سلام خوبی</code> | حذف: <code>حذف پاسخ 'سلام'</code> (در هر چتی بنویس)\nسقف: ${HOUR_CAP} پاسخ در ساعت`),
    kb([btn('➕ افزودن', 's:add', 'success')], ...rows.map((r, i) => [btn(`✏️ ${page * PP + i + 1}) ${MODE_T[ruleMode(r)]}`, `s:rule:${r.id}`), btn(`🗑 حذف ${page * PP + i + 1}`, `s:del:${r.id}`, 'danger')]), ...(nav.length ? [nav] : []), [btn('بازگشت', 's:home')])];
}

export async function onMessage(m) {
  if (m.chat?.type !== 'private' || !m.from) return;
  if (await consentMessage(m)) return; // فقط دو دستور رضایت/لغو برای کاربران عادی باز است
  if (m.from.id !== ownerId()) { if (/^\/start(?:\s|$)/i.test(String(m.text || ''))) await send(m.chat.id, '🔒 این ربات خصوصی است؛ برای عضویت اختیاری در پیام‌رسانی فقط /consent را بزن.'); return; }
  if (await accountMessage(m)) return;
  const uid = m.from.id, text = String(m.text || '').trim(), state = await kvGet(`st:${uid}`);
  await run('INSERT INTO users(uid,name,ts) VALUES(:u,:n,:t) ON CONFLICT(uid) DO UPDATE SET name=:n', { u: uid, n: String(m.from.first_name || '').slice(0, 60), t: now() });
  if (/^\/start g\d+$/.test(text)) await gramRef(uid, Number(text.slice(8)), m.from.first_name || '');
  if (await gramMessage(m, state)) return;
  if (await ownerMessage(m, state)) return;
  if (await accsMessage(m)) return;
  if (!text.startsWith('/') && !state && !globalThis.__saghiSub?.()) { // متنِ ادامهٔ یک پنلِ اکانت (مثلاً کلمهٔ پاسخ خودکار) به موتور همان اکانت می‌رود
    const sid = Number(await kvGet(`ssub:${uid}`) || 0), api = globalThis.__saghiSubApi?.();
    if (sid && api) { try { await api.deliver(sid, { msg: m }); return; } catch { /* به خانه */ } }
  }
  if (text.startsWith('/') || !state) { await kvDel(`st:${uid}`); const [t, k] = await home(uid); return void await send(m.chat.id, t, k); }
  if (state?.a === 'bc' && isOwner(uid)) {
    await kvDel(`st:${uid}`);
    const total = (await get('SELECT COUNT(*) AS n FROM users')).n;
    await kvSet('bc:job', { from: m.chat.id, mid: m.message_id, last: 0, sent: 0, fail: 0 }, 86400);
    return void await send(m.chat.id, `📣 ارسال شروع شد برای ${total} کاربر (حدود ${BC_BATCH} نفر در دقیقه).`);
  }
  if (!text) return void await send(m.chat.id, 'فقط متن بفرست.');
  if (state.a === 'grant' || state.a === 'revoke') {
    if (!isOwner(uid)) return;
    const parts = text.toLowerCase().split(/\s+/).filter(Boolean), id = Number(parts[0]);
    const tierWord = parts.find((x, i) => i > 0 && TIERS.includes(x)), tier = tierWord || null;
    const dRaw = parts[1] && !TIERS.includes(parts[1]) ? parts[1] : '0', days = Number(dRaw.replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
    if (!Number.isSafeInteger(id) || id <= 0 || !Number.isInteger(days) || days < 0 || days > 3650 || (parts.length > 3)) return void await send(m.chat.id, 'قالب: <code>آیدی تعدادروز پلن</code> — پلن: normal / pro / promax / vip (خالی = normal، روز خالی = دائمی). مثال: <code>123456 30 pro</code>');
    await run('INSERT INTO users(uid,allowed,until,ts,tier) VALUES(:u,:a,:un,:t,:tr) ON CONFLICT(uid) DO UPDATE SET allowed=:a,until=:un,ts=:t,tier=CASE WHEN :a=1 THEN :tr ELSE tier END', { u: id, a: state.a === 'grant' ? 1 : 0, un: state.a === 'grant' && days ? now() + days * 86400 : 0, t: now(), tr: tier || 'normal' });
    await kvDel(`st:${uid}`);
    if (state.a === 'grant') await send(id, '✅ دسترسی سلف برایت فعال شد: /start');
    const [t, k] = await ownerMenu(); return void await send(m.chat.id, t, k);
  }
  if (state.a === 'extall') {
    if (!isOwner(uid)) return;
    const n = Number(text.replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
    if (!Number.isInteger(n) || n < 1 || n > 365) return void await send(m.chat.id, 'یک عدد صحیح بین ۱ تا ۳۶۵ بفرست.');
    await kvDel(`st:${uid}`);
    const c = await extendAll(n);
    await send(m.chat.id, `✅ ${c} اشتراک ${n} روز تمدید شد.`);
    const [t, k] = await ownerMenu(); return void await send(m.chat.id, t, k);
  }
  if (await tbMessage(m, state)) return;
  if (await aiMessage(m, state)) return;
  if (await reportMessage(m, state)) return;
  if (await pyMessage(m, state)) return;
  if (await acctMessage(m, state)) return;
  if (await gfMessage(m, state)) return;
  if (state.a === 'aclw' && isOwner(uid)) { await putS('acl_welcome', text === 'خاموش' ? '' : text.slice(0, 1000)); await kvDel(`st:${uid}`); const [t, k] = await accountPanel(); return void await send(m.chat.id, t, k); }
  if (!await allowed(uid)) return;
  if (state.a === 'kw') { await kvSet(`st:${uid}`, { a: 'ans', kw: text.toLowerCase().slice(0, 100) }); return void await send(m.chat.id, 'حالا جوابی که باید فرستاده شود را بنویس.'); }
  if (state.a === 'ans') {
    const n = (await get('SELECT COUNT(*) AS n FROM replies WHERE uid=:u', { u: uid })).n;
    if (n >= MAX_REPLIES) return void await send(m.chat.id, `حداکثر ${MAX_REPLIES} پاسخ.`);
    await run('INSERT INTO replies(uid,keyword,answer) VALUES(:u,:k,:a)', { u: uid, k: state.kw, a: text.slice(0, 1000) });
    await kvDel(`st:${uid}`); const [t, k] = await arView(uid); return void await send(m.chat.id, t, k);
  }
  if (state.a === 'away' && await selfOf(uid)) { await upd(uid, 'away_text', text.slice(0, 1000)); await kvDel(`st:${uid}`); const [t, k] = await home(uid); return void await send(m.chat.id, t, k); }
}

/** حالت inline: مالک در هر چت «پنل» را می‌زند، پنل در همان چت باز می‌شود. فقط برای مالک. */
export async function onInlineQuery(iq) {
  if (iq.from.id !== ownerId()) return void await tg('answerInlineQuery', { inline_query_id: iq.id, results: [], cache_time: 0, is_personal: true });
  initPy({ tierOf, fx, fxToggle, fonts: FONTS });
  const [text, reply_markup] = await accountPanel();
  await tg('answerInlineQuery', { inline_query_id: iq.id, cache_time: 0, is_personal: true,
    results: [{ type: 'article', id: 'panel', title: '🤖 پنل سلف', description: 'باز کردن پنل در همین چت', input_message_content: { message_text: text, parse_mode: 'HTML', disable_web_page_preview: true }, reply_markup }] });
}
export async function onCallback(q) {
  if (q.from?.id !== ownerId()) { await answer(q, '🔒 این ربات خصوصی است.', true); return; }
  if (q.inline_message_id && !q.message) q.message = { chat: { id: q.from.id }, message_id: 0, inline: q.inline_message_id };
  if (q.data === 'ac:logout' && isOwner(q.from.id)) { await fxStop(); await run('UPDATE acfx SET name_on=0,bio_on=0 WHERE id=1'); }
  if (q.data === 's:rxp' && isOwner(q.from.id)) { await putS('rx_pool', (await getS('rx_pool', '1')) === '0' ? '1' : '0'); await answer(q); const [t, k] = await ownerMenu(); await edit(q, t, k); return; }
  if (await accountCallback(q)) return;
  if (await reportCallback(q)) return;
  initPy({ tierOf, fx, fxToggle, fonts: FONTS });
  if (await pyCallback(q)) return;
  if (await helpCallback(q, { tierOf })) return;
  if (await gramCallback(q)) return;
  if (await userCallback(q)) return;
  if (await ownerCallback(q)) return;
  if (await gfCallback(q, { tierOf })) return;
  if (await aiPendingCb(q, allowed)) return;
  if (await aiCallback(q, uid => (isOwner(uid) ? accountPanel() : home(uid)), async uid => (await allowed(uid)) && (isOwner(uid) || !!globalThis.__saghiSub?.() || hasTier(await tierOf(uid), BIZ_MIN.ai)))) return;
  if (await acctCallback(q, { panel: accountPanel, tierOf })) return;
  if (await tbCallback(q, { tierOf })) return;
  const uid = q.from.id, [, act, ...argv] = String(q.data || '').split(':'), arg = argv.join(':');
  const show = async view => { const [t, k] = await view; await edit(q, t, k); };
  if (['own', 'pub', 'grant', 'revoke', 'xf', 'rep', 'csv', 'extall', 'bc'].includes(act)) {
    if (!isOwner(uid)) return void await answer(q, 'فقط مالک.', true);
    await answer(q);
    if (act === 'pub') await toggle('public');
    if (act === 'xf' && FEATURE[arg]) await toggle(arg, FEATURE[arg][1]);
    if (act === 'bc') { await kvSet(`st:${uid}`, { a: 'bc' }); return void await send(q.message.chat.id, 'پیامی را که می‌خواهی برسد اینجا بفرست یا از کانالت فوروارد کن. فقط به کسانی می‌رسد که این ربات را استارت کرده‌اند.'); }
    if (act === 'rep') return void await send(q.message.chat.id, await reportText());
    if (act === 'csv') return void await send(q.message.chat.id, `<pre>${esc(await csvText())}</pre>`);
    if (act === 'extall') { await kvSet(`st:${uid}`, { a: 'extall' }); return void await send(q.message.chat.id, 'چند روز به همهٔ اشتراک‌های زمان‌دار اضافه شود؟ (عدد ۱ تا ۳۶۵)'); }
    if (act === 'grant' || act === 'revoke') { await kvSet(`st:${uid}`, { a: act }); return void await send(q.message.chat.id, act === 'grant' ? 'آیدی، تعداد روز و پلن را بفرست (مثل <code>123456 30 pro</code>؛ پلن‌ها: normal, pro, promax, vip؛ بدون روز = دائمی).' : 'آیدی عددی را بفرست.'); }
    if (act === 'xf') return show(toolsView());
    return show(ownerMenu());
  }
  if (act === 'fxf') {
    if (!isOwner(uid)) return void await answer(q, 'فقط سازندهٔ ربات.', true);
    await putS('fx_font', String((Number(await getS('fx_font', '0')) + 1) % FONTS.length)); await run("UPDATE acfx SET last='' WHERE id=1"); await answer(q); return show(accountPanel());
  }
  if (act === 'acl' || act === 'aclw') {
    if (!isOwner(uid)) return void await answer(q, 'فقط سازندهٔ ربات.', true);
    if (act === 'acl') { if (!await flag('acl_on', '1')) await putS('acl_state', ''); await toggle('acl_on', '1'); await answer(q); return show(accountPanel()); }
    await kvSet(`st:${uid}`, { a: 'aclw' }); await answer(q);
    return void await send(q.message.chat.id, 'متن خوشامد را بفرست؛ به هر کسی که اولین بار در پیوی اکانتت پیام می‌دهد یک‌بار فرستاده می‌شود. برای خاموش‌کردن بنویس: <code>خاموش</code>');
  }
  if (act === 'aci') { if (!isOwner(uid)) return void await answer(q, 'فقط سازندهٔ ربات.', true); await answer(q); return show(accountView('s:acc')); }
  if (act === 'acc' || act === 'fx') {
    if (!isOwner(uid)) return void await answer(q, 'ورود اکانت فقط برای سازندهٔ ربات است.', true);
    if (act === 'fx' && (arg === 'name_on' || arg === 'bio_on')) {
      const error = await fxToggle(arg);
      await answer(q, error ? `ناموفق: ${error}`.slice(0, 190) : '', !!error);
    } else await answer(q);
    return show(accountPanel());
  }
  if (!await allowed(uid)) return void await answer(q, 'دسترسی نداری.', true);
  const s = await selfOf(uid);
  if (act === 'home') { await answer(q); return show(home(uid)); }
  if (act === 'biz') { await answer(q); return show(bizHome(uid)); }
  if (!s) return void await answer(q, 'اول سلف را به اکانتت وصل کن.', true);
  const need = act === 'away' || (act === 't' && arg === 'away_on') ? BIZ_MIN.away : act === 'clock' ? BIZ_MIN.clock : act === 'style' ? BIZ_MIN.style : null;
  if (need && !isOwner(uid) && !hasTier(await tierOf(uid), need)) return void await answer(q, `🔒 این قابلیت از پلن ${TIER_NAME[need]} به بالاست.`, true);
  if (act === 't' && ['enabled', 'ar_on', 'away_on'].includes(arg)) {
    if (arg === 'away_on' && !s.away_on && !s.away_text) return void await answer(q, 'اول «متن منشی» را بنویس.', true);
    await upd(uid, arg, s[arg] ? 0 : 1);
    if (arg === 'enabled' && s.enabled) { await restore(s); await upd(uid, 'clock_on', 0); }
    await answer(q); return show(home(uid));
  }
  if (act === 'clock') {
    if (!s.clock_on && !rightsOf(s).can_edit_name) return void await answer(q, 'در تنظیمات اتصال، مجوز «ویرایش نام» را روشن کن.', true);
    if (!s.clock_on && !s.enabled) return void await answer(q, 'اول سلف را روشن کن.', true);
    await upd(uid, 'clock_on', s.clock_on ? 0 : 1);
    if (s.clock_on) await restore(s); else { const t = clockText(); if ((await setName(s, t)).ok) await upd(uid, 'clock_last', t); }
    await answer(q); return show(home(uid));
  }
  if (act === 'style') {
    const i = STYLES.findIndex(x => x[0] === s.style);
    await upd(uid, 'style', STYLES[(i + 1) % STYLES.length][0]);
    await answer(q); return show(home(uid));
  }
  if (act === 'away') { await kvSet(`st:${uid}`, { a: 'away' }); await answer(q); return void await send(q.message.chat.id, `متن منشی را بفرست.${s.away_text ? `\n\nمتن فعلی: ${esc(s.away_text)}` : ''}`); }
  if (act === 'ar') { await answer(q); return show(arView(uid, Number(arg) || 0)); }
  if (act === 'rule') { await answer(q); return show([`✏️ تنظیم پاسخ — حالت و مکان را بزن:`, ruleKb(Number(arg))]); }
  if (act === 'rmo' || act === 'rlo') { const [id, v] = String(arg).split(':'); if (act === 'rmo' && MODE_T[v]) await run('UPDATE replies SET mode=:v WHERE id=:i AND uid=:u', { v, i: Number(id), u: uid }); if (act === 'rlo' && LOC_T[v]) await run('UPDATE replies SET loc=:v WHERE id=:i AND uid=:u', { v, i: Number(id), u: uid }); await answer(q, 'ذخیره شد'); return; }
  if (act === 'add') { await kvSet(`st:${uid}`, { a: 'kw' }); await answer(q); return void await send(q.message.chat.id, 'کلمه یا جمله‌ای که باید به آن جواب داده شود را بفرست.'); }
  if (act === 'del') { await run('DELETE FROM replies WHERE id=:i AND uid=:u', { i: Number(arg), u: uid }); await answer(q); return show(arView(uid)); }
  await answer(q);
}

/** تحویل اشتراک خریداری‌شده از بازار مادر: { uid, tier, days } → پلن را به همان کاربر می‌دهد (اگر پلن فعلی بالاتر باشد رد می‌شود). */
export async function deliver(p) {
  if (p.consentList) return { uids: (await all('SELECT uid FROM dm_consents WHERE enabled=1', {})).map(x => Number(x.uid)) };
  if (p.msg) { const f = p.msg.from; if (f) f.id = ownerId(); await onMessage(p.msg); return { ok: true }; }
  if (p.panel) { const [t, k] = await accountPanel(); await send(Number(p.panel), t, k); return { ok: true }; }
  if (p.acct) { const out = await useAccount(String(p.acct.op), p.acct.args || {}); return out.ok ? { ok: true, r: out.r } : { ok: false, error: out.error }; }
  if (p.pool) {
    const n = Number((await get("SELECT COUNT(*) AS n FROM accs WHERE ready=1 AND session<>'' AND (until=0 OR until>:t)", { t: now() }))?.n || 0);
    return { ready: (await loggedIn()) || n > 0, share: (await getS('rx_pool', '1')) !== '0' };
  }
  if (p.probe) {
    if ((await getS('rx_pool', '1')) === '0') throw new Error('POOL_OFF');
    const pooled = await usePoolAccount('reactions', { chat: String(p.probe.chat), msg: Number(p.probe.msg) });
    const out = pooled.ok || /FLOOD_WAIT|PEER_FLOOD/.test(String(pooled.error || '')) ? pooled : await useAccount('reactions', { chat: String(p.probe.chat), msg: Number(p.probe.msg) });
    if (!out.ok) throw new Error(out.error);
    return { plain: out.r.plain || [], custom: out.r.custom || [] };
  }
  if (p.react) {
    if ((await getS('rx_pool', '1')) === '0') throw new Error('POOL_OFF');
    const args = { chat: String(p.react.chat), msg: Number(p.react.msg), ...(p.react.custom ? { custom: String(p.react.custom) } : { emoji: String(p.react.emoji) }) };
    const pooled = await usePoolAccount('react', args);
    const out = pooled.ok || /FLOOD_WAIT|PEER_FLOOD/.test(String(pooled.error || '')) ? pooled : await useAccount('react', args);
    if (!out.ok) throw new Error(out.error);
    return { ok: true };
  }
  const uid = Number(p.uid), days = Number(p.days), tier = String(p.tier || 'normal');
  if (!Number.isSafeInteger(uid) || uid <= 0 || !Number.isInteger(days) || days < 1 || days > 3650 || !TIERS.includes(tier)) throw new Error('درخواست تحویل نامعتبر است.');
  const cur = await get('SELECT allowed,until,tier FROM users WHERE uid=:u', { u: uid });
  const active = cur && cur.allowed && (cur.until === 0 || cur.until > now());
  if (active && TIERS.indexOf(tier) < TIERS.indexOf(cur.tier || 'normal')) throw new Error(`اشتراک فعلی (${TIER_NAME[cur.tier]}) بالاتر از این پلن است.`);
  const base = active && cur.until ? cur.until : now();
  const until = active && cur.until === 0 ? 0 : base + days * 86400;
  await run('INSERT INTO users(uid,allowed,until,ts,tier) VALUES(:u,1,:un,:t,:tr) ON CONFLICT(uid) DO UPDATE SET allowed=1,until=:un,ts=:t,tier=:tr', { u: uid, un: until, t: now(), tr: tier });
  try { await send(uid, `🎉 اشتراک ${TIER_NAME[tier]} فعال شد${until ? ` تا ${new Date(until * 1000).toISOString().slice(0, 10)}` : ''}. برای شروع این ربات را باز کن و سلف را به اکانتت وصل کن.`); } catch { /* ربات را استارت نکرده */ }
  return { until, tier };
}
