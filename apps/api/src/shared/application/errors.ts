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
