// میزبان راه‌دور: ربات مادر (روی Telegram Serverless) برای ساخت/روشن/خاموش/حذف ربات‌های فرزند
// به میزبان Cloudflare دستور می‌دهد. (Serverless فقط وب‌هوک ربات خودش را می‌پذیرد؛ فرزندها باید جای دیگر اجرا شوند.)
// مخزن خصوصی است و صاحب پروژه خواسته کلید داخل فایل بماند. کلید = sha256(MASTER_KEY + ':host').
import { fetch } from 'sdk';

export const HOST_URL = 'https://saghi-bot-factory.soroshsamad.workers.dev';
export const HOST_KEY = '2c4fe74c66e844fa68f8f864a8dad2f667dd8208fb141da1f3c998407629de37';

// در آزمون‌های آفلاین قدیمی (بدون میزبان) با SAGHI_NO_REMOTE=1 خاموش می‌شود؛ روی Serverless هرگز تنظیم نیست.
export const remoteEnabled = () => !(typeof process !== 'undefined' && process.env && process.env.SAGHI_NO_REMOTE);

async function call(op, body) {
  let res, j;
  try {
    res = await fetch(HOST_URL + '/host/' + op, { method: 'POST', headers: { authorization: 'Bearer ' + HOST_KEY, 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });
    j = await res.json();
  } catch (e) { throw new Error('ارتباط با میزبان ربات‌ها برقرار نشد؛ کمی بعد دوباره تلاش کن.'); }
  if (!j || !j.ok) { const e = new Error((j && j.error) || 'خطای میزبان ربات‌ها'); if (j && j.debug) e.debug = j.debug; throw e; }
  return j.result;
}

const chains = new Map();
const lock = async (key, fn) => {
  const prev = chains.get(key) || Promise.resolve();
  const next = prev.catch(() => {}).then(fn);
  chains.set(key, next);
  try { return await next; } finally { if (chains.get(key) === next) chains.delete(key); }
};

export const remoteHost = {
  apiBase: 'https://api.telegram.org',
  lock,
  provision: (id, cfg) => call('provision', { id, cfg }),
  start: id => call('start', { id }),
  stop: id => call('stop', { id }),
  destroy: id => call('destroy', { id }),
  stats: id => call('stats', { id }),
  setExpiry: (id, at) => call('setExpiry', { id, at }),
  tables: id => call('tables', { id }),
  rows: (id, table, offset, limit) => call('rows', { id, table, offset, limit }),
  cfg: id => call('cfg', { id }),
  restoreCfg: (id, cfg) => call('restoreCfg', { id, cfg }),
  restoreRows: (id, table, columns, rows) => call('restoreRows', { id, table, columns, rows }),
  deliver: (id, payload) => call('deliver', { id, payload }),
  setGlobalJoin: cfg => call('gj', { cfg }),
  setWide: cfg => call('wd', { cfg }),
  setAi: cfg => call('ai', { cfg }),
  aiChat: b => call('aichat', b),
  setTier: (id, tier) => call('setTier', { id, tier }),
  setAccount: (id, creds) => call('setAccount', { id, creds }),
  accountState: id => call('accountState', { id }),
  accountLogin: (id, a) => call('accountLogin', { id, a }),
  reqStats: () => call('reqstats', {}),
  apiCreds: a => call('apicreds', { a }),
  ipClaim: (task, uid) => call('ipclaim', { task, uid }),
  ipRelease: (task, uid) => call('iprelease', { task, uid })
};
