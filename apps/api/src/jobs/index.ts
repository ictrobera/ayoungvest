import type { Container } from '../container.js';
import type { OutboxHandlerRegistry } from '../shared/infrastructure/outbox.js';

import { emailSendProcessor } from './email.send.js';
import type { JobRegistry } from './registry.js';

// The single list of job registrations (PM0.2-S06).
export function registerJobs(registry: JobRegistry, container: Container): void {
  registry.process(
    'email.send',
    emailSendProcessor({
      mailer: container.mailer,
      templates: container.emailTemplates,
      recipients: container.emailRecipients,
      redis: container.redis,
      logger: container.logger,
      errorReporter: container.errorReporter,
      clock: container.clock,
    }),
  );
}

// The single list of outbox event handlers (PM0.2-S08). P1.1 adds `UserSignedUp` -> `email.send`.
export function registerOutboxHandlers(
  registry: OutboxHandlerRegistry,
  container: Container,
): void {
  void registry;
  void container;
}
