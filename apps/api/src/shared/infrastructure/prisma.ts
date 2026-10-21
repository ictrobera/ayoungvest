import { PrismaPg } from '@prisma/adapter-pg';
import type { Logger } from 'pino';

import type { Config } from '../../config/env.js';
import type { TransactionRunner, Tx } from '../application/ports.js';

// Prisma 7 client with the PostgreSQL driver adapter (PM0.2-S05, D-176). Swapping the adapter is
// the MySQL path (PORT-01). The generated client is loaded dynamically so a missing one fails
// with a clear message instead of a bare module-not-found error.
type Generated = typeof import('../../generated/prisma/client.js');

let generated: Generated;
try {
  generated = await import('../../generated/prisma/client.js');
} catch (error) {
  throw new Error(
    'Prisma client not generated. Run `npm run db:generate -w @ayoungvest/api` ' +
      '(it normally runs automatically on npm install).',
    { cause: error },
  );
}

export type PrismaClient = InstanceType<Generated['PrismaClient']>;
type TxClient = Parameters<Parameters<PrismaClient['$transaction']>[0]>[0];

export function createPrismaClient(
  config: Pick<Config, 'DATABASE_URL'>,
  logger: Logger,
): PrismaClient {
  const prisma = new generated.PrismaClient({
    adapter: new PrismaPg({ connectionString: config.DATABASE_URL }),
    log: [
      { emit: 'event', level: 'warn' },
      { emit: 'event', level: 'error' },
    ],
  });
  prisma.$on('warn', (event) => logger.warn({ prisma: event }, 'prisma warning'));
  prisma.$on('error', (event) => logger.error({ prisma: event }, 'prisma error'));
  return prisma;
}

export class PrismaTransactionRunner implements TransactionRunner {
  constructor(private readonly prisma: PrismaClient) {}

  run<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return this.prisma.$transaction((tx) => fn(tx as unknown as Tx));
  }
}

/** For infrastructure repositories only: turns the opaque Tx back into a Prisma client. */
export const asPrismaTx = (tx: Tx): TxClient => tx as unknown as TxClient;
