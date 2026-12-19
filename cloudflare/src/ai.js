// تماس با Gemini از روی میزبان؛ کلید فقط در حافظهٔ DO مشترک (global) است و به کد رباتِ فرزند نمی‌رسد.
const GROQ_MODEL = 'llama-3.3-70b-versatile';
const msgs = req => (req.messages || []).filter(m => m && String(m.text || '').trim()).map(m => ({ role: m.role === 'model' ? 'model' : 'user', text: String(m.text).slice(0, 4000) }));
async function gemini(cfg, req) {
  const ms = msgs(req); if (!ms.length || ms[0].role !== 'user') throw new Error('AI_BAD_INPUT');
  const body = { contents: ms.map(m => ({ role: m.role, parts: [{ text: m.text }] })), generationConfig: { maxOutputTokens: Math.min(1024, Number(req.max) || 300), temperature: req.temperature ?? 0.7 } };
  if (req.system) body.systemInstruction = { parts: [{ text: String(req.system).slice(0, 8000) }] };
  let last = 'AI_EMPTY';
  const express = /^AQ\./.test(cfg.key);
  for (const model of [...new Set([cfg.model || 'gemini-3.5-flash', 'gemini-3.5-flash', 'gemini-3-flash', 'gemini-flash-latest', 'gemini-2.5-flash', 'gemini-2.0-flash'])]) {
    for (const url of express ? [`https://aiplatform.googleapis.com/v1/publishers/google/models/${model}:generateContent`, `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`] : [`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`]) {
      let r;
      try { r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': cfg.key }, body: JSON.stringify(body), signal: AbortSignal.timeout(25000) }); }
      catch (e) { throw new Error('AI_NET:' + String(e?.name || e?.message).slice(0, 30)); }
      const j = await r.json().catch(() => null);
      if (r.ok) { const text = (j?.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('').trim(); if (text) return text; last = 'AI_EMPTY'; continue; }
      last = 'AI_HTTP_' + r.status + (j?.error?.status ? ':' + j.error.status : '');
      if (![404, 429, 503, 500, 403].includes(r.status)) throw new Error(last);
    }
  }
  throw new Error(last);
}
async function llm(cfg, req) {
  const ms = msgs(req); if (!ms.length || ms[0].role !== 'user') throw new Error('AI_BAD_INPUT');
  const base = String(cfg.llm_url || '').replace(/\/+$/, '');
  const body = { model: cfg.llm_model || 'freeauto', max_tokens: Math.min(1024, Number(req.max) || 300), temperature: req.temperature ?? 0.7, messages: [...(req.system ? [{ role: 'system', content: String(req.system).slice(0, 8000) }] : []), ...ms.map(m => ({ role: m.role === 'model' ? 'assistant' : 'user', content: m.text }))] };
  let r;
  try { r = await fetch(base + '/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + cfg.llm_key }, body: JSON.stringify(body), signal: AbortSignal.timeout(25000) }); }
  catch (e) { throw new Error('AI_NET:' + String(e?.name || e?.message).slice(0, 30)); }
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error('AI_HTTP_' + r.status);
  const text = String(j?.choices?.[0]?.message?.content || '').trim();
  if (!text) throw new Error('AI_EMPTY');
  return text;
}
async function groq(cfg, req) {
  const ms = msgs(req); if (!ms.length || ms[0].role !== 'user') throw new Error('AI_BAD_INPUT');
  const body = { model: cfg.groq_model || GROQ_MODEL, max_tokens: Math.min(1024, Number(req.max) || 300), temperature: req.temperature ?? 0.7, messages: [...(req.system ? [{ role: 'system', content: String(req.system).slice(0, 8000) }] : []), ...ms.map(m => ({ role: m.role === 'model' ? 'assistant' : 'user', content: m.text }))] };
  let r;
  try { r = await fetch('https://api.groq.com/openai/v1/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + cfg.groq_key }, body: JSON.stringify(body), signal: AbortSignal.timeout(25000) }); }
  catch (e) { throw new Error('AI_NET:' + String(e?.name || e?.message).slice(0, 30)); }
  const j = await r.json().catch(() => null);
  if (!r.ok) {
    if ((r.status === 404 || /model/i.test(String(j?.error?.code || ''))) && !req._retried) {
      try {
        const lr = await fetch('https://api.groq.com/openai/v1/models', { headers: { authorization: 'Bearer ' + cfg.groq_key }, signal: AbortSignal.timeout(15000) }); const lj = await lr.json();
        const ids = (lj?.data || []).map(x => String(x.id)).filter(i => !/whisper|guard|tts|embed|playai|distil/i.test(i));
        const m = ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'openai/gpt-oss-20b', 'openai/gpt-oss-120b'].find(i => ids.includes(i)) || ids[0];
        if (m && m !== (cfg.groq_model || GROQ_MODEL)) return groq({ ...cfg, groq_model: m }, { ...req, _retried: 1 });
      } catch { /* نادیده */ }
    }
    throw new Error('AI_HTTP_' + r.status + (j?.error?.code ? ':' + String(j.error.code).slice(0, 24) : ''));
  }
  const text = String(j?.choices?.[0]?.message?.content || '').trim();
  if (!text) throw new Error('AI_EMPTY');
  return text;
}
export async function aiGenerate(cfg, req) {
  if ((!cfg?.key && !cfg?.groq_key && !(cfg?.llm_key && cfg?.llm_url)) || !cfg.on) throw new Error('AI_OFF');
  if (cfg.owner && String(cfg.owner) !== String(req.ownerId) && req.dir !== 'talk') throw new Error('AI_NOT_ALLOWED'); // فقط سلف خودِ مالک کارخانه
  const order0 = (cfg.order === 'llm' ? ['llm', 'gemini', 'groq'] : cfg.order === 'groq' ? ['groq', 'gemini', 'llm'] : ['gemini', 'groq', 'llm']).filter(p => (p === 'gemini' ? cfg.key : p === 'groq' ? cfg.groq_key : cfg.llm_key && cfg.llm_url)), order = req.only ? order0.filter(p => p === req.only) : order0;
  let last = 'AI_EMPTY', allNet = true;
  for (const p of order) {
    try { return await (p === 'gemini' ? gemini(cfg, req) : p === 'groq' ? groq(cfg, req) : llm(cfg, req)); }
    catch (e) { last = String(e?.message || e); if (/AI_BAD_INPUT/.test(last)) throw e; if (!/AI_NET/.test(last)) allNet = false; }
  }
  throw new Error(allNet ? 'AI_NET' : last);
}
export async function aiList(key) {
  if (!key) throw new Error('AI_OFF');
  let r; try { r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=100', { headers: { 'x-goog-api-key': key } }); } catch { throw new Error('AI_NET'); }
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error('AI_HTTP_' + r.status);
  return (j?.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent')).map(m => String(m.name || '').replace(/^models\//, '')).filter(n => /^gemini/.test(n) && !/embed|image|tts|live|vision/.test(n));
}
