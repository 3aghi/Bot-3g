// اتصال اختیاری اکانت شخصی (MTProto) از داخل Worker: WebSocket به web.telegram.org با mtcute.
// هر عملیات: وصل → درخواست → قطع. نشست فقط «رمزنگاری‌شده» به کد ربات‌ها داده می‌شود و رشتهٔ خام آن از این فایل بیرون نمی‌رود.
// در آزمون (env.MT_FAKE_URL) به‌جای تلگرام، یک سرور ساختگی HTTP صدا زده می‌شود.
import Long from 'long';
import { BaseTelegramClient } from '@mtcute/core/client.js';
import { MemoryStorage, ObfuscatedPacketCodec, IntermediatePacketCodec } from '@mtcute/core';
import { BaseCryptoProvider } from '@mtcute/core/utils.js';
import { sendCode, signIn, checkPassword } from '@mtcute/core/methods.js';
import { connectWs } from '@fuman/net';
import * as W from '@mtcute/wasm';
import wasmModule from '@mtcute/wasm/mtcute.wasm';
import { seal, open } from './secure.js';
import { current } from './context.js';

const SUB = { 1: 'pluto', 2: 'venus', 3: 'aurora', 4: 'vesta', 5: 'flora' };
class ArraySocket extends WebSocket { constructor(url, protocols) { super(url, protocols); this.binaryType = 'arraybuffer'; } }

class Crypto extends BaseCryptoProvider {
  initialize() { W.initSync(wasmModule); }
  sha1(d) { return W.sha1(d); }
  sha256(d) { return W.sha256(d); }
  createAesCtr(key, iv) { const c = W.createCtr256(key, iv); return { process: d => W.ctr256(c, d), close: () => W.freeCtr256(c) }; }
  createAesIge(key, iv) { return { encrypt: d => W.ige256Encrypt(d, key, iv), decrypt: d => W.ige256Decrypt(d, key, iv) }; }
  gzip(d, max) { return W.deflateMaxSize(d, max); }
  gunzip(d) { return W.gunzip(d); }
  inflate(d, max) { return W.inflate(d, max); }
  async pbkdf2(password, salt, iterations, keylen = 64) {
    const k = await crypto.subtle.importKey('raw', password, 'PBKDF2', false, ['deriveBits']);
    return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations, hash: 'SHA-512' }, k, keylen * 8));
  }
  async hmacSha256(data, key) {
    const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    return new Uint8Array(await crypto.subtle.sign('HMAC', k, data));
  }
  randomFill(buf) { for (let i = 0; i < buf.length; i += 65536) crypto.getRandomValues(buf.subarray(i, i + 65536)); }
}
const platform = { getDeviceModel: () => 'Saghi Host', getDefaultLogLevel: () => 0, onNetworkChanged: () => () => {}, isOnline: () => true, log: () => {}, beforeExit: () => () => {} };
const transport = {
  connect: (dc, signal) => connectWs({ url: `wss://${SUB[dc.id]}.web.telegram.org/apiws`, implementation: ArraySocket, protocols: 'binary' }, signal),
  packetCodec: () => new ObfuscatedPacketCodec(new IntermediatePacketCodec())
};

export class AccountError extends Error { constructor(code) { super(code); this.code = code; } }

async function withClient({ apiId, apiHash, session, timeoutMs = 25000 }, fn) {
  const tg = new BaseTelegramClient({ apiId: Number(apiId), apiHash: String(apiHash), storage: new MemoryStorage(), crypto: new Crypto(), transport, platform, logLevel: 0, disableUpdates: true });
  let timer;
  try {
    return await Promise.race([
      (async () => { if (session) await tg.importSession(session, true); await tg.connect(); return fn(tg); })(),
      new Promise((_, no) => { timer = setTimeout(() => no(new AccountError('TIMEOUT')), timeoutMs); })
    ]);
  } finally { clearTimeout(timer); try { await tg.destroy(); } catch { /* نادیده */ } }
}
const num = v => (v === null || v === undefined ? 0 : Number(v.toString()));

// هر عملیات فقط JSON ساده برمی‌گرداند.
async function resolveChannel(tg, chat) {
  const r = await tg.call({ _: 'contacts.resolveUsername', username: String(chat).replace(/^@/, '') });
  const ch = (r.chats || [])[0];
  if (!ch || !ch.accessHash) throw new Error('CHAT_NOT_FOUND');
  return ch;
}

// Resolve a public or private Telegram post link independently for each connected account.
// Private /c/ links are resolved against that account's own dialogs so access hashes are never shared.
async function resolveReactionLink(tg, link) {
  const s = String(link || '').trim();
  let m = /(?:https?:\/\/)?(?:t\.me|telegram\.me)\/c\/(\d+)\/(\d+)(?:\/(\d+))?(?:\?.*)?$/i.exec(s);
  if (m) {
    const channelId = Number(m[1]), msgId = Number(m[3] || m[2]);
    const d = await tg.call({ _: 'messages.getDialogs', offsetDate: 0, offsetId: 0, offsetPeer: { _: 'inputPeerEmpty' }, limit: 200, hash: 0 });
    const ch = (d.chats || []).find(x => x._ === 'channel' && num(x.id) === channelId && x.accessHash !== undefined);
    if (!ch) throw new Error('CHANNEL_NOT_IN_ACCOUNT_DIALOGS');
    return { peer: { _: 'inputPeerChannel', channelId: ch.id, accessHash: ch.accessHash }, msgId };
  }
  m = /(?:https?:\/\/)?(?:t\.me|telegram\.me)\/([A-Za-z][A-Za-z0-9_]{3,})\/(\d+)(?:\?.*)?$/i.exec(s);
  if (!m) throw new Error('INVALID_TELEGRAM_POST_LINK');
  const ch = await resolveChannel(tg, m[1]);
  return { peer: { _: 'inputPeerChannel', channelId: ch.id, accessHash: ch.accessHash }, msgId: Number(m[2]) };
}

// Resolve and join a public group or a private invite link using this account's own session.
async function resolveStickerGroup(tg, target, join = true) {
  const s = String(target || '').trim();
  let m = /(?:https?:\/\/)?(?:t\.me|telegram\.me)\/(?:\+|joinchat\/)([A-Za-z0-9_-]+)/i.exec(s);
  if (m) {
    const checked = await tg.call({ _: 'messages.checkChatInvite', hash: m[1] });
    let chat;
    if (checked._ === 'chatInviteAlready') chat = checked.chat;
    else {
      if (!join) throw new Error('GROUP_NOT_JOINED');
      const imported = await tg.call({ _: 'messages.importChatInvite', hash: m[1] });
      chat = (imported.chats || [])[0];
    }
    if (!chat) throw new Error('INVITE_CHAT_NOT_FOUND');
    if (chat._ === 'chat') return { peer: { _: 'inputPeerChat', chatId: chat.id }, title: chat.title || '', chatId: `-${chat.id}` };
    if (chat._ === 'channel' && chat.accessHash !== undefined && chat.megagroup) return { peer: { _: 'inputPeerChannel', channelId: chat.id, accessHash: chat.accessHash }, title: chat.title || '', chatId: `-100${chat.id}` };
    throw new Error('UNSUPPORTED_GROUP_TYPE');
  }
  m = /^(?:@([A-Za-z][A-Za-z0-9_]{3,31})|(?:https?:\/\/)?(?:t\.me|telegram\.me)\/([A-Za-z][A-Za-z0-9_]{3,31})\/?(?:\?.*)?)$/i.exec(s);
  if (m) {
    const username = m[1] || m[2];
    const ch = await resolveChannel(tg, username);
    if (!ch.megagroup) throw new Error('TARGET_IS_CHANNEL_NOT_GROUP');
    if (join) {
      try { await tg.call({ _: 'channels.joinChannel', channel: { _: 'inputChannel', channelId: ch.id, accessHash: ch.accessHash } }); }
      catch (e) { if (!/USER_ALREADY_PARTICIPANT|ALREADY_PARTICIPANT/i.test(String(e?.text || e?.message || e))) throw e; }
    }
    return { peer: { _: 'inputPeerChannel', channelId: ch.id, accessHash: ch.accessHash }, title: ch.title || username, chatId: `-100${ch.id}` };
  }
  if (/^-100\d+$/.test(s) || /^-\d+$/.test(s)) {
    const d = await tg.call({ _: 'messages.getDialogs', offsetDate: 0, offsetId: 0, offsetPeer: { _: 'inputPeerEmpty' }, limit: 200, hash: 0 });
    const wanted = s;
    const chat = (d.chats || []).find(x => x._ === 'chat' && `-${x.id}` === wanted || x._ === 'channel' && `-100${x.id}` === wanted && x.accessHash !== undefined);
    if (!chat) throw new Error('GROUP_NOT_IN_ACCOUNT_DIALOGS');
    if (chat._ === 'channel' && !chat.megagroup) throw new Error('TARGET_IS_CHANNEL_NOT_GROUP');
    if (chat._ === 'channel' && join) {
      try { await tg.call({ _: 'channels.joinChannel', channel: { _: 'inputChannel', channelId: chat.id, accessHash: chat.accessHash } }); }
      catch (e) { if (!/USER_ALREADY_PARTICIPANT|ALREADY_PARTICIPANT/i.test(String(e?.text || e?.message || e))) throw e; }
    }
    return { peer: chat._ === 'chat' ? { _: 'inputPeerChat', chatId: chat.id } : { _: 'inputPeerChannel', channelId: chat.id, accessHash: chat.accessHash }, title: chat.title || '', chatId: wanted };
  }
  throw new Error('INVALID_GROUP_LINK');
}
async function readStickerPack(tg, target) {
  const s = String(target || '').trim();
  const m = /(?:https?:\/\/)?(?:t\.me|telegram\.me)\/(?:addstickers|addemoji)\/([A-Za-z0-9_]+)/i.exec(s) || /^([A-Za-z0-9_]{4,64})$/.exec(s);
  if (!m) throw new Error('INVALID_STICKER_PACK_LINK');
  const shortName = m[1];
  const r = await tg.call({ _: 'messages.getStickerSet', stickerset: { _: 'inputStickerSetShortName', shortName }, hash: 0 });
  const docs = (r.documents || []).filter(d => (d.attributes || []).some(x => x._ === 'documentAttributeSticker'));
  if (!docs.length) throw new Error('STICKER_PACK_EMPTY');
  return { title: String(r.set?.title || shortName), shortName, count: docs.length, docs };
}

// ثانیه‌های FLOOD_WAIT از خطای mtcute (متن خطا «FLOOD_WAIT_%d» است و ثانیه‌ها در seconds/value)
const floodSecs = e => { const n = Number(e?.seconds ?? e?.value ?? (/FLOOD_WAIT_?(\d+)/.exec(String(e?.text || e?.message || '')) || [])[1]); return Number.isFinite(n) && n > 0 ? n : (/FLOOD_WAIT/.test(String(e?.text || e?.message || '')) ? 30 : 0); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const L = v => Long.fromString(String(v ?? 0));
const rid = () => { const b = new Uint32Array(2); crypto.getRandomValues(b); return Long.fromBits(b[0] | 0, b[1] | 0); };
async function resolveSourcePeer(tg, chatId) {
  const ctx = current();
  if (Number(chatId) === Number(ctx.ownerId)) {
    const me = await fetch(`${ctx.apiBase}/bot${ctx.token}/getMe`).then(r => r.json());
    if (!me?.ok || !me.result?.username) throw new Error('BOT_IDENTITY_UNAVAILABLE');
    const resolved = await tg.call({ _: 'contacts.resolveUsername', username: me.result.username });
    const bot = (resolved.users || []).find(x => x._ === 'user' && x.accessHash !== undefined);
    if (!bot) throw new Error('BOT_CHAT_NOT_FOUND');
    return { _: 'inputPeerUser', userId: bot.id, accessHash: bot.accessHash };
  }
  const dialogs = await tg.call({ _: 'messages.getDialogs', offsetDate: 0, offsetId: 0, offsetPeer: { _: 'inputPeerEmpty' }, limit: 100, hash: 0 });
  const wanted = String(chatId);
  for (const chat of dialogs.chats || []) {
    if (chat._ === 'chat' && `-${chat.id}` === wanted) return { _: 'inputPeerChat', chatId: chat.id };
    if (chat._ === 'channel' && chat.accessHash !== undefined && `-100${chat.id}` === wanted)
      return { _: 'inputPeerChannel', channelId: chat.id, accessHash: chat.accessHash };
  }
  throw new Error('SOURCE_CHAT_NOT_FOUND_IN_ACCOUNT_DIALOGS');
}
const peerOf = (k, id, h) => (k === 'me' ? { _: 'inputPeerSelf' } : k === 'u' ? { _: 'inputPeerUser', userId: Number(String(id)), accessHash: L(String(h)) } : k === 'c' ? { _: 'inputPeerChat', chatId: Number(String(id)) } : { _: 'inputPeerChannel', channelId: Number(String(id)), accessHash: L(String(h)) });
// چت خصوصی: اگر هش نداریم و آیدی خود اکانت است (پیام‌های ذخیره‌شده) از inputPeerSelf استفاده می‌شود
async function anyPeer(tg, a) {
  if (a.k === 'g' && (!a.h || String(a.h) === '0')) {
    const d = await tg.call({ _: 'messages.getDialogs', offsetDate: 0, offsetId: 0, offsetPeer: { _: 'inputPeerEmpty' }, limit: 200, hash: 0 });
    const ch = (d.chats || []).find(x => x._ === 'channel' && num(x.id) === Number(a.id) && x.accessHash !== undefined);
    if (!ch) throw new Error('GROUP_NOT_IN_ACCOUNT_DIALOGS');
    return { _: 'inputPeerChannel', channelId: ch.id, accessHash: ch.accessHash };
  }
  if (a.k !== 'u') return peerOf(a.k, a.id, a.h);
  if (!a.h || String(a.h) === '0') {
    try { const r = await tg.call({ _: 'users.getUsers', id: [{ _: 'inputUserSelf' }] }); if (r && r[0] && String(num(r[0].id)) === String(a.id)) return { _: 'inputPeerSelf' }; } catch { /* ادامه */ }
  }
  return { _: 'inputPeerUser', userId: Number(String(a.id)), accessHash: L(String(a.h || 0)) };
}
// پیام ساده‌شده: PV → {chat:0, uid}؛ گروه ساده → {k:'c', cid}؛ ابرگروه → {k:'g', cid}. join=[userId] برای ورود عضو جدید.
function simpleMsg(m) {
  if (!m || (m._ !== 'message' && m._ !== 'messageService') || !m.peerId) return null;
  const from = m.fromId && m.fromId._ === 'peerUser' ? num(m.fromId.userId) : 0;
  const base = { id: m.id, out: !!m.out, from, date: m.date, text: m._ === 'message' ? (m.message || '') : '', reply: m.replyTo && m.replyTo.replyToMsgId ? m.replyTo.replyToMsgId : 0 };
  if (m._ === 'messageService') {
    const a = m.action || {};
    if (a._ === 'messageActionChatAddUser') base.join = (a.users || []).map(num);
    else if (a._ === 'messageActionChatJoinedByLink' || a._ === 'messageActionChatJoinedByRequest') base.join = [from];
    else return null;
  }
  if (m.peerId._ === 'peerUser') return { ...base, chat: 0, uid: num(m.peerId.userId) };
  if (m.peerId._ === 'peerChat') return { ...base, chat: 1, k: 'c', cid: String(m.peerId.chatId) };
  if (m.peerId._ === 'peerChannel') return { ...base, chat: 1, k: 'g', cid: String(m.peerId.channelId) };
  return null;
}
const vaultItem = x => {
  const g = x.gift, ref = x.msgId ? String(x.msgId) : '';
  if (!ref || !g) return null;
  const base = { ref, from: x.fromId?._ === 'peerUser' ? num(x.fromId.userId) : 0, date: num(x.date) };
  if (g._ === 'starGiftUnique') return { ...base, uniq: true, slug: String(g.slug), base: String(g.title || 'گیفت'), number: num(g.num), transfer: num(x.transferStars) };
  const doc = g.sticker, alt = (doc?.attributes || []).find(z => z._ === 'documentAttributeSticker' || z._ === 'documentAttributeCustomEmoji')?.alt;
  return { ...base, uniq: false, stars: num(g.stars), convert: num(x.convertStars), emoji: alt || '🎁' };
};
// گیرنده: با یوزرنیم (و تطبیق آیدی)، وگرنه از گفتگوهای اخیر خود اکانت.
async function userPeer(tg, uid, username) {
  const pick = users => (users || []).find(u => u._ === 'user' && num(u.id) === Number(uid) && u.accessHash !== undefined);
  let u = null;
  const un = String(username || '').replace(/^@/, '');
  if (un) { try { u = pick((await tg.call({ _: 'contacts.resolveUsername', username: un })).users); } catch { /* یوزرنیم عوض شده */ } }
  if (!u) u = pick((await tg.call({ _: 'messages.getDialogs', offsetDate: 0, offsetId: 0, offsetPeer: { _: 'inputPeerEmpty' }, limit: 100, hash: 0 })).users);
  if (!u) throw new Error('RECIPIENT_UNKNOWN');
  return { _: 'inputPeerUser', userId: u.id, accessHash: u.accessHash };
}
const activeBroadcasts = new Set();
const TIER_ORDER = ['normal', 'pro', 'promax', 'vip'];
const requireTier = min => {
  const c = current(), tier = String(c.acctTier || c.tier || 'normal').toLowerCase();
  if (TIER_ORDER.indexOf(tier) < TIER_ORDER.indexOf(min)) throw new Error('TIER_REQUIRED_' + min.toUpperCase());
};
const INLINE_BOTS = new Map(); // کش نام‌کاربری ربات ← کاربر (resolve فقط بار اول)
const OPS = {
  async ping(tg) { const r = await tg.call({ _: 'help.getNearestDc' }); return { dc: r.thisDc, country: r.country }; },
  async sendCode(tg, a) { const r = await sendCode(tg, { phone: a.phone }); return { hash: r.phoneCodeHash, type: r.type }; },
  async signIn(tg, a) { await signIn(tg, { phone: a.phone, phoneCodeHash: a.hash, phoneCode: a.code }); return {}; },
  async password(tg, a) { await checkPassword(tg, { password: a.password }); return {}; },
  // آخرین کد ورود از چت سرویس تلگرام (۷۷۷۰۰۰) تا مالک بتواند وارد همان اکانت شود: { code, text, date }
  async lastcode(tg) {
    const get = peer => tg.call({ _: 'messages.getHistory', peer, offsetId: 0, offsetDate: 0, addOffset: 0, limit: 8, maxId: 0, minId: 0, hash: 0 });
    let r;
    try { r = await get({ _: 'inputPeerUser', userId: 777000, accessHash: L(0) }); }
    catch {
      const d = await tg.call({ _: 'messages.getDialogs', offsetDate: 0, offsetId: 0, offsetPeer: { _: 'inputPeerEmpty' }, limit: 30, hash: 0 });
      const u = (d.users || []).find(x => num(x.id) === 777000);
      if (!u) return { code: '', text: '', date: 0 };
      r = await get({ _: 'inputPeerUser', userId: 777000, accessHash: u.accessHash });
    }
    for (const m of r.messages || []) {
      const t = String(m.message || ''), hit = /(?:code|کد)[^\d]{0,40}(\d{5,6})|(\d{5,6})[^\d]{0,40}(?:is your|login)/i.exec(t) || /\b(\d{5})\b/.exec(t);
      if (hit) return { code: hit[1] || hit[2] || '', text: t.slice(0, 300), date: Number(m.date || 0) };
    }
    return { code: '', text: '', date: 0 };
  },
  async me(tg) { const [u] = await tg.call({ _: 'users.getUsers', id: [{ _: 'inputUserSelf' }] }); return { id: num(u.id), first: u.firstName || '', last: u.lastName || '', premium: !!u.premium, online: u.status?._ === 'userStatusOnline' }; },
  async about(tg) { const r = await tg.call({ _: 'users.getFullUser', id: { _: 'inputUserSelf' } }); return { about: r.fullUser.about || '' }; },
  async profile(tg, a) {
    const q = { _: 'account.updateProfile' };
    for (const [k, t] of [['first', 'firstName'], ['last', 'lastName'], ['about', 'about']]) if (a[k] !== undefined) q[t] = String(a[k]);
    await tg.call(q); return {};
  },
  async stickerPackInfo(tg, a) {
    const pack = await readStickerPack(tg, a.pack);
    return { title: pack.title, shortName: pack.shortName, count: pack.count };
  },
  async stickerJoin(tg, a) {
    const group = await resolveStickerGroup(tg, a.group, true);
    return { title: group.title, joined: true, chat_id: group.chatId };
  },
  async stickerSend(tg, a) {
    const group = await resolveStickerGroup(tg, a.group, false);
    const pack = await readStickerPack(tg, a.pack);
    const doc = pack.docs[Math.floor(Math.random() * pack.docs.length)];
    await tg.call({ _: 'messages.sendMedia', peer: group.peer,
      media: { _: 'inputMediaDocument', id: { _: 'inputDocument', id: doc.id, accessHash: doc.accessHash, fileReference: doc.fileReference } },
      message: '', randomId: rid() });
    return { title: group.title, sticker: pack.title, count: pack.count };
  },
  async stickerLeave(tg, a) {
    const group = await resolveStickerGroup(tg, a.group, false);
    if (group.peer._ === 'inputPeerChannel') {
      await tg.call({ _: 'channels.leaveChannel', channel: { _: 'inputChannel', channelId: group.peer.channelId, accessHash: group.peer.accessHash } });
    } else {
      await tg.call({ _: 'messages.deleteChatUser', chatId: group.peer.chatId, userId: { _: 'inputUserSelf' } });
    }
    return { title: group.title, left: true, chat_id: group.chatId };
  },
  // ری‌اکشن روی یک پست کانال/گروه عمومی: { chat: یوزرنیم بدون @، msg, emoji | custom(شناسهٔ ایموجی پرمیوم) }
  async react(tg, a) {
    const link = String(a.chat).startsWith('-100')
      ? `https://t.me/c/${String(a.chat).slice(4)}/${Number(a.msg)}`
      : `https://t.me/${String(a.chat).replace(/^@/, '')}/${Number(a.msg)}`;
    const { peer, msgId } = await resolveReactionLink(tg, link);
    const reaction = a.custom ? { _: 'reactionCustomEmoji', documentId: L(a.custom) } : { _: 'reactionEmoji', emoticon: String(a.emoji) };
    await tg.call({ _: 'messages.sendReaction', peer, msgId, reaction: [reaction] });
    return {};
  },
  // ری‌اکشن‌های موجود روی یک پست: { plain: [{e,count}], custom: [{id,count}] }
  async reactions(tg, a) {
    const link = String(a.chat).startsWith('-100')
      ? `https://t.me/c/${String(a.chat).slice(4)}/${Number(a.msg)}`
      : `https://t.me/${String(a.chat).replace(/^@/, '')}/${Number(a.msg)}`;
    const { peer, msgId } = await resolveReactionLink(tg, link);
    const r = peer._ === 'inputPeerChannel'
      ? await tg.call({ _: 'channels.getMessages', channel: { _: 'inputChannel', channelId: peer.channelId, accessHash: peer.accessHash }, id: [{ _: 'inputMessageID', id: msgId }] })
      : await tg.call({ _: 'messages.getMessages', id: [{ _: 'inputMessageID', id: msgId }] });
    const m = (r.messages || [])[0];
    if (!m || m._ === 'messageEmpty') throw new Error('MESSAGE_NOT_FOUND');
    const plainMap = new Map(), customMap = new Map();
    const keyOf = re => re?._ === 'reactionEmoji' ? 'e:' + String(re.emoticon) : re?._ === 'reactionCustomEmoji' ? 'c:' + String(num(re.documentId)) : '';
    for (const x of (m.reactions && m.reactions.results) || []) {
      const re = x.reaction || {}, key = keyOf(re);
      if (re._ === 'reactionEmoji') plainMap.set(key, { e: String(re.emoticon), count: num(x.count) });
      else if (re._ === 'reactionCustomEmoji') customMap.set(key, { id: String(num(re.documentId)), count: num(x.count), alt: '' });
    }
    const chatInfo = (r.chats || []).find(x => x._ === 'channel' && peer._ === 'inputPeerChannel' && num(x.id) === num(peer.channelId))
      || (r.chats || []).find(x => x._ === 'chat');
    const policy = chatInfo?.availableReactions;
    const excluded = new Set((policy?.except || []).map(keyOf).filter(Boolean));
    const restricted = policy?._ === 'chatReactionsSome' ? new Set((policy.reactions || []).map(keyOf).filter(Boolean)) : null;
    // دریافت فهرست کامل واکنش‌های تلگرام؛ سپس اعمال محدودیت همان گروه/کانال.
    try {
      const global = await tg.call({ _: 'messages.getAvailableReactions', hash: 0 });
      for (const item of global.reactions || []) {
        const re = item.reaction || {}, key = keyOf(re);
        if (!key || item.inactive || excluded.has(key) || (restricted && !restricted.has(key))) continue;
        if (re._ === 'reactionEmoji') plainMap.set(key, plainMap.get(key) || { e: String(re.emoticon), count: 0 });
        else if (re._ === 'reactionCustomEmoji') customMap.set(key, customMap.get(key) || { id: String(num(re.documentId)), count: 0, alt: '' });
      }
    } catch { /* اگر فهرست عمومی در دسترس نبود، واکنش‌های فعلی پیام حفظ می‌شوند */ }
    if (policy?._ === 'chatReactionsSome') {
      for (const x of policy.reactions || []) {
        const re = x.reaction || x, key = keyOf(re);
        if (re._ === 'reactionEmoji') plainMap.set(key, plainMap.get(key) || { e: String(re.emoticon), count: 0 });
        else if (re._ === 'reactionCustomEmoji') customMap.set(key, customMap.get(key) || { id: String(num(re.documentId)), count: 0, alt: '' });
      }
    }
    const plain = [...plainMap.values()], custom = [...customMap.values()];
    if (custom.length) {
      try {
        const docs = await tg.call({ _: 'messages.getCustomEmojiDocuments', documentId: custom.map(x => L(x.id)) });
        const alt = new Map();
        for (const d of docs || []) {
          const attr = (d.attributes || []).find(x => x._ === 'documentAttributeSticker' || x._ === 'documentAttributeCustomEmoji');
          if (attr?.alt) alt.set(String(num(d.id)), String(attr.alt));
        }
        for (const x of custom) x.alt = alt.get(x.id) || '';
      } catch { /* alt فقط برای نمایش است؛ شناسهٔ واکنش حفظ می‌شود */ }
    }
    return { plain, custom, allowed: plain.map(x => x.e) };
  },
  // دونیت‌کننده‌های استارز یک پست کانال (فقط کاربرانی که نامشان مخفی نیست): { total, users:{id:⭐}, anonymous }
  async paidReactors(tg, a) {
    const ch = await resolveChannel(tg, a.chat);
    const r = await tg.call({ _: 'channels.getMessages', channel: { _: 'inputChannel', channelId: ch.id, accessHash: ch.accessHash }, id: [{ _: 'inputMessageID', id: Number(a.msg) }] });
    const m = (r.messages || [])[0];
    if (!m || m._ === 'messageEmpty') throw new Error('MESSAGE_NOT_FOUND');
    const out = { total: 0, users: {}, anonymous: 0 }, rr = m.reactions || {};
    for (const x of rr.results || []) if (x.reaction && x.reaction._ === 'reactionPaid') out.total = num(x.count);
    for (const t of rr.topReactors || []) {
      const cnt = num(t.count), uid = t.peerId && t.peerId._ === 'peerUser' ? String(num(t.peerId.userId)) : null;
      if (t.anonymous || !uid) out.anonymous += cnt; else out.users[uid] = (out.users[uid] || 0) + cnt;
    }
    return out;
  },
  // شنود پیام‌های خصوصی اکانت با نظرسنجی (getDifference). state اولیه فقط وضعیت فعلی را می‌گیرد (پیام قدیمی پردازش نمی‌شود).
  async diff(tg, a) {
    let st; try { st = a.state ? JSON.parse(a.state) : null; } catch { st = null; }
    if (!st) { const s = await tg.call({ _: 'updates.getState' }); return { state: JSON.stringify({ pts: s.pts, qts: s.qts, date: s.date }), msgs: [], users: [] }; }
    const msgs = [], users = new Map();
    for (let i = 0; i < 3; i++) {
      const d = await tg.call({ _: 'updates.getDifference', pts: st.pts, qts: st.qts, date: st.date });
      if (d._ === 'updates.differenceEmpty') { st.date = d.date; break; }
      if (d._ === 'updates.differenceTooLong') { st.pts = d.pts; break; }
      for (const u of d.users || []) if (u._ === 'user' && u.accessHash !== undefined) users.set(num(u.id), { id: num(u.id), hash: String(u.accessHash), bot: !!u.bot, name: [u.firstName, u.lastName].filter(Boolean).join(' '), username: u.username || '' });
      for (const m of d.newMessages || []) {
        const x = simpleMsg(m); if (x && (x.chat === 0 || x.k === 'c')) msgs.push(x);
      }
      const ns = d.state || d.intermediateState; st = { pts: ns.pts, qts: ns.qts, date: ns.date };
      if (d._ === 'updates.difference') break;
    }
    // getDifference پیام ابرگروه‌ها را نمی‌دهد. دو راه (فقط گاهی، کم‌هزینه؛ فقط پیام خروجی تازه):
    // ۱) آخرین پیام گفتگوهای اخیر (سنجاق‌شده‌ها اول می‌آیند، پس سقف کوچک کافی نیست)
    // ۲) جست‌وجوی سراسری «پنل»: حتی اگر بعدش کسی پیام داده باشد هم پیدا می‌شود
    let scanError = '';
    if (a.scan) {
      const nowS = Math.floor(Date.now() / 1000);
      const collect = (r) => {
        const hs = new Map((r.chats || []).filter(c => c._ === 'channel' && c.accessHash !== undefined).map(c => [String(c.id), String(c.accessHash)]));
        for (const m of r.messages || []) {
          if (!m.out || !(nowS - m.date <= 90)) continue;
          const x = simpleMsg(m); if (!x || x.chat !== 0 && x.k !== 'g' && x.k !== 'c') continue;
          if (x.k === 'g') x.h = hs.get(x.cid) || '0';
          x.scan = true; msgs.push(x);
        }
      };
      try { collect(await tg.call({ _: 'messages.getDialogs', offsetDate: 0, offsetId: 0, offsetPeer: { _: 'inputPeerEmpty' }, limit: 30, hash: 0 })); }
      catch (e) { scanError = String(e?.message || e).slice(0, 80); }
      try { collect(await tg.call({ _: 'messages.searchGlobal', q: 'پنل', filter: { _: 'inputMessagesFilterEmpty' }, minDate: nowS - 90, maxDate: 0, offsetRate: 0, offsetPeer: { _: 'inputPeerEmpty' }, offsetId: 0, limit: 10 })); }
      catch (e) { scanError = String(e?.message || e).slice(0, 80); }
    }
    return { state: JSON.stringify(st), msgs, users: [...users.values()], ...(scanError ? { scanError } : {}) };
  },
  // ارسال پیام خصوصی با اکانت: { uid, hash, text }
  async send(tg, a) {
    const b = new Uint8Array(8); crypto.getRandomValues(b);
    const randomId = rid();
    await tg.call({ _: 'messages.sendMessage', peer: { _: 'inputPeerUser', userId: Number(String(a.uid)), accessHash: L(String(a.hash)) }, message: String(a.text).slice(0, 4000), randomId });
    return {};
  },
  // فهرست گروه/کانال‌های اکانت (برای انتخاب مقصد تبچی): k: g=ابرگروه c=گروه ساده ch=کانال
  async dialogs(tg) {
    const r = await tg.call({ _: 'messages.getDialogs', offsetDate: 0, offsetId: 0, offsetPeer: { _: 'inputPeerEmpty' }, limit: 100, hash: 0 });
    const out = [];
    for (const c of r.chats || []) {
      if (c._ === 'chat' && !c.deactivated && !c.left) out.push({ k: 'c', id: String(c.id), h: '0', t: c.title || '' });
      else if (c._ === 'channel' && !c.left && c.accessHash !== undefined) {
        const can = c.creator || c.adminRights || (!c.broadcast && !(c.defaultBannedRights && c.defaultBannedRights.sendMessages));
        if (can) out.push({ k: c.broadcast ? 'ch' : 'g', id: String(c.id), h: String(c.accessHash), t: c.title || '' });
      }
    }
    return { chats: out.slice(0, 80) };
  },
  // ارسال متن به یک گروه/کانال: { k, id, h, text }
  async post(tg, a) { await tg.call({ _: 'messages.sendMessage', peer: a.k === 'u' ? { _: 'inputPeerUser', userId: Number(String(a.id)), accessHash: L(String(a.h)) } : peerOf(a.k, a.id, a.h), message: String(a.text).slice(0, 4000), randomId: rid() }); return {}; },
  // پست‌های تازهٔ یک کانال بعد از minId (و اگر minId=0 فقط آخرین شناسه): { k, id, h, min } → { last, ids }
  async history(tg, a) {
    const r = await tg.call({ _: 'messages.getHistory', peer: peerOf(a.k, a.id, a.h), offsetId: 0, offsetDate: 0, addOffset: 0, limit: 15, maxId: 0, minId: 0, hash: 0 });
    const ids = (r.messages || []).filter(m => m._ === 'message').map(m => m.id).sort((x, y) => x - y);
    const last = ids.length ? ids[ids.length - 1] : 0;
    return { last, ids: Number(a.min) ? ids.filter(i => i > Number(a.min)) : [] };
  },
  // آخرین پیام‌های یک گفتگوی خصوصی (برای فهم سطح رابطه): { k:'u', id, h } → { msgs:[{o,t}] } قدیمی‌ترین اول؛ استیکر/گیف/عکس با توضیح کوتاه
  async convo(tg, a) {
    const r = await tg.call({ _: 'messages.getHistory', peer: { _: 'inputPeerUser', userId: Number(String(a.id)), accessHash: L(String(a.h)) }, offsetId: 0, offsetDate: 0, addOffset: 0, limit: 40, maxId: 0, minId: 0, hash: 0 });
    const kind = m => {
      const x = m.media; if (!x) return '';
      if (x._ === 'messageMediaPhoto') return '[عکس]';
      if (x._ === 'messageMediaDocument' && x.document) {
        const at = x.document.attributes || [], st = at.find(y => y._ === 'documentAttributeSticker');
        if (st) return `[استیکر ${st.alt || ''}]`;
        if (at.find(y => y._ === 'documentAttributeAnimated')) return '[گیف]';
        const au = at.find(y => y._ === 'documentAttributeAudio'); if (au) return au.voice ? '[ویس]' : '[موزیک]';
        if (at.find(y => y._ === 'documentAttributeVideo')) return '[ویدیو]';
        return '[فایل]';
      }
      return '[رسانه]';
    };
    const msgs = (r.messages || []).filter(m => m._ === 'message').reverse().map(m => ({ o: m.out ? 1 : 0, t: ((m.message || '') + ' ' + kind(m)).trim().slice(0, 240) })).filter(m => m.t);
    return { msgs: msgs.slice(-40) };
  },
  // فوروارد پست‌ها: { from:{k,id,h}, to:{k,id,h}, ids:[...] }
  async fwd(tg, a) {
    await tg.call({ _: 'messages.forwardMessages', fromPeer: peerOf(a.from.k, a.from.id, a.from.h), toPeer: peerOf(a.to.k, a.to.id, a.to.h), id: a.ids.map(Number), randomId: a.ids.map(() => rid()), dropAuthor: !!a.drop });
    return {};
  },
  async resolve(tg, a) {
    const r = await tg.call({ _: 'contacts.resolveUsername', username: String(a.chat).replace(/^@/, '') });
    const ch = (r.chats || [])[0];
    if (ch && ch.accessHash) return { k: ch.broadcast ? 'ch' : 'g', id: String(ch.id), h: String(ch.accessHash), t: ch.title || '' };
    const u = (r.users || []).find(x => x._ === 'user' && x.accessHash !== undefined);
    if (u) return { k: 'u', id: String(u.id), h: String(u.accessHash), t: [u.firstName, u.lastName].filter(Boolean).join(' ') || u.username || '' };
    throw new Error('CHAT_NOT_FOUND');
  },
  // ذخیرهٔ بنر در «پیام‌های ذخیره‌شده» (مثل پایتون _capture_banner): هر نوع پیام را عینی کپی می‌کند. a.self = پیام همین‌جا ذخیره‌شده است.
  async bannerCopy(tg, a) {
    requireTier('promax');
    let ref = Number(a.msg);
    if (!a.self) {
      await tg.call({ _: 'messages.forwardMessages', fromPeer: a.k === 'u' ? { _: 'inputPeerUser', userId: Number(String(a.id)), accessHash: L(String(a.h)) } : peerOf(a.k, a.id, a.h), toPeer: { _: 'inputPeerSelf' }, id: [ref], randomId: [rid()], dropAuthor: true });
      await sleep(500);
      const h = await tg.call({ _: 'messages.getHistory', peer: { _: 'inputPeerSelf' }, offsetId: 0, offsetDate: 0, addOffset: 0, limit: 1, maxId: 0, minId: 0, hash: 0 });
      const top = (h.messages || []).find(x => x._ === 'message'); if (!top) throw new Error('BANNER_NOT_SAVED'); ref = top.id;
    }
    const g = await tg.call({ _: 'messages.getMessages', id: [{ _: 'inputMessageID', id: ref }] });
    const mm = (g.messages || []).find(x => x._ === 'message');
    const kinds = { messageMediaPhoto: '🖼 عکس', messageMediaDocument: '📎 فایل', messageMediaPoll: '📊 نظرسنجی', messageMediaGeo: '📍 مکان', messageMediaContact: '👤 مخاطب' };
    return { id: ref, kind: mm?.media ? (kinds[mm.media._] || '📎 رسانه') : '', text: String(mm?.message || '').replace(/\s+/g, ' ').slice(0, 50) };
  },
  // نظرسنجی گروه‌های تحت نظر (ابرگروه): { chans:[{id,h,pts}] } → [{id,pts,msgs,users}]. pts خالی = فقط وضعیت اولیه.
  async gpoll(tg, a) {
    const out = [];
    for (const c of (a.chans || []).slice(0, 8)) {
      const ch = { _: 'inputChannel', channelId: Number(String(c.id)), accessHash: L(String(c.h)) };
      try {
        if (!c.pts) { const f = await tg.call({ _: 'channels.getFullChannel', channel: ch }); out.push({ id: c.id, pts: f.fullChannel.pts, msgs: [], users: [] }); continue; }
        const d = await tg.call({ _: 'updates.getChannelDifference', channel: ch, filter: { _: 'channelMessagesFilterEmpty' }, pts: Number(c.pts), limit: 100 });
        const users = (d.users || []).filter(u => u._ === 'user' && u.accessHash !== undefined).map(u => ({ id: num(u.id), hash: String(u.accessHash), bot: !!u.bot, name: [u.firstName, u.lastName].filter(Boolean).join(' ') }));
        if (d._ === 'updates.channelDifferenceEmpty') { out.push({ id: c.id, pts: d.pts, msgs: [], users }); continue; }
        const list = d._ === 'updates.channelDifferenceTooLong' ? [] : d.newMessages || [];
        const pts = d._ === 'updates.channelDifferenceTooLong' ? d.dialog.pts : d.pts;
        out.push({ id: c.id, pts, msgs: list.map(simpleMsg).filter(Boolean), users });
      } catch (e) { out.push({ id: c.id, pts: c.pts || 0, err: String(e?.text || e?.message || e).slice(0, 60), msgs: [], users: [] }); }
    }
    return { chans: out };
  },
  // پاسخ/ارسال متن با ریپلای اختیاری: { k:'u'|'c'|'g'|'ch', id, h, text, reply }
  async say(tg, a) {
    const peer = await anyPeer(tg, a);
    const q = { _: 'messages.sendMessage', peer, message: String(a.text).slice(0, 4000), randomId: rid() };
    if (a.reply) q.replyTo = { _: 'inputReplyToMessage', replyToMsgId: Number(a.reply) };
    await tg.call(q); return {};
  },
  // باز کردن پنل در همان چت با حالت inline ربات (مثل پایتون): { k, id, h, bot, query }
  async inline(tg, a) {
    let step = 'peer';
    // حذف پیام «پنل» هم‌زمان با ساخت پنل، در همان اتصال (سرعت)
    const delP = a.delIds?.length ? OPS.del(tg, { k: a.k, id: a.id, h: a.h, ids: a.delIds }).catch(() => {}) : null; // حذف «پنل» هم‌زمان با ساخت پنل
    try {
      const peerP = anyPeer(tg, a);
      step = 'resolve';
      const want = String(a.bot).replace(/^@/, '').toLowerCase();
      let bu = INLINE_BOTS.get(want);
      if (!bu) {
        const rb = await tg.call({ _: 'contacts.resolveUsername', username: want });
        const us = (rb.users || []).filter(x => x._ === 'user' && x.accessHash !== undefined);
        bu = us.find(x => String(x.username || '').toLowerCase() === want) || us.find(x => x.bot);
        if (!bu) throw new Error('BOT_NOT_FOUND');
        if (!bu.bot) throw new Error('NOT_A_BOT');
        INLINE_BOTS.set(want, bu);
      }
      const peer = await peerP;
      step = 'results';
      const res = await tg.call({ _: 'messages.getInlineBotResults', bot: { _: 'inputUser', userId: bu.id, accessHash: bu.accessHash }, peer, query: String(a.query || 'panel'), offset: '' });
      const first = (res.results || [])[0];
      if (!first) throw new Error('INLINE_EMPTY');
      step = 'send';
      await tg.call({ _: 'messages.sendInlineBotResult', peer, randomId: rid(), queryId: res.queryId, id: first.id });
      if (delP) await delP;
      return {};
    } catch (e) {
      const fr = String(e?.stack || '').split('\n').slice(1, 3).map(x => x.trim().replace(/^at /, '').slice(0, 70)).join(' < ');
      throw new Error(`${step}: ${String(e?.message || e).slice(0, 60)} @ ${fr}`);
    }
  },
  // ری‌اکشن روی پیام در هر چت: { k, id, h, msg, emoji }
  async reactIn(tg, a) {
    const peer = await anyPeer(tg, a);
    await tg.call({ _: 'messages.sendReaction', peer, msgId: Number(a.msg), reaction: [{ _: 'reactionEmoji', emoticon: String(a.emoji) }] }); return {};
  },
  // ارسال یک ری‌اکشن معمولی روی لینک پست، با resolve مستقل لینک برای همین اکانت.
  async reactLink(tg, a) {
    const { peer, msgId } = await resolveReactionLink(tg, a.link);
    const reaction = a.custom
      ? { _: 'reactionCustomEmoji', documentId: L(String(a.custom)) }
      : { _: 'reactionEmoji', emoticon: String(a.emoji) };
    await tg.call({ _: 'messages.sendReaction', peer, msgId, reaction: [reaction] });
    return { msgId };
  },
  // حذف پیام‌های خود اکانت (برای دستورها): { k, id, h, ids }
  async del(tg, a) {
    if (a.k === 'u' || a.k === 'c') await tg.call({ _: 'messages.deleteMessages', revoke: true, id: a.ids.map(Number) });
    else await tg.call({ _: 'channels.deleteMessages', channel: { _: 'inputChannel', channelId: Number(String(a.id)), accessHash: L(String(a.h)) }, id: a.ids.map(Number) });
    return {};
  },
  // پاک‌کردن پیام‌های لینک‌دار «پیام‌های ذخیره‌شده» (مثل پایتون delete_saved_links): تا ۱۵۰۰ پیام می‌خواند، دسته‌ای ۱۰۰تایی حذف می‌کند
  async delLinks(tg) {
    const RE = /(?:https?:\/\/|tg:\/\/|t\.me\/|telegram\.me\/|www\.)\S+/i;
    let offsetId = 0, scanned = 0, deleted = 0, flood = 0;
    for (let page = 0; page < 15; page++) {
      const r = await tg.call({ _: 'messages.getHistory', peer: { _: 'inputPeerSelf' }, offsetId, offsetDate: 0, addOffset: 0, limit: 100, maxId: 0, minId: 0, hash: 0 });
      const ms = (r.messages || []).filter(m => m._ === 'message'); if (!ms.length) break;
      scanned += ms.length; offsetId = ms[ms.length - 1].id;
      const hit = ms.filter(m => RE.test(m.message || '') || (m.entities || []).some(e => e._ === 'messageEntityUrl' || e._ === 'messageEntityTextUrl') || (m.media && m.media._ === 'messageMediaWebPage') || (m.replyMarkup?.rows || []).some(r => (r.buttons || []).some(b => b.url))).map(m => m.id);
      if (hit.length) { try { await tg.call({ _: 'messages.deleteMessages', revoke: true, id: hit }); deleted += hit.length; } catch (e) { const f = /FLOOD_WAIT_?(\d+)/.exec(String(e?.text || e?.message)); if (f) { flood = Number(f[1]); break; } throw e; } }
      await sleep(400);
    }
    return { scanned, deleted, flood };
  },
  // آیا کاربر عضو کانال است؟ { chat(username), uid, hash }
  async member(tg, a) {
    const ch = await resolveChannel(tg, a.chat);
    try { await tg.call({ _: 'channels.getParticipant', channel: { _: 'inputChannel', channelId: ch.id, accessHash: ch.accessHash }, participant: { _: 'inputPeerUser', userId: Number(String(a.uid)), accessHash: L(String(a.hash)) } }); return { member: true }; }
    catch (e) { if (/USER_NOT_PARTICIPANT/.test(String(e?.text || e?.message))) return { member: false }; throw e; }
  },
  async memberMe(tg, a) {
    const ch = await resolveChannel(tg, a.chat);
    try { await tg.call({ _: 'channels.getParticipant', channel: { _: 'inputChannel', channelId: ch.id, accessHash: ch.accessHash }, participant: { _: 'inputPeerSelf' } }); return { member: true }; }
    catch (e) { if (/USER_NOT_PARTICIPANT/.test(String(e?.text || e?.message))) return { member: false }; throw e; }
  },
  // تاس: { k, id, h } → مقدار
  async dice(tg, a) {
    const peer = await anyPeer(tg, a);
    const r = await tg.call({ _: 'messages.sendMedia', peer, media: { _: 'inputMediaDice', emoticon: '🎲' }, message: '', randomId: rid() });
    let value = 0, mid = 0;
    for (const u of r.updates || []) { const m = u.message; if (m && m.media && m.media._ === 'messageMediaDice') { value = Number(m.media.value); mid = m.id; } }
    return { value, mid };
  },
  // فرستندهٔ یک پیام (برای دستورهای ریپلای): { k, id, h, msg } → { from, name, bot }
  async who(tg, a) {
    const r = a.k === 'g'
      ? await tg.call({ _: 'channels.getMessages', channel: { _: 'inputChannel', channelId: Number(String(a.id)), accessHash: L(String(a.h)) }, id: [{ _: 'inputMessageID', id: Number(a.msg) }] })
      : await tg.call({ _: 'messages.getMessages', id: [{ _: 'inputMessageID', id: Number(a.msg) }] });
    const m = (r.messages || []).find(x => x._ === 'message'); if (!m || !m.fromId || m.fromId._ !== 'peerUser') return { from: 0 };
    const u = (r.users || []).find(x => num(x.id) === num(m.fromId.userId));
    return { from: num(m.fromId.userId), name: u ? [u.firstName, u.lastName].filter(Boolean).join(' ') : '', bot: !!(u && u.bot), hash: u && u.accessHash !== undefined ? String(u.accessHash) : '0' };
  },
  // آنالیز کامل مطابق self_engine.py: حداکثر ۱۰٬۰۰۰ پیام در بازهٔ ۷ روز، اعضای فعال با آخرین فعالیت جدیدتر در ابتدا.
  async analyze(tg, a) {
    requireTier('pro');
    const max = Math.min(Math.max(1, Number(a.max) || 10000), 10000);
    const days = Math.min(Math.max(1, Number(a.days) || 7), 30);
    const cutoff = Math.floor(Date.now() / 1000) - days * 86400;
    const peer = peerOf(a.k, a.id, a.h);
    const counts = new Map(), users = new Map();
    let seen = 0, offsetId = 0, partial = false;
    const t0 = Date.now();
    while (seen < max && !partial) {
      const limit = Math.min(100, max - seen);
      let r;
      try { r = await tg.call({ _: 'messages.getHistory', peer, offsetId, offsetDate: 0, addOffset: 0, limit, maxId: 0, minId: 0, hash: 0 }); }
      catch (e) {
        const w = floodSecs(e);
        if (w && w <= 8 && Date.now() - t0 < 14000) { await sleep(w * 1000 + 300); continue; }
        if (w && seen > 0) { partial = true; break; } // محدودیت تلگرام: با همان مقدار جمع‌شده نتیجه بده
        throw e;
      }
      if (Date.now() - t0 > 19000) partial = true;
      const ms = (r.messages || []).filter(x => x._ === 'message' || x._ === 'messageService');
      if (!ms.length) break;
      for (const x of r.users || []) if (x._ === 'user') users.set(num(x.id), {
        name: [x.firstName, x.lastName].filter(Boolean).join(' '), username: x.username || '',
        bot: !!x.bot, premium: !!x.premium, hash: x.accessHash === undefined ? '' : String(x.accessHash)
      });
      let olderThanWindow = false;
      for (const msg of ms) {
        if (Number(msg.date || 0) < cutoff) { olderThanWindow = true; break; }
        seen++;
        offsetId = msg.id;
        if (msg._ !== 'message' || !msg.fromId || msg.fromId._ !== 'peerUser') continue;
        const uid = num(msg.fromId.userId);
        const row = counts.get(uid) || { n: 0, last: 0 };
        row.n++;
        if (Number(msg.date || 0) > row.last) row.last = Number(msg.date || 0);
        counts.set(uid, row);
        if (seen >= max) break;
      }
      if (olderThanWindow || ms.length < limit || seen >= max) break;
      await sleep(350); // فاصله بین صفحه‌ها تا تلگرام محدود نکند
    }
    const top = [...counts.entries()]
      .map(([id, c]) => ({ id, n: c.n, last: c.last, ...(users.get(id) || { name: '', username: '', bot: false, premium: false, hash: '' }) }))
      .filter(x => !x.bot)
      .sort((x, y) => y.last - x.last || y.n - x.n);
    return { total: seen, days, top, partial };
  },
  // تشخیص Premium از دادهٔ پروفایل و Gift عمومی از payments.getSavedStarGifts؛ خطا/حریم خصوصی = unknown.
  async scanUsers(tg, a) {
    requireTier('vip');
    const users = Array.isArray(a.users) ? a.users : (a.uids || []).map(uid => ({ uid, hash: '' }));
    const byId = new Map(users.map(x => [String(x.uid ?? x.id), x]));
    const rows = new Map((a.rows || []).map(x => [String(x[0]), x[1] || {}]));
    const premium = users.filter(x => rows.get(String(x.uid ?? x.id))?.premium).map(x => Number(x.uid ?? x.id));
    const gift = [], unknown = [];
    for (const user of users) {
      const uid = String(user.uid ?? user.id ?? '');
      if (!uid || !user.hash || user.hash === '0') { unknown.push(Number(uid) || 0); continue; }
      try {
        const peer = { _: 'inputPeerUser', userId: Number(uid), accessHash: L(String(user.hash)) };
        const r = await tg.call({ _: 'payments.getSavedStarGifts', peer, offset: '', limit: 1 });
        if (num(r.count) > 0 || (r.gifts || []).length > 0) gift.push(Number(uid));
      } catch {
        unknown.push(Number(uid));
      }
      await new Promise(resolve => setTimeout(resolve, 800));
    }
    const ids = users.map(x => Number(x.uid ?? x.id)).filter(Number.isSafeInteger);
    return { premium: ids.filter(id => premium.includes(id)), gift: ids.filter(id => gift.includes(id)),
      checked: users.length, unknown: unknown.length, ts: Date.now() / 1000 };
  },
  // شناسایی گفتگوی ربات کارخانه از توکن همان ربات و کپی پیام انتخاب‌شده به Saved Messages.
  async stash(tg, a) {
    const fromPeer = await resolveSourcePeer(tg, a.chat_id);
    const id = Number(a.message_id);
    if (!Number.isSafeInteger(id) || id < 1) throw new Error('BAD_MESSAGE_ID');
    const copied = await tg.call({ _: 'messages.copyMessages', fromPeer, id: [id], randomId: [rid()], toPeer: { _: 'inputPeerSelf' } });
    let savedId = 0;
    for (const update of copied.updates || []) {
      if (update.message?.id) savedId = Math.max(savedId, Number(update.message.id));
      if (update.id && update._ === 'updateMessageID') savedId = Number(update.id);
    }
    if (!savedId) {
      const history = await tg.call({ _: 'messages.getHistory', peer: { _: 'inputPeerSelf' }, offsetId: 0, offsetDate: 0, addOffset: 0, limit: 1, maxId: 0, minId: 0, hash: 0 });
      savedId = Number(history.messages?.[0]?.id || 0);
    }
    if (!savedId) throw new Error('STASH_COPY_FAILED');
    return { chat_id: Number(ctx.ownerId), message_id: savedId };
  },
  // ارسال/فوروارد تدریجی به کاربران انتخاب‌شده؛ access_hash از همان تاریخچهٔ گروه دریافت می‌شود.
  async broadcast(tg, a) {
    requireTier(a.scan ? 'vip' : 'promax');
    const ctx = current();
    const users = Array.isArray(a.users) ? a.users : [];
    if (!users.length) throw new Error('NO_RECIPIENTS');
    const selfPeer = { _: 'inputPeerSelf' };
    let fromPeer = selfPeer;
    if (a.src) fromPeer = await anyPeer(tg, a.src); // پیام همان چتی که پنل در آن باز شده
    else if (a.mode === 'fwd') {
      fromPeer = await resolveSourcePeer(tg, a.ref?.chat_id);
    }
    const srcId = Number(a.ref?.message_id);
    if (!Number.isSafeInteger(srcId) || srcId < 1) throw new Error('BAD_SOURCE_MESSAGE');
    let ok = 0, bad = 0, flood = 0;
    if (a.turbo) { // «۱۰۰۰»: بدون هیچ مکثی، دسته‌های همزمان؛ فقط FLOOD_WAIT تلگرام می‌تواند متوقفش کند
      const send1 = async user => {
        const toPeer = { _: 'inputPeerUser', userId: Number(String(user.uid)), accessHash: L(String(user.hash)) };
        await tg.call({ _: a.mode === 'fwd' ? 'messages.forwardMessages' : 'messages.copyMessages', fromPeer, toPeer, id: [srcId], randomId: [rid()] });
      };
      for (let i = 0; i < users.length && !flood; i += 100) {
        const rs = await Promise.allSettled(users.slice(i, i + 100).map(send1));
        for (const r of rs) { if (r.status === 'fulfilled') ok++; else { bad++; const w = floodSecs(r.reason); if (w) flood = w; } }
      }
      if (a.report !== false) try { await tg.call({ _: 'messages.sendMessage', peer: selfPeer, message: `⚡ ${a.mode === 'fwd' ? '🔁 فوروارد' : '📨 ارسال'} ۱۰۰۰ تمام شد.\n✅ موفق: ${ok} | ❌ ناموفق: ${bad}${flood ? `\n⏱ تلگرام ${flood} ثانیه محدودیت داد` : ''}`, randomId: rid() }); } catch { /* نادیده */ }
      return { ok, bad, total: users.length, flood };
    }
    for (const user of users) {
      try {
        const toPeer = { _: 'inputPeerUser', userId: Number(String(user.uid)), accessHash: L(String(user.hash)) };
        if (a.mode === 'fwd') {
          await tg.call({ _: 'messages.forwardMessages', fromPeer, toPeer, id: [srcId], randomId: [rid()] });
        } else {
          await tg.call({ _: 'messages.copyMessages', fromPeer, toPeer, id: [srcId], randomId: [rid()] });
        }
        ok++;
      } catch (e) { bad++; const w = floodSecs(e); if (w) { flood = w; break; } }
      if (user !== users[users.length - 1]) await new Promise(resolve => setTimeout(resolve, 1000 + Math.floor(Math.random() * 4001)));
    }
    if (a.report !== false) try {
      await tg.call({ _: 'messages.sendMessage', peer: selfPeer,
        message: `${a.mode === 'fwd' ? '🔁 فوروارد' : '📨 ارسال'} همگانی تمام شد.\\n✅ موفق: ${ok} | ❌ ناموفق: ${bad}`,
        randomId: rid() });
    } catch { /* گزارش نباید نتیجهٔ ارسال را تغییر دهد */ }
    return { ok, bad, total: users.length, flood };
  },
  // گفتگوهای خصوصی موجود (طرف‌حساب‌های واقعی، نه اعضای گروه): { k:'u', id, h, t }
  async pvs(tg) {
    const r = await tg.call({ _: 'messages.getDialogs', offsetDate: 0, offsetId: 0, offsetPeer: { _: 'inputPeerEmpty' }, limit: 100, hash: 0 });
    const out = [], pv = new Set((r.dialogs || []).filter(d => d.peer && d.peer._ === 'peerUser').map(d => num(d.peer.userId)));
    for (const u of r.users || []) if (u._ === 'user' && pv.has(num(u.id)) && !u.bot && !u.self && !u.deleted && !u.support && u.accessHash !== undefined) out.push({ k: 'u', id: String(u.id), h: String(u.accessHash), t: [u.firstName, u.lastName].filter(Boolean).join(' ') });
    return { chats: out.slice(0, 100) };
  },
  // فهرست مجموعه‌های گیفتِ دارای آگهی ریسیل (برای انتخاب در سفارش)
  async giftCatalog(tg) {
    requireTier('vip');
    const all = await tg.call({ _: 'payments.getStarGifts', hash: 0 });
    const out = []; for (const g of all.gifts || []) if (num(g.availabilityResale) > 0 && g.title) out.push({ id: String(g.id), t: String(g.title), min: num(g.resellMinStars) });
    return { items: out };
  },
  // شکار: تا a.secs ثانیه بازار ریسیل را می‌چرخد و هر گیفتِ هم‌بازه را همان لحظه می‌خرد.
  // a.orders = [{ id, ids:[giftId]|null, min, max, left }]، a.budget = ⭐ باقی‌مانده (۰ = نامحدود)، a.gapMs = مکث بین دو اسکن
  async giftHunt(tg, a) {
    requireTier('vip');
    const t0 = Date.now(), end = t0 + Math.max(3, Number(a.secs) || 20) * 1000, gap = Math.max(30, Number(a.gapMs) || 120);
    const orders = (a.orders || []).map(o => ({ ...o, left: Number(o.left) || 0 })); let budget = Number(a.budget) || 0;
    const out = { bought: [], failed: [], scanned: 0, flood: 0, err: '', cheapest: null, nobalance: false, balance: null, types: 0 };
    const all = await tg.call({ _: 'payments.getStarGifts', hash: 0 });
    const want = new Set(orders.some(o => !o.ids) ? [] : orders.flatMap(o => o.ids));
    const lowMax = Math.max(...orders.map(o => o.max), 0);
    const types = (all.gifts || []).filter(g => num(g.availabilityResale) > 0 && num(g.resellMinStars) <= lowMax && (!want.size || want.has(String(g.id))));
    out.types = types.length; if (!types.length) return out;
    const tried = new Set(); let i = Number(a.cursor) || 0;
    while (Date.now() < end && orders.some(o => o.left > 0)) {
      const g = types[i++ % types.length];
      try {
        const r = await tg.call({ _: 'payments.getResaleStarGifts', sortByPrice: true, giftId: g.id, offset: '', limit: 10 });
        out.scanned++;
        for (const u of r.gifts || []) {
          const stars = num((u.resellAmount || []).find(x => x._ === 'starsAmount')?.amount); if (!u.slug || stars <= 0) continue;
          if (!out.cheapest || stars < out.cheapest.stars) out.cheapest = { stars, title: u.title || '' };
          const o = orders.find(x => x.left > 0 && stars >= x.min && stars <= x.max && (!x.ids || x.ids.includes(String(g.id))));
          if (!o || tried.has(u.slug) || (budget && stars > budget)) continue;
          tried.add(u.slug);
          try {
            const invoice = { _: 'inputInvoiceStarGiftResale', slug: String(u.slug), toId: { _: 'inputPeerSelf' } };
            const form = await tg.call({ _: 'payments.getPaymentForm', invoice });
            const price = (form.invoice?.prices || []).reduce((t, p) => t + num(p.amount), 0);
            if (!price || price > o.max || price < o.min) { out.failed.push({ slug: u.slug, title: u.title || '', num: u.num || 0, price, order: o.id, why: 'PRICE_CHANGED' }); continue; }
            await tg.call({ _: 'payments.sendStarsForm', formId: form.formId, invoice });
            o.left--; if (budget) budget = Math.max(0, budget - price);
            out.bought.push({ slug: u.slug, title: u.title || '', num: u.num || 0, price, order: o.id });
          } catch (e) {
            const fw = floodSecs(e), msg = String(e?.text || e?.message || e);
            if (fw) { out.flood = fw; return out; }
            if (/BALANCE_TOO_LOW|STARS_|NOT_ENOUGH/.test(msg)) { out.nobalance = true; return out; }
            out.failed.push({ slug: u.slug, title: u.title || '', num: u.num || 0, price: stars, order: o.id, why: msg.slice(0, 60) });
          }
        }
      } catch (e) { const fw = floodSecs(e); if (fw) { out.flood = fw; break; } out.err = String(e?.text || e?.message || e).slice(0, 80); await sleep(500); }
      await sleep(gap);
    }
    out.cursor = i;
    try { const st = await tg.call({ _: 'payments.getStarsStatus', peer: { _: 'inputPeerSelf' } }); out.balance = num(st.balance?.amount); } catch { /* نادیده */ }
    return out;
  },
  // خرید گیفت ریسیل با Stars اکانت: { slug, max } — قیمت فرم دوباره با سقف مقایسه می‌شود
  async giftBuy(tg, a) {
    const invoice = { _: 'inputInvoiceStarGiftResale', slug: String(a.slug), toId: { _: 'inputPeerSelf' } };
    const form = await tg.call({ _: 'payments.getPaymentForm', invoice });
    const price = (form.invoice?.prices || []).reduce((t, p) => t + num(p.amount), 0);
    if (!price || price > Number(a.max)) return { bought: false, price };
    await tg.call({ _: 'payments.sendStarsForm', formId: form.formId, invoice });
    return { bought: true, price };
  },
  // گیفت/NFT/لول تلگرامی یک کاربر (فقط اطلاعات عمومی پروفایل؛ گیفت‌های مخفی دیده نمی‌شوند). کاربر باید یوزرنیم داشته باشد.
  async userTraits(tg, a) {
    const un = String(a.username || '').replace(/^@/, '');
    if (!un) throw new Error('NO_USERNAME');
    const r = await tg.call({ _: 'contacts.resolveUsername', username: un });
    const u = (r.users || []).find(x => x._ === 'user' && x.accessHash !== undefined);
    if (!u || (a.uid && num(u.id) !== Number(a.uid))) throw new Error('USER_NOT_FOUND');
    const peer = { _: 'inputPeerUser', userId: u.id, accessHash: u.accessHash }, out = { nft: null, gift: null, level: null };
    try {
      const f = await tg.call({ _: 'users.getFullUser', id: { _: 'inputUser', userId: u.id, accessHash: u.accessHash } });
      const fu = f.fullUser || {};
      if (fu.starsRating && fu.starsRating.level !== undefined) out.level = num(fu.starsRating.level);
      if (fu.stargiftsCount !== undefined && fu.stargiftsCount !== null) out.gift = num(fu.stargiftsCount);
    } catch { /* نادیده */ }
    try {
      let nft = 0, total = 0, offset = '';
      for (let i = 0; i < 5; i++) {
        const g = await tg.call({ _: 'payments.getSavedStarGifts', peer, offset, limit: 100 });
        total = Math.max(total, num(g.count));
        for (const x of g.gifts || []) if (x.gift && x.gift._ === 'starGiftUnique') nft++;
        offset = g.nextOffset || ''; if (!offset) break;
      }
      out.nft = nft; out.gift = Math.max(total, out.gift || 0);
    } catch { /* نادیده */ }
    if (out.nft === null && out.gift === null && out.level === null) throw new Error('TRAITS_UNAVAILABLE');
    return out;
  },
  // نمونهٔ پیام‌های خودِ صاحب اکانت (فقط خروجی‌ها) برای یادگیری لحن؛ متن خام فقط برای خلاصه‌سازی استفاده و ذخیره نمی‌شود
  async myStyle(tg) {
    const r = await tg.call({ _: 'messages.getDialogs', offsetDate: 0, offsetId: 0, offsetPeer: { _: 'inputPeerEmpty' }, limit: 40, hash: 0 });
    const users = new Map((r.users || []).filter(u => u._ === 'user' && !u.bot && !u.self && u.accessHash !== undefined).map(u => [num(u.id), u]));
    const peers = (r.dialogs || []).filter(d => d.peer && d.peer._ === 'peerUser' && users.has(num(d.peer.userId))).slice(0, 10);
    const texts = [];
    for (const d of peers) {
      const u = users.get(num(d.peer.userId));
      const h = await tg.call({ _: 'messages.getHistory', peer: { _: 'inputPeerUser', userId: u.id, accessHash: u.accessHash }, offsetId: 0, offsetDate: 0, addOffset: 0, limit: 40, maxId: 0, minId: 0, hash: 0 });
      for (const m of h.messages || []) if (m._ === 'message' && m.out && m.message && m.message.length >= 2 && m.message.length <= 300 && !/https?:\/\//.test(m.message)) texts.push(m.message);
      if (texts.length >= 120) break;
    }
    return { texts: texts.slice(0, 120) };
  },
  async logout(tg) { await tg.call({ _: 'auth.logOut' }); return {}; },
  // ───── اکانت نگهدارندهٔ گیفت (فقط giftvault.js) ─────
  async vaultList(tg) {
    const items = []; let offset = '';
    for (let i = 0; i < 30; i++) {
      const r = await tg.call({ _: 'payments.getSavedStarGifts', peer: { _: 'inputPeerSelf' }, offset, limit: 100 });
      for (const x of r.gifts || []) { const it = vaultItem(x); if (it) items.push(it); }
      offset = r.nextOffset || ''; if (!offset) return { items, complete: true };
    }
    return { items, complete: false };
  },
  // فقط خواندن بازار گیفت: چند نوع (از cursor) که کف قیمتشان زیر سقف است و ارزان‌ترین آگهی‌هایشان
  async giftScan(tg, a) {
    const max = Number(a.max) || 0;
    const all = await tg.call({ _: 'payments.getStarGifts', hash: 0 });
    const types = (all.gifts || []).filter(g => num(g.availabilityResale) > 0 && num(g.resellMinStars) <= max);
    const start = (Number(a.cursor) || 0) % (types.length || 1), items = [];
    for (let i = 0; i < Math.min(3, types.length); i++) {
      const g = types[(start + i) % types.length];
      const r = await tg.call({ _: 'payments.getResaleStarGifts', sortByPrice: true, giftId: g.id, offset: '', limit: 10 });
      for (const u of r.gifts || []) {
        const stars = num((u.resellAmount || []).find(x => x._ === 'starsAmount')?.amount);
        if (u.slug && stars > 0 && stars <= max) items.push({ slug: u.slug, title: u.title || '', num: u.num || 0, stars });
      }
    }
    return { types: types.length, cursor: start + 3, items };
  }
};

async function fake(url, op, args) {
  const r = await (await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ op, args }) })).json();
  if (!r.ok) throw new AccountError(r.error);
  return { result: r.result || {}, session: r.session };
}

/** args.session همیشه رمزنگاری‌شده است؛ خروجی هم نشست تازهٔ رمزنگاری‌شده دارد. */
export async function accountOp(env, key, op, args = {}) {
  if (!Object.hasOwn(OPS, op)) throw new AccountError('UNKNOWN_OP');
  const raw = args.session ? await open(key, args.session) : '';
  if (op === 'broadcast') {
    const ctx = current();
    if (typeof ctx.waitUntil === 'function') {
      const accountKey = String(ctx.ownerId || 'unknown');
      if (activeBroadcasts.has(accountKey)) throw new AccountError('BROADCAST_BUSY');
      activeBroadcasts.add(accountKey);
      const task = (async () => {
        try {
          const result = await withClient({ ...args, session: raw, timeoutMs: 600000 }, async tg => {
            const value = await OPS.broadcast(tg, args);
            let session; try { session = await tg.exportSession(); } catch { /* نادیده */ }
            return { result: value, session };
          });
          if (result.session) {
            const sealed = await seal(key, result.session);
            try { ctx.sql.exec("UPDATE account SET session=? WHERE id=1", JSON.stringify(sealed)); } catch { /* account table may have been reset */ }
          }
        } catch (e) {
          try {
            await fetch(`${ctx.apiBase}/bot${ctx.token}/sendMessage`, {
              method: 'POST', headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ chat_id: ctx.ownerId, text: `ارسال همگانی متوقف شد: ${String(e?.code || e?.message || e).slice(0, 120)}` })
            });
          } catch { /* نادیده */ }
        } finally { activeBroadcasts.delete(accountKey); }
      })();
      ctx.waitUntil(task);
      return { queued: true, session: args.session || '' };
    }
  }
  let out;
  if (env.MT_FAKE_URL) out = await fake(env.MT_FAKE_URL, op, { ...args, session: raw });
  else {
    try {
      out = await withClient({ ...args, session: raw, timeoutMs: op === 'broadcast' ? 600000 : op === 'giftHunt' ? 55000 : 25000 }, async tg => {
        const result = await OPS[op](tg, args);
        let session; try { session = await tg.exportSession(); } catch { /* هنوز کلید ندارد */ }
        return { result, session };
      });
    } catch (e) {
      const fw = floodSecs(e);
      throw new AccountError(fw ? `FLOOD_WAIT_${fw}` : String(e?.text || e?.code || e?.message || e).slice(0, 300));
    }
  }
  return { ...out.result, session: out.session ? await seal(key, out.session) : args.session || '' };
}
