import type {
  ModerationAction,
  ModerationActionDto,
  ModerationCaseDetailDto,
  ModerationCaseDto,
  ModerationQueue,
  ReportReason,
  ReportStatus,
  ReportTargetType,
} from '@ayoungvest/shared';

import type {
  DisplayNames,
  Storage,
  TransactionRunner,
} from '../../../shared/application/ports.js';
import type { Clock } from '../../../shared/domain/clock.js';
import { ForbiddenError, NotFoundError } from '../../../shared/domain/errors.js';
import type { AuditService } from '../../audit/index.js';
import { highestRole } from '../domain/roles.js';
import { historyByGroup, windowStart, type PastAction } from '../domain/warnings.js';

import type { ModerationService } from './moderation.service.js';
import type { RolesQuery, SignedIn } from './ports.js';

// The queues and the case view (PP1.11-S04b; TRS-04, D-g, D-480). Moderators see the moderation
// queue, curators the curation queue, admins every queue. Open cases come urgent first, then by
// review target, report count and age; closed ones newest first. Reporter IDs are shown to
// moderators and admins only. Opening a case is audited; its evidence images get 5-minute links.

type ActionRow = {
  id: string;
  action: string;
  actorRole: string;
  reason: string;
  reasonCode: string | null;
  reasonCategory: string | null;
  suggestionOverrideReason: string | null;
  reversedByAppealId: string | null;
  createdAt: Date;
};
type CaseRecord = {
  id: string;
  targetType: string;
  targetId: string;
  targetOwnerId: string | null;
  queue: ModerationQueue;
  status: 'open' | 'resolved';
  urgent: boolean;
  reviewDueAt: Date | null;
  reportCount: number;
  openedAt: Date;
  resolvedAt: Date | null;
  reports: {
    id: string;
    reporterId: string;
    reason: string;
    details: string | null;
    status: string;
    createdAt: Date;
  }[];
  snapshots: {
    id: string;
    title: string | null;
    text: string;
    links: unknown;
    images: unknown;
    createdAt: Date;
  }[];
};

export interface CaseReads {
  list(
    queues: readonly ModerationQueue[],
    status: 'open' | 'resolved',
    offset: number,
    limit: number,
  ): Promise<CaseRecord[]>;
  detail(id: string): Promise<(CaseRecord & { actions: ActionRow[] }) | null>;
  ownerActions(subjectUserId: string, since: Date): Promise<ActionRow[]>;
  /** Account status by user ID. */
  owners(ids: readonly string[]): Promise<Map<string, string>>;
}

const QUEUES_OF: Readonly<Record<string, readonly ModerationQueue[]>> = {
  admin: ['moderation', 'curation', 'admin'],
  moderator: ['moderation'],
  curator: ['curation'],
};
/** Items with P1.8 versions (the audited revisions API). */
const REVISIONED: readonly string[] = ['post', 'comment', 'project_update'];
const EVIDENCE_LINK_SECONDS = 300;

const actionDto = (a: ActionRow): ModerationActionDto => ({
  id: a.id,
  action: a.action as ModerationAction,
  actorRole: a.actorRole,
  reason: a.reason,
  reasonCode: a.reasonCode as ReportReason | null,
  reasonCategory: a.reasonCategory,
  suggestionOverrideReason: a.suggestionOverrideReason,
  reversed: a.reversedByAppealId !== null,
  createdAt: a.createdAt.toISOString(),
});

export class CaseQueryService {
  constructor(
    private readonly deps: {
      reads: CaseReads;
      roles: RolesQuery;
      names: DisplayNames;
      storage: Pick<Storage, 'getSignedUrl'>;
      moderation: Pick<ModerationService, 'warningState'>;
      audit: Pick<AuditService, 'record'>;
      tx: TransactionRunner;
      clock: Clock;
      windowMonths: number;
    },
  ) {}

  /** The queues the viewer may open; a queue they may not see → 403. */
  private queuesFor(viewer: SignedIn, queue?: ModerationQueue): ModerationQueue[] {
    const mine = QUEUES_OF[highestRole(viewer.roles)] ?? [];
    if (mine.length === 0 || (queue && !mine.includes(queue))) throw new ForbiddenError();
    return queue ? [queue] : [...mine];
  }

  async list(
    viewer: SignedIn,
    filter: { queue?: ModerationQueue; status: 'open' | 'resolved' },
    offset: number,
    limit: number,
  ): Promise<ModerationCaseDto[]> {
    const queues = this.queuesFor(viewer, filter.queue);
    const rows = await this.deps.reads.list(queues, filter.status, offset, limit);
    const owners = await this.owners(rows);
    return rows.map((row) => this.summary(viewer, row, owners));
  }

  async get(viewer: SignedIn, id: string): Promise<ModerationCaseDetailDto> {
    const row = await this.deps.reads.detail(id);
    if (!row || !this.queuesFor(viewer).includes(row.queue)) throw new NotFoundError();
    const now = this.deps.clock.now();
    const owner = row.targetOwnerId;
    const past = owner
      ? await this.deps.reads.ownerActions(owner, windowStart(now, this.deps.windowMonths))
      : [];
    const rowOf = new Map<PastAction, ActionRow>();
    for (const a of past) {
      const p = {
        action: a.action as ModerationAction,
        reasonCategory: a.reasonCategory,
        createdAt: a.createdAt,
        reversed: a.reversedByAppealId !== null,
      };
      rowOf.set(p, a);
    }
    const groups = historyByGroup([...rowOf.keys()], now, this.deps.windowMonths);
    const state = owner ? await this.deps.moderation.warningState(owner, now) : null;
    const snapshots = await Promise.all(
      row.snapshots.map(async (s) => ({
        id: s.id,
        title: s.title,
        text: s.text,
        links: s.links as string[],
        images: await Promise.all(
          (s.images as string[]).map((key) =>
            this.deps.storage.getSignedUrl(key, EVIDENCE_LINK_SECONDS),
          ),
        ),
        createdAt: s.createdAt.toISOString(),
      })),
    );
    await this.deps.tx.run((tx) =>
      this.deps.audit.record(tx, {
        actor: viewer,
        action: 'moderation.case.view',
        targetType: row.targetType,
        targetId: row.targetId,
        metadata: { caseId: row.id },
      }),
    );
    return {
      ...this.summary(viewer, row, await this.owners([row])),
      snapshots,
      revisionsHref: REVISIONED.includes(row.targetType)
        ? `/api/v1/admin/content/${row.targetType}/${row.targetId}/revisions`
        : null,
      actions: row.actions.map(actionDto),
      history: [...groups].map(([group, actions]) => ({
        group,
        actions: actions.map((a) => actionDto(rowOf.get(a)!)),
      })),
      warnings: state?.warnings ?? 0,
      suggestSuspension: state?.suggest ?? false,
    };
  }

  /** Name, highest role and account status of each case's owner (D-480). */
  private async owners(rows: readonly CaseRecord[]) {
    const ids = [...new Set(rows.map((r) => r.targetOwnerId).filter((id): id is string => !!id))];
    const [names, statuses, roles] = await Promise.all([
      this.deps.names.lookup(ids),
      this.deps.reads.owners(ids),
      Promise.all(ids.map(async (id) => [id, await this.deps.roles.rolesOf(id)] as const)),
    ]);
    const roleOf = new Map(roles);
    return new Map(
      ids.map((id) => [
        id,
        {
          id,
          displayName: names.get(id) ?? null,
          role: highestRole(roleOf.get(id) ?? []),
          status: statuses.get(id) ?? 'deleted',
        },
      ]),
    );
  }

  private summary(
    viewer: SignedIn,
    row: CaseRecord,
    owners: Map<string, NonNullable<ModerationCaseDto['owner']>>,
  ): ModerationCaseDto {
    const showReporters = ['moderator', 'admin'].includes(highestRole(viewer.roles));
    const latest = row.snapshots[0];
    return {
      id: row.id,
      targetType: row.targetType as ReportTargetType,
      targetId: row.targetId,
      queue: row.queue,
      status: row.status,
      urgent: row.urgent,
      overdue:
        row.status === 'open' && !!row.reviewDueAt && row.reviewDueAt < this.deps.clock.now(),
      reviewDueAt: row.reviewDueAt?.toISOString() ?? null,
      reportCount: row.reportCount,
      openedAt: row.openedAt.toISOString(),
      resolvedAt: row.resolvedAt?.toISOString() ?? null,
      owner: row.targetOwnerId ? (owners.get(row.targetOwnerId) ?? null) : null,
      snapshot: latest ? { title: latest.title, text: latest.text } : null,
      reports: row.reports.map((r) => ({
        id: r.id,
        reason: r.reason as ReportReason,
        details: r.details,
        status: r.status as ReportStatus,
        createdAt: r.createdAt.toISOString(),
        ...(showReporters ? { reporterId: r.reporterId } : {}),
      })),
    };
  }
}
