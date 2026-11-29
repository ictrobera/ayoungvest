import type { Router } from 'express';

import type { Container } from '../../container.js';
import { enqueueEmail } from '../../jobs/email.send.js';
import { newId } from '../../shared/domain/ids.js';
import { requireRecentAuth } from '../../shared/http/middleware/require-recent-auth.js';
import type { EmailTemplateRegistry } from '../../shared/infrastructure/email/templates.js';
import { auditService } from '../audit/index.js';
import { deletionLinks } from '../identity/index.js';
import { accountEffects } from '../moderation/index.js';

import { AccountDeletionService } from './application/account-deletion.service.js';
import type { RetentionSettings } from './domain/retention-rules.js';
import {
  DELETION_CONFIRM_TEMPLATE,
  DELETION_SCHEDULED_TEMPLATE,
  privacyEmailTemplates,
} from './email/templates.js';
import { deletionRoutes } from './http/deletion.routes.js';
import { PrismaDeletionRepository } from './infrastructure/prisma-deletion.repository.js';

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

/** The account deletion flow (S03a): preview, request and email confirmation. */
export function accountDeletionService(container: Container): AccountDeletionService {
  return new AccountDeletionService({
    repo: new PrismaDeletionRepository(container.prisma),
    links: deletionLinks(container),
    effects: accountEffects(container),
    audit: auditService(container),
    sendEmail: async (template, userId, vars, idempotencyKey) => {
      const user = await container.prisma.user.findUnique({
        where: { id: userId },
        select: { locale: true },
      });
      await enqueueEmail(container.jobQueue, {
        templateId:
          template === 'confirm' ? DELETION_CONFIRM_TEMPLATE : DELETION_SCHEDULED_TEMPLATE,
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

export function register(container: Container, router: Router): void {
  router.use(
    deletionRoutes({
      deletion: accountDeletionService(container),
      recentAuth: requireRecentAuth(container.clock),
      linkLimit: container.rateLimit('deletionLink'),
    }),
  );
}

export function registerEmailTemplates(registry: EmailTemplateRegistry): void {
  for (const template of privacyEmailTemplates) registry.register(template);
}
