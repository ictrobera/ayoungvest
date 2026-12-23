import { auditRowsProtected, connectionFacts } from '../shared/infrastructure/db-smoke.pg.js';

import { isMain, runCli, type CliDeps } from './cli.js';

// A read-only check of the app's database connection (D-386, D-387), run on Yegara with
// `npm run db:smoke` in the app folder (PP1.14-Y6).
// It keeps nothing it writes, so it is safe on the live database (unlike the integration suite,
// which empties tables). It proves what the API needs: the right login, over SSL or on this
// machine, plain and parallel queries, an interactive transaction, and the audit rows still
// protected. It prints no host or URL.

/** The app's login: `app_user` locally and in CI, `<cpanel-user>_app` on Yegara (§4b). */
export const isAppLogin = (role: string) => role === 'app_user' || /^[a-z0-9]+_app$/.test(role);

export async function smoke(deps: CliDeps): Promise<string> {
  const { prisma } = deps;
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
  if (!(await auditRowsProtected(prisma))) {
    throw new Error(`${who.role} may change audit rows`);
  }
  return (
    `ok: ${who.role} ${who.ssl ? 'over SSL' : 'on this machine'}; 10 parallel reads (${counts[0]} users); ` +
    `a transaction (${inTx.legal} legal documents); audit rows protected.`
  );
}

if (isMain(import.meta.url)) await runCli('smoke', smoke);
