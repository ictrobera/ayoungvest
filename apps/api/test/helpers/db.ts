import pg from 'pg';

import type { PrismaClient } from '../../src/shared/infrastructure/prisma.js';

// Empties every table except Prisma's migration history (PM0.2-S05, plan T12). Test code, so the
// raw-SQL rule (R4) doesn't apply here. The app role can't truncate (PP1.2-S01, D-251), so this
// runs as the owner (MIGRATION_DATABASE_URL_TEST) when one is configured. The audit chain head is
// kept and reset to the genesis, as the migration seeded it.

const GENESIS = '0'.repeat(64);

/** The owner connection: `query` with `$1` placeholders. */
export type OwnerDb = {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
  end(): Promise<void>;
};
let ownerPool: OwnerDb | undefined;

/** A connection as the database owner, or null in a one-role setup. */
export function ownerDb(): OwnerDb | null {
  const url = process.env.MIGRATION_DATABASE_URL_TEST;
  if (!url) return null;
  if (!ownerPool) {
    const pool = new pg.Pool({ connectionString: url, max: 2 });
    ownerPool = {
      query: async <T>(sql: string, params?: unknown[]) => ({
        rows: (await pool.query(sql, params)).rows as T[],
      }),
      end: () => pool.end(),
    };
  }
  return ownerPool;
}

export async function closeOwnerDb(): Promise<void> {
  await ownerPool?.end();
  ownerPool = undefined;
}

/** A deadlock (PostgreSQL 40P01), from the driver directly or wrapped by Prisma's adapter. */
function isDeadlock(error: unknown): boolean {
  if ((error as { code?: string } | null)?.code === '40P01') return true;
  try {
    return /40P01/.test(JSON.stringify(error));
  } catch {
    return false;
  }
}

export async function truncateAll(prisma: PrismaClient): Promise<void> {
  const owner = ownerDb();
  const run = async (sql: string): Promise<{ table_name: string }[]> =>
    owner
      ? ((await owner.query(sql)).rows as { table_name: string }[])
      : prisma.$queryRawUnsafe<{ table_name: string }[]>(sql);
  const rows = await run(
    `SELECT table_name FROM information_schema.tables
      WHERE table_schema = current_schema() AND table_type = 'BASE TABLE'
        AND table_name NOT IN ('_prisma_migrations', 'audit_chain_head')`,
  );
  if (rows.length > 0) {
    const tables = rows.map((r) => `"${r.table_name.replaceAll('"', '""')}"`).join(', ');
    // Background work from the previous test (session touches, the outbox) can still be writing,
    // and Postgres then picks the TRUNCATE as the deadlock victim (main's CI after #63). Retry.
    for (let attempt = 1; ; attempt++) {
      try {
        await run(`TRUNCATE TABLE ${tables} RESTART IDENTITY CASCADE`);
        break;
      } catch (error) {
        if (attempt >= 5 || !isDeadlock(error)) throw error;
        await new Promise((resolve) => setTimeout(resolve, 100 * attempt));
      }
    }
  }
  await run(
    `UPDATE audit_chain_head SET last_seq = 0, last_hash = '${GENESIS}', locked_at = NULL
      WHERE id = 1`,
  );
}
