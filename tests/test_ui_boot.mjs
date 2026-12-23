// مینی‌اپ ساخته‌شده باید موقع بارگذاری خطای جاوااسکریپت ندهد (مثل استفاده از ACT قبل از تعریف).
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert';
const html = fs.readFileSync(new URL('../static/index.html', import.meta.url), 'utf8');
const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const any = () => new Proxy(function () {}, {
  get: (t, k) => k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? function* () {} : k === 'then' ? undefined : k === 'length' ? 0 : any(),
  set: () => true, apply: () => any(), construct: () => any(),
});
const ctx = { console, URL, URLSearchParams, TextEncoder, TextDecoder, setTimeout: () => 0, setInterval: () => 0, clearTimeout() {}, clearInterval() {}, requestAnimationFrame: () => 0, fetch: () => new Promise(() => {}), Intl };
for (const k of ['document', 'localStorage', 'sessionStorage', 'navigator', 'location', 'history', 'Image', 'Audio', 'MutationObserver', 'IntersectionObserver', 'ResizeObserver', 'matchMedia', 'getComputedStyle', 'addEventListener', 'removeEventListener', 'scrollTo']) ctx[k] = any();
ctx.window = ctx; ctx.self = ctx;
vm.createContext(ctx);
for (const s of scripts) vm.runInContext(s, ctx, { filename: 'static/index.html' });
assert.ok(scripts.length > 0);
console.log('ok ui boot');
