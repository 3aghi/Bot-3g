// پست جدید کانال: ری‌اکشن خودکار بازار (ربات مادر باید ادمین کانال باشد).
import { noteSeen } from '../lib/linkdoni.js';
import { onChannelPost } from '../lib/mini/react_routes.js';
import { notePost } from '../lib/sb/assist.js';
import { notice } from '../lib/notices.js';
export default async function (post) { try { await noteSeen(post?.chat); } catch {}
  try { await notePost(post); } catch {}
  try { await onChannelPost(post); } catch (e) { console.error('channel_post failed', e?.message || e); await notice('error', 'channel_post', String(e?.message || e)); } }
