// Re-exports domain errors for outer layers: http/ imports them from application, never from
// domain/ directly (D-153, ADR 0001).
export * from '../domain/errors.js';

/**
 * Thrown by a job processor when retrying can't help (PM0.2-S10): the job fails at once instead
 * of using its remaining attempts. The message must not contain personal data.
 */
export class PermanentJobError extends Error {
  override readonly name = 'PermanentJobError';
}

/**
 * Thrown by a job processor when the job can't run yet for a reason outside it, e.g. the hourly
 * email limit (PP1.14-Y4, D-662): the job stays queued as it was, the attempt isn't counted, and
 * this tick runs no more jobs of the same name and priority.
 */
export class JobDeferredError extends Error {
  override readonly name = 'JobDeferredError';
}
