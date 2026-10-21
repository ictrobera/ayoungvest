import { randomUUID } from 'node:crypto';

import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { afterEach, describe, expect, it } from 'vitest';

import type { Container } from '../../src/container.js';
import { startJobWorkers } from '../../src/jobs/runner.js';
import type { ErrorContext, ErrorReporter } from '../../src/shared/application/ports.js';
import { buildTestApp } from '../helpers/app.js';

// Test-only job names, declared the same way modules declare theirs (PM0.2-S06).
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

async function waitFor(check: () => boolean, timeoutMs = 5_000): Promise<void> {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > timeoutMs) throw new Error('waitFor timed out');
    await sleep(20);
  }
}

class FakeErrorReporter implements ErrorReporter {
  readonly reports: { error: unknown; context: ErrorContext }[] = [];
  captureException(error: unknown, context: ErrorContext): void {
    this.reports.push({ error, context });
  }
  async flush(): Promise<void> {}
}

let current: { container: Container; reporter: FakeErrorReporter; prefix: string } | undefined;

// Each test gets its own queue prefix so runs never see each other's (or the dev worker's) jobs.
function setup() {
  const reporter = new FakeErrorReporter();
  const prefix = `av:test:${randomUUID()}`;
  const { container } = buildTestApp({ errorReporter: reporter, queuePrefix: prefix });
  current = { container, reporter, prefix };
  return current;
}

afterEach(async () => {
  await current?.container.lifecycle.shutdown();
  current = undefined;
});

describe('job runtime (real Redis)', () => {
  it('processes an enqueued job once with the exact payload', async () => {
    const { container } = setup();
    const received: unknown[] = [];
    container.jobRegistry.process('test.echo', async (payload) => {
      received.push(payload);
    });
    await startJobWorkers(container);

    await container.jobQueue.enqueue('test.echo', { n: 42, at: '2026-10-21T00:00:00.000Z' });

    await waitFor(() => received.length === 1);
    await sleep(200);
    expect(received).toEqual([{ n: 42, at: '2026-10-21T00:00:00.000Z' }]);
  });

  it('retries a failing job and completes on attempt 3', async () => {
    const { container, reporter } = setup();
    const attempts: number[] = [];
    let done = false;
    container.jobRegistry.process('test.flaky', async (_payload, job) => {
      attempts.push(job.attempt);
      if (job.attempt < 3) throw new Error('transient');
      done = true;
    });
    await startJobWorkers(container);

    await container.jobQueue.enqueue('test.flaky', { id: 'a' }, { backoffMs: 10 });

    await waitFor(() => done);
    expect(attempts).toEqual([1, 2, 3]);
    expect(reporter.reports).toHaveLength(0);
  });

  it('fails after the last attempt and reports once', async () => {
    const { container, reporter } = setup();
    let calls = 0;
    container.jobRegistry.process('test.broken', async () => {
      calls += 1;
      throw new Error('always broken');
    });
    await startJobWorkers(container);

    await container.jobQueue.enqueue('test.broken', { id: 'b' }, { attempts: 2, backoffMs: 10 });

    await waitFor(() => reporter.reports.length === 1);
    await sleep(200);
    expect(calls).toBe(2);
    expect(reporter.reports).toHaveLength(1);
    expect(reporter.reports[0]?.context).toMatchObject({ job: 'test.broken', attempts: 2 });
  });

  it('de-duplicates two enqueues with the same jobId', async () => {
    const { container } = setup();
    let calls = 0;
    container.jobRegistry.process('test.echo', async () => {
      calls += 1;
    });
    await container.jobQueue.enqueue('test.echo', { n: 1, at: 'x' }, { jobId: 'same' });
    await container.jobQueue.enqueue('test.echo', { n: 2, at: 'x' }, { jobId: 'same' });
    await startJobWorkers(container);

    await waitFor(() => calls === 1);
    await sleep(200);
    expect(calls).toBe(1);
  });

  it('does not run a delayed job before its delay', async () => {
    const { container } = setup();
    let ranAt = 0;
    container.jobRegistry.process('test.echo', async () => {
      ranAt = Date.now();
    });
    await startJobWorkers(container);

    const enqueuedAt = Date.now();
    await container.jobQueue.enqueue('test.echo', { n: 1, at: 'x' }, { delay: 200 });

    await waitFor(() => ranAt > 0);
    expect(ranAt - enqueuedAt).toBeGreaterThanOrEqual(190);
  });

  it('runs a repeatable schedule and removes it on shutdown', async () => {
    const { container, prefix } = setup();
    let ticks = 0;
    container.jobRegistry.process('test.tick', async () => {
      ticks += 1;
    });
    container.jobRegistry.schedule('test.tick', { every: 100 }, { id: 't' });
    await startJobWorkers(container);

    await sleep(500);
    expect(ticks).toBeGreaterThanOrEqual(2);

    await container.lifecycle.shutdown();
    const connection = new Redis(container.config.REDIS_URL, { maxRetriesPerRequest: null });
    const queue = new Queue('test.tick', { connection, prefix });
    expect(await queue.getJobSchedulersCount()).toBe(0);
    await queue.close();
    connection.disconnect();
  });

  it('waits for a running job to finish on shutdown', async () => {
    const { container } = setup();
    let started = false;
    let finished = false;
    container.jobRegistry.process('test.slow', async () => {
      started = true;
      await sleep(300);
      finished = true;
    });
    await startJobWorkers(container);

    await container.jobQueue.enqueue('test.slow', { id: 's' });
    await waitFor(() => started);
    await container.lifecycle.shutdown();

    expect(finished).toBe(true);
  });
});
