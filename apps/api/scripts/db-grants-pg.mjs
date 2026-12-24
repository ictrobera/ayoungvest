// The app login's grants on PostgreSQL (PP1.2-S01, D-251), shared by `db:roles` (local and CI),
// `db:grants` (Yegara, D-692) and the restore (PP1.14-Y9, D-681): a backup is dumped without
// grants, so a restore into a database with a separate app login makes them again here. The app
// may read and write ordinary tables, never change or delete audit rows, and never see the
// migration history.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Tables the app may only read and insert into (or, for the head, read and update). */
export const PROTECTED = [
  { table: 'audit_events', revoke: 'UPDATE, DELETE, TRUNCATE', grant: 'SELECT, INSERT' },
  { table: 'audit_chain_head', revoke: 'INSERT, DELETE, TRUNCATE', grant: 'SELECT, UPDATE' },
];

/** A PostgreSQL identifier in double quotes. */
export const ident = (name) => `"${String(name).replace(/"/g, '""')}"`;

/**
 * The first statement of every session in which the owner checks or grants (D-692). PostgreSQL 13
 * lets any login create in `public`, and an operator or function there whose argument types fit
 * better than pg_catalog's would run, with the owner's rights, inside the owner's own query
 * (CVE-2018-1058). With only pg_catalog on the path, the owner's queries see none; the statements
 * name `public` themselves. pg_dump does the same.
 */
export const SAFE_SEARCH_PATH = 'SET search_path = pg_catalog';

/**
 * The statements, in order, for `appRole` on `database`, whose tables `ownerRole` owns.
 * `present` holds the names of the tables that exist (the protected ones and _prisma_migrations
 * are skipped when missing).
 */
export function appGrantStatements({ appRole, ownerRole, database, present }) {
  const role = ident(appRole);
  const owner = ident(ownerRole);
  const statements = [
    `GRANT CONNECT ON DATABASE ${ident(database)} TO ${role}`,
    `GRANT USAGE ON SCHEMA public TO ${role}`,
    `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${role}`,
    `GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${role}`,
    // Tables created by later migrations (run as the owner) get the same grants automatically.
    `ALTER DEFAULT PRIVILEGES FOR ROLE ${owner} IN SCHEMA public ` +
      `GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${role}`,
    `ALTER DEFAULT PRIVILEGES FOR ROLE ${owner} IN SCHEMA public ` +
      `GRANT USAGE, SELECT ON SEQUENCES TO ${role}`,
  ];
  if (present.has('_prisma_migrations')) {
    statements.push(`REVOKE ALL ON public."_prisma_migrations" FROM ${role}`);
  }
  for (const { table, revoke, grant } of PROTECTED) {
    if (!present.has(table)) continue;
    statements.push(`REVOKE ${revoke} ON public.${ident(table)} FROM ${role}`);
    statements.push(`GRANT ${grant} ON public.${ident(table)} TO ${role}`);
  }
  return statements;
}

/** The owner's tables that aren't ordinary: the migration history and the audit tables. */
const SPECIAL = ['_prisma_migrations', ...PROTECTED.map((p) => p.table)];

/**
 * Makes the grants through `client` (node-postgres, connected as the owner to `database`) and
 * returns the statements run. The caller decides about a transaction around it.
 */
export async function grantApp(client, { appRole, ownerRole, database }) {
  const tables = await client.query(
    `SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = ANY($1)`,
    [SPECIAL],
  );
  const present = new Set(tables.rows.map((r) => r.table_name));
  const statements = appGrantStatements({ appRole, ownerRole, database, present });
  for (const statement of statements) await client.query(statement);
  return statements;
}

/**
 * The objects `roleSql` (an SQL expression naming a role) owns in the connected database, also
 * through a role it holds, as `kind schema.name`, from the system catalogs only: schemas, tables
 * and every other relation but indexes (theirs is the table's owner), functions, operators,
 * types, collations, conversions, text search
 * configurations and dictionaries, publications and large objects. The app login should own none
 * (D-692): cPanel makes every login a member of the role that owns the database, and PostgreSQL 13
 * lets every login create in `public`, where a function or operator could wait for the owner's
 * next migration. Only operators with exact pg_catalog matches, for SAFE_SEARCH_PATH sessions.
 * db-smoke.pg.ts holds the same query for the app's own check.
 */
export const ownedSql = (roleSql) => `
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
   WHERE pg_catalog.pg_has_role(${roleSql}, owner, 'USAGE')
   ORDER BY kind, name`;

/**
 * Our tables and enum types, by name, from the migrations in `dir` (prisma/migrations), and the
 * migration history Prisma keeps beside them: what the owner may take back (takeBack).
 */
export function ourObjects(dir) {
  const tables = new Set(['_prisma_migrations']);
  const types = new Set();
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    if (!name.isDirectory()) continue;
    let sql;
    try {
      sql = readFileSync(join(dir, name.name, 'migration.sql'), 'utf8');
    } catch {
      continue;
    }
    for (const m of sql.matchAll(/CREATE TABLE "([^"]+)"/g)) tables.add(m[1]);
    for (const m of sql.matchAll(/CREATE TYPE "([^"]+)" AS ENUM/g)) types.add(m[1]);
  }
  return { tables: [...tables].sort(), types: [...types].sort() };
}

/**
 * Gives the owner back our tables and enum types that cPanel handed to a role both logins hold
 * (D-692): deleting any database or database login of the account makes cPanel give everything
 * in each of its databases to that database's role, which every login there holds, so the app
 * login would own our tables. Only what `ours` names (ourObjects), and only a table without a
 * rule, trigger, policy or row security: the app login could have added one while it owned the
 * table, and a rule's action runs with the owner's rights. The rest stays where it is, and the
 * checks name it (grantFacts). Through `client`, as the owner, in a SAFE_SEARCH_PATH session; returns
 * the statements run and the roles they took from.
 */
export async function takeBack(client, { appRole, ownerRole, ours }) {
  const { rows } = await client.query(
    `WITH shared AS (
       SELECT oid FROM pg_catalog.pg_roles
        WHERE rolname <> $1::name AND rolname <> $2::name
          AND pg_catalog.pg_has_role($1::name, oid, 'USAGE')
          AND pg_catalog.pg_has_role($2::name, oid, 'USAGE')
     )
     SELECT statement, from_role FROM (
       SELECT pg_catalog.format('ALTER TABLE public.%I OWNER TO %I', c.relname, $2::name)
                AS statement, pg_catalog.pg_get_userbyid(c.relowner)::text AS from_role
         FROM pg_catalog.pg_class c
        WHERE c.relnamespace = 'public'::pg_catalog.regnamespace AND c.relkind IN ('r', 'p')
          AND c.relowner IN (SELECT oid FROM shared)
          AND c.relname::text = ANY ($3::text[]) AND NOT c.relrowsecurity
          AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_rewrite w WHERE w.ev_class = c.oid)
          AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_trigger g
                           WHERE g.tgrelid = c.oid AND NOT g.tgisinternal)
          AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_policy y WHERE y.polrelid = c.oid)
       UNION ALL
       SELECT pg_catalog.format('ALTER TYPE public.%I OWNER TO %I', t.typname, $2::name),
              pg_catalog.pg_get_userbyid(t.typowner)::text
         FROM pg_catalog.pg_type t
        WHERE t.typnamespace = 'public'::pg_catalog.regnamespace AND t.typtype = 'e'
          AND t.typowner IN (SELECT oid FROM shared) AND t.typname::text = ANY ($4::text[])
     ) s ORDER BY statement`,
    [appRole, ownerRole, ours.tables, ours.types],
  );
  for (const row of rows) await client.query(row.statement);
  return {
    statements: rows.map((row) => row.statement),
    from: [...new Set(rows.map((row) => row.from_role))].sort(),
  };
}

/**
 * What our schema never has, on the tables in `public`: rules, triggers of its own (foreign
 * keys' are internal), policies and row security (D-692). Each one is named.
 */
export async function tableHazards(client) {
  const { rows } = await client.query(
    `SELECT kind || ' on public.' || relname AS hazard FROM (
       SELECT 'rule ' || w.rulename::text AS kind, c.relname::text AS relname
         FROM pg_catalog.pg_rewrite w JOIN pg_catalog.pg_class c ON c.oid = w.ev_class
        WHERE c.relnamespace = 'public'::pg_catalog.regnamespace AND c.relkind IN ('r', 'p')
       UNION ALL
       SELECT 'trigger ' || g.tgname::text, c.relname::text
         FROM pg_catalog.pg_trigger g JOIN pg_catalog.pg_class c ON c.oid = g.tgrelid
        WHERE c.relnamespace = 'public'::pg_catalog.regnamespace AND NOT g.tgisinternal
       UNION ALL
       SELECT 'policy ' || y.polname::text, c.relname::text
         FROM pg_catalog.pg_policy y JOIN pg_catalog.pg_class c ON c.oid = y.polrelid
        WHERE c.relnamespace = 'public'::pg_catalog.regnamespace
       UNION ALL
       SELECT 'row security', c.relname::text FROM pg_catalog.pg_class c
        WHERE c.relnamespace = 'public'::pg_catalog.regnamespace AND c.relrowsecurity
     ) h ORDER BY 1`,
  );
  return rows.map((row) => row.hazard);
}

/** At most `max` items of a list, then how many more. */
export function listed(items, max = 8) {
  const shown = items.slice(0, max).join(', ');
  return items.length > max ? `${shown} and ${items.length - max} more` : shown;
}

/** The objects `role` owns (ownedSql), through `client` in a SAFE_SEARCH_PATH session. */
export async function ownedBy(client, role) {
  const { rows } = await client.query(ownedSql('$1::name'), [role]);
  return rows.map((row) => row.object);
}

/**
 * What `appRole` may do, read from the catalog (nothing is tried): of the owner's ordinary tables
 * in `public`, how many it may read and write; the tables it doesn't own where it may do more
 * than that (TRUNCATE, REFERENCES, TRIGGER); the objects it owns (ownedBy); rules, triggers and
 * policies on the tables (tableHazards); whether it may change audit rows or read the migration
 * history. For a SAFE_SEARCH_PATH session.
 */
export async function grantFacts(client, { appRole, ownerRole }) {
  const { rows } = await client.query(
    `WITH t AS (
       SELECT c.oid, c.relname, c.relowner, pg_get_userbyid(c.relowner) AS owner
         FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
     ), r AS (SELECT $1::name AS app, $2::name AS owner)
     SELECT
       (SELECT count(*) FROM t, r WHERE t.owner = r.owner
          AND relname::text <> ALL ($3::text[]))::int AS ordinary,
       (SELECT count(*) FROM t, r WHERE t.owner = r.owner AND relname::text <> ALL ($3::text[])
          AND has_table_privilege(r.app, t.oid, 'SELECT, INSERT, UPDATE, DELETE'))::int AS writable,
       (SELECT coalesce(array_agg(relname::text ORDER BY relname), '{}'::text[]) FROM t, r
         WHERE NOT pg_has_role(r.app, t.relowner, 'USAGE')
           AND (has_table_privilege(r.app, t.oid, 'TRUNCATE')
             OR has_table_privilege(r.app, t.oid, 'REFERENCES')
             OR has_table_privilege(r.app, t.oid, 'TRIGGER')))
         AS beyond_dml,
       (SELECT coalesce(bool_or(has_table_privilege(r.app, t.oid, 'UPDATE')
                              OR has_table_privilege(r.app, t.oid, 'DELETE')), false)
          FROM t, r WHERE relname = 'audit_events') AS audit_changeable,
       (SELECT coalesce(bool_or(has_table_privilege(r.app, t.oid, 'SELECT')), false)
          FROM t, r WHERE relname = '_prisma_migrations') AS migrations_readable`,
    [appRole, ownerRole, SPECIAL],
  );
  const row = rows[0];
  return {
    ordinary: row.ordinary,
    writable: row.writable,
    beyondDml: row.beyond_dml,
    owned: await ownedBy(client, appRole),
    hazards: await tableHazards(client),
    auditChangeable: row.audit_changeable,
    migrationsReadable: row.migrations_readable,
  };
}
