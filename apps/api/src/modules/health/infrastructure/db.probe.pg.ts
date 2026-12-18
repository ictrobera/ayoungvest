import type { PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type { DependencyProbe } from '../application/ports.js';

// PostgreSQL reachability (PM0.2-S07). Raw SQL, so it follows R4: MySQL form in db.probe.mysql.ts.
export const dbProbe = (prisma: PrismaClient): DependencyProbe => ({
  name: 'db',
  check: async () => {
    await prisma.$queryRaw`SELECT 1`;
  },
});
