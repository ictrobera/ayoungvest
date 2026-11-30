import type { OwnershipOfferDto } from '@ayoungvest/shared';

import type { EventPublisher, Tx, TransactionRunner } from '../../../shared/application/ports.js';
import type { Actor } from '../../../shared/domain/actor.js';
import type { Clock } from '../../../shared/domain/clock.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../../../shared/domain/errors.js';
import type { AuditService } from '../../audit/index.js';
import type { CachedBlockQuery } from '../../network/index.js';
import { expiresAt, isOpen, type TeamItemRules } from '../domain/team-items.js';
import { canReceiveOwnership, team } from '../domain/team.policy.js';

import type { OfferListRow, OfferRow, OwnershipRepository } from './ownership-ports.js';
import type { ProjectRepository } from './ports.js';
import type { TeamMembersRepository } from './team-members-ports.js';

// Ownership offers (PP1.7-S06, D-c, A-7). Nothing changes until the offered teammate accepts;
// then the old owner becomes an admin. Both steps need a recent password re-entry (routes). One
// open offer per project; it expires after 14 days. The transfer is audited (role `member`, A-5)
// and recorded as a `team` revision. Account deletion (P1.12) uses the system path below.

export type OfferEvent = {
  offerId: string;
  projectId: string;
  fromUserId: string;
  toUserId: string;
};

declare module '../../../shared/application/events.js' {
  interface DomainEventMap {
    ProjectOwnershipOffered: OfferEvent;
    ProjectOwnershipOfferCancelled: OfferEvent & { silent: boolean };
    ProjectOwnershipAccepted: OfferEvent;
    ProjectOwnershipDeclined: OfferEvent;
    ProjectOwnershipOfferExpired: OfferEvent;
    /** A teammate was banned (PP1.11-S05b, D-487); `newOwnerId` when the project passed to them. */
    ProjectMemberBanned: { projectId: string; userId: string; newOwnerId: string | null };
  }
}

const DAY_MS = 86_400_000;
const BATCH = 200;
const offerEvent = (r: OfferRow): OfferEvent => ({
  offerId: r.id,
  projectId: r.projectId,
  fromUserId: r.fromUserId,
  toUserId: r.toUserId,
});

export class OwnershipService {
  constructor(
    private readonly deps: {
      offers: OwnershipRepository;
      members: TeamMembersRepository;
      projects: ProjectRepository;
      blocks: CachedBlockQuery;
      audit: AuditService;
      tx: TransactionRunner;
      events: EventPublisher;
      clock: Clock;
      newId: () => string;
      rules: TeamItemRules;
    },
  ) {}

  private ago(days: number) {
    return new Date(this.deps.clock.now().getTime() - days * DAY_MS);
  }

  private async owner(t: Tx, actor: Actor, id: string) {
    const project = await this.deps.projects.lockAndRead(t, id);
    const permission = project
      ? ((await this.deps.projects.memberships(actor.userId!, [id])).get(id) ?? null)
      : null;
    if (!project || project.deletedAt || !permission) throw new NotFoundError('PROJECT_NOT_FOUND');
    if (!team.offerOwnership(permission)) throw new ForbiddenError();
    return project;
  }

  async offer(actor: Actor, id: string, toUserId: string) {
    const { offers, members, blocks, tx, events, clock, newId, rules } = this.deps;
    return tx.run(async (t) => {
      await this.owner(t, actor, id);
      const target = await members.member(t, id, toUserId);
      if (!target || (await blocks.blockedEither(actor.userId!, toUserId))) {
        throw new NotFoundError('MEMBER_NOT_FOUND');
      }
      const eligible = canReceiveOwnership({
        permission: target.permission,
        emailVerified: true,
        active: await members.isInvitable(toUserId), // verified and active
      });
      if (!eligible) throw new ConflictError('NOT_ELIGIBLE_FOR_OWNERSHIP');
      const now = clock.now();
      if ((await offers.pendingOffers(t, id)).some((o) => isOpen('offer', o, now, rules))) {
        throw new ConflictError('OFFER_PENDING');
      }
      await offers.releaseExpiredKey(t, id, this.ago(rules.offerExpiryDays));
      const row: OfferRow = {
        id: newId(),
        projectId: id,
        fromUserId: actor.userId!,
        toUserId,
        status: 'pending',
        createdAt: now,
        respondedAt: null,
      };
      await offers.insertOffer(t, { ...row, activeKey: id });
      await events.publish(t, { type: 'ProjectOwnershipOffered', payload: offerEvent(row) });
      return { id: row.id };
    });
  }

  private dto(r: OfferListRow, publicUrl: (key: string) => string): OwnershipOfferDto {
    const p = (x: OfferListRow['from']) => ({
      id: x.id,
      displayName: x.displayName,
      avatarUrl: x.avatarKey ? publicUrl(x.avatarKey) : null,
    });
    return {
      id: r.id,
      project: r.project,
      from: p(r.from),
      to: p(r.to),
      createdAt: r.createdAt.toISOString(),
      expiresAt: expiresAt('offer', r, this.deps.rules).toISOString(),
    };
  }

  /** The project's open offer, for the owner. */
  async current(actor: Actor, id: string, publicUrl: (key: string) => string) {
    const permission = (await this.deps.projects.memberships(actor.userId!, [id])).get(id);
    if (!permission) throw new NotFoundError('PROJECT_NOT_FOUND');
    if (!team.offerOwnership(permission)) throw new ForbiddenError();
    const [row] = await this.deps.offers.openOffers(
      { projectId: id },
      this.ago(this.deps.rules.offerExpiryDays),
    );
    return row ? this.dto(row, publicUrl) : null;
  }

  /** Offers waiting for me (the inbox, with invitations). */
  async mine(actor: Actor, publicUrl: (key: string) => string) {
    const rows = await this.deps.offers.openOffers(
      { toUserId: actor.userId! },
      this.ago(this.deps.rules.offerExpiryDays),
    );
    return rows.map((r) => this.dto(r, publicUrl));
  }

  async cancel(actor: Actor, id: string, offerId: string) {
    const { offers, tx, events, clock, rules } = this.deps;
    await tx.run(async (t) => {
      await this.owner(t, actor, id);
      const row = await offers.findOffer(t, offerId);
      if (!row || row.projectId !== id || !isOpen('offer', row, clock.now(), rules)) {
        throw new NotFoundError('OFFER_NOT_FOUND');
      }
      await offers.setStatus(t, row.id, 'cancelled', clock.now());
      await events.publish(t, {
        type: 'ProjectOwnershipOfferCancelled',
        payload: { ...offerEvent(row), silent: false },
      });
    });
  }

  /** The recipient's open offer, still valid: they are on the team and the sender still owns it. */
  private async recipient(t: Tx, actor: Actor, offerId: string) {
    const { offers, projects, members, clock, rules } = this.deps;
    const row = await offers.findOffer(t, offerId);
    if (!row || row.toUserId !== actor.userId || !isOpen('offer', row, clock.now(), rules)) {
      throw new NotFoundError('OFFER_NOT_FOUND');
    }
    const project = await projects.lockAndRead(t, row.projectId);
    if (
      !project ||
      project.deletedAt ||
      project.ownerId !== row.fromUserId ||
      !(await members.member(t, row.projectId, row.toUserId))
    ) {
      throw new NotFoundError('OFFER_NOT_FOUND');
    }
    return row;
  }

  async accept(actor: Actor, offerId: string) {
    const { offers, tx, events, clock } = this.deps;
    return tx.run(async (t) => {
      const row = await this.recipient(t, actor, offerId);
      await offers.transfer(t, row.projectId, row.fromUserId, row.toUserId);
      await offers.setStatus(t, row.id, 'accepted', clock.now());
      await this.record(t, actor, row.projectId, row.fromUserId, row.toUserId, { offerId: row.id });
      await events.publish(t, { type: 'ProjectOwnershipAccepted', payload: offerEvent(row) });
      return { projectId: row.projectId };
    });
  }

  /** Declining by the recipient: the offer reads "cancelled"; the owner is told. */
  async decline(actor: Actor, offerId: string) {
    const { offers, tx, events, clock } = this.deps;
    await tx.run(async (t) => {
      const row = await this.recipient(t, actor, offerId);
      await offers.setStatus(t, row.id, 'cancelled', clock.now());
      await events.publish(t, { type: 'ProjectOwnershipDeclined', payload: offerEvent(row) });
    });
  }

  /**
   * Silent cancellation when the recipient leaves or is removed, or when the owner and the
   * recipient block each other (D-c edge cases); nobody is told.
   */
  async cancelSilently(projectId: string, toUserId: string) {
    const { offers, tx, events, clock } = this.deps;
    await tx.run(async (t) => {
      for (const row of await offers.pendingOffersTo(t, projectId, toUserId)) {
        if (!(await offers.setStatus(t, row.id, 'cancelled', clock.now()))) continue;
        await events.publish(t, {
          type: 'ProjectOwnershipOfferCancelled',
          payload: { ...offerEvent(row), silent: true },
        });
      }
    });
  }

  /** Daily job: offers past 14 days expire; both sides are told (D-c). */
  async expire(): Promise<number> {
    const { offers, tx, events, clock, rules } = this.deps;
    let expired = 0;
    for (const row of await offers.expiredOffers(this.ago(rules.offerExpiryDays), BATCH)) {
      await tx.run(async (t) => {
        if (!(await offers.setStatus(t, row.id, 'expired', clock.now()))) return;
        await events.publish(t, { type: 'ProjectOwnershipOfferExpired', payload: offerEvent(row) });
        expired += 1;
      });
    }
    return expired;
  }

  /**
   * Account deletion (P1.12, D-c): the longest-serving admin becomes the owner (audited as the
   * system); with no admin, a published project is archived and the team told. Open offers end.
   * A ban (PP1.11-S05b, D-487) uses the same path and leaves drafts without an admin as they are;
   * a deleted account's (PP1.12-S02b1, D-525) pass to the longest-serving member instead.
   */
  async systemTransferOnAccountDeletion(
    projectId: string,
    ownerId: string,
    reason: 'account_deletion' | 'account_ban' = 'account_deletion',
  ): Promise<'transferred' | 'archived' | 'unchanged'> {
    return this.deps.tx.run((t) => this.systemTransferIn(t, projectId, ownerId, reason));
  }

  /** The same inside the caller's transaction (the account purge runs in its own). */
  async systemTransferIn(
    t: Tx,
    projectId: string,
    ownerId: string,
    reason: 'account_deletion' | 'account_ban',
  ): Promise<'transferred' | 'archived' | 'unchanged'> {
    const { offers, projects, events, clock } = this.deps;
    const project = await projects.lockAndRead(t, projectId);
    if (!project || project.deletedAt || project.ownerId !== ownerId) return 'unchanged';
    for (const row of await offers.pendingOffers(t, projectId)) {
      await offers.setStatus(t, row.id, 'cancelled', clock.now());
    }
    const heir =
      (await offers.longestServingAdmin(t, projectId)) ??
      (reason === 'account_deletion' && project.status !== 'published'
        ? await offers.longestServingMember(t, projectId, ownerId)
        : null);
    if (heir) {
      await offers.transfer(t, projectId, ownerId, heir);
      await this.record(t, 'system', projectId, ownerId, heir, { reason });
      return 'transferred';
    }
    if (project.status !== 'published') return 'unchanged';
    await projects.setPublishState(t, projectId, { status: 'archived' }, clock.now());
    await events.publish(t, {
      type: 'ProjectArchived',
      payload: { projectId, actorId: ownerId, teamIds: await projects.teamIds(t, projectId) },
    });
    return 'archived';
  }

  private async record(
    t: Tx,
    actor: Actor | 'system',
    projectId: string,
    from: string,
    to: string,
    extra: Record<string, string>,
  ) {
    await this.deps.audit.record(t, {
      actor,
      action: 'project.ownership.transferred',
      targetType: 'project',
      targetId: projectId,
      metadata: { from, to, ...extra },
      memberAction: true,
    });
    await this.deps.projects.appendRevision(t, {
      id: this.deps.newId(),
      projectId,
      editorId: actor === 'system' ? from : actor.userId!,
      section: 'team',
      changedFields: { owner: { before: from, after: to } },
      at: this.deps.clock.now(),
    });
  }
}
