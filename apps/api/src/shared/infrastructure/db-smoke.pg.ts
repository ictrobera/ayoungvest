import type { PrismaClient } from './prisma.js';

// Connection facts for the read-only smoke check (D-386, `npm run db:smoke` on Yegara). Raw SQL
// for PostgreSQL system views (rule 4; MySQL note in db-smoke.mysql.md).

/** The login in use and whether this connection is encrypted. */
export async function connectionFacts(prisma: PrismaClient) {
  const [row] = await prisma.$queryRaw<{ role: string; ssl: boolean }[]>`
    SELECT current_user AS role,
      COALESCE((SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()), false) AS ssl`;
  return { role: row?.role ?? '', ssl: row?.ssl ?? false };
}

/** True when the login can neither change nor delete audit rows (D-251). */
export async function auditRowsProtected(prisma: PrismaClient): Promise<boolean> {
  const [row] = await prisma.$queryRaw<{ update: boolean; delete: boolean }[]>`
    SELECT has_table_privilege('audit_events', 'UPDATE') AS update,
           has_table_privilege('audit_events', 'DELETE') AS delete`;
  return !row?.update && !row?.delete;
}

/**
 * The objects the login owns in the database, also through a role it holds, as `kind
 * schema.name` (D-692): the same query as `ownedSql` in scripts/db-grants-pg.mjs, which the owner
 * runs before each release's migrations (the integration test checks that the two agree).
 */
export async function ownedObjects(prisma: PrismaClient): Promise<string[]> {
  const rows = await prisma.$queryRaw<{ object: string }[]>`
  WITH ns AS (
    SELECT oid, nspname, nspowner FROM pg_catalog.pg_namespace
     WHERE nspname <> ALL (ARRAY['pg_catalog', 'information_schema']::name[])
       AND left(nspname::text, 8) <> 'pg_toast' AND left(nspname::text, 8) <> 'pg_temp_'
  ), o AS (
    SELECT 'schema'::text AS kind, nspname::text AS name, nspowner AS owner FROM ns
    UNION ALL
    SELECT CASE c.relkind WHEN 'v' THEN 'view' WHEN 'm' THEN 'view' WHEN 'S' THEN 'sequence'
             WHEN 'c' THEN 'type' WHEN 'f' THEN 'foreign table' ELSE 'table' END,
           ns.nspname::text || '.' || c.relname::text, c.relowner
      FROM pg_catalog.pg_class c JOIN ns ON ns.oid = c.relnamespace
     WHERE c.relkind NOT IN ('i', 'I')
    UNION ALL
    SELECT CASE p.prokind WHEN 'a' THEN 'aggregate' WHEN 'p' THEN 'procedure' ELSE 'function' END,
           ns.nspname::text || '.' || p.proname::text, p.proowner
      FROM pg_catalog.pg_proc p JOIN ns ON ns.oid = p.pronamespace
    UNION ALL
    SELECT 'operator', ns.nspname::text || '.' || op.oprname::text, op.oprowner
      FROM pg_catalog.pg_operator op JOIN ns ON ns.oid = op.oprnamespace
    UNION ALL
    SELECT 'type', ns.nspname::text || '.' || t.typname::text, t.typowner
      FROM pg_catalog.pg_type t JOIN ns ON ns.oid = t.typnamespace
     WHERE t.typrelid = 0::oid AND t.typcategory <> 'A'
    UNION ALL
    SELECT 'collation', ns.nspname::text || '.' || co.collname::text, co.collowner
      FROM pg_catalog.pg_collation co JOIN ns ON ns.oid = co.collnamespace
    UNION ALL
    SELECT 'conversion', ns.nspname::text || '.' || cv.conname::text, cv.conowner
      FROM pg_catalog.pg_conversion cv JOIN ns ON ns.oid = cv.connamespace
    UNION ALL
    SELECT 'text search configuration', ns.nspname::text || '.' || tc.cfgname::text, tc.cfgowner
      FROM pg_catalog.pg_ts_config tc JOIN ns ON ns.oid = tc.cfgnamespace
    UNION ALL
    SELECT 'text search dictionary', ns.nspname::text || '.' || td.dictname::text, td.dictowner
      FROM pg_catalog.pg_ts_dict td JOIN ns ON ns.oid = td.dictnamespace
    UNION ALL
    SELECT 'publication', pb.pubname::text, pb.pubowner FROM pg_catalog.pg_publication pb
    UNION ALL
    SELECT 'large object', lo.oid::text, lo.lomowner FROM pg_catalog.pg_largeobject_metadata lo
  )
  SELECT kind || ' ' || name AS object FROM o
   WHERE pg_catalog.pg_has_role(current_user, owner, 'USAGE')
   ORDER BY kind, name`;
  return rows.map((row) => row.object);
}

/**
 * What the login may do beyond reading and writing rows (D-251, D-692), read from the catalog
 * (nothing is tried): the tables in `public` it doesn't own but may TRUNCATE, REFERENCE or put a
 * TRIGGER on, everything it owns (ownedObjects), and whether it may read the migration history.
 */
export async function beyondRows(prisma: PrismaClient) {
  const [row] = await prisma.$queryRaw<{ tables: number; beyond: string[]; migrations: boolean }[]>`
    WITH t AS (
      SELECT c.oid, c.relname, c.relowner
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
    )
    SELECT
      (SELECT count(*) FROM t)::int AS tables,
      (SELECT coalesce(array_agg(relname::text ORDER BY relname), '{}'::text[]) FROM t
        WHERE NOT pg_has_role(relowner, 'USAGE')
          AND (has_table_privilege(oid, 'TRUNCATE') OR has_table_privilege(oid, 'REFERENCES')
            OR has_table_privilege(oid, 'TRIGGER')))
        AS beyond,
      (SELECT coalesce(bool_or(has_table_privilege(oid, 'SELECT')), false)
         FROM t WHERE relname = '_prisma_migrations') AS migrations`;
  return {
    tables: row?.tables ?? 0,
    beyond: row?.beyond ?? [],
    owned: await ownedObjects(prisma),
    migrations: row?.migrations ?? false,
  };
}
