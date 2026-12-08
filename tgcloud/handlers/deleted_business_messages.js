import { plusDeleted } from '../lib/sb/plus.js';
export default async function (u) { try { await plusDeleted(u); } catch (e) { console.error('sb deleted', e?.message || e); } }
