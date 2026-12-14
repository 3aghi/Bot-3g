// ساقی‌پول: مزرعهٔ دکمه‌ای، منو، بازی‌های دکمه‌ای، بانک
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const { openDb, setApi, calls } = await import('./mock-sdk.mjs');
const S = await import('../bots/pool/tgcloud/schema.js');
const path = '/tmp/saghi-pool-farm.db';
for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s);
openDb(path, Object.values(S).map(t => t.ddl()));
globalThis.__saghiOwnerId = () => 1;
const P = await import('../bots/pool/tgcloud/lib/pool_main.js'), K = await import('../bots/pool/tgcloud/lib/kit.js');
setApi(async () => ({ message_id: 1 }));
const a = { id: 10, first_name: 'علی' }, b = { id: 20, first_name: 'بابک' };
const cb = async (from, data) => { calls.length = 0; await P.onCallback({ id: 'q', from, data, message: { message_id: 1, chat: { id: -100 } } }); return calls.slice(); };
const shown = cs => cs.filter(c => c.m === 'editMessageText').pop()?.p;
const toast = cs => cs.filter(c => c.m === 'answerCallbackQuery').map(c => c.p.text || '').join('|');
const btns = p => p.reply_markup.inline_keyboard.flat();
const money = async id => Number((await K.get('SELECT money m FROM users WHERE id=:i', { i: id })).m);
await P.onMessage({ from: a, chat: { id: -100, type: 'supergroup' }, message_id: 1, text: 'منو' });
let m = calls.find(c => c.m === 'sendMessage').p;
assert.ok(btns(m).some(x => x.callback_data === 'q:10:farm'));
let v = shown(await cb(a, 'q:10:farm')); assert.match(v.text, /مزرعهٔ علی/);
assert.equal(btns(v).filter(x => /^f:10:p\d$/.test(x.callback_data)).length, 4);
assert.ok((toast(await cb(b, 'f:10:p0'))).includes('مال تو نیست'));
// کاشت: پول ناکافی ← کافی
await K.run('UPDATE users SET money=5 WHERE id=10');
v = shown(await cb(a, 'f:10:p0')); assert.ok(btns(v).some(x => x.callback_data === 'f:10:s0:wheat'));
assert.match(toast(await cb(a, 'f:10:s0:wheat')), /پول لازم/);
assert.match(toast(await cb(a, 'f:10:s0:berry')), /پول لازم|سطح/);
await K.run('UPDATE users SET money=100 WHERE id=10');
assert.match(toast(await cb(a, 'f:10:s0:wheat')), /کاشته شد/); assert.equal(await money(10), 90);
assert.match(toast(await cb(a, 'f:10:s0:corn')), /./); assert.equal(await money(10), 90, 'occupied plot not replanted');
// هنوز نرسیده، آبیاری یک‌بار
v = shown(await cb(a, 'f:10:p0')); assert.match(v.text, /تا رسیدن/);
assert.match(toast(await cb(a, 'f:10:w0')), /آبیاری شد/); assert.match(toast(await cb(a, 'f:10:w0')), /لازم نیست/);
assert.match(toast(await cb(a, 'f:10:h0')), /نرسیده/);
// رسیدن (زمان را عقب می‌بریم)، برداشت دوبل نشود
const F = async fn => { const f = await K.kvGet('farm:10'); fn(f); await K.kvSet('farm:10', f, 0); };
await F(f => { f.plots[0].e = 1; });
v = shown(await cb(a, 'q:10:farm')); assert.ok(btns(v).some(x => /آماده/.test(x.text)));
await Promise.all([cb(a, 'f:10:h0'), cb(a, 'f:10:h0')]);
let f = await K.kvGet('farm:10'); assert.equal(f.barn.wheat, 1, 'harvest exactly once'); assert.ok(f.xp > 0);
// فروش
assert.match(shown(await cb(a, 'f:10:barn')).text, /گندم × 1 = 14/);
const m0 = await money(10); assert.match(toast(await cb(a, 'f:10:sell')), /\+14/); assert.equal(await money(10), m0 + 14);
assert.match(toast(await cb(a, 'f:10:sell')), /خالی/);
// برداشت همه + انبار پر
await K.run('UPDATE users SET money=100000 WHERE id=10');
for (let i = 0; i < 4; i++) await cb(a, `f:10:s${i}:wheat`);
await F(f => { f.plots.forEach(p => { if (p) p.e = 1; }); });
assert.match(toast(await cb(a, 'f:10:ha')), /4 محصول/);
await F(f => { f.barn.melon = 90; f.plots[0] = { c: 'wheat', e: 1, w: 0 }; });
assert.match(toast(await cb(a, 'f:10:h0')), /انبار پر/);
// زمین جدید
await F(f => { f.barn = {}; }); const m1 = await money(10);
assert.match(toast(await cb(a, 'f:10:land')), /زمین تازه/); assert.equal(await money(10), m1 - 150);
assert.equal((await K.kvGet('farm:10')).land, 5);
// سطح و قفل محصول
await F(f => { f.xp = 15 * 35; }); assert.match(toast(await cb(a, 'f:10:s1:melon')), /کاشته شد/);
// بازی‌های دکمه‌ای و بانک
v = shown(await cb(a, 'q:10:games')); assert.match(v.text, /شرط فعلی/);
v = shown(await cb(a, 'q:10:st:100')); assert.match(v.text, /<b>100<\/b>/);
const m2 = await money(10); v = shown(await cb(a, 'q:10:bet:coin:شیر')); assert.ok(/آمد/.test(v.text)); assert.ok([m2 - 100, m2 + 90].includes(await money(10)));
await K.run('UPDATE users SET money=500,bank=0 WHERE id=10');
v = shown(await cb(a, 'q:10:dep:all')); assert.equal(await money(10), 0); assert.match(v.text, /منتقل شد/);
v = shown(await cb(a, 'q:10:wd:1000')); assert.match(v.text, /کافی نیست/);
v = shown(await cb(a, 'q:10:wd:all')); assert.equal(await money(10), 500);
assert.ok(shown(await cb(a, 'q:10:menu')).text.includes('ساقی‌پول'));
console.log('Saghipool farm/menu/button games OK');
