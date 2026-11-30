import type { Container } from '../../container.js';
import { asPrismaTx } from '../../shared/infrastructure/prisma.js';
import { displayNames, iso, registerEraser, registerExporter } from '../privacy/index.js';

// The network's part in account deletion and export (PP1.12-S02a; PRF-08, PRF-09). Connections in
// both directions, the request log, follows by the person and of the person, and blocks either way
// are deleted. The export lists connections, follows and the blocks the person made, others by the
// name they saw; who blocked them is someone else's data and is not exported. Outside the network
// index to avoid a cycle with privacy.

export const NETWORK_MODELS = ['Connection', 'ConnectionRequestLog', 'Follow', 'Block'];

const either = (userId: string) => ({ OR: [{ requesterId: userId }, { addresseeId: userId }] });
const followsOf = (userId: string) => ({
  OR: [{ followerId: userId }, { targetType: 'user' as const, targetId: userId }],
});
const blocksOf = (userId: string) => ({ OR: [{ blockerId: userId }, { blockedId: userId }] });

export function registerNetworkPrivacy(container: Container): void {
  const { prisma } = container;

  registerEraser('network', {
    models: NETWORK_MODELS,
    order: 30,
    async plan(userId) {
      const [connections, follows, blocks] = await Promise.all([
        prisma.connection.count({ where: either(userId) }),
        prisma.follow.count({ where: followsOf(userId) }),
        prisma.block.count({ where: blocksOf(userId) }),
      ]);
      return { module: 'network', deleted: { connections, follows, blocks }, kept: {} };
    },
    async erase(tx, userId) {
      const db = asPrismaTx(tx);
      await db.connection.deleteMany({ where: either(userId) });
      await db.connectionRequestLog.deleteMany({ where: { requesterId: userId } });
      await db.follow.deleteMany({ where: followsOf(userId) });
      await db.block.deleteMany({ where: blocksOf(userId) });
    },
  });

  registerExporter({
    module: 'network',
    async export(userId) {
      const [connections, follows, blocks] = await Promise.all([
        prisma.connection.findMany({ where: either(userId), orderBy: { createdAt: 'asc' } }),
        prisma.follow.findMany({ where: { followerId: userId }, orderBy: { createdAt: 'asc' } }),
        prisma.block.findMany({ where: { blockerId: userId }, orderBy: { createdAt: 'asc' } }),
      ]);
      const other = (c: (typeof connections)[number]) =>
        c.requesterId === userId ? c.addresseeId : c.requesterId;
      const people = await displayNames(prisma, [
        ...connections.map(other),
        ...follows.filter((f) => f.targetType === 'user').map((f) => f.targetId),
        ...blocks.map((b) => b.blockedId),
      ]);
      const projectIds = follows.filter((f) => f.targetType === 'project').map((f) => f.targetId);
      const projects = new Map(
        (
          await prisma.project.findMany({
            where: { id: { in: projectIds }, deletedAt: null },
            select: { id: true, title: true },
          })
        ).map((p) => [p.id, p.title]),
      );
      const connectionRows = connections.map((c) => ({
        person: people.get(other(c)) ?? null,
        direction: c.requesterId === userId ? 'sent' : 'received',
        status: c.status,
        // The note is the requester's own text: only theirs is exported.
        note: c.requesterId === userId ? c.note : null,
        createdAt: iso(c.createdAt),
        respondedAt: iso(c.respondedAt),
      }));
      const followRows = follows.map((f) => ({
        type: f.targetType,
        name:
          f.targetType === 'user'
            ? (people.get(f.targetId) ?? null)
            : f.targetType === 'project'
              ? (projects.get(f.targetId) ?? null)
              : null,
        source: f.source,
        createdAt: iso(f.createdAt),
      }));
      const blockRows = blocks.map((b) => ({
        person: people.get(b.blockedId) ?? null,
        createdAt: iso(b.createdAt),
      }));
      return {
        json: { connections: connectionRows, follows: followRows, blocks: blockRows },
        csv: [
          { name: 'connections', rows: connectionRows },
          { name: 'follows', rows: followRows },
        ],
        files: [],
      };
    },
  });
}
