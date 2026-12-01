import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';
import type { Logger } from 'pino';

import type { Config } from '../../config/env.js';
import type { TransactionOptions, TransactionRunner, Tx } from '../application/ports.js';

import { connectionLog } from './connection-log.js';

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

const CONNECTION_ERROR =
  /Can't reach database server|ECONNREFUSED|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|Connection terminated|server closed the connection/i;

export function createPrismaClient(
  config: Pick<Config, 'DATABASE_URL'>,
  logger: Logger,
): PrismaClient {
  // Our own pool, so a new physical connection after an outage can be logged as a recovery.
  const pool = new pg.Pool({ connectionString: config.DATABASE_URL });
  const log = connectionLog(logger, 'postgres');
  pool.on('connect', () => log.recovered());
  pool.on('error', (err) => log.failed(err));
  const prisma = new generated.PrismaClient({
    adapter: new PrismaPg(pool, { disposeExternalPool: true }),
    log: [
      { emit: 'event', level: 'warn' },
      { emit: 'event', level: 'error' },
    ],
  });
  prisma.$on('warn', (event) => logger.warn({ prisma: event }, 'prisma warning'));
  prisma.$on('error', (event) => {
    // Unreachable database: every query fails, so log it throttled (PM0.2-S07). Queries cut off
    // by a server shutdown carry no detail, so during an outage every error counts as one.
    if (CONNECTION_ERROR.test(event.message) || log.isDown()) log.failed(new Error(event.message));
    else logger.error({ prisma: event }, 'prisma error');
  });
  return prisma;
}

export class PrismaTransactionRunner implements TransactionRunner {
  constructor(private readonly prisma: PrismaClient) {}

  run<T>(fn: (tx: Tx) => Promise<T>, options?: TransactionOptions): Promise<T> {
    return this.prisma.$transaction((tx) => fn(tx as unknown as Tx), {
      ...(options?.maxWaitMs !== undefined && { maxWait: options.maxWaitMs }),
      ...(options?.timeoutMs !== undefined && { timeout: options.timeoutMs }),
    });
  }
}

/** For infrastructure repositories only: turns the opaque Tx back into a Prisma client. */
export const asPrismaTx = (tx: Tx): TxClient => tx as unknown as TxClient;
