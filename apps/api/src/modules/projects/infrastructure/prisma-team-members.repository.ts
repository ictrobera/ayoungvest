import type { Tx } from '../../../shared/application/ports.js';
import { asPrismaTx, type PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type {
  HistoryWindow,
  InvitationRow,
  Person,
  TeamMembersRepository,
} from '../application/team-members-ports.js';

// Invitations, members and the invite lookup (PP1.7-S05). Invitations keep `activeKey` only while
// pending; any answer clears it.

const INVITATION = {
  id: true,
  projectId: true,
  inviteeId: true,
  invitedBy: true,
  permission: true,
  roleTitle: true,
  status: true,
  createdAt: true,
  respondedAt: true,
} as const;
const PERSON = { id: true, profile: { select: { displayName: true, avatarKey: true } } } as const;
const LIST_MAX = 200;
const CONNECTIONS_READ = 500;
type PersonRow = { id: string; profile: { displayName: string; avatarKey: string | null } | null };
const person = (u: PersonRow): Person => ({
  id: u.id,
  displayName: u.profile?.displayName ?? '',
  avatarKey: u.profile?.avatarKey ?? null,
});
const invitation = (r: { permission: string }) => r as InvitationRow;
const window = (w: HistoryWindow, kind: 'pending' | 'history') =>
  kind === 'pending'
    ? { status: 'pending' as const, createdAt: { gt: w.since } }
    : {
        OR: [
          { status: 'pending' as const, createdAt: { lte: w.since, gt: w.expiredSince } },
          { status: { not: 'pending' as const }, respondedAt: { gt: w.historyFrom } },
        ],
      };

export class PrismaTeamMembersRepository implements TeamMembersRepository {
  constructor(private readonly prisma: PrismaClient) {}

  private db(tx: Tx | null) {
    return tx ? asPrismaTx(tx) : this.prisma;
  }

  async findInvitation(tx: Tx | null, id: string) {
    const row = await this.db(tx).projectInvitation.findUnique({
      where: { id },
      select: INVITATION,
    });
    return row ? invitation(row) : null;
  }

  async invitationsFor(tx: Tx, projectId: string, inviteeId: string) {
    const rows = await this.db(tx).projectInvitation.findMany({
      where: { projectId, inviteeId },
      orderBy: { createdAt: 'desc' },
      take: LIST_MAX,
      select: INVITATION,
    });
    return rows.map(invitation);
  }

  async releaseExpiredKey(tx: Tx, activeKey: string, createdBefore: Date) {
    await this.db(tx).projectInvitation.updateMany({
      where: { activeKey, status: 'pending', createdAt: { lte: createdBefore } },
      data: { activeKey: null },
    });
  }

  async insertInvitation(tx: Tx, row: InvitationRow & { activeKey: string }) {
    await this.db(tx).projectInvitation.create({ data: row });
  }

  async answerInvitation(tx: Tx, id: string, status: InvitationRow['status'], at: Date) {
    await this.db(tx).projectInvitation.update({
      where: { id },
      data: { status, respondedAt: at, activeKey: null },
    });
  }

  async projectInvitations(projectId: string, kind: 'pending' | 'history', w: HistoryWindow) {
    const rows = await this.prisma.projectInvitation.findMany({
      where: { projectId, ...window(w, kind) },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: LIST_MAX,
      select: { ...INVITATION, invitee: { select: PERSON } },
    });
    return rows.map(({ invitee, ...r }) => ({ ...invitation(r), invitee: person(invitee) }));
  }

  async myInvitations(userId: string, w: HistoryWindow) {
    const rows = await this.prisma.projectInvitation.findMany({
      where: {
        inviteeId: userId,
        project: { deletedAt: null },
        OR: [window(w, 'pending'), window(w, 'history')],
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: LIST_MAX,
      select: { ...INVITATION, project: { select: { id: true, title: true } } },
    });
    return rows.map(({ project, ...r }) => ({ ...invitation(r), project }));
  }

  async invitationsExpiredUnnotified(before: Date, limit: number) {
    const rows = await this.prisma.projectInvitation.findMany({
      where: { status: 'pending', expiryNotifiedAt: null, createdAt: { lte: before } },
      orderBy: { createdAt: 'asc' },
      take: limit,
      select: INVITATION,
    });
    return rows.map(invitation);
  }

  async markInvitationExpired(tx: Tx, id: string, at: Date) {
    const { count } = await this.db(tx).projectInvitation.updateMany({
      where: { id, status: 'pending', expiryNotifiedAt: null },
      data: { expiryNotifiedAt: at, activeKey: null },
    });
    return count === 1;
  }

  async deleteInvitationHistory(answeredBefore: Date, sentBefore: Date, limit: number) {
    const rows = await this.prisma.projectInvitation.findMany({
      where: {
        OR: [
          { status: { not: 'pending' }, respondedAt: { lt: answeredBefore } },
          { status: 'pending', createdAt: { lt: sentBefore } },
        ],
      },
      take: limit,
      select: { id: true },
    });
    const { count } = await this.prisma.projectInvitation.deleteMany({
      where: { id: { in: rows.map((r) => r.id) } },
    });
    return count;
  }

  member(tx: Tx | null, projectId: string, userId: string) {
    return this.db(tx).projectMember.findUnique({
      where: { projectId_userId: { projectId, userId } },
      select: {
        userId: true,
        permission: true,
        roleTitle: true,
        contribution: true,
        joinedAt: true,
      },
    });
  }

  async members(projectId: string) {
    const rows = await this.prisma.projectMember.findMany({
      where: { projectId },
      orderBy: [{ joinedAt: 'asc' }, { userId: 'asc' }],
      select: {
        userId: true,
        permission: true,
        roleTitle: true,
        contribution: true,
        joinedAt: true,
        user: { select: PERSON },
      },
    });
    const all = rows.map(({ user, ...r }) => ({ ...r, person: person(user) }));
    return [
      ...all.filter((m) => m.permission === 'owner'),
      ...all.filter((m) => m.permission !== 'owner'),
    ];
  }

  async updateMember(
    tx: Tx,
    projectId: string,
    userId: string,
    patch: {
      permission?: InvitationRow['permission'] | 'owner';
      roleTitle?: string | null;
      contribution?: string | null;
    },
  ) {
    await this.db(tx).projectMember.update({
      where: { projectId_userId: { projectId, userId } },
      data: patch,
    });
  }

  async removeMember(tx: Tx, projectId: string, userId: string) {
    await this.db(tx).projectMember.delete({ where: { projectId_userId: { projectId, userId } } });
  }

  async pendingInvitationsBetween(tx: Tx, a: string, b: string) {
    const rows = await this.db(tx).projectInvitation.findMany({
      where: {
        status: 'pending',
        OR: [
          { invitedBy: a, inviteeId: b },
          { invitedBy: b, inviteeId: a },
        ],
      },
      select: INVITATION,
    });
    return rows.map(invitation);
  }

  async setHiddenOnProfile(projectId: string, userId: string, hidden: boolean) {
    const { count } = await this.prisma.projectMember.updateMany({
      where: { projectId, userId, project: { deletedAt: null } },
      data: { hiddenOnProfile: hidden },
    });
    return count === 1;
  }

  async verifiedByEmail(emailNormalized: string) {
    const row = await this.prisma.user.findFirst({
      where: { emailNormalized, status: 'active', emailVerifiedAt: { not: null } },
      select: PERSON,
    });
    return row ? person(row) : null;
  }

  /**
   * The inviter's connections whose name contains `name` (any case). Matched here rather than in
   * SQL so it works the same on PostgreSQL and MySQL; up to 500 connections are read (D-321, A-10).
   * People search (P1.9) replaces it.
   */
  async connectionsNamed(userId: string, name: string, limit: number) {
    const ok = { status: 'active' as const, emailVerifiedAt: { not: null } };
    const rows = await this.prisma.connection.findMany({
      where: {
        status: 'accepted',
        OR: [
          { requesterId: userId, addressee: ok },
          { addresseeId: userId, requester: ok },
        ],
      },
      take: CONNECTIONS_READ,
      select: { requesterId: true, requester: { select: PERSON }, addressee: { select: PERSON } },
    });
    const needle = name.toLocaleLowerCase();
    return rows
      .map((r) => person(r.requesterId === userId ? r.addressee : r.requester))
      .filter((p) => p.displayName.toLocaleLowerCase().includes(needle))
      .sort((x, y) => x.displayName.localeCompare(y.displayName))
      .slice(0, limit);
  }

  async isInvitable(userId: string) {
    const count = await this.prisma.user.count({
      where: { id: userId, status: 'active', emailVerifiedAt: { not: null } },
    });
    return count === 1;
  }
}
