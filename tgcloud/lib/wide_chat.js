// صفحه‌های «🌐 گسترده» در ربات کارخانه (wd:*).
import { api } from 'sdk';
import { b, editRich, sendRich, lit } from './emoji.js';
import { isOwner } from './access.js';
import * as F from './factory.js';
import * as W from './wallet/core.js';
import * as D from './wide.js';

const LINE = '━━━━━━━━━━━━━━━━';
const kb = rows => ({ inline_keyboard: rows });
const back = (to = 'wd:menu', t = '{back} بازگشت') => [b(t, to, 'danger')];
const KEYS = [['wd:rate', '💎 نرخ هر ۱۰۰۰'], ['wd:hold', '⏳ مهلت (ساعت)'], ['wd:min_claim', '📉 حداقل برداشت']];

async function userView(uid) {
  const s = await D.stats(uid), step = await D.unit();
  const rows = [[b('🔗 لینک من', 'wd:link', 'success'), b(`💰 برداشت (${s.claimable})`, 'wd:claim', 'success')], [b('📈 سفارش ممبر گسترده', 'wd:order', 'primary')]];
  if (isOwner(uid)) rows.push([b('⚙️ مدیریت گسترده (مالک)', 'wd:own', 'danger')]);
  rows.push(back('home', '🏠 خانه'));
  return [`🌐 گسترده — درآمد از ممبر\n${LINE}\n💎 هر ۱۰۰۰ ممبرِ ماندگار = ${await D.rate()} گرام (هر مضرب ${step} هم جداگانه)\n👥 کل: ${s.total} | ماندگار: ${s.active} | پرداخت‌شده: ${s.paid}\n💰 قابل برداشت: ${s.claimable} ممبر (پس از ${await D.hold()} ساعت ماندن)\n\nلینک خودت را بگیر و پخش کن؛ هر ممبری که بیاید و بماند حساب می‌شود.`, kb(rows)];
}
async function orderView() {
  const rows = [], lines = [];
  for (const n of D.PACKS) {
    const parts = [];
    for (const cur of W.CURS) { const p = await D.orderPrice(n, cur); if (p) parts.push([cur, p]); }
    if (!parts.length) continue;
    lines.push(`👥 ${n} ممبر ← ${parts.map(([c, p]) => W.human(c, p)).join(' یا ')}`);
    rows.push(parts.map(([c, p]) => b(`${n} · ${W.human(c, p)}`, `wd:buy:${n}:${c}`, 'success')));
  }
  rows.push(back());
  return [`📈 سفارش ممبر گسترده\n${LINE}\n${lines.join('\n') || 'قیمت سفارش هنوز تعیین نشده.'}\n\nممبرها از لینک‌های همکاران و ربات‌های رایگان می‌آیند؛ سرعت و زمان تحویل تضمین نمی‌شود.`, kb(rows)];
}
async function ownView() {
  const ks = await D.activeCampaigns(), paid = ks.filter(k => k.owner_uid);
  const prices = [];
  for (const n of D.PACKS) prices.push(`${n} → ${W.human('ton', await D.orderPrice(n, 'ton'))} / ${W.human('stars', await D.orderPrice(n, 'stars'))}`);
  const rows = [[b((await D.S('wd:on')) === '1' ? '🔴 خاموش کردن' : '🟢 روشن کردن', 'wd:o:tog'), b('📣 ثبت کانال اصلی', 'wd:o:main', 'primary')], KEYS.map(([k, t]) => b(t, `wd:o:set:${k}`))];
  for (const cur of W.CURS) rows.push(D.PACKS.map(n => b(`${W.ICON[cur]} قیمت ${n}`, `wd:o:set:wd:ord:${cur}:${n}`)));
  for (const k of paid.slice(0, 5)) rows.push([b(`↩️ لغو ${String(k.title||'').slice(0,20)} (${k.delivered}/${k.target})`, `wd:o:cancel:${k.id}`, 'danger')]);
  rows.push(back());
  return [`🌐 مدیریت گسترده\n${LINE}\nوضعیت: ${(await D.S('wd:on')) === '1' ? '🟢 روشن' : '🔴 خاموش'}\nکانال اصلی: ${lit((await D.S('wd:title')) || '—')}\nنرخ ۱۰۰۰: ${await D.rate()} گرام | مهلت: ${await D.hold()} ساعت | حداقل: ${await D.unit()}\nقیمت سفارش:\n${prices.join('\n')}\nکمپین‌های سفارشی فعال: ${paid.length}\n\nقیمت سفارش را بالاتر از پرداختی به همکاران بگذار.`, kb(rows)];
}

export async function wideCallback(query) {
  const data = String(query.data || '');
  if (!data.startsWith('wd:') || !query.message) return false;
  const uid = String(query.from.id), chat = query.message.chat.id, mid = query.message.message_id;
  let answered = false;
  const ack = async text => { answered = true; await api.answerCallbackQuery({ callback_query_id: query.id, ...(text ? { text: text.slice(0, 190), show_alert: true } : {}) }); };
  const show = async v => editRich(chat, mid, ...v);
  const [, act, a, ...rest] = data.split(':');
  try {
    if (act === 'o') {
      if (!isOwner(uid)) { await ack('فقط مالک کارخانه.'); return true; }
      if (a === 'tog') {
        if ((await D.S('wd:on')) !== '1' && !(await D.S('wd:chat'))) fail('اول کانال اصلی را ثبت کن.');
        const next = (await D.S('wd:on')) === '1' ? '0' : '1';
        await W.setSetting('wd:on', next);
        if (!(await D.syncHost())) await ack('ذخیره شد ولی به میزبان ربات‌ها نرسید؛ ربات‌های رایگان به‌روز نشدند.');
        await show(await ownView());
      } else if (a === 'main') { await F.setState(uid, 'wdmain', {}, 600); await show([`📣 کانال اصلی\n${LINE}\n@username کانال را بفرست یا یک پیام از آن فوروارد کن. ربات کارخانه باید ادمین با دسترسی «دعوت کاربران» باشد.`, kb([back('wd:own', '❌ انصراف')])]); }
      else if (a === 'set') {
        const key = rest.join(':');
        if (!(key in D.DEFAULTS) || ['wd:on', 'wd:chat', 'wd:title', 'wd:url'].includes(key)) fail('نامعتبر');
        await F.setState(uid, 'wdval', { key }, 600);
        await show([`✏️ مقدار جدید\n${LINE}\n${lit(key)} — فعلاً: ${lit(await D.S(key))}\nعدد را بفرست (۰ برای قیمت = غیرفعال).`, kb([back('wd:own', '❌ انصراف')])]);
      } else if (a === 'cancel') {
        const r = await D.cancelCampaign(rest[0]);
        if (!r) fail('کمپین پیدا نشد.');
        await ack(`لغو شد؛ ${r.refund ? W.human(r.campaign.cur, r.refund) : '۰'} برگشت.`);
        await show(await ownView());
      }
    } else if (act === 'own') { if (!isOwner(uid)) { await ack('فقط مالک کارخانه.'); return true; } await F.clearState(uid); await show(await ownView()); }
    else {
      await W.ensureUser(Number(uid));
      if (!(await D.enabled()) && !isOwner(uid)) fail('گسترده فعلاً فعال نیست.');
      if (act === 'menu') { await F.clearState(uid); await show(await userView(uid)); }
      else if (act === 'link') { const r = await D.personalLink(uid); await show([`🔗 لینک مخصوص تو\n${LINE}\nکانال: ${lit(r.campaign.title || '')}\n${lit(r.url)}\n\nوقتی این سفارش پر شد دوباره «لینک من» را بزن.`, kb([back()])]); }
      else if (act === 'claim') { const r = await D.claim(uid); await ack(`✅ ${r.members} ممبر ← ${W.human('ton', r.units)} به کیف پولت اضافه شد`); await show(await userView(uid)); }
      else if (act === 'order') { await F.clearState(uid); await show(await orderView()); }
      else if (act === 'buy') {
        const n = Number(a), cur = rest[0], price = D.PACKS.includes(n) && W.CURS.includes(cur) ? await D.orderPrice(n, cur) : 0;
        if (!price) fail('این بسته فعلاً موجود نیست.');
        if ((await W.balances(Number(uid)))[cur] < price) fail(`موجودی کافی نیست؛ ${W.human(cur, price)} لازم است.`);
        await F.setState(uid, 'wdchat', { n, cur, price }, 900);
        await show([`📈 ${n} ممبر · ${W.human(cur, price)}\n${LINE}\n@username کانال/گروهت را بفرست یا یک پیام از آن فوروارد کن.\nربات کارخانه باید در آن ادمین با دسترسی «دعوت کاربران» باشد. هزینه تا تأیید کم نمی‌شود.`, kb([back('wd:order')])]);
      } else if (act === 'ok') {
        const st = await F.getState(uid);
        if (st?.state !== 'wdok') fail('منقضی شده؛ دوباره سفارش بده.');
        const { n, cur, price, info } = st.data;
        const id = await D.createOrder(uid, info, n, cur, price);
        await F.clearState(uid);
        await show([`✅ کمپین فعال شد\n${LINE}\n${n} ممبر برای ${lit(info.title)}. وقتی کامل شود خبرت می‌کنم.`, kb([back()])]);
      }
    }
    if (!answered) await ack();
  } catch (e) {
    if (!(e instanceof D.WideError)) throw e;
    if (!answered) await ack(e.message); else await sendRich(chat, `{warn} ${lit(e.message)}`);
  }
  return true;
}
function fail(m) { throw new D.WideError(m); }

export async function wideMessage(message) {
  const uid = String(message.from.id), st = await F.getState(uid);
  if (!['wdmain', 'wdval', 'wdchat'].includes(st?.state)) return false;
  const chat = message.chat.id, text = String(message.text || '').trim();
  try {
    if (st.state === 'wdchat') {
      const info = await D.resolveChat(message);
      await D.checkOrderChat(uid, info);
      const { n, cur, price } = st.data;
      await F.setState(uid, 'wdok', { n, cur, price, info }, 900);
      await sendRich(chat, `🧾 تأیید سفارش\n${LINE}\n🎯 ${lit(info.title)}\n👥 ${n} ممبر\n💰 ${W.human(cur, price)}`, kb([[b('🟢 تأیید و ثبت', 'wd:ok', 'success'), b('🔴 لغو', 'wd:menu', 'danger')]]));
    } else if (!isOwner(uid)) return false;
    else if (st.state === 'wdmain') {
      const info = await D.resolveChat(message), why = await D.canInvite(info.id);
      if (why) fail(why);
      await W.setSetting('wd:chat', String(info.id)); await W.setSetting('wd:title', info.title); await W.setSetting('wd:url', info.url);
      await D.mainCampaign(); await D.syncHost(); await F.clearState(uid);
      await sendRich(chat, '{ok} کانال اصلی ثبت شد.'); await sendRich(chat, ...(await ownView()));
    } else {
      const key = st.data.key, v = Number(text.replace(/[۰-۹]/g, c => '۰۱۲۳۴۵۶۷۸۹'.indexOf(c)).replace(',', '.'));
      if (!text || !Number.isFinite(v) || v < 0 || v > 1e6 || (key === 'wd:min_claim' && (v < 1 || v !== Math.trunc(v))) || (key.includes(':stars:') && v !== Math.trunc(v))) fail('مقدار مجاز نیست؛ عدد معتبر بفرست.');
      await W.setSetting(key, String(v)); await F.clearState(uid);
      await sendRich(chat, ...(await ownView()));
    }
  } catch (e) {
    if (!(e instanceof D.WideError)) throw e;
    await sendRich(chat, `{err} ${lit(e.message)}`);
  }
  return true;
}
