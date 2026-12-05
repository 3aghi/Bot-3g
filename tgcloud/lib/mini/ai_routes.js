// پشتیبان هوشمند مینی‌اپ + تنظیمات هوش مصنوعی (مالک). کلید هرگز به کلاینت برنمی‌گردد.
import * as W from '../wallet/core.js';
import * as F from '../factory.js';
import * as AI from '../ai.js';
import { notice } from '../notices.js';
import { SUPPORT_SYSTEM } from '../ai_kb.js';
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
  const q = String(d?.q || '').trim().slice(0, 500);
  if (q.length < 2) err('سؤالت را بنویس.');
  if (!(await bump(`aiu:${uid}`, c.daily))) err(`سقف روزانهٔ پرسش (${c.daily}) پر شد؛ فردا دوباره بپرس.`);
  if (!(await bump('aig', GLOBAL_CAP))) err('پشتیبان امروز پرمشغله است؛ کمی بعد دوباره بپرس.');
  const hist = (Array.isArray(d?.hist) ? d.hist : []).slice(-6).map(h => ({ role: h?.r === 'a' ? 'model' : 'user', text: String(h?.t || '').slice(0, 500) })).filter(m => m.text);
  while (hist.length && hist[0].role !== 'user') hist.shift();
  const msgs = [...hist, { role: 'user', text: q }];
  try { return { ok: true, a: await AI.generate(c, { system: SUPPORT_SYSTEM, messages: msgs, max: 420 }) }; }
  catch (e) { await logAiErr('پشتیبان مینی‌اپ', e, c); err(AI.safeErr(e)); }
}
export async function aiGet(ctx) {
  const { uid } = await guard(ctx, true); ownerOnly(uid);
  const c = await AI.config();
  return { has_key: !!c.key, has_groq: !!c.groq_key, has_llm: !!(c.llm_key && c.llm_url), llm_url: c.llm_url, llm_model: c.llm_model, order: c.order, groq_model: c.groq_model, model: c.model, on: c.on, support: c.support, self_on: c.self_on, daily: c.daily, def_model: AI.DEF_MODEL };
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
    for (const p of ['gemini', 'groq', 'llm']) if (names[p]) for (const via of ['direct', 'host']) jobs.push(AI.probe(c, p, via).then(r => ({ p, via: via === 'host' ? 'cloudflare' : 'telegram', ...r })));
    test = { ok: false, pushed, matrix: await Promise.all(jobs) }; test.ok = test.matrix.some(x => x.ok);
    for (const x of test.matrix) if (!x.ok) await logAiErr(`تست ${x.p} از ${x.via}`, new Error(x.err), c);
  }
  await audit(uid, 'mini_ai_settings', 0, '');
  return { ok: true, has_key: !!c.key, has_groq: !!c.groq_key, has_llm: !!(c.llm_key && c.llm_url), llm_url: c.llm_url, llm_model: c.llm_model, order: c.order, groq_model: c.groq_model, model: c.model, on: c.on, support: c.support, self_on: c.self_on, daily: c.daily, host: pushed, test };
}
