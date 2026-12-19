// شناسهٔ نسخهٔ کد میزبان (هش محتوای cloudflare/src و bots/*/tgcloud). هر دو میزبان با همین مقدار بالا می‌آیند؛
// ربات مادر اگر شناسه‌ها فرق داشته باشد سرور سوم را «قدیمی» می‌داند و ربات‌ها را روی Cloudflare نگه می‌دارد.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const walk = (d, out = []) => { for (const e of readdirSync(d).sort()) { const p = join(d, e); statSync(p).isDirectory() ? walk(p, out) : /\.(js|mjs|jsonc)$/.test(e) && out.push(p); } return out; };
export function buildId() {
  const h = createHash('sha1');
  const dirs = [join(root, 'cloudflare/src'), ...readdirSync(join(root, 'bots')).sort().map(b => join(root, 'bots', b, 'tgcloud'))];
  for (const d of dirs) { try { for (const f of walk(d)) h.update(f.slice(root.length)).update(readFileSync(f)); } catch { /* */ } }
  return h.digest('hex').slice(0, 12);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(buildId());
