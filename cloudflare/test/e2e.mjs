// آزمون سرتاسری میزبان: Worker واقعی (wrangler dev / workerd) + تلگرام ساختگی.
// اجرا: WRANGLER=<مسیر wrangler> node cloudflare/test/e2e.mjs   (پیش‌فرض: npx wrangler@4.159.0)
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { createHmac, createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const OWNER = 7535343420, CREATOR = 111, FRIEND = 222;
const MOTHER = '1000000001:' + 'M'.repeat(35);
const tok = n => `${2000000000 + n}:${String.fromCharCode(65 + n).repeat(35)}`;
const idOf = t => Number(t.split(':')[0]);
const managed = new Map(); // botId → token
const calls = [], hooks = new Map();
let mid = 100;
// MTProto ساختگی: فقط پروتکل میان کد ربات و لایهٔ اکانت را می‌آزماید، نه خود تلگرام را.
const mtCalls = [], account = { first: 'Reza', last: 'R', about: 'بیو', password: 'p@ss' };
function fakeAccount({ op, args }) {
  mtCalls.push({ op, args });
  const ok = (result = {}, session = args.session || 'SESSION-SECRET') => ({ ok: true, result, session }), no = error => ({ ok: false, error });
  if (op === 'sendCode') return ok({ hash: 'H1' }, 'SESSION-SECRET');
  if (args.session !== 'SESSION-SECRET') return no('AUTH_KEY_UNREGISTERED');
  if (op === 'signIn') return args.code === '12345' ? no('SESSION_PASSWORD_NEEDED') : no('PHONE_CODE_INVALID');
  if (op === 'password') return args.password === account.password ? ok() : no('PASSWORD_HASH_INVALID');
  if (op === 'me') return ok({ id: 1, first: account.first, last: account.last });
  if (op === 'about') return ok({ about: account.about });
  if (op === 'profile') { for (const k of ['first', 'last', 'about']) if (args[k] !== undefined) account[k] = args[k]; return ok(); }
  if (op === 'diff') return ok({ state: '{"pts":1,"qts":0,"date":1}', msgs: [], users: [] });
  if (op === 'send') return ok();
  if (op === 'giftScan') return ok({ types: 4, cursor: 3, items: [{ slug: 'Cap-7', title: 'Cap', num: 7, stars: 400 }, { slug: 'Cap-9', title: 'Cap', num: 9, stars: 450 }] });
  return ok();
}
// سرور ساختگی Telegram Serverless (/app<id>/manage/*)
const tgc = { calls: [], code: { app999999: { 'handlers/message': 'x' } } };
function fakeCloud(req, res, body) {
  const [, app, path] = /^\/(app\d+)\/manage(\/[^?]*)/.exec(req.url), j = req.headers['content-type'] === 'application/json' && body ? JSON.parse(body) : {};
  tgc.calls.push({ app, path, j });
  const out = result => res.end(JSON.stringify({ ok: true, result }));
  if (path === '/get') return out({ canonical_modules: tgc.code[app] || {} });
  if (path === '/static/prepare') return out({ hash: 'B1', missing: Object.values(j.manifest).map(f => f.hash) });
  // مثل پلتفرم واقعی: نام ماژول نامعتبر و اجرای lib/ با /run رد می‌شود
  const fail = d => res.end(JSON.stringify({ ok: false, description: d }));
  if (path === '/deploy' && !j.manifest.every(n => /^(schema|lib\/[\w/-]+|(handlers|endpoints|tasks)\/[\w-]+)$/.test(n))) return fail('INVALID_MODULE_NAME');
  if (path === '/run' && !/^(handlers|endpoints|tasks)\//.test(j.module)) return fail('NOT_RUNNABLE');
  if (path === '/webhook/sync' && !tgc.limited) { tgc.limited = 1; return res.end(JSON.stringify({ ok: false, error_code: 429, description: 'Too Many Requests: retry after 1' })); }
  if (path === '/deploy') { tgc.code[app] = j.changed_sources; return out({ revision: 1, static: { url: `https://${app}.tgcloud.ai/` } }); }
  if (path === '/migrate') return out({ db_changes: req.method === 'GET' ? [{ kind: 'create_table', table: 'users', status: 'good' }] : [] });
  if (path === '/run') return out({ result: j.args?.stats ? { users: 7 } : { id: 5, username: 'tg_child_bot', users: 1 }, log: [] });
  return out({});
}
const fake = http.createServer(async (req, res) => {
  let body = ''; for await (const c of req) body += c;
  if (/^\/app\d+\/manage\//.test(req.url)) return fakeCloud(req, res, body);
  const m = /^\/bot([^/]+)\/(\w+)/.exec(req.url) || [];
  if (req.url === '/mt') return res.end(JSON.stringify(fakeAccount(JSON.parse(body))));
  const [, token, method] = m, ct = req.headers['content-type'] || '';
  const p = ct.startsWith('multipart/') ? Object.fromEntries(await new Response(body, { headers: { 'content-type': ct } }).formData()) : body ? JSON.parse(body) : {};
  calls.push({ token, method, p });
  let result = true;
  if (method === 'getMe') result = token === MOTHER ? { id: idOf(MOTHER), is_bot: true, username: 'FactoryBot', can_manage_bots: true } : { id: idOf(token), is_bot: true, username: `child${idOf(token) % 100}_bot`, first_name: 'Child' };
  else if (/^(send|editMessage|copyMessage)/.test(method)) result = { message_id: ++mid, chat: { id: p.chat_id } };
  else if (method === 'setWebhook') hooks.set(token, p);
  else if (method === 'deleteWebhook') hooks.delete(token);
  else if (method === 'getManagedBotToken') result = managed.get(p.user_id);
  else if (method === 'getChat' && p.chat_id === '@gj_two') result = { id: -100888, type: 'channel', title: 'کانال دوم', username: 'gj_two' };
  else if (method === 'getChat' && p.chat_id === '@wd_main') result = { id: -100999, type: 'channel', title: 'کانال اصلی', username: 'wd_main' };
  else if (method === 'createChatInviteLink') result = { invite_link: 'https://t.me/+' + p.name, name: p.name };
  else if (method === 'getChatMember' && p.chat_id === -100999 && p.user_id === idOf(MOTHER)) result = { status: 'administrator', can_invite_users: true };
  else if (method === 'getChatMember') result = { status: p.chat_id === -100888 && p.user_id === idOf(MOTHER) ? 'administrator' : 'left', user: { id: p.user_id } };
  res.end(JSON.stringify({ ok: true, result }));
});
await new Promise(r => fake.listen(0, '127.0.0.1', r));
const apiPort = fake.address().port, port = 8700 + Math.floor(Math.random() * 200), base = `http://127.0.0.1:${port}`;
const dir = join(dirname(fileURLToPath(import.meta.url)), '..'), state = mkdtempSync(join(tmpdir(), 'cf-'));
const [cmd, pre] = process.env.WRANGLER ? [process.env.WRANGLER, []] : ['npx', ['--yes', 'wrangler@4.159.0']];
const dev = spawn(cmd, [...pre, 'dev', '--port', String(port), '--ip', '127.0.0.1', '--persist-to', state, '--var', `BOT_TOKEN:${MOTHER}`, '--var', `TELEGRAM_API_BASE:http://127.0.0.1:${apiPort}`, '--var', `TGCLOUD_BASE:http://127.0.0.1:${apiPort}`, '--var', `MT_FAKE_URL:http://127.0.0.1:${apiPort}/mt`], { cwd: dir, detached: true, env: { ...process.env, CI: '1' } });
let log = ''; dev.stdout.on('data', d => log += d); dev.stderr.on('data', d => log += d);
const stop = () => { try { process.kill(-dev.pid, 'SIGKILL'); } catch {} fake.close(); rmSync(state, { recursive: true, force: true }); };
process.on('exit', stop);

for (let i = 0; ; i++) {
  try { if ((await fetch(base + '/health')).ok) break; } catch {}
  if (i > 240) { console.log(log); process.exit(1); }
  await new Promise(r => setTimeout(r, 500));
}
let pass = 0; const ok = n => { pass++; console.log('  ✓', n); };
const post = (path, body, headers = {}) => fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
const sent = (token, re, chat) => calls.some(c => c.token === token && /^(send|edit)/.test(c.method) && (chat === undefined || c.p.chat_id === chat) && re.test(JSON.stringify(c.p)));
const clear = () => calls.splice(0);
const user = id => ({ id, first_name: 'U' + id, username: 'u' + id });
const to = (token, update) => post(token === MOTHER ? '/hook/mother' : `/hook/${idOf(token)}`, { update_id: ++mid, ...update }, { 'x-telegram-bot-api-secret-token': hooks.get(token)?.secret_token || '' });
const text = (token, id, t) => to(token, { message: { message_id: ++mid, date: 1, from: user(id), chat: { id, type: 'private' }, text: t } });
const click = (token, id, data) => to(token, { callback_query: { id: 'q' + (++mid), from: user(id), data, message: { message_id: 5, chat: { id, type: 'private' } } } });
const initData = id => {
  const p = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify(user(id)) });
  const check = [...p].map(([k, v]) => `${k}=${v}`).sort().join('\n');
  p.set('hash', createHmac('sha256', createHmac('sha256', 'WebAppData').update(MOTHER).digest()).update(check).digest('hex'));
  return p.toString();
};
const mini = async (id, m, p, b) => (await post('/api/mini', { m, p, b: b || {}, q: {} }, { 'x-init-data': initData(id) })).json();
const noHandlerError = () => assert.ok(!/handler failed|endpoint failed/.test(log), log.slice(-3000));

assert.equal((await post('/setup', {})).status, 403);
const s = await (await post('/setup', {}, { authorization: 'Bearer ' + createHash('sha256').update(MOTHER + ':setup').digest('hex') })).json();
assert.deepEqual(s, { ok: true, bot: 'FactoryBot', managedBots: true });
assert.ok(hooks.get(MOTHER).allowed_updates.includes('managed_bot'));
ok('setup: وبهوک مادر + دکمهٔ منو؛ بدون کلید رد می‌شود');
assert.equal((await post('/hook/mother', { message: {} }, { 'x-telegram-bot-api-secret-token': 'wrong' })).status, 403);

clear(); await text(MOTHER, CREATOR, '/start'); noHandlerError(); assert.ok(sent(MOTHER, /ممبرگیر/, CREATOR));
await click(MOTHER, CREATOR, 'kind:member13'); await click(MOTHER, CREATOR, 'nb:tok:member13'); clear();
await text(MOTHER, CREATOR, tok(1)); noHandlerError();
assert.ok(calls.some(c => c.token === MOTHER && c.method === 'deleteMessage'), 'پیام توکن پاک شد');
assert.ok(hooks.get(tok(1))?.url.endsWith(`/hook/${idOf(tok(1))}`));
assert.deepEqual(hooks.get(tok(1)).allowed_updates, ['message', 'callback_query', 'chat_member', 'my_chat_member']);
assert.ok(sent(MOTHER, /ربات ساخته و روشن شد/, CREATOR));
ok('ساخت ممبرگیر با توکن از داخل چت');

clear(); await text(tok(1), CREATOR, '/start'); noHandlerError();
assert.ok(sent(tok(1), /admin:home/, CREATOR), 'سازنده پنل مدیریت دارد');
clear(); await text(tok(1), FRIEND, `/start ref_${CREATOR}`); noHandlerError();
assert.ok(sent(tok(1), /order:new/, FRIEND) && !sent(tok(1), /admin:home/, FRIEND));
assert.ok(sent(tok(1), /فعال شد/, CREATOR), 'پاداش دعوت');
await click(tok(1), FRIEND, 'daily:claim'); await click(tok(1), FRIEND, 'order:new'); await click(tok(1), CREATOR, 'admin:home'); noHandlerError();
ok('ممبرگیر ساخته‌شده کار می‌کند: مالک، رفرال، جایزه، سفارش، پنل');
assert.equal((await post(`/hook/${idOf(tok(1))}`, { message: {} }, { 'x-telegram-bot-api-secret-token': 'nope' })).status, 403);
assert.equal((await post('/hook/999999999', {}, {})).status, 404);
ok('وبهوک فرزند بدون رمز درست رد می‌شود');

// Managed Bots
await click(MOTHER, FRIEND, 'kind:member13'); clear(); await click(MOTHER, FRIEND, 'nb:auto:member13'); noHandlerError();
assert.ok(sent(MOTHER, /request_managed_bot/, FRIEND));
managed.set(idOf(tok(2)), tok(2)); clear();
await to(MOTHER, { managed_bot: { user: user(FRIEND), bot: { id: idOf(tok(2)), is_bot: true, username: 'child2_bot' } } }); noHandlerError();
assert.ok(hooks.get(tok(2)) && sent(MOTHER, /ربات ساخته و روشن شد/, FRIEND));
clear(); await text(tok(2), FRIEND, '/start'); await text(tok(2), CREATOR, '/start'); noHandlerError();
assert.ok(sent(tok(2), /admin:home/, FRIEND) && !sent(tok(2), /admin:home/, CREATOR));
ok('ساخت خودکار (Managed Bot) + جدا بودن مالک و داده بین دو ربات');

// مینی‌اپ
assert.equal((await post('/api/mini', { m: 'GET', p: '/api/mini/me' }, { 'x-init-data': 'user=%7B%22id%22%3A1%7D&hash=00' })).status, 401);
await mini(OWNER, 'POST', '/api/mini/admin/wallet', { usd_mode: '0' }); // e2e قدیمی با قیمت/موجودی تون و استارز
let r = await mini(CREATOR, 'GET', '/api/mini/me'); assert.ok(r.ok, r.error); assert.equal(r.result.id, CREATOR);
r = await mini(CREATOR, 'GET', '/api/mini/overview'); assert.deepEqual([r.result.bots, r.result.running, r.result.users], [1, 1, 2]);
const list = (await mini(CREATOR, 'GET', '/api/mini/bots')).result.bots; assert.equal(list.length, 1);
const id = list[0].id;
assert.equal((await mini(CREATOR, 'GET', `/api/mini/bots/${id}`)).result.stats.users, 2);
assert.equal((await mini(FRIEND, 'GET', `/api/mini/bots/${id}`)).ok, false);
assert.equal((await mini(FRIEND, 'POST', `/api/mini/bots/${id}/action`, { action: 'delete' })).ok, false);
ok('مینی‌اپ: احراز، آمار، فهرست، جزئیات؛ دسترسی به ربات دیگران ممنوع');
assert.ok((await mini(CREATOR, 'POST', `/api/mini/bots/${id}/action`, { action: 'stop' })).ok);
assert.equal((await post(`/hook/${idOf(tok(1))}`, {})).status, 404); assert.ok(!hooks.has(tok(1)));
assert.ok((await mini(CREATOR, 'POST', `/api/mini/bots/${id}/action`, { action: 'start' })).ok); assert.ok(hooks.has(tok(1)));
ok('خاموش/روشن کردن');
assert.equal((await mini(CREATOR, 'GET', '/api/mini/build/kinds')).result.kinds[0].id, 'member13');
assert.equal((await mini(CREATOR, 'POST', '/api/mini/build/token', { token: tok(3) })).result.username, 'child3_bot');
assert.match((await mini(CREATOR, 'POST', '/api/mini/build/managed', { kind: 'member13' })).result.link, /^https:\/\/t\.me\/newbot\/FactoryBot\/member_\w+_bot\?name=/);
let n = 3;
for (const kind of ['uploader', 'anonbot', 'groupmgr', 'contest', 'ultrabot']) {
  const t = tok(n++), who = OWNER;
  r = await mini(who, 'POST', '/api/mini/build/create', { kind, token: t }); assert.ok(r.ok, kind + ': ' + r.error);
  clear(); await text(t, who, '/start'); noHandlerError(); assert.ok(sent(t, /./, who), kind + ' پاسخ /start');
}
ok('ساخت از مینی‌اپ و پاسخ هر ۵ نوع دیگر');
for (const k of [10, 11]) assert.ok((await mini(CREATOR, 'POST', '/api/mini/build/create', { kind: 'member13', token: tok(k) })).ok);
r = await mini(CREATOR, 'POST', '/api/mini/build/create', { kind: 'member13', token: tok(9) }); assert.equal(r.ok, false); assert.match(r.error, /حداکثر/);
r = await mini(FRIEND, 'POST', '/api/mini/build/create', { kind: 'member13', token: tok(1) }); assert.equal(r.ok, false);
ok('سقف تعداد ربات و جلوگیری از تصاحب ربات دیگران');
assert.ok((await mini(CREATOR, 'POST', `/api/mini/bots/${id}/action`, { action: 'delete' })).ok);
assert.equal((await post(`/hook/${idOf(tok(1))}`, {})).status, 404);
clear(); await click(MOTHER, FRIEND, 'mine'); noHandlerError(); assert.ok(sent(MOTHER, /child2_bot/));
ok('حذف ربات');
// فرمان‌های میزبان از ربات مادرِ Serverless (/host/*)
{
  const hostKey = createHash('sha256').update(MOTHER + ':host2').digest('hex');
  const H = (op, b, key = hostKey) => post('/host/' + op, b, { authorization: 'Bearer ' + key }).then(r => r.json().then(j => ({ s: r.status, ...j })));
  { // اکانت گیفت (ورود با شماره): کلید جدا از HOST_KEY، ورود دومرحله‌ای، فهرست، خروج
    const vk = createHash('sha256').update(MOTHER + ':vault').digest('hex');
    const V = (op, a = {}, key = vk) => post('/vault', { op, a }, { authorization: 'Bearer ' + key }).then(r => r.json().then(j => ({ s: r.status, ...j })));
    assert.equal((await V('status', {}, hostKey)).s, 403, 'کلید میزبان نباید به اکانت گیفت دسترسی بدهد');
    assert.equal((await V('status')).result.ready, false);
    assert.match((await V('list')).error, /NOT_LOGGED_IN/);
    assert.ok((await V('send', { phone: '+989120000000', apiId: 1, apiHash: 'a'.repeat(32) })).ok);
    assert.equal((await V('code', { code: '12345' })).result.need_password, true);
    const done = await V('password', { password: account.password }); assert.ok(done.ok, done.error); assert.equal(done.result.uid, 1);
    assert.equal((await V('status')).result.ready, true);
    const l = await V('list'); assert.ok(l.ok && !('session' in l.result), 'نشست هرگز برنمی‌گردد');
    assert.ok((await V('logout')).ok); assert.equal((await V('status')).result.ready, false);
    console.log('  ✓ اکانت گیفت (ورود با شماره، کلید جدا)');
    mtCalls.length = 0;
  }
  assert.equal((await H('provision', { id: '2000000030', cfg: {} }, 'bad')).s, 403);
  const T = tok(30), BID = String(idOf(T));
  let r = await H('provision', { id: BID, cfg: { token: T, kind: 'member13', dir: 'member', ownerId: CREATOR, username: 'child30_bot', expiresAt: 0 } });
  assert.ok(r.ok, r.error); assert.ok(hooks.get(T)?.url.endsWith('/hook/' + BID));
  clear(); await text(T, CREATOR, '/start'); noHandlerError(); assert.ok(sent(T, /admin:home/, CREATOR));
  assert.ok((await H('stop', { id: BID })).ok); assert.ok(!hooks.has(T));
  assert.ok((await H('start', { id: BID })).ok); assert.ok(hooks.has(T));
  r = await H('stats', { id: BID }); assert.ok(r.ok && r.result.users >= 1, JSON.stringify(r));
  assert.ok((await H('setExpiry', { id: BID, at: 5 })).ok);
  clear(); await text(T, FRIEND, '/start'); assert.ok(!sent(T, /admin:home/, FRIEND), 'اشتراک تمام‌شده: فقط مالک');
  // پشتیبان → حذف → بازگردانی
  const tabs = (await H('tables', { id: BID })).result; assert.ok(tabs.length > 0);
  const dump = {}; for (const t of tabs) dump[t.name] = (await H('rows', { id: BID, table: t.name, offset: 0, limit: 500 })).result;
  const cfg = (await H('cfg', { id: BID })).result; assert.equal(String(cfg.botId), BID);
  assert.equal((await H('rows', { id: BID, table: 'sqlite_master;--', offset: 0, limit: 5 })).ok, false, 'نام جدول ناشناخته رد شود');
  clear(); const soon = Math.floor(Date.now() / 1000) + 2 * 86400;
  assert.ok((await H('setExpiry', { id: BID, at: soon })).ok);
  await new Promise(done => setTimeout(done, 4000));
  assert.equal(calls.filter(c => c.token === T && /تا پایان اشتراک/.test(c.p?.text || '')).length, 1, 'هشدار انقضا یک‌بار');
  clear(); assert.ok((await H('setExpiry', { id: BID, at: soon })).ok); await new Promise(done => setTimeout(done, 2500));
  assert.equal(calls.filter(c => c.token === T && /تا پایان اشتراک/.test(c.p?.text || '')).length, 0, 'تکرار نشدن هشدار');
  assert.ok((await H('destroy', { id: BID })).ok); assert.ok(!hooks.has(T));
  assert.ok((await H('restoreCfg', { id: BID, cfg })).ok); assert.ok(hooks.has(T), 'بعد از بازگردانی وب‌هوک برقرار شود');
  for (const t of tabs) assert.ok((await H('restoreRows', { id: BID, table: t.name, columns: dump[t.name].columns, rows: dump[t.name].rows })).ok);
  r = await H('stats', { id: BID }); assert.ok(r.ok && r.result.users >= 1, 'کاربران بعد از بازگردانی برگشتند');
  assert.ok((await H('destroy', { id: BID })).ok); assert.ok(!hooks.has(T));
  assert.equal((await post('/hook/' + BID, {}, { 'x-telegram-bot-api-secret-token': 'x' })).status, 404);
  assert.equal((await H('provision', { id: 'abc', cfg: {} })).s, 400);
  ok('/host/*: ساخت، خاموش/روشن، آمار، انقضا، حذف با کلید میزبان');
  // شمارندهٔ درخواست‌ها: با ۳۰ درخواست به وب‌هوک، شمارش ربات در آمار روزانه می‌آید و کلید غلط ردّ می‌شود
  for (let i = 0; i < 50; i++) await post('/hook/' + BID, {}, { 'x-telegram-bot-api-secret-token': 'x' }); // شمارنده دسته‌ای است (هر ۲۵)؛ با ۵۰ حداقل ۲۵ تا حتماً ثبت می‌شود
  await new Promise(r => setTimeout(r, 400));
  r = await H('reqstats', {}); const day = Object.values(r.result || {}).pop() || {};
  assert.ok(r.ok && day['bot:' + BID] >= 20, 'شمارندهٔ درخواست ربات: ' + JSON.stringify(day));
  assert.equal((await H('reqstats', {}, 'bad')).s, 403);
  r = await H('ver', {}); assert.ok(r.ok && typeof r.result.build === 'string'); assert.equal((await H('ver', {}, 'bad')).s, 403);
  ok('آمار درخواست‌های Cloudflare به‌تفکیک ربات');
}
// سلف‌ساز: اتصال رسمی به اکانت (Business)
{
  const T = tok(25), CONN = 'conn-1';
  r = await mini(OWNER, 'POST', '/api/mini/build/create', { kind: 'selfbot', token: T }); assert.equal(r.ok, false); assert.match(r.error, /API ID/);
  r = await mini(OWNER, 'POST', '/api/mini/build/create', { kind: 'selfbot', token: T, api_id: '123456', api_hash: 'b'.repeat(32) }); assert.ok(r.ok, r.error);
  const selfId = r.result.bot_id;
  assert.ok(['business_connection', 'business_message'].every(u => hooks.get(T).allowed_updates.includes(u)));
  clear(); await text(T, OWNER, '/start'); noHandlerError(); assert.ok(sent(T, /پنل مالک سلف‌ساز/, OWNER), 'مالک: پنل کنترل ربات'); assert.ok(!sent(T, /Chat Automation/, OWNER));
  clear(); await text(T, FRIEND, '/start'); assert.ok(sent(T, /برای مالک ربات بفرست/, FRIEND), 'بدون دسترسی: قفل');
  const connect = (who, conn) => to(T, { business_connection: { id: conn, user: { id: who, first_name: 'Ali' }, user_chat_id: who, date: 1, is_enabled: true, rights: { can_reply: true, can_edit_name: true } } });
  const biz = (from, chat, t, conn = CONN, extra = {}) => to(T, { business_message: { business_connection_id: conn, message_id: ++mid, date: 1, from: user(from), chat: { id: chat, type: 'private' }, text: t, ...extra } });
  clear(); await connect(OWNER, CONN); noHandlerError(); assert.ok(sent(T, /وصل شد/, OWNER));
  await click(T, OWNER, 's:add'); await text(T, OWNER, 'سلام'); await text(T, OWNER, 'درود بر تو'); noHandlerError();
  const bizSent = () => calls.filter(c => c.token === T && c.p.business_connection_id);
  clear(); await biz(FRIEND, FRIEND, 'سلام خوبی؟'); noHandlerError();
  assert.deepEqual(bizSent().map(c => [c.method, c.p.chat_id, c.p.text]), [['sendMessage', FRIEND, 'درود بر تو']]);
  clear(); await biz(FRIEND, FRIEND, 'چیز دیگر'); await biz(OWNER, FRIEND, 'سلام'); await biz(FRIEND, FRIEND, 'سلام', CONN, { sender_business_bot: { id: idOf(T) } });
  assert.equal(bizSent().length, 0, 'بدون تطبیق / پیام خود کاربر / پیام خود ربات: بی‌پاسخ');
  await click(T, OWNER, 's:away'); await text(T, OWNER, 'الان نیستم'); await click(T, OWNER, 's:t:away_on');
  clear(); await biz(FRIEND, 444, 'کجایی'); await biz(FRIEND, 444, 'هستی؟'); noHandlerError();
  assert.deepEqual(bizSent().map(c => c.p.text), ['الان نیستم'], 'منشی فقط یک‌بار');
  await click(T, OWNER, 's:style'); clear(); await biz(OWNER, FRIEND, 'متن من'); noHandlerError();
  assert.deepEqual(bizSent().map(c => [c.method, c.p.entities?.[0]]), [['editMessageText', { type: 'bold', offset: 0, length: 'متن من'.length }]]);
  { // دستورهای متنی صاحب اکانت و روابط (معادل پایتون)
    clear(); await biz(OWNER, FRIEND, "پاسخ 'قیمت' ۱۰ تومن"); noHandlerError();
    assert.ok(calls.some(c => c.method === 'deleteBusinessMessages'), 'دستور پاک شد'); 
    clear(); await biz(FRIEND, FRIEND, 'قیمت چنده'); assert.deepEqual(bizSent().map(c => c.p.text), ['۱۰ تومن']);
    clear(); await biz(OWNER, FRIEND, "حذف پاسخ 'قیمت'"); await biz(FRIEND, FRIEND, 'قیمت چنده'); // منشی هنوز روشن است و ممکن است جواب بدهد؛ فقط پاسخ حذف‌شده نباید برگردد
    assert.ok(!bizSent().some(c => c.p.text === '۱۰ تومن'), 'پاسخ حذف شد');
    clear(); await biz(OWNER, FRIEND, 'تنظیم عشق دختر', CONN, { reply_to_message: { message_id: 1, from: user(FRIEND), chat: { id: FRIEND, type: 'private' } } }); noHandlerError();
    clear(); await biz(FRIEND, FRIEND, 'سلام یار'); noHandlerError(); assert.equal(bizSent().filter(c => c.method === 'sendMessage').length, 1, 'جملهٔ رابطه');
    clear(); await biz(OWNER, FRIEND, 'سلف اف'); noHandlerError(); await biz(FRIEND, FRIEND, 'سلام یار'); assert.equal(bizSent().filter(c => c.method === 'sendMessage').length, 0, 'سلف خاموش');
    await biz(OWNER, FRIEND, 'سلف آن'); 
  }
  // کاربر بدون دسترسی حتی با اتصال هم سرویس نمی‌گیرد؛ بعد از دسترسی می‌گیرد
  await connect(FRIEND, 'conn-2'); await click(T, FRIEND, 's:add'); clear(); await click(T, FRIEND, 's:grant'); assert.ok(!sent(T, /آیدی عددی/, FRIEND));
  await click(T, OWNER, 's:grant'); clear(); await text(T, OWNER, `${FRIEND} 30`); noHandlerError(); assert.ok(sent(T, /فعال شد/, FRIEND));
  { // پلن‌ها: ثبت پلن با دسترسی، نمایش، سقف
    await click(T, OWNER, 's:grant'); clear(); await text(T, OWNER, `${FRIEND} 30 vip`); noHandlerError();
    clear(); await click(T, OWNER, 's:olu:0'); assert.ok(sent(T, /VIP/, OWNER), 'پلن در فهرست مالک');
    await click(T, OWNER, 's:grant'); clear(); await text(T, OWNER, `${FRIEND} 30 bogus extra more`); assert.ok(sent(T, /قالب/, OWNER));
    await click(T, OWNER, 's:grant'); await text(T, OWNER, `${FRIEND} 30`); noHandlerError();
  }
  { // پایش اشتراک: گزارش، CSV، تمدید گروهی، سوییچ هشدار؛ غیرمالک ممنوع
    clear(); await click(T, FRIEND, 's:rep'); assert.ok(!sent(T, /گزارش سلف‌ساز/, FRIEND));
    clear(); await click(T, OWNER, 's:rep'); noHandlerError(); assert.ok(sent(T, /گزارش سلف‌ساز/, OWNER));
    clear(); await click(T, OWNER, 's:csv'); assert.ok(sent(T, new RegExp(`${FRIEND},`), OWNER), 'CSV');
    clear(); await click(T, OWNER, 's:extall'); await text(T, OWNER, 'abc'); assert.ok(sent(T, /عدد صحیح/, OWNER));
    clear(); await text(T, OWNER, '10'); noHandlerError(); assert.ok(sent(T, /تمدید شد/, OWNER));
    await click(T, OWNER, 's:xf:x_expiry'); noHandlerError();
    clear(); await click(T, FRIEND, 's:bc'); assert.ok(!sent(T, /فوروارد/, FRIEND));
    await click(T, OWNER, 's:bc'); assert.ok(sent(T, /فوروارد کن/, OWNER)); clear(); await text(T, OWNER, 'آگهی'); noHandlerError(); assert.ok(sent(T, /ارسال شروع شد/, OWNER));
  }
  await click(T, FRIEND, 's:add'); await text(T, FRIEND, 'قیمت'); await text(T, FRIEND, '۱۰ تومن');
  clear(); await biz(OWNER, OWNER, 'قیمت', 'conn-2'); assert.deepEqual(bizSent().map(c => [c.p.business_connection_id, c.p.text]), [['conn-2', '۱۰ تومن']], 'تنظیمات هر کاربر جدا');
  clear(); await biz(OWNER, FRIEND, 'پنل'); noHandlerError(); assert.ok(bizSent().some(c => c.method === 'sendMessage' && c.p.chat_id === FRIEND && /پنل/.test(c.p.text) && c.p.reply_markup), 'دستور «پنل» در همان چت Business');
  // ساعت کنار نام + آلارم دقیقه‌ای
  const names = () => calls.filter(c => c.token === T && c.method === 'setBusinessAccountName').map(c => c.p);
  clear(); await click(T, OWNER, 's:clock'); noHandlerError();
  assert.equal(names()[0].first_name, 'Ali'); assert.match(names()[0].last_name, /^\| \d\d:\d\d$/);
  for (let i = 0; i < 150 && names().length < 2; i++) await new Promise(x => setTimeout(x, 500));
  assert.ok(names().length >= 2 && names()[1].last_name !== names()[0].last_name, 'آلارم ساعت را به‌روز کرد');
  clear(); assert.ok((await mini(OWNER, 'POST', `/api/mini/bots/${selfId}/action`, { action: 'stop' })).ok);
  assert.deepEqual(names().map(n => n.last_name), [''], 'خاموش کردن ربات نام را برمی‌گرداند');
  assert.ok((await mini(OWNER, 'POST', `/api/mini/bots/${selfId}/action`, { action: 'delete' })).ok);
  assert.ok(!/tick failed|cleanup failed/.test(log));
  ok('سلف‌ساز: اتصال اکانت، پاسخ خودکار، منشی، استایل، دسترسی، ساعت و بازگرداندن نام');
}
// پنج نوع تازه: بازی، مدیا، ری‌اکشن، فروشگاه، ساقی‌پول
{
  const build = async (kind, n) => { const T = tok(n); const x = await mini(OWNER, 'POST', '/api/mini/build/create', { kind, token: T, api_id: '12345678', api_hash: 'a'.repeat(32) }); assert.ok(x.ok, kind + ': ' + x.error); clear(); await text(T, OWNER, '/start'); noHandlerError(); assert.ok(sent(T, /./, OWNER), kind + ' /start'); return T; };
  const G = -100500;
  const say = (T, from, t, extra = {}) => to(T, { message: { message_id: ++mid, date: 1, from: user(from), chat: { id: G, type: 'supergroup', title: 'گروه' }, text: t, ...extra } });
  const out = (T, method = 'sendMessage') => calls.filter(c => c.token === T && c.method === method).map(c => c.p);
  const all = T => JSON.stringify(calls.filter(c => c.token === T).map(c => c.p));
  const reply = id => ({ reply_to_message: { message_id: 1, from: user(id) } });
  const alerts = T => out(T, 'answerCallbackQuery').map(p => p.text || '').join('|');

  // بازی
  let T = await build('gamebot', 32);
  clear(); await say(T, CREATOR, 'روزانه'); assert.match(all(T), /20 کریستال/); clear(); await say(T, CREATOR, 'روزانه'); assert.match(all(T), /امروز/);
  clear(); await say(T, CREATOR, 'شیرخط ۱۰'); assert.match(all(T), /بردی|باختی/);
  clear(); await say(T, CREATOR, 'دوئل 10', reply(FRIEND)); noHandlerError();
  const duel = out(T)[0].reply_markup.inline_keyboard[0][0].callback_data;
  const inGroup = (T2, id, data) => to(T2, { callback_query: { id: 'q' + (++mid), from: user(id), data, message: { message_id: 7, chat: { id: G, type: 'supergroup' } } } });
  clear(); await inGroup(T, 333, duel); assert.match(alerts(T), /برای تو نیست/); await inGroup(T, FRIEND, duel); noHandlerError(); assert.match(all(T), /برنده/);
  clear(); await inGroup(T, FRIEND, duel); assert.match(alerts(T), /تمام شده/);
  clear(); await say(T, FRIEND, 'هدیه 20 2'); assert.equal(out(T).length, 0, 'هدیه فقط ادمین');
  await say(T, OWNER, 'هدیه 20 1'); const gift = out(T)[0].reply_markup.inline_keyboard[0][0].callback_data;
  clear(); await inGroup(T, CREATOR, gift); await inGroup(T, CREATOR, gift); await inGroup(T, FRIEND, gift); assert.match(alerts(T), /\+20.*تمام شد|\+20.*قبلاً.*تمام شد/);
  clear(); await say(T, CREATOR, 'مسابقه'); const q = /(\d+) \+ (\d+) × (\d+)/.exec(out(T)[0].text);
  clear(); await say(T, FRIEND, String(+q[1] + q[2] * q[3])); noHandlerError(); assert.match(all(T), /اولین پاسخ درست/);
  ok('ربات بازی: روزانه، شیرخط، دوئل، هدیه، مسابقه');

  // مدیا
  T = await build('mediabot', 33);
  const doc = from => to(T, { message: { message_id: ++mid, date: 1, from: user(from), chat: { id: from, type: 'private' }, caption: 'فیلم نمونه | درام | ۱۴۰۴', document: { file_id: 'F1', file_unique_id: 'U1', file_name: 'a.mkv' } } });
  clear(); await doc(FRIEND); assert.ok(!sent(T, /ثبت شد/, FRIEND), 'فقط مالک اضافه می‌کند');
  await click(T, FRIEND, 'notify'); clear(); await doc(OWNER); noHandlerError(); assert.ok(sent(T, /ثبت شد/, OWNER) && sent(T, /تازه/, FRIEND));
  clear(); await text(T, FRIEND, 'نمونه'); noHandlerError(); assert.match(all(T), /v:1/);
  clear(); await click(T, FRIEND, 'v:1'); await click(T, FRIEND, 'f:1'); await click(T, FRIEND, 'g:1'); await click(T, FRIEND, 'l:fav:0'); await click(T, FRIEND, 'genres'); await click(T, FRIEND, 'gn:0'); noHandlerError();
  assert.deepEqual(out(T, 'sendDocument').map(p => [p.chat_id, p.document]), [[FRIEND, 'F1']]);
  clear(); await click(T, FRIEND, 'del:1'); await click(T, FRIEND, 'v:1'); assert.match(all(T), /فیلم نمونه/); await click(T, OWNER, 'del:1'); clear(); await click(T, FRIEND, 'v:1'); assert.match(all(T), /حذف شده/);
  ok('جستجوی مدیا: افزودن، اعلان، جستجو، دریافت، علاقه‌مندی، ژانر، حذف');

  // ری‌اکشن
  T = await build('reactionbot', 34);
  assert.ok(['channel_post', 'my_chat_member'].every(u => hooks.get(T).allowed_updates.includes(u)));
  const CH = -100900, join = (by, status) => to(T, { my_chat_member: { chat: { id: CH, type: 'channel', title: 'کانال' }, from: user(by), date: 1, new_chat_member: { status, user: user(1) } } });
  const channelPost = extra => to(T, { channel_post: { message_id: ++mid, date: 1, chat: { id: CH, type: 'channel' }, text: 'پست', ...extra } });
  clear(); await join(FRIEND, 'administrator'); assert.equal(out(T, 'leaveChat').length, 1, 'غیرمجاز: خروج');
  await join(OWNER, 'administrator'); clear(); await channelPost(); noHandlerError();
  assert.deepEqual(out(T, 'setMessageReaction').map(p => [p.chat_id, p.reaction]), [[CH, [{ type: 'emoji', emoji: '👍' }]]]);
  clear(); await channelPost({ media_group_id: 'g1' }); await channelPost({ media_group_id: 'g1' }); assert.equal(out(T, 'setMessageReaction').length, 1);
  await click(T, OWNER, `e:${CH}:1`); await click(T, OWNER, `e:${CH}:0`); clear(); await channelPost(); assert.equal(out(T, 'setMessageReaction')[0].reaction[0].emoji, '❤');
  await click(T, FRIEND, `t:${CH}:off`); await click(T, OWNER, `t:${CH}:off`); clear(); await channelPost(); noHandlerError(); assert.equal(out(T, 'setMessageReaction').length, 0);
  ok('ری‌اکشن: ثبت کانال، دسترسی، یک واکنش برای هر پست/آلبوم، انتخاب ایموجی، خاموشی');

  // فروشگاه‌ساز
  T = await build('storebuilder', 35);
  assert.ok(hooks.get(T).allowed_updates.includes('pre_checkout_query'));
  const SELL = FRIEND, BUY = CREATOR;
  await text(T, SELL, '/start'); await click(T, SELL, 'newstore'); await text(T, SELL, 'میلاد شاپ');
  await click(T, SELL, 'add:1'); await text(T, SELL, 'کد هدیه'); await text(T, SELL, '۱۰۰'); await click(T, SELL, 'stock:1'); await text(T, SELL, 'CODE-AAA\nCODE-BBB'); noHandlerError();
  await text(T, BUY, '/start'); clear(); await click(T, BUY, 'buy:1'); assert.match(alerts(T), /اعتبار کافی نیست/);
  await click(T, BUY, 'top'); clear(); await text(T, BUY, '150'); const inv = out(T, 'sendInvoice')[0]; assert.deepEqual([inv.currency, inv.prices[0].amount], ['XTR', 150]);
  await to(T, { pre_checkout_query: { id: 'pc', from: user(BUY), currency: 'XTR', total_amount: 150, invoice_payload: inv.payload } });
  assert.equal(out(T, 'answerPreCheckoutQuery')[0].ok, true);
  const pay = () => to(T, { message: { message_id: ++mid, date: 1, from: user(BUY), chat: { id: BUY, type: 'private' }, successful_payment: { currency: 'XTR', total_amount: 150, invoice_payload: inv.payload, telegram_payment_charge_id: 'C-1' } } });
  await pay(); await pay(); clear(); await click(T, BUY, 'home'); assert.match(all(T), /اعتبار خرید: 150 /, 'پرداخت تکراری دوبار حساب نشد');
  clear(); await click(T, BUY, 'buy:1'); noHandlerError(); assert.ok(sent(T, /CODE-AAA/, BUY) && !sent(T, /CODE-/, SELL));
  clear(); await click(T, SELL, 'ok:1'); assert.match(alerts(T), /دسترسی/);
  await click(T, BUY, 'ok:1'); await click(T, BUY, 'ok:1'); clear(); await click(T, SELL, 'mine'); assert.match(all(T), /درآمد قابل برداشت: 95 /);
  await click(T, SELL, 'wd'); await text(T, SELL, 'UQ-wallet'); clear(); await click(T, OWNER, 'wno:1'); await click(T, OWNER, 'wok:1'); await click(T, SELL, 'mine'); assert.match(all(T), /درآمد قابل برداشت: 95 /, 'رد برداشت = برگشت، فقط یک‌بار');
  clear(); await click(T, BUY, 'home'); assert.match(all(T), /اعتبار خرید: 50 /);
  noHandlerError();
  ok('فروشگاه‌ساز: فروشگاه، محصول، شارژ Stars، تحویل خودکار، امانت، برداشت');

  // ساقی‌پول
  T = await build('saghipool', 36);
  clear(); await say(T, CREATOR, 'ساقی'); const panelKb = out(T)[0].reply_markup.inline_keyboard;
  clear(); await inGroup(T, FRIEND, panelKb[0][0].callback_data); assert.match(alerts(T), /مال تو نیست/);
  clear(); await inGroup(T, CREATOR, `q:${CREATOR}:up_power`); assert.match(alerts(T), /لازم داری/);
  await say(T, CREATOR, 'روزانه'); clear(); await say(T, CREATOR, 'پول'); assert.match(all(T), /کیف پول: (40|70)/);
  await say(T, CREATOR, 'انتقال ۱۵', reply(FRIEND)); await say(T, CREATOR, 'واریز 10'); await say(T, CREATOR, 'برداشت 999');
  clear(); await say(T, CREATOR, 'پول'); await say(T, FRIEND, 'پول'); noHandlerError(); assert.match(all(T), /کیف پول: (15|45).*بانک: 10.*کیف پول: 35/);
  await say(T, OWNER, 'هدیه‌مالک 100', reply(CREATOR)); clear(); await inGroup(T, CREATOR, `q:${CREATOR}:up_power`); noHandlerError(); assert.match(alerts(T), /ارتقا شروع شد/);
  await say(T, CREATOR, 'اسم ساقی ممد'); clear(); await say(T, CREATOR, 'برترین'); await say(T, CREATOR, 'ساقی'); await say(T, CREATOR, 'غذا'); noHandlerError(); assert.match(all(T), /ممد/);
  ok('ساقی‌پول (هسته): پنل، ارتقا، روزانه، انتقال، بانک، برترین‌ها');
}
// ورود اختیاری اکانت: سلف (ساعت نام/بیو) و شکارچی گیفت
{
  const build = async (kind, n) => { const T = tok(n); const x = await mini(OWNER, 'POST', '/api/mini/build/create', { kind, token: T, ...(['selfbot', 'gifthunter'].includes(kind) ? { api_id: '12345678', api_hash: 'a'.repeat(32) } : {}) }); assert.ok(x.ok, kind + ': ' + x.error); return { T, id: x.result.bot_id }; };
  const act = (id, action) => mini(OWNER, 'POST', `/api/mini/bots/${id}/action`, { action });
  const ops = () => mtCalls.map(c => c.op);
  const login = async T => {
    await click(T, OWNER, 'ac:start'); await text(T, OWNER, '+98 912 000 0000');
    clear(); await text(T, OWNER, '9-9-9-9-9'); assert.ok(sent(T, /کد اشتباه/, OWNER));
    clear(); await text(T, OWNER, '1-2-3-4-5'); assert.ok(sent(T, /رمز دومرحله‌ای/, OWNER));
    await text(T, OWNER, 'wrong'); clear(); await text(T, OWNER, 'p@ss'); noHandlerError();
    assert.ok(sent(T, /اکانت وصل شد/, OWNER)); assert.ok(calls.some(c => c.method === 'deleteMessage'), 'پیام رمز پاک شد');
    assert.ok(!calls.some(c => JSON.stringify(c.p).includes('SESSION-SECRET')));
  };
  const self = await build('selfbot', 37);
  await text(self.T, OWNER, '/start'); clear(); await click(self.T, FRIEND, 's:acc'); await click(self.T, FRIEND, 'ac:start'); await text(self.T, FRIEND, '12345678');
  assert.equal(mtCalls.length, 0, 'غیرمالک نمی‌تواند وارد شود'); assert.ok(!sent(self.T, /API ID<\/b> را بفرست/, FRIEND));
  await login(self.T);
  { // پشتیبان‌گیری نباید اطلاعات اکانت را بیرون بدهد
    const auth = { authorization: 'Bearer ' + createHash('sha256').update(MOTHER + ':host2').digest('hex') };
    const H = (op, b) => post('/host/' + op, { id: String(idOf(self.T)), ...b }, auth).then(x => x.json());
    const listed = await H('tables', {}); assert.ok(listed.ok, JSON.stringify(listed));
    const tables = listed.result.map(t => t.name);
    assert.ok(tables.includes('acfx') && !tables.includes('account'), tables.join(','));
    assert.equal((await H('rows', { table: 'account', offset: 0, limit: 10 })).ok, false);
  }
  assert.deepEqual(mtCalls.at(-1).args.password, 'p@ss'); assert.equal(mtCalls.find(c => c.op === 'sendCode').args.phone, '+989120000000');
  mtCalls.splice(0); await click(self.T, OWNER, 's:fx:name_on'); await click(self.T, OWNER, 's:fx:bio_on'); noHandlerError();
  assert.match(account.last, /^R \| \d\d:\d\d$/); assert.match(account.about, /^بیو \| \d\d:\d\d$/);
  assert.ok((await act(self.id, 'stop')).ok); assert.deepEqual([account.last, account.about], ['R', 'بیو'], 'خاموشی: نام و بیو برگشت'); assert.ok(!ops().includes('logout'));
  assert.ok((await act(self.id, 'delete')).ok); assert.ok(ops().includes('logout'), 'حذف ربات: خروج از اکانت');
  ok('ورود اکانت در سلف‌ساز: کد، رمز دوم، فقط مالک، ساعت نام و بیو، خروج');

  const gift = await build('gifthunter', 38), G = gift.T, posts = () => calls.filter(c => c.token === G && c.method === 'sendMessage' && c.p.chat_id === '@mygifts');
  await text(G, OWNER, '/start'); clear(); await text(G, FRIEND, '/start'); assert.ok(sent(G, /شخصی است/, FRIEND));
  clear(); await click(G, OWNER, 'g:on'); assert.ok(sent(G, /./) === false);
  { // ورود از مینی‌اپ مادر: فقط مالک، کد غلط، رمز دومرحله‌ای، بدون ذخیرهٔ کد/رمز
    const acc = body => mini(OWNER, 'POST', `/api/mini/bots/${gift.id}/account`, body);
    let x = await mini(FRIEND, 'POST', `/api/mini/bots/${gift.id}/account`, { step: 'send', phone: '+989120000000' }); assert.equal(x.ok, false);
    x = await acc({ step: 'send', phone: '12' }); assert.equal(x.ok, false);
    x = await acc({ step: 'send', phone: '+98 912 000 0000' }); assert.ok(x.ok, x.error); assert.ok(x.result.hash);
    x = await acc({ step: 'code', hash: x.result.hash, code: '9-9-9-9-9' }); assert.equal(x.ok, false); assert.match(x.error, /کد اشتباه/);
    x = await acc({ step: 'code', hash: 'h', code: '1-2-3-4-5' }); assert.ok(x.ok && x.result.need_password);
    x = await acc({ step: 'password', password: 'wrong' }); assert.equal(x.ok, false);
    x = await acc({ step: 'password', password: 'p@ss' }); assert.ok(x.ok && x.result.done, x.error);
    x = await mini(OWNER, 'GET', `/api/mini/bots/${gift.id}`); assert.equal(x.result.acct.ready, true);
    assert.ok(!JSON.stringify(x.result).includes('a'.repeat(32)), 'hash در پاسخ نیست');
    // اکانت اسکنر اضافه (فقط شکارچی)
    x = await mini(FRIEND, "POST", `/api/mini/bots/${gift.id}/account`, { step: "xadd" }); assert.equal(x.ok, false);
    x = await acc({ step: 'xadd' }); assert.ok(x.ok, x.error); const sl = x.result.slot; assert.ok(sl > 0);
    x = await acc({ step: 'send', slot: sl, phone: '+98 912 111 2222' }); assert.ok(x.ok, x.error);
    x = await acc({ step: 'code', slot: sl, hash: x.result.hash, code: '1-2-3-4-5' }); assert.ok(x.ok && x.result.need_password);
    x = await acc({ step: 'password', slot: sl, password: 'p@ss' }); assert.ok(x.ok && x.result.done, x.error);
    x = await mini(OWNER, 'GET', `/api/mini/bots/${gift.id}`); assert.equal(x.result.acct.extra.length, 1); assert.equal(x.result.acct.extra[0].ready, true);
    assert.ok(!/1112222/.test(JSON.stringify(x.result)), 'شماره ماسک است');
    x = await acc({ step: 'logout', slot: sl }); assert.ok(x.ok);
    x = await mini(OWNER, 'GET', `/api/mini/bots/${gift.id}`); assert.equal(x.result.acct.extra.length, 0);
  }
  await click(G, OWNER, 'g:channel'); await text(G, OWNER, 'https://t.me/mygifts'); await click(G, OWNER, 'g:max'); await text(G, OWNER, '۵۰۰'); noHandlerError();
  clear(); await click(G, OWNER, 'g:scan'); await click(G, OWNER, 'g:scan'); noHandlerError();
  assert.equal(posts().length, 2, 'آگهی تکراری دوباره پست نمی‌شود'); assert.match(posts()[0].p.text, /t\.me\/nft\/Cap-7/);
  assert.equal(mtCalls.at(-1).args.max, 500);
  mtCalls.splice(0); await click(G, OWNER, 'ac:logout'); noHandlerError(); assert.deepEqual(ops(), ['logout']);
  clear(); await click(G, OWNER, 'g:scan'); assert.deepEqual(ops(), ['logout']);
  assert.ok((await act(gift.id, 'delete')).ok);
  assert.ok(!/purge failed|tick failed|cleanup failed/.test(log));
  ok('شکارچی گیفت: ورود، تنظیم، اسکن و پست، بدون تکرار، خروج');
}
// ساخت پولی + تمدید (مثل نسخهٔ پایتون)
r = await mini(OWNER, 'POST', '/api/mini/admin/pricing', { plans: [{ kind: 'anonbot', tier: 'normal', rows: [{ days: 30, ton: '', stars: '40' }] }] }); assert.ok(r.ok, r.error);
const PAYER = 333;
r = await mini(PAYER, 'GET', '/api/mini/build/kinds'); assert.ok(r.ok, r.error);
assert.equal(r.result.kinds.length, 14);
assert.equal(r.result.kinds.find(k => k.id === 'anonbot').auto, false);
assert.deepEqual(['ready', 'needs_api', 'needs_login'].map(x => r.result.kinds.find(k => k.id === 'gifthunter')[x]), [true, true, false]);
assert.deepEqual([r.result.kinds.find(k => k.id === 'selfbot').ready, r.result.kinds.find(k => k.id === 'selfbot').needs_api], [true, true]);
assert.equal((await mini(PAYER, 'POST', '/api/mini/build/managed', { kind: 'anonbot' })).ok, false);
const buy = { kind: 'anonbot', token: tok(21), days: 30, cur: 'stars' };
r = await mini(PAYER, 'POST', '/api/mini/build/create', buy); assert.equal(r.ok, false); assert.match(r.error, /موجودی کافی نیست/);
assert.ok(!hooks.has(tok(21)));
await to(MOTHER, { message: { message_id: ++mid, date: 1, from: user(PAYER), chat: { id: PAYER, type: 'private' }, successful_payment: { currency: 'XTR', total_amount: 100, invoice_payload: `dep:${PAYER}:100`, telegram_payment_charge_id: 'CH-e2e' } } }); noHandlerError();
r = await mini(PAYER, 'POST', '/api/mini/build/create', buy); assert.ok(r.ok, r.error); assert.equal(r.result.wallet.stars, 60);
const paid = r.result.bot_id;
r = await mini(PAYER, 'GET', `/api/mini/bots/${paid}`); assert.equal(r.result.left, '30 روز'); assert.equal(r.result.plans[0].stars, 40);
r = await mini(PAYER, 'POST', `/api/mini/bots/${paid}/renew`, { days: 30, cur: 'stars' }); assert.ok(r.ok, r.error);
assert.equal((await mini(PAYER, 'GET', `/api/mini/bots/${paid}`)).result.left, '60 روز');
r = await mini(PAYER, 'POST', `/api/mini/bots/${paid}/renew`, { days: 30, cur: 'stars' }); assert.equal(r.ok, false);
clear(); await text(tok(21), PAYER, '/start'); noHandlerError(); assert.ok(sent(tok(21), /./, PAYER));
ok('ساخت پولی از کیف پول و تمدید اشتراک');
// ساخت پولی داخل چت مادر
await to(MOTHER, { message: { message_id: ++mid, date: 1, from: user(PAYER), chat: { id: PAYER, type: 'private' }, successful_payment: { currency: 'XTR', total_amount: 100, invoice_payload: `dep:${PAYER}:100`, telegram_payment_charge_id: 'CH-e2e-chat' } } });
clear(); await click(MOTHER, PAYER, 'nb:tok:anonbot'); noHandlerError(); assert.ok(sent(MOTHER, /bp:go:tok:anonbot:30:stars/, PAYER), 'صفحهٔ پرداخت');
clear(); await click(MOTHER, PAYER, 'bp:go:tok:anonbot:30:stars'); await text(MOTHER, PAYER, tok(22)); noHandlerError();
assert.ok(sent(MOTHER, /ربات ساخته و روشن شد/, PAYER) && hooks.has(tok(22)));
assert.equal((await mini(PAYER, 'GET', '/api/mini/build/kinds')).result.wallet.stars, 80, 'یک بار ۴۰ استارز کم شد');
ok('ساخت پولی داخل چت ربات مادر');
// جوین اجباری همگانی: روی ممبرگیر اعمال و با خاموش‌شدن برداشته می‌شود
{
  const hostKey = createHash('sha256').update(MOTHER + ':host2').digest('hex');
  const setGj = on => post('/host/gj', { cfg: { on, ch: [{ chat_id: -100777, title: 'کانال همگانی', url: 'https://t.me/gj_chan' }] } }, { authorization: 'Bearer ' + hostKey });
  assert.equal((await post('/host/gj', { cfg: {} }, { authorization: 'Bearer x' })).status, 403);
  const T = tok(40), BID = String(idOf(T)), U = 555;
  const pr = await (await post('/host/provision', { id: BID, cfg: { token: T, kind: 'member13', dir: 'member', ownerId: CREATOR, username: 'child40_bot', expiresAt: 0 } }, { authorization: 'Bearer ' + hostKey })).json(); assert.ok(pr.ok, pr.error);
  assert.equal((await setGj(true)).status, 200);
  clear(); await text(T, U, '/start'); noHandlerError();
  assert.ok(sent(T, /gj_chan/, U), 'دکمهٔ عضویت'); assert.ok(calls.some(c => c.token === MOTHER && c.method === 'getChatMember' && c.p.chat_id === -100777), 'بررسی با ربات مادر');
  clear(); await text(T, CREATOR, '/start'); assert.ok(!sent(T, /gj_chan/, CREATOR), 'مدیر ربات معاف است');
  clear(); await click(MOTHER, OWNER, 'gj:menu'); await click(MOTHER, OWNER, 'gj:add'); await text(MOTHER, OWNER, '@gj_two'); noHandlerError();
  assert.ok(sent(MOTHER, /کانال دوم/, OWNER), 'پنل مالک کانال را نشان می‌دهد');
  const T2 = tok(41); // ربات دوم: حافظهٔ ۳۰ ثانیه‌ای ربات اول را دور می‌زند
  await post('/host/provision', { id: String(idOf(T2)), cfg: { token: T2, kind: 'member13', dir: 'member', ownerId: CREATOR, username: 'child41_bot', expiresAt: 0 } }, { authorization: 'Bearer ' + hostKey });
  clear(); await text(T2, 556, '/start'); assert.ok(sent(T2, /t\.me\/gj_two/, 556), 'کانالِ پنل به ربات فرزند رسید');
  await click(MOTHER, OWNER, 'gj:toggle'); noHandlerError();
  ok('جوین اجباری همگانی روی ممبرگیر و پنل مالک');
  // ممبر گسترده: ثبت کانال اصلی، توزیع در ممبرگیر رایگان و شمارش ورود
  clear(); await click(MOTHER, OWNER, 'wd:own'); await click(MOTHER, OWNER, 'wd:o:main'); await text(MOTHER, OWNER, '@wd_main'); await click(MOTHER, OWNER, 'wd:o:tog'); noHandlerError();
  const T3 = tok(42), B3 = String(idOf(T3));
  await post('/host/provision', { id: B3, cfg: { token: T3, kind: 'member13', dir: 'member', ownerId: CREATOR, username: 'child42_bot', expiresAt: 0, tier: 'normal' } }, { authorization: 'Bearer ' + hostKey });
  clear(); await text(T3, 600, '/start'); noHandlerError();
  const made = calls.find(c => c.method === 'createChatInviteLink'); assert.ok(made && made.token === MOTHER && new RegExp(`^w\\d+_${B3}_0$`).test(made.p.name), 'لینک مخصوص ربات');
  assert.ok(sent(T3, /\+w/, 600), 'کاربر ربات رایگان لینک گسترده می‌بیند');
  clear(); await text(T2, 601, '/start'); assert.ok(!sent(T2, /\+w/, 601), 'ربات بدون سطح رایگان تبلیغ نمی‌گیرد');
  clear(); await click(MOTHER, CREATOR, 'wd:link'); noHandlerError();
  const mine = calls.find(c => c.method === 'createChatInviteLink').p.name;
  await to(MOTHER, { chat_member: { chat: { id: -100999, type: 'channel' }, from: user(602), date: 1, old_chat_member: { status: 'left', user: user(602) }, new_chat_member: { status: 'member', user: user(602) }, invite_link: { invite_link: 'x', name: mine, creator: { id: idOf(MOTHER) } } } }); noHandlerError();
  const wd = await mini(CREATOR, 'GET', '/api/mini/wide'); assert.ok(wd.ok, wd.error); assert.equal(wd.result.stats.total, 1);
  await click(MOTHER, OWNER, 'wd:o:tog'); noHandlerError();
  ok('ممبر گسترده: توزیع در ممبرگیر رایگان و شمارش ورود');
}

{ // کنترل شبکهٔ مأموریت‌ها: initData امضاشده لازم است؛ دو اکانت با یک شبکه فقط یک جایزه
  const hostKey = createHash('sha256').update(MOTHER + ':host2').digest('hex');
  const signed = id => { const p = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify({ id, first_name: 'T' }) });
    const check = [...p.entries()].map(([k, v]) => `${k}=${v}`).sort().join('\n');
    const sec = createHmac('sha256', 'WebAppData').update(MOTHER).digest();
    p.set('hash', createHmac('sha256', sec).update(check).digest('hex')); return p.toString(); };
  const hp = (op, b) => post('/host/' + op, b, { authorization: 'Bearer ' + hostKey }).then(r => r.json());
  assert.equal((await post('/ipcheck', { initData: 'hash=bad&user={}' })).status, 403, 'initData نامعتبر رد می‌شود');
  assert.equal((await fetch(base + '/ipcheck', { method: 'OPTIONS' })).status, 204);
  assert.equal((await hp('ipclaim', { task: '9', uid: 801 })).result.unknown, true, 'بدون ثبت شبکه تأیید نمی‌شود');
  assert.equal((await post('/ipcheck', { initData: signed(801) })).status, 200);
  assert.equal((await post('/ipcheck', { initData: signed(802) })).status, 200);
  const tkt = (uid, exp) => `${uid}.${exp}.` + createHmac('sha256', hostKey).update(`ip:${uid}:${exp}`).digest('hex');
  const nowS = Math.floor(Date.now() / 1000);
  assert.equal((await post('/ipcheck', { ticket: tkt(803, nowS + 300) })).status, 200, 'بلیت معتبر مادر پذیرفته می‌شود');
  assert.equal((await post('/ipcheck', { ticket: tkt(803, nowS - 5) })).status, 403, 'بلیت منقضی رد می‌شود');
  assert.equal((await post('/ipcheck', { ticket: tkt(803, nowS + 300).replace(/.$/, c => (c === '0' ? '1' : '0')) })).status, 403, 'امضای خراب رد می‌شود');
  assert.equal((await hp('ipclaim', { task: '9', uid: 801 })).result.ok, true);
  assert.equal((await hp('ipclaim', { task: '9', uid: 801 })).result.ok, true, 'تکرار برای همان کاربر مشکلی ندارد');
  assert.equal((await hp('ipclaim', { task: '9', uid: 802 })).result.dup, true, 'اکانت دوم با همان شبکه رد می‌شود');
  assert.equal((await hp('ipclaim', { task: '10', uid: 802 })).result.ok, true, 'مأموریت دیگر مستقل است');
  await hp('iprelease', { task: '9', uid: 801 });
  assert.equal((await hp('ipclaim', { task: '9', uid: 802 })).result.ok, true, 'بعد از آزادسازی آزاد است');
  assert.equal((await post('/host/ipclaim', { task: '9', uid: 1 }, { authorization: 'Bearer x' })).status, 403);
  ok('کنترل شبکهٔ مأموریت‌ها (ipcheck/ipclaim)');
}

for (const p of ['/api/mini/wallet', '/api/mini/income', '/api/mini/fun/state', '/api/mini/pvp/lobby']) { r = await mini(PAYER, 'GET', p); assert.ok(r.ok, p + ': ' + r.error); }
for (const p of ['/api/mini/admin/fun', '/api/mini/admin/pvp', '/api/mini/admin/pvp/ai', '/api/mini/admin/report', '/api/mini/admin/pricing', '/api/mini/admin/coupons', '/api/mini/admin']) { r = await mini(OWNER, 'GET', p); assert.ok(r.ok, p + ': ' + r.error); }
noHandlerError();
ok('کیف پول، درآمد، بازی‌ها و پنل مالک روی میزبان');

const html = await (await fetch(base + '/')).text(); assert.match(html, /__SAGHI_HTTP=1/);
assert.equal((await (await fetch(base + '/tonconnect-manifest.json')).json()).url, base);
ok('مینی‌اپ استاتیک');

// ── ربات‌های Telegram Serverless ──
{
  const { createHash } = await import('node:crypto');
  const key = createHash('sha256').update(MOTHER + ':host2').digest('hex');
  const tg = async (op, a = {}) => (await post('/host/tg', { op, a }, { authorization: 'Bearer ' + key })).json();
  assert.equal((await post('/host/tg', { op: 'list' })).status, 403);
  const list = await tg('list'); assert.equal(list.result.kinds.length, 11);
  const token = 'app123456:' + 's'.repeat(30);
  assert.match((await tg('install', { token: 'bad', kind: 'anon' })).error, /app123456/);
  assert.match((await tg('install', { token: 'app999999:' + 's'.repeat(30), kind: 'anon' })).error, /از قبل کد دارد/);
  const r = await tg('install', { token, kind: 'anon' });
  assert.equal(r.ok, true, r.error);
  assert.deepEqual(r.result.bots.map(b => [b.id, b.username, b.ready]), [['app123456', 'tg_child_bot', true]]);
  assert.ok(!JSON.stringify(r).includes('s'.repeat(30)));
  const dep = tgc.calls.find(c => c.path === '/deploy' && c.app === 'app123456').j;
  assert.ok(dep.manifest.includes('lib/main') && dep.manifest.includes('endpoints/app') && dep.schedules.tick && dep.static.hash === 'B1');
  assert.ok(tgc.calls.some(c => c.path.startsWith('/static/blob/')) && tgc.calls.some(c => c.path === '/webhook/sync'));
  assert.ok(tgc.calls.some(c => c.path === '/migrate' && c.j.apply?.[0] === 'create_table:users'));
  assert.deepEqual([r.result.bots[0].on, r.result.bots[0].users, r.result.bots[0].outdated], [true, 1, false]);
  assert.equal((await tg('live')).result.bots[0].users, 7);
  assert.equal((await tg('power', { id: 'app123456', on: false })).result.bots[0].on, false);
  assert.ok(tgc.calls.some(c => c.path === '/run' && c.j.args?.bot === false));
  assert.equal((await tg('app', { id: 'app123456', on: false })).result.bots[0].factory, false);
  assert.equal((await tg('update', { id: 'app123456' })).result.bots[0].factory, false);
  assert.equal((await tg('remove', { id: 'app123456' })).result.bots.length, 0);
  ok('Telegram Serverless: نصب با توکن، محافظت از کد موجود، مینی‌اپ، به‌روزرسانی و حذف');
}

if (process.env.SHOTS) {
  const { createRequire } = await import('node:module');
  const { chromium } = createRequire(import.meta.url)('playwright');
  const br = await chromium.launch(), page = await br.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.route(/telegram\.org|unpkg|toncenter/, r => r.fulfill({ body: '', contentType: 'application/javascript' }));
  await page.addInitScript(d => { window.__tglink = ''; window.Telegram = { WebApp: { initData: d, initDataUnsafe: {}, themeParams: {}, colorScheme: 'dark', version: '9.6', platform: 'web', ready() {}, expand() {}, close() {}, onEvent() {}, offEvent() {}, setHeaderColor() {}, setBackgroundColor() {}, setBottomBarColor() {}, BackButton: { show() {}, hide() {}, onClick() {} }, HapticFeedback: { impactOccurred() {}, notificationOccurred() {} }, showConfirm: (m, cb) => cb(true), openTelegramLink: u => { window.__tglink = u; } } }; }, initData(FRIEND));
  await page.goto(base + '/'); await page.waitForSelector('#nav button');
  const snap = async n => { await page.waitForTimeout(900); await page.screenshot({ path: `${process.env.SHOTS}/${n}.png` }); };
  await snap('1home');
  await page.click('#nav [data-v="build"]'); await page.waitForSelector('.kcard'); await snap('2build');
  await page.click('.kcard[data-v="member13"]'); await snap('3kind');
  await page.click('[data-a="managed"]'); await page.waitForTimeout(800); assert.match(await page.evaluate(() => window.__tglink), /t\.me\/newbot\/FactoryBot\//);
  await page.click('[data-a="wzStart"]'); await page.click('#wzNext'); await page.fill('#wz_token', tok(20)); await page.click('[data-a="wzCheck"]'); await page.waitForSelector('#wzTok .note'); await page.click('#wzNext'); await snap('4confirm');
  await page.click('[data-a="wzCreate"]'); await page.waitForSelector('[data-a="gotoBot"]'); await page.click('[data-a="gotoBot"]'); await page.waitForSelector('[data-a="bdel"]'); await snap('5detail');
  await page.click('[data-a="bact"][data-v="stop"]'); await page.waitForSelector('[data-a="bact"][data-v="start"]:not([disabled])');
  await page.click('[data-a="bdel"]'); await page.waitForTimeout(800);
  for (const t of ['earn', 'fun', 'market', 'home']) { const el = await page.$(`#nav [data-v="${t}"]`); if (el) { await el.click(); await snap('6' + t); } }
  assert.deepEqual(errs, []); await br.close(); ok('مرورگر: ساخت، مدیریت و حذف ربات از رابط مینی‌اپ');
}
console.log(`cloudflare e2e: ${pass} passed`);
process.exit(0);
