import type { Config } from './config/env.js';
import type { ErrorReporter } from './shared/application/ports.js';
import { createErrorReporter } from './shared/infrastructure/error-reporter.sentry.js';
import { Lifecycle } from './shared/infrastructure/lifecycle.js';
import { createLogger, type Logger } from './shared/infrastructure/logger.js';

// Composition root (plan §1.3): later slices add one adapter field each.
export type Container = {
  readonly config: Config;
  readonly lifecycle: Lifecycle;
  readonly logger: Logger;
  readonly errorReporter: ErrorReporter;
};

export function buildContainer(config: Config): Container {
  const lifecycle = new Lifecycle();
  const errorReporter = createErrorReporter(config);
  lifecycle.onShutdown('error-reporter', () => errorReporter.flush(2_000));
  return {
    config,
    lifecycle,
    logger: createLogger(config, { service: 'api' }),
    errorReporter,
  };
}
