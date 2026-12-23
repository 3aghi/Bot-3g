// بسته‌های Serverless: کامل‌بودن importها، نبود import پویا، و اجرای واقعی (با sdk ساختگی) /start و مینی‌اپ و tick برای هر ربات.
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, posix } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { TG_KINDS, buildKind } from '../scripts/tg_bundle.mjs';

const SDK = `
export class EndpointError extends Error {}
export class BotApiError extends Error {}
export const api = new Proxy({}, { get: (_, m) => async p => globalThis.__api(m, p) });
export const fetch = async () => ({ ok: false, status: 503, json: async () => ({}), text: async () => '' });
export const db = globalThis.__db;
`;
const DB = `
export const table = (name, cols, extra) => ({ __t: name, cols, extras: extra ? Object.values(extra(Object.fromEntries(Object.keys(cols).map(k => [k, k])))) : [] });
export const primaryKey = o => ({ pk: o.columns });
export const index = () => ({ on: () => ({}) });
const col = type => { const c = { type, mods: '' }; c.primaryKey = o => { c.mods += ' PRIMARY KEY' + (o?.autoIncrement ? ' AUTOINCREMENT' : ''); return c; };
  c.unique = () => { c.mods += ' UNIQUE'; return c; }; c.notNull = () => { c.nn = true; return c; }; c.default = v => { c.def = v; return c; }; return c; };
export const integer = () => col('INTEGER'); export const text = () => col('TEXT'); export const real = () => col('REAL');
export const db = globalThis.__db;
export default db;
`;

const params = new URLSearchParams({ a: 'b c', n: 1 }).toString().replace('+', '%20');
globalThis.URLSearchParams = undefined; // روی Serverless وجود ندارد
for (const kind of Object.keys(TG_KINDS)) {
  const b = buildKind(kind);
  const names = new Set(Object.keys(b.modules));
  for (const [name, src] of Object.entries(b.modules)) {
    assert.ok(!/(^|[^.\w])import\s*\(/m.test(src), `${kind}/${name}: dynamic import`);
    for (const m of src.matchAll(/^\s*(?:import|export)\b[^'\n]*?from\s+'(\.[^']+)'|^import\s+'(\.[^']+)'/gm)) {
      const spec = m[1] || m[2], t = posix.normalize(posix.join(posix.dirname(name), spec)).replace(/\.js$/, '');
      assert.ok(names.has(t), `${kind}/${name}: missing ${spec}`);
    }
  }
  assert.ok(names.size <= 100, kind + ': too many modules');
  // قانون پلتفرم واقعی (CLI رسمی): در ریشه فقط schema؛ endpoints/handlers/tasks بدون زیرپوشه
  for (const n of names) assert.match(n, /^(schema|lib\/[\w/-]+|(handlers|endpoints|tasks)\/[\w-]+)$/, `${kind}: ${n} is not a valid module name`);
  for (const [n, src] of Object.entries(b.modules)) for (const m of src.matchAll(/^\s*(?:import|export)\b[^'\n]*?from\s+'([^']+)'/gm)) assert.ok(m[1].startsWith('.') ? m[1].endsWith('.js') : /^sdk(\/\w+)?$/.test(m[1]), `${kind}/${n}: bad import ${m[1]}`);

  const sql = new DatabaseSync(':memory:');
  const bind = (q, p = {}) => { const used = Object.fromEntries(Object.entries(p).filter(([k]) => new RegExp(k + '\\b').test(q)).map(([k, v]) => [k.slice(1), typeof v === 'boolean' ? Number(v) : v ?? null])); return Object.keys(used).length ? [used] : []; };
  globalThis.__db = {
    all: async (q, p) => sql.prepare(q).all(...bind(q, p)),
    get: async (q, p) => sql.prepare(q).get(...bind(q, p)) ?? null,
    run: async (q, p) => ({ rows: sql.prepare(q).all(...bind(q, p)) })
  };
  const calls = [];
  globalThis.__api = async (m, p) => { calls.push([m, p]); return m === 'getMe' ? { id: 1, username: 'x_bot' } : m === 'getChatMember' ? { status: 'member' } : { message_id: calls.length }; };

  const dir = mkdtempSync(join(tmpdir(), 'tg-' + kind + '-'));
  writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
  writeFileSync(join(dir, '__sdk.js'), SDK); writeFileSync(join(dir, '__db.js'), DB);
  for (const [name, src] of Object.entries(b.modules)) {
    const rel = s => { const r = posix.relative(posix.dirname(name), s); return r.startsWith('.') ? r : './' + r; };
    const file = join(dir, name + '.js'); mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, src.replace(/from 'sdk\/db'/g, `from '${rel('__db.js')}'`).replace(/from 'sdk'/g, `from '${rel('__sdk.js')}'`));
  }
  const load = n => import(pathToFileURL(join(dir, n + '.js')).href);
  const schema = await load('schema');
  for (const t of Object.values(schema)) {
    if (!t?.__t) continue;
    sql.exec(`CREATE TABLE IF NOT EXISTS ${t.__t}(${Object.entries(t.cols).map(([n, c]) => `${n} ${c.type}${c.mods}${c.nn ? ' NOT NULL' : ''}${c.def !== undefined ? ` DEFAULT ${typeof c.def === 'string' ? `'${c.def}'` : Number(c.def)}` : ''}`).concat(t.extras.filter(x => x.pk).map(x => `PRIMARY KEY(${x.pk.join(',')})`)).join(',')})`);
  }
  for (const n of names) if (/^(handlers|endpoints|tasks)\//.test(n)) await load(n);

  const owner = { id: 7535343420, first_name: 'Owner' };
  const setup = (await load('tasks/setup')).default;
  assert.equal((await setup({ install: true, url: 'https://app1.tgcloud.ai/' })).username, 'x_bot');
  const msg = (text, from) => ({ message_id: 1, date: Math.floor(Date.now() / 1000), from, chat: { id: from.id, type: 'private' }, text });
  const onMessage = (await load('handlers/message')).default;
  calls.length = 0; await onMessage(msg('/start', owner));
  assert.ok(calls.some(c => c[0].startsWith('send')), kind + ': /start no reply');
  await onMessage(msg('/start', { id: 111, first_name: 'U' }));

  const app = (await load('endpoints/app')).default;
  const home = await app({}, { initData: { user: owner } });
  assert.equal(home.on, true); assert.equal(home.owner, true);
  await assert.rejects(app({ op: 'toggle', on: false }, { initData: { user: { id: 111 } } }));
  assert.equal((await app({ op: 'toggle', on: false }, { initData: { user: owner } })).on, false);
  await onMessage(msg('/app on', owner));
  assert.equal((await app({}, { initData: { user: owner } })).on, true);
  await setup({ factory: false });
  await onMessage(msg('/app on', owner));
  assert.equal((await app({}, { initData: { user: owner } })).factoryOff, true);
  if (b.schedules.tick) await (await load('tasks/tick')).default();
  // خاموش/روشن از کارخانه
  await setup({ bot: false });
  calls.length = 0; await onMessage(msg('/start', { id: 111, first_name: 'U' }));
  assert.deepEqual(calls.map(c => [c[0], c[1].text]), [['sendMessage', 'ربات فعلاً خاموش است.']], kind + ': off');
  calls.length = 0; await onMessage(msg('hello', { id: 111, first_name: 'U' })); assert.equal(calls.length, 0);
  if (b.schedules.tick) await (await load('tasks/tick')).default();
  assert.equal(calls.length, 0, kind + ': tick while off');
  await setup({ bot: true });
  calls.length = 0; await onMessage(msg('/start', { id: 111, first_name: 'U' }));
  assert.ok(!calls.some(c => c[1]?.text === 'ربات فعلاً خاموش است.'), kind + ': back on');
  const st = await setup({ stats: true });
  assert.equal(typeof st.users, 'number', kind + ': users count'); assert.equal(st.flags.bot, true); assert.equal(st.lastError, '', kind);
  const flagsMod = await load('lib/app_flags'); await flagsMod.logError('message', new Error('boom'));
  assert.match((await setup({ stats: true })).lastError, /^message: boom/, kind);
  assert.equal(new URLSearchParams({ a: 'b c', n: 1 }).toString(), params, kind + ': URLSearchParams');
  console.log('✓ serverless bundle', kind, names.size, 'modules');
}
