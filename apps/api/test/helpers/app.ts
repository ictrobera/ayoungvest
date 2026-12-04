import type { Express } from 'express';

import { createApp } from '../../src/app.js';
import { loadConfig, type Config } from '../../src/config/env.js';
import { buildContainer, type Container, type ContainerOverrides } from '../../src/container.js';

import { FakeClock } from './clock.js';
import { FakeMailer } from './mailer.js';

// Real config from the test environment, real adapters, a fake clock (PM0.2-S05) and a fake
// mailer that captures emails (PM0.2-S10, plan §2.6).
export function buildTestApp(
  overrides: Omit<ContainerOverrides, 'clock' | 'mailer'> & {
    clock?: FakeClock;
    mailer?: FakeMailer;
    /** Replaces config values for this app only, e.g. RATE_LIMIT_OVERRIDES (PP1.14-S01). */
    config?: Partial<Config>;
  } = {},
): {
  app: Express;
  container: Container;
  clock: FakeClock;
  mailer: FakeMailer;
} {
  const clock = overrides.clock ?? new FakeClock();
  const mailer = overrides.mailer ?? new FakeMailer();
  const { config, ...rest } = overrides;
  const container = buildContainer({ ...loadConfig(), ...config }, { ...rest, clock, mailer });
  return { app: createApp(container), container, clock, mailer };
}
