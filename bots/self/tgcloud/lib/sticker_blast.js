// زمان‌بندی ارسال استیکر از پک مشخص به گروه؛ فقط در سلف‌ساز اختصاصی مالک کارخانه.
import { ownerId, getS, putS, kvGet, kvSet, kvDel, now, esc, panel, kb, btn, send, edit, answer } from './kit.js';
import { isFactory, poolReadyInfo, stickerPackInfo, joinStickerGroupAll, joinStickerGroupSlot, leaveStickerGroupSlot, sendStickerFromSlot } from './accs.js';

const KEY = 'owner_sticker_job';
const STATE = 'owner_sticker_setup';
const allowed = uid => Number(uid) === Number(ownerId()) && isFactory();
const readJob = async () => { try { return JSON.parse(await getS(KEY, '') || 'null'); } catch { return null; } };
const saveJob = async job => putS(KEY, JSON.stringify(job));
const delay = () => 240 + Math.floor(Math.random() * 301); // ۴ تا ۹ دقیقه
const report = r => [
  `اکانت‌های بررسی‌شده: ${r.total}`,
  `✅ عضو/آماده: ${r.ok.length}`,
  ...r.ok.map(x => `• ${esc(x.label)}`),
  `❌ ناموفق: ${r.failed.length}`,
  ...r.failed.map(x => `• ${esc(x.label)} — ${esc(x.error)}`)
].join('\n');

export async function stickerPanel() {
  const job = await readJob(), pool = await poolReadyInfo();
  const lines = [
    'این قابلیت فقط برای سلف‌ساز اختصاصی مالک کارخانه فعال است.',
    `اکانت‌های متصل و آماده: <b>${pool.count}</b>`,
    job?.pack ? `پک: <b>${esc(job.pack_title || job.pack)}</b> · ${job.pack_count || '?'} استیکر` : 'پک: تنظیم نشده',
    job?.group ? `گروه: <b>${esc(job.group_title || 'گروه ثبت‌شده')}</b> · <code>${esc(job.group)}</code>` : 'گروه: تنظیم نشده',
    `وضعیت: <b>${job?.enabled ? '🟢 روشن' : '⚪ خاموش'}</b>`,
    job?.enabled ? `ارسال‌شده: <b>${Number(job.sent || 0)}</b> · یک استیکر تصادفی از یک اکانت تصادفی، هر ۴ تا ۹ دقیقه ارسال می‌شود؛ اکانت قبلی تا جای ممکن تکرار نمی‌شود.\nارسال بعدی: <b>${Math.max(0, Number(job.next_at || now()) - now())} ثانیهٔ دیگر</b>${job.last_error ? `\n⚠️ آخرین خطا: <code>${esc(job.last_error)}</code>` : ''}` : (job?.last_error ? `⚠️ آخرین خطا: <code>${esc(job.last_error)}</code>` : '')
  ];
  return [panel('🎨 ارسال زمان‌بندی‌شدهٔ استیکر', lines), kb(
    [btn('➕ ثبت پک و گروه', 's:sticker:add', 'success')],
    ...(job?.pack && job?.group ? [[btn(job.enabled ? '⏸ توقف' : '▶️ ادامه', job.enabled ? 's:sticker:stop' : 's:sticker:resume', job.enabled ? 'danger' : 'success')]] : []),
    ...(job ? [[btn('🗑 پاک‌کردن تنظیمات', 's:sticker:clear', 'danger')]] : []),
    [btn('🔙 پنل مالک', 's:own')]
  )];
}

export async function stickerCallback(q) {
  const d = String(q.data || '');
  if (!d.startsWith('s:sticker')) return false;
  if (!allowed(q.from?.id)) { await answer(q, 'این ابزار فقط برای مالک کارخانه است.', true); return true; }
  const action = d.split(':')[2] || '';
  await answer(q);
  if (!action) { const [t,k] = await stickerPanel(); await edit(q,t,k); return true; }
  if (action === 'add') {
    await kvSet(STATE, { step: 'pack' }, 900);
    await send(q.from.id, 'لینک پک استیکر تلگرام را بفرست؛ نمونه: <code>https://t.me/addstickers/PackName</code>.\nبرای لغو بنویس «لغو».');
    return true;
  }
  if (action === 'stop' || action === 'resume') {
    const job = await readJob();
    if (!job?.pack || !job?.group) { await send(q.from.id, 'اول پک و گروه را ثبت کن.'); return true; }
    job.enabled = action === 'resume';
    job.next_at = job.enabled ? now() + 60 + Math.floor(Math.random() * 90) : 0;
    await saveJob(job);
    const [t,k] = await stickerPanel(); await edit(q,t,k);
    return true;
  }
  if (action === 'clear') {
    await putS(KEY, '');
    const [t,k] = await stickerPanel(); await edit(q,t,k);
    return true;
  }
  return true;
}

export async function stickerMessage(m) {
  if (!m?.from || !allowed(m.from.id)) return false;
  const state = await kvGet(STATE);
  if (!state) return false;
  const text = String(m.text || '').trim();
  if (/^(لغو|cancel)$/i.test(text)) {
    await kvDel(STATE); await send(m.chat.id, 'تنظیم استیکر لغو شد.'); return true;
  }
  if (state.step === 'pack') {
    try {
      const info = await stickerPackInfo(text);
      await kvSet(STATE, { step: 'group', pack: text, pack_title: info.title, pack_count: info.count }, 900);
      await send(m.chat.id, `✅ پک شناسایی شد: <b>${esc(info.title)}</b> · ${info.count} استیکر\nحالا لینک گروه مقصد را بفرست. لینک عمومی یا دعوت خصوصی قابل‌قبول است.`);
    } catch (e) {
      await send(m.chat.id, `❌ پک خوانده نشد: ${esc(e?.message || e)}\nلینک پک را دوباره بفرست یا «لغو» کن.`);
    }
    return true;
  }
  if (state.step === 'group') {
    const pool = await poolReadyInfo();
    if (!pool.count) { await send(m.chat.id, '❌ هیچ اکانت آماده‌ای به سلف‌ساز متصل نیست. اول اکانت‌ها را وصل کن.'); return true; }
    await send(m.chat.id, '⏳ در حال اضافه‌کردن تمام اکانت‌های متصل به گروه…');
    const joined = await joinStickerGroupAll(text);
    if (!joined.total || joined.failed.length) {
      await send(m.chat.id, `❌ همهٔ اکانت‌ها نتوانستند وارد گروه شوند. لینک و دسترسی اکانت‌های ناموفق را بررسی کن و لینک گروه را دوباره بفرست.\n\n${report(joined)}`);
      return true;
    }
    const job = {
      pack: state.pack, pack_title: state.pack_title, pack_count: state.pack_count,
      group: String(joined.ok.find(x => x.chat_id)?.chat_id || text), group_title: String(joined.ok.find(x => x.title)?.title || ''), enabled: true, last_slot: '', next_at: now() + 120 + Math.floor(Math.random() * 120),
      sent: 0, last_error: ''
    };
    await saveJob(job); await kvDel(STATE);
    await send(m.chat.id, `✅ تنظیمات ذخیره شد. تمام ${joined.total} اکانت وارد گروه «${esc(joined.ok.find(x => x.title)?.title || 'مقصد')}» شدند.\nاولین استیکر به‌زودی ارسال می‌شود؛ بعد از آن فاصلهٔ ارسال‌ها به‌صورت تصادفی بین ۴ تا ۹ دقیقه خواهد بود.\n\n${report(joined)}`);
    return true;
  }
  return false;
}

let tickBusy = false;
export async function stickerTick() {
  if (!isFactory()) return false;
  if (tickBusy) return true;
  tickBusy = true;
  try {
    await stickerOrdersTick().catch(e => console.error('sticker orders tick', e?.message || e));
    const reserved = await reservedStickerSlots();
    const job = await readJob();
    if (!job?.enabled || !job.pack || !job.group) return false;
    if (Number(job.next_at || 0) > now()) return true;
    const pool = await poolReadyInfo(), slots = (pool.slots || []).filter(x => !reserved.has(String(x)));
    if (!slots.length) {
      job.next_at = now() + 180; job.last_error = 'NO_READY_ACCOUNTS'; await saveJob(job); return true;
    }
    const choices = slots.filter(x => String(x) !== String(job.last_slot));
    const slot = (choices.length ? choices : slots)[Math.floor(Math.random() * (choices.length || slots.length))];
    // ابتدا نوبت را رزرو می‌کنیم تا اجرای هم‌زمان یا توقف ناگهانی، ارسال تکراری فوری نسازد.
    job.next_at = now() + 90;
    await saveJob(job);
    try {
      await sendStickerFromSlot(slot, job.pack, job.group);
      job.last_slot = String(slot); job.sent = Number(job.sent || 0) + 1;
      job.last_error = ''; job.next_at = now() + delay();
    } catch (e) {
      job.last_error = String(e?.message || e).slice(0, 120);
      job.last_slot = String(slot);
      job.next_at = now() + 180;
      if (now() - Number(job.last_notice || 0) > 900) {
        job.last_notice = now();
        try { await send(ownerId(), `⚠️ ارسال استیکر زمان‌بندی‌شده ناموفق بود.\n${esc(job.last_error)}\nزمان‌بندی پس از ۳ دقیقه دوباره امتحان می‌کند.`); } catch { /* ربات را استارت نکرده */ }
      }
    }
    await saveJob(job);
    return true;
  } finally {
    tickBusy = false;
  }
}


// ───── سفارش‌های مستقل بازار مادر؛ هر سفارش می‌تواند چند حساب رزرو کند. ─────
const ORDER_KEY = 'customer_sticker_orders';
let stickerOrderQueue = Promise.resolve();
async function withStickerOrderLock(fn) { const wait = stickerOrderQueue; let release; stickerOrderQueue = new Promise(resolve => { release = resolve; }); await wait; try { return await fn(); } finally { release(); } }
const readStickerOrders = async () => { try { const x = JSON.parse(await getS(ORDER_KEY, '[]') || '[]'); return Array.isArray(x) ? x : []; } catch { return []; } };
const saveStickerOrders = async rows => { const active = rows.filter(orderActive), history = rows.filter(x => !orderActive(x)).slice(-500); return putS(ORDER_KEY, JSON.stringify([...history, ...active])); };
const orderActive = x => x && Number(x.expires_at || 0) > now() && x.status === 'active';
const orderSlots = job => { if (Array.isArray(job?.slots)) return job.slots; const slots = job?.slot !== undefined ? [{ slot: String(job.slot), next_at: Number(job.next_at || now()), sent: Number(job.sent || 0), status: job.disabled ? 'failed' : 'active', last_error: job.last_error || '' }] : []; if (job) job.slots = slots; return slots; };
const slotActive = x => x && x.status !== 'failed' && x.status !== 'left';

export async function reservedStickerSlots() {
  const rows = await readStickerOrders(), out = new Set();
  for (const job of rows.filter(orderActive)) for (const slot of orderSlots(job)) if (slotActive(slot)) out.add(String(slot.slot));
  return out;
}

async function expireStickerOrders(rows) {
  for (const job of rows) {
    if (job.status !== 'active' || Number(job.expires_at || 0) > now()) continue;
    const slots = orderSlots(job);
    for (const item of slots) {
      if (!slotActive(item)) continue;
      try { await leaveStickerGroupSlot(item.slot, job.group); item.status = 'left'; item.leave_result = 'left'; }
      catch (e) { item.leave_result = String(e?.message || e).slice(0, 100); }
    }
    job.slots = slots;
    job.status = 'expired';
    job.expired_at = now();
    try { await send(ownerId(), '⏱ سفارش استیکر #' + job.order_id + ' تمام شد؛ خروج حساب‌های تخصیص‌یافته از گروه انجام شد.'); } catch { /* اعلان اختیاری */ }
  }
  return rows;
}

async function stickerCapacityLocked() {
  if (!isFactory()) throw new Error('FACTORY_SELF_BUILDER_REQUIRED');
  const pool = await poolReadyInfo();
  const rows = await expireStickerOrders(await readStickerOrders());
  await saveStickerOrders(rows);
  const reserved = new Set(), active_order_counts = [];
  for (const job of rows.filter(orderActive)) {
    const activeCount = orderSlots(job).filter(slotActive).length;
    active_order_counts.push({ order_id: Number(job.order_id), active: activeCount });
    for (const item of orderSlots(job)) if (slotActive(item)) reserved.add(String(item.slot));
  }
  return {
    total: pool.count, active: reserved.size, available: Math.max(0, pool.count - reserved.size),
    ready: pool.slots || [], active_order_counts,
    expired_order_ids: rows.filter(x => x.status === 'expired').map(x => Number(x.order_id)),
    failed_order_ids: rows.filter(x => x.status === 'failed').map(x => Number(x.order_id))
  };
}
export async function stickerCapacity() { return withStickerOrderLock(stickerCapacityLocked); }

export async function stickerOrderJobs() {
  const rows = await readStickerOrders();
  return rows.map(x => ({ order_id: x.order_id, status: x.status, quantity: orderSlots(x).length, active: orderSlots(x).filter(slotActive).length, expires_at: x.expires_at, sent: orderSlots(x).reduce((n, a) => n + Number(a.sent || 0), 0), last_error: x.last_error || '' }));
}

/** تأیید مالک: تعداد حساب‌ها به‌صورت یک سفارش رزرو و وارد گروه می‌شوند. */
async function approveStickerOrderLocked(input = {}) {
  if (!isFactory()) throw new Error('FACTORY_SELF_BUILDER_REQUIRED');
  const orderId = Number(input.order_id), uid = Number(input.uid), days = Number(input.days);
  const quantity = input.quantity === undefined || input.quantity === null || input.quantity === '' ? 1 : Number(input.quantity);
  const groupLink = String(input.group || '').trim(), packLink = String(input.pack || '').trim();
  if (!Number.isSafeInteger(orderId) || orderId <= 0 || !Number.isSafeInteger(uid) || uid <= 0 ||
      ![1, 7, 15, 30].includes(days) || !Number.isSafeInteger(quantity) || quantity < 1 ||
      !groupLink || !packLink) throw new Error('STICKER_ORDER_INVALID');
  const rows = await expireStickerOrders(await readStickerOrders());
  const old = rows.find(x => Number(x.order_id) === orderId);
  if (old?.status === 'active') return { ok: true, duplicate: true, quantity: orderSlots(old).length, expires_at: old.expires_at };
  const baseRows = rows.filter(x => Number(x.order_id) !== orderId);
  const pool = await poolReadyInfo(), reserved = new Set();
  for (const job of baseRows.filter(orderActive)) for (const item of orderSlots(job)) if (slotActive(item)) reserved.add(String(item.slot));
  const freeSlots = (pool.slots || []).filter(x => !reserved.has(String(x)));
  if (freeSlots.length < quantity) throw new Error('ظرفیت آزاد برای تعداد درخواستی کافی نیست؛ ظرفیت دوباره بررسی شود.');
  const pack = await stickerPackInfo(packLink);
  const selected = freeSlots.slice(0, quantity), joined = [];
  let groupChat = groupLink, groupTitle = '';
  try {
    for (const slot of selected) {
      const result = await joinStickerGroupSlot(slot, groupLink);
      if (joined.length === 0) { groupChat = String(result.chat_id || groupLink); groupTitle = String(result.title || ''); }
      joined.push({ slot: String(slot), next_at: now() + 120 + (joined.length * 20), sent: 0, status: 'active', last_error: '' });
    }
  } catch (e) {
    for (const item of joined) { try { await leaveStickerGroupSlot(item.slot, groupChat); } catch { /* best effort rollback */ } }
    throw new Error('ورود همهٔ حساب‌های سفارش کامل نشد؛ حساب‌های واردشده جمع‌آوری شدند: ' + String(e?.message || e).slice(0, 120));
  }
  const job = {
    order_id: orderId, uid, days, quantity, slots: joined,
    group: groupChat, group_title: groupTitle,
    pack: packLink, pack_title: String(pack.title || ''), pack_count: Number(pack.count || 0),
    status: 'active', created_at: now(), expires_at: now() + days * 86400,
    last_error: ''
  };
  baseRows.push(job);
  try { await saveStickerOrders(baseRows); }
  catch (e) {
    for (const item of joined) { try { await leaveStickerGroupSlot(item.slot, job.group); } catch { /* rollback best effort */ } }
    throw e;
  }
  try { await send(ownerId(), '✅ سفارش #' + orderId + ' فعال شد: ' + quantity + ' حساب · ' + days + ' روز · گروه: ' + esc(job.group_title || job.group) + ' · پک: ' + esc(job.pack_title)); } catch { /* اعلان اختیاری */ }
  return { ok: true, quantity, active: joined.length, expires_at: job.expires_at, group_title: job.group_title, pack_title: job.pack_title };
}

export async function approveStickerOrder(input = {}) { return withStickerOrderLock(() => approveStickerOrderLocked(input)); }

/** لغو جبرانی سفارش در صورت شکست ثبت نهایی در بازار مادر. */
async function cancelStickerOrderLocked(input = {}) {
  if (!isFactory()) throw new Error('FACTORY_SELF_BUILDER_REQUIRED');
  const id = Number(input.order_id), rows = await readStickerOrders();
  const job = rows.find(x => Number(x.order_id) === id && x.status === 'active');
  if (!job) return { ok: true, already_inactive: true };
  for (const item of orderSlots(job)) {
    if (!slotActive(item)) continue;
    try { await leaveStickerGroupSlot(item.slot, job.group); item.status = 'left'; }
    catch (e) { item.leave_error = String(e?.message || e).slice(0, 100); }
  }
  job.slots = orderSlots(job);
  job.status = 'cancelled'; job.cancelled_at = now();
  await saveStickerOrders(rows);
  return { ok: true, cancelled: true, quantity: job.slots.length };
}

export async function cancelStickerOrder(input = {}) { return withStickerOrderLock(() => cancelStickerOrderLocked(input)); }

/** در هر نوبت فقط یک حساب سررسیدشده ارسال می‌کند؛ خطای یک حساب روی بقیه اثر ندارد. */
async function stickerOrdersTickLocked() {
  if (!isFactory()) return false;
  const rows = await expireStickerOrders(await readStickerOrders());
  let dueJob = null, dueSlot = null;
  for (const job of rows) {
    if (!orderActive(job)) continue;
    const item = orderSlots(job).find(x => slotActive(x) && Number(x.next_at || 0) <= now());
    if (item) { dueJob = job; dueSlot = item; break; }
  }
  if (dueJob && dueSlot) {
    dueSlot.next_at = now() + 90;
    dueJob.slots = orderSlots(dueJob);
    await saveStickerOrders(rows);
    try {
      await sendStickerFromSlot(dueSlot.slot, dueJob.pack, dueJob.group);
      dueSlot.sent = Number(dueSlot.sent || 0) + 1;
      dueSlot.last_error = '';
      dueSlot.next_at = now() + delay();
    } catch (e) {
      dueSlot.last_error = String(e?.message || e).slice(0, 120);
      const removed = /USER_NOT_PARTICIPANT|GROUP_NOT_JOINED|GROUP_NOT_IN_ACCOUNT_DIALOGS|CHANNEL_PRIVATE|USER_BANNED_IN_CHANNEL|CHAT_WRITE_FORBIDDEN|ACCOUNT_SLOT_NOT_READY|MAIN_ACCOUNT_NOT_READY|NOT_LOGGED_IN|NO_SESSION/i.test(dueSlot.last_error);
      if (removed) {
        dueSlot.status = 'failed'; dueSlot.next_at = 0;
        const allFailed = orderSlots(dueJob).every(x => !slotActive(x));
        if (allFailed) dueJob.status = 'failed';
      } else dueSlot.next_at = now() + 180;
      try { await send(ownerId(), '⚠️ سفارش #' + dueJob.order_id + ' · حساب ' + esc(dueSlot.slot) + ': ' + (removed ? 'از دسترس خارج شد و فقط همین حساب متوقف شد' : 'خطای موقت؛ دوباره امتحان می‌شود') + ' · ' + esc(dueSlot.last_error)); } catch { /* اعلان اختیاری */ }
      if (removed && dueJob.uid) try { await send(dueJob.uid, '⚠️ یکی از ' + (dueJob.quantity || orderSlots(dueJob).length) + ' حساب سفارش از گروه خارج شده؛ سایر حساب‌های سفارش به کار ادامه می‌دهند.'); } catch { /* اعلان اختیاری */ }
    }
    dueJob.slots = orderSlots(dueJob);
  }
  await saveStickerOrders(rows);
  return true;
}
async function stickerOrdersTick() { return withStickerOrderLock(stickerOrdersTickLocked); }
