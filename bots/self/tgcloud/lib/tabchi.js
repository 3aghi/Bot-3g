// تبچی (معادل Auto AD پایتون): تبلیغ زمان‌بندی‌شده و فوروارد خودکار پست کانال، با اکانت واردشدهٔ مالک.
// فقط به گروه/کانال‌هایی که خود مالک انتخاب می‌کند؛ هرگز پیام خصوصی انبوه به اعضا نمی‌فرستد.
// ایمنی: حداقل فاصله ۱۵ دقیقه، تا ۱۰ کار، تا ۳۰ مقصد، تأخیر بین ارسال‌ها، توقف ۳۰ دقیقه‌ای با FLOOD_WAIT.
import { ownerId, all, get, run, now, esc, btn, kb, panel, tg, send, answer, edit, kvGet, kvSet, kvDel } from './kit.js';
import { useAccount, loggedIn } from './account.js';

export const MIN_INTERVAL = 1, MAX_JOBS = 10, MAX_TARGETS = 30, PER_TICK = 4, PAGE = 8;
export const INTERVALS = [[1, '1د'], [2, '2د'], [3, '3د'], [4, '4د'], [5, '5د'], [10, '10د'], [15, '15د'], [30, '30د'], [60, '1س'], [180, '3س'], [360, '6س'], [1440, '24س']];
const short = (s, n) => (String(s).length > n ? String(s).slice(0, n - 1) + '…' : String(s));
export const MODES = { sel: '🎯 انتخابی', groups: '👥 همه گروه‌ها', pv: '👤 همه پیوی‌ها', both: '🌐 گروه‌ها + پیوی‌ها' };
export const MAX_ALL = 80, PV_DAY = 150;
const modeOf = async id => (await kvGet(`tbm:${id}`)) || 'sel';
const KIND = { ad: '📢 تبلیغ', fwd: '🔁 فوروارد کانال' };

export const jobsOf = () => all('SELECT * FROM tjobs ORDER BY id', {});
const jobOf = id => get('SELECT * FROM tjobs WHERE id=:i', { i: Number(id) });
const rawTargets = id => all('SELECT * FROM ttargets WHERE job_id=:i ORDER BY id', { i: Number(id) });
// مقصدهای کار: انتخابی، یا همهٔ گروه‌ها/پیوی‌های موجود اکانت (از فهرست زندهٔ اکانت)
async function targetsOf(id, forRun = false) {
  const mode = await modeOf(id);
  if (mode === 'sel' || !forRun) return rawTargets(id);
  let list = [];
  if (mode === 'groups' || mode === 'both') { const d = await dialogs(false); list.push(...(d || []).filter(c => c.k !== 'ch').slice(0, MAX_ALL).map(c => ({ k: c.k, cid: c.id, h: c.h, title: c.t }))); }
  if (mode === 'pv' || mode === 'both') { let p = await kvGet('tb_pvs'); if (!p) { const r = await useAccount('pvs'); p = r.ok ? r.r.chats : []; await kvSet('tb_pvs', p, 600); } list.push(...p.map(c => ({ k: 'u', cid: c.id, h: c.h, title: c.t, pv: 1 }))); }
  return list;
}

/** فهرست کارها: kind = 'ad' (تبلیغات) یا 'fwd' (فوروارد کانال) — مثل پایتون دو صفحهٔ جدا. */
export async function tbMenu(kind = 'ad') {
  kind = kind === 'fwd' ? 'fwd' : 'ad';
  const all_ = await jobsOf(), jobs = all_.filter(j => j.kind === kind);
  const title = kind === 'ad' ? '📢 <b>Ads | تبلیغات (تبچی)</b>' : '🔁 <b>Forward | فوروارد خودکار پست کانال</b>';
  const hint = kind === 'ad' ? 'بنر بساز، مقصد و زمان را تعیین کن؛ سلف طبق زمان‌بندی ارسال می‌کند.' : 'کانال مبدا را با لینک/آیدی بده؛ هر پست جدید کانال به مقصدها فوروارد می‌شود.';
  const rows = [[btn((kind === 'ad' ? '• ' : '') + '📢 تبلیغات', 's:ads', ''), btn((kind === 'fwd' ? '• ' : '') + '🔁 فوروارد کانال', 's:fwds', '')]];
  for (const j of jobs) rows.push([btn(`${j.enabled ? '✅' : '⛔'} ${short(j.name || 'بدون نام', 24)}`, `s:tbj:${j.id}`, '')]);
  if (jobs.length < MAX_JOBS) rows.push([btn(kind === 'ad' ? '➕ تبلیغ جدید' : '➕ فوروارد جدید', `s:tbn:${kind}`, 'success')]);
  rows.push([btn('🔙 بازگشت', 's:tabchi', '')]);
  return [`${title}\n${hint}\n\n` + (jobs.length ? jobs.map(j => `${j.enabled ? '✅' : '⛔'} ${esc(j.name || 'بدون نام')}`).join('\n') : 'هنوز موردی ساخته نشده.'), kb(...rows)];
}
export async function tbJob(id) {
  const j = await jobOf(id); if (!j) return tbMenu();
  const t = await targetsOf(id), mode = await modeOf(id);
  const lr = j.last_run ? new Date(j.last_run * 1000).toLocaleString('fa-IR', { timeZone: 'Asia/Tehran', hour12: false }) : '—', st = j.enabled ? '✅ روشن' : '⛔ خاموش';
  const tgt = mode === 'sel' ? `${MODES.sel} (${t.length} چت)` : MODES[mode];
  if (j.kind === 'ad') {
    const ban = j.src_msg ? '📎 ' + esc(short(j.prev || j.body, 45)) : j.body ? esc(short(j.body, 40)) : 'ثبت نشده';
    return [`📢 <b>${esc(j.name || 'تبلیغ')}</b>\n📝 بنر: ${ban}\n🎯 مقصد: ${tgt}\n⏱ هر ${j.interval_min} دقیقه\nوضعیت: ${st}\n🕓 آخرین ارسال: ${lr}`,
      kb([btn(j.enabled ? '⏸ خاموش' : '▶️ روشن', `s:tbg:${j.id}`, ''), btn('🚀 ارسال فوری', `s:tbr:${j.id}`, '')],
        [btn('📝 بنر', `s:tbe:${j.id}:b`, ''), btn('🎯 مقصد', `s:tbo:${j.id}`, '')], [btn('⏱ زمان', `s:tbi:${j.id}`, ''), btn('✏️ نام', `s:tbe:${j.id}:n`, '')],
        [btn('🗑 حذف', `s:tbd:${j.id}`, 'danger'), btn('🔙', 's:ads', '')])];
  }
  return [`🔁 <b>${esc(j.name || 'فوروارد')}</b>\n📡 کانال مبدا: ${esc(j.src ? '@' + j.src.replace(/^@/, '') : 'ثبت نشده')}\n🎯 مقصد: ${tgt}\nوضعیت: ${st}`,
    kb([btn(j.enabled ? '⏸ خاموش' : '▶️ روشن', `s:tbg:${j.id}`, '')], [btn('📡 کانال مبدا', `s:tbe:${j.id}:s`, ''), btn('🎯 مقصد', `s:tbo:${j.id}`, '')],
      [btn('✏️ نام', `s:tbe:${j.id}:n`, ''), btn('🗑 حذف', `s:tbd:${j.id}`, 'danger')], [btn('🔙', 's:fwds', '')])];
}
async function tbModes(id) {
  const rows = Object.entries(MODES).map(([m, t]) => [btn(t, `s:tbm:${id}:${m}`, '')]); rows.push([btn('🔙', `s:tbj:${id}`, '')]);
  return ['🎯 <b>مقصد ارسال</b>\nانتخابی = مقصدها را با لینک، آیدی یا فوروارد یک پیام اضافه می‌کنی یا از فهرست گفتگوها تیک می‌زنی.\nهمه گروه‌ها / پیوی‌ها = به همهٔ گفتگوهای موجود اکانت (با سقف و مکث ایمن).', kb(...rows)];
}
async function tbInterval(id) {
  const rows = INTERVALS.map(([m, t]) => btn(t, `s:tbv:${id}:${m}`, '')), kr = []; for (let k = 0; k < rows.length; k += 4) kr.push(rows.slice(k, k + 4));
  kr.push([btn('✍️ دلخواه (دقیقه)', `s:tbe:${id}:i`, '')], [btn('🔙', `s:tbj:${id}`, '')]);
  return ['⏱ <b>فاصله ارسال</b>\nاز ۱ دقیقه به بالا هر عددی. فاصلهٔ خیلی کم با تعداد مقصد زیاد ممکن است تلگرام را محدود کند؛ بین هر ارسال چند ثانیه مکث می‌شود.', kb(...kr)];
}
export async function dialogs(force) {
  // فهرست ۳۰ دقیقه کش می‌شود؛ ورق زدن صفحه‌ها هرگز دوباره از تلگرام نمی‌خواند (قبلاً هنگ می‌کرد)
  let d = await kvGet('tb_dlg'); const ts = Number(await kvGet('tb_dlg_ts') || 0);
  if (!d || (force && now() - ts > 120)) { const r = await useAccount('dialogs'); if (r.ok) { d = r.r.chats || []; await kvSet('tb_dlg', d, 1800); await kvSet('tb_dlg_ts', now(), 1800); } else if (!d) return null; }
  return d;
}
export async function tbTargets(id, page = 0) {
  const j = await jobOf(id); if (!j) return tbMenu();
  const d = await dialogs(page === 0);
  if (!d) return [panel('🎯 مقصدها', ['خواندن فهرست گروه‌ها از اکانت ناموفق بود؛ بعداً دوباره امتحان کن.']), kb([btn('بازگشت', `s:tbj:${id}`, '')])];
  const chosen = new Set((await targetsOf(id)).map(x => x.cid));
  const view = d.slice(page * PAGE, page * PAGE + PAGE);
  const rows = view.map((c, i) => [btn(`${chosen.has(c.id) ? '☑️' : '⬜️'} ${short(c.t || c.id, 28)}${c.k === 'ch' ? ' 📣' : ''}`, `s:tbx:${id}:${page * PAGE + i}`, '')]);
  const nav = [];
  if (page > 0) nav.push(btn('◀️', `s:tbt:${id}:${page - 1}`, ''));
  if ((page + 1) * PAGE < d.length) nav.push(btn('▶️', `s:tbt:${id}:${page + 1}`, ''));
  if (nav.length) rows.push(nav);
  rows.push([btn('➕ با لینک/آیدی/فوروارد', `s:tba:${id}`, '')], [btn('✔️ تمام', `s:tbj:${id}`, 'success')]);
  return [panel('🎯 مقصدها', [`انتخاب‌شده: ${chosen.size} از حداکثر ${MAX_TARGETS}`, d.length ? '' : 'اکانت در هیچ گروه/کانال قابل‌ارسالی نیست.'].filter(Boolean)), kb(...rows)];
}
async function toggleTarget(id, idx) {
  const d = await dialogs(false); const c = d?.[idx]; if (!c) return 'فهرست منقضی شد؛ دوباره باز کن.';
  const ex = await get('SELECT id FROM ttargets WHERE job_id=:j AND cid=:c', { j: Number(id), c: c.id });
  if (ex) { await run('DELETE FROM ttargets WHERE id=:i', { i: ex.id }); return ''; }
  if ((await targetsOf(id)).length >= MAX_TARGETS) return `حداکثر ${MAX_TARGETS} مقصد.`;
  await run('INSERT INTO ttargets(job_id,k,cid,h,title) VALUES(:j,:k,:c,:h,:t)', { j: Number(id), k: c.k, c: c.id, h: c.h, t: c.t });
  return '';
}

const FLOOD = /FLOOD_WAIT|PEER_FLOOD|SLOWMODE|USER_BANNED_IN_CHANNEL|CHAT_WRITE_FORBIDDEN/;
async function cooldown() { const c = await kvGet('tb_cool'); return !!c; }
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function pvCapOk() {
  const d = Math.floor(now() / 86400), c = (await kvGet('tb_pvcnt')) || { d, n: 0 };
  if (c.d !== d) { c.d = d; c.n = 0; }
  if (c.n >= PV_DAY) return false;
  c.n++; await kvSet('tb_pvcnt', c, 172800); return true;
}
async function runAd(j) {
  const t = await targetsOf(j.id, true);
  if (!t.length || !(j.body || j.src_msg)) { await run('UPDATE tjobs SET last_run=:n,cursor=0 WHERE id=:i', { n: now(), i: j.id }); return false; }
  let cur = j.cursor || 0, sent = 0;
  while (cur < t.length && sent < PER_TICK) {
    const x = t[cur++];
    if (x.pv && !await pvCapOk()) { cur = t.length; break; }
    const r = j.src_msg ? await useAccount('fwd', { from: { k: 'me' }, to: { k: x.k, id: x.cid, h: x.h }, ids: [j.src_msg], drop: true }) : await useAccount('post', { k: x.k, id: x.cid, h: x.h, text: j.body });
    if (!r.ok && FLOOD.test(r.error || '')) { await kvSet('tb_cool', 1, 1800); break; }
    sent++; await sleep(2000 + Math.floor(Math.random() * 2000));
  }
  const done = cur >= t.length || await cooldown();
  await run('UPDATE tjobs SET cursor=:c, last_run=:n WHERE id=:i', { c: done ? 0 : cur, n: done ? now() : j.last_run, i: j.id });
  return !done;
}
async function runFwd(j) {
  const t = (await targetsOf(j.id, true)).filter(x => !x.pv); if (!t.length || !j.src) return;
  const src = await kvGet(`tb_src:${j.id}`) || await (async () => { if (/^\d+$/.test(j.src)) { const c = ((await dialogs(true)) || []).find(x => String(x.id) === j.src); return c ? { k: c.k, id: c.id, h: c.h } : null; } const r = await useAccount('resolve', { chat: j.src }); if (!r.ok) return null; const v = { k: r.r.k, id: r.r.id, h: r.r.h }; await kvSet(`tb_src:${j.id}`, v, 86400); return v; })();
  if (!src) return;
  const h = await useAccount('history', { ...src, min: j.last_msg });
  if (!h.ok) return;
  if (!j.last_msg) { await run('UPDATE tjobs SET last_msg=:m WHERE id=:i', { m: h.r.last, i: j.id }); return; } // اولین بار: فقط نقطهٔ شروع
  const ids = h.r.ids || []; if (!ids.length) return;
  for (const x of t.slice(0, MAX_TARGETS)) {
    let r = await useAccount('fwd', { from: src, to: { k: x.k, id: x.cid, h: x.h }, ids });
    if (!r.ok && !FLOOD.test(r.error || '')) r = await useAccount('fwd', { from: src, to: { k: x.k, id: x.cid, h: x.h }, ids, drop: true }); // محتوای محافظت‌شده: کپی بدون سرنویس
    if (!r.ok && FLOOD.test(r.error || '')) { await kvSet('tb_cool', 1, 1800); break; }
    await sleep(2000 + Math.floor(Math.random() * 2000));
  }
  await run('UPDATE tjobs SET last_msg=:m,last_run=:n WHERE id=:i', { m: ids[ids.length - 1], n: now(), i: j.id });
}
/** از tick صدا زده می‌شود. 'fast' = کار فعال هست و ۱۵ ثانیه بعد دوباره. */
export async function tbTick() {
  const jobs = (await jobsOf()).filter(j => j.enabled);
  if (!jobs.length || !await loggedIn()) return false;
  if (await cooldown()) return 'fast';
  const nw = now();
  for (const j of jobs) {
    if (j.kind === 'ad') {
      if (j.cursor > 0 || nw - j.last_run >= Math.max(MIN_INTERVAL, j.interval_min) * 60) { await runAd(j); break; } // هر تیک یک کار
    } else if (nw - j.last_run >= 40 || !j.last_msg) { await runFwd(j); }
  }
  return 'fast';
}
export async function tbRunNow(id) { const j = await jobOf(id); if (!j || j.kind !== 'ad') return false; await run('UPDATE tjobs SET cursor=0 WHERE id=:i', { i: j.id }); await runAd({ ...j, cursor: 0 }); return true; }

/** callback: s:tb* ؛ true اگر مربوط بود. فقط مالک. */
export async function tbCallback(q, deps = {}) {
  const [, act, a1, a2] = String(q.data || '').split(':');
  if (!act || !(act.startsWith('tb') || act === 'ads' || act === 'fwds')) return false;
  if (q.from.id !== ownerId()) { await answer(q, 'فقط سازندهٔ ربات.', true); return true; }
  if (!await loggedIn()) { await answer(q, 'اول اکانت را وصل کن.', true); return true; }
  if (deps.tierOf && !['promax', 'vip'].includes(await deps.tierOf(q.from.id))) { await answer(q, 'تبچی از پلن Pro Max به بالاست.', true); return true; }
  const show = async v => { const [t, k] = await v; await edit(q, t, k); };
  if (act === 'tb' || act === 'ads' || act === 'fwds') { await answer(q); await show(tbMenu(act === 'fwds' ? 'fwd' : 'ad')); return true; }
  if (act === 'tbn') {
    if ((await jobsOf()).filter(x => x.kind === a1).length >= MAX_JOBS) { await answer(q, `حداکثر ${MAX_JOBS} مورد.`, true); return true; }
    const r = await get('INSERT INTO tjobs(kind,name) VALUES(:k,:n) RETURNING id', { k: a1 === 'ad' ? 'ad' : 'fwd', n: a1 === 'ad' ? 'تبلیغ جدید' : 'فوروارد جدید' });
    await answer(q); await show(tbJob(r.id)); return true;
  }
  const id = Number(a1), j = await jobOf(id);
  if (act === 'tbj') { await answer(q); await show(tbJob(id)); return true; }
  if (act === 'tbo') { await answer(q); await show(tbModes(id)); return true; }
  if (act === 'tbi') { await answer(q); await show(tbInterval(id)); return true; }
  if (act === 'tbv') { await run('UPDATE tjobs SET interval_min=:n WHERE id=:i', { n: Math.max(MIN_INTERVAL, Number(a2)), i: id }); await answer(q, 'ثبت شد'); await show(tbJob(id)); return true; }
  if (act === 'tbt') { await answer(q); await show(tbTargets(id, Number(a2) || 0)); return true; }
  if (act === 'tbx') { const e = await toggleTarget(id, Number(a2)); await answer(q, e, !!e); await show(tbTargets(id, Math.floor(Number(a2) / PAGE))); return true; }
  if (act === 'tbg') {
    if (j && !j.enabled && (await modeOf(id)) === 'sel' && !(await targetsOf(id)).length) { await answer(q, 'اول مقصد انتخاب کن (🎯 مقصد).', true); return true; }
    if (j && !j.enabled && j.kind === 'ad' && !(j.body || j.src_msg)) { await answer(q, 'اول بنر را بساز (📝 بنر).', true); return true; }
    if (j && !j.enabled && j.kind === 'fwd' && !j.src) { await answer(q, 'اول کانال مبدا را بده (📡 کانال مبدا).', true); return true; }
    await run('UPDATE tjobs SET enabled=1-enabled,cursor=0 WHERE id=:i', { i: id }); await answer(q); await show(tbJob(id)); return true;
  }
  if (act === 'tbr') {
    const ok = await tbRunNow(id); await answer(q, ok ? 'ارسال شروع شد (ممکن است چند ثانیه طول بکشد).' : 'اول بنر و مقصد را بساز.', !ok); await show(tbJob(id)); return true;
  }
  if (act === 'tbm') {
    if (a2 && MODES[a2]) { if (j?.kind === 'fwd' && (a2 === 'pv' || a2 === 'both')) { await answer(q, 'فوروارد کانال فقط به گروه‌ها/کانال‌هاست.', true); return true; } await kvSet(`tbm:${id}`, a2); await answer(q, MODES[a2] + (a2 === 'pv' || a2 === 'both' ? ` — حداکثر ${PV_DAY} پیوی در روز` : '')); }
    else await answer(q);
    await show(a2 === 'sel' ? tbTargets(id, 0) : tbJob(id)); return true;
  }
  if (act === 'tbd') { await answer(q); await edit(q, '⚠️ حذف شود؟', kb([btn('✅ بله', `s:tbk:${id}`, 'danger'), btn('❌ خیر', `s:tbj:${id}`, '')])); return true; }
  if (act === 'tbk') { await run('DELETE FROM ttargets WHERE job_id=:i', { i: id }); await run('DELETE FROM tjobs WHERE id=:i', { i: id }); await kvDel(`tbm:${id}`); await answer(q, 'حذف شد.'); await show(tbMenu(j?.kind)); return true; }
  if (act === 'tba') { await kvSet(`st:${q.from.id}`, { a: 'tbtadd', id }, 180); await answer(q); await send(q.message.chat.id, '➕ <b>مقصد جدید</b>\nلینک گروه/کانال، @یوزرنیم، آیدی عددی یا یک پیام فورواردشده از آن چت را همین حالا بفرست (تا ۳ دقیقه). «لغو» = انصراف'); return true; }
  if (act === 'tbe') {
    const kind = a2;
    if (kind === 'b') { await kvSet('tb_pend', { job: id, until: now() + 180 }, 200); await kvSet(`st:${q.from.id}`, { a: 'tbebody', id }, 180); await answer(q); await send(q.message.chat.id, '📝 <b>بنر</b> را همین حالا بفرست (تا ۳ دقیقه فرصت داری).\nهر چیزی قبول است: متن با هر فرمت و نقل‌قول، عکس+کپشن، ویدیو، موزیک، ویس، فایل، استیکر…\n👈 بنر را <b>داخل پیام‌های ذخیره‌شده (یا هر چتِ اکانت)</b> بفرست؛ دقیقاً با همان فرمت ارسال می‌شود و نسخه‌ای در Saved Messages نگه داشته می‌شود.\n💡 یا روی یک پیام (مثلاً پست کانال) ریپلای کن و بنویس <code>همین</code>.\n✍️ ساده‌تر: همین‌جا (در ربات) هم می‌توانی فقط متن بنر را تایپ کنی.\n«لغو» = انصراف'); return true; }
    const st = { n: ['tbename', '✏️ نام را بفرست. «لغو» = انصراف'], s: ['tbsrc', '📡 <b>کانال مبدا</b>\nلینک کانال، @یوزرنیم، آیدی عددی یا یک پست فورواردشده از کانال را بفرست.\n«لغو» = انصراف'], i: ['tbeint', `⏱ عدد دقیقه را بفرست (مثلاً 4). حداقل ${MIN_INTERVAL}. «لغو» = انصراف`] }[kind];
    if (!st) { await answer(q); return true; }
    await kvSet(`st:${q.from.id}`, { a: st[0], id }, 180); await answer(q); await send(q.message.chat.id, st[1]); return true;
  }
  await answer(q); return true;
}
// لینک/@یوزرنیم/آیدی/پیام فورواردشده → { k, id, h, t } (آیدی‌ها از فهرست گفتگوهای اکانت پیدا می‌شوند؛ اسکن جدید نیست)
export async function resolveInput(m) {
  const fc = m.forward_from_chat || m.forward_origin?.chat || m.sender_chat;
  const text = String(m.text || '').trim();
  let uname = fc?.username || '', num = fc && !fc.username ? String(fc.id) : '';
  if (!uname && !num) {
    const t = text.replace(/^https?:\/\//i, '').replace(/^(www\.)?(t|telegram)\.me\//i, '');
    if (/^\+|^joinchat\//i.test(t)) return { err: 'لینک دعوت خصوصی پشتیبانی نمی‌شود؛ یوزرنیم یا آیدی عددی بده.' };
    const c = /^c\/(\d+)/.exec(t); if (c) num = c[1];
    else { const mm = /^@?([A-Za-z][A-Za-z0-9_]{3,31})(?:\/.*)?$/.exec(t); if (mm) uname = mm[1]; else if (/^-?\d{5,}$/.test(t)) num = t; }
  }
  if (uname) { const r = await useAccount('resolve', { chat: uname }); return r.ok ? { ...r.r } : { err: 'پیدا نشد؛ مطمئن شو اکانت می‌تواند آن را ببیند.' }; }
  if (num) {
    const id = num.replace(/^-100/, '').replace(/^-/, ''), d = await dialogs(true), c = (d || []).find(x => String(x.id) === id);
    return c ? { k: c.k, id: c.id, h: c.h, t: c.t } : { err: 'این چت در گفتگوهای اکانت پیدا نشد؛ لینک یا @یوزرنیمش را بده.' };
  }
  return { err: 'متوجه نشدم؛ لینک، @یوزرنیم، آیدی عددی یا یک پیام فورواردشده بفرست.' };
}
/** پیام مالک در وضعیت‌های tb*؛ true اگر مدیریت شد. (بنر با هر نوع پیام: در خود اکانت گرفته می‌شود) */
export async function tbMessage(m, state) {
  if (!state?.a || !String(state.a).startsWith('tb') || m.from.id !== ownerId()) return false;
  const text = String(m.text || '').trim();
  const done = async id => { await kvDel(`st:${m.from.id}`); await kvDel('tb_pend'); const [t, k] = await tbJob(id); await send(m.chat.id, t, k); return true; };
  if (/^(لغو|cancel)$/i.test(text)) { await kvDel(`st:${m.from.id}`); await kvDel('tb_pend'); const [t, k] = await tbMenu('ad'); await send(m.chat.id, 'لغو شد.'); await send(m.chat.id, t, k); return true; }
  if (state.a === 'tbebody') {
    if (!text) { await send(m.chat.id, 'بنرِ غیرمتنی را داخل پیام‌های ذخیره‌شدهٔ اکانت بفرست (نه اینجا)؛ یا اینجا متن بفرست.'); return true; }
    await run("UPDATE tjobs SET body=:b,prev=:b,src_msg=0,name=CASE WHEN name IN ('','تبلیغ جدید','بنر جدید') THEN :n ELSE name END WHERE id=:i", { b: text.slice(0, 3000), n: short(text, 24), i: state.id }); return done(state.id);
  }
  if (state.a === 'tbename') { if (!text) return true; await run('UPDATE tjobs SET name=:n WHERE id=:i', { n: text.slice(0, 40), i: state.id }); return done(state.id); }
  if (state.a === 'tbeint') {
    const n = Number(text.replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
    if (!Number.isInteger(n) || n < MIN_INTERVAL || n > 10080) { await send(m.chat.id, `عدد صحیح بین ${MIN_INTERVAL} تا ۱۰۰۸۰ بفرست.`); return true; }
    await run('UPDATE tjobs SET interval_min=:n WHERE id=:i', { n, i: state.id }); return done(state.id);
  }
  if (state.a === 'tbsrc') {
    const r = await resolveInput(m); if (r.err) { await send(m.chat.id, '⚠️ ' + r.err); return true; }
    if (r.k !== 'ch' && r.k !== 'g') { await send(m.chat.id, 'مبدا باید کانال یا گروه باشد.'); return true; }
    await kvDel(`tb_src:${state.id}`); const un = /^@?([A-Za-z][A-Za-z0-9_]{3,31})/.exec(text.replace(/^https?:\/\/(www\.)?(t|telegram)\.me\//i, ''))?.[1] || m.forward_from_chat?.username || '';
    await run('UPDATE tjobs SET src=:s,last_msg=0,name=CASE WHEN name IN (\'\',\'فوروارد جدید\') THEN :n ELSE name END WHERE id=:i', { s: un || String(r.id), n: short(r.t || un, 24), i: state.id });
    await kvSet(`tb_src:${state.id}`, { k: r.k, id: r.id, h: r.h }, 86400); return done(state.id);
  }
  if (state.a === 'tbtadd') {
    const r = await resolveInput(m); if (r.err) { await send(m.chat.id, '⚠️ ' + r.err); return true; }
    if ((await targetsOf(state.id)).length >= MAX_TARGETS) { await send(m.chat.id, `حداکثر ${MAX_TARGETS} مقصد.`); return true; }
    if (!(await get('SELECT id FROM ttargets WHERE job_id=:j AND cid=:c', { j: state.id, c: String(r.id) }))) await run('INSERT INTO ttargets(job_id,k,cid,h,title) VALUES(:j,:k,:c,:h,:t)', { j: state.id, k: r.k, c: String(r.id), h: String(r.h), t: r.t || '' });
    await kvDel(`st:${m.from.id}`); await send(m.chat.id, `✅ مقصد اضافه شد: ${esc(r.t || r.id)}`); const [t, k] = await tbTargets(state.id, 0); await send(m.chat.id, t, k); return true;
  }
  return false;
}
