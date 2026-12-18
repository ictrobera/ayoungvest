import type { Tx } from '../../../shared/application/ports.js';
import {
  asPrismaTx,
  insensitive,
  type PrismaClient,
} from '../../../shared/infrastructure/prisma.js';
import type {
  AdminUserQuery,
  AdminUserRow,
  UserCursor,
  UserMatch,
  UserSearch,
} from '../application/ports.js';

// User search for staff (PP1.2-S02, A-5): an exact id, an email prefix on the normalized address,
// or a case-insensitive "contains" on the display name (PostgreSQL ILIKE; MySQL's default collation
// is case-insensitive). Keyset on (created_at, id), newest first.

const SELECT = {
  id: true,
  email: true,
  status: true,
  emailVerifiedAt: true,
  createdAt: true,
  lastActiveAt: true,
  roles: { select: { role: true } },
  profile: { select: { displayName: true } },
} as const;

type Row = {
  id: string;
  email: string;
  status: AdminUserRow['status'];
  emailVerifiedAt: Date | null;
  createdAt: Date;
  lastActiveAt: Date | null;
  roles: { role: AdminUserRow['roles'][number] }[];
  profile: { displayName: string } | null;
};

const toRow = ({ roles, profile, ...rest }: Row): AdminUserRow => ({
  ...rest,
  roles: roles.map((r) => r.role),
  displayName: profile?.displayName ?? null,
});

function matchWhere(match: UserMatch) {
  if (match.kind === 'id') return { id: match.value };
  if (match.kind === 'email') return { emailNormalized: { startsWith: match.value } };
  return {
    profile: { is: { displayName: { contains: match.value, ...insensitive() } } },
  };
}

export class PrismaAdminUserQuery implements AdminUserQuery {
  constructor(private readonly prisma: PrismaClient) {}

  async search(
    search: UserSearch,
    after: UserCursor | undefined,
    limit: number,
  ): Promise<AdminUserRow[]> {
    const rows = await this.prisma.user.findMany({
      where: {
        AND: [
          search.match ? matchWhere(search.match) : {},
          search.role ? { roles: { some: { role: search.role } } } : {},
          search.status ? { status: search.status } : {},
          after
            ? {
                OR: [
                  { createdAt: { lt: after.createdAt } },
                  { createdAt: after.createdAt, id: { lt: after.id } },
                ],
              }
            : {},
        ],
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
      select: SELECT,
    });
    return rows.map(toRow);
  }

  async findById(id: string, tx?: Tx): Promise<AdminUserRow | null> {
    const db = tx ? asPrismaTx(tx) : this.prisma;
    const row = await db.user.findUnique({ where: { id }, select: SELECT });
    return row ? toRow(row) : null;
  }

  async findByEmail(emailNormalized: string): Promise<AdminUserRow | null> {
    const row = await this.prisma.user.findUnique({ where: { emailNormalized }, select: SELECT });
    return row ? toRow(row) : null;
  }
}
