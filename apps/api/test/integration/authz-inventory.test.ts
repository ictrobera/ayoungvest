import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { defaultRateLimitPolicies } from '../../src/shared/http/rate-limit-policies.js';
import { authzMatrix } from '../authz/matrix.js';
import { createActors, expectedFor, mismatch, probe, type Actor } from '../authz/probe.js';
import { listApiRoutes } from '../authz/routes.js';
import { buildTestApp } from '../helpers/app.js';
import { truncateAll } from '../helpers/db.js';
import { clearRateLimitKeys } from '../helpers/rate-limit.js';

// [SEC-01] The authorization inventory (PP1.14-S01, D-594): every /api/v1 route has a line in
// test/authz/matrix.ts, and every route answers each of six actors as its line says. Ownership
// (`ownerOnly`, `selfOnly`) stays with the feature tests (D-594 Q-2). Limits are raised for this
// app only, so the ~1,300 requests never trip a policy (rate-limit-attachment.test.ts covers them).

const raised = Object.fromEntries(
  Object.entries(defaultRateLimitPolicies).map(([name, rules]) => [
    name,
    rules.map((rule) => ({ ...rule, max: 10_000 })),
  ]),
);
// The web's files, so the Yegara-only preview route (PP1.14-Y5) is registered and checked too.
const webDist = mkdtempSync(join(tmpdir(), 'av-authz-web-'));
writeFileSync(join(webDist, 'index.html'), '<div id="root"></div>');
writeFileSync(join(webDist, 'web-headers.json'), '{}');
const { app, container } = buildTestApp({
  jobScope: `test-${randomUUID()}`,
  config: { RATE_LIMIT_OVERRIDES: raised, WEB_DIST_DIR: webDist },
});
const routes = listApiRoutes(app);
let actors: Actor[] = [];

beforeAll(async () => {
  await truncateAll(container.prisma);
  actors = await createActors(app, container);
});

afterAll(async () => {
  await clearRateLimitKeys(container.prisma);
  await truncateAll(container.prisma);
  await container.lifecycle.shutdown();
  rmSync(webDist, { recursive: true, force: true });
});

describe('[SEC-01] authorization inventory', () => {
  it('has a matrix line for every route, and a route for every line', () => {
    const keys = new Set(routes.map((r) => r.key));
    expect(keys.size, 'two routes share a method and path').toBe(routes.length);
    const unlisted = [...keys].filter((key) => !(key in authzMatrix));
    const stale = Object.keys(authzMatrix).filter((key) => !keys.has(key));
    expect(unlisted, 'routes without a line in test/authz/matrix.ts').toEqual([]);
    expect(stale, 'matrix lines whose route is gone').toEqual([]);
  });

  it('answers every actor on every route as its matrix line says', async () => {
    const problems: string[] = [];
    for (const route of routes) {
      const entry = authzMatrix[route.key];
      if (!entry) continue; // reported by the test above
      for (const actor of actors) {
        const session =
          entry.flags.includes('session') && actor.newSession
            ? await actor.newSession()
            : actor.session;
        const answer = await probe(app, route.method, route.path, session);
        const problem = mismatch(expectedFor(entry, actor), answer);
        if (problem) problems.push(`${route.key} as ${actor.name}: ${problem}`);
      }
    }
    expect(problems).toEqual([]);
  }, 120_000);
});
