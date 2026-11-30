// لایهٔ دسترسی SQL خام برای کیف پول (نام جدول‌ها و ستون‌ها دقیقاً مثل v32 است).
// Telegram Serverless تراکنش SQL مستند ندارد؛ پس اتمیک‌بودن با «قفل CAS + گارد روی هر UPDATE + برگشت جبرانی» ساخته شده.
import { db } from 'sdk';

const P = params => Object.fromEntries(Object.entries(params || {}).map(([k, v]) => [':' + k, v]));

// Serverless: db.all/db.get فقط SELECT می‌پذیرند ("Read query looks like a write one")؛ هر نوشتنی با RETURNING باید با db.run برود و ردیف‌ها در .rows هستند.
const isWrite = sql => /^\s*(INSERT|UPDATE|DELETE|REPLACE)\b/i.test(String(sql));
const viaRun = async (sql, params) => { const r = await db.run(sql, P(params)); return (r && r.rows) || []; };
export const all = async (sql, params) => (isWrite(sql) ? await viaRun(sql, params) : (await db.all(sql, P(params))) || []);
export const get = async (sql, params) => (isWrite(sql) ? ((await viaRun(sql, params))[0] || null) : (await db.get(sql, P(params))) || null);
// نوشتن بدون نیاز به بازگشت مقدار (اثرِ run() در Serverless مستند نیست؛ هیچ‌جا به شمارندهٔ آن تکیه نمی‌شود).
export const run = async (sql, params) => { await db.run(sql, P(params)); };
// نوشتن + دریافت ردیف‌های تأثیرپذیرفته با RETURNING (راه مطمئن برای فهمیدن «چند ردیف تغییر کرد»).
export const ret = async (sql, params) => viaRun(sql, params);

export const nowIso = () => new Date(Date.now()).toISOString().replace(/\.\d{3}Z$/, '+00:00');
export const epoch = () => Math.floor(Date.now() / 1000);
export const sleep = ms => new Promise(r => (typeof setTimeout === 'function' ? setTimeout(r, ms) : r()));

function token() {
  try { const b = new Uint8Array(12); globalThis.crypto.getRandomValues(b); return [...b].map(x => x.toString(16).padStart(2, '0')).join(''); }
  catch { return Math.random().toString(16).slice(2) + Date.now().toString(16); }
}
export function randomChars(alphabet, n) {
  let out = '';
  try {
    const b = new Uint8Array(n); globalThis.crypto.getRandomValues(b);
    for (const x of b) out += alphabet[x % alphabet.length];
  } catch { for (let i = 0; i < n; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)]; }
  return out;
}

// ───── قفل سراسری کیف پول (معادل BEGIN IMMEDIATE نسخهٔ ۳۲) ─────
const LOCK_TTL = 20;      // ثانیه؛ اگر پردازشی وسط کار بمیرد، قفل خودش آزاد می‌شود
const LOCK_TRIES = 120;   // حدود ۱۲ ثانیه انتظار

async function acquire(tok) {
  for (let i = 0; i < LOCK_TRIES; i++) {
    const now = epoch();
    const rows = await ret(
      "INSERT INTO mk_locks(key,token,until) VALUES('wallet',:t,:u) ON CONFLICT(key) DO UPDATE SET token=:t,until=:u WHERE mk_locks.until<:now RETURNING key",
      { t: tok, u: now + LOCK_TTL, now });
    if (rows.length) return true;
    await sleep(100);
  }
  return false;
}
async function release(tok) { await run("DELETE FROM mk_locks WHERE key='wallet' AND token=:t", { t: tok }); }

/**
 * اجرای یک عملیات مالی «همه‌یا‌هیچ». fn یک شیء t می‌گیرد؛ هر تغییری که با t.undo ثبت شود
 * در صورت خطا به‌ترتیب معکوس برگردانده می‌شود. عملیات در mk_ops ثبت می‌شود تا اگر پردازش وسط کار قطع شد،
 * مالک بتواند «عملیات نیمه‌تمام» را ببیند (گزارش مغایرت).
 */
export async function withTx(kind, fn, info = '') {
  const tok = token();
  if (!(await acquire(tok))) throw new Error('wallet busy');
  const undo = [];
  const t = { undo: f => undo.push(f) };
  let opId = null;
  try {
    const [op] = await ret("INSERT INTO mk_ops(kind,info,state,created_at) VALUES(:k,:i,'open',:c) RETURNING id", { k: kind, i: String(info).slice(0, 200), c: nowIso() });
    opId = op?.id ?? null;
    const result = await fn(t);
    if (opId != null) await run("UPDATE mk_ops SET state='done' WHERE id=:id", { id: opId });
    return result;
  } catch (e) {
    for (const f of undo.reverse()) { try { await f(); } catch { /* ادامه برای بقیهٔ برگشت‌ها */ } }
    if (opId != null) { try { await run("UPDATE mk_ops SET state='rolled_back' WHERE id=:id", { id: opId }); } catch { /* نادیده */ } }
    throw e;
  } finally {
    await release(tok);
  }
}
