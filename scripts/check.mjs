import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
const roots=['tgcloud','static','bots','cloudflare/src','cloudflare/test'];
const files=[];
async function walk(dir){for(const ent of await readdir(dir,{withFileTypes:true})){const p=join(dir,ent.name);if(ent.isDirectory()) await walk(p); else if(p.endsWith('.js')||p.endsWith('.mjs')) files.push(p);}}
for(const root of roots) await walk(root);
let failed=0;
for(const file of files){const r=spawnSync(process.execPath,['--check',file],{encoding:'utf8'});if(r.status!==0){failed++;process.stderr.write(`\n[FAIL] ${file}\n${r.stderr}`);}else process.stdout.write(`[OK] ${file}\n`);}
// Telegram Serverless از import() پویا پشتیبانی نمی‌کند.
for(const file of files.filter(f=>f.startsWith('tgcloud'))){if(/(^|[^.\w])import\(/m.test(await readFile(file,'utf8'))){failed++;process.stderr.write(`[FAIL] ${file}: dynamic import() is not supported on Telegram Serverless\n`);}}
process.stdout.write(`\nChecked ${files.length} JavaScript files; failures: ${failed}\n`);
if(failed) process.exit(1);

// جاوااسکریپت داخل مینی‌اپ ساخته‌شده هم باید بدون خطای نحوی باشد.
{
  const html = await readFile('static/index.html', 'utf8');
  for (const m of html.matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/g)) {
    try { new Function(m[1]); } catch (e) { console.error('[FAIL] static/index.html inline script: ' + e.message); process.exit(1); }
  }
  console.log('[OK] static/index.html inline scripts');
}
