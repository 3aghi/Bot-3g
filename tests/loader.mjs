import { pathToFileURL } from 'node:url';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
export async function resolve(spec, ctx, next) {
  if (spec === 'sdk') return { url: pathToFileURL(join(here, 'mock-sdk.mjs')).href, shortCircuit: true };
  if (spec === 'sdk/db') return { url: pathToFileURL(join(here, 'mock-sdk-db.mjs')).href, shortCircuit: true };
  return next(spec, ctx);
}
