// جایگزین ماژول `sdk` تلگرام Serverless روی Cloudflare: همان api / db / fetch / خطاها.
import { current } from './context.js';
export { db } from './sdk-db.js';

export class EndpointError extends Error {}
export class BotApiError extends Error {
  constructor(method, body) {
    super(body?.description || 'Telegram API error');
    Object.assign(this, { method, code: body?.error_code, description: body?.description, parameters: body?.parameters });
  }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function callApi(base, token, method, params) {
  for (let attempt = 0; ; attempt++) {
    let body;
    try {
      const r = await globalThis.fetch(`${base}/bot${token}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(params || {}) });
      body = await r.json();
    } catch { throw new BotApiError(method, { description: `network error calling ${method}` }); } // آدرس حاوی توکن است؛ خطای خام را بیرون نده
    if (body.ok) return body.result;
    const wait = body.parameters?.retry_after;
    if (body.error_code === 429 && wait <= 3 && attempt < 2) { await sleep(wait * 1000); continue; }
    throw new BotApiError(method, body);
  }
}
export const api = new Proxy({}, {
  get: (_, method) => async params => {
    const c = current();
    if (method === 'getMe') return (c.me ||= await callApi(c.apiBase, c.token, 'getMe'));
    return callApi(c.apiBase, c.token, String(method), params);
  }
});
// اکانت شخصی اختیاری (فقط روی میزبان Cloudflare)
export const account = (op, args) => current().account(op, args);
/** هوش مصنوعی (فقط روی میزبان؛ کلید در دسترس کد ربات نیست). */
export const ai = req => current().ai(req);
export const fetch = (url, options) => globalThis.fetch(url, options);
