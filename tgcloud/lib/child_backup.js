// پشتیبان داده‌ی ربات‌های فرزند در دیتابیس Telegram Serverless.
// ربات‌های فرزند روی Cloudflare اجرا می‌شوند (Serverless وب‌هوک ربات‌های دیگر را نمی‌گیرد)؛ این ماژول نسخهٔ کامل داده‌شان را
// در دیتابیس تلگرام نگه می‌دارد و در صورت از دست رفتن داده روی Cloudflare برمی‌گرداند. نسخهٔ جدید کامل نوشته و بعد فعال می‌شود.
import { all, get, run, epoch } from './wallet/sql.js';
import { host } from './factory.js';

const CHUNK = 150, MAX_ROWS = 40000;
async function ensure() {
  await run(`CREATE TABLE IF NOT EXISTS child_backup_meta (bot_id TEXT PRIMARY KEY, ver INTEGER NOT NULL DEFAULT 0, cfg TEXT NOT NULL DEFAULT '', tables TEXT NOT NULL DEFAULT '[]', rows_n INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL DEFAULT 0)`);
  await run(`CREATE TABLE IF NOT EXISTS child_backup_chunks (bot_id TEXT NOT NULL, ver INTEGER NOT NULL, tbl TEXT NOT NULL, seq INTEGER NOT NULL, cols TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (bot_id, ver, tbl, seq))`);
}
const needHost = () => host() || (() => { throw new Error('میزبان ربات‌ها فعال نیست.'); })();

export async function backupBot(botId) {
  await ensure(); const h = needHost(), id = String(botId);
  const prev = await get('SELECT ver FROM child_backup_meta WHERE bot_id=:b', { b: id });
  const ver = (prev?.ver || 0) + 1;
  const cfg = await h.cfg(id); if (!cfg) throw new Error('این ربات روی میزبان پیدا نشد.');
  const tables = await h.tables(id); let total = 0;
  try {
    for (const t of tables) {
      let off = 0, seq = 0;
      for (;;) {
        const { columns, rows } = await h.rows(id, t.name, off, CHUNK);
        if (!rows.length) break;
        total += rows.length; if (total > MAX_ROWS) throw new Error('حجم داده از سقف پشتیبان‌گیری (' + MAX_ROWS + ' ردیف) بیشتر است.');
        await run('INSERT INTO child_backup_chunks(bot_id,ver,tbl,seq,cols,data) VALUES(:b,:v,:t,:s,:c,:d)', { b: id, v: ver, t: t.name, s: seq++, c: JSON.stringify(columns), d: JSON.stringify(rows) });
        off += rows.length; if (rows.length < CHUNK) break;
      }
    }
  } catch (e) { await run('DELETE FROM child_backup_chunks WHERE bot_id=:b AND ver=:v', { b: id, v: ver }); throw e; }
  await run(`INSERT INTO child_backup_meta(bot_id,ver,cfg,tables,rows_n,updated_at) VALUES(:b,:v,:c,:t,:n,:u)
    ON CONFLICT(bot_id) DO UPDATE SET ver=:v,cfg=:c,tables=:t,rows_n=:n,updated_at=:u`, { b: id, v: ver, c: JSON.stringify(cfg), t: JSON.stringify(tables), n: total, u: epoch() });
  await run('DELETE FROM child_backup_chunks WHERE bot_id=:b AND ver<>:v', { b: id, v: ver });
  return { bot_id: id, tables: tables.length, rows: total };
}

export async function backupStatus() {
  await ensure();
  return (await all('SELECT bot_id, rows_n, updated_at FROM child_backup_meta ORDER BY updated_at DESC')).map(r => ({ bot_id: r.bot_id, rows: r.rows_n, updated_at: r.updated_at }));
}

export async function restoreBot(botId) {
  await ensure(); const h = needHost(), id = String(botId);
  const m = await get('SELECT * FROM child_backup_meta WHERE bot_id=:b', { b: id });
  if (!m) throw new Error('برای این ربات پشتیبانی ذخیره نشده است.');
  await h.restoreCfg(id, JSON.parse(m.cfg));
  let n = 0;
  for (const c of await all('SELECT tbl,seq,cols,data FROM child_backup_chunks WHERE bot_id=:b AND ver=:v ORDER BY tbl,seq', { b: id, v: m.ver })) {
    n += await h.restoreRows(id, c.tbl, JSON.parse(c.cols), JSON.parse(c.data));
  }
  return { bot_id: id, rows: n };
}

/** پشتیبان‌گیری از همهٔ ربات‌های فرزند ثبت‌شده (خطای یکی مانع بقیه نمی‌شود). */
export async function backupAll(ids) {
  const out = [];
  for (const id of ids) { try { out.push({ ok: true, ...(await backupBot(id)) }); } catch (e) { out.push({ ok: false, bot_id: String(id), error: String(e?.message || e).slice(0, 120) }); } }
  return out;
}
/** پشتیبان‌گیری تدریجی از ربات‌هایی که بیش از ۱۲ ساعت از نسخه‌شان گذشته (هر بار حداکثر limit ربات)؛ برای هر دو میزبان. */
export async function backupDue(limit = 3) {
  await ensure();
  const rows = await all("SELECT c.deploymentRef AS r FROM child_bots c LEFT JOIN child_backup_meta m ON m.bot_id=c.deploymentRef WHERE c.deploymentRef IS NOT NULL AND c.deploymentRef!='' AND COALESCE(m.updated_at,0)<:t ORDER BY COALESCE(m.updated_at,0) LIMIT :n", { t: epoch() - 43200, n: limit });
  return rows.length ? backupAll(rows.map(x => x.r)) : [];
}
export const lastBackupAt = async () => { await ensure(); return (await get('SELECT MAX(updated_at) AS t FROM child_backup_meta'))?.t || 0; };
