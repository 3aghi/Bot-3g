// پنل سلفِ اکانتِ واردشده، با همان چیدمان و اسم دکمه‌های نسخهٔ پایتون (self_ui.py): Auto AD / Auto Nft / Auto chat / Story / Tools / Halp.
import { ownerId, all, get, run, now, esc, btn, kb, panel, answer, edit, send, flag, getS, putS, kvGet, kvSet, kvDel } from './kit.js';
import { useAccount } from './account.js';
import { hasTier } from './acct_ui.js';
import { accountRow } from './account.js';
import { reportHome } from './report.js';

const NAME = { normal: 'Normal', pro: 'Pro', promax: 'Pro Max', vip: '⭐ VIP' };
const CAP = { normal: '۳۰ در ساعت', pro: '۵۰ در ساعت', promax: '۲۰۰ در ساعت', vip: 'نامحدود' };
const REL_TITLES = { love: '❤️ عشق', enemy: '😡 دشمن', friend: '🤝 رفیق' };
let D = {};
/** وابستگی‌ها از self_main: { tierOf, fx, fxToggle, fonts } */
export const initPy = deps => { D = deps; };
const B = (t, d) => btn(t, d, '');
const back = (to = 'home') => [B('🔙 بازگشت', `s:${to}`)];
const short = (s, n = 24) => { s = String(s || '').replace(/\n/g, ' '); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const lk = (tr, min) => (hasTier(tr, min) ? '' : '🔒 ');

async function subBlock() {
  const u = await get('SELECT until FROM users WHERE uid=:u', { u: ownerId() });
  if (!u?.until) return '⏳ <b>Time</b>: اشتراک: <b>بدون سقف</b>';
  const d = Math.ceil((u.until - now()) / 86400);
  return d > 0 ? `⏳ <b>Time</b>: اشتراک: <b>${d} روز مانده</b> (تا ${new Date(u.until * 1000).toISOString().slice(0, 10)})` : '⏳ <b>Time</b>: اشتراک: <b>منقضی شده</b>';
}
async function hbLine() { const h = Number(await kvGet('acl_hb') || 0), d = h ? now() - h : -1; return d < 0 ? '📡 <b>Monitor</b>: هنوز اجرا نشده' : `📡 <b>Monitor</b>: ${d < 90 ? '🟢' : '🔴'} آخرین پایش ${d} ثانیه پیش`; }
export async function pyHome() {
  const [tr, acc] = [await D.tierOf(ownerId()), await accountRow()];
  const eng = await flag('acl_on', '1'), paused = (await getS('acl_paused', '0')) === '1', on = eng && !paused;
  const txt = [`🤖 <b>Self panel</b>: پنل سلف`, `👤 <b>Pv</b>: <code>…${esc(String(acc?.phone || '').slice(-4))}</code>`, await subBlock(),
    `🔌 <b>On off</b>: وضعیت: ${on ? '🟢 روشن' : '🔴 خاموش'} · 🏷 پلن: <b>${NAME[tr]}</b>`,
    await hbLine(), '',
    '🃏 <b>Auto AD</b>: تبلیغات، فوروارد کانال، سندر و آنالیز', '🎁 <b>Auto Nft</b>: خرید خودکار گیفت', '💬 <b>Auto chat</b>: پاسخ خودکار، عشق/دشمن/رفیق، ری‌اکشن',
    '💥 <b>Story</b>: ساعت یا وضعیت آنلاین کنار نام', '🧰 <b>Tools</b>: خوشامد گروه، جوین اجباری پیوی', '📚 <b>Halp</b>: راهنما و آمار', '🔒 <b>Need</b> = نیازمند پلن بالاتر'].join('\n');
  return [txt, kb(
    [B(lk(tr, 'promax') + '🃏Auto AD | تبچی🃏', 's:tabchi'), B(lk(tr, 'vip') + '🎁Auto Nft | خرید🎁', 's:gf')],
    [B('💬Auto chat | چت💬', 's:chat'), B('💥Story | وضعیت💥', 's:clk')],
    [B('🧰 ابزار ها | Tools 🧰', 's:tools'), B('📚 Halp | راهنما 📚', 's:help')],
    [B('🛡 گزارش تخلف و پیگیری', 's:report')])];
}
export async function pyChat() {
  const n = async q => Number((await get(q)).n || 0);
  const [nr, nrel, nrx, tr] = [await n('SELECT COUNT(*) AS n FROM replies'), await n('SELECT COUNT(*) AS n FROM rels'), await n('SELECT COUNT(*) AS n FROM areact'), await D.tierOf(ownerId())];
  const txt = ['💬 <b>Auto chat | چت</b>', '━━━━━━━━━━━━━━━', `💬 <b>Reply</b> (${nr}): پاسخ خودکار؛ به کلمه‌ها در گروه/پیوی جواب می‌دهد.`, `❤️ <b>Love · Enemy · Friend</b> (${nrel}): عشق/دشمن/رفیق: برای هر نفر جملهٔ مخصوص.`,
    `🥰 <b>React</b> (${nrx}): ری‌اکشن؛ روی همهٔ پیام‌های یک نفر ری‌اکشن می‌زند.`, '', `⏱ <b>Limit</b>: سقف پاسخ خودکار <b>${CAP[tr]}</b> در ساعت`].join('\n');
  return [txt, kb([B('💬 پاسخ خودکار', 's:ar'), B('🤖 هوش مصنوعی', 's:ai')], [B('❤️ عشق/دشمن/رفیق', 's:prel'), B('🥰 ری‌اکشن', 's:prx')], back())];
}
export async function pyTabchi() {
  const tr = await D.tierOf(ownerId());
  const txt = ['🃏 <b>Auto AD | تبچی</b>', '━━━━━━━━━━━━━━━', '📢 <b>Ads</b>: تبلیغات؛ بنر + مقصد + زمان‌بندی.', '🔁 <b>Forward</b>: فوروارد کانال؛ پست‌های جدید کانال را خودکار فوروارد می‌کند.',
    '🔍 <b>Sender</b>: سندر و آنالیز؛ فعال‌های یک گروه، ارسال/فوروارد همگانی و تشخیص Premium/Gift.', '', '🔒 <b>Need</b> = نیازمند پلن بالاتر'].join('\n');
  return [txt, kb([B(lk(tr, 'promax') + '📢 تبلیغات', 's:ads'), B(lk(tr, 'promax') + '🔁 فوروارد کانال', 's:fwds')], [B(lk(tr, 'pro') + '🔍 سندر و آنالیز', 's:an:0')], back())];
}
export async function pyTools() {
  const tr = await D.tierOf(ownerId());
  const nw = Number((await get('SELECT COUNT(*) AS n FROM wgroups WHERE welcome_on=1')).n || 0);
  const txt = ['🧰 <b>ابزار ها | Tools</b>', '━━━━━━━━━━━━━━━', `👋 <b>Welcome</b> (${nw}): خوشامد گروه؛ با ورود هر عضو جدید او را تگ می‌کند.`,
    '🔒 <b>Join</b>: جوین اجباری پیوی؛ فقط اعضای کانالت می‌توانند در پیوی پیام بدهند.', '', '⌨️ <b>Commands</b>: دستورها (در هر چتی):', '• <code>سلف اف</code> / <code>سلف آن</code> — خاموش/روشن‌کردن سلف',
    '• <code>تاس 4</code> — تاسی که عدد دلخواه (۱ تا ۶) بیاید', '• <code>پنل</code> — باز کردن همین پنل'].join('\n');
  return [txt, kb([B('👋 خوشامد گروه', 's:wg:0'), B(lk(tr, 'pro') + '🔒 جوین اجباری پیوی', 's:pvg')], [B('✏️ خوشامد پیوی', 's:aclw')], back())];
}
export async function pyStory() {
  const f = await D.fx(), font = Number(await getS('fx_font', '0')), mode = await getS('fx_mode', 'clock'), pre = await getS('fx_prefix', ''), dot = mode === 'dot';
  const on = v => (v ? '✅ روشن' : '⛔ خاموش');
  const hhmm = new Date(Date.now() + 12600000).toISOString().slice(11, 16), base = pre || f.last_name || f.first_name || 'نام';
  const sample = dot ? '🟢' : D.fontize ? D.fontize(hhmm, font) : hhmm;
  const txt = ['💥 <b>Story | وضعیت</b>', `🕐 <b>Name clock</b>: ${dot ? 'آنلاین/آفلاین' : 'ساعت'} کنار نام ${on(f.name_on)}`, `📝 <b>Bio clock</b>: ساعت در بیو ${on(f.bio_on)}`,
    `حالت: <b>${dot ? '🟢 آنلاین/آفلاین' : '🕒 ساعت'}</b>`, ...(dot ? [] : [`🔤 <b>Font</b>: فونت <b>${D.fonts[font][1]}</b>`]),
    `\n👤 نام اصلی اکانت: <b>${esc(f.first_name) || '—'}</b>\n🏷 متن کنار نام: ${esc(pre) || 'همان نام اصلی'}`, `\n👁 <b>Demo</b>: <b>${esc(base)} | ${sample}</b>`,
    dot ? 'وقتی در تلگرام آنلاینی 🟢 و وقتی آفلاینی ⚫️ کنار نام می‌آید (تا چند ده ثانیه تأخیر دارد؛ پایش سریع‌تر هزینهٔ بیشتری دارد).' : 'ساعت فقط در مرز هر دقیقه به‌روز می‌شود.'].join('\n');
  return [txt, kb([B((f.name_on ? '⏸ ' : '▶️ ') + 'ساعت کنار نام', 's:pfx:name_on'), B((f.bio_on ? '⏸ ' : '▶️ ') + 'ساعت در بیو', 's:pfx:bio_on')],
    [B((dot ? '' : '• ') + '🕒 ساعت', 's:pfxm:clock'), B((dot ? '• ' : '') + '🟢 آنلاین/آفلاین', 's:pfxm:dot')],
    [B('🔤 فونت', 's:pfxs'), B('🏷 متن کنار نام', 's:pfxp')], [B('♻️ به‌روزرسانی نام اصلی', 's:pfxr')], back('home'))];
}
export async function pyFonts() {
  const cur = Number(await getS('fx_font', '0')), rows = [];
  for (let i = 0; i < D.fonts.length; i += 2) rows.push([i, i + 1].filter(x => x < D.fonts.length).map(x => B((x === cur ? '✅ ' : '') + (D.fontize ? D.fontize('12:30', x) : '12:30') + ' ' + D.fonts[x][1], `s:pfxf:${x}`)));
  rows.push(back('clk')); return ['🔤 فونت ساعت', kb(...rows)];
}
/** متن «متن کنار نام» */
export async function pyMessage(m, state) {
  if (state?.a !== 'fxpre' || m.from.id !== ownerId()) return false;
  const t = String(m.text || '').trim(); if (!t) return true;
  await kvDel(`st:${m.from.id}`);
  if (!/^(لغو|cancel)$/i.test(t)) { await putS('fx_prefix', t === 'پیش‌فرض' ? '' : t.slice(0, 40)); await run("UPDATE acfx SET last='' WHERE id=1"); }
  const [tx, k] = await pyStory(); await send(m.chat.id, tx, k); return true;
}
async function nameOf(id) { const x = await kvGet(`aclh:${id}`); return x?.name || String(id); }
export async function pyRel() {
  const rows = [];
  for (const r of Object.keys(REL_TITLES)) rows.push([B(`${REL_TITLES[r]} (${Number((await get('SELECT COUNT(*) AS n FROM rels WHERE rel=:r', { r })).n || 0)})`, `s:rell:${r}`)]);
  return ['❤️ <b>عشق / دشمن / رفیق</b>\nروی پیام کاربر ریپلای کن و بفرست:\n<code>تنظیم عشق</code> | <code>تنظیم دشمن</code> | <code>تنظیم رفیق</code>\nحذف: <code>حذف عشق</code> | <code>حذف دشمن</code> | <code>حذف رفیق</code> (با ریپلای)', kb(...rows, back('chat'))];
}
export async function pyRell(rel) {
  if (!REL_TITLES[rel]) return pyRel();
  const items = await all('SELECT target,name FROM rels WHERE rel=:r ORDER BY id DESC LIMIT 20', { r: rel });
  return [`${REL_TITLES[rel]}\n` + (items.length ? items.map(i => `• ${esc(short(i.name || i.target))}`).join('\n') : 'لیست خالی است.'),
    kb(...items.map(i => [B(`🗑 ${short(i.name || i.target, 24)}`, `s:reldel:${rel}:${i.target}`)]), back('prel'))];
}
export async function pyRx() {
  const items = await all('SELECT target,emoji FROM areact LIMIT 20'); const names = await Promise.all(items.map(i => nameOf(i.target)));
  return ['🥰 <b>ری‌اکشن خودکار</b>\nروی پیام کاربر ریپلای کن: <code>ری اکشن 🥰</code>\nحذف: ریپلای + <code>حذف ری اکشن</code>\n\n' + (items.length ? items.map((i, k) => `• ${esc(short(names[k]))} → ${esc(i.emoji)}`).join('\n') : 'لیست خالی است.'),
    kb(...items.map((i, k) => [B(`🗑 ${short(names[k], 20)} ${i.emoji}`, `s:rxdel:${i.target}`)]), back('chat'))];
}
const VIEWS = { chat: pyChat, tabchi: pyTabchi, tools: pyTools, clk: pyStory, prel: pyRel, prx: pyRx, report: reportHome };
/** callbackهای پنل پایتونی؛ فقط مالک. true اگر مصرف شد. */
export async function pyCallback(q) {
  const [, act, a1, a2] = String(q.data || '').split(':');
  if (!(act in VIEWS) && !['pfx', 'pfxf', 'pfxm', 'pfxs', 'pfxp', 'pfxr', 'rell', 'reldel', 'rxdel'].includes(act)) return false;
  if (q.from.id !== ownerId()) { await answer(q, 'فقط سازندهٔ ربات.', true); return true; }
  let err = '';
  if (act === 'pfx') { if (a1 === 'name_on' || a1 === 'bio_on') err = (await D.fxToggle(a1)) || ''; }
  else if (act === 'pfxf') { const i = Number(a1); if (i >= 0 && i < D.fonts.length) await putS('fx_font', String(i)); await run("UPDATE acfx SET last='' WHERE id=1"); }
  else if (act === 'pfxm') { await putS('fx_mode', a1 === 'dot' ? 'dot' : 'clock'); await run("UPDATE acfx SET last='' WHERE id=1"); }
  else if (act === 'pfxp') { await kvSet(`st:${q.from.id}`, { a: 'fxpre' }, 180); await answer(q); await send(q.message.chat.id, '🏷 متنی که کنار ساعت/نقطه بیاید را بفرست (مثلاً اسم کوتاه). «پیش‌فرض» = همان نام اصلی. «لغو» = انصراف'); return true; }
  else if (act === 'pfxr') { const r = await useAccount('me'); if (r.ok) { await run('UPDATE acfx SET first_name=:f,last_name=:l WHERE id=1 AND name_on=0', { f: r.r.first, l: String(r.r.last).replace(/\s*\|\s*\S+$/, '') }); } else err = r.error; }
  else if (act === 'reldel') await run('DELETE FROM rels WHERE rel=:r AND target=:t', { r: a1, t: Number(a2) });
  else if (act === 'rxdel') await run('DELETE FROM areact WHERE target=:t', { t: Number(a1) });
  await answer(q, err ? `ناموفق: ${err}`.slice(0, 190) : '', !!err);
  const [t, k] = act === 'pfxs' ? await pyFonts() : act === 'rell' ? await pyRell(a1) : act === 'reldel' ? await pyRell(a1) : act === 'rxdel' ? await pyRx() : ['pfx', 'pfxf', 'pfxm', 'pfxp', 'pfxr'].includes(act) ? await pyStory() : await VIEWS[act]();
  await edit(q, t, k); return true;
}
