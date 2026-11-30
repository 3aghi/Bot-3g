// تشخیص روی پلتفرم واقعی: /probe (فقط مالک). هر فرضِ بررسی‌نشدهٔ معماری را به «✅/❌ + زمان» تبدیل می‌کند تا تصمیم‌ها بر پایهٔ واقعیت باشد.
import { api, db, fetch } from 'sdk';
import * as W from './wallet/core.js';

const results = [];
async function check(name, fn) {
  const t0 = Date.now();
  try { const note = await fn(); results.push(`✅ ${name}${note ? ' — ' + note : ''} (${Date.now() - t0}ms)`); }
  catch (e) { results.push(`❌ ${name} — ${String(e?.message || e).slice(0, 110)}`); }
}
const must = (c, m) => { if (!c) throw new Error(m); };
const TEST0 = 9_000_000_001;

async function cleanup() {
  const lo = TEST0, hi = TEST0 + 9;
  for (const t of ['mk_lots', 'mk_tx', 'mk_withdrawals']) await db.run(`DELETE FROM ${t} WHERE user_id BETWEEN :a AND :b`, { ':a': lo, ':b': hi });
  await db.run('DELETE FROM mk_users WHERE user_id BETWEEN :a AND :b', { ':a': lo, ':b': hi });
  await db.run("DELETE FROM mk_deposits WHERE ref_id LIKE 'probe-%'");
  await db.run("DELETE FROM mk_ops WHERE info LIKE '% 90000000%'");
  await db.run("DELETE FROM mk_locks WHERE key='probe'");
}

export async function runProbe({ token = '' } = {}) {
  results.length = 0;
  // ── ۱) امکانات زبان/اجرا
  await check('crypto.getRandomValues', () => { const b = new Uint8Array(4); globalThis.crypto.getRandomValues(b); return 'ok'; });
  await check('atob / TextDecoder / URLSearchParams', () => { must(atob('AQID').length === 3, 'atob'); new TextDecoder().decode(new Uint8Array([65])); new URLSearchParams({ a: '1' }).toString(); });
  await check('setTimeout (انتظار ۲۰۰ms)', async () => { const t = Date.now(); await new Promise(r => setTimeout(r, 200)); return `${Date.now() - t}ms واقعی`; });
  await check('Intl/تاریخ فارسی', () => new Date().toLocaleDateString('fa-IR'));
  await check('CPU: ۳ میلیون تکرار', () => { let x = 0; for (let i = 0; i < 3e6; i++) x += i % 7; return String(x).length ? 'ok' : ''; });
  // ── ۲) دیتابیس
  await check('db.run + db.all(:name) + RETURNING', async () => {
    await db.run("INSERT OR REPLACE INTO mk_settings(key,value) VALUES('probe_k',:v)", { ':v': 'x' });
    const rows = (await db.run("UPDATE mk_settings SET value=:v WHERE key='probe_k' RETURNING key", { ':v': 'y' })).rows;
    must(Array.isArray(rows) && rows.length === 1 && rows[0].key === 'probe_k', 'RETURNING ردیف برنگرداند: ' + JSON.stringify(rows));
  });
  await check('db.get', async () => { const r = await db.get("SELECT value FROM mk_settings WHERE key=:k", { ':k': 'probe_k' }); must(r && r.value === 'y', 'get: ' + JSON.stringify(r)); });
  await check('INSERT ... ON CONFLICT DO UPDATE ... WHERE ... RETURNING (قفل CAS)', async () => {
    const q = "INSERT INTO mk_locks(key,token,until) VALUES('probe',:t,:u) ON CONFLICT(key) DO UPDATE SET token=:t,until=:u WHERE mk_locks.until<:now RETURNING key";
    const a = (await db.run(q, { ':t': 'a', ':u': 9e12, ':now': 1 })).rows;
    const b = (await db.run(q, { ':t': 'b', ':u': 9e12, ':now': 1 })).rows;
    must(a.length === 1 && b.length === 0, `انتظار 1 و 0، گرفتم ${a.length} و ${b.length}`);
  });
  await check('۱۰۰ درج پشت‌سرهم', async () => { for (let i = 0; i < 100; i++) await db.run("INSERT INTO mk_ops(kind,info,state,created_at) VALUES('probe',:i,'done','x')", { ':i': 'p' + i }); await db.run("DELETE FROM mk_ops WHERE kind='probe'"); });
  await check('ستون‌های schema.js با نام فیزیکی یکی هستند (mk_users)', async () => { const r = await db.all("PRAGMA table_info(mk_users)"); must(r.some(c => c.name === 'user_id') && r.some(c => c.name === 'ref_by'), 'PRAGMA: ' + JSON.stringify(r).slice(0, 80)); });
  // ── ۳) شبکه
  await check('fetch به api.telegram.org (بدون توکن)', async () => { const r = await fetch('https://api.telegram.org/'); return 'HTTP ' + r.status; });
  await check('fetch به toncenter.com', async () => { const r = await fetch('https://toncenter.com/api/v2/getMasterchainInfo'); const j = await r.json(); must(j.ok, 'ok=false'); return 'HTTP ' + r.status; });
  await check('fetch به tonapi.io', async () => { const r = await fetch('https://tonapi.io/v2/status'); return 'HTTP ' + r.status; });
  await check('fetch دلخواه (example.com)', async () => { const r = await fetch('https://example.com/'); return 'HTTP ' + r.status; });
  await check('fetch POST + JSON', async () => { const r = await fetch('https://httpbin.org/post', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"a":1}' }); return 'HTTP ' + r.status; });
  await check('api.getMe (ربات خود پروژه)', async () => { const me = await api.getMe(); return '@' + me.username; });
  if (token) {
    await check('ربات دیگر با توکن از طریق fetch: getMe (ایدهٔ «یک پروژه برای چند ربات»)', async () => { const r = await fetch(`https://api.telegram.org/bot${token}/getMe`); const j = await r.json(); must(j.ok, JSON.stringify(j).slice(0, 80)); return '@' + j.result.username; });
    await check('getWebhookInfo ربات دیگر', async () => { const r = await fetch(`https://api.telegram.org/bot${token}/getWebhookInfo`); const j = await r.json(); must(j.ok, 'ok=false'); return `url=${j.result.url || '(خالی)'}`; });
  } else results.push('⏭ آزمون «ربات دیگر با توکن» رد شد — برای انجامش: /probe token <توکن یک ربات آزمایشی>');
  // ── ۴) خودآزمون کیف پول روی دیتابیس واقعی (با کاربران ساختگی؛ بعدش پاک می‌شود)
  await check('خودآزمون کیف پول: واریز، ۱۰ انتقال هم‌زمان، برداشت، رد برداشت', async () => {
    await cleanup();
    try {
      const [a, b] = [TEST0, TEST0 + 1];
      await W.ensureUser(a); await W.ensureUser(b);
      await W.setSetting('min_xf_ton', '0'); await W.setSetting('xf_fee_ton', '0');
      must((await W.deposit(a, 'ton', 10 * W.NANO, 'probe-d1')) !== null, 'deposit');
      must((await W.deposit(a, 'ton', 10 * W.NANO, 'probe-d1')) === null, 'واریز تکراری پذیرفته شد');
      const res = await Promise.all(Array.from({ length: 12 }, () => W.transfer(a, b, 'ton', W.NANO)));
      const okN = res.filter(r => r[0]).length;
      must(okN === 10, `از ۱۲ انتقال هم‌زمان ${okN} موفق شد (انتظار: ۱۰) ← فرض «قفل CAS کافی است» تأیید نشد`);
      must((await W.balance(b, 'ton')) === 10 * W.NANO && (await W.balance(a, 'ton')) === 0, 'موجودی نهایی اشتباه');
      await W.setSetting('min_wd_ton', '0');
      const [ok, , wid] = await W.requestWithdraw(b, 'ton', 4 * W.NANO, 'UQ' + 'c'.repeat(46)); must(ok, 'withdraw');
      must((await W.balance(b, 'ton')) === 6 * W.NANO, 'کسر برداشت');
      must(!!(await W.decideWithdraw(wid, false)) && (await W.balance(b, 'ton')) === 10 * W.NANO, 'رد برداشت پول را برنگرداند');
      return `${okN}/12 انتقال هم‌زمان درست`;
    } finally { await cleanup(); }
  });
  await check('تمیزکاری داده‌های آزمایشی', async () => { await db.run("DELETE FROM mk_settings WHERE key='probe_k'"); await cleanup(); });
  return `🔬 <b>نتیجهٔ تشخیص روی سرور واقعی تلگرام</b>\n${'━'.repeat(16)}\n${results.join('\n')}\n${'━'.repeat(16)}\nاین متن را کامل برای من بفرست تا معماری بخش‌های بعدی را بر اساس نتیجه ببندم.`;
}
