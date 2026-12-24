import { isLocalPostgres } from '../config/env.js';
import {
  auditRowsProtected,
  beyondRows,
  connectionFacts,
} from '../shared/infrastructure/db-smoke.pg.js';

import { isMain, runCli, type CliDeps } from './cli.js';

// A read-only check of the app's database connection (D-386, D-387), run on Yegara with
// `npm run db:smoke` in the app folder (PP1.14-Y6).
// It writes nothing, so it is safe on the live database (unlike the integration suite, which
// empties tables). It proves what the API needs and no more: the app's own login, over SSL or on
// this machine, plain and parallel queries, an interactive transaction, the audit rows still
// protected, and no right beyond reading and writing rows (D-251, D-692). It prints no host or URL.

/** The app's login: `app_user` locally and in CI, `<cpanel-user>_app` on Yegara (D-692). */
export const isAppLogin = (role: string) => role === 'app_user' || /^[a-z0-9]+_app$/.test(role);

/**
 * True when the connection can't be read on the way: encrypted, or to a server on this machine by
 * the URL (a socket or localhost, the rule the config applies in production, D-678).
 */
export const transportOk = (ssl: boolean, databaseUrl: string) =>
  ssl || isLocalPostgres(databaseUrl) === true;

/** At most eight items of a list, then how many more. */
export const listed = (items: string[]) =>
  items.length > 8
    ? `${items.slice(0, 8).join(', ')} and ${items.length - 8} more`
    : items.join(', ');

export async function smoke(
  deps: CliDeps,
  databaseUrl = process.env.DATABASE_URL ?? '',
): Promise<string> {
  const { prisma } = deps;
  const who = await connectionFacts(prisma);
  if (!isAppLogin(who.role)) {
    throw new Error(`connected as "${who.role}", expected app_user or <cpanel-user>_app`);
  }
  if (!transportOk(who.ssl, databaseUrl)) {
    throw new Error('the connection is neither encrypted nor local');
  }
  const counts = await Promise.all(Array.from({ length: 10 }, () => prisma.user.count()));
  const inTx = await prisma.$transaction(async (tx) => ({
    users: await tx.user.count(),
    legal: await tx.legalDocument.count(),
  }));
  // What it owns first: after cPanel hands the tables over, that is why the rest fails (D-692).
  const rights = await beyondRows(prisma);
  if (rights.owned.length > 0) {
    throw new Error(
      `${who.role} owns ${listed(rights.owned)}: as the owner, npm run db:grants takes back our ` +
        `tables from the database's role (cPanel hands them over when a database or login is ` +
        `deleted) and names the rest (production-services.md §4h)`,
    );
  }
  if (rights.beyond.length > 0) {
    throw new Error(`${who.role} may do more than read and write rows on ${listed(rights.beyond)}`);
  }
  if (!(await auditRowsProtected(prisma))) {
    throw new Error(`${who.role} may change audit rows`);
  }
  if (rights.migrations) throw new Error(`${who.role} may read the migration history`);
  return (
    `ok: ${who.role} ${who.ssl ? 'over SSL' : 'on this machine'}; 10 parallel reads (${counts[0]} users); ` +
    `a transaction (${inTx.legal} legal documents); audit rows protected; ` +
    `rows only (owns nothing; no more than rows on the ${rights.tables} tables; no migration history).`
  );
}

if (isMain(import.meta.url)) await runCli('smoke', (deps) => smoke(deps));
