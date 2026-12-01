import { createHmac } from 'node:crypto';

// The stable pseudonymous ID of a deleted person (PP1.12-S01, A-3, D-517): the same for every
// record kept about them, so those records stay linkable without identifying the person. Keyed with
// PSEUDONYM_SECRET; never reversible without it.

const PREFIX = 'anon_';

export function pseudonymFor(userId: string, secret: string): string {
  const digest = createHmac('sha256', secret).update(`user:${userId}`).digest('hex');
  return `${PREFIX}${digest.slice(0, 32)}`;
}

export const isPseudonym = (id: string): boolean => id.startsWith(PREFIX);
