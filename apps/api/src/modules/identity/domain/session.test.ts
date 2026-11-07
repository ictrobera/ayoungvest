import { describe, expect, it } from 'vitest';

import { endsSessions, isSessionStale, sessionExpiresAt, SESSION_TTL_MS } from './session.js';

const t0 = new Date('2026-01-01T00:00:00.000Z');
const HOUR = 60 * 60 * 1000;

describe('session lifetime (PP1.1-S03, SEC-03)', () => {
  it('expires 30 days after the last use', () => {
    expect(sessionExpiresAt(t0).getTime() - t0.getTime()).toBe(SESSION_TTL_MS);
    expect(SESSION_TTL_MS).toBe(30 * 24 * HOUR);
  });

  it('is stale only once the last use is more than a day old', () => {
    expect(isSessionStale(t0, new Date(t0.getTime() + HOUR))).toBe(false);
    expect(isSessionStale(t0, new Date(t0.getTime() + 24 * HOUR))).toBe(false);
    expect(isSessionStale(t0, new Date(t0.getTime() + 24 * HOUR + 1))).toBe(true);
  });

  it('banned, deleted and pending-deletion accounts lose their sessions; suspended ones keep them', () => {
    expect(['banned', 'deleted', 'pending_deletion'].every(endsSessions)).toBe(true);
    expect(endsSessions('active')).toBe(false);
    expect(endsSessions('suspended')).toBe(false);
  });
});
