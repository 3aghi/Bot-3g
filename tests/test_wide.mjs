// ممبر گسترده: سفارش، شمارش ورود/خروج، برداشت، لغو و برگشت وجه.
import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
const { openDb, setApi, calls } = await import('./mock-sdk.mjs');
const path = '/tmp/saghi-wide.db'; for (const s of ['', '-wal', '-shm']) if (existsSync(path + s)) rmSync(path + s);
openDb(path);
const MOTHER = 999, BUYER = 100, PROMOTER = 200;
setApi(async (m, p) => {
  if (m === 'getMe') return { id: MOTHER };
  if (m === 'getChat') return { id: p.chat_id === '@main' ? -1001 : -1002, type: 'channel', title: String(p.chat_id), username: String(p.chat_id).slice(1) };
  if (m === 'getChatMember') return p.user_id === MOTHER ? { status: 'administrator', can_invite_users: true } : { status: p.user_id === BUYER ? 'creator' : 'left' };
  if (m === 'createChatInviteLink') return { invite_link: 'https://t.me/+' + p.name, name: p.name };
  return { message_id: 1 };
});
const pushed = [];
globalThis.__saghiHost = () => ({ setWide: async v => { pushed.push(v); } });
const W = await import('../tgcloud/lib/wallet/core.js');
const { run } = await import('../tgcloud/lib/wallet/sql.js');
const D = await import('../tgcloud/lib/wide.js');
const join = (chat, who, name, creator = MOTHER, from = 'left', to = 'member') => D.onChatMember({ chat: { id: chat }, old_chat_member: { status: from, user: { id: who } }, new_chat_member: { status: to, user: { id: who } }, invite_link: name ? { name, creator: { id: creator } } : undefined });

await W.ensureUser(BUYER); await W.ensureUser(PROMOTER);
await assert.rejects(() => D.createOrder(BUYER, { id: -1002, title: 'x', url: '' }, 100, 'stars'), /فعال نیست/);
await W.setSetting('wd:chat', '-1001'); await W.setSetting('wd:on', '1'); await W.setSetting('wd:min_claim', '2'); await W.setSetting('wd:ord:stars:100', '20'); await W.setSetting('wd:rate', '10');
const info = await D.resolveChat(null, '@shop');
await assert.rejects(() => D.createOrder(BUYER, info, 100, 'stars'), /موجودی کافی نیست/);
await W.adminAdjust(BUYER, 'stars', 100, 1);
await assert.rejects(() => D.createOrder(PROMOTER, info, 100, 'stars'), /ادمین/);
const id = await D.createOrder(BUYER, info, 100, 'stars');
assert.equal((await W.balances(BUYER)).stars, 80);
await assert.rejects(() => D.createOrder(BUYER, info, 100, 'stars'), /سفارش فعال/);
assert.equal(pushed.at(-1).queue[0].id, id); assert.equal(pushed.at(-1).main.chat_id, '-1001');
console.log('  ✓ سفارش پولی: موجودی، مدیر بودن، تکرار، ارسال به میزبان');

const link = await D.personalLink(PROMOTER); assert.equal(link.url, `https://t.me/+w${id}_0_${PROMOTER}`);
const name = `w${id}_0_${PROMOTER}`;
await join(-1002, 1, name, 555); await join(-1002, PROMOTER, name); await join(-9, 2, name);
assert.equal((await D.stats(PROMOTER)).total, 0, 'لینک جعلی، خودِ سازنده و کانال دیگر حساب نمی‌شوند');
for (const u of [11, 12, 13]) await join(-1002, u, name);
await join(-1002, 11, name);
assert.equal((await D.stats(PROMOTER)).total, 3); assert.equal((await D.campaign(id)).delivered, 3);
await join(-1002, 13, null, 0, 'member', 'left');
assert.equal((await D.stats(PROMOTER)).active, 2); assert.equal((await D.campaign(id)).delivered, 2);
await assert.rejects(() => D.claim(PROMOTER), /حداقل/);
await run('UPDATE mk_wd_joins SET joined_at=joined_at-100000');
const got = await Promise.allSettled([D.claim(PROMOTER), D.claim(PROMOTER)]);
assert.equal((await W.balances(PROMOTER)).ton, 2 * 10 * W.NANO / 1000, 'برداشت هم‌زمان فقط یک‌بار');
assert.equal(got.filter(x => x.status === 'fulfilled').length, 1);
console.log('  ✓ شمارش ورود/خروج و برداشت');

const before = (await W.balances(BUYER)).stars;
const r = await D.cancelCampaign(id);
assert.equal(r.refund, Math.trunc((20 * 98) / 100)); assert.equal((await W.balances(BUYER)).stars, before + r.refund);
assert.equal(await D.cancelCampaign(id), null);
assert.equal(pushed.at(-1).queue.length, 0);
console.log('  ✓ لغو کمپین: برگشت سهم تحویل‌نشده، فقط یک‌بار');
console.log('wide: OK');
