import { Redis } from 'ioredis';

import type { Config } from '../../config/env.js';

import { connectionLog } from './connection-log.js';
import type { Logger } from './logger.js';

// Redis connections (PM0.2-S06). Connections are lazy: nothing connects until the first command,
// so the API starts without Redis (Render previews use a placeholder URL until M0.2-S12).
/**
 * Reconnect delay: doubles from 0.5 s up to a 30 s cap, so a missing Redis (e.g. Render's
 * placeholder URL until M0.2-S12) doesn't cause constant reconnect attempts.
 */
export const redisRetryDelay = (times: number): number =>
  Math.min(500 * 2 ** Math.max(times - 1, 0), 30_000);

export function createRedis(
  config: Pick<Config, 'REDIS_URL'>,
  logger: Logger,
  options: { forWorker: boolean },
): Redis {
  const redis = new Redis(config.REDIS_URL, {
    lazyConnect: true,
    // BullMQ workers block on Redis and require commands to wait for a reconnect indefinitely.
    ...(options.forWorker ? { maxRetriesPerRequest: null } : {}),
    retryStrategy: redisRetryDelay,
  });
  // ioredis emits an error on every failed reconnect; log them throttled (PM0.2-S07).
  const log = connectionLog(logger, 'redis');
  redis.on('error', (err: Error) => log.failed(err));
  redis.on('ready', () => log.recovered());
  return redis;
}

/**
 * Closes a connection. Only a ready connection is closed politely (QUIT); one that never connected
 * or is still (re)connecting is dropped at once, because QUIT would wait for Redis to come back.
 */
export async function closeRedis(redis: Redis): Promise<void> {
  if (redis.status !== 'ready') {
    redis.disconnect();
    return;
  }
  await redis.quit();
}
