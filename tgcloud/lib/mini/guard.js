// احراز هویت و محدودیت نرخ برای مسیرهای مینی‌اپ (معادل guard() در factory_miniapp.py).
import { api, db } from 'sdk';
import { auditLog } from '../../schema.js';
import * as W from '../wallet/core.js';
import { get, ret, epoch } from '../wallet/sql.js';
import { FACTORY_OWNER_ID } from '../access.js';

export class MiniError extends Error { constructor(msg, status = 400) { super(msg); this.status = status; } }
export const err = (msg, status = 400) => { throw new MiniError(msg, status); };
export const OWNER = Number(FACTORY_OWNER_ID);

// محدودیت: ۴۰ درخواست نوشتنی در ۶۰ ثانیه برای هر کاربر (در DB، چون هر فراخوانی Serverless حافظهٔ مشترک ندارد).
async function limited(uid, limit = 40, window = 60) {
  const now = epoch();
  const [r] = await ret(
    `INSERT INTO mk_rate(user_id,window_start,n) VALUES(:u,:now,1)
     ON CONFLICT(user_id) DO UPDATE SET n=CASE WHEN mk_rate.window_start<:cut THEN 1 ELSE mk_rate.n+1 END,
       window_start=CASE WHEN mk_rate.window_start<:cut THEN :now ELSE mk_rate.window_start END RETURNING n`,
    { u: uid, now, cut: now - window });
  return Number(r?.n || 0) > limit;
}

/** initData تأییدشدهٔ پلتفرم ← { u, uid }. write=true یعنی عملیات نوشتنی (محدودیت نرخ). */
export async function guard(ctx, write = false, ensure = true) {
  const u = ctx?.initData?.user;
  if (!u || !u.id) err('احراز هویت تلگرام معتبر نیست؛ مینی‌اپ را دوباره از داخل ربات مادر باز کن.', 401);
  const uid = Number(u.id);
  if (ensure) await W.ensureUser(uid);
  if (await W.isBanned(uid)) err('حساب شما مسدود است.', 403);
  if (write && uid !== OWNER && (await limited(uid))) err('درخواست‌ها زیاد است؛ کمی صبر کن.', 429);
  return { u, uid };
}
export function ownerOnly(uid) { if (Number(uid) !== OWNER) err('فقط مالک کارخانه.', 403); }

// اعلان به کاربر (خطا نادیده گرفته می‌شود، مثل tell() نسخهٔ ۳۲).
export async function tell(uid, text, reply_markup) {
  try { await api.sendMessage({ chat_id: Number(uid), text, parse_mode: 'HTML', ...(reply_markup ? { reply_markup } : {}) }); } catch { /* کاربر ربات را بلاک کرده */ }
}
export const esc = x => String(x ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export async function audit(actor, action, target, detail) {
  // با سازندهٔ DSL نوشته می‌شود تا به نام فیزیکی ستون‌ها وابسته نباشد.
  await db.insert(auditLog).values({ actorTelegramId: String(actor), action, target: target == null ? null : String(target), detailJson: JSON.stringify({ detail: detail ?? '' }), createdAt: epoch() }).run();
}

let _mu = null;
export async function motherUsername() {
  if (_mu) return _mu;
  const cached = await get("SELECT value FROM mk_settings WHERE key='mother_username'");
  if (cached?.value) return (_mu = cached.value);
  try { const me = await api.getMe(); _mu = me.username || ''; if (_mu) await W.setSetting('mother_username', _mu); } catch { _mu = ''; }
  return _mu;
}

// آدرس TON: همان regexهای factory_ton.valid_address
// آدرس تون: raw (0:hex) یا دوستانهٔ ۴۸نویسه (EQ/UQ مین‌نت) با بررسی CRC16؛ آدرس تست‌نت (kQ/0Q) و آدرس خراب رد می‌شود.
function crc16(b) { let c = 0; for (const x of b) { c ^= x << 8; for (let i = 0; i < 8; i++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff; } return c; }
export function friendlyOk(a) {
  if (!/^[A-Za-z0-9_+/-]{48}$/.test(a)) return false;
  let raw; try { raw = Uint8Array.from(atob(a.replace(/-/g, '+').replace(/_/g, '/')), ch => ch.charCodeAt(0)); } catch { return false; }
  if (raw.length !== 36 || (raw[0] !== 0x11 && raw[0] !== 0x51) || (raw[1] !== 0 && raw[1] !== 0xff)) return false;
  return crc16(raw.subarray(0, 34)) === ((raw[34] << 8) | raw[35]);
}
export const validAddress = a => { a = String(a || '').trim(); return friendlyOk(a) || /^-?\d:[0-9a-fA-F]{64}$/.test(a); };
