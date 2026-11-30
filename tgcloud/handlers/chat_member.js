// ورود/خروج کانال‌های «ممبر گسترده» (ربات مادر باید ادمین کانال باشد).
import { onChatMember } from '../lib/wide.js';
export default async function (update) { await onChatMember(update); }
