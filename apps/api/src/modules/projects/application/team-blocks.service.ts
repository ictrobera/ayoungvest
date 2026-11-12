import type { EventPublisher, TransactionRunner } from '../../../shared/application/ports.js';
import type { Clock } from '../../../shared/domain/clock.js';

import type { OwnershipRepository } from './ownership-ports.js';
import type { TeamMembersRepository } from './team-members-ports.js';
import type { TeamRepository } from './team-ports.js';

// Blocks inside teams (PP1.7-S07, TRS-02, D-d, D-b). Membership never changes because of a block:
// both stay on the team. What closes, silently: the blocked person's pending join requests on
// projects the blocker owns, invitations either one sent the other, and ownership offers between
// them. Their notices are taken back; nobody is told.

export class TeamBlocksService {
  constructor(
    private readonly deps: {
      requests: TeamRepository;
      invitations: TeamMembersRepository;
      offers: OwnershipRepository;
      tx: TransactionRunner;
      events: EventPublisher;
      clock: Clock;
    },
  ) {}

  async onBlocked(blockerId: string, blockedId: string): Promise<void> {
    const { requests, invitations, offers, tx, events, clock } = this.deps;
    await tx.run(async (t) => {
      const now = clock.now();
      const asked = await requests.pendingRequestsToOwner(t, blockerId, blockedId);
      for (const r of asked) {
        await requests.closeRequests(t, [r.id], now, 'blocked');
        await events.publish(t, {
          type: 'ProjectJoinRequestsClosed',
          payload: {
            projectId: r.projectId,
            requests: [{ requestId: r.id, userId: r.userId }],
            deciderIds: await requests.deciders(t, r.projectId),
            silent: true,
          },
        });
      }
      for (const i of await invitations.pendingInvitationsBetween(t, blockerId, blockedId)) {
        await invitations.answerInvitation(t, i.id, 'revoked', now);
        await events.publish(t, {
          type: 'ProjectInvitationRevoked',
          payload: {
            invitationId: i.id,
            projectId: i.projectId,
            inviteeId: i.inviteeId,
            inviterId: i.invitedBy,
            permission: i.permission,
          },
        });
      }
      for (const o of await offers.pendingOffersBetween(t, blockerId, blockedId)) {
        if (!(await offers.setStatus(t, o.id, 'cancelled', now))) continue;
        await events.publish(t, {
          type: 'ProjectOwnershipOfferCancelled',
          payload: {
            offerId: o.id,
            projectId: o.projectId,
            fromUserId: o.fromUserId,
            toUserId: o.toUserId,
            silent: true,
          },
        });
      }
    });
  }
}
