import { db, EndpointError } from 'sdk';
import { eq } from 'sdk/db';
import { childBots, factoryJobs, factoryUsers, factorySettings, accessGrants, bannedUsers } from '../schema.js';
import { FACTORY_OWNER_ID } from '../lib/access.js';

export default async function(_input, ctx) {
  const uid = String(ctx?.initData?.user?.id ?? '');
  if (uid !== FACTORY_OWNER_ID) throw new EndpointError('این بخش فقط برای مالک اصلی کارخانه است.');
  const [bots, jobs, users, publicSetting, grants, bans] = await Promise.all([
    db.select().from(childBots).limit(1000).all(),
    db.select().from(factoryJobs).limit(1000).all(),
    db.select().from(factoryUsers).limit(1000).all(),
    db.select().from(factorySettings).where(eq(factorySettings.key, 'public_mode')).limit(1).all(),
    db.select().from(accessGrants).limit(1000).all(),
    db.select().from(bannedUsers).limit(1000).all()
  ]);
  return {
    ownerId: FACTORY_OWNER_ID,
    role: 'owner',
    publicMode: (publicSetting[0]?.value ?? '1') === '1',
    counts: { users: users.length, bots: bots.length, jobs: jobs.length, grants: grants.length, banned: bans.length },
    jobs: jobs.slice(-30).reverse().map(x => ({ id: x.id, ownerId: x.ownerTelegramId, kind: x.kind, state: x.state, createdAt: x.createdAt }))
  };
}
