import { CronExpressionParser } from 'cron-parser';

import type { PrismaClient } from '../../generated/prisma/client.js';
import { JobDeferredError, PermanentJobError } from '../application/errors.js';
import type {
  ErrorReporter,
  JobName,
  JobOptions,
  JobPayloads,
  JobQueue,
} from '../application/ports.js';
import type { Clock } from '../domain/clock.js';
import { newId } from '../domain/ids.js';

import { describeError } from './connection-log.js';
import { truncateError } from './outbox.js';

// Background jobs in the database (PP1.14-H1, D-618). Shared hosting has no Redis and no always-on
// worker, so a job is a row in `jobs` and a repeating job is a row in `job_schedules`. A short
// tick (runTick) claims what is due with a conditional update, the affected-rows count telling
// whether this tick won the row (portable to MySQL: no SKIP LOCKED), runs it and stops within a
// time budget. Several ticks may run at once (several processes, or cron during a request's tick);
// claims keep each job to one of them.

export type JobContext = { id: string; attempt: number };
export type JobHandler<N extends JobName> = (
  payload: JobPayloads[N],
  job: JobContext,
) => Promise<void>;
/** `pattern` is a cron expression; give `tz` so it doesn't depend on the server's time zone. */
export type ScheduleSpec = { every: number } | { pattern: string; tz?: string };

const DEFAULT_ATTEMPTS = 5;
const DEFAULT_BACKOFF_MS = 1_000;
/** A claimed job not finished by then (the tick died) may be claimed again. */
const LEASE_MS = 10 * 60_000;
/** Finished rows are kept this long (de-duplication, and a look when something goes wrong). */
const KEEP_DONE_MS = 24 * 60 * 60_000;
const KEEP_FAILED_MS = 30 * 24 * 60 * 60_000;
const BATCH = 20;

type Db = Pick<PrismaClient, 'job' | 'jobSchedule'>;
type Log = (obj: Record<string, unknown>, msg: string) => void;
type JobLogger = { debug: Log; info: Log; warn: Log; error: Log };

/**
 * The JobQueue port on the `jobs` table. `onEnqueued` lets the process run a tick soon;
 * `priorityOf` gives a job's priority when the caller doesn't (emails, D-663).
 */
export class DbJobQueue implements JobQueue {
  constructor(
    private readonly deps: {
      prisma: Db;
      clock: Clock;
      scope: string;
      onEnqueued?: () => void;
      priorityOf?: (name: JobName, payload: unknown) => number;
    },
  ) {}

  async enqueue<N extends JobName>(
    name: N,
    payload: JobPayloads[N],
    options: JobOptions = {},
  ): Promise<void> {
    const now = this.deps.clock.now();
    // A second enqueue with the same key is ignored while the first row exists (as before).
    await this.deps.prisma.job.createMany({
      data: [
        {
          id: newId(),
          scope: this.deps.scope,
          name,
          payload: payload as object,
          dedupeKey:
            options.jobId === undefined ? null : `${this.deps.scope}/${name}/${options.jobId}`,
          runAt: new Date(now.getTime() + (options.delay ?? 0)),
          maxAttempts: options.attempts ?? DEFAULT_ATTEMPTS,
          backoffMs: options.backoffMs ?? DEFAULT_BACKOFF_MS,
          priority: options.priority ?? this.deps.priorityOf?.(name, payload) ?? 0,
          removeOnComplete: options.removeOnComplete ?? false,
          keepFailedSec: options.keepFailedForSeconds ?? null,
          createdAt: now,
        },
      ],
      skipDuplicates: true,
    });
    this.deps.onEnqueued?.();
  }
}

/** The next run after `after` for a schedule. */
export function nextRun(spec: ScheduleSpec, after: Date): Date {
  if ('every' in spec) return new Date(after.getTime() + spec.every);
  return CronExpressionParser.parse(spec.pattern, {
    currentDate: after,
    ...(spec.tz ? { tz: spec.tz } : {}),
  })
    .next()
    .toDate();
}

type Processor = { name: JobName; handler: JobHandler<JobName> };
type Schedule = { name: JobName; spec: ScheduleSpec; payload: JobPayloads[JobName] };

export type TickDeps = {
  prisma: Db;
  clock: Clock;
  /** Only this scope's jobs and schedules (D-618; see Job.scope). */
  scope: string;
  logger: JobLogger;
  errorReporter: ErrorReporter;
  processors: readonly Processor[];
  schedules: readonly Schedule[];
  /** Delivers due outbox events; returns how many it handled. */
  outbox?: () => Promise<number>;
};

export type TickResult = { scheduled: number; events: number; jobs: number; failed: number };

/**
 * One tick: queue the due repeating jobs, deliver outbox events, run due jobs; repeat while work
 * appears and the budget lasts (events queue jobs, jobs publish events). Never throws: a failing
 * database is logged and the next tick tries again.
 */
export async function runTick(deps: TickDeps, budgetMs: number): Promise<TickResult> {
  const started = deps.clock.now().getTime();
  const left = () => started + budgetMs - deps.clock.now().getTime();
  const result: TickResult = { scheduled: 0, events: 0, jobs: 0, failed: 0 };
  const deferred: Deferred = [];
  try {
    result.scheduled = await queueDueSchedules(deps);
    for (;;) {
      const events = deps.outbox ? await deps.outbox() : 0;
      const ran = left() > 0 ? await runDueJobs(deps, left, result, deferred) : 0;
      result.events += events;
      if ((events === 0 && ran === 0) || left() <= 0) break;
    }
    await deps.prisma.job.deleteMany({
      where: { scope: deps.scope, purgeAt: { lte: deps.clock.now() } },
    });
  } catch (error) {
    deps.logger.warn({ reason: describeError(error) }, 'job tick failed');
  }
  return result;
}

/** Creates missing schedule rows, then queues each due schedule once (claimed by moving it on). */
async function queueDueSchedules(deps: TickDeps): Promise<number> {
  const { prisma, clock, scope } = deps;
  const now = clock.now();
  if (deps.schedules.length === 0) return 0;
  await prisma.jobSchedule.createMany({
    data: deps.schedules.map(({ name, spec }) => ({ scope, name, nextRunAt: nextRun(spec, now) })),
    skipDuplicates: true,
  });
  const due = await prisma.jobSchedule.findMany({
    where: { scope, name: { in: deps.schedules.map((s) => s.name) }, nextRunAt: { lte: now } },
  });
  let queued = 0;
  for (const row of due) {
    const schedule = deps.schedules.find((s) => s.name === row.name)!;
    // Missed runs (the host was down) collapse into one; the next is counted from now.
    const claimed = await prisma.jobSchedule.updateMany({
      where: { scope, name: row.name, nextRunAt: row.nextRunAt },
      data: { nextRunAt: nextRun(schedule.spec, now) },
    });
    if (claimed.count !== 1) continue;
    await prisma.job.createMany({
      data: [
        {
          id: newId(),
          scope,
          name: row.name,
          payload: schedule.payload as object,
          dedupeKey: `${scope}/${row.name}/schedule-${row.nextRunAt.getTime()}`,
          runAt: now,
          maxAttempts: 1,
          backoffMs: DEFAULT_BACKOFF_MS,
          createdAt: now,
        },
      ],
      skipDuplicates: true,
    });
    queued += 1;
  }
  return queued;
}

const due = (now: Date) => ({
  doneAt: null,
  failedAt: null,
  runAt: { lte: now },
  OR: [{ lockedUntil: null }, { lockedUntil: { lt: now } }],
});

/** Name and priority pairs a processor deferred during this tick (JobDeferredError). */
type Deferred = { name: string; priority: number }[];

async function runDueJobs(
  deps: TickDeps,
  left: () => number,
  result: TickResult,
  deferred: Deferred,
): Promise<number> {
  const { prisma, clock } = deps;
  const names = deps.processors.map((p) => p.name);
  let ran = 0;
  // A deferral leaves its job (and those like it) due; the next batch skips them, so the jobs
  // behind them still run in this tick.
  for (let again = true; again && left() > 0;) {
    again = false;
    const candidates = await prisma.job.findMany({
      where: {
        ...due(clock.now()),
        scope: deps.scope,
        name: { in: names },
        ...(deferred.length > 0 ? { NOT: deferred } : {}),
      },
      // Lower priority numbers first (security emails, D-663), then oldest first.
      orderBy: [{ priority: 'asc' }, { runAt: 'asc' }, { id: 'asc' }],
      take: BATCH,
      select: { id: true, name: true, priority: true },
    });
    for (const { id, name, priority } of candidates) {
      if (left() <= 0) break;
      if (deferred.some((d) => d.name === name && d.priority === priority)) continue;
      const now = clock.now();
      const claimed = await prisma.job.updateMany({
        where: { id, ...due(now) },
        data: { lockedUntil: new Date(now.getTime() + LEASE_MS), attempts: { increment: 1 } },
      });
      if (claimed.count !== 1) continue;
      const row = await prisma.job.findUniqueOrThrow({ where: { id } });
      if (await runOne(deps, row, result)) ran += 1;
      else {
        deferred.push({ name: row.name, priority: row.priority });
        again = true;
      }
    }
  }
  return ran;
}

/** Gives a claimed job back untouched: not run, the attempt not counted. */
async function release(deps: TickDeps, id: string): Promise<void> {
  await deps.prisma.job.update({
    where: { id },
    data: { lockedUntil: null, attempts: { decrement: 1 } },
  });
}

type JobRow = {
  id: string;
  name: string;
  priority: number;
  payload: unknown;
  attempts: number;
  maxAttempts: number;
  backoffMs: number;
  removeOnComplete: boolean;
  keepFailedSec: number | null;
};

/** Runs a claimed job; false when its processor deferred it (given back, nothing counted). */
async function runOne(deps: TickDeps, row: JobRow, result: TickResult): Promise<boolean> {
  const { prisma, clock, logger } = deps;
  if (row.attempts > row.maxAttempts) {
    // Claimed again after its last attempt: the process running it ended mid-job (its lease ran
    // out). Running it again could end the next process too, every lease, for good (R1b-F3, D-627).
    await markFailed(deps, row, new Error('the process ended during the last attempt'), result);
    return true;
  }
  const processor = deps.processors.find((p) => p.name === row.name)!;
  // Logs carry the job name and id only, never the payload (it may hold personal data).
  try {
    await processor.handler(row.payload as JobPayloads[JobName], {
      id: row.id,
      attempt: row.attempts,
    });
    const now = clock.now();
    if (row.removeOnComplete) await prisma.job.delete({ where: { id: row.id } });
    else {
      await prisma.job.update({
        where: { id: row.id },
        data: { doneAt: now, lockedUntil: null, purgeAt: new Date(now.getTime() + KEEP_DONE_MS) },
      });
    }
    result.jobs += 1;
    logger.debug({ job: row.name, jobId: row.id }, 'job completed');
  } catch (error) {
    if (error instanceof JobDeferredError) {
      await release(deps, row.id);
      logger.info(
        { job: row.name, priority: row.priority, reason: error.message },
        'jobs deferred',
      );
      return false;
    }
    logger.warn({ job: row.name, jobId: row.id, attempt: row.attempts, err: error }, 'job failed');
    if (error instanceof PermanentJobError || row.attempts >= row.maxAttempts) {
      await markFailed(deps, row, error, result);
    } else {
      const now = clock.now();
      await prisma.job.update({
        where: { id: row.id },
        data: {
          runAt: new Date(now.getTime() + row.backoffMs * 2 ** (row.attempts - 1)),
          lockedUntil: null,
          lastError: truncateError(error),
        },
      });
    }
  }
  return true;
}

/** The job's last attempt failed: kept with its error for a while, and reported. */
async function markFailed(
  deps: TickDeps,
  row: JobRow,
  error: unknown,
  result: TickResult,
): Promise<void> {
  const now = deps.clock.now();
  result.failed += 1;
  await deps.prisma.job.update({
    where: { id: row.id },
    data: {
      failedAt: now,
      lockedUntil: null,
      lastError: truncateError(error),
      purgeAt: new Date(
        now.getTime() + (row.keepFailedSec === null ? KEEP_FAILED_MS : row.keepFailedSec * 1000),
      ),
    },
  });
  deps.errorReporter.captureException(error, {
    job: row.name,
    jobId: row.id,
    attempts: row.attempts,
  });
}

/**
 * Runs ticks inside a long-running process (PP1.14-H1): right after a job is queued (its row is
 * written outside the caller's transaction, so it is visible at once); after a response when an
 * outbox event was published during it (the event exists only once the request's transaction has
 * committed); and every `intervalMs` when given (a host that keeps the process up, like Render; on
 * Yegara a cron runs the rest). Does nothing until started. One tick at a time per process; work
 * queued during a tick is picked up by that tick's loop or the next one.
 */
export class JobTicker {
  private started = false;
  private pending = false;
  private running: Promise<void> | undefined;
  private again = false;
  private timer: NodeJS.Timeout | undefined;
  private soon: NodeJS.Timeout | undefined;
  private tick: () => Promise<unknown> = async () => {};

  start(tick: () => Promise<unknown>, intervalMs?: number): void {
    this.tick = tick;
    this.started = true;
    this.run();
    if (intervalMs !== undefined) {
      this.timer = setInterval(() => this.run(), intervalMs);
      this.timer.unref();
    }
  }

  /** A job was queued: run a tick shortly. */
  request(): void {
    if (!this.started || this.soon) return;
    this.soon = setTimeout(() => {
      this.soon = undefined;
      this.run();
    }, 20);
    this.soon.unref();
  }

  /** An event was published inside a transaction: run a tick once the response is sent. */
  requestAfterResponse(): void {
    this.pending = true;
  }

  /** Called when a response has been sent. */
  flush(): void {
    if (!this.pending) return;
    this.pending = false;
    this.run();
  }

  run(): void {
    if (!this.started) return;
    if (this.running) {
      this.again = true;
      return;
    }
    this.running = this.tick()
      .then(() => undefined)
      .finally(() => {
        this.running = undefined;
        if (this.again) {
          this.again = false;
          this.run();
        }
      });
  }

  /** Stops ticking; waits for the tick in progress. */
  async stop(): Promise<void> {
    this.started = false;
    clearInterval(this.timer);
    clearTimeout(this.soon);
    await this.running;
  }
}
