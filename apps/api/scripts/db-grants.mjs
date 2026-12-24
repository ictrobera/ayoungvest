// The app login's grants on Yegara (D-251, D-692), made as the owner: activate.sh runs it before
// and after each release's migrations, backup.sh after each nightly backup, and it ran once by
// hand when the app moved to its own login (production-services.md §4h). cPanel makes the login
// and lets it connect (PostgreSQL Databases → Grant all privileges; the owner can't create
// roles), but that gives it no rights on the owner's tables. In one transaction:
//   1. the owner takes back our tables and enum types that cPanel handed to the database's role,
//      which both logins hold (it does so whenever a database or login of the account is
//      deleted; db-grants-pg.mjs, takeBack);
//   2. the app's rights (db-grants-pg.mjs, as db:roles does locally): read and write rows, audit
//      rows insert-only, no migration history, and the same on the tables later migrations add;
// then the catalog is checked (nothing is tried): it fails while the app login owns anything, or
// a table has a rule, trigger or policy, so no migration runs as the owner beside them.
// Idempotent. With one login for the app and the migrations, there is nothing to grant.
//
//   node scripts/db-grants.mjs [--login <app login>]
//
// --login names the app login before DATABASE_URL points at it (the switch). Our objects come from
// prisma/migrations. Every session starts with SAFE_SEARCH_PATH. Reads .env.owner, then .env
// (server-env.mjs). Prints no host or password.
import { pathToFileURL } from 'node:url';

import pg from 'pg';

import {
  grantApp,
  grantFacts,
  listed,
  ourObjects,
  SAFE_SEARCH_PATH,
  takeBack,
} from './db-grants-pg.mjs';
import { envFileHasOwnerUrl, loadServerEnv } from './server-env.mjs';

const loginOf = (url) => decodeURIComponent(url.username);
const sameDatabase = (a, b) =>
  a.hostname === b.hostname &&
  (a.port || '5432') === (b.port || '5432') &&
  a.pathname === b.pathname &&
  a.searchParams.get('host') === b.searchParams.get('host');

/** The owner URL and the two logins from the settings; `login` overrides DATABASE_URL's. */
export function grantTarget(env, login) {
  const ownerUrl = env.MIGRATION_DATABASE_URL || env.DATABASE_URL || '';
  if (!/^postgres(ql)?:/.test(ownerUrl)) {
    throw new Error('MIGRATION_DATABASE_URL must be a postgresql:// URL (the owner, .env.owner)');
  }
  const owner = new URL(ownerUrl);
  let appRole = login;
  if (!appRole) {
    if (!env.DATABASE_URL) throw new Error('DATABASE_URL is not set');
    const app = new URL(env.DATABASE_URL);
    if (!sameDatabase(app, owner)) {
      throw new Error('DATABASE_URL and MIGRATION_DATABASE_URL must point at the same database');
    }
    appRole = loginOf(app);
  }
  return {
    ownerUrl,
    ownerRole: loginOf(owner),
    appRole,
    database: decodeURIComponent(owner.pathname.slice(1)),
  };
}

/** What to do about objects the app login owns (ownedBy) after the take-back, for the error. */
export function ownedProblem(owned, appRole) {
  return (
    `${appRole} owns ${listed(owned)}: no migration runs as the owner while it does, since a ` +
    `function or operator there could run with the owner's rights. Look at each as ${appRole}, ` +
    `drop what isn't ours, and find out how it got there (production-services.md §4h)`
  );
}

/** What to do about rules, triggers and policies on the tables (tableHazards). */
export function hazardProblem(hazards) {
  return (
    `${listed(hazards)}: our tables have none, and a rule runs with the owner's rights. ` +
    `Look at each and drop it (production-services.md §4h)`
  );
}

/** The checks on the facts read after the grants (grantFacts); an empty list when all hold. */
export function grantProblems(facts, appRole) {
  const problems = [];
  if (facts.owned.length) problems.push(ownedProblem(facts.owned, appRole));
  if (facts.hazards.length) problems.push(hazardProblem(facts.hazards));
  if (facts.writable < facts.ordinary) {
    problems.push(`${facts.ordinary - facts.writable} table(s) ${appRole} can't read and write`);
  }
  if (facts.beyondDml.length) {
    problems.push(
      `${appRole} may do more than read and write rows on ${facts.beyondDml.join(', ')}`,
    );
  }
  if (facts.auditChangeable) problems.push(`${appRole} may change audit rows`);
  if (facts.migrationsReadable) problems.push(`${appRole} may read the migration history`);
  return problems;
}

/**
 * Takes back, grants and checks; returns the lines to print. `dir` holds .env (the warning),
 * `migrations` our migrations (ourObjects).
 */
export async function grant(env, { login, dir = '.', migrations = 'prisma/migrations' } = {}) {
  const target = grantTarget(env, login);
  if (target.appRole === target.ownerRole) {
    return [`one login (${target.ownerRole}) for the app and the migrations: nothing to grant`];
  }
  const client = new pg.Client({ connectionString: target.ownerUrl });
  const notices = new Set();
  client.on('notice', (notice) => notices.add(notice.message));
  const ours = ourObjects(migrations);
  await client.connect();
  try {
    await client.query(SAFE_SEARCH_PATH);
    // ALTER ... OWNER waits for the table's lock: give up rather than hold the API's queries up.
    await client.query("SET lock_timeout = '10s'");
    await client.query('BEGIN');
    let statements;
    let taken;
    try {
      taken = await takeBack(client, { ...target, ours });
      statements = await grantApp(client, target);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    }
    const facts = await grantFacts(client, target);
    const problems = grantProblems(facts, target.appRole);
    if (problems.length) throw new Error(problems.join('; '));
    const lines = [
      `${target.appRole} may read and write the ${facts.writable} tables of ${target.database}; ` +
        `audit rows insert-only, no migration history, nothing beyond rows ` +
        `(${statements.length} statements)`,
    ];
    if (taken.statements.length) {
      lines.push(
        `the owner took back ${taken.statements.length} tables and types from ` +
          `${taken.from.join(', ')}, to which cPanel had handed them (it does when a database ` +
          `or login of the account is deleted)`,
      );
    }
    // On Yegara `public` belongs to postgres, so PostgreSQL notes that the owner granted no USAGE
    // on it: every login has that by PostgreSQL's defaults. (CONNECT works: cPanel makes the owner
    // a member of the role that owns the database.)
    for (const notice of notices) lines.push(`note from PostgreSQL: ${notice}`);
    const appUrlLogin = env.DATABASE_URL ? loginOf(new URL(env.DATABASE_URL)) : null;
    if (appUrlLogin && appUrlLogin !== target.ownerRole && envFileHasOwnerUrl(dir)) {
      lines.push(
        'warning: .env holds MIGRATION_DATABASE_URL, so the API also has the owner login: ' +
          'move that line to .env.owner (production-services.md §4h)',
      );
    }
    return lines;
  } finally {
    await client.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const at = process.argv.indexOf('--login');
  const login = at === -1 ? undefined : process.argv[at + 1];
  if (at !== -1 && (!login || login.startsWith('--'))) {
    console.error('db:grants: --login needs the app login');
    process.exit(2);
  }
  loadServerEnv();
  grant(process.env, { login }).then(
    (lines) => console.log(lines.map((line) => `db:grants: ${line}`).join('\n')),
    (error) => {
      console.error(`db:grants: failed: ${error.message}`);
      process.exitCode = 1;
    },
  );
}
