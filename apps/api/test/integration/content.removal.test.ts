import { randomUUID } from 'node:crypto';

import { formatMention } from '@ayoungvest/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { registerOutboxHandlers } from '../../src/jobs/index.js';
import { OutboxDispatcher, OutboxHandlerRegistry } from '../../src/shared/infrastructure/outbox.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { FakeClock } from '../helpers/clock.js';
import { truncateAll } from '../helpers/db.js';

// PP1.8-S06 (PRJ-08, NET-07; D-339 A-4, D-349): owners and admins remove others' updates (audited,
// the author told); mentions in updates notify with a link to the project.
const clock = new FakeClock(new Date());
const { app, container } = buildTestApp({ clock, queuePrefix: `av:test:${randomUUID()}` });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
let owner: Client;
let admin: Client;
let editor: Client;
let projectId: string;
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
const postUpdate = (client: Client, body = 'Week 1') =>
  client.agent
    .post(`/api/v1/projects/${projectId}/updates`)
    .set('X-CSRF-Token', client.csrf)
    .send({ body })
    .expect(201);
const remove = (client: Client, id: string) =>
  client.agent
    .delete(`/api/v1/projects/${projectId}/updates/${id}`)
    .set('X-CSRF-Token', client.csrf);
const notifications = async (client: Client) =>
  (await client.agent.get('/api/v1/notifications').expect(200)).body.data;

beforeAll(() => registerOutboxHandlers(registry, container));
beforeEach(async () => {
  await truncateAll(prisma);
  for (const key of await container.redis.keys('rl*')) await container.redis.del(key);
  clock.set(new Date());
  owner = await signInAs(
    app,
    container,
    await createVerifiedUser(container, { displayName: 'Liya' }),
  );
  admin = await signInAs(app, container, await createVerifiedUser(container));
  editor = await signInAs(app, container, await createVerifiedUser(container));
  projectId = (
    await owner.agent
      .post('/api/v1/projects')
      .set('X-CSRF-Token', owner.csrf)
      .send({
        title: 'Soil sensors',
        summary: 'Sensors.',
        type: 'startup',
        stage: 'idea',
        primarySector: 'agritech',
      })
      .expect(201)
  ).body.data.id;
  await prisma.project.update({
    where: { id: projectId },
    data: { status: 'published', visibility: 'members', publishedAt: new Date() },
  });
  await prisma.projectMember.createMany({
    data: [
      { projectId, userId: admin.user.id, permission: 'admin', joinedAt: new Date() },
      { projectId, userId: editor.user.id, permission: 'editor', joinedAt: new Date() },
    ],
  });
});
afterAll(() => container.lifecycle.shutdown());

describe('[PRJ-08] removing others’ updates', () => {
  it('the owner removes an editor’s update: gone from the log, audited, the author told', async () => {
    const id = (await postUpdate(editor)).body.data.id;
    await remove(owner, id).expect(204);
    expect(await prisma.projectUpdate.findUniqueOrThrow({ where: { id } })).toMatchObject({
      removedBy: 'project_team',
      deletedAt: null,
    });
    const log = await owner.agent.get(`/api/v1/projects/${projectId}/updates`).expect(200);
    expect(log.body.data).toEqual([]);
    expect(
      await prisma.auditEvent.count({ where: { action: 'content.update.remove', targetId: id } }),
    ).toBe(1);
    await deliver();
    expect((await notifications(editor))[0]).toMatchObject({
      type: 'content.removed_by_owner',
      target: { href: `/projects/${projectId}` },
    });
  });

  it('admins may remove too; editors may not remove others’; removing twice is "not found"', async () => {
    const ownersUpdate = (await postUpdate(owner)).body.data.id;
    const editorsUpdate = (await postUpdate(editor)).body.data.id;
    await remove(editor, ownersUpdate).expect(404);
    await remove(admin, editorsUpdate).expect(204);
    await remove(admin, editorsUpdate).expect(404);
  });
});

describe('[NET-07] mentions in updates', () => {
  it('notify the person mentioned, linking to the project while they may see it', async () => {
    const id = (await postUpdate(owner, `Thanks ${formatMention('Editor', editor.user.id)}`)).body
      .data.id;
    await deliver();
    expect((await notifications(editor))[0]).toMatchObject({
      type: 'mention.created',
      target: { href: `/projects/${projectId}` },
    });
    await remove(owner, id).expect(204); // the owner's own: deleted
    const after = (await notifications(editor))[0];
    expect(after.target?.href ?? null).toBeNull();
  });
});
