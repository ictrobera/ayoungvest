import type { Container } from '../container.js';
import { JobWorkers } from '../shared/infrastructure/queue.js';
import { closeRedis, createRedis } from '../shared/infrastructure/redis.js';

import { registerJobs } from './index.js';

// Starts the registered job workers and repeatable schedules (PM0.2-S06). Used by the worker
// process (worker.ts) and, with WORKER_MODE=in-process, by the API process (D-178).

const SCHEDULE_RETRY_MS = 5_000;

export async function startJobWorkers(container: Container): Promise<string[]> {
  const { config, logger, lifecycle, jobRegistry, jobQueue } = container;
  registerJobs(jobRegistry, container);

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

  // Runs before the queue and Redis hooks registered by the container (hooks run in reverse).
  lifecycle.onShutdown('job-workers', async () => {
    stopping = true;
    await workers.closeAll();
    for (const { name } of schedules) await jobQueue.unschedule(name);
    await closeRedis(redis);
  });

  // If Redis is down at start, keep retrying instead of exiting, so the process doesn't
  // crash-loop; ioredis logs each failed reconnect.
  for (const { name, spec, payload } of schedules) {
    while (!stopping) {
      try {
        await jobQueue.schedule(name, spec, payload);
        break;
      } catch (error) {
        logger.warn({ job: name, err: error }, 'could not create job schedule; retrying in 5 s');
        await new Promise((resolve) => setTimeout(resolve, SCHEDULE_RETRY_MS));
      }
    }
  }
  return names;
}
