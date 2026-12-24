// ورود «اختیاری» اکانت شخصی، فقط برای مالک همان ربات (کد و رمز دیگران جمع نمی‌شود).
// نشست رمزنگاری‌شده از میزبان می‌آید و همان‌طور ذخیره می‌شود. جدول لازم: account.
import { account } from 'sdk';
import { ownerId, all, get, run, esc, btn, kb, panel, tg, send, answer, kvGet, kvSet, kvDel, toEn } from './kit.js';

export const accountRow = () => get('SELECT * FROM account WHERE id=1');
export const loggedIn = async () => !!(await accountRow())?.ready;
/** API ID/HASH از قبل (از ربات مادر هنگام ساخت/ارتقا) در ربات گذاشته شده؟ پس از خروج هم می‌ماند. */
export const hasCreds = async () => { const r = await accountRow(); return !!(r && r.api_id && r.api_hash); };
const RESET = "UPDATE account SET session='',phone='',ready=0 WHERE id=1";
const creds = r => ({ apiId: r.api_id, apiHash: r.api_hash, session: r.session ? JSON.parse(r.session) : '' });
const save = (r, session) => run('UPDATE account SET session=:s WHERE id=1', { s: session ? JSON.stringify(session) : '' });
const DEAD = /NOT_LOGGED_IN|NO_SESSION|AUTH_KEY_UNREGISTERED|SESSION_REVOKED|SESSION_EXPIRED|USER_DEACTIVATED/;

/** اجرای یک عملیات با اکانت واردشده. اگر نشست باطل شده باشد، خروج ثبت و به مالک خبر داده می‌شود. */
export async function useAccount(op, args = {}) {
  const r = await accountRow();
  if (!r?.ready) return { ok: false, error: 'NOT_LOGGED_IN' };
  try {
    const out = await account(op, { ...creds(r), ...args });
    if (out.session) await save(r, out.session);
    return { ok: true, r: out };
  } catch (e) {
    const error = String(e?.code || e?.message || e);
    if (DEAD.test(error)) { await run(RESET); await send(ownerId(), '⚠️ نشست اکانت باطل شده بود و از ربات حذف شد.'); }
    return { ok: false, error };
  }
}

/** اکانت اسکنر اضافه (جدول xacc، فقط شکارچی): همان API ID/HASH اکانت اصلی را به‌کار می‌برد. */
export const extraAccounts = () => all("SELECT * FROM xacc WHERE ready=1 AND session<>'' ORDER BY id");
export async function useExtra(x, op, args = {}) {
  const r = await accountRow(); if (!r?.api_id || !r?.api_hash) return { ok: false, error: 'NO_API' };
  try {
    const out = await account(op, { apiId: r.api_id, apiHash: r.api_hash, session: x.session ? JSON.parse(x.session) : '', ...args });
    if (out.session) await run('UPDATE xacc SET session=:s WHERE id=:i', { s: JSON.stringify(out.session), i: x.id });
    return { ok: true, r: out };
  } catch (e) {
    const error = String(e?.code || e?.message || e);
    if (DEAD.test(error)) { await run("UPDATE xacc SET session='',ready=0 WHERE id=:i", { i: x.id }); await send(ownerId(), `⚠️ نشست اکانت اسکنر ${x.id} باطل شد؛ از مینی‌اپ دوباره واردش کن.`); }
    return { ok: false, error };
  }
}

const faError = e => {
  const flood = /FLOOD_WAIT_?(\d+)?/.exec(e);
  if (flood) return 'تلگرام موقتاً محدود کرده؛ بعداً دوباره امتحان کن.';
  return { API_ID_INVALID: 'API ID یا API HASH درست نیست.', PHONE_NUMBER_INVALID: 'شماره درست نیست.', PHONE_NUMBER_BANNED: 'این شماره مسدود است.', PHONE_CODE_INVALID: 'کد اشتباه است.', PHONE_CODE_EXPIRED: 'کد منقضی شد.', PASSWORD_HASH_INVALID: 'رمز دومرحله‌ای اشتباه است.', TIMEOUT: 'اتصال به تلگرام طول کشید؛ دوباره امتحان کن.' }[e] || `خطا: <code>${esc(e.slice(0, 80))}</code>`;
};
const CANCEL = () => kb([btn('انصراف', 'ac:cancel', 'danger')]);
const ask = (text) => send(ownerId(), text, CANCEL());

export async function accountView(back) {
  const r = await accountRow();
  if (r?.ready) return [panel('👤 اکانت متصل', [`شماره: <code>…${esc(String(r.phone).slice(-4))}</code>`, 'برای قطع کامل، «خروج» را بزن (از تنظیمات تلگرام ← Devices هم می‌شود).']), kb([btn('خروج از اکانت', 'ac:logout', 'danger')], [btn('بازگشت', back)])];
  return [panel('👤 ورود اکانت (اختیاری)', [
    '⚠️ پیش از ادامه بدان:',
    '• نشستِ اکانت یعنی دسترسی کامل به آن؛ روی میزبان این کارخانه رمزنگاری‌شده نگه داشته می‌شود.',
    '• کار خودکار با اکانت شخصی ممکن است باعث محدود یا مسدود شدن آن از طرف تلگرام شود.',
    '• فقط اکانت خودت را وارد کن. بدون ورود هم ربات کار می‌کند.',
    (await hasCreds()) ? 'فقط شماره و کد تلگرام لازم است؛ API را کارخانه گذاشته.' : 'لازم داری: API ID و API HASH از my.telegram.org'
  ]), kb([btn('قبول دارم، ادامه', 'ac:start', 'success')], [btn('بازگشت', back)])];
}

/** دکمه‌های ac:* ؛ اگر مربوط بود true. */
export async function accountCallback(q) {
  const [p, act] = String(q.data || '').split(':');
  if (p !== 'ac') return false;
  if (q.from.id !== ownerId()) { await answer(q, 'ورود اکانت فقط برای سازندهٔ ربات است.', true); return true; }
  await answer(q);
  if (act === 'start') {
    if (await hasCreds()) { await kvSet('ac', { step: 'phone' }, 900); await ask('API ID و HASH را کارخانه گذاشته. <b>شمارهٔ اکانت</b> را با کد کشور بفرست (مثل <code>+98912…</code>).'); }
    else { await kvSet('ac', { step: 'api_id' }, 900); await ask('۱ از ۵ — <b>API ID</b> را بفرست (عدد).'); }
  }
  else if (act === 'cancel') { await kvDel('ac'); if (!await loggedIn()) await run(RESET); await send(q.from.id, 'لغو شد. /start'); }
  else if (act === 'logout') {
    const out = await useAccount('logout');
    await run(RESET);
    await send(q.from.id, out.ok ? '✅ از اکانت خارج شدی و نشست حذف شد.' : 'نشست از ربات حذف شد، ولی خروج در تلگرام تأیید نشد؛ از تنظیمات ← Devices آن را ببند.');
  }
  return true;
}

/** پیام‌های مراحل ورود؛ اگر مصرف شد true. پیام‌های حساس بلافاصله پاک می‌شوند. */
export async function accountMessage(m) {
  if (m.from?.id !== ownerId() || m.chat?.type !== 'private') return false;
  const st = await kvGet('ac');
  if (!st) return false;
  const text = String(m.contact?.phone_number || m.text || '').trim();
  if (text.startsWith('/') && (st.step !== 'password' || /^\/(start|cancel)\b/.test(text))) { await kvDel('ac'); return false; }
  await tg('deleteMessage', { chat_id: m.chat.id, message_id: m.message_id });
  const next = (step, msg, extra = {}) => kvSet('ac', { ...st, ...extra, step }, 900).then(() => ask(msg));
  const t = toEn(text);
  if (st.step === 'api_id') {
    if (!/^\d{3,12}$/.test(t)) { await ask('API ID فقط عدد است.'); return true; }
    await run("INSERT INTO account(id,api_id) VALUES(1,:a) ON CONFLICT(id) DO UPDATE SET api_id=:a,ready=0,session=''", { a: Number(t) });
    await next('api_hash', '۲ از ۵ — <b>API HASH</b> را بفرست.'); return true;
  }
  if (st.step === 'api_hash') {
    if (!/^[0-9a-f]{32}$/i.test(t)) { await ask('API HASH باید ۳۲ نویسه باشد.'); return true; }
    await run('UPDATE account SET api_hash=:h WHERE id=1', { h: t });
    await next('phone', '۳ از ۵ — <b>شمارهٔ اکانت</b> را با کد کشور بفرست (مثل <code>+98912…</code>).'); return true;
  }
  const r = await accountRow();
  if (!r) { await kvDel('ac'); return false; }
  const call = async (op, args) => {
    try { const out = await account(op, { ...creds(r), ...args }); await save(r, out.session); return { ok: true, r: out }; }
    catch (e) { return { ok: false, error: String(e?.code || e?.message || e) }; }
  };
  const done = async () => {
    await run('UPDATE account SET ready=1 WHERE id=1'); await kvDel('ac');
    await send(ownerId(), '✅ اکانت وصل شد. /start');
  };
  if (st.step === 'phone') {
    const phone = '+' + t.replace(/\D/g, '');
    if (phone.length < 8) { await ask('شماره درست نیست.'); return true; }
    const out = await call('sendCode', { phone });
    if (!out.ok) { await ask(faError(out.error)); return true; }
    await run('UPDATE account SET phone=:p WHERE id=1', { p: phone });
    await next('code', '۴ از ۵ — کدی که تلگرام فرستاد را <b>با خط تیره بین رقم‌ها</b> بفرست (مثل <code>1-2-3-4-5</code>)؛ اگر بدون فاصله بفرستی تلگرام کد را باطل می‌کند.', { hash: out.r.hash }); return true;
  }
  if (st.step === 'code') {
    const out = await call('signIn', { phone: r.phone, hash: st.hash, code: t.replace(/\D/g, '') });
    if (out.ok) await done();
    else if (out.error === 'SESSION_PASSWORD_NEEDED') await next('password', '۵ از ۵ — <b>رمز دومرحله‌ای</b> را بفرست.');
    else if (out.error === 'PHONE_CODE_EXPIRED') { await kvDel('ac'); await send(ownerId(), faError(out.error) + ' از اول شروع کن: /start'); }
    else await ask(faError(out.error));
    return true;
  }
  if (st.step === 'password') {
    const out = await call('password', { password: String(m.text || '') });
    if (out.ok) await done(); else await ask(faError(out.error));
    return true;
  }
  return false;
}

/** پیش از حذف کامل ربات: نشست در تلگرام هم بسته شود. */
export async function accountPurge() { if (await loggedIn()) await useAccount('logout'); }
