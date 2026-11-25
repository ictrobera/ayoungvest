import type { Router } from 'express';

import type { Container } from '../../container.js';
import { newId } from '../../shared/domain/ids.js';
import type { OutboxHandlerRegistry } from '../../shared/infrastructure/outbox.js';
import { auditService } from '../audit/index.js';

import type { ModerationHoldQuery, ModerationNotices, RolesQuery } from './application/ports.js';
import './application/events.js';
import { moderationTarget } from './application/registry.js';
import { ReportService } from './application/report.service.js';
import { auditSettingChanges } from './application/settings-audit.js';
import { reportRoutes } from './http/reports.routes.js';
import {
  PrismaModerationHolds,
  PrismaModerationNotices,
  PrismaReportAbuse,
  PrismaReporterFacts,
  PrismaRolesQuery,
} from './infrastructure/prisma-moderation.queries.js';
import { PrismaReportRepository } from './infrastructure/prisma-report.repository.js';

// Moderation module (PP1.11): reports, cases, actions, appeals and account restrictions. S01a adds
// the model and the settings audit, S01b the rules, S02a the target ports; the routes come from S03.
// Other modules use only what is exported here: they register their reportable items as targets.

export type {
  ContentStatus,
  ModerationHoldQuery,
  ModerationNotices,
  ModerationTarget,
  NoticeFacts,
  SignedIn,
  StatusChange,
  TargetFacts,
  TargetSnapshot,
} from './application/ports.js';
export { canOpen, moderationTarget, registerModerationTarget } from './application/registry.js';

/** Open cases hold purges of the reported item (D-457). */
export function moderationHolds(container: Pick<Container, 'prisma'>): ModerationHoldQuery {
  return new PrismaModerationHolds(container.prisma);
}

/** The reason and action behind owners' notices (S02b). */
export function moderationNotices(container: Pick<Container, 'prisma'>): ModerationNotices {
  return new PrismaModerationNotices(container.prisma);
}

export function rolesQuery(container: Pick<Container, 'prisma'>): RolesQuery {
  return new PrismaRolesQuery(container.prisma);
}

/** The settings whose changes are audit-logged at start (D-447 answers 3 and A). */
export function auditedSettings(config: Container['config']): Record<string, number> {
  return {
    OPP_UNDER_REVIEW_REPORTERS: config.OPP_UNDER_REVIEW_REPORTERS,
    OPP_REPORTER_MIN_ACCOUNT_AGE_DAYS: config.OPP_REPORTER_MIN_ACCOUNT_AGE_DAYS,
  };
}

/** Called once when the API starts (main.ts). */
export function recordModerationSettings(container: Container): Promise<boolean> {
  return auditSettingChanges({
    audit: auditService(container),
    tx: container.tx,
    current: auditedSettings(container.config),
  });
}

/** Reporting (S03a). */
export function reportService(container: Container): ReportService {
  return new ReportService({
    reports: new PrismaReportRepository(container.prisma),
    roles: rolesQuery(container),
    storage: container.storage,
    tx: container.tx,
    events: container.events,
    clock: container.clock,
    newId,
    limits: {
      reportsPerDay: container.config.REPORTS_PER_USER_PER_DAY,
      urgentReviewTargetHours: container.config.URGENT_REVIEW_TARGET_HOURS,
      oppReporterMinAccountAgeDays: container.config.OPP_REPORTER_MIN_ACCOUNT_AGE_DAYS,
      autoHideThresholds: container.config.AUTO_HIDE_THRESHOLDS,
      myReportsDays: container.config.MY_REPORTS_RETENTION_DAYS,
    },
    reporterFacts: new PrismaReporterFacts(container.prisma),
    audit: auditService(container),
    onCopyError: (error, key) =>
      container.logger.error(
        { errorName: (error as Error | null)?.name, key },
        'moderation evidence copy failed',
      ),
  });
}

export function register(container: Container, router: Router): void {
  router.use(
    reportRoutes({ reports: reportService(container), limit: container.rateLimit('report') }),
  );
  // S04–S06 add actions, restrictions and appeals.
}

/**
 * When a case closes (S04 publishes CaseResolved): the item's own follow-up (the opportunity badge,
 * D-473) and the report-abuse check (D-469). The reporters' notices are in notifications.ts.
 */
export function registerOutboxHandlers(
  registry: OutboxHandlerRegistry,
  container: Container,
): void {
  const abuse = new PrismaReportAbuse(container.prisma, newId);
  registry.on('CaseResolved', async ({ payload }) => {
    await moderationTarget(payload.targetType).onResolved?.(payload.targetId, payload.outcome);
    await abuse.check(
      payload.caseId,
      {
        threshold: container.config.REPORT_ABUSE_THRESHOLD,
        windowDays: container.config.REPORT_ABUSE_WINDOW_DAYS,
      },
      container.clock.now(),
    );
  });
}
