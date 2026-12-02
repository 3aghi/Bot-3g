// اعلان‌های مدیریت: خطاها و هشدارها که مالک در مینی‌اپ ← مدیریت ← اعلان‌ها می‌بیند.
import { all, run, nowIso } from './wallet/sql.js';
const clip = (x, n) => String(x ?? '').slice(0, n);
/** هرگز خطا نمی‌دهد. kind: error | warn | info */
export async function notice(kind, source, text) {
  try {
    const t = clip(text, 500), src = clip(source, 60);
    const [last] = await all('SELECT id,text,source FROM admin_notices ORDER BY id DESC LIMIT 1');
    if (last && last.text === t && last.source === src) return; // تکراری پشت‌سرهم
    await run('INSERT INTO admin_notices(kind,source,text,created_at) VALUES(:k,:s,:t,:at)', { k: kind, s: src, t, at: nowIso() });
    await run('DELETE FROM admin_notices WHERE id <= (SELECT MAX(id) FROM admin_notices) - 200');
  } catch { /* اعلان اختیاری است */ }
}
export const listNotices = () => all('SELECT id,kind,source,text,created_at FROM admin_notices ORDER BY id DESC LIMIT 100');
export const clearNotices = () => run('DELETE FROM admin_notices');
