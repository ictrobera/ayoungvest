import { ConflictError } from '../../../shared/application/errors.js';
import type { Tx } from '../../../shared/application/ports.js';
import { asPrismaTx, type PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type { AuthUser, NewUser, SignInAccount, UserRepository } from '../application/ports.js';

// Accounts in the `users` table with their roles and profile name (PP1.1-S03–S06).

const AUTH_USER = {
  id: true,
  email: true,
  emailVerifiedAt: true,
  status: true,
  locale: true,
  calendar: true,
  theme: true,
  roles: { select: { role: true }, orderBy: { role: 'asc' } },
  profile: { select: { displayName: true, onboardingCompletedAt: true } },
} as const;

type Row = {
  roles: { role: AuthUser['roles'][number] }[];
  profile: { displayName: string; onboardingCompletedAt: Date | null } | null;
} & Omit<AuthUser, 'roles' | 'displayName' | 'onboardingCompleted'>;

const toAuthUser = ({ roles, profile, ...rest }: Row): AuthUser => ({
  ...rest,
  roles: roles.map((r) => r.role),
  displayName: profile?.displayName ?? null,
  onboardingCompleted: Boolean(profile?.onboardingCompletedAt),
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

  async findForSignIn(emailNormalized: string): Promise<SignInAccount | null> {
    const user = await this.prisma.user.findUnique({
      where: { emailNormalized },
      select: { ...AUTH_USER, passwordHash: true, suspendedUntil: true },
    });
    if (!user) return null;
    const { passwordHash, suspendedUntil, ...row } = user;
    return { ...toAuthUser(row), passwordHash, suspendedUntil };
  }

  async updatePasswordHash(id: string, passwordHash: string, tx: Tx): Promise<void> {
    await asPrismaTx(tx).user.update({ where: { id }, data: { passwordHash } });
  }

  async reactivate(id: string, tx: Tx): Promise<void> {
    await asPrismaTx(tx).user.update({
      where: { id },
      data: { status: 'active', suspendedUntil: null },
    });
  }

  async touchLastActive(id: string, at: Date, tx: Tx): Promise<void> {
    await asPrismaTx(tx).user.update({ where: { id }, data: { lastActiveAt: at } });
  }

  async updateSettings(
    id: string,
    settings: { [K in 'locale' | 'calendar' | 'theme']?: AuthUser[K] | undefined },
  ): Promise<void> {
    const data = Object.fromEntries(Object.entries(settings).filter(([, v]) => v !== undefined));
    await this.prisma.user.update({ where: { id }, data });
  }
}
