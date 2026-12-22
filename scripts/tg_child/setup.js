// یک بار توسط نصب‌کننده (و هنگام روشن/خاموش کردن از کارخانه) با /run اجرا می‌شود.
import { api } from 'sdk';
import { setFlag, syncMenu, flags } from './app_flags.js';

export default async function (input) {
  if (input?.url) await setFlag('url', input.url);
  if (input?.factory !== undefined) await setFlag('factory', input.factory ? 1 : 0);
  const me = await api.getMe();
  if (input?.install) await api.setMyCommands({ commands: [{ command: 'start', description: 'شروع' }, { command: 'app', description: 'مینی‌اپ (مالک)' }] });
  await syncMenu();
  return { id: me.id, username: me.username || '', name: me.first_name || '', flags: await flags() };
}
