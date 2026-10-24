import type { Container } from '../container.js';
import type { OutboxHandlerRegistry } from '../shared/infrastructure/outbox.js';

import type { JobRegistry } from './registry.js';

// The single list of job registrations (PM0.2-S06). M0.2-S10 adds `email.send`.
export function registerJobs(registry: JobRegistry, container: Container): void {
  void registry;
  void container;
}

// The single list of outbox event handlers (PM0.2-S08). P1.1 adds `UserSignedUp` -> `email.send`.
export function registerOutboxHandlers(
  registry: OutboxHandlerRegistry,
  container: Container,
): void {
  void registry;
  void container;
}
