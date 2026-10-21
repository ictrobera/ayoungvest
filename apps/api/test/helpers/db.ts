import type { PrismaClient } from '../../src/shared/infrastructure/prisma.js';

// Empties every table except Prisma's migration history (PM0.2-S05, plan T12). Test code, so the
// raw-SQL rule (R4) doesn't apply here.
export async function truncateAll(prisma: PrismaClient): Promise<void> {
  const rows = await prisma.$queryRawUnsafe<{ table_name: string }[]>(
    `SELECT table_name FROM information_schema.tables
      WHERE table_schema = current_schema() AND table_type = 'BASE TABLE'
        AND table_name <> '_prisma_migrations'`,
  );
  if (rows.length === 0) return;
  const tables = rows.map((r) => `"${r.table_name.replaceAll('"', '""')}"`).join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${tables} RESTART IDENTITY CASCADE`);
}
