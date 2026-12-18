import { pathToFileURL } from 'node:url';

import { loadConfig, type Config } from '../config/env.js';
import { PrismaDisplayNames } from '../modules/identity/infrastructure/prisma-display-names.js';
import { DomainError } from '../shared/application/errors.js';
import { systemClock } from '../shared/domain/clock.js';
import { createLogger } from '../shared/infrastructure/logger.js';
import {
  createPrismaClient,
  PrismaTransactionRunner,
  type PrismaClient,
} from '../shared/infrastructure/prisma.js';

// Shared setup for operator commands (PP1.2-S02): the database, transactions, names and clock,
// without jobs or HTTP. Commands print one line and exit non-zero on failure.

export type CliDeps = {
  prisma: PrismaClient;
  /** Settings a command reads (the smoke check: MYSQL_AUDIT_TRIGGERS). */
  config?: Pick<Config, 'MYSQL_AUDIT_TRIGGERS'>;
  tx: PrismaTransactionRunner;
  displayNames: PrismaDisplayNames;
  clock: typeof systemClock;
};

/** True when the file is the command being run (not imported by a test). */
export const isMain = (moduleUrl: string) =>
  process.argv[1] !== undefined && moduleUrl === pathToFileURL(process.argv[1]).href;

/** The value after `--name`, or undefined. */
export function argValue(args: readonly string[], name: string): string | undefined {
  const at = args.indexOf(`--${name}`);
  return at >= 0 ? args[at + 1] : undefined;
}

export class UsageError extends Error {
  override readonly name = 'UsageError';
}

/**
 * The config for a command run from a shell (PP1.14-Y8). A command serves nothing, so it has no
 * port; Render injects PORT and the Yegara .env doesn't list it (app.cjs and tick.ts default it).
 * Without this the first Yegara release stopped at `db-seed` with "PORT — missing".
 */
export function loadCliConfig(): Config {
  process.env.PORT ??= '3000';
  return loadConfig();
}

export async function runCli(command: string, run: (deps: CliDeps) => Promise<string>) {
  const config = loadCliConfig();
  const prisma = createPrismaClient(config, createLogger(config, { service: 'cli' }));
  try {
    const message = await run({
      prisma,
      config,
      tx: new PrismaTransactionRunner(prisma),
      displayNames: new PrismaDisplayNames(prisma),
      clock: systemClock,
    });
    console.log(`${command}: ${message}`);
  } catch (error) {
    const known = error instanceof UsageError || error instanceof DomainError;
    const text = known ? describe(error) : String(error);
    console.error(`${command}: ${text}`);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

const MESSAGES: Record<string, string> = {
  NOT_FOUND: 'no account with that email address.',
  ALREADY_ADMIN: 'that account is already an admin.',
  USER_NOT_ELIGIBLE: 'the account must be active with a confirmed email address.',
};

function describe(error: Error): string {
  if (error instanceof DomainError) return MESSAGES[error.code] ?? error.code;
  return error.message;
}
