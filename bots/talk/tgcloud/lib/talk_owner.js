// پنل مالک ربات سخنگو: آمار، گروه‌ها، بانک پاسخ، محتوای دلخواه، پیش‌فرض گروه‌های جدید، ساعت سکوت و سرعت،
// بلاک، پیام همگانی، متن‌های ربات و مدیرهای ربات. هر دکمه در متن بالای خودش توضیح دارد.
import { ownerId, all, get, run, now, esc, btn, kb, panel, send, edit, answer, tg, getS, putS, kvGet, kvSet, kvDel, toEn } from './kit.js';

const B = (t, d, s = '', u) => btn(t, d, s, u);
export const LIMIT = 1000;
export const KINDS = { joke: '😂 جوک', story: '📖 داستان', truth: '🤔 حقیقت', dare: '😈 جرات', tag: '🏷 جملهٔ تگ' };
export const DEFAULT_START = '<b>🤖 ربات سخنگو</b>\n━━━━━━━━━━━━━━━━\nمن در گروه‌ها گپ می‌زنم، جوک و داستان می‌گم، اعضا رو تگ می‌کنم و بازی می‌کنم.\n\nمن رو به گروهت اضافه کن و ترجیحاً ادمینش کن؛ نیازی به فعال‌سازی نیست.';
export const DEFAULT_JOIN = '<b>🤖 سلام! من ربات سخنگو هستم.</b>\nجوک، داستان، بیو، بازی و گپ دارم. همین الان فعالم. برای دیدن همهٔ پیام‌های گروه مرا ادمین کن. «راهنما» را بنویس تا دستورها را ببینی.';

export const isOwner = uid => Number(uid) === ownerId();
const norm = t => toEn(String(t || '')).toLowerCase().replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/[\u200c\u200d]/g, ' ').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
const jget = async (k, d) => { try { const v = JSON.parse(await getS(k, '')); return v ?? d; } catch { return d; } };
const fa = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
const day = () => new Date(Date.now() + 12600000).toISOString().slice(0, 10);
const ago = t => { if (!t) return 'هرگز'; const s = now() - t; return s < 90 ? 'همین الان' : s < 5400 ? fa(Math.round(s / 60)) + ' دقیقه پیش' : s < 129600 ? fa(Math.round(s / 3600)) + ' ساعت پیش' : fa(Math.round(s / 86400)) + ' روز پیش'; };

export async function resolveTarget(raw) {
  let t = String(raw || '').trim().replace(/^https?:\/\/t\.me\//i, '').replace(/^@/, '').split(/[/?]/)[0];
  if (!t) return { err: 'ورودی خالی است.' };
  const chat_id = /^-?\d+$/.test(toEn(t)) ? Number(toEn(t)) : '@' + t;
  const c = await tg('getChat', { chat_id }); if (!c.ok) return { err: 'این کانال/گروه پیدا نشد. آدرس را درست بفرست (مثل @mychannel).' };
  const me = await tg('getMe', {}), cm = me.ok ? await tg('getChatMember', { chat_id: c.r.id, user_id: me.r.id }) : { ok: false };
  if (!cm.ok || !['administrator', 'creator'].includes(cm.r.status)) return { err: 'اول ربات را ادمین همان کانال/گروه کن (برای چک‌کردن عضویت لازم است)، بعد دوباره بفرست.' };
  let url = c.r.username ? `https://t.me/${c.r.username}` : (c.r.invite_link || '');
  if (!url) { const l = await tg('exportChatInviteLink', { chat_id: c.r.id }); url = l.ok ? l.r : ''; }
  if (!url) return { err: 'برای این چت لینک عمومی پیدا نشد؛ یک لینک دعوت بساز یا نام‌کاربری بده.' };
  return { id: c.r.id, title: String(c.r.title || t).slice(0, 40), url };
}
export const pvGate = async () => jget('pv_gate', null);
export async function joinBtn() { const n = await getS('jb_name', ''), u = await getS('jb_url', ''); return n && /^https?:\/\//.test(u) ? { name: n, url: u } : null; }

// ── کش کوتاه‌مدت تنظیمات پرتکرار (هر درخواست Serverless یک نمونهٔ تازه است ولی میزبان‌ها نمونه را نگه می‌دارند) ──
let cache = { t: 0, v: null };
async function cfg() {
  if (cache.v && Date.now() - cache.t < 20000) return cache.v;
  cache = { t: Date.now(), v: { adm: await jget('admins', []), bu: await jget('blk_u', []), bg: await jget('blk_g', []), qf: await getS('q_from', '1'), qt: await getS('q_to', '7'), cool: Number(await getS('cool', '8')) || 8 } };
  return cache.v;
}
const dirty = () => { cache = { t: 0, v: null }; };
export const isMgr = async uid => isOwner(uid) || (await cfg()).adm.includes(Number(uid));
export const blocked = async (uid, chat) => { const c = await cfg(); return c.bu.includes(Number(uid)) || (chat ? c.bg.includes(Number(chat)) : false); };
export const coolSecs = async () => (await cfg()).cool;
/** ساعت سکوت (به وقت تهران) */
export async function quiet() {
  const c = await cfg(); if (c.qf === '-') return false;
  const h = new Date(Date.now() + 12600000).getUTCHours(), a = Number(c.qf), b = Number(c.qt);
  return a <= b ? h >= a && h < b : h >= a || h < b;
}
export async function bump(k) {
  for (const key of [`c:${k}:${day()}`, `c:${k}:all`]) await run("INSERT INTO settings(key,value) VALUES(:k,'1') ON CONFLICT(key) DO UPDATE SET value=CAST(value AS INTEGER)+1", { k: key });
}
export async function pool(kind, base) { const r = await all('SELECT text FROM custom WHERE kind=:k ORDER BY id DESC LIMIT 300', { k: kind }); return r.length ? [...base, ...r.map(x => x.text)] : base; }
export async function defTagMin() { const v = Number(await getS('def_tagm', '30')); return Number.isFinite(v) && v >= 0 ? v : 30; }
export async function defaults() { return { lvl: Number(await getS('def_lvl', '25')) || 25, tag_h: await defTagMin(), jokes: Number(await getS('def_jk', '1')), games: Number(await getS('def_gm', '1')), learn: Number(await getS('def_ln', '1')) }; }
export const startText = async () => (await getS('start_text', '')) || DEFAULT_START;
export const joinText = async () => (await getS('join_text', '')) || DEFAULT_JOIN;
export async function notePrivate(m) { await run('INSERT INTO pusers(user_id,name,ts) VALUES(:u,:n,:t) ON CONFLICT(user_id) DO UPDATE SET name=:n', { u: m.from.id, n: String(m.from.first_name || '').slice(0, 40), t: now() }); }

// ── پنل اصلی ──
export async function ownerHome(note = null) {
  const ng = Number((await get('SELECT COUNT(*) AS n FROM groups')).n || 0), na = Number((await get('SELECT COUNT(*) AS n FROM groups WHERE enabled=1')).n || 0);
  const nu = Number((await get('SELECT COUNT(*) AS n FROM pusers')).n || 0), nb = Number((await get('SELECT COUNT(*) AS n FROM bank')).n || 0);
  const job = await jget('bc_job', null);
  return [panel('👑 پنل مالک ربات سخنگو', [...(note ? [note, ''] : []), `👥 گروه‌ها: <b>${fa(ng)}</b> (فعال: <b>${fa(na)}</b>) · 👤 کاربران پیوی: <b>${fa(nu)}</b> · 🧠 بانک: <b>${fa(nb)}</b>/${fa(LIMIT)}`,
    ...(job ? [`📢 پیام همگانی در حال ارسال: ${fa(job.sent + job.fail)} از ${fa(job.total)}`] : []), '',
    '<b>راهنمای دکمه‌ها</b>',
    '📊 <b>آمار</b> — تعداد پاسخ‌ها، فعال‌ترین گروه‌ها و کاربران.', '👥 <b>گروه‌ها</b> — فهرست همهٔ گروه‌ها؛ روشن/خاموش، باز کردن پنل کامل یا خروج ربات از هر گروه.',
    '🧠 <b>بانک پاسخ</b> — دیدن، جستجو، حذف و افزودنِ دستیِ پاسخ‌ها.', '✍️ <b>محتوا</b> — جوک، داستان، حقیقت، جرات و جملهٔ تگ دلخواه خودت را اضافه کن تا کنار پیش‌فرض‌ها استفاده شود.',
    '⚙️ <b>پیش‌فرض گروه‌ها</b> — تنظیم اولیهٔ گروه‌های تازه (میزان حرف‌زدن، تگ، جوک، بازی، یادگیری).', '🔇 <b>سکوت و سرعت</b> — ساعت‌های ساکت‌بودن و فاصلهٔ حداقل بین پاسخ‌های خودکار.',
    '📢 <b>پیام همگانی</b> — یک پیام برای همهٔ گروه‌ها و/یا کاربران پیوی.', '🚫 <b>بلاک</b> — کاربر یا گروهی که ربات نادیده بگیرد.', '📝 <b>متن‌ها</b> — متن شروع پیوی و پیام ورود به گروه را عوض کن.',
    '🔗 <b>جوین و دکمه</b> — جوین اجباری پیوی ربات، و دکمهٔ کانال خودت زیر پیام خوشامد (اختیاری).', '🤖 <b>هوش مصنوعی</b> — ساخت خودکار پاسخ‌ها، پاک‌کردن بانک.', ...(isOwner(ownerId()) ? ['👤 <b>مدیرها</b> — (فقط مالک) افرادی که می‌توانند این پنل را باز کنند.'] : [])]),
  kb([B('📊 آمار', 'o:st'), B('👥 گروه‌ها', 'o:gl:0')], [B('🧠 بانک پاسخ', 'o:bk:0'), B('✍️ محتوا', 'o:ct')], [B('⚙️ پیش‌فرض گروه‌ها', 'o:df'), B('🔇 سکوت و سرعت', 'o:qh')],
    [B('📢 پیام همگانی', 'o:bc'), B('🚫 بلاک', 'o:bl')], [B('📝 متن‌ها', 'o:tx'), B('🔗 جوین و دکمه', 'o:fj')], [B('🤖 هوش مصنوعی', 'o:aip')], [B('👤 مدیرها', 'o:ad')], [B('🔙 خانه', 'm:home')])];
}
const back = (to = 'o:home') => kb([B('🔙 برگشت', to)]);

async function stats() {
  const g = async k => Number((await getS(k, '0')) || 0), d = day();
  const ng = Number((await get('SELECT COUNT(*) AS n FROM groups')).n || 0), act = Number((await get('SELECT COUNT(*) AS n FROM groups WHERE last_at>:t', { t: now() - 86400 })).n || 0);
  const top = await all('SELECT title,chat_id,last_at FROM groups ORDER BY last_at DESC LIMIT 5');
  const seen = Number((await get('SELECT COUNT(DISTINCT user_id) AS n FROM seen')).n || 0), pu = Number((await get('SELECT COUNT(*) AS n FROM pusers')).n || 0), pu1 = Number((await get('SELECT COUNT(*) AS n FROM pusers WHERE ts>:t', { t: now() - 86400 })).n || 0);
  const ub = Number((await get('SELECT COALESCE(SUM(uses),0) AS n FROM bank')).n || 0);
  return [panel('📊 آمار ربات سخنگو', [`💬 پاسخ و گپ: امروز <b>${fa(await g(`c:say:${d}`))}</b> · کل <b>${fa(await g('c:say:all'))}</b>`, `🎮 دستورها (جوک، بازی، ...): امروز <b>${fa(await g(`c:cmd:${d}`))}</b> · کل <b>${fa(await g('c:cmd:all'))}</b>`,
    `👥 گروه‌ها: <b>${fa(ng)}</b> (فعال در ۲۴ ساعت: <b>${fa(act)}</b>)`, `🙋 اعضای دیده‌شده: <b>${fa(seen)}</b> · 👤 کاربران پیوی: <b>${fa(pu)}</b> (امروز جدید: ${fa(pu1)})`, `🧠 دفعات استفاده از بانک پاسخ: <b>${fa(ub)}</b>`, '',
    '<b>آخرین گروه‌های فعال</b>', ...(top.length ? top.map(x => `• ${esc(String(x.title || x.chat_id).slice(0, 30))} — ${ago(x.last_at)}`) : ['هنوز گروهی نیست.'])]), back()];
}

const PG = 8;
async function groupList(p) {
  const total = Number((await get('SELECT COUNT(*) AS n FROM groups')).n || 0), rows = await all('SELECT chat_id,title,enabled FROM groups ORDER BY last_at DESC LIMIT :n OFFSET :o', { n: PG, o: p * PG });
  const nav = [...(p > 0 ? [B('◀️', `o:gl:${p - 1}`)] : []), ...((p + 1) * PG < total ? [B('▶️', `o:gl:${p + 1}`)] : [])];
  return [panel(`👥 گروه‌ها (${fa(total)})`, ['روی یک گروه بزن تا وضعیت و دکمه‌های مدیریتش را ببینی.', '🟢 = ربات فعال · 🔴 = خاموش'].concat(total ? [] : ['هنوز گروهی نیست.'])),
    kb(...rows.map(g => [B(`${g.enabled ? '🟢' : '🔴'} ${String(g.title || g.chat_id).slice(0, 30)}`, `o:gv:${g.chat_id}`)]), nav, [B('🔙 برگشت', 'o:home')])];
}
async function groupView(chat, note = null) {
  const g = await get('SELECT * FROM groups WHERE chat_id=:c', { c: chat }); if (!g) return [panel('👥 گروه', ['این گروه دیگر در فهرست نیست.']), back('o:gl:0')];
  const ns = Number((await get('SELECT COUNT(*) AS n FROM seen WHERE chat_id=:c', { c: chat })).n || 0);
  return [panel(`👥 ${esc(String(g.title || chat).slice(0, 40))}`, [...(note ? [note, ''] : []), `شناسه: <code>${chat}</code>`, `وضعیت: ${g.enabled ? '🟢 فعال' : '🔴 خاموش'} · آخرین فعالیت: ${ago(g.last_at)}`, `اعضای دیده‌شده: <b>${fa(ns)}</b>`, `میزان حرف‌زدن: <b>${fa(g.lvl)}٪</b> · تگ: <b>${g.tag_h ? fa(g.tag_h) + ' ساعت' : 'خاموش'}</b>`, '',
    '<b>راهنمای دکمه‌ها</b>', '🔘 <b>روشن/خاموش</b> — ربات در همین گروه حرف بزند یا ساکت باشد.', '⚙️ <b>پنل کامل</b> — همهٔ تنظیمات این گروه (مثل پنل ادمین‌ها).', '🚪 <b>خروج ربات</b> — ربات گروه را ترک می‌کند و اطلاعات گروه پاک می‌شود.']),
  kb([B(g.enabled ? '🔴 خاموش کردن' : '🟢 روشن کردن', `o:gt:${chat}`, g.enabled ? 'danger' : 'success')], [B('⚙️ پنل کامل', `g:${chat}:view`)], [B('🚪 خروج ربات', `o:gx:${chat}`, 'danger')], [B('🔙 برگشت', 'o:gl:0')])];
}

async function bankList(p, q = '') {
  const w = q ? 'WHERE trig LIKE :q OR reply LIKE :q' : '', pr = q ? { q: `%${q}%` } : {};
  const total = Number((await get(`SELECT COUNT(*) AS n FROM bank ${w}`, pr)).n || 0), rows = await all(`SELECT id,trig,reply,uses FROM bank ${w} ORDER BY id DESC LIMIT 5 OFFSET :o`, { ...pr, o: p * 5 });
  const nav = !q ? [...(p > 0 ? [B('◀️', `o:bk:${p - 1}`)] : []), ...((p + 1) * 5 < total ? [B('▶️', `o:bk:${p + 1}`)] : [])] : [];
  return [panel(`🧠 بانک پاسخ (${fa(total)}${q ? ' نتیجه برای «' + esc(q) + '»' : ''})`, [...(rows.length ? rows.map((r, i) => `<b>${fa(i + 1)}.</b> ${esc(r.trig)} ← ${esc(r.reply)} <i>(${fa(r.uses)} بار)</i>`) : ['چیزی پیدا نشد.']), '',
    '<b>راهنمای دکمه‌ها</b>', '🗑 <b>۱ تا ۵</b> — حذف همان شمارهٔ پاسخ.', '➕ <b>افزودن</b> — یک «حرف ← پاسخ» دستی اضافه کن.', '🔎 <b>جستجو</b> — داخل حرف‌ها و پاسخ‌ها بگرد.']),
  kb(rows.map((r, i) => B(`🗑 ${fa(i + 1)}`, `o:bd:${r.id}:${p}`, 'danger')), nav, [B('➕ افزودن', 'o:ba'), B('🔎 جستجو', 'o:bs')], [B('🔙 برگشت', 'o:home')])];
}

async function contentHome() {
  const lines = [];
  for (const [k, n] of Object.entries(KINDS)) lines.push(`${n}: <b>${fa(Number((await get('SELECT COUNT(*) AS n FROM custom WHERE kind=:k', { k })).n || 0))}</b> مورد دلخواه`);
  return [panel('✍️ محتوای دلخواه', [...lines, '', '<b>راهنما</b>', 'یک نوع را بزن تا موارد دلخواهت را ببینی، اضافه کنی یا حذف کنی. موارد تو کنار جوک‌ها و داستان‌های پیش‌فرضِ ربات پخش می‌شود (پیش‌فرض‌ها حذف نمی‌شوند).']),
    kb(...Object.entries(KINDS).map(([k, n]) => [B(n, `o:ck:${k}`)]), [B('🔙 برگشت', 'o:home')])];
}
async function contentKind(k, note = null) {
  const rows = await all('SELECT id,text FROM custom WHERE kind=:k ORDER BY id DESC LIMIT 6', { k }), total = Number((await get('SELECT COUNT(*) AS n FROM custom WHERE kind=:k', { k })).n || 0);
  return [panel(KINDS[k], [...(note ? [note, ''] : []), `تعداد: <b>${fa(total)}</b>${total > 6 ? ' (۶ تای آخر نمایش داده می‌شود)' : ''}`, ...rows.map((r, i) => `<b>${fa(i + 1)}.</b> ${esc(r.text.slice(0, 120))}`), '',
    '<b>راهنمای دکمه‌ها</b>', '➕ <b>افزودن</b> — متن را بفرست؛ هر خط یک مورد جدا حساب می‌شود (تا ۲۰ خط).', '🗑 <b>۱ تا ۶</b> — حذف همان شماره.']),
  kb(rows.map((r, i) => B(`🗑 ${fa(i + 1)}`, `o:cd:${r.id}:${k}`, 'danger')), [B('➕ افزودن', `o:ca:${k}`, 'success')], [B('🔙 برگشت', 'o:ct')])];
}

const LV = [10, 25, 50], TG = [0, 10, 15, 30, 60, 180, 720];
async function defView(note = null) {
  const d = await defaults(), on = v => (v ? '🟢 روشن' : '🔴 خاموش');
  return [panel('⚙️ پیش‌فرض گروه‌های جدید', [...(note ? [note, ''] : []), `🗣 میزان حرف‌زدن: <b>${fa(d.lvl)}٪</b> · 🏷 تگ: <b>${d.tag_h ? fa(d.tag_h) + ' دقیقه' : 'خاموش'}</b>`, `😂 جوک: ${on(d.jokes)} · 🎮 بازی: ${on(d.games)} · 🧠 یادگیری: ${on(d.learn)}`, '',
    '<b>راهنمای دکمه‌ها</b>', 'این تنظیم‌ها فقط برای گروه‌هایی است که از این به بعد ربات را اضافه می‌کنند.', '🗣 <b>۱۰٪ / ۲۵٪ / ۵۰٪</b> — چند درصد پیام‌های عادی را جواب بدهد.', '🏷 <b>تگ</b> — هر چند ساعت یک عضو ساکت را تگ کند.',
    '😂🎮🧠 — جوک، بازی و یادگیری از حرف‌های گروه.', '📥 <b>اعمال روی همهٔ گروه‌ها</b> — همین مقدارها را روی گروه‌های فعلی هم می‌نویسد (تنظیم دستی ادمین‌ها پاک می‌شود).']),
  kb(LV.map(v => B(`${d.lvl === v ? '✅ ' : ''}${fa(v)}٪`, `o:dfs:lvl:${v}`)), TG.map(v => B(`${d.tag_h === v ? '✅ ' : ''}${v ? fa(v) + ' دقیقه' : 'تگ خاموش'}`, `o:dfs:tag:${v}`)),
    [B(`😂 جوک: ${d.jokes ? 'روشن' : 'خاموش'}`, 'o:dfs:jk'), B(`🎮 بازی: ${d.games ? 'روشن' : 'خاموش'}`, 'o:dfs:gm'), B(`🧠 یادگیری: ${d.learn ? 'روشن' : 'خاموش'}`, 'o:dfs:ln')], [B('📥 اعمال روی همهٔ گروه‌ها', 'o:dfa', 'danger')], [B('🔙 برگشت', 'o:home')])];
}
const QP = [['-', 'بدون سکوت'], ['1-7', '۱ تا ۷ صبح (پیش‌فرض)'], ['0-7', '۰ تا ۷ صبح'], ['23-7', '۲۳ تا ۷ صبح'], ['0-9', '۰ تا ۹ صبح']], CS = [4, 8, 15, 30, 60];
async function quietView(note = null) {
  const c = await cfg(), cur = c.qf === '-' ? '-' : `${c.qf}-${c.qt}`;
  return [panel('🔇 سکوت و سرعت', [...(note ? [note, ''] : []), `ساعت سکوت: <b>${c.qf === '-' ? 'ندارد' : `${fa(c.qf)} تا ${fa(c.qt)} صبح`}</b> (به وقت تهران)`, `فاصلهٔ حداقل بین پاسخ‌های خودکار در هر گروه: <b>${fa(c.cool)} ثانیه</b>`, '',
    '<b>راهنمای دکمه‌ها</b>', '🔇 <b>ساعت سکوت</b> — در این ساعت‌ها ربات خودش حرف نمی‌زند و کسی را تگ نمی‌کند (فقط اگر صدایش کنند جواب می‌دهد).', '⏱ <b>ثانیه</b> — بعد از هر پاسخ خودکار، این‌قدر صبر می‌کند؛ بیشتر = ساکت‌تر.']),
  kb(...QP.map(([v, l]) => [B(`${cur === v ? '✅ ' : ''}${l}`, `o:qs:${v}`)]), CS.map(v => B(`${c.cool === v ? '✅ ' : ''}${fa(v)}s`, `o:cs:${v}`)), [B('🔙 برگشت', 'o:home')])];
}
async function blockView(note = null) {
  const c = await cfg();
  return [panel('🚫 بلاک', [...(note ? [note, ''] : []), `کاربران بلاک‌شده: <b>${fa(c.bu.length)}</b> · گروه‌های بلاک‌شده: <b>${fa(c.bg.length)}</b>`, '', '<b>راهنمای دکمه‌ها</b>', '➕ <b>بلاک کاربر / گروه</b> — شناسهٔ عددی را بفرست؛ ربات پیام‌های او را نادیده می‌گیرد. گروه بلاک‌شده را ربات ترک می‌کند.', '✖️ — رفع بلاک همان مورد.']),
  kb([B('➕ بلاک کاربر', 'o:bla:u'), B('➕ بلاک گروه', 'o:bla:g')], ...c.bu.slice(0, 8).map(u => [B(`✖️ کاربر ${u}`, `o:blr:u:${u}`)]), ...c.bg.slice(0, 8).map(g => [B(`✖️ گروه ${g}`, `o:blr:g:${g}`)]), [B('🔙 برگشت', 'o:home')])];
}
async function textsView(note = null) {
  const st = await getS('start_text', ''), jn = await getS('join_text', '');
  return [panel('📝 متن‌های ربات', [...(note ? [note, ''] : []), `متن شروع پیوی: ${st ? '✏️ سفارشی' : 'پیش‌فرض'}`, `پیام ورود به گروه: ${jn ? '✏️ سفارشی' : 'پیش‌فرض'}`, '',
    '<b>راهنمای دکمه‌ها</b>', '✏️ <b>تغییر</b> — متن جدید را بفرست (می‌توانی از <code>&lt;b&gt;</code> برای پررنگ استفاده کنی).', '♻️ <b>پیش‌فرض</b> — برمی‌گردد به متن اولیهٔ ربات.']),
  kb([B('✏️ متن شروع پیوی', 'o:txe:start'), B('♻️', 'o:txr:start')], [B('✏️ پیام ورود به گروه', 'o:txe:join'), B('♻️', 'o:txr:join')], [B('🔙 برگشت', 'o:home')])];
}
async function fjView(note = null) {
  const g = await pvGate(), jb = await joinBtn();
  return [panel('🔗 جوین و دکمهٔ کانال', [...(note ? [note, ''] : []), `🔒 جوین اجباری پیوی: ${g ? '🟢 ' + esc(g.title) : '🔴 خاموش'}`, `🔘 دکمهٔ کانال زیر خوشامد: ${jb ? '🟢 ' + esc(jb.name) : '🔴 ندارد'}`, '',
    '<b>راهنمای دکمه‌ها</b>', '🔒 <b>جوین اجباری پیوی</b> — کاربر تا عضو کانالِ تو نشود نمی‌تواند در پیوی از ربات استفاده کند. آدرس کانال را بفرست (مثل @mychannel)؛ ربات باید ادمین آن کانال باشد.',
    '🔘 <b>دکمهٔ کانال</b> — زیر پیام خوشامد و پیام ورود به گروه‌ها یک دکمه با نام و لینک دلخواه می‌آید؛ <b>اجباری نیست</b>. اول نام دکمه، بعد لینک را بده.', '✖️ — خاموش کردن همان مورد.']),
  kb([B('🔒 تنظیم جوین اجباری پیوی', 'o:fe:pv'), ...(g ? [B('✖️', 'o:fr:pv', 'danger')] : [])], [B('✏️ نام دکمه', 'o:fe:jn'), B('✏️ لینک دکمه', 'o:fe:jl'), ...(jb ? [B('✖️', 'o:fr:jb', 'danger')] : [])], [B('🔙 برگشت', 'o:home')])];
}
async function adminsView(note = null) {
  const c = await cfg();
  return [panel('👤 مدیرهای ربات', [...(note ? [note, ''] : []), `مدیرها: <b>${fa(c.adm.length)}</b>`, '', '<b>راهنمای دکمه‌ها</b>', 'مدیر می‌تواند همین پنل مالک را باز کند و همه‌چیز را مدیریت کند، جز افزودن/حذف مدیر.', '➕ <b>افزودن مدیر</b> — شناسهٔ عددی تلگرام او را بفرست.', '✖️ — برداشتن همان مدیر.']),
  kb([B('➕ افزودن مدیر', 'o:ada', 'success')], ...c.adm.slice(0, 10).map(u => [B(`✖️ ${u}`, `o:adr:${u}`)]), [B('🔙 برگشت', 'o:home')])];
}
async function bcView(note = null) {
  const job = await jget('bc_job', null), ng = Number((await get('SELECT COUNT(*) AS n FROM groups WHERE enabled=1')).n || 0), nu = Number((await get('SELECT COUNT(*) AS n FROM pusers')).n || 0);
  return [panel('📢 پیام همگانی', [...(note ? [note, ''] : []), ...(job ? [`⏳ در حال ارسال: ${fa(job.sent)} موفق، ${fa(job.fail)} ناموفق از ${fa(job.total)}`, ''] : []), `گروه‌های فعال: <b>${fa(ng)}</b> · کاربران پیوی: <b>${fa(nu)}</b>`, '',
    '<b>راهنمای دکمه‌ها</b>', 'اول گیرنده‌ها را انتخاب کن، بعد متن پیام را بفرست و تأیید کن. ارسال آرام و دسته‌ای انجام می‌شود (هر دقیقه حدود ۲۵ پیام) تا تلگرام محدود نکند.', '👥 <b>گروه‌ها</b> / 👤 <b>کاربران</b> / 📣 <b>هر دو</b> — گیرنده‌ها.', ...(job ? ['⛔ <b>توقف ارسال</b> — بقیهٔ ارسال لغو می‌شود.'] : [])]),
  kb(...(job ? [[B('⛔ توقف ارسال', 'o:bcx', 'danger')]] : [[B('👥 گروه‌ها', 'o:bc1:g'), B('👤 کاربران', 'o:bc1:u'), B('📣 هر دو', 'o:bc1:a')]]), [B('🔙 برگشت', 'o:home')])];
}
/** هر دقیقه چند پیام از پیام همگانی می‌فرستد */
export async function bcTick() {
  const job = await jget('bc_job', null); if (!job) return;
  const N = 25; let left = N;
  const out = async (chat) => { let r = await tg('sendMessage', { chat_id: chat, text: job.text, parse_mode: 'HTML', disable_web_page_preview: true }); if (!r.ok && /parse|entit/i.test(r.err || '')) r = await tg('sendMessage', { chat_id: chat, text: job.text }); r.ok ? job.sent++ : job.fail++; };
  if (job.stage === 'g') {
    const rows = await all('SELECT chat_id FROM groups WHERE enabled=1 AND chat_id>:a ORDER BY chat_id LIMIT :n', { a: job.after, n: left });
    for (const r of rows) { await out(r.chat_id); job.after = r.chat_id; left--; }
    if (rows.length < N) { job.stage = job.target === 'a' ? 'u' : 'end'; job.after = -1; }
  }
  if (job.stage === 'u' && left > 0) {
    const rows = await all('SELECT user_id FROM pusers WHERE user_id>:a ORDER BY user_id LIMIT :n', { a: job.after, n: left });
    for (const r of rows) { await out(r.user_id); job.after = r.user_id; left--; }
    if (rows.length < left + rows.length && rows.length < N) job.stage = 'end';
  }
  if (job.stage === 'end') { await putS('bc_job', ''); await send(ownerId(), `📢 پیام همگانی تمام شد: <b>${fa(job.sent)}</b> موفق، <b>${fa(job.fail)}</b> ناموفق.`); return; }
  await putS('bc_job', JSON.stringify(job));
}

// ── ورودی متنی مالک (حالت‌های گفتگو) ──
const ASK = { ba: 'حرفی که اعضا می‌زنند را بفرست (مثلاً «سلام خوبی»):', bs: 'کلمه‌ای که می‌خواهی بگردی را بفرست:', bla_u: 'شناسهٔ عددی کاربر را بفرست:', bla_g: 'شناسهٔ عددی گروه را بفرست (مثلاً -100123...):', ada: 'شناسهٔ عددی تلگرامِ مدیر جدید را بفرست:', txe_start: 'متن جدید شروع پیوی را بفرست:', fe_pv: 'آدرس کانال را بفرست (مثل @mychannel). ربات باید ادمین آن باشد:', fe_jn: 'نام دکمه را بفرست (کوتاه، مثلاً «📢 کانال ما»):', fe_jl: 'لینک دکمه را بفرست (با https://):', txe_join: 'متن جدید پیام ورود به گروه را بفرست:' };
const ask = async (q, st) => { await kvSet(`ow:${q.from.id}`, st, 900); await edit(q, (st.step === 'add' ? 'برای هر خط یک مورد بفرست (تا ۲۰ خط):' : ASK[st.step === 'add2' ? 'ba' : st.step]) || 'متن را بفرست:', kb([B('❌ انصراف', 'o:home')])); };
export async function ownerText(m) {
  const uid = m.from.id, st = await kvGet(`ow:${uid}`); if (!st || !(await isMgr(uid))) return false;
  const text = String(m.text || '').trim(); if (!text) return true;
  const done = async (v) => { await kvDel(`ow:${uid}`); const [t, k] = await v; await send(m.chat.id, t, k); return true; };
  const num = () => { const n = Number(toEn(text).replace(/\s/g, '')); return Number.isSafeInteger(n) && n !== 0 ? n : null; };
  if (st.step === 'ba') { if (norm(text).length < 2) { await send(m.chat.id, 'حرف خیلی کوتاه است؛ دوباره بفرست:'); return true; } await kvSet(`ow:${uid}`, { step: 'ba2', trig: text.slice(0, 120) }, 900); await send(m.chat.id, 'حالا پاسخ ربات به این حرف را بفرست:'); return true; }
  if (st.step === 'ba2') { const k = norm(st.trig).slice(0, 80), r = text.replace(/\s+/g, ' ').slice(0, 220); await run('INSERT INTO bank(key,trig,reply,ts) VALUES(:k,:t,:r,:n) ON CONFLICT(key) DO UPDATE SET reply=:r', { k, t: k, r, n: now() }); return done(bankList(0)); }
  if (st.step === 'bs') return done(bankList(0, text.slice(0, 40)));
  if (st.step === 'add') { const items = text.split('\n').map(x => x.trim()).filter(x => x.length >= 3).slice(0, 20); for (const x of items) await run('INSERT INTO custom(kind,text,ts) VALUES(:k,:t,:n)', { k: st.kind, t: x.slice(0, 400), n: now() }); return done(contentKind(st.kind, `✅ ${fa(items.length)} مورد اضافه شد.`)); }
  if (st.step === 'bla_u' || st.step === 'bla_g') {
    const n = num(); if (n === null) { await send(m.chat.id, 'شناسه باید عدد باشد؛ دوباره بفرست:'); return true; }
    const key = st.step === 'bla_u' ? 'blk_u' : 'blk_g'; if (key === 'blk_u' && isOwner(n)) { await send(m.chat.id, 'مالک را نمی‌شود بلاک کرد.'); return true; }
    const arr = await jget(key, []); if (!arr.includes(n)) arr.push(n); await putS(key, JSON.stringify(arr)); dirty();
    if (key === 'blk_g') { await tg('leaveChat', { chat_id: n }); await run('UPDATE groups SET enabled=0 WHERE chat_id=:c', { c: n }); }
    return done(blockView('✅ بلاک شد.'));
  }
  if (st.step === 'ada') { if (!isOwner(uid)) return done(ownerHome('فقط مالک.')); const n = num(); if (n === null || n < 0) { await send(m.chat.id, 'شناسه باید عدد مثبت باشد؛ دوباره بفرست:'); return true; } const arr = await jget('admins', []); if (!arr.includes(n)) arr.push(n); await putS('admins', JSON.stringify(arr.slice(0, 20))); dirty(); return done(adminsView('✅ مدیر اضافه شد.')); }
  if (st.step === 'txe_start' || st.step === 'txe_join') { await putS(st.step === 'txe_start' ? 'start_text' : 'join_text', text.slice(0, 1500)); return done(textsView('✅ ذخیره شد.')); }
  if (st.step === 'fe_pv') { const r = await resolveTarget(text); if (r.err) { await send(m.chat.id, '❌ ' + r.err + '\nدوباره بفرست:'); return true; } await putS('pv_gate', JSON.stringify(r)); return done(fjView('✅ جوین اجباری پیوی فعال شد.')); }
  if (st.step === 'fe_jn') { await putS('jb_name', text.slice(0, 30)); return done(fjView('✅ نام ذخیره شد. حالا لینک را هم بده تا دکمه فعال شود.')); }
  if (st.step === 'fe_jl') { if (!/^https?:\/\/\S+$/.test(text)) { await send(m.chat.id, 'لینک باید با https:// شروع شود؛ دوباره بفرست:'); return true; } await putS('jb_url', text.slice(0, 300)); return done(fjView('✅ لینک ذخیره شد.')); }
  if (st.step === 'bcm') { await kvSet(`ow:${uid}`, { step: 'bcc', target: st.target, text: text.slice(0, 3500) }, 900); const ng = Number((await get('SELECT COUNT(*) AS n FROM groups WHERE enabled=1')).n || 0), nu = Number((await get('SELECT COUNT(*) AS n FROM pusers')).n || 0); const n = st.target === 'g' ? ng : st.target === 'u' ? nu : ng + nu;
    await send(m.chat.id, panel('📢 تأیید پیام همگانی', [`گیرنده‌ها: <b>${fa(n)}</b> (${st.target === 'g' ? 'گروه‌ها' : st.target === 'u' ? 'کاربران' : 'گروه‌ها و کاربران'})`, '', 'پیش‌نمایش:', text.slice(0, 600), '', '✅ <b>ارسال</b> — شروع ارسال دسته‌ای؛ ❌ <b>انصراف</b> — هیچ پیامی نمی‌رود.']), kb([B('✅ ارسال', 'o:bcy', 'success'), B('❌ انصراف', 'o:home', 'danger')])); return true; }
  return true;
}

// ── دکمه‌ها ──
export async function ownerCb(q, a, b, c) {
  const uid = q.from.id; if (!(await isMgr(uid))) return void await answer(q, 'فقط مالک ربات.', true);
  await answer(q);
  const show = async v => { const [t, k] = await v; await edit(q, t, k); }, n = Number(b);
  switch (a) {
    case 'home': await kvDel(`ow:${uid}`); return show(ownerHome());
    case 'st': return show(stats());
    case 'gl': return show(groupList(Number.isFinite(n) && n > 0 ? n : 0));
    case 'gv': return show(groupView(n));
    case 'gt': { const g = await get('SELECT enabled FROM groups WHERE chat_id=:c', { c: n }); if (g) await run('UPDATE groups SET enabled=:v WHERE chat_id=:c', { v: g.enabled ? 0 : 1, c: n }); return show(groupView(n, '✅ ذخیره شد.')); }
    case 'gx': return edit(q, panel('🚪 خروج ربات', ['ربات از این گروه خارج و اطلاعات گروه پاک شود؟']), kb([B('✅ بله، خارج شو', `o:gxy:${n}`, 'danger'), B('❌ نه', `o:gv:${n}`)]));
    case 'gxy': await tg('leaveChat', { chat_id: n }); await run('DELETE FROM groups WHERE chat_id=:c', { c: n }); await run('DELETE FROM seen WHERE chat_id=:c', { c: n }); return show(groupList(0));
    case 'bk': return show(bankList(Number.isFinite(n) && n > 0 ? n : 0));
    case 'bd': await run('DELETE FROM bank WHERE id=:i', { i: n }); return show(bankList(Number(c) || 0));
    case 'ba': return ask(q, { step: 'ba' });
    case 'bs': return ask(q, { step: 'bs' });
    case 'ct': return show(contentHome());
    case 'ck': return KINDS[b] ? show(contentKind(b)) : undefined;
    case 'ca': return KINDS[b] ? ask(q, { step: 'add', kind: b }) : undefined;
    case 'cd': await run('DELETE FROM custom WHERE id=:i', { i: n }); return KINDS[c] ? show(contentKind(c, '🗑 حذف شد.')) : undefined;
    case 'df': return show(defView());
    case 'dfs': {
      if (b === 'lvl' && LV.includes(Number(c))) await putS('def_lvl', c); else if (b === 'tag' && TG.includes(Number(c))) await putS('def_tagm', c);
      else if (b === 'jk' || b === 'gm' || b === 'ln') { const k = { jk: 'def_jk', gm: 'def_gm', ln: 'def_ln' }[b]; await putS(k, (await getS(k, '1')) === '1' ? '0' : '1'); }
      return show(defView('✅ ذخیره شد.'));
    }
    case 'dfa': { const d = await defaults(); await run('UPDATE groups SET lvl=:l,tag_h=:t,jokes=:j,games=:g,learn=:n', { l: d.lvl, t: d.tag_h, j: d.jokes, g: d.games, n: d.learn }); return show(defView('📥 روی همهٔ گروه‌ها اعمال شد.')); }
    case 'qh': return show(quietView());
    case 'qs': { if (QP.some(x => x[0] === b)) { const [f, t] = b === '-' ? ['-', '7'] : b.split('-'); await putS('q_from', f); await putS('q_to', t); dirty(); } return show(quietView('✅ ذخیره شد.')); }
    case 'cs': if (CS.includes(n)) { await putS('cool', String(n)); dirty(); } return show(quietView('✅ ذخیره شد.'));
    case 'bl': return show(blockView());
    case 'bla': return (b === 'u' || b === 'g') ? ask(q, { step: 'bla_' + b }) : undefined;
    case 'blr': { const key = b === 'u' ? 'blk_u' : 'blk_g'; await putS(key, JSON.stringify((await jget(key, [])).filter(x => x !== Number(c)))); dirty(); return show(blockView('✅ رفع بلاک شد.')); }
    case 'tx': return show(textsView());
    case 'txe': return (b === 'start' || b === 'join') ? ask(q, { step: 'txe_' + b }) : undefined;
    case 'txr': if (b === 'start' || b === 'join') await putS(b + '_text', ''); return show(textsView('♻️ به پیش‌فرض برگشت.'));
    case 'fj': return show(fjView());
    case 'fe': return ['pv', 'jn', 'jl'].includes(b) ? ask(q, { step: 'fe_' + b }) : undefined;
    case 'fr': if (b === 'pv') await putS('pv_gate', ''); else if (b === 'jb') { await putS('jb_name', ''); await putS('jb_url', ''); } return show(fjView('✅ خاموش شد.'));
    case 'ad': return isOwner(uid) ? show(adminsView()) : undefined;
    case 'ada': return isOwner(uid) ? ask(q, { step: 'ada' }) : undefined;
    case 'adr': if (isOwner(uid)) { await putS('admins', JSON.stringify((await jget('admins', [])).filter(x => x !== n))); dirty(); return show(adminsView('✅ برداشته شد.')); } return;
    case 'bc': return show(bcView());
    case 'bc1': if (b === 'g' || b === 'u' || b === 'a') { await kvSet(`ow:${uid}`, { step: 'bcm', target: b }, 900); return edit(q, 'متن پیام همگانی را بفرست:', kb([B('❌ انصراف', 'o:home')])); } return;
    case 'bcy': {
      const st = await kvGet(`ow:${uid}`); if (!st || st.step !== 'bcc') return show(ownerHome('زمان تأیید گذشته؛ دوباره از «پیام همگانی» شروع کن.'));
      if (await jget('bc_job', null)) return show(bcView('یک ارسال دیگر هنوز در جریان است.'));
      const ng = Number((await get('SELECT COUNT(*) AS n FROM groups WHERE enabled=1')).n || 0), nu = Number((await get('SELECT COUNT(*) AS n FROM pusers')).n || 0);
      await putS('bc_job', JSON.stringify({ text: st.text, target: st.target, stage: st.target === 'u' ? 'u' : 'g', after: -(2 ** 52), sent: 0, fail: 0, total: st.target === 'g' ? ng : st.target === 'u' ? nu : ng + nu }));
      await kvDel(`ow:${uid}`); return show(bcView('✅ ارسال شروع شد.'));
    }
    case 'bcx': await putS('bc_job', ''); return show(bcView('⛔ ارسال متوقف شد.'));
    default: return;
  }
}
