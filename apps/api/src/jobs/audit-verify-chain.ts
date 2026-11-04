import type { ErrorReporter } from '../shared/application/ports.js';
import type { Clock } from '../shared/domain/clock.js';
import type { Logger } from '../shared/infrastructure/logger.js';
import type { JobHandler } from '../shared/infrastructure/queue.js';

// Nightly audit-chain verification (PP1.2-S01, TRS-06, D-251 A-10: 02:00 UTC). A broken chain is
// logged at error level and reported to Sentry with the first broken seq; the job itself succeeds,
// so it isn't retried (the next run checks again). Runbook: docs/runbooks/audit-log.md.

declare module '../shared/application/ports.js' {
  interface JobPayloads {
    'audit.verify-chain': Record<string, never>;
  }
}

export const AUDIT_VERIFY_SCHEDULE = { pattern: '0 2 * * *', tz: 'UTC' } as const;

export class AuditChainBrokenError extends Error {
  override readonly name = 'AuditChainBrokenError';
}

export function auditVerifyChainProcessor(deps: {
  audit: {
    verifyChain(): Promise<{ valid: boolean; firstBrokenSeq?: string; checkedCount: number }>;
  };
  logger: Logger;
  errorReporter: ErrorReporter;
  clock: Clock;
}): JobHandler<'audit.verify-chain'> {
  return async () => {
    const started = deps.clock.now().getTime();
    const result = await deps.audit.verifyChain();
    const durationMs = deps.clock.now().getTime() - started;
    if (result.valid) {
      deps.logger.info({ checkedCount: result.checkedCount, durationMs }, 'audit chain verified');
      return;
    }
    const context = { firstBrokenSeq: result.firstBrokenSeq, checkedCount: result.checkedCount };
    deps.logger.error({ ...context, durationMs }, 'audit chain broken');
    deps.errorReporter.captureException(new AuditChainBrokenError('Audit chain broken'), context);
  };
}
