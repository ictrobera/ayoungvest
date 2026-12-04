import type { Express } from 'express';

import { rateLimitPoliciesOf } from '../../src/shared/http/middleware/rate-limit-mark.js';
import type { PolicyName } from '../../src/shared/http/rate-limit-policies.js';

// Lists every /api/v1 route from the Express router (PP1.14-S01, D-594): method, path, and the
// rate-limit policies on the route's own handlers and on the `router.use` handlers before it.

export type RouteInfo = { key: string; method: string; path: string; policies: PolicyName[] };

type Layer = {
  handle?: unknown;
  route?: { path: string; stack: Layer[]; methods?: Record<string, boolean> };
  method?: string;
  match(path: string): boolean;
};
type RouterLike = { stack: Layer[] };

const isRouter = (handle: unknown): handle is RouterLike =>
  typeof handle === 'function' && Array.isArray((handle as Partial<RouterLike>).stack);

function walk(router: RouterLike, inherited: PolicyName[], out: RouteInfo[]): void {
  let before = [...inherited];
  for (const layer of router.stack) {
    if (layer.route) {
      const own = layer.route.stack.flatMap((l) => rateLimitPoliciesOf(l.handle));
      const methods = new Set(layer.route.stack.map((l) => l.method).filter(Boolean) as string[]);
      for (const m of methods) {
        if (m === 'head' && methods.has('get')) continue;
        const method = m.toUpperCase();
        const policies = [...new Set([...before, ...own])].sort();
        out.push({
          key: `${method} ${layer.route.path}`,
          method,
          path: layer.route.path,
          policies,
        });
      }
    } else if (isRouter(layer.handle)) {
      walk(layer.handle, before, out);
    } else {
      // A `router.use(handler)` applies to every route registered after it on this router.
      before = [...before, ...rateLimitPoliciesOf(layer.handle)];
    }
  }
}

/** Every route under /api/v1, in registration order. */
export function listApiRoutes(app: Express): RouteInfo[] {
  const root = (app as unknown as { router: RouterLike }).router;
  const api = root.stack.find((l) => isRouter(l.handle) && l.match('/api/v1'));
  if (!api || !isRouter(api.handle)) throw new Error('The /api/v1 router was not found');
  const out: RouteInfo[] = [];
  walk(api.handle, [], out);
  return out;
}
