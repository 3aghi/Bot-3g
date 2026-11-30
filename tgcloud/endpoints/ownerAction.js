import { db, EndpointError } from 'sdk';
import { eq } from 'sdk/db';
import { accessGrants, bannedUsers, factorySettings, auditLog } from '../schema.js';
import { FACTORY_OWNER_ID } from '../lib/access.js';
import { nowSeconds, safeText } from '../lib/security.js';

const validId = value => /^\d{5,20}$/.test(String(value ?? ''));
export default async function(input, ctx) {
  const actor = String(ctx?.initData?.user?.id ?? '');
  if (actor !== FACTORY_OWNER_ID) throw new EndpointError('فقط مالک اصلی اجازهٔ این عملیات را دارد.');
  const action = String(input?.action ?? '');
  const target = String(input?.userId ?? '').trim();
  const now = nowSeconds();
  if (action === 'public_on' || action === 'public_off') {
    const value = action === 'public_on' ? '1' : '0';
    await db.insert(factorySettings).values({ key: 'public_mode', value, updatedAt: now })
      .onConflictDoUpdate({ target: factorySettings.key, set: { value, updatedAt: now } }).run();
    await db.insert(auditLog).values({ actorTelegramId: actor, action: 'factory.public_mode', target: value, detailJson: '{}', createdAt: now }).run();
    return { ok: true, publicMode: value === '1' };
  }
  if (!validId(target) || target === FACTORY_OWNER_ID) throw new EndpointError('آیدی عددی کاربر نامعتبر است یا متعلق به مالک است.');
  if (action === 'grant') {
    await db.insert(accessGrants).values({ telegramId: target, grantedBy: actor, createdAt: now })
      .onConflictDoUpdate({ target: accessGrants.telegramId, set: { grantedBy: actor, createdAt: now } }).run();
  } else if (action === 'revoke') {
    await db.delete(accessGrants).where(eq(accessGrants.telegramId, target)).run();
  } else if (action === 'ban') {
    await db.insert(bannedUsers).values({ telegramId: target, reason: safeText(input?.reason, 180), bannedBy: actor, createdAt: now })
      .onConflictDoUpdate({ target: bannedUsers.telegramId, set: { reason: safeText(input?.reason, 180), bannedBy: actor, createdAt: now } }).run();
  } else if (action === 'unban') {
    await db.delete(bannedUsers).where(eq(bannedUsers.telegramId, target)).run();
  } else {
    throw new EndpointError('عملیات مالک ناشناخته است.');
  }
  await db.insert(auditLog).values({ actorTelegramId: actor, action: `owner.${action}`, target, detailJson: JSON.stringify({ reason: safeText(input?.reason, 180) }), createdAt: now }).run();
  return { ok: true, action, userId: target };
}
