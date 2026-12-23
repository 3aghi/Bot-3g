// موتور زندهٔ اکانت واردشده (معادل self_engine.py پایتون): دستورهای مالک در هر چت، پاسخ خودکار، منشی، خوشامد PV و گروه،
// ری‌اکشن خودکار روی افراد، رابطه (عشق/دشمن/رفیق) و جوین اجباری PV. نظرسنجی هر ~۱۵ ثانیه (PV و گروه‌های ساده + ابرگروه‌های تحت نظر).
// آنالیز، اسکن Premium/Gift و سندر در acct_ui.js هستند؛ اجرای تلگرامی آن‌ها به عملیات متناظر SDK اکانت متصل است.
import { tg, ownerId, all, get, run, now, esc, send, btn, kb, flag, kvGet, kvSet, kvDel, getS, putS } from './kit.js';
import { useAccount, loggedIn, accountRow } from './account.js';
import { aiReply, aiAcctNote } from './ai_self.js';

const FA = t => String(t).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
const RE_REPLY = /^پاسخ\s+['"«“‘](.+?)['"»”’]\s+([\s\S]+)$/;
const RE_DELREPLY = /^حذف\s+پاسخ\s+['"«“‘](.+?)['"»”’]\s*$/;
const RE_DICE = /^تاس\s*([1-6۱-۶])$/;
const RE_REACT = /^ری\s?اکشن\s+(\S+)$/;
const POWER_ON = ['سلف آن', 'سلف ان', 'سلف فعال'], POWER_OFF = ['سلف اف', 'سلف خاموش'];
const REL_SET = { 'تنظیم عشق': 'love', 'تنظیم دشمن': 'enemy', 'تنظیم رفیق': 'friend' }, REL_DEL = { 'حذف عشق': 'love', 'حذف دشمن': 'enemy', 'حذف رفیق': 'friend' };
const REL_FA = { love: 'عشق', enemy: 'دشمن', friend: 'رفیق' };
const GENDERS = { 'پسر': 'male', 'دختر': 'female', 'پت': 'pet' };
const AWAY_GAP = 6 * 3600, MAX_REPLIES = 40, MAX_GROUPS = 10;
export const MODE_T = { contains: '🔍 جستجو', exact: '💬 معمولی', reply_only: '↩️ ریپلای' }, LOC_T = { all: '🌐 همه‌جا', groups: '👥 گروه‌ها', pvs: '👤 پیوی‌ها', chat: '📌 همین‌جا' };
export const ruleMode = r => r.mode || (r.exact ? 'exact' : 'contains');
export const ruleKb = id => kb([...Object.entries(MODE_T).map(([k, v]) => btn(v, `s:rmo:${id}:${k}`, ''))], [...Object.entries(LOC_T).map(([k, v]) => btn(v, `s:rlo:${id}:${k}`, ''))], [btn('✅ تمام', 's:ar', 'success')]);
export const SCOPES = [['all', 'همه‌جا'], ['g', 'فقط گروه‌ها'], ['pv', 'فقط پیوی‌ها']];

/** شناسهٔ تلگرامِ خودِ اکانتِ واردشده (ممکن است با مالک ربات فرق کند: اکانت دوم). کش با شماره. */
export async function meId() {
  const fixed = Number(globalThis.__saghiMe?.() || 0); if (fixed) return fixed;
  const c = String(await getS('acct_me', '')), id = c.split('|').pop(); // هویت = آیدی عددی؛ فقط با ورود/خروج پاک می‌شود
  if (id && Number(id) > 0) return Number(id);
  const r = await useAccount('me', {});
  if (!r.ok || !r.r?.id) return Number(id) || 0;
  await putS('acct_me', String(r.r.id)); return Number(r.r.id);
}
const note = text => send(ownerId(), text); // تأیید دستورها در پیوی ربات؛ چت‌ها شلوغ نمی‌شوند
async function capOk(cap) {
  const h = Math.floor(now() / 3600), c = (await kvGet('acl_cnt')) || { h, n: 0 };
  if (c.h !== h) { c.h = h; c.n = 0; }
  if (c.n >= cap) return false;
  c.n++; await kvSet('acl_cnt', c, 7200); return true;
}

export async function watched() { return all('SELECT * FROM wgroups ORDER BY id', {}); }
export async function pvGateCfg() { return { on: (await getS('pv_on', '0')) === '1', chan: await getS('pv_chan', ''), text: await getS('pv_text', '') }; }

// ───── آدرس‌دهی چت‌ها ─────
const peerOfMsg = (m, wg, hashes) => m.chat === 0 ? { k: 'u', id: String(m.uid), h: hashes.get(m.uid)?.h || '0' } : { k: m.k, id: m.cid, h: wg?.h || m.h || '0' };
async function userInfo(uid, hashes) { return hashes.get(uid) || (await kvGet(`aclh:${uid}`)) || null; }

const plainText = h => String(h || '').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
async function say(t, text, reply) { return useAccount('say', { k: t.k, id: t.id, h: t.h, text, ...(reply ? { reply } : {}) }); }

// ───── دستورهای مالک (پیام خروجی خود اکانت) ─────
async function ownerCmd(m, t, hashes, deps) {
  const text = String(m.text || '').trim(); if (!text) return;
  // پاسخ دستورها همان‌جا (گروه/پیام‌های ذخیره‌شده/هر چت) می‌آید، نه پیوی ربات
  const note = async txt => { const r = await say(t, plainText(txt)); if (!r.ok) await send(ownerId(), txt); return r; };
  const del = () => useAccount('del', { k: t.k, id: t.id, h: t.h, ids: [m.id] });
  const target = async () => { if (!m.reply) return null; const r = await useAccount('who', { k: t.k, id: t.id, h: t.h, msg: m.reply }); return r.ok && r.r.from && !r.r.bot ? r.r : null; };
  if (POWER_ON.includes(text) || POWER_OFF.includes(text)) { await putS('acl_paused', POWER_OFF.includes(text) ? '1' : '0'); await del(); return void await note(POWER_OFF.includes(text) ? '⚪️ سلف خاموش شد (فقط دستورها کار می‌کنند).' : '🟢 سلف روشن شد.'); }
  if (['پنل', '/panel', 'panel'].includes(text)) {
    let un = await kvGet('botun'), bid = await kvGet('botid'); let me = null;
    if (!un || !bid) { me = await tg('getMe', {}); un = me.ok ? me.r.username : ''; bid = me.ok ? me.r.id : ''; if (un) { await kvSet('botun', un, 86400); await kvSet('botid', bid, 86400); } }
    // «پنل» داخل چتِ خود ربات: همان پنل کنترل ربات کافی است؛ پنل اکانت هم‌زمان نیاید
    if (t.k === 'u' && bid && String(t.id) === String(bid)) return;
    const pcP = kvSet('pchat', { k: t.k, id: t.id, h: t.h }, 3600); // موازی با باز کردن پنل
    const r = un ? await useAccount('inline', { k: t.k, id: t.id, h: t.h, bot: un, delIds: [m.id], query: globalThis.__saghiSub?.() ? `panel~${globalThis.__saghiSub()}` : 'panel' }) : { ok: false, error: 'NO_BOT' };
    await pcP;
    if (!r.ok) {
      me = await tg('getMe', {});
      // تشخیص دقیق: آیا inline روشن است؟ آیا webhook نوع inline_query را می‌گیرد؟
      const wi = await tg('getWebhookInfo', {}), allowed = wi.ok ? (wi.r.allowed_updates || []) : null;
      const diag = [`inline روشن: ${me.ok ? (me.r.supports_inline_queries ? 'بله' : 'خیر') : '؟'}`, `webhook inline_query: ${allowed === null ? '؟' : (!allowed.length || allowed.includes('inline_query')) ? 'بله' : 'خیر (در ربات مادر «به‌روزرسانی همه» بزن)'}`, `ربات: @${me.ok ? me.r.username : '؟'}`].join(' | ');
      if (deps?.openPanel) await deps.openPanel();
      await note(`⚠️ پنل در همین چت باز نشد.\nخطا: ${esc(String(r.error || '').slice(0, 300))}\n${diag}\nفعلاً پنل در پیوی ربات آمد.`);
    }
    return;
  }
  if (/^حذف\s*لینک(?:\s*|‌)?(?:ها|ا)?$/.test(text) && m.chat === 0 && m.uid === await meId()) {
    await del(); await note('⏳ در حال پاک‌کردن پیام‌های لینک‌دار پیام‌های ذخیره‌شده…');
    const r = await useAccount('delLinks', {});
    return void await note(r.ok ? `🧹 ${r.r.deleted} پیام لینک‌دار از ${r.r.scanned} پیام بررسی‌شده پاک شد.${r.r.flood ? ` (تلگرام ${r.r.flood} ثانیه محدودیت داد؛ بعداً دوباره بزن)` : ''}` : `⚠️ پاک‌کردن ناموفق: ${esc(String(r.error).slice(0, 120))}`);
  }
  const mr = RE_REPLY.exec(text);
  if (mr) {
    await del();
    if ((await get('SELECT COUNT(*) AS n FROM replies WHERE uid=:u', { u: ownerId() })).n >= MAX_REPLIES) return void await note(`حداکثر ${MAX_REPLIES} پاسخ.`);
    await run('INSERT INTO replies(uid,keyword,answer,mode,loc,loc_chat) VALUES(:u,:k,:a,\'contains\',\'all\',:c)', { u: ownerId(), k: mr[1].trim().toLowerCase().slice(0, 100), a: mr[2].trim().slice(0, 1000), c: String(t.id) });
    const row = await get('SELECT id FROM replies WHERE uid=:u ORDER BY id DESC LIMIT 1', { u: ownerId() });
    return void await send(ownerId(), `✅ پاسخ «${esc(mr[1].trim())}» ثبت شد. حالت و مکان را انتخاب کن (پیش‌فرض: 🔍 جستجو + 🌐 همه‌جا):`, ruleKb(row.id));
  }
  const md = RE_DELREPLY.exec(text);
  if (md) {
    const k = md[1].trim().toLowerCase(), c = (await get('SELECT COUNT(*) AS n FROM replies WHERE uid=:u AND keyword=:k', { u: ownerId(), k })).n;
    await run('DELETE FROM replies WHERE uid=:u AND keyword=:k', { u: ownerId(), k }); await del();
    return void await note(c ? `🗑 ${c} پاسخ برای «${esc(md[1].trim())}» حذف شد.` : `پاسخی با متن «${esc(md[1].trim())}» پیدا نشد.`);
  }
  const dm = RE_DICE.exec(text);
  if (dm) {
    const want = Number(FA(dm[1])); await del(); const wrong = []; let got = false;
    for (let i = 0; i < 12 && !got; i++) {
      const r = await useAccount('dice', { k: t.k, id: t.id, h: t.h }); if (!r.ok) break;
      if (r.r.value === want) got = true; else if (r.r.mid) wrong.push(r.r.mid);
    }
    if (wrong.length) await useAccount('del', { k: t.k, id: t.id, h: t.h, ids: wrong });
    if (!got) await note(`⚠️ عدد ${want} نیامد؛ دوباره امتحان کن.`);
    return;
  }
  const rx = RE_REACT.exec(text);
  if (rx || text === 'حذف ری اکشن' || text === 'حذف ریاکشن') {
    await del(); const u = await target();
    if (!u) return void await note('⚠️ این دستور را باید روی پیام یک کاربر «ریپلای» کنی.');
    if (!rx) { await run('DELETE FROM areact WHERE target=:t', { t: u.from }); return void await note('✅ ری‌اکشن خودکار حذف شد.'); }
    await run('INSERT INTO areact(target,emoji) VALUES(:t,:e) ON CONFLICT(target) DO UPDATE SET emoji=:e', { t: u.from, e: rx[1].slice(0, 8) });
    return void await note(`✅ روی پیام‌های ${esc(u.name || u.from)} ری‌اکشن ${rx[1]} زده می‌شود.`);
  }
  const setKey = Object.keys(REL_SET).find(k => text === k || text.startsWith(k + ' ')), delKey = Object.keys(REL_DEL).find(k => text === k);
  if (setKey || delKey) {
    await del(); const u = await target();
    if (!u) return void await note('⚠️ این دستور را باید روی پیام یک کاربر «ریپلای» کنی.');
    if (delKey) { await run('DELETE FROM rels WHERE uid=:u AND target=:t AND rel=:r', { u: ownerId(), t: u.from, r: REL_DEL[delKey] }); return void await note('✅ از لیست حذف شد.'); }
    const rel = REL_SET[setKey], gender = GENDERS[text.slice(setKey.length).trim()] || 'male';
    if ((await get('SELECT COUNT(*) AS n FROM rels WHERE uid=:u', { u: ownerId() })).n >= 100) return void await note('حداکثر ۱۰۰ رابطه.');
    await run('DELETE FROM rels WHERE uid=:u AND target=:t AND rel=:r', { u: ownerId(), t: u.from, r: rel });
    await run('INSERT INTO rels(uid,target,rel,gender,name) VALUES(:u,:t,:r,:g,:n)', { u: ownerId(), t: u.from, r: rel, g: gender, n: String(u.name || '').slice(0, 60) });
    return void await note(`✅ ${esc(u.name || u.from)} حالا «${REL_FA[rel]}» است.`);
  }
  if (text === 'معاف' && m.chat === 0) { await del(); await run('INSERT INTO pvx(uid) VALUES(:u) ON CONFLICT(uid) DO NOTHING', { u: m.uid }); return void await note('✅ این کاربر از جوین اجباری معاف شد.'); }
  if (m.chat !== 0 && text.startsWith('خوشامد')) {
    await del();
    const rest = text.slice(6).trim();
    let wg = await get('SELECT * FROM wgroups WHERE cid=:c', { c: m.cid });
    if (!wg) {
      if (m.k !== 'c') return void await note('⚠️ این گروه تحت نظر نیست؛ از پنل ← گروه‌های تحت نظر اضافه‌اش کن.');
      await run("INSERT INTO wgroups(k,cid,h,title) VALUES('c',:c,'0','')", { c: m.cid }); wg = await get('SELECT * FROM wgroups WHERE cid=:c', { c: m.cid });
    }
    if (rest.startsWith('تنظیم')) { await run('UPDATE wgroups SET welcome_text=:t,welcome_on=1 WHERE id=:i', { t: rest.slice(5).trim().slice(0, 1000), i: wg.id }); return void await note('✅ خوشامد این گروه تنظیم و روشن شد.'); }
    if (rest === 'روشن' || rest === 'خاموش') { await run('UPDATE wgroups SET welcome_on=:v WHERE id=:i', { v: rest === 'روشن' ? 1 : 0, i: wg.id }); return void await note(rest === 'روشن' ? '✅ خوشامد روشن شد.' : '⚪️ خوشامد خاموش شد.'); }
    if (rest === 'تست') return void await say(t, (wg.welcome_text || 'اول متن را تنظیم کن: «خوشامد تنظیم …»').replace(/\{نام_کاربر\}/g, 'دوست عزیز'), 0);
    if (rest === 'نمایش' || rest === 'وضعیت') return void await note(`متن خوشامد: ${esc(wg.welcome_text || '—')}\nوضعیت: ${wg.welcome_on ? 'روشن' : 'خاموش'}`);
  }
}

// ───── پیام دیگران ─────
async function pvGate(m, t, hashes) {
  const g = await pvGateCfg(); if (!g.on || !g.chan) return false;
  if (await get('SELECT uid FROM pvx WHERE uid=:u', { u: m.uid })) return false;
  const known = await userInfo(m.uid, hashes); if (!known) return false;
  if (await kvGet(`pvm:${m.uid}`)) return false;
  const r = await useAccount('member', { chat: g.chan, uid: m.uid, hash: known.h });
  if (!r.ok) return false; // خطا ⇒ باز می‌گذاریم (fail-open)
  if (r.r.member) { await kvSet(`pvm:${m.uid}`, 1, 600); return false; }
  await useAccount('del', { k: 'u', id: t.id, h: t.h, ids: [m.id] });
  if (!await kvGet(`pvn:${m.uid}`)) { await kvSet(`pvn:${m.uid}`, 1, 600); await say(t, g.text || `برای گفتگو اول عضو کانال شو: https://t.me/${g.chan.replace(/^@/, '')}\nبعد دوباره پیام بده.`); }
  return true;
}
async function reactions(m, t, wg, deps, known) {
  const ar = await get('SELECT emoji FROM areact WHERE target=:t', { t: m.from });
  if (ar) await useAccount('reactIn', { k: t.k, id: t.id, h: t.h, msg: m.id, emoji: ar.emoji });
}
async function replyEngine(m, t, deps, scope) {
  const sc = await getS('ar_scope', 'all'); if (sc !== 'all' && sc !== scope) return false;
  const cap = deps.cap();
  const body = String(m.text || '').trim().toLowerCase(); if (!body) return false;
  const who = m.chat === 0 ? m.uid : m.from;
  const rel = await all('SELECT rel,gender FROM rels WHERE uid=:u AND target=:t', { u: ownerId(), t: who });
  if (rel.length) { const r = rel[Math.floor(Math.random() * rel.length)]; if (await capOk(cap)) await say(t, deps.pickRel(r.rel, r.gender, ''), m.chat === 0 ? 0 : m.id); return true; }
  const rows = await all('SELECT keyword,answer,exact,mode,loc,loc_chat FROM replies WHERE uid=:u', { u: ownerId() });
  let mine = null;
  const hits = [];
  for (const r of rows) {
    if (r.loc === 'groups' && m.chat === 0) continue;
    if (r.loc === 'pvs' && m.chat !== 0) continue;
    if (r.loc === 'chat' && String(t.id) !== r.loc_chat) continue;
    const md = ruleMode(r);
    if (md === 'contains') { if (body.includes(r.keyword)) hits.push(r); }
    else if (md === 'exact') { if (body === r.keyword && !m.reply) hits.push(r); }
    else if (body === r.keyword && m.reply) {
      if (mine === null) { const w = await useAccount('who', { k: t.k, id: t.id, h: t.h, msg: m.reply }); mine = !!(w.ok && w.r.from === await meId()); }
      if (mine) hits.push(r);
    }
  }
  if (hits.length) { if (await capOk(cap)) await say(t, hits[Math.floor(Math.random() * hits.length)].answer, m.chat === 0 ? 0 : m.id); return true; }
  // هوش مصنوعی: فقط وقتی هیچ پاسخ کلیدی نخورده؛ در گروه فقط وقتی به پیام خود صاحب اکانت ریپلای شده
  if (m.chat !== 0) { if (!m.reply) return false; const w = await useAccount('who', { k: t.k, id: t.id, h: t.h, msg: m.reply }); if (!w.ok || w.r.from !== await meId()) return false; }
  return aiReply(m, scope, text => say(t, text, m.chat === 0 ? 0 : m.id), () => capOk(cap), m.chat === 0 ? { k: 'u', id: t.id, h: t.h } : null);
}
async function others(m, t, wg, deps, hashes) {
  if (m.join && m.join.length) {
    if (wg && wg.welcome_on && wg.welcome_text) for (const uid of m.join.slice(0, 3)) {
      const u = await userInfo(uid, hashes); const name = u?.name || '';
      if (uid !== await meId() && !(u && u.bot)) { await say(t, wg.welcome_text.replace(/\{نام_کاربر\}/g, name || 'دوست عزیز'), 0); }
    }
    return;
  }
  if (!m.text && m.chat === 1) return;
  const known = await userInfo(m.chat === 0 ? m.uid : m.from, hashes); if (known?.bot) return;
  if (m.chat === 0) {
    if (await pvGate(m, t, hashes)) return;
    const welcome = await getS('acl_welcome', '');
    if (welcome) { const first = await all('INSERT INTO away_seen(k,ts) VALUES(:k,:t) ON CONFLICT(k) DO NOTHING RETURNING k', { k: `acw:${m.uid}`, t: now() }); if (first.length && await capOk(deps.cap())) await say(t, welcome); }
    if (await replyEngine(m, t, deps, 'pv')) return;
    const s = await get('SELECT away_on,away_text FROM selfs WHERE uid=:u', { u: ownerId() });
    if (s?.away_on && s.away_text) {
      const hit = await all('INSERT INTO away_seen(k,ts) VALUES(:k,:t) ON CONFLICT(k) DO UPDATE SET ts=:t WHERE away_seen.ts<:cut RETURNING k', { k: `aca:${m.uid}`, t: now(), cut: now() - AWAY_GAP });
      if (hit.length && await capOk(deps.cap())) await say(t, s.away_text);
    }
    return;
  }
  if (m.from && m.from !== await meId()) { await reactions(m, t, wg, deps, known); await replyEngine(m, t, deps, 'g'); }
}

/** بنر تبچی: وقتی مالک دکمهٔ «بنر» را زده (kv tb_pend)، پیام بعدیِ خودش (هر نوع) یا «همین» روی یک پیام، به‌عنوان بنر ذخیره می‌شود. */
export async function captureBanner(m, t) {
  const pend = await kvGet('tb_pend'); if (!pend || pend.until < now()) return false;
  const text = String(m.text || '').trim();
  if (/^(لغو|cancel)$/i.test(text)) { await kvDel('tb_pend'); await useAccount('del', { k: t.k, id: t.id, h: t.h, ids: [m.id] }); await note('✋ ثبت بنر لغو شد.'); return true; }
  const srcId = text === 'همین' && m.reply ? m.reply : m.id, isSaved = m.chat === 0 && m.uid === await meId();
  const r = await useAccount('bannerCopy', { k: t.k, id: t.id, h: t.h, msg: srcId, self: isSaved });
  if (!r.ok) { await note(`⚠️ این پیام قابل ذخیره نیست: ${esc(String(r.error || '').slice(0, 120))}\nپیام دیگری بفرست یا «لغو».`); return true; }
  const ids = srcId !== m.id ? [m.id] : isSaved ? [] : [m.id];
  if (ids.length) await useAccount('del', { k: t.k, id: t.id, h: t.h, ids });
  const prev = ((r.r.kind ? r.r.kind + ' ' : '') + r.r.text).trim() || 'پیام';
  await run('UPDATE tjobs SET src_msg=:s,prev=:p,body=:p,name=CASE WHEN name=\'\' OR name=\'بنر جدید\' THEN :n ELSE name END WHERE id=:i', { s: r.r.id, p: prev, n: prev.slice(0, 24), i: pend.job });
  await kvDel('tb_pend'); await note(`✅ بنر ذخیره شد: ${esc(prev.slice(0, 60))}\nبرای دیدن کار، در پیوی ربات «پنل» را باز کن و Auto AD ← تبلیغات را بزن.`);
  return true;
}

async function route(m, hashes, wgById, deps) {
  const wg = m.chat === 1 ? (wgById.get(m.cid) || (await get('SELECT * FROM wgroups WHERE cid=:c', { c: m.cid }))) : null;
  const t = peerOfMsg(m, wg, hashes);
  if (m.chat === 0) await aiAcctNote(m, t, hashes.get(m.uid)?.name || (await kvGet(`aclh:${m.uid}`))?.name);
  // در «پیام‌های ذخیره‌شده» تلگرام معمولاً پرچم out را نمی‌گذارد؛ چتِ خودِ اکانت همیشه پیام مالک است
  if (m.out || (m.chat === 0 && m.uid === await meId())) {
    // یک پیام ممکن است هم از getDifference و هم از اسکن گفتگوها برسد: فقط یک بار
    const key = `${t.k}:${t.id}:${m.id}`, seen = (await kvGet('cmdseen')) || [];
    if (seen.includes(key)) return; seen.push(key); await kvSet('cmdseen', seen.slice(-60), 3600);
    if (await captureBanner(m, t)) return; if (await captureBcast(m, t)) return; return ownerCmd(m, t, hashes, deps);
  }
  if ((await getS('acl_paused', '0')) === '1') return;
  return others(m, t, wg, deps, hashes);
}

// ───── سندر داخل همان چت (مثل پایتون): بعد از «سندر ارسال/فوروارد» اولین پیام/بنری که اکانت در همان چت می‌فرستد ارسال می‌شود ─────
async function captureBcast(m, t) {
  const w = await kvGet('bcw'); if (!w) return false;
  const pc = await kvGet('pchat'); if (pc && (pc.k !== t.k || String(pc.id) !== String(t.id))) return false;
  const text = String(m.text || '').trim();
  if (['پنل', '/panel', 'panel'].includes(text)) return false;
  await kvDel('bcw');
  const del = () => useAccount('del', { k: t.k, id: t.id, h: t.h, ids: [m.id] });
  if (text === 'لغو') { await del(); await note('❎ سندر لغو شد.'); return true; }
  const srcId = text === 'همین' && m.reply ? m.reply : m.id;
  const users = (w.users || []).slice(0, w.turbo ? 1000 : 100);
  if (w.turbo) { // ۱۰۰۰: همین حالا، بدون مکث و صف
    await note(`⚡ ارسال به ${users.length} نفر شروع شد (بدون مکث)…`);
    const r = await useAccount('broadcast', { mode: w.mode, src: { k: t.k, id: t.id, h: t.h }, ref: { message_id: srcId }, users, scan: !!w.scan, turbo: true, report: false });
    await note(r.ok ? `⚡ ${w.mode === 'fwd' ? 'فوروارد' : 'ارسال'} تمام شد.\n✅ موفق: ${r.r.ok} | ❌ ناموفق: ${r.r.bad}${r.r.flood ? `\n⏱ تلگرام ${r.r.flood} ثانیه محدودیت داد` : ''}` : `❌ ارسال متوقف شد: ${esc(String(r.error).slice(0, 120))}`);
    return true;
  }
  await kvSet('bcjob', { mode: w.mode, src: { k: t.k, id: t.id, h: t.h }, srcId, users, total: users.length, ok: 0, bad: 0, scan: !!w.scan, until: 0 }, 86400);
  await note(`🚀 ${w.mode === 'fwd' ? 'سندر فوروارد' : 'سندر ارسال'} به ${users.length} نفر شروع شد؛ با فاصلهٔ ایمن می‌فرستم و آخرش گزارش می‌دهم.`);
  return true;
}
/** هر tick چند نفر از صف سندر؛ پایش پنل/دستورها بین دسته‌ها ادامه دارد */
async function bcStep() {
  const job = await kvGet('bcjob'); if (!job || job.until > now()) return;
  const batch = job.users.slice(0, 3), rest = job.users.slice(batch.length);
  const r = await useAccount('broadcast', { mode: job.mode, src: job.src, ref: { message_id: job.srcId }, users: batch, scan: job.scan, report: false });
  if (!r.ok) { const f = /FLOOD_WAIT_?(\d+)/.exec(String(r.error)); if (f) { job.until = now() + Number(f[1]) + 5; await kvSet('bcjob', job, 86400); return; } await kvDel('bcjob'); return void await note(`❌ سندر متوقف شد: ${esc(String(r.error).slice(0, 120))}`); }
  job.ok += r.r.ok; job.bad += r.r.bad;
  if (r.r.flood) { job.users = batch.slice(r.r.ok + r.r.bad).concat(rest); job.until = now() + r.r.flood + 5; } else job.users = rest;
  if (!job.users.length) { await kvDel('bcjob'); return void await note(`${job.mode === 'fwd' ? '🔁 سندر فوروارد' : '📨 سندر ارسال'} تمام شد.\n✅ موفق: ${job.ok} | ❌ ناموفق: ${job.bad}`); }
  await kvSet('bcjob', job, 86400);
}

/** از tick: 'fast' = کار زنده فعال است. deps: { pickRel, cap() } */
// وضعیت داغ هر اکانت جدا (کلید: مالک + شمارهٔ موتور + حساب)؛ قبلاً یک شیء مشترک برای همهٔ DOهای هم‌ایزوله بود
const HOTS = new Map();
function hotOf() {
  const k = `${ownerId()}:${globalThis.__saghiSub?.() || 0}:${globalThis.__saghiMe?.() || 0}`;
  let h = HOTS.get(k); if (!h) { if (HOTS.size > 500) HOTS.clear(); h = { scan: 0, hb: 0, act: 0 }; HOTS.set(k, h); }
  return h;
}
export async function acctTick(deps) {
  const HOT = hotOf();
  if (!(await flag('acl_on', '1')) || !await loggedIn()) return false;
  const hashes = new Map();
  const learn = us => Promise.all((us || []).map(u => { const v = { h: u.hash, bot: u.bot, name: u.name }; hashes.set(u.id, v); return kvGet(`aclh:${u.id}`).then(o => (o && o.h === v.h && o.name === v.name && o.bot === v.bot) ? 0 : kvSet(`aclh:${u.id}`, v, 2592000)); }));
  const wt = Number(await kvGet('acl_wait') || 0); if (wt > now()) return 'fast'; // محدودیت موقت تلگرام: صبر
  const nowMs = Date.now(), doScan = nowMs - HOT.scan >= 20000; // در حافظه (نوشتن ندارد)
  if (doScan) HOT.scan = nowMs;
  const r = await useAccount('diff', { state: await getS('acl_state', ''), scan: doScan ? 1 : 0 });
  if (!r.ok) { // خطای پایش را بی‌صدا قورت نده: به مالک (حداکثر نیم‌ساعتی یک بار) بگو
    const f = /FLOOD_WAIT_?(\d+)/.exec(String(r.error)); if (f) await kvSet('acl_wait', now() + Number(f[1]) + 2, 3600);
    if (!await kvGet('acl_errnote')) { await kvSet('acl_errnote', 1, 1800); await note(`⚠️ پایش اکانت (پنل و دستورها) خطا داد: ${esc(String(r.error).slice(0, 160))}\nاگر ادامه داشت، اکانت را از «📱 اکانت‌های من» دوباره وارد کن.`); }
    return f ? 'fast' : true;
  }
  await putS('acl_state', r.r.state || ''); if (nowMs - HOT.hb > 60000) { HOT.hb = nowMs; await kvSet('acl_hb', now(), 86400); } await learn(r.r.users);
  const wgs = await watched(), wgById = new Map(wgs.map(w => [w.cid, w]));
  if (r.r.scanError && !await kvGet('acl_scannote')) { await kvSet('acl_scannote', 1, 3600); await note(`⚠️ پیدا کردن دستورها در گروه‌ها خطا داد: ${esc(r.r.scanError)}`); }
  for (const m of r.r.msgs || []) { try { await route(m, hashes, wgById, deps); } catch (e) { console.error('acct route', e?.message || e); } }
  const sg = wgs.filter(w => w.k === 'g').slice(0, 8);
  if (sg.length) {
    const g = await useAccount('gpoll', { chans: sg.map(w => ({ id: w.cid, h: w.h, pts: w.pts })) });
    if (g.ok) for (const c of g.r.chans || []) {
      await learn(c.users);
      await run('UPDATE wgroups SET pts=:p WHERE cid=:c', { p: c.pts || 0, c: c.id });
      const w = wgById.get(c.id);
      for (const m of c.msgs || []) { try { await route(m, hashes, wgById, deps); } catch (e) { console.error('acct group', e?.message || e); } }
      if (c.err && w) console.error('gpoll', w.title, c.err);
    }
  }
  try { await bcStep(); } catch (e) { console.error('bcStep', e?.message || e); }
  // پایش سریع (۴ ثانیه) برای پاسخ تقریباً آنی
  if ((r.r.msgs || []).length) HOT.act = nowMs;
  // هزینهٔ نوشتن Cloudflare: فقط ۳ دقیقه بعد از فعالیت سریع (۴ثانیه)، وگرنه هر ۳۰ ثانیه
  return nowMs - HOT.act < 300000 ? 'turbo' : 'relax'; // ۵ دقیقه بعد از فعالیت هر ۴ ثانیه، بعد از آن هر ۳۰ ثانیه (کم‌هزینه‌تر؛ اولین «پنل» بعد از بی‌کاری حداکثر ۳۰ ثانیه معطل می‌شود)
}

// ───── مدیریت گروه‌های تحت نظر (از پنل) ─────
export async function toggleWatch(d) {
  const ex = await get('SELECT id FROM wgroups WHERE cid=:c', { c: d.id });
  if (ex) { await run('DELETE FROM wgroups WHERE id=:i', { i: ex.id }); return ''; }
  if ((await watched()).length >= MAX_GROUPS) return `حداکثر ${MAX_GROUPS} گروه.`;
  if (d.k === 'ch') return 'کانال قابل نظارت نیست؛ فقط گروه.';
  await run('INSERT INTO wgroups(k,cid,h,title) VALUES(:k,:c,:h,:t)', { k: d.k, c: d.id, h: d.h, t: d.t || '' });
  return '';
}
