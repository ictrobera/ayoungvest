import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { buildTestApp } from '../helpers/app.js';
import { asVisitor, createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';

// PP1.13-S03b (ADM-01; D-559 A-7, D-574 answer 5, D-576 answer 5): GET /admin/runtime-limits lists
// the config values and rate-limit rules as running, read-only, for admins.
const { app, container } = buildTestApp({ queuePrefix: `av:test:${randomUUID()}` });
const { prisma, config } = container;
const LIMITS = '/api/v1/admin/runtime-limits';

beforeEach(() => truncateAll(prisma));
afterAll(() => container.lifecycle.shutdown());

const asRole = async (roles: string[]) =>
  signInAs(app, container, await createVerifiedUser(container, { roles }));

describe('[ADM-01] runtime limits', () => {
  it('lists the running values with units, groups and source phases', async () => {
    const admin = await asRole(['member', 'admin']);
    const res = await admin.agent.get(LIMITS).expect(200);
    const list = res.body.data as { code: string }[];
    const byCode = (code: string) => list.filter((l) => l.code === code);

    expect(byCode('TEAM_CAP')).toEqual([
      { code: 'TEAM_CAP', group: 'caps', unit: 'count', source: 'P1.7', value: config.TEAM_CAP },
    ]);
    expect(byCode('DELETION_GRACE_DAYS')[0]).toMatchObject({
      group: 'gracePeriods',
      unit: 'days',
      value: config.DELETION_GRACE_DAYS,
    });
    expect(byCode('REQUIRE_SECOND_CURATOR')[0]).toMatchObject({
      unit: 'switch',
      value: config.REQUIRE_SECOND_CURATOR,
    });
    // One entry per rule, as running (the container's policies, after any overrides).
    expect(byCode('rateLimit.signIn')).toEqual(
      container.rateLimitPolicies.signIn.map((r) => ({
        code: 'rateLimit.signIn',
        group: 'rateLimits',
        unit: 'requests',
        source: 'M0.2',
        value: r.max,
        per: r.keyBy,
        windowSeconds: r.windowSec,
      })),
    );
    expect(byCode('rateLimit.report')[0]).toMatchObject({ source: 'P1.11' });
    // No secrets or addresses.
    expect(JSON.stringify(list)).not.toMatch(/SECRET|PEPPER|SALT|DATABASE_URL|REDIS_URL/);
    for (const limit of list) expect(limit).toHaveProperty('value');
  });
});

describe('[SEC-01] authorization', () => {
  it('visitors 401; members, curators and moderators 403', async () => {
    await asVisitor(app).get(LIMITS).expect(401);
    for (const roles of [['member'], ['member', 'curator'], ['member', 'moderator']]) {
      await (await asRole(roles)).agent.get(LIMITS).expect(403);
    }
  });
});
