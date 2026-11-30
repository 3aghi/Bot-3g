// کتابخانهٔ فیلم/آهنگ/فایل (هستهٔ media_search نسخهٔ ۳۲): افزودن با ارسال فایل، جستجو، ژانر، علاقه‌مندی، اعلان.
// منتقل نشده: دانلود از لینک بیرونی، اطلاعات TMDB، اشتراک ویژه.
import { ownerId, all, get, run, now, esc, btn, kb, panel, tg, send, edit, answer, getS, putS, kvGet, kvSet, kvDel, isMember, toEn } from './kit.js';

const PAGE = 8, NOTIFY_MAX = 30;
const SENDERS = { document: 'sendDocument', video: 'sendVideo', audio: 'sendAudio', animation: 'sendAnimation' };
export const norm = s => toEn(String(s || '')).toLowerCase().replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[‌_.\-]+/g, ' ').replace(/\s+/g, ' ').trim();
const isOwner = id => id === ownerId();
const home = uid => kb([btn('🆕 تازه‌ها', 'l:new:0', 'success'), btn('🔥 پربازدید', 'l:top:0')], [btn('🎭 ژانرها', 'genres'), btn('❤️ علاقه‌مندی', 'l:fav:0')], [btn('🔔 اعلان تازه‌ها', 'notify')], isOwner(uid) ? [btn('👑 مدیریت', 'own', 'success')] : null);
const welcome = uid => panel('🎬 جستجوی مدیا', ['اسم فیلم، آهنگ یا فایل را بنویس تا پیدا کنم.', ...(isOwner(uid) ? ['برای افزودن، فایل را با کپشن «عنوان | ژانر | سال» بفرست. فقط فایل‌هایی که حق انتشارشان را داری.'] : [])]);

async function joined(uid) {
  const ch = await getS('channel', '');
  if (!ch || isOwner(uid) || await isMember(ch, uid) !== false) return true;
  await send(uid, 'برای استفاده، اول عضو کانال شو و دوباره تلاش کن.', kb([btn('عضویت', null, 'success', `https://t.me/${ch.slice(1)}`)]));
  return false;
}
async function listView(uid, mode, page, arg = '') {
  const q = { new: ['SELECT id,title,year FROM media ORDER BY id DESC', {}], top: ['SELECT id,title,year FROM media ORDER BY views DESC,id DESC', {}],
    fav: ['SELECT m.id,m.title,m.year FROM media m JOIN favs f ON f.media_id=m.id WHERE f.uid=:u ORDER BY m.id DESC', { u: uid }],
    genre: ['SELECT id,title,year FROM media WHERE genre=:g ORDER BY id DESC', { g: arg }],
    find: ["SELECT id,title,year FROM media WHERE norm LIKE :q ESCAPE '\\' ORDER BY id DESC", { q: `%${arg.replace(/[\\%_]/g, '\\$&')}%` }] }[mode];
  const rows = await all(`${q[0]} LIMIT ${PAGE + 1} OFFSET :o`, { ...q[1], o: page * PAGE });
  const nav = [page ? btn('قبلی', `p:${mode}:${page - 1}`) : null, rows.length > PAGE ? btn('بعدی', `p:${mode}:${page + 1}`) : null].filter(Boolean);
  const title = { new: '🆕 تازه‌ها', top: '🔥 پربازدید', fav: '❤️ علاقه‌مندی‌ها', genre: `🎭 ${esc(arg)}`, find: `🔎 ${esc(arg)}` }[mode];
  return [panel(title, rows.length ? [] : ['چیزی پیدا نشد.']), kb(...rows.slice(0, PAGE).map(r => [btn(`${r.title}${r.year ? ` (${r.year})` : ''}`.slice(0, 60), `v:${r.id}`)]), nav, [btn('خانه', 'home')])];
}
async function itemView(uid, id) {
  const m = await get('SELECT * FROM media WHERE id=:i', { i: id });
  if (!m) return ['این مورد حذف شده.', kb([btn('خانه', 'home')])];
  const n = (await get('SELECT COUNT(*) AS n FROM files WHERE media_id=:i', { i: id })).n;
  const fav = await get('SELECT 1 AS x FROM favs WHERE k=:k', { k: `${uid}:${id}` });
  return [panel(`🎬 ${esc(m.title)}`, [m.genre ? `ژانر: ${esc(m.genre)}` : null, m.year ? `سال: ${esc(m.year)}` : null, `فایل‌ها: ${n} · دانلود: ${m.views}`]),
    kb([btn('⬇️ دریافت', `g:${id}`, 'success'), btn(fav ? '💔 حذف علاقه' : '❤️ علاقه‌مندی', `f:${id}`)], isOwner(uid) ? [btn('🗑 حذف', `del:${id}`, 'danger')] : null, [btn('خانه', 'home')])];
}
async function addFile(uid, file, caption) {
  const [title, genre = '', year = ''] = String(caption).split('|').map(x => x.trim());
  if (!title || norm(title).length < 1) return void await send(uid, 'عنوان خالی است. قالب: <code>عنوان | ژانر | سال</code>');
  if (await get('SELECT 1 AS x FROM files WHERE uniq=:u', { u: file.uniq })) return void await send(uid, 'این فایل قبلاً ثبت شده.');
  let m = await get('SELECT id FROM media WHERE norm=:n', { n: norm(title) }), fresh = false;
  if (!m) { [m] = await all('INSERT INTO media(title,norm,genre,year,added) VALUES(:t,:n,:g,:y,:a) RETURNING id', { t: title.slice(0, 120), n: norm(title).slice(0, 120), g: genre.slice(0, 30), y: toEn(year).slice(0, 10), a: now() }); fresh = true; }
  await run('INSERT INTO files(media_id,file_id,uniq,kind,name) VALUES(:m,:f,:u,:k,:n)', { m: m.id, f: file.id, u: file.uniq, k: file.kind, n: file.name.slice(0, 80) });
  await send(uid, `✅ ${fresh ? 'ثبت شد' : 'به همین عنوان اضافه شد'}: <b>${esc(title)}</b>`, kb([btn('دیدن', `v:${m.id}`)]));
  if (fresh) for (const s of await all('SELECT id FROM users WHERE notify=1 AND id<>:o ORDER BY id LIMIT :l', { o: uid, l: NOTIFY_MAX })) await send(s.id, `🔔 تازه: <b>${esc(title)}</b>`, kb([btn('دیدن', `v:${m.id}`)]));
}

export async function onMessage(msg) {
  if (msg.chat?.type !== 'private' || !msg.from) return;
  const uid = msg.from.id, text = String(msg.text || '').trim();
  await run('INSERT INTO users(id,name) VALUES(:i,:n) ON CONFLICT(id) DO UPDATE SET name=:n', { i: uid, n: String(msg.from.first_name || '').slice(0, 60) });
  const kind = Object.keys(SENDERS).find(k => msg[k]);
  if (kind && isOwner(uid)) {
    const f = msg[kind], file = { id: f.file_id, uniq: f.file_unique_id, kind, name: f.file_name || f.title || '' };
    if (msg.caption) return addFile(uid, file, msg.caption);
    await kvSet(`st:${uid}`, { a: 'title', file });
    return void await send(uid, 'عنوان را بفرست: <code>عنوان | ژانر | سال</code>');
  }
  if (text.startsWith('/')) { await kvDel(`st:${uid}`); if (!await joined(uid)) return; const id = /^\/start m_(\d+)$/.exec(text); if (id) { const [t, k] = await itemView(uid, Number(id[1])); return void await send(uid, t, k); } return void await send(uid, welcome(uid), home(uid)); }
  const st = await kvGet(`st:${uid}`);
  if (st && isOwner(uid) && text) {
    await kvDel(`st:${uid}`);
    if (st.a === 'title') return addFile(uid, st.file, text);
    if (st.a === 'channel') { const ch = text === '-' ? '' : '@' + text.replace(/^(https:\/\/t\.me\/|@)/, ''); if (ch && !/^@\w{4,32}$/.test(ch)) return void await send(uid, 'یوزرنیم کانال نامعتبر است.'); await putS('channel', ch); return void await send(uid, ch ? `جوین اجباری: ${ch} (ربات را در آن ادمین کن)` : 'جوین اجباری خاموش شد.'); }
  }
  if (!text || !await joined(uid)) return;
  const query = norm(text).slice(0, 60);
  await kvSet(`q:${uid}`, query, 3600);
  const [t, k] = await listView(uid, 'find', 0, query);
  await send(uid, t, k);
}

export async function onCallback(q) {
  const uid = q.from.id, [act, a, b] = String(q.data || '').split(':');
  if (!await joined(uid)) return void await answer(q);
  const show = async v => { const [t, k] = await v; await edit(q, t, k); };
  if (act === 'home') { await answer(q); return void await edit(q, welcome(uid), home(uid)); }
  if (act === 'l' || act === 'p') {
    await answer(q);
    const arg = a === 'find' ? (await kvGet(`q:${uid}`)) || '' : a === 'genre' ? (await kvGet(`g:${uid}`)) || '' : '';
    return show(listView(uid, ['new', 'top', 'fav', 'genre', 'find'].includes(a) ? a : 'new', Math.max(0, Number(b) || 0), arg));
  }
  if (act === 'genres' || act === 'gn') {
    await answer(q);
    const rows = await all("SELECT genre,COUNT(*) AS n FROM media WHERE genre<>'' GROUP BY genre ORDER BY n DESC,genre LIMIT 20");
    if (act === 'gn' && rows[Number(a)]) { await kvSet(`g:${uid}`, rows[Number(a)].genre, 3600); return show(listView(uid, 'genre', 0, rows[Number(a)].genre)); }
    return void await edit(q, panel('🎭 ژانرها', rows.length ? [] : ['هنوز ژانری ثبت نشده.']), kb(...rows.map((r, i) => [btn(`${r.genre} (${r.n})`, `gn:${i}`)]), [btn('خانه', 'home')]));
  }
  if (act === 'v') { await answer(q); return show(itemView(uid, Number(a))); }
  if (act === 'g') {
    const rows = await all('SELECT file_id,kind FROM files WHERE media_id=:i ORDER BY id LIMIT 10', { i: Number(a) });
    if (!rows.length) return void await answer(q, 'فایلی نیست.', true);
    await answer(q, 'در حال ارسال…');
    for (const f of rows) await tg(SENDERS[f.kind], { chat_id: uid, [f.kind]: f.file_id });
    return void await run('UPDATE media SET views=views+1 WHERE id=:i', { i: Number(a) });
  }
  if (act === 'f') {
    const k = `${uid}:${Number(a)}`;
    if (await get('SELECT 1 AS x FROM favs WHERE k=:k', { k })) await run('DELETE FROM favs WHERE k=:k', { k }); else await run('INSERT INTO favs(k,uid,media_id) VALUES(:k,:u,:m)', { k, u: uid, m: Number(a) });
    await answer(q); return show(itemView(uid, Number(a)));
  }
  if (act === 'notify') {
    const [r] = await all('UPDATE users SET notify=1-notify WHERE id=:i RETURNING notify', { i: uid });
    return void await answer(q, r?.notify ? '🔔 اعلان روشن شد' : '🔕 اعلان خاموش شد', true);
  }
  if (!isOwner(uid)) return void await answer(q);
  await answer(q);
  if (act === 'del') { for (const t of ['files', 'favs']) await run(`DELETE FROM ${t} WHERE media_id=:i`, { i: Number(a) }); await run('DELETE FROM media WHERE id=:i', { i: Number(a) }); return void await edit(q, '🗑 حذف شد.', kb([btn('خانه', 'home')])); }
  if (act === 'channel') { await kvSet(`st:${uid}`, { a: 'channel' }); return void await send(uid, 'یوزرنیم کانال را بفرست (یا - برای خاموش کردن).'); }
  if (act === 'own') {
    const c = async t => (await get(`SELECT COUNT(*) AS n FROM ${t}`)).n;
    return void await edit(q, panel('👑 مدیریت', [`عنوان‌ها: ${await c('media')}`, `فایل‌ها: ${await c('files')}`, `کاربران: ${await c('users')}`, `جوین اجباری: ${esc(await getS('channel', '') || 'خاموش')}`]), kb([btn('📢 کانال جوین اجباری', 'channel')], [btn('خانه', 'home')]));
  }
}
