import type { Tx } from '../../../shared/application/ports.js';
import { asPrismaTx, type PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type { JoinRequestRow, TeamRepository } from '../application/team-ports.js';

// Team storage (PP1.7-S02). Requests keep `activeKey` only while pending; any answer clears it.

const REQUEST = {
  id: true,
  projectId: true,
  userId: true,
  roleTitle: true,
  message: true,
  status: true,
  declineNote: true,
  createdAt: true,
  respondedAt: true,
} as const;
const LIST_MAX = 200;

export class PrismaTeamRepository implements TeamRepository {
  constructor(private readonly prisma: PrismaClient) {}

  private db(tx: Tx | null) {
    return tx ? asPrismaTx(tx) : this.prisma;
  }

  findRequest(tx: Tx, id: string): Promise<JoinRequestRow | null> {
    return this.db(tx).projectJoinRequest.findUnique({ where: { id }, select: REQUEST });
  }

  requestsBy(tx: Tx | null, projectId: string, userId: string) {
    return this.db(tx).projectJoinRequest.findMany({
      where: { projectId, userId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: REQUEST,
      take: LIST_MAX,
    });
  }

  async releaseExpiredKey(tx: Tx, activeKey: string, createdBefore: Date) {
    await this.db(tx).projectJoinRequest.updateMany({
      where: { activeKey, status: 'pending', createdAt: { lte: createdBefore } },
      data: { activeKey: null },
    });
  }

  async insertRequest(tx: Tx, row: JoinRequestRow & { activeKey: string }) {
    await this.db(tx).projectJoinRequest.create({ data: row });
  }

  async answerRequest(
    tx: Tx,
    id: string,
    answer: {
      status: JoinRequestRow['status'];
      at: Date;
      by: string | null;
      declineNote?: string | null;
    },
  ) {
    await this.db(tx).projectJoinRequest.update({
      where: { id },
      data: {
        status: answer.status,
        respondedAt: answer.at,
        respondedBy: answer.by,
        activeKey: null,
        ...(answer.declineNote !== undefined ? { declineNote: answer.declineNote } : {}),
      },
    });
  }

  async usage(tx: Tx | null, projectId: string, invitationsSince: Date) {
    const db = this.db(tx);
    const members = await db.projectMember.count({ where: { projectId } });
    const pendingInvitations = await db.projectInvitation.count({
      where: { projectId, status: 'pending', createdAt: { gt: invitationsSince } },
    });
    return { members, pendingInvitations };
  }

  async deciders(tx: Tx | null, projectId: string) {
    const rows = await this.db(tx).projectMember.findMany({
      where: { projectId, permission: { in: ['owner', 'admin'] } },
      orderBy: [{ joinedAt: 'asc' }, { userId: 'asc' }],
      select: { userId: true },
    });
    return rows.map((r) => r.userId);
  }
}
