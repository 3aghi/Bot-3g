// ایمنی پول: لمس هم‌زمان دکمه‌ها نباید دو بار پول کم کند؛ شارژ دستی مالک.
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const { openDb, setApi, calls, db } = await import('./mock-sdk.mjs');
const path = '/tmp/saghi-money.db'; for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s);
openDb(path);
setApi(async m => (m === 'getMe' ? { id: 1, username: 'mother' } : { message_id: 1 }));
const W = await import('../tgcloud/lib/wallet/core.js');
const { run, get } = await import('../tgcloud/lib/wallet/sql.js');
const F = await import('../tgcloud/lib/factory.js');
const { walletCommand } = await import('../tgcloud/lib/owner_wallet.js');
const OWNER = 7535343420, USER = 44444444;
let reply = '';
const cmd = async line => { const [c, ...a] = line.split(' '); reply = (await walletCommand(c, a, OWNER)).text; };

await W.ensureUser(USER);
// شبیه‌ساز حداقلی select/update برای ownedBot و renewBot (mock-sdk فقط SQL خام و insert دارد)
db.select = () => ({ from: () => ({ where: () => ({ limit: () => ({ all: async () => db.all('SELECT * FROM child_bots') }) }) }) });
db.update = () => ({ set: v => ({ where: () => ({ run: async () => db.run('UPDATE child_bots SET configJson=:c', { c: v.configJson }) }) }) });
await cmd(`/charge ${USER} stars 500`); assert.equal((await W.balances(USER)).stars, 500);
await cmd(`/charge ${USER} stars -900`); assert.equal((await W.balances(USER)).stars, 500, 'کسر بیش از موجودی رد شد'); assert.match(reply, /کافی نیست/);
await cmd(`/charge ${USER} stars -100`); assert.equal((await W.balances(USER)).stars, 400);
await cmd(`/user ${USER}`); assert.match(reply, /400/);
console.log('  ✓ شارژ و کسر دستی مالک');

await W.setTierPlans('anonbot', 'normal', [{ days: 30, stars: '100', ton: '1' }]);
assert.equal((await W.planOption('anonbot', 'normal', 30, true))?.stars, 100, 'قیمت تمدید');
const soon = Math.floor(Date.now() / 1000) + 86400;
await run("INSERT INTO child_bots(ownerTelegramId,kind,displayName,botUsername,deploymentRef,status,configJson,createdAt,updatedAt) VALUES(:u,'anonbot','A','a_bot','700000001','running',:c,1,1)", { u: String(USER), c: JSON.stringify({ expiresAt: soon }) });
const id = (await get("SELECT id FROM child_bots WHERE deploymentRef='700000001'")).id;
let release; const gate = new Promise(r => { release = r; });
// میزبان ساختگی بدون قفل حافظه: مثل دو اجرای جدای Serverless
globalThis.__saghiHost = () => ({ lock: (_k, fn) => fn(), setExpiry: async () => { await gate; }, start: async () => {} });
const first = F.renewBot(USER, id, 30, 'stars');
await new Promise(r => setTimeout(r, 50));
await assert.rejects(() => F.renewBot(USER, id, 30, 'stars'), /در حال انجام/);
release(); await first;
assert.equal((await W.balances(USER)).stars, 300, 'فقط یک بار کم شد');
await F.renewBot(USER, id, 30, 'stars'); assert.equal((await W.balances(USER)).stars, 200, 'قفل آزاد شد');
console.log('  ✓ دو لمس هم‌زمان فقط یک بار پول کم می‌کند');

const { handleSuccessfulPayment } = await import('../tgcloud/lib/mini/payments.js');
// قفل کیف پول را اشغال نگه می‌داریم تا ثبت شارژ خطا بدهد
await run("INSERT INTO mk_locks(key,token,until) VALUES('wallet','held',9999999999)");
const before = calls.length;
await handleSuccessfulPayment({ from: { id: USER }, chat: { id: USER }, successful_payment: { invoice_payload: `dep:stars:${USER}:50`, total_amount: 50, currency: 'XTR', telegram_payment_charge_id: 'CHG1' } });
const sent = JSON.stringify(calls.slice(before).map(c => c.p));
assert.match(sent, /CHG1/, 'مالک خبردار شد'); assert.match(sent, /خطا داد/, 'کاربر خبردار شد');
console.log('  ✓ خطای ثبت پرداخت استارز بی‌صدا نمی‌ماند');
console.log('money safety: OK');
