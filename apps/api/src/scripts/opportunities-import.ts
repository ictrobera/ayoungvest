import { readFileSync } from 'node:fs';

import { parse } from 'csv-parse/sync';

import { loadConfig } from '../config/env.js';
import {
  commitImport,
  opportunityImport,
  planImport,
  type ImportPlan,
  type Row,
} from '../modules/opportunities/index.js';
import { PrismaOutboxPublisher } from '../shared/infrastructure/outbox.js';

import { argValue, isMain, runCli, UsageError, type CliDeps } from './cli.js';

// `npm run opportunities:import -w @ayoungvest/api -- --file <listings.csv> [--sources <sources.csv>]
//  --curator <email> [--commit]` (PP1.10-S05a, A-5, D-430). Reads the two seed templates (UTF-8 CSV,
// as exported from Google Sheets or Excel) and prints every problem, row by row. Without --commit
// nothing is saved (the dry run). With --commit, the valid rows are created, published and, when
// marked verified, verified, as the given curator or admin; the worker indexes them afterwards.
const USAGE =
  'usage: npm run opportunities:import -- --file <listings.csv> [--sources <sources.csv>] --curator <email> [--commit]';

const readCsv = (path: string): Row[] =>
  parse(readFileSync(path), {
    columns: true,
    bom: true,
    skip_empty_lines: true,
    trim: true,
  }) as Row[];

export function report(plan: ImportPlan): string[] {
  const line = (kind: string) => (p: ImportPlan['errors'][number]) =>
    `${kind} ${p.file} row ${p.row}: ${p.message}`;
  return [...plan.errors.map(line('error')), ...plan.warnings.map(line('warning'))];
}

export async function importOpportunities(
  deps: CliDeps,
  args: readonly string[],
  log: (line: string) => void = () => {},
): Promise<string> {
  const file = argValue(args, 'file');
  const email = argValue(args, 'curator');
  if (!file || !email) throw new UsageError(USAGE);
  const sourcesFile = argValue(args, 'sources');
  const user = await deps.prisma.user.findUnique({
    where: { emailNormalized: email.trim().toLowerCase() },
    include: { roles: true },
  });
  const roles = user?.roles.map((r) => r.role) ?? [];
  if (!user || !roles.some((role) => role === 'curator' || role === 'admin')) {
    throw new UsageError('--curator must be the email of a curator or admin account');
  }
  const services = opportunityImport({
    ...deps,
    events: new PrismaOutboxPublisher(deps.clock),
    config: loadConfig(),
  });
  const plan = await planImport(
    { sources: sourcesFile ? readCsv(sourcesFile) : [], listings: readCsv(file) },
    services.lookup,
    deps.clock.now(),
  );
  for (const line of report(plan)) log(line);
  const verified = plan.listings.filter((l) => l.verify).length;
  const summary = `${plan.listings.length} listing(s) valid (${verified} verified), ${plan.sources.length} source(s), ${plan.errors.length} error(s), ${plan.warnings.length} warning(s)`;
  if (!args.includes('--commit'))
    return `dry run: ${summary}. Nothing saved; add --commit to import.`;
  const actor = { userId: user.id, roles, emailVerified: true, status: 'active' } as const;
  const result = await commitImport(plan, actor, { ...services, clock: deps.clock });
  for (const p of result.failed) log(`failed ${p.file} row ${p.row}: ${p.message}`);
  return `imported: ${result.published} published (${result.verified} verified), ${result.failed.length} failed; ${summary}.`;
}

if (isMain(import.meta.url)) {
  await runCli('opportunities:import', (deps) =>
    importOpportunities(deps, process.argv.slice(2), (line) => console.log(line)),
  );
}
