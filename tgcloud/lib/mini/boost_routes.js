// بازار بوست (مینی‌اپ): خریدار در «بازار»، کاربر پرمیوم در «درآمد»، تنظیمات مالک در «مدیریت».
import { api } from 'sdk';
import * as W from '../wallet/core.js';
import * as B from '../boost.js';
import { all, get, run, ret, epoch, nowIso } from '../wallet/sql.js';
import { guard, ownerOnly, err, audit, tell, esc, OWNER } from './guard.js';

const hum = (cur, u) => (cur === 'ton' ? Number(u) / W.NANO : Number(u));
const chanName = x => { const m = /^(?:https?:\/\/t\.me\/|@)?([A-Za-z][A-Za-z0-9_]{4,31})\/?$/.exec(String(x || '').trim()); return m ? '@' + m[1] : ''; };
const orderView = o => ({
  id: o.id, chat: o.chat_user, title: o.chat_title, days: Number(o.days), qty: Number(o.qty), filled: Number(o.filled), refunded: Number(o.refunded), cur: o.cur,
  price: hum(o.cur, o.price), payout: hum(o.cur, o.payout), paid: hum(o.cur, o.paid), status: o.status, expire_at: Number(o.expire_at), link: 'https://t.me/boost/' + String(o.chat_user).slice(1)
});

async function folders() {
  const out = [];
  for (const d of B.FOLDERS) {
    const f = { days: d };
    for (const cur of W.CURS) { const p = await B.priceOf(d, cur); f[cur] = p ? { price: hum(cur, p.price), tax: p.tax } : null; }
    out.push(f);
  }
  return out;
}

export async function boostGet(ctx) {
  const { uid } = await guard(ctx);
  const enabled = await B.on(), comm = await B.commission();
  if (enabled) { try { await B.expireOrders(uid); await B.sweep(6); } catch { /* بررسی بعدی */ } }
  const now = epoch();
  const mine = (await all('SELECT * FROM mk_boost_orders WHERE user_id=:u ORDER BY id DESC LIMIT 30', { u: uid })).map(orderView);
  const open = enabled ? (await all("SELECT * FROM mk_boost_orders WHERE status='open' AND user_id<>:u AND expire_at>:n AND qty-filled-refunded>0 ORDER BY id DESC LIMIT 40", { u: uid, n: now })).map(o => ({ ...orderView(o), left: Number(o.qty) - Number(o.filled) - Number(o.refunded) })) : [];
  const slots = (await all("SELECT s.id,s.status,s.ends,o.chat_user,o.days,o.cur,o.payout FROM mk_boost_slots s JOIN mk_boost_orders o ON o.id=s.order_id WHERE s.user_id=:u ORDER BY s.id DESC LIMIT 30", { u: uid })).map(s => ({ id: s.id, status: s.status, ends: Number(s.ends), chat: s.chat_user, days: Number(s.days), cur: s.cur, payout: hum(s.cur, s.payout) }));
  return { enabled, comm, now, folders: await folders(), mine, open, slots };
}

export async function boostOrder(ctx, _q, d) {
  const { uid } = await guard(ctx, true);
  if (!(await B.on())) err('بازار بوست الان خاموش است.');
  const days = Number(d.days), qty = Number(d.qty), cur = String(d.cur || '');
  if (!B.FOLDERS.includes(days)) err('پوشهٔ بوست نامعتبر است.');
  if (!Number.isInteger(qty) || qty < 1 || qty > 100) err('تعداد بوست باید بین ۱ تا ۱۰۰ باشد.');
  if (!W.CURS.includes(cur)) err('ارز نامعتبر است.');
  const chat = chanName(d.chat);
  if (!chat) err('کانال را مثل @name وارد کن (فقط کانال/گروه عمومی).');
  const p = await B.priceOf(days, cur);
  if (!p) err('این پوشه با این ارز قیمت ندارد.');
  let info, me;
  try { info = await api.getChat({ chat_id: chat }); me = await api.getMe(); } catch { err('کانال پیدا نشد؛ نام را بررسی کن.'); }
  const st = async id => { try { const m = await api.getChatMember({ chat_id: info.id, user_id: id }); return typeof m.status === 'object' ? m.status.value : m.status; } catch { return ''; } };
  if (!['creator', 'administrator'].includes(await st(uid))) err('فقط مالک یا ادمین کانال می‌تواند بوست بخرد.');
  if ((await st(me.id)) !== 'administrator') err('اول ربات کارخانه را ادمین کانال کن تا بوست‌ها را بتواند بررسی کند.');
  const comm = await B.commission();
  const t = B.totalOf(p.price, p.tax, qty, cur);
  const used = await W.spend(uid, cur, t.total, `بوست ${chat} × ${qty}`, 'boost');
  if (!used) err('موجودی کیف پول کافی نیست.');
  const now = epoch();
  try {
    await run("INSERT INTO mk_boost_orders(user_id,chat_id,chat_user,chat_title,days,qty,cur,price,payout,paid,filled,refunded,status,created,expire_at) VALUES(:u,:ci,:cu,:ct,:d,:q,:c,:p,:po,:pd,0,0,'open',:n,:e)",
      { u: uid, ci: String(info.id), cu: chat, ct: String(info.title || chat).slice(0, 80), d: days, q: qty, c: cur, p: p.price, po: B.payoutOf(p.price, comm), pd: t.total, n: now, e: now + B.ORDER_TTL });
  } catch (e) { await W.refund(uid, cur, used); err('ثبت سفارش ناموفق بود؛ پولت برگشت.'); }
  await audit(uid, 'boost_order', null, `${chat} ${days}d x${qty} ${cur} ${t.total}`);
  return { ok: true };
}

export async function boostCancel(ctx, _q, d) {
  const { uid } = await guard(ctx, true);
  const o = await get('SELECT * FROM mk_boost_orders WHERE id=:i AND user_id=:u', { i: Number(d.id) || 0, u: uid });
  if (!o) err('سفارش پیدا نشد.');
  if (o.status !== 'open') err('این سفارش بسته شده است.');
  const amt = await B.refundOpen(o.id);
  return { ok: true, refunded: hum(o.cur, amt), cur: o.cur };
}

export async function boostClaim(ctx, _q, d) {
  const { uid } = await guard(ctx, true);
  if (!(await B.on())) err('بازار بوست الان خاموش است.');
  const id = Number(d.id) || 0, now = epoch();
  const o = await get("SELECT * FROM mk_boost_orders WHERE id=:i AND status='open' AND expire_at>:n", { i: id, n: now });
  if (!o) err('این سفارش دیگر باز نیست.');
  if (Number(o.user_id) === uid) err('برای کانال خودت نمی‌توانی بوست ثبت کنی.');
  if (await get("SELECT id FROM mk_boost_slots WHERE order_id=:o AND user_id=:u AND status<>'broken'", { o: id, u: uid })) err('برای این سفارش قبلاً بوست ثبت کرده‌ای.');
  const ends = now + Number(o.days) * 86400;
  let list;
  try { list = await B.boostsOf(o.chat_id, uid); } catch { err('بررسی بوست ممکن نشد؛ کمی بعد دوباره تلاش کن.'); }
  const used = new Set((await all("SELECT boost_id FROM mk_boost_slots WHERE status<>'broken'")).map(r => String(r.boost_id)));
  const b = list.find(x => !used.has(x.id) && x.add >= Number(o.created) && x.exp >= ends);
  if (!b) {
    const any = list.find(x => !used.has(x.id) && x.add >= Number(o.created));
    err(any ? `پرمیوم/بوستت باید تا پایان قرارداد (${o.days} روز) فعال بماند.` : 'بوستی از طرف تو در این کانال پیدا نشد؛ اول از لینک بوست، بوست بزن (فقط بوست جدید بعد از ثبت سفارش حساب می‌شود).');
  }
  const got = await ret('UPDATE mk_boost_orders SET filled=filled+1 WHERE id=:i AND status=\'open\' AND filled+refunded<qty RETURNING id', { i: id });
  if (!got.length) err('ظرفیت این سفارش پر شد.');
  await run("INSERT INTO mk_boost_slots(order_id,user_id,boost_id,starts,ends,exp,status,removed_at,chk) VALUES(:o,:u,:b,:s,:e,:x,'active',0,:s)", { o: id, u: uid, b: b.id, s: now, e: ends, x: b.exp });
  await audit(uid, 'boost_claim', id, '');
  return { ok: true, ends };
}

// ───── مالک ─────
async function adminState() {
  const [st] = await all("SELECT (SELECT COUNT(*) FROM mk_boost_orders) AS orders,(SELECT COUNT(*) FROM mk_boost_slots WHERE status='active') AS active,(SELECT COUNT(*) FROM mk_boost_slots WHERE status='paid') AS paid,(SELECT COUNT(*) FROM mk_boost_slots WHERE status='broken') AS broken");
  return { on: await B.on(), comm: await B.commission(), folders: await folders(), stats: { orders: Number(st.orders), active: Number(st.active), paid: Number(st.paid), broken: Number(st.broken) } };
}
export async function boostAdminGet(ctx) { const { uid } = await guard(ctx); ownerOnly(uid); return adminState(); }
export async function boostAdminPost(ctx, _q, b) {
  const { uid } = await guard(ctx, true); ownerOnly(uid);
  if (b.action === 'toggle') await W.setSetting('boost_on', b.on ? '1' : '0');
  else if (b.action === 'set') {
    const comm = Number(b.comm);
    if (!(comm >= 0 && comm <= 90)) err('کمیسیون باید بین ۰ تا ۹۰ درصد باشد.');
    await W.setSetting('boost_comm', String(comm));
    for (const f of b.folders || []) {
      if (!B.FOLDERS.includes(Number(f.days))) continue;
      for (const cur of W.CURS) {
        const v = String(f[cur + '_price'] ?? '').trim(), tx = Number(f[cur + '_tax'] || 0);
        if (v !== '' && !(W.toUnits(cur, v) > 0)) err(`قیمت ${cur === 'ton' ? 'گرام' : 'استارز'} پوشهٔ ${f.days} روزه نامعتبر است (استارز فقط عدد صحیح).`);
        if (!(tx >= 0 && tx <= 100)) err('مالیات باید بین ۰ تا ۱۰۰ درصد باشد.');
        await W.setSetting(`boost:${f.days}:${cur}:price`, v); await W.setSetting(`boost:${f.days}:${cur}:tax`, String(tx));
      }
    }
  } else err('عمل نامعتبر.');
  await audit(uid, 'boost_' + b.action, null, '');
  return adminState();
}
