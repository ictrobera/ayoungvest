import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { PrismaPg } from '@prisma/adapter-pg';
import * as mariadb from 'mariadb';
import pg from 'pg';
import type { Logger } from 'pino';

import type { Config } from '../../config/env.js';
import type { TransactionOptions, TransactionRunner, Tx } from '../application/ports.js';

import { connectionLog } from './connection-log.js';

// Prisma 7 client with the PostgreSQL driver adapter (PM0.2-S05, D-176), or, for a mysql:// URL,
// the MySQL client generated from prisma/mysql/schema.prisma with the MariaDB/MySQL adapter
// (PP1.14-Y2, D-648), side by side until the move to Yegara is finished. The generated clients
// are loaded dynamically so a missing one fails with a clear message instead of a bare
// module-not-found error.
type Generated = typeof import('../../generated/prisma/client.js');
type GeneratedMysql = typeof import('../../generated/prisma-mysql/client.js');

let generated: Generated;
let generatedMysql: GeneratedMysql;
try {
  generated = await import('../../generated/prisma/client.js');
  generatedMysql = await import('../../generated/prisma-mysql/client.js');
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

export type DatabaseProvider = 'postgresql' | 'mysql';

export const providerOf = (url: string): DatabaseProvider =>
  url.startsWith('mysql:') ? 'mysql' : 'postgresql';

// The provider of the client this process created (one database per process).
let provider: DatabaseProvider = 'postgresql';
const providers = new WeakMap<object, DatabaseProvider>();

/**
 * The database a client created here talks to, for choosing a module's raw-SQL adapter
 * (`*.pg.ts` or `*.mysql.ts`) at composition (PP1.14-Y3, D-656).
 */
export const databaseOf = (prisma: object): DatabaseProvider =>
  providers.get(prisma) ?? 'postgresql';

/**
 * A case-insensitive text filter (D-652): `mode: 'insensitive'` on PostgreSQL; on MySQL nothing,
 * because the utf8mb4_0900_ai_ci collation already ignores case (and Prisma refuses `mode` there).
 */
export const insensitive = (): { mode?: 'insensitive' } =>
  provider === 'mysql' ? {} : { mode: 'insensitive' };

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

/**
 * MariaDB/MySQL pool settings from a mysql:// URL. `size` (DATABASE_POOL_SIZE, D-670) comes before
 * the URL's connection_limit.
 */
export function mysqlPoolConfig(url: string, size?: number): mariadb.PoolConfig {
  const u = new URL(url);
  const limit = size ?? Number(u.searchParams.get('connection_limit') ?? '');
  return {
    host: u.hostname.replace(/^\[|\]$/g, ''),
    port: u.port ? Number(u.port) : 3306,
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: decodeURIComponent(u.pathname.slice(1)),
    ...(Number.isInteger(limit) && limit > 0 && { connectionLimit: limit }),
    // MySQL 8's default login (caching_sha2_password) without TLS needs the server's key; only on
    // the same machine (Yegara's localhost), where nothing travels over a network (D-653).
    allowPublicKeyRetrieval: LOCAL_HOSTS.has(u.hostname),
    // As the adapter sets for a pool it creates itself.
    prepareCacheLength: 0,
    // PostgreSQL's default, which the code's locking relies on (D-655): after an update has
    // locked a row, the next read sees what others committed. MySQL's default (REPEATABLE READ)
    // would read an older snapshot, and caps checked that way let concurrent requests through.
    initSql: "SET SESSION transaction_isolation = 'READ-COMMITTED'",
  };
}

/**
 * A JSON field path for a Prisma filter (D-655): an array of keys on PostgreSQL, a `$."a"."b"`
 * path on MySQL (keys quoted, so `member:<id>` works). Typed as the PostgreSQL form, which the shared client type expects.
 */
export const jsonPath = (...keys: string[]): string[] =>
  provider === 'mysql'
    ? (`$${keys.map((k) => `.${JSON.stringify(k)}`).join('')}` as unknown as string[])
    : keys;

const LOG_EVENTS = {
  log: [
    { emit: 'event' as const, level: 'warn' as const },
    { emit: 'event' as const, level: 'error' as const },
  ],
};
const pgClient = (adapter: PrismaPg) => new generated.PrismaClient({ adapter, ...LOG_EVENTS });

export function createPrismaClient(
  config: Pick<Config, 'DATABASE_URL'> & Partial<Pick<Config, 'DATABASE_POOL_SIZE'>>,
  logger: Logger,
): PrismaClient {
  provider = providerOf(config.DATABASE_URL);
  const log = connectionLog(logger, provider === 'mysql' ? 'mysql' : 'postgres');
  let prisma: ReturnType<typeof pgClient>;
  // Our own pool, so a new physical connection after an outage can be logged as a recovery.
  if (provider === 'mysql') {
    const pool = mariadb.createPool(
      mysqlPoolConfig(config.DATABASE_URL, config.DATABASE_POOL_SIZE),
    );
    pool.on('connection', () => log.recovered());
    // Same models and queries as the PostgreSQL client; only the column types underneath differ
    // (AccountDeletion.purgedModules is a JSON array), so the one client type serves both.
    prisma = new generatedMysql.PrismaClient({
      adapter: new PrismaMariaDb(pool, { disposeExternalPool: true }),
      ...LOG_EVENTS,
    }) as unknown as typeof prisma;
  } else {
    const pool = new pg.Pool({ connectionString: config.DATABASE_URL });
    pool.on('connect', () => log.recovered());
    pool.on('error', (err) => log.failed(err));
    prisma = pgClient(new PrismaPg(pool, { disposeExternalPool: true }));
  }
  providers.set(prisma, provider);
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
