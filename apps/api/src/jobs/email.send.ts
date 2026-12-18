import { JobDeferredError, PermanentJobError } from '../shared/application/errors.js';
import type {
  EmailRecipients,
  ErrorReporter,
  JobQueue,
  Mailer,
} from '../shared/application/ports.js';
import type { Clock } from '../shared/domain/clock.js';
import type { DbCounters } from '../shared/infrastructure/counters.js';
import { assertDeliverableAddress } from '../shared/infrastructure/email/address.js';
import { MailDeliveryError } from '../shared/infrastructure/email/errors.js';
import { renderEmail } from '../shared/infrastructure/email/render.js';
import type { MailSendLimit } from '../shared/infrastructure/email/send-limit.js';
import type {
  EmailTemplate,
  EmailTemplateRegistry,
} from '../shared/infrastructure/email/templates.js';
import type { JobHandler } from '../shared/infrastructure/jobs.js';

// The `email.send` job (PM0.2-S10, A-1, D-184, D-185). Callers enqueue with `enqueueEmail`; the
// processor resolves the recipient at send time, renders and sends once per idempotency key.
// Logs and Sentry get the template id and job id only, never the address or the content.

export type EmailJobPayload = {
  templateId: string;
  locale: string;
  vars: Record<string, string>;
  /** Stable per logical email (e.g. the outbox event id); no ":" (BullMQ job ids). */
  idempotencyKey: string;
} & (
  | { userId: string; to?: never }
  /** Only where no account exists yet (e.g. invites); validated strictly (D-185). */
  | { to: string; userId?: never }
);

declare module '../shared/application/ports.js' {
  interface JobPayloads {
    'email.send': EmailJobPayload;
  }
}

const SENT_MARKER_TTL_SECONDS = 24 * 60 * 60;
const KEEP_FAILED_SECONDS = 24 * 60 * 60; // failed email jobs: 24 h (D-184, founder correction)
const CONFIG_REPORT_MS = 60 * 60_000;
// A failed send is retried as the outbox retries events (D-664): 10 attempts, the wait doubling
// from 2 s to about 8.5 min (about 17 min in all). A permanent refusal (5xx) isn't retried.
const ATTEMPTS = 10;
const BACKOFF_MS = 2_000;

export const sentMarkerKey = (idempotencyKey: string) => `email:sent:${idempotencyKey}`;

/** Enqueues an email: deduplicated by its idempotency key, its job deleted once sent. */
export async function enqueueEmail(queue: JobQueue, payload: EmailJobPayload): Promise<void> {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(payload.idempotencyKey)) {
    throw new RangeError('Email idempotency key must be 1–128 characters of [A-Za-z0-9_-]');
  }
  if (payload.to !== undefined) assertDeliverableAddress(payload.to);
  await queue.enqueue('email.send', payload, {
    jobId: payload.idempotencyKey,
    attempts: ATTEMPTS,
    backoffMs: BACKOFF_MS,
    removeOnComplete: true,
    keepFailedForSeconds: KEEP_FAILED_SECONDS,
  });
}

type Logger = {
  info(obj: Record<string, unknown>, msg: string): void;
  error(obj: Record<string, unknown>, msg: string): void;
};

export function emailSendProcessor(deps: {
  mailer: Mailer;
  templates: EmailTemplateRegistry;
  recipients: EmailRecipients;
  /** The sent marker (PP1.14-H2): a retry after a send that succeeded doesn't send twice. */
  counters: DbCounters;
  /** The hourly limit (PP1.14-Y4, D-662): without a free slot the email waits, queued. */
  limit: Pick<MailSendLimit, 'take'>;
  logger: Logger;
  errorReporter: ErrorReporter;
  clock: Clock;
}): JobHandler<'email.send'> {
  let lastConfigReport: number | undefined;

  return async (payload, job) => {
    const { templateId } = payload;
    const log = { templateId, jobId: job.id };
    const marker = sentMarkerKey(payload.idempotencyKey);
    if ((await deps.counters.remainingMs(marker)) > 0) {
      deps.logger.info(log, 'email already sent; skipping');
      return;
    }

    const template = deps.templates.get(templateId);
    if (!template) throw new PermanentJobError(`unknown email template "${templateId}"`);

    const to = await resolveAddress(payload, template, deps.recipients);
    if (to === null) {
      deps.logger.info(
        { ...log, ...(payload.userId ? { userId: payload.userId } : {}) },
        'email skipped: no eligible address',
      );
      return;
    }

    let rendered;
    try {
      rendered = renderEmail(template, payload.locale, payload.vars);
    } catch (error) {
      throw new PermanentJobError(
        `email template "${templateId}" failed to render: ${(error as Error).message}`,
      );
    }

    if (!(await deps.limit.take(template.security === true))) {
      throw new JobDeferredError('hourly email limit reached');
    }
    try {
      await deps.mailer.send({ ...rendered, to, idempotencyKey: payload.idempotencyKey });
    } catch (error) {
      if (!(error instanceof MailDeliveryError)) throw error;
      if (error.kind === 'retryable') throw error;
      if (error.kind === 'configuration') {
        // Every email will fail until the configuration is fixed: say so loudly, once an hour.
        deps.logger.error({ ...log, reason: error.message }, 'email provider configuration error');
        const now = deps.clock.now().getTime();
        if (lastConfigReport === undefined || now - lastConfigReport >= CONFIG_REPORT_MS) {
          lastConfigReport = now;
          deps.errorReporter.captureException(error, { ...log, kind: error.kind });
        }
      }
      throw new PermanentJobError(error.message);
    }
    await deps.counters.set(marker, SENT_MARKER_TTL_SECONDS * 1000);
  };
}

async function resolveAddress(
  payload: EmailJobPayload,
  template: EmailTemplate,
  recipients: EmailRecipients,
): Promise<string | null> {
  if (payload.to !== undefined) {
    try {
      assertDeliverableAddress(payload.to);
    } catch (error) {
      throw new PermanentJobError((error as Error).message);
    }
    return payload.to;
  }
  const recipient = await recipients.lookup(payload.userId);
  if (!recipient) return null;
  if (
    recipient.accountState !== 'active' &&
    !(template.allowedAccountStates ?? []).includes(recipient.accountState)
  ) {
    return null;
  }
  if (template.recipient === 'verified' && !recipient.verified) return null;
  return recipient.email;
}
