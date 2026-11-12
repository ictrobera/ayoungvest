import type { EventPublisher, TransactionRunner } from '../../../shared/application/ports.js';
import type { Clock } from '../../../shared/domain/clock.js';
import type { CachedBlockQuery } from '../../network/index.js';
import type { TeamItemRules } from '../domain/team-items.js';

import type { TeamMembersRepository } from './team-members-ports.js';
import type { TeamRepository } from './team-ports.js';

// The daily join-request job (PP1.7-S04, D-e): the owner and admins are reminded once, 3 days
// before a request expires; the requester is told when it expired with no response, and its key is
// released (A-2); answered and expired requests leave the history after 90 days. Each row is marked
// before its event is written, in one transaction, so a rerun never notifies twice.

const DAY_MS = 86_400_000;
const BATCH = 200;

export class JoinMaintenanceService {
  constructor(
    private readonly deps: {
      team: TeamRepository;
      invitations: TeamMembersRepository;
      blocks: CachedBlockQuery;
      tx: TransactionRunner;
      events: EventPublisher;
      clock: Clock;
      rules: TeamItemRules;
    },
  ) {}

  private ago(days: number) {
    return new Date(this.deps.clock.now().getTime() - days * DAY_MS);
  }

  /** The owner and admins who may see the request (A-3). */
  private async deciders(projectId: string, userId: string) {
    const blocked = await this.deps.blocks.blockedIdsFor(userId);
    return (await this.deps.team.deciders(null, projectId)).filter((id) => !blocked.has(id));
  }

  /** PP1.7-S05: the invitee is told once that an invitation expired; its key is released (A-2). */
  private async expireInvitations(): Promise<{ expired: number; deleted: number }> {
    const { invitations, tx, events, clock, rules } = this.deps;
    let expired = 0;
    const due = await invitations.invitationsExpiredUnnotified(
      this.ago(rules.invitationExpiryDays),
      BATCH,
    );
    for (const r of due) {
      await tx.run(async (t) => {
        if (!(await invitations.markInvitationExpired(t, r.id, clock.now()))) return;
        await events.publish(t, {
          type: 'ProjectInvitationExpired',
          payload: {
            invitationId: r.id,
            projectId: r.projectId,
            inviteeId: r.inviteeId,
            inviterId: r.invitedBy,
            permission: r.permission,
          },
        });
        expired += 1;
      });
    }
    const deleted = await invitations.deleteInvitationHistory(
      this.ago(rules.historyDays),
      this.ago(rules.invitationExpiryDays + rules.historyDays),
      BATCH,
    );
    return { expired, deleted };
  }

  async run(): Promise<{
    reminded: number;
    expired: number;
    deleted: number;
    invitations: { expired: number; deleted: number };
  }> {
    const { team, tx, events, clock, rules } = this.deps;
    const expiry = rules.joinExpiryDays;
    let reminded = 0;
    let expired = 0;
    const due = await team.reminderDue(
      this.ago(expiry),
      this.ago(expiry - rules.reminderDays),
      BATCH,
    );
    for (const r of due) {
      const payload = {
        requestId: r.id,
        projectId: r.projectId,
        userId: r.userId,
        deciderIds: await this.deciders(r.projectId, r.userId),
      };
      await tx.run(async (t) => {
        if (!(await team.markReminded(t, r.id, clock.now()))) return;
        await events.publish(t, { type: 'ProjectJoinRequestExpiring', payload });
        reminded += 1;
      });
    }
    for (const r of await team.expiredUnnotified(this.ago(expiry), BATCH)) {
      const payload = {
        requestId: r.id,
        projectId: r.projectId,
        userId: r.userId,
        deciderIds: await this.deciders(r.projectId, r.userId),
      };
      await tx.run(async (t) => {
        if (!(await team.markExpired(t, r.id, clock.now()))) return;
        await events.publish(t, { type: 'ProjectJoinRequestExpired', payload });
        expired += 1;
      });
    }
    const deleted = await team.deleteHistory(
      this.ago(rules.historyDays),
      this.ago(expiry + rules.historyDays),
      BATCH,
    );
    return { reminded, expired, deleted, invitations: await this.expireInvitations() };
  }
}
