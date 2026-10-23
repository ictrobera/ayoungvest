import type { Redis } from 'ioredis';

import type { DependencyProbe } from '../application/ports.js';

// Redis reachability (PM0.2-S07).
export const redisProbe = (redis: Redis): DependencyProbe => ({
  name: 'redis',
  check: async () => {
    await redis.ping();
  },
});
