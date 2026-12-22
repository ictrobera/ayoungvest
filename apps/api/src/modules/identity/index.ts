import type { Router } from 'express';

import type { Container } from '../../container.js';
import { enqueueEmail } from '../../jobs/email.send.js';
import type { Tx } from '../../shared/application/ports.js';
import { newId } from '../../shared/domain/ids.js';
import { csrf } from '../../shared/http/middleware/csrf.js';
import type { EmailTemplateRegistry } from '../../shared/infrastructure/email/templates.js';
import type { OutboxHandlerRegistry } from '../../shared/infrastructure/outbox.js';

import { ActivityService } from './application/activity.service.js';
import { AuthService } from './application/auth.service.js';
import { identityHandlers } from './application/handlers.js';
import { SessionService } from './application/session.service.js';
import { generateToken, hashToken, tokenExpiresAt, tokenState } from './domain/token.js';
export { setSignInDeletion } from './application/sign-in-deletion.js';
export { generateToken } from './domain/token.js';
export type { SignInDeletion } from './application/sign-in-deletion.js';
import { identityEmailTemplates } from './email/templates.js';
import { activityMiddleware } from './http/activity.middleware.js';
import { authRoutes } from './http/auth.routes.js';
import { legalRoutes } from './http/legal.routes.js';
import { sessionMiddleware } from './http/session.middleware.js';
import { settingsRoutes } from './http/settings.routes.js';
import { Argon2PasswordHasher } from './infrastructure/argon2.hasher.js';
import { DbAttemptCounter } from './infrastructure/db-attempt-counter.js';
import { DbDailyFlags } from './infrastructure/db-daily-flags.js';
import { PrismaAuthTokenRepository } from './infrastructure/prisma-auth-token.repository.js';
import { PrismaConsentRepository } from './infrastructure/prisma-consent.repository.js';
import { PrismaLegalDocumentRepository } from './infrastructure/prisma-legal-document.repository.js';
import { PrismaSessionRepository } from './infrastructure/prisma-session.repository.js';
import { PrismaUserActivityRepository } from './infrastructure/prisma-user-activity.repository.js';
import { PrismaUserRepository } from './infrastructure/prisma-user.repository.js';

// Identity module (PP1.1): accounts, sessions, sign-up and sign-in, legal documents. Registered
// first, so the session middleware and the CSRF check (S03) run before every other module's routes.
export function register(container: Container, router: Router): void {
  const { config, prisma } = container;
  const cookieName = config.SESSION_COOKIE_NAME;
  const users = new PrismaUserRepository(prisma);
  const legal = new PrismaLegalDocumentRepository(prisma);
  const sessions = new SessionService({
    sessions: new PrismaSessionRepository(prisma),
    users,
    clock: container.clock,
    newId,
    ipHashSalt: config.IP_HASH_SALT,
  });
  const auth = new AuthService({
    users,
    consents: new PrismaConsentRepository(),
    tokens: new PrismaAuthTokenRepository(prisma),
    sessions,
    attempts: new DbAttemptCounter({
      counters: container.counters,
      pepper: config.RATE_LIMIT_PEPPER,
      logger: container.logger,
      errorReporter: container.errorReporter,
    }),
    legal,
    hasher: new Argon2PasswordHasher(),
    tx: container.tx,
    events: container.events,
    clock: container.clock,
    newId,
  });
  router.use(sessionMiddleware(sessions, cookieName));
  const activity = new ActivityService({
    flags: new DbDailyFlags(container.counters),
    activity: new PrismaUserActivityRepository(prisma),
    clock: container.clock,
    reportingTz: config.REPORTING_TZ,
  });
  router.use(activityMiddleware(activity, container.logger)); // after the session: needs req.actor
  router.use(csrf({ allowedOrigins: [config.APP_ORIGIN, config.API_ORIGIN] }));
  router.use(
    authRoutes({
      sessions,
      auth,
      cookieName,
      signUpOpen: config.SIGN_UP_OPEN,
      signUpLimit: container.rateLimit('signUp'),
      resendLimit: container.rateLimit('resendVerification'),
      signInLimit: container.rateLimit('signIn'),
      forgotLimit: container.rateLimit('passwordForgot'),
      resetLimit: container.rateLimit('passwordReset'),
      clock: container.clock,
    }),
  );
  router.use(legalRoutes(legal));
  router.use(settingsRoutes(users));
}

/** Account emails (PP1.1-S04, S07); registered where the email.send job runs. */
export function registerEmailTemplates(registry: EmailTemplateRegistry): void {
  for (const template of identityEmailTemplates) registry.register(template);
}

/** Outbox handlers that create verification and reset tokens and enqueue their emails (S04, S07). */
export function registerOutboxHandlers(registry: OutboxHandlerRegistry, container: Container) {
  const handlers = identityHandlers({
    users: new PrismaUserRepository(container.prisma),
    tokens: new PrismaAuthTokenRepository(container.prisma),
    emails: { enqueue: (email) => enqueueEmail(container.jobQueue, email) },
    rateLimiter: container.rateLimiter,
    clock: container.clock,
    newId,
    appOrigin: container.config.APP_ORIGIN,
  });
  registry.on('UserSignedUp', handlers.UserSignedUp);
  registry.on('VerificationRequested', handlers.VerificationRequested);
  registry.on('SignUpAttemptedOnExistingAccount', handlers.SignUpAttemptedOnExistingAccount);
  registry.on('PasswordResetRequested', handlers.PasswordResetRequested);
  registry.on('PasswordChanged', handlers.PasswordChanged);
}

/** The current version of a legal document, e.g. the IP notice for project publishing (PP1.6-S05). */
export async function currentLegalVersion(
  container: Container,
  type: 'terms' | 'privacy' | 'code_of_conduct' | 'ip_notice',
): Promise<string | null> {
  const docs = await new PrismaLegalDocumentRepository(container.prisma).current('en');
  return docs.find((doc) => doc.type === type)?.version ?? null;
}

/** The current version of each legal document, by type (the read-only setting, PP1.13-S03a). */
export async function currentLegalVersions(
  container: Pick<Container, 'prisma'>,
): Promise<Record<string, string>> {
  const docs = await new PrismaLegalDocumentRepository(container.prisma).current('en');
  return Object.fromEntries(docs.map((doc) => [doc.type, doc.version]));
}

/**
 * What account deletion needs from identity (PP1.12-S03a): the 24-hour confirmation link (same rules
 * as the other email links: hash stored, single use, a new one replaces the old), a random token for
 * the cancel link, and the data-hosting consent withdrawal (and its new grant on cancel, S03b).
 */
export function deletionLinks(container: Pick<Container, 'prisma'>) {
  const tokens = new PrismaAuthTokenRepository(container.prisma);
  const consents = new PrismaConsentRepository();
  return {
    /** A new confirmation link for the account; older unused ones stop working. Returns the raw token. */
    async issue(userId: string, now: Date): Promise<string> {
      await tokens.invalidateUnused(userId, 'account_delete', now);
      const { raw, hash } = generateToken();
      await tokens.create({
        id: newId(),
        userId,
        purpose: 'account_delete',
        tokenHash: hash,
        expiresAt: tokenExpiresAt('account_delete', now),
      });
      return raw;
    },
    /** Uses a confirmation link: the account ID, or why it can't be used. */
    async consume(
      raw: string,
      now: Date,
      tx: Tx,
    ): Promise<{ userId: string } | { problem: 'invalid' | 'expired' }> {
      const token = await tokens.findByHash(hashToken(raw), 'account_delete');
      if (!token) return { problem: 'invalid' };
      const state = tokenState(token, now);
      if (state !== 'valid') return { problem: state === 'expired' ? 'expired' : 'invalid' };
      if (!(await tokens.markUsed(token.id, now, tx))) return { problem: 'invalid' };
      return { userId: token.userId };
    },
    /** A random token and its hash, for links kept elsewhere (the cancel link). */
    newToken: generateToken,
    hashToken,
    withdrawDataHosting: (tx: Tx, userId: string, at: Date) =>
      consents.withdraw(userId, 'data_hosting', at, tx),
    /** A cancelled deletion grants data hosting again, with a new timestamp (PP1.12-S03b). */
    grantDataHosting: (tx: Tx, userId: string, at: Date, documentVersion: string) =>
      consents.createMany(
        [{ id: newId(), userId, kind: 'data_hosting', documentVersion, grantedAt: at }],
        tx,
      ),
  };
}

/** Sign-in links (verify, reset, deletion) older than the retention cutoff go (PP1.12-S05c). */
export async function purgeAuthTokens(
  container: Pick<Container, 'prisma'>,
  cutoff: Date,
): Promise<number> {
  const { count } = await container.prisma.authToken.deleteMany({
    where: { createdAt: { lt: cutoff } },
  });
  return count;
}

/**
 * Sessions past their expiry (R2-F1, D-607). An expired session is otherwise deleted only when its
 * cookie comes back, so one never used again kept its IP hash and user agent for good.
 */
export async function purgeExpiredSessions(
  container: Pick<Container, 'prisma'>,
  cutoff: Date,
): Promise<number> {
  const { count } = await container.prisma.session.deleteMany({
    where: { expiresAt: { lt: cutoff } },
  });
  return count;
}

/** A person's consents, newest first (Settings → Privacy, PP1.12-S07a; LEG-01). */
export async function consentHistory(container: Pick<Container, 'prisma'>, userId: string) {
  const rows = await container.prisma.consent.findMany({
    where: { userId },
    orderBy: { grantedAt: 'desc' },
    select: { kind: true, documentVersion: true, grantedAt: true, withdrawnAt: true },
  });
  return rows.map((r) => ({
    kind: r.kind as 'terms' | 'privacy' | 'code_of_conduct' | 'data_hosting',
    documentVersion: r.documentVersion,
    grantedAt: r.grantedAt.toISOString(),
    withdrawnAt: r.withdrawnAt?.toISOString() ?? null,
  }));
}
