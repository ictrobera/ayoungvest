import { describe, expect, it } from 'vitest';

import { sessionResponseSchema } from './auth.js';

describe('auth schemas (PP1.1-S03)', () => {
  const user = {
    id: 'u1',
    email: 'a@example.com',
    displayName: null,
    emailVerified: true,
    roles: ['member'],
    status: 'active',
    locale: 'en',
    calendar: 'gregorian',
  };

  it('a session response has a user and a CSRF token, or neither', () => {
    expect(sessionResponseSchema.safeParse({ user, csrfToken: 'x' }).success).toBe(true);
    expect(sessionResponseSchema.safeParse({ user: null, csrfToken: null }).success).toBe(true);
  });

  it('rejects unknown roles and statuses', () => {
    const bad = (patch: object) =>
      sessionResponseSchema.safeParse({ user: { ...user, ...patch }, csrfToken: 'x' }).success;
    expect(bad({ roles: ['owner'] })).toBe(false);
    expect(bad({ status: 'anonymous' })).toBe(false);
  });
});
