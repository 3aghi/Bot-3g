// پشتیبان خودکار روزانهٔ دیتابیس ربات مادر به پیوی مالک (ساعت ۰۰:۰۰ به وقت تهران).
// Serverless تایمر ندارد: اولین فعالیت ربات بعد از ۰۰:۰۰ هر روز پشتیبان را می‌فرستد (dueTick). دیتابیس فرزندها را کرون Cloudflare می‌فرستد
// (cloudflare/src/backup.js). فایل JSON ساده است: { exported_at, kind, tables: { نام: { cols, rows } } }.
import { api, db, InputFile } from 'sdk';
import { childBots } from '../schema.js';
import { all, get, run, epoch } from './wallet/sql.js';
import { FACTORY_OWNER_ID } from './access.js';
import { host } from './factory.js';

const PART_BYTES = 6_000_000, PAGE = 400, MAX_ROWS = 120_000;
const TEHRAN = 12600; // +۳:۳۰ ثابت (مثل بقیهٔ پروژه)
/** فایل متنی برای sendDocument (هم Serverless، هم Cloudflare فقط InputFile را آپلود می‌کنند). */
export const textFile = (name, text, type = 'text/plain') => new InputFile(new TextEncoder().encode(text), name, { type });
export const tehranDay = (t = epoch()) => new Date((t + TEHRAN) * 1000).toISOString().slice(0, 10);
const kvGet = async k => (await get('SELECT value FROM mk_settings WHERE key=:k', { k }))?.value || '';
const kvSet = (k, v) => run('INSERT INTO mk_settings(key,value) VALUES(:k,:v) ON CONFLICT(key) DO UPDATE SET value=:v', { k, v: String(v) });

/** همهٔ جدول‌های دیتابیس مادر ← چند «بخش» متنی (هر بخش زیر سقف حجم تلگرام). */
export async function dumpMother() {
  const names = (await all("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\' ORDER BY name")).map(r => r.name);
  const parts = []; let cur = {}, size = 0, total = 0, cut = false;
  const flush = () => { if (Object.keys(cur).length) parts.push(cur); cur = {}; size = 0; };
  for (const t of names) {
    if (cut) break;
    let off = 0, cols = null, rows = [];
    for (;;) {
      const page = await all(`SELECT * FROM "${t.replace(/"/g, '')}" LIMIT ${PAGE} OFFSET ${off}`);
      if (!page.length) break;
      cols ||= Object.keys(page[0]);
      for (const r of page) {
        const row = cols.map(c => r[c]), s = JSON.stringify(row).length + 1;
        if (size + s > PART_BYTES && (rows.length || Object.keys(cur).length)) { if (rows.length) cur[t] = { cols, rows }; flush(); rows = []; }
        rows.push(row); size += s; total++;
        if (total >= MAX_ROWS) { cut = true; break; }
      }
      if (cut || page.length < PAGE) break; off += PAGE;
    }
    if (rows.length) cur[t] = { cols, rows };
  }
  flush();
  return { parts, tables: names.length, rows: total, truncated: cut };
}

/** داده و تنظیم هر ربات فرزند (از میزبان Cloudflare) ← یک فایل JSON برای هر ربات؛ خطای یکی مانع بقیه نمی‌شود. */
export async function dumpChildren(max = 40) {
  const h = host(); if (!h?.cfg) return { files: [], failed: 0, skipped: 'میزبان ربات‌ها فعال نیست' };
  const ids = (await db.select().from(childBots).limit(max).all()).map(b => b.deploymentRef).filter(Boolean).map(String);
  const files = []; let failed = 0;
  for (const id of ids) {
    try {
      const cfg = await h.cfg(id); if (!cfg) { failed++; continue; }
      const tables = {}; let n = 0;
      for (const t of await h.tables(id)) {
        let off = 0, cols = null; const rows = [];
        for (;;) { const r = await h.rows(id, t.name, off, 300); cols ||= r.columns; rows.push(...r.rows); n += r.rows.length; off += r.rows.length; if (r.rows.length < 300 || n > 20000) break; }
        tables[t.name] = { cols, rows };
      }
      files.push({ id, n, body: JSON.stringify({ exported_at: new Date().toISOString(), kind: 'child', bot_id: id, cfg, tables }) });
    } catch (e) { failed++; console.error('child dump', id, e?.message || e); }
  }
  return { files, failed };
}

/** ساخت و ارسال به پیوی مالک. note: متن اضافه برای کپشن. */
export async function sendMotherBackup(chatId = Number(FACTORY_OWNER_ID), note = '') {
  const d = await dumpMother(), day = tehranDay(), n = d.parts.length || 1;
  for (let i = 0; i < n; i++) {
    const body = JSON.stringify({ exported_at: new Date().toISOString(), kind: 'mother', day, part: i + 1, parts: n, tables: d.parts[i] || {} });
    await api.sendDocument({ chat_id: chatId, document: textFile(`mother_backup_${day}${n > 1 ? `_p${i + 1}` : ''}.json`, body, 'application/json'), caption: i === 0 ? `🗄 پشتیبان ربات مادر — ${day}\n${d.tables} جدول · ${d.rows} ردیف${n > 1 ? ` · ${n} فایل` : ''}${d.truncated ? '\n⚠️ حجم از سقف گذشت؛ ادامهٔ ردیف‌ها نیامد.' : ''}${note ? '\n' + note : ''}` : `بخش ${i + 1} از ${n}` });
  }
  try {
    const c = await dumpChildren(), day2 = day;
    for (const f of c.files) await api.sendDocument({ chat_id: chatId, document: textFile(`child_${f.id}_${day2}.json`, f.body, 'application/json'), caption: `🤖 پشتیبان ربات فرزند ${f.id} — ${f.n} ردیف` });
    if (c.files.length || c.failed) await api.sendMessage({ chat_id: chatId, text: `🗄 پشتیبان فرزندها: ${c.files.length} فایل${c.failed ? ` · ${c.failed} ربات ناموفق` : ''}` });
    d.children = c.files.length;
  } catch (e) { console.error('child backups', e?.message || e); }
  return d;
}

/** از dueTick: اولین فعالیت هر روز (بعد از ۰۰:۰۰ تهران) پشتیبان را می‌فرستد؛ فقط یک اجرا همزمان. */
export async function dailyBackupTick() {
  if (globalThis.__noDailyBackup) return false; // آزمون‌ها (جز test_daily_backup) روشنش نمی‌کنند
  const day = tehranDay();
  if ((await kvGet('bk_day')) === day) return false;
  const lock = Number(await kvGet('bk_lock')) || 0;
  if (lock > epoch()) return false;
  const tries = Number(await kvGet('bk_try_' + day)) || 0;
  if (tries >= 3) return false; // حداکثر ۳ تلاش در روز
  await kvSet('bk_try_' + day, tries + 1);
  await kvSet('bk_day', day); // اول «امروز» را رزرو می‌کنیم: اگر اجرا وسط کار بریده شد (سقف زمان درخواست)، پشتیبان تکراری فرستاده نشود
  await kvSet('bk_lock', epoch() + 600);
  try { await sendMotherBackup(); await kvSet('bk_lock', 0); return true; }
  catch (e) { console.error('daily backup', e?.message || e); await kvSet('bk_day', ''); await kvSet('bk_lock', epoch() + 1800); return false; } // خطا: نیم ساعت بعد دوباره (حداکثر ۳ بار)
}
