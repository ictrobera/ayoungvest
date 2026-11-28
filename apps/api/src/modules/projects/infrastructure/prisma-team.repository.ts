import type { Tx } from '../../../shared/application/ports.js';
import { asPrismaTx, type PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type { JoinRequestRow, TeamRepository } from '../application/team-ports.js';
import type { Permission } from '../domain/project.policy.js';

// Team storage (PP1.7-S02). Requests keep `activeKey` only while pending; any answer clears it.

const REQUEST = {
  id: true,
  projectId: true,
  userId: true,
  roleTitle: true,
  message: true,
  status: true,
  declineNote: true,
  messageStatus: true,
  declineNoteStatus: true,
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

  async listRequests(
    projectId: string,
    kind: 'pending' | 'history',
    window: { since: Date; historyFrom: Date; expiredSince: Date },
  ) {
    const open = { status: 'pending' as const, createdAt: { gt: window.since } };
    const where =
      kind === 'pending'
        ? { projectId, ...open }
        : {
            projectId,
            OR: [
              // Expired: still pending past its time, and it ended within the history window.
              {
                status: 'pending' as const,
                createdAt: { lte: window.since, gt: window.expiredSince },
              },
              { status: { not: 'pending' as const }, respondedAt: { gt: window.historyFrom } },
            ],
          };
    const rows = await this.prisma.projectJoinRequest.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: LIST_MAX,
      select: {
        ...REQUEST,
        user: { select: { id: true, profile: { select: { displayName: true, avatarKey: true } } } },
      },
    });
    return rows.map(({ user, ...r }) => ({
      ...r,
      member: {
        id: user.id,
        displayName: user.profile?.displayName ?? '',
        avatarKey: user.profile?.avatarKey ?? null,
      },
    }));
  }

  async usage(tx: Tx | null, projectId: string, invitationsSince: Date) {
    const db = this.db(tx);
    const members = await db.projectMember.count({ where: { projectId } });
    const pendingInvitations = await db.projectInvitation.count({
      where: { projectId, status: 'pending', createdAt: { gt: invitationsSince } },
    });
    return { members, pendingInvitations };
  }

  async addMember(
    tx: Tx,
    m: {
      projectId: string;
      userId: string;
      permission: Permission;
      roleTitle: string | null;
      at: Date;
    },
  ) {
    await this.db(tx).projectMember.create({
      data: {
        projectId: m.projectId,
        userId: m.userId,
        permission: m.permission,
        roleTitle: m.roleTitle,
        joinedAt: m.at,
      },
    });
  }

  openRequests(tx: Tx, projectId: string, since: Date) {
    return this.db(tx).projectJoinRequest.findMany({
      where: { projectId, status: 'pending', createdAt: { gt: since } },
      select: REQUEST,
    });
  }

  pendingRequestsToOwner(tx: Tx, ownerId: string, userId: string) {
    return this.db(tx).projectJoinRequest.findMany({
      where: { userId, status: 'pending', project: { ownerId } },
      select: REQUEST,
    });
  }

  async closeRequests(
    tx: Tx,
    ids: readonly string[],
    at: Date,
    reason: 'no_longer_accepting' | 'blocked' = 'no_longer_accepting',
  ) {
    await this.db(tx).projectJoinRequest.updateMany({
      where: { id: { in: [...ids] }, status: 'pending' },
      data: {
        status: 'closed',
        closeReason: reason,
        respondedAt: at,
        activeKey: null,
      },
    });
  }

  async setAccepting(tx: Tx, projectId: string, accepting: boolean) {
    await this.db(tx).project.update({
      where: { id: projectId },
      data: { acceptingJoinRequests: accepting },
    });
  }

  reminderDue(from: Date, to: Date, limit: number) {
    return this.prisma.projectJoinRequest.findMany({
      where: { status: 'pending', reminderSentAt: null, createdAt: { gt: from, lte: to } },
      orderBy: { createdAt: 'asc' },
      take: limit,
      select: REQUEST,
    });
  }

  async markReminded(tx: Tx, id: string, at: Date) {
    const { count } = await this.db(tx).projectJoinRequest.updateMany({
      where: { id, status: 'pending', reminderSentAt: null },
      data: { reminderSentAt: at },
    });
    return count === 1;
  }

  expiredUnnotified(before: Date, limit: number) {
    return this.prisma.projectJoinRequest.findMany({
      where: { status: 'pending', expiryNotifiedAt: null, createdAt: { lte: before } },
      orderBy: { createdAt: 'asc' },
      take: limit,
      select: REQUEST,
    });
  }

  async markExpired(tx: Tx, id: string, at: Date) {
    const { count } = await this.db(tx).projectJoinRequest.updateMany({
      where: { id, status: 'pending', expiryNotifiedAt: null },
      data: { expiryNotifiedAt: at, activeKey: null },
    });
    return count === 1;
  }

  async deleteHistory(answeredBefore: Date, sentBefore: Date, limit: number) {
    const rows = await this.prisma.projectJoinRequest.findMany({
      where: {
        OR: [
          { status: { not: 'pending' }, respondedAt: { lt: answeredBefore } },
          { status: 'pending', createdAt: { lt: sentBefore } },
        ],
      },
      take: limit,
      select: { id: true },
    });
    const { count } = await this.prisma.projectJoinRequest.deleteMany({
      where: { id: { in: rows.map((r) => r.id) } },
    });
    return count;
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
