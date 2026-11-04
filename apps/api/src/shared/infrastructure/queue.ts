import { Queue, UnrecoverableError, Worker } from 'bullmq';
import type { Redis } from 'ioredis';

import { PermanentJobError } from '../application/errors.js';
import type {
  ErrorReporter,
  JobName,
  JobOptions,
  JobPayloads,
  JobQueue,
} from '../application/ports.js';

import type { Logger } from './logger.js';

// BullMQ adapter for the JobQueue port (PM0.2-S06, plan M0.2 T6). One queue per job name.

export type JobContext = { id: string; attempt: number };
export type JobHandler<N extends JobName> = (
  payload: JobPayloads[N],
  job: JobContext,
) => Promise<void>;
/** `pattern` is a cron expression; give `tz` so it doesn't depend on the server's time zone. */
export type ScheduleSpec = { every: number } | { pattern: string; tz?: string };

const DEFAULT_ATTEMPTS = 5;
const DEFAULT_BACKOFF_MS = 1_000;

export class BullMqJobQueue implements JobQueue {
  private readonly queues = new Map<string, Queue>();

  constructor(private readonly deps: { redis: Redis; prefix: string }) {}

  async enqueue<N extends JobName>(
    name: N,
    payload: JobPayloads[N],
    options: JobOptions = {},
  ): Promise<void> {
    await this.queue(name).add(name, payload, {
      ...(options.jobId === undefined ? {} : { jobId: options.jobId }),
      ...(options.delay === undefined ? {} : { delay: options.delay }),
      attempts: options.attempts ?? DEFAULT_ATTEMPTS,
      backoff: { type: 'exponential', delay: options.backoffMs ?? DEFAULT_BACKOFF_MS },
      removeOnComplete: options.removeOnComplete ? true : 1_000,
      removeOnFail:
        options.keepFailedForSeconds === undefined ? 5_000 : { age: options.keepFailedForSeconds },
    });
  }

  /** Creates or updates the repeatable schedule for `name` (one schedule per job name). */
  async schedule<N extends JobName>(
    name: N,
    spec: ScheduleSpec,
    payload: JobPayloads[N],
  ): Promise<void> {
    await this.queue(name).upsertJobScheduler(name, spec, { name, data: payload });
  }

  async unschedule(name: JobName): Promise<void> {
    await this.queue(name).removeJobScheduler(name);
  }

  async close(): Promise<void> {
    await Promise.all([...this.queues.values()].map((queue) => queue.close()));
    this.queues.clear();
  }

  private queue(name: string): Queue {
    let queue = this.queues.get(name);
    if (!queue) {
      queue = new Queue(name, { connection: this.deps.redis, prefix: this.deps.prefix });
      this.queues.set(name, queue);
    }
    return queue;
  }
}

type WorkerDeps = {
  /** Must be created with `forWorker: true` (maxRetriesPerRequest: null). */
  redis: Redis;
  prefix: string;
  logger: Logger;
  errorReporter: ErrorReporter;
};

/** Starts BullMQ workers; `closeAll()` waits for running jobs to finish. */
export class JobWorkers {
  private readonly workers: Worker[] = [];

  constructor(private readonly deps: WorkerDeps) {}

  start<N extends JobName>(
    name: N,
    handler: JobHandler<N>,
    options: { concurrency?: number } = {},
  ): void {
    const { logger, errorReporter } = this.deps;
    const worker = new Worker<JobPayloads[N]>(
      name,
      async (job) => {
        try {
          await handler(job.data, { id: job.id ?? '', attempt: job.attemptsMade + 1 });
        } catch (error) {
          // Retrying can't help: fail now instead of using the remaining attempts (PM0.2-S10).
          if (error instanceof PermanentJobError) throw new UnrecoverableError(error.message);
          throw error;
        }
      },
      {
        connection: this.deps.redis,
        prefix: this.deps.prefix,
        concurrency: options.concurrency ?? 1,
      },
    );
    // Logs carry the job name and id only, never the payload (it may hold personal data).
    worker.on('completed', (job) => logger.debug({ job: name, jobId: job.id }, 'job completed'));
    worker.on('failed', (job, err) => {
      const attempts = job?.opts.attempts ?? 1;
      const attemptsMade = job?.attemptsMade ?? attempts;
      logger.warn({ job: name, jobId: job?.id, attempt: attemptsMade, err }, 'job failed');
      if (attemptsMade >= attempts) {
        errorReporter.captureException(err, { job: name, jobId: job?.id, attempts });
      }
    });
    worker.on('error', (err) => logger.error({ job: name, err }, 'job worker error'));
    this.workers.push(worker);
  }

  async closeAll(): Promise<void> {
    await Promise.all(this.workers.map((worker) => worker.close()));
    this.workers.length = 0;
  }
}
