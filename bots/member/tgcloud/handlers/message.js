import { onMessage } from '../lib/mg_main.js';
export default async function (message) { await onMessage(message); }
