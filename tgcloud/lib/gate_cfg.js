// تنظیم «قفل ورود» (شرط‌های ورود به ربات/مینی‌اپ/فرزندها). فقط داده و نرمال‌سازی؛ بدون وابستگی به بقیهٔ ماژول‌ها.
import { setting, setSetting } from './wallet/core.js';
import { get } from './wallet/sql.js';

export const TABS = { home: 'خانه و کیف پول', build: 'ربات‌سازی', market: 'بازار', fun: 'سرگرمی', earn: 'درآمد' };
export const DEFAULT_CFG = () => ({
  on: false,
  tag: { on: false, text: '' },
  join: { on: false },
  captcha: { on: false },
  phone: { on: false, ir: false },
  device: { on: false, max: 1 },
  scope: { pm: false, child: false, tabs: Object.fromEntries(Object.keys(TABS).map(k => [k, false])) }
});
const bool = v => v === true || v === 1 || v === '1';
export function normalize(raw) {
  const d = DEFAULT_CFG(), r = raw && typeof raw === 'object' ? raw : {};
  d.on = bool(r.on);
  d.tag = { on: bool(r.tag?.on) && !!String(r.tag?.text || '').trim(), text: String(r.tag?.text || '').trim().slice(0, 40) };
  d.join = { on: bool(r.join?.on) };
  d.captcha = { on: bool(r.captcha?.on) };
  d.phone = { on: bool(r.phone?.on), ir: bool(r.phone?.ir) };
  d.device = { on: bool(r.device?.on), max: Math.min(5, Math.max(1, Number(r.device?.max) || 1)) };
  d.scope.pm = bool(r.scope?.pm); d.scope.child = bool(r.scope?.child);
  for (const k of Object.keys(TABS)) d.scope.tabs[k] = bool(r.scope?.tabs?.[k]);
  return d;
}
export async function loadCfg() {
  let raw = {}; try { raw = JSON.parse(await setting('gate_cfg', '{}')); } catch { raw = {}; }
  return normalize(raw);
}
export async function saveCfg(cfg) { const n = normalize(cfg); await setSetting('gate_cfg', JSON.stringify(n)); return n; }
/** آنچه به ربات‌های فرزند (Cloudflare) فرستاده می‌شود. کانال‌ها همان فهرست «جوین اجباری همگانی» است. */
export function childPayload(cfg) {
  if (!cfg.on || !cfg.scope.child) return null;
  const p = { tag: cfg.tag.on ? cfg.tag.text : '', cap: cfg.captcha.on, ph: cfg.phone.on, phir: cfg.phone.ir, jn: cfg.join.on };
  return p.tag || p.cap || p.ph || p.jn ? p : null;
}
export const hasCond = cfg => cfg.tag.on || cfg.join.on || cfg.captcha.on || cfg.phone.on || cfg.device.on;
export const anyActive = cfg => cfg.on && hasCond(cfg);

/** فهرست کانال‌های «جوین اجباری همگانی» (همان factory_settings.global_join)؛ با SQL خام تا بدون ORM هم کار کند. */
export async function loadChannels() {
  let d = {}; try { d = JSON.parse((await get("SELECT value FROM factory_settings WHERE key='global_join'"))?.value || '{}'); } catch { d = {}; }
  return { on: !!d.on, ch: Array.isArray(d.ch) ? d.ch.slice(0, 3) : [], ad: d.ad && d.ad.text ? d.ad : null };
}
