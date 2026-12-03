import { REASON_GROUP_OF, type ReportReason } from '@ayoungvest/shared';
import type { Router } from 'express';

import type { Container } from '../../container.js';
import { enqueueEmail } from '../../jobs/email.send.js';
import { isConnectionError, withRetries } from '../../shared/application/retry.js';
import { newId } from '../../shared/domain/ids.js';
import { loadEmailDictionary } from '../../shared/infrastructure/email/render.js';
import type { EmailTemplateRegistry } from '../../shared/infrastructure/email/templates.js';
import type { OutboxHandlerRegistry } from '../../shared/infrastructure/outbox.js';
import { moderatorMetricsSeries, settingsService } from '../admin/index.js';
import { auditService } from '../audit/index.js';

import './application/events.js';
import { AccountEffects } from './application/accounts.js';
import { AppealReviewService } from './application/appeal-review.service.js';
import { AppealService } from './application/appeal.service.js';
import { CaseQueryService } from './application/case-query.service.js';
import { ModerationMetricsService } from './application/moderation-metrics.service.js';
import { ModerationService } from './application/moderation.service.js';
import type { ModerationHoldQuery, ModerationNotices, RolesQuery } from './application/ports.js';
import { moderationTarget } from './application/registry.js';
import { ReportService } from './application/report.service.js';
import { SearchBlocksService } from './application/search-blocks.service.js';
import { auditSettingChanges } from './application/settings-audit.js';
import { MODERATION_EMAILS, moderationEmailTemplates } from './email/templates.js';
import { appealReviewRoutes } from './http/appeal-review.routes.js';
import { appealRoutes } from './http/appeals.routes.js';
import { moderationMetricsRoutes } from './http/metrics.routes.js';
import { moderationRoutes } from './http/moderation.routes.js';
import { reportRoutes } from './http/reports.routes.js';
import { searchBlockRoutes } from './http/search-blocks.routes.js';
import { hashAppealToken, PrismaAppealLinks } from './infrastructure/prisma-appeal-links.js';
import { PrismaAppealReviews } from './infrastructure/prisma-appeal-review.repository.js';
import { PrismaAppealRepository } from './infrastructure/prisma-appeal.repository.js';
import { PrismaAccounts, PrismaCaseRepository } from './infrastructure/prisma-case.repository.js';
import { PrismaModerationStats } from './infrastructure/prisma-moderation-stats.js';
import {
  PrismaModerationHolds,
  PrismaModerationNotices,
  PrismaReportAbuse,
  PrismaReporterFacts,
  PrismaRolesQuery,
  PrismaUserModeration,
} from './infrastructure/prisma-moderation.queries.js';
import { PrismaReportRepository } from './infrastructure/prisma-report.repository.js';
import { PrismaSearchBlocks } from './infrastructure/prisma-search-blocks.repository.js';

// Moderation module (PP1.11): reports, cases, actions, appeals and account restrictions. S01a adds
// the model and the settings audit, S01b the rules, S02a the target ports, S03 reports, S04 actions.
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
export {
  hiddenReason,
  registerAccountContent,
  registerSessionRevoker,
} from './application/accounts.js';
export type { AccountEffects, HiddenReason } from './application/accounts.js';
export type { ModerationService } from './application/moderation.service.js';

/** Account status, sessions and hidden content for a pending deletion too (PP1.12-S03a). */
export function accountEffects(container: Pick<Container, 'prisma'>): AccountEffects {
  return new AccountEffects(new PrismaAccounts(container.prisma));
}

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
  // Retried when the database is slow to answer at start-up (D-566): 3 tries, 15 s apart.
  return withRetries(
    () =>
      auditSettingChanges({
        audit: auditService(container),
        tx: container.tx,
        current: auditedSettings(container.config),
      }),
    {
      attempts: 3,
      delayMs: 15_000,
      retryable: isConnectionError,
      onRetry: (error, attempt) =>
        container.logger.warn({ err: error, attempt }, 'moderation settings check: retrying'),
    },
  );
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
    urgentReasons: () => settingsService(container).get('moderation.urgentReasons'),
    audit: auditService(container),
    onCopyError: (error, key) =>
      container.logger.error(
        { errorName: (error as Error | null)?.name, key },
        'moderation evidence copy failed',
      ),
  });
}

type CaseDeps = Pick<Container, 'prisma' | 'tx' | 'events' | 'clock' | 'displayNames'>;

function actions(container: CaseDeps, warnings?: Container['config']): ModerationService {
  return new ModerationService({
    cases: new PrismaCaseRepository(container.prisma),
    roles: rolesQuery(container),
    tx: container.tx,
    events: container.events,
    audit: auditService(container),
    clock: container.clock,
    newId,
    accounts: new AccountEffects(new PrismaAccounts(container.prisma)),
    ...(warnings && {
      warnings: {
        windowMonths: warnings.WARNING_WINDOW_MONTHS,
        suggestThreshold: warnings.WARNING_SUGGEST_THRESHOLD,
      },
      maxSuspensionDays: warnings.SUSPENSION_MAX_DAYS,
    }),
  });
}

function appealLinks(container: Pick<Container, 'prisma' | 'config'>) {
  return new PrismaAppealLinks(container.prisma, {
    newId,
    appOrigin: container.config.APP_ORIGIN,
    ttlDays: container.config.APPEAL_TOKEN_TTL_DAYS,
  });
}

/**
 * What the sign-in error shows a suspended or banned person (S05a, D-485): the reason code and,
 * since the password was right, a fresh appeal link (null within a minute of the last one).
 */
export function signInAppealInfo(container: Container) {
  const links = appealLinks(container);
  return async (userId: string) => {
    const found = await links.restriction(userId);
    if (!found) return null;
    const appealUrl = await links.issue(found.actionId, container.clock.now());
    return { reasonCode: found.reasonCode, appealUrl };
  };
}

/** P1.10's curator steps close a reported listing's case (S04a, D-475). */
export function listingCases(container: CaseDeps): Pick<ModerationService, 'closeForListing'> {
  return actions(container);
}

/** Reviewing and deciding appeals (S06b). */
export function appealReviewService(container: Container): AppealReviewService {
  return new AppealReviewService({
    appeals: new PrismaAppealReviews(container.prisma),
    accounts: new AccountEffects(new PrismaAccounts(container.prisma)),
    tx: container.tx,
    events: container.events,
    audit: auditService(container),
    clock: container.clock,
  });
}

/** Making appeals (S06a). */
export function appealService(container: Container): AppealService {
  return new AppealService({
    appeals: new PrismaAppealRepository(container.prisma),
    tx: container.tx,
    audit: auditService(container),
    clock: container.clock,
    newId,
    hashToken: hashAppealToken,
    rules: {
      windowDays: container.config.APPEAL_WINDOW_DAYS,
      reviewTargetDays: container.config.APPEAL_REVIEW_TARGET_DAYS,
    },
  });
}

/** IP blocks and account search restrictions (S05c); search checks them on every request. */
export function searchBlocks(
  container: Pick<Container, 'prisma' | 'tx' | 'clock' | 'config' | 'displayNames'>,
): SearchBlocksService {
  return new SearchBlocksService({
    blocks: new PrismaSearchBlocks(container.prisma),
    names: container.displayNames,
    audit: auditService(container),
    tx: container.tx,
    clock: container.clock,
    limits: {
      defaultIpHours: container.config.IP_BLOCK_DEFAULT_HOURS,
      maxIpHours: container.config.IP_BLOCK_MAX_HOURS,
      maxRestrictionDays: container.config.SEARCH_RESTRICTION_MAX_DAYS,
    },
  });
}

/** Case actions (S04a); the queues and case view use its warning state (S04b). */
export function moderationService(container: Container): ModerationService {
  return actions(container, container.config);
}

export function register(container: Container, router: Router): void {
  router.use(
    reportRoutes({ reports: reportService(container), limit: container.rateLimit('report') }),
  );
  const moderation = moderationService(container);
  const cases = new CaseQueryService({
    reads: new PrismaCaseRepository(container.prisma),
    roles: rolesQuery(container),
    names: container.displayNames,
    storage: container.storage,
    moderation,
    audit: auditService(container),
    tx: container.tx,
    clock: container.clock,
    windowMonths: container.config.WARNING_WINDOW_MONTHS,
  });
  const users = new PrismaUserModeration(container.prisma);
  router.use(
    moderationRoutes({
      moderation,
      cases,
      overview: (userId) => users.overview(userId, container.clock.now()),
    }),
  );
  router.use(searchBlockRoutes(searchBlocks(container)));
  router.use(
    appealRoutes({ appeals: appealService(container), limit: container.rateLimit('appeal') }),
  );
  router.use(appealReviewRoutes(appealReviewService(container)));
  // Moderation metrics for the viewer's queues (PP1.13-S02c).
  router.use(
    moderationMetricsRoutes(
      new ModerationMetricsService({
        stats: new PrismaModerationStats(container.prisma),
        series: moderatorMetricsSeries(container),
        clock: container.clock,
        reportingTz: container.config.REPORTING_TZ,
      }),
    ),
  );
}

/** The owner's essential emails (S04c); registered where the email.send job runs. */
export function registerEmailTemplates(registry: EmailTemplateRegistry): void {
  for (const template of moderationEmailTemplates) registry.register(template);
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
  const { APP_ORIGIN, APPEAL_WINDOW_DAYS, APPEAL_TOKEN_TTL_DAYS } = container.config;
  // The reason group in plain words (D-482), in the person's language when there is one.
  const reasonLabel = (code: ReportReason | null, locale: string) => {
    const group = code ? REASON_GROUP_OF[code] : 'other';
    const groups = (dict: ReturnType<typeof loadEmailDictionary>) =>
      (dict?.moderation as { reasonGroups?: Record<string, string> } | undefined)?.reasonGroups;
    return (
      groups(loadEmailDictionary(locale))?.[group] ?? groups(loadEmailDictionary('en'))![group]!
    );
  };
  // The appeal decision, by essential email too (S06b, D-491, D-493): the outcome only.
  registry.on('AppealDecided', async ({ payload }) => {
    const user = await container.prisma.user.findUnique({
      where: { id: payload.userId },
      select: { locale: true },
    });
    if (!user) return;
    const templateId =
      payload.decision === 'upheld'
        ? 'moderation.appealUpheld'
        : payload.projectsKept
          ? 'moderation.appealOverturnedProjects'
          : 'moderation.appealOverturned';
    await enqueueEmail(container.jobQueue, {
      templateId,
      userId: payload.userId,
      locale: user.locale,
      vars: {
        reason: reasonLabel(payload.reasonCode, user.locale),
        rulesUrl: `${APP_ORIGIN}/legal/conduct`,
      },
      idempotencyKey: `appeal-${payload.appealId}`,
    });
  });
  const links = appealLinks(container);
  const dateOf = new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'UTC',
  });
  // The owner's essential email (S04c, D-482): the reason group in plain words, never the note.
  registry.on('ModerationActionTaken', async ({ payload }) => {
    const key = payload.bySystem ? 'auto_hide' : payload.action;
    const templateId = MODERATION_EMAILS[key as keyof typeof MODERATION_EMAILS];
    if (!templateId) return;
    const user = await container.prisma.user.findUnique({
      where: { id: payload.subjectUserId },
      select: { locale: true },
    });
    if (!user) return;
    // A suspension or ban: a link that works signed out (D-484); retried until it can be made.
    const account = payload.action === 'suspend_user' || payload.action === 'ban_user';
    const signedOut = account ? await links.issue(payload.actionId, container.clock.now()) : null;
    if (account && !signedOut) throw new Error('appeal link made less than a minute ago');
    const until = account
      ? (
          await container.prisma.moderationAction.findUnique({
            where: { id: payload.actionId },
            select: { expiresAt: true },
          })
        )?.expiresAt
      : null;
    const reason = reasonLabel(payload.reasonCode, user.locale);
    await enqueueEmail(container.jobQueue, {
      templateId,
      userId: payload.subjectUserId,
      locale: user.locale,
      vars: {
        reason,
        appealUrl: signedOut ?? `${APP_ORIGIN}/appeals/${payload.actionId}`,
        rulesUrl: `${APP_ORIGIN}/legal/conduct`,
        appealDays: String(APPEAL_WINDOW_DAYS),
        ...(account && {
          linkDays: String(APPEAL_TOKEN_TTL_DAYS),
          ...(until && { until: `${dateOf.format(until)} UTC` }),
        }),
      },
      idempotencyKey: `moderation-${payload.actionId}`,
    });
  });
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
