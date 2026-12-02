// ربات کارخانه به گروه/کانالی اضافه یا از آن حذف شد؛ برای فهرست انتخاب در لینکدونی.
import { noteChat } from '../lib/linkdoni.js';
import { notice } from '../lib/notices.js';
export default async function (update) { try { await noteChat(update); } catch (e) { console.error('my_chat_member failed', e?.message || e); await notice('error', 'my_chat_member', String(e?.message || e)); } }
