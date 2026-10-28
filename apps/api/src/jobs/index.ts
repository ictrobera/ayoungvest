import type { Container } from '../container.js';
import * as identity from '../modules/identity/index.js';
import type { OutboxHandlerRegistry } from '../shared/infrastructure/outbox.js';

import { emailSendProcessor } from './email.send.js';
import type { JobRegistry } from './registry.js';

// The single list of job registrations (PM0.2-S06).
export function registerJobs(registry: JobRegistry, container: Container): void {
  identity.registerEmailTemplates(container.emailTemplates);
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

// The single list of outbox event handlers (PM0.2-S08): the sign-up emails from PP1.1-S04.
export function registerOutboxHandlers(
  registry: OutboxHandlerRegistry,
  container: Container,
): void {
  identity.registerOutboxHandlers(registry, container);
}
