// اجرای همان سناریو روی پورت JS کیف پول و چاپ خروجی JSON با همان قالب run_py.py
import { readFileSync } from 'node:fs';
import { rmSync, existsSync } from 'node:fs';
let OFF = 0; const BASE = 1_800_000_000_000; Date.now = () => BASE + OFF * 1000;
const { openDb, db } = await import('./mock-sdk.mjs');
const W = await import('../tgcloud/lib/wallet/core.js');
const [scenarioPath, dbPath] = process.argv.slice(2);
for (const s of ['', '-wal', '-shm']) if (existsSync(dbPath + s)) rmSync(dbPath + s);
openDb(dbPath);
const ops = JSON.parse(readFileSync(scenarioPath, 'utf8'));
const res = [];
const daysLeft = h => (h ? Math.round((h - Date.now() / 1000) / 86400) : 0);
const normHold = x => Array.isArray(x) ? x.map(normHold) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, k === 'hold' ? daysLeft(v) : normHold(v)])) : x;
const rowsOf = async (q, drop = []) => (await db.all(q)).map(r => Object.fromEntries(Object.entries(r).filter(([k]) => !drop.includes(k)).map(([k, v]) => [k, k === 'hold_until' ? daysLeft(v) : v])));
const err = async f => { try { return await f(); } catch (e) { return 'ERR:' + e.message; } };
for (let i = 0; i < ops.length; i++) {
  const o = ops[i]; let r;
  try {
    switch (o.op) {
      case 'tick': OFF += o.days * 86400; r = null; break;
      case 'to_units': r = W.toUnits(o.cur, o.x); break;
      case 'fmt': r = [W.tonStr(o.u), W.human('ton', o.u), W.human('stars', o.u), W.fmt('ton', o.u, false)]; break;
      case 'norm_price': r = await err(() => W.normPrice(o.cur, o.x)); break;
      case 'setting_set': await W.setSetting(o.k, o.v); r = null; break;
      case 'ensure': r = await W.ensureUser(o.uid, o.ref); break;
      case 'deposit': r = await W.deposit(o.uid, o.cur, o.amt, o.ref); break;
      case 'transfer': r = await W.transfer(o.frm, o.to, o.cur, o.amt); break;
      case 'spend': r = await W.spend(o.uid, o.cur, o.amt, 'n', 'r'); break;
      case 'refund': { const used = res[o.spend_idx]; r = used ? await W.refund(o.uid, ops[o.spend_idx].cur, used) : 'skip'; break; }
      case 'adjust': r = await W.adminAdjust(o.uid, o.cur, o.delta, o.by); break;
      case 'withdraw': r = await W.requestWithdraw(o.uid, o.cur, o.amt, o.addr); break;
      case 'decide': {
        const p = await W.pendingWithdrawals();
        if (!p.length) r = 'none';
        else { const d = await W.decideWithdraw(p[o.nth % p.length].id, o.approve); if (d) { const { created_at, decided_at, ...rest } = d; r = rest; } else r = null; }
        break;
      }
      case 'ban': await W.setBanned(o.uid, o.v); r = null; break;
      case 'coupon_save': r = await err(() => W.couponSave(o.code, o.pct, o.max_uses, o.expires, o.active)); break;
      case 'coupon_use': r = await W.couponUse(o.code, o.uid); break;
      case 'coupon_release': await W.couponRelease(o.code, o.uid); r = null; break;
      case 'coupon_check': r = await err(() => W.couponCheck(o.code, o.uid)); break;
      case 'coupon_delete': await W.couponDelete(o.code); r = null; break;
      case 'unmatched': r = await W.unmatched(o.ref, o.amt, o.comment); break;
      case 'set_tier_plans': r = await err(async () => { await W.setTierPlans(o.kind, o.tier, o.items); return 'ok'; }); break;
      case 'plans': {
        const q = await W.quote(o.kind, o.tier, o.days);
        r = { opts: await W.planOptions(o.kind, o.tier), renew: await W.planOptions(o.kind, o.tier, true), quote: q, days: await W.planDaysFor(o.kind), free: await W.freeDays(o.kind) };
        break;
      }
      case 'query': {
        const lk = await W.starsLock(o.uid); lk.next_unlock = daysLeft(lk.next_unlock);
        r = { bal: (({ ton, stars }) => ({ ton, stars }))(await W.balances(o.uid)), lock: lk, hdr: (b => `⭐${b.stars} 💎${W.tonStr(b.ton)}`)(await W.balances(o.uid)), ref: await W.referralStats(o.uid),
          hist: (await W.history(o.uid, 5)).map(({ created_at, id, ...h }) => h) };
        break;
      }
      default: throw new Error('unknown op ' + o.op);
    }
  } catch (e) { r = 'EXC:' + e.constructor.name + ':' + e.message; }
  res.push(r === undefined ? null : normHold(r));
}
const sortKeys = x => Array.isArray(x) ? x.map(sortKeys) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map(k => [k, sortKeys(x[k])])) : x;
const withdrawals = (await rowsOf('SELECT * FROM mk_withdrawals ORDER BY id', ['created_at', 'decided_at'])).map(w => ({ ...w, trace: JSON.parse(w.trace).map(t => ({ ...t, hold: daysLeft(t.hold) })) }));
const dump = {
  users: await rowsOf('SELECT user_id,ref_by,ton_wallet,banned FROM mk_users ORDER BY user_id'),
  lots: await rowsOf('SELECT * FROM mk_lots ORDER BY id', ['created_at']),
  tx: await rowsOf('SELECT * FROM mk_tx ORDER BY id', ['created_at']),
  deposits: await rowsOf('SELECT ref_id,user_id,cur,amount,memo FROM mk_deposits ORDER BY ref_id'),
  coupons: await rowsOf('SELECT code,pct,max_uses,used,expires_at,active FROM mk_coupons ORDER BY code'),
  coupon_uses: await rowsOf('SELECT code,user_id FROM mk_coupon_uses ORDER BY code,user_id'),
  unmatched: await rowsOf('SELECT ref_id,amount,comment FROM mk_unmatched ORDER BY ref_id'),
  withdrawals,
  settings: (await rowsOf('SELECT key,value FROM mk_settings ORDER BY key')).filter(r => W.DEFAULTS[r.key] !== r.value).map(r => r.key.startsWith('tpl:') ? { ...r, value: JSON.parse(r.value) } : r),
  totals: await W.totals()
};
const open = await W.openOps(0);
console.log(JSON.stringify(sortKeys({ results: res, dump, openOps: open.length })));
