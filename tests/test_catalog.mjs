import assert from 'node:assert/strict';
import { BOT_CATALOG, findBotKind } from '../tgcloud/lib/catalog.js';

const expected = [
  'selfbot', 'member13', 'gifthunter', 'groupmgr', 'saghipool',
  'mediabot', 'anonbot', 'contest', 'storebuilder', 'gamebot',
  'ultrabot', 'reactionbot', 'uploader', 'talkbot'
];

assert.equal(BOT_CATALOG.length, 14, 'v32 has 13 kinds + talkbot (owner request 2026-12-18)');
assert.deepEqual(BOT_CATALOG.map(x => x.id), expected, 'catalog order/IDs must remain aligned with v32');
assert.equal(new Set(BOT_CATALOG.map(x => x.id)).size, BOT_CATALOG.length, 'catalog IDs must be unique');

for (const item of BOT_CATALOG) {
  assert.ok(item.name.trim(), `missing Persian display name for ${item.id}`);
  assert.ok(item.description.trim(), `missing description for ${item.id}`);
  assert.equal(findBotKind(item.id)?.id, item.id, `findBotKind failed for ${item.id}`);
}
assert.equal(findBotKind('not-a-real-kind'), null, 'unknown kinds must not resolve');

console.log('Catalog regression checks passed (13 v32 kinds).');
