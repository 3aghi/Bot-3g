// ری‌اکشن بازار مینی‌اپ (معادل factory_react.py): معمولی، پرمیوم و خودکار. قیمت هر ۱۰۰ ری‌اکشن: rx:<mode>:<ton|stars>.
// ری‌اکشن را اکانت‌های واردشدهٔ ربات‌های سلف می‌زنند (هر اکانت یک‌بار روی هر پست)؛ پرمیوم فقط با اکانت‌های پرمیوم.
// ری‌اکشن‌های موجود روی پست هم با یکی از همین اکانت‌ها خوانده می‌شود. حالت خودکار: ربات مادر باید ادمین کانال باشد تا پست جدید را ببیند.
import { api } from 'sdk';
import * as W from '../wallet/core.js';
import { ret, nowIso, all } from '../wallet/sql.js';
import * as F from '../factory.js';
import * as R from '../react_core.js';
import { guard, err, audit, tell, esc, OWNER } from './guard.js';

const MODES = [['normal', 'ری‌اکشن معمولی', 'روی یک پست مشخص؛ هر اکانت فقط یک ری‌اکشن می‌زند.'],
  ['premium', 'ری‌اکشن پرمیوم', 'ری‌اکشن پرمیوم روی یک پست؛ ربات ری‌اکشن‌های پست را می‌خواند و تو یکی را انتخاب می‌کنی.'],
  ['auto', 'ری‌اکشن خودکار', 'روی هر پست جدید کانال خودکار ری‌اکشن می‌زند تا تعداد پست‌ها تمام شود.']];

export async function reactGet(ctx) {
  const { uid } = await guard(ctx);
  const modes = [];
  for (const [id, name, desc] of MODES) {
    const p = { ton: (await R.per100(id, 'ton')) / W.NANO, stars: await R.per100(id, 'stars') };
    if (p.ton || p.stars) modes.push({ id, name, desc, per100: p });
  }
  const accs = await R.pool();
  const prem = accs.filter(a => a.premium).length;
  const orders = (await all('SELECT id,chat_id,username,emoji,per_post,posts_total,posts_left,status,cur,paid,created_at FROM rx_auto WHERE user_id=:u ORDER BY id DESC LIMIT 20', { u: uid }))
    .map(o => ({ id: o.id, mode: 'auto', channel: o.username, emoji: o.emoji, per_post: o.per_post, posts_total: o.posts_total, posts_left: o.posts_left, status: o.status, cur: o.cur, paid: o.paid, at: o.created_at }));
  return { enabled: modes.length > 0, modes, basic: R.BASIC, capacity: { accounts: accs.length, premium: prem }, orders,
    note: accs.length ? '' : 'ری‌اکشن از اکانت‌های واردشدهٔ سلف‌سازها زده می‌شود و هنوز اکانتی به استخر وصل نیست؛ سفارش‌گیری با اولین اکانت شروع می‌شود.' };
}

/** پست را با یکی از اکانت‌ها می‌خواند و ری‌اکشن‌های موجودش را برمی‌گرداند. */
export async function reactProbe(ctx, _q, b) {
  await guard(ctx, true);
  const mode = String(b.mode || '');
  if (mode !== 'normal' && mode !== 'premium') err('این حالت نیاز به بررسی پست ندارد.');
  const m = R.LINK.exec(String(b.target || '').trim());
  if (!m) err('لینک پست درست نیست (مثل https://t.me/mychannel/123).');
  const accs = await R.pool();
  if (!accs.length) err('ظرفیت ری‌اکشن فعلاً صفر است (هنوز اکانتی از سلف‌سازها وصل نشده).');
  const prem = accs.filter(a => a.premium);
  if (mode === 'premium' && !prem.length) err('هنوز اکانت پرمیومی در استخر نیست؛ ری‌اکشن پرمیوم فعلاً ممکن نیست.');
  let out = null;
  for (const a of (mode === 'premium' ? prem : accs).slice(0, 3)) {
    try { out = await R.timeout(F.host().deliver(a.deploymentRef, { probe: { chat: m[1], msg: Number(m[2]) } }), 25000); break; } catch { /* اکانت بعدی */ }
  }
  if (!out) err('پست خوانده نشد؛ کانال باید عمومی و لینک پست درست باشد.');
  const alt = await R.altOf((out.custom || []).map(x => x.id));
  return { plain: (out.plain || []).map(x => ({ e: x.e, count: x.count })), custom: (out.custom || []).map(x => ({ id: x.id, alt: alt[x.id] || '★', count: x.count })), accounts: accs.length, premium_accounts: prem.length };
}

async function refundPart(uid, cur, used, amt) {
  if (amt > 0) { try { await W.refund(uid, cur, R.takeFrom(used, amt)); } catch { /* مالک دستی */ } }
}
const logOrder = (uid, title, cur, amount, field, status, result) => ret("INSERT INTO shop_orders(user_id,bot_id,product_id,title,cur,amount,field,status,result,trace,created_at,done_at) VALUES(:u,0,0,:t,:c,:a,:f,:s,:r,'[]',:at,:at) RETURNING *",
  { u: uid, t: title, c: cur, a: amount, f: field, s: status, r: result, at: nowIso() });

export async function reactOrder(ctx, _q, b) {
  const { uid } = await guard(ctx, true);
  const mode = String(b.mode || '');
  if (!['normal', 'premium', 'auto'].includes(mode)) err('حالت نامعتبر است.');
  const cur = String(b.cur || ''); if (!W.CURS.includes(cur)) err('ارز نامعتبر است.');
  const base = await R.per100(mode, cur); if (!base) err('این ارز برای این حالت فعال نیست.');
  const count = Math.floor(Number(b.count) || 0); if (count < 1) err('تعداد را وارد کن.');
  const accs = await R.pool();
  if (!accs.length) err('ظرفیت ری‌اکشن فعلاً صفر است (هنوز اکانتی از سلف‌سازها وصل نشده)؛ هزینه‌ای کم نشد.');
  const usable = mode === 'premium' ? accs.filter(a => a.premium) : accs;
  if (mode === 'premium' && !usable.length) err('هنوز اکانت پرمیومی در استخر نیست.');
  if (count > usable.length) err(`حداکثر ${usable.length} ری‌اکشن (به تعداد اکانت‌های آماده) برای هر پست ممکن است.`);

  if (mode === 'auto') return autoOrder(uid, b, cur, base, count);

  const m = R.LINK.exec(String(b.target || '').trim());
  if (!m) err('لینک پست درست نیست (مثل https://t.me/mychannel/123).');
  const reaction = { chat: m[1], msg: Number(m[2]) };
  let label;
  if (mode === 'premium') { if (!/^\d{5,25}$/.test(String(b.emoji || ''))) err('اول ری‌اکشن پرمیوم را انتخاب کن.'); reaction.custom = String(b.emoji); label = '★'; }
  else { if (!R.BASIC.includes(b.emoji)) err('اول ری‌اکشن را انتخاب کن.'); reaction.emoji = b.emoji; label = b.emoji; }
  const price = Math.ceil(base * count / 100); if (!(price > 0)) err('مبلغ نامعتبر است.');
  const used = await W.spend(uid, cur, price, `ری‌اکشن ${count}`, 'react');
  if (!used) err(`موجودی کافی نیست؛ ${W.human(cur, price)} لازم است.`);
  const ok = await R.runReact(usable, count, reaction);
  const back = ok >= count ? 0 : Math.floor(price * (count - ok) / count);
  await refundPart(uid, cur, used, back);
  const paid = price - back;
  const [order] = await logOrder(uid, `ری‌اکشن ${label} × ${ok}`, cur, paid, `${m[1]}/${m[2]}`, ok === 0 ? 'refunded' : 'delivered', `${ok} از ${count} ری‌اکشن زده شد`);
  await audit(uid, 'mini_react_order', 0, `${mode} ${m[1]}/${m[2]} ${ok}/${count} ${cur} ${paid}`);
  if (ok === 0) err('هیچ ری‌اکشنی زده نشد (پست پیدا نشد یا اکانت‌ها محدودند)؛ کل هزینه برگشت.');
  await tell(OWNER, `❤️ ری‌اکشن #${order.id}: ${ok}/${count} روی ${esc(m[1])}/${m[2]} · ${W.human(cur, paid)}`);
  return { id: order.id, done: ok, count };
}

async function autoOrder(uid, b, cur, base, count) {
  const m = R.CHAN.exec(String(b.target || '').trim());
  if (!m) err('کانال را مثل @mychannel بده.');
  const posts = Math.floor(Number(b.posts) || 0);
  if (posts < 1 || posts > 1000) err('تعداد پست بین ۱ تا ۱۰۰۰ باشد.');
  if (!R.BASIC.includes(b.emoji)) err('اول ری‌اکشن را انتخاب کن.');
  let chat; try { chat = await api.getChat({ chat_id: '@' + m[1] }); } catch { err('کانال پیدا نشد؛ باید عمومی باشد و ربات مادر داخل آن باشد.'); }
  if (chat.type !== 'channel') err('این آدرس کانال نیست.');
  let mem; try { mem = await api.getChatMember({ chat_id: chat.id, user_id: (await api.getMe()).id }); } catch { err('ربات مادر به کانال دسترسی ندارد.'); }
  if (mem.status !== 'administrator') err('اول ربات مادر را در کانالت ادمین کن تا پست‌های جدید را ببیند.');
  const total = count * posts, price = Math.ceil(base * total / 100); if (!(price > 0)) err('مبلغ نامعتبر است.');
  const used = await W.spend(uid, cur, price, `ری‌اکشن خودکار ${total}`, 'react-auto');
  if (!used) err(`موجودی کافی نیست؛ ${W.human(cur, price)} لازم است.`);
  let row;
  try {
    [row] = await ret("INSERT INTO rx_auto(user_id,chat_id,username,emoji,per_post,posts_total,posts_left,cur,paid,trace,status,created_at) VALUES(:u,:c,:n,:e,:pp,:pt,:pt,:cur,:paid,:tr,'active',:at) RETURNING id",
      { u: uid, c: chat.id, n: chat.username || m[1], e: b.emoji, pp: count, pt: posts, cur, paid: price, tr: JSON.stringify(used), at: nowIso() });
    if (!row) throw new Error('not stored');
  } catch { await W.refund(uid, cur, used); err('ثبت سفارش ناموفق بود؛ هزینه برگشت.'); }
  await audit(uid, 'mini_react_auto', 0, `${m[1]} ${posts}x${count} ${cur} ${price}`);
  await tell(OWNER, `🔁 ری‌اکشن خودکار #${row.id}: @${esc(m[1])} · ${posts} پست × ${count} · ${W.human(cur, price)}`);
  return { id: row.id, posts, count };
}

/** هندلر پست جدید کانال (channel_post): برای سفارش‌های خودکار فعال ری‌اکشن می‌زند. */
export async function onChannelPost(post) {
  const chatId = post?.chat?.id; if (!chatId || !post.message_id) return;
  const rows = await all("SELECT * FROM rx_auto WHERE chat_id=:c AND status='active' AND posts_left>0 ORDER BY id LIMIT 10", { c: chatId });
  for (const o of rows) {
    const [claimed] = await ret("UPDATE rx_auto SET posts_left=posts_left-1 WHERE id=:id AND posts_left>0 AND status='active' RETURNING *", { id: o.id });
    if (!claimed) continue;
    const accs = await R.pool();
    const ok = accs.length ? await R.runReact(accs, o.per_post, { chat: o.username, msg: post.message_id, emoji: o.emoji }) : 0;
    const back = Math.min(Math.floor(o.paid * (o.per_post - ok) / (o.posts_total * o.per_post)), Math.max(0, o.paid - o.refunded));
    const trace = JSON.parse(claimed.trace || '[]');
    if (back > 0) { try { await W.refund(o.user_id, o.cur, R.takeFrom(trace, back)); await ret('UPDATE rx_auto SET refunded=refunded+:b, trace=:t WHERE id=:id RETURNING id', { b: back, t: JSON.stringify(R.remainder(trace, back)), id: o.id }); } catch { /* مالک دستی */ } }
    await ret('UPDATE rx_auto SET done_reacts=done_reacts+:k WHERE id=:id RETURNING id', { k: ok, id: o.id });
    if (claimed.posts_left <= 0) {
      await ret("UPDATE rx_auto SET status='done' WHERE id=:id RETURNING id", { id: o.id });
      const tot = (claimed.done_reacts || 0) + ok;
      await tell(o.user_id, `✅ سفارش ری‌اکشن خودکار #${o.id} (@${esc(o.username)}) تمام شد.\n${tot} ری‌اکشن زده شد.`);
    }
  }
}
