// ری‌اکشن دستی مالک سلف با اکانت خودش: خطای روشن بدون ورود، و دکمهٔ ری‌اکشن پرمیومِ روی پست.
import assert from 'node:assert/strict';
import fs from 'node:fs';
const src = fs.readFileSync(new URL('../bots/self/tgcloud/lib/owner_set.js', import.meta.url), 'utf8')
  .replace(/^import .*$/gm, '').replace(/^export /gm, '');
const sent = [], ops = []; let kv = {}, logged = false;
const deps = {
  ownerId: () => 1, get: async () => null, all: async () => [], esc: String, btn: (text, d) => ({ text, callback_data: d }), kb: (...r) => r, panel: (t, l) => [t, ...l].join('\n'),
  edit: async () => {}, answer: async () => {}, send: async (c, text, k) => { sent.push({ text, k }); return { ok: true }; }, flag: async () => false, toggle: async () => {}, getS: async (k, d) => d, putS: async () => {},
  kvGet: async k => kv[k], kvSet: async (k, v) => { kv[k] = v; }, kvDel: async k => { delete kv[k]; }, now: () => 0, toEn: x => x, loggedIn: async () => logged,
  useAccount: async (op, a) => { ops.push([op, a]); if (!logged) return { ok: false, error: 'NOT_LOGGED_IN' }; return { ok: true, r: op === 'reactions' ? { plain: [], custom: [{ id: '555', count: 2 }] } : {} }; },
};
const { setMessage, setCallback } = new Function(...Object.keys(deps), src + ';return { setMessage, setCallback };')(...Object.values(deps));
const link = { from: { id: 1 }, chat: { id: 1 }, text: 't.me/channel/12' }, click = d => setCallback({ id: 'q', from: { id: 1 }, message: { chat: { id: 1 } }, data: d });
await setMessage(link, { a: 'rx_link' }); assert.match(sent.at(-1).text, /وصل نیست/);
logged = true; await setMessage(link, { a: 'rx_link' }); assert.match(sent.at(-1).text, /emoji-id="555"/);
await click('s:rxc:0'); assert.deepEqual(ops.at(-1), ['react', { chat: 'channel', msg: 12, custom: '555' }]); assert.match(sent.at(-1).text, /پرمیوم زده شد/);
console.log('self rx ok');
