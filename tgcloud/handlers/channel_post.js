// پست جدید کانال: ری‌اکشن خودکار بازار (ربات مادر باید ادمین کانال باشد).
import { noteSeen } from '../lib/linkdoni.js';
import { onChannelPost } from '../lib/mini/react_routes.js';
export default async function (post) { try { await noteSeen(post?.chat); } catch {}
  try { await onChannelPost(post); } catch (e) { console.error('channel_post failed', e?.message || e); } }
