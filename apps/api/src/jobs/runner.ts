import type { Container } from '../container.js';
import { runTick, type TickResult } from '../shared/infrastructure/jobs.js';
import { OutboxDispatcher } from '../shared/infrastructure/outbox.js';

import { registerJobs, registerOutboxHandlers } from './index.js';

// Runs background work (PP1.14-H1, D-618): the registered jobs, the repeating schedules and the
// outbox, as short ticks over the database. The API process ticks after requests that queued work
// and, with JOB_TICK=timer, every minute; `npm run tick` (src/tick.ts) runs one from cron.

/** The API's own ticks stay short, so a shutdown never waits long. */
export const IN_PROCESS_TICK_BUDGET_MS = 30_000;
/** A cron tick runs for up to a minute less than the interval, and at least 50 seconds (D-670). */
export const cronTickBudgetMs = (minutes: number) => Math.max(50_000, (minutes - 1) * 60_000);
const TICK_INTERVAL_MS = 60_000;

const prepared = new WeakMap<Container, OutboxDispatcher>();

/** Registers the jobs and outbox handlers once per container. */
function prepare(container: Container): OutboxDispatcher {
  let dispatcher = prepared.get(container);
  if (!dispatcher) {
    registerJobs(container.jobRegistry, container);
    registerOutboxHandlers(container.outboxHandlers, container);
    dispatcher = new OutboxDispatcher({
      prisma: container.prisma,
      registry: container.outboxHandlers,
      clock: container.clock,
      logger: container.logger,
      errorReporter: container.errorReporter,
    });
    prepared.set(container, dispatcher);
  }
  return dispatcher;
}

/** One tick; never throws. */
export async function tickOnce(container: Container, budgetMs: number): Promise<TickResult> {
  const dispatcher = prepare(container);
  const { jobRegistry, logger } = container;
  const result = await runTick(
    {
      prisma: container.prisma,
      clock: container.clock,
      scope: container.jobScope,
      logger,
      errorReporter: container.errorReporter,
      processors: jobRegistry.processors(),
      schedules: jobRegistry.schedules(),
      outbox: () => dispatcher.deliverDue(),
    },
    budgetMs,
  );
  if (result.scheduled + result.events + result.jobs + result.failed > 0) {
    logger.info({ ...result }, 'job tick');
  }
  return result;
}

/** Starts this process's ticks; returns the job names. */
export function startJobs(container: Container): string[] {
  prepare(container);
  const { config, jobTicker, lifecycle } = container;
  if (config.JOB_TICK !== 'off') {
    jobTicker.start(
      () => tickOnce(container, IN_PROCESS_TICK_BUDGET_MS),
      config.JOB_TICK === 'timer' ? TICK_INTERVAL_MS : undefined,
    );
    // Runs before Prisma's hook registered by the container (hooks run in reverse).
    lifecycle.onShutdown('job-ticker', () => jobTicker.stop());
  }
  return container.jobRegistry.processors().map(({ name }) => name);
}
