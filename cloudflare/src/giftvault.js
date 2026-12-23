// نشست اکانت نگهدارندهٔ گیفت (ورود با شماره). در یک Durable Object جدا، رمزشده.
// فقط ربات مادر با کلید VAULT (sha256(MASTER_KEY+':vault')، در مخزن نیست) صدا می‌زند؛ این کلید با HOST_KEY فرق دارد.
import { accountOp } from './mt.js';
import { seal, open } from './secure.js';

export async function vaultOp(env, storage, master, op, a = {}) {
  const st = (await storage.get('vault')) || {};
  const put = v => storage.put('vault', v);
  const run = async (name, args = {}, keep = true) => {
    const out = await accountOp(env, master, name, { apiId: st.apiId, apiHash: st.apiHash, session: st.session || '', ...args });
    if (keep && out.session) { st.session = out.session; await put(st); }
    return out;
  };
  const finish = async () => { const me = await run('me'); st.ready = true; st.uid = me.id; delete st.hash; await put(st); return { done: true, uid: me.id }; };
  try {
    if (op === 'status') return { ready: !!st.ready, uid: st.uid || 0, phone: st.phone ? '…' + String(st.phone).slice(-4) : '' };
    if (op === 'send') {
      if (st.ready) throw new Error('ALREADY');
      const phone = '+' + String(a.phone || '').replace(/\D/g, '');
      if (phone.length < 8) throw new Error('PHONE_NUMBER_INVALID');
      if (!Number(a.apiId) || !/^[0-9a-f]{32}$/i.test(String(a.apiHash))) throw new Error('API_ID_INVALID');
      for (const k of Object.keys(st)) delete st[k];
      Object.assign(st, { apiId: Number(a.apiId), apiHash: String(a.apiHash), phone });
      const out = await run('sendCode', { phone }); st.hash = out.hash; await put(st); return {};
    }
    if (op === 'code') {
      if (!st.hash) throw new Error('NO_PENDING');
      try { await run('signIn', { phone: st.phone, hash: st.hash, code: String(a.code || '').replace(/\D/g, '') }); }
      catch (e) { if (e.code === 'SESSION_PASSWORD_NEEDED' || /SESSION_PASSWORD_NEEDED/.test(e.message)) return { need_password: true }; throw e; }
      return finish();
    }
    if (op === 'password') { if (!st.hash) throw new Error('NO_PENDING'); await run('password', { password: String(a.password || '') }); return finish(); }
    if (op === 'logout') { try { if (st.ready) await run('logout', {}, false); } catch { /* نشست شاید از قبل باطل است */ } await storage.delete('vault'); return {}; }
    if (!st.ready) throw new Error('NOT_LOGGED_IN');
    if (op === 'list') { const { session, ...r } = await run('vaultList'); return r; }
    if (op === 'transfer') { const { session, ...r } = await run('vaultTransfer', { ref: a.ref, slug: a.slug, toUid: a.toUid, username: a.username, max: a.max }); return r; }
    if (op === 'convert') { await run('vaultConvert', { ref: a.ref }); return {}; }
    throw new Error('BAD_OP');
  } catch (e) {
    const m = String(e?.code || e?.message || e);
    if (/AUTH_KEY_UNREGISTERED|SESSION_REVOKED|SESSION_EXPIRED|USER_DEACTIVATED/.test(m)) await storage.delete('vault');
    throw new Error(m.slice(0, 200));
  }
}
