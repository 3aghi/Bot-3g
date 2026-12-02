import { guard, ownerOnly, err } from './guard.js';
import * as N from '../notices.js';
export async function noticeGet(ctx) { const { uid } = await guard(ctx); ownerOnly(uid); return { items: await N.listNotices() }; }
export async function noticePost(ctx, _q, b) {
  const { uid } = await guard(ctx, true); ownerOnly(uid);
  if (String(b?.action) !== 'clear') err('عمل نامعتبر.');
  await N.clearNotices(); return { items: [] };
}
