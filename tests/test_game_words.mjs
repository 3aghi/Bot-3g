// واژه‌های سفارشی ربات بازی (برابر factory_gamecfg پایتون)
import assert from 'node:assert/strict';
globalThis.db = { all: async () => [], get: async () => null, run: async () => ({ rows: [] }) };
const { checkWord, checkField, norm } = await import('../bots/game/tgcloud/lib/game_main.js');
const cur = { daily: 'روزانه', me: 'من', top: 'برترین‌ها', flip: 'شیرخط' };
assert.equal(checkWord('daily', 'پاداش', cur).v, 'پاداش');
assert.equal(checkWord('daily', '/پاداش', cur).v, 'پاداش');
assert.ok(checkWord('daily', 'من', cur).err, 'duplicate');
assert.ok(checkWord('daily', 'ME', cur).err, 'english alias duplicate');
assert.ok(checkWord('daily', 'دو کلمه', cur).err, 'spaces');
assert.ok(checkWord('daily', '<b>', cur).err, 'html');
assert.ok(checkWord('daily', 'x'.repeat(21), cur).err, 'long');
assert.equal(norm('برترين‌ها'), norm('برترین‌ها'));
assert.ok(checkField('emo', '123456789').err);
assert.ok(checkField('title', 'a<b').err);
assert.equal(checkField('cur', 'الماس').v, 'الماس');
console.log('Game words: validation OK');
