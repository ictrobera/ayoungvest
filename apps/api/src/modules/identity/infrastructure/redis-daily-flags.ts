import type { Redis } from 'ioredis';

import { withTimeout } from '../../../shared/infrastructure/rate-limiter.redis.js';
import type { DailyFlags } from '../application/ports.js';

// Once-a-day flags in Redis (PP1.1-S09): SET key 1 NX EX ttl. Any Redis error or timeout answers
// null, so the caller falls back to its idempotent database write; nothing is reported, because
// the rate limiter and the attempt counter already report a Redis outage.
export class RedisDailyFlags implements DailyFlags {
  constructor(private readonly redis: Redis) {}

  async setOnce(key: string, ttlSec: number): Promise<boolean | null> {
    try {
      const result = await withTimeout(this.redis.set(key, '1', 'EX', ttlSec, 'NX'));
      return result === 'OK';
    } catch {
      return null;
    }
  }
}
