// با /run اجرا می‌شود: نصب، روشن/خاموش کردن از کارخانه و گرفتن آمار.
import { api } from 'sdk';
import { get } from '../lib/kit.js';
import { setFlag, syncMenu, flags, lastError } from '../lib/app_flags.js';

const users = async () => { try { return Number((await get('__USERS_SQL__'))?.c || 0); } catch { return null; } };

export default async function (input) {
  if (input?.stats) return { users: await users(), flags: await flags(), lastError: await lastError() };
  if (input?.url) await setFlag('url', input.url);
  if (input?.factory !== undefined) await setFlag('factory', input.factory ? 1 : 0);
  if (input?.bot !== undefined) await setFlag('bot', input.bot ? 1 : 0);
  const me = await api.getMe();
  if (input?.install) await api.setMyCommands({ commands: [{ command: 'start', description: 'شروع' }, { command: 'app', description: 'مینی‌اپ (مالک)' }] });
  await syncMenu();
  return { id: me.id, username: me.username || '', name: me.first_name || '', users: await users(), flags: await flags() };
}
