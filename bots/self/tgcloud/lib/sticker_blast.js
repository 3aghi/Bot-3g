// زمان‌بندی ارسال استیکر از پک مشخص به گروه؛ فقط در سلف‌ساز اختصاصی مالک کارخانه.
import { ownerId, getS, putS, kvGet, kvSet, kvDel, now, esc, panel, kb, btn, send, edit, answer } from './kit.js';
import { isFactory, poolReadyInfo, stickerPackInfo, joinStickerGroupAll, sendStickerFromSlot } from './accs.js';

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
  if (!m?.from || Number(m.from.id) !== Number(ownerId())) return false;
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
    const job = await readJob();
    if (!job?.enabled || !job.pack || !job.group) return false;
    if (Number(job.next_at || 0) > now()) return true;
    const pool = await poolReadyInfo(), slots = pool.slots || [];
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
