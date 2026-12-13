import * as mysqlSmoke from '../shared/infrastructure/db-smoke.mysql.js';
import * as pgSmoke from '../shared/infrastructure/db-smoke.pg.js';
import { databaseOf } from '../shared/infrastructure/prisma.js';

import { isMain, runCli, type CliDeps } from './cli.js';

// A read-only check of the app's database connection (D-386, D-387), run through
// `node scripts/remote-db.mjs smoke` with the app_user URL (Supabase transaction pooler, 6543).
// It keeps nothing it writes, so it is safe on the live database (unlike the integration suite,
// which empties tables). It proves what the API needs from the pooler: the right login over SSL
// (on MySQL: from the same machine, D-653), plain and parallel queries, an interactive
// transaction, and the audit rows still protected. It prints no host or URL.

export async function smoke(deps: CliDeps): Promise<string> {
  const { prisma } = deps;
  const { auditRowsProtected, connectionFacts } =
    databaseOf(prisma) === 'mysql' ? mysqlSmoke : pgSmoke;
  const who = await connectionFacts(prisma);
  if (who.role !== 'app_user') throw new Error(`connected as "${who.role}", expected app_user`);
  if (!who.ssl && !who.local) throw new Error('the connection is neither encrypted nor local');
  const counts = await Promise.all(Array.from({ length: 10 }, () => prisma.user.count()));
  const inTx = await prisma.$transaction(async (tx) => ({
    users: await tx.user.count(),
    legal: await tx.legalDocument.count(),
  }));
  if (!(await auditRowsProtected(prisma))) throw new Error('app_user may change audit rows');
  return (
    `ok: app_user ${who.ssl ? 'over SSL' : 'on this machine'}; 10 parallel reads (${counts[0]} users); ` +
    `a transaction (${inTx.legal} legal documents); audit rows protected.`
  );
}

if (isMain(import.meta.url)) await runCli('smoke', smoke);
