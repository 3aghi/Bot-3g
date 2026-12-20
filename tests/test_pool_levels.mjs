// سطح و اقتصاد: جایزهٔ ارتقا فقط یک‌بار، سقف روزانهٔ XP، قفل قابلیت، پارامترهای زنده و شبیه‌سازی ۳۰ روزه
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const { openDb } = await import('./mock-sdk.mjs');
const S = await import('../bots/pool/tgcloud/schema.js');
const path = '/tmp/saghi-pool-levels.db';
for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s);
openDb(path, Object.values(S).map(t => t.ddl()));
const K = await import('../bots/pool/tgcloud/lib/kit.js');
const P = await import('../bots/pool/tgcloud/lib/progression.js');
const L = await import('../bots/pool/tgcloud/lib/level_rewards.js');
const E = await import('../bots/pool/tgcloud/lib/economy_live.js');
const t0 = Math.floor(Date.now() / 1000);
await K.run('INSERT INTO users(id,name,money,calc) VALUES(1,\'A\',0,:t)', { t: t0 });
await P.recordActivity(1, 'warmup', 1, 1); // نشانهٔ سطح پرداخت‌شده ساخته می‌شود
const sent = []; L.setLevelUpNotifier(async (uid, res) => sent.push([uid, res]));
// جهش به سطح ۱۰ با XP؛ پرداخت هم‌زمان فقط یک‌بار
await K.run('UPDATE users SET xp=:x WHERE id=1', { x: P.xpForLevel(10) });
const money0 = Number((await K.get('SELECT money FROM users WHERE id=1')).money);
await Promise.all([1, 2, 3, 4].map(() => L.settleLevelRewards(1, { level: 10 })));
const u1 = await K.get('SELECT money,diamonds,tickets,common_chests FROM users WHERE id=1');
assert.ok(Number(u1.money) > money0, 'level money paid');
await L.settleLevelRewards(1, { level: 10 }); const u2 = await K.get('SELECT money FROM users WHERE id=1'); assert.equal(Number(u2.money), Number(u1.money), 'no second payout');
// قفل قابلیت
assert.equal(P.featureGate(1, 'bank').ok, false); assert.equal(P.featureGate(3, 'bank').ok, true);
// سقف روزانهٔ XP: فارمینگ نمی‌دهد
await K.run('INSERT INTO users(id,name,calc) VALUES(2,\'B\',:t)', { t: t0 }); await P.recordActivity(2, 'warmup', 1, 1);
for (let i = 0; i < 400; i++) await P.recordActivity(2, 'work', 1, 50);
const cap = (await E.econ()).xp_daily_cap; const xp2 = Number((await K.get('SELECT xp FROM users WHERE id=2')).xp); assert.ok(cap === 0 || xp2 <= cap + 60, `daily XP cap respected (${xp2} <= ${cap})`);
// پارامتر زنده + بازگشت
await E.setParam('work_reward_mult', 2); assert.equal((await E.econ(true)).work_reward_mult, 2); await E.resetEconomy(); assert.equal((await E.econ(true)).work_reward_mult, 1);
await assert.rejects(async () => { const r = E.coerce('xp_daily_cap', 'abc'); if (Number.isNaN(r)) throw new Error('nan'); }, /./);
// سود بانک با سقف
assert.equal(E.bankInterestPure(1e9, 1, 0.005, 50000), Math.trunc(50000 * (1.005 ** 1 - 1)));
// شبیه‌سازی ۳۰ روزه: درآمد معقول و بدون انفجار
const sim = E.simulateAll(E.DEFAULTS, 30);
for (const [k, r] of Object.entries(sim)) { assert.ok(Number.isFinite(r.earned) && r.earned > 0, k + ' earns'); assert.ok(r.earned < 5_000_000, k + ' no explosion: ' + r.earned); }
assert.ok(sim.active.earned >= sim.normal.earned && sim.normal.earned >= sim.lazy.earned, 'monotonic by activity');
// نقشهٔ سطح و پنل اقتصاد باز می‌شوند
const [m1] = await L.levelMapView(1, 0); assert.match(m1, /سطح/); const [e1] = await L.economyView(1, 'A'); assert.match(e1, /اقتصاد/);
console.log('Saghipool levels/economy: one-time rewards, caps, live params, 30-day sim OK');
