import assert from 'node:assert/strict';
import { aiGenerate } from '../cloudflare/src/ai.js';
const real = globalThis.fetch; let seen;
globalThis.fetch = async (u, o) => { seen = { u, o }; return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'سلام' }] } }] }) }; };
await assert.rejects(aiGenerate({ key: '', on: true }, { messages: [{ role: 'user', text: 'x' }] }), /AI_OFF/);
await assert.rejects(aiGenerate({ key: 'k', on: false }, { messages: [{ role: 'user', text: 'x' }] }), /AI_OFF/);
const t = await aiGenerate({ key: 'TESTKEY', on: true, model: 'm1' }, { system: 's', messages: [{ role: 'user', text: 'hi' }] });
assert.equal(t, 'سلام');
assert.ok(seen.u.includes('/models/m1:'));
assert.ok(!seen.u.includes('TESTKEY') && seen.o.headers['x-goog-api-key'] === 'TESTKEY');
globalThis.fetch = async () => ({ ok: false, status: 429, json: async () => ({}) });
await assert.rejects(aiGenerate({ key: 'k', on: true }, { messages: [{ role: 'user', text: 'x' }] }), /AI_HTTP_429/);
await assert.rejects(aiGenerate({ key: 'k', on: true, owner: '5' }, { ownerId: 9, messages: [{ role: 'user', text: 'x' }] }), /AI_NOT_ALLOWED/);
globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] }) });
assert.equal(await aiGenerate({ key: 'k', on: true, owner: '5' }, { ownerId: 5, messages: [{ role: 'user', text: 'x' }] }), 'ok');
globalThis.fetch = real;
console.log('ok test_ai_host');
// Groq روی میزبان: Gemini شلوغ ⇒ Groq
{
  const { aiGenerate: g2 } = await import('../cloudflare/src/ai.js');
  const real2 = globalThis.fetch;
  globalThis.fetch = async u => u.includes('generativelanguage') ? { ok: false, status: 503, json: async () => ({}) } : { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: 'groq-ok' } }] }) };
  assert.equal(await g2({ key: 'k', groq_key: 'g', on: true }, { messages: [{ role: 'user', text: 'x' }] }), 'groq-ok');
  globalThis.fetch = real2; console.log('ok groq host');
}
