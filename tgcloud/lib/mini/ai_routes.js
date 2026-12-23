// پشتیبان هوشمند مینی‌اپ + تنظیمات هوش مصنوعی (مالک). کلید هرگز به کلاینت برنمی‌گردد.
import * as W from '../wallet/core.js';
import * as F from '../factory.js';
import * as AI from '../ai.js';
import { notice } from '../notices.js';
import { report } from './report_routes.js';
import { all, get } from '../wallet/sql.js';
import { SUPPORT_SYSTEM, BOSS_SYSTEM } from '../ai_kb.js';
import { guard, err, ownerOnly, audit, OWNER } from './guard.js';

const day = () => Math.floor((Date.now() / 1000 + 12600) / 86400);
async function bump(key, max) {
  const [d, n] = String(await W.setting(key, '')).split(':').map(Number);
  const cur = d === day() ? n || 0 : 0;
  if (cur >= max) return false;
  await W.setSetting(key, `${day()}:${cur + 1}`); return true;
}
const GLOBAL_CAP = 3000;
const WHY = { AI_TIMEOUT: 'پاسخ از سمت میزبان دیر شد', AI_HOSTDOWN: 'ارتباط با میزبان Cloudflare برقرار نشد', AI_NET: 'ارتباط با سرویس هوش مصنوعی (هم مستقیم، هم از راه میزبان) برقرار نشد', AI_NO_KEY: 'کلید ثبت نشده', AI_OFF: 'هوش مصنوعی روی میزبان خاموش/بدون کلید است (یک بار از مدیریت ذخیره بزن)', AI_EMPTY: 'مدل جواب خالی داد', AI_HTTP_400: 'درخواست رد شد (مدل یا کلید)', AI_HTTP_401: 'کلید نامعتبر', AI_HTTP_403: 'کلید اجازه ندارد یا منطقه محدود است', AI_HTTP_404: 'مدل پیدا نشد', AI_HTTP_429: 'سقف مصرف پر است', AI_HTTP_503: 'سرویس شلوغ است (موقت)', AI_HTTP_500: 'خطای موقت سرویس' };
async function logAiErr(where, e, c) {
  const code = AI.detail(e), base = code.split(':')[0];
  try { await notice('error', 'ai', `خطای هوش مصنوعی (${where})\nکد: ${code}\nمعنی: ${WHY[base] || 'نامشخص'}\nمدل: ${c?.model || '-'}${AI_LAST.via ? '\nمسیر: ' + AI_LAST.via : ''}`); } catch { /* نادیده */ }
}
const AI_LAST = AI.generate;

export async function supportChat(ctx, _q, d) {
  const { uid } = await guard(ctx, true);
  const c = await AI.config();
  if (!c.on || !c.support || (!c.key && !c.groq_key && !(c.llm_key && c.llm_url))) err('پشتیبان هوشمند فعلاً خاموش است؛ از مالک بپرس.');
  let q = String(d?.q || '').trim().slice(0, 500);
  const code = String(await W.setting('ai_boss_code', '')).trim();
  const isOwner = String(uid) === String(OWNER);
  const strip = t => (code ? String(t).split(code).join('…') : String(t));
  let boss = false;
  if (isOwner && code.length >= 4) {
    if (q.includes(code)) await W.setSetting(`ai_boss:${uid}`, String(Math.floor(Date.now() / 1000) + 3600)); // یک ساعت باز می‌ماند
    boss = Number(await W.setting(`ai_boss:${uid}`, '0')) > Math.floor(Date.now() / 1000);
  }
  q = strip(q);
  if (q.length < 2) err('سؤالت را بنویس.');
  if (boss) {
    const t = q.replace(/[\s….!؟?]+/g, ' ').trim();
    if (/(از\s*پنل\s*خارج|مثل\s*(یه\s*)?کاربر|حالت\s*عادی|کاربر\s*عادی|خروج\s*از\s*(حالت\s*)?رئیس|رئیس\s*خاموش)/.test(t)) {
      await W.setSetting(`ai_boss:${uid}`, '0');
      return { ok: true, a: '👋 باشه رئیس، از حالت رئیس خارج شدم و از الان مثل یک کاربر عادی جواب می‌دهم. هر وقت خواستی کد را بفرست تا برگردم.', boss: false };
    }
    if (t.length <= 24 && /^(آمار|گزارش|وضعیت)/.test(t)) return { ok: true, a: '📊 آمار فعلی\n' + (await bossFacts(ctx)).map(x => '• ' + x).join('\n') + '\n\nجزئیات بیشتر: مدیریت ← گزارش درآمد.', boss: true };
    if (t.length <= 24 && /^تست/.test(t)) return { ok: true, a: await bossTest(c), boss: true };
  }
  if (!boss) {
    if (!(await bump(`aiu:${uid}`, c.daily))) err(`سقف روزانهٔ پرسش (${c.daily}) پر شد؛ فردا دوباره بپرس.`);
    if (!(await bump('aig', GLOBAL_CAP))) err('پشتیبان امروز پرمشغله است؛ کمی بعد دوباره بپرس.');
  }
  const hist = (Array.isArray(d?.hist) ? d.hist : []).slice(-6).map(h => ({ role: h?.r === 'a' ? 'model' : 'user', text: strip(String(h?.t || '').slice(0, 500)) })).filter(m => m.text);
  while (hist.length && hist[0].role !== 'user') hist.shift();
  const msgs = [...hist, { role: 'user', text: q }];
  const system = boss ? BOSS_SYSTEM + '\n\nآمار:\n' + (await bossFacts(ctx)).join('\n') : SUPPORT_SYSTEM + '\n\nوضعیت کاربر (فقط برای مشاوره به خودش):\n' + (await userFacts(uid));
  try { return { ok: true, a: await AI.generate(c, { system, messages: msgs, max: boss ? 600 : 520 }), boss }; }
  catch (e) { await logAiErr('پشتیبان مینی‌اپ', e, c); err(AI.safeErr(e)); }
}
async function userFacts(uid) {
  try {
    const bots = await all('SELECT kind,displayName,status FROM child_bots WHERE ownerTelegramId=:u ORDER BY id DESC LIMIT 8', { u: String(uid) });
    return bots.length ? 'ربات‌های ساخته‌شدهٔ این کاربر: ' + bots.map(b => `${b.kind} «${String(b.displayName).slice(0, 30)}» (${b.status})`).join('، ') : 'این کاربر هنوز رباتی نساخته است.';
  } catch { return 'نامشخص'; }
}
async function bossFacts(ctx) {
  const out = [];
  try { const r7 = await report(ctx, null, { days: 7 }), r30 = await report(ctx, null, { days: 30 });
    out.push(`درآمد خالص ۷ روز: ${r7.net.ton} GRAM و ${r7.net.stars} استارز؛ ۳۰ روز: ${r30.net.ton} GRAM و ${r30.net.stars} استارز`, `واریز ۳۰ روز: ${r30.deposits.ton} GRAM، ${r30.deposits.stars} استارز`, `کاربران جدید ۷ روز: ${r7.new_users}، ۳۰ روز: ${r30.new_users}`,
      'ساخت ربات ۳۰ روز: ' + (r30.bots_built.map(b => `${b.id}=${b.n}`).join('، ') || 'هیچ'), 'منبع درآمد ۳۰ روز: ' + (r30.categories.map(c => `${c.label}=${c.ton}GRAM/${c.stars}⭐`).join('، ') || 'هیچ')); } catch { out.push('گزارش درآمد در دسترس نبود'); }
  const n = async (q) => { try { return Number((await get(q))?.n || 0); } catch { return -1; } };
  out.push(`کل کاربران: ${await n('SELECT COUNT(*) AS n FROM mk_users')}`, `کل رباتِ ساخته‌شده: ${await n('SELECT COUNT(*) AS n FROM child_bots')}`, `اعلان‌/خطای ثبت‌شده: ${await n('SELECT COUNT(*) AS n FROM admin_notices')}`, `برداشت‌های در انتظار: ${await n("SELECT COUNT(*) AS n FROM mk_withdrawals WHERE status='pending'")}`);
  return out;
}
async function bossTest(c) {
  const rows = await all("SELECT text,created_at FROM admin_notices WHERE source='ai' ORDER BY id DESC LIMIT 3").catch(() => []);
  const [d, n] = String(await W.setting('aig', '')).split(':').map(Number);
  return ['🧪 وضعیت هوش مصنوعی', `• Gemini: ${c.key ? 'کلید دارد ✅' : 'کلید ندارد ❌'}`, `• Groq: ${c.groq_key ? 'کلید دارد ✅' : 'کلید ندارد ❌'}`, `• اولویت: ${c.order === 'groq' ? 'اول Groq' : 'اول Gemini'}`, `• مدل Gemini: ${c.model || c.def_model}`, `• کلی: ${c.on ? 'روشن' : 'خاموش'} | پشتیبان: ${c.support ? 'روشن' : 'خاموش'} | سلف مالک: ${c.self_on ? 'روشن' : 'خاموش'}`, `• پرسش‌های امروز (همه): ${d === day() ? n || 0 : 0} از ${GLOBAL_CAP}`, rows.length ? '• آخرین خطاها:\n' + rows.map(r => '   – ' + String(r.text).split('\n').slice(0, 2).join(' | ').slice(0, 120)).join('\n') : '• خطای ثبت‌شده‌ای نیست ✅', 'برای تست کامل زنده: مدیریت ← هوش مصنوعی ← تست کامل.'].join('\n');
}
export async function aiGet(ctx) {
  const { uid } = await guard(ctx, true); ownerOnly(uid);
  const c = await AI.config();
  return { boss_code: await W.setting('ai_boss_code', ''), has_key: !!c.key, has_groq: !!c.groq_key, has_llm: !!(c.llm_key && c.llm_url), llm_url: c.llm_url, llm_model: c.llm_model, order: c.order, groq_model: c.groq_model, model: c.model, on: c.on, support: c.support, self_on: c.self_on, daily: c.daily, def_model: AI.DEF_MODEL };
}
export async function aiPost(ctx, _q, d) {
  const { uid } = await guard(ctx, true); ownerOnly(uid);
  if (d?.key !== undefined && d.key !== '') {
    if (!AI.validKey(d.key)) err('کلید معتبر به نظر نمی‌رسد.');
    await W.setSetting('ai_key', AI.cleanKey(d.key));
  }
  if (d?.groq_key !== undefined && d.groq_key !== '') { if (!AI.validKey(d.groq_key)) err('کلید Groq معتبر به نظر نمی‌رسد.'); await W.setSetting('ai_groq_key', AI.cleanKey(d.groq_key)); }
  if (d?.llm_url !== undefined && d.llm_url !== '') { const u = String(d.llm_url).trim(); if (!/^https:\/\/[A-Za-z0-9.\-]+(:\d+)?(\/[A-Za-z0-9._\-\/]*)?$/.test(u)) err('آدرس باید با https:// شروع شود.'); await W.setSetting('ai_llm_url', u.replace(/\/+$/, '')); }
  if (d?.llm_key !== undefined && d.llm_key !== '') { if (!AI.validKey(d.llm_key)) err('کلید سرویس سوم معتبر نیست.'); await W.setSetting('ai_llm_key', AI.cleanKey(d.llm_key)); }
  if (d?.llm_model !== undefined && d.llm_model !== '') { if (!AI.validModel(d.llm_model)) err('نام مدل سرویس سوم معتبر نیست.'); await W.setSetting('ai_llm_model', String(d.llm_model)); }
  if (d?.boss_code !== undefined) { const bc = String(d.boss_code).trim(); if (bc && !/^[A-Za-z0-9]{4,20}$/.test(bc)) err('کد رئیس باید ۴ تا ۲۰ حرف انگلیسی یا عدد باشد.'); await W.setSetting('ai_boss_code', bc); }
  if (d?.groq_model === 'auto') await W.setSetting('ai_groq_model', '');
  else if (d?.groq_model) { if (!AI.validModel(d.groq_model)) err('نام مدل Groq معتبر نیست.'); await W.setSetting('ai_groq_model', String(d.groq_model)); }
  if (['auto', 'groq', 'llm'].includes(d?.order)) await W.setSetting('ai_order', d.order);
  if (d?.clear_key) await W.setSetting('ai_key', '');
  if (d?.model === 'auto') await W.setSetting('ai_model', '');
  else if (d?.model !== undefined && d.model !== '') { if (!AI.validModel(d.model)) err('نام مدل معتبر نیست.'); await W.setSetting('ai_model', String(d.model)); }
  for (const k of ['on', 'support', 'self_on']) if (d && typeof d[k] === 'boolean') await W.setSetting(k === 'on' ? 'ai_on' : k === 'support' ? 'ai_support_on' : 'ai_self_on', d[k] ? '1' : '0');
  if (d?.daily !== undefined) { const n = Math.floor(Number(d.daily)); if (!(n >= 1 && n <= 500)) err('سقف روزانه بین ۱ تا ۵۰۰ باشد.'); await W.setSetting('ai_daily', String(n)); }
  const c = await AI.config();
  let test = null;
  if (d?.test && d.test !== 'all') {
    test = { ok: false };
    test.models = [];
    try { test.text = (await AI.generate(c, { messages: [{ role: 'user', text: 'فقط بنویس: سلام' }], max: 30 })).slice(0, 80); test.ok = true; test.used = AI.generate.used; test.via = AI.generate.via; }
    catch (e) { test.err = AI.detail(e); await logAiErr('تست مدیریت', e, c); }
    if (test.ok) { try { if (!c.key) throw new Error('AI_NO_KEY'); test.models = (await AI.listModels(c.key)).slice(0, 12); } catch (e) { test.list_err = AI.detail(e); } }
  }
  // برای سلف‌های روی میزبان؛ شکست آن نباید ذخیره را خراب کند
  let pushed = null;
  try { const h = F.host(); if (h?.setAi) { await h.setAi({ key: c.key, model: c.model, groq_key: c.groq_key, groq_model: c.groq_model, llm_url: c.llm_url, llm_key: c.llm_key, llm_model: c.llm_model, order: c.order, on: c.on && c.self_on, owner: String(OWNER) }); pushed = true; } } catch { pushed = false; }
  if (d?.test === 'all') { // هر سرویس × هر دو مسیر (سرور تلگرام / Cloudflare)، هم‌زمان
    const names = { gemini: c.key, groq: c.groq_key, llm: c.llm_key && c.llm_url }, jobs = [];
    for (const p of ['gemini', 'groq', 'llm']) if (names[p]) for (const via of (p === 'llm' ? ['direct'] : ['direct', 'host'])) jobs.push(AI.probe(c, p, via).then(r => ({ p, via: via === 'host' ? 'cloudflare' : 'telegram', ...r })));
    test = { ok: false, pushed, matrix: await Promise.all(jobs) }; test.ok = test.matrix.some(x => x.ok);
    for (const x of test.matrix) if (!x.ok) await logAiErr(`تست ${x.p} از ${x.via}`, new Error(x.err), c);
  }
  await audit(uid, 'mini_ai_settings', 0, '');
  return { ok: true, boss_code: await W.setting('ai_boss_code', ''), has_key: !!c.key, has_groq: !!c.groq_key, has_llm: !!(c.llm_key && c.llm_url), llm_url: c.llm_url, llm_model: c.llm_model, order: c.order, groq_model: c.groq_model, model: c.model, on: c.on, support: c.support, self_on: c.self_on, daily: c.daily, host: pushed, test };
}
