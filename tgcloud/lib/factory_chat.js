// گفت‌وگوی ساخت و مدیریت ربات در ربات مادر.
import { api, db } from 'sdk';
import { eq } from 'sdk/db';
import { childBots } from '../schema.js';
import { b, sendRich, editRich, lit } from './emoji.js';
import { findBotKind } from './catalog.js';
import { isAllowed } from './access.js';
import * as F from './factory.js';
import * as W from './wallet/core.js';
import { isOwner } from './access.js';
import { backupBot } from './child_backup.js';

const LINE = '━━━━━━━━━━━━━━━━';
const kb = rows => ({ inline_keyboard: rows });
const home = () => [b('{fire} پنل اصلی', 'home')];
const show = (q, text, markup) => editRich(q.message.chat.id, q.message.message_id, text, markup);
const ON = { running: '🟢 روشن', stopped: '⚪️ خاموش' };
const isFactoryData = d => /^(newmenu|factory|mine|kind:|nb:|bp:|bt:|wal)/.test(d);

export function kindsView(uid = 0) {
  const ready = F.runnableKinds().filter(k => k.id !== 'multimanager' || isOwner(uid)), rows = [[b('{users} ساخت ربات ممبرگیر', 'kind:member13', 'success')]];
  const rest = ready.filter(k => k.id !== 'member13');
  for (let i = 0; i < rest.length; i += 2) rows.push(rest.slice(i, i + 2).map(k => b(k.name, `kind:${k.id}`, 'primary')));
  rows.push([b('{back} بازگشت', 'home')]);
  const soon = F.comingKinds().map(k => k.name).join('، ');
  return [`{bot} چه رباتی می‌سازی؟\n${LINE}\n${ready.map(k => `• ${k.name}: ${k.description}`).join('\n')}\n\n{clock} هنوز آماده نیستند: ${soon}`, kb(rows)];
}

function kindView(kind) {
  return [`{plus} ساخت «${kind.name}»\n${LINE}\n${kind.description}\n\n{bolt} ساخت خودکار: فقط تأیید می‌کنی؛ تلگرام ربات را می‌سازد و خودش روشن می‌شود.\n{link} ساخت با توکن: رباتی که در @BotFather ساخته‌ای را وصل می‌کنی.`,
    kb([[b('{bolt} ساخت خودکار (پیشنهادی)', `nb:auto:${kind.id}`, 'success')], [b('{link} ساخت با توکن', `nb:tok:${kind.id}`, 'primary')], [b('{back} بازگشت', 'newmenu')]])];
}

export async function mineView(uid) {
  const bots = (await F.listBots(uid)).filter(x => x.deploymentRef);
  const rows = bots.map(x => [b(`${x.status === 'running' ? '🟢' : '⚪️'} @${x.botUsername}`, `bt:view:${x.id}`)]);
  rows.push([b('{plus} ساخت ربات جدید', 'newmenu', 'success')], home());
  return [`{bot} ربات‌های من\n${LINE}\n${bots.length ? 'برای مدیریت، ربات را انتخاب کن.' : 'هنوز رباتی نساخته‌ای.'}`, kb(rows)];
}

const fmtDate = t => new Date(t * 1000).toLocaleDateString('fa-IR', { year: 'numeric', month: 'long', day: 'numeric' });
function expLine(row) {
  const e = F.subscription(row).expiresAt; if (!e) return '\nاشتراک: رایگان';
  const days = Math.ceil((e - Math.floor(Date.now() / 1000)) / 86400);
  return `\nاشتراک تا: ${fmtDate(e)} (${days > 0 ? days + ' روز مانده' : 'تمام شده'})`;
}
function botView(row) {
  const running = row.status === 'running', kind = findBotKind(row.kind);
  return [`{bot} ${lit(row.displayName)}\n${LINE}\n@${lit(row.botUsername)}\nنوع: ${kind?.name || row.kind} · سطح: ${F.tierLabel(row.kind, F.tierOf(row))}\nوضعیت: ${ON[row.status] || row.status}${expLine(row)}\n\n{warn} برای دیدن پنل مدیریت، داخل خود ربات /start بزن${row.kind === 'member13' ? ' و بعد «⚙️ پنل مدیریت»' : ''}.`,
    kb([[{ text: '↗️ باز کردن ربات', url: `https://t.me/${row.botUsername}` }],
      [running ? b('خاموش کردن', `bt:stop:${row.id}`, 'danger') : b('روشن کردن', `bt:start:${row.id}`, 'success'), b('{repeat} راه‌اندازی دوباره', `bt:restart:${row.id}`)],
      [b('{coin} تمدید', `bt:ren:${row.id}`, 'success'), b('{chart} آمار', `bt:stats:${row.id}`)],
      ...(F.upgradeTargets(row).length ? [[b('{diamond} ارتقای سطح', `bt:up:${row.id}`, 'primary')]] : []),
      [b('{err} حذف از کارخانه', `bt:del:${row.id}`, 'danger')], [b('{back} ربات‌های من', 'mine')]])];
}

const doneView = r => [`{ok} ربات ساخته و روشن شد\n${LINE}\n@${lit(r.username)} — ${r.kind.name}\n\n۱) وارد ربات شو و /start بزن.\n۲) تو مالک آن هستی و دکمهٔ پنل مدیریت را می‌بینی.` + (r.kind.id === 'member13' ? '\n۳) در پنل، «کانال آگهی‌ها» را تنظیم کن و ربات را در آن ادمین کن.' : ''),
  kb([[{ text: '↗️ رفتن به ربات', url: `https://t.me/${r.username}?start=1` }], [b('{bot} ربات‌های من', 'mine')], home()])];

// پرداخت داخل چت (معادل bp:* پایتون): انتخاب مدت و ارز؛ پول فقط وقتی کم می‌شود که ربات ساخته شود.
async function checkoutView(uid, kindId, via, days, cur) {
  const q = await F.buildQuote(uid, kindId, { days }), bal = await W.balances(Number(uid)), kind = findBotKind(kindId);
  const plans = await W.planOptions(kindId, 'normal');
  const state = (d, c) => `${via}:${kindId}:${d}:${c}`;
  const rows = [];
  for (let i = 0; i < plans.length; i += 2) rows.push(plans.slice(i, i + 2).map(o => b(`${o.days === q.days ? '✅ ' : ''}${o.days} روز`, `bp:v:${state(o.days, cur)}`, 'primary')));
  rows.push(W.CURS.map(c => b(`${c === cur ? '✅ ' : ''}پرداخت با ${W.ICON[c]}`, `bp:v:${state(q.days, c)}`, q.totals[c]?.ok ? 'success' : 'danger')));
  rows.push([b('✅ پرداخت و ادامه', `bp:go:${state(q.days, cur)}`, 'success')], [b('{back} انصراف', 'newmenu', 'danger')]);
  const lines = W.CURS.map(c => `${W.ICON[c]} قیمت: ${q.totals[c]?.ok ? W.human(c, q.totals[c].units) : 'در این ارز موجود نیست'} (موجودی ${W.human(c, bal[c])})`);
  return [`🧾 ساخت «${kind.name}»\n${LINE}\n${q.days ? `📅 مدت اشتراک: ${q.days} روز\n` : ''}${lines.join('\n')}\n\nبرای شارژ کیف پول از مینی‌اپ استفاده کن. اگر ساخت ناموفق باشد هزینه برمی‌گردد.`, kb(rows)];
}
const firstCur = async (uid, kindId) => { const q = await F.buildQuote(uid, kindId); return W.CURS.find(c => q.totals[c]?.ok) || W.CURS[0]; };
const isPaid = async (uid, kindId) => (await F.buildQuote(uid, kindId)).mode === 'paid';

const askToken = q => show(q, `{link} توکن ربات را بفرست\n${LINE}\n۱) در @BotFather دستور /newbot را بزن.\n۲) توکن را کپی کن و همین‌جا بفرست.\n\n{warn} پیام توکن بلافاصله پاک می‌شود. اگر این ربات جای دیگری وصل است، از آن‌جا قطع می‌شود.`, kb([[b('{back} انصراف', 'newmenu', 'danger')]]));

async function managedPrompt(uid, kind, chatId, order) {
  const p = await F.prepareManaged(uid, kind, order);
  await sendRich(chatId, `{bolt} دکمهٔ پایین صفحه را بزن، نام و آیدی ربات را تأیید کن.\nبقیه‌اش خودکار است.\n\nاگر دکمه را نمی‌بینی، تلگرام را به‌روز کن یا از این لینک استفاده کن:\n${p.link}`,
    { keyboard: [[{ text: '⚡️ ساخت ربات در تلگرام', request_managed_bot: { request_id: (Date.now() % 2000000000) | 0, suggested_name: p.name, suggested_username: p.username } }], [{ text: 'انصراف' }]], resize_keyboard: true, one_time_keyboard: true });
}

/** true یعنی این کلیک مربوط به کارخانه بود و پاسخ داده شد. */
export async function onFactoryCallback(query) {
  const data = String(query.data || ''), uid = String(query.from.id);
  if (!isFactoryData(data) || !query.message) return false;
  const ack = (text, alert = false) => api.answerCallbackQuery({ callback_query_id: query.id, ...(text ? { text, show_alert: alert } : {}) });
  try {
    if (data === 'wal') await show(query, ...(await walletView(uid)));
    else if (data === 'newmenu' || data === 'factory') { await F.clearState(uid); await show(query, ...kindsView(uid)); }
    else if (data === 'mine') await show(query, ...(await mineView(uid)));
    else if (data.startsWith('kind:')) {
      const kind = findBotKind(data.slice(5));
      if (!kind || !F.RUNNABLE[kind.id]) { await ack('این نوع هنوز آمادهٔ ساخت نیست.', true); return true; }
      await show(query, ...kindView(kind));
    } else if (data.startsWith('nb:auto:')) {
      const kind = data.slice(8);
      if (!F.RUNNABLE[kind]) throw new F.FactoryError('نوع ربات نامعتبر است.');
      if (await isPaid(uid, kind)) await show(query, ...(await checkoutView(uid, kind, 'auto', 0, await firstCur(uid, kind))));
      else await managedPrompt(uid, kind, query.message.chat.id);
    } else if (data.startsWith('nb:tok:')) {
      const kind = data.slice(7);
      if (!F.RUNNABLE[kind]) throw new F.FactoryError('نوع ربات نامعتبر است.');
      if (await isPaid(uid, kind)) await show(query, ...(await checkoutView(uid, kind, 'tok', 0, await firstCur(uid, kind))));
      else { await F.checkQuota(uid); await F.setState(uid, 'token', { kind }); await askToken(query); }
    } else if (data.startsWith('bp:')) {
      const [, op, via, kind, days, cur] = data.split(':');
      if (!F.RUNNABLE[kind] || !W.CURS.includes(cur) || !['tok', 'auto', 'adopt'].includes(via)) throw new F.FactoryError('انتخاب نامعتبر است؛ از اول شروع کن.');
      if (op === 'v') await show(query, ...(await checkoutView(uid, kind, via, Number(days), cur)));
      else {
        const q = await F.buildQuote(uid, kind, { days: Number(days) }), t = q.totals[cur];
        if (q.mode !== 'paid' || q.days !== Number(days) || !t?.ok) throw new F.FactoryError('قیمت یا مدت عوض شده؛ دوباره انتخاب کن.');
        if ((await W.balances(Number(uid)))[cur] < t.units) { await ack(`موجودی کافی نیست؛ ${W.human(cur, t.units)} لازم است. اول کیف پول را شارژ کن.`, true); return true; }
        const order = { cur, days: q.days };
        if (via === 'tok') { await F.setState(uid, 'token', { kind, order }); await askToken(query); }
        else if (via === 'auto') await managedPrompt(uid, kind, query.message.chat.id, order);
        else {
          const st = await F.getState(uid);
          if (st?.state !== 'adopt') throw new F.FactoryError('منقضی شده؛ دوباره از «ساخت ربات» شروع کن.');
          await finishManaged(uid, kind, st.data.botId, query.message.chat.id, order);
        }
      }
    } else if (data.startsWith('nb:adopt:')) {
      const st = await F.getState(uid), kind = data.slice(9);
      if (st?.state !== 'adopt') { await ack('منقضی شده؛ دوباره از «ساخت ربات» شروع کن.', true); return true; }
      const order = st.data.kind === kind ? st.data.order : null;
      if (!order?.cur && await isPaid(uid, kind)) await show(query, ...(await checkoutView(uid, kind, 'adopt', 0, await firstCur(uid, kind))));
      else await finishManaged(uid, kind, st.data.botId, query.message.chat.id, order || {});
    } else {
      const [, action, id, arg] = data.split(':');
      if (action === 'ren') await show(query, ...(await renewView(uid, id)));
      else if (action === 'up') await show(query, ...(await upgradeView(uid, id)));
      else if (action === 'upok') {
        const [tier, days, cur] = arg.split('-');
        await F.upgradeBot(uid, id, tier, cur, Number(days));
        await show(query, ...botView(await F.ownedBot(uid, id)));
      } else if (action === 'renok') {
        await F.renewBot(uid, id, Number(arg.split('-')[0]), arg.split('-')[1]);
        await show(query, ...botView(await F.ownedBot(uid, id)));
      } else if (action === 'stats') {
        const row = await F.ownedBot(uid, id), st = await F.host().stats(row.deploymentRef);
        await show(query, `{chart} آمار @${lit(row.botUsername)}\n${LINE}\n${Object.entries(st || {}).map(([k, v]) => `• ${lit(k)}: ${lit(String(v))}`).join('\n') || 'آماری ثبت نشده.'}`, kb([[b('{back} بازگشت', `bt:view:${row.id}`)]]));
      } else if (action === 'bk' && isOwner(uid)) {
        const row = await F.ownedBot(uid, id), r = await backupBot(row.deploymentRef);
        await ack(`پشتیبان گرفته شد (${r.rows} ردیف)`, true); return true;
      } else if (action === 'view') await show(query, ...botView(await F.ownedBot(uid, id)));
      else if (action === 'del') { const row = await F.ownedBot(uid, id); await show(query, `{warn} ربات @${lit(row.botUsername)} حذف شود؟\nهمهٔ کاربران و داده‌های آن پاک می‌شود و برنمی‌گردد.`, kb([[b('بله، حذف شود', `bt:delok:${row.id}`, 'danger'), b('نه', `bt:view:${row.id}`)]])); }
      else {
        const r = await F.botAction(uid, id, action === 'delok' ? 'delete' : action);
        await show(query, ...(r.deleted ? await mineView(uid) : botView(await F.ownedBot(uid, id))));
      }
    }
    await ack();
  } catch (e) {
    if (!(e instanceof F.FactoryError)) { await ack('خطای موقت؛ دوباره تلاش کن.', true); throw e; }
    await ack(); await sendRich(query.message.chat.id, `{warn} ${lit(e.message)}`, kb([home()]));
  }
  return true;
}

/** پیام متنی در حالت‌های ساخت. true یعنی مصرف شد. */
export async function onFactoryMessage(message) {
  const uid = String(message.from.id), chatId = message.chat.id, text = String(message.text || '').trim();
  if (message.chat.type && message.chat.type !== 'private') return false;
  if (message.managed_bot_created) return true; // کار اصلی در update «managed_bot» انجام می‌شود
  if (text.startsWith('/') || !text) return false;
  const st = await F.getState(uid);
  if (st?.state === 'managed' && text === 'انصراف') { await F.clearState(uid); await sendRich(chatId, 'لغو شد.', { remove_keyboard: true }); return true; }
  if (st?.state !== 'token') return false;
  try { await api.deleteMessage({ chat_id: chatId, message_id: message.message_id }); } catch { /* دسترسی حذف نبود */ }
  try {
    const r = await F.createBot(uid, st.data.kind, text, st.data.order || {});
    await F.clearState(uid);
    await sendRich(chatId, ...doneView(r));
  } catch (e) {
    if (!(e instanceof F.FactoryError)) throw e;
    await sendRich(chatId, `{err} ${lit(e.message)}`, kb([[b('{back} انصراف', 'newmenu', 'danger')]]));
  }
  return true;
}

async function finishManaged(uid, kind, botId, chatId = Number(uid), order = {}) {
  try {
    const token = await api.getManagedBotToken({ user_id: Number(botId) });
    const r = await F.createBot(uid, kind, token, order);
    await F.clearState(uid);
    await sendRich(chatId, '{ok} ربات از تلگرام تحویل گرفته شد.', { remove_keyboard: true });
    await sendRich(chatId, ...doneView(r));
  } catch (e) {
    console.error('managed bot failed', botId, e?.message || e);
    await F.setState(uid, 'adopt', { botId, kind, order }, 3600);
    await sendRich(chatId, `{err} ${lit(e instanceof F.FactoryError ? e.message : 'تحویل گرفتن توکن ناموفق بود.')}`, kb([[b('{repeat} تلاش دوباره', `nb:adopt:${kind}`, 'success')], home()]));
  }
}

export async function onManagedBot(update) {
  const user = update?.user, bot = update?.bot;
  if (!user?.id || !bot?.id) return;
  const uid = String(user.id);
  const [row] = await db.select().from(childBots).where(eq(childBots.deploymentRef, String(bot.id))).limit(1).all();
  if (row) { // توکن یا مالک عوض شده است
    const h = F.host(); if (!h) return;
    const token = await api.getManagedBotToken({ user_id: bot.id });
    await h.provision(row.deploymentRef, { expiresAt: F.subscription(row).expiresAt || 0, token, kind: row.kind, dir: F.RUNNABLE[row.kind], tier: F.tierOf(row), ownerId: Number(uid), username: bot.username || row.botUsername, keepStopped: row.status !== 'running' });
    await db.update(childBots).set({ ownerTelegramId: uid, botUsername: bot.username || row.botUsername }).where(eq(childBots.id, row.id)).run();
    return;
  }
  if (!(await isAllowed(uid))) return;
  const st = await F.getState(uid);
  if (st?.state === 'managed') return finishManaged(uid, st.data.kind, bot.id, Number(uid), st.data.order || {});
  await F.setState(uid, 'adopt', { botId: bot.id }, 3600);
  await sendRich(Number(uid), `{bot} ربات @${lit(bot.username || '')} ساخته شد. چه کاری انجام دهد؟`, kb(F.runnableKinds().map(k => [b(k.name, `nb:adopt:${k.id}`, 'primary')])));
}

export async function walletView(uid) {
  const bal = await W.balances(Number(uid));
  return [`{coin} کیف پول\n${LINE}\nTON: ${W.human('ton', bal.ton)}\nStars: ${W.human('stars', bal.stars)}\n\nبرای شارژ و برداشت از مینی‌اپ (پنل کامل) استفاده کن.`, kb([home()])];
}
export async function renewView(uid, id) {
  const row = await F.ownedBot(uid, id), opts = await W.planOptions(row.kind, 'normal', true), bal = await W.balances(Number(uid));
  const rows = [];
  for (const o of opts) for (const c of W.CURS) if (o[c]) rows.push([b(`${o.days} روز — ${W.human(c, o[c])}`, `bt:renok:${row.id}:${o.days}-${c}`, 'success')]);
  rows.push([b('{back} بازگشت', `bt:view:${row.id}`)]);
  return [`{coin} تمدید @${lit(row.botUsername)}\n${LINE}\nموجودی: GRAM ${W.human('ton', bal.ton)} · Stars ${W.human('stars', bal.stars)}\n${opts.length ? 'مدت و ارز را انتخاب کن:' : 'این ربات پلن تمدید ندارد.'}`, kb(rows)];
}

export async function upgradeView(uid, id) {
  const row = await F.ownedBot(uid, id), opts = await F.upgradeOptions(row), bal = await W.balances(Number(uid));
  const rows = [];
  for (const o of opts) for (const c of W.CURS) if (o[c]) rows.push([b(`${F.TIER_NAME[o.tier] || o.tier}${o.days ? ' · ' + o.days + ' روز' : ''} — ${W.human(c, o[c])}`, `bt:upok:${row.id}:${o.tier}-${o.days}-${c}`, 'success')]);
  rows.push([b('{back} بازگشت', `bt:view:${row.id}`)]);
  return [`{diamond} ارتقای سطح @${lit(row.botUsername)}\n${LINE}\nسطح فعلی: ${F.tierLabel(row.kind, F.tierOf(row))}\nموجودی: GRAM ${W.human('ton', bal.ton)} · Stars ${W.human('stars', bal.stars)}\n${opts.length ? 'گزینه را انتخاب کن:' : 'قیمت ارتقا هنوز توسط مالک تعیین نشده.'}`, kb(rows)];
}
