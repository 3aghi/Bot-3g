import { onBusinessMessage } from '../lib/sb/engine.js';
import { plusBusinessMessage } from '../lib/sb/plus.js';
import { dueTick } from '../lib/sb/smart.js';
export default async function (u) {
  try { await dueTick(); } catch (e) { console.error('sb tick', e?.message || e); }
  let done = false;
  try { done = await plusBusinessMessage(u); } catch (e) { console.error('sb plus', e?.message || e); }
  if (!done) await onBusinessMessage(u);
}
