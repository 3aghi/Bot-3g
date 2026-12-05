// منطق «کدام ربات/سطح به اکانت (API ID/HASH) نیاز دارد»: ساخت و ارتقا
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const { openDb, setApi, setFetch, db, audits } = await import('./mock-sdk.mjs');
const path = '/tmp/saghi-acc-need.db'; for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s);
openDb(path);
setApi(async m => (m === 'getMe' ? { id: 1, username: 'mother' } : { message_id: 1 }));
// حداقل شبیه‌ساز drizzle فقط برای جدول child_bots (شرط eq را با مقدارش می‌شناسیم)
const BOTS = []; let seq = 0;
const hit = c => r => !c || [r.id, r.deploymentRef].map(String).includes(String(c.v));
const q = t => { let c = null; const ch = { from: () => ch, where: x => { c = x; return ch; }, limit: () => ch, all: async () => BOTS.filter(hit(c)).map(r => ({ ...r })) }; return ch; };
db.select = () => q();
db.update = () => { let v; const ch = { set: x => { v = x; return ch; }, where: c => ({ run: async () => { BOTS.filter(hit(c)).forEach(r => Object.assign(r, v)); } }) }; return ch; };
db.delete = () => ({ where: c => ({ run: async () => { for (let i = BOTS.length - 1; i >= 0; i--) if (hit(c)(BOTS[i])) BOTS.splice(i, 1); } }) });
db.insert = t => ({ values: v => ({ run: async () => { if (t.__table === 'child_bots') BOTS.push({ id: ++seq, ...v }); else audits.push({ table: t.__table, ...v }); } }) });
const W = await import('../tgcloud/lib/wallet/core.js');
const F = await import('../tgcloud/lib/factory.js');
const USER = 44444444;
const HASH = 'a'.repeat(32);

assert.equal(W.accountNeed('selfbot', 'normal'), true);
assert.equal(W.accountNeed('gifthunter', 'normal'), true);
assert.equal(W.accountNeed('member13', 'normal'), false);
assert.equal(W.accountNeed('member13', 'silver'), false);
assert.equal(W.accountNeed('member13', 'pro'), true);
assert.equal(W.accountNeed('anonbot', 'pro'), false);
assert.equal(W.parseApiCreds({ api_id: '12345', api_hash: HASH.toUpperCase() }).apiHash, HASH);
assert.equal(W.parseApiCreds({ api_id: 'x1', api_hash: HASH }), null);
assert.equal(W.parseApiCreds({ api_id: '12345', api_hash: 'short' }), null);

let n = 100, seen = [], state = {}, accSet = [];
setFetch(async u => ({ json: async () => ({ ok: true, result: { id: ++n, is_bot: true, username: 'b' + n, first_name: 'B' } }) }));
globalThis.__saghiHost = () => ({
  apiBase: 'https://t.test', lock: (_k, fn) => fn(), start: async () => {}, setExpiry: async () => {}, destroy: async () => {},
  provision: async (ref, cfg) => { seen.push(cfg); },
  setTier: async () => {}, setAccount: async (ref, c) => { accSet.push(c); state[ref] = { table: true, creds: true, ready: false }; },
  accountState: async ref => state[ref] || { table: true, creds: false, ready: false }
});
const tok = k => `${900000000 + k}:${'A'.repeat(35)}`;

// سلف: بدون API نمی‌شود؛ با API درست، به میزبان می‌رسد
await assert.rejects(() => F.createBot(USER, 'selfbot', tok(1), {}), /API ID/);
await assert.rejects(() => F.createBot(USER, 'selfbot', tok(1), { api_id: '123456', api_hash: 'bad' }), /API/);
const r = await F.createBot(USER, 'selfbot', tok(1), { api_id: '123456', api_hash: HASH });
assert.ok(r.started); assert.deepEqual(seen.at(-1).account, { apiId: 123456, apiHash: HASH });
// ممبرگیر معمولی: نیازی به API نیست و چیزی به میزبان نمی‌رود
const m = await F.createBot(USER, 'member13', tok(2), {});
assert.equal(seen.at(-1).account, undefined);
const left = seen.at(-1).expiresAt - Math.floor(Date.now() / 1000); assert.ok(left > 29 * 86400 && left <= 30 * 86400 + 5, 'مدت رایگان ۳۰ روزهٔ ممبرگیر اعمال می‌شود');
// ارتقای حرفه‌ای: بدون API رد می‌شود و پولی کم نمی‌شود؛ با API ذخیره می‌شود
await W.setSetting('pro:member13:ton', '0.5');
await W.deposit(USER, 'ton', 5 * W.NANO, 'acc-dep-1');
const bal = async () => (await W.balances?.(USER))?.ton;
const row = BOTS.find(b => b.kind === 'member13');
const opts = await F.upgradeOptions(row);
assert.ok(opts.some(o => o.tier === 'pro'), 'pro upgrade priced');
await assert.rejects(() => F.upgradeBot(USER, row.id, 'pro', 'ton', 0), /اکانت|API/);
await assert.rejects(() => F.upgradeBot(USER, row.id, 'pro', 'ton', 0, { api_id: '1', api_hash: 'x' }), /API/);
await F.upgradeBot(USER, row.id, 'pro', 'ton', 0, { api_id: '777777', api_hash: HASH });
assert.deepEqual(accSet.at(-1), { apiId: 777777, apiHash: HASH });
assert.equal((await F.accountInfo(BOTS.find(b => b.kind === 'member13'))).creds, true);
// انتخاب نسخه هنگام ساخت (۳ پلن سلف / ۲ پلن اپلودر)
await assert.rejects(() => F.createBot(USER, 'member13', tok(3), { tier: 'bogus' }), /نسخه/);
await assert.rejects(() => F.createBot(USER, 'uploader', tok(3), { tier: 'silver' }), /نسخه/);
await assert.rejects(() => F.createBot(USER, 'member13', tok(3), { tier: 'pro' }), /API|اکانت/);
await W.setSetting('pro:selfbot_s:ton', '0.3'); await W.deposit(USER, 'ton', 5 * W.NANO, 'acc-dep-0');
await F.createBot(USER, 'member13', tok(3), { tier: 'pro', api_id: '888888', api_hash: HASH, cur: 'ton' });
assert.equal(seen.at(-1).tier, 'pro'); assert.deepEqual(seen.at(-1).account, { apiId: 888888, apiHash: HASH });
const s3 = await F.createBot(USER, 'selfbot', tok(4), { tier: 'silver', api_id: '123456', api_hash: HASH, cur: 'ton' }); assert.ok(s3.started); assert.equal(seen.at(-1).tier, 'silver');
// ساخت خودکار (managed) برای نوعی که API می‌خواهد بسته است
await assert.rejects(() => F.prepareManaged(USER, 'selfbot'), /ساخت با توکن/);
console.log('Account need (self/pro) build + upgrade OK');
