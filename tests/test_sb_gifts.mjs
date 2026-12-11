// آزمون گیفت و استارز با دستور هوش مصنوعی (gifts.js): تأیید سبز/قرمز، بازهٔ قیمت، نگهبان موجود‌شدن، موجودی ناکافی.
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const { openDb, setApi, calls } = await import('./mock-sdk.mjs');
const path = '/tmp/claude-0/-home-claude/8d25287e-fb4b-5db6-8b6d-1e75cd7d6eed/scratchpad/sbgf.db';
for (const x of ['', '-wal', '-shm']) if (existsSync(path + x)) rmSync(path + x);
const conn = openDb(path);
let GIFTS = [{ id: 'g1', star_count: 450, total_count: 1000, remaining_count: 0, sticker: { emoji: '🐻' } }, { id: 'g2', star_count: 550, sticker: { emoji: '❤️' } }, { id: 'g3', star_count: 300, sticker: { emoji: '🎂' } }];
let BAL = 1000, FAILSEND = false;
setApi(async (m, p) => (m === 'getBusinessConnection' ? { id: 'c1', user: { id: 500 }, is_enabled: true, rights: { can_reply: true, can_transfer_stars: true } }
  : m === 'getAvailableGifts' ? { gifts: GIFTS } : m === 'getBusinessAccountStarBalance' ? { amount: BAL } : m === 'transferBusinessAccountStars' ? (BAL -= p.star_count, true)
  : m === 'sendGift' ? (FAILSEND ? (() => { throw new Error('boom'); })() : true)
  : m === 'getChat' ? (p.chat_id === '@mychan' ? { id: -1001, type: 'channel', title: 'کانال من', username: 'mychan', description: 'آموزش پایتون' } : (() => { throw new Error('chat not found'); })())
  : { message_id: 1 }));
let replies = []; globalThis.__sbAiStub = async req => { const r = replies.shift(); if (r === undefined) throw new Error('no stub'); return typeof r === 'function' ? r(req) : r; };
conn.exec("INSERT OR REPLACE INTO mk_settings(key,value) VALUES('ai_on','1'),('ai_self_on','1'),('ai_key','k')");

const E = await import('../tgcloud/lib/sb/engine.js');
const P = await import('../tgcloud/lib/sb/plus.js');
const SM = await import('../tgcloud/lib/sb/smart.js');
const USER = 500;
await E.onBusinessConnection({ id: 'c1', user: { id: USER, first_name: 'علی' }, user_chat_id: USER, is_enabled: true, rights: { can_reply: true, can_transfer_stars: true } });
await E.sbDeliver({ uid: USER, tier: 'pro', days: 30 });
const pm = () => calls.filter(c => c.m === 'sendMessage' && c.p.chat_id === USER && !c.p.business_connection_id).map(c => c.p);
const cmd = text => P.plusMessage({ chat: { id: USER, type: 'private' }, from: { id: USER }, text });
const cb = data => P.plusCallback({ id: 'q', from: { id: USER }, data, message: { chat: { id: USER }, message_id: 3 } });
const A = await import('../tgcloud/lib/sb/assist.js'); await cb('sx:as');
const sends = () => calls.filter(c => c.m === 'sendGift');

// ۱) بازهٔ ۵۰۰ تا ۶۰۰ → گیفت ۵۵۰؛ اول پیش‌نمایش با دکمهٔ سبز/قرمز، هنوز چیزی نخریده
replies = [JSON.stringify({ say: 'باشه', gift: { to: 'me', min: 500, max: 600, count: 1 } })];
await cmd('دستیار یه گیفت ۵۰۰ تا ۶۰۰ استارزی برام بخر');
const txt = () => pm().slice(-2).map(p => p.text).join('\n');
let card = pm().filter(p => /منظورت همین/.test(p.text)).at(-1); assert.match(card.text, /منظورت همین بود/); assert.match(card.text, /۵۵۰/);
const styles = card.reply_markup.inline_keyboard.flat().map(b => b.style); assert.deepEqual(styles, ['success', 'danger']);
assert.equal(sends().length, 0);
await cb('sx:gf:n'); assert.equal(sends().length, 0); // رد
await cb('sx:gf:y'); assert.equal(sends().length, 0); // پیش‌نویس پاک شده بود
replies = [JSON.stringify({ say: 'باشه', gift: { min: 500, max: 600 } })]; await cmd('دستیار گیفت ۵۰۰ تا ۶۰۰ بخر');
await cb('sx:gf:y');
assert.equal(sends().length, 1); assert.equal(sends()[0].p.gift_id, 'g2'); assert.equal(sends()[0].p.user_id, USER); assert.equal(BAL, 450);

// ۲) موجودی کم → نمی‌فرستد (و استارز منتقل نمی‌شود)
replies = [JSON.stringify({ say: 'باشه', gift: { min: 500, max: 600 } })]; await cmd('دستیار گیفت ۵۵۰ بخر'); BAL = 100;
await cb('sx:gf:y'); assert.equal(sends().length, 1); assert.equal(BAL, 100);

// ۳) خرس تمام‌شده و بدون «منتظر بمان» → فقط توضیح؛ با «منتظر بمان» نگهبان، و با موجود شدن می‌خرد
BAL = 1000; GIFTS = [GIFTS[0], GIFTS[2]];
replies = [JSON.stringify({ say: 'ok', gift: { min: 400, max: 460, query: 'خرس' } })]; await cmd('دستیار یه خرس زیر ۴۶۰ بخر');
assert.match(txt(), /تمام شده|نیست/);
replies = [JSON.stringify({ say: 'ok', gift: { min: 400, max: 460, query: 'خرس', wait: true } })]; await cmd('دستیار یه خرس زیر ۴۶۰ بخر و صبر کن');
assert.match(txt(), /منتظر می‌مانم/); await cb('sx:gf:y');
assert.ok(conn.prepare("SELECT COUNT(*) n FROM sb_kv WHERE k='gfw:500'").get().n === 1);
GIFTS = [{ id: 'g9', star_count: 420, total_count: 500, remaining_count: 500, sticker: { emoji: '🐻' } }, ...GIFTS];
replies = [JSON.stringify({ idx: 0 })]; conn.exec("DELETE FROM sb_settings WHERE key='tick_at'");
await SM.dueTick(); assert.equal(sends().at(-1).p.gift_id, 'g9'); assert.match(txt(), /نگهبان گیفت/);
assert.ok(conn.prepare("SELECT COUNT(*) n FROM sb_kv WHERE k='gfw:500'").get().n === 0);

// ۴) موجودی و بی‌مجوز
replies = [JSON.stringify({ say: 'الان', stars: true })]; await cmd('دستیار موجودی استارزم چقدره'); assert.match(txt(), /موجودی استارز/);
conn.exec("UPDATE sb_selfs SET rights='{\"can_reply\":true}' WHERE uid=500");
replies = [JSON.stringify({ say: 'ok', gift: { min: 100, max: 200 } })]; await cmd('دستیار گیفت ارزون بخر'); assert.match(txt(), /انتقال استارز/);
console.log('test_sb_gifts OK');
