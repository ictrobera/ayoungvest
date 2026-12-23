import type { Router } from 'express';

import type { Container } from '../../container.js';
import { enqueueEmail } from '../../jobs/email.send.js';
import { newId } from '../../shared/domain/ids.js';
import { requireRecentAuth } from '../../shared/http/middleware/require-recent-auth.js';
import type { EmailTemplateRegistry } from '../../shared/infrastructure/email/templates.js';
import { auditService } from '../audit/index.js';
import { purgeDeletedContent } from '../content/index.js';
import {
  consentHistory,
  currentLegalVersion,
  deletionLinks,
  generateToken,
  purgeAuthTokens,
  purgeExpiredSessions,
  setSignInDeletion,
} from '../identity/index.js';
import { accountEffects, moderationHolds } from '../moderation/index.js';
import { purgeClosedListings } from '../opportunities/index.js';

import { AccountDeletionService } from './application/account-deletion.service.js';
import { AccountPurgeService } from './application/account-purge.service.js';
import { DataExportService } from './application/data-export.service.js';
import { DataRequestService } from './application/dsr.service.js';
import { ProcessingRestrictionService } from './application/restriction.service.js';
import { RetentionReviewService } from './application/retention-review.service.js';
import { RetentionService } from './application/retention.service.js';
import type { RetentionSettings } from './domain/retention-rules.js';
import {
  DSR_COMPLETED_TEMPLATE,
  DSR_RECEIVED_TEMPLATE,
  DSR_REJECTED_TEMPLATE,
  DELETION_CANCELLED_TEMPLATE,
  DELETION_FINAL_TEMPLATE,
  DELETION_REMINDER_TEMPLATE,
  DELETION_CONFIRM_TEMPLATE,
  DELETION_SCHEDULED_TEMPLATE,
  EXPORT_FAILED_TEMPLATE,
  EXPORT_READY_TEMPLATE,
  RESTRICTION_APPLIED_TEMPLATE,
  RESTRICTION_LIFTED_TEMPLATE,
  privacyEmailTemplates,
} from './email/templates.js';
import { deletionRoutes } from './http/deletion.routes.js';
import { dsrRoutes } from './http/dsr.routes.js';
import { exportRoutes } from './http/exports.routes.js';
import { restrictionRoutes } from './http/restriction.routes.js';
import { reviewRoutes } from './http/review.routes.js';
import { exportArchive } from './infrastructure/export-files.js';
import { PrismaDeletionRepository } from './infrastructure/prisma-deletion.repository.js';
import { PrismaDsrRepository } from './infrastructure/prisma-dsr.repository.js';
import { PrismaExportRepository } from './infrastructure/prisma-export.repository.js';
import { PrismaRestrictionRepository } from './infrastructure/prisma-restriction.repository.js';
import { PrismaReviewRepository } from './infrastructure/prisma-review.repository.js';

// Privacy module (PP1.12): account deletion, data export, data-subject requests and retention.
// S01 adds the model, the ports and registry, the retention rules and the coverage guard; S02 the
// adapters (in each module, registered by modules/privacy-hooks.ts), S03–S05 the flows. Other modules use only what is exported here: they
// register an eraser and an exporter for the personal data they own.

export type {
  ErasePreview,
  EraseOptions,
  ExportPart,
  PersonalDataEraser,
  PersonalDataExporter,
} from './application/ports.js';
export { registerEraser, registerExporter } from './application/deletion-plan.registry.js';
export { pseudonymFor } from './domain/pseudonym.js';
export { displayNames, iso } from './infrastructure/display-names.js';

/** The retention settings from the configuration (the retention job, S05). */
export function retentionSettings(config: Container['config']): RetentionSettings {
  return {
    exportLinkTtlDays: config.EXPORT_LINK_TTL_DAYS,
    authTokenDays: config.RETENTION_AUTH_TOKEN_DAYS,
    outboxDays: config.RETENTION_OUTBOX_DAYS,
    deletedContentDays: config.RETENTION_DELETED_CONTENT_DAYS,
    closedOpportunityDays: config.RETENTION_CLOSED_OPPORTUNITY_DAYS,
    reviewDays: config.RETENTION_REVIEW_DAYS,
  };
}

const TEMPLATES = {
  confirm: DELETION_CONFIRM_TEMPLATE,
  scheduled: DELETION_SCHEDULED_TEMPLATE,
  cancelled: DELETION_CANCELLED_TEMPLATE,
} as const;

/** The account deletion flow: preview, request and email confirmation (S03a), cancel (S03b). */
export function accountDeletionService(container: Container): AccountDeletionService {
  return new AccountDeletionService({
    repo: new PrismaDeletionRepository(container.prisma),
    links: deletionLinks(container),
    effects: accountEffects(container),
    privacyVersion: () => currentLegalVersion(container, 'privacy'),
    audit: auditService(container),
    sendEmail: async (template, userId, vars, idempotencyKey) => {
      const user = await container.prisma.user.findUnique({
        where: { id: userId },
        select: { locale: true },
      });
      await enqueueEmail(container.jobQueue, {
        templateId: TEMPLATES[template],
        userId,
        locale: user?.locale ?? 'en',
        vars,
        idempotencyKey,
      });
    },
    tx: container.tx,
    clock: container.clock,
    newId,
    graceDays: container.config.DELETION_GRACE_DAYS,
    appOrigin: container.config.APP_ORIGIN,
  });
}

/** The reminder and purge sweep (S03c), run by the worker every 15 minutes. */
export function accountPurgeService(container: Container): AccountPurgeService {
  const reminder = async (userId: string, vars: Record<string, string>, idempotencyKey: string) => {
    const user = await container.prisma.user.findUnique({
      where: { id: userId },
      select: { locale: true },
    });
    await enqueueEmail(container.jobQueue, {
      templateId: DELETION_REMINDER_TEMPLATE,
      userId,
      locale: user?.locale ?? 'en',
      vars,
      idempotencyKey,
    });
  };
  const repo = new PrismaDeletionRepository(container.prisma);
  return new AccountPurgeService({
    repo,
    newId,
    newToken: generateToken,
    audit: auditService(container),
    sendReminder: reminder,
    // To the address itself: the account is emptied right after (A-4).
    sendFinal: (to, locale, idempotencyKey) =>
      enqueueEmail(container.jobQueue, {
        templateId: DELETION_FINAL_TEMPLATE,
        to,
        locale,
        vars: {},
        idempotencyKey,
      }),
    tx: container.tx,
    clock: container.clock,
    pseudonymSecret: container.config.PSEUDONYM_SECRET,
    reminderHours: container.config.DELETION_REMINDER_HOURS,
    appOrigin: container.config.APP_ORIGIN,
  });
}

const readyDate = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'long',
  timeStyle: 'short',
  timeZone: 'UTC',
});

/** Data exports (S04a): requests, the build job, the list and the download. */
export function dataExportService(container: Container): DataExportService {
  const audit = auditService(container);
  const repo = new PrismaExportRepository(container.prisma);
  return new DataExportService({
    repo,
    expired: (now) => repo.expired(now),
    setExpired: (id) => repo.setExpired(id),
    sendFailed: async (userId, idempotencyKey) => {
      const user = await container.prisma.user.findUnique({
        where: { id: userId },
        select: { locale: true },
      });
      await enqueueEmail(container.jobQueue, {
        templateId: EXPORT_FAILED_TEMPLATE,
        userId,
        locale: user?.locale ?? 'en',
        vars: { exportUrl: `${container.config.APP_ORIGIN}/settings/data-export` },
        idempotencyKey,
      });
    },
    storage: container.storage,
    archive: exportArchive(container.storage),
    queue: container.jobQueue,
    auditSelf: (action, userId, metadata) =>
      container.tx
        .run((tx) =>
          audit.record(tx, {
            actor: { userId, roles: [], emailVerified: true, status: 'active' },
            memberAction: true,
            action,
            targetType: 'user',
            targetId: userId,
            metadata,
          }),
        )
        .then(() => undefined),
    sendReady: async (userId, expiresAt, idempotencyKey) => {
      const user = await container.prisma.user.findUnique({
        where: { id: userId },
        select: { locale: true },
      });
      await enqueueEmail(container.jobQueue, {
        templateId: EXPORT_READY_TEMPLATE,
        userId,
        locale: user?.locale ?? 'en',
        vars: {
          exportUrl: `${container.config.APP_ORIGIN}/settings/data-export`,
          expiresDate: readyDate.format(expiresAt),
        },
        idempotencyKey,
      });
    },
    clock: container.clock,
    newId,
    cooldownHours: container.config.EXPORT_COOLDOWN_HOURS,
    linkTtlDays: container.config.EXPORT_LINK_TTL_DAYS,
    dsrDueDays: container.config.DSR_DUE_DAYS,
  });
}

const DSR_TEMPLATES = {
  received: DSR_RECEIVED_TEMPLATE,
  completed: DSR_COMPLETED_TEMPLATE,
  rejected: DSR_REJECTED_TEMPLATE,
} as const;

/** Data-subject requests (S05a): members ask, admins decide. */
export function dataRequestService(container: Container): DataRequestService {
  const audit = auditService(container);
  return new DataRequestService({
    repo: new PrismaDsrRepository(container.prisma),
    audit: { record: (tx, entry) => audit.record(tx, entry as Parameters<typeof audit.record>[1]) },
    sendEmail: async (template, userId, vars, idempotencyKey) => {
      const user = await container.prisma.user.findUnique({
        where: { id: userId },
        select: { locale: true },
      });
      await enqueueEmail(container.jobQueue, {
        templateId: DSR_TEMPLATES[template],
        userId,
        locale: user?.locale ?? 'en',
        vars: { ...vars, requestsUrl: `${container.config.APP_ORIGIN}/settings/data-requests` },
        idempotencyKey,
      });
    },
    tx: container.tx,
    clock: container.clock,
    newId,
    dueDays: container.config.DSR_DUE_DAYS,
  });
}

/** The processing restriction and the privacy switches (S05b). */
export function processingRestrictionService(container: Container): ProcessingRestrictionService {
  const audit = auditService(container);
  return new ProcessingRestrictionService({
    repo: new PrismaRestrictionRepository(container.prisma),
    audit: { record: (tx, entry) => audit.record(tx, entry as Parameters<typeof audit.record>[1]) },
    events: container.events,
    sendEmail: async (template, userId, vars, idempotencyKey) => {
      const user = await container.prisma.user.findUnique({
        where: { id: userId },
        select: { locale: true },
      });
      await enqueueEmail(container.jobQueue, {
        templateId:
          template === 'applied' ? RESTRICTION_APPLIED_TEMPLATE : RESTRICTION_LIFTED_TEMPLATE,
        userId,
        locale: user?.locale ?? 'en',
        vars,
        idempotencyKey,
      });
    },
    tx: container.tx,
    clock: container.clock,
  });
}

/** Who is processing restricted (the metrics leave them out, P1.13). */
export function processingRestrictions(container: Pick<Container, 'prisma'>) {
  const repo = new PrismaRestrictionRepository(container.prisma);
  return { restrictedIds: () => repo.restrictedIds() };
}

/** The nightly retention run (S05c): each rule's batch, audited with the counts. */
export function retentionService(container: Container): RetentionService {
  const holds = moderationHolds(container);
  const exports = new PrismaExportRepository(container.prisma);
  return new RetentionService({
    steps: [
      {
        rule: 'expiredExports',
        run: async (cutoff) => ({ exports: await exports.purgeOld(cutoff) }),
      },
      {
        rule: 'usedAuthTokens',
        run: async (cutoff) => ({ authTokens: await purgeAuthTokens(container, cutoff) }),
      },
      {
        rule: 'expiredSessions',
        run: async (cutoff) => ({ sessions: await purgeExpiredSessions(container, cutoff) }),
      },
      {
        rule: 'dispatchedOutbox',
        run: async (cutoff) => ({
          outboxEvents: (
            await container.prisma.outboxEvent.deleteMany({
              where: { dispatchedAt: { lt: cutoff } },
            })
          ).count,
        }),
      },
      {
        rule: 'deletedContent',
        run: (cutoff) =>
          purgeDeletedContent(
            {
              prisma: container.prisma,
              tx: container.tx,
              storage: container.storage,
              holds: { hasOpenCase: (type, id) => holds.hasOpenCase(type, id) },
            },
            cutoff,
          ),
      },
      {
        rule: 'closedOpportunities',
        run: async (cutoff) => ({ listings: await purgeClosedListings(container, cutoff) }),
      },
    ],
    settings: retentionSettings(container.config),
    audit: auditService(container),
    tx: container.tx,
    clock: container.clock,
  });
}

/** The monthly retention review (S05d): counts, no deletion. */
export function retentionReviewService(container: Container): RetentionReviewService {
  return new RetentionReviewService({
    repo: new PrismaReviewRepository(container.prisma),
    audit: auditService(container),
    settings: retentionSettings(container.config),
    tx: container.tx,
    clock: container.clock,
    newId,
  });
}

export function register(container: Container, router: Router): void {
  const deletion = accountDeletionService(container);
  // The sign-in answer for an account waiting for its purge (S03b, D-537).
  setSignInDeletion((userId) => deletion.signInPrompt(userId));
  router.use(
    deletionRoutes({
      deletion,
      recentAuth: requireRecentAuth(container.clock),
      linkLimit: container.rateLimit('deletionLink'),
    }),
  );
  router.use(
    dsrRoutes({
      requests: dataRequestService(container),
      limit: container.rateLimit('dataRequest'),
    }),
  );
  router.use(
    restrictionRoutes({
      restrictions: processingRestrictionService(container),
      recentAuth: requireRecentAuth(container.clock),
      consents: (userId) => consentHistory(container, userId),
    }),
  );
  router.use(reviewRoutes({ review: retentionReviewService(container) }));
  router.use(
    exportRoutes({
      exports: dataExportService(container),
      recentAuth: requireRecentAuth(container.clock),
    }),
  );
}

export function registerEmailTemplates(registry: EmailTemplateRegistry): void {
  for (const template of privacyEmailTemplates) registry.register(template);
}
