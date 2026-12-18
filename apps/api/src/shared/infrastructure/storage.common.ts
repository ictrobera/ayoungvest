import type { BucketKind } from '../application/ports.js';

// What every Storage adapter shares (PM0.2-S09; PP1.14-Y1, D-646): key and TTL checks, cache
// headers, and the not-configured error.

// `<prefix>/<name>` (plan §2.4): no spaces, no `..` segments, no leading slash.
const KEY = /^[a-z0-9-]+\/[A-Za-z0-9._-]+$/;
const MAX_TTL_SECONDS = 3_600;

export function assertValidKey(key: string): void {
  if (!KEY.test(key) || key.split('/').some((part) => part === '.' || part === '..')) {
    throw new RangeError(
      `Invalid storage key: expected "<prefix>/<name>", got ${JSON.stringify(key)}`,
    );
  }
}

export function assertValidTtl(ttlSeconds: number): void {
  if (!Number.isInteger(ttlSeconds) || ttlSeconds < 1 || ttlSeconds > MAX_TTL_SECONDS) {
    throw new RangeError(`Signed URL TTL must be 1–${MAX_TTL_SECONDS} seconds, got ${ttlSeconds}`);
  }
}

export const encodeKey = (key: string) => key.split('/').map(encodeURIComponent).join('/');

/**
 * Public objects are cached for a year and never revalidated (PP1.14-S05a, PERF-04, D-598): every
 * upload gets a new key, so nothing is ever replaced under the same name. Private objects are read
 * only through short signed links and get no shared caching.
 */
export function cacheControlFor(bucket: BucketKind): string | undefined {
  return bucket === 'public' ? 'public, max-age=31536000, immutable' : undefined;
}

/** Storage still has placeholder settings (no R2 account yet, or a preview): fail loudly (D-189). */
export class StorageNotConfiguredError extends Error {
  override readonly name = 'StorageNotConfiguredError';
  constructor() {
    super('storage not configured');
  }
}
