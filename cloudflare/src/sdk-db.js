// جایگزین `sdk/db` روی SQLite داخلی Durable Object (هر ربات دیتابیس جدا دارد).
import { current } from './context.js';

// ── تعریف جدول (همان DSL که schema.js استفاده می‌کند) ──
const column = type => {
  const c = { type, pk: false, ai: false, unique: false, notNull: false, def: undefined };
  c.primaryKey = o => { c.pk = true; c.ai = !!o?.autoIncrement; return c; };
  c.unique = () => { c.isUnique = true; return c; };
  c.notNull = () => { c.isNotNull = true; return c; };
  c.default = v => { c.def = v; return c; };
  return c;
};
export const integer = () => column('INTEGER');
export const text = () => column('TEXT');
export const real = () => column('REAL');

const TABLE = Symbol('table');
export const primaryKey = o => ({ pk: o.columns.map(c => c.column) });
export const index = name => ({ on: (...c) => ({ index: name, columns: c.map(x => x.column) }) });
export function table(name, cols, extra) {
  const t = { [TABLE]: { name, cols, extras: [] } };
  for (const k of Object.keys(cols)) t[k] = { column: k };
  if (extra) t[TABLE].extras = Object.values(extra(t));
  return t;
}
export const eq = (col, value) => ({ sql: `${col.column} = ?`, params: [value] });
export const desc = col => ({ order: `${col.column} DESC` });

const literal = v => (typeof v === 'string' ? `'${v.replace(/'/g, "''")}'` : String(Number(v)));
const colDDL = (name, c, forAlter = false) => `${name} ${c.type}`
  + (c.pk && !forAlter ? ' PRIMARY KEY' + (c.ai ? ' AUTOINCREMENT' : '') : '')
  + (c.isUnique && !forAlter ? ' UNIQUE' : '')
  + (c.isNotNull && (!forAlter || c.def !== undefined) ? ' NOT NULL' : '')
  + (c.def !== undefined ? ` DEFAULT ${literal(c.def)}` : '');

/** ساخت جدول‌های نبوده و افزودن ستون‌های تازه (فقط افزایشی). */
export function migrate(sql, schema) {
  for (const t of Object.values(schema)) {
    const meta = t?.[TABLE]; if (!meta) continue;
    sql.exec(`CREATE TABLE IF NOT EXISTS ${meta.name}(${Object.entries(meta.cols).map(([n, c]) => colDDL(n, c)).concat(meta.extras.filter(x => x.pk).map(x => `PRIMARY KEY(${x.pk.join(',')})`)).join(', ')})`);
    const have = new Set(sql.exec(`PRAGMA table_info(${meta.name})`).toArray().map(r => r.name));
    for (const [n, c] of Object.entries(meta.cols)) if (!have.has(n)) sql.exec(`ALTER TABLE ${meta.name} ADD COLUMN ${colDDL(n, c, true)}`);
    for (const x of meta.extras) if (x.index) sql.exec(`CREATE INDEX IF NOT EXISTS ${x.index} ON ${meta.name}(${x.columns.join(',')})`);
  }
}

// ── SQL خام با پارامتر نام‌دار :x ──
const bindable = v => (v === undefined ? null : typeof v === 'boolean' ? Number(v) : v);
export function compile(query, params) {
  const values = [];
  const text_ = String(query).replace(/'(?:[^']|'')*'|:([A-Za-z_]\w*)/g, (m, name) => {
    if (!name) return m;
    const key = ':' + name;
    if (!params || !(key in params || name in params)) throw new Error('missing SQL parameter ' + key);
    values.push(bindable(key in params ? params[key] : params[name]));
    return '?';
  });
  return [text_, values];
}
const exec = (query, values) => current().sql.exec(query, ...values);
const rowsOf = (query, params) => exec(...compile(query, params)).toArray();
const WRITE = /^\s*(INSERT|UPDATE|DELETE|REPLACE|CREATE|DROP|ALTER)\b/i;
const readOnly = q => { if (WRITE.test(q)) throw new Error('Read query looks like a write one'); };

// ── سازندهٔ پرس‌وجو ──
const whereSql = w => (w ? { sql: ` WHERE ${w.sql}`, params: w.params.map(bindable) } : { sql: '', params: [] });
const thenable = run => ({ run: async () => run(), all: async () => run() });

function select() {
  return {
    from(t) {
      const q = { w: null, o: '', l: '' };
      const chain = {
        where(w) { q.w = w; return chain; },
        orderBy(o) { q.o = ` ORDER BY ${o.order || o.column}`; return chain; },
        limit(n) { q.l = ` LIMIT ${Math.trunc(n)}`; return chain; },
        async all() { const w = whereSql(q.w); return exec(`SELECT * FROM ${t[TABLE].name}${w.sql}${q.o}${q.l}`, w.params).toArray(); }
      };
      return chain;
    }
  };
}
function insert(t) {
  return {
    values(v) {
      const keys = Object.keys(v).filter(k => v[k] !== undefined);
      let query = `INSERT INTO ${t[TABLE].name}(${keys.join(',')}) VALUES(${keys.map(() => '?').join(',')})`;
      const params = keys.map(k => bindable(v[k]));
      const chain = {
        onConflictDoUpdate({ target, set }) {
          const ks = Object.keys(set);
          query += ` ON CONFLICT(${target.column}) DO UPDATE SET ${ks.map(k => `${k} = ?`).join(',')}`;
          params.push(...ks.map(k => bindable(set[k])));
          return chain;
        },
        returning: () => thenable(() => exec(query + ' RETURNING *', params).toArray()),
        async run() { exec(query, params).toArray(); return []; }
      };
      return chain;
    }
  };
}
function update(t) {
  return {
    set(v) {
      const keys = Object.keys(v);
      let w = null;
      const chain = {
        where(x) { w = x; return chain; },
        async run() { const wh = whereSql(w), per = Math.max(1, 90 - wh.params.length); for (let i = 0; i < keys.length; i += per) { const ks = keys.slice(i, i + per); exec(`UPDATE ${t[TABLE].name} SET ${ks.map(k => `${k} = ?`).join(',')}${wh.sql}`, [...ks.map(k => bindable(v[k])), ...wh.params]).toArray(); } } // workerd: حداکثر ۱۰۰ متغیر در هر دستور
      };
      return chain;
    }
  };
}
function remove(t) {
  let w = null;
  const chain = { where(x) { w = x; return chain; }, async run() { const wh = whereSql(w); exec(`DELETE FROM ${t[TABLE].name}${wh.sql}`, wh.params).toArray(); } };
  return chain;
}

export const db = {
  async all(q, p) { readOnly(q); return rowsOf(q, p); },
  async get(q, p) { readOnly(q); return rowsOf(q, p)[0]; },
  async values(q, p) { readOnly(q); return rowsOf(q, p).map(r => Object.values(r)); },
  async run(q, p) {
    const rows = rowsOf(q, p);
    const m = current().sql.exec('SELECT changes() AS c, last_insert_rowid() AS id').one();
    return { rows, rowsAffected: m.c, lastInsertRowid: m.id };
  },
  select, insert, update, delete: remove
};
