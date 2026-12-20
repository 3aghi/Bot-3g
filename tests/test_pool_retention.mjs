// ساقی‌پول: ورود روزانه، شانس، صندوق، بلیت/قرعه‌کشی، لیگ، مینی‌گیم، خلاف، رویداد، شورا
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const { openDb } = await import('./mock-sdk.mjs');
const S = await import('../bots/pool/tgcloud/schema.js');
const path = '/tmp/saghi-pool-retention.db';
for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s);
openDb(path, Object.values(S).map(t => t.ddl()));
const K = await import('../bots/pool/tgcloud/lib/kit.js');
const R = await import('../bots/pool/tgcloud/lib/retention.js');
const P = await import('../bots/pool/tgcloud/lib/progression.js');
const L = await import('../bots/pool/tgcloud/lib/league_core.js');
for (const i of [1, 2]) await K.run('INSERT INTO users(id,name,level,xp,money,calc) VALUES(:i,:n,30,100000,100,:t)', { i, n: 'P' + i, t: 1 });
// ورود روزانه: یک‌بار؛ هم‌زمان دوبار پرداخت نمی‌شود
const rs = await Promise.all([R.loginView(1), R.loginView(1), R.loginView(1)]);
assert.equal(rs.filter(r => /پاداش/.test(r.text || '')).length, 1, 'only one payout');
assert.equal(Number((await K.get('SELECT money FROM users WHERE id=1')).money), 120);
assert.match((await R.loginView(1)).text, /ثبت شده/);
// شانس روزانه یک‌بار
assert.match((await R.luckView(2)).text, /نتیجه/); assert.match((await R.luckView(2)).text, /قبلاً/);
// صندوق: روزانه یک‌بار + صندوق مأموریت
await K.run('UPDATE users SET common_chests=0 WHERE id=2'); assert.match((await R.chestView(2)).text, /صندوق/); await K.run('UPDATE users SET common_chests=0 WHERE id=2');
await K.run('UPDATE users SET common_chests=0 WHERE id=2'); assert.match((await R.chestView(2)).text, /قبلاً/);
await K.run('UPDATE users SET common_chests=2 WHERE id=2'); assert.match((await R.chestView(2)).text, /پیدا کردی/); assert.equal(Number((await K.get('SELECT common_chests c FROM users WHERE id=2')).c), 1);
// قفل سطح
await K.run('INSERT INTO users(id,name,level,calc) VALUES(3,\'Low\',1,1)'); assert.equal((await R.luckView(3)).ok, true);
assert.equal((await R.chestView(3)).ok, false); assert.match((await R.chestView(3)).message, /سطح/);
// بلیت و قرعه‌کشی
await K.run('UPDATE users SET tickets=1 WHERE id=1'); let t = await R.ticketsView(1, true); assert.match(t.message, /وارد قرعه/); t = await R.ticketsView(1, true); assert.match(t.message, /قبلاً|بلیت نداری/);
await K.run('UPDATE users SET tickets=1 WHERE id=2'); await R.ticketsView(2, true);
const sentTo = []; const wk = L.eventId(); // انتقال ورودی‌ها به هفتهٔ قبل و اجرای قرعه
for (const i of [1, 2]) { await K.run('DELETE FROM kv WHERE k=:k', { k: `rt:lot:${wk}:${i}` }); await K.run("INSERT INTO kv(k,v,until) VALUES(:k,'1',0)", { k: `rt:lot:${wk - 1}:${i}` }); }
await R.retentionTick(async (id) => sentTo.push(id)); assert.equal(sentTo.length, 1); const before = (await K.get('SELECT SUM(money) m FROM users')).m; await R.retentionTick(async () => sentTo.push(0)); assert.equal(sentTo.length, 1, 'draw once'); assert.equal((await K.get('SELECT SUM(money) m FROM users')).m, before);
// لیگ و رویداد از فعالیت
await P.recordActivity(1, 'game_finish', 3, 1); const lg = await R.leagueView(1); assert.match(lg.text, /امتیاز/); assert.ok(Number((await K.get("SELECT CAST(v AS INTEGER) n FROM kv WHERE k=:k", { k: `lg:${L.month()}:1` })).n) >= 3);
assert.match((await R.eventView(1)).text, /پیشرفت شهر/);
// مینی‌گیم یک انتخاب
const ms = await R.miniStart(1); assert.ok(ms.keyboard); const st = await K.kvGet('rt:minig:1'); const w = await R.miniPick(1, st.ans); assert.match(w.text, /درست/); assert.equal((await R.miniPick(1, st.ans)).ok, false);
// خلاف: کول‌داون
const c = await R.crimeView(1, 'cargo'); assert.ok(c.text); assert.equal((await R.crimeView(1, 'cargo')).ok, false);
// شورا یک رأی
let v = await R.voteView(1, 0); assert.match(v.text, /رأی تو/); v = await R.voteView(1, 1); assert.match(v.message, /قبلاً/);
// callback مالکیت
assert.equal((await R.retentionCallback({ data: 'rt:1:login', from: { id: 2 } })).alert, true);
console.log('Saghipool retention: login/luck/chest/lottery/league/mini/crime/event/vote OK');
