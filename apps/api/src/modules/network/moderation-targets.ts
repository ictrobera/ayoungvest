import type { Container } from '../../container.js';
import { asPrismaTx } from '../../shared/infrastructure/prisma.js';
import { registerAccountContent, registerModerationTarget } from '../moderation/index.js';

// Connection-request notes as moderation targets (PP1.11-S02a; TRS-01; D-456, D-457). Only the
// person the request was sent to may report the note, while the request is in their incoming list
// (pending, not held, not expired; P1.5). Its moderation status since S02c. Outside the network
// index to avoid a cycle.

const DAY_MS = 86_400_000;

export function registerNetworkModerationTargets(container: Container): void {
  const { prisma, clock, config } = container;
  const find = (id: string) => prisma.connection.findFirst({ where: { id, note: { not: null } } });

  registerModerationTarget('connection_request_note', {
    async facts(id) {
      const row = await find(id);
      return row && { ownerId: row.requesterId, status: row.noteStatus };
    },
    async canReport(viewer, id) {
      const row = await find(id);
      const since = clock.now().getTime() - config.CONNECTION_REQUEST_EXPIRY_DAYS * DAY_MS;
      return (
        !!row &&
        row.addresseeId === viewer.userId &&
        row.status === 'pending' &&
        !row.held &&
        row.createdAt.getTime() > since
      );
    },
    async snapshot(id) {
      const row = await find(id);
      return row?.note ? { title: null, text: row.note, links: [], images: [] } : null;
    },
    async setStatus(tx, id, change) {
      await asPrismaTx(tx).connection.update({
        where: { id },
        data: { noteStatus: change.status },
      });
    },
  });

  // A ban withdraws the person's pending connection requests, sent and received, silently
  // (S05b, D-487); a suspension keeps them.
  registerAccountContent('network', {
    async hide(tx, userId, kind) {
      if (kind === 'suspend') return; // a ban or a deletion (PP1.12-S03a)
      await asPrismaTx(tx).connection.updateMany({
        where: { status: 'pending', OR: [{ requesterId: userId }, { addresseeId: userId }] },
        data: { status: 'withdrawn', respondedAt: clock.now() },
      });
    },
    restore: async () => {},
  });
}
