import { randomUUID } from 'node:crypto';

import { afterEach, describe, expect, it } from 'vitest';

import type { Container } from '../../src/container.js';
import { JobRegistry } from '../../src/jobs/registry.js';
import { startJobs } from '../../src/jobs/runner.js';
import { PermanentJobError } from '../../src/shared/application/errors.js';
import type { ErrorContext, ErrorReporter } from '../../src/shared/application/ports.js';
import { runTick } from '../../src/shared/infrastructure/jobs.js';
import { buildTestApp } from '../helpers/app.js';

// Background jobs in the database (PP1.14-H1, D-618): enqueue, ticks, retries, de-duplication,
// delays, schedules, scopes and the in-process ticker. Each test has its own scope (Job.scope).

declare module '../../src/shared/application/ports.js' {
  interface JobPayloads {
    'test.echo': { n: number; at: string };
    'test.flaky': { id: string };
    'test.broken': { id: string };
    'test.slow': { id: string };
    'test.tick': { id: string };
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const MINUTE = 60_000;

class FakeErrorReporter implements ErrorReporter {
  readonly reports: { error: unknown; context: ErrorContext }[] = [];
  captureException(error: unknown, context: ErrorContext): void {
    this.reports.push({ error, context });
  }
  async flush(): Promise<void> {}
}

let current: Container | undefined;

/** A test's own container and registry: ticks run only the processors and schedules given here. */
function setup(scope = `test-${randomUUID()}`) {
  const reporter = new FakeErrorReporter();
  const { container, clock } = buildTestApp({ errorReporter: reporter, jobScope: scope });
  current = container;
  const registry = new JobRegistry();
  const tick = (budgetMs = MINUTE) =>
    runTick(
      {
        prisma: container.prisma,
        clock: container.clock,
        scope: container.jobScope,
        logger: container.logger,
        errorReporter: reporter,
        processors: registry.processors(),
        schedules: registry.schedules(),
      },
      budgetMs,
    );
  return { container, reporter, clock, registry, tick };
}

afterEach(async () => {
  await current?.lifecycle.shutdown();
  current = undefined;
});

describe('jobs in the database (real PostgreSQL)', () => {
  it('runs an enqueued job once with the exact payload, then keeps it a day', async () => {
    const { container, clock, registry, tick } = setup();
    const received: unknown[] = [];
    registry.process('test.echo', async (payload) => void received.push(payload));

    await container.jobQueue.enqueue('test.echo', { n: 42, at: '2026-10-21T00:00:00.000Z' });
    expect((await tick()).jobs).toBe(1);
    expect((await tick()).jobs).toBe(0);
    expect(received).toEqual([{ n: 42, at: '2026-10-21T00:00:00.000Z' }]);

    const rows = await jobs(container);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.doneAt).not.toBeNull();
    clock.advance(25 * 60 * MINUTE);
    await tick();
    expect(await jobs(container)).toHaveLength(0);
  });

  it('retries with backoff and completes on attempt 3', async () => {
    const { container, clock, reporter, registry, tick } = setup();
    const attempts: number[] = [];
    registry.process('test.flaky', async (_payload, job) => {
      attempts.push(job.attempt);
      if (job.attempt < 3) throw new Error('transient');
    });

    await container.jobQueue.enqueue('test.flaky', { id: 'a' }, { backoffMs: 1_000 });
    await tick();
    expect(attempts).toEqual([1]);
    clock.advance(999);
    await tick();
    expect(attempts).toEqual([1]); // not before its backoff
    clock.advance(1);
    await tick();
    clock.advance(2_000); // doubled
    await tick();
    expect(attempts).toEqual([1, 2, 3]);
    expect(reporter.reports).toHaveLength(0);
  });

  it('fails after the last attempt, reports once and keeps the error', async () => {
    const { container, clock, reporter, registry, tick } = setup();
    let calls = 0;
    registry.process('test.broken', async () => {
      calls += 1;
      throw new Error('always broken');
    });

    await container.jobQueue.enqueue('test.broken', { id: 'b' }, { attempts: 2, backoffMs: 10 });
    await tick();
    clock.advance(10);
    expect((await tick()).failed).toBe(1);
    clock.advance(MINUTE);
    await tick();

    expect(calls).toBe(2);
    expect(reporter.reports).toHaveLength(1);
    expect(reporter.reports[0]?.context).toMatchObject({ job: 'test.broken', attempts: 2 });
    const [row] = await jobs(container);
    expect(row?.failedAt).not.toBeNull();
    expect(row?.lastError).toContain('always broken');
  });

  // R1b-F3 (D-627): a job whose process ended mid-run was claimed again after each lease, for good.
  it('fails a job claimed again after its last attempt, without running it', async () => {
    const { container, clock, reporter, registry, tick } = setup();
    let calls = 0;
    registry.process('test.broken', async () => void (calls += 1));
    await container.jobQueue.enqueue('test.broken', { id: 'c' }, { attempts: 1 });
    // As left by a process that ended during its only attempt: claimed, lease run out.
    await container.prisma.job.updateMany({
      where: { scope: container.jobScope },
      data: { attempts: 1, lockedUntil: new Date(clock.now().getTime() - 1) },
    });

    expect((await tick()).failed).toBe(1);
    clock.advance(MINUTE);
    await tick();

    expect(calls).toBe(0);
    expect(reporter.reports).toHaveLength(1);
    const [row] = await jobs(container);
    expect(row?.failedAt).not.toBeNull();
    expect(row?.lastError).toContain('the process ended during the last attempt');
  });

  it('stops at once on a PermanentJobError', async () => {
    const { container, reporter, registry, tick } = setup();
    let calls = 0;
    registry.process('test.broken', async () => {
      calls += 1;
      throw new PermanentJobError('cannot succeed');
    });
    await container.jobQueue.enqueue('test.broken', { id: 'p' }, { attempts: 5 });
    expect((await tick()).failed).toBe(1);
    expect(calls).toBe(1);
    expect(reporter.reports).toHaveLength(1);
  });

  it('de-duplicates two enqueues with the same jobId while the first row exists', async () => {
    const { container, registry, tick } = setup();
    let calls = 0;
    registry.process('test.echo', async () => void (calls += 1));
    await container.jobQueue.enqueue('test.echo', { n: 1, at: 'x' }, { jobId: 'same' });
    await container.jobQueue.enqueue('test.echo', { n: 2, at: 'x' }, { jobId: 'same' });
    await tick();
    await container.jobQueue.enqueue('test.echo', { n: 3, at: 'x' }, { jobId: 'same' });
    await tick();
    expect(calls).toBe(1);
  });

  it('deletes a job at once with removeOnComplete', async () => {
    const { container, registry, tick } = setup();
    registry.process('test.echo', async () => {});
    await container.jobQueue.enqueue('test.echo', { n: 1, at: 'x' }, { removeOnComplete: true });
    await tick();
    expect(await jobs(container)).toHaveLength(0);
  });

  it('does not run a delayed job before its delay', async () => {
    const { container, clock, registry, tick } = setup();
    let ran = 0;
    registry.process('test.echo', async () => void (ran += 1));
    await container.jobQueue.enqueue('test.echo', { n: 1, at: 'x' }, { delay: 5_000 });
    await tick();
    expect(ran).toBe(0);
    clock.advance(5_000);
    await tick();
    expect(ran).toBe(1);
  });

  it('runs a schedule once per due time, collapsing missed runs into one', async () => {
    const { clock, registry, tick } = setup();
    let ticks = 0;
    registry.process('test.tick', async () => void (ticks += 1));
    registry.schedule('test.tick', { pattern: '*/5 * * * *', tz: 'UTC' }, { id: 't' });

    await tick(); // creates the schedule for 00:05
    expect(ticks).toBe(0);
    clock.advance(5 * MINUTE);
    await tick();
    await tick();
    expect(ticks).toBe(1);
    clock.advance(60 * MINUTE); // the host was down for an hour
    await tick();
    await tick();
    expect(ticks).toBe(2);
  });

  it("never runs another scope's jobs or schedules", async () => {
    const a = setup();
    const seen: number[] = [];
    a.registry.process('test.echo', async ({ n }) => void seen.push(n));
    const b = buildTestApp({ jobScope: `test-${randomUUID()}` });
    await b.container.jobQueue.enqueue('test.echo', { n: 2, at: 'x' });
    await a.container.jobQueue.enqueue('test.echo', { n: 1, at: 'x' });
    await a.tick();
    expect(seen).toEqual([1]);
    await b.container.lifecycle.shutdown();
  });

  it('two ticks at once run each job once', async () => {
    const { container, registry, tick } = setup();
    const seen: number[] = [];
    registry.process('test.echo', async ({ n }) => {
      await sleep(5);
      seen.push(n);
    });
    for (let n = 0; n < 10; n += 1) await container.jobQueue.enqueue('test.echo', { n, at: 'x' });
    const results = await Promise.all([tick(), tick()]);
    expect(results[0]!.jobs + results[1]!.jobs).toBe(10);
    expect([...seen].sort((x, y) => x - y)).toEqual([...Array(10).keys()]);
  });

  it('stops taking new jobs when the budget is used up', async () => {
    const { container, clock, registry, tick } = setup();
    let ran = 0;
    registry.process('test.slow', async () => {
      ran += 1;
      clock.advance(MINUTE);
    });
    for (let i = 0; i < 3; i += 1) await container.jobQueue.enqueue('test.slow', { id: `${i}` });
    expect((await tick(90_000)).jobs).toBe(2);
    expect(ran).toBe(2);
  });

  it('started, the process runs a queued job within moments, and waits for it on shutdown', async () => {
    const { container } = setup();
    let started = false;
    let finished = false;
    container.jobRegistry.process('test.slow', async () => {
      started = true;
      await sleep(300);
      finished = true;
    });
    startJobs(container);
    await container.jobQueue.enqueue('test.slow', { id: 's' });
    const deadline = Date.now() + 5_000;
    while (!started && Date.now() < deadline) await sleep(10);
    expect(started).toBe(true);
    await container.lifecycle.shutdown();
    expect(finished).toBe(true);
  });
});

const jobs = (container: Container) =>
  container.prisma.job.findMany({ where: { scope: container.jobScope } });
