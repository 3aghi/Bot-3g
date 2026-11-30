export function safeText(value, max=80) {
  return String(value ?? '').replace(/[<>\u0000-\u001f]/g,' ').replace(/\s+/g,' ').trim().slice(0,max);
}
export function isTelegramId(value) { return /^\d{1,20}$/.test(String(value ?? '')); }
export function nowSeconds() { return Math.floor(Date.now()/1000); }
export function jsonResponse(data) { return data; }
