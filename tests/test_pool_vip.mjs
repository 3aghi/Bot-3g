// ساقی‌پول: لابی جاسوس و مافیا (ورودی الماس، نقش‌ها در پیوی، رأی، پایان و جایزه).
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const { openDb, calls, setApi } = await import('./mock-sdk.mjs');
const S = await import('../bots/pool/tgcloud/schema.js');
const path = '/tmp/saghi-pool-vip.db';
for (const x of ['', '-wal', '-shm']) if (existsSync(path + x)) rmSync(path + x);
openDb(path, Object.values(S).map(t => t.ddl()));
let blocked = null;
setApi(async (m, p) => { if (m === 'sendChatAction' && p.chat_id === blocked) throw new Error('blocked'); if (m === 'getChatMember') return { status: 'member' }; return { message_id: 1 }; });
const K = await import('../bots/pool/tgcloud/lib/kit.js');
const V = await import('../bots/pool/tgcloud/lib/vip.js');
globalThis.__saghiOwnerId = () => 1;
const t = Math.floor(Date.now() / 1000);
for (const i of [11, 12, 13, 14, 15, 16]) await K.run('INSERT INTO users(id,name,diamonds,calc,created_at) VALUES(:i,:n,5,:t,:t)', { i, n: 'p' + i, t });
const G = -200, cb = (uid, data) => ({ id: 'q', data, from: { id: uid, first_name: 'p' + uid }, message: { message_id: 1, chat: { id: G, type: 'supergroup' } } });
const gameOf = async () => JSON.parse((await K.get("SELECT v FROM kv WHERE k LIKE 'vg:%' AND k NOT LIKE 'vgc:%'")).v);
assert.match(V.lobbyMenu().text, /جاسوس/);
// ── جاسوس ──
let r = await V.vipCallback(cb(11, 'vg:new:c:spy')); assert.match(r.text, /لابی/);
let g = await gameOf();
assert.equal((await V.vipCallback(cb(11, 'vg:new:c:spy'))).alert, true, 'لابی دوم ممنوع');
await V.vipCallback(cb(12, `vg:${g.id}:j`));
r = await V.vipCallback(cb(11, `vg:${g.id}:s`)); assert.equal(r.alert, true, 'کمتر از ۳ نفر');
await V.vipCallback(cb(13, `vg:${g.id}:j`));
blocked = 13; r = await V.vipCallback(cb(11, `vg:${g.id}:s`)); assert.match(r.message, /استارت/); blocked = null;
assert.equal((await K.get('SELECT diamonds FROM users WHERE id=11')).diamonds, 5, 'قبل از شروع الماسی کم نشده');
calls.length = 0; r = await V.vipCallback(cb(11, `vg:${g.id}:s`)); assert.match(r.text, /شروع شد/);
assert.equal((await K.get('SELECT diamonds FROM users WHERE id=11')).diamonds, 4);
g = await gameOf(); assert.equal(g.spies.length, 1);
const dms = calls.filter(c => c.m === 'sendMessage' && [11, 12, 13].includes(Number(c.p.chat_id)));
assert.equal(dms.length, 3); assert.equal(dms.filter(c => /تو جاسوسی/.test(c.p.text)).length, 1); assert.equal(dms.filter(c => /کلمهٔ محرمانه/.test(c.p.text)).length, 2);
await V.vipCallback(cb(11, `vg:${g.id}:sv`));
const spy = g.spies[0], cit = ['11', '12', '13'].filter(i => i !== spy);
for (const u of ['11', '12', '13']) await V.vipCallback(cb(Number(u), `vg:${g.id}:sp:${u === spy ? cit[0] : spy}`)); // همه به جاسوس رأی می‌دهند (جاسوس به شهروند)
assert.equal(await K.get("SELECT 1 x FROM kv WHERE k LIKE 'vg:%' AND k NOT LIKE 'vgc:%'"), null, 'بازی تمام شد');
const win = Number((await K.get(`SELECT diamonds FROM users WHERE id=${cit[0]}`)).diamonds); assert.equal(win, 4 + 1, 'سهم استخر ۳ الماس بین ۲ برنده = ۱ هرکدام (به‌علاوه ۴)');
// ── مافیا (۴ نفر) ──
await V.vipCallback(cb(11, 'vg:new:c:mafia')); g = await gameOf();
for (const u of [12, 13, 14, 15, 16]) await V.vipCallback(cb(u, `vg:${g.id}:j`));
await V.vipCallback(cb(11, `vg:${g.id}:s`)); g = await gameOf();
assert.equal(Object.values(g.players).filter(p => ['پدرخوانده', 'مافیا'].includes(p.role)).length, 2);
assert.equal(g.phase, 'night');
const godf = Object.keys(g.players).find(i => g.players[i].role === 'پدرخوانده'), doc = Object.keys(g.players).find(i => g.players[i].role === 'دکتر');
const victim = Object.keys(g.players).find(i => !['پدرخوانده', 'مافیا', 'دکتر', 'کارآگاه'].includes(g.players[i].role));
// پدرخوانده شلیک؛ دکتر قربانی را نجات می‌دهد ⇒ کسی نمی‌میرد
await V.vipCallback(cb(Number(godf), `vg:${g.id}:nt:mafiashot:${victim}`));
for (const i of g.need.filter(x => x !== godf)) await V.vipCallback(cb(Number(i), i === doc ? `vg:${g.id}:nt:doctor:${victim}` : `vg:${g.id}:nk`));
g = await gameOf(); assert.equal(g.phase, 'day'); assert.ok(Object.values(g.players).every(p => p.alive !== false), 'دکتر نجات داد');
// روز: همه به پدرخوانده رأی می‌دهند ⇒ شهروندان برنده
await V.vipCallback(cb(11, `vg:${g.id}:dv`));
for (const i of Object.keys(g.players)) await V.vipCallback(cb(Number(i), `vg:${g.id}:dp:${i === godf ? victim : godf}`));
g = await gameOf(); assert.equal(g.players[godf].alive, false); assert.equal(g.phase, 'night'); assert.equal(g.night, 2);
// مهلت: شب بدون عملیات با tick حل می‌شود
await V.vipCallback(cb(11, 'vg:new:c:mafia')); g = await gameOf();
for (const u of [12, 13, 14, 15, 16]) await V.vipCallback(cb(u, `vg:${g.id}:j`));
await V.vipCallback(cb(11, `vg:${g.id}:s`)); g = await gameOf(); g.deadline = 1; await K.kvSet(`vg:${g.id}`, g, 600);
await V.vipTick(); g = await gameOf(); assert.equal(g.phase, 'day', 'مهلت شب گذشت');
console.log('Saghipool vip lobby OK');
