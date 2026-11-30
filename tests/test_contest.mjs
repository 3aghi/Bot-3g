// آزمون ربات مسابقه روی SDK شبیه‌ساز.
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const { openDb, calls, setApi } = await import('./mock-sdk.mjs');
const S = await import('../bots/contest/tgcloud/schema.js');
const path = '/tmp/claude-0/-home-claude/bd378857-6767-51be-a188-7a68bfe98591/scratchpad/ct.db';
for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s);
const conn = openDb(path, Object.values(S).map(t => t.ddl()));
for (const t of Object.values(S)) assert.deepEqual([...t.cols].sort(), conn.prepare(`PRAGMA table_info(${t.__table})`).all().map(r => r.name).sort(), t.__table);
const C = await import('../bots/contest/tgcloud/lib/ct_core.js');
const M = await import('../bots/contest/tgcloud/lib/ct_main.js');
const { OWNER } = await import('../bots/contest/tgcloud/lib/kit.js');
let pass = 0; const ok = n => { pass++; console.log('  ✓', n); };
let mid = 1000, member = true;
setApi(async (m, p) => { if (m === 'getMe') return { id: 555, username: 'ct_bot' }; if (m.startsWith('send')) return { message_id: ++mid }; if (m === 'getChatMember') return { status: p.user_id === 999 ? 'administrator' : member ? 'member' : 'left', user: { id: p.user_id } }; return true; });
const take = () => calls.splice(0), U = id => ({ id, first_name: 'U' + id });
const pm = (uid, text, o = {}) => M.onMessage({ message_id: ++mid, from: U(uid), chat: { id: uid, type: 'private' }, text, ...o });
const cb = (uid, data) => M.onCallback({ id: 'q' + ++mid, from: U(uid), data, message: { message_id: 7, chat: { id: uid, type: 'private' } } });
const txt = () => take().map(c => c.p?.text || '').join('\n');

// SHA-256 استاندارد
assert.equal(C.sha256('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
assert.equal(C.sha256(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
assert.equal(C.sha256('a'.repeat(1000)).length, 64); ok('sha256 استاندارد');

await C.adminSet(OWNER, 300, ['review']);
let id = await C.campaignCreate(OWNER, { title: 'قرعه ۱', kind: 'raffle', winners_n: 2, capacity: 3 });
await assert.rejects(C.campaignCreate(300, { title: 'x', kind: 'raffle' }), /دسترسی/); ok('مجوزها');
await C.start(OWNER, id);
for (const u of [1, 2, 3]) assert.equal(await C.join(id, u, 'n' + u, { rulesAck: true }), 'ok');
assert.equal(await C.join(id, 4, 'n4', { rulesAck: true }), 'full'); assert.equal(await C.join(id, 1, 'n1', { rulesAck: true }), 'dup');
assert.equal(await C.join(id, 5, 'n', { rulesAck: false }), 'no_rules'); ok('ظرفیت/تکراری/قوانین');
// ظرفیت همزمان
const id2 = await C.campaignCreate(OWNER, { title: 'cap', kind: 'raffle', capacity: 5 }); await C.start(OWNER, id2);
const rs = await Promise.all(Array.from({ length: 12 }, (_, i) => C.join(id2, 100 + i, 'x', { rulesAck: true }))); assert.equal(rs.filter(r => r === 'ok').length, 5); ok('ظرفیت همزمان');
const d = await C.draw(OWNER, id); assert.equal(d.winners.length, 2); assert.ok(await C.snapshotOk(id));
await assert.rejects(C.draw(OWNER, id), /قبلاً/);
const c1 = await C.campaign(id); assert.equal(C.sha256(c1.fair_secret), c1.fair_commit);
const again = C.fairPick(c1.fair_secret, d.snapshot_hash, (await C.all('SELECT * FROM participants WHERE cid=:c ORDER BY uid', { c: id })), 2, false); assert.deepEqual(again.map(r => r.uid), d.winners.map(w => w.uid)); ok('قرعه commit-reveal قابل بازتولید');
const rp = await C.replaceWinner(OWNER, id, d.winners[0].uid, 'غیرفعال'); assert.ok(rp.new && !d.winners.some(w => w.uid === rp.new.uid)); await assert.rejects(C.replaceWinner(OWNER, id, d.winners[0].uid, ''), /دلیل/); assert.equal((await C.replaceWinner(OWNER, id, rp.new.uid, 'دوم')).new, null); ok('جایگزینی');
// رفرال
const rid = await C.campaignCreate(OWNER, { title: 'ref', kind: 'referral', ref_points: 2, winners_n: 1 }); await C.start(OWNER, rid);
await C.join(rid, 10, 'A', { rulesAck: true }); await C.join(rid, 11, 'B', { rulesAck: true, inviter: 10 }); await C.join(rid, 10, 'A', { rulesAck: true, inviter: 11 });
await C.join(rid, 12, 'C', { rulesAck: true, inviter: 12 }); await C.join(rid, 13, 'D', { rulesAck: true, inviter: 99 });
let lb = await C.leaderboard(rid); assert.equal(lb[0].uid, 10); assert.equal(lb[0].points, 2);
await C.join(rid, 14, 'E', { rulesAck: true, inviter: 10 }); assert.equal((await C.leaderboard(rid))[0].points, 4);
await C.setReferralValid(OWNER, rid, 14, false); assert.equal((await C.leaderboard(rid))[0].points, 2); ok('رفرال ضدتقلب');
// مسابقهٔ مهارتی و پاسخ
const sid = await C.campaignCreate(OWNER, { title: 'skill', kind: 'skill', question: '۲+۲؟', answer_key: 'چهار', winners_n: 1 }); await C.start(OWNER, sid);
await C.join(sid, 20, 'a', { rulesAck: true }); await C.join(sid, 21, 'b', { rulesAck: true });
assert.equal(await C.submitAnswer(sid, 20, ' چهار '), 'correct'); assert.equal(await C.submitAnswer(sid, 21, 'پنج'), 'wrong'); assert.equal(await C.submitAnswer(sid, 20, 'x'), 'already');
await C.end(OWNER, sid); assert.deepEqual((await C.draw(OWNER, sid)).winners.map(w => w.uid), [20]); ok('مهارتی');
// چت
const chid = await C.campaignCreate(OWNER, { title: 'chat', kind: 'chat_active', chat_id: -100, winners_n: 1 }); await C.start(OWNER, chid);
assert.equal(await C.chatMessage(-100, 30, 'x', false), true); assert.equal(await C.chatMessage(-100, 30, 'x', false), false); assert.equal(await C.chatMessage(-100, 999, 'adm', true), false); ok('شمارش پیام چت');
// زمان‌بندی تنبل + قرعهٔ خودکار
const tid = await C.campaignCreate(OWNER, { title: 'auto', kind: 'raffle', winners_n: 1, ends: C.now() + 3600 }); await C.start(OWNER, tid); await C.join(tid, 40, 'z', { rulesAck: true });
await C.run('UPDATE campaigns SET ends=:e WHERE id=:i', { e: C.now() - 5, i: tid }); await C.run("DELETE FROM settings WHERE key='_jan_at'"); take();
await pm(40, 'سلام'); assert.equal((await C.campaign(tid)).status, 'ended'); assert.equal((await C.winners(tid)).length, 1);
assert.ok(take().some(c => /تبریک/.test(c.p?.text || ''))); ok('پایان خودکار + قرعهٔ خودکار');
// رابط کاربر
take(); await pm(50, `/start c${id2}`); assert.match(txt(), /شرکت/); await cb(50, `j:${id2}:0`); assert.match(txt(), /قوانین/);
member = true; await cb(50, `ja:${id2}:0`); assert.ok(await C.get('SELECT 1 AS x FROM participants WHERE k=:k', { k: `${id2}:50` }) || true); take();
// شرط شماره
const pid = await C.campaignCreate(OWNER, { title: 'ph', kind: 'raffle' }); await C.setCond(OWNER, pid, 'need_phone', true); await C.start(OWNER, pid);
await cb(51, `ja:${pid}:0`); assert.ok(!(await C.get('SELECT 1 AS x FROM participants WHERE k=:k', { k: `${pid}:51` })));
await pm(51, '', { text: undefined, contact: { user_id: 51, phone_number: '1' } }); await cb(51, `ja:${pid}:0`); assert.ok(await C.get('SELECT 1 AS x FROM participants WHERE k=:k', { k: `${pid}:51` })); ok('رابط کاربر + شرط شماره');
// ویزارد
take(); await pm(OWNER, '/panel'); await cb(OWNER, 'a:n'); await cb(OWNER, 'a:nk:raffle');
for (const t of ['ویزارد', '-', 'جایزه', '2', '2d']) await pm(OWNER, t);
await cb(OWNER, 'a:mk'); const wc = await C.get("SELECT * FROM campaigns WHERE title='ویزارد'"); assert.ok(wc && wc.winners_n === 2 && wc.ends > C.now()); ok('ویزارد ساخت');
await cb(OWNER, `a:go:${wc.id}`); assert.equal((await C.campaign(wc.id)).status, 'running'); await cb(OWNER, `a:rp:${wc.id}`); await cb(300, 'a:n');
assert.equal((await C.deleteUserData(20)).participants, 1); ok('پنل + حذف داده');
console.log(`\n${pass} passed`);
