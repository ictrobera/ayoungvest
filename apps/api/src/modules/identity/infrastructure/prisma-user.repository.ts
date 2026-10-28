import type { PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type { AuthUser, UserRepository } from '../application/ports.js';

// Accounts in the `users` table with their roles and profile name (PP1.1-S03). Sign-up and
// sign-in add their methods in S04–S06.
export class PrismaUserRepository implements UserRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findById(id: string): Promise<AuthUser | null> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        emailVerifiedAt: true,
        status: true,
        locale: true,
        calendar: true,
        roles: { select: { role: true }, orderBy: { role: 'asc' } },
        profile: { select: { displayName: true } },
      },
    });
    if (!user) return null;
    const { roles, profile, ...rest } = user;
    return { ...rest, roles: roles.map((r) => r.role), displayName: profile?.displayName ?? null };
  }
}
