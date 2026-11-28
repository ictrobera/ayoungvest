import type {
  ModerationAction,
  PlatformRole,
  ReportReason,
  ReportTargetType,
} from '@ayoungvest/shared';

import type { EventPublisher, Tx, TransactionRunner } from '../../../shared/application/ports.js';
import type { Clock } from '../../../shared/domain/clock.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../../../shared/domain/errors.js';
import type { AuditService } from '../../audit/index.js';
import { canReview, type StaffMember } from '../domain/appeal-rules.js';

import type { AccountEffects } from './accounts.js';
import type { SignedIn } from './ports.js';
import { moderationTarget } from './registry.js';

// Reviewing appeals (PP1.11-S06b; TRS-05, TRS-06; D-e, D-491, D-493). The person who acted never
// decides: a moderator's action → another moderator or an admin; an admin's → another admin; only
// an admin may review their own, when nobody else can ("self-review", audited and listed). An
// overturn reverses the effect: content visible again, the account active again with what the
// restriction hid (unless a later restriction is in force), a warning no longer counted. Projects
// that passed to another admin on a ban stay with them (A-10). The person hears the outcome only.

declare module '../../../shared/application/events.js' {
  interface DomainEventMap {
    AppealDecided: {
      appealId: string;
      actionId: string;
      userId: string;
      decision: 'upheld' | 'overturned';
      reasonCode: ReportReason | null;
      /** An overturned ban whose shared projects passed to another admin (D-493). */
      projectsKept: boolean;
    };
  }
}

export type AppealRow = {
  id: string;
  userId: string;
  message: string;
  status: 'open' | 'upheld' | 'overturned';
  selfReview: boolean;
  decidedBy: string | null;
  reviewDueAt: Date;
  createdAt: Date;
  decidedAt: Date | null;
  action: {
    id: string;
    action: ModerationAction;
    actorId: string;
    actorRole: string;
    targetType: ReportTargetType;
    targetId: string;
    reasonCode: ReportReason | null;
    /** The moderator's reason for the record, and the case (S09a: the decide view, D-505). */
    reason: string;
    caseId: string | null;
    createdAt: Date;
  };
};

export interface AppealReviewRepository {
  list(filter: { status: 'open' | 'decided'; selfReviewOnly?: boolean }): Promise<AppealRow[]>;
  find(id: string): Promise<AppealRow | null>;
  /** False when it was decided meanwhile. */
  decide(
    tx: Tx,
    id: string,
    d: {
      status: 'upheld' | 'overturned';
      by: string;
      reason: string;
      selfReview: boolean;
      at: Date;
    },
  ): Promise<boolean>;
  markReversed(tx: Tx, actionId: string, appealId: string): Promise<void>;
  /** The newest suspension, ban or unsuspension of the person. */
  latestAccountAction(userId: string): Promise<string | null>;
  /** Shared projects passed to another admin because of a ban since `since`. */
  projectsPassedOn(userId: string, since: Date): Promise<boolean>;
  staff(): Promise<StaffMember[]>;
}

const roleOf = (role: string): PlatformRole => (role === 'admin' ? 'admin' : 'moderator');

export class AppealReviewService {
  constructor(
    private readonly deps: {
      appeals: AppealReviewRepository;
      accounts: AccountEffects;
      tx: TransactionRunner;
      events: EventPublisher;
      audit: Pick<AuditService, 'record'>;
      clock: Clock;
    },
  ) {}

  /** Open appeals the viewer may decide (overdue first), or decided ones newest first. */
  async list(viewer: SignedIn, status: 'open' | 'decided') {
    const [rows, staff] = await Promise.all([
      this.deps.appeals.list({ status }),
      this.deps.appeals.staff(),
    ]);
    if (status === 'decided') return rows;
    return rows.filter((row) => this.review(viewer, row, staff).ok);
  }

  selfReviews() {
    return this.deps.appeals.list({ status: 'decided', selfReviewOnly: true });
  }

  async decide(
    viewer: SignedIn,
    appealId: string,
    input: { decision: 'upheld' | 'overturned'; reason: string },
  ) {
    const { appeals, clock } = this.deps;
    const row = await appeals.find(appealId);
    if (!row) throw new NotFoundError();
    if (row.status !== 'open') throw new ConflictError();
    const review = this.review(viewer, row, await appeals.staff());
    if (!review.ok) throw new ForbiddenError();
    const now = clock.now();
    const { action } = row;
    const overturned = input.decision === 'overturned';
    const account = action.action === 'suspend_user' || action.action === 'ban_user';
    const restrictionInForce =
      account && (await appeals.latestAccountAction(row.userId)) === action.id;
    const projectsKept =
      overturned && action.action === 'ban_user'
        ? await appeals.projectsPassedOn(row.userId, action.createdAt)
        : false;

    await this.deps.tx.run(async (tx) => {
      const decided = await appeals.decide(tx, appealId, {
        status: input.decision,
        by: viewer.userId,
        reason: input.reason,
        selfReview: review.selfReview,
        at: now,
      });
      if (!decided) throw new ConflictError();
      if (overturned) {
        await appeals.markReversed(tx, action.id, appealId);
        if (restrictionInForce) await this.deps.accounts.lift(tx, row.userId, true);
        if (action.action === 'hide_content' || action.action === 'remove_content') {
          await this.restore(tx, viewer, action.targetType, action.targetId);
        }
      }
      await this.deps.audit.record(tx, {
        actor: viewer,
        action: `moderation.appeal.${input.decision}`,
        targetType: 'moderation_action',
        targetId: action.id,
        reason: input.reason,
        metadata: { appealId, selfReview: review.selfReview, action: action.action },
      });
      await this.deps.events.publish(tx, {
        type: 'AppealDecided',
        payload: {
          appealId,
          actionId: action.id,
          userId: row.userId,
          decision: input.decision,
          reasonCode: action.reasonCode,
          projectsKept,
        },
      });
    });
    return { selfReview: review.selfReview };
  }

  private review(viewer: SignedIn, row: AppealRow, staff: readonly StaffMember[]) {
    return canReview({
      reviewer: { id: viewer.userId, roles: viewer.roles },
      actorId: row.action.actorId,
      actorRole: roleOf(row.action.actorRole),
      appellantId: row.userId,
      staff,
    });
  }

  /** Content back to visible, if it still exists (the owner may have deleted it). */
  private async restore(tx: Tx, viewer: SignedIn, type: ReportTargetType, id: string) {
    const target = moderationTarget(type);
    if (!target.setStatus || !(await target.facts(id))) return;
    await target.setStatus(tx, id, {
      status: 'visible',
      hiddenBy: null,
      actorId: viewer.userId,
      reason: 'appeal_overturned',
    });
  }
}
