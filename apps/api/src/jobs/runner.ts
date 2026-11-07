import { randomBytes } from 'node:crypto';
import { hostname } from 'node:os';

import type { Container } from '../container.js';
import { describeError } from '../shared/infrastructure/connection-log.js';
import { OutboxDispatcher } from '../shared/infrastructure/outbox.js';
import { JobWorkers } from '../shared/infrastructure/queue.js';
import { closeRedis, createRedis } from '../shared/infrastructure/redis.js';

import { registerJobs, registerOutboxHandlers } from './index.js';

// Starts the registered job workers, repeatable schedules and the outbox dispatcher (PM0.2-S06,
// S08). Used by the worker process (worker.ts) and, with WORKER_MODE=in-process, by the API
// process (D-178, D-180).

const SCHEDULE_RETRY_MS = 5_000;
const SCHEDULE_ERROR_REPORT_MS = 60_000;

export async function startJobWorkers(container: Container): Promise<string[]> {
  const { config, logger, lifecycle, jobRegistry, jobQueue } = container;
  registerJobs(jobRegistry, container);
  registerOutboxHandlers(container.outboxHandlers, container);

  const redis = createRedis(config, logger, { forWorker: true });
  const workers = new JobWorkers({
    redis,
    prefix: container.queuePrefix,
    logger,
    errorReporter: container.errorReporter,
  });
  const names = jobRegistry.processors().map(({ name, handler, options }) => {
    workers.start(name, handler, options);
    return name;
  });
  const schedules = jobRegistry.schedules();
  let stopping = false;

  // Several dispatchers may run at once; per-event leases keep delivery single (D-180).
  const dispatcher = new OutboxDispatcher({
    prisma: container.prisma,
    registry: container.outboxHandlers,
    clock: container.clock,
    logger,
    errorReporter: container.errorReporter,
    instanceId: `${hostname()}-${process.pid}-${randomBytes(3).toString('hex')}`,
    workerMode: config.WORKER_MODE,
  });
  dispatcher.start();

  // Runs before the queue and Redis hooks registered by the container (hooks run in reverse).
  lifecycle.onShutdown('job-workers', async () => {
    stopping = true;
    await dispatcher.stop();
    await workers.closeAll();
    for (const { name } of schedules) await jobQueue.unschedule(name);
    await closeRedis(redis);
  });

  // If Redis is down at start, keep retrying instead of exiting, so the process doesn't
  // crash-loop. Warn on the first failure, then at most once a minute (message only). In the
  // background: the workers are already started and must not wait for Redis (PR #64; the nightly
  // audit check from PP1.2-S01 was the first schedule).
  let lastScheduleError: number | undefined;
  const createSchedules = async () => {
    for (const { name, spec, payload } of schedules) {
      while (!stopping) {
        try {
          await jobQueue.schedule(name, spec, payload);
          break;
        } catch (error) {
          const now = Date.now();
          if (
            lastScheduleError === undefined ||
            now - lastScheduleError >= SCHEDULE_ERROR_REPORT_MS
          ) {
            lastScheduleError = now;
            logger.warn(
              { job: name, reason: describeError(error) },
              'could not create job schedule; retrying every 5 s',
            );
          }
          await new Promise((resolve) => setTimeout(resolve, SCHEDULE_RETRY_MS));
        }
      }
    }
  };
  void createSchedules();
  return names;
}
