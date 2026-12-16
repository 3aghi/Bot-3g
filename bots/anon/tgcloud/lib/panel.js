// پنل مدیریت (پورت panel.py). تفاوت‌ها: پیام همگانی به‌صورت دسته‌ای با دکمهٔ «ادامه»؛ «بکاپ دیتابیس» در Serverless ممکن نیست (حذف شد).
import { all, get, run, now, esc, B, K, HOME_BTN, COIN, PRICE_KEYS, SECTIONS, show, tell, answer, tg, user, setst, S, Si, Sf, setS, on, add, bal, isOwner, isAdmin, ownerId, kvGet, kvSet, kvDel, sendBanner, DEFAULTS } from './core.js';
import * as chat from './chat.js';
import * as pf from './prof.js';

const BACK = (to = 'p:h') => B('🔙 بازگشت', to);
const CANCEL_IN = () => K([B('❌ انصراف', 'p:h')]);
const N = async (s, p) => Number((await get(s, p)).n);

export async function home(c) {
  const rows = [[B('📊 آمار', 'p:st'), B('🎛 بخش‌ها', 'p:sec')], [B('💰 قیمت‌ها', 'p:pr'), B(`🛒 فروش ${COIN}`, 'p:pk')], [B('👥 رفرال و لول', 'p:rf'), B('📢 جوین اجباری', 'p:fj')],
    [B('🆘 پشتیبانی', 'p:sup'), B('👤 کاربران', 'p:us')], [B('📣 پیام همگانی', 'p:bc'), B('🚩 گزارش‌ها', 'p:rp')]];
  if (isOwner(c.uid)) rows.push([B('🛡 ادمین‌ها', 'p:ad')]);
  rows.push([HOME_BTN()]);
  return show(c, '🛠 <b>پنل مدیریت</b>\n\n<b>دکمه‌ها:</b>\n📊 <b>آمار</b> — تعداد کاربر، پیام و فروش\n🎛 <b>بخش‌ها</b> — روشن/خاموش کردن لینک، دوست‌یابی، بنفیت، نجوا\n💰 <b>قیمت‌ها</b> — هزینهٔ هر کار بر حسب سکه\n🛒 <b>فروش سکه</b> — بسته‌ها و قیمت ⭐ و TON\n👥 <b>رفرال و لول</b> — پاداش دعوت و سطح‌ها\n📢 <b>جوین اجباری</b> — کانال‌هایی که کاربر باید عضو شود\n🆘 <b>پشتیبانی</b> — یوزرنیم پشتیبان\n👤 <b>کاربران</b> — جستجو، موجودی، مسدود کردن\n📣 <b>پیام همگانی</b> — یک پیام برای همه\n🚩 <b>گزارش‌ها</b> — شکایت کاربران', K(...rows));
}
async function userCard(c, tid) {
  const t = await user(tid);
  if (!t) return show(c, '❌ کاربری با این مشخصات پیدا نشد.', K([BACK('p:us')]));
  const p = await pf.prof(tid);
  return show(c, `👤 <b>${esc(t.name)}</b>\nآیدی: <code>${tid}</code>\nموجودی: <b>${t.bal}</b> ${COIN}\nوضعیت: ${t.banned ? '🚫 بن' : '✅ عادی'}\nپروفایل: ${p && pf.p1Done(p) ? 'دارد' : 'ندارد'} · دعوت‌ها: ${t.invites}`,
    K([B(`➕ ${COIN}`, `p:us:ca:${tid}`, 'success'), B(`➖ ${COIN}`, `p:us:cs:${tid}`, 'danger')], [t.banned ? B('✅ رفع بن', `p:us:u:${tid}`) : B('🚫 بن', `p:us:b:${tid}`, 'danger')], [BACK('p:us')]));
}
async function cleanup(tid) { await run('DELETE FROM bqueue WHERE uid=:u', { u: tid }); await run('UPDATE profiles SET dating=0 WHERE uid=:u', { u: tid }); await chat.end(tid); }

export async function cb(c, r, parts) {
  const uid = c.uid, act = parts[1], sub = parts.slice(2);
  if (act === 'h') { await setst(uid); return home(c); }
  if (act === 'st') {
    const t = now();
    const stars = await N("SELECT COALESCE(SUM(amount),0) AS n FROM pays WHERE kind='stars' AND status=1"), ton = await N("SELECT COALESCE(SUM(amount),0) AS n FROM pays WHERE kind='ton' AND status=1");
    return show(c, '📊 <b>آمار ربات</b>\n\n' +
      `👥 کاربران: <b>${await N('SELECT COUNT(*) AS n FROM users')}</b> (۲۴ ساعت اخیر: ${await N('SELECT COUNT(*) AS n FROM users WHERE joined>:t', { t: t - 86400 })})\n` +
      `🟢 فعال ۲۴ساعت: ${await N('SELECT COUNT(*) AS n FROM users WHERE seen>:t', { t: t - 86400 })}\n💘 پروفایل فعال: ${await N('SELECT COUNT(*) AS n FROM profiles WHERE dating=1')}\n` +
      `💬 چت فعال: ${Math.floor(await N('SELECT COUNT(*) AS n FROM sessions') / 2)} · ⏳ صف بنفیت: ${await N('SELECT COUNT(*) AS n FROM bqueue')}\n` +
      `🔗 گفتگوی لینکی: ${await N('SELECT COUNT(*) AS n FROM anon')} · 👥 مجموع دعوت‌ها: ${await N('SELECT COALESCE(SUM(invites),0) AS n FROM users')}\n` +
      `🚫 بن‌شده: ${await N('SELECT COUNT(*) AS n FROM users WHERE banned=1')}\n⚠️ واریز TON بی‌ممو/کم‌پرداخت: ${await N('SELECT COUNT(*) AS n FROM unmatched')}\n💰 درآمد: ⭐ ${stars} استارز · 💎 ${ton} TON`,
      K([B('🔄 به‌روزرسانی', 'p:st'), BACK()]));
  }
  if (act === 'sec') {
    if (sub[0] === 't' && SECTIONS.some(([k]) => k === sub[1])) await setS('on_' + sub[1], (await on(sub[1])) ? '0' : '1');
    const rows = [];
    for (const [k, t] of SECTIONS) { const o = await on(k); rows.push([B((o ? '✅ ' : '⛔ ') + t, `p:sec:t:${k}`, o ? 'success' : 'danger')]); }
    rows.push([BACK()]);
    return show(c, '🎛 <b>روشن/خاموش کردن بخش‌ها</b>\n\nبا هر ضربه وضعیت بخش عوض می‌شه. برای پولی کردن هر بخش از «💰 قیمت‌ها» استفاده کن.', K(...rows));
  }
  if (act === 'pr') {
    if (sub[0] === 'e' && PRICE_KEYS.some(([k]) => k === sub[1])) {
      await setst(uid, `pn:price:${sub[1]}`);
      return show(c, `💰 ${PRICE_KEYS.find(([k]) => k === sub[1])[1]}\nمقدار فعلی: <b>${await Si(sub[1])}</b> ${COIN}\n\nعدد جدید رو بفرست (۰ = رایگان):`, CANCEL_IN());
    }
    const rows = []; for (const [k, lab] of PRICE_KEYS) rows.push([B(`${lab}: ${await Si(k)} ${COIN}`, `p:pr:e:${k}`)]);
    rows.push([BACK()]);
    return show(c, '💰 <b>قیمت‌ها</b> (۰ یعنی رایگان)\nروی هر مورد بزن تا عوضش کنی:', K(...rows));
  }
  if (act === 'pk') {
    const keys = { w: ['ton', '💎 آدرس ولت TON خودت رو بفرست (برای خاموش کردن TON: <code>-</code>):'], rs: ['rate_star', `⭐ قیمت هر 1 ${COIN} به استارز؟ عدد بفرست (مثلاً <code>2</code>؛ ۰ = خاموش کردن استارز):`],
      rt: ['rate_ton', `💎 قیمت هر 1 ${COIN} به TON؟ عدد بفرست (مثلاً <code>0.01</code>؛ ۰ = خاموش کردن TON):`], sz: ['sizes', '🔢 مقدارهای آماده خرید رو با کاما بفرست، مثلاً <code>10,50,100,500</code> (حداکثر ۸ تا):'] };
    if (sub[0] in keys) { const k = keys[sub[0]]; await setst(uid, `pn:${k[0] === 'ton' ? 'ton' : k[0] === 'sizes' ? 'sizes' : 'rate:' + k[0]}`); return show(c, k[1], CANCEL_IN()); }
    const pend = await N("SELECT COUNT(*) AS n FROM pays WHERE kind='ton' AND status=0"), rs = await Sf('rate_star'), rt = await Sf('rate_ton'), ton = await S('ton');
    return show(c, `🛒 <b>فروش ${COIN}</b>\n\nکیف TON: <code>${esc(ton) || '— تنظیم نشده —'}</code>\n⭐ هر ${COIN} = <b>${rs}</b> استارز${rs <= 0 ? ' (خاموش)' : ''}\n💎 هر ${COIN} = <b>${rt}</b> TON${rt <= 0 || !ton ? ' (خاموش)' : ''}\n🔢 مقدارها: ${esc(await S('buy_sizes'))}\n⏳ سفارش TON در انتظار: ${pend}\n\nپرداخت TON کاملاً خودکار است: کاربر ممو (کد سفارش) را در تراکنش می‌نویسد و ربات حسابش را شارژ می‌کند.`,
      K([B('💎 آدرس ولت TON', 'p:pk:w')], [B(`⭐ قیمت هر ${COIN} (استارز)`, 'p:pk:rs'), B(`💎 قیمت هر ${COIN} (TON)`, 'p:pk:rt')], [B('🔢 مقدارهای آماده', 'p:pk:sz')], [BACK()]));
  }
  if (act === 'fj') {
    if (sub[0] === 'd') { await run('DELETE FROM fjoin WHERE chat=:c', { c: sub.slice(1).join(':') }); }
    if (sub[0] === 'a') { await setst(uid, 'pn:fj'); return show(c, '📢 یوزرنیم کانال/گروه (مثل @mychannel) یا آیدی عددی‌اش (-100...) رو بفرست.\n⚠️ ربات باید در اون چت <b>ادمین</b> باشه.', CANCEL_IN()); }
    const rows = (await all('SELECT * FROM fjoin')).map(x => [B(`🗑 ${x.title}`, `p:fj:d:${x.chat}`, 'danger')]);
    rows.push([B('➕ افزودن کانال', 'p:fj:a', 'success')], [BACK()]);
    return show(c, '📢 <b>جوین اجباری</b>\nکاربران باید در این کانال‌ها عضو باشند:', K(...rows));
  }
  if (act === 'sup') {
    if (sub[0] === 'c') await setS('support', '');
    else { await setst(uid, 'pn:sup'); return show(c, `🆘 پشتیبان فعلی: <b>${esc(await S('support')) || '—'}</b>\nیوزرنیم پشتیبان رو بفرست (مثل @support):`, K([B('🗑 حذف پشتیبان', 'p:sup:c')], [B('❌ انصراف', 'p:h')])); }
    return home(c);
  }
  if (act === 'us') {
    if (sub[0] === 'v') return userCard(c, +sub[1]);
    if (sub[0] === 'b' || sub[0] === 'u') {
      const tid = +sub[1];
      if (tid === ownerId() || ((await isAdmin(tid)) && !isOwner(uid))) return answer(c.q, '🚫 مجاز نیست.', true);
      await run('UPDATE users SET banned=:b WHERE id=:u', { b: sub[0] === 'b' ? 1 : 0, u: tid });
      if (sub[0] === 'b') await cleanup(tid);
      return userCard(c, tid);
    }
    if (sub[0] === 'ca' || sub[0] === 'cs') { await setst(uid, `pn:coin:${sub[1]}:${sub[0] === 'ca' ? '+' : '-'}`); return show(c, `${COIN} چند تا ${sub[0] === 'ca' ? 'اضافه' : 'کم'} بشه؟ عدد بفرست:`, CANCEL_IN()); }
    await setst(uid, 'pn:user'); return show(c, '👥 آیدی عددی کاربر (یا کد لینکش) رو بفرست:', CANCEL_IN());
  }
  if (act === 'bc') {
    if (sub[0] === 'go') { await kvSet('bc', { admin: uid, from: +sub[1], mid: +sub[2], cursor: 0, ok: 0, bad: 0 }, 86400); return broadcastStep(c); }
    if (sub[0] === 'nx') return broadcastStep(c);
    await setst(uid, 'pn:bc'); return show(c, '📣 پیامی که می‌خوای برای همه برود رو بفرست (متن/عکس/ویدیو… هرچی):', CANCEL_IN());
  }
  if (act === 'rf') {
    if (sub[0] === 't') await setS('on_ref', (await S('on_ref')) === '1' ? '0' : '1');
    if (sub[0] === 'e' && ['refbonus', 'lvl_step', 'lvl_bonus', 'ref_cap'].includes(sub[1])) {
      await setst(uid, `pn:price:${sub[1]}`);
      const lab = { refbonus: 'پاداش هر دعوت', lvl_step: 'تعداد دعوت برای هر لول', lvl_bonus: 'هدیه لول‌آپ', ref_cap: 'سقف دعوت موفق در ۲۴ ساعت برای هر نفر (ضدتقلب)' }[sub[1]];
      return show(c, `✏️ ${lab}\nمقدار فعلی: <b>${await Si(sub[1])}</b>\n\nعدد جدید رو بفرست:`, CANCEL_IN());
    }
    if (sub[0] === 'bn') { await setst(uid, 'pn:banner'); return show(c, '🖼 <b>بنر دعوت</b>\n\nیک <b>عکس</b> با کپشن بفرست (یا فقط متن). در متن از <code>{link}</code> برای لینک دعوت هر کاربر استفاده کن؛ اگر ننویسی، لینک آخر متن اضافه می‌شه.', K([B('🗑 حذف عکس بنر', 'p:rf:bd')], [B('❌ انصراف', 'p:h')])); }
    if (sub[0] === 'bd') await setS('banner_photo', '');
    const onr = (await S('on_ref')) === '1';
    return show(c, '👥 <b>رفرال و لول‌آپ</b>\nکاربران با دعوت دوستان ♥️ رایگان می‌گیرند و با افزایش دعوت‌ها لول می‌شوند.',
      K([B((onr ? '✅ روشن' : '⛔ خاموش') + ' — برای تغییر بزن', 'p:rf:t', onr ? 'success' : 'danger')], [B(`🎁 پاداش دعوت: ${await Si('refbonus')} ${COIN}`, 'p:rf:e:refbonus')],
        [B(`🚀 هر ${await Si('lvl_step')} دعوت = لول‌آپ`, 'p:rf:e:lvl_step')], [B(`🏆 هدیه لول‌آپ: ${await Si('lvl_bonus')} ${COIN}`, 'p:rf:e:lvl_bonus')],
        [B(`🛡 سقف دعوت روزانه: ${await Si('ref_cap')}`, 'p:rf:e:ref_cap')], [B('🖼 تنظیم بنر' + ((await S('banner_photo')) ? ' ✅' : ''), 'p:rf:bn')], [BACK()]));
  }
  if (act === 'rp') {
    if (sub[0] === 'b') { await run('UPDATE users SET banned=1 WHERE id=:u', { u: +sub[1] }); await cleanup(+sub[1]); }
    if (sub[0] === 'c') await run('DELETE FROM reports WHERE target=:t', { t: +sub[1] });
    const rows = [], lines = [];
    for (const g of await all('SELECT target,COUNT(*) AS c FROM reports GROUP BY target ORDER BY c DESC LIMIT 8')) {
      lines.push(`• <code>${g.target}</code> — ${g.c} گزارش`);
      rows.push([B(`🚫 بن ${g.target}`, `p:rp:b:${g.target}`, 'danger'), B('🧹 پاک', `p:rp:c:${g.target}`)]);
    }
    rows.push([BACK()]);
    return show(c, '🚩 <b>بیشترین گزارش‌ها</b>\n\n' + (lines.join('\n') || 'گزارشی نیست ✅'), K(...rows));
  }
  if (act === 'ad' && isOwner(uid)) {
    if (sub[0] === 'd') await run('DELETE FROM admins WHERE id=:i', { i: +sub[1] });
    if (sub[0] === 'a') { await setst(uid, 'pn:adm'); return show(c, '🛡 آیدی عددی ادمین جدید رو بفرست:', CANCEL_IN()); }
    const rows = (await all('SELECT id FROM admins ORDER BY id')).map(a => [B(`🗑 ${a.id}`, `p:ad:d:${a.id}`, 'danger')]);
    rows.push([B('➕ افزودن ادمین', 'p:ad:a', 'success')], [BACK()]);
    return show(c, '🛡 <b>ادمین‌ها</b>\nادمین‌ها به پنل و بخش‌ها رایگان دسترسی دارند (به‌جز مدیریت ادمین).', K(...rows));
  }
}

const BATCH = 25;
/** پیام همگانی دسته‌ای: هر بار ۲۵ نفر؛ با دکمهٔ «ادامه» (یا هر تعامل بعدیِ ادمین از طریق tick) ادامه می‌یابد. */
export async function broadcastStep(c) {
  const j = await kvGet('bc');
  if (!j) return show(c, '📣 ارسال فعالی نیست.', K([BACK()]));
  const ids = await all('SELECT id FROM users WHERE banned=0 AND id>:c ORDER BY id LIMIT :l', { c: j.cursor, l: BATCH });
  for (const u of ids) { const r = await tg('copyMessage', { chat_id: u.id, from_chat_id: j.from, message_id: j.mid }); r.ok ? j.ok++ : j.bad++; j.cursor = u.id; }
  if (ids.length < BATCH) {
    await kvDel('bc');
    await tell(j.admin, `📣 ارسال همگانی تمام شد.\n✅ موفق: ${j.ok}\n❌ ناموفق: ${j.bad}`);
    return c ? show(c, `📣 ارسال همگانی تمام شد.\n✅ موفق: ${j.ok} · ❌ ناموفق: ${j.bad}`, K([BACK()])) : null;
  }
  await kvSet('bc', j, 86400);
  return c ? show(c, `📣 در حال ارسال… ✅ ${j.ok} · ❌ ${j.bad}\n(هر دسته ${BATCH} نفر است؛ برای ادامه بزن)`, K([B('▶️ ادامه ارسال', 'p:bc:nx', 'success')], [BACK()])) : null;
}

export async function onInput(c, r, m) {
  const uid = c.uid, st = r.state.split(':'), t = String(m.text || '').trim(), kind = st[1], done = K([B('🛠 پنل', 'p:h')]);
  if (kind === 'price') {
    if (!/^\d+$/.test(t) || (st[2] === 'lvl_step' && +t < 1)) return tell(c.chat, '⚠️ یک عدد صحیح معتبر بفرست (حداقل ۱ برای تعداد دعوت هر لول).');
    await setS(st[2], +t); await setst(uid);
    return tell(c.chat, `✅ ذخیره شد: <b>${+t}</b> ${COIN}`, K([B('💰 قیمت‌ها', 'p:pr')], [B('🛠 پنل', 'p:h')]));
  }
  if (kind === 'rate') {
    const v = parseFloat(t.replace(',', '.'));
    if (!Number.isFinite(v) || v < 0 || v > 1e6) return tell(c.chat, '⚠️ یک عدد معتبر بفرست (مثلاً 0.01).');
    await setS(st[2], v.toFixed(9).replace(/0+$/, '').replace(/\.$/, '')); await setst(uid);
    return tell(c.chat, '✅ ذخیره شد.', K([B(`🛒 فروش ${COIN}`, 'p:pk')], [B('🛠 پنل', 'p:h')]));
  }
  if (kind === 'sizes') {
    const nums = t.replace(/،/g, ',').replace(/ /g, ',').split(',').filter(s => /^\d+$/.test(s.trim()) && +s > 0 && +s <= 1e6);
    if (!nums.length) return tell(c.chat, '⚠️ مثل این بفرست: <code>10,50,100,500</code>');
    await setS('buy_sizes', nums.slice(0, 8).join(',')); await setst(uid);
    return tell(c.chat, '✅ ذخیره شد.', K([B(`🛒 فروش ${COIN}`, 'p:pk')], [B('🛠 پنل', 'p:h')]));
  }
  if (kind === 'banner') {
    const cap = String(m.caption || m.text || '').trim();
    if (cap.length > 900) return tell(c.chat, '⚠️ متن بنر حداکثر ۹۰۰ حرف.');
    if (m.photo) await setS('banner_photo', m.photo[m.photo.length - 1].file_id);
    if (cap) await setS('banner_text', cap); else if (!m.photo) return tell(c.chat, '⚠️ عکس یا متن بفرست.');
    await setst(uid); await tell(c.chat, '✅ بنر ذخیره شد. پیش‌نمایش 👇'); return sendBanner(uid);
  }
  if (kind === 'ton') { await setS('ton', t === '-' ? '' : t); await setst(uid); return tell(c.chat, '✅ ذخیره شد.', done); }
  if (kind === 'sup') { const u = t.replace(/^@/, ''); await setS('support', u ? '@' + u : ''); await setst(uid); return tell(c.chat, '✅ پشتیبان تنظیم شد.', done); }
  if (kind === 'fj') {
    let ch = t; const o = m.forward_origin; if (o && o.chat) ch = o.chat.id;
    const g = await tg('getChat', { chat_id: /^-?\d+$/.test(String(ch)) ? Number(ch) : String(ch) });
    if (!g.ok) return tell(c.chat, '⚠️ چت پیدا نشد. یوزرنیم/آیدی را درست بفرست و ربات را ادمین کن.');
    const me = await tg('getMe', {}), mem = await tg('getChatMember', { chat_id: g.r.id, user_id: me.r.id });
    if (!mem.ok || !['administrator', 'creator'].includes(mem.r.status)) return tell(c.chat, '⚠️ ربات در این چت ادمین نیست. اول ادمینش کن و دوباره بفرست.');
    let link = g.r.username ? `https://t.me/${g.r.username}` : (g.r.invite_link || '');
    if (!link) { const l = await tg('exportChatInviteLink', { chat_id: g.r.id }); link = l.ok ? l.r : ''; }
    await run('INSERT OR REPLACE INTO fjoin(chat,title,link) VALUES(:c,:t,:l)', { c: String(g.r.id), t: g.r.title || g.r.username || String(g.r.id), l: link });
    await setst(uid);
    return tell(c.chat, `✅ «${esc(g.r.title || '')}» به جوین اجباری اضافه شد.`, K([B('📢 لیست', 'p:fj')], [B('🛠 پنل', 'p:h')]));
  }
  if (kind === 'user') {
    let row = null; if (/^-?\d+$/.test(t)) row = await user(+t);
    if (!row) row = await get('SELECT * FROM users WHERE code=:c', { c: t.split('l_').pop() });
    await setst(uid);
    if (!row) return tell(c.chat, '❌ پیدا نشد.', K([B('👥 کاربران', 'p:us')]));
    return tell(c.chat, `👤 <b>${esc(row.name)}</b>\nآیدی: <code>${row.id}</code>\nموجودی: <b>${row.bal}</b> ${COIN}\nوضعیت: ${row.banned ? '🚫 بن' : '✅ عادی'}`,
      K([B(`➕ ${COIN}`, `p:us:ca:${row.id}`, 'success'), B(`➖ ${COIN}`, `p:us:cs:${row.id}`, 'danger')], [row.banned ? B('✅ رفع بن', `p:us:u:${row.id}`) : B('🚫 بن', `p:us:b:${row.id}`, 'danger')], [B('🛠 پنل', 'p:h')]));
  }
  if (kind === 'coin') {
    if (!/^\d+$/.test(t)) return tell(c.chat, '⚠️ فقط عدد.');
    const tid = +st[2], n = +t, sign = st[3];
    await add(tid, sign === '+' ? n : -n); await setst(uid);
    await tell(tid, `${COIN} موجودیت توسط مدیریت ${sign === '+' ? 'افزایش' : 'کاهش'} یافت. موجودی: <b>${await bal(tid)}</b>`);
    return tell(c.chat, `✅ انجام شد. موجودی جدید: ${await bal(tid)} ${COIN}`, K([B('👥 کاربران', `p:us:v:${tid}`)], [B('🛠 پنل', 'p:h')]));
  }
  if (kind === 'bc') { await setst(uid); return tell(c.chat, 'آماده ارسال برای <b>همه کاربران</b>؟', K([B('✅ ارسال کن', `p:bc:go:${m.chat.id}:${m.message_id}`, 'success'), B('❌ لغو', 'p:h', 'danger')])); }
  if (kind === 'adm' && isOwner(uid)) {
    if (!/^\d+$/.test(t)) return tell(c.chat, '⚠️ آیدی عددی بفرست.');
    await run('INSERT OR IGNORE INTO admins(id) VALUES(:i)', { i: +t }); await setst(uid);
    return tell(c.chat, '✅ ادمین اضافه شد. (او باید یک‌بار ربات را استارت کرده باشد.)', K([B('🛡 ادمین‌ها', 'p:ad')], [B('🛠 پنل', 'p:h')]));
  }
  await setst(uid); return tell(c.chat, '⌛ منقضی شد.', done);
}
