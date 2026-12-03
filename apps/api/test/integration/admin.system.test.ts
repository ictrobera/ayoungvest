import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { MAX_ATTEMPTS } from '../../src/shared/infrastructure/outbox.js';
import { buildTestApp } from '../helpers/app.js';
import { asVisitor, createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';

// PP1.2-S04 (moved from S03, D-254; D-180, D-253): GET /admin/system/status, admins only.
// PP1.13-S02c (D-572): with the overdue data-subject requests for the admin home warning.
const { app, container, clock } = buildTestApp({ queuePrefix: `av:test:${randomUUID()}` });
const { prisma } = container;
const STATUS = '/api/v1/admin/system/status';

beforeEach(() => truncateAll(prisma));
afterAll(() => prisma.$disconnect());

describe('GET /admin/system/status', () => {
  it('[SEC-01] visitors 401; members, curators and moderators 403', async () => {
    await asVisitor(app).get(STATUS).expect(401);
    for (const roles of [['member'], ['member', 'curator'], ['member', 'moderator']] as const) {
      const client = await signInAs(
        app,
        container,
        await createVerifiedUser(container, { roles: [...roles] }),
      );
      await client.agent.get(STATUS).expect(403);
    }
  });

  it('counts dead-lettered events only', async () => {
    const data = (attempts: number, dispatched = false) => ({
      id: randomUUID(),
      type: 'UserSignedUp',
      payload: {},
      attempts,
      dispatchedAt: dispatched ? new Date() : null,
    });
    await prisma.outboxEvent.createMany({
      data: [data(MAX_ATTEMPTS), data(MAX_ATTEMPTS + 1), data(2), data(MAX_ATTEMPTS, true)],
    });
    const admin = await createVerifiedUser(container, { roles: ['member', 'admin'] });
    const client = await signInAs(app, container, admin);
    const res = await client.agent.get(STATUS).expect(200);
    expect(res.body.data).toEqual({ deadLetteredEvents: 2, overdueDataRequests: 0 });
  });

  it('[ADM-02] counts data-subject requests still open or in progress after their due date', async () => {
    const now = new Date('2026-12-09T09:00:00Z');
    clock.set(now);
    const request = (status: 'open' | 'in_progress' | 'completed' | 'rejected', dueAt: string) => ({
      id: randomUUID(),
      userId: null,
      type: 'access' as const,
      details: 'My data, please',
      status,
      dueAt: new Date(dueAt),
      createdAt: new Date('2026-11-01T00:00:00Z'),
      closedAt: status === 'completed' || status === 'rejected' ? now : null,
    });
    await prisma.dataSubjectRequest.createMany({
      data: [
        request('open', '2026-12-08T00:00:00Z'),
        request('in_progress', '2026-12-09T08:59:00Z'),
        request('open', '2026-12-09T09:01:00Z'),
        request('completed', '2026-12-01T00:00:00Z'),
        request('rejected', '2026-12-01T00:00:00Z'),
      ],
    });
    const admin = await createVerifiedUser(container, { roles: ['member', 'admin'] });
    const client = await signInAs(app, container, admin);
    const res = await client.agent.get(STATUS).expect(200);
    expect(res.body.data).toEqual({ deadLetteredEvents: 0, overdueDataRequests: 2 });
  });
});
