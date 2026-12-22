// شبیه‌ساز محلی SDK مربوط به Telegram Serverless (فقط برای آزمون). از node:sqlite استفاده می‌کند.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DDL } from './ddl.mjs';
let conn = null;
export function openDb(path, ddl = DDL) {
  // CI runners do not have the original Claude scratchpad directory; create the parent safely.
  mkdirSync(dirname(path), { recursive: true });
  conn = new DatabaseSync(path);
  conn.exec('PRAGMA journal_mode=WAL');
  for (const s of ddl) conn.exec(s);
  return conn;
}
const obj = r => (r ? { ...r } : r);
const WRITE_RE = /^\s*(INSERT|UPDATE|DELETE|REPLACE|CREATE|DROP|ALTER)\b/i;
const guardRead = sql => { if (WRITE_RE.test(String(sql))) throw new Error('Read query looks like a write one'); };
// مثل Serverless واقعی: all/get/values فقط خواندنی‌اند؛ نوشتن (و RETURNING) فقط با run و خروجی در rows.
export const db = {
  async all(sql, p) { guardRead(sql); return conn.prepare(sql).all(p || {}).map(obj); },
  async get(sql, p) { guardRead(sql); return obj(conn.prepare(sql).get(p || {})); },
  async run(sql, p) {
    const st = conn.prepare(sql);
    if (/\bRETURNING\b/i.test(sql)) { const rows = st.all(p || {}).map(obj); return { rowsAffected: rows.length, lastInsertRowid: 0, rows }; }
    const r = st.run(p || {}); return { rowsAffected: Number(r.changes), lastInsertRowid: Number(r.lastInsertRowid), rows: [] };
  },
  async values(sql, p) { guardRead(sql); return conn.prepare(sql).all(p || {}).map(r => Object.values(r)); }
};
export const audits = [];
db.insert = t => ({ values: v => ({ run: async () => { audits.push({ table: t.__table, ...v }); return []; } }) });
export class EndpointError extends Error {}
export class BotApiError extends Error {}
export class InputFile { constructor(data, filename, options = {}) { this.data = data; this.filename = filename; this.type = options.type; } }
export const calls = [];
let handler = async m => { throw new Error('api.' + m + ' not mocked'); };
export const setApi = h => { handler = h; };
export const api = new Proxy({}, { get: (_, m) => async p => { calls.push({ m: String(m), p }); return handler(String(m), p); } });
let fh = async () => { throw new Error('fetch not mocked'); };
let ah = async () => ({});
export const setAccount = h => { ah = h; };
export const account = (op, args) => ah(op, args);
let aih = async () => { throw new Error('AI_OFF'); };
export const setAi = h => { aih = h; };
export const ai = req => aih(req);
export const setFetch = h => { fh = h; };
export const fetch = (u, o) => fh(u, o);
export const closeDb = () => conn && conn.close();
