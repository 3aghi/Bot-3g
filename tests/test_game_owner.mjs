// پنل مالک ربات بازی: آمار، اقتصاد، جوین اجباری، بن، مدیران، پیام همگانی، پاک‌سازی
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const { openDb, setApi, calls } = await import('./mock-sdk.mjs');
const S = await import('../bots/game/tgcloud/schema.js');
const path = '/tmp/claude-0/-home-claude/8d25287e-fb4b-5db6-8b6d-1e75cd7d6eed/scratchpad/gameowner.db';
for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s);
openDb(path, Object.values(S).map(t => t.ddl()));
globalThis.__saghiOwnerId = () => 1;
const M = await import('../bots/game/tgcloud/lib/game_main.js');
const K = await import('../bots/game/tgcloud/lib/kit.js');
let member = { 5: 'member' };
setApi(async (m, p) => (m === 'getMe' ? { id: 99, username: 'g_bot' } : m === 'getChat' ? { id: -700, title: 'کانال', username: 'ch' } : m === 'getChatMember' ? { status: p.chat_id === -700 ? (p.user_id === 99 ? 'administrator' : (member[p.user_id] || 'left')) : 'member' } : { message_id: 1 }));
const pm = (uid, text) => ({ message_id: 1, from: { id: uid, first_name: 'U' + uid }, chat: { id: uid, type: 'private' }, text });
const cb = async (uid, data) => { calls.length = 0; await M.onCallback({ id: 'q', from: { id: uid, first_name: 'U' + uid }, data, message: { message_id: 1, chat: { id: uid, type: 'private' } } }); };
const edited = re => calls.some(c => c.m === 'editMessageText' && re.test(c.p.text));
const sent = re => calls.some(c => c.m === 'sendMessage' && re.test(c.p.text));
let pass = 0; const ok = n => { pass++; console.log('  ✓', n); };
await M.onMessage(pm(5, '/start')); await M.onMessage(pm(6, '/start'));
for (const d of ['o:home', 'o:st', 'o:eco', 'o:jn', 'o:bc', 'o:ban', 'o:adm', 'o:pg']) { await cb(1, d); const e = calls.find(c => c.m === 'editMessageText'); assert.ok(e, d); for (const b of (e.p.reply_markup?.inline_keyboard || []).flat()) assert.ok(b.url || b.callback_data, d + ' ' + b.text); }
await cb(5, 'o:st'); assert.ok(calls.some(c => c.m === 'answerCallbackQuery' && /مالک/.test(c.p.text || ''))); ok('صفحه‌ها و دسترسی');
await cb(1, 'o:ee:flipMax'); await M.onMessage(pm(1, '77')); assert.equal(await K.getS('e_flipMax'), '77'); await cb(1, 'o:eco'); assert.ok(edited(/۷۷/)); ok('اقتصاد');
// جوین اجباری: افزودن و چک
await cb(1, 'o:ja'); await M.onMessage(pm(1, '@ch')); assert.equal(JSON.parse(await K.getS('joins'))[0].chat, -700);
calls.length = 0; await M.onMessage(pm(6, '/start')); assert.ok(sent(/عضویت لازم است/)); member[6] = 'member'; await cb(6, 'm:chk'); assert.ok(edited(/بازی|من را به گروه/)); ok('جوین اجباری');
// بن
await cb(1, 'o:bn:u'); await M.onMessage(pm(1, '5')); calls.length = 0; await M.onMessage(pm(5, '/start')); assert.equal(calls.filter(c => c.m === 'sendMessage').length, 0); ok('بن');
// مدیر
await cb(1, 'o:ada'); await M.onMessage(pm(1, '8')); await cb(8, 'o:st'); assert.ok(edited(/آمار/)); await cb(8, 'o:ada'); assert.ok(!calls.some(c => c.m === 'editMessageText')); ok('مدیران');
// پیام همگانی
await K.putS('joins', ''); await M.onMessage(pm(6, 'x'));
await cb(1, 'o:bc1'); await M.onMessage(pm(1, 'سلام همه')); await cb(1, 'o:bcy'); calls.length = 0; for (let i = 0; i < 3 && await K.getS('bc_job', ''); i++) await M.tick();
assert.ok(sent(/سلام همه/)); assert.equal(await K.getS('bc_job', ''), ''); ok('پیام همگانی');
await cb(1, 'o:pg'); assert.ok(edited(/پاک‌سازی/)); ok('پاک‌سازی');
console.log('game owner: ' + pass + ' passed');
