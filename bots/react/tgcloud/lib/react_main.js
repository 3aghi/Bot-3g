// واکنش خودکار خود ربات روی پست‌های تازهٔ کانال خودت (یک واکنش برای هر پست).
// عمداً منتقل نشده: شبکهٔ چند «رباتک» و اکانت واسطه (بالا بردن مصنوعی تعداد واکنش).
import { ownerId, all, get, run, esc, btn, kb, panel, tg, send, edit, answer, flag, toggle, kvGet, kvSet } from './kit.js';

const SET = ['👍', '❤️', '🔥', '🥰', '👏', '😁', '🎉', '🤩', '🙏', '👌', '😍', '💯', '⚡', '🏆', '🤝'];
const wire = e => e.replace(/️/g, ''); // تلگرام شکل بدون variation selector می‌خواهد
const allowed = async uid => uid === ownerId() || flag('public');

export async function onMyChatMember(u) {
  const chat = u.chat, by = u.from?.id, status = u.new_chat_member?.status;
  if (chat?.type !== 'channel') return;
  if (status !== 'administrator') return void await run('DELETE FROM channels WHERE id=:i', { i: chat.id });
  if (!by || !await allowed(by)) { await tg('leaveChat', { chat_id: chat.id }); return; }
  await run('INSERT INTO channels(id,owner,title) VALUES(:i,:o,:t) ON CONFLICT(id) DO UPDATE SET title=:t', { i: chat.id, o: by, t: String(chat.title || '').slice(0, 80) });
  await send(by, `✅ کانال <b>${esc(chat.title)}</b> ثبت شد. تنظیم واکنش‌ها: /start`);
}
export async function onChannelPost(post) {
  const c = await get('SELECT * FROM channels WHERE id=:i', { i: post.chat.id });
  if (!c || c.off || !await allowed(c.owner)) return;
  if (post.media_group_id) { if (await kvGet(`mg:${post.media_group_id}`)) return; await kvSet(`mg:${post.media_group_id}`, 1, 600); }
  const list = c.emojis.split(' ').filter(Boolean);
  if (!list.length) return;
  const emoji = c.random ? list[Math.floor(Math.random() * list.length)] : list[0];
  const r = await tg('setMessageReaction', { chat_id: c.id, message_id: post.message_id, reaction: [{ type: 'emoji', emoji: wire(emoji) }] });
  if (r.ok) await run('UPDATE channels SET count=count+1 WHERE id=:i', { i: c.id });
}
async function homeView(uid) {
  if (!await allowed(uid)) return [panel('❤️ ری‌اکشن خودکار', ['این ربات فقط برای مالک فعال است.']), kb()];
  const rows = await all('SELECT id,title,off FROM channels WHERE owner=:o ORDER BY title LIMIT 30', { o: uid });
  const me = await tg('getMe', {});
  return [panel('❤️ ری‌اکشن خودکار', ['ربات را در کانالت <b>ادمین</b> کن تا اینجا ثبت شود.', 'روی هر پست تازه یک واکنش می‌زند.']),
    kb(...rows.map(r => [btn(`${r.off ? '⚪️' : '🟢'} ${r.title}`, `c:${r.id}`)]), me.ok ? [btn('➕ افزودن به کانال', null, 'success', `https://t.me/${me.r.username}?startchannel&admin=post_messages`)] : null, uid === ownerId() ? [btn(await flag('public') ? '👥 همه مجازند' : '🔒 فقط مالک', 'pub')] : null)];
}
function channelView(c) {
  const list = c.emojis.split(' ').filter(Boolean);
  const grid = []; for (let i = 0; i < SET.length; i += 5) grid.push(SET.slice(i, i + 5).map((e, j) => btn(list.includes(e) ? `✅${e}` : e, `e:${c.id}:${i + j}`, list.includes(e) ? 'success' : 'primary')));
  return [panel(`📢 ${esc(c.title)}`, [`وضعیت: ${c.off ? 'خاموش' : 'روشن'}`, `انتخاب‌ها: ${list.join(' ') || '—'}`, `حالت: ${c.random ? 'تصادفی از انتخاب‌ها' : 'همیشه اولی'}`, `واکنش‌های زده‌شده: ${c.count}`], 'کانال باید همین ایموجی‌ها را مجاز کرده باشد.'),
    kb(...grid, [btn(c.off ? 'روشن' : 'خاموش', `t:${c.id}:off`, c.off ? 'success' : 'danger'), btn(c.random ? 'حالت ثابت' : 'حالت تصادفی', `t:${c.id}:random`)], [btn('بازگشت', 'home')])];
}
export async function onMessage(m) {
  if (m.chat?.type !== 'private' || !m.from) return;
  await run('INSERT INTO users(id,name) VALUES(:i,:n) ON CONFLICT(id) DO UPDATE SET name=:n', { i: m.from.id, n: String(m.from.first_name || '').slice(0, 60) });
  const [t, k] = await homeView(m.from.id); await send(m.chat.id, t, k);
}
export async function onCallback(q) {
  const uid = q.from.id, [act, id, arg] = String(q.data || '').split(':');
  const show = async v => { const [t, k] = await v; await edit(q, t, k); };
  if (act === 'home') { await answer(q); return show(homeView(uid)); }
  if (act === 'pub') { if (uid !== ownerId()) return void await answer(q, 'فقط مالک.', true); await toggle('public'); await answer(q); return show(homeView(uid)); }
  let c = await get('SELECT * FROM channels WHERE id=:i', { i: Number(id) });
  if (!c || c.owner !== uid || !await allowed(uid)) return void await answer(q, 'دسترسی نداری.', true);
  if (act === 't' && (arg === 'off' || arg === 'random')) await run(`UPDATE channels SET ${arg}=1-${arg} WHERE id=:i`, { i: c.id });
  if (act === 'e' && SET[Number(arg)]) {
    const e = SET[Number(arg)], list = c.emojis.split(' ').filter(Boolean);
    await run('UPDATE channels SET emojis=:e WHERE id=:i', { i: c.id, e: (list.includes(e) ? list.filter(x => x !== e) : [...list, e]).join(' ') });
  }
  await answer(q);
  c = await get('SELECT * FROM channels WHERE id=:i', { i: c.id });
  const [t, k] = channelView(c); await edit(q, t, k);
}
