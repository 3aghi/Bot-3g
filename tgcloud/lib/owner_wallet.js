import * as WAL from './wallet/core.js';

// دستورهای مالک برای رسیدگی دستی به پول کاربر (واریز بی‌تطبیق، خطای ثبت پرداخت).
export async function walletCommand(command, args, actor) {
  if (command === '/wipe_legacy') { const n = await WAL.wipeLegacy(); return { text: `{ok} موجودی قدیمی تون/استارز ${n} ردیف پاک شد.`, audit: { target: 'all', detail: { wiped: n } } }; }
  const target = args[0] || '';
  if (!/^\d{5,20}$/.test(target)) return { text: '{warn} فرمت:\n/user آیدی\n/charge آیدی usd مقدار-به-دلار (عدد منفی یعنی کسر)\n/wipe_legacy (پاک‌کردن موجودی قدیمی تون/استارز همه)' };
  const uid = Number(target);
  const show = async () => { const b = await WAL.balances(uid); return WAL.usdFlag ? `💵 ${WAL.fmt('usd', b.usd)}` : `⭐ ${WAL.human('stars', b.stars)} | 💎 ${WAL.human('ton', b.ton)}`; };
  if (!(await WAL.user(uid))) return { text: '{warn} این کاربر هنوز ربات را استارت نکرده است.' };
  if (command === '/user') {
    const rows = await WAL.history(uid, 10);
    return { text: `{user} کاربر ${target}\n${await show()}\n` + (rows.map(r => `${String(r.created_at).slice(0, 16).replace('T', ' ')} | ${r.kind} | ${r.amount > 0 ? '+' : '−'}${WAL.human(r.cur, Math.abs(r.amount))}`).join('\n') || 'تراکنشی ندارد.') };
  }
  const cur = (String(args[1] || '').toLowerCase() === '$' ? 'usd' : String(args[1] || '').toLowerCase()), raw = String(args[2] || ''), minus = raw.startsWith('-');
  const units = cur === 'usd' ? WAL.toUnits('usd', minus ? raw.slice(1) : raw) : WAL.CURS.includes(cur) ? WAL.toUnits(cur, minus ? raw.slice(1) : raw) : null;
  if (!units) return { text: '{warn} فرمت: /charge آیدی usd مقدار' };
  if (!(await WAL.adminAdjust(uid, cur, minus ? -units : units, Number(actor)))) return { text: '{err} موجودی کاربر برای کسر کافی نیست.' };
  return { text: `{ok} انجام شد.\nکاربر ${target}: ${await show()}`, audit: { target, detail: { cur, units: minus ? -units : units } } };
}
