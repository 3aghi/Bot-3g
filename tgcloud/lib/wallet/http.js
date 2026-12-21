// دریافت JSON با fetch پلتفرم (sdk) و مهلت ۸ ثانیه‌ای (بدون AbortController).
import { fetch } from 'sdk';
export async function getJson(url, init, ms = 8000) {
  let timer; const timeout = typeof setTimeout === 'function' ? new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('timeout')), ms); }) : new Promise(() => {});
  let r; try { r = await Promise.race([fetch(url, init), timeout]); } finally { if (typeof clearTimeout === 'function') clearTimeout(timer); }
  if (r.status >= 400) throw new Error('http ' + r.status);
  return await r.json();
}
