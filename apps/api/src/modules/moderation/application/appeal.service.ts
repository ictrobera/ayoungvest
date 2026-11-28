import type {
  AppealContextDto,
  CreateAppealInput,
  ModerationAction,
  ReportReason,
} from '@ayoungvest/shared';

import type { Tx, TransactionRunner } from '../../../shared/application/ports.js';
import type { Clock } from '../../../shared/domain/clock.js';
import {
  ConflictError,
  GoneError,
  NotFoundError,
  UnauthenticatedError,
  ValidationError,
} from '../../../shared/domain/errors.js';
import type { AuditService } from '../../audit/index.js';
import { appealReviewDue, canAppeal } from '../domain/appeal-rules.js';

// Making an appeal (PP1.11-S06a; TRS-05; D-e, D-491). The person an action affected appeals it
// once, within APPEAL_WINDOW_DAYS: signed in by the action's id, or signed out with the single-use
// link token a suspension or ban gave them. The appeal waits in its own list with the review
// target; reviewing and deciding it come in S06b. The page shows the action and, for hidden or
// removed content, the version moderators reviewed (read-only).

const DAY_MS = 86_400_000;

export type AppealAction = {
  id: string;
  action: ModerationAction;
  subjectUserId: string | null;
  reasonCode: ReportReason | null;
  expiresAt: Date | null;
  createdAt: Date;
  reversed: boolean;
  caseId: string | null;
};

export interface AppealRepository {
  action(id: string): Promise<AppealAction | null>;
  /** The action behind an unused, unexpired link token. */
  actionForToken(tokenHash: string, now: Date): Promise<AppealAction | null>;
  hasAppeal(actionId: string): Promise<boolean>;
  snapshot(caseId: string): Promise<{ title: string | null; text: string; links: string[] } | null>;
  /** False when someone appealed it first (the unique key) or the token was used meanwhile. */
  insert(
    tx: Tx,
    appeal: {
      id: string;
      actionId: string;
      userId: string;
      message: string;
      reviewDueAt: Date;
      createdAt: Date;
    },
    tokenHash: string | null,
  ): Promise<boolean>;
}

export class AppealService {
  constructor(
    private readonly deps: {
      appeals: AppealRepository;
      tx: TransactionRunner;
      audit: Pick<AuditService, 'record'>;
      clock: Clock;
      newId: () => string;
      hashToken: (raw: string) => string;
      rules: { windowDays: number; reviewTargetDays: number };
    },
  ) {}

  /** The action and its appeal state, for the subject only (others: not found). */
  async context(who: {
    userId: string | null;
    token?: string | undefined;
    actionId?: string | undefined;
  }) {
    const { action, appellantId } = await this.find(who);
    const decision = await this.check(action, appellantId);
    const content = action.action === 'hide_content' || action.action === 'remove_content';
    const dto: AppealContextDto = {
      actionId: action.id,
      action: action.action,
      reasonCode: action.reasonCode,
      createdAt: action.createdAt.toISOString(),
      until: action.action === 'suspend_user' ? (action.expiresAt?.toISOString() ?? null) : null,
      appealableUntil: new Date(
        action.createdAt.getTime() + this.deps.rules.windowDays * DAY_MS,
      ).toISOString(),
      eligible: decision.ok,
      // NOT_YOURS can't reach here: others get 404 above.
      refusal: decision.ok
        ? null
        : decision.reason === 'NOT_YOURS'
          ? 'NOT_APPEALABLE'
          : decision.reason,
      snapshot: content && action.caseId ? await this.deps.appeals.snapshot(action.caseId) : null,
    };
    return dto;
  }

  async create(who: { userId: string | null }, input: CreateAppealInput) {
    const { action, appellantId } = await this.find({ ...who, ...input });
    const decision = await this.check(action, appellantId);
    if (!decision.ok) {
      if (decision.reason === 'ALREADY_APPEALED') throw new ConflictError('ALREADY_APPEALED');
      if (decision.reason === 'WINDOW_CLOSED') throw new GoneError('APPEAL_WINDOW_CLOSED');
      throw new ValidationError({ actionId: [decision.reason] }, 'NOT_APPEALABLE');
    }
    const now = this.deps.clock.now();
    const id = this.deps.newId();
    await this.deps.tx.run(async (tx) => {
      const tokenHash = input.token ? this.deps.hashToken(input.token) : null;
      const inserted = await this.deps.appeals.insert(
        tx,
        {
          id,
          actionId: action.id,
          userId: appellantId,
          message: input.message,
          reviewDueAt: appealReviewDue(now, this.deps.rules.reviewTargetDays),
          createdAt: now,
        },
        tokenHash,
      );
      if (!inserted) throw new ConflictError('ALREADY_APPEALED');
      await this.deps.audit.record(tx, {
        actor: { userId: appellantId, roles: [], emailVerified: true, status: 'active' },
        memberAction: true,
        action: 'moderation.appeal.create',
        targetType: 'moderation_action',
        targetId: action.id,
        metadata: { appealId: id, byToken: tokenHash !== null },
      });
    });
    return { id };
  }

  /** The action: by id for the signed-in subject, or by a valid link token (signed out). */
  private async find(who: {
    userId: string | null;
    token?: string | undefined;
    actionId?: string | undefined;
  }) {
    const { appeals, clock } = this.deps;
    if (who.token) {
      const action = await appeals.actionForToken(this.deps.hashToken(who.token), clock.now());
      if (!action?.subjectUserId)
        throw new ValidationError({ token: ['TOKEN_INVALID'] }, 'TOKEN_INVALID');
      return { action, appellantId: action.subjectUserId };
    }
    if (!who.userId) throw new UnauthenticatedError();
    const action = who.actionId ? await appeals.action(who.actionId) : null;
    if (!action || action.subjectUserId !== who.userId) throw new NotFoundError();
    return { action, appellantId: who.userId };
  }

  private async check(action: AppealAction, appellantId: string) {
    return canAppeal({
      action: action.action,
      actionAt: action.createdAt,
      subjectUserId: action.subjectUserId,
      appellantId,
      alreadyAppealed: await this.deps.appeals.hasAppeal(action.id),
      reversed: action.reversed,
      now: this.deps.clock.now(),
      windowDays: this.deps.rules.windowDays,
    });
  }
}
