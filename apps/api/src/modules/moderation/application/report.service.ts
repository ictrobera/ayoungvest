import { createHash } from 'node:crypto';

import type {
  CreateReportInput,
  ModerationQueue,
  ReportReason,
  ReportTargetType,
} from '@ayoungvest/shared';

import type {
  EventPublisher,
  Storage,
  Tx,
  TransactionRunner,
} from '../../../shared/application/ports.js';
import type { Clock } from '../../../shared/domain/clock.js';
import {
  ConflictError,
  LimitExceededError,
  NotFoundError,
  ValidationError,
} from '../../../shared/domain/errors.js';
import type { AuditService } from '../../audit/index.js';
import { activeKey } from '../domain/case.js';
import { canReport } from '../domain/report.js';
import { routeCase } from '../domain/routing.js';
import { urgencyAfterReport } from '../domain/urgency.js';

import type { ReporterFacts, RolesQuery, SignedIn, TargetSnapshot } from './ports.js';
import { moderationTarget } from './registry.js';

// Reporting (PP1.11-S03a; TRS-01, TRS-03; D-b, D-457, D-469 to D-471). A member reports an item
// they can see now, with a reason: one report per person and item, 10 in 24 hours. The report
// joins the item's open case or opens one in the right queue (urgent on "scam or fraud", with the
// review target from that report); the reported version is kept as a case snapshot (images copied
// to the private evidence folder) when it changed since the case's last one, and the item's own
// version is frozen where it has one (P1.8). The opportunity rules, report abuse, My reports and
// the reporters' notices come in S03b.

declare module '../../../shared/application/events.js' {
  interface DomainEventMap {
    ReportCreated: {
      reportId: string;
      caseId: string;
      targetType: ReportTargetType;
      targetId: string;
      reporterId: string;
      reason: ReportReason;
    };
  }
}

export type CaseState = {
  id: string;
  queue: ModerationQueue;
  urgent: boolean;
  reviewDueAt: Date | null;
};
export type NewCase = {
  id: string;
  activeKey: string;
  targetType: ReportTargetType;
  targetId: string;
  targetOwnerId: string | null;
  queue: ModerationQueue;
  at: Date;
};
export type NewReport = {
  id: string;
  caseId: string;
  reporterId: string;
  targetType: ReportTargetType;
  targetId: string;
  reason: ReportReason;
  details: string | null;
  createdAt: Date;
};
export type NewSnapshot = {
  id: string;
  caseId: string;
  title: string | null;
  text: string;
  links: string[];
  images: string[];
  contentHash: string;
  createdAt: Date;
};

export interface ReportRepository {
  hasReported(reporterId: string, targetType: ReportTargetType, targetId: string): Promise<boolean>;
  countSince(reporterId: string, since: Date): Promise<number>;
  openOrLock(tx: Tx, input: NewCase): Promise<CaseState & { opened: boolean }>;
  countReport(
    tx: Tx,
    caseId: string,
    urgency: { urgent: boolean; reviewDueAt: Date | null },
  ): Promise<number>; // the distinct reporters now
  insertReport(tx: Tx, report: NewReport): Promise<void>;
  latestSnapshotHash(tx: Tx, caseId: string): Promise<string | null>;
  insertSnapshot(tx: Tx, snapshot: NewSnapshot): Promise<void>;
  /** The dormant auto-hide's action by the system (D-473); false if one exists for the case. */
  insertSystemHide(tx: Tx, action: SystemHide): Promise<boolean>;
  listMine(
    reporterId: string,
    since: Date,
    page: { after: { createdAt: Date; id: string } | null; limit: number },
  ): Promise<MineRow[]>;
}

export type MineRow = {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  reason: ReportReason;
  status: 'pending' | 'actioned' | 'no_violation' | 'rejected_abusive';
  createdAt: Date;
};

export type SystemHide = {
  id: string;
  caseId: string;
  targetType: ReportTargetType;
  targetId: string;
  subjectUserId: string | null;
  reasonCode: ReportReason;
  createdAt: Date;
};

const DAY_MS = 86_400_000;

const hashOf = (s: TargetSnapshot) =>
  createHash('sha256')
    .update(JSON.stringify([s.title, s.text, s.links, s.images.map((i) => `${i.bucket}/${i.key}`)]))
    .digest('hex');

export class ReportService {
  constructor(
    private readonly deps: {
      reports: ReportRepository;
      roles: RolesQuery;
      storage: Storage;
      tx: TransactionRunner;
      events: EventPublisher;
      clock: Clock;
      newId: () => string;
      limits: {
        reportsPerDay: number;
        urgentReviewTargetHours: number;
        oppReporterMinAccountAgeDays: number;
        myReportsDays: number;
        autoHideThresholds: Readonly<Partial<Record<ReportTargetType, number>>>;
      };
      reporterFacts: ReporterFacts;
      /** The setting `moderation.urgentReasons` (PP1.13-S03a), read once per report. */
      urgentReasons: () => Promise<readonly ReportReason[]>;
      audit: Pick<AuditService, 'record'>;
      onCopyError: (error: unknown, key: string) => void;
    },
  ) {}

  async report(reporter: SignedIn, input: CreateReportInput): Promise<{ reportId: string }> {
    const { reports, clock, newId, limits } = this.deps;
    const { targetType, targetId } = input;
    const now = clock.now();
    const decision = canReport({
      targetType,
      reporterId: reporter.userId,
      ownerId: null,
      alreadyReported: false,
      reportsInLastDay: 0,
      dailyLimit: limits.reportsPerDay,
    });
    if (!decision.ok)
      throw new ValidationError({ targetType: ['NOT_REPORTABLE'] }, 'NOT_REPORTABLE');

    const target = moderationTarget(targetType);
    const facts = await target.facts(targetId);
    if (!facts || !(await target.canReport(reporter, targetId))) {
      throw new NotFoundError('NOT_FOUND'); // only what they can see now (D-457)
    }
    const checked = canReport({
      targetType,
      reporterId: reporter.userId,
      ownerId: facts.ownerId,
      alreadyReported: await reports.hasReported(reporter.userId, targetType, targetId),
      reportsInLastDay: await reports.countSince(reporter.userId, new Date(now.getTime() - DAY_MS)),
      dailyLimit: limits.reportsPerDay,
    });
    if (!checked.ok) {
      if (checked.reason === 'OWN_ITEM') {
        throw new ValidationError({ targetId: ['OWN_ITEM'] }, 'CANNOT_REPORT_OWN');
      }
      if (checked.reason === 'ALREADY_REPORTED') throw new ConflictError('ALREADY_REPORTED');
      if (checked.reason === 'DAILY_LIMIT') {
        throw new LimitExceededError(DAY_MS / 1000, 'REPORT_DAILY_LIMIT');
      }
      throw new ValidationError({ targetType: ['NOT_REPORTABLE'] }, 'NOT_REPORTABLE');
    }

    const snapshot = await target.snapshot(targetId);
    // Only a scam report can hide a listing at once (P1.10); only then is the reporter checked.
    const eligible =
      input.reason === 'scam_fraud' && targetType === 'opportunity'
        ? await this.deps.reporterFacts.eligibleForInstantHide(
            reporter.userId,
            limits.oppReporterMinAccountAgeDays,
            now,
          )
        : false;
    const ownerRoles = facts.ownerId ? await this.deps.roles.rolesOf(facts.ownerId) : null;
    const urgentReasons = await this.deps.urgentReasons();
    const reportId = newId();
    const copies: { from: TargetSnapshot['images'][number]; to: string }[] = [];

    await this.deps.tx.run(async (tx) => {
      const found = await reports.openOrLock(tx, {
        id: newId(),
        activeKey: activeKey(targetType, targetId),
        targetType,
        targetId,
        targetOwnerId: facts.ownerId,
        queue: routeCase(targetType, ownerRoles), // kept even if roles change later (A-2)
        at: now,
      });
      const urgency = urgencyAfterReport(
        found,
        input.reason,
        now,
        limits.urgentReviewTargetHours,
        urgentReasons,
      );
      const distinctReporters = await reports.countReport(tx, found.id, urgency);
      await reports.insertReport(tx, {
        id: reportId,
        caseId: found.id,
        reporterId: reporter.userId,
        targetType,
        targetId,
        reason: input.reason,
        details: input.details,
        createdAt: now,
      });
      if (snapshot) {
        const hash = hashOf(snapshot);
        if ((await reports.latestSnapshotHash(tx, found.id)) !== hash) {
          const snapshotId = newId();
          const images = snapshot.images.map((image, i) => {
            const to = `evidence/${found.id}-${snapshotId}-${i}`; // "<prefix>/<name>"
            copies.push({ from: image, to });
            return to;
          });
          await reports.insertSnapshot(tx, {
            id: snapshotId,
            caseId: found.id,
            title: snapshot.title,
            text: snapshot.text,
            links: snapshot.links,
            images,
            contentHash: hash,
            createdAt: now,
          });
          await target.freeze?.(tx, targetId, found.id);
        }
      }
      // The module's own rules (opportunities: badge and instant hide, P1.10), then the dormant
      // auto-hide for other types once a threshold is set (D-473).
      await target.afterReport?.(tx, targetId, {
        reportId,
        reason: input.reason,
        distinctReporters,
        reporterEligible: eligible,
      });
      const threshold = limits.autoHideThresholds[targetType];
      if (
        threshold &&
        distinctReporters >= threshold &&
        facts.status === 'visible' &&
        target.setStatus
      ) {
        const actionId = newId();
        const hidden = await reports.insertSystemHide(tx, {
          id: actionId,
          caseId: found.id,
          targetType,
          targetId,
          subjectUserId: facts.ownerId,
          reasonCode: input.reason,
          createdAt: now,
        });
        if (hidden) {
          await target.setStatus(tx, targetId, {
            status: 'hidden',
            hiddenBy: 'moderation',
            actorId: 'system',
            reason: 'auto_hide_threshold',
          });
          await this.deps.audit.record(tx, {
            actor: 'system',
            action: 'moderation.content.auto_hide',
            targetType,
            targetId,
            reason: 'auto_hide_threshold',
            metadata: { caseId: found.id, threshold, distinctReporters },
          });
          if (facts.ownerId) {
            await this.deps.events.publish(tx, {
              type: 'ModerationActionTaken',
              payload: {
                actionId,
                action: 'hide_content',
                targetType,
                targetId,
                subjectUserId: facts.ownerId,
                reasonCode: input.reason,
                bySystem: true,
              },
            });
          }
        }
      }
      await this.deps.events.publish(tx, {
        type: 'ReportCreated',
        payload: {
          reportId,
          caseId: found.id,
          targetType,
          targetId,
          reporterId: reporter.userId,
          reason: input.reason,
        },
      });
    });

    // The evidence copies (D-458), after the commit; a failed copy is logged, never lost silently.
    for (const copy of copies) {
      await this.deps.storage
        .copy(copy.from, { bucket: 'private', key: copy.to })
        .catch((error: unknown) => this.deps.onCopyError(error, copy.to));
    }
    return { reportId };
  }

  /**
   * My reports (D-469, D-473): the last MY_REPORTS_RETENTION_DAYS; the reports themselves stay with
   * their cases. "Reviewed" for any decided report; the item's link while they can still open it.
   */
  async mine(
    viewer: SignedIn,
    page: { after: { createdAt: Date; id: string } | null; limit: number },
  ): Promise<
    (Omit<MineRow, 'status' | 'targetId'> & { status: 'open' | 'reviewed'; href: string | null })[]
  > {
    const since = new Date(
      this.deps.clock.now().getTime() - this.deps.limits.myReportsDays * DAY_MS,
    );
    const rows = await this.deps.reports.listMine(viewer.userId, since, page);
    return Promise.all(
      rows.map(async ({ targetId, status, ...row }) => {
        const target = moderationTarget(row.targetType);
        const open = target.link && (await target.canReport(viewer, targetId));
        return {
          ...row,
          status: status === 'pending' ? ('open' as const) : ('reviewed' as const),
          href: open ? await target.link!(targetId) : null,
        };
      }),
    );
  }
}
