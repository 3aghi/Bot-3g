// حذف بوست از کانال (ربات مادر باید ادمین کانال باشد): قرارداد زودتر از موعد شکسته می‌شود.
import { onRemovedBoost } from '../lib/boost.js';
export default async function (update) { await onRemovedBoost(update); }
