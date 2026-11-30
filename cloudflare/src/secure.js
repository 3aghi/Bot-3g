const enc = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(x => x.toString(16).padStart(2, '0')).join('');
export const sha256 = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
async function hmacRaw(key, data) {
  const k = await crypto.subtle.importKey('raw', typeof key === 'string' ? enc.encode(key) : key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return crypto.subtle.sign('HMAC', k, enc.encode(data));
}
export const hmac = async (key, data) => hex(await hmacRaw(key, data));
export function safeEqual(a, b) {
  a = String(a ?? ''); b = String(b ?? '');
  let d = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1));
  return d === 0;
}
const aesKey = async master => crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', enc.encode('tok:' + master)), 'AES-GCM', false, ['encrypt', 'decrypt']);
/** توکن ربات‌های فرزند فقط رمزشده ذخیره می‌شود. */
export async function seal(master, plain) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(master), enc.encode(plain));
  return { iv: [...iv], ct: [...new Uint8Array(ct)] };
}
export async function open(master, box) {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(box.iv) }, await aesKey(master), new Uint8Array(box.ct));
  return new TextDecoder().decode(pt);
}
/** اعتبارسنجی initData مینی‌اپ طبق مستندات رسمی تلگرام. */
export async function verifyInitData(initData, token, maxAge = 86400) {
  const params = new URLSearchParams(initData || '');
  const hash = params.get('hash'); if (!hash) return null;
  params.delete('hash');
  const check = [...params.entries()].map(([k, v]) => `${k}=${v}`).sort().join('\n');
  if (!safeEqual(await hmac(await hmacRaw('WebAppData', token), check), hash)) return null;
  const age = Date.now() / 1000 - Number(params.get('auth_date') || 0);
  if (!(age < maxAge)) return null;
  try { const user = JSON.parse(params.get('user') || 'null'); return user?.id ? { user, start_param: params.get('start_param') || '' } : null; } catch { return null; }
}
