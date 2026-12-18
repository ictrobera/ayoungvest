import * as mysqlSmoke from '../shared/infrastructure/db-smoke.mysql.js';
import * as pgSmoke from '../shared/infrastructure/db-smoke.pg.js';
import { databaseOf } from '../shared/infrastructure/prisma.js';

import { isMain, runCli, type CliDeps } from './cli.js';

// A read-only check of the app's database connection (D-386, D-387), run through
// `node scripts/remote-db.mjs smoke` with the app_user URL (Supabase transaction pooler, 6543),
// or on Yegara with `npm run db:smoke` in the app folder (PP1.14-Y6).
// It keeps nothing it writes, so it is safe on the live database (unlike the integration suite,
// which empties tables). It proves what the API needs from the pooler: the right login over SSL
// (on MySQL: from the same machine, D-653), plain and parallel queries, an interactive
// transaction, and the audit rows still protected. It prints no host or URL.

/** The app's login: `app_user` locally and in CI, `<cpanel-user>_app` on Yegara (§4b). */
export const isAppLogin = (role: string) => role === 'app_user' || /^[a-z0-9]+_app$/.test(role);

export async function smoke(deps: CliDeps): Promise<string> {
  const { prisma } = deps;
  const { auditRowsProtected, connectionFacts } =
    databaseOf(prisma) === 'mysql' ? mysqlSmoke : pgSmoke;
  const who = await connectionFacts(prisma);
  if (!isAppLogin(who.role)) {
    throw new Error(`connected as "${who.role}", expected app_user or <cpanel-user>_app`);
  }
  if (!who.ssl && !who.local) throw new Error('the connection is neither encrypted nor local');
  const counts = await Promise.all(Array.from({ length: 10 }, () => prisma.user.count()));
  const inTx = await prisma.$transaction(async (tx) => ({
    users: await tx.user.count(),
    legal: await tx.legalDocument.count(),
  }));
  // Without the MySQL triggers (D-669) the hash chain check guards the audit log instead.
  const triggersOff = deps.config?.MYSQL_AUDIT_TRIGGERS === 'off' && databaseOf(prisma) === 'mysql';
  if (!triggersOff && !(await auditRowsProtected(prisma))) {
    throw new Error(`${who.role} may change audit rows`);
  }
  return (
    `ok: ${who.role} ${who.ssl ? 'over SSL' : 'on this machine'}; 10 parallel reads (${counts[0]} users); ` +
    `a transaction (${inTx.legal} legal documents); ` +
    (triggersOff
      ? 'audit triggers off, the hash chain check guards audit rows.'
      : 'audit rows protected.')
  );
}

if (isMain(import.meta.url)) await runCli('smoke', smoke);
