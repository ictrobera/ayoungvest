import type { Container } from '../../container.js';
import { asPrismaTx } from '../../shared/infrastructure/prisma.js';
import { iso, registerEraser, registerExporter } from '../privacy/index.js';

// Identity's part in account deletion and export (PP1.12-S02a; PRF-08, PRF-09). The users row is
// kept as an empty tombstone (status deleted, no email, no password) so consents (a legal record)
// and kept "Former member" content still point somewhere; everything else of the account goes.
// It runs last: earlier modules still find the account while they erase. Outside the identity
// index to avoid a cycle with privacy.

export const IDENTITY_MODELS = ['User', 'UserRole', 'Session', 'AuthToken', 'UserActivityDay'];

/** The address a deleted account keeps: unique, never deliverable (`.invalid`, RFC 2606). */
export const tombstoneEmail = (userId: string) => `deleted+${userId}@invalid`;

export function registerIdentityPrivacy(container: Container): void {
  const { prisma } = container;

  registerEraser('identity', {
    models: IDENTITY_MODELS,
    order: 90,
    async plan(userId) {
      const sessions = await prisma.session.count({ where: { userId } });
      const consents = await prisma.consent.count({ where: { userId } });
      return { module: 'identity', deleted: { account: 1, sessions }, kept: { consents } };
    },
    async erase(tx, userId) {
      const db = asPrismaTx(tx);
      await db.session.deleteMany({ where: { userId } });
      await db.authToken.deleteMany({ where: { userId } });
      await db.userRole.deleteMany({ where: { userId } });
      await db.userActivityDay.deleteMany({ where: { userId } });
      const email = tombstoneEmail(userId);
      await db.user.updateMany({
        where: { id: userId },
        data: {
          status: 'deleted',
          email,
          emailNormalized: email,
          passwordHash: null,
          emailVerifiedAt: null,
          suspendedUntil: null,
          locale: 'en',
          calendar: 'gregorian',
          theme: 'system',
          lastActiveAt: null,
        },
      });
    },
  });

  registerExporter({
    module: 'identity',
    async export(userId) {
      const user = await prisma.user.findUniqueOrThrow({
        where: { id: userId },
        include: { roles: true },
      });
      const sessions = await prisma.session.findMany({
        where: { userId },
        orderBy: { createdAt: 'asc' },
        select: { createdAt: true, lastSeenAt: true, expiresAt: true, userAgent: true },
      });
      const consents = await prisma.consent.findMany({
        where: { userId },
        orderBy: { grantedAt: 'asc' },
      });
      const days = await prisma.userActivityDay.findMany({
        where: { userId },
        orderBy: { day: 'asc' },
      });
      const consentRows = consents.map((c) => ({
        kind: c.kind,
        documentVersion: c.documentVersion,
        grantedAt: iso(c.grantedAt),
        withdrawnAt: iso(c.withdrawnAt),
      }));
      return {
        json: {
          account: {
            email: user.email,
            emailVerifiedAt: iso(user.emailVerifiedAt),
            status: user.status,
            locale: user.locale,
            calendar: user.calendar,
            theme: user.theme,
            roles: user.roles.map((r) => r.role),
            createdAt: iso(user.createdAt),
            lastActiveAt: iso(user.lastActiveAt),
          },
          sessions: sessions.map((s) => ({
            createdAt: iso(s.createdAt),
            lastSeenAt: iso(s.lastSeenAt),
            expiresAt: iso(s.expiresAt),
            device: s.userAgent,
          })),
          consents: consentRows,
          activeDays: days.map((d) => d.day),
        },
        csv: [{ name: 'consents', rows: consentRows }],
        files: [],
      };
    },
  });
}
