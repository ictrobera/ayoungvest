import { randomUUID } from 'node:crypto';

import { formatMention } from '@ayoungvest/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import {
  purgeRevisionsProcessor,
  unattachedMediaProcessor,
} from '../../src/jobs/content-cleanup.js';
import { registerOutboxHandlers } from '../../src/jobs/index.js';
import { contentRepository, revisionService } from '../../src/modules/content/index.js';
import { OutboxDispatcher, OutboxHandlerRegistry } from '../../src/shared/infrastructure/outbox.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { FakeClock } from '../helpers/clock.js';
import { truncateAll } from '../helpers/db.js';

// PP1.8-S04 (TRS-03, NET-07; D-339, D-345): moderators read earlier versions (audited), versions
// frozen as evidence, the daily cleanup and mention notifications.
const DAY = 86_400_000;
const clock = new FakeClock(new Date());
const { app, container } = buildTestApp({ clock, queuePrefix: `av:test:${randomUUID()}` });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
let author: Client;
let reader: Client;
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
const post = (body: string) =>
  author.agent
    .post('/api/v1/posts')
    .set('X-CSRF-Token', author.csrf)
    .send({ body, category: 'progress' })
    .expect(201);
const versions = (client: Client, id: string) =>
  client.agent.get(`/api/v1/admin/content/post/${id}/revisions`);

beforeAll(() => registerOutboxHandlers(registry, container));
beforeEach(async () => {
  await truncateAll(prisma);
  for (const key of await container.redis.keys('rl*')) await container.redis.del(key);
  clock.set(new Date());
  author = await signInAs(
    app,
    container,
    await createVerifiedUser(container, { displayName: 'Liya' }),
  );
  reader = await signInAs(app, container, await createVerifiedUser(container));
});
afterAll(() => container.lifecycle.shutdown());

describe('[TRS-03] earlier versions', () => {
  it('moderators read every version, oldest first; each read is audited; members may not', async () => {
    const id = (await post('First text')).body.data.id;
    await author.agent
      .patch(`/api/v1/posts/${id}`)
      .set('X-CSRF-Token', author.csrf)
      .send({ body: 'Second text' })
      .expect(200);
    await versions(author, id).expect(403);
    const moderator = await signInAs(
      app,
      container,
      await createVerifiedUser(container, { roles: ['moderator'] }),
    );
    const res = await versions(moderator, id).expect(200);
    expect(res.body.data.map((v: { body: string }) => v.body)).toEqual([
      'First text',
      'Second text',
    ]);
    expect(
      await prisma.auditEvent.count({ where: { action: 'content.revisions.view', targetId: id } }),
    ).toBe(1);
    await moderator.agent.get('/api/v1/admin/content/user/not-a-uuid/revisions').expect(404);
  });

  it('a frozen version outlives the 90 days; the others are purged', async () => {
    const id = (await post('Reported text')).body.data.id;
    const kept = (await post('Old text')).body.data.id;
    await container.tx.run((t) => revisionService(container).freeze(t, 'post', id, randomUUID()));
    clock.advance(91 * DAY);
    await purgeRevisionsProcessor({
      revisions: contentRepository(container),
      retentionDays: 90,
      logger: quiet,
      clock,
    })({} as never, {} as never);
    expect((await prisma.contentRevision.findMany()).map((r) => r.targetId)).toEqual([id]);
    expect(await prisma.post.count({ where: { id: kept } })).toBe(1); // the post itself stays
  });
});

describe('daily cleanup of unused images', () => {
  it('removes images never used after 24 hours, with their files; keeps used ones', async () => {
    const repo = contentRepository(container);
    const add = async (key: string) => {
      const id = randomUUID();
      await container.storage.put({
        bucket: 'private',
        key,
        body: Buffer.from('x'),
        contentType: 'image/webp',
      });
      await repo.addUnattached({
        id,
        uploaderId: author.user.id,
        storageKey: key,
        width: 1,
        height: 1,
        at: clock.now(),
      });
      return id;
    };
    const unusedKey = `posts/unused-${randomUUID()}.webp`;
    await add(unusedKey);
    const used = await add(`posts/used-${randomUUID()}.webp`);
    await author.agent
      .post('/api/v1/posts')
      .set('X-CSRF-Token', author.csrf)
      .send({ body: 'With image', category: 'progress', mediaIds: [used] })
      .expect(201);
    const run = unattachedMediaProcessor({
      media: repo,
      storage: container.storage,
      logger: quiet,
      clock,
    });
    await run({} as never, {} as never);
    expect(await prisma.postMedia.count()).toBe(2); // not yet 24 hours
    clock.advance(DAY + 1000);
    await run({} as never, {} as never);
    expect((await prisma.postMedia.findMany()).map((m) => m.id)).toEqual([used]);
    const file = await fetch(await container.storage.getSignedUrl(unusedKey, 60));
    expect(file.status).toBe(404); // the stored file is gone too
  });
});

describe('[NET-07] mention notifications', () => {
  it('the person mentioned is told, with a link to the post while they may see it', async () => {
    const id = (await post(`Thanks ${formatMention('Reader', reader.user.id)}`)).body.data.id;
    await deliver();
    const { body } = await reader.agent.get('/api/v1/notifications').expect(200);
    expect(body.data[0]).toMatchObject({
      type: 'mention.created',
      target: { href: `/posts/${id}` },
    });
    await author.agent.delete(`/api/v1/posts/${id}`).set('X-CSRF-Token', author.csrf).expect(204);
    const after = (await reader.agent.get('/api/v1/notifications').expect(200)).body.data[0];
    expect(after.target?.href ?? null).toBeNull();
  });
});
