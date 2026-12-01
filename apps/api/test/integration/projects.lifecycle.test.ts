import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { registerOutboxHandlers } from '../../src/jobs/index.js';
import { projectsPurgeProcessor } from '../../src/jobs/projects-purge.js';
import { removeProjectUpdates } from '../../src/modules/content/index.js';
import { deleteFollowsOf } from '../../src/modules/network/index.js';
import {
  noModerationHolds,
  projectRepository,
  type ModerationHoldQuery,
} from '../../src/modules/projects/index.js';
import { newId } from '../../src/shared/domain/ids.js';
import { OutboxDispatcher, OutboxHandlerRegistry } from '../../src/shared/infrastructure/outbox.js';
import { buildTestApp } from '../helpers/app.js';
import { asVisitor, createVerifiedUser, signInAs } from '../helpers/auth.js';
import { FakeClock } from '../helpers/clock.js';
import { truncateAll } from '../helpers/db.js';

// PP1.6-S06 (PRJ-01, D-i, D-302 A-7): archive, delete with the typed title, restore within 30
// days, the nightly purge and the team notifications.
const DAY = 86_400_000;
const clock = new FakeClock(new Date());
const { app, container } = buildTestApp({ clock, queuePrefix: `av:test:${randomUUID()}` });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
let owner: Client;
let teammate: Client;
let other: Client;
let id: string;
const TITLE = 'Soil sensors';

const quiet = { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} };
const registry = new OutboxHandlerRegistry();
const dispatcher = new OutboxDispatcher({
  prisma,
  registry,
  clock,
  logger: quiet,
  errorReporter: { captureException: () => {}, flush: async () => {} },
  instanceId: 't',
  workerMode: 'separate',
  random: () => 0.5,
});
const deliver = async () => {
  while ((await dispatcher.pollOnce()) > 0);
};

const post = (path: string, client = owner) =>
  client.agent.post(`/api/v1/projects/${id}/${path}`).set('X-CSRF-Token', client.csrf).send({});
const remove = (confirmTitle: string, client = owner) =>
  client.agent
    .delete(`/api/v1/projects/${id}`)
    .set('X-CSRF-Token', client.csrf)
    .send({ confirmTitle });
const row = () => prisma.project.findUnique({ where: { id } });
const purge = (holds: ModerationHoldQuery = noModerationHolds) =>
  projectsPurgeProcessor({
    projects: projectRepository(container),
    holds,
    storage: container.storage,
    deleteFollows: (projectId) => deleteFollowsOf(container, 'project', projectId),
    removeUpdates: (projectId) => removeProjectUpdates(container, projectId),
    restoreDays: 30,
    logger: quiet,
    clock,
  })({} as never, {} as never);
async function later(days: number) {
  clock.advance(days * DAY);
  owner = await signInAs(app, container, owner.user);
}

beforeAll(() => registerOutboxHandlers(registry, container));
beforeEach(async () => {
  await truncateAll(prisma);
  clock.set(new Date());
  owner = await signInAs(
    app,
    container,
    await createVerifiedUser(container, { displayName: 'Abebe' }),
  );
  teammate = await signInAs(app, container, await createVerifiedUser(container));
  other = await signInAs(app, container, await createVerifiedUser(container));
  id = (
    await owner.agent
      .post('/api/v1/projects')
      .set('X-CSRF-Token', owner.csrf)
      .send({
        title: TITLE,
        summary: 'Sensors.',
        type: 'startup',
        stage: 'idea',
        primarySector: 'agritech',
      })
      .expect(201)
  ).body.data.id;
  // P1.7 adds joining; until then the teammate is seeded.
  await prisma.projectMember.create({
    data: { projectId: id, userId: teammate.user.id, permission: 'editor', joinedAt: new Date() },
  });
});
afterAll(() => container.lifecycle.shutdown());

describe('[PRJ-01] archive', () => {
  it('needs a published project; archived is read-only; unarchive brings it back', async () => {
    expect((await post('archive').expect(409)).body.error.code).toBe('PROJECT_NOT_PUBLISHED');
    await owner.agent
      .post(`/api/v1/projects/${id}/publish`)
      .set('X-CSRF-Token', owner.csrf)
      .send({ visibility: 'invited' })
      .expect(200);
    expect((await post('archive').expect(200)).body.data.status).toBe('archived');
    await post('archive').expect(200); // twice is fine
    const save = await owner.agent
      .patch(`/api/v1/projects/${id}/sections/basics`)
      .set('X-CSRF-Token', owner.csrf)
      .send({
        expectedVersion: 1,
        fields: {
          title: 'New',
          summary: 'Sensors.',
          type: 'startup',
          stage: 'idea',
          primarySector: 'agritech',
        },
      });
    expect(save.body.error.code).toBe('PROJECT_ARCHIVED');
    expect((await post('unarchive').expect(200)).body.data.status).toBe('published');
    expect(await prisma.outboxEvent.count({ where: { type: 'ProjectArchived' } })).toBe(1);
  });

  it('[SEC-01] editors and outsiders cannot archive', async () => {
    await post('archive', teammate).expect(403);
    await post('archive', other).expect(404);
    await asVisitor(app)
      .post(`/api/v1/projects/${id}/archive`)
      .send({})
      .expect((r) => expect([401, 403]).toContain(r.status));
  });
});

describe('[D-i] delete and restore', () => {
  it('needs the title typed exactly; then it disappears at once', async () => {
    const wrong = await remove('soil sensors').expect(422);
    expect(wrong.body.error.code).toBe('CONFIRMATION_MISMATCH');
    await remove(TITLE, teammate).expect(403);
    await remove(` ${TITLE} `).expect(204);
    await owner.agent.get(`/api/v1/projects/${id}`).expect(404);
    await teammate.agent.get(`/api/v1/projects/${id}`).expect(404);
    await remove(TITLE).expect(404);
    expect((await row())?.deletedAt).not.toBeNull();
    // The owner's list still shows it, to restore.
    const mine = (await owner.agent.get('/api/v1/me/projects').expect(200)).body.data;
    expect(mine).toMatchObject([{ id, deleted: true }]);
    // 30 days from the deletion, to the millisecond.
    const { deletedAt } = (await row())!;
    expect(mine[0].restoreUntil).toBe(new Date(deletedAt!.getTime() + 30 * DAY).toISOString());
  });

  it('the owner restores within 30 days, not after', async () => {
    await remove(TITLE).expect(204);
    await post('restore', teammate).expect(403);
    await later(29);
    expect((await post('restore').expect(200)).body.data.title).toBe(TITLE);
    expect((await row())?.deletedAt).toBeNull();
    await remove(TITLE).expect(204);
    await later(31);
    expect((await post('restore').expect(410)).body.error.code).toBe('RESTORE_EXPIRED');
  });
});

describe('[D-i] nightly purge', () => {
  it('purges after 30 days with files and follows; keeps newer and held projects', async () => {
    const key = `projects/${id}-a.png`;
    await container.storage.put({
      bucket: 'private',
      key,
      body: Buffer.from('x'),
      contentType: 'image/png',
    });
    await prisma.projectMedia.create({
      data: {
        id: newId(),
        projectId: id,
        kind: 'image',
        storageKey: key,
        filename: 'a.png',
        mime: 'image/png',
        sizeBytes: 1,
        position: 0,
        uploadedBy: owner.user.id,
        createdAt: new Date(),
      },
    });
    await prisma.follow.create({
      data: {
        id: newId(),
        followerId: other.user.id,
        targetType: 'project',
        targetId: id,
        source: 'manual',
        createdAt: new Date(),
      },
    });
    await remove(TITLE).expect(204);
    await later(29);
    await purge();
    expect(await row()).not.toBeNull();
    await later(2);
    await purge({ hasOpenCase: async () => true });
    expect(await row()).not.toBeNull();
    await purge();
    expect(await row()).toBeNull();
    expect(await prisma.projectMember.count({ where: { projectId: id } })).toBe(0);
    expect(await prisma.projectMedia.count()).toBe(0);
    expect(await prisma.follow.count()).toBe(0);
    expect(await prisma.user.count()).toBe(3);
  });
});

describe('[D-302 A-7] team notifications', () => {
  const mine = (userId: string) =>
    prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } });

  it('archive, delete and restore tell the team, not whoever did it', async () => {
    await owner.agent
      .post(`/api/v1/projects/${id}/publish`)
      .set('X-CSRF-Token', owner.csrf)
      .send({ visibility: 'invited' })
      .expect(200);
    await post('archive').expect(200);
    await deliver();
    const { body } = await teammate.agent.get('/api/v1/notifications').expect(200);
    expect(body.data[0]).toMatchObject({
      type: 'project.archived',
      target: { href: `/projects/${id}` },
    });
    await remove(TITLE).expect(204);
    await deliver();
    clock.advance(1000);
    await post('restore').expect(200);
    await deliver();
    expect((await mine(teammate.user.id)).map((n) => n.type).sort()).toEqual([
      'project.archived',
      'project.deleted',
      'project.restored',
    ]);
    expect(await mine(owner.user.id)).toEqual([]);
    expect(await mine(other.user.id)).toEqual([]);
  });
});
