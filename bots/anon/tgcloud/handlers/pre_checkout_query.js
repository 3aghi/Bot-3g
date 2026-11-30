import { onPreCheckout } from '../lib/main.js';
export default async function (query) { await onPreCheckout(query); }
