// ساخت پروژهٔ ربات‌های فرزند: کیت مشترک را کپی و config.js را با مقدارهای مالک می‌نویسد.
// استفاده: node scripts/build_bots.mjs [kind|all] [--owner=ID] [--out=dir]
import { copyFileSync, mkdirSync, writeFileSync, readdirSync, existsSync, cpSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'bots');
const args = process.argv.slice(2);
const opt = k => (args.find(a => a.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=');
const kinds = readdirSync(root, { withFileTypes: true }).filter(d => d.isDirectory() && !d.name.startsWith('_')).map(d => d.name);
const want = args.find(a => !a.startsWith('--')) || 'all';
const owner = Number(opt('owner') || 0) || 0;
for (const k of kinds) {
  if (want !== 'all' && want !== k) continue;
  const dir = opt('out') ? join(opt('out'), k) : join(root, k);
  if (opt('out')) cpSync(join(root, k), dir, { recursive: true });
  mkdirSync(join(dir, 'tgcloud', 'lib'), { recursive: true });
  copyFileSync(join(root, '_shared', 'kit.js'), join(dir, 'tgcloud', 'lib', 'kit.js'));
  if (['self', 'gift', 'member', 'multi'].includes(k)) copyFileSync(join(root, '_shared', 'account.js'), join(dir, 'tgcloud', 'lib', 'account.js'));
  if (owner || !existsSync(join(dir, 'tgcloud', 'config.js'))) {
    writeFileSync(join(dir, 'tgcloud', 'config.js'), `// ساخته‌شده توسط scripts/build_bots.mjs\nexport const OWNER_ID = ${owner};\nexport const GJ_URL = ${JSON.stringify(opt('gj-url'))};\nexport const GJ_SECRET = ${JSON.stringify(opt('gj-secret'))};\nexport const FACTORY_BOT_ID = ${JSON.stringify(opt('factory-bot'))};\n`);
  }
  console.log('built', k, '→', dir);
}
