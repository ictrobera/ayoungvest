import type { Redis } from 'ioredis';

import type { Cache } from '../application/ports.js';

// The Cache port on Redis (PP1.3-S07). Keys are prefixed `cache:`; a Redis error is logged by the
// connection itself and treated as a miss, so a Redis outage never breaks a page.
export class RedisCache implements Cache {
  constructor(private readonly redis: Redis) {}

  async get<T>(key: string): Promise<T | null> {
    try {
      const raw = await this.redis.get(`cache:${key}`);
      return raw === null ? null : (JSON.parse(raw) as T);
    } catch {
      return null;
    }
  }

  async set(key: string, value: unknown, ttlSec: number): Promise<void> {
    try {
      await this.redis.set(`cache:${key}`, JSON.stringify(value), 'EX', ttlSec);
    } catch {
      // fail open
    }
  }

  async del(key: string): Promise<void> {
    try {
      await this.redis.del(`cache:${key}`);
    } catch {
      // fail open
    }
  }
}
