import { EndpointError } from 'sdk';
import { dispatch } from '../lib/mini/router.js';
import { MiniError, OWNER } from '../lib/mini/guard.js';
import { notice } from '../lib/notices.js';
import { dueTick } from '../lib/sb/smart.js';

// Telegram Serverless: شیئی با کلید عددی (مثل {1:..,7:..}) قابل ارسال نیست و با «v8::Object key is not a string» رد می‌شود.
// همیشه آرایه یا کلید غیرعددی (مثل d7) برگردان. این بررسی خطا را با مسیر دقیق آن نشان می‌دهد.
function wireCheck(v, path = '$', depth = 0) {
  if (v === null || typeof v !== 'object' || depth > 12) return;
  if (Array.isArray(v)) { v.forEach((x, i) => wireCheck(x, path + '[' + i + ']', depth + 1)); return; }
  for (const k of Object.keys(v)) {
    if (/^(0|[1-9][0-9]{0,9})$/.test(k)) throw new Error('wire: کلید عددی «' + k + '» در ' + path + ' (در Serverless آرایه یا کلید غیرعددی بده)');
    wireCheck(v[k], path + '.' + k, depth + 1);
  }
}
// نقطهٔ ورود یگانهٔ مینی‌اپ: { m: 'GET'|'POST', p: '/api/mini/...', q: {...}, b: {...} }
export default async function (input, ctx) {
  try { await dueTick(); } catch { /* یادآور/پیگیری سلف؛ خطایش نباید مینی‌اپ را بشکند */ }
  const m = String(input?.m || 'GET').toUpperCase();
  const p = String(input?.p || '');
  if (!/^\/api\/mini\/[A-Za-z0-9_\/-]*$/.test(p)) throw new EndpointError('مسیر نامعتبر است.');
  try {
    const out = await dispatch(ctx, m, p, input?.q, input?.b);
    wireCheck(out, p);
    return out;
  } catch (e) {
    if (e instanceof MiniError) throw new EndpointError(e.message);
    if (e instanceof EndpointError) throw e;
    console.error('mini route failed', p, e?.message || e);
    const why = String(e?.message || e);
    try { await notice('error', p, why); } catch (ne) { console.error('notice failed', ne?.message || ne); }
    // برای مالک دلیل واقعی هم نشان داده می‌شود (برای عیب‌یابی از روی عکس صفحه)
    const isOwner = Number(ctx?.initData?.user?.id) === OWNER;
    throw new EndpointError('خطای موقت؛ دوباره تلاش کن.' + (isOwner ? ` [${p.replace('/api/mini', '')}: ${why.slice(0, 120)}]` : ''));
  }
}
