import type { Express } from 'express';

import { createApp } from '../../src/app.js';
import { loadConfig } from '../../src/config/env.js';
import { buildContainer, type Container } from '../../src/container.js';

import { FakeClock } from './clock.js';

// Real config from the test environment, real adapters and a fake clock (PM0.2-S05).
export function buildTestApp(overrides: { clock?: FakeClock } = {}): {
  app: Express;
  container: Container;
  clock: FakeClock;
} {
  const clock = overrides.clock ?? new FakeClock();
  const container = buildContainer(loadConfig(), { clock });
  return { app: createApp(container), container, clock };
}
