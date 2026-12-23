// نصب ربات روی Telegram Serverless با «توکن دسترسی CLI» (app<id>:<secret>) — همان درخواست‌هایی که @tgcloud/cli 0.3.0 می‌فرستد.
// توکن هیچ‌وقت در خروجی یا لاگ نمی‌آید.
export const TG_TOKEN = /^app\d{5,15}:[A-Za-z0-9_-]{20,120}$/;
export class TgCloudError extends Error {}

const sha = async bytes => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(x => x.toString(16).padStart(2, '0')).join('');

export function tgClient(token, base = 'https://cloud.telegram.org') {
  if (!TG_TOKEN.test(token)) throw new TgCloudError('فرمت توکن سرور تلگرام درست نیست (app…:…).');
  const app = token.split(':')[0];
  const once = async (method, path, body, raw) => {
    let r, j;
    try {
      r = await globalThis.fetch(`${base}/${app}/manage${path}`, {
        method, headers: { authorization: 'Bearer ' + token, 'content-type': raw ? 'application/octet-stream' : 'application/json' },
        body: raw || (body ? JSON.stringify(body) : undefined)
      });
      if (r.status === 401 || r.status === 403) throw new TgCloudError('سرور تلگرام توکن را قبول نکرد. از BotFather ← Serverless ← CLI Access توکن تازه بگیر.');
      j = await r.json();
    } catch (e) { if (e instanceof TgCloudError) throw e; throw new TgCloudError('ارتباط با سرور تلگرام برقرار نشد.'); }
    return { status: r.status, j };
  };
  return async (method, path, body, raw) => {
    for (let attempt = 0; ; attempt++) {
      const { status, j } = await once(method, path, body, raw);
      if (j?.ok) return j.result;
      const p = j?.parameters || {}, text = String(j?.description || j?.error_type || 'خطا');
      // محدودیت سرعت تلگرام: همان‌قدر که خودش می‌گوید صبر و دوباره تلاش می‌کنیم
      const limited = status === 429 || j?.error_code === 429 || j?.error_type === 'RATE_LIMITED' || /too many requests|retry after \d/i.test(text);
      const wait = Number(p.retry_after ?? /retry after (\d+)/i.exec(text)?.[1] ?? 1);
      if (limited && attempt < 4 && wait <= 20) { await new Promise(ok => setTimeout(ok, wait * 1000 + 300)); continue; }
      throw new TgCloudError(`سرور تلگرام (${path}): ${text.slice(0, 500)}${p.module ? ' — ' + p.module : ''}`);
    }
  };
}

export const bundleVersion = async bundle => (await sha(new TextEncoder().encode(JSON.stringify([bundle.modules, bundle.static, bundle.schedules])))).slice(0, 16);

export const runSetup = async (call, bundle, args) => (await call('POST', '/run', { module: 'tasks/setup', sources: bundle.modules, args, ctx: {} }))?.result;

/** نصب/به‌روزرسانی. overwrite فقط وقتی true است که این پروژه را خود کارخانه قبلاً نصب کرده باشد. */
export async function deployBundle(token, bundle, { overwrite = false, base, onClaim } = {}) {
  const call = tgClient(token, base);
  const state = await call('GET', '/get');
  const has = Object.keys(state?.canonical_modules || {}).length > 0 || !!state?.static;
  // محافظ: روی رباتی که کد دیگری دارد (مثلاً خود ربات مادر) هرگز نمی‌نویسد
  if (has && !overwrite) throw new TgCloudError('این ربات روی سرور تلگرام از قبل کد دارد؛ برای جلوگیری از پاک شدن، نصب انجام نشد. یک ربات تازه بساز.');

  await onClaim?.();

  const manifest = {}, blobs = new Map();
  for (const [path, content] of Object.entries(bundle.static)) {
    const bytes = new TextEncoder().encode(content), hash = await sha(bytes);
    manifest[path] = { hash, size: bytes.length }; blobs.set(hash, bytes);
  }
  const prepared = await call('POST', '/static/prepare', { manifest, config: { spa: true } });
  for (const h of prepared?.missing || []) await call('PUT', `/static/blob/${h}?bundle=${prepared.hash}`, null, blobs.get(h));

  const names = Object.keys(bundle.modules);
  // بخش schedules فقط وقتی فرستاده می‌شود که ربات کار زمان‌بندی‌شده دارد (مثل CLI رسمی)
  const schedules = Object.keys(bundle.schedules).length ? bundle.schedules : undefined;
  const dep = await call('POST', '/deploy', { manifest: names, changed_sources: bundle.modules, static: { hash: prepared.hash }, schedules });

  const changes = (await call('GET', '/migrate'))?.db_changes || [];
  const ids = changes.filter(c => c.status === 'good').map(c => c.column ? `${c.kind}:${c.table}.${c.column}` : c.index ? `${c.kind}:${c.table}.${c.index}` : `${c.kind}:${c.table}`);
  if (ids.length) await call('POST', '/migrate', { apply: ids });
  // اگر خود استقرار وب‌هوک را درست کرده، دوباره تنظیمش نمی‌کنیم (تلگرام سرعت آن را محدود می‌کند)
  const hook = await call('GET', '/webhook').catch(() => null);
  if (hook?.in_sync !== true) await call('POST', '/webhook/sync', {});

  const url = dep?.static?.url || `https://${token.split(':')[0]}.tgcloud.ai/`;
  return { url, me: await runSetup(call, bundle, { install: true, url }), skipped: changes.length - ids.length };
}
