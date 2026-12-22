// نسخهٔ Serverless: ورود اکانت (MTProto) وجود ندارد؛ همهٔ قابلیت‌های وابسته به آن خاموش و پنهان می‌مانند.
globalThis.__saghiNoAccount = true;
export const accountRow = async () => null;
export const loggedIn = async () => false;
export const hasCreds = async () => false;
export const useAccount = async () => ({ ok: false, error: 'NO_ACCOUNT' });
export const extraAccounts = async () => [];
export const useExtra = useAccount;
export const accountView = async () => ['این بخش در این نسخه وجود ندارد.', { inline_keyboard: [] }];
export const accountCallback = async () => false;
export const accountMessage = async () => false;
export const accountPurge = async () => {};
