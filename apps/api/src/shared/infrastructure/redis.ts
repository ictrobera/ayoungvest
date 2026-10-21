import { Redis } from 'ioredis';

import type { Config } from '../../config/env.js';

import type { Logger } from './logger.js';

// Redis connections (PM0.2-S06). Connections are lazy: nothing connects until the first command,
// so the API starts without Redis (Render previews use a placeholder URL until M0.2-S12).
export function createRedis(
  config: Pick<Config, 'REDIS_URL'>,
  logger: Logger,
  options: { forWorker: boolean },
): Redis {
  const redis = new Redis(config.REDIS_URL, {
    lazyConnect: true,
    // BullMQ workers block on Redis and require commands to wait for a reconnect indefinitely.
    ...(options.forWorker ? { maxRetriesPerRequest: null } : {}),
    // Reconnect with backoff (max 5 s) instead of crashing when Redis is unavailable.
    retryStrategy: (times) => Math.min(times * 200, 5_000),
  });
  redis.on('error', (err: Error) => logger.warn({ err }, 'redis connection error'));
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
