import type { Container } from '../container.js';
import * as audit from '../modules/audit/index.js';
import * as identity from '../modules/identity/index.js';
import * as profiles from '../modules/profiles/index.js';
import type { OutboxHandlerRegistry } from '../shared/infrastructure/outbox.js';

import { AUDIT_VERIFY_SCHEDULE, auditVerifyChainProcessor } from './audit-verify-chain.js';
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
  // Nightly audit-chain check (PP1.2-S01, D-251 A-10).
  registry.process(
    'audit.verify-chain',
    auditVerifyChainProcessor({
      audit: audit.auditService(container),
      logger: container.logger,
      errorReporter: container.errorReporter,
      clock: container.clock,
    }),
  );
  registry.schedule('audit.verify-chain', AUDIT_VERIFY_SCHEDULE, {});
}

// The single list of outbox event handlers (PM0.2-S08): the sign-up emails from PP1.1-S04 and the
// share-preview cache (PP1.3-S07).
export function registerOutboxHandlers(
  registry: OutboxHandlerRegistry,
  container: Container,
): void {
  identity.registerOutboxHandlers(registry, container);
  profiles.registerOutboxHandlers(registry, container);
}
