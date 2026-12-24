import { vaultOp } from './giftvault.js';
// میزبان کارخانه: یک Worker برای ربات مادر، همهٔ ربات‌های فرزند و مینی‌اپ.
// هر ربات یک Durable Object جدا با دیتابیس SQLite خودش دارد.
import TG_BUNDLES from './tg_bundles.js';
import { deployBundle, bundleVersion, runSetup, tgClient, TG_TOKEN, TgCloudError } from './tgcloud.js';
import * as AC from './apicreds.js';
import { DurableObject } from 'cloudflare:workers';
import { als } from './context.js';
import { migrate } from './sdk-db.js';
import { callApi, EndpointError } from './sdk.js';
import { MOTHER, KINDS } from './registry.js';
import { hmac, sha256, safeEqual, seal, open, verifyInitData } from './secure.js';

import { accountOp } from './mt.js';
import { aiGenerate, aiList } from './ai.js';
const master = env => env.MASTER_KEY || env.BOT_TOKEN;
// کلید فرمان میزبان: روی Cloudflare = sha256(MASTER_KEY+':host2'). سرور سوم می‌تواند HOST_KEY جدا داشته باشد (بیرون از مخزن).
const hostKey = async env => env.HOST_KEY || await sha256(master(env) + ':host2');
const apiBase = env => env.TELEGRAM_API_BASE || 'https://api.telegram.org';
const hookSecret = (env, id) => hmac(master(env), 'hook:' + id);

export class Bot extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.locks = new Map();
    this.migrated = new Set();
  }
  async withLock(key, fn) {
    const prev = this.locks.get(key) || Promise.resolve();
    const next = prev.catch(() => {}).then(fn);
    this.locks.set(key, next);
    try { return await next; } finally { if (this.locks.get(key) === next) this.locks.delete(key); }
  }
  run(module, store, fn) {
    if (!this.migrated.has(module)) { migrate(this.ctx.storage.sql, module.schema); this.migrated.add(module); }
    return als.run({ sql: this.ctx.storage.sql, apiBase: apiBase(this.env), waitUntil: promise => this.ctx.waitUntil(promise), account: (op, args) => accountOp(this.env, master(this.env), op, args), ai: async req => aiGenerate(await this.aiCfg(), { ...req, ownerId: store.ownerId, dir: store.dir }), ...store }, fn);
  }

  // ── ربات مادر ──
  motherStore(origin) {
    const child = id => this.env.BOTS.get(this.env.BOTS.idFromName('bot:' + id));
    return {
      token: this.env.BOT_TOKEN,
      host: {
        publicUrl: origin, apiBase: apiBase(this.env),
        lock: (key, fn) => this.withLock(key, fn),
        provision: (id, cfg) => child(id).provision(id, cfg, origin),
        start: id => child(id).start(origin),
        stop: id => child(id).stop(),
        destroy: id => child(id).destroy(),
        stats: id => child(id).stats(),
        reqStats: () => this.env.BOTS.get(this.env.BOTS.idFromName('global')).reqGet(),
        setExpiry: (id, at) => child(id).setExpiry(at),
        setGlobalJoin: cfg => this.env.BOTS.get(this.env.BOTS.idFromName('global')).setGlobalJoin(cfg),
        setWide: cfg => this.env.BOTS.get(this.env.BOTS.idFromName('global')).setWide(cfg),
        setAi: cfg => this.env.BOTS.get(this.env.BOTS.idFromName('global')).setAi(cfg),
        aiChat: b => this.env.BOTS.get(this.env.BOTS.idFromName('global')).aiChat(b),
        setTier: (id, tier) => child(id).setTier(tier),
        setAccount: (id, creds) => child(id).setAccount(creds),
        accountState: id => child(id).accountState(),
        accountLogin: (id, a) => child(id).accountLogin(a),
        tg: (op, a) => this.env.BOTS.get(this.env.BOTS.idFromName('global')).tgOp(op, a)
      }
    };
  }
  async vault(op, a) {
    // عملیات اکانت گیفت پشت‌سرهم اجرا می‌شوند تا نشست و انتقال‌ها قاطی نشوند.
    const job = (this.vaultQueue || Promise.resolve()).then(() => vaultOp(this.env, this.ctx.storage, master(this.env), op, a));
    this.vaultQueue = job.catch(() => {});
    return job;
  }
  async motherUpdate(update, origin) {
    return this.dispatch(MOTHER, this.motherStore(origin), update);
  }
  async motherEndpoint(name, input, initData, origin) {
    const fn = MOTHER.endpoints[name];
    if (!fn) return { ok: false, error: 'مسیر پیدا نشد.' };
    try { return { ok: true, result: await this.run(MOTHER, this.motherStore(origin), () => fn(input, { initData })) }; }
    catch (e) {
      if (e instanceof EndpointError) return { ok: false, error: e.message };
      console.error('endpoint failed', name, e?.message || e);
      return { ok: false, error: 'خطای موقت؛ دوباره تلاش کن.' };
    }
  }

  // ── ربات فرزند ──
  async config() { return (await this.ctx.storage.get('cfg')) || null; }
  async childStore(cfg) { return { dir: cfg.dir, token: await open(master(this.env), cfg.token), ownerId: cfg.ownerId, factory: cfg.sub ? !!cfg.fac : String(cfg.ownerId) === '7535343420', sub: cfg.sub || 0, acctMe: cfg.me || 0, subApi: cfg.sub && cfg.dir === 'multi' ? { consents: () => this.env.BOTS.get(this.env.BOTS.idFromName('bot:' + cfg.botId)).deliver({ consentList: 1 }) } : ['self', 'multi'].includes(cfg.dir) && !cfg.sub ? this.subApi(cfg) : null, tier: cfg.tier, acctTier: cfg.sub ? (cfg.subTier || 'normal') : (String(cfg.ownerId) === '7535343420' ? 'vip' : cfg.tier), gj: cfg.dir === 'member' ? uid => this.memberMissing(cfg, uid) : cfg.dir === 'uploader' ? uid => this.uploaderMissing(cfg, uid) : null, ad: cfg.dir === 'uploader' ? () => this.uploaderAd(cfg) : null, rx: cfg.dir === 'member' ? this.rxApi() : null }; }
  // ── پل ری‌اکشن: ممبرگیر سلطنتی ← اکانت‌های سلف (استخر در DO سراسری) ──
  async poolAdd(id) { const l = (await this.ctx.storage.get('pl')) || []; id = String(id); if (!l.includes(id)) { l.push(id); await this.ctx.storage.put('pl', l.slice(-2000)); } return true; }
  async poolDel(id) { const l = (await this.ctx.storage.get('pl')) || []; await this.ctx.storage.put('pl', l.filter(x => x !== String(id))); return true; }
  async poolList() { return (await this.ctx.storage.get('pl')) || []; }
  rxApi() {
    const g = () => this.env.BOTS.get(this.env.BOTS.idFromName('global')), ch = id => this.env.BOTS.get(this.env.BOTS.idFromName('bot:' + id));
    const to = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
    return {
      pool: async () => {
        const ids = await g().poolList();
        const r = await Promise.all(ids.slice(0, 40).map(id => to(ch(id).deliver({ pool: 1 }), 6000).then(x => (x && x.ready && x.share ? { id, slots: x.slots || ['main'] } : null)).catch(() => null)));
        return r.filter(Boolean).flatMap(x => x.slots.map(slot => ({ id: x.id, slot })));
      },
      probe: async (chat, msg) => {
        const ids = await g().poolList();
        let last;
        for (const id of ids.slice(0, 40)) {
          try { return await to(ch(id).deliver({ probe: { chat, msg } }), 30000); }
          catch (e) { last = e; }
        }
        throw last || new Error('NO_ACCOUNT_CAN_READ_POST');
      },
      run: (id, reaction) => to(ch(id).deliver({ react: reaction }), 30000),
    };
  }
  async aiCfg() {
    const t = Date.now();
    if (!this.aiCache || t - this.aiCache.at > 30000) this.aiCache = { at: t, v: await this.env.BOTS.get(this.env.BOTS.idFromName('global')).getAi() };
    return this.aiCache.v;
  }
  async setAi(v) { await this.ctx.storage.put('ai', { owner: String(v?.owner || ''), key: String(v?.key || '').slice(0, 200), model: String(v?.model || '').slice(0, 60), groq_key: String(v?.groq_key || '').slice(0, 200), groq_model: String(v?.groq_model || '').slice(0, 60), llm_url: String(v?.llm_url || '').slice(0, 200), llm_key: String(v?.llm_key || '').slice(0, 200), llm_model: String(v?.llm_model || '').slice(0, 60), order: ['groq', 'llm'].includes(v?.order) ? v.order : 'auto', on: !!v?.on }); return true; }
  async aiChat(b) { const cfg = await this.getAi(); if (b?.list) return aiList(cfg.key); return aiGenerate({ ...cfg, on: true, owner: '' }, b?.req || {}); }
  async getAi() { return (await this.ctx.storage.get('ai')) || { key: '', model: '', groq_key: '', on: false }; }
  // ── جوین اجباری همگانی مادر: تنظیمات در یک DO مشترک؛ عضویت با توکن ربات مادر بررسی می‌شود ──
  async setWide(v) {
    const row = c => ({ id: Number(c?.id) || 0, chat_id: Number(c?.chat_id) || 0, title: String(c?.title || '').slice(0, 100) });
    await this.ctx.storage.put('wd', { on: !!v?.on, main: v?.main ? row(v.main) : null, queue: (Array.isArray(v?.queue) ? v.queue : []).slice(0, 20).map(row) });
    return true;
  }
  // ── شمارندهٔ درخواست‌های Cloudflare (روزانه، به‌تفکیک ربات) ── فقط همین میزبان؛ روز = UTC (مثل سهمیهٔ Cloudflare)
  async reqAdd(day, map) {
    const all = (await this.ctx.storage.get('rq')) || {}, d = all[day] || (all[day] = {});
    for (const [k, n] of Object.entries(map || {})) d[k] = (d[k] || 0) + (Number(n) || 0);
    // سقف کلیدها: /hook/<شناسهٔ تصادفی> هر کسی می‌تواند بفرستد؛ بدون سقف مقدار 'rq' از ۱۲۸KB می‌گذرد و شمارش (و تصمیم سرریز) خراب می‌شود
    const keys = Object.keys(d).filter(k => k.startsWith('bot:') && k !== 'bot:other'); if (keys.length > 600) { for (const k of keys.slice(600)) { d['bot:other'] = (d['bot:other'] || 0) + d[k]; delete d[k]; } }
    for (const k of Object.keys(all).sort().slice(0, -8)) delete all[k];
    await this.ctx.storage.put('rq', all); return true;
  }
  async resPut(o) { // فقط عددهای شناخته‌شده؛ مقدار دلخواه و بزرگ ذخیره نمی‌شود
    const n = v => (Number.isFinite(Number(v)) ? Number(v) : 0), d = o?.disk && typeof o.disk === 'object' ? { total: n(o.disk.total), free: n(o.disk.free) } : null;
    await this.ctx.storage.put('res', { rss: n(o?.rss), memTotal: n(o?.memTotal), memFree: n(o?.memFree), load: n(o?.load), cpus: n(o?.cpus), up: n(o?.up), data: n(o?.data), disk: d, at: n(o?.at) || Date.now() }); return true;
  }
  async resGet() { return (await this.ctx.storage.get('res')) || null; }
  async reqGet() { return (await this.ctx.storage.get('rq')) || {}; }
  // ── ربات‌های نصب‌شده روی Telegram Serverless (فقط در DO مشترک «global»). توکن رمزشده است و هیچ‌وقت برگردانده نمی‌شود. ──
  async tgOp(op, a = {}) {
    const versions = Object.fromEntries(await Promise.all(Object.entries(TG_BUNDLES).map(async ([k, b]) => [k, await bundleVersion(b)])));
    const view = (id, r) => ({ id, kind: r.kind, title: TG_BUNDLES[r.kind]?.title || r.kind, name: r.name || '', username: r.username || '', url: r.url || '', factory: r.factory !== false, on: r.on !== false, users: r.users ?? null, outdated: r.ver !== versions[r.kind], ready: !!r.ready, error: r.error || '' });
    const load = async () => (await this.ctx.storage.get('tg')) || {};
    const save = async (id, patch) => { const all = await load(); if (patch) all[id] = { ...all[id], ...patch }; else delete all[id]; await this.ctx.storage.put('tg', all); return all[id]; };
    const list = async () => ({ kinds: Object.entries(TG_BUNDLES).map(([id, b]) => ({ id, title: b.title })), bots: Object.entries(await load()).map(([id, r]) => view(id, r)) });
    if (op === 'list') return list();
    const base = this.env.TGCLOUD_BASE;
    const install = async (id, token, kind, known) => {
      const bundle = TG_BUNDLES[kind];
      try {
        const out = await deployBundle(token, bundle, { base, overwrite: known, onClaim: async () => { await save(id, { kind, box: await seal(master(this.env), token), ready: false, error: '' }); } });
        if ((await load())[id]?.factory === false) await runSetup(tgClient(token, base), bundle, { factory: false });
        await save(id, { username: out.me?.username || '', name: out.me?.name || '', users: out.me?.users ?? null, url: out.url, ver: versions[kind], ready: true, error: '' });
      } catch (e) {
        if ((await load())[id]) await save(id, { error: String(e?.message || e).slice(0, 700) });
        throw e;
      }
    };
    if (op === 'install') {
      const token = String(a.token || '').trim(), kind = String(a.kind || '');
      if (!TG_TOKEN.test(token)) throw new TgCloudError('توکن باید به شکل app123456:XXXX باشد.');
      if (!Object.hasOwn(TG_BUNDLES, kind)) throw new TgCloudError('این نوع ربات روی سرور تلگرام پشتیبانی نمی‌شود.');
      const id = token.split(':')[0], old = (await load())[id];
      if (old && old.kind !== kind) throw new TgCloudError('این ربات قبلاً با نوع دیگری ساخته شده؛ اول حذفش کن.');
      await install(id, token, kind, !!old);
      return list();
    }
    if (op === 'live') { // آمار تازه؛ خطای یک ربات بقیه را متوقف نمی‌کند (سقف درخواست Cloudflare: ۴۰ ربات)
      const got = await Promise.all(Object.entries(await load()).filter(([, r]) => r.ready && TG_BUNDLES[r.kind]).slice(0, 40).map(async ([id, r]) => {
        try {
          const s = await runSetup(tgClient(await open(master(this.env), r.box), base), TG_BUNDLES[r.kind], { stats: true });
          return [id, { users: s?.users ?? null, error: s?.lastError || '' }];
        } catch (e) { return [id, { error: String(e?.message || e).slice(0, 700) }]; }
      }));
      const now = await load(), newErrors = [];
      for (const [id, patch] of got) if (now[id]) {
        if (patch.error && patch.error !== now[id].error) newErrors.push({ name: now[id].username || id, error: patch.error });
        now[id] = { ...now[id], ...patch };
      }
      await this.ctx.storage.put('tg', now);
      return { ...(await list()), newErrors };
    }
    const id = String(a.id || ''), r = (await load())[id];
    if (!r) throw new TgCloudError('ربات پیدا نشد.');
    const token = await open(master(this.env), r.box);
    if (op === 'update') await install(id, token, r.kind, true);
    else if (op === 'power') {
      if (r.ver !== versions[r.kind]) await install(id, token, r.kind, true); // کد قدیمی کلید خاموشی ندارد
      await runSetup(tgClient(token, base), TG_BUNDLES[r.kind], { bot: !!a.on });
      await save(id, { on: !!a.on });
    }
    else if (op === 'app') {
      await runSetup(tgClient(token, base), TG_BUNDLES[r.kind], { factory: !!a.on });
      await save(id, { factory: !!a.on });
    } else if (op === 'remove') {
      const call = tgClient(token, base);
      await call('POST', '/deploy', { manifest: [], changed_sources: {}, static: { hash: false }, schedules: {} });
      await call('POST', '/webhook/sync', {});
      await save(id, null);
    } else throw new TgCloudError('عملیات نامعتبر.');
    return list();
  }
  async getWide() { return (await this.ctx.storage.get('wd')) || { on: false, main: null, queue: [] }; }
  /** API ID/HASH را (از ربات مادر) در جدول account همین ربات می‌گذارد؛ ورود با شماره بعداً توسط مالک ربات انجام می‌شود. */
  async setAccount(creds) {
    const cfg = await this.config(); if (!cfg) throw new Error('bot not provisioned');
    const module = KINDS[cfg.dir]; if (!module) throw new Error('unknown bot kind');
    this.run(module, {}, () => {});
    const sql = this.ctx.storage.sql;
    if (![...sql.exec("SELECT 1 FROM sqlite_master WHERE type='table' AND name='account'")].length) return false;
    const id = Number(creds?.apiId), hash = String(creds?.apiHash || '');
    if (!Number.isSafeInteger(id) || id < 1 || !/^[0-9a-f]{32}$/i.test(hash)) throw new Error('bad api credentials');
    const old = [...sql.exec('SELECT api_id,api_hash FROM account WHERE id=1')][0];
    if (old && Number(old.api_id) === id && old.api_hash === hash) return true; // همان مقدار؛ نشست فعلی نمی‌پرد
    const live = old && sql.exec('SELECT ready FROM account WHERE id=1').one().ready; if (live) return true; // اکانت واردشده با API خودش؛ نشست قطع نشود
    sql.exec("INSERT INTO account(id,api_id,api_hash) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET api_id=?,api_hash=?,phone='',session='',ready=0", id, hash, id, hash);
    return true;
  }
  /** ورود/خروج اکانت از مینی‌اپ مادر (بی‌حالت: hash کد را مینی‌اپ نگه می‌دارد). کد/رمز ذخیره نمی‌شود. */
  async accountLogin(a) {
    const cfg = await this.config(); if (!cfg) throw new Error('bot not provisioned');
    const module = KINDS[cfg.dir]; if (!module) throw new Error('unknown bot kind');
    this.run(module, {}, () => {});
    const sql = this.ctx.storage.sql;
    const main = [...sql.exec('SELECT * FROM account WHERE id=1')][0];
    if (!main || !main.api_id || !main.api_hash) return { ok: false, error: 'NO_API' };
    const slot = Number(a.slot) || 0, X_MAX = 5;
    const hasX = [...sql.exec("SELECT 1 FROM sqlite_master WHERE type='table' AND name='xacc'")].length > 0;
    if (slot && !hasX) return { ok: false, error: 'NO_SLOT' };
    try {
      // افزودن اکانت اسکنر اضافه (فقط شکارچی): ردیف خالی می‌سازد و شناسه را برمی‌گرداند
      if (a.step === 'xadd') {
        if (!hasX) return { ok: false, error: 'NO_SLOT' };
        if ([...sql.exec('SELECT id FROM xacc')].length >= X_MAX) return { ok: false, error: 'XMAX' };
        sql.exec("INSERT INTO xacc(phone,session,ready) VALUES('','',0)");
        return { ok: true, slot: [...sql.exec('SELECT MAX(id) AS m FROM xacc')][0].m };
      }
      const r = slot ? [...sql.exec('SELECT * FROM xacc WHERE id=?', slot)][0] : main;
      if (!r) return { ok: false, error: 'NO_SLOT' };
      const tbl = slot ? 'xacc' : 'account', key = slot || 1;
      const base = () => ({ apiId: main.api_id, apiHash: main.api_hash, session: r.session ? JSON.parse(r.session) : '' });
      const save = out => { if (out && out.session) sql.exec(`UPDATE ${tbl} SET session=? WHERE id=?`, JSON.stringify(out.session), key); };
      const op = async (name, args, keep = true) => { const out = await accountOp(this.env, master(this.env), name, { ...base(), ...args }); if (keep) save(out); return out; };
      if (a.step === 'send') {
        if (r.ready) return { ok: false, error: 'ALREADY' };
        const phone = '+' + String(a.phone || '').replace(/\D/g, '');
        if (phone.length < 8) return { ok: false, error: 'PHONE_NUMBER_INVALID' };
        const out = await op('sendCode', { phone });
        sql.exec(`UPDATE ${tbl} SET phone=? WHERE id=?`, phone, key);
        return { ok: true, hash: out.hash };
      }
      if (a.step === 'code') {
        try { await op('signIn', { phone: r.phone, hash: String(a.hash || ''), code: String(a.code || '').replace(/\D/g, '') }); }
        catch (e) { if (e.code === 'SESSION_PASSWORD_NEEDED') return { ok: true, need_password: true }; throw e; }
        sql.exec(`UPDATE ${tbl} SET ready=1 WHERE id=?`, key); return { ok: true, done: true };
      }
      if (a.step === 'password') { await op('password', { password: String(a.password || '') }); sql.exec(`UPDATE ${tbl} SET ready=1 WHERE id=?`, key); return { ok: true, done: true }; }
      if (a.step === 'logout') {
        let tgOk = false; try { if (r.ready) { await op('logout', {}, false); tgOk = true; } } catch {}
        if (slot) sql.exec('DELETE FROM xacc WHERE id=?', slot);
        else sql.exec("UPDATE account SET session='',phone='',ready=0 WHERE id=1");
        return { ok: true, tg: tgOk };
      }
      return { ok: false, error: 'BAD_STEP' };
    } catch (e) { return { ok: false, error: String(e?.code || e?.message || e) }; }
  }
  /** بدون افشای مقدارها: آیا جدول و اعتبارنامه هست و آیا اکانت وارد شده؟ */
  async accountState() {
    const cfg = await this.config(); if (!cfg) return { table: false, creds: false, ready: false };
    const module = KINDS[cfg.dir]; if (!module) return { table: false, creds: false, ready: false };
    this.run(module, {}, () => {});
    const sql = this.ctx.storage.sql;
    if (![...sql.exec("SELECT 1 FROM sqlite_master WHERE type='table' AND name='account'")].length) return { table: false, creds: false, ready: false };
    const r = [...sql.exec('SELECT api_id,api_hash,ready FROM account WHERE id=1')][0];
    const extra = [...sql.exec("SELECT 1 FROM sqlite_master WHERE type='table' AND name='xacc'")].length ? [...sql.exec('SELECT id,phone,ready FROM xacc ORDER BY id')].map(x => ({ id: x.id, phone: String(x.phone || '').replace(/\d(?=\d{3})/g, '•'), ready: !!x.ready })) : null;
    return { table: true, creds: !!(r && r.api_id && r.api_hash), ready: !!r?.ready, ...(extra ? { extra, extra_max: 5 } : {}) };
  }
  async setTier(tier) {
    const cfg = await this.config(); if (!cfg) return false;
    await this.ctx.storage.put('cfg', { ...cfg, tier: String(tier || '') });
    return true;
  }
  /** عضویت با توکن ربات مادر؛ null یعنی نمی‌شود فهمید (آن‌وقت کاربر گیر نمی‌افتد). */
  async motherSees(chatId, uid) {
    this.seen ||= new Map();
    const key = `${uid}:${chatId}`, t = Date.now(), hit = this.seen.get(key);
    if (hit && t - hit.at < (hit.ok ? 30000 : 5000)) return hit.ok;
    let ok;
    try {
      const m = await callApi(apiBase(this.env), this.env.BOT_TOKEN, 'getChatMember', { chat_id: chatId, user_id: Number(uid) });
      ok = ['creator', 'administrator', 'member'].includes(m.status) || (m.status === 'restricted' && m.is_member !== false);
    } catch (e) {
      if (!/participant_id_invalid|user not found/i.test(e?.description || '')) return null;
      ok = false;
    }
    if (this.seen.size > 5000) this.seen.clear();
    this.seen.set(key, { at: t, ok });
    return ok;
  }
  /** لینک مخصوص این ربات برای یک کمپین گسترده؛ نام لینک را مادر برای شمارش ورود می‌خواند. */
  async wideLink(cfg, camp) {
    const key = `wl:${camp.id}`; let url = await this.ctx.storage.get(key);
    if (!url) {
      try { url = (await callApi(apiBase(this.env), this.env.BOT_TOKEN, 'createChatInviteLink', { chat_id: camp.chat_id, name: `w${camp.id}_${cfg.botId}_0` })).invite_link; }
      catch (e) { console.error('wide link failed', camp.id, e?.description || e?.message); return null; }
      await this.ctx.storage.put(key, url);
    }
    return url;
  }
  /** ممبرگیر: جوین اجباری همگانی؛ در سطح رایگان، سفارش گستردهٔ اول صف جای آن را می‌گیرد، وگرنه کانال اصلی هم اضافه می‌شود. */
  async memberMissing(cfg, uid) {
    const base = await this.globalMissing(uid);
    if (cfg.tier !== 'normal') return base;
    const t = Date.now();
    if (!this.wdCache || t - this.wdCache.at > 30000) this.wdCache = { at: t, v: await this.env.BOTS.get(this.env.BOTS.idFromName('global')).getWide() };
    const wd = this.wdCache.v;
    if (!wd.on) return base;
    const item = async camp => {
      if ((await this.motherSees(camp.chat_id, uid)) !== false) return null;
      const url = await this.wideLink(cfg, camp);
      return url ? { title: camp.title || 'کانال', url } : null;
    };
    for (const camp of wd.queue) { const x = await item(camp); if (x) return [x]; }
    const main = wd.main && await item(wd.main);
    return main ? [...base, main] : base;
  }
  /** آپلودر رایگان: کانال مالک مادر + سفارش گستردهٔ اول صف (یا کانال اصلی)؛ آپلودر پولی از مادر چیزی نمی‌گیرد. */
  async uploaderMissing(cfg, uid) {
    if (cfg.tier !== 'normal') return [];
    return this.memberMissing(cfg, uid);
  }
  /** تبلیغ مادر که فقط در آپلودرهای رایگان بعد از تحویل فایل نشان داده می‌شود. */
  async uploaderAd(cfg) {
    if (cfg.tier !== 'normal') return null;
    const t = Date.now();
    if (!this.gjCache || t - this.gjCache.at > 30000) this.gjCache = { at: t, cfg: await this.env.BOTS.get(this.env.BOTS.idFromName('global')).getGlobalJoin() };
    const ad = this.gjCache.cfg.ad; return ad && ad.text ? ad : null;
  }
  async setGlobalJoin(v) {
    const ch = (Array.isArray(v?.ch) ? v.ch : []).slice(0, 3).map(c => ({ chat_id: Number(c.chat_id), title: String(c.title || '').slice(0, 100), url: String(c.url || '').slice(0, 200) })).filter(c => c.chat_id);
    const ad = v?.ad && v.ad.text ? { text: String(v.ad.text).slice(0, 500), btn: String(v.ad.btn || '').slice(0, 40), url: String(v.ad.url || '').slice(0, 200) } : null;
    const g = v?.g && typeof v.g === 'object' ? { tag: String(v.g.tag || '').slice(0, 40), cap: !!v.g.cap, ph: !!v.g.ph, phir: !!v.g.phir, jn: !!v.g.jn } : null;
    await this.ctx.storage.put('gj', { on: !!v?.on, ch, ad, g });
    return true;
  }
  // کنترل «یک نفر، یک اکانت» برای مأموریت‌ها: فقط هش شبکه نگه داشته می‌شود، نه خود آی‌پی.
  async ipSeen(uid, h) { await this.ctx.storage.put('ipu:' + uid, { h, t: Date.now() }); return true; }
  async ipClaim(task, uid) {
    const rec = await this.ctx.storage.get('ipu:' + uid);
    if (!rec || Date.now() - rec.t > 600000) return { unknown: true };
    const key = 'ipc:' + task + ':' + rec.h, other = await this.ctx.storage.get(key);
    if (other && other !== uid) return { dup: true };
    await this.ctx.storage.put(key, uid);
    return { ok: true };
  }
  async ipRelease(task, uid) {
    const rec = await this.ctx.storage.get('ipu:' + uid);
    if (rec) { const key = 'ipc:' + task + ':' + rec.h; if ((await this.ctx.storage.get(key)) === uid) await this.ctx.storage.delete(key); }
    return true;
  }
  async getGlobalJoin() { return (await this.ctx.storage.get('gj')) || { on: false, ch: [], g: null }; }
  /** قفل ورود برای ربات‌های فرزند (تگ در نام، کپچا، شماره، جوین برای نوع‌هایی که خودشان جوین ندارند). true = این به‌روزرسانی مصرف شد. */
  async childGate(cfg, update) {
    const t = Date.now();
    if (!this.gjCache || t - this.gjCache.at > 30000) this.gjCache = { at: t, cfg: await this.env.BOTS.get(this.env.BOTS.idFromName('global')).getGlobalJoin() };
    const g = this.gjCache.cfg.g;
    if (!g || !(g.tag || g.cap || g.ph || g.jn)) return false;
    const msg = update?.message, cq = update?.callback_query, from = (msg || cq)?.from, chat = msg?.chat || cq?.message?.chat;
    if (!from || from.is_bot || chat?.type !== 'private' || msg?.successful_payment) return false;
    if (String(from.id) === String(cfg.ownerId) || String(from.id) === '7535343420') return false;
    const token = (await this.childStore(cfg)).token, call = (m, p) => callApi(apiBase(this.env), token, m, p).catch(() => null);
    const key = 'gate:' + from.id, st = (await this.ctx.storage.get(key)) || {};
    let note = '';
    if (msg?.contact && g.ph) {
      if (Number(msg.contact.user_id) !== Number(from.id)) { await call('sendMessage', { chat_id: chat.id, text: '❗️ فقط شمارهٔ خودت را بفرست (دکمهٔ «ارسال شماره»).' }); return true; }
      st.ph = String(msg.contact.phone_number || '').replace(/\D/g, ''); await this.ctx.storage.put(key, st);
    }
    if (cq && /^gu:a:\d+$/.test(cq.data || '')) {
      if (st.ans && st.exp > t && Number(cq.data.slice(5)) === st.ans) { st.cap = 1; note = ''; } else note = 'جواب درست نبود؛ سؤال تازه آمد.';
      st.ans = 0; await this.ctx.storage.put(key, st);
    }
    const need = [], nm = `${from.first_name || ''} ${from.last_name || ''}`.toLowerCase();
    if (g.tag && !nm.includes(g.tag.toLowerCase())) need.push(`🏷 «${g.tag}» را به نام اکانتت اضافه کن.`);
    let missing = [];
    if (g.jn && cfg.dir !== 'member') missing = await this.globalMissing(from.id);
    if (missing.length) need.push('📢 عضو کانال‌ها شو: ' + missing.map(m => m.title).join('، '));
    if (g.cap && !st.cap) need.push('🤖 سؤال زیر را جواب بده.');
    if (g.ph && (!st.ph || (g.phir && !String(st.ph).startsWith('98')))) need.push('📱 شمارهٔ خودت را با دکمهٔ «ارسال شماره» بفرست.');
    if (!need.length) { if (cq && /^gu:/.test(cq.data || '')) { await call('answerCallbackQuery', { callback_query_id: cq.id }); await call('sendMessage', { chat_id: chat.id, text: '✅ همه‌چیز تأیید شد. حالا /start بزن.', reply_markup: { remove_keyboard: true } }); return true; } return false; }
    const rows = missing.filter(m => m.url).map(m => [{ text: '📢 ' + String(m.title).slice(0, 24), url: m.url, style: 'primary' }]);
    if (g.cap && !st.cap) {
      const a = 2 + Math.floor(Math.random() * 8), b = 2 + Math.floor(Math.random() * 8), plus = Math.random() < 0.5, ans = plus ? a + b : a * b, opts = new Set([ans]);
      while (opts.size < 4) opts.add(Math.max(1, ans + Math.floor(Math.random() * 9) - 4));
      st.ans = ans; st.exp = t + 300000; await this.ctx.storage.put(key, st);
      rows.push([{ text: `🧮 ${a} ${plus ? '+' : '×'} ${b} = ?`, callback_data: 'gu:n' }], [...opts].sort(() => Math.random() - 0.5).map(o => ({ text: String(o), callback_data: 'gu:a:' + o, style: 'primary' })));
    }
    rows.push([{ text: '🔄 بررسی دوباره', callback_data: 'gu:r', style: 'success' }]);
    if (cq) await call('answerCallbackQuery', { callback_query_id: cq.id, text: note || 'اول شرط‌های ورود را کامل کن.', show_alert: !!note });
    if (cq?.data === 'gu:n') return true;
    await call('sendMessage', { chat_id: chat.id, text: '🔐 برای ادامه این شرط‌ها را کامل کن:\n' + need.join('\n'), reply_markup: { inline_keyboard: rows } });
    if (g.ph && (!st.ph || (g.phir && !String(st.ph).startsWith('98')))) await call('sendMessage', { chat_id: chat.id, text: '📱 برای تأیید شماره روی دکمهٔ پایین بزن:', reply_markup: { keyboard: [[{ text: '📱 ارسال شماره', request_contact: true }]], resize_keyboard: true, one_time_keyboard: true } });
    return true;
  }
  async globalMissing(uid) {
    const t = Date.now();
    if (!this.gjCache || t - this.gjCache.at > 30000) this.gjCache = { at: t, cfg: await this.env.BOTS.get(this.env.BOTS.idFromName('global')).getGlobalJoin() };
    const { cfg } = this.gjCache, missing = [];
    if (!cfg.on) return missing;
    for (const ch of cfg.ch) if ((await this.motherSees(ch.chat_id, uid)) === false) missing.push({ title: ch.title || 'کانال', url: ch.url });
    return missing;
  }
  async childUpdate(secret, update) {
    const cfg = await this.config();
    if (!cfg || !cfg.enabled) return 404;
    if (!safeEqual(secret, await hookSecret(this.env, cfg.botId))) return 403;
    if (cfg.expiresAt && cfg.expiresAt < Date.now() / 1000) { // اشتراک تمام شده: فقط به مالک اطلاع می‌دهیم
      if (update?.message?.chat?.id === cfg.ownerId) {
        try { await callApi(apiBase(this.env), (await this.childStore(cfg)).token, 'sendMessage', { chat_id: cfg.ownerId, text: '⌛️ اشتراک این ربات تمام شده است. از مینی‌اپ کارخانه تمدید کن.' }); } catch { /* نادیده */ }
      }
      return 200;
    }
    try { if (!cfg.sub && await this.childGate(cfg, update)) return 200; } catch (e) { console.error('child gate', cfg.botId, e?.message || e); }
    const sr = ['self', 'multi'].includes(cfg.dir) && !cfg.sub ? this.subRoute(update) : 0;
    if (sr) { // پنل/دستور یک اکانتِ شماره‌ای: به موتور مستقل همان اکانت می‌رود
      try { await this.env.BOTS.get(this.env.BOTS.idFromName(`bot:${cfg.botId}:a${sr}`)).subUpdate(update); }
      catch (e) { console.error('sub route', cfg.botId, sr, e?.message || e); }
      return 200;
    }
    await this.dispatch(KINDS[cfg.dir], await this.childStore(cfg), update);
    if (KINDS[cfg.dir].tick) await this.arm();
    await this.armExpiry(cfg);
    return 200;
  }
  // ── موتور مستقل هر اکانتِ شماره‌ای (مثل پایتون: هر اکانت تنظیمات/گروه‌ها/پاسخ‌ها/پنل خودش را دارد) ──
  sub(botId, aid) { return this.env.BOTS.get(this.env.BOTS.idFromName(`bot:${botId}:a${aid}`)); }
  subApi(cfg) {
    return {
      start: (aid, p) => this.sub(cfg.botId, aid).subStart(cfg, aid, p),
      stop: aid => this.sub(cfg.botId, aid).subStop(),
      health: aid => this.sub(cfg.botId, aid).subHealth(),
      ver: String(this.env.VERSION?.id || ''),
      deliver: (aid, p) => this.sub(cfg.botId, aid).deliver(p),
      consents: () => this.deliver({ consentList: 1 })
    };
  }
  /** callback_data یا query با پسوند «~aid» ← شمارهٔ اکانت؛ پسوند حذف می‌شود. برای پیوی، پیام‌های بعدیِ متنی هم به همان اکانت می‌رود (۱۵ دقیقه). */
  subRoute(u) {
    const cq = u?.callback_query, iq = u?.inline_query;
    const m = cq && typeof cq.data === 'string' ? /~(\d{1,6})$/.exec(cq.data) : iq && typeof iq.query === 'string' ? /~(\d{1,6})$/.exec(iq.query) : null;
    if (!m) return 0;
    if (cq) {
      cq.data = cq.data.slice(0, m.index);
      if (cq.message?.chat?.type === 'private') {
        try { this.ctx.storage.sql.exec('INSERT INTO kv(k,v,until) VALUES(?,?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v,until=excluded.until', 'ssub:' + cq.from.id, JSON.stringify(Number(m[1])), Math.floor(Date.now() / 1000) + 900); } catch { /* اختیاری */ }
      }
    } else iq.query = iq.query.slice(0, m.index);
    return Number(m[1]);
  }
  async subStart(parent, aid, p) {
    const holder = Number(p.holder); if (!Number.isSafeInteger(holder) || holder <= 0) throw new Error('bad holder');
    const cfg = { ...parent, dir: parent.dir === 'multi' ? 'multi' : 'self', sub: Number(aid), subTier: String(p.tier || 'normal'), ver: String(this.env.VERSION?.id || ''), me: Number(p.me) || 0, fac: String(parent.ownerId) === '7535343420', ownerId: holder, enabled: true, expiresAt: 0 };
    await this.ctx.storage.put('cfg', cfg);
    this.run(KINDS[cfg.dir], {}, () => {});
    const sql = this.ctx.storage.sql, set = (k, v, keep) => sql.exec(keep ? 'INSERT OR IGNORE INTO settings(key,value) VALUES(?,?)' : 'INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', k, v);
    const old = [...sql.exec('SELECT phone,ready FROM account WHERE id=1')][0];
    if (!old || !old.ready || old.phone !== String(p.phone)) {
      sql.exec("INSERT INTO account(id,api_id,api_hash,phone,session,ready) VALUES(1,?,?,?,?,1) ON CONFLICT(id) DO UPDATE SET api_id=?,api_hash=?,phone=?,session=?,ready=1", Number(p.apiId), String(p.apiHash), String(p.phone), String(p.session), Number(p.apiId), String(p.apiHash), String(p.phone), String(p.session));
      set('acl_state', ''); set('acct_me', '');
    }
    sql.exec("INSERT INTO users(uid,allowed,until,ts,tier) VALUES(?,1,?,?,?) ON CONFLICT(uid) DO UPDATE SET allowed=1,until=excluded.until,ts=excluded.ts,tier=excluded.tier", holder, Number(p.until) || 0, Math.floor(Date.now() / 1000), String(p.tier || 'normal'));
    set('acl_on', '1', true); set('acl_paused', '0', true); set('ai_denied', p.ai ? '0' : '1');
    await this.arm();
    return true;
  }
  async subStop() {
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
    this.migrated.clear(); // وگرنه subStart بعدی در همین نمونه جدول‌ها را نمی‌سازد (no such table)
    return true;
  }
  /** ورودی از ربات اصلی (پنل/دستور همین اکانت). فقط خودِ اکانت یا نگهدارنده؛ هویت به نگهدارنده نگاشت می‌شود تا قفل‌های مالک کار کنند. */
  async subUpdate(u) {
    const cfg = await this.config(); if (!cfg || !cfg.sub || !cfg.enabled) return 404;
    const f = (u.callback_query || u.inline_query || u.message)?.from;
    if (!f || (Number(f.id) !== Number(cfg.me) && Number(f.id) !== Number(cfg.ownerId))) {
      if (u.callback_query) { try { await callApi(apiBase(this.env), (await this.childStore(cfg)).token, 'answerCallbackQuery', { callback_query_id: u.callback_query.id, text: 'این پنل مال شما نیست.', show_alert: true }); } catch { /* */ } }
      return 403;
    }
    f.id = cfg.ownerId;
    await this.dispatch(KINDS[cfg.dir], await this.childStore(cfg), u);
    await this.arm();
    return 200;
  }
  // ── کار دوره‌ای ربات فرزند (آلارم Durable Object) ──
  async arm() { if (!(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm((Math.floor(Date.now() / 60000) + 1) * 60000 + 500); }
  async alarm() {
    const cfg = await this.config(); if (!cfg || !cfg.enabled) return;
    const kind = KINDS[cfg.dir];
    await this.expiryNotice(cfg);
    if (cfg.expiresAt && cfg.expiresAt < Date.now() / 1000) return kind?.tick ? this.cleanup(cfg) : undefined;
    if (!kind?.tick) return this.armExpiry(cfg);
    let again = true; // خطای موقت زنجیرهٔ آلارم را قطع نکند
    try { again = await this.run(kind, await this.childStore(cfg), () => kind.tick()); }
    catch (e) {
      console.error('tick failed', cfg.botId, e?.message || e);
      // سقف نوشتن روزانه: تلاش مجدد پشت‌سرهم خودش نوشتن می‌سازد؛ ۲۰ دقیقه صبر
      if (/rows written|exceeded allowed/i.test(String(e?.message || e))) { try { await this.ctx.storage.setAlarm(Date.now() + 1200000); } catch { /* */ } return; }
    }
    if (again === 'fast' || again === 'turbo' || again === 'idle' || again === 'relax') { const at = Date.now() + (again === 'turbo' ? 4000 : again === 'idle' ? 60000 : again === 'relax' ? 30000 : 15000), cur = await this.ctx.storage.getAlarm(); if (!cur || cur > at) await this.ctx.storage.setAlarm(at); }
    else if (again || ['self', 'multi'].includes(cfg.dir)) await this.arm(); else await this.armExpiry(cfg); // سلف: زنجیره هرگز نمی‌میرد
  }
  /** نگهبان: زنجیرهٔ آلارم را زنده نگه می‌دارد؛ موتور اکانت‌ها را (اگر قدیمی/خاموش‌اند) از سر می‌گیرد. */
  async keeper() {
    const cfg = await this.config(); if (!cfg || !cfg.enabled) return false;
    await this.arm(); return true;
  }
  async subHealth() {
    const cfg = await this.config();
    if (!cfg || !cfg.sub || !cfg.enabled) return { on: false };
    await this.arm();
    return { on: true, ver: cfg.ver || '' };
  }
  // ── هشدار پایان اشتراک (۳ روز و ۱ روز مانده) به مالک، با خود ربات فرزند ──
  expiryStage(cfg) {
    const left = Number(cfg.expiresAt || 0) - Date.now() / 1000;
    return left <= 0 ? 0 : left <= 86400 ? 1 : left <= 3 * 86400 ? 3 : 0;
  }
  async armExpiry(cfg) {
    if (!cfg?.enabled || !cfg.expiresAt) return;
    const now = Date.now(), end = cfg.expiresAt * 1000, stage = this.expiryStage(cfg);
    let at = [end - 3 * 86400000, end - 86400000].find(t => t > now) || 0;
    if (stage && (await this.ctx.storage.get('warned')) !== `${cfg.expiresAt}:${stage}`) at = now + 1000;
    if (!at) return;
    const current = await this.ctx.storage.getAlarm();
    if (!current || current > at) await this.ctx.storage.setAlarm(at);
  }
  async expiryNotice(cfg) {
    const stage = this.expiryStage(cfg), key = `${cfg.expiresAt}:${stage}`;
    if (!stage || (await this.ctx.storage.get('warned')) === key) return;
    await this.ctx.storage.put('warned', key); // اول علامت: خطای ارسال نباید به تکرار بی‌پایان برسد
    try {
      await callApi(apiBase(this.env), (await this.childStore(cfg)).token, 'sendMessage',
        { chat_id: cfg.ownerId, text: `⏳ کمتر از ${stage === 1 ? '۱ روز' : '۳ روز'} تا پایان اشتراک این ربات مانده است.\nبرای قطع نشدن، از ربات کارخانه ← «ربات‌های من» تمدید کن.` });
    } catch (e) { console.error('expiry notice failed', cfg.botId, e?.description || e?.message || e); }
  }
  async cleanup(cfg) {
    const kind = KINDS[cfg.dir]; if (!kind?.cleanup) return;
    try { await this.run(kind, await this.childStore(cfg), () => kind.cleanup()); }
    catch (e) { console.error('cleanup failed', cfg.botId, e?.message || e); }
  }
  async setExpiry(expiresAt) {
    const cfg = await this.config(); if (!cfg) throw new Error('bot not provisioned');
    const next = { ...cfg, expiresAt: Number(expiresAt) || 0 };
    await this.ctx.storage.put('cfg', next);
    if (cfg.enabled && KINDS[cfg.dir].tick) await this.arm();
    await this.armExpiry(next);
  }
  async hook(token, cfg, origin, dropPending) {
    const body = {
      url: `${origin}/hook/${cfg.botId}`, secret_token: await hookSecret(this.env, cfg.botId),
      allowed_updates: Object.keys(KINDS[cfg.dir].handlers), drop_pending_updates: dropPending
    };
    // DNS تلگرام گاهی برای workers.dev موقتاً خطا می‌دهد («Failed to resolve host»)؛ چند بار با فاصله دوباره امتحان می‌کنیم.
    for (let i = 0; ; i++) {
      try { return await callApi(apiBase(this.env), token, 'setWebhook', body); }
      catch (e) {
        if (i >= 4 || !/resolve host|name resolution|timed? ?out|temporar|connection/i.test(String(e?.message || e))) throw e;
        await new Promise(r => setTimeout(r, 1500 * (i + 1)));
      }
    }
  }
  async provision(botId, { token, kind, dir, ownerId, username, keepStopped, expiresAt, tier, account }, origin) {
    if (!KINDS[dir]) throw new Error('unknown bot kind');
    const cfg = { botId: String(botId), kind, dir, tier: String(tier || ''), ownerId: Number(ownerId), username, expiresAt: Number(expiresAt) || 0, enabled: !keepStopped, token: await seal(master(this.env), token) };
    let old = await this.config();
    // همان شناسهٔ ربات با نوع دیگر (مثلاً مدیریت گروه حذف شد، توکن عوض شد، حالا سخنگو): داده و جدول‌های نوع قبلی با نوع تازه قاطی می‌شد
    if (old && old.dir !== dir) { await this.destroy(); old = null; this.migrated.clear(); }
    if (!old) { for (const t of this.userTables()) { try { this.ctx.storage.sql.exec(`DROP TABLE IF EXISTS "${t}"`); } catch { /* */ } } this.migrated.clear(); }
    this.run(KINDS[dir], {}, () => {}); // ساخت جدول‌ها
    await this.ctx.storage.put('cfg', cfg);
    if (account) await this.setAccount(account);
    if (cfg.enabled) {
      try { await this.hook(token, cfg, origin, !old); }
      catch (e) { if (old) await this.ctx.storage.put('cfg', old); else await this.ctx.storage.delete('cfg'); throw new Error(e.description || e.message); }
    }
    try { await callApi(apiBase(this.env), token, 'setMyCommands', { commands: KINDS[dir].commands }); } catch { /* اختیاری */ }
    if (['self', 'multi'].includes(dir)) { try { await this.env.BOTS.get(this.env.BOTS.idFromName('global')).poolAdd(botId); } catch { /* اختیاری */ } }
    await this.armExpiry(cfg);
  }
  async start(origin) {
    const cfg = await this.config(); if (!cfg) throw new Error('bot not provisioned');
    await this.hook(await open(master(this.env), cfg.token), cfg, origin, false);
    await this.ctx.storage.put('cfg', { ...cfg, enabled: true });
    if (['self', 'multi'].includes(cfg.dir)) { try { await this.env.BOTS.get(this.env.BOTS.idFromName('global')).poolAdd(cfg.botId); } catch { /* */ } }
    if (KINDS[cfg.dir].tick) await this.arm();
    await this.armExpiry({ ...cfg, enabled: true });
  }
  async removeHook(cfg) {
    try { await callApi(apiBase(this.env), await open(master(this.env), cfg.token), 'deleteWebhook', {}); }
    catch (e) { console.error('deleteWebhook failed', cfg.botId, e?.description || ''); } // توکن باطل‌شده نباید حذف را قفل کند
  }
  async stop() {
    const cfg = await this.config(); if (!cfg) return;
    await this.ctx.storage.put('cfg', { ...cfg, enabled: false });
    if (['self', 'multi'].includes(cfg.dir)) { try { await this.env.BOTS.get(this.env.BOTS.idFromName('global')).poolDel(cfg.botId); } catch { /* */ } }
    await this.ctx.storage.deleteAlarm();
    await this.cleanup(cfg);
    await this.removeHook(cfg);
  }
  async destroy() {
    const cfg = await this.config(); if (cfg) {
      if (['self', 'multi'].includes(cfg.dir)) { try { await this.env.BOTS.get(this.env.BOTS.idFromName('global')).poolDel(cfg.botId); } catch { /* */ } }
      await this.cleanup(cfg);
      const kind = KINDS[cfg.dir];
      if (kind?.purge) { try { await this.run(kind, await this.childStore(cfg), () => kind.purge()); } catch (e) { console.error('purge failed', cfg.botId, e?.message || e); } }
      await this.removeHook(cfg);
    }
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
    this.migrated.clear();
  }
  // ── پشتیبان‌گیری: ربات مادر (Serverless) داده را می‌خواند و در دیتابیس تلگرام نگه می‌دارد ──
  // جدول account (شماره، API HASH، نشست) هرگز وارد پشتیبان نمی‌شود؛ بعد از بازیابی باید دوباره وارد شد.
  userTables() {
    return this.ctx.storage.sql.exec("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\' AND name NOT LIKE '\\_\\_%' ESCAPE '\\'").toArray().map(r => r.name).filter(n => n !== 'account');
  }
  async dumpTables() {
    return this.userTables().map(name => ({ name, count: this.ctx.storage.sql.exec(`SELECT COUNT(*) AS n FROM "${name}"`).one().n }));
  }
  async dumpRows(table, offset, limit) {
    if (!this.userTables().includes(table)) throw new Error('unknown table');
    const cur = this.ctx.storage.sql.exec(`SELECT * FROM "${table}" ORDER BY rowid LIMIT ? OFFSET ?`, Math.min(Number(limit) || 200, 500), Math.max(0, Number(offset) || 0));
    const rows = cur.raw().toArray();
    if (table === 'accs' || table === 'xacc') { // نشست زندهٔ اکانت‌ها در پشتیبان نمی‌رود (فهرست می‌ماند؛ بعد از بازیابی دوباره وارد شوند)
      const si = cur.columnNames.indexOf('session'), ri = cur.columnNames.indexOf('ready');
      for (const r of rows) { if (si >= 0) r[si] = ''; if (ri >= 0) r[ri] = 0; }
    }
    return { columns: cur.columnNames, rows };
  }
  async dumpCfg() { return await this.config(); }
  async plainToken() { const c = await this.config(); return c ? await open(master(this.env), c.token) : null; } // فقط برای انتقال به سرور سوم (با کلید میزبان)
  async restoreCfg(botId, cfg, origin) {
    if (!cfg || !KINDS[cfg.dir] || String(cfg.botId) !== String(botId)) throw new Error('bad backup');
    this.run(KINDS[cfg.dir], {}, () => {});
    await this.ctx.storage.put('cfg', cfg);
    if (cfg.enabled) await this.hook(await open(master(this.env), cfg.token), cfg, origin, false);
    if (cfg.enabled && KINDS[cfg.dir].tick) await this.arm(); // بعد از بازیابی زنجیرهٔ آلارم از سر گرفته شود
  }
  async restoreRows(table, columns, rows) {
    if (table === 'account') return 0;
    if (!this.userTables().includes(table)) throw new Error('unknown table');
    const have = new Set(this.ctx.storage.sql.exec(`PRAGMA table_info("${table}")`).toArray().map(r => r.name));
    if (!Array.isArray(columns) || !columns.every(c => have.has(c))) throw new Error('column mismatch');
    const q = `INSERT OR REPLACE INTO "${table}"(${columns.map(c => `"${c}"`).join(',')}) VALUES(${columns.map(() => '?').join(',')})`;
    for (const r of rows) this.ctx.storage.sql.exec(q, ...r);
    return rows.length;
  }
  /** تحویل محصول بازار از ربات مادر (اشتراک سلف، ارز ناشناس…) داخل خودِ ربات فرزند. */
  async deliver(payload) {
    const cfg = await this.config(); const kind = cfg && KINDS[cfg.dir];
    if (!kind?.deliver) throw new Error('این نوع ربات تحویل خودکار ندارد.');
    return await this.run(kind, await this.childStore(cfg), () => kind.deliver(payload || {}));
  }
  async stats() {
    const count = t => { try { return this.ctx.storage.sql.exec(`SELECT COUNT(*) AS n FROM ${t}`).one().n; } catch { return 0; } };
    return { users: count('users'), groups: count('groups'), activity: 0, items: [] };
  }

  async dispatch(module, store, update) {
    const type = Object.keys(module.handlers).find(k => update?.[k]);
    if (!type) return;
    try { await this.run(module, store, () => module.handlers[type](update[type])); }
    catch (e) { console.error('handler failed', type, e?.message || e); } // 200 برمی‌گردانیم تا تلگرام همان update را بی‌نهایت تکرار نکند
  }
}

// شمارش بدون نوشتن در هر درخواست: در حافظهٔ isolate جمع می‌شود و هر ۲۵ درخواست یا ۶۰ ثانیه یک‌بار ذخیره می‌شود.
const RQ = { map: {}, n: 0, t: Date.now() };
const utcDay = () => new Date().toISOString().slice(0, 10);
function countReq(env, ctx, key, by = 1) {
  RQ.map[key] = (RQ.map[key] || 0) + by; RQ.n += by;
  if (RQ.n < 25 && Date.now() - RQ.t < 60000) return;
  const m = RQ.map, day = utcDay(); RQ.map = {}; RQ.n = 0; RQ.t = Date.now();
  try { ctx?.waitUntil(env.BOTS.get(env.BOTS.idFromName('global')).reqAdd(day, m).catch(() => {})); } catch { /* شمارش اختیاری است */ }
}
const reqKey = (method, path) => {
  const h = /^\/hook\/(mother|\d{5,15})$/.exec(path); if (h) return h[1] === 'mother' ? 'mother' : 'bot:' + h[1];
  if (path === '/api/mini') return 'mini'; if (path === '/host/reqstats' || path === '/host/ver' || path === '/host/res') return '';
  if (path.startsWith('/host/')) return 'host'; if (path === '/ipcheck') return 'ipcheck'; if (path === '/setup') return 'host';
  return method === 'GET' ? 'static' : 'other';
};
const mother = env => env.BOTS.get(env.BOTS.idFromName('mother'));
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const readJson = async req => { try { return await req.json(); } catch { return null; } };

async function setup(env, origin) {
  const call = (m, p) => callApi(apiBase(env), env.BOT_TOKEN, m, p);
  await call('setWebhook', { url: `${origin}/hook/mother`, secret_token: await hookSecret(env, 'mother'), allowed_updates: Object.keys(MOTHER.handlers) });
  await call('setChatMenuButton', { menu_button: { type: 'web_app', text: 'Open App', web_app: { url: origin + '/' } } });
  await call('setMyCommands', { commands: [{ command: 'start', description: 'پنل اصلی' }, { command: 'factory', description: 'ساخت ربات' }, { command: 'mybots', description: 'ربات‌های من' }] });
  const me = await call('getMe');
  return { ok: true, bot: me.username, managedBots: Boolean(me.can_manage_bots) };
}

async function keeperRun(env, ctx) {
  try {
    const ids = await env.BOTS.get(env.BOTS.idFromName('global')).poolList();
    countReq(env, ctx, 'cron'); for (const id of ids) countReq(env, ctx, 'keeper:' + id);
    await Promise.all(ids.map(id => env.BOTS.get(env.BOTS.idFromName('bot:' + id)).keeper().catch(e => console.error('keeper', id, e?.message || e))));
  } catch (e) { console.error('scheduled', e?.message || e); }
}
export default {
  async scheduled(_ev, env, ctx) { ctx.waitUntil(keeperRun(env, ctx)); },
  async fetch(request, env, ctx) {
    const url = new URL(request.url), path = url.pathname, origin = env.PUBLIC_URL || url.origin;
    { const k = reqKey(request.method, path); if (k) countReq(env, ctx, k); }
    if (!env.BOT_TOKEN) return json({ ok: false, error: 'BOT_TOKEN secret is not set' }, 500);

    const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' };
    if (path === '/ipcheck') { // مینی‌اپ پیش از گرفتن جایزه شبکهٔ خودش را ثبت می‌کند؛ هویت فقط با initData امضاشدهٔ تلگرام
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
      if (request.method !== 'POST') return new Response('method', { status: 405, headers: CORS });
      const b = await readJson(request) || {};
      let uid = 0;
      const tk = /^(\d{1,15})\.(\d{9,11})\.([0-9a-f]{64})$/.exec(String(b.ticket || '')); // بلیت امضاشده توسط ربات مادر (BOT_TOKEN اینجا ربات آزمایشی است و initData مادر را تأیید نمی‌کند)
      if (tk && Number(tk[2]) > Math.floor(Date.now() / 1000) && safeEqual(await hmac(await sha256(master(env) + ':host2'), `ip:${tk[1]}:${tk[2]}`), tk[3])) uid = Number(tk[1]);
      if (!uid) uid = (await verifyInitData(String(b.initData || ''), env.BOT_TOKEN, 3600))?.user?.id || 0;
      if (!uid) return new Response(JSON.stringify({ ok: false }), { status: 403, headers: { ...CORS, 'content-type': 'application/json' } });
      const ip = request.headers.get('cf-connecting-ip') || '';
      if (!ip) return new Response(JSON.stringify({ ok: false }), { status: 400, headers: { ...CORS, 'content-type': 'application/json' } });
      await env.BOTS.get(env.BOTS.idFromName('global')).ipSeen(uid, await sha256('ip:' + env.BOT_TOKEN + ':' + ip));
      return new Response(JSON.stringify({ ok: true }), { headers: { ...CORS, 'content-type': 'application/json' } });
    }

    if (request.method === 'POST') {
      if (path === '/setup') {
        if (!safeEqual(request.headers.get('authorization'), 'Bearer ' + await sha256(env.BOT_TOKEN + ':setup'))) return json({ ok: false }, 403);
        try { return json(await setup(env, origin)); } catch (e) { return json({ ok: false, error: e.description || e.message }, 502); }
      }
      const hook = /^\/hook\/(mother|\d{5,15})$/.exec(path);
      if (hook) {
        const secret = request.headers.get('x-telegram-bot-api-secret-token');
        const update = await readJson(request);
        if (hook[1] === 'mother') {
          if (!safeEqual(secret, await hookSecret(env, 'mother'))) return json({ ok: false }, 403);
          await mother(env).motherUpdate(update, origin);
          return json({ ok: true });
        }
        const status = await env.BOTS.get(env.BOTS.idFromName('bot:' + hook[1])).childUpdate(secret, update);
        return json({ ok: status === 200 }, status);
      }
      if (path === '/vault') { // اکانت گیفت؛ کلید جدا از HOST_KEY
        if (!safeEqual(request.headers.get('authorization'), 'Bearer ' + await sha256(master(env) + ':vault'))) return json({ ok: false, error: 'forbidden' }, 403);
        const b = await readJson(request) || {};
        try { return json({ ok: true, result: await env.BOTS.get(env.BOTS.idFromName('giftvault')).vault(String(b.op || ''), b.a || {}) }); }
        catch (e) { return json({ ok: false, error: String(e?.message || e).slice(0, 200) }, 200); }
      }
      if (path === '/host/mtcheck') { // مسیر واقعی MTProto بدون هیچ اکانتی: اتصال، استفادهٔ دوباره از نشست، و خطای تلگرام
        if (!safeEqual(request.headers.get('authorization'), 'Bearer ' + await hostKey(env))) return json({ ok: false, error: 'forbidden' }, 403);
        const t = Date.now(), key = master(env), creds = { apiId: 1, apiHash: '0'.repeat(32) }, out = { ok: true, reached: false };
        try {
          const a = await accountOp(env, key, 'ping', creds); out.reached = true; out.dc = a.dc;
          const b = await accountOp(env, key, 'ping', { ...creds, session: a.session }); out.sessionReuse = b.dc === a.dc;
          try { await accountOp(env, key, 'sendCode', { ...creds, phone: '+10000000000', session: b.session }); out.sendCode = 'unexpected-success'; }
          catch (e) { out.sendCode = e.code; }
        } catch (e) { out.error = e.code || e.message; }
        out.ms = Date.now() - t;
        return json(out);
      }
      if (path === '/host/apicreds') { // دریافت API از my.telegram.org؛ بی‌حالت و بدون ذخیرهٔ شماره/کد
        if (!safeEqual(request.headers.get('authorization'), 'Bearer ' + await hostKey(env))) return json({ ok: false, error: 'forbidden' }, 403);
        const b = await readJson(request) || {};
        try { return json({ ok: true, result: b.a?.step === 'send' ? await AC.sendCode(b.a.phone) : b.a?.step === 'create' ? await AC.createApp(b.a) : await AC.verify(b.a || {}) }); }
        catch (e) { return json({ ok: false, error: e instanceof AC.ApiCredsError ? e.message : 'خطای غیرمنتظره؛ دوباره امتحان کن.', debug: e?.debug || String(e?.message || e).slice(0, 120) }, 200); }
      }
      if (path === '/host/cron') { // سرور سوم (workerd) تایمر ندارد؛ اجراکننده هر ۱۴ دقیقه این را صدا می‌زند
        if (!safeEqual(request.headers.get('authorization'), 'Bearer ' + await hostKey(env))) return json({ ok: false, error: 'forbidden' }, 403);
        ctx.waitUntil(keeperRun(env, ctx)); return json({ ok: true });
      }
      if (path === '/host/ver') { // شناسهٔ نسخهٔ کد (برای تشخیص قدیمی‌بودن سرور سوم)
        if (!safeEqual(request.headers.get('authorization'), 'Bearer ' + await hostKey(env))) return json({ ok: false, error: 'forbidden' }, 403);
        return json({ ok: true, result: { build: String(env.BUILD || '') } });
      }
      if (path === '/host/reqstats') {
        if (!safeEqual(request.headers.get('authorization'), 'Bearer ' + await hostKey(env))) return json({ ok: false, error: 'forbidden' }, 403);
        return json({ ok: true, result: await env.BOTS.get(env.BOTS.idFromName('global')).reqGet() });
      }
      if (path === '/host/res') {
        if (!safeEqual(request.headers.get('authorization'), 'Bearer ' + await hostKey(env))) return json({ ok: false, error: 'forbidden' }, 403);
        const b = await readJson(request) || {}, g = env.BOTS.get(env.BOTS.idFromName('global'));
        if (b.set) await g.resPut({ ...b.set, at: Date.now() });
        return json({ ok: true, result: await g.resGet() });
      }
      if (path === '/host/gj' || path === '/host/wd' || path === '/host/ai' || path === '/host/aichat' || path === '/host/ipclaim' || path === '/host/iprelease') {
        if (!safeEqual(request.headers.get('authorization'), 'Bearer ' + await hostKey(env))) return json({ ok: false, error: 'forbidden' }, 403);
        const b = await readJson(request) || {};
        const g = env.BOTS.get(env.BOTS.idFromName('global'));
        if (path === '/host/ipclaim') return json({ ok: true, result: await g.ipClaim(String(b.task), Number(b.uid)) });
        if (path === '/host/iprelease') return json({ ok: true, result: await g.ipRelease(String(b.task), Number(b.uid)) });
        if (path === '/host/aichat') { try { return json({ ok: true, result: await g.aiChat(b) }); } catch (e) { return json({ ok: false, error: String(e?.message || e).replace(/^.*?(AI_[A-Z0-9_]+(?::[\w .\-]{0,30})?).*$/s, '$1').slice(0, 70) }); } }
        return json({ ok: true, result: path === '/host/ai' ? await g.setAi(b.cfg) : path === '/host/wd' ? await g.setWide(b.cfg) : await g.setGlobalJoin(b.cfg) });
      }
      if (path === '/host/tg') { // ربات‌های Telegram Serverless
        if (!safeEqual(request.headers.get('authorization'), 'Bearer ' + await hostKey(env))) return json({ ok: false, error: 'forbidden' }, 403);
        const b = await readJson(request) || {};
        try { return json({ ok: true, result: await env.BOTS.get(env.BOTS.idFromName('global')).tgOp(String(b.op || ''), b.a || {}) }); }
        catch (e) { return json({ ok: false, error: String(e?.message || e).slice(0, 250) }, 200); }
      }
      const op = /^\/host\/(provision|start|stop|destroy|stats|setExpiry|tables|rows|cfg|token|restoreCfg|restoreRows|deliver|setTier|setAccount|accountState|accountLogin)$/.exec(path);
      if (op) { // فرمان ربات مادرِ Serverless؛ کلید = sha256(MASTER_KEY + ':host2')
        if (!safeEqual(request.headers.get('authorization'), 'Bearer ' + await hostKey(env))) return json({ ok: false, error: 'forbidden' }, 403);
        const b = await readJson(request) || {};
        if (!/^\d{5,15}$/.test(String(b.id || ''))) return json({ ok: false, error: 'bad id' }, 400);
        const c = env.BOTS.get(env.BOTS.idFromName('bot:' + b.id));
        try {
          const o = op[1];
          const result = o === 'provision' ? await c.provision(b.id, b.cfg || {}, origin)
            : o === 'start' ? await c.start(origin)
            : o === 'setExpiry' ? await c.setExpiry(b.at)
            : o === 'tables' ? await c.dumpTables()
            : o === 'rows' ? await c.dumpRows(b.table, b.offset, b.limit)
            : o === 'cfg' ? await c.dumpCfg()
            : o === 'token' ? await c.plainToken()
            : o === 'restoreCfg' ? await c.restoreCfg(b.id, b.cfg, origin)
            : o === 'deliver' ? await c.deliver(b.payload)
            : o === 'setTier' ? await c.setTier(b.tier)
            : o === 'setAccount' ? await c.setAccount(b.creds)
            : o === 'accountLogin' ? await c.accountLogin(b.a)
            : o === 'restoreRows' ? await c.restoreRows(b.table, b.columns, b.rows)
            : await c[o]();
          return json({ ok: true, result: result ?? null });
        } catch (e) { return json({ ok: false, error: String(e?.message || e).slice(0, 200) }, 200); }
      }
      if (path === '/api/mini') {
        const initData = await verifyInitData(request.headers.get('x-init-data'), env.BOT_TOKEN);
        if (!initData) return json({ ok: false, error: 'احراز هویت تلگرام معتبر نیست؛ مینی‌اپ را دوباره از داخل ربات باز کن.' }, 401);
        return json(await mother(env).motherEndpoint('mini', await readJson(request), initData, origin));
      }
      return json({ ok: false }, 404);
    }

    if (path === '/tonconnect-manifest.json') return new Response(JSON.stringify({ url: origin, name: 'Saghi Bot Factory', iconUrl: origin + '/icon.png' }), { headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' } });
    if (path === '/health') return json({ ok: true });
    const asset = await env.ASSETS.fetch(request);
    if (!(asset.headers.get('content-type') || '').includes('text/html')) return asset;
    const page = new HTMLRewriter().on('head', { element: el => el.prepend('<script>window.__SAGHI_HTTP=1</script>', { html: true }) }).transform(asset);
    page.headers.set('referrer-policy', 'no-referrer');
    return page;
  }
};
