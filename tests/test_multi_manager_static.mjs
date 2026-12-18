import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const catalog = read('tgcloud/lib/catalog.js');
const factory = read('tgcloud/lib/factory.js');
const factoryChat = read('tgcloud/lib/factory_chat.js');
const registry = read('cloudflare/src/registry.js');
const worker = read('cloudflare/src/worker.js');
const schema = read('bots/multi/tgcloud/schema.js');
const sender = read('bots/multi/tgcloud/lib/acct_ui.js');
const manager = read('bots/multi/tgcloud/lib/accs.js');
const runtime = read('bots/multi/tgcloud/lib/self_main.js');
const legacySender = read('bots/self/tgcloud/lib/acct_ui.js');

assert.match(catalog, /multimanager/);
assert.match(factory, /PRIVATE_KINDS = new Set\(\['multimanager'\]\)/);
assert.match(factory, /String\(userId\) !== '7535343420'/);
assert.match(factory, /PRIVATE_KINDS.has\(kindId\)/);
assert.match(factoryChat, /k\.id !== 'multimanager' \|\| isOwner\(uid\)/);
assert.match(registry, /multi: \{ schema: multiSchema/);
assert.match(worker, /\['self', 'multi'\]\.includes\(cfg\.dir\)/);
assert.match(worker, /parent\.dir === 'multi' \? 'multi' : 'self'/);
assert.match(worker, /consents: \(\) => this\.deliver\(\{ consentList: 1 \}\)/);
assert.match(schema, /dm_consents/);
assert.match(sender, /ANALYSIS_COUNTS = \[10, 30, 50, 100, 1000\]/);
assert.match(sender, /SELECT uid FROM dm_consents WHERE enabled=1/);
assert.match(sender, /currentConsentRows\(\)/);
assert.match(runtime, /if \(p\.consentList\)/);
assert.match(sender, /turbo: false/);
assert.match(sender, /state\.users \|\| \[\]/);
assert.match(manager, /export async function usePoolAccount/);
assert.match(manager, /aclabel/);
assert.match(runtime, /m\.from\.id !== ownerId\(\)/);
assert.match(runtime, /if \(p\.react\)/);
assert.doesNotMatch(legacySender, /dm_consents/, 'legacy self sender must remain untouched');

console.log('Private multi-account manager static integration checks passed.');
