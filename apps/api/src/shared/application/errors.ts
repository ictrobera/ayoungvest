// Re-exports domain errors for outer layers: http/ imports them from application, never from
// domain/ directly (D-153, ADR 0001).
export * from '../domain/errors.js';
