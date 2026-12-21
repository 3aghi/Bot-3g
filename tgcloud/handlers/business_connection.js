import { onBusinessConnection } from '../lib/sb/engine.js';
import { onVaultConnection } from '../lib/gifts.js';
export default async function (u) {
  try { await onVaultConnection(u); } catch (e) { console.error('vault conn', e?.message || e); }
  await onBusinessConnection(u); // اکانت مالک ممکن است هم‌زمان سلف هم باشد
}
