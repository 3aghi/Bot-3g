// هوش مصنوعی (Gemini REST). کلید فقط در دیتابیس خصوصی مادر (mk_settings) و حافظهٔ میزبان می‌ماند؛ هرگز در مخزن/پاسخ API نمی‌آید.
import { fetch } from 'sdk';
import * as W from './wallet/core.js';
import * as F from './factory.js';

export const DEF_MODEL = 'gemini-3.5-flash';
const FALLBACK = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-flash-latest', 'gemini-1.5-flash'];
const GROQ_MODEL = 'llama-3.3-70b-versatile';
const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const URL_BASE = 'https://generativelanguage.googleapis.com/v1beta/models/';
export const cleanKey = k => String(k || '').trim().replace(/\s+/g, '');
export const validKey = k => /^[A-Za-z0-9._\-]{20,200}$/.test(cleanKey(k));
export const validModel = m => /^[a-z0-9.\-]{3,60}$/.test(String(m || ''));

/** req: { system, messages:[{role:'user'|'model', text}], max?, temperature? } → متن پاسخ */
const netErr = e => (/AI_TIMEOUT/.test(String(e?.message)) ? 'AI_TIMEOUT' : 'AI_NET:' + String(e?.message || e).replace(/\s+/g, ' ').slice(0, 40));
const tmo = (p, ms) => { if (typeof setTimeout !== 'function') return p; /* Telegram Serverless تایمر ندارد */ let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error('AI_TIMEOUT')), ms); })]).finally(() => { if (typeof clearTimeout === 'function') clearTimeout(t); }); };
const msgs = req => (req.messages || []).filter(m => m && String(m.text || '').trim()).map(m => ({ role: m.role === 'model' ? 'model' : 'user', text: String(m.text).slice(0, 4000) }));
const code = (r, j) => 'AI_HTTP_' + r.status + (j?.error?.status ? ':' + j.error.status : '');
const GLV = m => `${URL_BASE}${m}:generateContent`, VTX = m => `https://aiplatform.googleapis.com/v1/publishers/google/models/${m}:generateContent`;
async function gemini(cfg, req) {
  const ms = msgs(req); if (!ms.length || ms[0].role !== 'user') throw new Error('AI_BAD_INPUT');
  const body = { contents: ms.map(m => ({ role: m.role, parts: [{ text: m.text }] })), generationConfig: { maxOutputTokens: Math.min(1024, Number(req.max) || 400), temperature: req.temperature ?? 0.6 } };
  if (req.system) body.systemInstruction = { parts: [{ text: String(req.system).slice(0, 8000) }] };
  if (req.search) body.tools = [{ google_search: {} }]; // جستجوی زندهٔ وب (فقط Gemini)
  let last = 'AI_EMPTY'; const tried = [];
  const express = /^AQ\./.test(cfg.key); // کلید «Express» گوگل‌کلود (Vertex) با AQ. شروع می‌شود
  for (const model of [...new Set([cfg.model || DEF_MODEL, 'gemini-3.5-flash', 'gemini-3-flash', 'gemini-flash-latest', 'gemini-2.5-flash', 'gemini-2.0-flash'])]) { // مدل شلوغ/ناموجود ⇒ مدل بعدی
    for (const url of express ? [VTX(model), GLV(model)] : [GLV(model)]) {
      let r;
      try { r = await tmo(fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': cfg.key }, body: JSON.stringify(body) }), 20000); }
      catch (e) { throw new Error(netErr(e)); }
      let j = null; try { j = await r.json(); } catch { /* نادیده */ }
      if (r.ok) { const text = (j?.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('').trim(); if (text) { direct.used = 'gemini:' + model + (url === VTX(model) ? ':vertex' : ''); return text; } last = 'AI_EMPTY'; continue; }
      last = code(r, j); tried.push(model + (url === VTX(model) ? '/v' : '/g') + '=' + r.status);
      if (![404, 429, 503, 500, 403].includes(r.status) && !(r.status === 400 && /model/i.test(j?.error?.message || ''))) throw new Error(last);
    }
  }
  throw new Error(last + (tried.length ? ' [' + tried.join(' ').slice(0, 110) + ']' : ''));
}
const GROQ_PREF = ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'openai/gpt-oss-20b', 'openai/gpt-oss-120b', 'meta-llama/llama-4-scout-17b-16e-instruct', 'qwen/qwen3-32b'];
async function groqPick(key) {
  try {
    const r = await tmo(fetch('https://api.groq.com/openai/v1/models', { headers: { authorization: 'Bearer ' + key } }), 15000); const j = await r.json();
    const ids = (j?.data || []).map(x => String(x.id)).filter(i => !/whisper|guard|tts|embed|playai|distil/i.test(i));
    return GROQ_PREF.find(i => ids.includes(i)) || ids[0] || '';
  } catch { return ''; }
}
async function groq(cfg, req) {
  const ms = msgs(req); if (!ms.length || ms[0].role !== 'user') throw new Error('AI_BAD_INPUT');
  const model = cfg.groq_model || GROQ_MODEL;
  const body = { model, max_tokens: Math.min(1024, Number(req.max) || 400), temperature: req.temperature ?? 0.6, messages: [...(req.system ? [{ role: 'system', content: String(req.system).slice(0, 8000) }] : []), ...ms.map(m => ({ role: m.role === 'model' ? 'assistant' : 'user', content: m.text }))] };
  let r;
  try { r = await tmo(fetch(GROQ_URL, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + cfg.groq_key }, body: JSON.stringify(body) }), 20000); }
  catch (e) { throw new Error(netErr(e)); }
  let j = null; try { j = await r.json(); } catch { /* نادیده */ }
  if (!r.ok) {
    if ((r.status === 404 || /model/i.test(String(j?.error?.code || ''))) && !req._retried) { // مدل حذف شده؛ مدل کارای کلید را خودکار پیدا کن
      const m = await groqPick(cfg.groq_key); if (m && m !== model) { await W.setSetting('ai_groq_model', m).catch(() => {}); return groq({ ...cfg, groq_model: m }, { ...req, _retried: 1 }); }
    }
    throw new Error('AI_HTTP_' + r.status + (j?.error?.code ? ':' + String(j.error.code).slice(0, 24) : ''));
  }
  const text = String(j?.choices?.[0]?.message?.content || '').trim();
  if (!text) throw new Error('AI_EMPTY');
  direct.used = 'groq:' + model; return text;
}
async function llm(cfg, req) {
  const ms = msgs(req); if (!ms.length || ms[0].role !== 'user') throw new Error('AI_BAD_INPUT');
  const base = String(cfg.llm_url || '').replace(/\/+$/, ''), model = cfg.llm_model || 'freeauto';
  const body = { model, max_tokens: Math.min(1024, Number(req.max) || 400), temperature: req.temperature ?? 0.6, messages: [...(req.system ? [{ role: 'system', content: String(req.system).slice(0, 8000) }] : []), ...ms.map(m => ({ role: m.role === 'model' ? 'assistant' : 'user', content: m.text }))] };
  let r;
  try { r = await tmo(fetch(base + '/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + cfg.llm_key }, body: JSON.stringify(body) }), 25000); }
  catch (e) { throw new Error(netErr(e)); }
  let j = null; try { j = await r.json(); } catch { /* نادیده */ }
  if (!r.ok) throw new Error('AI_HTTP_' + r.status);
  const text = String(j?.choices?.[0]?.message?.content || '').trim();
  if (!text) throw new Error('AI_EMPTY');
  direct.used = 'llm:' + model; return text;
}
async function direct(cfg, req) {
  const order0 = (cfg?.order === 'llm' ? ['llm', 'gemini', 'groq'] : cfg?.order === 'groq' ? ['groq', 'gemini', 'llm'] : ['gemini', 'groq', 'llm']).filter(p => (p === 'gemini' ? cfg?.key : p === 'groq' ? cfg?.groq_key : cfg?.llm_key && cfg?.llm_url)), order = req.only ? order0.filter(p => p === req.only) : order0;
  if (!order.length) throw new Error('AI_NO_KEY');
  let last = 'AI_EMPTY', allNet = true;
  for (const p of order) {
    try { return await (p === 'gemini' ? gemini(cfg, req) : p === 'groq' ? groq(cfg, req) : llm(cfg, req)); }
    catch (e) { last = String(e?.message || e); if (/AI_BAD_INPUT/.test(last)) throw e; if (!/AI_NET|AI_TIMEOUT/.test(last)) allNet = false; }
  }
  throw new Error(allNet ? (/^AI_NET/.test(last) ? last : 'AI_NET:timeout') : last);
}
const viaHost = async b => {
  const h = F.host(); if (!h?.aiChat) throw new Error('AI_NET:no-host');
  try { return await tmo(h.aiChat(b), 40000); }
  catch (e) { const m = String(e?.message || ''); throw new Error(/AI_[A-Z0-9_]+/.test(m) ? m.match(/AI_[A-Z0-9_:]+/)[0] : 'AI_HOSTDOWN:' + m.replace(/\s+/g, ' ').slice(0, 50)); }
};
/** اگر سرور تلگرام به گوگل راه نداشت (AI_NET)، از طریق میزبان Cloudflare می‌رود. */
const viaHostFirst = async () => Number(await W.setting('ai_host_until', '0')) > Math.floor(Date.now() / 1000);
const markHost = () => W.setSetting('ai_host_until', String(Math.floor(Date.now() / 1000) + 1800)).catch(() => {});
/** تست مسیرها: via='direct' (از همین سرور تلگرام) یا 'host' (از Cloudflare)، فقط با یک سرویس (gemini|groq|llm). */
export async function probe(cfg, only, via) {
  const t0 = Date.now(), req = { messages: [{ role: 'user', text: 'فقط بنویس: سلام' }], max: 300, only };
  try { const text = via === 'host' ? await viaHost({ req }) : await direct(cfg, req); return { ok: true, ms: Date.now() - t0, text: String(text).slice(0, 40), used: via === 'host' ? 'host' : direct.used }; }
  catch (e) { return { ok: false, ms: Date.now() - t0, err: detail(e) }; }
}
export async function generate(cfg, req) {
  if (globalThis.__sbAiStub) return globalThis.__sbAiStub(req); // فقط برای آزمون‌ها
  if (await viaHostFirst()) { try { const t = await viaHost({ req }); generate.via = 'host'; generate.used = 'host'; return t; } catch { /* مستقیم هم امتحان می‌شود */ } }
  try { const t = await direct(cfg, req); generate.used = direct.used; generate.via = 'direct'; return t; }
  catch (e) { if (!/AI_NET/.test(String(e?.message))) throw e; generate.via = 'host'; await markHost(); return viaHost({ req }); }
}
/** فهرست مدل‌های قابل‌استفادهٔ کلید (برای تست و انتخاب خودکار) */
async function listDirect(key) {
  let r; try { r = await tmo(fetch(`${URL_BASE.replace(/models\/$/, 'models')}?pageSize=100`, { headers: { 'x-goog-api-key': key } }), 6000); } catch { throw new Error('AI_NET'); }
  let j = null; try { j = await r.json(); } catch { /* نادیده */ }
  if (!r.ok) throw new Error('AI_HTTP_' + r.status + (j?.error?.status ? ':' + j.error.status : ''));
  return (j?.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent')).map(m => String(m.name || '').replace(/^models\//, '')).filter(n => /^gemini/.test(n) && !/embed|image|tts|live|vision/.test(n));
}
export async function listModels(key) { if (await viaHostFirst()) return viaHost({ list: true }); try { return await listDirect(key); } catch (e) { if (!/AI_NET/.test(String(e?.message))) throw e; return viaHost({ list: true }); } }
export const detail = e => String(e?.message || e).slice(0, 80);
export async function config() {
  return { key: await W.setting('ai_key', ''), model: (await W.setting('ai_model', DEF_MODEL)) || DEF_MODEL, on: (await W.setting('ai_on', '0')) === '1', support: (await W.setting('ai_support_on', '1')) === '1',
    groq_key: await W.setting('ai_groq_key', ''), llm_url: await W.setting('ai_llm_url', ''), llm_key: await W.setting('ai_llm_key', ''), llm_model: await W.setting('ai_llm_model', ''), groq_model: await W.setting('ai_groq_model', ''), order: await W.setting('ai_order', 'auto'),
    daily: Math.max(1, Number(await W.setting('ai_daily', '20')) || 20), self_on: (await W.setting('ai_self_on', '1')) === '1' };
}
export const safeErr = e => { const m = String(e?.message || e); return /AI_HTTP_(401|403)/.test(m) ? 'کلید هوش مصنوعی معتبر نیست یا اجازه ندارد.' : /AI_HTTP_429/.test(m) ? 'سقف مصرف هوش مصنوعی پر شده؛ کمی بعد دوباره امتحان کن.' : /AI_HTTP_404/.test(m) ? 'مدل هوش مصنوعی پیدا نشد؛ مالک باید مدل را در مدیریت درست کند.' : /AI_NET/.test(m) ? 'ارتباط با سرور هوش مصنوعی برقرار نشد.' : 'هوش مصنوعی الان پاسخ نداد؛ کمی بعد دوباره امتحان کن.'; };
