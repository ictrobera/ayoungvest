import type { Express } from 'express';
import request from 'supertest';

import type { Container } from '../../src/container.js';
import { SessionService } from '../../src/modules/identity/application/session.service.js';
import { PrismaSessionRepository } from '../../src/modules/identity/infrastructure/prisma-session.repository.js';
import { PrismaUserRepository } from '../../src/modules/identity/infrastructure/prisma-user.repository.js';
import { newId } from '../../src/shared/domain/ids.js';

// Auth helpers for integration tests (PP1.1-S03, plan §2.6). Until real sign-in exists (S06),
// signInAs creates the session directly. Supertest does not resend `Secure` cookies over plain
// HTTP, so `cookie` is sent explicitly on each request.

export type TestUser = { id: string; email: string };

type UserOverrides = {
  email?: string;
  displayName?: string | null;
  verified?: boolean;
  status?: 'active' | 'suspended' | 'banned' | 'pending_deletion' | 'deleted';
  roles?: ('member' | 'curator' | 'moderator' | 'admin')[];
  passwordHash?: string;
  suspendedUntil?: Date;
};

let counter = 0;

/** An account with a confirmed email, a profile and the member role, unless overridden. */
export async function createVerifiedUser(
  container: Container,
  overrides: UserOverrides = {},
): Promise<TestUser> {
  const { prisma, clock } = container;
  const id = newId();
  const email = overrides.email ?? `member${++counter}@example.com`;
  await prisma.user.create({
    data: {
      id,
      email,
      emailNormalized: email.trim().toLowerCase(),
      emailVerifiedAt: overrides.verified === false ? null : clock.now(),
      status: overrides.status ?? 'active',
      passwordHash: overrides.passwordHash ?? null,
      suspendedUntil: overrides.suspendedUntil ?? null,
      roles: { create: (overrides.roles ?? ['member']).map((role) => ({ role })) },
      ...(overrides.displayName === null
        ? {}
        : { profile: { create: { displayName: overrides.displayName ?? 'Test Member' } } }),
    },
  });
  return { id, email };
}

export function sessionService(container: Container): SessionService {
  return new SessionService({
    sessions: new PrismaSessionRepository(container.prisma),
    users: new PrismaUserRepository(container.prisma),
    clock: container.clock,
    newId,
    ipHashSalt: container.config.IP_HASH_SALT,
  });
}

/** A signed-in client: send `cookie` and, on mutating requests, `csrf` as X-CSRF-Token. */
export async function signInAs(
  app: Express,
  container: Container,
  user: TestUser,
  client: { ip?: string; userAgent?: string } = {},
): Promise<{
  agent: ReturnType<typeof request.agent>;
  user: TestUser;
  sessionId: string;
  cookieValue: string;
  cookie: string;
  csrf: string;
}> {
  const { cookieValue, session } = await sessionService(container).create(user.id, {
    ip: client.ip ?? '203.0.113.7',
    userAgent: client.userAgent ?? 'integration-test',
  });
  const cookie = `${container.config.SESSION_COOKIE_NAME}=${cookieValue}`;
  return {
    agent: request.agent(app).set('Cookie', cookie),
    user,
    sessionId: session.id,
    cookieValue,
    cookie,
    csrf: session.csrfToken,
  };
}

/** A visitor: no cookie. */
export function asVisitor(app: Express) {
  return request.agent(app);
}
