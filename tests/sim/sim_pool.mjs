// شبیه‌ساز ۱۰۰ بازیکن ساقی‌پول: دستورها و دکمه‌های تصادفی (سید ثابت)، همزمانی، بن، قفل، گروه/خصوصی.
// اجرا: SAGHI_NO_REMOTE=1 node --no-warnings --import ./tests/register.mjs tests/sim/sim_pool.mjs [seed] [steps]
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const SEED = Number(process.argv[2] || process.env.SIM_SEED || 12345), STEPS = Number(process.argv[3] || process.env.SIM_STEPS || 1500);
let s = SEED >>> 0;
const rand = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const ri = (a, b) => a + Math.floor(rand() * (b - a + 1));
const pick = a => a[Math.floor(rand() * a.length)];
Math.random = rand;
try { globalThis.crypto.getRandomValues = a => { for (let i = 0; i < a.length; i++) a[i] = Math.floor(rand() * 256) >>> 0; if (a instanceof Uint32Array) for (let i = 0; i < a.length; i++) a[i] = Math.floor(rand() * 4294967296) >>> 0; return a; }; } catch { /* */ }
// ساعت جعلی
let clock = Date.parse('2026-12-01T08:00:00Z');
Date.now = () => clock;
const adv = sec => { clock += sec * 1000; };

const { openDb, setApi, calls } = await import('../mock-sdk.mjs');
const S = await import('../../bots/pool/tgcloud/schema.js');
const path = '/tmp/saghi-sim-pool.db';
for (const x of ['', '-wal', '-shm']) if (existsSync(path + x)) rmSync(path + x);
openDb(path, Object.values(S).map(t => t.ddl()));
const OWNER = 1; globalThis.__saghiOwnerId = () => OWNER;
const P = await import('../../bots/pool/tgcloud/lib/pool_main.js');
const K = await import('../../bots/pool/tgcloud/lib/kit.js');
const R = await import('../../bots/pool/tgcloud/lib/retention.js');
const LV = await import('../../bots/pool/tgcloud/lib/level_rewards.js');
const X = await import('../../bots/pool/tgcloud/lib/owner_ext.js');

const problems = [], exceptions = [];
const bannedIds = new Set(), lockedFeatures = [];
const bad = (k, d) => { if (problems.length < 200) problems.push(`${k}: ${d}`); };
process.on('unhandledRejection', e => exceptions.push('unhandledRejection: ' + (e?.stack || e)));
const ALLOWED_TAGS = /<\/?(b|i|u|s|code|pre|a( href="[^"]*")?|tg-spoiler|em|strong)>/g;
const BADTXT = /undefined|NaN|\[object Object\]|Infinity|\bnull\b/;
const pools = new Map(); // chat -> callbacks
const all_cb = [];
let lastReply = '';
function checkText(where, t) {
  if (t == null) return;
  t = String(t);
  if (BADTXT.test(t)) bad('badtext', `${where}: ${t.slice(0, 160)}`);
  if (t.length > 4096) bad('toolong', where + ' ' + t.length);
  if (/<[a-zA-Z\/]/.test(t.replace(ALLOWED_TAGS, ''))) bad('html', `${where}: ${t.slice(0, 160)}`);
  if (/\\n/.test(t)) bad('literal-backslash-n', `${where}: ${t.slice(0, 120)}`);
}
function checkMarkup(where, mk) {
  if (!mk?.inline_keyboard) return;
  for (const row of mk.inline_keyboard) for (const b of row) {
    if (!b.text || BADTXT.test(b.text)) bad('button-text', `${where}: ${b.text}`);
    if (b.callback_data !== undefined) {
      if (Buffer.byteLength(String(b.callback_data)) > 64) bad('cbdata>64', b.callback_data);
      if (BADTXT.test(b.callback_data)) bad('cbdata-bad', b.callback_data);
      all_cb.push(b.callback_data); if (all_cb.length > 600) all_cb.shift();
      const a = pools.get(where.chat) || []; a.push(b.callback_data); if (a.length > 40) a.shift(); pools.set(where.chat, a);
    }
  }
}
let apiFail = 0;
setApi(async (m, p) => {
  if (m === 'sendMessage' && bannedIds.has(p.chat_id)) bad('msg-to-banned', String(p.text).slice(0, 80));
  if (m === 'sendMessage' || m === 'editMessageText') { checkText(m, p.text); checkMarkup({ chat: p.chat_id }, p.reply_markup); if (m === 'sendMessage') lastReply = p.text; }
  if (m === 'answerCallbackQuery') checkText(m, p.text);
  if (m === 'getChatMember') return { status: 'member', is_member: true };
  if (m === 'getMe') return { username: 'simbot' };
  if (m === 'getChat') return { id: p.chat_id, title: 'G' };
  if (m === 'getChatAdministrators') return [];
  if (rand() < 0.01) { apiFail++; throw new Error('Bad Request: simulated'); }
  return { message_id: ri(1, 99999) };
});

const NAMES = ['علی', 'سارا', 'رضا', 'مریم', 'امیر', 'نگار', 'پویا', 'ساقی‌باز', 'Bob', '<b>هک</b>', 'A&B', 'نام خیلی خیلی خیلی خیلی طولانی که باید بریده شود', '😀', ''];
const players = Array.from({ length: 100 }, (_, i) => ({ id: 1000 + i, first_name: NAMES[i % NAMES.length] + (i % 3 ? '' : i) }));
const OWNERU = { id: OWNER, first_name: 'Owner' };
const GROUPS = [-1001, -1002, -1003].map(id => ({ id, type: 'supergroup', title: 'گروه ' + id }));
let mid = 1;
const nums = ['50', '۵۰', '٥٠', '0', '-5', '1e3', '99999999999999999999', '1.5', '', 'abc', '۱۰۰۰', '10', '9', '5000', '5001', '100', '۱۲۳۴', '٫', '  7 '];
const rn = () => pick(nums);
const WORDS = ['ساقی', 'saqi', 'غذا', 'food', 'پول', 'موجودی', 'تایمر', 'زمان', 'روزانه', 'daily', 'برترین', 'برترین‌ها', 'top', 'راهنما', 'راهنمای کامل', 'سطح', 'پیشرفت', 'ماموریت', 'مأموریت', 'دستاورد', 'دستاوردها', 'حیوانات', 'پت', 'شهر', 'شهر من', 'کارخانه', 'رابطه', 'خواستگاری', 'قبول', 'رد', 'طلاق', 'خانه', 'اسلحه‌فروشی', 'اسلحه فروشی', 'داروخانه', 'کیف', 'سلامت', 'بنگ', 'شلیک', 'حمله', 'گروه', 'ماموریت گروهی', 'رتبه گروه', 'خزانه گروه', 'اتحاد', 'تحقیق اتحاد', 'رتبه اتحاد', 'ترک اتحاد', 'رتبه‌بندی', 'بازار', 'رفرال', 'املاک', 'ملک', 'اجاره', 'پنل', 'کباب', 'شیر', 'گندم', 'ملخ', 'هاپ', 'میو', 'پو', 'قور', 'help', 'کار', 'پروفایل', 'منو', 'مزرعه', 'farm', 'menu', 'بازی‌ها', 'بانک', 'لابی', 'جاسوس', 'مافیا', 'چالش چت', 'اقتصاد', 'سطوح', 'جایزه', 'هدایا', '/start', '/help@simbot', '/start ref_1005', 'start ref_abc'];
const randCode = () => Array.from({ length: 8 }, () => pick([...'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'])).join('');
function genText(me) {
  const o = rand();
  if (o < 0.35) return pick(WORDS.concat(R.retentionWords));
  const t = pick(['سکه شیر ', 'سکه خط ', 'سکه ماهی ', 'تاس ', 'دوئل ', 'واریز ', 'برداشت ', 'انتقال ', 'استفاده ', 'ساخت اتحاد ', 'پیوستن ', 'بازار فروش ', 'بازار خرید ', 'بازار لغو ', 'اسم ساقی ', 'هدیه‌مالک ', 'ادمین + ', 'گروه ادمین + ', 'قفل سطح ', 'لابی ', 'لابی تاس ', 'لابی چرخ ', '/سکه شیر ', 'دزدی ']);
  const arg = pick([() => rn(), () => rn() + ' ' + rn(), () => randCode(), () => 'سپر', () => 'نان', () => '<i>x</i>', () => '9'.repeat(30), () => String(ri(1000, 1099)), () => 'ا'.repeat(40), () => '😀 test', () => 'farm ' + rn()])();
  if (o < 0.9) return t + arg;
  return pick(['', ' ', '/', '//', '؟؟', '@', 'سلام', 'ـ', 'پول\u200c', '\u202bپول', 'پول پول', 'PUL', 'ساقی ' + rn(), '😀'.repeat(300), 'x'.repeat(5000), 'دزدی دزدی']);
}
function mkMsg(u, text, chat, reply) {
  return { from: u, chat: { id: chat.id, type: chat.type, title: chat.title }, message_id: mid++, text, date: Math.floor(clock / 1000), ...(reply ? { reply_to_message: { from: reply, message_id: 1 } } : {}) };
}
function genCallback(u) {
  const o = rand();
  if (o < 0.12) return pick(['', 'q', 'q:', 'q::', `q:${u.id}`, `q:${u.id}:`, `q:abc:collect`, 'zz:1:2:3:4:5', `q:${u.id}:up_hack`, `o:${u.id}:ul:rich`, `o:${OWNER}:ok`, `f:${u.id}:buy:99999`, `m:${u.id}:claim:../x`, 'a:1:b', `d:xxxx:y`, 'gl:1:join', 'cl:1:x', undefined, null, 12, `lv:${u.id}:x:${'9'.repeat(30)}`, `mk:${u.id}:buy:${randCode()}`, `h:${u.id}:upgrade`, `arm:${u.id}:buy:zzz`, 'x'.repeat(200)]);
  if (o < 0.5 && all_cb.length) return pick(all_cb);
  const own = pools.get(u.id) || pools.get(pick(GROUPS).id) || [];
  if (own.length) return pick(own);
  return all_cb.length ? pick(all_cb) : `q:${u.id}:panel`;
}
let nMsg = 0, nCb = 0;
async function doMsg(u, text, chat, reply) {
  nMsg++;
  try { await P.onMessage(mkMsg(u, text, chat, reply)); } catch (e) { exceptions.push(`onMessage(${u.id},${JSON.stringify(String(text).slice(0, 40))}): ${e?.stack?.split('\n').slice(0, 3).join(' | ') || e}`); }
}
async function doCb(u, data, chat) {
  nCb++;
  try { await P.onCallback({ id: 'cb' + nCb, from: u, data, message: { message_id: ri(1, 999), chat: { id: chat.id, type: chat.type } } }); } catch (e) { exceptions.push(`onCallback(${u.id},${JSON.stringify(String(data).slice(0, 60))}): ${e?.stack?.split('\n').slice(0, 3).join(' | ') || e}`); }
}
const privChat = u => ({ id: u.id, type: 'private' });
const pickChat = u => (rand() < 0.4 ? pick(GROUPS) : privChat(u));
async function action() {
  const u = rand() < 0.02 ? OWNERU : pick(players), chat = pickChat(u);
  const kind = rand();
  const one = async () => {
    if (rand() < 0.62) {
      const reply = rand() < 0.35 ? (rand() < 0.1 ? { id: 777, is_bot: true, first_name: 'bot' } : (rand() < 0.1 ? u : pick(players))) : null;
      return doMsg(u, genText(u), chat, reply);
    }
    return doCb(u, genCallback(u), chat);
  };
  if (rand() < 0.12) { const n = ri(2, 5); await Promise.all(Array.from({ length: n }, one)); } else await one();
}
// ── فاز ۰: وضعیت اولیه ──
for (const p of players) await doMsg(p, 'پول', privChat(p));
await doMsg(OWNERU, 'پنل', privChat(OWNERU));
for (const p of players.slice(0, 10)) await K.kvSet(`ban:${p.id}`, { by: OWNER }, 0), bannedIds.add(p.id);
for (const f of ['pets', 'factory']) { await K.run('INSERT INTO settings(key,value) VALUES(:k,:v) ON CONFLICT(key) DO UPDATE SET value=:v', { k: 'pool_owner:lock:' + f, v: '1' }); lockedFeatures.push(f); }
// ── ثروت اولیه تا بیشتر مسیرها فعال شوند ──
for (const p of players) await K.run('UPDATE users SET money=:m,diamonds=:d WHERE id=:i', { m: ri(20, 20000), d: ri(0, 20), i: p.id });
const snap = async () => {
  const rows = await K.all('SELECT * FROM users');
  for (const r of rows) for (const c of ['money', 'bank', 'diamonds', 'tickets', 'common_chests', 'unc', 'hunger', 'xp', 'level', 'factory_unclaimed', 'referral_count', 'power', 'speed', 'quality', 'belly'])
    if (!Number.isFinite(Number(r[c])) || Number(r[c]) < 0) bad('negative/NaN', `user ${r.id} ${c}=${r[c]}`);
  return rows;
};
// ── مقایسهٔ تایمرها با نمایش «پول» ──
async function timerCheck(p) {
  const t = Math.floor(clock / 1000), id = p.id;
  if (bannedIds.has(id)) return;
  calls.length = 0; await doMsg(p, 'پول', privChat(p));
  const out = calls.filter(c => c.m === 'sendMessage' && c.p.chat_id === id).map(c => c.p.text).join('\n');
  if (!out) return;
  const u = await K.get('SELECT * FROM users WHERE id=:i', { i: id });
  const cds = await K.all("SELECT k,until FROM kv WHERE k LIKE :p AND until>:t", { p: `cd:${id}:%`, t });
  const need = [];
  for (const c of cds) { const key = c.k.split(':')[2]; if (key === 'work') need.push(['کار', c]); if (key === 'steal') need.push(['دزدی', c]); }
  if (!cds.some(c => c.k.endsWith(':work'))) need.push(['کار', null]);
  const ups = await K.all("SELECT k,v FROM kv WHERE k LIKE :p", { p: `up:${id}:%` });
  for (const x of ups) { try { if (JSON.parse(x.v).at > t) need.push(['ارتقا', x]); } catch { /* */ } }
  if (t - Number(u.food) < 3600) need.push(['غذا', null]);
  need.push(['روزانه', null]);
  for (const [label, c] of need) if (!out.includes(label)) bad('timer-missing', `user ${id} «پول» reply lacks ${label} (${c?.k || ''})`);
  if (!/تایمرها/.test(out)) bad('timer-missing', `user ${id} reply has no timers header`);
}
const wlog = new Map(); // کنترل فاصلهٔ کار
// ── حلقهٔ اصلی ──
for (let i = 0; i < STEPS; i++) {
  await action();
  const o = rand(); adv(o < 0.7 ? ri(0, 90) : o < 0.95 ? ri(100, 3600) : ri(3600, 90000));
  if (i % 7 === 0) await timerCheck(pick(players));
  if (i % 50 === 0) { try { await P.tick(); } catch (e) { exceptions.push('tick: ' + e); } await snap(); }
}
await P.tick();
const rows = await snap();
await K.run("DELETE FROM settings WHERE key LIKE 'pool_owner:lock:%' OR key='pool_owner:economy_frozen'"); await K.run("DELETE FROM settings WHERE key='economy_frozen'");
// ── سناریوی قطعی تایمرها: بعد از هر کنش، «پول» و «تایمر» باید زمان باقی‌مانده را نشان دهند ──
{
  const p = { id: 4242, first_name: 'تایمر' }, c = privChat(p), say = async txt => { calls.length = 0; await doMsg(p, txt, c); return calls.filter(x => x.m === 'sendMessage').map(x => x.p.text).join('\n'); };
  await say('پول'); await K.run('UPDATE users SET money=50000 WHERE id=4242');
  await say('کار'); await say('غذا'); await say('روزانه');
  calls.length = 0; await doCb(p, 'q:4242:up_power', c);
  for (const w of ['پول', 'تایمر', 'ساقی']) {
    const o = await say(w);
    for (const need of [/💼 کار.*دیگر/, /غذا: .*دیگر/, /روزانه: .*دیگر/, /ارتقا قدرت: .*دیگر/]) if (!need.test(o)) bad('timer-scenario', `«${w}» lacks ${need}: ${o.replace(/\n/g, ' | ').slice(0, 300)}`);
  }
  const o2 = await say('پول'); if (/کار: ✅ آماده/.test(o2)) bad('timer-scenario', 'work shown ready during cooldown');
  adv(7200); const o3 = await say('پول'); if (!/کار: ✅ آماده/.test(o3)) bad('timer-scenario', 'work not shown ready after cooldown: ' + o3.slice(0, 200));
  if (!/غذا: ✅ آماده/.test(o3)) bad('timer-scenario', 'food not ready after 2h');
}
// ── غذای فوری با الماس + ساقی مرده بدون درآمد غیرفعال ──
{
  const p = { id: 4343, first_name: 'غذا' }, c = privChat(p), say = async txt => { calls.length = 0; await doMsg(p, txt, c); return calls.filter(x => x.m === 'sendMessage').map(x => x.p.text).join('\n'); };
  await say('پول'); await say('غذا'); await K.run('UPDATE users SET diamonds=10,unc=0,hunger=50 WHERE id=4343');
  const o = await say('غذا'); if (!/دریافت فوری/.test(JSON.stringify(calls.map(x => x.p.reply_markup || {})))) bad('foodskip', 'no skip button: ' + o);
  await Promise.all([doCb(p, 'q:4343:foodskip', c), doCb(p, 'q:4343:foodskip', c)]);
  const r = await K.get('SELECT diamonds d FROM users WHERE id=4343'); if (Number(r.d) !== 4) bad('foodskip', 'diamonds after double click = ' + r.d + ' (expected 4)');
  await K.run("UPDATE users SET life_state=:l,hunger=100,unc=0,calc=:c WHERE id=4343", { l: JSON.stringify({ dead_until: Math.floor(clock / 1000) + 99999 }), c: Math.floor(clock / 1000) - 3000 });
  await say('ساقی'); const d = await K.get('SELECT unc FROM users WHERE id=4343'); if (Number(d.unc) !== 0) bad('dead-saqi', 'earned income while dead: ' + d.unc);
}
// ── هم‌زمانی روی یک کاربر ──
{
  const p = players[50]; await K.run('UPDATE users SET money=1000,bank=0,diamonds=0 WHERE id=:i', { i: p.id });
  const before = await K.get('SELECT money,bank FROM users WHERE id=:i', { i: p.id });
  await Promise.all(Array.from({ length: 8 }, () => doMsg(p, 'واریز 400', privChat(p))));
  const a = await K.get('SELECT money,bank FROM users WHERE id=:i', { i: p.id });
  if (a.money < 0 || a.money + a.bank !== before.money + before.bank + 0 && a.money + a.bank < before.money + before.bank) bad('concurrent-deposit', JSON.stringify(a));
  if (a.bank > 1200) bad('concurrent-deposit', 'overdraft ' + JSON.stringify(a));
}
// ── ثبت دفتر: روزانهٔ تکراری و فاصلهٔ کار ──
{
  const led = await K.all("SELECT user_id,reason,created_at FROM pool_ledger WHERE reason IN ('daily_reward','work_reward') ORDER BY user_id,created_at");
  const lastW = new Map(), dailyDay = new Map();
  for (const l of led) {
    if (l.reason === 'work_reward') { const pv = lastW.get(l.user_id); if (pv !== undefined && l.created_at - pv < 290) bad('work-cooldown', `user ${l.user_id} gap ${l.created_at - pv}s`); lastW.set(l.user_id, l.created_at); }
    else { const d = Math.floor((l.created_at + 12600) / 86400), k = l.user_id + ':' + d; if (dailyDay.has(k)) bad('duplicate-daily', k); dailyDay.set(k, 1); }
  }
  // بن‌شده‌ها پس از بن هیچ پاداشی نگرفته باشند
  for (const id of bannedIds) { const r = await K.get("SELECT COUNT(*) n FROM pool_ledger WHERE user_id=:i AND reason IN ('work_reward','daily_reward') AND created_at>:t", { i: id, t: 0 }); if (r && Number(r.n) > 0) { const d = await K.all("SELECT reason,counterparty,created_at FROM pool_ledger WHERE user_id=:i AND reason IN ('work_reward','daily_reward')", { i: id }); bad('banned-reward', `banned ${id} got ${JSON.stringify(d)}`); }; }
  const dup = await K.all("SELECT user_id,reason,COUNT(*) n FROM pool_ledger WHERE reason LIKE 'level%' OR reason LIKE 'mission%' OR reason LIKE 'achievement%' GROUP BY user_id,reason,created_at HAVING n>1");
  void dup;
}
console.log(`sim_pool seed=${SEED} steps=${STEPS} messages=${nMsg} callbacks=${nCb} apiFail=${apiFail} users=${rows.length}`);
{ const h = await K.all('SELECT reason,COUNT(*) n FROM pool_ledger GROUP BY reason ORDER BY n DESC LIMIT 25'); console.log('ledger coverage: ' + h.map(x => x.reason + '=' + x.n).join(' ')); }
const uniq = a => [...new Map(a.map(x => [x.replace(/\d+/g, '#').slice(0, 110), x])).values()];
if (exceptions.length) { console.log('EXCEPTIONS (' + exceptions.length + '):'); for (const e of uniq(exceptions).slice(0, 25)) console.log('  ' + e); }
if (problems.length) { console.log('PROBLEMS (' + problems.length + '):'); for (const e of uniq(problems).slice(0, 40)) console.log('  ' + e); }
if (exceptions.length || problems.length) process.exitCode = 1; else console.log('OK: no invariant violations');
