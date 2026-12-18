import type { PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type { DependencyProbe } from '../application/ports.js';

// MySQL reachability (PP1.14-Y3): the same query as db.probe.pg.ts.
export const dbProbeMysql = (prisma: PrismaClient): DependencyProbe => ({
  name: 'db',
  check: async () => {
    await prisma.$queryRaw`SELECT 1`;
  },
});
