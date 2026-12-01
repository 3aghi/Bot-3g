// پست جدید کانال: ری‌اکشن خودکار بازار (ربات مادر باید ادمین کانال باشد).
import { onChannelPost } from '../lib/mini/react_routes.js';
export default async function (post) { try { await onChannelPost(post); } catch (e) { console.error('channel_post failed', e?.message || e); } }
