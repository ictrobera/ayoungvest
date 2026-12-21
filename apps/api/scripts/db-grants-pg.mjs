// The app login's grants on PostgreSQL (PP1.2-S01, D-251), shared by `db:roles` and the restore
// (PP1.14-Y9, D-681): a backup is dumped without grants, so a restore into a database with a
// separate app login makes them again here. The app may read and write ordinary tables, never
// change or delete audit rows, and never see the migration history.

/** Tables the app may only read and insert into (or, for the head, read and update). */
export const PROTECTED = [
  { table: 'audit_events', revoke: 'UPDATE, DELETE, TRUNCATE', grant: 'SELECT, INSERT' },
  { table: 'audit_chain_head', revoke: 'INSERT, DELETE, TRUNCATE', grant: 'SELECT, UPDATE' },
];

/** A PostgreSQL identifier in double quotes. */
export const ident = (name) => `"${String(name).replace(/"/g, '""')}"`;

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
    statements.push(`REVOKE ALL ON "_prisma_migrations" FROM ${role}`);
  }
  for (const { table, revoke, grant } of PROTECTED) {
    if (!present.has(table)) continue;
    statements.push(`REVOKE ${revoke} ON ${ident(table)} FROM ${role}`);
    statements.push(`GRANT ${grant} ON ${ident(table)} TO ${role}`);
  }
  return statements;
}
