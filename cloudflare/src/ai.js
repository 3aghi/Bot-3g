// تماس با Gemini از روی میزبان؛ کلید فقط در حافظهٔ DO مشترک (global) است و به کد رباتِ فرزند نمی‌رسد.
export async function aiGenerate(cfg, req) {
  if (!cfg?.key || !cfg.on) throw new Error('AI_OFF');
  const contents = (req.messages || []).filter(m => m && String(m.text || '').trim()).map(m => ({ role: m.role === 'model' ? 'model' : 'user', parts: [{ text: String(m.text).slice(0, 4000) }] }));
  if (!contents.length || contents[0].role !== 'user') throw new Error('AI_BAD_INPUT');
  const body = { contents, generationConfig: { maxOutputTokens: Math.min(1024, Number(req.max) || 300), temperature: req.temperature ?? 0.7 } };
  if (req.system) body.systemInstruction = { parts: [{ text: String(req.system).slice(0, 8000) }] };
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${cfg.model || 'gemini-2.5-flash'}:generateContent`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': cfg.key }, body: JSON.stringify(body) });
  let j = null; try { j = await r.json(); } catch { /* نادیده */ }
  if (!r.ok) throw new Error('AI_HTTP_' + r.status);
  const text = (j?.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('').trim();
  if (!text) throw new Error('AI_EMPTY');
  return text;
}
