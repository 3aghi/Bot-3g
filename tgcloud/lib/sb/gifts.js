// هدیه و استارز با دستور هوش مصنوعی («دستیار یه گیفت ۵۰۰ تا ۶۰۰ استارزی برام بخر»). دست‌نویس؛ مولد نباید بازتولیدش کند.
// صادقانه: Bot API راهی برای «خرید از بازار (ریسِیل) گیفت‌های یونیک» ندارد. این‌جا از فروشگاه رسمی (getAvailableGifts) خریده می‌شود:
// استارز از حساب Business با transferBusinessAccountStars به ربات منتقل و با sendGift به گیرنده داده می‌شود (نیاز به مجوز «انتقال استارز»).
// همیشه پیش‌نمایش «منظورت این بود؟» + تأیید سبز/قرمز. «منتظر بمان» = نگهبان که با فعالیت ربات (dueTick) چک می‌شود، نه تایمر واقعی.
import { ai } from './ai_sdk.js';
import { all, get, esc, btn, kb, tg, send, kvGet, kvSet, kvDel, answer, edit, now } from './kit.js';
import { faNum } from './vars.js';

const CAP_ONE = 3000, MAX_COUNT = 5, WATCH_DAYS = 14;
const jparse = t => { const m = String(t).match(/\{[\s\S]*\}/); if (!m) return null; try { return JSON.parse(m[0]); } catch { return null; } };
const connOf = async uid => { const s = await get('SELECT conn,rights FROM sb_selfs WHERE uid=:u', { u: uid }); let r = {}; try { r = JSON.parse(s?.rights || '{}'); } catch { /* */ } return { conn: s?.conn || '', rights: r }; };
const price = g => Number(g?.star_count) || 0;
const limited = g => g?.total_count != null;
const avail = g => !limited(g) || (g.remaining_count ?? 1) > 0;
const lab = g => `${g?.sticker?.emoji || '🎁'} ${faNum(price(g))}⭐${limited(g) ? ` (${faNum(g.remaining_count ?? 0)} از ${faNum(g.total_count)} مانده)` : ''}`;

async function catalog() {
  const r = await tg('getAvailableGifts', {});
  return r.ok ? (r.r?.gifts || []) : null;
}
/** بهترین گیفتِ موجود که با شرط بخواند؛ شرط متنی را هوش مصنوعی روی فهرست (ایموجی/قیمت/محدود) اعمال می‌کند. */
async function resolve(rule, cat, onlyAvail = true) {
  const lo = Number(rule.min) || 0, hi = Number(rule.max) || 1e9;
  let c = cat.filter(g => price(g) >= lo && price(g) <= hi && (!onlyAvail || avail(g)));
  if (rule.query && c.length > 1) {
    const list = c.slice(0, 80).map((g, i) => `${i}) ${g.sticker?.emoji || ''} ${price(g)}⭐ ${limited(g) ? 'محدود' : 'نامحدود'}${g.sticker?.set_name ? ' ' + g.sticker.set_name : ''}`).join('\n');
    try { const j = jparse(await ai({ system: 'از فهرست گیفت‌ها، یکی را انتخاب کن که بهتر از همه با خواستهٔ کاربر می‌خواند؛ اگر هیچ‌کدام نمی‌خواند null. فقط JSON: {"idx":عدد یا null}', messages: [{ role: 'user', text: `خواسته: ${String(rule.query).slice(0, 120)}\n${list}` }], max: 80, temperature: 0 })); const i = Number(j?.idx); return Number.isInteger(i) && c[i] ? c[i] : null; } catch { /* به ارزان‌ترین */ }
  }
  return c.sort((a, b) => price(a) - price(b))[0] || null;
}
const ruleText = r => [r.query ? `«${esc(String(r.query).slice(0, 60))}»` : '', r.min || r.max ? `قیمت ${r.min ? faNum(r.min) : 'هر'}${r.max ? ' تا ' + faNum(r.max) : '+'} ⭐` : ''].filter(Boolean).join(' · ') || 'هر گیفتی';

/** از runAssistant: spec = { to, min, max, query, count, wait, text }؛ findPeer از assist داده می‌شود (جلوگیری از چرخهٔ import). */
export async function planGift(uid, spec, findPeer) {
  const { conn, rights } = await connOf(uid);
  if (!conn) return '⚠️ خرید گیفت به اتصال Business نیاز دارد.';
  if (!rights.can_transfer_stars) return '⚠️ مجوز «انتقال استارز» برای ربات روشن نیست. در تلگرام: تنظیمات ← Business ← چت‌بات‌ها ← این ربات ← «Manage gifts and Stars» را روشن کن.';
  const rule = { min: Number(spec?.min) || 0, max: Number(spec?.max) || 0, query: String(spec?.query || '').slice(0, 120) };
  if (!rule.min && !rule.max && !rule.query) return '🎁 چه گیفتی؟ بازهٔ قیمت (مثلاً «زیر ۴۰۰ استارز») یا نوعش (مثلاً «خرس» یا «قلب») را بگو.';
  const count = Math.min(MAX_COUNT, Math.max(1, Number(spec?.count) || 1));
  let to = uid, toName = 'خودت';
  if (spec?.to && !/^(me|من|خودم|خودت|current)$/i.test(String(spec.to))) {
    const p = await findPeer(uid, spec.to, 0);
    if (!p || p.kind || !p.chat) return `⚠️ «${esc(String(spec.to))}» را بین پیوی‌ها پیدا نکردم.`;
    to = Number(p.chat); toName = p.name || String(p.chat);
  }
  const cat = await catalog(); if (!cat) return '⚠️ فهرست گیفت‌های تلگرام را نتوانستم بگیرم.';
  const g = await resolve(rule, cat), wait = !!spec?.wait;
  if (!g && !wait) {
    const any = await resolve(rule, cat, false);
    return any ? `🎁 «${ruleText(rule)}» الان تمام شده (${lab(any)}). اگر بگویی «منتظر بمان» تا موجود شود نگهبان می‌گذارم.` : `🎁 گیفتی با شرط «${ruleText(rule)}» در فروشگاه نیست. اگر بگویی «منتظر بمان» تا چنین گیفتی بیاید نگهبان می‌گذارم.`;
  }
  const total = g ? price(g) * count : 0;
  if (total > CAP_ONE) return `⚠️ سقف هر دستور ${faNum(CAP_ONE)} استارز است (این ${faNum(total)} می‌شود).`;
  const text = String(spec?.text || '').slice(0, 128);
  await kvSet(`gf:${uid}`, { rule, to, toName, count, text, wait, gid: g?.id || '' }, 1800);
  await send(uid, `🎁 <b>منظورت همین بود؟</b>\n${g ? `گیفت: ${lab(g)}` : `⏳ الان چیزی نیست؛ منتظر می‌مانم تا گیفتی با شرط ${ruleText(rule)} موجود شود (حداکثر ${faNum(WATCH_DAYS)} روز، با فعالیت ربات چک می‌شود)`}\n👤 گیرنده: ${esc(toName)}\n🔢 تعداد: ${faNum(count)}${g ? `\n💰 جمعاً: ${faNum(total)} ⭐ از استارز حساب Business تو` : `\n💰 سقف هر عدد: ${rule.max ? faNum(rule.max) + ' ⭐' : 'بدون سقف'}`}${text ? `\n💬 متن: ${esc(text)}` : ''}\n\nℹ️ ربات استارز را از حساب تو به خودش منتقل و گیفت را می‌فرستد؛ گیفتِ ارسالی قابل تبدیل به استارز نیست.`,
    kb([btn('✅ تأیید', 'sx:gf:y', 'success'), btn('❌ رد', 'sx:gf:n', 'danger')]));
  return '🎁 خلاصهٔ آنچه فهمیدم در پیوی ربات منتظر تأیید توست.';
}

async function dayLeft(uid, add = 0) { const k = `gfd:${uid}:${Math.floor(now() / 86400)}`, v = Number(await kvGet(k)) || 0; if (add) await kvSet(k, v + add, 2 * 86400); return 10000 - v; }
/** خرید و ارسال یک گیفت. خروجی: { ok, msg } */
async function buy(uid, g, to, text) {
  const { conn, rights } = await connOf(uid), p = price(g);
  if (!conn || !rights.can_transfer_stars) return { ok: false, msg: 'مجوز انتقال استارز یا اتصال Business نیست.' };
  if (await dayLeft(uid) < p) return { ok: false, msg: 'سقف روزانهٔ خرید پر شده.' };
  const b = await tg('getBusinessAccountStarBalance', { business_connection_id: conn });
  if (!b.ok) return { ok: false, msg: 'موجودی استارز حساب را نتوانستم بخوانم.' };
  if (Number(b.r?.amount) < p) return { ok: false, msg: `موجودی کافی نیست (${faNum(Number(b.r?.amount) || 0)} ⭐ دارد، ${faNum(p)} لازم است).` };
  const t = await tg('transferBusinessAccountStars', { business_connection_id: conn, star_count: p });
  if (!t.ok) return { ok: false, msg: 'انتقال استارز ردشد: ' + String(t.err || '').slice(0, 100) };
  await dayLeft(uid, p);
  const s = await tg('sendGift', { user_id: to, gift_id: g.id, ...(text ? { text } : {}) });
  if (!s.ok) return { ok: false, msg: `⚠️ استارز (${faNum(p)}) به ربات منتقل شد ولی ارسال گیفت نشد: ${String(s.err || '').slice(0, 100)}. استارز در موجودی ربات مانده؛ به مالک کارخانه خبر بده.` };
  return { ok: true, msg: `${lab(g)} ✅` };
}
async function run(uid, st, cat) {
  const out = []; let done = 0;
  for (let i = 0; i < st.count; i++) {
    const g = await resolve(st.rule, cat); if (!g) { out.push(i ? 'بقیه موجود نبود.' : 'الان موجود نیست.'); break; }
    const r = await buy(uid, g, st.to, st.text); out.push(r.msg); if (!r.ok) break; done++; st = { ...st, count: st.count };
    cat = (await catalog()) || cat;
  }
  return { done, out };
}
export async function giftCallback(q, arg) {
  const uid = q.from.id, st = await kvGet(`gf:${uid}`); await kvDel(`gf:${uid}`);
  if (arg === 'n') { await answer(q, 'رد شد'); await edit(q, '🎁 رد شد؛ هیچ کاری نکردم.', kb()); return true; }
  if (!st) { await answer(q, 'منقضی شده؛ دوباره دستور بده.', true); return true; }
  await answer(q, 'در حال انجام…');
  const cat = await catalog(); if (!cat) { await edit(q, '⚠️ فهرست گیفت‌ها در دسترس نیست.', kb()); return true; }
  if (!await resolve(st.rule, cat)) { // موجود نیست → نگهبان
    await kvSet(`gfw:${uid}`, st, WATCH_DAYS * 86400); await edit(q, `⏳ نگهبان گذاشته شد؛ به محض موجود شدن گیفت ${ruleText(st.rule)} می‌خرم و خبر می‌دهم. لغو: «دستیار نگهبان گیفت رو بردار».`, kb()); return true;
  }
  const r = await run(uid, st, cat);
  await edit(q, `🎁 <b>نتیجه</b> (${faNum(r.done)} از ${faNum(st.count)})\n${r.out.map(esc).join('\n')}`, kb());
  return true;
}
export async function giftWatchOff(uid) { const had = await kvGet(`gfw:${uid}`); await kvDel(`gfw:${uid}`); return !!had; }
/** از dueTick: بررسی نگهبان‌ها (کم‌هزینه: یک بار فهرست، فقط اگر نگهبانی باشد) */
export async function giftTick() {
  const ws = await all("SELECT k FROM sb_kv WHERE k LIKE 'gfw:%' LIMIT 10"); if (!ws.length) return;
  const cat = await catalog(); if (!cat) return;
  for (const w of ws) {
    const uid = Number(w.k.slice(4)), st = await kvGet(w.k); if (!uid || !st) { await kvDel(w.k); continue; }
    if (!await resolve(st.rule, cat)) continue;
    await kvDel(w.k); // قبل از خرید پاک شود تا دوبار نخرد
    const r = await run(uid, st, cat);
    await send(uid, `🎁 <b>نگهبان گیفت</b> (${faNum(r.done)} از ${faNum(st.count)})\n${r.out.map(esc).join('\n')}`);
  }
}
export async function starsInfo(uid) {
  const { conn } = await connOf(uid); if (!conn) return '⚠️ اتصال Business نیست.';
  const b = await tg('getBusinessAccountStarBalance', { business_connection_id: conn });
  const g = await tg('getBusinessAccountGifts', { business_connection_id: conn, limit: 1 });
  return `⭐ موجودی استارز حساب: ${b.ok ? faNum(Number(b.r?.amount) || 0) : '؟'}${g.ok ? `\n🎁 تعداد گیفت‌های حساب: ${faNum(Number(g.r?.total_count) || 0)}` : ''}`;
}
/** لینک گیفت یونیک (t.me/nft/نام-شماره) → مدل، نماد، پس‌زمینه. (خرید از بازار از راه Bot API ممکن نیست.) */
export async function uniqueInfo(link) {
  const m = /t\.me\/nft\/([A-Za-z0-9_-]+)/.exec(String(link || '')); if (!m) return '';
  const r = await tg('getUniqueGift', { name: m[1] });
  if (!r.ok || !r.r) return '⚠️ این گیفت را پیدا نکردم.';
  const u = r.r.gift || r.r;
  return `🖼 <b>${esc(u.base_name || m[1])}</b> #${faNum(u.number || 0)}\n🧬 مدل: ${esc(u.model?.name || '؟')}${u.model?.rarity ? ` (${esc(String(u.model.rarity))})` : ''}\n🔣 نماد: ${esc(u.symbol?.name || '؟')}\n🎨 پس‌زمینه: ${esc(u.backdrop?.name || '؟')}\nℹ️ خرید گیفت یونیک از بازار از راه ربات ممکن نیست؛ فقط می‌توانم مشخصاتش را بگویم.`;
}
