// واردکردن داده‌های کیف پول v32 (فقط مالک). تکرارپذیر: ردیف‌های موجود دست نمی‌خورند. شناسه‌ها حفظ می‌شوند.
import { all, get, ret } from '../wallet/sql.js';
import { err } from './guard.js';

const COLS = {
  mk_settings: ['key', 'value'],
  mk_users: ['user_id', 'ref_by', 'ton_wallet', 'memo', 'banned', 'created_at'],
  mk_lots: ['id', 'user_id', 'cur', 'amount', 'remaining', 'source', 'src_user', 'note', 'created_at', 'hold_until'],
  mk_tx: ['id', 'user_id', 'cur', 'amount', 'kind', 'ref', 'note', 'created_at'],
  mk_deposits: ['ref_id', 'user_id', 'cur', 'amount', 'memo', 'created_at'],
  mk_coupons: ['code', 'pct', 'max_uses', 'used', 'expires_at', 'active', 'created_at'],
  mk_coupon_uses: ['code', 'user_id', 'ts'],
  mk_unmatched: ['ref_id', 'amount', 'comment', 'created_at'],
  mk_withdrawals: ['id', 'user_id', 'cur', 'amount', 'fee', 'net', 'address', 'status', 'trace', 'created_at', 'decided_at']
};
const NOT_NULL_TEXT = new Set(['mk_lots.note', 'mk_tx.ref', 'mk_tx.note']);

export async function importChunk(uid, d) {
  const t = String(d.table || '');
  if (!COLS[t]) err('جدول نامعتبر است.');
  const rows = Array.isArray(d.rows) ? d.rows : err('rows لازم است.');
  if (rows.length > 150) err('حداکثر ۱۵۰ ردیف در هر بسته.');
  const cols = COLS[t];
  let inserted = 0;
  for (const r of rows) {
    const p = {};
    for (const c of cols) { let v = r[c]; if (v === undefined) v = null; if (v === null && NOT_NULL_TEXT.has(`${t}.${c}`)) v = ''; p[c] = v; }
    const list = cols.join(','), ph = cols.map(c => ':' + c).join(',');
    const sql = t === 'mk_users'
      ? `INSERT INTO mk_users(${list}) VALUES(${ph}) ON CONFLICT(user_id) DO UPDATE SET ref_by=excluded.ref_by,ton_wallet=excluded.ton_wallet,memo=excluded.memo,banned=excluded.banned,created_at=excluded.created_at WHERE mk_users.memo IS NOT excluded.memo OR mk_users.ref_by IS NOT excluded.ref_by OR mk_users.ton_wallet IS NOT excluded.ton_wallet OR mk_users.banned IS NOT excluded.banned RETURNING user_id`
      : t === 'mk_coupon_uses'
      ? `INSERT INTO mk_coupon_uses(${list}) SELECT ${ph} WHERE NOT EXISTS(SELECT 1 FROM mk_coupon_uses WHERE code=:code AND user_id=:user_id) RETURNING code`
      : `INSERT OR IGNORE INTO ${t}(${list}) VALUES(${ph}) RETURNING ${cols[0]}`;
    inserted += (await ret(sql, p)).length;
  }
  return { inserted, skipped: rows.length - inserted };
}
export async function importVerify() {
  const counts = {};
  for (const t of Object.keys(COLS)) counts[t] = Number((await get(`SELECT COUNT(*) AS n FROM ${t}`)).n);
  const sum = {};
  for (const cur of ['ton', 'stars']) sum[cur] = Number((await get("SELECT COALESCE(SUM(remaining),0) AS s FROM mk_lots WHERE cur=:c", { c: cur })).s);
  return { counts, sum_remaining: sum };
}
