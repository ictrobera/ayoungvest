import type { Container } from '../container.js';
import { registerActivationHandlers } from '../modules/admin/activation-handlers.js';
import * as admin from '../modules/admin/index.js';
import * as audit from '../modules/audit/index.js';
import * as content from '../modules/content/index.js';
import { registerContentNotifications } from '../modules/content/notifications.js';
import * as identity from '../modules/identity/index.js';
import { registerMetricsHooks } from '../modules/metrics-hooks.js';
import * as moderation from '../modules/moderation/index.js';
import { registerModerationNotifications } from '../modules/moderation/notifications.js';
import { registerModerationHooks } from '../modules/moderation-hooks.js';
import * as network from '../modules/network/index.js';
import { registerNetworkNotifications } from '../modules/network/notifications.js';
import * as notifications from '../modules/notifications/index.js';
import * as opportunities from '../modules/opportunities/index.js';
import { registerOpportunityNotifications } from '../modules/opportunities/notifications.js';
import * as privacy from '../modules/privacy/index.js';
import { registerPrivacyHooks } from '../modules/privacy-hooks.js';
import * as profiles from '../modules/profiles/index.js';
import * as projects from '../modules/projects/index.js';
import { registerProjectNotifications } from '../modules/projects/notifications.js';
import * as search from '../modules/search/index.js';
import type { OutboxHandlerRegistry } from '../shared/infrastructure/outbox.js';

import { ACCOUNT_DELETIONS_SCHEDULE, accountDeletionsProcessor } from './account-deletions.js';
import { AUDIT_VERIFY_SCHEDULE, auditVerifyChainProcessor } from './audit-verify-chain.js';
import {
  PURGE_REVISIONS_SCHEDULE,
  UNATTACHED_MEDIA_SCHEDULE,
  purgeRevisionsProcessor,
  unattachedMediaProcessor,
} from './content-cleanup.js';
import { COUNTERS_PURGE_SCHEDULE, countersPurgeProcessor } from './counters-purge.js';
import {
  dataExportProcessor,
  EXPIRE_EXPORTS_SCHEDULE,
  expireExportsProcessor,
} from './data-export.js';
import { emailSendProcessor } from './email.send.js';
import { metricsDailyProcessor, metricsDailySchedule } from './metrics-daily.js';
import {
  NOTIFICATIONS_PURGE_SCHEDULE,
  notificationsPurgeProcessor,
} from './notifications-purge.js';
import {
  OPPORTUNITIES_CLOSE_SCHEDULE,
  opportunitiesCloseProcessor,
} from './opportunities-close.js';
import { PROJECTS_PURGE_SCHEDULE, projectsPurgeProcessor } from './projects-purge.js';
import type { JobRegistry } from './registry.js';
import {
  RETENTION_REVIEW_SCHEDULE,
  RETENTION_SCHEDULE,
  retentionProcessor,
  retentionReviewProcessor,
} from './retention.js';
import {
  PURGE_SEARCH_ABUSE_SCHEDULE,
  purgeEmailInvitesProcessor,
  purgeSearchAbuseProcessor,
  REFRESH_SORT_KEYS_SCHEDULE,
  refreshSortKeysProcessor,
} from './search.js';
import { END_SUSPENSIONS_SCHEDULE, endSuspensionsProcessor } from './suspension-end.js';
import {
  TEAMS_JOIN_MAINTENANCE_SCHEDULE,
  teamsJoinMaintenanceProcessor,
} from './teams-join-maintenance.js';

// The single list of job registrations (PM0.2-S06).
export function registerJobs(registry: JobRegistry, container: Container): void {
  identity.registerEmailTemplates(container.emailTemplates);
  moderation.registerEmailTemplates(container.emailTemplates);
  privacy.registerEmailTemplates(container.emailTemplates); // PP1.12-S03a
  registry.process(
    'email.send',
    emailSendProcessor({
      mailer: container.mailer,
      templates: container.emailTemplates,
      recipients: container.emailRecipients,
      counters: container.counters,
      limit: container.mailLimit,
      logger: container.logger,
      errorReporter: container.errorReporter,
      clock: container.clock,
    }),
  );
  // Nightly audit-chain check (PP1.2-S01, D-251 A-10).
  registry.process(
    'audit.verify-chain',
    auditVerifyChainProcessor({
      audit: audit.auditService(container),
      logger: container.logger,
      errorReporter: container.errorReporter,
      clock: container.clock,
    }),
  );
  registry.schedule('audit.verify-chain', AUDIT_VERIFY_SCHEDULE, {});
  // Nightly notification purge (PP1.4-S01, D-e).
  registry.process(
    'notifications.purge',
    notificationsPurgeProcessor({
      notifications: notifications.notificationRepository(container),
      retentionDays: {
        default: container.config.NOTIFICATIONS_RETENTION_DAYS,
        moderation: container.config.MODERATION_NOTICE_RETENTION_DAYS,
      },
      logger: container.logger,
      clock: container.clock,
    }),
  );
  registry.schedule('notifications.purge', NOTIFICATIONS_PURGE_SCHEDULE, {});
  // Nightly purge of projects deleted more than 30 days ago (PP1.6-S06, D-i).
  registry.process(
    'projects.purge',
    projectsPurgeProcessor({
      projects: projects.projectRepository(container),
      holds: moderation.moderationHolds(container), // an open case keeps the project (PP1.11-S02a)
      storage: container.storage,
      deleteFollows: (id) => network.deleteFollowsOf(container, 'project', id),
      removeUpdates: (id) => content.removeProjectUpdates(container, id),
      restoreDays: container.config.PROJECT_RESTORE_DAYS,
      logger: container.logger,
      clock: container.clock,
    }),
  );
  registry.schedule('projects.purge', PROJECTS_PURGE_SCHEDULE, {});
  // Every 15 minutes: Hub listings past their deadline close (PP1.10-S04b, OPP-03).
  registry.process(
    'opportunities.close-expired',
    opportunitiesCloseProcessor({
      lifecycle: opportunities.listingLifecycleService(container),
      logger: container.logger,
    }),
  );
  registry.schedule('opportunities.close-expired', OPPORTUNITIES_CLOSE_SCHEDULE, {});
  // Expired counters and cache entries, hourly (PP1.14-H2).
  registry.process(
    'counters.purge',
    countersPurgeProcessor({ counters: container.counters, logger: container.logger }),
  );
  registry.schedule('counters.purge', COUNTERS_PURGE_SCHEDULE, {});
  // Daily join-request reminders, expiry notices and cleanup (PP1.7-S04, D-e).
  registry.process(
    'teams.join-requests-maintenance',
    teamsJoinMaintenanceProcessor({
      service: projects.joinMaintenanceService(container),
      ownership: projects.ownershipService(container),
      logger: container.logger,
    }),
  );
  registry.schedule('teams.join-requests-maintenance', TEAMS_JOIN_MAINTENANCE_SCHEDULE, {});
  // Daily content cleanup (PP1.8-S04): unused images, old versions.
  const contentTables = content.contentRepository(container);
  registry.process(
    'content.cleanup-unattached-media',
    unattachedMediaProcessor({
      media: contentTables,
      storage: container.storage,
      logger: container.logger,
      clock: container.clock,
    }),
  );
  registry.schedule('content.cleanup-unattached-media', UNATTACHED_MEDIA_SCHEDULE, {});
  registry.process(
    'content.purge-revisions',
    purgeRevisionsProcessor({
      revisions: contentTables,
      retentionDays: container.config.CONTENT_REVISION_RETENTION_DAYS,
      logger: container.logger,
      clock: container.clock,
    }),
  );
  registry.schedule('content.purge-revisions', PURGE_REVISIONS_SCHEDULE, {});
  // Search upkeep (PP1.9-S02).
  registry.process(
    'search.refresh-sort-keys',
    refreshSortKeysProcessor({ store: search.searchStore(container), logger: container.logger }),
  );
  registry.schedule('search.refresh-sort-keys', REFRESH_SORT_KEYS_SCHEDULE, {});
  registry.process(
    'search.purge-abuse',
    purgeSearchAbuseProcessor({
      abuse: search.searchAbuseLog(container),
      logger: container.logger,
    }),
  );
  registry.schedule('search.purge-abuse', PURGE_SEARCH_ABUSE_SCHEDULE, {});
  registry.process(
    'teams.purge-email-invites',
    purgeEmailInvitesProcessor({
      log: projects.emailInviteLog(container),
      retentionDays: container.config.EMAIL_INVITE_LOG_RETENTION_DAYS,
      clock: container.clock,
      logger: container.logger,
    }),
  );
  registry.schedule('teams.purge-email-invites', PURGE_SEARCH_ABUSE_SCHEDULE, {});
  // Every 15 minutes: ended suspensions lift and the content returns (PP1.11-S05a, D-484).
  registry.process(
    'moderation.end-suspensions',
    endSuspensionsProcessor({
      moderation: moderation.moderationService(container),
      logger: container.logger,
    }),
  );
  registry.schedule('moderation.end-suspensions', END_SUSPENSIONS_SCHEDULE, {});
  // Every 15 minutes: deletion reminders and purges (PP1.12-S03c, D-535).
  registry.process(
    'privacy.account-deletions',
    accountDeletionsProcessor({
      purge: privacy.accountPurgeService(container),
      logger: container.logger,
    }),
  );
  registry.schedule('privacy.account-deletions', ACCOUNT_DELETIONS_SCHEDULE, {});
  // A data export, when asked for (PP1.12-S04a).
  registry.process(
    'privacy.export',
    dataExportProcessor({ exports: privacy.dataExportService(container) }),
  );
  // Nightly: the files of expired data exports are deleted (PP1.12-S04b).
  registry.process(
    'privacy.expire-exports',
    expireExportsProcessor({
      exports: privacy.dataExportService(container),
      logger: container.logger,
    }),
  );
  registry.schedule('privacy.expire-exports', EXPIRE_EXPORTS_SCHEDULE, {});
  // Nightly retention for the rules not kept by their own jobs (PP1.12-S05c, SRS §5.2).
  registry.process(
    'privacy.retention',
    retentionProcessor({
      retention: privacy.retentionService(container),
      logger: container.logger,
    }),
  );
  registry.schedule('privacy.retention', RETENTION_SCHEDULE, {});
  // Monthly: the 3-year retention review counts (PP1.12-S05d); nothing is deleted.
  registry.process(
    'privacy.retention-review',
    retentionReviewProcessor({
      review: privacy.retentionReviewService(container),
      logger: container.logger,
    }),
  );
  registry.schedule('privacy.retention-review', RETENTION_REVIEW_SCHEDULE, {});
  // Nightly ADM-02 numbers in the reporting time zone (PP1.13-S02a).
  registerMetricsHooks(container);
  registry.process(
    'metrics.daily',
    metricsDailyProcessor({
      materializer: admin.metricsMaterializer(container),
      clock: container.clock,
      reportingTz: container.config.REPORTING_TZ,
      logger: container.logger,
    }),
  );
  registry.schedule('metrics.daily', metricsDailySchedule(container.config.REPORTING_TZ), {});
}

// The single list of outbox event handlers (PM0.2-S08): the sign-up emails from PP1.1-S04 and the
// share-preview caches (PP1.3-S07, PP1.6-S08).
export function registerOutboxHandlers(
  registry: OutboxHandlerRegistry,
  container: Container,
): void {
  identity.registerOutboxHandlers(registry, container);
  profiles.registerOutboxHandlers(registry, container);
  projects.registerOutboxHandlers(registry, container); // preview cache (PP1.6-S08)
  search.registerOutboxHandlers(registry, container); // the search index (PP1.9-S02)
  opportunities.registerOutboxHandlers(registry, container); // Hub listings in the index (PP1.10-S04a)
  // The reportable items and account hooks the case follow-ups use (PP1.11-S05a).
  registerModerationHooks(container);
  // The erasers and exporters the purge and export jobs run (PP1.12-S02; jobs in S03, S04).
  registerPrivacyHooks(container);
  moderation.registerOutboxHandlers(registry, container); // case follow-ups (PP1.11-S03b)
  registerActivationHandlers(registry, container); // activation events (PP1.13-S01a)
  // Last: feature modules register their notification mappers before this wires them (PP1.4).
  registerNetworkNotifications(container); // PP1.5-S03
  registerProjectNotifications(container); // PP1.6-S06
  registerContentNotifications(container); // PP1.8-S04
  registerOpportunityNotifications(container); // PP1.10-S03a
  registerModerationNotifications(container); // PP1.11-S03b
  notifications.registerOutboxHandlers(registry, container);
}
