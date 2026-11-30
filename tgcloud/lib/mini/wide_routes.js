// «ممبر گسترده»: هنوز به جاوا منتقل نشده. این مسیر فقط باعث می‌شود صفحهٔ «درآمد» خطا ندهد و صادقانه غیرفعال را نشان دهد.
import { guard } from './guard.js';
export async function wideGet(ctx) {
  await guard(ctx);
  return { enabled: false, stats: { ton: 0, count: 0, alive: 0, pending: 0 }, per_bot: [], orders: [], packs: [], note: 'ممبر گسترده هنوز فعال نشده است.' };
}
