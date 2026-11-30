import type { Container } from '../../container.js';
import type { Actor } from '../../shared/domain/actor.js';
import {
  registerNotificationHandler,
  registerTargetResolver,
  type NotificationCommand,
} from '../notifications/index.js';

import type { JoinEventPayload } from './application/join-request.service.js';
import type { OfferEvent } from './application/ownership.service.js';
import type { ProjectTeamEvent } from './application/project-lifecycle.service.js';

import { projectVisibilityQuery } from './index.js';

type JoinEvent = { payload: JoinEventPayload };

// Project notifications (PP1.6-S06, D-302 A-7): archive, delete and restore tell everyone on the
// team except whoever did it. Join requests (PP1.7-S02). A project notification links to the
// project while the reader may see it.

let mappersRegistered = false;

const toTeam =
  (type: 'project.archived' | 'project.deleted' | 'project.restored') =>
  ({ payload: p }: { payload: ProjectTeamEvent }): NotificationCommand[] =>
    p.teamIds
      .filter((userId) => userId !== p.actorId)
      .map((recipientId) => ({
        kind: 'notify',
        type,
        recipientId,
        actorId: p.actorId,
        target: { type: 'project', id: p.projectId },
      }));

export function registerProjectNotifications(container: Container): void {
  const visibility = projectVisibilityQuery(container);
  registerTargetResolver('project', async (ids, viewerId) => {
    // The reader of a notification is a signed-in member.
    const reader: Actor = { userId: viewerId, roles: [], emailVerified: true, status: 'active' };
    const visible = await visibility.visibleProjectIds(reader, ids);
    return new Map(ids.map((id) => [id, visible.has(id) ? { href: `/projects/${id}` } : null]));
  });
  // An invitation opens the invitee's invitations page while it is theirs (PP1.7-S05).
  registerTargetResolver('invitation', async (ids, viewerId) => {
    const rows = await container.prisma.projectInvitation.findMany({
      where: { id: { in: [...ids] }, inviteeId: viewerId, project: { deletedAt: null } },
      select: { id: true },
    });
    const found = new Set(rows.map((r) => r.id));
    return new Map(ids.map((id) => [id, found.has(id) ? { href: '/invitations' } : null]));
  });
  // An ownership offer opens the recipient's invitations page while it is theirs (PP1.7-S06).
  registerTargetResolver('ownership_offer', async (ids, viewerId) => {
    const rows = await container.prisma.projectOwnershipOffer.findMany({
      where: { id: { in: [...ids] }, toUserId: viewerId, project: { deletedAt: null } },
      select: { id: true },
    });
    const found = new Set(rows.map((r) => r.id));
    return new Map(ids.map((id) => [id, found.has(id) ? { href: '/invitations' } : null]));
  });
  // A join request opens the team's requests panel (PP1.7); gone or no longer deciding → null.
  registerTargetResolver('join_request', async (ids, viewerId) => {
    const rows = await container.prisma.projectJoinRequest.findMany({
      where: {
        id: { in: [...ids] },
        project: {
          deletedAt: null,
          members: { some: { userId: viewerId, permission: { in: ['owner', 'admin'] } } },
        },
      },
      select: { id: true, projectId: true },
    });
    const found = new Map(rows.map((r) => [r.id, r.projectId]));
    return new Map(
      ids.map((id) => {
        const projectId = found.get(id);
        return [id, projectId ? { href: `/projects/${projectId}/team?tab=requests` } : null];
      }),
    );
  });
  if (mappersRegistered) return;
  mappersRegistered = true;
  registerNotificationHandler('ProjectArchived', toTeam('project.archived'));
  registerNotificationHandler('ProjectDeleted', toTeam('project.deleted'));
  registerNotificationHandler('ProjectRestored', toTeam('project.restored'));
  // A banned teammate (PP1.11-S05b, D-487): the owners and admins hear, never the reason or name.
  // A deleted account's shared project passed to the reader (PP1.12-S03c, D-525): the new owner only.
  registerNotificationHandler('ProjectOwnerAccountDeleted', ({ payload: p }) => [
    {
      kind: 'notify',
      type: 'project.ownership_inherited',
      recipientId: p.newOwnerId,
      target: { type: 'project', id: p.projectId },
    },
  ]);
  registerNotificationHandler('ProjectMemberBanned', async ({ payload: p }) => {
    const deciders = await container.prisma.projectMember.findMany({
      where: {
        projectId: p.projectId,
        permission: { in: ['owner', 'admin'] },
        userId: { not: p.userId },
      },
      select: { userId: true },
    });
    return deciders.map(({ userId }) => ({
      kind: 'notify' as const,
      type:
        userId === p.newOwnerId
          ? ('project.member_restricted_owner' as const)
          : ('project.member_restricted' as const),
      recipientId: userId,
      target: { type: 'project', id: p.projectId },
    }));
  });

  // Join requests (PP1.7-S02, PRJ-10, D-b, A-3): the deciders hear of a request (not those in a
  // block with the requester); the answer goes to the requester without naming who gave it.
  const request = (id: string) => ({ type: 'join_request', id });
  const done = ({ payload: p }: JoinEvent): NotificationCommand[] =>
    p.deciderIds.map((userId) => ({
      kind: 'mark-read-by-target',
      userId,
      target: request(p.requestId),
    }));
  registerNotificationHandler('ProjectJoinRequested', ({ payload: p }) =>
    p.deciderIds.map((recipientId) => ({
      kind: 'notify',
      type: 'project.join_requested',
      recipientId,
      actorId: p.userId,
      target: request(p.requestId),
    })),
  );
  const answer =
    (type: 'project.join_accepted' | 'project.join_declined') => (event: JoinEvent) => [
      {
        kind: 'notify' as const,
        type,
        recipientId: event.payload.userId,
        target: { type: 'project', id: event.payload.projectId },
      },
      ...done(event),
    ];
  registerNotificationHandler('ProjectJoinAccepted', answer('project.join_accepted'));
  registerNotificationHandler('ProjectJoinDeclined', answer('project.join_declined'));
  // PP1.7-S04: closures, the owner's reminder and the expiry notice (D-b, D-e, D-g).
  registerNotificationHandler('ProjectJoinRequestsClosed', ({ payload: p }) =>
    p.requests.flatMap((r): NotificationCommand[] => [
      ...(p.silent
        ? []
        : [
            {
              kind: 'notify' as const,
              type: 'project.join_request_closed' as const,
              recipientId: r.userId,
              target: { type: 'project', id: p.projectId },
            },
          ]),
      ...p.deciderIds.map((userId) => ({
        kind: 'mark-read-by-target' as const,
        userId,
        target: request(r.requestId),
      })),
    ]),
  );
  registerNotificationHandler('ProjectJoinRequestExpiring', ({ payload: p }) =>
    p.deciderIds.map((recipientId) => ({
      kind: 'notify',
      type: 'project.join_request_expiring',
      recipientId,
      actorId: p.userId,
      target: request(p.requestId),
    })),
  );
  registerNotificationHandler('ProjectJoinRequestExpired', (event) => [
    {
      kind: 'notify',
      type: 'project.join_request_expired',
      recipientId: event.payload.userId,
      target: { type: 'project', id: event.payload.projectId },
    },
    ...done(event),
  ]);
  // Invitations and members (PP1.7-S05; A-4: declining tells nobody).
  const invitation = (id: string) => ({ type: 'invitation', id });
  const project = (id: string) => ({ type: 'project', id });
  registerNotificationHandler('ProjectInvitationCreated', ({ payload: p }) => [
    {
      kind: 'notify',
      type: 'project.invited',
      recipientId: p.inviteeId,
      actorId: p.inviterId,
      target: invitation(p.invitationId),
      data: { role: p.permission },
    },
  ]);
  registerNotificationHandler('ProjectInvitationRevoked', ({ payload: p }) => [
    {
      kind: 'retract',
      type: 'project.invited',
      recipientId: p.inviteeId,
      actorId: p.inviterId,
      target: invitation(p.invitationId),
    },
  ]);
  registerNotificationHandler('ProjectInvitationAnswered', ({ payload: p }) => [
    { kind: 'mark-read-by-target', userId: p.inviteeId, target: invitation(p.invitationId) },
  ]);
  registerNotificationHandler('ProjectInvitationExpired', ({ payload: p }) => [
    {
      kind: 'notify',
      type: 'project.invitation_expired',
      recipientId: p.inviteeId,
      target: project(p.projectId),
    },
    { kind: 'mark-read-by-target', userId: p.inviteeId, target: invitation(p.invitationId) },
  ]);
  registerNotificationHandler('ProjectMemberRoleChanged', ({ payload: p }) => [
    {
      kind: 'notify',
      type: 'project.role_changed',
      recipientId: p.userId,
      actorId: p.actorId,
      target: project(p.projectId),
      data: { role: p.permission },
    },
  ]);
  registerNotificationHandler('ProjectMemberRemoved', ({ payload: p }) =>
    p.left
      ? []
      : [
          {
            kind: 'notify',
            type: 'project.member_removed',
            recipientId: p.userId,
            actorId: p.actorId,
            target: project(p.projectId),
          },
        ],
  );
  // Ownership offers (PP1.7-S06, D-c).
  const offer = (id: string) => ({ type: 'ownership_offer', id });
  registerNotificationHandler('ProjectOwnershipOffered', ({ payload: p }) => [
    {
      kind: 'notify',
      type: 'project.ownership_offered',
      recipientId: p.toUserId,
      actorId: p.fromUserId,
      target: offer(p.offerId),
    },
  ]);
  registerNotificationHandler('ProjectOwnershipOfferCancelled', ({ payload: p }) => [
    {
      kind: 'retract',
      type: 'project.ownership_offered',
      recipientId: p.toUserId,
      actorId: p.fromUserId,
      target: offer(p.offerId),
    },
  ]);
  const toOwner =
    (type: 'project.ownership_accepted' | 'project.ownership_declined') =>
    ({ payload: p }: { payload: OfferEvent }): NotificationCommand[] => [
      {
        kind: 'notify',
        type,
        recipientId: p.fromUserId,
        actorId: p.toUserId,
        target: project(p.projectId),
      },
      { kind: 'mark-read-by-target', userId: p.toUserId, target: offer(p.offerId) },
    ];
  registerNotificationHandler('ProjectOwnershipAccepted', toOwner('project.ownership_accepted'));
  registerNotificationHandler('ProjectOwnershipDeclined', toOwner('project.ownership_declined'));
  registerNotificationHandler('ProjectOwnershipOfferExpired', ({ payload: p }) => [
    ...[p.fromUserId, p.toUserId].map((recipientId) => ({
      kind: 'notify' as const,
      type: 'project.ownership_offer_expired' as const,
      recipientId,
      target: project(p.projectId),
    })),
    { kind: 'mark-read-by-target', userId: p.toUserId, target: offer(p.offerId) },
  ]);
  registerNotificationHandler('ProjectJoinWithdrawn', ({ payload: p }) =>
    p.deciderIds.map((recipientId) => ({
      kind: 'retract',
      type: 'project.join_requested',
      recipientId,
      actorId: p.userId,
      target: request(p.requestId),
    })),
  );
}
