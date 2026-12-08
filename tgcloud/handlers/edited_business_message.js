import { plusEdited } from '../lib/sb/plus.js';
export default async function (u) { try { await plusEdited(u); } catch (e) { console.error('sb edited', e?.message || e); } }
