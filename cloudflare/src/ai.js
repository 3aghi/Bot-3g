// تماس با Gemini از روی میزبان؛ کلید فقط در حافظهٔ DO مشترک (global) است و به کد رباتِ فرزند نمی‌رسد.
export async function aiGenerate(cfg, req) {
  if (!cfg?.key || !cfg.on) throw new Error('AI_OFF');
  if (cfg.owner && String(cfg.owner) !== String(req.ownerId)) throw new Error('AI_NOT_ALLOWED'); // فقط سلف خودِ مالک کارخانه
  const contents = (req.messages || []).filter(m => m && String(m.text || '').trim()).map(m => ({ role: m.role === 'model' ? 'model' : 'user', parts: [{ text: String(m.text).slice(0, 4000) }] }));
  if (!contents.length || contents[0].role !== 'user') throw new Error('AI_BAD_INPUT');
  const body = { contents, generationConfig: { maxOutputTokens: Math.min(1024, Number(req.max) || 300), temperature: req.temperature ?? 0.7 } };
  if (req.system) body.systemInstruction = { parts: [{ text: String(req.system).slice(0, 8000) }] };
  const models = [...new Set([cfg.model || 'gemini-2.5-flash', 'gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-flash-latest', 'gemini-1.5-flash'])];
  let last = 'AI_EMPTY';
  for (const model of models) {
    let r;
    try { r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': cfg.key }, body: JSON.stringify(body) }); }
    catch { throw new Error('AI_NET'); }
    let j = null; try { j = await r.json(); } catch { /* نادیده */ }
    if (r.ok) { const text = (j?.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('').trim(); if (text) return text; last = 'AI_EMPTY'; continue; }
    last = 'AI_HTTP_' + r.status;
    if (r.status !== 404) break;
  }
  throw new Error(last);
}

export async function aiList(key) {
  if (!key) throw new Error('AI_OFF');
  let r; try { r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=100', { headers: { 'x-goog-api-key': key } }); } catch { throw new Error('AI_NET'); }
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error('AI_HTTP_' + r.status);
  return (j?.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent')).map(m => String(m.name || '').replace(/^models\//, '')).filter(n => /^gemini/.test(n) && !/embed|image|tts|live|vision/.test(n));
}
