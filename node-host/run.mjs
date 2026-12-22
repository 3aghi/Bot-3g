// سرور سوم: همان کد Cloudflare (cloudflare/src/worker.js) را با موتور رسمی workerd روی یک هاست Node اجرا می‌کند.
// بدون بازنویسی؛ دیتابیس هر ربات یک فایل SQLite روی دیسک است. تایمر نگهبان را هم خودش می‌زند (workerd cron ندارد).
// محیط: MASTER_KEY (همان Cloudflare)، BOT_TOKEN (هر مقدار پرنشدنی؛ فقط مینی‌اپ مادر روی Cloudflare به آن نیاز دارد)، PUBLIC_URL، PORT.
import { build } from 'esbuild';
import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, existsSync, writeFileSync, readdirSync, statSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { buildId } from '../scripts/build_id.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '..');
const PORT = Number(process.env.PORT) || 8080;
const DATA = process.env.DATA_DIR || (existsSync('/data') ? '/data/saghi' : path.join(here, 'data'));
const OUT = path.join(here, '.build');
const need = k => { if (!process.env[k]) { console.error(`[host] متغیر ${k} تنظیم نشده است.`); process.exit(1); } return process.env[k]; };
const MASTER = need('MASTER_KEY'), PUBLIC = process.env.PUBLIC_URL || '';
mkdirSync(DATA, { recursive: true }); mkdirSync(OUT, { recursive: true });

// ۱) ساخت یک فایل از worker.js (با همان alias های wrangler.jsonc)
execFileSync(process.execPath, [path.join(root, 'scripts/tg_bundle.mjs')], { stdio: 'inherit' });
await build({
  entryPoints: [path.join(root, 'cloudflare/src/worker.js')], bundle: true, format: 'esm', platform: 'neutral',
  conditions: ['workerd', 'worker'], mainFields: ['module', 'main'], external: ['cloudflare:*', 'node:*'],
  alias: { sdk: path.join(root, 'cloudflare/src/sdk.js'), 'sdk/db': path.join(root, 'cloudflare/src/sdk-db.js') },
  loader: { '.wasm': 'copy' }, outdir: OUT, logLevel: 'error', minify: true,
  nodePaths: [path.join(here, 'node_modules')], absWorkingDir: path.join(root, 'cloudflare')
});
const wasm = readdirSync(OUT).filter(f => f.endsWith('.wasm'));

// ۲) پیکربندی workerd
const q = s => JSON.stringify(String(s));
const cfg = `using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = (
  services = [
    (name = "main", worker = (
      modules = [(name = "worker.js", esModule = embed "worker.js")${wasm.map(w => `, (name = ${q(w)}, wasm = embed ${q(w)})`).join('')}],
      compatibilityDate = "2026-09-01",
      durableObjectNamespaces = [(className = "Bot", uniqueKey = "bot", enableSql = true)],
      durableObjectStorage = (localDisk = "disk"),
      bindings = [
        (name = "BOTS", durableObjectNamespace = "Bot"),
        (name = "ASSETS", service = "assets"),
        (name = "MASTER_KEY", text = ${q(MASTER)}),
        (name = "BOT_TOKEN", text = ${q(process.env.BOT_TOKEN || 'node-host')}),
        (name = "BUILD", text = ${q(buildId())}),
        (name = "PUBLIC_URL", text = ${q(PUBLIC)})${process.env.HOST_KEY ? `,
        (name = "HOST_KEY", text = ${q(process.env.HOST_KEY)})` : ''}
      ])),
    (name = "assets", worker = (serviceWorkerScript = "addEventListener('fetch', e => e.respondWith(new Response('not found', {status: 404})))", compatibilityDate = "2026-09-01")),
    (name = "disk", disk = (path = ${q(DATA)}, writable = true))
  ],
  sockets = [(name = "http", address = "0.0.0.0:${PORT}", http = (), service = "main")]
);
`;
writeFileSync(path.join(OUT, 'workerd.capnp'), cfg);

// ۳) اجرا
const bin = createRequire(import.meta.url)('workerd').default;
const child = spawn(bin, ['serve', '--experimental', 'workerd.capnp'], { cwd: OUT, stdio: 'inherit' });
child.on('exit', c => { console.error('[host] workerd خارج شد', c); process.exit(c || 1); });
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => child.kill(s));

// ۴) نگهبان هر ۱۴ دقیقه (همان کار cron) — کلید میزبان = sha256(MASTER_KEY + ':host')
const hostKey = process.env.HOST_KEY || createHash('sha256').update(MASTER + ':host').digest('hex');
const tick = () => fetch(`http://127.0.0.1:${PORT}/host/cron`, { method: 'POST', headers: { authorization: 'Bearer ' + hostKey, 'content-type': 'application/json' }, body: '{}' }).catch(() => {});
setTimeout(tick, 8000); setInterval(tick, 14 * 60 * 1000);
console.log(`[host] گوش می‌دهد روی :${PORT}؛ دیتا: ${DATA}`);

// ۵) آمار منابع این سرور برای مینی‌اپ (حافظه، CPU، دیسک، زمان روشن بودن)
import os from 'node:os'; import { statfsSync } from 'node:fs';
const rssOf = pid => { try { return Number(/VmRSS:\s+(\d+)/.exec(readFileSync('/proc/' + pid + '/status', 'utf8'))?.[1] || 0) * 1024; } catch { return 0; } };
const dirSize = d => { let n = 0; try { for (const f of readdirSync(d, { withFileTypes: true })) { const q = path.join(d, f.name); n += f.isDirectory() ? dirSize(q) : (statSync(q).size || 0); } } catch {} return n; };
const pushRes = () => {
  let disk = null; try { const f = statfsSync(DATA); disk = { total: f.blocks * f.bsize, free: f.bavail * f.bsize }; } catch {}
  const set = { rss: rssOf(child.pid) + rssOf(process.pid), memTotal: os.totalmem(), memFree: os.freemem(), load: os.loadavg()[0], cpus: os.cpus().length, up: Math.round(process.uptime()), data: dirSize(DATA), disk };
  fetch(`http://127.0.0.1:${PORT}/host/res`, { method: 'POST', headers: { authorization: 'Bearer ' + hostKey, 'content-type': 'application/json' }, body: JSON.stringify({ set }) }).catch(() => {});
};
setTimeout(pushRes, 15000); setInterval(pushRes, 60000);
