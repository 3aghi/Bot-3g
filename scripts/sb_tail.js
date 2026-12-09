
async function restore(s) { if (s.conn && s.clock_last) await setName(s, ''); await upd(s.uid, 'clock_last', ''); }

// ───── پنل داخل ربات کارخانه (دستور /self) ─────
const TEHRAN_NOTE = 'ℹ️ این سلف روی سرور تلگرام اجرا می‌شود (بدون ورود اکانت)؛ ساعت/وضعیت کنار نام با فعالیت ربات تازه می‌شود و تبچی در آن نیست. سلف با ورود اکانت جداست و هر دو می‌توانند هم‌زمان روی یک اکانت باشند.';
const guideText = async () => {
  const me = await tg('getMe', {});
  const u = me.ok ? me.r.username : '';
  return [panel('🔗 وصل کردن سلف به اکانت', [
    '۱) تنظیمات تلگرام ← «Chat Automation» (یا Telegram Business ← Chatbots)',
    `۲) نام ربات را بنویس: <code>@${esc(u)}</code>`,
    '۳) چت‌هایی که سلف در آن‌ها کار کند را انتخاب کن و مجوز «پاسخ دادن» را روشن کن',
    'نیازی به شماره، کد ورود یا رمز نیست.', TEHRAN_NOTE
  ]), me.ok && me.r.can_connect_to_business === false];
};
export const sbHome = uid => home(uid);
async function home(uid) {
  if (!await allowed(uid)) return [panel('🧩 سلف', [`آیدی عددی تو: <code>${uid}</code>`, 'اشتراک سلف نداری؛ از مینی‌اپ ← بازار بخر یا این آیدی را برای مالک بفرست.']), kb()];
  const s = await selfOf(uid), owner = isOwner(uid) ? [btn('👑 مدیریت مالک', 'sb:own', 'success')] : null;
  if (!s?.conn) {
    const [t, off] = await guideText();
    return [t + (off && isOwner(uid) ? '\n\n⚠️ <b>مالک:</b> در BotFather برای این ربات «Business Mode» را روشن کن؛ وگرنه تلگرام اجازهٔ اتصال نمی‌دهد.' : ''), kb([btn('🔄 بررسی اتصال', 'sb:home')], owner)];
  }
  const r = rightsOf(s), n = (await get('SELECT COUNT(*) AS n FROM sb_replies WHERE uid=:u', { u: uid })).n;
  const on = v => (v ? '🟢' : '⚪️');
  const style = STYLES.find(x => x[0] === s.style)?.[1] || 'خاموش';
  const tr = await tierOf(uid), capTxt = TIER_CAP[tr] >= 1e9 ? 'نامحدود' : TIER_CAP[tr];
  return [panel('🧩 پنل سلف کارخانه (Business)', [`🏷 پلن: ${TIER_NAME[tr]} (پاسخ در ساعت: ${capTxt})`, `${on(s.enabled)} سلف`, `${on(s.ar_on)} پاسخ خودکار (${n} مورد)`, `${on(s.away_on)} منشی`, `✍️ استایل: ${style}`, !r.can_reply ? '⚠️ مجوز «پاسخ دادن» روشن نیست.' : null, TEHRAN_NOTE],
    'دستورها را داخل هر چت اکانتت بنویس: «پاسخ \'سلام\' علیک»، «تنظیم عشق»، «تاس ۶»، «سلف اف/آن».'),
  kb([btn(s.enabled ? 'خاموش کردن سلف' : 'روشن کردن سلف', 'sb:t:enabled', s.enabled ? 'danger' : 'success')],
    [btn('💬 پاسخ‌های خودکار', 'sb:ar'), btn(s.ar_on ? 'خاموشی پاسخ' : 'روشنی پاسخ', 'sb:t:ar_on')],
    [btn(s.away_on ? 'منشی: خاموش کن' : 'منشی: روشن کن', 'sb:t:away_on'), btn('📝 متن منشی', 'sb:away')],
    [btn('✍️ استایل', 'sb:style'), btn('🧰 ابزارهای بیشتر', 'sx:home')],
    [btn('🧠 هوش و پیگیری', 'sx:sm'), btn('🕒 ساعت و وضعیت آنلاین', 'sx:k')], [btn('🤝 چت با دستیار (رفیق)', 'sx:f'), btn('🤖 هوش مصنوعی', 'sx:ai')], owner)];
}
async function arView(uid) {
  const rows = await all('SELECT id,keyword,answer,exact FROM sb_replies WHERE uid=:u ORDER BY id', { u: uid });
  return [panel('💬 پاسخ‌های خودکار', rows.map((r, i) => `${i + 1}) <b>${esc(r.keyword)}</b> ← ${esc(r.answer.slice(0, 40))} ${r.exact ? '(فقط خود کلمه)' : '(هر پیام حاوی کلمه)'}`)),
    kb([btn('➕ افزودن', 'sb:add', 'success')], ...rows.slice(0, 20).map((r, i) => [btn(`${i + 1}) ${r.exact ? 'حالت: دقیق' : 'حالت: حاوی'}`, `sb:ex:${r.id}`), btn(`🗑 حذف ${i + 1}`, `sb:del:${r.id}`, 'danger')]), [btn('بازگشت', 'sb:home')])];
}
async function ownerView() {
  const open = await flag('sb_on', '1'), pub = await flag('public');
  const rows = await all('SELECT uid,name,until,tier FROM sb_users WHERE allowed=1 ORDER BY ts DESC LIMIT 20');
  const connected = (await get("SELECT COUNT(*) AS n FROM sb_selfs WHERE conn<>''")).n;
  return [panel('👑 سلف روی ربات کارخانه', [`اکانت‌های متصل: ${connected}`, `فروش/استفاده برای سلف‌سازها: ${open ? 'روشن' : 'خاموش'}`, `دسترسی: ${pub ? 'برای همه باز' : 'فقط افراد مجاز'}`,
    ...rows.map(r => `• <code>${r.uid}</code> ${esc(r.name)} — ${TIER_NAME[r.tier] || TIER_NAME.normal}${r.until ? ' تا ' + new Date(r.until * 1000).toISOString().slice(0, 10) : ''}`)]),
  kb([btn(open ? '🟢 سلف روی ربات کارخانه: روشن' : '⚪️ سلف روی ربات کارخانه: خاموش', 'sb:on')], [btn(pub ? 'فقط افراد مجاز' : 'باز برای همه', 'sb:pub')],
    [btn('➕ دادن دسترسی', 'sb:grant', 'success'), btn('➖ گرفتن دسترسی', 'sb:revoke', 'danger')], [btn('بازگشت', 'sb:home')])];
}

/** پیام خصوصی به ربات کارخانه؛ true یعنی این ماژول مصرفش کرد. */
export async function sbMessage(m) {
  if (m.chat?.type !== 'private' || !m.from) return false;
  const uid = m.from.id, text = String(m.text || '').trim(), cmd = text.split(/\s+/)[0].split('@')[0];
  const state = await kvGet(`st:${uid}`);
  if (isOwner(uid)) { // «رفیق» هوشمند مالک روی خود ربات کارخانه
    if (cmd === '/friend') { await aiFriendOn(uid, true); await send(m.chat.id, '🤝 رفیقت اینجاست! هر چی خواستی بگو؛ مثلاً: «اگه علی پیام داد بگو شب جواب می‌دم»، «به رضا بنویس فردا ساعت ۵ می‌بینمت» یا «از این به بعد با مامان محترمانه حرف بزن». برای خروج بنویس: خروج'); return true; }
    if (!text.startsWith('/') && text && await aiFriend(m)) return true;
  }
  if (cmd === '/self') { await kvDel(`st:${uid}`); const [t, k] = await home(uid); await send(m.chat.id, t, k); return true; }
  if (!state || text.startsWith('/') || !text) return false;
  if (state.a === 'grant' || state.a === 'revoke') {
    if (!isOwner(uid)) return false;
    const parts = text.toLowerCase().split(/\s+/).filter(Boolean), id = Number(toEn(parts[0]));
    const tier = parts.find((x, i) => i > 0 && TIERS.includes(x)) || 'normal';
    const dRaw = parts[1] && !TIERS.includes(parts[1]) ? parts[1] : '0', days = Number(toEn(dRaw));
    if (!Number.isSafeInteger(id) || id <= 0 || !Number.isInteger(days) || days < 0 || days > 3650) { await send(m.chat.id, 'قالب: <code>آیدی تعدادروز پلن</code> — پلن: normal / pro / promax / vip (خالی = ' + 'نرمال، روز ۰ = بدون انقضا).'); return true; }
    await run('INSERT INTO sb_users(uid,allowed,until,ts,tier) VALUES(:u,:a,:un,:t,:tr) ON CONFLICT(uid) DO UPDATE SET allowed=:a,until=:un,ts=:t,tier=CASE WHEN :a=1 THEN :tr ELSE tier END', { u: id, a: state.a === 'grant' ? 1 : 0, un: state.a === 'grant' && days ? now() + days * 86400 : 0, t: now(), tr: tier });
    await kvDel(`st:${uid}`);
    if (state.a === 'grant') await send(id, '✅ دسترسی سلف برایت فعال شد: /self');
    const [t, k] = await ownerView(); await send(m.chat.id, t, k); return true;
  }
  if (!['kw', 'ans', 'away'].includes(state.a)) return false;
  if (!await allowed(uid)) return false;
  if (state.a === 'kw') { await kvSet(`st:${uid}`, { a: 'ans', kw: text.toLowerCase().slice(0, 100) }); await send(m.chat.id, 'حالا جوابی که باید فرستاده شود را بنویس.'); return true; }
  if (state.a === 'ans') {
    const n = (await get('SELECT COUNT(*) AS n FROM sb_replies WHERE uid=:u', { u: uid })).n;
    if (n >= MAX_REPLIES) { await send(m.chat.id, `حداکثر ${MAX_REPLIES} پاسخ.`); return true; }
    await run('INSERT INTO sb_replies(uid,keyword,answer) VALUES(:u,:k,:a)', { u: uid, k: state.kw, a: text.slice(0, 1000) });
    await kvDel(`st:${uid}`); const [t, k] = await arView(uid); await send(m.chat.id, t, k); return true;
  }
  if (await selfOf(uid)) { await upd(uid, 'away_text', text.slice(0, 1000)); await kvDel(`st:${uid}`); const [t, k] = await home(uid); await send(m.chat.id, t, k); }
  return true;
}

/** دکمه‌های sb:* ؛ true یعنی مصرف شد. */
export async function sbCallback(q) {
  if (!String(q.data || '').startsWith('sb:') || !q.message) return false;
  const uid = q.from.id, [, act, arg] = String(q.data).split(':');
  const show = async view => { const [t, k] = await view; await edit(q, t, k); };
  if (['own', 'on', 'pub', 'grant', 'revoke'].includes(act)) {
    if (!isOwner(uid)) { await answer(q, 'فقط مالک.', true); return true; }
    await answer(q);
    if (act === 'on') await toggle('sb_on', '1');
    if (act === 'pub') await toggle('public');
    if (act === 'grant' || act === 'revoke') { await kvSet(`st:${uid}`, { a: act }); await send(q.message.chat.id, act === 'grant' ? 'آیدی، تعداد روز و پلن را بفرست (مثل <code>123456 30 pro</code>؛ پلن‌ها: normal, pro, promax, vip).' : 'آیدی کسی که دسترسی‌اش گرفته شود را بفرست.'); return true; }
    await show(ownerView()); return true;
  }
  if (!await allowed(uid)) { await answer(q, 'دسترسی نداری.', true); return true; }
  const s = await selfOf(uid);
  if (act === 'home') { await answer(q); await show(home(uid)); return true; }
  if (!s) { await answer(q, 'اول سلف را به اکانتت وصل کن.', true); return true; }
  if (act === 't' && ['enabled', 'ar_on', 'away_on'].includes(arg)) {
    if (arg === 'away_on' && !s.away_on && !s.away_text) { await answer(q, 'اول «متن منشی» را بنویس.', true); return true; }
    await upd(uid, arg, s[arg] ? 0 : 1); await answer(q); await show(home(uid)); return true;
  }
  if (act === 'style') { const i = STYLES.findIndex(x => x[0] === s.style); await upd(uid, 'style', STYLES[(i + 1) % STYLES.length][0]); await answer(q); await show(home(uid)); return true; }
  if (act === 'away') { await kvSet(`st:${uid}`, { a: 'away' }); await answer(q); await send(q.message.chat.id, `متن منشی را بفرست.${s.away_text ? `\n\nمتن فعلی: ${esc(s.away_text)}` : ''}`); return true; }
  if (act === 'ar') { await answer(q); await show(arView(uid)); return true; }
  if (act === 'add') { await kvSet(`st:${uid}`, { a: 'kw' }); await answer(q); await send(q.message.chat.id, 'کلمه یا جمله‌ای که باید به آن جواب داده شود را بفرست.'); return true; }
  if (act === 'del') { await run('DELETE FROM sb_replies WHERE id=:i AND uid=:u', { i: Number(arg), u: uid }); await answer(q); await show(arView(uid)); return true; }
  if (act === 'ex') { await run('UPDATE sb_replies SET exact=1-exact WHERE id=:i AND uid=:u', { i: Number(arg), u: uid }); await answer(q); await show(arView(uid)); return true; }
  await answer(q); return true;
}

/** تحویل اشتراک از بازار (محلی، بدون میزبان): پلن بالاتر فعلی را پایین نمی‌آورد. */
export async function sbDeliver({ uid, tier, days }) {
  uid = Number(uid); days = Number(days); tier = String(tier || 'normal');
  if (!Number.isSafeInteger(uid) || uid <= 0 || !Number.isInteger(days) || days < 1 || days > 3650 || !TIERS.includes(tier)) throw new Error('درخواست تحویل نامعتبر است.');
  if (!await flag('sb_on', '1')) throw new Error('سلف روی ربات کارخانه الان غیرفعال است.');
  const cur = await get('SELECT allowed,until,tier FROM sb_users WHERE uid=:u', { u: uid });
  const active = cur && cur.allowed && (cur.until === 0 || cur.until > now());
  if (active && TIERS.indexOf(tier) < TIERS.indexOf(cur.tier || 'normal')) throw new Error(`اشتراک فعلی (${TIER_NAME[cur.tier]}) بالاتر از این پلن است.`);
  const base = active && cur.until ? cur.until : now();
  const until = active && cur.until === 0 ? 0 : base + days * 86400;
  await run('INSERT INTO sb_users(uid,allowed,until,ts,tier) VALUES(:u,1,:un,:t,:tr) ON CONFLICT(uid) DO UPDATE SET allowed=1,until=:un,ts=:t,tier=:tr', { u: uid, un: until, t: now(), tr: tier });
  try { await send(uid, `🎉 اشتراک سلف ${TIER_NAME[tier]} فعال شد${until ? ` تا ${new Date(until * 1000).toISOString().slice(0, 10)}` : ''}. برای شروع همین‌جا بنویس /self و طبق راهنما به اکانتت وصل کن.`); } catch { /* کاربر ربات را استارت نکرده */ }
  return { until, tier };
}

/** تأیید/لغو پیش‌نویس رفیق (s:aiy / s:aix) */
export async function sbAiCallback(q) { return aiPendingCb(q, allowed); }
