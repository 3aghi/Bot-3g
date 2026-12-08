import { onBusinessMessage } from '../lib/sb/engine.js';
import { plusBusinessMessage } from '../lib/sb/plus.js';
export default async function (u) {
  let done = false;
  try { done = await plusBusinessMessage(u); } catch (e) { console.error('sb plus', e?.message || e); }
  if (!done) await onBusinessMessage(u);
}
