import type { PrismaClient } from './prisma.js';

// Connection facts for the read-only smoke check (D-386, `scripts/remote-db.mjs smoke`). Raw SQL
// for PostgreSQL system views (rule 4; MySQL form in db-smoke.mysql.ts).

/** The login in use and whether this connection is encrypted. */
export async function connectionFacts(prisma: PrismaClient) {
  const [row] = await prisma.$queryRaw<{ role: string; ssl: boolean }[]>`
    SELECT current_user AS role,
      COALESCE((SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()), false) AS ssl`;
  return { role: row?.role ?? '', ssl: row?.ssl ?? false, local: false };
}

/** True when the login can neither change nor delete audit rows (D-251). */
export async function auditRowsProtected(prisma: PrismaClient): Promise<boolean> {
  const [row] = await prisma.$queryRaw<{ update: boolean; delete: boolean }[]>`
    SELECT has_table_privilege('audit_events', 'UPDATE') AS update,
           has_table_privilege('audit_events', 'DELETE') AS delete`;
  return !row?.update && !row?.delete;
}
