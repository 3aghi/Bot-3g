// تنظیمات مدیریتی مینی‌اپ: (۱) فهرست فیلدهای تنظیم هر گروه (درآمد: کمیسیون دعوت، گسترده، چک) و (۲) «شروط ورود»
// (جوین اجباری، تگ در نام، کپچا، شماره، دستگاه) برای هر تب و پیوی ربات. منطق شرط‌ها همان gate.js است.
import { api } from 'sdk';
import * as W from '../wallet/core.js';
import { guard, ownerOnly, err, audit } from './guard.js';
import { loadCfg, saveCfg, loadChannels, TABS, anyActive, hasCond } from '../gate.js';
import { saveGj, pushChildGate } from '../owner_gj.js';

// type: pct (۰..۱۰۰)، num (عدد با حداقل/حداکثر)، bool ('0'/'1')، int
export const FIELDS = {
  earn: [
    { sec: 'کمیسیون زیرمجموعه‌گیری', key: 'ref_pct', label: 'درصد پاداش دعوت‌کننده از هر شارژ زیرمجموعه', type: 'pct', unit: '٪', help: 'هر بار زیرمجموعه شارژ کند، این درصد به دعوت‌کننده می‌رسد (۰ = خاموش).' },
    { sec: 'چک (جایزهٔ فعال‌سازی/دعوت)', key: 'ck:on', label: 'کاربران بتوانند چک بسازند', type: 'bool', def: '1', help: 'مالک همیشه می‌تواند بسازد.' },
    { key: 'ck:max_ch', label: 'حداکثر کانال شرط در هر چک', type: 'int', min: 1, max: 10, def: '10' },
    { key: 'ck:max_n', label: 'حداکثر نفرات هر چک', type: 'int', min: 1, max: 100000, def: '100000' }
  ],
  market: [
    { sec: 'ممبر گسترده و شبکهٔ آپلودرها', key: 'wd:on', label: 'فعال بودن سرویس ممبر گسترده', type: 'bool', help: 'با خاموش کردن، سفارش‌های جدید گسترده بسته می‌شوند.' },
    { key: 'wd:rate', label: 'نرخ هر ۱۰۰۰ ممبر ماندگار', type: 'num', unit: 'گرام', min: 0, max: 1000 },
    { key: 'wd:hold', label: 'مهلت ماندگاری ممبر', type: 'num', unit: 'ساعت', min: 0, max: 8760 },
    { key: 'wd:min_claim', label: 'حداقل ممبر برای برداشت', type: 'int', min: 1, max: 100000 },
    { sec: 'قیمت بسته‌های ممبر گسترده', key: 'wd:ord:ton:100', label: 'قیمت سفارش ۱۰۰ ممبر', type: 'num', unit: 'گرام', min: 0, max: 100000 },
    { key: 'wd:ord:ton:500', label: 'قیمت سفارش ۵۰۰ ممبر', type: 'num', unit: 'گرام', min: 0, max: 100000 },
    { key: 'wd:ord:ton:1000', label: 'قیمت سفارش ۱۰۰۰ ممبر', type: 'num', unit: 'گرام', min: 0, max: 100000 },
    { key: 'wd:ord:stars:100', label: 'قیمت استارز سفارش ۱۰۰ ممبر', type: 'int', unit: 'استارز', min: 0, max: 10000000 },
    { key: 'wd:ord:stars:500', label: 'قیمت استارز سفارش ۵۰۰ ممبر', type: 'int', unit: 'استارز', min: 0, max: 10000000 },
    { key: 'wd:ord:stars:1000', label: 'قیمت استارز سفارش ۱۰۰۰ ممبر', type: 'int', unit: 'استارز', min: 0, max: 10000000 }
  ]
};
const DEF = { 'wd:on': '0', 'wd:rate': '0.5', 'wd:hold': '24', 'wd:min_claim': '100' };
const fieldOf = (g, k) => (FIELDS[g] || []).find(f => f.key === k);

export async function settingsGet(ctx, q) {
  const { uid } = await guard(ctx); ownerOnly(uid);
  const g = String(q?.group || 'earn'); if (!FIELDS[g]) err('گروه نامعتبر است.');
  const out = [];
  for (const f of FIELDS[g]) out.push({ ...f, value: String(await W.setting(f.key, f.def ?? DEF[f.key] ?? (f.key.startsWith('wd:ord') ? '' : '0'))) });
  return { group: g, fields: out };
}
export async function settingsSet(ctx, _q, b) {
  const { uid } = await guard(ctx, true); ownerOnly(uid);
  const f = fieldOf(String(b.group || 'earn'), String(b.key || '')); if (!f) err('تنظیم نامعتبر است.');
  let v = String(b.value ?? '').trim().replace(/[٬,]/g, '');
  if (f.type === 'bool') v = b.value === true || v === '1' || v === 'true' ? '1' : '0';
  else {
    const n = Number(v); if (v === '' || !Number.isFinite(n)) err('عدد نامعتبر است.');
    if (f.type === 'pct') { if (n < 0 || n > 100) err('درصد باید بین ۰ تا ۱۰۰ باشد.'); }
    else { if (f.type === 'int' && !Number.isInteger(n)) err('عدد صحیح بنویس.'); if (n < (f.min ?? 0) || n > (f.max ?? 1e12)) err(`مقدار باید بین ${f.min ?? 0} و ${f.max} باشد.`); }
    v = String(n);
  }
  await W.setSetting(f.key, v); await audit(uid, 'mini_setting', f.key, v);
  return { ok: true, value: v };
}

// ───── شروط ورود ─────
async function gateState() {
  const cfg = await loadCfg(), gj = await loadChannels();
  return { cfg, tabs: TABS, channels: gj, active: anyActive(cfg), has_cond: hasCond(cfg) };
}
export async function gateAdmGet(ctx) { const { uid } = await guard(ctx); ownerOnly(uid); return gateState(); }
export async function gateAdmSet(ctx, _q, b) {
  const { uid } = await guard(ctx, true); ownerOnly(uid);
  const cfg = await saveCfg(b.cfg || {}); await audit(uid, 'mini_gate_cfg', 0, JSON.stringify(cfg).slice(0, 300));
  let warn = '';
  try { await pushChildGate(); } catch (e) { warn = 'تنظیم ذخیره شد ولی به ربات‌های فرزند نرسید: ' + String(e?.message || e).slice(0, 100); }
  return { ...(await gateState()), warn };
}
export async function gateAdmChannel(ctx, _q, b) {
  const { uid } = await guard(ctx, true); ownerOnly(uid);
  const gj = await loadChannels();
  if (b.action === 'del') gj.ch = gj.ch.filter(c => String(c.chat_id) !== String(b.chat_id));
  else if (b.action === 'on') gj.on = b.on === true;
  else if (b.action === 'add') {
    const t = String(b.ref || '').trim(), ref = /^-?\d{5,16}$/.test(t) ? Number(t) : /^@?[A-Za-z]\w{4,31}$/.test(t) ? '@' + t.replace(/^@/, '') : /^https?:\/\/t\.me\/[A-Za-z]\w{4,31}\/?$/.test(t) ? '@' + t.split('/').filter(Boolean).pop() : null;
    if (ref === null) err('@username، لینک t.me/نام یا آیدی عددی کانال را بنویس.');
    if (gj.ch.length >= 3) err('حداکثر ۳ کانال.');
    let info, url;
    try {
      info = await api.getChat({ chat_id: ref }); const me = await api.getMe(), m = await api.getChatMember({ chat_id: info.id, user_id: me.id });
      const st = typeof m.status === 'object' ? (m.status.value || '') : m.status;
      if (!['administrator', 'creator'].includes(st)) err('ربات مادر در این کانال ادمین نیست؛ ادمینش کن و دوباره بزن.');
      url = info.username ? `https://t.me/${info.username}` : info.invite_link || (await api.createChatInviteLink({ chat_id: info.id, name: 'Global Join' })).invite_link;
    } catch (e) { if (e?.status || e?.message?.includes?.('ادمین')) throw e; err('کانال پیدا نشد یا ربات به آن دسترسی ندارد.'); }
    if (gj.ch.some(c => String(c.chat_id) === String(info.id))) err('این کانال قبلاً اضافه شده.');
    gj.ch.push({ chat_id: info.id, title: info.title || String(info.id), url }); gj.on = true;
  } else err('عملیات نامعتبر است.');
  try { await saveGj(gj, uid, 'gj.mini.' + b.action); } catch (e) { err(String(e?.message || e)); }
  return gateState();
}
