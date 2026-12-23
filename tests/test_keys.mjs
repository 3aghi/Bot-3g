// خروجی کلیدها (فقط مالک): فایل به پیوی؛ اگر آپلود فایل نشد متن؛ توکن‌ها دسته‌دسته؛ پاسخ API بدون کلید.
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const M = await import('./mock-sdk.mjs'); const path = '/tmp/saghi-keys.db';
for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s);
const conn = M.openDb(path);
let noFile = false; const sent = [];
M.setApi(async (m, p) => {
  if (m === 'sendDocument') { if (noFile) throw new Error('upload failed'); assert.ok(p.document instanceof M.InputFile); sent.push(new TextDecoder().decode(p.document.data)); }
  if (m === 'sendMessage') sent.push(p.text);
  if (m === 'getManagedBotToken') return 'TKN' + p.user_id;
  return { message_id: 1 };
});
const W = await import('../tgcloud/lib/wallet/core.js');
const R = await import('../tgcloud/lib/mini/report_routes.js');
const { OWNER } = await import('../tgcloud/lib/mini/guard.js');
const ctx = id => ({ initData: { user: { id } } });
await W.ensureUser(OWNER); await W.setSetting('ai_key', 'SECRET-AI');
for (let i = 1; i <= 30; i++) conn.prepare("INSERT INTO child_bots(ownerTelegramId,kind,displayName,botUsername,deploymentRef,createdAt,updatedAt) VALUES('1','anon','x',?,?,0,0)").run('b' + i, String(1000 + i));
await assert.rejects(() => R.keysExport(ctx(55)), /مالک/);
let r = await R.keysExport(ctx(OWNER));
assert.equal(r.bots, 25); assert.equal(r.left, 5); assert.ok(!JSON.stringify(r).includes('SECRET'));
assert.match(sent.join('\n'), /ai_key = SECRET-AI/); assert.match(sent.join('\n'), /host_key = /); assert.match(sent.join('\n'), /TKN1001/);
sent.length = 0; r = await R.keysExport(ctx(OWNER)); assert.equal(r.bots, 5); assert.equal(r.left, 0); assert.match(sent.join('\n'), /TKN1030/);
sent.length = 0; noFile = true; r = await R.keysExport(ctx(OWNER)); assert.equal(r.bots, 25); assert.match(sent.join('\n'), /ai_key = SECRET-AI/); assert.match(sent.join('\n'), /TKN1025/);
console.log('keys ok');
// تلگرام توکن ندهد ← از میزبان
const F = await import('../tgcloud/lib/factory.js');
M.setFetch(async (url, o) => ({ json: async () => (url.endsWith('/host/token') ? { ok: true, result: 'HOSTTKN' + JSON.parse(o.body).id } : { ok: false, error: 'x' }) }));
M.setApi(async (m, p) => { if (m === 'getManagedBotToken') throw new Error('Bad Request: managed bot not found'); if (m === 'sendDocument') sent.push(new TextDecoder().decode(p.document.data)); return { message_id: 1 }; });
sent.length = 0; noFile = false; await W.setSetting('keys_cursor', '0'); r = await R.keysExport(ctx(OWNER));
if (F.host()?.token) { assert.equal(r.bad, 0); assert.match(sent.join('\n'), /HOSTTKN1001/); } else assert.match(r.why, /managed bot/);
console.log('keys host fallback ok', !!F.host()?.token);
