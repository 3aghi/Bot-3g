// مسیرهای قفل ورود در مینی‌اپ: وضعیت، کپچا، پاسخ. اعمال روی تب‌ها در router.js (tabOf + scopeNeed).
import { guard, err } from './guard.js';
import { miniStatus, newCaptcha, passCaptcha, scopeNeed } from '../gate.js';

// مسیر API ← تب. مسیرهایی که اینجا نیستند (me/overview/bots/admin/gate/...) بدون قفل‌اند تا مینی‌اپ بالا بیاید.
const MAP = [
  [/^\/api\/mini\/(build|apicreds)(\/|$)/, 'build'], [/^\/api\/mini\/bots\/[^/]+/, 'build'],
  [/^\/api\/mini\/market(\/|$)/, 'market'],
  [/^\/api\/mini\/(fun|pvp|wheel)(\/|$)/, 'fun'],
  [/^\/api\/mini\/(income|checks|stake|wide|react|boost|tasks|linkdoni|billboards)(\/|$)/, 'earn'],
  [/^\/api\/mini\/(wallet|deposit|withdraw|transfer|support)(\/|$)/, 'home']
];
export const tabOf = path => { for (const [re, t] of MAP) if (re.test(path)) return t; return ''; };

/** از dispatch: اگر قفل ورود برای این تب فعال است و کاربر کامل نکرده، خطای GATE می‌دهد. */
export async function enforce(ctx, path) {
  const tab = tabOf(path); if (!tab) return;
  const u = ctx?.initData?.user; if (!u?.id) return; // احراز هویت را خود guard رد می‌کند
  const need = await scopeNeed(tab, u);
  if (need.length) err('GATE:' + tab, 403);
}
export async function gateStatus(ctx, q) { const { u } = await guard(ctx); return miniStatus(u, { dev: q?.dev, force: q?.force === '1' }); }
export async function gateCaptcha(ctx) { const { uid } = await guard(ctx); return newCaptcha(uid); }
export async function gateAnswer(ctx, _q, b) {
  const { u } = await guard(ctx, true);
  const r = await passCaptcha(u, b?.a, b?.dev);
  if (!r.ok) { const c = await newCaptcha(u.id); return { ok: false, error: r.error, captcha: c }; }
  return { ok: true };
}
