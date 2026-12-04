import type { RequestHandler } from 'express';

import type { PolicyName } from '../rate-limit-policies.js';

// Each limit handler carries its policy names (PP1.14-S01, D-594), so a test can read a route's
// policies without sending requests; Express reports every handler as anonymous.
const POLICIES = Symbol('rateLimitPolicies');

/** Marks a handler as enforcing these policies (a wrapper that picks a policy marks itself). */
export function markRateLimit<T extends RequestHandler>(
  handler: T,
  policies: readonly PolicyName[],
): T {
  Object.defineProperty(handler, POLICIES, { value: [...policies], enumerable: false });
  return handler;
}

/** The policies a handler enforces; empty for any other handler. */
export function rateLimitPoliciesOf(handler: unknown): readonly PolicyName[] {
  if (typeof handler !== 'function') return [];
  return (handler as unknown as Record<symbol, PolicyName[] | undefined>)[POLICIES] ?? [];
}
