import type { Clock } from '../../../shared/domain/clock.js';

import type { DependencyProbe } from './ports.js';

// Dependency status for GET /api/v1/health (PM0.2-S07, D-179). The endpoint is public, so the
// report holds only ok/down per dependency; probe errors go to `onProbeError` (logs) only.

export type CheckStatus = 'ok' | 'down';
export type HealthReport = {
  status: 'ok' | 'degraded';
  version: string;
  checks: Partial<Record<DependencyProbe['name'], CheckStatus>>;
};

const PROBE_TIMEOUT_MS = 1_000;
const CACHE_MS = 5_000;

export class HealthService {
  private cached: { at: number; report: Promise<HealthReport> } | undefined;

  constructor(
    private readonly deps: {
      probes: readonly DependencyProbe[];
      version: string;
      clock: Clock;
      onProbeError: (name: DependencyProbe['name'], error: unknown) => void;
    },
  ) {}

  /** Runs all probes in parallel (1 s timeout each); results are cached for 5 s. */
  check(): Promise<HealthReport> {
    const now = this.deps.clock.now().getTime();
    if (!this.cached || now - this.cached.at >= CACHE_MS) {
      this.cached = { at: now, report: this.run() };
    }
    return this.cached.report;
  }

  private async run(): Promise<HealthReport> {
    const results = await Promise.all(
      this.deps.probes.map(async (probe) => [probe.name, await this.probe(probe)] as const),
    );
    const checks = Object.fromEntries(results) as HealthReport['checks'];
    const status = results.every(([, result]) => result === 'ok') ? 'ok' : 'degraded';
    return { status, version: this.deps.version, checks };
  }

  private async probe(probe: DependencyProbe): Promise<CheckStatus> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error(`${probe.name} probe timed out after ${PROBE_TIMEOUT_MS} ms`)),
        PROBE_TIMEOUT_MS,
      );
    });
    const check = probe.check();
    // A probe that settles after the timeout must not become an unhandled rejection.
    check.catch(() => {});
    try {
      await Promise.race([check, timeout]);
      return 'ok';
    } catch (error) {
      this.deps.onProbeError(probe.name, error);
      return 'down';
    } finally {
      clearTimeout(timer);
    }
  }
}
