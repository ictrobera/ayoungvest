import type { Redis } from 'ioredis';

/** Deletes every rate-limit counter (`rl:*`, `rlc:*`) so one test file's requests don't carry over. */
export async function clearRateLimitKeys(redis: Redis): Promise<void> {
  for (const pattern of ['rl:*', 'rlc:*']) {
    const keys = await redis.keys(pattern);
    if (keys.length > 0) await redis.del(...keys);
  }
}
