import { db, eq } from 'sdk/db';
import { accessGrants, bannedUsers, factorySettings } from '../schema.js';

// Owner ID is transcribed from v32's FACTORY_OWNER_ID / BUILTIN_OWNER_ID.
export const FACTORY_OWNER_ID = '7535343420';
export const isOwner = id => String(id) === FACTORY_OWNER_ID;

export async function isBanned(id) {
  const [row] = await db.select().from(bannedUsers).where(eq(bannedUsers.telegramId, String(id))).limit(1).all();
  return Boolean(row);
}
export async function isExempt(id) {
  if (isOwner(id)) return true;
  const [row] = await db.select().from(accessGrants).where(eq(accessGrants.telegramId, String(id))).limit(1).all();
  return Boolean(row);
}
export async function isAllowed(id) {
  if (isOwner(id)) return true;
  if (await isBanned(id)) return false;
  const [setting] = await db.select().from(factorySettings).where(eq(factorySettings.key, 'public_mode')).limit(1).all();
  const publicMode = setting?.value ?? '1'; // v32 default is public.
  return publicMode === '1' || isExempt(id);
}
