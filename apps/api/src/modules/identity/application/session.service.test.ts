import { describe, expect, it } from 'vitest';

import { hashToken } from '../domain/token.js';

import type { AuthUser, NewSession, SessionRepository, UserRepository } from './ports.js';
import { SessionService } from './session.service.js';

// Session lifecycle (PP1.1-S03): in-memory repositories and a hand-moved clock.
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const t0 = new Date('2026-01-01T00:00:00.000Z');

class MemorySessions implements SessionRepository {
  rows = new Map<string, NewSession>();
  writes = 0;
  async create(session: NewSession) {
    this.rows.set(session.id, { ...session });
  }
  async findByTokenHash(tokenHash: string) {
    const row = [...this.rows.values()].find((s) => s.tokenHash === tokenHash);
    return row ? { ...row } : null;
  }
  async touch(id: string, lastSeenAt: Date, expiresAt: Date) {
    this.writes += 1;
    const row = this.rows.get(id);
    if (row) Object.assign(row, { lastSeenAt, expiresAt });
  }
  async setReauth(id: string, at: Date) {
    const row = this.rows.get(id);
    if (row) row.reauthAt = at;
  }
  async delete(id: string) {
    this.rows.delete(id);
  }
  async deleteAllForUser(userId: string, exceptId?: string) {
    for (const [id, row] of this.rows) {
      if (row.userId === userId && id !== exceptId) this.rows.delete(id);
    }
  }
}

const member = (patch: Partial<AuthUser> = {}): AuthUser => ({
  id: 'u1',
  email: 'member@example.com',
  emailVerifiedAt: t0,
  status: 'active',
  locale: 'en',
  calendar: 'gregorian',
  roles: ['member'],
  displayName: 'Member',
  ...patch,
});

function setup(user: AuthUser | null = member()) {
  let now = t0;
  const sessions = new MemorySessions();
  const users: UserRepository = { findById: async (id) => (user?.id === id ? user : null) };
  let n = 0;
  const service = new SessionService({
    sessions,
    users,
    clock: { now: () => now },
    newId: () => `s${++n}`,
    ipHashSalt: 'test-salt',
  });
  return { service, sessions, at: (ms: number) => (now = new Date(t0.getTime() + ms)) };
}

const client = { ip: '196.188.1.2', userAgent: 'Test agent' };

describe('SessionService (PP1.1-S03)', () => {
  it('create returns a 43-character cookie value and stores only its hash, a hashed IP and the agent', async () => {
    const { service, sessions } = setup();
    const { cookieValue, session } = await service.create('u1', client);
    expect(cookieValue).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const row = sessions.rows.get(session.id)!;
    expect(row.tokenHash).toBe(hashToken(cookieValue));
    expect(JSON.stringify(row)).not.toContain(cookieValue);
    expect(row.ipHash).toMatch(/^[0-9a-f]{64}$/);
    expect(row.ipHash).not.toContain('196.188');
    expect(row.userAgent).toBe('Test agent');
    expect(row.csrfToken).toHaveLength(43);
    expect(row.expiresAt.getTime() - t0.getTime()).toBe(30 * DAY);
  });

  it('resolve returns the session and user; it writes only when the last use is over a day old', async () => {
    const { service, sessions, at } = setup();
    const { cookieValue } = await service.create('u1', client);
    at(HOUR);
    const first = await service.resolve(cookieValue);
    expect(first).toMatchObject({ user: { id: 'u1' }, slid: false });
    expect(sessions.writes).toBe(0);
    at(2 * DAY);
    const second = await service.resolve(cookieValue);
    expect(second?.slid).toBe(true);
    expect(second?.session.expiresAt.getTime()).toBe(t0.getTime() + 32 * DAY);
    expect(sessions.writes).toBe(1);
  });

  it('[SEC-03] a session idle for 30 days + 1 s is rejected and deleted', async () => {
    const { service, sessions, at } = setup();
    const { cookieValue } = await service.create('u1', client);
    at(30 * DAY - HOUR);
    expect(await service.resolve(cookieValue)).not.toBeNull();
    const fresh = setup();
    const second = await fresh.service.create('u1', client);
    fresh.at(30 * DAY + 1000);
    expect(await fresh.service.resolve(second.cookieValue)).toBeNull();
    expect(fresh.sessions.rows.size).toBe(0);
    expect(sessions.rows.size).toBe(1);
  });

  it('an unknown cookie value resolves to null', async () => {
    const { service } = setup();
    expect(await service.resolve('x'.repeat(43))).toBeNull();
  });

  it('banned and pending-deletion accounts lose the session; suspended ones keep it', async () => {
    for (const status of ['banned', 'pending_deletion', 'deleted'] as const) {
      const { service, sessions } = setup(member({ status }));
      const { cookieValue } = await service.create('u1', client);
      expect(await service.resolve(cookieValue)).toBeNull();
      expect(sessions.rows.size).toBe(0);
    }
    const { service } = setup(member({ status: 'suspended' }));
    const { cookieValue } = await service.create('u1', client);
    expect(await service.resolve(cookieValue)).not.toBeNull();
  });

  it('revokeAll can keep the current session', async () => {
    const { service, sessions } = setup();
    const keep = await service.create('u1', client);
    await service.create('u1', client);
    await service.revokeAll('u1', { except: keep.session.id });
    expect([...sessions.rows.keys()]).toEqual([keep.session.id]);
    await service.revokeAll('u1');
    expect(sessions.rows.size).toBe(0);
  });

  it('works without an IP or user agent', async () => {
    const { service, sessions } = setup();
    const { session } = await service.create('u1', { ip: undefined, userAgent: undefined });
    expect(sessions.rows.get(session.id)).toMatchObject({ ipHash: null, userAgent: null });
  });
});
