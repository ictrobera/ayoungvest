import type { Tx } from '../../../shared/application/ports.js';
import { asPrismaTx } from '../../../shared/infrastructure/prisma.js';
import type { PlatformRole, UserRoleRepository } from '../application/ports.js';

// `user_roles` writes for role management (PP1.2-S02). Always called inside the role-change
// transaction, after the audit head lock.
export class PrismaUserRoleRepository implements UserRoleRepository {
  async replace(tx: Tx, userId: string, roles: readonly PlatformRole[]): Promise<void> {
    const db = asPrismaTx(tx);
    await db.userRole.deleteMany({ where: { userId, role: { notIn: [...roles] } } });
    await db.userRole.createMany({
      data: roles.map((role) => ({ userId, role })),
      skipDuplicates: true,
    });
  }

  countOtherActiveAdmins(tx: Tx, exceptUserId: string): Promise<number> {
    return asPrismaTx(tx).user.count({
      where: { id: { not: exceptUserId }, status: 'active', roles: { some: { role: 'admin' } } },
    });
  }
}
