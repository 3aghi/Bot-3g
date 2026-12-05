// هوش مصنوعی (Gemini REST). کلید فقط در دیتابیس خصوصی مادر (mk_settings) و حافظهٔ میزبان می‌ماند؛ هرگز در مخزن/پاسخ API نمی‌آید.
import * as W from './wallet/core.js';

export const DEF_MODEL = 'gemini-2.5-flash';
const FALLBACK = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-flash-latest', 'gemini-1.5-flash'];
const URL_BASE = 'https://generativelanguage.googleapis.com/v1beta/models/';
export const cleanKey = k => String(k || '').trim().replace(/\s+/g, '');
export const validKey = k => /^[A-Za-z0-9._\-]{20,200}$/.test(cleanKey(k));
export const validModel = m => /^[a-z0-9.\-]{3,60}$/.test(String(m || ''));

/** req: { system, messages:[{role:'user'|'model', text}], max?, temperature? } → متن پاسخ */
export async function generate(cfg, req) {
  if (!cfg?.key) throw new Error('AI_NO_KEY');
  const contents = (req.messages || []).filter(m => m && String(m.text || '').trim()).map(m => ({ role: m.role === 'model' ? 'model' : 'user', parts: [{ text: String(m.text).slice(0, 4000) }] }));
  if (!contents.length || contents[0].role !== 'user') throw new Error('AI_BAD_INPUT');
  const body = { contents, generationConfig: { maxOutputTokens: Math.min(1024, Number(req.max) || 400), temperature: req.temperature ?? 0.6 } };
  if (req.system) body.systemInstruction = { parts: [{ text: String(req.system).slice(0, 8000) }] };
  const models = [...new Set([cfg.model || DEF_MODEL, ...FALLBACK])];
  let last = 'AI_EMPTY';
  for (const model of models) {
    let r;
    try { r = await fetch(`${URL_BASE}${model}:generateContent`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': cfg.key }, body: JSON.stringify(body) }); }
    catch { throw new Error('AI_NET'); }
    let j = null; try { j = await r.json(); } catch { /* نادیده */ }
    if (r.ok) {
      const text = (j?.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('').trim();
      if (text) { generate.used = model; return text; }
      last = 'AI_EMPTY'; continue;
    }
    last = 'AI_HTTP_' + r.status + (j?.error?.status ? ':' + j.error.status : '');
    if (r.status !== 404 && !(r.status === 400 && /model/i.test(j?.error?.message || ''))) break; // فقط «مدل پیدا نشد» مدل بعدی را امتحان می‌کند
  }
  throw new Error(last);
}
/** فهرست مدل‌های قابل‌استفادهٔ کلید (برای تست و انتخاب خودکار) */
export async function listModels(key) {
  let r; try { r = await fetch(`${URL_BASE.replace(/models\/$/, 'models')}?pageSize=100`, { headers: { 'x-goog-api-key': key } }); } catch { throw new Error('AI_NET'); }
  let j = null; try { j = await r.json(); } catch { /* نادیده */ }
  if (!r.ok) throw new Error('AI_HTTP_' + r.status + (j?.error?.status ? ':' + j.error.status : ''));
  return (j?.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent')).map(m => String(m.name || '').replace(/^models\//, '')).filter(n => /^gemini/.test(n) && !/embed|image|tts|live|vision/.test(n));
}
export const detail = e => String(e?.message || e).slice(0, 80);
export async function config() {
  return { key: await W.setting('ai_key', ''), model: (await W.setting('ai_model', DEF_MODEL)) || DEF_MODEL, on: (await W.setting('ai_on', '0')) === '1', support: (await W.setting('ai_support_on', '1')) === '1',
    daily: Math.max(1, Number(await W.setting('ai_daily', '20')) || 20), self_on: (await W.setting('ai_self_on', '1')) === '1' };
}
export const safeErr = e => { const m = String(e?.message || e); return /AI_HTTP_(401|403)/.test(m) ? 'کلید هوش مصنوعی معتبر نیست یا اجازه ندارد.' : /AI_HTTP_429/.test(m) ? 'سقف مصرف هوش مصنوعی پر شده؛ کمی بعد دوباره امتحان کن.' : /AI_HTTP_404/.test(m) ? 'مدل هوش مصنوعی پیدا نشد؛ مالک باید مدل را در مدیریت درست کند.' : /AI_NET/.test(m) ? 'ارتباط با سرور هوش مصنوعی برقرار نشد.' : 'هوش مصنوعی الان پاسخ نداد؛ کمی بعد دوباره امتحان کن.'; };
