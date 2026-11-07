import { createHmac, randomBytes } from 'node:crypto';

import type { SessionUser } from '@ayoungvest/shared';

import type { Tx } from '../../../shared/application/ports.js';
import type { Actor } from '../../../shared/domain/actor.js';
import type { Clock } from '../../../shared/domain/clock.js';
import { endsSessions, isSessionStale, sessionExpiresAt } from '../domain/session.js';
import { generateToken, hashToken, isExpired } from '../domain/token.js';

import type { AuthUser, SessionRecord, SessionRepository, UserRepository } from './ports.js';

// Session lifecycle (PP1.1-S03, ACC-04, SEC-03). The cookie carries 32 random bytes; the database
// keeps only their SHA-256 hash, the CSRF token, a salted hash of the IP (PRIV-01) and the user
// agent. A session ends after 30 days without use, or at once when its account is banned or deleted.

// For the cookie's Max-Age (http/ reads domain values through this layer, D-153).
export { SESSION_TTL_MS } from '../domain/session.js';

export type ClientInfo = { ip: string | undefined; userAgent: string | undefined };

export type ResolvedSession = {
  session: SessionRecord;
  user: AuthUser;
  /** True when this request moved the expiry forward, so the cookie should be sent again. */
  slid: boolean;
};

const USER_AGENT_MAX = 512;

export class SessionService {
  constructor(
    private readonly deps: {
      sessions: SessionRepository;
      users: UserRepository;
      clock: Clock;
      newId: () => string;
      ipHashSalt: string;
    },
  ) {}

  /** Starts a session for `userId`; `cookieValue` goes into the cookie and nowhere else. */
  async create(
    userId: string,
    client: ClientInfo,
    tx?: Tx,
  ): Promise<{ cookieValue: string; session: SessionRecord }> {
    const now = this.deps.clock.now();
    const { raw, hash } = generateToken();
    const session: SessionRecord = {
      id: this.deps.newId(),
      userId,
      csrfToken: randomBytes(32).toString('base64url'),
      lastSeenAt: now,
      expiresAt: sessionExpiresAt(now),
      reauthAt: null,
    };
    await this.deps.sessions.create(
      {
        ...session,
        tokenHash: hash,
        ipHash: client.ip ? this.hashIp(client.ip) : null,
        userAgent: client.userAgent?.slice(0, USER_AGENT_MAX) ?? null,
      },
      tx,
    );
    return { cookieValue: raw, session };
  }

  /**
   * The session and account for a cookie value, or null. Expired sessions, sessions of missing
   * accounts and of banned, deleted or pending-deletion accounts are deleted on the way.
   */
  async resolve(cookieValue: string): Promise<ResolvedSession | null> {
    const now = this.deps.clock.now();
    const session = await this.deps.sessions.findByTokenHash(hashToken(cookieValue));
    if (!session) return null;
    if (isExpired(session.expiresAt, now)) {
      await this.deps.sessions.delete(session.id);
      return null;
    }
    const user = await this.deps.users.findById(session.userId);
    if (!user || endsSessions(user.status)) {
      await this.deps.sessions.delete(session.id);
      return null;
    }
    const slid = await this.slideIfStale(session, now);
    return { session, user, slid };
  }

  /** Moves the expiry to 30 days from now, writing only when the last write is over a day old. */
  async slideIfStale(session: SessionRecord, now: Date): Promise<boolean> {
    if (!isSessionStale(session.lastSeenAt, now)) return false;
    session.lastSeenAt = now;
    session.expiresAt = sessionExpiresAt(now);
    await this.deps.sessions.touch(session.id, session.lastSeenAt, session.expiresAt);
    return true;
  }

  revoke(sessionId: string): Promise<void> {
    return this.deps.sessions.delete(sessionId);
  }

  /** Ends every session of a user, optionally keeping the current one; inside `tx` when given
   *  (password reset, S07; password change, S08). */
  revokeAll(userId: string, options: { except?: string; tx?: Tx } = {}): Promise<void> {
    return this.deps.sessions.deleteAllForUser(userId, options.except, options.tx);
  }

  /** Records that the password was re-entered in this session now (S08, requireRecentAuth). */
  markReauthenticated(sessionId: string): Promise<void> {
    return this.deps.sessions.setReauth(sessionId, this.deps.clock.now());
  }

  /** The signed-in user for GET /auth/session, or null when the account is gone. */
  async sessionUser(userId: string): Promise<SessionUser | null> {
    const user = await this.deps.users.findById(userId);
    return user ? toSessionUser(user) : null;
  }

  private hashIp(ip: string): string {
    return createHmac('sha256', this.deps.ipHashSalt).update(ip, 'utf8').digest('hex');
  }
}

export function toSessionUser(user: AuthUser): SessionUser {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    emailVerified: user.emailVerifiedAt !== null,
    roles: user.roles,
    status: user.status,
    locale: user.locale,
    calendar: user.calendar,
    theme: user.theme,
    onboardingCompleted: user.onboardingCompleted,
  };
}

export function toActor(user: AuthUser): Actor {
  return {
    userId: user.id,
    roles: user.roles,
    emailVerified: user.emailVerifiedAt !== null,
    status: user.status,
  };
}
