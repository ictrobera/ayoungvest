import type { Config } from './config/env.js';
import { Lifecycle } from './shared/infrastructure/lifecycle.js';
import { createLogger, type Logger } from './shared/infrastructure/logger.js';

// Composition root (plan §1.3): later slices add one adapter field each.
export type Container = {
  readonly config: Config;
  readonly lifecycle: Lifecycle;
  readonly logger: Logger;
};

export function buildContainer(config: Config): Container {
  return {
    config,
    lifecycle: new Lifecycle(),
    logger: createLogger(config, { service: 'api' }),
  };
}
