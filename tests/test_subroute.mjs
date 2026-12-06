// آزمون مسیریابی پنل اکانت‌ها در worker (روش ساده: متد subRoute از متن منبع بیرون کشیده می‌شود چون cloudflare:workers در Node نیست).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../cloudflare/src/worker.js', import.meta.url), 'utf8');
const i = src.indexOf('  subRoute(u) {'), j = src.indexOf('  async subStart(');
assert.ok(i > 0 && j > i);
const rows = [];
const self = { ctx: { storage: { sql: { exec: (...a) => rows.push(a) } } } };
const subRoute = new Function(`return function ${src.slice(i, j).trim().replace(/^subRoute/, 'subRoute')}`)().bind(self);
let u = { callback_query: { data: 's:acc~7', from: { id: 5 }, message: { chat: { type: 'private' } } } };
assert.equal(subRoute(u), 7); assert.equal(u.callback_query.data, 's:acc'); assert.equal(rows.length, 1); assert.equal(rows[0][1], 'ssub:5');
u = { callback_query: { data: 's:acc', from: { id: 5 }, message: { chat: { type: 'private' } } } }; assert.equal(subRoute(u), 0); assert.equal(u.callback_query.data, 's:acc');
u = { inline_query: { query: 'panel~12', from: { id: 5 } } }; assert.equal(subRoute(u), 12); assert.equal(u.inline_query.query, 'panel');
u = { callback_query: { data: 'g:w:3~4', from: { id: 5 }, message: { chat: { type: 'supergroup' } } } }; rows.length = 0; assert.equal(subRoute(u), 4); assert.equal(rows.length, 0);
assert.equal(subRoute({ message: { text: 'x' } }), 0);
console.log('subroute: 5 tests passed');
