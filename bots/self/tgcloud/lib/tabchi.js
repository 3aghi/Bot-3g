// تبچی (معادل Auto AD پایتون): تبلیغ زمان‌بندی‌شده و فوروارد خودکار پست کانال، با اکانت واردشدهٔ مالک.
// فقط به گروه/کانال‌هایی که خود مالک انتخاب می‌کند؛ هرگز پیام خصوصی انبوه به اعضا نمی‌فرستد.
// ایمنی: حداقل فاصله ۱۵ دقیقه، تا ۱۰ کار، تا ۳۰ مقصد، تأخیر بین ارسال‌ها، توقف ۳۰ دقیقه‌ای با FLOOD_WAIT.
import { ownerId, all, get, run, now, esc, btn, kb, panel, tg, send, answer, edit, kvGet, kvSet, kvDel } from './kit.js';
import { useAccount, loggedIn } from './account.js';

export const MIN_INTERVAL = 15, MAX_JOBS = 10, MAX_TARGETS = 30, PER_TICK = 4, PAGE = 8;
const short = (s, n) => (String(s).length > n ? String(s).slice(0, n - 1) + '…' : String(s));
export const MODES = { sel: 'انتخابی', groups: 'همهٔ گروه‌ها', pv: 'همهٔ پیوی‌ها', both: 'گروه‌ها + پیوی‌ها' };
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
  if (all_.length < MAX_JOBS) rows.push([btn(kind === 'ad' ? '➕ تبلیغ جدید' : '➕ فوروارد جدید', `s:tbn:${kind}`, 'success')]);
  rows.push([btn('🔙 بازگشت', 's:tabchi', '')]);
  return [`${title}\n${hint}\n\n` + (jobs.length ? jobs.map(j => `${j.enabled ? '✅' : '⛔'} ${esc(j.name || 'بدون نام')}`).join('\n') : 'هنوز موردی ساخته نشده.'), kb(...rows)];
}
export async function tbJob(id) {
  const j = await jobOf(id); if (!j) return tbMenu();
  const t = await targetsOf(id);
  const mode = await modeOf(id);
  const lines = [`نوع: ${KIND[j.kind]}`, j.kind === 'ad' ? `بنر: ${esc(short(j.body || 'ثبت نشده', 60))}` : `کانال مبدا: ${esc(j.src || '—')}`, `مقصد: ${mode === 'sel' ? t.length + ' چت (انتخابی)' : MODES[mode]}`, ...(j.kind === 'ad' ? [`⏱ هر ${j.interval_min} دقیقه`] : []), `وضعیت: ${j.enabled ? '✅ روشن' : '⛔ خاموش'}`, `آخرین اجرا: ${j.last_run ? new Date(j.last_run * 1000).toISOString().replace('T', ' ').slice(0, 16) : '—'}`];
  const r1 = [btn(j.enabled ? '⏸ خاموش' : '▶️ روشن', `s:tbg:${j.id}`, ''), btn('🎯 مقصدها', `s:tbt:${j.id}:0`, ''), btn('🧭 ' + MODES[mode], `s:tbm:${j.id}`, '')];
  if (j.kind === 'ad') r1.push(btn('🚀 ارسال فوری', `s:tbr:${j.id}`, ''));
  const r2 = [];
  if (j.kind === 'ad') r2.push(btn('✏️ متن بنر', `s:tbe:${j.id}:b`, ''), btn('⏱ فاصله', `s:tbe:${j.id}:i`, ''));
  r2.push(btn('🗑 حذف', `s:tbd:${j.id}`, 'danger'));
  return [panel(`${KIND[j.kind]} ${esc(j.name || '')}`, lines), kb(r1, r2, [btn('🔙 بازگشت', j.kind === 'fwd' ? 's:fwds' : 's:ads', '')])];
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
  rows.push([btn('✔️ تمام', `s:tbj:${id}`, 'success')]);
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
  if (!t.length || !j.body) { await run('UPDATE tjobs SET last_run=:n,cursor=0 WHERE id=:i', { n: now(), i: j.id }); return false; }
  let cur = j.cursor || 0, sent = 0;
  while (cur < t.length && sent < PER_TICK) {
    const x = t[cur++];
    if (x.pv && !await pvCapOk()) { cur = t.length; break; }
    const r = await useAccount('post', { k: x.k, id: x.cid, h: x.h, text: j.body });
    if (!r.ok && FLOOD.test(r.error || '')) { await kvSet('tb_cool', 1, 1800); break; }
    sent++; await sleep(2000 + Math.floor(Math.random() * 2000));
  }
  const done = cur >= t.length || await cooldown();
  await run('UPDATE tjobs SET cursor=:c, last_run=:n WHERE id=:i', { c: done ? 0 : cur, n: done ? now() : j.last_run, i: j.id });
  return !done;
}
async function runFwd(j) {
  const t = (await targetsOf(j.id, true)).filter(x => !x.pv); if (!t.length || !j.src) return;
  const src = await kvGet(`tb_src:${j.id}`) || await (async () => { const r = await useAccount('resolve', { chat: j.src }); if (!r.ok) return null; const v = { k: r.r.k, id: r.r.id, h: r.r.h }; await kvSet(`tb_src:${j.id}`, v, 86400); return v; })();
  if (!src) return;
  const h = await useAccount('history', { ...src, min: j.last_msg });
  if (!h.ok) return;
  if (!j.last_msg) { await run('UPDATE tjobs SET last_msg=:m WHERE id=:i', { m: h.r.last, i: j.id }); return; } // اولین بار: فقط نقطهٔ شروع
  const ids = h.r.ids || []; if (!ids.length) return;
  for (const x of t.slice(0, MAX_TARGETS)) {
    const r = await useAccount('fwd', { from: src, to: { k: x.k, id: x.cid, h: x.h }, ids });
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
    if ((await jobsOf()).length >= MAX_JOBS) { await answer(q, `حداکثر ${MAX_JOBS} کار.`, true); return true; }
    await kvSet(`st:${q.from.id}`, { a: a1 === 'ad' ? 'tbad' : 'tbfwd' }); await answer(q);
    await send(q.message.chat.id, a1 === 'ad' ? 'متن بنر تبلیغ را بفرست.' : 'کانال مبدا را بفرست (@یوزرنیم یا لینک t.me/…).'); return true;
  }
  const id = Number(a1);
  if (act === 'tbj') { await answer(q); await show(tbJob(id)); return true; }
  if (act === 'tbt') { await answer(q); await show(tbTargets(id, Number(a2) || 0)); return true; }
  if (act === 'tbx') { const e = await toggleTarget(id, Number(a2)); await answer(q, e, !!e); await show(tbTargets(id, Math.floor(Number(a2) / PAGE))); return true; }
  if (act === 'tbg') {
    const j = await jobOf(id);
    if (j && !j.enabled && (await modeOf(id)) === 'sel' && !(await targetsOf(id)).length) { await answer(q, 'اول مقصد انتخاب کن.', true); return true; }
    if (j && !j.enabled && j.kind === 'ad' && !j.body) { await answer(q, 'اول متن بنر را بنویس.', true); return true; }
    await run('UPDATE tjobs SET enabled=1-enabled,cursor=0 WHERE id=:i', { i: id }); await answer(q); await show(tbJob(id)); return true;
  }
  if (act === 'tbr') {
    const ok = await tbRunNow(id); await answer(q, ok ? 'ارسال شروع شد (ممکن است چند ثانیه طول بکشد).' : 'ناموفق.', !ok); await show(tbJob(id)); return true;
  }
  if (act === 'tbm') {
    const keys = Object.keys(MODES), cur = await modeOf(id), j = await jobOf(id);
    let nx = keys[(keys.indexOf(cur) + 1) % keys.length]; if (j?.kind === 'fwd' && (nx === 'pv')) nx = 'both'; if (j?.kind === 'fwd' && nx === 'both') nx = 'sel';
    await kvSet(`tbm:${id}`, nx); await answer(q, MODES[nx] + (nx === 'pv' || nx === 'both' ? ` — فقط طرف‌حساب‌های موجود، حداکثر ${PV_DAY} پیوی در روز` : '')); await show(tbJob(id)); return true;
  }
  if (act === 'tbd') { await run('DELETE FROM ttargets WHERE job_id=:i', { i: id }); await run('DELETE FROM tjobs WHERE id=:i', { i: id }); await answer(q, 'حذف شد.'); await show(tbMenu(j?.kind)); return true; }
  if (act === 'tbe') { await kvSet(`st:${q.from.id}`, { a: a2 === 'b' ? 'tbebody' : 'tbeint', id }); await answer(q); await send(q.message.chat.id, a2 === 'b' ? 'متن جدید بنر را بفرست.' : `فاصله به دقیقه (حداقل ${MIN_INTERVAL}).`); return true; }
  await answer(q); return true;
}
/** پیام متنی مالک در وضعیت‌های tb*؛ true اگر مدیریت شد. */
export async function tbMessage(m, state) {
  if (!state?.a || !String(state.a).startsWith('tb') || m.from.id !== ownerId()) return false;
  const text = String(m.text || '').trim(); if (!text) return false;
  const done = async id => { await kvDel(`st:${m.from.id}`); const [t, k] = await tbJob(id); await send(m.chat.id, t, k); return true; };
  if (state.a === 'tbad') { const r = await get("INSERT INTO tjobs(kind,name,body) VALUES('ad',:n,:b) RETURNING id", { n: short(text, 24), b: text.slice(0, 3000) }); return done(r.id); }
  if (state.a === 'tbebody') { await run('UPDATE tjobs SET body=:b,name=:n WHERE id=:i', { b: text.slice(0, 3000), n: short(text, 24), i: state.id }); return done(state.id); }
  if (state.a === 'tbeint') {
    const n = Number(text.replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
    if (!Number.isInteger(n) || n < MIN_INTERVAL || n > 10080) { await send(m.chat.id, `عدد صحیح بین ${MIN_INTERVAL} تا ۱۰۰۸۰ بفرست.`); return true; }
    await run('UPDATE tjobs SET interval_min=:n WHERE id=:i', { n, i: state.id }); return done(state.id);
  }
  if (state.a === 'tbfwd') {
    const m1 = /(?:t\.me\/|@)?([A-Za-z0-9_]{4,32})\/?\d*$/.exec(text.replace(/^https?:\/\//, ''));
    if (!m1) { await send(m.chat.id, 'یوزرنیم کانال را بفرست (مثل @mychannel).'); return true; }
    const r = await get("INSERT INTO tjobs(kind,name,src) VALUES('fwd',:n,:s) RETURNING id", { n: '@' + m1[1], s: m1[1] }); return done(r.id);
  }
  return false;
}
