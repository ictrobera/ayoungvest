// Re-exports the actor type for outer layers: http/ imports it from application, never from
// domain/ directly (D-153, ADR 0001).
export * from '../domain/actor.js';
