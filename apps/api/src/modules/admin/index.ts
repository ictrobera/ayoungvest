import type { Router } from 'express';

import type { Container } from '../../container.js';
import { outboxCounts } from '../../shared/infrastructure/outbox.js';
import { auditService } from '../audit/index.js';

import { AdminUsersService } from './application/admin-users.service.js';
import { adminSystemRoutes } from './http/admin-system.routes.js';
import { adminUsersRoutes } from './http/admin-users.routes.js';
import { PrismaAdminUserQuery } from './infrastructure/prisma-admin-user.query.js';
import { PrismaUserRoleRepository } from './infrastructure/prisma-user-role.repository.js';

// Admin module (PP1.2-S02): user search and role management. Later phases add their admin
// services here (P1.10 curation, P1.11 moderation, P1.13 settings); every mutation is audited.
export { AdminUsersService } from './application/admin-users.service.js';

/** Needs only the database, transactions, names and clock, so CLI scripts can build one too. */
export function adminUsersService(
  container: Pick<Container, 'prisma' | 'tx' | 'displayNames' | 'clock'>,
): AdminUsersService {
  return new AdminUsersService({
    users: new PrismaAdminUserQuery(container.prisma),
    roles: new PrismaUserRoleRepository(),
    audit: auditService(container),
    tx: container.tx,
  });
}

export function register(container: Container, router: Router): void {
  router.use(adminUsersRoutes({ users: adminUsersService(container), clock: container.clock }));
  router.use(
    adminSystemRoutes(async () => ({
      deadLetteredEvents: (await outboxCounts(container.prisma)).dead,
    })),
  );
}
