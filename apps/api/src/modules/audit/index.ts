import type { Router } from 'express';

import type { Container } from '../../container.js';
import { newId } from '../../shared/domain/ids.js';

import { AuditService } from './application/audit.service.js';
import { auditRoutes } from './http/audit.routes.js';
import { PrismaAuditRepository } from './infrastructure/prisma-audit.repository.js';

// Audit module (PP1.2-S01, TRS-06). Every staff mutation in any module calls
// `auditService(container).record(tx, …)` inside its own transaction.
export { AuditService, type AuditEntry } from './application/audit.service.js';

/** Needs only the database, names and clock, so CLI scripts can build one too (PP1.2-S02). */
export function auditService(
  container: Pick<Container, 'prisma' | 'displayNames' | 'clock'>,
): AuditService {
  return new AuditService({
    audit: new PrismaAuditRepository(container.prisma),
    names: container.displayNames,
    clock: container.clock,
    newId,
  });
}

export function register(container: Container, router: Router): void {
  router.use(auditRoutes(auditService(container)));
}
