// ساقی‌پول: اقتصاد ساقی، بازی‌ها (سکه/تاس/دوئل/دزدی/کار)، رقابت هم‌زمان
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const { openDb, setApi, calls } = await import('./mock-sdk.mjs');
const S = await import('../bots/pool/tgcloud/schema.js');
const path = '/tmp/saghi-pool.db';
for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s);
openDb(path, Object.values(S).map(t => t.ddl()));
globalThis.__saghiOwnerId = () => 1;
const P = await import('../bots/pool/tgcloud/lib/pool_main.js');
const K = await import('../bots/pool/tgcloud/lib/kit.js');
setApi(async () => ({ message_id: 1 }));
const U = (id, n = 'U' + id) => ({ id, first_name: n });
const msg = (from, text, reply) => ({ from, chat: { id: -100, type: 'supergroup' }, message_id: 5, text, ...(reply ? { reply_to_message: { from: reply } } : {}) });
const last = () => [...calls].reverse().find(c => c.m === 'sendMessage')?.p.text || '';
const money = async id => Number((await K.get('SELECT money m FROM users WHERE id=:i', { i: id })).m);
const say = async (from, t, r) => { calls.length = 0; await P.onMessage(msg(from, t, r)); return last(); };
const cb = async (from, data) => { calls.length = 0; await P.onCallback({ id: 'q', from, data, message: { message_id: 1, chat: { id: -100 } } }); return calls.slice(); };
const a = U(10, 'علی'), b = U(20, 'بابک');
await say(a, 'پول'); await say(b, 'پول');
assert.equal(await money(10), 20);
// روزانه فقط یک‌بار
assert.match(await say(a, 'روزانه'), /پول گرفتی/); assert.match(await say(a, 'روزانه'), /گرفته‌ای/);
// کار و سرد شدن
const m0 = await money(10); assert.match(await say(a, 'کار'), /کار کردی/); assert.ok(await money(10) > m0); assert.match(await say(a, 'کار'), /دیگر/);
// شرط‌ها: اعتبارسنجی و حفظ پول
await K.run('UPDATE users SET money=100000 WHERE id=10');
assert.match(await say(a, 'سکه شیر 5'), /مبلغ شرط/); assert.match(await say(a, 'سکه ماهی 50'), /فرمت/); assert.match(await say(a, 'تاس 99999'), /مبلغ شرط/);
let wins = 0, loses = 0;
for (let i = 0; i < 60; i++) { await K.kvDel('cd:10:coin'); const before = await money(10); const t = await say(a, 'سکه شیر 100'); const d = (await money(10)) - before; if (/باختی/.test(t)) { assert.ok(d <= -100 + 400 && d >= -100, "loss + optional level reward " + d); loses++; } else { assert.ok(d >= 90 && d <= 90 + 400, "win + optional level reward " + d); wins++; } }
assert.ok(wins > 10 && loses > 10, `coin fairness ${wins}/${loses}`);
for (let i = 0; i < 30; i++) { await K.kvDel('cd:10:dice'); const before = await money(10); const t = await say(a, 'تاس 100'); const d = (await money(10)) - before; assert.ok([-100, 0, 90].some(x => d >= x && d <= x + 400), t); }
// پول ناکافی
await K.run('UPDATE users SET money=5 WHERE id=20'); assert.match(await say(b, 'سکه خط 50'), /پول کافی/);
// دزدی: بدون ریپلای، فقیر، موفق/ناموفق
assert.match(await say(a, 'دزدی'), /ریپلای/);
assert.match(await say(a, 'دزدی', b), /خالی/);
await K.run('UPDATE users SET money=1000 WHERE id=20');
let tot0 = (await money(10)) + (await money(20)), got = '';
for (let i = 0; i < 40 && !/موفق/.test(got); i++) { await K.kvDel('cd:10:steal'); await K.kvDel('safe:20'); got = await say(a, 'دزدی', b); }
assert.match(got, /موفق/); assert.equal((await money(10)) + (await money(20)), tot0, 'steal conserves money');
assert.match(await say(a, 'دزدی', b), /در امان|دیگر/);
// دوئل
await K.run('UPDATE users SET money=1000 WHERE id=10'); await K.run('UPDATE users SET money=1000 WHERE id=20');
calls.length = 0; await P.onMessage(msg(a, 'دوئل 200', b));
const kbd = calls.find(c => c.m === 'sendMessage').p.reply_markup.inline_keyboard[0]; const yes = kbd[0].callback_data, no = kbd[1].callback_data;
assert.equal(await money(10), 1000, 'no escrow before accept');
assert.ok((await cb(a, yes)).some(c => c.m === 'answerCallbackQuery' && /مال تو نیست/.test(c.p.text)));
await cb(b, yes);
const sum = (await money(10)) + (await money(20));
assert.ok(sum >= 1980 && sum <= 2400, 'duel fee 5% of pot (+possible level-up reward): ' + sum);
assert.ok((await cb(b, yes)).some(c => c.m === 'answerCallbackQuery' && /تمام شده/.test(c.p.text)), 'duel claimed once');
// دوئل رد
calls.length = 0; await P.onMessage(msg(a, 'دوئل 100', b)); const no2 = calls.find(c => c.m === 'sendMessage').p.reply_markup.inline_keyboard[0][1].callback_data;
const s2 = (await money(10)) + (await money(20)); await cb(b, no2); assert.equal((await money(10)) + (await money(20)), s2);
// پروفایل
assert.match(await say(a, 'پروفایل'), /رتبه/);
// ساقی: درآمد، برداشت هم‌زمان نباید دوبل شود
await K.run('UPDATE users SET unc=300,money=0,calc=:c WHERE id=10', { c: Math.floor(Date.now() / 1000) });
await Promise.all([cb(a, 'q:10:collect'), cb(a, 'q:10:collect')]);
const col = await money(10); assert.ok(col <= 300 && col >= 1, 'collect once only: ' + col);
// ارتقا: تمام شدن فقط یک واحد
await K.run('UPDATE users SET power=1,money=1000 WHERE id=10'); await K.kvSet('up:10:power', { at: 1 }, 0);
await Promise.all([say(a, 'ساقی'), say(a, 'ساقی'), say(a, 'ساقی')]);
assert.equal(Number((await K.get('SELECT power p FROM users WHERE id=10')).p), 2, 'upgrade applied exactly once');
// بانک
await K.run('UPDATE users SET money=500,bank=0 WHERE id=10'); assert.match(await say(a, 'واریز 200'), /بانک/); assert.match(await say(a, 'برداشت 999'), /کافی نیست/);
console.log('Saghipool: economy, coin/dice/duel/steal/work, races OK');
