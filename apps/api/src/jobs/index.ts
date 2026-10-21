import type { Container } from '../container.js';

import type { JobRegistry } from './registry.js';

// The single list of job registrations (PM0.2-S06). M0.2-S10 adds `email.send`.
export function registerJobs(registry: JobRegistry, container: Container): void {
  void registry;
  void container;
}
