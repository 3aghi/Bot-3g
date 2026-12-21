import { register } from 'node:module';
register('./loader.mjs', import.meta.url);
globalThis.__noDailyBackup = true;
globalThis.__legacyWallet = !String(process.argv[1] || '').match(/test_(usd|chain|gifts)/);
