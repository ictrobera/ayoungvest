import {
  REASON_GROUP_OF,
  type CaseActionInput,
  type ModerationAction,
  type ModerationQueue,
  type ReportReason,
  type ReportTargetType,
} from '@ayoungvest/shared';

import type { EventPublisher, Tx, TransactionRunner } from '../../../shared/application/ports.js';
import type { Actor } from '../../../shared/domain/actor.js';
import type { Clock } from '../../../shared/domain/clock.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../../shared/domain/errors.js';
import type { AuditService } from '../../audit/index.js';
import { EFFECTS } from '../domain/effects.js';
import { canAct } from '../domain/hierarchy.js';
import { highestRole } from '../domain/roles.js';
import {
  countingWarnings,
  suggestSuspension,
  windowStart,
  type PastAction,
} from '../domain/warnings.js';

import type { AccountEffects } from './accounts.js';
import type { CaseOutcome, RolesQuery, SignedIn } from './ports.js';
import { moderationTarget } from './registry.js';

// Moderators act on cases (PP1.11-S04a; TRS-04, TRS-06; D-475 to D-477) with a written reason. One
// transaction applies the effect through the item's target, records and audits each action with
// the actor's and owner's roles, closes the case, sets each report's status and publishes
// CaseResolved. P1.10's curator steps on a reported listing close its case the same way. Account
// actions (S05a; D-484, D-485) come from a case or directly, and suspensions end by themselves.

export type CaseRow = {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  targetOwnerId: string | null;
  queue: ModerationQueue;
  status: 'open' | 'resolved';
};

export type NewAction = {
  id: string;
  caseId: string | null;
  actorId: string;
  actorRole: string;
  action: ModerationAction;
  targetType: ReportTargetType;
  targetId: string;
  subjectUserId: string | null;
  subjectRole: string | null;
  reason: string;
  reasonCode: ReportReason | null;
  reasonCategory: string | null;
  suggestionOverrideReason: string | null;
  expiresAt: Date | null;
  createdAt: Date;
};
type Where = { id: string | null; targetType: ReportTargetType; targetId: string };
type Subject = { id: string; roles: readonly string[] };

export interface CaseRepository {
  find(id: string): Promise<CaseRow | null>;
  openFor(tx: Tx, targetType: ReportTargetType, targetId: string): Promise<CaseRow | null>;
  pendingReportIds(caseId: string): Promise<string[]>;
  pastActions(subjectUserId: string, since: Date): Promise<PastAction[]>;
  insertAction(tx: Tx, action: NewAction): Promise<void>;
  resolve(tx: Tx, caseId: string, by: string, at: Date): Promise<boolean>;
  setReportStatus(
    tx: Tx,
    caseId: string,
    status: 'actioned' | 'no_violation' | 'rejected_abusive',
    at: Date,
    only?: readonly string[],
  ): Promise<void>;
  /** Suspensions past their end with no later account action for the person (S05a). */
  endedSuspensions(now: Date, limit: number): Promise<string[]>;
}

/** A P1.10 curator step on a listing (D-475, D-477). */
export type ListingStep = 'hide' | 'unhide' | 'close' | 'archive' | 'mark_checked';
const LISTING_ACTION: Readonly<Record<ListingStep, ModerationAction>> = {
  hide: 'hide_content',
  unhide: 'restore_content',
  close: 'close_listing',
  archive: 'archive_listing',
  mark_checked: 'mark_checked',
};

/** Lifting a suspension is a direct action, not a case's outcome. */
const NOT_ON_CASE: readonly ModerationAction[] = ['unsuspend_user'];
const ON_ACCOUNT: readonly ModerationAction[] = [
  'warn_user',
  'suspend_user',
  'ban_user',
  'unsuspend_user',
];
const DAY_MS = 86_400_000;
/** Actions on the owner, where a suspension suggestion must be followed or declined (D-476). */
const ON_OWNER: readonly ModerationAction[] = ['hide_content', 'remove_content', 'warn_user'];

export class ModerationService {
  constructor(
    private readonly deps: {
      cases: CaseRepository;
      roles: RolesQuery;
      tx: TransactionRunner;
      events: EventPublisher;
      audit: Pick<AuditService, 'record'>;
      clock: Clock;
      newId: () => string;
      /** The warning rules (D-g); not needed for P1.10's curator steps. */
      warnings?: { windowMonths: number; suggestThreshold: number };
      accounts?: AccountEffects;
      maxSuspensionDays?: number;
    },
  ) {}

  /** The warnings that count in the window, and whether the form suggests a suspension (D-g). */
  async warningState(subjectUserId: string, now: Date) {
    const { windowMonths, suggestThreshold } = this.deps.warnings!;
    const past = await this.deps.cases.pastActions(subjectUserId, windowStart(now, windowMonths));
    const warnings = countingWarnings(past, now, windowMonths);
    return { warnings, suggest: suggestSuspension(warnings, suggestThreshold) };
  }

  async act(actor: SignedIn, caseId: string, input: CaseActionInput) {
    const { cases } = this.deps;
    if (NOT_ON_CASE.includes(input.action)) {
      throw new ValidationError({ action: ['NOT_ALLOWED'] });
    }
    const row = await cases.find(caseId);
    if (!row) throw new NotFoundError();
    if (row.status !== 'open') throw new ConflictError();

    const target = moderationTarget(row.targetType);
    // A deleted item keeps its case: the action applies to the record (evidence kept).
    const facts = await target.facts(row.targetId);
    const ownerId = facts?.ownerId ?? row.targetOwnerId;
    const subject = ownerId ? { id: ownerId, roles: await this.deps.roles.rolesOf(ownerId) } : null;
    const steps: ModerationAction[] = input.alsoWarn ? [input.action, 'warn_user'] : [input.action];
    for (const action of steps) {
      const decision = canAct({
        actorId: actor.userId,
        actorRoles: actor.roles,
        action,
        queue: row.queue,
        subject,
      });
      if (!decision.ok) throw new ForbiddenError('FORBIDDEN', { reason: decision.reason });
    }
    const effect = EFFECTS[input.action];
    if (effect.kind === 'content' && !target.setStatus) {
      throw new ValidationError({ action: ['NOT_ALLOWED'] });
    }
    const now = this.deps.clock.now();
    await this.checkOwner(subject, input, now);
    const pending = await cases.pendingReportIds(caseId);
    if (input.abusiveReportIds.some((id) => !pending.includes(id))) {
      throw new ValidationError({ abusiveReportIds: ['NOT_IN_CASE'] });
    }
    const outcome: CaseOutcome =
      input.action === 'dismiss' || input.action === 'restore_content'
        ? 'no_violation'
        : 'action_taken';

    const actionIds: string[] = [];
    await this.deps.tx.run(async (tx) => {
      if (!(await cases.resolve(tx, caseId, actor.userId, now))) throw new ConflictError();
      if (effect.kind === 'content' && facts) {
        await target.setStatus!(tx, row.targetId, {
          status: effect.status,
          hiddenBy: effect.status === 'visible' ? null : 'moderation',
          actorId: actor.userId,
          reason: input.reason,
        });
      }
      await this.applyAccount(tx, subject, input);
      for (const action of steps) {
        actionIds.push(
          await this.record(tx, actor, row, {
            action,
            subject,
            reason: input.reason,
            reasonCode: input.reasonCode,
            suggestionOverrideReason: ON_OWNER.includes(action)
              ? input.suggestionOverrideReason
              : null,
            expiresAt: action === 'suspend_user' ? new Date(input.until!) : null,
            now,
          }),
        );
      }
      await this.closeReports(tx, row, outcome, now, input.abusiveReportIds);
    });
    return { actionIds };
  }

  /** A warning, suspension, ban or unsuspension straight on an account (no case). */
  async actOnUser(actor: SignedIn, userId: string, input: CaseActionInput) {
    if (!ON_ACCOUNT.includes(input.action) || input.alsoWarn || input.abusiveReportIds.length) {
      throw new ValidationError({ action: ['NOT_ALLOWED'] });
    }
    if (!(await this.deps.accounts!.status(userId))) throw new NotFoundError();
    const subject = { id: userId, roles: await this.deps.roles.rolesOf(userId) };
    const decision = canAct({
      actorId: actor.userId,
      actorRoles: actor.roles,
      action: input.action,
      queue: null,
      subject,
    });
    if (!decision.ok) throw new ForbiddenError('FORBIDDEN', { reason: decision.reason });
    return this.onUser(actor, subject, input);
  }

  /**
   * The server command against the only admin (S05b, D-487), whom nobody else may act on: no
   * hierarchy, audited as the system with the operator's note. Refused for anyone else.
   */
  async actAsSystem(userId: string, input: CaseActionInput, operator: string) {
    if (!ON_ACCOUNT.includes(input.action)) throw new ValidationError({ action: ['NOT_ALLOWED'] });
    const roles = await this.deps.roles.rolesOf(userId);
    if (!roles.includes('admin') || (await this.deps.roles.adminCount()) !== 1) {
      throw new ValidationError({ target: ['NOT_ONLY_ADMIN'] });
    }
    return this.onUser('system', { id: userId, roles }, input, operator);
  }

  private async onUser(
    actor: SignedIn | 'system',
    subject: Subject,
    input: CaseActionInput,
    operator?: string,
  ) {
    const now = this.deps.clock.now();
    await this.checkOwner(subject, input, now);
    return this.deps.tx.run(async (tx) => {
      await this.applyAccount(tx, subject, input);
      const where = { id: null, targetType: 'profile' as const, targetId: subject.id };
      const actionId = await this.record(tx, actor, where, {
        ...(operator && { operator }),
        action: input.action,
        subject,
        reason: input.reason,
        reasonCode: input.reasonCode,
        suggestionOverrideReason: input.suggestionOverrideReason,
        expiresAt: input.until ? new Date(input.until) : null,
        now,
      });
      return { actionIds: [actionId] };
    });
  }

  /** Every 15 minutes: ended suspensions lift, by the system (D-484); returns how many. */
  async endSuspensions(limit = 100): Promise<number> {
    const now = this.deps.clock.now();
    const ended = await this.deps.cases.endedSuspensions(now, limit);
    for (const userId of ended) {
      // Signing in after the end already set the account active (P1.1); the content still returns.
      const suspended = (await this.deps.accounts!.status(userId)) === 'suspended';
      const subject = { id: userId, roles: await this.deps.roles.rolesOf(userId) };
      await this.deps.tx.run(async (tx) => {
        await this.deps.accounts!.lift(tx, userId, suspended);
        const where = { id: null, targetType: 'profile' as const, targetId: userId };
        await this.record(tx, 'system', where, {
          action: 'unsuspend_user',
          subject,
          reason: 'suspension_ended',
          reasonCode: null,
          suggestionOverrideReason: null,
          expiresAt: null,
          now,
        });
      });
    }
    return ended.length;
  }

  /** The suggestion check (D-476) and, for account actions, the account's state (D-484). */
  private async checkOwner(subject: Subject | null, input: CaseActionInput, now: Date) {
    if (subject && ON_OWNER.includes(input.action) && input.suggestionOverrideReason === null) {
      if ((await this.warningState(subject.id, now)).suggest) {
        throw new ValidationError({ suggestionOverrideReason: ['REQUIRED'] });
      }
    }
    if (!subject || EFFECTS[input.action].kind !== 'account') return;
    if (input.action === 'suspend_user') {
      const until = new Date(input.until!).getTime();
      const max = now.getTime() + this.deps.maxSuspensionDays! * DAY_MS;
      if (until <= now.getTime() || until > max) {
        throw new ValidationError({ until: ['OUT_OF_RANGE'] });
      }
    }
    // Suspending again extends it; a ban needs an active or suspended account; only a suspended
    // account can be unsuspended.
    const status = await this.deps.accounts!.status(subject.id);
    const allowed =
      input.action === 'unsuspend_user'
        ? status === 'suspended'
        : status === 'active' || status === 'suspended';
    if (!allowed) throw new ConflictError('CONFLICT', { status });
  }

  private async applyAccount(tx: Tx, subject: Subject | null, input: CaseActionInput) {
    if (!subject) return;
    const accounts = this.deps.accounts!;
    if (input.action === 'suspend_user') {
      await accounts.restrict(tx, subject.id, 'suspend', new Date(input.until!));
    } else if (input.action === 'ban_user') {
      await accounts.restrict(tx, subject.id, 'ban', null);
    } else if (input.action === 'unsuspend_user') {
      await accounts.lift(tx, subject.id, true);
    }
  }

  /** A P1.10 curator step closes the listing's open case, if any; its own audit stays (D-475). */
  async closeForListing(
    tx: Tx,
    actor: Actor,
    listingId: string,
    step: ListingStep,
    reason: string | null,
  ): Promise<void> {
    const row = await this.deps.cases.openFor(tx, 'opportunity', listingId);
    if (!row || !actor.userId) return;
    const now = this.deps.clock.now();
    if (!(await this.deps.cases.resolve(tx, row.id, actor.userId, now))) return;
    await this.record(tx, { ...actor, userId: actor.userId }, row, {
      action: LISTING_ACTION[step],
      subject: null,
      reason: reason ?? `opportunity.listing.${step}`,
      reasonCode: null,
      suggestionOverrideReason: null,
      expiresAt: null,
      now,
    });
    const outcome = step === 'unhide' || step === 'mark_checked' ? 'no_violation' : 'action_taken';
    await this.closeReports(tx, row, outcome, now, []);
  }

  private async record(
    tx: Tx,
    actor: SignedIn | 'system',
    row: Where,
    a: Pick<
      NewAction,
      'action' | 'reason' | 'reasonCode' | 'suggestionOverrideReason' | 'expiresAt'
    > & { subject: Subject | null; now: Date; operator?: string },
  ): Promise<string> {
    const id = this.deps.newId();
    const actorRole = actor === 'system' ? 'system' : highestRole(actor.roles);
    const subjectRole = a.subject ? highestRole(a.subject.roles) : null;
    await this.deps.cases.insertAction(tx, {
      id,
      caseId: row.id,
      actorId: actor === 'system' ? 'system' : actor.userId,
      actorRole,
      action: a.action,
      targetType: row.targetType,
      targetId: row.targetId,
      subjectUserId: a.subject?.id ?? null,
      subjectRole,
      reason: a.reason,
      reasonCode: a.reasonCode,
      reasonCategory: a.reasonCode ? REASON_GROUP_OF[a.reasonCode] : null,
      suggestionOverrideReason: a.suggestionOverrideReason,
      expiresAt: a.expiresAt,
      createdAt: a.now,
    });
    await this.deps.audit.record(tx, {
      actor,
      action: `moderation.${row.id ? 'case' : 'account'}.${a.action}`,
      targetType: row.targetType,
      targetId: row.targetId,
      reason: a.reason,
      metadata: {
        caseId: row.id,
        actionId: id,
        actorRole,
        subjectRole,
        reasonCode: a.reasonCode,
        ...(a.suggestionOverrideReason ? { declinedSuggestion: true } : {}),
        ...(a.operator && { operator: a.operator }),
      },
    });
    if (a.subject) {
      await this.deps.events.publish(tx, {
        type: 'ModerationActionTaken',
        payload: {
          actionId: id,
          action: a.action,
          targetType: row.targetType,
          targetId: row.targetId,
          subjectUserId: a.subject.id,
          reasonCode: a.reasonCode,
          bySystem: false,
        },
      });
    }
    return id;
  }

  /** Each pending report gets its status (D-475), then CaseResolved drives the follow-ups. */
  private async closeReports(
    tx: Tx,
    row: CaseRow,
    outcome: CaseOutcome,
    now: Date,
    abusive: readonly string[],
  ) {
    const { cases } = this.deps;
    if (outcome === 'action_taken') {
      await cases.setReportStatus(tx, row.id, 'actioned', now);
    } else {
      await cases.setReportStatus(tx, row.id, 'rejected_abusive', now, abusive);
      await cases.setReportStatus(tx, row.id, 'no_violation', now);
    }
    await this.deps.events.publish(tx, {
      type: 'CaseResolved',
      payload: { caseId: row.id, targetType: row.targetType, targetId: row.targetId, outcome },
    });
  }
}
