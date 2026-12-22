import type { Tx } from '../../../shared/application/ports.js';
import { asPrismaTx, type PrismaClient } from '../../../shared/infrastructure/prisma.js';

// Account deletion requests in Prisma (PP1.12-S03a). A new request replaces one still waiting for
// its email confirmation; a confirmed one is scheduled with its purge date and cancel-link hash,
// which a newer cancel link replaces (D-537) and a cancel clears (S03b).

export type DeletionRow = {
  id: string;
  userId: string;
  status: 'requested' | 'scheduled' | 'cancelled' | 'purged';
  purgeAfter: Date | null;
  selection: string[];
};

const toRow = (r: {
  id: string;
  userId: string;
  status: DeletionRow['status'];
  purgeAfter: Date | null;
  selection: unknown;
}): DeletionRow => ({
  id: r.id,
  userId: r.userId,
  status: r.status,
  purgeAfter: r.purgeAfter,
  selection: Array.isArray(r.selection) ? r.selection.map(String) : [],
});

export class PrismaDeletionRepository {
  constructor(private readonly prisma: PrismaClient) {}

  /** The new request; any earlier one still waiting for confirmation is cancelled. */
  async request(tx: Tx, row: { id: string; userId: string; selection: string[]; at: Date }) {
    const db = asPrismaTx(tx);
    await db.accountDeletion.updateMany({
      where: { userId: row.userId, status: 'requested' },
      data: { status: 'cancelled', cancelledAt: row.at },
    });
    await db.accountDeletion.create({
      data: { id: row.id, userId: row.userId, requestedAt: row.at, selection: row.selection },
    });
  }

  async latestRequested(tx: Tx, userId: string): Promise<DeletionRow | null> {
    const row = await asPrismaTx(tx).accountDeletion.findFirst({
      where: { userId, status: 'requested' },
      orderBy: { requestedAt: 'desc' },
    });
    return row && toRow(row);
  }

  async schedule(
    tx: Tx,
    id: string,
    change: { confirmedAt: Date; purgeAfter: Date; cancelTokenHash: string },
  ) {
    await asPrismaTx(tx).accountDeletion.update({
      where: { id },
      data: { status: 'scheduled', ...change },
    });
  }

  /** The scheduled deletion a cancel link belongs to (the newest link only, D-537). */
  async byCancelHash(tx: Tx, cancelTokenHash: string): Promise<DeletionRow | null> {
    const row = await asPrismaTx(tx).accountDeletion.findFirst({
      where: { cancelTokenHash, status: 'scheduled' },
    });
    return row && toRow(row);
  }

  async scheduledFor(userId: string): Promise<DeletionRow | null> {
    const row = await this.prisma.accountDeletion.findFirst({
      where: { userId, status: 'scheduled' },
      orderBy: { confirmedAt: 'desc' },
    });
    return row && toRow(row);
  }

  /** A fresh cancel link replaces the previous one. */
  async rotateCancel(id: string, cancelTokenHash: string) {
    await this.prisma.accountDeletion.update({ where: { id }, data: { cancelTokenHash } });
  }

  async cancel(tx: Tx, id: string, at: Date) {
    await asPrismaTx(tx).accountDeletion.update({
      where: { id },
      data: { status: 'cancelled', cancelledAt: at, cancelTokenHash: null },
    });
  }

  /** Scheduled deletions whose reminder is due and not yet sent (S03c). */
  async dueReminders(now: Date, reminderHours: number) {
    const rows = await this.prisma.accountDeletion.findMany({
      where: {
        status: 'scheduled',
        reminderSentAt: null,
        purgeAfter: { gt: now, lte: new Date(now.getTime() + reminderHours * 3_600_000) },
      },
      select: { id: true, userId: true, purgeAfter: true },
    });
    return rows.map((r) => ({ id: r.id, userId: r.userId, purgeAfter: r.purgeAfter! }));
  }

  /** The reminder went out with a fresh cancel link (the newest wins, D-537). */
  async markReminded(id: string, cancelTokenHash: string, at: Date) {
    await this.prisma.accountDeletion.update({
      where: { id },
      data: { reminderSentAt: at, cancelTokenHash },
    });
  }

  /** Scheduled deletions past their purge date, oldest first. */
  async duePurges(now: Date) {
    const rows = await this.prisma.accountDeletion.findMany({
      where: { status: 'scheduled', purgeAfter: { lte: now } },
      orderBy: { purgeAfter: 'asc' },
      take: 50,
    });
    return rows.map((r) => ({
      ...toRow(r),
      purgeAfter: r.purgeAfter!,
      purgedModules: r.purgedModules,
    }));
  }

  /**
   * Read, append, write rather than `push`, which MySQL's JSON column doesn't have (PP1.14-Y3,
   * D-658), inside the module's transaction. Two overlapping runs could lose an entry; that
   * only reruns an eraser, which a resumed purge does anyway.
   */
  async markModuleDone(tx: Tx, id: string, module: string) {
    const db = asPrismaTx(tx);
    const { purgedModules } = await db.accountDeletion.findUniqueOrThrow({
      where: { id },
      select: { purgedModules: true },
    });
    if (purgedModules.includes(module)) return;
    await db.accountDeletion.update({
      where: { id },
      data: { purgedModules: [...purgedModules, module] },
    });
  }

  async markPurged(tx: Tx, id: string, at: Date) {
    await asPrismaTx(tx).accountDeletion.update({
      where: { id },
      data: { status: 'purged', purgedAt: at, cancelTokenHash: null },
    });
  }

  /** A restored account by its normalized email, unless already purged (a tombstone address). */
  async accountByEmail(email: string): Promise<{ id: string } | null> {
    return this.prisma.user.findFirst({
      where: { emailNormalized: email, status: { not: 'deleted' } },
      select: { id: true },
    });
  }

  /**
   * The deletion due now (PP1.14-Y9, D-682): the newest open one (requested or scheduled) moved
   * to now, or a new one with no shared updates chosen (the restore can't know the member's choice;
   * their updates on shared projects are kept under the pseudonym, as when nothing is chosen).
   */
  async dueNow(tx: Tx, row: { id: string; userId: string; at: Date }) {
    const db = asPrismaTx(tx);
    const open = await db.accountDeletion.findFirst({
      where: { userId: row.userId, status: { in: ['requested', 'scheduled'] } },
      orderBy: { requestedAt: 'desc' },
    });
    const data = {
      status: 'scheduled' as const,
      purgeAfter: row.at,
      cancelTokenHash: null,
    };
    const saved = open
      ? await db.accountDeletion.update({
          where: { id: open.id },
          data: { ...data, confirmedAt: open.confirmedAt ?? row.at },
        })
      : await db.accountDeletion.create({
          data: {
            ...data,
            id: row.id,
            userId: row.userId,
            requestedAt: row.at,
            confirmedAt: row.at,
          },
        });
    return { ...toRow(saved), purgeAfter: row.at, purgedModules: saved.purgedModules };
  }

  /** The account's address for the final email; none once the account is emptied. */
  async emailOf(userId: string): Promise<{ to: string; locale: string } | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, locale: true },
    });
    return user && !user.email.endsWith('@invalid')
      ? { to: user.email, locale: user.locale }
      : null;
  }

  /** The person's updates in projects someone else is on (kept as "Former member" unless chosen). */
  sharedUpdates(userId: string) {
    return this.prisma.projectUpdate.findMany({
      where: {
        authorId: userId,
        deletedAt: null,
        project: { deletedAt: null, members: { some: { userId: { not: userId } } } },
      },
      orderBy: { createdAt: 'desc' },
      select: { id: true, body: true, createdAt: true, project: { select: { title: true } } },
    });
  }

  /** Shared projects the person owns, with who would take over (P1.7, D-525). */
  async sharedOwned(userId: string) {
    const projects = await this.prisma.project.findMany({
      where: { ownerId: userId, deletedAt: null, members: { some: { userId: { not: userId } } } },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        title: true,
        status: true,
        members: {
          where: { userId: { not: userId } },
          orderBy: [{ joinedAt: 'asc' }, { userId: 'asc' }],
          select: {
            permission: true,
            user: { select: { profile: { select: { displayName: true } } } },
          },
        },
      },
    });
    return projects.map((p) => {
      const admin = p.members.find((m) => m.permission === 'admin');
      const heir = admin ?? (p.status !== 'published' ? p.members[0] : undefined);
      return {
        id: p.id,
        title: p.title,
        outcome: heir
          ? { kind: 'transfer' as const, newOwnerName: heir.user.profile?.displayName ?? null }
          : { kind: 'archive' as const },
      };
    });
  }

  /** Anything of the person's under an open moderation case (kept as evidence, D-e). */
  async underReview(userId: string): Promise<boolean> {
    return (
      (await this.prisma.moderationCase.count({
        where: { targetOwnerId: userId, status: 'open' },
      })) > 0
    );
  }
}
