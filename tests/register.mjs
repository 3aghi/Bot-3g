import { register } from 'node:module';
register('./loader.mjs', import.meta.url);
globalThis.__noDailyBackup = true;
