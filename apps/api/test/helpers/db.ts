import * as mariadb from 'mariadb';
import pg from 'pg';

import {
  mysqlPoolConfig,
  providerOf,
  type PrismaClient,
} from '../../src/shared/infrastructure/prisma.js';

// Empties every table except Prisma's migration history (PM0.2-S05, plan T12). Test code, so the
// raw-SQL rule (R4) doesn't apply here. The app role can't truncate (PP1.2-S01, D-251), so this
// runs as the owner (MIGRATION_DATABASE_URL_TEST) when one is configured. The audit chain head is
// kept and reset to the genesis, as the migration seeded it. Works on PostgreSQL and on MySQL
// (PP1.14-Y2, D-654), chosen by the test database URL.

const GENESIS = '0'.repeat(64);

/** The test database's engine. */
export const isMysql = (): boolean => providerOf(process.env.DATABASE_URL_TEST ?? '') === 'mysql';

/** The owner connection: `query` with `$1` (PostgreSQL) or `?` (MySQL) placeholders. */
export type OwnerDb = {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
  end(): Promise<void>;
};
let ownerPool: OwnerDb | undefined;

/** A connection as the database owner, or null in a one-role setup. */
export function ownerDb(): OwnerDb | null {
  const url = process.env.MIGRATION_DATABASE_URL_TEST;
  if (!url) return null;
  if (!ownerPool && providerOf(url) === 'mysql') {
    const pool = mariadb.createPool({ ...mysqlPoolConfig(url), connectionLimit: 2 });
    ownerPool = {
      query: async <T>(sql: string, params?: unknown[]) => ({
        rows: (await pool.query(sql, params)) as T[],
      }),
      end: () => pool.end(),
    };
  }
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

/** A deadlock (PostgreSQL 40P01, MySQL 1213), from the driver directly or wrapped by Prisma's adapter. */
function isDeadlock(error: unknown): boolean {
  const code = (error as { code?: string; errno?: number } | null) ?? {};
  if (code.code === '40P01' || code.errno === 1213) return true;
  try {
    return /40P01|1213|Deadlock found/.test(JSON.stringify(error));
  } catch {
    return false;
  }
}

/**
 * Runs `fn` with the MySQL audit triggers dropped, then puts them back (D-651), so a test can
 * tamper with audit rows as the owner. On PostgreSQL the owner may change them anyway.
 */
export async function withoutAuditGuard(fn: () => Promise<void>): Promise<void> {
  const db = ownerDb();
  if (!db || !isMysql()) return fn();
  const rows = await db.query<{ name: string; event: string; tbl: string; statement: string }>(
    `SELECT trigger_name AS name, event_manipulation AS event, event_object_table AS tbl,
            action_statement AS statement
       FROM information_schema.triggers
      WHERE trigger_schema = DATABASE() AND event_object_table LIKE 'audit%'`,
  );
  for (const t of rows.rows) await db.query(`DROP TRIGGER \`${t.name}\``);
  try {
    await fn();
  } finally {
    for (const t of rows.rows) {
      await db.query(
        `CREATE TRIGGER \`${t.name}\` BEFORE ${t.event} ON \`${t.tbl}\` FOR EACH ROW ${t.statement}`,
      );
    }
  }
}

export async function truncateAll(prisma: PrismaClient): Promise<void> {
  if (isMysql()) return truncateAllMysql(prisma);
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

/**
 * MySQL: empties each table with the foreign keys off, on one owner connection. DELETE is much
 * faster than TRUNCATE on small tables; audit_events (whose trigger refuses DELETE) is truncated.
 */
async function truncateAllMysql(prisma: PrismaClient): Promise<void> {
  const url = process.env.MIGRATION_DATABASE_URL_TEST;
  if (!url) {
    throw new Error('MySQL tests need MIGRATION_DATABASE_URL_TEST (only the owner may TRUNCATE)');
  }
  // One connection, so FOREIGN_KEY_CHECKS=0 holds for every TRUNCATE.
  const conn = await mariadb.createConnection(mysqlPoolConfig(url));
  try {
    const rows = (await conn.query(
      `SELECT table_name AS name FROM information_schema.tables
        WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
          AND table_name NOT IN ('_prisma_migrations', 'audit_chain_head')`,
    )) as { name: string }[];
    await conn.query('SET FOREIGN_KEY_CHECKS = 0');
    for (const { name } of rows) {
      for (let attempt = 1; ; attempt++) {
        try {
          await conn.query(
            name === 'audit_events'
              ? 'TRUNCATE TABLE audit_events'
              : `DELETE FROM ${conn.escapeId(name)}`,
          );
          break;
        } catch (error) {
          if (attempt >= 5 || !isDeadlock(error)) throw error;
          await new Promise((resolve) => setTimeout(resolve, 100 * attempt));
        }
      }
    }
    await conn.query('SET FOREIGN_KEY_CHECKS = 1');
  } finally {
    await conn.end();
  }
  await prisma.auditChainHead.update({
    where: { id: 1 },
    data: { lastSeq: 0, lastHash: GENESIS, lockedAt: null },
  });
}
