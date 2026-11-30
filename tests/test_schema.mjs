// تطبیق ستون‌های schema.js (DSL) با DDL آزمون و SQL خام استفاده‌شده در کد.
import assert from 'node:assert/strict';
const { openDb } = await import('./mock-sdk.mjs');
const S = await import('../tgcloud/schema.js');
const conn = openDb('/tmp/claude-0/-home-claude/bd378857-6767-51be-a188-7a68bfe98591/scratchpad/schema.db');
let n = 0;
for (const t of Object.values(S).filter(x => x.__table && x.__table.startsWith('mk_'))) {
  const real = conn.prepare(`PRAGMA table_info(${t.__table})`).all().map(r => r.name).sort();
  assert.deepEqual([...t.cols].sort(), real, `ستون‌های ${t.__table}`);
  n++;
}
console.log(`  ✓ ${n} جدول mk_* در schema.js دقیقاً با DDL/SQL خام هم‌نام‌اند`);
