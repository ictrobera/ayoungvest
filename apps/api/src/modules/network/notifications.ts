import type { Container } from '../../container.js';
import {
  registerNotificationHandler,
  registerTargetResolver,
  type NotificationCommand,
} from '../notifications/index.js';

import { PrismaConnectionReader } from './infrastructure/prisma-connection.reader.js';

// Network notifications (PP1.5-S03, NOT-01, your P1.5 decisions). Kept out of the network index:
// the notifications module uses the network's block check, so the two indexes can't import each
// other. The composition roots (the module list and the job list) call this once.

let mappersRegistered = false;

export function registerNetworkNotifications(container: Container): void {
  const reader = new PrismaConnectionReader(container.prisma);
  // Links: a request opens the Requests tab; a person opens their profile. Gone → null (P1.4 A-3).
  registerTargetResolver('connection_request', async (ids) => {
    const found = await reader.existingRequests(ids);
    return new Map(ids.map((id) => [id, found.has(id) ? { href: '/network?tab=requests' } : null]));
  });
  registerTargetResolver('user', async (ids) => {
    const found = await reader.activeMembers(ids);
    return new Map(ids.map((id) => [id, found.has(id) ? { href: `/u/${id}` } : null]));
  });

  if (mappersRegistered) return; // one set of handlers, also when the worker runs in-process
  mappersRegistered = true;
  const request = (id: string) => ({ type: 'connection_request', id });

  // A held request (re-sent during the decline cooldown) notifies nobody.
  registerNotificationHandler('ConnectionRequested', ({ payload: p }) =>
    p.held
      ? []
      : [
          {
            kind: 'notify',
            type: 'connection.requested',
            recipientId: p.addresseeId,
            actorId: p.requesterId,
            target: request(p.connectionId),
          },
        ],
  );
  // Accepted: the requester hears it; for crossing requests both do (your decision).
  registerNotificationHandler('ConnectionAccepted', ({ payload: p }) => {
    const accepted = (recipientId: string, actorId: string): NotificationCommand => ({
      kind: 'notify',
      type: 'connection.accepted',
      recipientId,
      actorId,
      target: { type: 'user', id: actorId },
    });
    return [
      accepted(p.requesterId, p.addresseeId),
      ...(p.autoAccepted ? [accepted(p.addresseeId, p.requesterId)] : []),
      { kind: 'mark-read-by-target', userId: p.addresseeId, target: request(p.connectionId) },
    ];
  });
  // Declined: silent for the requester; the recipient's notification is done.
  registerNotificationHandler('ConnectionDeclined', ({ payload: p }) => [
    { kind: 'mark-read-by-target', userId: p.addresseeId, target: request(p.connectionId) },
  ]);
  registerNotificationHandler('ConnectionWithdrawn', ({ payload: p }) => [
    {
      kind: 'retract',
      type: 'connection.requested',
      recipientId: p.addresseeId,
      actorId: p.requesterId,
      target: request(p.connectionId),
    },
  ]);
}
