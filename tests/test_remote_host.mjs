// کلاینت میزبان راه‌دور (Serverless → Cloudflare): آدرس، کلید، خطاها و قفل
import assert from 'node:assert/strict';
import { setFetch } from './mock-sdk.mjs';
const { remoteHost, remoteEnabled, HOST_URL, HOST_KEY } = await import('../tgcloud/lib/host_remote.js');
const F = await import('../tgcloud/lib/factory.js');
assert.ok(remoteEnabled() && F.host() === remoteHost, 'میزبان راه‌دور باید پیش‌فرض فعال باشد');
const calls = []; let mode = 'ok';
setFetch(async (url, o) => {
  calls.push({ url, auth: o.headers.authorization, body: JSON.parse(o.body), method: o.method });
  if (mode === 'down') throw new Error('network');
  return { json: async () => (mode === 'err' ? { ok: false, error: 'boom' } : { ok: true, result: { users: 3 } }) };
});
await remoteHost.provision('8540105099', { token: 't', kind: 'member13', dir: 'member', ownerId: 1 });
await remoteHost.start('8540105099'); await remoteHost.stop('8540105099'); await remoteHost.setExpiry('8540105099', 9); await remoteHost.destroy('8540105099');
assert.deepEqual(await remoteHost.stats('8540105099'), { users: 3 });
assert.deepEqual(calls.map(c => c.url.slice(HOST_URL.length)), ['/host/provision', '/host/start', '/host/stop', '/host/setExpiry', '/host/destroy', '/host/stats']);
assert.ok(calls.every(c => c.method === 'POST' && c.auth === 'Bearer ' + HOST_KEY));
assert.equal(calls[0].body.cfg.dir, 'member'); assert.equal(calls[3].body.at, 9);
mode = 'err'; await assert.rejects(() => remoteHost.stop('1'), /boom/);
mode = 'down'; await assert.rejects(() => remoteHost.stop('1'), /ارتباط با میزبان/);
const order = []; await Promise.all([1, 2, 3].map(i => remoteHost.lock('k', async () => { order.push('s' + i); await new Promise(r => setTimeout(r, 5)); order.push('e' + i); })));
assert.deepEqual(order, ['s1', 'e1', 's2', 'e2', 's3', 'e3']);
console.log('Remote host client: protocol, auth key, errors, per-key lock OK');
