// بسته‌بندی ربات‌های فرزند برای نصب روی Telegram Serverless (با توکن app<id>:<secret>).
// خروجی: cloudflare/src/tg_bundles.js (ساخته‌شده؛ در گیت نیست). wrangler و node-host خودشان این را اجرا می‌کنند.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, dirname, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = p => readFileSync(join(root, p), 'utf8');

/** kind → { title, main: ماژولی که tick دارد, ticks: نام تابع‌ها } */
export const TG_KINDS = {
  pool: { title: 'ساقی‌پول', ticks: [['lib/pool_main.js', 'tick']] },
  anon: { title: 'چت ناشناس', ticks: [['lib/main.js', 'tick']] },
  contest: { title: 'قرعه‌کشی', usersSql: 'SELECT COUNT(DISTINCT uid) AS c FROM participants', ticks: [['lib/ct_core.js', 'tick']] },
  uploader: { title: 'آپلودر', ticks: [['lib/up.js', 'tick']] },
  groupmgr: { title: 'مدیریت گروه', ticks: [] },
  game: { title: 'بازی', ticks: [['lib/game_main.js', 'tick']] },
  store: { title: 'فروشگاه‌ساز', ticks: [['lib/store_main.js', 'tick']] },
  stars: { title: 'استارز گیر', ticks: [] },
  react: { title: 'ری‌اکشن', ticks: [] },
  media: { title: 'جستجوگر مدیا', ticks: [] },
  member: { title: 'ممبرگیر', ticks: [['lib/mg_main.js', 'tick']], noAccount: true }
};

const walk = (dir, base = '') => readdirSync(join(root, dir, base), { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? walk(dir, posix.join(base, e.name)) : e.name.endsWith('.js') ? [posix.join(base, e.name)] : []);

/** Serverless اجازهٔ import() پویا نمی‌دهد؛ به import ایستا تبدیل می‌شود. */
export function staticImports(src, file) {
  const mods = new Map();
  let out = src.replace(/await import\(\s*'([^']+)'\s*\)/g, (_, p) => {
    if (!mods.has(p)) mods.set(p, '__m' + mods.size);
    return mods.get(p);
  });
  if (/(^|[^.\w])import\s*\(/m.test(out)) throw new Error(`dynamic import left in ${file}`);
  return [...mods].map(([p, n]) => `import * as ${n} from '${p}';\n`).join('') + out;
}

// پلتفرم واقعی در ریشه فقط schema.js را می‌پذیرد؛ config.js به lib/ می‌رود و importها اصلاح می‌شوند.
const moveConfig = (src, file) => src.replace(/(from\s+|import\s+)'(\.[^']*config\.js)'/g, (all, kw, p) => {
  if (posix.normalize(posix.join(posix.dirname(file), p)) !== 'config.js') return all;
  const rel = posix.relative(posix.dirname(file), 'lib/config.js');
  return `${kw}'${rel.startsWith('.') ? rel : './' + rel}'`;
});
// Serverless کلاس URLSearchParams ندارد.
const URL_PARAMS = `if (typeof globalThis.URLSearchParams !== 'function') globalThis.URLSearchParams = class { constructor(o = {}) { this.o = o; } toString() { return Object.entries(this.o).map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v)).join('&'); } };\n`;

export function buildKind(kind, { ownerId = 7535343420 } = {}) {
  const meta = TG_KINDS[kind]; if (!meta) throw new Error('unknown kind ' + kind);
  const base = `bots/${kind}/tgcloud`, modules = {};
  for (const f of walk(base)) modules[f] = read(`${base}/${f}`);
  modules['lib/kit.js'] = read('bots/_shared/kit.js');
  if (meta.noAccount) modules['lib/account.js'] = read('scripts/tg_child/no_account.js');
  modules['lib/config_env.js'] = `globalThis.__saghiTier = () => 'pro';\nglobalThis.__saghiServerless = true;\n` + URL_PARAMS;
  modules['lib/app_flags.js'] = read('scripts/tg_child/app_flags.js').replace('__TITLE__', meta.title).replace('__KIND__', kind);
  delete modules['config.js'];
  modules['lib/config.js'] = `import './config_env.js';\nexport const OWNER_ID = ${Number(ownerId)};\nexport const GJ_URL = '';\nexport const GJ_SECRET = '';\nexport const FACTORY_BOT_ID = '';\n`;
  modules['schema.js'] += `\nexport const app_flags = table('app_flags', { k: text().primaryKey(), v: text().notNull() });\n`;
  // همهٔ هندلرها از یک دروازه می‌گذرند: خاموش/روشن کردن ربات و دستور /app مالک
  for (const f of Object.keys(modules).filter(f => f.startsWith('handlers/'))) {
    const n = f.slice('handlers/'.length, -3);
    modules[`lib/h_${n}.js`] = modules[f];
    modules[f] = `import next from '../lib/h_${n}.js';\nimport { gate, logError } from '../lib/app_flags.js';\nexport default async function (u, ...rest) { try { if (await gate('${n}', u)) return; await next(u, ...rest); } catch (e) { await logError('${n}', e); throw e; } }\n`;
  }
  modules['endpoints/app.js'] = read('scripts/tg_child/endpoint.js');
  modules['tasks/setup.js'] = read('scripts/tg_child/setup.js').replace('__USERS_SQL__', meta.usersSql || 'SELECT COUNT(*) AS c FROM users');
  const schedules = {};
  if (meta.ticks.length) {
    modules['tasks/tick.js'] = meta.ticks.map(([p, fn], i) => `import { ${fn} as t${i} } from '../${p}';\n`).join('') +
      `import { botOn, logError } from '../lib/app_flags.js';\nexport default async function () { if (!(await botOn())) return; try { ${meta.ticks.map((_, i) => `await t${i}();`).join(' ')} } catch (e) { await logError('tick', e); throw e; } }\n`;
    schedules.tick = { task: 'tick', cron: '* * * * *' };
  }
  const out = {};
  for (const [f, src] of Object.entries(modules)) out[f.replace(/\.js$/, '')] = staticImports(moveConfig(src, f), `${kind}/${f}`);
  const html = read('scripts/tg_child/index.html').replaceAll('__TITLE__', meta.title);
  return { title: meta.title, modules: out, schedules, static: { 'index.html': html } };
}

export function bundleAll() { return Object.fromEntries(Object.keys(TG_KINDS).map(k => [k, buildKind(k)])); }

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(join(root, 'cloudflare/src/tg_bundles.js'), '// ساخته‌شده توسط scripts/tg_bundle.mjs — دستی ویرایش نکن.\nexport default ' + JSON.stringify(bundleAll()) + ';\n');
}
