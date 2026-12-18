// سرور سوم: مسیریابی ربات‌ها بین Cloudflare و node، سرریز ۸۰ هزار، انتقال ربات و فرمان‌های /node.
import assert from 'node:assert/strict';
import http from 'node:http';
import { rmSync, existsSync } from 'node:fs';
import { openDb } from './mock-sdk.mjs';
const path = '/tmp/saghi-node.db'; for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s); openDb(path);

const mk = name => {
  const log = [], rows = { t1: [[1, 'a'], [2, 'b'], [3, 'c']] }; let count = 0;
  const srv = http.createServer((req, res) => {
    let b = ''; req.on('data', d => b += d); req.on('end', () => {
      const op = req.url.replace('/host/', ''), j = JSON.parse(b || '{}'); log.push({ op, id: j.id, key: req.headers.authorization });
      const ok = result => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ ok: true, result })); };
      if (op === 'reqstats') return ok({ [new Date().toISOString().slice(0, 10)]: { 'bot:111111': count, mother: 5 } });
      if (op === 'cfg') return ok({ botId: j.id, kind: 'member', dir: 'member', ownerId: 5, username: 'u', tier: '', expiresAt: 0, enabled: true });
      if (op === 'token') return ok('777:cftoken');
      if (op === 'tables') return ok([{ name: 't1', count: 3 }]);
      if (op === 'rows') return ok(j.offset ? { columns: ['a', 'b'], rows: [] } : { columns: ['a', 'b'], rows: rows.t1 });
      if (op === 'restoreRows') return ok(j.rows.length);
      ok(null);
    });
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r({ srv, log, url: 'http://127.0.0.1:' + srv.address().port, setCount: n => { count = n; } })));
};
const cf = await mk('cf'), nd = await mk('nd');
const { setFetch, setApi } = await import('./mock-sdk.mjs');
setFetch((u, o) => fetch(String(u).replace('https://node.example', nd.url), o));
setApi(async m => { if (m === 'getManagedBotToken') return '123:tok'; throw new Error(m); });
globalThis.__saghiHostUrl = cf.url;
const HR = await import('../tgcloud/lib/host_remote.js');
const { run, get } = await import('../tgcloud/lib/wallet/sql.js');
const OWNER = 7535343420, ops = l => l.map(x => x.op + ':' + (x.id || ''));

// بدون سرور سوم: همه روی Cloudflare
await HR.remoteHost.provision('100001', { ownerId: OWNER, dir: 'member' });
assert.deepEqual(ops(cf.log), ['provision:100001']); assert.equal(nd.log.length, 0);

// ثبت: فرمت اشتباه رد؛ درست ذخیره می‌شود (کلید در تنظیمات مادر، نه مخزن)
await assert.rejects(() => HR.nodeSet('http://x', 'k'), /فرمت/);
await HR.nodeSet('https://node.example', 'k0123456789abcdef-secret');
assert.equal((await HR.nodeCfg()).url, 'https://node.example');

// ربات مالک ← سرور سوم (با کلید خودش)؛ ربات کاربر ← Cloudflare؛ ربات سلف مالک هم سرور سوم
await HR.remoteHost.provision('100002', { ownerId: OWNER, dir: 'member' });
assert.equal(nd.log.at(-1).op, 'provision'); assert.equal(nd.log.at(-1).key, 'Bearer k0123456789abcdef-secret');
await HR.remoteHost.provision('100003', { ownerId: 99, dir: 'member' });
assert.equal(cf.log.at(-1).id, '100003');
await HR.remoteHost.provision('100004', { ownerId: OWNER, dir: 'self' });
assert.equal(nd.log.at(-1).id, '100004');
// بعد از جاگیری، فرمان‌های همان ربات به همان سرور می‌روند
await HR.remoteHost.stop('100002'); assert.equal(nd.log.at(-1).op, 'stop');
await HR.remoteHost.stop('100003'); assert.equal(cf.log.at(-1).op, 'stop');
// تنظیمات سراسری روی هر دو
const c0 = cf.log.length, n0 = nd.log.length; await HR.remoteHost.setWide({ x: 1 });
assert.equal(cf.log.length, c0 + 1); assert.equal(nd.log.length, n0 + 1);

// سقف سرریز: کمتر از سقف ← Cloudflare؛ رسیدن به سقف ← ربات جدید کاربر هم سرور سوم
cf.setCount(100); await run("DELETE FROM mk_settings WHERE key='nd_cnt'");
assert.equal(await HR.overCap(), false);
await HR.nodeSetCap(1000); cf.setCount(5000); await run("DELETE FROM mk_settings WHERE key='nd_cnt'");
assert.equal(await HR.overCap(), true);
await HR.remoteHost.provision('100005', { ownerId: 99, dir: 'member' });
assert.equal(nd.log.at(-1).id, '100005');

// انتقال ربات: خاموش CF ← ساخت روی node (بدون روشن) ← کپی ردیف‌ها ← روشن
cf.log.length = 0; nd.log.length = 0;
const r = await HR.moveBot('111111');
assert.equal(r.rows, 3);
assert.deepEqual(ops(cf.log).slice(0, 4), ['cfg:111111', 'token:111111', 'stop:111111', 'tables:111111']);
assert.deepEqual(ops(nd.log), ['provision:111111', 'restoreRows:111111', 'start:111111']);
assert.equal((await get("SELECT value v FROM mk_settings WHERE key='nd:111111'")).v, '1');
await assert.rejects(() => HR.moveBot('111111'), /روی سرور سوم/);

// خرابی در میانهٔ انتقال: CF دوباره روشن می‌شود و ثبت نمی‌شود
nd.srv.close();
cf.log.length = 0;
await assert.rejects(() => HR.moveBot('222222'), /سرور سوم/);
assert.ok(ops(cf.log).includes('start:222222'), 'برگشت به CF');
assert.equal(await get("SELECT value v FROM mk_settings WHERE key='nd:222222'"), null);
cf.srv.close();
console.log('node routing OK');
