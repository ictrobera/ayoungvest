import type { EntryType } from '@ayoungvest/shared';

import type { Tx } from '../../../shared/application/ports.js';
import { asPrismaTx } from '../../../shared/infrastructure/prisma.js';
import type { Entry, EntryRepository } from '../application/profile-entries.service.js';

// `experiences`, `educations` and `publications` (PP1.3-S05) through one adapter: the three
// tables share their shape (id, profile_id, position, fields). The owner lock is an update of the
// profile row, which takes a row lock in PostgreSQL and InnoDB alike (no raw SQL).

type Delegate = {
  findMany(args: object): Promise<{ id: string }[]>;
  findFirst(args: object): Promise<Entry | null>;
  create(args: object): Promise<Entry>;
  update(args: object): Promise<Entry>;
  delete(args: object): Promise<unknown>;
};

const MODEL = {
  experiences: 'experience',
  educations: 'education',
  publications: 'publication',
} as const;
const omit = { profileId: true, position: true };

function delegate(tx: Tx, type: EntryType): Delegate {
  return asPrismaTx(tx)[MODEL[type]] as unknown as Delegate;
}

export class PrismaProfileEntriesRepository implements EntryRepository {
  async lockOwner(tx: Tx, userId: string): Promise<void> {
    await asPrismaTx(tx).profile.update({ where: { userId }, data: { updatedAt: new Date() } });
  }

  async ids(tx: Tx, type: EntryType, userId: string): Promise<string[]> {
    const rows = await delegate(tx, type).findMany({
      where: { profileId: userId },
      orderBy: { position: 'asc' },
      select: { id: true },
    });
    return rows.map((row) => row.id);
  }

  find(tx: Tx, type: EntryType, userId: string, id: string): Promise<Entry | null> {
    return delegate(tx, type).findFirst({ where: { id, profileId: userId }, omit });
  }

  create(tx: Tx, type: EntryType, entry: Entry, userId: string, position: number): Promise<Entry> {
    return delegate(tx, type).create({ data: { ...entry, profileId: userId, position }, omit });
  }

  update(tx: Tx, type: EntryType, id: string, data: Record<string, unknown>): Promise<Entry> {
    return delegate(tx, type).update({ where: { id }, data, omit });
  }

  async delete(tx: Tx, type: EntryType, id: string): Promise<void> {
    await delegate(tx, type).delete({ where: { id } });
  }

  async setOrder(tx: Tx, type: EntryType, ids: readonly string[]): Promise<void> {
    for (const [position, id] of ids.entries()) {
      await delegate(tx, type).update({ where: { id }, data: { position }, select: { id: true } });
    }
  }
}
