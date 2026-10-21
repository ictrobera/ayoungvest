import type { Config } from './config/env.js';
import { Lifecycle } from './shared/infrastructure/lifecycle.js';

// Composition root (plan §1.3): later slices add one adapter field each.
export type Container = {
  readonly config: Config;
  readonly lifecycle: Lifecycle;
};

export function buildContainer(config: Config): Container {
  return { config, lifecycle: new Lifecycle() };
}
