import { onPreCheckout } from '../lib/store_main.js';
export default async function (u) { await onPreCheckout(u); }
