// تولید static/wheel-banner.jpg (۱۲۸۰×۷۲۰) برای پیام قابل‌اشتراک چرخ شانس؛ اجرا: node tools/render_wheel_banner.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const art = readFileSync(new URL('../ui_src/wheelart.js', import.meta.url), 'utf8');
const ids = ['teddy', 'self1d', 'stars', 'ton', 'coupon', 'nft', 'diamond', 'prem', 'empty', 'again'];
const html = `<html><body style="margin:0;width:1280px;height:720px;font-family:'Noto Sans Arabic','Vazirmatn',sans-serif"><div id=x style="width:1280px;height:720px"></div><script>${art}
document.getElementById('x').innerHTML=wheelBannerSvg(${JSON.stringify(ids.map(id => ({ id })))});document.querySelector('svg').setAttribute('width',1280);document.querySelector('svg').setAttribute('height',720);document.querySelector('svg').style.borderRadius=0;</script></body></html>`;
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.setContent(html); await p.waitForTimeout(300);
writeFileSync(new URL('../static/wheel-banner.jpg', import.meta.url), await p.screenshot({ type: 'jpeg', quality: 90 }));
await b.close();
