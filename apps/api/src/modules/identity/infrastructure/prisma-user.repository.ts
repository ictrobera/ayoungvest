import { ConflictError } from '../../../shared/application/errors.js';
import type { Tx } from '../../../shared/application/ports.js';
import { asPrismaTx, type PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type { AuthUser, NewUser, UserRepository } from '../application/ports.js';

// Accounts in the `users` table with their roles and profile name (PP1.1-S03–S05). Sign-in adds
// its methods in S06.

const AUTH_USER = {
  id: true,
  email: true,
  emailVerifiedAt: true,
  status: true,
  locale: true,
  calendar: true,
  roles: { select: { role: true }, orderBy: { role: 'asc' } },
  profile: { select: { displayName: true } },
} as const;

type Row = {
  roles: { role: AuthUser['roles'][number] }[];
  profile: { displayName: string } | null;
} & Omit<AuthUser, 'roles' | 'displayName'>;

const toAuthUser = ({ roles, profile, ...rest }: Row): AuthUser => ({
  ...rest,
  roles: roles.map((r) => r.role),
  displayName: profile?.displayName ?? null,
});

/** Prisma's unique-constraint violation (P2002). */
const isUniqueViolation = (error: unknown): boolean =>
  (error as { code?: unknown } | null)?.code === 'P2002';

export class PrismaUserRepository implements UserRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findById(id: string): Promise<AuthUser | null> {
    const user = await this.prisma.user.findUnique({ where: { id }, select: AUTH_USER });
    return user ? toAuthUser(user) : null;
  }

  async findByEmailNormalized(emailNormalized: string): Promise<AuthUser | null> {
    const user = await this.prisma.user.findUnique({
      where: { emailNormalized },
      select: AUTH_USER,
    });
    return user ? toAuthUser(user) : null;
  }

  async create(user: NewUser, tx: Tx): Promise<void> {
    const { displayName, ...fields } = user;
    try {
      await asPrismaTx(tx).user.create({
        data: {
          ...fields,
          roles: { create: { role: 'member' } },
          profile: { create: { displayName } },
        },
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictError('EMAIL_TAKEN');
      throw error;
    }
  }

  async markVerified(id: string, at: Date, tx: Tx): Promise<void> {
    await asPrismaTx(tx).user.updateMany({
      where: { id, emailVerifiedAt: null },
      data: { emailVerifiedAt: at },
    });
  }
}
