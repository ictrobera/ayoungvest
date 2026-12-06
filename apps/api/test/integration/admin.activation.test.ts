import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { registerActivationHandlers } from '../../src/modules/admin/activation-handlers.js';
import { orderedErasers } from '../../src/modules/privacy/application/deletion-plan.registry.js';
import { pseudonymFor } from '../../src/modules/privacy/index.js';
import { registerPrivacyHooks } from '../../src/modules/privacy-hooks.js';
import type { DomainEvent, DomainEventType } from '../../src/shared/application/events.js';
import { newId } from '../../src/shared/domain/ids.js';
import { OutboxHandlerRegistry } from '../../src/shared/infrastructure/outbox.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';
import { clearCounters } from '../helpers/rate-limit.js';

// PP1.13-S01a (ADM-02; D-559): activation events are stored once per member and action, with the
// time of the first one; follows don't count; activity days carry the reporting day, the first
// request's instant and the zone; account deletion erases the member's activation events.
const { app, container, clock } = buildTestApp({ jobScope: `test-${randomUUID()}` });
const { prisma } = container;
const registry = new OutboxHandlerRegistry();
registerActivationHandlers(registry, container);
registerPrivacyHooks(container);

async function deliver<T extends DomainEventType>(type: T, payload: unknown, at: Date) {
  const event = { id: newId(), type, payload, occurredAt: at.toISOString() } as DomainEvent<T>;
  for (const handler of registry.handlersFor(type)) await handler(event as never);
}
const eventsOf = async (userId: string) =>
  (
    await prisma.userActivationEvent.findMany({ where: { userId }, orderBy: { action: 'asc' } })
  ).map((e) => [e.action, e.occurredAt.toISOString()]);

beforeEach(async () => {
  await truncateAll(prisma);
  clock.set(new Date('2026-12-02T08:00:00Z'));
});
afterAll(() => container.lifecycle.shutdown());

describe('[ADM-02] activation events', () => {
  it('records the first time of each action per member, for both sides of a connection', async () => {
    const a = await createVerifiedUser(container, {});
    const b = await createVerifiedUser(container, {});
    const projectId = newId();
    await prisma.project.create({
      data: {
        id: projectId,
        ownerId: a.id,
        title: 'Farm',
        summary: 'x',
        type: 'startup',
        stage: 'idea',
        primarySector: 'agritech',
        lastActivityAt: clock.now(),
        createdAt: clock.now(),
      },
    });
    const t1 = new Date('2026-12-01T10:00:00Z');
    const t2 = new Date('2026-12-03T10:00:00Z');
    await deliver('ProjectPublished', { projectId, visibility: 'members' }, t1);
    await deliver('ProjectPublished', { projectId, visibility: 'public' }, t2); // later: ignored
    await deliver(
      'ConnectionAccepted',
      { connectionId: newId(), requesterId: a.id, addresseeId: b.id, autoAccepted: false },
      t1,
    );
    await deliver('PostCreated', { postId: newId(), authorId: a.id }, t1);
    await deliver(
      'ProjectInvitationAnswered',
      {
        invitationId: newId(),
        projectId,
        inviteeId: b.id,
        inviterId: a.id,
        permission: 'member',
        accepted: false,
      },
      t1,
    );
    await deliver(
      'ProjectJoinAccepted',
      { requestId: newId(), projectId, userId: b.id, deciderIds: [a.id] },
      t2,
    );
    await deliver('OpportunitySaved', { userId: a.id, opportunityId: newId() }, t2);

    expect(await eventsOf(a.id)).toEqual([
      ['project_published', t1.toISOString()],
      ['connection_accepted', t1.toISOString()],
      ['post_created', t1.toISOString()],
      ['opportunity_saved', t2.toISOString()],
    ]);
    // A declined invitation doesn't count; the accepted join request does.
    expect(await eventsOf(b.id)).toEqual([
      ['connection_accepted', t1.toISOString()],
      ['team_joined', t2.toISOString()],
    ]);
  });

  it('account deletion erases them', async () => {
    const a = await createVerifiedUser(container, {});
    await deliver('PostCreated', { postId: newId(), authorId: a.id }, clock.now());
    const eraser = orderedErasers().find((e) => e.models.includes('UserActivationEvent'))!;
    await container.tx.run((tx) =>
      eraser.erase(tx, a.id, {
        pseudonym: pseudonymFor(a.id, container.config.PSEUDONYM_SECRET),
        selectedUpdateIds: [],
        now: clock.now(),
      }),
    );
    expect(await eventsOf(a.id)).toEqual([]);
  });
});

describe('[ADM-02] activity days in the reporting zone', () => {
  it('a signed-in request records the reporting day, the first instant and the zone', async () => {
    clock.set(new Date('2026-12-01T22:30:00Z')); // already 2 December in Addis Ababa
    const a = await createVerifiedUser(container, {});
    const client = await signInAs(app, container, a);
    await clearCounters(container.prisma, `activity:${a.id}:`);
    await client.agent.get('/api/v1/notifications').expect(200);
    // The middleware writes after the response is sent.
    let rows = await prisma.userActivityDay.findMany({ where: { userId: a.id } });
    for (let i = 0; i < 100 && rows.length === 0; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 25));
      rows = await prisma.userActivityDay.findMany({ where: { userId: a.id } });
    }
    expect(rows).toEqual([
      expect.objectContaining({
        day: '2026-12-02',
        firstSeenAt: new Date('2026-12-01T22:30:00Z'),
        reportingTz: 'Africa/Addis_Ababa',
      }),
    ]);
  });
});
