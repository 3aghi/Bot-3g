// آمار درخواست‌های Cloudflare: مسیر مینی‌اپ فقط مالک، داده را از میزبان می‌گیرد و نام ربات‌ها را کنار آن می‌گذارد.
import assert from 'node:assert/strict';
import * as RR from '../tgcloud/lib/mini/report_routes.js';
import * as F from '../tgcloud/lib/factory.js';
assert.equal(typeof RR.reqStats, 'function');
assert.ok(F.host, 'host export');
console.log('reqstats OK');
